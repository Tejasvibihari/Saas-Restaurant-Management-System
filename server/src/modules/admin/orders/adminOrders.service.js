import AdminSetting from '../../../models/admin/adminSetting.model.js'
import Branch from '../../../models/admin/branch.model.js'
import MenuCategory from '../../../models/admin/menuCategory.model.js'
import MenuItem from '../../../models/admin/menuItem.model.js'
import Order from '../../../models/admin/order.model.js'
import Table from '../../../models/admin/table.model.js'
import { computeOrderCharges, generateInvoiceForOrder } from '../../../services/billing.service.js'
import { deductInventoryForOrder, restoreInventoryForOrder } from '../inventory/adminInventory.service.js'
import { assertObjectId, HttpError } from '../../../utils/http.js'
import { emitOrderNotification } from '../notifications/adminNotifications.service.js'

const VALID_STATUSES = [
    'placed',
    'preparing',
    'ready',
    'served',
    'completed',
    'cancelled',
]

export async function listOrders(adminId, branchId, query = {}, actorBranchId = null) {
    const targetBranchId = actorBranchId || branchId
    const filter = { adminId }
    if (targetBranchId) {
        assertObjectId(targetBranchId, 'branchId')
        filter.branchId = targetBranchId
    }

    if (query.status && query.status !== 'all') {
        if (query.status === 'active') {
            filter.status = { $in: ['placed', 'preparing', 'ready', 'served'] }
        } else if (VALID_STATUSES.includes(query.status)) {
            filter.status = query.status
        }
    }

    const orders = await Order.find(filter).sort({ createdAt: -1 }).limit(100).lean()
    return orders.map((o) => ({
        ...o,
        id: String(o._id),
        branchId: String(o.branchId),
        tableId: String(o.tableId),
    }))
}

export async function listBranchCustomers(
    adminId,
    branchId,
    query = {},
    actorBranchId = null,
) {
    const targetBranchId = actorBranchId || branchId
    const match = {
        adminId,
        customerPhone: { $exists: true, $ne: '' },
    }
    if (targetBranchId) {
        assertObjectId(targetBranchId, 'branchId')
        match.branchId = (await Branch.findById(targetBranchId).select('_id'))?._id || targetBranchId
    }

    const customers = await Order.aggregate([
        { $match: match },
        { $sort: { createdAt: -1 } },
        {
            $group: {
                _id: '$customerPhone',
                customerName: { $first: '$customerName' },
                customerPhone: { $first: '$customerPhone' },
                orderCount: { $sum: 1 },
                totalSpent: {
                    $sum: {
                        $cond: [
                            { $ne: ['$status', 'cancelled'] },
                            '$totalAmount',
                            0,
                        ],
                    },
                },
                lastOrderAt: { $max: '$createdAt' },
            },
        },
        { $sort: { orderCount: -1, lastOrderAt: -1 } },
    ])

    const search = typeof query.search === 'string' ? query.search.trim().toLowerCase() : ''
    if (!search) return customers

    return customers.filter(
        (c) =>
            (c.customerName || '').toLowerCase().includes(search) ||
            (c.customerPhone || '').toLowerCase().includes(search),
    )
}

/* ---- Order / payment state machine (BUG-009) ---------------------------------------------
   Kitchen flow: placed → preparing → ready → served → completed (forward, steps may be skipped).
   Owner / manager may move ONE step back to undo a mis-click. completed and cancelled are final.
   Cancelling a paid (or verification-pending) order, and anything that marks a bill paid,
   needs a payment collector (owner, manager, billing.collect). */
const ORDER_FLOW = ['placed', 'preparing', 'ready', 'served', 'completed']
const FINAL_STATUSES = new Set(['completed', 'cancelled'])
const toSerialized = (order) => ({
    ...order.toObject(),
    id: String(order._id),
    branchId: String(order.branchId),
    tableId: String(order.tableId),
})

