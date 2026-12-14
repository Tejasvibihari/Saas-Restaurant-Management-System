/**
 * E2E backend: the real Express app on :3019 against a throw-away in-memory MongoDB.
 *
 * Safety:
 * - The database is mongodb-memory-server on 127.0.0.1 (asserted below). The database in server/.env is never used:
 *   every variable the app reads is set here first, and dotenv never overrides a variable that is already set.
 * - No real email is sent: nodemailer is replaced by an in-memory outbox.
 * - Outbound HTTP from the server is blocked (only localhost is allowed). The one exception is a fake Razorpay API
 *   (api.razorpay.com is answered in-process with test keys; nothing leaves the machine).
 * - Uploaded files go to server/uploads/admin/<adminId>/ as usual; POST /cleanup deletes the folders of every
 *   restaurant in this database (fresh ids, so they can't belong to real data). globalTeardown calls it.
 *
 * Control API on :3020 (used by the specs, never exposed by the app): GET /seed, GET /outbox, POST /cleanup,
 * POST /razorpay/pay { orderId, forge? } (plays the customer paying in Razorpay Checkout), GET /razorpay/orders.
 */
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import http from 'node:http'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const serverDir = path.resolve(here, '../../server')
const fromServer = (rel) => pathToFileURL(path.join(serverDir, rel)).href
const requireFromServer = createRequire(path.join(serverDir, 'package.json'))

export const API_PORT = 3019
export const CONTROL_PORT = 3020

// ---- in-memory database ----
const { MongoMemoryServer } = await import(pathToFileURL(requireFromServer.resolve('mongodb-memory-server')).href)
// Reuse the mongod binary the server's API tests already downloaded (no second download).
const mongo = await MongoMemoryServer.create({
    instance: { ip: '127.0.0.1' },
    binary: { downloadDir: path.join(serverDir, 'node_modules/.cache/mongodb-memory-server') },
})
const uri = `${mongo.getUri().replace(/\/$/, '')}/rms_e2e_${crypto.randomBytes(3).toString('hex')}`
if (!/^mongodb:\/\/127\.0\.0\.1:\d+\/rms_e2e_[0-9a-f]+$/.test(uri)) {
    throw new Error(`Refusing to run E2E against an unexpected database: ${uri}`)
}

// ---- environment: every variable the app reads, so nothing comes from server/.env ----
Object.assign(process.env, {
    NODE_ENV: 'test',
    PORT: String(API_PORT),
    MONGODB_URI: uri,
    CORS_ORIGINS: 'http://localhost:5183,http://localhost:5184,http://localhost:5185,http://localhost:3100',
    SUPER_ADMIN_SIGNUP_PIN: '246810',
    JWT_SECRET: 'e2e-jwt-secret-that-is-at-least-32-bytes-long!!',
    SETTINGS_ENCRYPTION_KEY: crypto.randomBytes(32).toString('hex'),
    GEMINI_API_KEY: '',
    GEMINI_DESCRIPTION_MODEL: '',
    GEMINI_IMAGE_MATCH_MODEL: '',
    GEMINI_MENU_MODEL: '',
    GEMINI_SUPPORT_MODEL: '',
    OPENAI_API_KEY: '',
    OPENAI_MENU_MODEL: '',
    GOOGLE_CSE_API_KEY: '',
    GOOGLE_CSE_CX: '',
    GOOGLE_CLIENT_ID: 'e2e-google-client-id',
    GOOGLE_ALLOWED_CLIENT_IDS: '',
    GOOGLE_CLIENT_SECRET: 'e2e-google-client-secret',
    GOOGLE_REDIRECT_URI: `http://localhost:${API_PORT}/api/v1/admin/auth/google/callback`,
    GOOGLE_MOBILE_REDIRECT_URI: `http://localhost:${API_PORT}/api/auth/google/callback`,
    ADMIN_CLIENT_URL: 'http://localhost:5184',
    RAZORPAY_KEY_ID: 'rzp_test_e2e',
    RAZORPAY_KEY_SECRET: crypto.randomBytes(16).toString('hex'),
    RAZORPAY_PAYEE_NAME: 'E2E Payee',
    FOOD_IMAGES_DIR: '',
    SMTP_HOST: 'smtp.e2e.invalid',
    SMTP_PORT: '587',
    SMTP_SECURE: 'false',
    SMTP_USER: 'mailer@e2e.invalid',
    SMTP_PASS: 'not-a-real-password',
    SMTP_FROM_EMAIL: 'noreply@e2e.invalid',
    SMTP_FROM_NAME: 'E2E Mailer',
})

