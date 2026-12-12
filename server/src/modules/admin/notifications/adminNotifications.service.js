import AdminSetting from '../../../models/admin/adminSetting.model.js'
import DevicePushToken from '../../../models/admin/devicePushToken.model.js'
import Notification from '../../../models/admin/notification.model.js'
import SuperSetting from '../../../models/superAdmin/superSetting.model.js'
import {
    dispatchExternalOrderAlerts,
    isOrderEventEnabled,
} from '../../../services/notificationDispatch.service.js'
import { assertObjectId, HttpError } from '../../../utils/http.js'

const DEFAULT_NOTIFICATION_ROUTING = {
    orderCreatedRoles: ['owner', 'branch_manager', 'kitchen', 'waiter'],
    orderCancelledRoles: ['owner', 'branch_manager', 'kitchen', 'waiter'],
    paymentRoles: ['owner', 'branch_manager', 'cashier', 'waiter'],
}

const ORDER_EVENT_PERMISSIONS = {
    order_created: ['*', 'orders.view', 'orders.create', 'orders.update_status', 'kitchen.kds'],
    order_updated: ['*', 'orders.view', 'orders.create', 'orders.update_status', 'kitchen.kds'],
    order_cancelled: ['*', 'orders.view', 'orders.create', 'orders.update_status', 'kitchen.kds'],
    payment_submitted: ['*', 'billing.collect', 'orders.update_status', 'orders.view'],
}

function getRequiredPermissionsForEvent(eventType) {
    return ORDER_EVENT_PERMISSIONS[eventType] || ORDER_EVENT_PERMISSIONS.order_created
}

function hasAnyPermission(userPermissions, requiredPermissions) {
    if (!Array.isArray(userPermissions) || userPermissions.length === 0) return false
    return userPermissions.some((p) => requiredPermissions.includes(p))
}

