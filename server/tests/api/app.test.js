// App-level behaviour: error handler, CORS, body limits, static uploads, public menu, auth misconfiguration.
import { describe, expect, it, vi } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import app from '../../index.js'
import { UPLOADS_ROOT } from '../../src/services/upload.service.js'
import Admin from '../../src/models/admin/admin.model.js'
import Branch from '../../src/models/admin/branch.model.js'
import SuperSetting from '../../src/models/superAdmin/superSetting.model.js'
import { anon, api, asUser, PNG_DATA_URL } from '../helpers/api.js'
import { createCategory, createMenuItem, createRestaurant, createTable } from '../helpers/factories.js'

/** The global error handler is the last middleware registered on the app. */
const errorHandler = app.router.stack.at(-1).handle
function runHandler(error) {
    const res = { headersSent: false, statusCode: 200, body: null }
    res.status = (c) => ((res.statusCode = c), res)
    res.json = (b) => ((res.body = b), res)
    errorHandler(error, {}, res, () => {})
    return res
}

describe('global error handler', () => {
    it.each([
        [{ code: 11000, keyPattern: { email: 1 } }, 409, 'An account with this email already exists.'],
        [{ code: 11000, keyPattern: { phone: 1 } }, 409, 'An account with this mobile number already exists.'],
        [{ code: 11000, keyValue: { slug: 'x' } }, 409, 'A category or item with this name already exists.'],
        [{ code: 11000, keyPattern: { tableNumber: 1 } }, 409, 'This table number already exists in the branch.'],
        [{ code: 11000 }, 409, 'A record with this value already exists.'],
        [Object.assign(new Error('bad field'), { name: 'ValidationError' }), 400, 'bad field'],
        [Object.assign(new Error('Cast to ObjectId failed'), { name: 'CastError' }), 400, 'Cast to ObjectId failed'],
        [Object.assign(new Error('Nope'), { statusCode: 404 }), 404, 'Nope'],
        [Object.assign(new Error('Too large'), { status: 413 }), 413, 'Too large'],
    ])('%# maps to %i', (error, status, message) => {
        const res = runHandler(error)
        expect(res.statusCode).toBe(status)
        expect(res.body).toEqual({ message })
    })

    it('unknown errors become a generic 500 without leaking details', () => {
        const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
        const res = runHandler(new Error('connection string mongodb://user:pw@host leaked'))
        expect(res.statusCode).toBe(500)
        expect(res.body).toEqual({ message: 'Internal server error.' })
        spy.mockRestore()
    })

    it('passes on when headers were already sent', () => {
        const next = vi.fn()
        const err = new Error('late')
        errorHandler(err, {}, { headersSent: true }, next)
        expect(next).toHaveBeenCalledWith(err)
    })

    it('malformed JSON → 400 JSON response', async () => {
        const res = await api().post('/api/v1/admin/auth/login').set('Content-Type', 'application/json').send('{"email":')
        expect(res.status).toBe(400)
        expect(res.body).toHaveProperty('message')
    })

    it('a body over 15 MB → 413', async () => {
        const res = await api().post('/api/v1/admin/auth/login').set('Content-Type', 'application/json').send(JSON.stringify({ blob: 'x'.repeat(16 * 1024 * 1024) }))
        expect(res.status).toBe(413)
        expect(res.body.message).toMatch(/upload is too large/i)
    })

    it('an invalid ObjectId inside a model query is a 400, not a 500', async () => {
        const { token } = await createRestaurant()
        const res = await asUser(token).get('/admin/orders?branchId=123')
        expect(res.status).toBe(400)
    })
})

describe('CORS', () => {
    it('allows configured origins with credentials', async () => {
        const res = await api().get('/api/v1/health').set('Origin', 'http://localhost:5174')
        expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5174')
        expect(res.headers['access-control-allow-credentials']).toBe('true')
    })

    it('does not reflect unknown origins', async () => {
        const res = await api().get('/api/v1/health').set('Origin', 'https://evil.test')
        expect(res.headers['access-control-allow-origin']).toBeUndefined()
    })

    it('answers preflight for allowed origins', async () => {
        const res = await api().options('/api/v1/admin/auth/login').set('Origin', 'http://localhost:5173').set('Access-Control-Request-Method', 'POST')
        expect(res.status).toBe(204)
        expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173')
    })
})

describe('static uploads', () => {
    it('serves uploaded images and blocks path traversal', async () => {
        const { token } = await createRestaurant()
        const logo = (await asUser(token).patch('/admin/settings').send({ appearance: { logoUrl: PNG_DATA_URL } })).body.settings.appearance.logoUrl
        const res = await api().get(logo)
        expect(res.status).toBe(200)
        expect(res.headers['content-type']).toBe('image/png')
        expect((await api().get('/uploads/../package.json')).status).toBe(404)
        expect((await api().get('/uploads/..%2f..%2fpackage.json')).status).toBe(404)
        expect((await api().get('/uploads/..%5c..%5cpackage.json')).status).toBe(404)
    })

    it('BUG-002: uploads are served with nosniff and a sandbox CSP (covers SVGs stored before the fix)', async () => {
        const dir = path.join(UPLOADS_ROOT, 'legacy-test')
        fs.mkdirSync(dir, { recursive: true })
        fs.writeFileSync(path.join(dir, 'old.svg'), '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')
        try {
            const res = await api().get('/uploads/legacy-test/old.svg')
            expect(res.status).toBe(200)
            expect(res.headers['x-content-type-options']).toBe('nosniff')
            expect(res.headers['content-security-policy']).toMatch(/sandbox/)
            expect(res.headers['content-security-policy']).toMatch(/default-src 'none'/)
        } finally {
            fs.rmSync(dir, { recursive: true, force: true })
        }
    })

    it('unknown API routes → 404', async () => {
        expect((await api().get('/api/v1/does-not-exist')).status).toBe(404)
    })
})

