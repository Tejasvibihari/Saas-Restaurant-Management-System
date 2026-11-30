import AdminSetting from '../../../models/admin/adminSetting.model.js'
import { HttpError, isPlainObject } from '../../../utils/http.js'

const SECTIONS = [
    'appearance',
    'general',
    'notifications',
    'operations',
    'security',
    'billing',
]

function validateFields(value, prefix) {
    if (!isPlainObject(value)) {
        throw new HttpError(400, `"${prefix}" must be an object.`)
    }

    let fieldCount = 0
    for (const [key, fieldValue] of Object.entries(value)) {
        const path = `${prefix}.${key}`
        const isNestedPath =
            AdminSetting.schema.nested[path] ||
            Object.keys(AdminSetting.schema.paths).some((schemaPath) =>
                schemaPath.startsWith(`${path}.`),
            )

        if (isPlainObject(fieldValue)) {
            if (!isNestedPath || AdminSetting.schema.path(path)) {
                throw new HttpError(400, `Unknown setting field "${path}".`)
            }
            fieldCount += validateFields(fieldValue, path)
            continue
        }

        const schemaPath = AdminSetting.schema.path(path)
        if (!schemaPath) {
            throw new HttpError(400, `Unknown setting field "${path}".`)
        }

        if (
            (path === 'general.dateFormat' &&
                !['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'].includes(fieldValue)) ||
            (path === 'general.timeFormat' && !['12h', '24h'].includes(fieldValue))
        ) {
            throw new HttpError(400, `Invalid value for setting "${path}".`)
        }

        fieldCount += 1
    }

    return fieldCount
}

function validateSettingsInput(body) {
    if (!isPlainObject(body)) {
        throw new HttpError(400, 'Settings must be provided as an object.')
    }

    let fieldCount = 0
    for (const [section, fields] of Object.entries(body)) {
        if (!SECTIONS.includes(section)) {
            throw new HttpError(400, `Unknown settings section "${section}".`)
        }
        fieldCount += validateFields(fields, section)
    }

    if (fieldCount === 0) {
        throw new HttpError(400, 'At least one setting field is required.')
    }
}

export async function getSettings(request, response) {
    const settings = await AdminSetting.getForAdmin(request.admin._id)
    return response.json({ settings: settings.toClient() })
}

export async function updateSettings(request, response) {
    const body = request.body ?? {}
    validateSettingsInput(body)

    const settings = await AdminSetting.updateForAdmin(request.admin._id, body)
    return response.json({ settings: settings.toClient() })
}

export async function resetSettings(request, response) {
    await AdminSetting.deleteOne({ adminId: request.admin._id })
    const settings = await AdminSetting.getForAdmin(request.admin._id)
    return response.json({ settings: settings.toClient() })
}
