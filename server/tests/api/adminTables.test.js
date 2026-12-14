import fs from 'node:fs'
import path from 'node:path'
import mongoose from 'mongoose'
import { describe, expect, it } from 'vitest'
import Branch from '../../src/models/admin/branch.model.js'
import Table from '../../src/models/admin/table.model.js'
import { calculateDistanceMeters } from '../../src/modules/admin/tables/adminTables.service.js'
import { UPLOADS_ROOT } from '../../src/services/upload.service.js'
import { anon, asUser, PNG_DATA_URL } from '../helpers/api.js'
import { createBranch, createManager, createRestaurant, createStaff, createTable } from '../helpers/factories.js'
import { routeFetch } from '../helpers/fetch.js'

const T = '/admin/tables'
const GEO = { latitude: 12.9716, longitude: 77.5946, radiusMeters: 100 }
const fakeId = () => String(new mongoose.Types.ObjectId())
const onDisk = (p) => fs.existsSync(path.join(UPLOADS_ROOT, p.replace(/^\/uploads\//, '')))

async function geoRestaurant() {
    const r = await createRestaurant({ branch: { geofence: { enabled: true, ...GEO } } })
    return r
}

describe('GET /admin/tables (overview)', () => {
    it('owner gets branches, active branch, tables and QR credit', async () => {
        const { token, admin, branch } = await geoRestaurant()
        await createTable(admin, branch, { tableNumber: 'T1' })
        const res = await asUser(token).get(T)
        expect(res.status).toBe(200)
        expect(res.body.branch._id).toBe(String(branch._id))
        expect(res.body.tables).toHaveLength(1)
        expect(res.body.qrCredit).toHaveProperty('enabled')
    })

    it('owner can pick a branch; another tenant\'s branchId → 404', async () => {
        const A = await geoRestaurant()
        const B = await geoRestaurant()
        const b2 = await createBranch(A.admin)
        expect((await asUser(A.token).get(`${T}?branchId=${b2._id}`)).body.branch._id).toBe(String(b2._id))
        expect((await asUser(A.token).get(`${T}?branchId=${B.branch._id}`)).status).toBe(404)
        expect((await asUser(A.token).get(`${T}?branchId=nope`)).status).toBe(400)
    })

    it('a manager is pinned to their branch regardless of the query', async () => {
        const { admin, branch } = await geoRestaurant()
        const b2 = await createBranch(admin)
        const { token } = await createManager(admin, b2)
        const res = await asUser(token).get(`${T}?branchId=${branch._id}`)
        expect(res.body.branch._id).toBe(String(b2._id))
        expect(res.body.branches).toHaveLength(1)
    })

    it('creates a main branch on the fly for an owner with none', async () => {
        const { token, admin } = await createRestaurant()
        await Branch.deleteMany({ adminId: admin._id })
        const res = await asUser(token).get(T)
        expect(res.status).toBe(200)
        expect(res.body.branch.isMainBranch).toBe(true)
    })

    it('staff need tables.manage / orders.view / orders.create', async () => {
        const { admin, branch } = await geoRestaurant()
        const { token: host } = await createStaff(admin, branch, { role: 'host' })
        const { token: none } = await createStaff(admin, branch, { role: 'other', permissions: ['menu.view'] })
        expect((await asUser(host).get(T)).status).toBe(200)
        expect((await asUser(none).get(T)).status).toBe(403)
    })
})

describe('POST /admin/tables', () => {
    it('201 creates a dine-in table with a unique QR token', async () => {
        const { token, branch } = await geoRestaurant()
        const res = await asUser(token).post(T).send({ branchId: String(branch._id), tableNumber: 't-01', capacity: 6, area: 'Patio' })
        expect(res.status).toBe(201)
        expect(res.body.table).toMatchObject({ tableNumber: 'T-01', capacity: 6, area: 'Patio', orderType: 'dine_in' })
        expect(res.body.table.qrToken).toMatch(/^[a-f0-9]{24}$/)
    })

    it('one takeaway QR per branch (second → 409)', async () => {
        const { token } = await geoRestaurant()
        const first = await asUser(token).post(T).send({ orderType: 'takeaway' })
        expect(first.status).toBe(201)
        expect(first.body.table).toMatchObject({ tableNumber: 'TAKEAWAY', capacity: 1, area: 'Counter' })
        expect((await asUser(token).post(T).send({ orderType: 'takeaway' })).status).toBe(409)
    })

    it('409 duplicate table number in the same branch; allowed in another branch', async () => {
        const { token, admin } = await geoRestaurant()
        const b2 = await createBranch(admin, { geofence: GEO })
        await asUser(token).post(T).send({ tableNumber: 'A1' })
        expect((await asUser(token).post(T).send({ tableNumber: 'a1' })).status).toBe(409)
        expect((await asUser(token).post(T).send({ branchId: String(b2._id), tableNumber: 'A1' })).status).toBe(201)
    })

    it.each(['', '!!', '-A', 'x'.repeat(31)])('400 for an invalid table number %j', async (tableNumber) => {
        const { token } = await geoRestaurant()
        expect((await asUser(token).post(T).send({ tableNumber })).status).toBe(400)
    })

    it('400 when the branch geo-fence is not configured', async () => {
        const { token } = await createRestaurant()
        const res = await asUser(token).post(T).send({ tableNumber: 'T1' })
        expect(res.status).toBe(400)
        expect(res.body.message).toMatch(/geo-fence/)
    })

    it('owner cannot create a table in another tenant\'s branch', async () => {
        const A = await geoRestaurant()
        const B = await geoRestaurant()
        expect((await asUser(A.token).post(T).send({ branchId: String(B.branch._id), tableNumber: 'X1' })).status).toBe(404)
        expect(await Table.countDocuments({ branchId: B.branch._id })).toBe(0)
    })

    it('a manager\'s table always lands in their own branch', async () => {
        const { admin, branch } = await geoRestaurant()
        const b2 = await createBranch(admin, { geofence: GEO })
        const { token } = await createManager(admin, b2)
        const res = await asUser(token).post(T).send({ branchId: String(branch._id), tableNumber: 'M1' })
        expect(res.status).toBe(201)
        expect(res.body.table.branchId).toBe(String(b2._id))
    })

    it('403 for staff (even with tables.manage)', async () => {
        const { admin, branch } = await geoRestaurant()
        const { token } = await createStaff(admin, branch, { role: 'host' })
        expect((await asUser(token).post(T).send({ tableNumber: 'S1' })).status).toBe(403)
    })
})

describe('POST /admin/tables/bulk-create and bulk-delete', () => {
    it('creates padded numbers, skips existing ones, caps at 50', async () => {
        const { token, admin, branch } = await geoRestaurant()
        await createTable(admin, branch, { tableNumber: 'T-02' })
        const res = await asUser(token).post(`${T}/bulk-create`).send({ prefix: 'T-', startNumber: 1, count: 10 })
        expect(res.status).toBe(201)
        expect(res.body.count).toBe(9)
        expect(res.body.tables.map((t) => t.tableNumber)).toContain('T-10')
        const big = await asUser(token).post(`${T}/bulk-create`).send({ prefix: 'B', count: 500 })
        expect(big.body.count).toBe(50)
    })

    it('bulk-delete removes only the caller\'s tables', async () => {
        const A = await geoRestaurant()
        const B = await geoRestaurant()
        const a1 = await createTable(A.admin, A.branch)
        const b1 = await createTable(B.admin, B.branch)
        const res = await asUser(A.token).post(`${T}/bulk-delete`).send({ tableIds: [String(a1._id), String(b1._id)] })
        expect(res.status).toBe(200)
        expect(res.body.deletedCount).toBe(1)
        expect(await Table.exists({ _id: b1._id })).toBeTruthy()
        expect((await asUser(A.token).post(`${T}/bulk-delete`).send({ tableIds: [] })).status).toBe(400)
    })
})

describe('PATCH / DELETE /admin/tables/:id', () => {
    it('updates number, label, area, capacity, status and can regenerate the QR', async () => {
        const { token, admin, branch } = await geoRestaurant()
        const t = await createTable(admin, branch, { tableNumber: 'T1' })
        const res = await asUser(token).patch(`${T}/${t._id}`).send({ tableNumber: 'T9', label: 'Window', area: 'Roof', capacity: 99, status: 'reserved', regenerateQr: true })
        expect(res.status).toBe(200)
        expect(res.body.table).toMatchObject({ tableNumber: 'T9', label: 'Window', area: 'Roof', capacity: 50, status: 'reserved' })
        expect(res.body.table.qrToken).not.toBe(t.qrToken)
    })

    it('400 invalid number/status, 409 number clash, 404 other tenant, 400 bad id', async () => {
        const A = await geoRestaurant()
        const B = await geoRestaurant()
        const t1 = await createTable(A.admin, A.branch, { tableNumber: 'T1' })
        await createTable(A.admin, A.branch, { tableNumber: 'T2' })
        const bt = await createTable(B.admin, B.branch)
        expect((await asUser(A.token).patch(`${T}/${t1._id}`).send({ tableNumber: '??' })).status).toBe(400)
        expect((await asUser(A.token).patch(`${T}/${t1._id}`).send({ status: 'broken' })).status).toBe(400)
        expect((await asUser(A.token).patch(`${T}/${t1._id}`).send({ tableNumber: 'T2' })).status).toBe(409)
        expect((await asUser(A.token).patch(`${T}/${bt._id}`).send({ label: 'pwned' })).status).toBe(404)
        expect((await asUser(A.token).patch(`${T}/nope`).send({})).status).toBe(400)
        expect((await asUser(A.token).delete(`${T}/${bt._id}`)).status).toBe(404)
        expect((await Table.findById(bt._id)).label).not.toBe('pwned')
    })

    it('delete works once, then 404', async () => {
        const { token, admin, branch } = await geoRestaurant()
        const t = await createTable(admin, branch)
        expect((await asUser(token).delete(`${T}/${t._id}`)).status).toBe(200)
        expect((await asUser(token).delete(`${T}/${t._id}`)).status).toBe(404)
    })

    it('a manager cannot touch tables of another branch', async () => {
        const { admin, branch } = await geoRestaurant()
        const b2 = await createBranch(admin)
        const { token } = await createManager(admin, b2)
        const t = await createTable(admin, branch)
        expect((await asUser(token).patch(`${T}/${t._id}`).send({ label: 'x' })).status).toBe(404)
        expect((await asUser(token).delete(`${T}/${t._id}`)).status).toBe(404)
    })
})

describe('branch geofence / theme / order-settings', () => {
    it('PATCH geofence saves coordinates and clamps the radius', async () => {
        const { token, branch } = await createRestaurant()
        const res = await asUser(token).patch(`${T}/branches/${branch._id}/geofence`).send({ latitude: 19.07, longitude: 72.87, radiusMeters: 99999 })
        expect(res.status).toBe(200)
        expect(res.body.branch.geofence).toMatchObject({ enabled: true, latitude: 19.07, longitude: 72.87, radiusMeters: 5000 })
    })

    it.each([{}, { latitude: 91, longitude: 0 }, { latitude: 0, longitude: 181 }, { latitude: 'x', longitude: 1 }, { latitude: '', longitude: '' }])(
        'geofence 400 for %j',
        async (body) => {
            const { token, branch } = await createRestaurant()
            expect((await asUser(token).patch(`${T}/branches/${branch._id}/geofence`).send(body)).status).toBe(400)
        },
    )

    it('PATCH theme validates hex colours', async () => {
        const { token, branch } = await createRestaurant()
        const ok = await asUser(token).patch(`${T}/branches/${branch._id}/theme`).send({ preset: 'ocean', primaryColor: '#123ABC' })
        expect(ok.status).toBe(200)
        expect(ok.body.branch.customerTheme.primaryColor.toLowerCase()).toBe('#123abc')
        expect((await asUser(token).patch(`${T}/branches/${branch._id}/theme`).send({ primaryColor: 'red' })).status).toBe(400)
    })

    it('PATCH order-settings: payment modes, UPI requirement, notification roles', async () => {
        const { token, branch } = await createRestaurant()
        const url = `${T}/branches/${branch._id}/order-settings`
        expect((await asUser(token).patch(url).send({ paymentModes: ['manual_upi'] })).status).toBe(400)
        expect((await asUser(token).patch(url).send({ paymentModes: ['bitcoin'] })).status).toBe(400)
        const ok = await asUser(token).patch(url).send({ paymentModes: ['pay_at_desk', 'manual_upi'], upiId: 'shop@upi', orderingEnabled: false, notifications: { orderCreatedRoles: ['owner', 'hacker'] } })
        expect(ok.status).toBe(200)
        expect(ok.body.branch.orderSettings).toMatchObject({ orderingEnabled: false, upiId: 'shop@upi' })
        expect(ok.body.branch.orderSettings.paymentModes).toEqual(['pay_at_desk', 'manual_upi'])
        expect(ok.body.branch.orderSettings.notifications.orderCreatedRoles).not.toContain('hacker')
    })

    it('other tenant\'s branch → 404 for every branch endpoint', async () => {
        const A = await createRestaurant()
        const B = await createRestaurant()
        for (const [sub, body] of [['geofence', GEO], ['theme', { primaryColor: '#000000' }], ['splash', { header: 'x' }], ['order-settings', { orderingEnabled: false }], ['qr-design', { design: null }]]) {
            const res = await asUser(A.token).patch(`${T}/branches/${B.branch._id}/${sub}`).send(body)
            expect(res.status, sub).toBe(404)
        }
        expect((await Branch.findById(B.branch._id)).orderSettings.orderingEnabled).toBe(true)
    })
})

describe('splash screen and QR design uploads', () => {
    it('splash: saves a data-URL logo, then replaces and deletes the old file', async () => {
        const { token, branch, admin } = await createRestaurant()
        const url = `${T}/branches/${branch._id}/splash`
        const first = await asUser(token).patch(url).send({ logoUrl: PNG_DATA_URL, header: 'Hi', durationSeconds: 99 })
        expect(first.status).toBe(200)
        const logo1 = first.body.branch.splashScreen.logoUrl
        expect(logo1).toMatch(new RegExp(`^/uploads/admin/${admin._id}/branches/splash-`))
        expect(first.body.branch.splashScreen.durationSeconds).toBe(10)
        expect(onDisk(logo1)).toBe(true)
        const second = await asUser(token).patch(url).send({ logoUrl: PNG_DATA_URL })
        expect(onDisk(logo1)).toBe(false)
        await asUser(token).patch(url).send({ logoUrl: '' })
        expect(onDisk(second.body.branch.splashScreen.logoUrl)).toBe(false)
    })

    // BUG-003 (FIXED)
    it('BUG-003 (splash): an owner cannot delete another restaurant\'s file through the splash logo', async () => {
        const A = await createRestaurant()
        const B = await createRestaurant()
        const bLogo = (await asUser(B.token).patch(`${T}/branches/${B.branch._id}/splash`).send({ logoUrl: PNG_DATA_URL })).body.branch.splashScreen.logoUrl
        await asUser(A.token).patch(`${T}/branches/${A.branch._id}/splash`).send({ logoUrl: bLogo })
        await asUser(A.token).patch(`${T}/branches/${A.branch._id}/splash`).send({ logoUrl: '' })
        expect(onDisk(bLogo)).toBe(true)
    })

    it('qr-design: saves image elements, rejects bad input, and design:null resets + deletes files', async () => {
        const { token, branch } = await createRestaurant()
        const url = `${T}/branches/${branch._id}/qr-design`
        expect((await asUser(token).patch(url).send({})).status).toBe(400)
        expect((await asUser(token).patch(url).send({ design: { elements: 'x' } })).status).toBe(400)
        expect((await asUser(token).patch(url).send({ design: { elements: [{ type: 'image', src: 'javascript:1' }] } })).status).toBe(400)
        const many = { design: { elements: Array.from({ length: 500 }, () => ({ type: 'text', text: 'x' })) } }
        expect((await asUser(token).patch(url).send(many)).status).toBe(400)

        const res = await asUser(token).patch(url).send({ design: { logoUrl: PNG_DATA_URL, elements: [{ type: 'image', src: PNG_DATA_URL }, { type: 'text', text: 'Scan me' }] } })
        expect(res.status).toBe(200)
        const d = res.body.branch.qrPrintDesign
        expect(d.version).toBe(1)
        expect(d.logoUrl).toMatch(/^\/uploads\//)
        expect(d.elements[0].src).toMatch(/^\/uploads\//)
        expect(onDisk(d.logoUrl)).toBe(true)

        const reset = await asUser(token).patch(url).send({ design: null })
        expect(reset.body.branch.qrPrintDesign).toBeNull()
        expect(onDisk(d.logoUrl)).toBe(false)
    })

    it('BUG-003 (qr-design): another restaurant\'s image used in a QR design is not deleted on reset or replace', async () => {
        const A = await createRestaurant()
        const B = await createRestaurant()
        const bDesign = (await asUser(B.token).patch(`${T}/branches/${B.branch._id}/qr-design`).send({ design: { logoUrl: PNG_DATA_URL, elements: [] } })).body.branch.qrPrintDesign
        const aUrl = `${T}/branches/${A.branch._id}/qr-design`
        await asUser(A.token).patch(aUrl).send({ design: { logoUrl: bDesign.logoUrl, elements: [{ type: 'image', src: bDesign.logoUrl }] } })
        await asUser(A.token).patch(aUrl).send({ design: { logoUrl: '', elements: [] } }) // replace: orphan cleanup
        await asUser(A.token).patch(aUrl).send({ design: { logoUrl: bDesign.logoUrl, elements: [] } })
        await asUser(A.token).patch(aUrl).send({ design: null }) // reset
        expect(onDisk(bDesign.logoUrl)).toBe(true)
    })
})

describe('POST /admin/tables/theme/generate-ai', () => {
    // BUG-007 (FIXED): the check now looks at the user's answers, not the assembled prompt.
    it('BUG-007: 400 with no answers', async () => {
        const { token } = await createRestaurant()
        expect((await asUser(token).post(`${T}/theme/generate-ai`).send({})).status).toBe(400)
    })

    it('BUG-007: branch name, theme mode or blank answers alone are refused, and Gemini is never called', async () => {
        process.env.GEMINI_API_KEY = 'test-key'
        try {
            const { token } = await createRestaurant()
            for (const body of [
                { branchName: 'Downtown', themeMode: 'Dark Mode' },
                { branchName: 'Downtown', cuisine: '   ', emotion: '', description: '  ', themeMode: 'Light Mode' },
                { cuisine: 42 },
            ]) {
                const res = await asUser(token).post(`${T}/theme/generate-ai`).send(body)
                expect(res.status).toBe(400)
                expect(res.body.message).toMatch(/Answer at least a few theme questions/)
            }
            expect(fetch).not.toHaveBeenCalled()
        } finally {
            process.env.GEMINI_API_KEY = ''
        }
    })

    it.each([['cuisine', 'Thai'], ['restaurantType', 'Cafe'], ['emotion', 'Cozy'], ['foodType', 'Vegan'], ['description', 'Rooftop bar'], ['prompt', 'Ocean blues']])(
        'BUG-007: one real answer (%s) is enough',
        async (key, value) => {
            const { token } = await createRestaurant()
            const res = await asUser(token).post(`${T}/theme/generate-ai`).send({ branchName: 'Downtown', [key]: value })
            expect(res.status).toBe(200)
            expect(res.body.source).toBe('smart-fallback')
        },
    )

    it('without a Gemini key returns a keyword-based fallback palette', async () => {
        const { token } = await createRestaurant()
        const res = await asUser(token).post(`${T}/theme/generate-ai`).send({ cuisine: 'Italian pizza', themeMode: 'dark' })
        expect(res.status).toBe(200)
        expect(res.body.source).toBe('smart-fallback')
        expect(res.body.theme.backgroundColor).toBe('#0f172a')
        expect(fetch).not.toHaveBeenCalled()
    })

    it('with a Gemini key uses the AI palette when it is valid, and falls back when it is not', async () => {
        process.env.GEMINI_API_KEY = 'test-key'
        try {
            const { token } = await createRestaurant()
            const palette = { themeName: 'Sunset', rationale: 'warm', primaryColor: '#AA0000', secondaryColor: '#00AA00', backgroundColor: '#FFFFFF', surfaceColor: '#FAFAFA', textColor: '#111111' }
            routeFetch([['generativelanguage.googleapis.com', () => ({ body: { candidates: [{ content: { parts: [{ text: '```json\n' + JSON.stringify(palette) + '\n```' }] } }] } })]])
            const res = await asUser(token).post(`${T}/theme/generate-ai`).send({ cuisine: 'Thai' })
            expect(res.body.source).toBe('gemini')
            expect(res.body.theme.primaryColor).toBe('#aa0000')

            routeFetch([['generativelanguage.googleapis.com', () => ({ body: { candidates: [{ content: { parts: [{ text: '{"primaryColor":"red"}' }] } }] } })]])
            expect((await asUser(token).post(`${T}/theme/generate-ai`).send({ cuisine: 'Thai' })).body.source).toBe('smart-fallback')

            routeFetch([['generativelanguage.googleapis.com', () => { throw new Error('network') }]])
            expect((await asUser(token).post(`${T}/theme/generate-ai`).send({ cuisine: 'Thai' })).body.source).toBe('smart-fallback')
        } finally {
            process.env.GEMINI_API_KEY = ''
        }
    })
})

describe('POST /admin/tables/verify-location', () => {
    it('inside / outside the radius, takeaway always allowed', async () => {
        const { token, admin, branch } = await geoRestaurant()
        const t = await createTable(admin, branch)
        const take = await createTable(admin, branch, { orderType: 'takeaway' })
        const inside = await asUser(token).post(`${T}/verify-location`).send({ qrToken: t.qrToken, latitude: GEO.latitude, longitude: GEO.longitude })
        expect(inside.body).toMatchObject({ allowed: true, geofenceEnabled: true, distanceMeters: 0 })
        const outside = await asUser(token).post(`${T}/verify-location`).send({ qrToken: t.qrToken, latitude: 13.0, longitude: 77.6 })
        expect(outside.body.allowed).toBe(false)
        expect((await asUser(token).post(`${T}/verify-location`).send({ qrToken: take.qrToken })).body.allowed).toBe(true)
        expect((await asUser(token).post(`${T}/verify-location`).send({ qrToken: t.qrToken })).status).toBe(400)
    })

    it('404 for another tenant\'s QR; 403 when no geofence is set', async () => {
        const A = await geoRestaurant()
        const B = await createRestaurant()
        const bt = await createTable(B.admin, B.branch)
        expect((await asUser(A.token).post(`${T}/verify-location`).send({ qrToken: bt.qrToken, latitude: 1, longitude: 1 })).status).toBe(404)
        expect((await asUser(B.token).post(`${T}/verify-location`).send({ qrToken: bt.qrToken, latitude: 1, longitude: 1 })).status).toBe(403)
    })

    it('401 anonymous', async () => {
        expect((await anon.post(`${T}/verify-location`).send({})).status).toBe(401)
    })
})

describe('calculateDistanceMeters (unit)', () => {
    it('is 0 for the same point and ~111 km per degree of latitude', () => {
        expect(calculateDistanceMeters(10, 10, 10, 10)).toBe(0)
        expect(calculateDistanceMeters(0, 0, 1, 0)).toBeGreaterThan(111000)
        expect(calculateDistanceMeters(0, 0, 1, 0)).toBeLessThan(111400)
    })

    it('unused id helper sanity', () => {
        expect(fakeId()).toMatch(/^[a-f\d]{24}$/)
    })
})
