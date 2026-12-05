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
    return response.json({ settings: settings.toClient(), ...meta })
}

export async function updateSettings(request, response) {
    const [settings, meta] = await Promise.all([
        settingsService.updateAdminSettings(request.admin._id, request.body ?? {}),
        getPlatformNotificationMeta(),
    ])
    return response.json({ settings: settings.toClient(), ...meta })
}

export async function resetSettings(request, response) {
    const [settings, meta] = await Promise.all([
        settingsService.resetAdminSettings(request.admin._id),
        getPlatformNotificationMeta(),
    ])
    return response.json({ settings: settings.toClient(), ...meta })
}
