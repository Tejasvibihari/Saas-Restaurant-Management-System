// Startup configuration checks in src/config/env.js. The module throws on import when required
// settings are missing, which stops the server before it listens (index.js imports it first).
// Every key is pre-set by tests/setup/env.js, and dotenv never overrides keys that already exist,
// so server/.env cannot fill the gaps these tests create.
import { afterEach, describe, expect, it, vi } from 'vitest'

async function loadEnvWith(overrides) {
    vi.resetModules()
    for (const [key, value] of Object.entries(overrides)) vi.stubEnv(key, value)
    return import('../../src/config/env.js')
}

afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
})

describe('DEFAULT_STAFF_PIN (BUG-004)', () => {
    it.each([
        ['missing', ''],
        ['too short', '12345'],
        ['not digits', 'abcdef'],
        ['too long', '1234567'],
    ])('refuses to start when it is %s', async (_label, value) => {
        await expect(loadEnvWith({ DEFAULT_STAFF_PIN: value })).rejects.toThrow(/DEFAULT_STAFF_PIN must be set/)
    })

    it('loads a valid 6-digit PIN (surrounding spaces trimmed)', async () => {
        const env = await loadEnvWith({ DEFAULT_STAFF_PIN: ' 135790 ' })
        expect(env.defaultStaffPin).toBe('135790')
    })
})
