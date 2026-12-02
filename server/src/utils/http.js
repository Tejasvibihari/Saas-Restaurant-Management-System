/**
 * Small helpers shared by request handlers and services.
 * The global error handler in index.js turns any error that carries a 4xx
 * `statusCode` into a JSON response of the form { message }.
 */

export class HttpError extends Error {
    constructor(statusCode, message) {
        super(message)
        this.statusCode = statusCode
    }
}

export function isPlainObject(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value) &&
        Object.getPrototypeOf(value) === Object.prototype
    )
}

export function isObjectId(value) {
    return typeof value === 'string' && /^[a-f\d]{24}$/i.test(value)
}

export function assertObjectId(value, label = 'id') {
    if (!isObjectId(value)) {
        throw new HttpError(400, `Invalid ${label}.`)
    }
}

/** Reads "true" / "false" from a query string. Returns undefined when absent. */
export function parseBooleanQuery(value, name) {
    if (value === undefined) return undefined
    if (value === 'true') return true
    if (value === 'false') return false
    throw new HttpError(400, `"${name}" must be "true" or "false".`)
}

/** Reads a single string value from a query string. */
export function parseStringQuery(value, name) {
    if (value === undefined) return undefined
    if (typeof value !== 'string') {
        throw new HttpError(400, `"${name}" must be a single value.`)
    }
    return value.trim()
}

export function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// Fields the client may echo back from a previous response; never writable.
const SERVER_MANAGED_FIELDS = [
    '_id',
    'id',
    '__v',
    'createdAt',
    'updatedAt',
    'createdBy',
    'updatedBy',
]

/**
 * Rejects unknown fields (catches typos) and ignores server-managed ones, so
 * an edit form can send back the whole object it received.
 */
export function assertKnownFields(body, allowedFields) {
    for (const field of Object.keys(body)) {
        if (SERVER_MANAGED_FIELDS.includes(field)) continue
        if (!allowedFields.includes(field)) {
            throw new HttpError(400, `Unknown field "${field}".`)
        }
    }
}
