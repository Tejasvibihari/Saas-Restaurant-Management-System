import AdminSetting from '../../../models/admin/adminSetting.model.js'
import Branch from '../../../models/admin/branch.model.js'
import BranchStaff from '../../../models/admin/branchStaff.model.js'
import InventoryExpense, {
    DEFAULT_EXPENSE_CATEGORIES,
} from '../../../models/admin/inventoryExpense.model.js'
import InventoryItem, {
    INVENTORY_CATEGORIES,
    INVENTORY_ITEM_TYPES,
    INVENTORY_UNITS,
} from '../../../models/admin/inventoryItem.model.js'
import InventoryTransaction from '../../../models/admin/inventoryTransaction.model.js'
import MenuItem from '../../../models/admin/menuItem.model.js'
import Notification from '../../../models/admin/notification.model.js'
import { assertObjectId, escapeRegExp, HttpError, isObjectId } from '../../../utils/http.js'

/* -------------------------------------------------------------------
   Small helpers
-------------------------------------------------------------------- */

const DAY_MS = 24 * 60 * 60 * 1000
/** How many past days are used to estimate average daily consumption. */
const USAGE_WINDOW_DAYS = 14
const COUNTABLE_UNITS = new Set(['pcs', 'pkt', 'box'])
const CONSUMPTION_TYPES = ['usage', 'order_deduction']

function round3(n) {
    return Math.round((Number(n) || 0) * 1000) / 1000
}

function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100
}

function cleanText(raw, max) {
    return typeof raw === 'string' ? raw.trim().slice(0, max) : ''
}

function convertBetweenMetric(qty, fromUnit, toUnit) {
    if (!fromUnit || !toUnit || fromUnit === toUnit) return qty
    if (fromUnit === 'kg' && toUnit === 'g') return qty * 1000
    if (fromUnit === 'g' && toUnit === 'kg') return qty / 1000
    if (fromUnit === 'l' && toUnit === 'ml') return qty * 1000
    if (fromUnit === 'ml' && toUnit === 'l') return qty / 1000
    return null
}

/**
 * Converts a quantity expressed in `fromUnit` into the InventoryItem's counting `unit`.
 * Handles both metric conversions (g<->kg, ml<->l) and pack conversions (e.g. 500 ml per pkt).
 */
export function convertToItemUnits(neededQty, fromUnit, item) {
    const qty = Number(neededQty) || 0
    if (qty <= 0) return 0
    if (!fromUnit || fromUnit === item.unit) return round3(qty)

    // 1. Direct metric conversion when item itself is tracked in kg/g/l/ml
    const direct = convertBetweenMetric(qty, fromUnit, item.unit)
    if (direct !== null) return round3(direct)

    // 2. Pack/sub-unit conversion (e.g. item is in 'pkt' with packSize=500, packUnit='ml')
    const packSize = Number(item.packSize) || 1
    const packUnit = item.packUnit || ''
    if (packSize > 0 && packUnit) {
        const inPackUnit = convertBetweenMetric(qty, fromUnit, packUnit)
        if (inPackUnit !== null) {
            return round3(inPackUnit / packSize)
        }
    }

    // Fallback: treat as 1:1 in item's unit
    return round3(qty)
}

function sanitizeCategory(raw, fallback = 'Other') {
    const clean = typeof raw === 'string' ? raw.trim().slice(0, 80) : ''
    return clean || fallback
}

function parseOptionalDate(raw) {
    if (raw === null || raw === '' || raw === undefined) return null
    const d = new Date(raw)
    return Number.isNaN(d.getTime()) ? null : d
}