describe('GET /public/menu/branch', () => {
    async function shop() {
        const r = await createRestaurant({ restaurantName: 'Udupi Corner' })
        const table = await createTable(r.admin, r.branch, { tableNumber: 'A1' })
        const cat = await createCategory(r.admin, { branchId: r.branch._id, name: 'Tiffin' })
        await createMenuItem(r.admin, { branchId: r.branch._id, categoryId: cat._id, name: 'Idli', price: 40, costPrice: 12 })
        return { ...r, table }
    }

    it('returns restaurant, branch, table, categories and items for a valid QR', async () => {
        const s = await shop()
        const res = await anon.get(`/public/menu/branch?token=${s.table.qrToken}&branchId=${s.branch._id}`)
        expect(res.status).toBe(200)
        expect(res.body.restaurant.name).toBe('Udupi Corner')
        expect(res.body.table).toMatchObject({ tableNumber: 'A1', orderType: 'dine_in' })
        expect(res.body.categories.map((c) => c.name)).toEqual(['Tiffin'])
        expect(res.body.items[0]).toMatchObject({ name: 'Idli', price: 40, isAvailable: true })
        expect(res.body.branch.orderSettings).toMatchObject({ orderingEnabled: true })
        // internal fields are not exposed to customers
        const text = JSON.stringify(res.body)
        for (const secret of ['adminId', 'qrToken', 'ingredients', 'costPrice', 'email', 'passwordHash']) expect(text).not.toContain(secret)
    })

    it('403 without a token; 404 for unknown token, wrong branch, inactive branch, suspended restaurant', async () => {
        const s = await shop()
        const other = await shop()
        expect((await anon.get(`/public/menu/branch?branchId=${s.branch._id}`)).status).toBe(403)
        expect((await anon.get('/public/menu/branch?token=nope')).status).toBe(404)
        expect((await anon.get(`/public/menu/branch?token=${s.table.qrToken}&branchId=${other.branch._id}`)).status).toBe(404)
        expect((await anon.get(`/public/menu/branch?token=${s.table.qrToken}&branchId=bad`)).status).toBe(400)
        await Admin.updateOne({ _id: s.admin._id }, { status: 'suspended' })
        expect((await anon.get(`/public/menu/branch?token=${s.table.qrToken}`)).status).toBe(404)
        await Branch.updateOne({ _id: other.branch._id }, { status: 'inactive' })
        expect((await anon.get(`/public/menu/branch?token=${other.table.qrToken}`)).status).toBe(404)
    })

    it('a branch never shows another branch\'s or tenant\'s dishes', async () => {
        const s = await shop()
        const other = await shop()
        await createMenuItem(other.admin, { branchId: other.branch._id, name: 'Secret Recipe' })
        const res = await anon.get(`/public/menu/branch?token=${s.table.qrToken}`)
        expect(res.body.items.map((i) => i.name)).toEqual(['Idli'])
    })

    it('platform-features reflects the delivery switch', async () => {
        expect((await anon.get('/public/menu/platform-features')).body).toEqual({ deliveryEnabled: false })
        await SuperSetting.getSettings()
        await SuperSetting.updateOne({ key: 'global' }, { 'general.deliveryEnabled': true })
        expect((await anon.get('/public/menu/platform-features')).body).toEqual({ deliveryEnabled: true })
    })
})

describe('JWT_SECRET misconfiguration', () => {
    it('owner and super admin guards answer 503 when the secret is shorter than 32 bytes', async () => {
        vi.resetModules()
        vi.doMock('../../src/config/env.js', async (importOriginal) => ({ ...(await importOriginal()), jwtSecret: 'too-short' }))
        try {
            const { requireSession } = await import('../../src/middleware/requireAdmin.js')
            const { requireSuperAdmin } = await import('../../src/middleware/requireSuperAdmin.js')
            const fakeRes = () => {
                const r = { statusCode: 0, body: null }
                r.status = (c) => ((r.statusCode = c), r)
                r.json = (b) => ((r.body = b), r)
                return r
            }
            const next = vi.fn()
            const r1 = fakeRes()
            await requireSession({ headers: { authorization: 'Bearer abc.def.ghi' } }, r1, next)
            expect(r1.statusCode).toBe(503)
            const r2 = fakeRes()
            await requireSuperAdmin({ headers: { cookie: 'superAdminToken=abc' } }, r2, next)
            expect(r2.statusCode).toBe(503)
            expect(next).not.toHaveBeenCalled()
        } finally {
            vi.doUnmock('../../src/config/env.js')
            vi.resetModules()
        }
    })
})