/** Throws HttpError when `order` may not move to `nextStatus`. Returns false for a no-op (same status). */
export function assertStatusTransition(order, nextStatus, { canStepBack = false, canCollectPayment = false, markPaid = false } = {}) {
    const current = order.status
    if (markPaid && (nextStatus === 'cancelled' || current === 'cancelled')) {
        throw new HttpError(400, 'A cancelled order cannot be marked as paid.')
    }
    if (nextStatus === current) return false
    if (FINAL_STATUSES.has(current)) {
        throw new HttpError(400, `This order is already ${current} and can no longer change status.`)
    }
    if (nextStatus === 'cancelled') {
        if (['paid', 'verification_pending'].includes(order.paymentStatus) && !canCollectPayment) {
            throw new HttpError(403, 'This order has a payment. Only a cashier or manager can cancel it.')
        }
        return true
    }
    const from = ORDER_FLOW.indexOf(current)
    const to = ORDER_FLOW.indexOf(nextStatus)
    if (to > from) return true
    if (to === from - 1 && nextStatus !== 'completed') {
        if (!canStepBack) {
            throw new HttpError(403, 'Only the owner or a branch manager can move an order back a step.')
        }
        return true
    }
    throw new HttpError(400, `An order cannot move from ${current} back to ${nextStatus}.`)
}

export async function updateOrderStatus(
    adminId,
    orderId,
    body = {},
    actorBranchId = null,
    actorName = 'Staff',
    { canCollectPayment = false, canStepBack = false } = {},
) {
    assertObjectId(orderId, 'orderId')
    const nextStatus = body.status
    if (!VALID_STATUSES.includes(nextStatus)) {
        throw new HttpError(400, 'Invalid order status.')
    }

    const order = await Order.findOne({
        _id: orderId,
        adminId,
        ...(actorBranchId ? { branchId: actorBranchId } : {}),
    })
    if (!order) throw new HttpError(404, 'Order not found.')

    // Marking a bill paid (explicitly, or by closing an unpaid pay-at-desk order) needs billing.collect.
    if (!canCollectPayment) {
        if (body.markPaid === true) {
            throw new HttpError(403, 'Only staff who can collect payments can mark an order as paid.')
        }
        if (nextStatus === 'completed' && order.paymentMode === 'pay_at_desk' && order.paymentStatus !== 'paid') {
            throw new HttpError(403, 'This bill is unpaid. A cashier or manager must collect the payment before the order is completed.')
        }
    }

    const markPaid = body.markPaid === true
    const changes = assertStatusTransition(order, nextStatus, { canStepBack, canCollectPayment, markPaid })
    // Same status and nothing to pay: nothing to do (no repeat notifications or inventory moves).
    if (!changes && !(markPaid && order.paymentStatus !== 'paid')) {
        return toSerialized(order)
    }

    order.status = nextStatus

    const branch = await Branch.findById(order.branchId).lean()

    if (markPaid && order.paymentStatus !== 'paid') {
        order.paymentStatus = 'paid'
        order.paidAt = new Date()
        order.confirmedByName = actorName
        await generateInvoiceForOrder(order, adminId, branch)
    }

    if (nextStatus === 'completed' || nextStatus === 'cancelled') {
        if (nextStatus === 'completed' && order.paymentMode === 'pay_at_desk') {
            order.paymentStatus = 'paid'
            order.paidAt = order.paidAt || new Date()
            order.confirmedByName = order.confirmedByName || actorName
            await generateInvoiceForOrder(order, adminId, branch)
        }
        order.sessionClosed = true
    }

    await order.save()

    if (branch && nextStatus === 'cancelled') {
        await restoreInventoryForOrder(order)
        await emitOrderNotification({
            adminId,
            branch,
            orderId: order._id,
            eventType: 'order_cancelled',
            title: `Order ${order.orderNumber} Cancelled`,
            message: `${order.orderType === 'takeaway' ? 'Takeaway' : `Table ${order.tableNumber}`} order was cancelled.`,
        })
    }

    return {
        ...order.toObject(),
        id: String(order._id),
        branchId: String(order.branchId),
        tableId: String(order.tableId),
    }
}

