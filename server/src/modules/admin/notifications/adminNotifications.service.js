import AdminSetting from '../../../models/admin/adminSetting.model.js'
import Notification from '../../../models/admin/notification.model.js'
import {
    dispatchExternalOrderAlerts,
    isOrderEventEnabled,
} from '../../../services/notificationDispatch.service.js'
import { assertObjectId } from '../../../utils/http.js'

const DEFAULT_NOTIFICATION_ROUTING = {
    orderCreatedRoles: ['owner', 'branch_manager', 'kitchen', 'waiter'],
    orderCancelledRoles: ['owner', 'branch_manager', 'kitchen', 'waiter'],
    paymentRoles: ['owner', 'branch_manager', 'cashier', 'waiter'],
}

export function resolveTargetRoles(branch, eventType) {
    const cfg = branch?.orderSettings?.notifications ?? {}
    if (eventType === 'order_created' || eventType === 'order_updated') {
        return Array.isArray(cfg.orderCreatedRoles) && cfg.orderCreatedRoles.length > 0
            ? cfg.orderCreatedRoles
            : DEFAULT_NOTIFICATION_ROUTING.orderCreatedRoles
    }
    if (eventType === 'order_cancelled') {
        return Array.isArray(cfg.orderCancelledRoles) && cfg.orderCancelledRoles.length > 0
            ? cfg.orderCancelledRoles
            : DEFAULT_NOTIFICATION_ROUTING.orderCancelledRoles
    }
    return Array.isArray(cfg.paymentRoles) && cfg.paymentRoles.length > 0
        ? cfg.paymentRoles
        : DEFAULT_NOTIFICATION_ROUTING.paymentRoles
}

export async function emitOrderNotification({
    adminId,
    branch,
    orderId = null,
    eventType,
    title,
    message,
    orderData = null,
}) {
    const adminSetting = await AdminSetting.findOne({ adminId }).lean()
    if (!isOrderEventEnabled(adminSetting, eventType)) {
        return null
    }

    const targetRoles = resolveTargetRoles(branch, eventType)
    const created = await Notification.create({
        adminId,
        branchId: branch._id,
        orderId,
        eventType,
        targetRoles,
        title,
        message,
    })

    // Fire-and-forget SMTP Email & WhatsApp alerts
    dispatchExternalOrderAlerts({
        adminId,
        branch,
        eventType,
        title,
        message,
        orderData,
    })

    return created
}

export function getActorRoleKey(request) {
    if (request.userType === 'admin') return 'owner'
    if (request.userType === 'branch_manager') return 'branch_manager'
    return request.authUser?.role || 'staff'
}

export function getActorId(request) {
    return String(request.authUser?.id || request.authUser?._id || request.admin._id)
}

export async function listNotifications(request) {
    const actorRoleKey = getActorRoleKey(request)
    const actorId = getActorId(request)
    const actorBranchId = request.userType !== 'admin' ? request.branchId : null

    const filter = {
        adminId: request.admin._id,
        targetRoles: actorRoleKey,
        ...(actorBranchId ? { branchId: actorBranchId } : {}),
    }

    const docs = await Notification.find(filter)
        .sort({ createdAt: -1 })
        .limit(35)
        .lean()

    return docs.map((n) => ({
        id: String(n._id),
        branchId: String(n.branchId),
        orderId: n.orderId ? String(n.orderId) : null,
        eventType: n.eventType,
        title: n.title,
        message: n.message,
        read: Array.isArray(n.readBy) && n.readBy.includes(actorId),
        createdAt: n.createdAt,
    }))
}

export async function markNotificationRead(request, notificationId) {
    assertObjectId(notificationId, 'notificationId')
    const actorId = getActorId(request)
    await Notification.updateOne(
        { _id: notificationId, adminId: request.admin._id },
        { $addToSet: { readBy: actorId } },
    )
}

export async function markAllNotificationsRead(request) {
    const actorRoleKey = getActorRoleKey(request)
    const actorId = getActorId(request)
    const actorBranchId = request.userType !== 'admin' ? request.branchId : null

    await Notification.updateMany(
        {
            adminId: request.admin._id,
            targetRoles: actorRoleKey,
            ...(actorBranchId ? { branchId: actorBranchId } : {}),
        },
        { $addToSet: { readBy: actorId } },
    )
}