export function resolveTargetRoles(branch, eventType) {
    const cfg = branch?.orderSettings?.notifications ?? {}
    let roles
    if (eventType === 'order_created' || eventType === 'order_updated') {
        roles = Array.isArray(cfg.orderCreatedRoles)
            ? cfg.orderCreatedRoles
            : DEFAULT_NOTIFICATION_ROUTING.orderCreatedRoles
    } else if (eventType === 'order_cancelled') {
        roles = Array.isArray(cfg.orderCancelledRoles)
            ? cfg.orderCancelledRoles
            : DEFAULT_NOTIFICATION_ROUTING.orderCancelledRoles
    } else {
        roles = Array.isArray(cfg.paymentRoles)
            ? cfg.paymentRoles
            : DEFAULT_NOTIFICATION_ROUTING.paymentRoles
    }

    // Only notify the owner/admin when they directly manage this branch.
    if (branch?.managerType === 'assigned') {
        return roles.filter((role) => role !== 'owner')
    }
    return roles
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
    const [adminSetting, superSetting] = await Promise.all([
        AdminSetting.findOne({ adminId }).lean(),
        SuperSetting.getSettings(),
    ])
    if (!isOrderEventEnabled(adminSetting, eventType)) {
        console.log(`[push] ${eventType}: event disabled in admin settings, skipped`) // [push] log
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

    const pushAllowed =
        superSetting?.notifications?.channels?.pushEnabled !== false &&
        adminSetting?.notifications?.pushEnabled !== false

    // Fire-and-forget Expo mobile push notifications
    if (!pushAllowed) console.log(`[push] ${eventType}: push disabled in settings, skipped`) // [push] log
    if (pushAllowed) {
        dispatchExpoPushNotifications({
            adminId,
            branch,
            orderId,
            eventType,
            targetRoles,
            title,
            message,
            orderData,
        }).catch((err) => console.error('[push] dispatch failed:', err?.message || err))
    }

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

    if (request.userType === 'staff') {
        const staffPerms = Array.isArray(request.permissions) ? request.permissions : []
        const allowedEvents = Object.entries(ORDER_EVENT_PERMISSIONS)
            .filter(([, perms]) => hasAnyPermission(staffPerms, perms))
            .map(([eventType]) => eventType)

        if (allowedEvents.length === 0) {
            return []
        }

        const docs = await Notification.find({
            adminId: request.admin._id,
            targetRoles: actorRoleKey,
            ...(actorBranchId ? { branchId: actorBranchId } : {}),
            eventType: { $in: allowedEvents },
        })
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

export async function saveDevicePushToken(request, { token, platform = 'android' } = {}) {
    if (typeof token !== 'string' || !token.trim()) {
        throw new HttpError(400, 'A valid push token is required.')
    }
    const cleanToken = token.trim()
    const actorRoleKey = getActorRoleKey(request)
    const actorId = getActorId(request)
    const branchId = request.userType !== 'admin' ? request.branchId || null : null
    const permissions = Array.isArray(request.permissions) ? request.permissions : []

    await DevicePushToken.findOneAndUpdate(
        { token: cleanToken },
        {
            adminId: request.admin._id,
            branchId,
            actorId,
            roleKey: actorRoleKey,
            permissions,
            token: cleanToken,
            platform: ['android', 'ios', 'web'].includes(platform) ? platform : 'android',
        },
        { upsert: true, returnDocument: 'after' },
    )
    console.log(`[push] token saved for ${actorRoleKey} (branch ${branchId || 'all'})`) // [push] log

    return { ok: true }
}

export async function removeDevicePushToken(request, { token } = {}) {
    if (typeof token !== 'string' || !token.trim()) return
    await DevicePushToken.deleteOne({
        token: token.trim(),
        actorId: getActorId(request),
    })
}

async function dispatchExpoPushNotifications({
    adminId,
    branch,
    orderId,
    eventType,
    targetRoles,
    title,
    message,
    orderData,
}) {
    const requiredPermissions = getRequiredPermissionsForEvent(eventType)
    const allTokens = await DevicePushToken.find({
        adminId,
        $or: [{ branchId: null }, { branchId: branch._id }],
    }).lean()

    const tokens = allTokens.filter((item) => {
        if (item.roleKey === 'owner') {
            return branch?.managerType !== 'assigned' && targetRoles.includes('owner')
        }
        if (item.roleKey === 'branch_manager') {
            return (
                String(item.branchId) === String(branch._id) &&
                targetRoles.includes('branch_manager')
            )
        }
        // Staff: deliver based on assigned branch + branch role routing + order/payment permissions.
        return (
            String(item.branchId) === String(branch._id) &&
            targetRoles.includes(item.roleKey) &&
            hasAnyPermission(item.permissions, requiredPermissions)
        )
    })

    console.log(`[push] ${eventType}: ${allTokens.length} device token(s) for this restaurant, ${tokens.length} match branch/role`) // [push] log
    if (tokens.length === 0) return

    const pushTitle =
        eventType === 'order_created' && orderData?.total !== undefined
            ? `New Order Received ₹${orderData.total}`
            : title

    const messages = tokens
        .filter((item) => item.token.startsWith('ExponentPushToken[') || item.token.startsWith('ExpoPushToken['))
        .map((item) => ({
            to: item.token,
            sound: 'default',
            priority: 'high',
            channelId: 'orders',
            title: pushTitle,
            body: branch?.name ? `${branch.name} · ${message}` : message,
            data: {
                type: eventType,
                orderId: orderId ? String(orderId) : null,
                branchId: String(branch._id),
            },
        }))

    if (messages.length === 0) {
        console.log('[push] no valid Expo push tokens among matched devices') // [push] log
        return
    }

    const res = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(messages),
    })
    if (!res.ok) {
        const text = await res.text().catch(() => '')
        console.error(`[push] Expo send failed (${res.status}): ${text.slice(0, 500)}`)
        return
    }

    const payload = await res.json().catch(() => null)
    const tickets = Array.isArray(payload?.data) ? payload.data : []
    console.log(`[push] sent ${messages.length} message(s), tickets: ${JSON.stringify(tickets)}`) // [push] log
    const deadTokens = []
    const receiptIds = {}
    tickets.forEach((ticket, idx) => {
        if (ticket?.status === 'ok' && ticket.id) {
            receiptIds[ticket.id] = messages[idx].to
            return
        }
        if (ticket?.status === 'error') {
            console.error(`[push] ticket error: ${ticket.details?.error || ''} ${ticket.message || ''}`)
            if (ticket.details?.error === 'DeviceNotRegistered') deadTokens.push(messages[idx].to)
        }
    })
    if (deadTokens.length > 0) {
        await DevicePushToken.deleteMany({ token: { $in: deadTokens } })
    }

    // FCM/APNs delivery errors (e.g. InvalidCredentials when the FCM V1 key is
    // missing from EAS) only show up in receipts, which are ready after a few seconds.
    if (Object.keys(receiptIds).length > 0) {
        setTimeout(() => {
            checkExpoPushReceipts(receiptIds).catch((err) =>
                console.error('[push] receipt check failed:', err?.message || err),
            )
        }, 15000)
    }
}

async function checkExpoPushReceipts(receiptIds) {
    const res = await fetch('https://exp.host/--/api/v2/push/getReceipts', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: Object.keys(receiptIds) }),
    })
    if (!res.ok) {
        console.error(`[push] Expo receipts failed (${res.status})`)
        return
    }
    const payload = await res.json().catch(() => null)
    const receipts = payload?.data ?? {}
    console.log(`[push] receipts: ${JSON.stringify(receipts)}`) // [push] log
    const deadTokens = []
    for (const [id, receipt] of Object.entries(receipts)) {
        if (receipt?.status !== 'error') continue
        console.error(`[push] delivery error: ${receipt.details?.error || ''} ${receipt.message || ''}`)
        if (receipt.details?.error === 'DeviceNotRegistered' && receiptIds[id]) {
            deadTokens.push(receiptIds[id])
        }
    }
    if (deadTokens.length > 0) {
        await DevicePushToken.deleteMany({ token: { $in: deadTokens } })
    }
}

export async function emitSupportReplyNotification({
    adminId,
    branch,
    title,
    message,
}) {
    if (!branch?._id) return null
    const [adminSetting, superSetting] = await Promise.all([
        AdminSetting.findOne({ adminId }).lean(),
        SuperSetting.getSettings(),
    ])
    const targetRoles = ['owner', 'branch_manager']
    const created = await Notification.create({
        adminId,
        branchId: branch._id,
        orderId: null,
        eventType: 'support_reply',
        targetRoles,
        title: String(title || 'Support Reply').slice(0, 120),
        message: String(message || '').slice(0, 300),
    })

    const pushAllowed =
        superSetting?.notifications?.channels?.pushEnabled !== false &&
        adminSetting?.notifications?.pushEnabled !== false
    if (pushAllowed) {
        dispatchExpoPushNotifications({
            adminId,
            branch,
            orderId: null,
            eventType: 'support_reply',
            targetRoles,
            title: created.title,
            message: created.message,
            orderData: null,
        }).catch((err) => console.error('[push] dispatch failed:', err?.message || err))
    }
    return created
}