export async function verifyOrderPayment(
    adminId,
    orderId,
    action,
    actorBranchId = null,
    actorName = 'Manager',
) {
    assertObjectId(orderId, 'orderId')
    const order = await Order.findOne({
        _id: orderId,
        adminId,
        ...(actorBranchId ? { branchId: actorBranchId } : {}),
    })
    if (!order) throw new HttpError(404, 'Order not found.')
    if (!['confirm', 'reject'].includes(action)) {
        throw new HttpError(400, 'Action must be "confirm" or "reject".')
    }
    // BUG-009: a cancelled order is never revived as paid; a payment is confirmed once; only a
    // submitted payment can be rejected.
    if (order.status === 'cancelled') {
        throw new HttpError(400, 'This order was cancelled; its payment cannot be confirmed or rejected.')
    }
    if (action === 'confirm' && order.paymentStatus === 'paid') {
        throw new HttpError(400, 'This order is already paid.')
    }
    if (action === 'reject' && order.paymentStatus !== 'verification_pending') {
        throw new HttpError(400, 'There is no submitted payment to reject.')
    }

    const branch = await Branch.findById(order.branchId).lean()

    if (action === 'confirm') {
        order.paymentStatus = 'paid'
        order.paidAt = new Date()
        order.confirmedByName = actorName
        order.status = 'completed'
        order.sessionClosed = true
        await generateInvoiceForOrder(order, adminId, branch)
        await order.save()

        if (branch) {
            await emitOrderNotification({
                adminId,
                branch,
                orderId: order._id,
                eventType: 'payment_confirmed',
                title: `Payment Confirmed (${order.orderNumber})`,
                message: `₹${order.totalAmount} confirmed by ${actorName}. Session closed.`,
            })
        }
    } else if (action === 'reject') {
        order.paymentStatus = 'rejected'
        await order.save()
    } else {
        throw new HttpError(400, 'Action must be "confirm" or "reject".')
    }

    return {
        ...order.toObject(),
        id: String(order._id),
        branchId: String(order.branchId),
        tableId: String(order.tableId),
    }
}

function applyOfferPrice(price, discount) {
    if (!discount?.enabled || !discount.value) return price
    const now = new Date()
    if (discount.startsAt && now < new Date(discount.startsAt)) return price
    if (discount.endsAt && now > new Date(discount.endsAt)) return price
    if (discount.type === 'percentage') {
        return Math.max(0, Math.round(price * (1 - discount.value / 100)))
    }
    return Math.max(0, price - discount.value)
}

async function resolveTargetBranch(adminId, requestedBranchId, actorBranchId = null) {
    const targetId = actorBranchId || requestedBranchId
    if (targetId) {
        assertObjectId(String(targetId), 'branchId')
        const branch = await Branch.findOne({ _id: targetId, adminId }).lean()
        if (!branch) throw new HttpError(404, 'Branch not found.')
        return branch
    }
    const main =
        (await Branch.findOne({ adminId, isMainBranch: true }).lean()) ||
        (await Branch.findOne({ adminId }).sort({ createdAt: 1 }).lean())
    if (!main) throw new HttpError(404, 'No branch found for this restaurant.')
    return main
}

// "Popular" ranking for the POS menu. Counting every order a branch ever took
// got slower as order history grew and ran on each POS load (and every 4s on
// the table status screens), so it counts the last 60 days and is cached.
const POPULARITY_WINDOW_DAYS = 60
const POPULARITY_TTL_MS = 10 * 60 * 1000
const popularityCache = new Map() // branchId -> { at, map }

