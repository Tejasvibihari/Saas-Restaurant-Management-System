import mongoose from 'mongoose'
import AdminSetting from '../../../models/admin/adminSetting.model.js'
import {
    deleteLocalUpload,
    saveBase64Image,
} from '../../../services/upload.service.js'
import { HttpError, isPlainObject } from '../../../utils/http.js'

const SECTIONS = [
    'appearance',
    'general',
    'notifications',
    'operations',
    'security',
    'billing',
]

const IMAGE_FIELDS = new Set([
    'appearance.logoUrl',
    'appearance.squareLogoUrl',
    'appearance.horizontalLogoUrl',
    'appearance.iconLogoUrl',
    'appearance.faviconUrl',
])

const isNestedObject = (value) =>
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    !(value instanceof Date) &&
    !(value instanceof mongoose.Types.ObjectId)

function flattenToDotPaths(obj, prefix = '', out = {}) {
    for (const [key, value] of Object.entries(obj)) {
        const path = prefix ? `${prefix}.${key}` : key
        if (isNestedObject(value) && Object.keys(value).length > 0) {
            flattenToDotPaths(value, path, out)
        } else {
            out[path] = value
        }
    }
    return out
}

function validateImageValue(path, value) {
    if (value === '' || value === null) return
    if (typeof value !== 'string') {
        throw new HttpError(400, `"${path}" must be a valid image URL or data URL.`)
    }
    const trimmed = value.trim()
    const isDataUrl = /^data:image\/(png|jpeg|jpg|webp|x-icon|vnd\.microsoft\.icon);base64,/i.test(
        trimmed,
    )
    const isHttpUrl = /^https?:\/\//i.test(trimmed)
    const isLocalUpload = trimmed.startsWith('/uploads/')
    if (!isDataUrl && !isHttpUrl && !isLocalUpload) {
        throw new HttpError(
            400,
            `"${path}" must be an http(s) URL, a /uploads/ path, or a valid base64 image data URL.`,
        )
    }
}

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

        if (IMAGE_FIELDS.has(path)) {
            validateImageValue(path, fieldValue)
        }

        if (
            (path === 'general.dateFormat' &&
                !['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'].includes(fieldValue)) ||
            (path === 'general.timeFormat' && !['12h', '24h'].includes(fieldValue))
        ) {
            throw new HttpError(400, `Invalid value for setting "${path}".`)
        }

        if (path === 'billing.customFields') {
            const ok =
                Array.isArray(fieldValue) &&
                fieldValue.length <= 6 &&
                fieldValue.every(
                    (f) =>
                        isPlainObject(f) &&
                        typeof (f.label ?? '') === 'string' &&
                        typeof (f.value ?? '') === 'string',
                )
            if (!ok) {
                throw new HttpError(
                    400,
                    'Custom invoice lines must be a list of at most 6 { label, value } entries.',
                )
            }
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

/** Returns the settings document for an admin, creating defaults on first use. */
export async function getAdminSettings(adminId) {
    return AdminSetting.findOneAndUpdate(
        { adminId },
        { $setOnInsert: { adminId } },
        { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true },
    )
}

/** Partially updates an admin's settings (saves base64 images to /uploads/). */
export async function updateAdminSettings(adminId, body) {
    validateSettingsInput(body)

    const clean = {}
    for (const section of SECTIONS) {
        if (isPlainObject(body[section])) {
            clean[section] = { ...body[section] }
        }
    }

    const filesToDelete = []
    if (clean.appearance) {
        const logoKeys = Object.keys(clean.appearance).filter((key) =>
            IMAGE_FIELDS.has(`appearance.${key}`),
        )

        if (logoKeys.length > 0) {
            const existing = await AdminSetting.findOne({ adminId }).lean()
            for (const key of logoKeys) {
                const nextVal = clean.appearance[key]
                const prevVal = existing?.appearance?.[key]

                if (typeof nextVal === 'string' && nextVal.startsWith('data:image/')) {
                    clean.appearance[key] = await saveBase64Image(nextVal, {
                        folder: `admin/${adminId}/logos`,
                        prefix: key,
                    })
                    if (prevVal && prevVal !== clean.appearance[key]) {
                        filesToDelete.push(prevVal)
                    }
                } else if (
                    prevVal &&
                    prevVal.startsWith('/uploads/') &&
                    nextVal !== prevVal
                ) {
                    filesToDelete.push(prevVal)
                }
            }
        }
    }

    const updated = await AdminSetting.findOneAndUpdate(
        { adminId },
        {
            $set: flattenToDotPaths(clean),
            $setOnInsert: { adminId },
        },
        {
            returnDocument: 'after',
            upsert: true,
            setDefaultsOnInsert: true,
            runValidators: true,
        },
    )

    if (filesToDelete.length > 0) {
        await Promise.all(filesToDelete.map((filePath) => deleteLocalUpload(filePath, adminId)))
    }

    return updated
}

/** Resets an admin's settings back to schema defaults. */
export async function resetAdminSettings(adminId) {
    await AdminSetting.deleteOne({ adminId })
    return getAdminSettings(adminId)
}
