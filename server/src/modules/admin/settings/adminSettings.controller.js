import SuperSetting from '../../../models/superAdmin/superSetting.model.js'
import * as settingsService from './adminSettings.service.js'

async function getPlatformNotificationMeta() {
    const superSettings = await SuperSetting.getSettings()
    const ch = superSettings?.notifications?.channels ?? {}
    return {
        platformChannels: {
            emailEnabled: ch.emailEnabled !== false,
            whatsappEnabled: ch.whatsappEnabled !== false,
            pushEnabled: ch.pushEnabled !== false,
            soundEnabled: ch.soundEnabled !== false,
        },
        whatsappTemplate: {
            orderAlertTemplateName:
                superSettings?.notifications?.whatsappTemplate?.orderAlertTemplateName ||
                'order_alert',
            customerAlertTemplateName:
                superSettings?.notifications?.whatsappTemplate?.customerAlertTemplateName ||
                'customer_order_update',
            languageCode:
                superSettings?.notifications?.whatsappTemplate?.languageCode || 'en',
        },
    }
}

export async function getSettings(request, response) {
    const [settings, meta] = await Promise.all([
        settingsService.getAdminSettings(request.admin._id),
        getPlatformNotificationMeta(),
    ])
    return response.json({
        settings: settings.toClient(),
        restaurant: request.admin?.restaurant ?? {},
        ...meta,
    })
}

export async function updateSettings(request, response) {
    const body = request.body ?? {}
    const { restaurant: restaurantPatch, ...settingBody } = body

    if (restaurantPatch && typeof restaurantPatch === 'object') {
        const existing = request.admin.restaurant?.toObject?.() ?? request.admin.restaurant ?? {}
        const nextRestaurant = { ...existing }
        if (restaurantPatch.name !== undefined) {
            nextRestaurant.name = String(restaurantPatch.name ?? '').trim().slice(0, 120)
        }
        if (restaurantPatch.cuisine !== undefined) {
            nextRestaurant.cuisine = String(restaurantPatch.cuisine ?? '').trim().slice(0, 80)
        }
        if (restaurantPatch.city !== undefined) {
            nextRestaurant.city = String(restaurantPatch.city ?? '').trim().slice(0, 80)
        }
        if (restaurantPatch.country !== undefined) {
            nextRestaurant.country = String(restaurantPatch.country ?? '').trim().slice(0, 80)
        }
        request.admin.restaurant = nextRestaurant
        await request.admin.save()
    }

    const hasSettingKeys = Object.keys(settingBody).length > 0
    const [settings, meta] = await Promise.all([
        hasSettingKeys
            ? settingsService.updateAdminSettings(request.admin._id, settingBody)
            : settingsService.getAdminSettings(request.admin._id),
        getPlatformNotificationMeta(),
    ])
    return response.json({
        settings: settings.toClient(),
        restaurant: request.admin?.restaurant ?? {},
        ...meta,
    })
}

export async function resetSettings(request, response) {
    const [settings, meta] = await Promise.all([
        settingsService.resetAdminSettings(request.admin._id),
        getPlatformNotificationMeta(),
    ])
    return response.json({
        settings: settings.toClient(),
        restaurant: request.admin?.restaurant ?? {},
        ...meta,
    })
}
