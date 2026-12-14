import crypto from 'node:crypto'

/**
 * Encryption at rest for secrets kept in the database (BUG-014), e.g. the platform SMTP password.
 * AES-256-GCM with a random IV; stored as "enc:v1:<iv>:<tag>:<data>" (base64 parts), so encrypted and
 * old plain-text values can be told apart. The key is SETTINGS_ENCRYPTION_KEY: 64 hex characters.
 */
const PREFIX = 'enc:v1:'
const KEY_PATTERN = /^[0-9a-fA-F]{64}$/

export function isValidEncryptionKey(value) {
    return typeof value === 'string' && KEY_PATTERN.test(value.trim())
}

function getKey() {
    const raw = process.env.SETTINGS_ENCRYPTION_KEY
    if (!isValidEncryptionKey(raw)) {
        throw new Error('SETTINGS_ENCRYPTION_KEY must be set to 64 hex characters (openssl rand -hex 32).')
    }
    return Buffer.from(raw.trim(), 'hex')
}

export function isEncryptedSecret(value) {
    return typeof value === 'string' && value.startsWith(PREFIX)
}

export function encryptSecret(plain) {
    const iv = crypto.randomBytes(12)
    const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv)
    const data = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()])
    const tag = cipher.getAuthTag()
    return `${PREFIX}${iv.toString('base64')}:${tag.toString('base64')}:${data.toString('base64')}`
}

/** Plain (not yet migrated) values are returned as they are. Throws if the value was tampered with or the key is wrong. */
export function decryptSecret(stored) {
    if (!isEncryptedSecret(stored)) return stored ?? ''
    const [iv, tag, data] = stored.slice(PREFIX.length).split(':')
    if (!iv || !tag || data === undefined) throw new Error('Encrypted secret is malformed.')
    const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), Buffer.from(iv, 'base64'))
    decipher.setAuthTag(Buffer.from(tag, 'base64'))
    return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8')
}
