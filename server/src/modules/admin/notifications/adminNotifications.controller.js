import * as notificationService from './adminNotifications.service.js'

export async function getNotifications(request, response) {
    const notifications = await notificationService.listNotifications(request)
    const unreadCount = notifications.filter((n) => !n.read).length
    response.json({ notifications, unreadCount })
}

export async function markRead(request, response) {
    await notificationService.markNotificationRead(request, request.params.id)
    response.json({ message: 'Notification marked as read.' })
}

export async function markAllRead(request, response) {
    await notificationService.markAllNotificationsRead(request)
    response.json({ message: 'All notifications marked as read.' })
}

export async function registerPushToken(request, response) {
    const result = await notificationService.saveDevicePushToken(request, request.body ?? {})
    response.status(201).json(result)
}

export async function unregisterPushToken(request, response) {
    await notificationService.removeDevicePushToken(request, request.body ?? {})
    response.json({ message: 'Push token removed.' })
}
