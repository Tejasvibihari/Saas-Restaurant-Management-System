import SuperSetting from '../../../models/superAdmin/superSetting.model.js'
import { recordSuperAuditLog } from '../auditLogs/superAuditLogs.service.js'
import { encryptSecret } from '../../../utils/secretBox.js'
import {
    clearPremiumPin,
    getPremiumPinStatus,
    setPremiumPin,
} from '../../../services/premiumAi.service.js'

const SECTIONS = [
    'general',
    'security',
    'maintenance',
    'onboarding',
    'subscription',
    'billing',
    'payments',
    'notifications',
    'limits',
    'dataRetention',
    'legal',
]

function isPlainObject(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value) &&
        Object.getPrototypeOf(value) === Object.prototype
    )
}

function validateFields(value, prefix) {
    if (!isPlainObject(value)) {
        throw Object.assign(new Error(`"${prefix}" must be an object.`), {
            statusCode: 400,
        })
    }

    let fieldCount = 0
    for (const [key, fieldValue] of Object.entries(value)) {
        const path = `${prefix}.${key}`
        const isNestedPath =
            SuperSetting.schema.nested[path] ||
            Object.keys(SuperSetting.schema.paths).some((schemaPath) =>
                schemaPath.startsWith(`${path}.`),
            )

        if (isPlainObject(fieldValue)) {
            if (!isNestedPath || SuperSetting.schema.path(path)) {
                throw Object.assign(new Error(`Unknown setting field "${path}".`), {
                    statusCode: 400,
                })
            }
            fieldCount += validateFields(fieldValue, path)
            continue
        }

        const schemaPath = SuperSetting.schema.path(path)
        if (!schemaPath) {
            throw Object.assign(new Error(`Unknown setting field "${path}".`), {
                statusCode: 400,
            })
        }
        if (
            (path === 'security.pinLength' && ![4, 6].includes(fieldValue)) ||
            (path === 'general.dateFormat' &&
                !['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'].includes(fieldValue)) ||
            (path === 'general.timeFormat' && !['12h', '24h'].includes(fieldValue)) ||
            (path === 'payments.provider' &&
                !['none', 'stripe', 'razorpay', 'paypal'].includes(fieldValue)) ||
            (path === 'payments.mode' && !['test', 'live'].includes(fieldValue))
        ) {
            throw Object.assign(new Error(`Invalid value for setting "${path}".`), {
                statusCode: 400,
            })
        }
        fieldCount += 1
    }

    return fieldCount
}

/**
 * BUG-014: returns a copy of the body ready to save. A new SMTP password is encrypted; an empty one means
 * "keep the saved password" and is dropped; null clears it.
 */
function prepareSecrets(body) {
    const pass = body?.notifications?.smtp?.pass
    if (pass === undefined) return body
    const smtp = { ...body.notifications.smtp }
    if (pass === null) smtp.pass = ''
    else if (typeof pass !== 'string') {
        throw Object.assign(new Error('Invalid value for setting "notifications.smtp.pass".'), { statusCode: 400 })
    } else if (pass.trim() === '') delete smtp.pass
    else smtp.pass = encryptSecret(pass)
    // An empty object would be saved as a whole value and wipe the other SMTP fields, so drop it.
    const notifications = { ...body.notifications, smtp }
    if (Object.keys(smtp).length === 0) delete notifications.smtp
    const next = { ...body, notifications }
    if (Object.keys(notifications).length === 0) delete next.notifications
    return next
}

function validateSettingsInput(body, allowEmpty = false) {
    if (!isPlainObject(body)) {
        throw Object.assign(new Error('Settings must be provided as an object.'), {
            statusCode: 400,
        })
    }

    let fieldCount = 0
    for (const [section, fields] of Object.entries(body)) {
        if (!SECTIONS.includes(section)) {
            throw Object.assign(new Error(`Unknown settings section "${section}".`), {
                statusCode: 400,
            })
        }
        fieldCount += validateFields(fields, section)
    }

    if (!allowEmpty && fieldCount === 0) {
        throw Object.assign(new Error('At least one setting field is required.'), {
            statusCode: 400,
        })
    }
}

export async function getSettings(request, response) {
    const settings = await SuperSetting.findOne({ key: 'global' })
    if (!settings) {
        return response
            .status(404)
            .json({ message: 'Platform settings have not been created.' })
    }
    return response.json({ settings })
}

export async function createSettings(request, response) {
    const body = request.body ?? {}
    validateSettingsInput(body, true)

    try {
        const settings = await SuperSetting.create({
            ...prepareSecrets(body),
            updatedBy: request.superAdmin._id,
        })
        await recordSuperAuditLog({
            request,
            action: 'settings.create',
            category: 'settings',
            targetType: 'SuperSetting',
            targetId: 'global',
            targetLabel: 'Platform Settings',
            summary: 'Created global platform settings',
            metadata: { sections: Object.keys(body) },
        })
        return response.status(201).json({ settings })
    } catch (error) {
        if (error.code === 11000) {
            return response
                .status(409)
                .json({ message: 'Platform settings have already been created.' })
        }
        throw error
    }
}

export async function updateSettings(request, response) {
    const body = request.body ?? {}
    validateSettingsInput(body)

    const settings = await SuperSetting.updateSettings(
        prepareSecrets(body),
        request.superAdmin._id,
    )
    await recordSuperAuditLog({
        request,
        action: 'settings.update',
        category: 'settings',
        targetType: 'SuperSetting',
        targetId: 'global',
        targetLabel: 'Platform Settings',
        summary: `Updated platform settings (${Object.keys(body).join(', ')})`,
        // The audit service redacts the password (and any other secret key) from this payload.
        metadata: { sections: Object.keys(body), payload: body },
    })
    return response.json({ settings })
}

/* --------------------- Premium AI model PIN --------------------- */

export async function getAiPin(request, response) {
    return response.json(await getPremiumPinStatus())
}

export async function setAiPin(request, response) {
    const status = await setPremiumPin(request.body?.pin, request.superAdmin._id)
    await recordSuperAuditLog({
        request,
        action: 'settings.aiPin.set',
        category: 'settings',
        targetType: 'SuperSetting',
        targetId: 'global',
        targetLabel: 'Premium AI PIN',
        summary: 'Set the PIN for premium AI models (ChatGPT)',
    })
    return response.json(status)
}

export async function clearAiPin(request, response) {
    const status = await clearPremiumPin(request.superAdmin._id)
    await recordSuperAuditLog({
        request,
        action: 'settings.aiPin.clear',
        category: 'settings',
        targetType: 'SuperSetting',
        targetId: 'global',
        targetLabel: 'Premium AI PIN',
        summary: 'Removed the PIN for premium AI models (ChatGPT is now locked for everyone)',
    })
    return response.json(status)
}
