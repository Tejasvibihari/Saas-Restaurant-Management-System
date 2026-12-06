import Branch from '../../../models/admin/branch.model.js'
import Order from '../../../models/admin/order.model.js'
import { generateInvoiceForOrder } from '../../../services/billing.service.js'
import { restoreInventoryForOrder } from '../inventory/adminInventory.service.js'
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

export async function updateOrderStatus(
    adminId,
    orderId,
    body = {},
    actorBranchId = null,
    actorName = 'Staff',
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

    order.status = nextStatus

    const branch = await Branch.findById(order.branchId).lean()

    if (body.markPaid === true) {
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
