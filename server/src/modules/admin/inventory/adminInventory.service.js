import AdminSetting from '../../../models/admin/adminSetting.model.js'
import Branch from '../../../models/admin/branch.model.js'
import BranchStaff from '../../../models/admin/branchStaff.model.js'
import InventoryExpense, {
    DEFAULT_EXPENSE_CATEGORIES,
} from '../../../models/admin/inventoryExpense.model.js'
import InventoryItem, {
    INVENTORY_CATEGORIES,
    INVENTORY_UNITS,
} from '../../../models/admin/inventoryItem.model.js'
import InventoryTransaction from '../../../models/admin/inventoryTransaction.model.js'
import MenuItem from '../../../models/admin/menuItem.model.js'
import Notification from '../../../models/admin/notification.model.js'
import { assertObjectId, escapeRegExp, HttpError } from '../../../utils/http.js'

function round3(n) {
    return Math.round((Number(n) || 0) * 1000) / 1000
}

function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100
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

async function resolveInventoryBranch(adminId, requestedBranchId, actorBranchId = null) {
    const targetId = actorBranchId || requestedBranchId
    if (targetId) {
        assertObjectId(targetId, 'branchId')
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

async function maybeNotifyLowStock({ adminId, branchId, item }) {
    if (item.currentStock > item.minStock) return
    const setting = await AdminSetting.findOne({ adminId }).select('notifications.events.lowInventory').lean()
    if (setting?.notifications?.events?.lowInventory === false) return

    await Notification.create({
        adminId,
        branchId,
        eventType: 'low_inventory',
        targetRoles: ['owner', 'branch_manager', 'kitchen'],
        title: `Low Stock: ${item.name}`,
        message: `${item.name} is at ${round3(item.currentStock)} ${item.unit} (min: ${item.minStock} ${item.unit}).`,
    }).catch(() => {})
}

export async function getInventoryOverview(adminId, query = {}, actorBranchId = null) {
    const branch = await resolveInventoryBranch(adminId, query.branchId, actorBranchId)
    const branches = actorBranchId
        ? [branch]
        : await Branch.find({ adminId })
              .sort({ isMainBranch: -1, createdAt: 1 })
              .select('name isMainBranch')
              .lean()

    const filter = { adminId, branchId: branch._id, isActive: true }
    if (typeof query.category === 'string' && query.category && query.category !== 'all') {
        filter.category = query.category
    }
    if (typeof query.search === 'string' && query.search.trim()) {
        const rx = new RegExp(escapeRegExp(query.search.trim()), 'i')
        filter.$or = [{ name: rx }, { sku: rx }, { supplierName: rx }]
    }

    const allBranchItems = await InventoryItem.find({
        adminId,
        branchId: branch._id,
        isActive: true,
    })
        .sort({ name: 1 })
        .lean()

    let items = await InventoryItem.find(filter).sort({ name: 1 })
    let clientItems = items.map((i) => i.toClient())

    if (query.lowStockOnly === 'true') {
        clientItems = clientItems.filter((i) => i.isLowStock)
    }

    const totalItems = allBranchItems.length
    const lowStockCount = allBranchItems.filter(
        (i) => (Number(i.currentStock) || 0) <= (Number(i.minStock) || 0),
    ).length
    const outOfStockCount = allBranchItems.filter(
        (i) => (Number(i.currentStock) || 0) <= 0,
    ).length
    const totalStockValue = round2(
        allBranchItems.reduce(
            (sum, i) => sum + (Number(i.currentStock) || 0) * (Number(i.costPerUnit) || 0),
            0,
        ),
    )

    // Category valuation breakdown
    const categoryTotals = new Map()
    for (const i of allBranchItems) {
        const cat = i.category || 'Other'
        const val = (Number(i.currentStock) || 0) * (Number(i.costPerUnit) || 0)
        const prev = categoryTotals.get(cat) ?? { category: cat, itemCount: 0, value: 0 }
        prev.itemCount += 1
        prev.value = round2(prev.value + val)
        categoryTotals.set(cat, prev)
    }

    const customCategories = allBranchItems
        .map((i) => i.category)
        .filter((c) => typeof c === 'string' && c.trim())
    const mergedCategories = Array.from(
        new Set([...INVENTORY_CATEGORIES, ...customCategories]),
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
        summary: {
            totalItems,
            lowStockCount,
            outOfStockCount,
            totalStockValue,
        },
        categoryBreakdown: [...categoryTotals.values()].sort((a, b) => b.value - a.value),
        items: clientItems,
    }
}

export async function createInventoryItem(
    adminId,
    body = {},
    actorBranchId = null,
    actorName = 'Admin',
) {
    const branch = await resolveInventoryBranch(adminId, body.branchId, actorBranchId)
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : ''
    if (!name) throw new HttpError(400, 'Item name is required.')

    const category = sanitizeCategory(body.category, 'Other')
    const unit = INVENTORY_UNITS.includes(body.unit) ? body.unit : 'kg'
    const rawPackSize = Number(body.packSize)
    const packSize = !Number.isNaN(rawPackSize) && rawPackSize > 0 ? round3(rawPackSize) : 1
    const packUnit = INVENTORY_UNITS.includes(body.packUnit) ? body.packUnit : ''
    const initialStock = Math.max(0, round3(Number(body.currentStock) || 0))
    const minStock = Math.max(0, round3(Number(body.minStock) || 0))
    const costPerUnit = Math.max(0, round2(Number(body.costPerUnit) || 0))

    const existing = await InventoryItem.findOne({
        adminId,
        branchId: branch._id,
        name: new RegExp(`^${escapeRegExp(name)}$`, 'i'),
        isActive: true,
    })
    if (existing) {
        throw new HttpError(409, `"${name}" already exists in this branch inventory.`)
    }

    const item = await InventoryItem.create({
        adminId,
        branchId: branch._id,
        name,
        sku: String(body.sku ?? '').trim().slice(0, 40),
        category,
        unit,
        packSize,
        packUnit,
        currentStock: initialStock,
        minStock,
        costPerUnit,
        supplierName: String(body.supplierName ?? '').trim().slice(0, 100),
        supplierPhone: String(body.supplierPhone ?? '').trim().slice(0, 20),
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
            unitCost: costPerUnit,
            totalCost: round2(initialStock * costPerUnit),
            note: 'Opening stock',
            performedByName: actorName,
        })
    }

    return item.toClient()
}

export async function updateInventoryItem(adminId, itemId, body = {}, actorBranchId = null) {
    assertObjectId(itemId, 'itemId')
    const item = await InventoryItem.findOne({
        _id: itemId,
        adminId,
        ...(actorBranchId ? { branchId: actorBranchId } : {}),
    })
    if (!item) throw new HttpError(404, 'Inventory item not found.')

    if (body.name !== undefined) {
        const name = String(body.name ?? '').trim().slice(0, 120)
        if (!name) throw new HttpError(400, 'Item name cannot be empty.')
        item.name = name
    }
    if (body.sku !== undefined) item.sku = String(body.sku ?? '').trim().slice(0, 40)
    if (body.category !== undefined) {
        item.category = sanitizeCategory(body.category, item.category || 'Other')
    }
    if (body.unit !== undefined && INVENTORY_UNITS.includes(body.unit)) {
        item.unit = body.unit
    }
    if (body.packSize !== undefined) {
        const ps = Number(body.packSize)
        item.packSize = !Number.isNaN(ps) && ps > 0 ? round3(ps) : 1
    }
    if (body.packUnit !== undefined) {
        item.packUnit = INVENTORY_UNITS.includes(body.packUnit) ? body.packUnit : ''
    }
    if (body.minStock !== undefined) item.minStock = Math.max(0, round3(Number(body.minStock) || 0))
    if (body.costPerUnit !== undefined) {
        item.costPerUnit = Math.max(0, round2(Number(body.costPerUnit) || 0))
    }
    if (body.supplierName !== undefined) {
        item.supplierName = String(body.supplierName ?? '').trim().slice(0, 100)
    }
    if (body.supplierPhone !== undefined) {
        item.supplierPhone = String(body.supplierPhone ?? '').trim().slice(0, 20)
    }

    await item.save()
    return item.toClient()
}

export async function adjustInventoryStock(
    adminId,
    itemId,
    body = {},
    actorBranchId = null,
    actorName = 'Staff',
) {
    assertObjectId(itemId, 'itemId')
    const type = ['restock', 'usage', 'wastage', 'adjustment'].includes(body.type)
        ? body.type
        : null
    if (!type) throw new HttpError(400, 'Invalid stock movement type.')

    const rawQty = Number(body.quantity)
    if (Number.isNaN(rawQty) || rawQty <= 0) {
        throw new HttpError(400, 'Quantity must be greater than zero.')
    }

        const item = await InventoryItem.findOne({
        _id: itemId,
        adminId,
        ...(actorBranchId ? { branchId: actorBranchId } : {}),
    })
    if (!item) throw new HttpError(404, 'Inventory item not found.')

    const convertedQty =
        body.unit && INVENTORY_UNITS.includes(body.unit)
            ? convertToItemUnits(rawQty, body.unit, item)
            : round3(rawQty)

    const previousStock = round3(item.currentStock)
    let delta = 0
    if (type === 'restock') {
        delta = convertedQty
        item.lastRestockedAt = new Date()
    } else if (type === 'usage' || type === 'wastage') {
        delta = -round3(Math.min(convertedQty, previousStock))
    } else if (type === 'adjustment') {
        // Set exact stock level when adjusting
        delta = round3(convertedQty - previousStock)
    }

    const newStock = Math.max(0, round3(previousStock + delta))
    item.currentStock = newStock
    if (body.unitCost !== undefined && body.unitCost !== '') {
        item.costPerUnit = Math.max(0, round2(Number(body.unitCost) || 0))
    }
    await item.save()

    await InventoryTransaction.create({
        adminId,
        branchId: item.branchId,
        inventoryItemId: item._id,
        itemName: item.name,
        unit: item.unit,
        type,
        quantityDelta: delta,
        previousStock,
        newStock,
        unitCost: item.costPerUnit,
        totalCost: round2(Math.abs(delta) * item.costPerUnit),
        note: String(body.note ?? '').trim().slice(0, 250),
        performedByName: actorName,
    })

    if (delta < 0) {
        await maybeNotifyLowStock({ adminId, branchId: item.branchId, item })
    }

    return item.toClient()
}

export async function deleteInventoryItem(adminId, itemId, actorBranchId = null) {
    assertObjectId(itemId, 'itemId')
    const res = await InventoryItem.deleteOne({
        _id: itemId,
        adminId,
        ...(actorBranchId ? { branchId: actorBranchId } : {}),
    })
    if (res.deletedCount === 0) throw new HttpError(404, 'Inventory item not found.')
    await InventoryTransaction.deleteMany({ inventoryItemId: itemId })
}

export async function getInventoryTransactions(adminId, query = {}, actorBranchId = null) {
    const branch = await resolveInventoryBranch(adminId, query.branchId, actorBranchId)
    const filter = { adminId, branchId: branch._id }
    if (typeof query.type === 'string' && query.type && query.type !== 'all') {
        filter.type = query.type
    }

    const transactions = await InventoryTransaction.find(filter)
        .sort({ createdAt: -1 })
        .limit(100)
        .lean()

    // Usage & wastage summary (last 30 days)
    const thirtyDaysAgo = new Date()
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)

    const usageSummary = await InventoryTransaction.aggregate([
        {
            $match: {
                adminId,
                branchId: branch._id,
                createdAt: { $gte: thirtyDaysAgo },
                type: { $in: ['usage', 'wastage', 'order_deduction', 'restock'] },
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
                        $cond: [
                            { $in: ['$type', ['usage', 'order_deduction']] },
                            { $abs: '$quantityDelta' },
                            0,
                        ],
                    },
                },
                wasted: {
                    $sum: {
                        $cond: [{ $eq: ['$type', 'wastage'] }, { $abs: '$quantityDelta' }, 0],
                    },
                },
                wastageCost: {
                    $sum: { $cond: [{ $eq: ['$type', 'wastage'] }, '$totalCost', 0] },
                },
            },
        },
        { $sort: { used: -1, wasted: -1 } },
        { $limit: 20 },
    ])

    return {
        transactions: transactions.map((t) => ({
            id: String(t._id),
            itemName: t.itemName,
            unit: t.unit,
            type: t.type,
            quantityDelta: t.quantityDelta,
            previousStock: t.previousStock,
            newStock: t.newStock,
            totalCost: t.totalCost,
            note: t.note,
            performedByName: t.performedByName,
            createdAt: t.createdAt,
        })),
        usageSummary: usageSummary.map((u) => ({
            itemName: u._id,
            unit: u.unit,
            restocked: round3(u.restocked),
            used: round3(u.used),
            wasted: round3(u.wasted),
            wastageCost: round2(u.wastageCost),
        })),
    }
}

