/**
 * Runs before every test file, before any app module is imported.
 *
 * 1. Points the app at the in-memory MongoDB (never the database in server/.env).
 * 2. Sets every environment variable the app reads, so dotenv (which never
 *    overrides variables that are already set) cannot load real secrets or
 *    API keys from server/.env into the tests.
 * 3. Blocks all outbound HTTP and replaces nodemailer with an in-memory outbox.
 */
import crypto from 'node:crypto'
import { inject, vi } from 'vitest'
import { assertSafeTestDatabase } from './guard.js'
import dns from 'node:dns'
import { stubLookup } from '../helpers/dns.js'

const baseUri = inject('mongoUri')
const dbName = `rms_${process.env.VITEST_POOL_ID ?? '0'}_${crypto.randomBytes(4).toString('hex')}_test`
const uri = `${baseUri.replace(/\/$/, '')}/${dbName}`
assertSafeTestDatabase(uri)

export const TEST_ENV = {
    NODE_ENV: 'test',
    PORT: '3019',
    MONGODB_URI: uri,
    CORS_ORIGINS: 'http://localhost:5173,http://localhost:5174,http://localhost:5175',
    SUPER_ADMIN_SIGNUP_PIN: '246810',
    JWT_SECRET: 'test-jwt-secret-that-is-at-least-32-bytes-long!!',
    SETTINGS_ENCRYPTION_KEY: '0f1e2d3c4b5a69788796a5b4c3d2e1f00112233445566778899aabbccddeeff0',
    GEMINI_API_KEY: '',
    GEMINI_DESCRIPTION_MODEL: '',
    GEMINI_IMAGE_MATCH_MODEL: '',
    GEMINI_MENU_MODEL: '',
    GEMINI_SUPPORT_MODEL: '',
    OPENAI_API_KEY: '',
    OPENAI_MENU_MODEL: '',
    GOOGLE_CSE_API_KEY: '',
    GOOGLE_CSE_CX: '',
    GOOGLE_CLIENT_ID: 'test-google-client-id',
    GOOGLE_ALLOWED_CLIENT_IDS: 'test-google-mobile-client-id',
    GOOGLE_CLIENT_SECRET: 'test-google-client-secret',
    GOOGLE_REDIRECT_URI: 'http://localhost:3019/api/v1/admin/auth/google/callback',
    GOOGLE_MOBILE_REDIRECT_URI: 'http://localhost:3019/api/auth/google/callback',
    ADMIN_CLIENT_URL: 'http://localhost:5174',
    RAZORPAY_KEY_ID: 'rzp_test_dummykey',
    RAZORPAY_KEY_SECRET: 'rzp_test_dummysecret',
    RAZORPAY_PAYEE_NAME: 'Test Payee',
    FOOD_IMAGES_DIR: '',
    SMTP_HOST: 'smtp.test.invalid',
    SMTP_PORT: '587',
    SMTP_SECURE: 'false',
    SMTP_USER: 'mailer@test.invalid',
    SMTP_PASS: 'not-a-real-password',
    SMTP_FROM_EMAIL: 'noreply@test.invalid',
    SMTP_FROM_NAME: 'Test Mailer',
}
Object.assign(process.env, TEST_ENV)

// ---- Outbound HTTP: every fetch must be answered by a test, or it fails. ----
const fetchMock = vi.fn(async (url) => {
    throw new Error(`Unexpected outbound fetch in test: ${String(url)}`)
})
vi.stubGlobal('fetch', fetchMock)

// ---- DNS: no real lookups (see tests/helpers/dns.js). ----
vi.spyOn(dns.promises, 'lookup').mockImplementation(stubLookup())

// ---- Email: capture instead of sending. ----
vi.mock('nodemailer', async () => {
    const { mailOutbox } = await import('../helpers/mail.js')
    const createTransport = vi.fn(() => ({
        sendMail: vi.fn(async (message) => {
            mailOutbox.push(message)
            return { messageId: `test-${mailOutbox.length}` }
        }),
        verify: vi.fn(async () => true),
    }))
    return { default: { createTransport }, createTransport }
})

// ---- Rate limits: same limiter config and default MemoryStore as the app, but the
// stores are tracked so each test starts with fresh counters (tests/setup/db.js). ----
vi.mock('express-rate-limit', async (importOriginal) => {
    const real = await importOriginal()
    const stores = (globalThis.__rateLimitStores ??= [])
    const tracked = (options = {}) => {
        const store = new real.MemoryStore()
        stores.push(store)
        return real.rateLimit({ ...options, store })
    }
    return { ...real, default: tracked, rateLimit: tracked }
})

// Keep the app's dev OTP logging out of the test output.
vi.spyOn(console, 'info').mockImplementation(() => {})