async function getItemPopularity(adminId, branchId) {
    const key = String(branchId)
    const hit = popularityCache.get(key)
    if (hit && Date.now() - hit.at < POPULARITY_TTL_MS) return hit.map

    const since = new Date(Date.now() - POPULARITY_WINDOW_DAYS * 24 * 60 * 60 * 1000)
    const rows = await Order.aggregate([
        {
            $match: {
                adminId,
                branchId,
                createdAt: { $gte: since },
                status: { $ne: 'cancelled' },
            },
        },
        { $project: { items: { menuItemId: 1, quantity: 1 } } },
        { $unwind: '$items' },
        { $group: { _id: '$items.menuItemId', count: { $sum: '$items.quantity' } } },
    ])
    const map = new Map(rows.map((r) => [String(r._id), r.count || 0]))
    popularityCache.set(key, { at: Date.now(), map })
    if (popularityCache.size > 2000) {
        popularityCache.delete(popularityCache.keys().next().value)
    }
    return map
}

/**
 * Tables, running orders and the menu for the POS screens.
 * `view`: "tables" (tables + running orders only: what the table status
 * screens poll), "menu" (categories + items only) or anything else for both.
 */
export async function getPosContext(adminId, branchId, actorBranchId = null, { view } = {}) {
    const wantTables = view !== 'menu'
    const wantMenu = view !== 'tables'

    const [branches, branch] = await Promise.all([
        Branch.find({
            adminId,
            ...(actorBranchId ? { _id: actorBranchId } : {}),
        })
            .select('name isMainBranch status')
            .sort({ isMainBranch: -1, createdAt: 1 })
            .lean(),
        resolveTargetBranch(adminId, branchId, actorBranchId),
    ])

    const [tables, activeOrders, categories, menuItems, freqMap] = await Promise.all([
        wantTables
            ? Table.find({ adminId, branchId: branch._id, orderType: 'dine_in' })
                  .select('tableNumber area capacity label status')
                  .sort({ tableNumber: 1 })
                  .lean()
            : [],
        wantTables
            ? Order.find({
                  adminId,
                  branchId: branch._id,
                  sessionClosed: false,
                  status: { $nin: ['completed', 'cancelled'] },
              })
                  .select('tableId orderNumber status totalAmount items customerName customerPhone createdAt')
                  .sort({ createdAt: -1 })
                  .lean()
            : [],
        wantMenu
            ? MenuCategory.find({ adminId, branchId: branch._id, isActive: { $ne: false } })
                  .select('name sortOrder')
                  .sort({ sortOrder: 1, name: 1 })
                  .lean()
            : [],
        wantMenu
            ? MenuItem.find({ adminId, branchId: branch._id, isAvailable: true })
                  .select(
                      'name description categoryId foodType price imageUrl variants customizationGroups discount isCombo',
                  )
                  .sort({ name: 1 })
                  .lean()
            : [],
        wantMenu ? getItemPopularity(branch.adminId, branch._id) : new Map(),
    ])

    const activeByTable = new Map()
    for (const o of activeOrders) {
        const key = String(o.tableId)
        if (!activeByTable.has(key)) {
            activeByTable.set(key, {
                id: String(o._id),
                orderNumber: o.orderNumber,
                status: o.status,
                totalAmount: o.totalAmount,
                itemCount: Array.isArray(o.items)
                    ? o.items.reduce((s, it) => s + (it.quantity || 1), 0)
                    : 0,
                items: Array.isArray(o.items)
                    ? o.items.map((it) => ({
                          name: it.name,
                          variantName: it.variantName || '',
                          customizations: it.customizations ?? [],
                          quantity: it.quantity || 1,
                          unitPrice: it.unitPrice ?? 0,
                          lineTotal: it.lineTotal ?? 0,
                          notes: it.notes || '',
                      }))
                    : [],
                createdAt: o.createdAt,
                customerName: o.customerName || '',
                customerPhone: o.customerPhone || '',
            })
        }
    }

    const availableTables = []
    const occupiedTables = []
    for (const t of tables) {
        if (t.status === 'inactive') continue
        const id = String(t._id)
        const activeOrder = activeByTable.get(id) || null
        const entry = {
            id,
            tableNumber: t.tableNumber,
            area: t.area || 'Main Hall',
            capacity: t.capacity || 4,
            label: t.label || '',
            status: activeOrder ? 'occupied' : 'available',
            activeOrder,
        }
        if (activeOrder) occupiedTables.push(entry)
        else availableTables.push(entry)
    }

    const catMap = new Map(categories.map((c) => [String(c._id), c.name]))

    const items = menuItems
        .map((it) => ({
            id: String(it._id),
            name: it.name,
            description: it.description || '',
            categoryId: it.categoryId ? String(it.categoryId) : '',
            category: it.categoryId ? catMap.get(String(it.categoryId)) || '' : '',
            foodType: it.foodType || 'veg',
            price: it.price ?? 0,
            imageUrl: it.imageUrl || '',
            variants: it.variants ?? [],
            customizationGroups: it.customizationGroups ?? [],
            discount: it.discount ?? null,
            isCombo: Boolean(it.isCombo),
            orderCount: freqMap.get(String(it._id)) || 0,
        }))
        .sort((a, b) => b.orderCount - a.orderCount || a.name.localeCompare(b.name))

    return {
        branches: branches.map((b) => ({
            id: String(b._id),
            name: b.name,
            isMainBranch: Boolean(b.isMainBranch),
        })),
        selectedBranch: {
            id: String(branch._id),
            name: branch.name,
        },
        view: wantTables && wantMenu ? 'full' : wantTables ? 'tables' : 'menu',
        ...(wantTables ? { availableTables, occupiedTables } : {}),
        ...(wantMenu
            ? {
                  categories: categories.map((c) => ({ id: String(c._id), name: c.name })),
                  items,
              }
            : {}),
    }
}