/** Auto-deducts recipe ingredients when an order is placed */
export async function deductInventoryForOrder(order, orderItems) {
    try {
        if (!order || !Array.isArray(orderItems) || orderItems.length === 0) return
        const menuIds = orderItems.map((it) => it.menuItemId).filter(Boolean)
        if (menuIds.length === 0) return

        const dbMenus = await MenuItem.find({ _id: { $in: menuIds } })
            .select('ingredients')
            .lean()
        const menuMap = new Map(dbMenus.map((m) => [String(m._id), m]))

        const deductions = []
        for (const it of orderItems) {
            const menu = menuMap.get(String(it.menuItemId))
            if (!menu?.ingredients?.length) continue
            const qty = Number(it.quantity) || 1
            const selectedVariant = String(it.variantName || '').trim().toLowerCase()
            const selectedOptions = new Set(
                (Array.isArray(it.customizations) ? it.customizations : []).flatMap((c) =>
                    Array.isArray(c?.optionNames)
                        ? c.optionNames.map((n) => String(n || '').trim().toLowerCase())
                        : [],
                ),
            )

            for (const ing of menu.ingredients) {
                const reqVariant = String(ing.variantName || '').trim().toLowerCase()
                if (reqVariant && reqVariant !== selectedVariant) continue

                const reqOption = String(ing.customizationOption || '').trim().toLowerCase()
                if (reqOption && !selectedOptions.has(reqOption)) continue

                const invId = String(ing.inventoryItemId)
                const rawNeeded = (Number(ing.quantityPerUnit) || 0) * qty
                if (rawNeeded > 0) {
                    deductions.push({
                        invId,
                        rawNeeded,
                        unit: ing.unit || '',
                    })
                }
            }
        }

        const itemIds = Array.from(new Set(deductions.map((d) => d.invId)))
        if (itemIds.length === 0) return

        const invItems = await InventoryItem.find({
            _id: { $in: itemIds },
            branchId: order.branchId,
        })
        const invMap = new Map(invItems.map((i) => [String(i._id), i]))

        const aggregatedByInvId = new Map()
        for (const d of deductions) {
            const item = invMap.get(d.invId)
            if (!item) continue
            const inItemUnits = convertToItemUnits(d.rawNeeded, d.unit, item)
            if (inItemUnits > 0) {
                aggregatedByInvId.set(
                    d.invId,
                    round3((aggregatedByInvId.get(d.invId) || 0) + inItemUnits),
                )
            }
        }

        for (const [invId, needed] of aggregatedByInvId.entries()) {
            const item = invMap.get(invId)
            if (!item) continue
            const prev = round3(item.currentStock)
            const actualDelta = -round3(Math.min(needed, prev))
            if (actualDelta === 0) continue
            item.currentStock = Math.max(0, round3(prev + actualDelta))
            await item.save()

            await InventoryTransaction.create({
                adminId: order.adminId,
                branchId: order.branchId,
                inventoryItemId: item._id,
                itemName: item.name,
                unit: item.unit,
                type: 'order_deduction',
                quantityDelta: actualDelta,
                previousStock: prev,
                newStock: item.currentStock,
                unitCost: item.costPerUnit,
                totalCost: round2(Math.abs(actualDelta) * item.costPerUnit),
                orderId: order._id,
                note: `Order ${order.orderNumber}`,
                performedByName: 'Order System',
            })

            await maybeNotifyLowStock({
                adminId: order.adminId,
                branchId: order.branchId,
                item,
            })
        }
    } catch {
        // Never fail order placement on inventory deduction errors
    }
}