// ---- fake Razorpay API (orders only: what the onboarding service calls) ----
const rzOrders = new Map()
const rzAuth = `Basic ${Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString('base64')}`
function fakeRazorpay(url, init = {}) {
    const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
    const headers = new Headers(init.headers)
    if (headers.get('authorization') !== rzAuth) {
        return json(401, { error: { code: 'BAD_REQUEST_ERROR', description: 'Authentication failed' } })
    }
    const method = (init.method ?? 'GET').toUpperCase()
    if (method === 'POST' && url.pathname === '/v1/orders') {
        const body = JSON.parse(init.body)
        const order = {
            id: `order_E2E${crypto.randomBytes(6).toString('hex')}`,
            entity: 'order',
            amount: body.amount,
            amount_paid: 0,
            currency: body.currency ?? 'INR',
            receipt: body.receipt,
            notes: body.notes ?? {},
            status: 'created',
            created_at: Math.floor(Date.now() / 1000),
        }
        rzOrders.set(order.id, order)
        return json(200, order)
    }
    const match = url.pathname.match(/^\/v1\/orders\/([^/]+)$/)
    if (method === 'GET' && match) {
        const order = rzOrders.get(decodeURIComponent(match[1]))
        return order ? json(200, order) : json(400, { error: { code: 'BAD_REQUEST_ERROR', description: 'The id provided does not exist' } })
    }
    return json(404, { error: { code: 'BAD_REQUEST_ERROR', description: 'E2E fake Razorpay: unsupported call' } })
}

/** What Razorpay Checkout hands the browser after a payment: ids + HMAC signature (forge = wrong signature). */
function payRazorpayOrder(orderId, forge = false) {
    const order = rzOrders.get(orderId)
    if (!order) return null
    const paymentId = `pay_E2E${crypto.randomBytes(6).toString('hex')}`
    const signature = forge
        ? crypto.randomBytes(32).toString('hex')
        : crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET).update(`${orderId}|${paymentId}`).digest('hex')
    if (!forge) Object.assign(order, { status: 'paid', amount_paid: order.amount })
    return { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature }
}

// ---- no outbound HTTP from the server ----
const realFetch = globalThis.fetch
globalThis.fetch = async (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input.url)
    if (['localhost', '127.0.0.1'].includes(url.hostname)) return realFetch(input, init)
    if (url.protocol === 'https:' && url.hostname === 'api.razorpay.com') return fakeRazorpay(url, init)
    throw new Error(`E2E: outbound request blocked: ${url.origin}`)
}

// ---- email outbox ----
const outbox = []
// nodemailer ships separate ESM and CommonJS builds; the app's `import nodemailer from 'nodemailer'` gets the ESM one,
// so patch that exact module (verified below by sending through the app's own mail function).
const nodemailer = (await import(pathToFileURL(path.join(serverDir, 'node_modules/nodemailer/dist/esm/nodemailer.js')).href)).default
nodemailer.createTransport = () => ({
    sendMail: async (message) => {
        outbox.push({ ...message, sentAt: new Date().toISOString() })
        return { messageId: `e2e-${outbox.length}` }
    },
})

// ---- app + seed ----
const { startServer } = await import(fromServer('index.js'))
// Prove the stub is what the app really uses: send through the app's own mail function.
const { sendSmtpEmail } = await import(fromServer('src/services/notificationDispatch.service.js'))
await sendSmtpEmail({ to: 'probe@e2e.invalid', subject: 'probe', text: 'probe' }).catch(() => false)
if (outbox.length !== 1) throw new Error('E2E: the email stub is not active; refusing to start (real email could be sent).')
outbox.length = 0
await startServer()
const { seed } = await import(pathToFileURL(path.join(here, 'seed.mjs')).href)
const seedInfo = await seed(serverDir)

async function cleanupUploads() {
    const Admin = (await import(fromServer('src/models/admin/admin.model.js'))).default
    const { UPLOADS_ROOT } = await import(fromServer('src/services/upload.service.js'))
    const ids = (await Admin.find().select('_id').lean()).map((a) => String(a._id))
    const removed = []
    for (const id of ids) {
        if (!/^[0-9a-f]{24}$/.test(id)) continue
        const dir = path.join(UPLOADS_ROOT, 'admin', id)
        try {
            await fs.access(dir)
        } catch {
            continue
        }
        await fs.rm(dir, { recursive: true, force: true })
        removed.push(`admin/${id}`)
    }
    return removed
}

// ---- control API ----
http.createServer(async (req, res) => {
    const send = (status, body) => {
        res.writeHead(status, { 'content-type': 'application/json' })
        res.end(JSON.stringify(body))
    }
    try {
        if (req.method === 'GET' && req.url === '/seed') return send(200, seedInfo)
        if (req.method === 'GET' && req.url === '/outbox') return send(200, outbox)
        if (req.method === 'POST' && req.url === '/cleanup') return send(200, { removed: await cleanupUploads() })
        if (req.method === 'GET' && req.url === '/health') return send(200, { ok: true })
        if (req.method === 'GET' && req.url === '/razorpay/orders') return send(200, [...rzOrders.values()])
        if (req.method === 'POST' && req.url === '/razorpay/pay') {
            let raw = ''
            for await (const chunk of req) raw += chunk
            const { orderId, forge } = JSON.parse(raw || '{}')
            const payment = payRazorpayOrder(orderId, Boolean(forge))
            return payment ? send(200, payment) : send(404, { message: 'unknown order' })
        }
        return send(404, { message: 'not found' })
    } catch (error) {
        return send(500, { message: error.message })
    }
}).listen(CONTROL_PORT, '127.0.0.1', () => {
    console.log(`E2E control API on ${CONTROL_PORT}; database ${uri.replace(/\/rms_e2e_.*/, '/rms_e2e_*')}`)
})

const stop = async () => {
    await mongo.stop().catch(() => {})
    process.exit(0)
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
