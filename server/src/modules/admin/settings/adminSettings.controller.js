import * as settingsService from './adminSettings.service.js'

export async function getSettings(request, response) {
    const settings = await settingsService.getAdminSettings(request.admin._id)
    return response.json({ settings: settings.toClient() })
}

export async function updateSettings(request, response) {
    const settings = await settingsService.updateAdminSettings(
        request.admin._id,
        request.body ?? {},
    )
    return response.json({ settings: settings.toClient() })
}

export async function resetSettings(request, response) {
    const settings = await settingsService.resetAdminSettings(request.admin._id)
    return response.json({ settings: settings.toClient() })
}