/** Restores deducted recipe ingredients if an order is cancelled */
export async function restoreInventoryForOrder(order) {
    try {
        if (!order?._id) return
        const txns = await InventoryTransaction.find({
            orderId: order._id,
            type: 'order_deduction',
        }).lean()
        if (txns.length === 0) return

        for (const t of txns) {
            const restoreQty = Math.abs(Number(t.quantityDelta) || 0)
            if (restoreQty <= 0) continue
            const item = await InventoryItem.findById(t.inventoryItemId)
            if (!item) continue
            const prev = round3(item.currentStock)
            item.currentStock = round3(prev + restoreQty)
            await item.save()

            await InventoryTransaction.create({
                adminId: order.adminId,
                branchId: order.branchId,
                inventoryItemId: item._id,
                itemName: item.name,
                unit: item.unit,
                type: 'order_restore',
                quantityDelta: restoreQty,
                previousStock: prev,
                newStock: item.currentStock,
                unitCost: item.costPerUnit,
                totalCost: round2(restoreQty * item.costPerUnit),
                orderId: order._id,
                note: `Cancelled ${order.orderNumber}`,
                performedByName: 'Order System',
            })
        }
    } catch {
        // Never block order cancellation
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
) {
    assertObjectId(expenseId, 'expenseId')
    const expense = await InventoryExpense.findOne({
        _id: expenseId,
        adminId,
        ...(actorBranchId ? { branchId: actorBranchId } : {}),
    })
    if (!expense) throw new HttpError(404, 'Expense record not found.')

    expense.status = expense.status === 'settled' ? 'pending' : 'settled'
    expense.settledAt = expense.status === 'settled' ? new Date() : null
    expense.settledByName = expense.status === 'settled' ? actorName : ''
    await expense.save()
    return { id: String(expense._id), status: expense.status }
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