export async function createManualOrder(
    adminId,
    body = {},
    actorBranchId = null,
    actorName = 'Staff',
    canApplyDiscount = false,
) {
    const branch = await resolveTargetBranch(adminId, body.branchId, actorBranchId)
    assertObjectId(body.tableId, 'tableId')

    const table = await Table.findOne({
        _id: body.tableId,
        adminId,
        branchId: branch._id,
    }).lean()
    if (!table) throw new HttpError(404, 'Table not found in this branch.')

    const rawItems = Array.isArray(body.items) ? body.items : []
    if (rawItems.length === 0) {
        throw new HttpError(400, 'Add at least one dish to place an order.')
    }

    const menuItemIds = rawItems.map((entry) => entry.menuItemId).filter(Boolean)
    for (const id of menuItemIds) assertObjectId(id, 'menuItemId')

    const dbItems = await MenuItem.find({
        _id: { $in: menuItemIds },
        adminId,
        branchId: branch._id,
    }).lean()
    const itemMap = new Map(dbItems.map((it) => [String(it._id), it]))

    const normalizedItems = []
    for (const entry of rawItems) {
        const dbItem = itemMap.get(String(entry.menuItemId))
        if (!dbItem) {
            throw new HttpError(404, 'One or more selected dishes do not exist in this branch.')
        }
        if (dbItem.isAvailable === false) {
            throw new HttpError(400, `"${dbItem.name}" is currently out of stock.`)
        }

        const quantity = Math.min(99, Math.max(1, parseInt(entry.quantity, 10) || 1))
        let basePrice = dbItem.price ?? 0
        let variantName = ''

        if (Array.isArray(dbItem.variants) && dbItem.variants.length > 0) {
            const chosenVariant =
                dbItem.variants.find((v) => v.name === entry.variantName) ||
                dbItem.variants.find((v) => v.isDefault) ||
                dbItem.variants[0]
            if (chosenVariant.isAvailable === false) {
                throw new HttpError(
                    400,
                    `"${dbItem.name} (${chosenVariant.name})" is unavailable.`,
                )
            }
            basePrice = chosenVariant.price
            variantName = chosenVariant.name
        }

        const discountedBase = applyOfferPrice(basePrice, dbItem.discount)
        const selectedCustomizations = []
        let customizationExtra = 0
        const reqCustomizations = Array.isArray(entry.customizations)
            ? entry.customizations
            : []

        for (const group of dbItem.customizationGroups ?? []) {
            const match = reqCustomizations.find((c) => c.groupName === group.name)
            const chosenNames = Array.isArray(match?.optionNames) ? match.optionNames : []
            if (group.required && chosenNames.length === 0) {
                throw new HttpError(
                    400,
                    `Please select "${group.name}" for "${dbItem.name}".`,
                )
            }
            if (chosenNames.length > 0) {
                let groupExtra = 0
                const validNames = []
                for (const optName of chosenNames) {
                    const opt = (group.options ?? []).find((o) => o.name === optName)
                    if (opt && opt.isAvailable !== false) {
                        validNames.push(opt.name)
                        groupExtra += Number(opt.price) || 0
                    }
                }
                if (validNames.length > 0) {
                    customizationExtra += groupExtra
                    selectedCustomizations.push({
                        groupName: group.name,
                        optionNames: validNames,
                        extraPrice: groupExtra,
                    })
                }
            }
        }

        const unitPrice = discountedBase + customizationExtra
        normalizedItems.push({
            menuItemId: dbItem._id,
            name: dbItem.name,
            foodType: dbItem.foodType || 'veg',
            variantName,
            customizations: selectedCustomizations,
            unitPrice,
            quantity,
            lineTotal: unitPrice * quantity,
            notes: String(entry.notes ?? '').trim().slice(0, 200),
        })
    }

    const customerName = String(body.customerName ?? '').trim().slice(0, 80)
    const customerPhone = String(body.customerPhone ?? '').replace(/\D/g, '').slice(-15)

    const adminSetting = await AdminSetting.findOne({ adminId })
        .select('operations billing.gstEnabled')
        .lean()

    let discountAmount = 0
    let manualDiscountType = ''
    let manualDiscountValue = 0
    const rawDiscountVal = Number(body.discountValue) || 0
    if (rawDiscountVal > 0) {
        if (!canApplyDiscount) {
            throw new HttpError(403, 'Only managers or cashiers can apply manual discounts.')
        }
        manualDiscountType = body.discountType === 'percentage' ? 'percentage' : 'flat'
        if (manualDiscountType === 'percentage' && rawDiscountVal > 100) {
            throw new HttpError(400, 'Percentage discount cannot exceed 100%.')
        }
        manualDiscountValue = rawDiscountVal
    }

    let order = await Order.findOne({
        adminId,
        branchId: branch._id,
        tableId: table._id,
        sessionClosed: false,
        status: { $nin: ['completed', 'cancelled'] },
    })

    const isUpdate = Boolean(order)

    if (order) {
        order.items.push(...normalizedItems)
        const subtotal = order.items.reduce((sum, it) => sum + it.lineTotal, 0)
        if (manualDiscountValue > 0) {
            discountAmount =
                manualDiscountType === 'percentage'
                    ? Math.round((subtotal * manualDiscountValue) / 100)
                    : Math.min(subtotal, manualDiscountValue)
            order.manualDiscountType = manualDiscountType
            order.manualDiscountValue = manualDiscountValue
            order.manualDiscountBy = actorName
        } else {
            discountAmount = order.discountAmount || 0
        }
        const charges = computeOrderCharges(subtotal, order.orderType, adminSetting, discountAmount)
        Object.assign(order, charges)
        if (customerName) order.customerName = customerName
        if (customerPhone) order.customerPhone = customerPhone
        if (body.customerNote) {
            order.customerNote = String(body.customerNote).trim().slice(0, 300)
        }
        await order.save()
    } else {
        const orderNumber = `ORD-${Date.now().toString().slice(-5)}${Math.floor(10 + Math.random() * 90)}`
        const subtotal = normalizedItems.reduce((sum, it) => sum + it.lineTotal, 0)
        if (manualDiscountValue > 0) {
            discountAmount =
                manualDiscountType === 'percentage'
                    ? Math.round((subtotal * manualDiscountValue) / 100)
                    : Math.min(subtotal, manualDiscountValue)
        }
        const charges = computeOrderCharges(subtotal, table.orderType, adminSetting, discountAmount)
        order = await Order.create({
            adminId,
            branchId: branch._id,
            tableId: table._id,
            orderNumber,
            sessionId: `staff-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`,
            orderType: table.orderType,
            tableNumber: table.tableNumber,
            customerName: customerName || 'Walk-in Guest',
            customerPhone,
            customerNote: String(body.customerNote ?? '').trim().slice(0, 300),
            items: normalizedItems,
            manualDiscountType,
            manualDiscountValue,
            manualDiscountBy: manualDiscountValue > 0 ? actorName : '',
            ...charges,
            status: 'placed',
            paymentMode: branch.orderSettings?.paymentMode || 'pay_at_desk',
            paymentStatus: 'unpaid',
            confirmedByName: actorName,
        })
    }

    await emitOrderNotification({
        adminId,
        branch,
        orderId: order._id,
        eventType: isUpdate ? 'order_updated' : 'order_created',
        title: isUpdate
            ? `Items Added — ${order.orderNumber}`
            : `New Order ${order.orderNumber}`,
        message: `Table ${table.tableNumber}: ${normalizedItems.reduce((s, i) => s + i.quantity, 0)} item(s) · ₹${order.totalAmount}`,
        orderData: {
            orderNumber: order.orderNumber,
            customerName: order.customerName,
            customerPhone: order.customerPhone,
            total: order.totalAmount,
        },
    })

    // Deduct only the newly added lines (normalizedItems) so "add more items" never double-counts.
    await deductInventoryForOrder(order, normalizedItems)

    return {
        ...order.toObject(),
        id: String(order._id),
        branchId: String(order.branchId),
        tableId: String(order.tableId),
    }
}

