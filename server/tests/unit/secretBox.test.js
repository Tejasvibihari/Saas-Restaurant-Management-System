// BUG-014: encryption at rest for the SMTP password, audit-log redaction, and the startup key check.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { decryptSecret, encryptSecret, isEncryptedSecret, isValidEncryptionKey } from '../../src/utils/secretBox.js'
import { REDACTED, SECRET_KEY_NAMES, containsSecrets, redactSecrets } from '../../src/utils/redactSecrets.js'

const KEY = process.env.SETTINGS_ENCRYPTION_KEY

afterEach(() => {
    process.env.SETTINGS_ENCRYPTION_KEY = KEY
})

describe('secretBox', () => {
    it('round-trips, uses a fresh IV each time, and never contains the plain text', () => {
        const a = encryptSecret('hunter2-smtp-secret')
        const b = encryptSecret('hunter2-smtp-secret')
        expect(a).toMatch(/^enc:v1:[^:]+:[^:]+:[^:]+$/)
        expect(a).not.toBe(b)
        expect(a).not.toContain('hunter2')
        expect(isEncryptedSecret(a)).toBe(true)
        expect(decryptSecret(a)).toBe('hunter2-smtp-secret')
        expect(decryptSecret(encryptSecret(''))).toBe('')
    })

    it('returns old plain-text values unchanged (until migrated)', () => {
        expect(isEncryptedSecret('plain')).toBe(false)
        expect(decryptSecret('plain')).toBe('plain')
        expect(decryptSecret(undefined)).toBe('')
    })

    it('detects tampering and a wrong key (GCM tag)', () => {
        const stored = encryptSecret('secret-value')
        const parts = stored.split(':')
        const data = Buffer.from(parts[4], 'base64')
        data[0] ^= 1
        parts[4] = data.toString('base64')
        expect(() => decryptSecret(parts.join(':'))).toThrow()
        expect(() => decryptSecret('enc:v1:broken')).toThrow(/malformed/)
        process.env.SETTINGS_ENCRYPTION_KEY = 'a'.repeat(64)
        expect(() => decryptSecret(stored)).toThrow()
    })

    it('refuses to encrypt without a valid key', () => {
        process.env.SETTINGS_ENCRYPTION_KEY = 'short'
        expect(() => encryptSecret('x')).toThrow(/SETTINGS_ENCRYPTION_KEY/)
        expect(isValidEncryptionKey('g'.repeat(64))).toBe(false)
        expect(isValidEncryptionKey(KEY)).toBe(true)
    })
})

describe('server startup (config/env.js)', () => {
    // '' (not delete): dotenv never overrides a variable that is set, so server/.env cannot leak in.
    it.each([[''], ['abc123'], ['z'.repeat(64)]])('refuses to start when SETTINGS_ENCRYPTION_KEY is %j', async (value) => {
        process.env.SETTINGS_ENCRYPTION_KEY = value
        vi.resetModules()
        await expect(import('../../src/config/env.js')).rejects.toThrow(/SETTINGS_ENCRYPTION_KEY must be set/)
    })

    it('starts with a valid key', async () => {
        vi.resetModules()
        await expect(import('../../src/config/env.js')).resolves.toBeTruthy()
    })
})

describe('redactSecrets (audit metadata)', () => {
    it('hides exact key names, case-insensitive, at any depth and inside arrays', () => {
        const out = redactSecrets({
            payload: { notifications: { smtp: { host: 'h', pass: 'p1', PASS: 'p2' } } },
            list: [{ Token: 't' }, { apiKey: 'k', name: 'n' }],
            pin: 1234,
        })
        expect(out).toEqual({
            payload: { notifications: { smtp: { host: 'h', pass: REDACTED, PASS: REDACTED } } },
            list: [{ Token: REDACTED }, { apiKey: REDACTED, name: 'n' }],
            pin: REDACTED,
        })
    })

    it('does not hide fields that only contain a secret word', () => {
        const meta = { pincode: '560001', isPinned: true, pinLength: 6, refreshTokenDays: 30, passwordPolicy: { minLength: 8 }, tokens: 3, devicePushTokens: 2, publicKey: 'pk', updatedFields: ['pass', 'token'] }
        expect(redactSecrets(meta)).toEqual(meta)
        expect(containsSecrets(meta)).toBe(false)
    })

    it('keeps empty values (a cleared secret) and does not change the input', () => {
        const meta = { smtp: { pass: null }, token: '' }
        expect(redactSecrets(meta)).toEqual(meta)
        expect(containsSecrets(meta)).toBe(false)
        const input = { pass: 'x' }
        redactSecrets(input)
        expect(input.pass).toBe('x')
        expect(containsSecrets({ a: [{ secret: 's' }] })).toBe(true)
        expect(containsSecrets({ secret: REDACTED })).toBe(false)
    })

    it('the key list is exactly the reviewed one', () => {
        expect(SECRET_KEY_NAMES).toEqual(['pass', 'password', 'currentPassword', 'oldPassword', 'newPassword', 'confirmPassword', 'passwordHash', 'secret', 'clientSecret', 'keySecret', 'apiSecret', 'webhookSecret', 'apiKey', 'token', 'accessToken', 'refreshToken', 'idToken', 'pin', 'newPin', 'pinHash', 'premiumPinHash', 'otp', 'otpHash'])
    })
})