function normalizeName(name) {
    return String(name || '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim()
}

/** Rounds a "how much to buy" figure up to something a person can actually buy. */
function roundPurchaseQty(qty, unit) {
    if (qty <= 0) return 0
    if (COUNTABLE_UNITS.has(unit)) return Math.ceil(qty)
    if (unit === 'g' || unit === 'ml') return Math.ceil(qty / 50) * 50
    return Math.ceil(qty * 2) / 2 // kg / l → nearest 0.5 up
}

export async function resolveInventoryBranch(adminId, requestedBranchId, actorBranchId = null) {
    const targetId = actorBranchId || requestedBranchId
    if (targetId) {
        assertObjectId(String(targetId), 'branchId')
        const branch = await Branch.findOne({ _id: targetId, adminId }).lean()
        if (!branch) throw new HttpError(404, 'Branch not found.')
        return branch
    }
    const branch =
        (await Branch.findOne({ adminId, isMainBranch: true }).lean()) ||
        (await Branch.findOne({ adminId }).sort({ createdAt: 1 }).lean())
    if (!branch) throw new HttpError(404, 'No branch found for this account.')
    return branch
}

async function findOwnedItem(adminId, itemId, actorBranchId = null) {
    assertObjectId(String(itemId), 'itemId')
    const item = await InventoryItem.findOne({
        _id: itemId,
        adminId,
        isActive: true,
        ...(actorBranchId ? { branchId: actorBranchId } : {}),
    })
    if (!item) throw new HttpError(404, 'Inventory item not found.')
    return item
}

async function maybeNotifyLowStock({ adminId, branchId, item, previousStock }) {
    const current = Number(item.currentStock) || 0
    const min = Number(item.minStock) || 0
    if (current > min) return
    // Only alert when the item *crosses* the threshold, not on every single order afterwards.
    if (previousStock !== undefined && Number(previousStock) <= min && current > 0) return
    const setting = await AdminSetting.findOne({ adminId })
        .select('notifications.events.lowInventory')
        .lean()
    if (setting?.notifications?.events?.lowInventory === false) return

    const isEmpty = current <= 0
    await Notification.create({
        adminId,
        branchId,
        eventType: 'low_inventory',
        targetRoles: ['owner', 'branch_manager', 'kitchen'],
        title: isEmpty ? `Out of stock: ${item.name}` : `Running low: ${item.name}`,
        message: isEmpty
            ? `${item.name} has finished. Please buy more.`
            : `${item.name} is down to ${round3(current)} ${item.unit} (alert level ${min} ${item.unit}).`,
    }).catch(() => {})
}

/* -------------------------------------------------------------------
   Core stock movement (atomic, ledger-backed)
-------------------------------------------------------------------- */

/**
 * Applies one stock movement atomically and writes the matching ledger row.
 *
 *  - `delta` > 0 adds stock, `delta` < 0 removes stock (never below 0).
 *  - `setTo` sets an exact level (used for count corrections).
 *
 * Uses $inc / conditional updates so two orders arriving at the same moment
 * can never overwrite each other's deduction.
 */
async function moveStock({
    item,
    type,
    delta,
    setTo,
    unitCost,
    note = '',
    performedByName = 'Staff',
    orderId = null,
    extraSet = {},
}) {
    let previousStock
    let updated

    if (setTo !== undefined) {
        const target = Math.max(0, round3(setTo))
        const before = await InventoryItem.findOneAndUpdate(
            { _id: item._id },
            { $set: { currentStock: target, ...extraSet } },
            { returnDocument: 'before' },
        )
        if (!before) return null
        previousStock = round3(before.currentStock)
        updated = await InventoryItem.findById(item._id)
    } else if (delta >= 0) {
        updated = await InventoryItem.findOneAndUpdate(
            { _id: item._id },
            { $inc: { currentStock: round3(delta) }, $set: { ...extraSet } },
            { returnDocument: 'after' },
        )
        if (!updated) return null
        previousStock = round3(updated.currentStock - delta)
    } else {
        const need = round3(Math.abs(delta))
        // Try a full deduction only if enough stock exists…
        updated = await InventoryItem.findOneAndUpdate(
            { _id: item._id, currentStock: { $gte: need } },
            { $inc: { currentStock: -need }, $set: { ...extraSet } },
            { returnDocument: 'after' },
        )
        if (updated) {
            previousStock = round3(updated.currentStock + need)
        } else {
            // …otherwise empty it (stock can never go negative).
            const before = await InventoryItem.findOneAndUpdate(
                { _id: item._id },
                { $set: { currentStock: 0, ...extraSet } },
                { returnDocument: 'before' },
            )
            if (!before) return null
            previousStock = round3(before.currentStock)
            updated = await InventoryItem.findById(item._id)
        }
    }

    // Clean floating point noise (e.g. 2.9999999)
    const newStock = round3(updated.currentStock)
    if (newStock !== updated.currentStock) {
        updated.currentStock = newStock
        await updated.save()
    }

    const actualDelta = round3(newStock - previousStock)
    if (actualDelta === 0 && type !== 'stock_count') {
        return { item: updated, previousStock, newStock, delta: 0 }
    }

    const cost = unitCost !== undefined ? unitCost : Number(updated.costPerUnit) || 0
    if (actualDelta !== 0) {
        await InventoryTransaction.create({
            adminId: updated.adminId,
            branchId: updated.branchId,
            inventoryItemId: updated._id,
            itemName: updated.name,
            unit: updated.unit,
            type,
            quantityDelta: actualDelta,
            previousStock,
            newStock,
            unitCost: cost,
            totalCost: round2(Math.abs(actualDelta) * cost),
            orderId,
            note: cleanText(note, 250),
            performedByName,
        })
    }

    if (actualDelta < 0) {
        await maybeNotifyLowStock({
            adminId: updated.adminId,
            branchId: updated.branchId,
            item: updated,
            previousStock,
        })
    }

    return { item: updated, previousStock, newStock, delta: actualDelta }
}

/* -------------------------------------------------------------------
   Menu ↔ stock automation
-------------------------------------------------------------------- */

/** Ingredient rows without a variant/option condition are needed for every serving of the dish. */
function isAlwaysNeeded(ing) {
    return !String(ing.variantName || '').trim() && !String(ing.customizationOption || '').trim()
}

/**
 * Hides dishes whose required stock has run out, and brings back dishes that were hidden
 * by the system once stock is available again. Dishes a person switched off by hand are
 * never touched.
 */
export async function syncMenuAvailability(adminId, branchId, inventoryItemIds = null) {
    try {
        const menuFilter = {
            adminId,
            $or: [{ branchId }, { branchId: null }],
            'ingredients.0': { $exists: true },
        }
        if (Array.isArray(inventoryItemIds) && inventoryItemIds.length > 0) {
            menuFilter['ingredients.inventoryItemId'] = { $in: inventoryItemIds }
        }
        const dishes = await MenuItem.find(menuFilter)
        if (dishes.length === 0) return { hidden: [], shown: [] }

        const allIds = new Set()
        for (const d of dishes) {
            for (const ing of d.ingredients) allIds.add(String(ing.inventoryItemId))
        }
        const stockItems = await InventoryItem.find({
            _id: { $in: [...allIds] },
            isActive: true,
        }).lean()
        const stockMap = new Map(stockItems.map((s) => [String(s._id), s]))

        const hidden = []
        const shown = []
        for (const dish of dishes) {
            const blockers = dish.ingredients.filter((ing) => {
                if (!isAlwaysNeeded(ing)) return false
                const stock = stockMap.get(String(ing.inventoryItemId))
                if (!stock || stock.autoToggleMenu === false) return false
                const needed = convertToItemUnits(ing.quantityPerUnit, ing.unit, stock)
                return (Number(stock.currentStock) || 0) + 1e-9 < Math.max(needed, 0.001)
            })

            if (blockers.length > 0 && dish.isAvailable) {
                dish.isAvailable = false
                dish.autoDisabledByInventory = true
                await dish.save()
                hidden.push({ dish: dish.name, because: blockers.map((b) => b.name).join(', ') })
            } else if (blockers.length === 0 && !dish.isAvailable && dish.autoDisabledByInventory) {
                dish.isAvailable = true
                dish.autoDisabledByInventory = false
                await dish.save()
                shown.push({ dish: dish.name })
            }
        }

        if (hidden.length > 0) {
            await Notification.create({
                adminId,
                branchId,
                eventType: 'low_inventory',
                targetRoles: ['owner', 'branch_manager', 'kitchen', 'waiter', 'cashier'],
                title:
                    hidden.length === 1
                        ? `"${hidden[0].dish}" hidden from menu`
                        : `${hidden.length} dishes hidden from menu`,
                message: `Out of stock: ${[...new Set(hidden.map((h) => h.because))].join(', ')}. They will come back automatically after you add stock.`,
            }).catch(() => {})
        }
        return { hidden, shown }
    } catch {
        return { hidden: [], shown: [] }
    }
}

/* -------------------------------------------------------------------
   Usage statistics (for "days left" & "how much to buy")
-------------------------------------------------------------------- */

async function getUsageStats(adminId, branchId) {
    const since = new Date(Date.now() - USAGE_WINDOW_DAYS * DAY_MS)
    const rows = await InventoryTransaction.aggregate([
        {
            $match: {
                adminId,
                branchId,
                createdAt: { $gte: since },
                type: { $in: [...CONSUMPTION_TYPES, 'order_restore'] },
            },
        },
        {
            $group: {
                _id: '$inventoryItemId',
                used: {
                    $sum: {
                        $cond: [
                            { $eq: ['$type', 'order_restore'] },
                            { $multiply: ['$quantityDelta', -1] },
                            { $abs: '$quantityDelta' },
                        ],
                    },
                },
                first: { $min: '$createdAt' },
            },
        },
    ])
    const map = new Map()
    for (const r of rows) {
        const used = Math.max(0, Number(r.used) || 0)
        // Average over the days we actually have data for (min 3 days so one busy day doesn't skew it)
        const days = Math.min(
            USAGE_WINDOW_DAYS,
            Math.max(3, Math.ceil((Date.now() - new Date(r.first).getTime()) / DAY_MS)),
        )
        map.set(String(r._id), round3(used / days))
    }
    return map
}

function buildSuggestion(item, avgDaily) {
    const current = Number(item.currentStock) || 0
    const min = Number(item.minStock) || 0
    const par = Number(item.parLevel) || 0
    const target = par > 0 ? par : Math.max(min * 2, avgDaily * 7, min + 1)
    return roundPurchaseQty(Math.max(0, target - current), item.unit)
}

async function getLinkedDishesMap(adminId, branchId) {
    const dishes = await MenuItem.find({
        adminId,
        $or: [{ branchId }, { branchId: null }],
        'ingredients.0': { $exists: true },
    })
        .select('name ingredients isAvailable autoDisabledByInventory')
        .lean()
    const map = new Map()
    for (const d of dishes) {
        for (const ing of d.ingredients || []) {
            const key = String(ing.inventoryItemId)
            const list = map.get(key) ?? []
            if (!list.some((x) => x.id === String(d._id))) {
                list.push({
                    id: String(d._id),
                    name: d.name,
                    isAvailable: d.isAvailable !== false,
                    autoHidden: Boolean(d.autoDisabledByInventory),
                })
            }
            map.set(key, list)
        }
    }
    return map
}

function enrichItem(clientItem, usageMap, linkedMap) {
    const avgDailyUsage = usageMap.get(clientItem.id) || 0
    const linked = linkedMap.get(clientItem.id) || []
    return {
        ...clientItem,
        avgDailyUsage,
        daysLeft:
            avgDailyUsage > 0 ? Math.floor((clientItem.currentStock / avgDailyUsage) * 10) / 10 : null,
        suggestedBuy: buildSuggestion(clientItem, avgDailyUsage),
        linkedDishes: linked,
        linkedDishCount: linked.length,
    }
}

/* -------------------------------------------------------------------
   Overview & CRUD
-------------------------------------------------------------------- */

export async function getInventoryOverview(adminId, query = {}, actorBranchId = null) {
    const branch = await resolveInventoryBranch(adminId, query.branchId, actorBranchId)
    const branches = actorBranchId
        ? [branch]
        : await Branch.find({ adminId })
              .sort({ isMainBranch: -1, createdAt: 1 })
              .select('name isMainBranch')
              .lean()

    const [allItems, usageMap, linkedMap] = await Promise.all([
        InventoryItem.find({ adminId, branchId: branch._id, isActive: true }).sort({ name: 1 }),
        getUsageStats(adminId, branch._id),
        getLinkedDishesMap(adminId, branch._id),
    ])

    const enriched = allItems.map((i) => enrichItem(i.toClient(), usageMap, linkedMap))

    let items = enriched
    if (typeof query.category === 'string' && query.category && query.category !== 'all') {
        items = items.filter((i) => i.category === query.category)
    }
    if (typeof query.itemType === 'string' && INVENTORY_ITEM_TYPES.includes(query.itemType)) {
        items = items.filter((i) => i.itemType === query.itemType)
    }
    if (typeof query.search === 'string' && query.search.trim()) {
        const rx = new RegExp(escapeRegExp(query.search.trim()), 'i')
        items = items.filter((i) => rx.test(i.name) || rx.test(i.sku) || rx.test(i.supplierName))
    }
    if (query.lowStockOnly === 'true') {
        items = items.filter((i) => i.isLowStock)
    }

    const totalStockValue = round2(enriched.reduce((sum, i) => sum + i.stockValue, 0))

    const categoryTotals = new Map()
    for (const i of enriched) {
        const prev = categoryTotals.get(i.category) ?? {
            category: i.category,
            itemCount: 0,
            lowCount: 0,
            value: 0,
        }
        prev.itemCount += 1
        if (i.isLowStock) prev.lowCount += 1
        prev.value = round2(prev.value + i.stockValue)
        categoryTotals.set(i.category, prev)
    }

    const mergedCategories = Array.from(
        new Set([...INVENTORY_CATEGORIES, ...enriched.map((i) => i.category).filter(Boolean)]),
    )

    return {
        branch: { id: String(branch._id), name: branch.name },
        branches: branches.map((b) => ({
            id: String(b._id),
            name: b.name,
            isMainBranch: Boolean(b.isMainBranch),
        })),
        categories: mergedCategories,
        units: INVENTORY_UNITS,
        itemTypes: INVENTORY_ITEM_TYPES,
        summary: {
            totalItems: enriched.length,
            lowStockCount: enriched.filter((i) => i.isLowStock && !i.isOutOfStock).length,
            outOfStockCount: enriched.filter((i) => i.isOutOfStock).length,
            expiringCount: enriched.filter((i) => i.isExpiringSoon || i.isExpired).length,
            linkedCount: enriched.filter((i) => i.linkedDishCount > 0).length,
            unlinkedPackagedCount: enriched.filter(
                (i) => i.itemType === 'packaged' && i.linkedDishCount === 0,
            ).length,
            runningOutSoonCount: enriched.filter(
                (i) => !i.isLowStock && i.daysLeft !== null && i.daysLeft <= 3,
            ).length,
            totalStockValue,
        },
        categoryBreakdown: [...categoryTotals.values()].sort((a, b) => b.itemCount - a.itemCount),
        items,
    }
}

function readItemFields(body, current = {}) {
    const out = {}
    if (body.name !== undefined) {
        const name = cleanText(body.name, 120)
        if (!name) throw new HttpError(400, 'Item name is required.')
        out.name = name
    }
    if (body.sku !== undefined) out.sku = cleanText(String(body.sku ?? ''), 40)
    if (body.category !== undefined) {
        out.category = sanitizeCategory(body.category, current.category || 'Other')
    }
    if (body.itemType !== undefined && INVENTORY_ITEM_TYPES.includes(body.itemType)) {
        out.itemType = body.itemType
    }
    if (body.unit !== undefined && INVENTORY_UNITS.includes(body.unit)) out.unit = body.unit
    if (body.packSize !== undefined) {
        const ps = Number(body.packSize)
        out.packSize = !Number.isNaN(ps) && ps > 0 ? round3(ps) : 1
    }
    if (body.packUnit !== undefined) {
        out.packUnit = INVENTORY_UNITS.includes(body.packUnit) ? body.packUnit : ''
    }
    if (body.minStock !== undefined) out.minStock = Math.max(0, round3(Number(body.minStock) || 0))
    if (body.parLevel !== undefined) out.parLevel = Math.max(0, round3(Number(body.parLevel) || 0))
    if (body.costPerUnit !== undefined) {
        out.costPerUnit = Math.max(0, round2(Number(body.costPerUnit) || 0))
    }
    if (body.supplierName !== undefined) out.supplierName = cleanText(String(body.supplierName ?? ''), 100)
    if (body.supplierPhone !== undefined) {
        out.supplierPhone = cleanText(String(body.supplierPhone ?? ''), 20)
    }
    if (body.autoToggleMenu !== undefined) out.autoToggleMenu = Boolean(body.autoToggleMenu)
    if (body.expiresAt !== undefined) out.expiresAt = parseOptionalDate(body.expiresAt)
    return out
}

async function createOneItem(adminId, branch, body, actorName) {
    const fields = readItemFields({ name: '', ...body })
    const initialStock = Math.max(0, round3(Number(body.currentStock) || 0))

    const existing = await InventoryItem.findOne({
        adminId,
        branchId: branch._id,
        name: new RegExp(`^${escapeRegExp(fields.name)}$`, 'i'),
        isActive: true,
    })
    if (existing) {
        throw new HttpError(409, `"${fields.name}" already exists in this branch.`)
    }

    const item = await InventoryItem.create({
        adminId,
        branchId: branch._id,
        category: 'Other',
        unit: 'kg',
        ...fields,
        currentStock: initialStock,
        lastRestockedAt: initialStock > 0 ? new Date() : null,
    })

    if (initialStock > 0) {
        await InventoryTransaction.create({
            adminId,
            branchId: branch._id,
            inventoryItemId: item._id,
            itemName: item.name,
            unit: item.unit,
            type: 'restock',
            quantityDelta: initialStock,
            previousStock: 0,
            newStock: initialStock,
            unitCost: item.costPerUnit,
            totalCost: round2(initialStock * item.costPerUnit),
            note: 'Opening stock',
            performedByName: actorName,
        })
    }
    return item
}

export async function createInventoryItem(adminId, body = {}, actorBranchId = null, actorName = 'Admin') {
    const branch = await resolveInventoryBranch(adminId, body.branchId, actorBranchId)
    const item = await createOneItem(adminId, branch, body, actorName)
    return item.toClient()
}

/** Adds many items at once (used by "Quick add common items"). Existing names are skipped. */
export async function bulkCreateInventoryItems(adminId, body = {}, actorBranchId = null, actorName = 'Admin') {
    const branch = await resolveInventoryBranch(adminId, body.branchId, actorBranchId)
    const rows = Array.isArray(body.items) ? body.items.slice(0, 100) : []
    if (rows.length === 0) throw new HttpError(400, 'Pick at least one item to add.')

    const created = []
    const skipped = []
    for (const row of rows) {
        try {
            const item = await createOneItem(adminId, branch, row ?? {}, actorName)
            created.push(item.toClient())
        } catch (err) {
            skipped.push({ name: cleanText(row?.name, 120), reason: err?.message || 'Could not add' })
        }
    }
    return { created, skipped }
}

export async function updateInventoryItem(adminId, itemId, body = {}, actorBranchId = null) {
    const item = await findOwnedItem(adminId, itemId, actorBranchId)
    const fields = readItemFields(body, item)

    if (fields.name && normalizeName(fields.name) !== normalizeName(item.name)) {
        const clash = await InventoryItem.exists({
            _id: { $ne: item._id },
            adminId,
            branchId: item.branchId,
            name: new RegExp(`^${escapeRegExp(fields.name)}$`, 'i'),
            isActive: true,
        })
        if (clash) throw new HttpError(409, `"${fields.name}" already exists in this branch.`)
    }

    Object.assign(item, fields)
    await item.save()

    // Keep the name snapshot on linked dishes in step, and re-check availability rules.
    if (fields.name) {
        await MenuItem.updateMany(
            { adminId, 'ingredients.inventoryItemId': item._id },
            { $set: { 'ingredients.$[ing].name': item.name } },
            { arrayFilters: [{ 'ing.inventoryItemId': item._id }] },
        )
    }
    if (fields.autoToggleMenu !== undefined || fields.unit || fields.packSize || fields.packUnit) {
        await syncMenuAvailability(adminId, item.branchId, [item._id])
    }
    return item.toClient()
}

export async function adjustInventoryStock(
    adminId,
    itemId,
    body = {},
    actorBranchId = null,
    actorName = 'Staff',
) {
    const type = ['restock', 'usage', 'wastage', 'adjustment'].includes(body.type) ? body.type : null
    if (!type) throw new HttpError(400, 'Invalid stock movement type.')

    const rawQty = Number(body.quantity)
    const allowZero = type === 'adjustment'
    if (Number.isNaN(rawQty) || rawQty < 0 || (!allowZero && rawQty === 0)) {
        throw new HttpError(400, 'Quantity must be greater than zero.')
    }

    const item = await findOwnedItem(adminId, itemId, actorBranchId)
    const qty =
        body.unit && INVENTORY_UNITS.includes(body.unit)
            ? convertToItemUnits(rawQty, body.unit, item)
            : round3(rawQty)

    const extraSet = {}
    let unitCost
    if (type === 'restock') {
        extraSet.lastRestockedAt = new Date()
        if (body.unitCost !== undefined && body.unitCost !== '' && body.unitCost !== null) {
            unitCost = Math.max(0, round2(Number(body.unitCost) || 0))
            extraSet.costPerUnit = unitCost
        }
        if (body.expiresAt !== undefined) extraSet.expiresAt = parseOptionalDate(body.expiresAt)
    }

    const result = await moveStock({
        item,
        type,
        ...(type === 'adjustment' ? { setTo: qty } : { delta: type === 'restock' ? qty : -qty }),
        unitCost,
        note: body.note,
        performedByName: actorName,
        extraSet,
    })
    if (!result) throw new HttpError(404, 'Inventory item not found.')

    const menuSync = await syncMenuAvailability(adminId, item.branchId, [item._id])
    return { ...result.item.toClient(), menuSync }
}

/** "I bought these" — restock several items in one go (from the shopping list). */
export async function bulkRestock(adminId, body = {}, actorBranchId = null, actorName = 'Staff') {
    const rows = Array.isArray(body.items) ? body.items.slice(0, 200) : []
    const valid = rows.filter((r) => r && isObjectId(String(r.id)) && Number(r.quantity) > 0)
    if (valid.length === 0) throw new HttpError(400, 'Enter how much you bought for at least one item.')

    const updated = []
    let branchId = null
    for (const row of valid) {
        const item = await InventoryItem.findOne({
            _id: row.id,
            adminId,
            isActive: true,
            ...(actorBranchId ? { branchId: actorBranchId } : {}),
        })
        if (!item) continue
        branchId = item.branchId
        const extraSet = { lastRestockedAt: new Date() }
        let unitCost
        if (row.unitCost !== undefined && row.unitCost !== '' && row.unitCost !== null) {
            unitCost = Math.max(0, round2(Number(row.unitCost) || 0))
            extraSet.costPerUnit = unitCost
        }
        const res = await moveStock({
            item,
            type: 'restock',
            delta: round3(Number(row.quantity)),
            unitCost,
            note: body.note || 'Bulk purchase',
            performedByName: actorName,
            extraSet,
        })
        if (res) updated.push(res.item.toClient())
    }
    const menuSync = branchId
        ? await syncMenuAvailability(adminId, branchId, updated.map((u) => u.id))
        : { hidden: [], shown: [] }
    return { updated, menuSync }
}

/**
 * Daily stock count: staff type what they physically see on the shelf, the system records
 * the difference as a correction. Untouched rows are ignored.
 */
export async function submitStockCount(adminId, body = {}, actorBranchId = null, actorName = 'Staff') {
    const rows = Array.isArray(body.counts) ? body.counts.slice(0, 500) : []
    const valid = rows.filter(
        (r) =>
            r &&
            isObjectId(String(r.id)) &&
            r.actual !== '' &&
            r.actual !== null &&
            !Number.isNaN(Number(r.actual)) &&
            Number(r.actual) >= 0,
    )
    if (valid.length === 0) throw new HttpError(400, 'Type the counted quantity for at least one item.')

    const changes = []
    let branchId = null
    for (const row of valid) {
        const item = await InventoryItem.findOne({
            _id: row.id,
            adminId,
            isActive: true,
            ...(actorBranchId ? { branchId: actorBranchId } : {}),
        })
        if (!item) continue
        branchId = item.branchId
        const actual = round3(Number(row.actual))
        if (actual === round3(item.currentStock)) continue
        const res = await moveStock({
            item,
            type: 'stock_count',
            setTo: actual,
            note: body.note || 'Stock count',
            performedByName: actorName,
        })
        if (res && res.delta !== 0) {
            changes.push({
                id: String(item._id),
                name: item.name,
                unit: item.unit,
                expected: res.previousStock,
                actual: res.newStock,
                difference: res.delta,
                valueDifference: round2(res.delta * (Number(item.costPerUnit) || 0)),
            })
        }
    }
    const menuSync = branchId
        ? await syncMenuAvailability(adminId, branchId, changes.map((c) => c.id))
        : { hidden: [], shown: [] }
    return { checked: valid.length, changes, menuSync }
}

export async function deleteInventoryItem(adminId, itemId, actorBranchId = null) {
    const item = await findOwnedItem(adminId, itemId, actorBranchId)
    // Soft delete keeps history (old reports stay correct) but removes it everywhere else.
    item.isActive = false
    await item.save()
    await MenuItem.updateMany(
        { adminId, 'ingredients.inventoryItemId': item._id },
        { $pull: { ingredients: { inventoryItemId: item._id } } },
    )
    // Dishes hidden only because of this item can come back.
    await MenuItem.updateMany(
        { adminId, autoDisabledByInventory: true, 'ingredients.0': { $exists: false } },
        { $set: { isAvailable: true, autoDisabledByInventory: false } },
    )
    await syncMenuAvailability(adminId, item.branchId)
}

/* -------------------------------------------------------------------
   Shopping list
-------------------------------------------------------------------- */

export async function getShoppingList(adminId, query = {}, actorBranchId = null) {
    const branch = await resolveInventoryBranch(adminId, query.branchId, actorBranchId)
    const [items, usageMap, linkedMap] = await Promise.all([
        InventoryItem.find({ adminId, branchId: branch._id, isActive: true }).sort({ name: 1 }),
        getUsageStats(adminId, branch._id),
        getLinkedDishesMap(adminId, branch._id),
    ])

    const list = items
        .map((i) => enrichItem(i.toClient(), usageMap, linkedMap))
        .filter((i) => i.isLowStock || (i.daysLeft !== null && i.daysLeft <= 3) || i.isExpired)
        .map((i) => ({
            ...i,
            reason: i.isOutOfStock
                ? 'Finished'
                : i.isLowStock
                  ? 'Below alert level'
                  : i.isExpired
                    ? 'Expired batch'
                    : `Will finish in ~${Math.max(1, Math.round(i.daysLeft))} day(s)`,
            priority: i.isOutOfStock ? 0 : i.isLowStock ? 1 : 2,
            estimatedCost: round2(i.suggestedBuy * i.costPerUnit),
        }))
        .sort((a, b) => a.priority - b.priority || a.name.localeCompare(b.name))

    const groups = new Map()
    for (const it of list) {
        const key = it.supplierName || 'No supplier set'
        const g = groups.get(key) ?? {
            supplierName: key,
            supplierPhone: it.supplierPhone || '',
            items: [],
            estimatedCost: 0,
        }
        g.items.push(it)
        g.estimatedCost = round2(g.estimatedCost + it.estimatedCost)
        if (!g.supplierPhone && it.supplierPhone) g.supplierPhone = it.supplierPhone
        groups.set(key, g)
    }

    return {
        branch: { id: String(branch._id), name: branch.name },
        totalItems: list.length,
        estimatedCost: round2(list.reduce((s, i) => s + i.estimatedCost, 0)),
        suppliers: [...groups.values()],
        items: list,
    }
}

/* -------------------------------------------------------------------
   Linking stock items to menu dishes
-------------------------------------------------------------------- */

function dishOptionNames(dish) {
    return (dish.customizationGroups || []).flatMap((g) =>
        (g.options || []).map((o) => String(o.name || '').trim()).filter(Boolean),
    )
}

async function listBranchDishes(adminId, branchId) {
    return MenuItem.find({ adminId, $or: [{ branchId }, { branchId: null }] })
        .select(
            'name category imageUrl isAvailable autoDisabledByInventory isCombo variants customizationGroups ingredients price',
        )
        .sort({ category: 1, name: 1 })
        .lean()
}

/** Lists every dish of the branch with how it currently uses this stock item. */
export async function getItemLinks(adminId, itemId, actorBranchId = null) {
    const item = await findOwnedItem(adminId, itemId, actorBranchId)
    const dishes = await listBranchDishes(adminId, item.branchId)
    return {
        item: item.toClient(),
        dishes: dishes.map((d) => ({
            id: String(d._id),
            name: d.name,
            category: d.category || '',
            imageUrl: d.imageUrl || '',
            isAvailable: d.isAvailable !== false,
            autoHidden: Boolean(d.autoDisabledByInventory),
            isCombo: Boolean(d.isCombo),
            variants: (d.variants || []).map((v) => v.name).filter(Boolean),
            options: dishOptionNames(d),
            links: (d.ingredients || [])
                .filter((ing) => String(ing.inventoryItemId) === String(item._id))
                .map((ing) => ({
                    quantityPerUnit: Number(ing.quantityPerUnit) || 0,
                    unit: ing.unit || item.unit,
                    variantName: ing.variantName || '',
                    customizationOption: ing.customizationOption || '',
                })),
        })),
    }
}

/**
 * Replaces every link between this stock item and the branch's dishes.
 * body.links = [{ menuItemId, quantityPerUnit, unit, variantName?, customizationOption? }]
 */
export async function setItemLinks(adminId, itemId, body = {}, actorBranchId = null) {
    const item = await findOwnedItem(adminId, itemId, actorBranchId)
    const rows = Array.isArray(body.links) ? body.links.slice(0, 300) : []

    const byDish = new Map()
    for (const r of rows) {
        if (!r || !isObjectId(String(r.menuItemId))) continue
        const qty = round3(Number(r.quantityPerUnit))
        if (!(qty > 0)) continue
        const list = byDish.get(String(r.menuItemId)) ?? []
        list.push({
            inventoryItemId: item._id,
            name: item.name,
            quantityPerUnit: qty,
            unit: INVENTORY_UNITS.includes(r.unit) ? r.unit : item.unit,
            variantName: cleanText(r.variantName, 80),
            customizationOption: cleanText(r.customizationOption, 80),
        })
        byDish.set(String(r.menuItemId), list)
    }

    // 1. Remove this item from every dish of the branch…
    await MenuItem.updateMany(
        { adminId, $or: [{ branchId: item.branchId }, { branchId: null }], 'ingredients.inventoryItemId': item._id },
        { $pull: { ingredients: { inventoryItemId: item._id } } },
    )
    // 2. …then add the chosen links back.
    let linkedDishes = 0
    for (const [menuItemId, ingRows] of byDish.entries()) {
        const res = await MenuItem.updateOne(
            { _id: menuItemId, adminId, $or: [{ branchId: item.branchId }, { branchId: null }] },
            { $push: { ingredients: { $each: ingRows } } },
        )
        if (res.modifiedCount > 0) linkedDishes += 1
    }

    // Dishes that lost their only link may have been hidden by inventory – bring them back.
    await MenuItem.updateMany(
        { adminId, autoDisabledByInventory: true, 'ingredients.0': { $exists: false } },
        { $set: { isAvailable: true, autoDisabledByInventory: false } },
    )
    const menuSync = await syncMenuAvailability(adminId, item.branchId)
    return { linkedDishes, menuSync }
}

/* --- Smart auto-linking for packaged items (e.g. "Water 1L" → "Mineral Water · 1L") --- */

const STOP_WORDS = new Set([
    'bottle', 'bottles', 'packet', 'packets', 'pkt', 'pack', 'can', 'cans', 'pcs', 'piece',
    'pieces', 'box', 'the', 'of', 'and', 'with', 'fresh', 'small', 'big', 'regular',
])

function sizeToken(text) {
    const m = String(text || '')
        .toLowerCase()
        .match(/(\d+(?:\.\d+)?)\s*(ml|l|ltr|litre|liter|lt|g|gm|gram|kg)\b/)
    if (!m) return ''
    const num = Number(m[1])
    let unit = m[2]
    if (['ltr', 'litre', 'liter', 'lt'].includes(unit)) unit = 'l'
    if (['gm', 'gram'].includes(unit)) unit = 'g'
    // Normalise 1000ml → 1l, 1000g → 1kg
    if (unit === 'ml' && num >= 1000) return `${num / 1000}l`
    if (unit === 'g' && num >= 1000) return `${num / 1000}kg`
    return `${num}${unit}`
}

function wordTokens(text) {
    return String(text || '')
        .toLowerCase()
        .replace(/(\d+(?:\.\d+)?)\s*(ml|l|ltr|litre|liter|lt|g|gm|gram|kg)\b/g, ' ')
        .replace(/[^a-z0-9 ]+/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length > 1 && !STOP_WORDS.has(w))
}

function similarity(a, b) {
    const A = new Set(wordTokens(a))
    const B = new Set(wordTokens(b))
    if (A.size === 0 || B.size === 0) return 0
    let common = 0
    for (const w of A) if (B.has(w)) common += 1
    return common / Math.min(A.size, B.size)
}

/** Suggests links for stock items that are not connected to any dish yet. */
export async function getLinkSuggestions(adminId, query = {}, actorBranchId = null) {
    const branch = await resolveInventoryBranch(adminId, query.branchId, actorBranchId)
    const [items, dishes] = await Promise.all([
        InventoryItem.find({ adminId, branchId: branch._id, isActive: true }).lean(),
        listBranchDishes(adminId, branch._id),
    ])

    const linkedIds = new Set()
    for (const d of dishes) for (const ing of d.ingredients || []) linkedIds.add(String(ing.inventoryItemId))

    const suggestions = []
    for (const item of items) {
        if (linkedIds.has(String(item._id))) continue
        if (item.itemType === 'supply') continue
        const itemSize = sizeToken(item.name)

        let best = null
        for (const dish of dishes) {
            if (dish.isCombo) continue
            const score = similarity(item.name, dish.name)
            if (score < 0.5) continue

            const variants = (dish.variants || []).map((v) => v.name).filter(Boolean)
            let variantName = ''
            if (itemSize) {
                const match = variants.find((v) => sizeToken(v) === itemSize)
                if (match) variantName = match
                else if (sizeToken(dish.name) && sizeToken(dish.name) !== itemSize) continue
                else if (variants.length > 0 && variants.some((v) => sizeToken(v))) continue
            }
            const total = score + (variantName ? 0.5 : 0) + (normalizeName(item.name) === normalizeName(dish.name) ? 1 : 0)
            if (!best || total > best.total) best = { dish, variantName, total }
        }

        if (best && (item.itemType === 'packaged' || best.total >= 1)) {
            suggestions.push({
                inventoryItemId: String(item._id),
                inventoryName: item.name,
                unit: item.unit,
                menuItemId: String(best.dish._id),
                menuName: best.dish.name,
                variantName: best.variantName,
                quantityPerUnit: 1,
                confidence: best.total >= 1.5 ? 'high' : best.total >= 1 ? 'medium' : 'low',
            })
        }
    }
    return { suggestions }
}

/** Applies the suggestions the user ticked. */
export async function applyAutoLinks(adminId, body = {}, actorBranchId = null) {
    const rows = Array.isArray(body.links) ? body.links.slice(0, 200) : []
    let applied = 0
    let branchId = null
    for (const r of rows) {
        if (!r || !isObjectId(String(r.inventoryItemId)) || !isObjectId(String(r.menuItemId))) continue
        const item = await InventoryItem.findOne({
            _id: r.inventoryItemId,
            adminId,
            isActive: true,
            ...(actorBranchId ? { branchId: actorBranchId } : {}),
        }).lean()
        if (!item) continue
        branchId = item.branchId
        const variantName = cleanText(r.variantName, 80)
        const res = await MenuItem.updateOne(
            {
                _id: r.menuItemId,
                adminId,
                $or: [{ branchId: item.branchId }, { branchId: null }],
                ingredients: {
                    $not: { $elemMatch: { inventoryItemId: item._id, variantName } },
                },
            },
            {
                $push: {
                    ingredients: {
                        inventoryItemId: item._id,
                        name: item.name,
                        quantityPerUnit: Math.max(0.001, round3(Number(r.quantityPerUnit) || 1)),
                        unit: item.unit,
                        variantName,
                        customizationOption: '',
                    },
                },
            },
        )
        if (res.modifiedCount > 0) applied += 1
    }
    const menuSync = branchId ? await syncMenuAvailability(adminId, branchId) : { hidden: [], shown: [] }
    return { applied, menuSync }
}

/* -------------------------------------------------------------------
   Dish cost & "how many plates can I still make"
-------------------------------------------------------------------- */

export async function getRecipeCosts(adminId, query = {}, actorBranchId = null) {
    const branch = await resolveInventoryBranch(adminId, query.branchId, actorBranchId)
    const dishes = await MenuItem.find({
        adminId,
        $or: [{ branchId: branch._id }, { branchId: null }],
        'ingredients.0': { $exists: true },
    })
        .select('name category price variants ingredients isAvailable autoDisabledByInventory')
        .sort({ name: 1 })
        .lean()

    const ids = new Set()
    for (const d of dishes) for (const ing of d.ingredients) ids.add(String(ing.inventoryItemId))
    const stock = await InventoryItem.find({ _id: { $in: [...ids] }, isActive: true }).lean()
    const stockMap = new Map(stock.map((s) => [String(s._id), s]))

    const rows = dishes.map((d) => {
        let cost = 0
        let servingsLeft = Infinity
        const parts = []
        for (const ing of d.ingredients) {
            const s = stockMap.get(String(ing.inventoryItemId))
            if (!s) continue
            const inItemUnits = convertToItemUnits(ing.quantityPerUnit, ing.unit, s)
            const always = isAlwaysNeeded(ing)
            const partCost = round2(inItemUnits * (Number(s.costPerUnit) || 0))
            if (always) {
                cost += partCost
                if (inItemUnits > 0) {
                    servingsLeft = Math.min(
                        servingsLeft,
                        Math.floor((Number(s.currentStock) || 0) / inItemUnits + 1e-9),
                    )
                }
            }
            parts.push({
                name: s.name,
                quantity: Number(ing.quantityPerUnit) || 0,
                unit: ing.unit || s.unit,
                cost: partCost,
                when: ing.variantName
                    ? `Only ${ing.variantName}`
                    : ing.customizationOption
                      ? `With ${ing.customizationOption}`
                      : 'Always',
            })
        }
        const price = Number(d.price) || 0
        const roundedCost = round2(cost)
        return {
            id: String(d._id),
            name: d.name,
            category: d.category || '',
            price,
            cost: roundedCost,
            profit: round2(price - roundedCost),
            costPercent: price > 0 ? Math.round((roundedCost / price) * 1000) / 10 : null,
            servingsLeft: Number.isFinite(servingsLeft) ? servingsLeft : null,
            isAvailable: d.isAvailable !== false,
            autoHidden: Boolean(d.autoDisabledByInventory),
            ingredients: parts,
        }
    })

    return { branch: { id: String(branch._id), name: branch.name }, dishes: rows }
}

/* -------------------------------------------------------------------
   Activity history
-------------------------------------------------------------------- */

export async function getInventoryTransactions(adminId, query = {}, actorBranchId = null) {
    const branch = await resolveInventoryBranch(adminId, query.branchId, actorBranchId)
    const filter = { adminId, branchId: branch._id }
    if (typeof query.type === 'string' && query.type && query.type !== 'all') {
        filter.type = query.type
    }
    if (isObjectId(String(query.itemId || ''))) {
        filter.inventoryItemId = query.itemId
    }
    const days = Math.min(365, Math.max(1, Number(query.days) || 0))
    if (Number(query.days) > 0) {
        filter.createdAt = { $gte: new Date(Date.now() - days * DAY_MS) }
    }
    const limit = Math.min(500, Math.max(20, Number(query.limit) || 150))

    const transactions = await InventoryTransaction.find(filter)
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean()

    const thirtyDaysAgo = new Date(Date.now() - 30 * DAY_MS)
    const startOfToday = new Date()
    startOfToday.setHours(0, 0, 0, 0)

    const [usageSummary, todayTotals] = await Promise.all([
        InventoryTransaction.aggregate([
            {
                $match: {
                    adminId,
                    branchId: branch._id,
                    createdAt: { $gte: thirtyDaysAgo },
                    type: { $in: ['usage', 'wastage', 'order_deduction', 'order_restore', 'restock'] },
                },
            },
            {
                $group: {
                    _id: '$itemName',
                    unit: { $first: '$unit' },
                    restocked: {
                        $sum: { $cond: [{ $eq: ['$type', 'restock'] }, '$quantityDelta', 0] },
                    },
                    used: {
                        $sum: {
                            $switch: {
                                branches: [
                                    { case: { $in: ['$type', CONSUMPTION_TYPES] }, then: { $abs: '$quantityDelta' } },
                                    { case: { $eq: ['$type', 'order_restore'] }, then: { $multiply: ['$quantityDelta', -1] } },
                                ],
                                default: 0,
                            },
                        },
                    },
                    usedCost: {
                        $sum: {
                            $switch: {
                                branches: [
                                    { case: { $in: ['$type', CONSUMPTION_TYPES] }, then: '$totalCost' },
                                    { case: { $eq: ['$type', 'order_restore'] }, then: { $multiply: ['$totalCost', -1] } },
                                ],
                                default: 0,
                            },
                        },
                    },
                    wasted: {
                        $sum: { $cond: [{ $eq: ['$type', 'wastage'] }, { $abs: '$quantityDelta' }, 0] },
                    },
                    wastageCost: {
                        $sum: { $cond: [{ $eq: ['$type', 'wastage'] }, '$totalCost', 0] },
                    },
                },
            },
            { $sort: { used: -1, wasted: -1 } },
            { $limit: 30 },
        ]),
        InventoryTransaction.aggregate([
            { $match: { adminId, branchId: branch._id, createdAt: { $gte: startOfToday } } },
            {
                $group: {
                    _id: null,
                    boughtValue: { $sum: { $cond: [{ $eq: ['$type', 'restock'] }, '$totalCost', 0] } },
                    usedValue: {
                        $sum: { $cond: [{ $in: ['$type', CONSUMPTION_TYPES] }, '$totalCost', 0] },
                    },
                    wastedValue: { $sum: { $cond: [{ $eq: ['$type', 'wastage'] }, '$totalCost', 0] } },
                    autoDeductions: {
                        $sum: { $cond: [{ $eq: ['$type', 'order_deduction'] }, 1, 0] },
                    },
                },
            },
        ]),
    ])

    const today = todayTotals[0] || {}
    return {
        today: {
            boughtValue: round2(today.boughtValue),
            usedValue: round2(today.usedValue),
            wastedValue: round2(today.wastedValue),
            autoDeductions: today.autoDeductions || 0,
        },
        transactions: transactions.map((t) => ({
            id: String(t._id),
            inventoryItemId: String(t.inventoryItemId),
            itemName: t.itemName,
            unit: t.unit,
            type: t.type,
            quantityDelta: t.quantityDelta,
            previousStock: t.previousStock,
            newStock: t.newStock,
            totalCost: t.totalCost,
            orderId: t.orderId ? String(t.orderId) : null,
            note: t.note,
            performedByName: t.performedByName,
            createdAt: t.createdAt,
        })),
        usageSummary: usageSummary.map((u) => ({
            itemName: u._id,
            unit: u.unit,
            restocked: round3(u.restocked),
            used: round3(Math.max(0, u.used)),
            usedCost: round2(Math.max(0, u.usedCost)),
            wasted: round3(u.wasted),
            wastageCost: round2(u.wastageCost),
        })),
    }
}

/* -------------------------------------------------------------------
   Order integration (auto-deduct / auto-restore)
-------------------------------------------------------------------- */

/**
 * Turns order lines into "menu item × quantity" pairs. Combo deals without their own
 * recipe are expanded into the dishes they contain, so a "Burger + Coke" combo reduces
 * the Coke stock too.
 */
async function expandOrderLines(orderItems) {
    const ids = orderItems.map((it) => it.menuItemId).filter(Boolean).map(String)
    if (ids.length === 0) return { lines: [], menuMap: new Map() }

    const menus = await MenuItem.find({ _id: { $in: ids } })
        .select('ingredients isCombo comboItems')
        .lean()
    const menuMap = new Map(menus.map((m) => [String(m._id), m]))

    const comboChildIds = new Set()
    for (const m of menus) {
        if (m.isCombo && !(m.ingredients || []).length) {
            for (const c of m.comboItems || []) if (c.itemId) comboChildIds.add(String(c.itemId))
        }
    }
    const missing = [...comboChildIds].filter((id) => !menuMap.has(id))
    if (missing.length > 0) {
        const children = await MenuItem.find({ _id: { $in: missing } }).select('ingredients').lean()
        for (const c of children) menuMap.set(String(c._id), c)
    }

    const lines = []
    for (const it of orderItems) {
        const menu = menuMap.get(String(it.menuItemId))
        if (!menu) continue
        const qty = Number(it.quantity) || 1
        const options = (Array.isArray(it.customizations) ? it.customizations : []).flatMap((c) =>
            Array.isArray(c?.optionNames) ? c.optionNames : [],
        )
        if (menu.isCombo && !(menu.ingredients || []).length) {
            for (const c of menu.comboItems || []) {
                if (!c.itemId) continue
                lines.push({
                    menuId: String(c.itemId),
                    quantity: qty * (Number(c.quantity) || 1),
                    variantName: c.variantName || '',
                    options: [],
                })
            }
        } else {
            lines.push({
                menuId: String(it.menuItemId),
                quantity: qty,
                variantName: it.variantName || '',
                options,
            })
        }
    }
    return { lines, menuMap }
}

/** Auto-deducts recipe ingredients when an order (or extra items on an order) is placed. */
export async function deductInventoryForOrder(order, orderItems) {
    try {
        if (!order?._id || !Array.isArray(orderItems) || orderItems.length === 0) return
        const { lines, menuMap } = await expandOrderLines(orderItems)

        const deductions = []
        for (const line of lines) {
            const menu = menuMap.get(line.menuId)
            if (!menu?.ingredients?.length) continue
            const selectedVariant = normalizeName(line.variantName)
            const selectedOptions = new Set(line.options.map(normalizeName))

            for (const ing of menu.ingredients) {
                const reqVariant = normalizeName(ing.variantName)
                if (reqVariant && reqVariant !== selectedVariant) continue
                const reqOption = normalizeName(ing.customizationOption)
                if (reqOption && !selectedOptions.has(reqOption)) continue
                const rawNeeded = (Number(ing.quantityPerUnit) || 0) * line.quantity
                if (rawNeeded > 0) {
                    deductions.push({
                        invId: String(ing.inventoryItemId),
                        name: ing.name || '',
                        rawNeeded,
                        unit: ing.unit || '',
                    })
                }
            }
        }
        if (deductions.length === 0) return

        // Resolve stock items in *this order's branch*. If a dish was linked to another
        // branch's item, fall back to the item with the same name in this branch.
        const ids = [...new Set(deductions.map((d) => d.invId))]
        const direct = await InventoryItem.find({
            _id: { $in: ids },
            branchId: order.branchId,
            isActive: true,
        })
        const invMap = new Map(direct.map((i) => [String(i._id), i]))
        const unresolved = ids.filter((id) => !invMap.has(id))
        if (unresolved.length > 0) {
            const foreign = await InventoryItem.find({ _id: { $in: unresolved } })
                .select('name')
                .lean()
            const names = foreign.map((f) => f.name)
            if (names.length > 0) {
                const local = await InventoryItem.find({
                    adminId: order.adminId,
                    branchId: order.branchId,
                    isActive: true,
                    name: { $in: names.map((n) => new RegExp(`^${escapeRegExp(n)}$`, 'i')) },
                })
                for (const f of foreign) {
                    const match = local.find((l) => normalizeName(l.name) === normalizeName(f.name))
                    if (match) invMap.set(String(f._id), match)
                }
            }
        }

        const totals = new Map()
        for (const d of deductions) {
            const item = invMap.get(d.invId)
            if (!item) continue
            const inItemUnits = convertToItemUnits(d.rawNeeded, d.unit, item)
            if (inItemUnits <= 0) continue
            const key = String(item._id)
            const prev = totals.get(key) ?? { item, qty: 0 }
            prev.qty = round3(prev.qty + inItemUnits)
            totals.set(key, prev)
        }

        const touched = []
        for (const { item, qty } of totals.values()) {
            const res = await moveStock({
                item,
                type: 'order_deduction',
                delta: -qty,
                note: `Order ${order.orderNumber || ''}`.trim(),
                performedByName: 'Auto (Order)',
                orderId: order._id,
            })
            if (res) touched.push(item._id)
        }
        if (touched.length > 0) {
            await syncMenuAvailability(order.adminId, order.branchId, touched)
        }
    } catch (err) {
        // Never fail order placement on inventory deduction errors
        console.error('[inventory] deduction failed:', err?.message)
    }
}

/** Restores deducted recipe ingredients if an order is cancelled (only once per order). */
export async function restoreInventoryForOrder(order) {
    try {
        if (!order?._id) return
        const already = await InventoryTransaction.exists({ orderId: order._id, type: 'order_restore' })
        if (already) return

        const txns = await InventoryTransaction.find({
            orderId: order._id,
            type: 'order_deduction',
        }).lean()
        if (txns.length === 0) return

        const totals = new Map()
        for (const t of txns) {
            const key = String(t.inventoryItemId)
            totals.set(key, round3((totals.get(key) || 0) + Math.abs(Number(t.quantityDelta) || 0)))
        }

        const touched = []
        for (const [invId, qty] of totals.entries()) {
            if (qty <= 0) continue
            const item = await InventoryItem.findById(invId)
            if (!item) continue
            const res = await moveStock({
                item,
                type: 'order_restore',
                delta: qty,
                note: `Cancelled ${order.orderNumber || ''}`.trim(),
                performedByName: 'Auto (Order)',
                orderId: order._id,
            })
            if (res) touched.push(item._id)
        }
        if (touched.length > 0) {
            await syncMenuAvailability(order.adminId, order.branchId, touched)
        }
    } catch (err) {
        console.error('[inventory] restore failed:', err?.message)
    }
}

/* -------------------------------------------------------------------
   Staff Expenses & Cash Advances Ledger
-------------------------------------------------------------------- */

export async function listInventoryExpenses(adminId, query = {}, actorBranchId = null) {
    const branch = await resolveInventoryBranch(adminId, query.branchId, actorBranchId)
    const filter = { adminId, branchId: branch._id }
    if (query.status === 'pending' || query.status === 'settled') {
        filter.status = query.status
    }
    if (typeof query.category === 'string' && query.category && query.category !== 'all') {
        filter.category = query.category
    }

    const [expenses, staffList, allBranchExpenses] = await Promise.all([
        InventoryExpense.find(filter).sort({ createdAt: -1 }).limit(100).lean(),
        BranchStaff.find({ adminId, branchId: branch._id })
            .select('name role status')
            .sort({ name: 1 })
            .lean(),
        InventoryExpense.find({ adminId, branchId: branch._id })
            .select('amount status category')
            .lean(),
    ])

    const pendingTotal = round2(
        allBranchExpenses
            .filter((e) => e.status === 'pending')
            .reduce((sum, e) => sum + (Number(e.amount) || 0), 0),
    )
    const settledTotal = round2(
        allBranchExpenses
            .filter((e) => e.status === 'settled')
            .reduce((sum, e) => sum + (Number(e.amount) || 0), 0),
    )
    const customExpenseCategories = allBranchExpenses
        .map((e) => e.category)
        .filter((c) => typeof c === 'string' && c.trim())
    const categories = Array.from(
        new Set([...DEFAULT_EXPENSE_CATEGORIES, ...customExpenseCategories]),
    )

    return {
        categories,
        summary: {
            pendingTotal,
            settledTotal,
            allTotal: round2(pendingTotal + settledTotal),
        },
        staff: staffList.map((s) => ({
            id: String(s._id),
            name: s.name,
            role: s.role,
        })),
        expenses: expenses.map((e) => ({
            id: String(e._id),
            staffId: e.staffId ? String(e.staffId) : null,
            staffName: e.staffName,
            staffRole: e.staffRole || '',
            category: e.category || 'Personal Expense',
            amount: round2(e.amount),
            status: e.status || 'pending',
            note: e.note || '',
            recordedByName: e.recordedByName || 'Admin',
            settledAt: e.settledAt || null,
            settledByName: e.settledByName || '',
            settlementMethod: e.settlementMethod || '',
            salaryMonth: e.salaryMonth || '',
            createdAt: e.createdAt,
        })),
    }
}

export async function createInventoryExpense(
    adminId,
    body = {},
    actorBranchId = null,
    actorName = 'Admin',
) {
    const branch = await resolveInventoryBranch(adminId, body.branchId, actorBranchId)
    const amount = round2(Number(body.amount))
    if (Number.isNaN(amount) || amount <= 0) {
        throw new HttpError(400, 'Enter a valid expense amount greater than 0.')
    }

    let staffId = null
    let staffName = typeof body.staffName === 'string' ? body.staffName.trim().slice(0, 100) : ''
    let staffRole = typeof body.staffRole === 'string' ? body.staffRole.trim().slice(0, 60) : ''

    if (body.staffId) {
        assertObjectId(body.staffId, 'staffId')
        const staff = await BranchStaff.findOne({
            _id: body.staffId,
            adminId,
            branchId: branch._id,
        }).lean()
        if (staff) {
            staffId = staff._id
            staffName = staffName || staff.name
            staffRole = staffRole || staff.role
        }
    }

    if (!staffName) {
        throw new HttpError(400, 'Staff or recipient name is required.')
    }

    const category = sanitizeCategory(body.category, 'Personal Expense')
    const expense = await InventoryExpense.create({
        adminId,
        branchId: branch._id,
        staffId,
        staffName,
        staffRole,
        category,
        amount,
        status: body.status === 'settled' ? 'settled' : 'pending',
        note: String(body.note ?? '').trim().slice(0, 300),
        recordedByName: actorName,
        ...(body.status === 'settled'
            ? { settledAt: new Date(), settledByName: actorName }
            : {}),
    })

    return {
        id: String(expense._id),
        staffName: expense.staffName,
        staffRole: expense.staffRole,
        category: expense.category,
        amount: expense.amount,
        status: expense.status,
        note: expense.note,
        recordedByName: expense.recordedByName,
        createdAt: expense.createdAt,
    }
}

export async function settleInventoryExpense(
    adminId,
    expenseId,
    actorBranchId = null,
    actorName = 'Admin',
    body = {},
) {
    assertObjectId(expenseId, 'expenseId')
    const expense = await InventoryExpense.findOne({
        _id: expenseId,
        adminId,
        ...(actorBranchId ? { branchId: actorBranchId } : {}),
    })
    if (!expense) throw new HttpError(404, 'Expense record not found.')

    expense.status = expense.status === 'settled' ? 'pending' : 'settled'
    const settled = expense.status === 'settled'
    expense.settledAt = settled ? new Date() : null
    expense.settledByName = settled ? actorName : ''
    expense.settlementMethod = settled
        ? body.method === 'salary_deduction'
            ? 'salary_deduction'
            : 'cash_returned'
        : ''
    expense.salaryMonth =
        settled && expense.settlementMethod === 'salary_deduction' && /^\d{4}-\d{2}$/.test(String(body.salaryMonth || ''))
            ? body.salaryMonth
            : ''
    await expense.save()
    return {
        id: String(expense._id),
        status: expense.status,
        settlementMethod: expense.settlementMethod,
        salaryMonth: expense.salaryMonth,
    }
}

export async function deleteInventoryExpense(adminId, expenseId, actorBranchId = null) {
    assertObjectId(expenseId, 'expenseId')
    const res = await InventoryExpense.deleteOne({
        _id: expenseId,
        adminId,
        ...(actorBranchId ? { branchId: actorBranchId } : {}),
    })
    if (res.deletedCount === 0) throw new HttpError(404, 'Expense record not found.')
}