export async function applyManualDiscount(
    adminId,
    orderId,
    body = {},
    actorBranchId = null,
    actorName = 'Manager',
) {
    assertObjectId(orderId, 'orderId')
    const order = await Order.findOne({
        _id: orderId,
        adminId,
        ...(actorBranchId ? { branchId: actorBranchId } : {}),
    })
    if (!order) throw new HttpError(404, 'Order not found.')
    if (order.sessionClosed || order.status === 'completed' || order.status === 'cancelled') {
        throw new HttpError(400, 'Cannot apply discount to a closed or cancelled order.')
    }

    const discountType = body.discountType === 'percentage' ? 'percentage' : 'flat'
    const discountValue = Number(body.discountValue) || 0
    if (discountValue < 0) {
        throw new HttpError(400, 'Discount value cannot be negative.')
    }
    if (discountType === 'percentage' && discountValue > 100) {
        throw new HttpError(400, 'Percentage discount cannot exceed 100%.')
    }

    const subtotal = order.items.reduce((sum, it) => sum + it.lineTotal, 0)
    const discountAmount =
        discountValue === 0
            ? 0
            : discountType === 'percentage'
              ? Math.round((subtotal * discountValue) / 100)
              : Math.min(subtotal, discountValue)

    const adminSetting = await AdminSetting.findOne({ adminId }).select('operations billing.gstEnabled').lean()
    const charges = computeOrderCharges(subtotal, order.orderType, adminSetting, discountAmount)
    Object.assign(order, charges)
    order.manualDiscountType = discountValue > 0 ? discountType : ''
    order.manualDiscountValue = discountValue > 0 ? discountValue : 0
    order.manualDiscountBy = discountValue > 0 ? actorName : ''

    await order.save()

    return {
        ...order.toObject(),
        id: String(order._id),
        branchId: String(order.branchId),
        tableId: String(order.tableId),
    }
}
