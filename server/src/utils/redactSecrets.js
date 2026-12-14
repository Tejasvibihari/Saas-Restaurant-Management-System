/**
 * Audit-log redaction (BUG-014). A metadata value is hidden when its key is EXACTLY one of these names
 * (case-insensitive). Exact names, not substrings, so fields like pincode, isPinned, pinLength or
 * refreshTokenDays stay visible.
 */
export const SECRET_KEY_NAMES = [
    'pass',
    'password',
    'currentPassword',
    'oldPassword',
    'newPassword',
    'confirmPassword',
    'passwordHash',
    'secret',
    'clientSecret',
    'keySecret',
    'apiSecret',
    'webhookSecret',
    'apiKey',
    'token',
    'accessToken',
    'refreshToken',
    'idToken',
    'pin',
    'newPin',
    'pinHash',
    'premiumPinHash',
    'otp',
    'otpHash',
]

export const REDACTED = '[REDACTED]'

const SECRET_KEYS = new Set(SECRET_KEY_NAMES.map((k) => k.toLowerCase()))

export const isSecretKey = (key) => SECRET_KEYS.has(String(key).toLowerCase())

const isPlainObject = (value) =>
    value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype

/**
 * Returns a copy with every secret value replaced by "[REDACTED]". Empty values ("" / null) are kept,
 * because they show that a secret was cleared without revealing anything. Recurses into plain objects
 * and arrays only; other values (dates, ObjectIds) are kept as they are.
 */
export function redactSecrets(value) {
    if (Array.isArray(value)) return value.map(redactSecrets)
    if (!isPlainObject(value)) return value
    const out = {}
    for (const [key, inner] of Object.entries(value)) {
        out[key] = isSecretKey(key) && inner !== null && inner !== '' && inner !== undefined ? REDACTED : redactSecrets(inner)
    }
    return out
}

/** True when redactSecrets would change something. */
export function containsSecrets(value) {
    if (Array.isArray(value)) return value.some(containsSecrets)
    if (!isPlainObject(value)) return false
    return Object.entries(value).some(
        ([key, inner]) =>
            (isSecretKey(key) && inner !== null && inner !== '' && inner !== undefined && inner !== REDACTED) ||
            containsSecrets(inner),
    )
}
