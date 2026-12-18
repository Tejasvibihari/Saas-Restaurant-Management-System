import { describe, expect, it } from 'vitest'
import AdminSetting from '../../src/models/admin/adminSetting.model.js'
import Branch from '../../src/models/admin/branch.model.js'
import QrEvent from '../../src/models/admin/qrEvent.model.js'
import { anon, asSuper, asUser } from '../helpers/api.js'
import { createMenuItem, createRestaurant, createSuperAdmin, createTable } from '../helpers/factories.js'

const EVENTS = '/public/analytics/events'
const ANALYTICS = '/super-admin/qr-analytics'
const DAY_MS = 24 * 60 * 60 * 1000

async function shop(name = 'Udupi Corner') {
    const r = await createRestaurant({ restaurantName: name })
    const table = await createTable(r.admin, r.branch, { tableNumber: 'A1' })
    const dish = await createMenuItem(r.admin, { branchId: r.branch._id, name: 'Idli' })
    return { ...r, table, dish }
}
const send = (s, type, visitorId = 'visitor-1', extra = {}) =>
    anon.post(EVENTS).send({ token: s.table.qrToken, visitorId, type, ...extra })

describe('POST /public/analytics/events', () => {
    it('stores the event against the table, branch and restaurant of the QR code', async () => {
        const s = await shop()
        expect((await send(s, 'scan')).status).toBe(204)
        expect((await send(s, 'dish_view', 'visitor-1', { menuItemId: String(s.dish._id) })).status).toBe(204)
        const [scan, view] = await QrEvent.find().sort({ createdAt: 1, _id: 1 }).lean()
        expect(scan).toMatchObject({ type: 'scan', tableNumber: 'A1', orderType: 'dine_in', adminId: s.admin._id, branchId: s.branch._id, tableId: s.table._id })
        expect(view.menuItemId).toEqual(s.dish._id)
    })

    it('rejects bad input, unknown QR codes and another restaurant\'s dish', async () => {
        const s = await shop()
        const other = await shop('Other')
        expect((await anon.post(EVENTS).send({ visitorId: 'visitor-1', type: 'scan' })).status).toBe(403)
        expect((await anon.post(EVENTS).send({ token: { $ne: '' }, visitorId: 'visitor-1', type: 'scan' })).status).toBe(403)
        expect((await anon.post(EVENTS).send({ token: 'nope', visitorId: 'visitor-1', type: 'scan' })).status).toBe(404)
        expect((await send(s, 'hack')).status).toBe(400)
        expect((await send(s, 'scan', 'x')).status).toBe(400)
        expect((await send(s, 'dish_view')).status).toBe(400)
        expect((await send(s, 'dish_view', 'visitor-1', { menuItemId: String(other.dish._id) })).status).toBe(404)
        expect(await QrEvent.countDocuments()).toBe(0)
    })
})

describe('GET /super-admin/qr-analytics', () => {
    it('requires a super admin', async () => {
        const s = await shop()
        expect((await anon.get(ANALYTICS)).status).toBe(401)
        expect((await asUser(s.token).get(ANALYTICS)).status).toBe(401)
    })

    it('returns zeros, with every day present, before the first scan', async () => {
        const { token } = await createSuperAdmin()
        const { status, body } = await asSuper(token).get(`${ANALYTICS}?days=7`)
        expect(status).toBe(200)
        expect(body.trend).toHaveLength(7)
        expect(body.hours).toHaveLength(24)
        expect(body.kpis).toMatchObject({ scansToday: 0, scans: { current: 0, change: 0 } })
        expect(body.restaurants).toEqual([])
    })

    it('counts scans per day, unique visitors, engagement, tables and dishes', async () => {
        const { token } = await createSuperAdmin()
        const a = await shop('Alpha')
        const b = await shop('Beta')
        const menuItemId = String(a.dish._id)
        for (const visitor of ['visitor-1', 'visitor-1', 'visitor-2']) await send(a, 'scan', visitor)
        await send(a, 'dish_view', 'visitor-1', { menuItemId })
        await send(a, 'add_to_cart', 'visitor-1', { menuItemId })
        await send(a, 'add_to_cart', 'visitor-1', { menuItemId })
        await send(a, 'order_placed', 'visitor-1')
        await send(b, 'scan', 'visitor-3')
        const base = { adminId: a.admin._id, branchId: a.branch._id, tableId: a.table._id, tableNumber: 'A1', type: 'scan' }
        await QrEvent.create([
            { ...base, visitorId: 'visitor-1', createdAt: new Date(Date.now() - DAY_MS) },
            { ...base, visitorId: 'visitor-9', createdAt: new Date(Date.now() - 8 * DAY_MS) },
            { ...base, visitorId: 'visitor-9', createdAt: new Date(Date.now() - 8 * DAY_MS) },
        ])

        const all = (await asSuper(token).get(`${ANALYTICS}?days=7`)).body
        expect(all.kpis).toMatchObject({
            scansToday: 4,
            scansYesterday: 1,
            scans: { current: 5, previous: 2, change: 150 },
            visitors: { current: 3, previous: 1 },
            orders: { current: 1 },
        })
        expect(all.trend.at(-1)).toMatchObject({ scans: 4, visitors: 3 })
        expect(all.hours.reduce((sum, h) => sum + h.scans, 0)).toBe(5)
        expect(all.engagement).toEqual([
            { type: 'scan', events: 5, visitors: 3 },
            { type: 'dish_view', events: 1, visitors: 1 },
            { type: 'add_to_cart', events: 2, visitors: 1 },
            { type: 'order_placed', events: 1, visitors: 1 },
        ])
        expect(all.restaurants).toMatchObject([
            { name: 'Alpha', scans: 4, visitors: 2, orders: 1 },
            { name: 'Beta', scans: 1, visitors: 1, orders: 0 },
        ])
        expect(all.topTables[0]).toMatchObject({ tableNumber: 'A1', branch: 'Main Branch', restaurant: 'Alpha', scans: 4 })
        expect(all.topDishes).toMatchObject([{ name: 'Idli', restaurant: 'Alpha', views: 1, adds: 2 }])

        const one = (await asSuper(token).get(`${ANALYTICS}?days=7&restaurantId=${b.admin._id}`)).body
        expect(one.restaurant.name).toBe('Beta')
        expect(one.kpis.scans.current).toBe(1)
        expect(one.topDishes).toEqual([])
    })

    it('400 for a bad range or id, 404 for an unknown restaurant', async () => {
        const { token } = await createSuperAdmin()
        expect((await asSuper(token).get(`${ANALYTICS}?days=5`)).status).toBe(400)
        expect((await asSuper(token).get(`${ANALYTICS}?restaurantId=bad`)).status).toBe(400)
        expect((await asSuper(token).get(`${ANALYTICS}?restaurantId=${'a'.repeat(24)}`)).status).toBe(404)
    })
})

describe('customer logo setting', () => {
    const SQ = '/uploads/square.png'
    const HZ = '/uploads/horizontal.png'
    const IC = '/uploads/icon.png'
    const menu = async (s) => (await anon.get(`/public/menu/branch?token=${s.table.qrToken}`)).body

    it.each([
        ['square', SQ, false],
        ['horizontal', HZ, true],
        ['icon', IC, false],
        ['none', '', false],
    ])('%s → the QR menu shows that logo', async (customerLogo, logoUrl, logoWide) => {
        const s = await shop()
        await AdminSetting.create({ adminId: s.admin._id, appearance: { squareLogoUrl: SQ, horizontalLogoUrl: HZ, iconLogoUrl: IC } })
        const saved = await asUser(s.token).patch('/admin/settings').send({ appearance: { customerLogo } })
        expect(saved.status).toBe(200)
        const body = await menu(s)
        expect(body.restaurant).toMatchObject({ logoUrl, logoWide })
        expect(body.branch.splashScreen).toMatchObject({ logoUrl, logoWide })
    })

    it('uses the square logo by default, on the menu and the splash, over an old branch splash logo', async () => {
        const s = await shop()
        await Branch.updateOne({ _id: s.branch._id }, { 'splashScreen.logoUrl': '/uploads/splash.png' })
        // no logo in settings yet: the old splash logo is kept
        expect((await menu(s)).branch.splashScreen.logoUrl).toBe('/uploads/splash.png')
        await AdminSetting.create({ adminId: s.admin._id, appearance: { squareLogoUrl: SQ, iconLogoUrl: IC } })
        const body = await menu(s)
        expect(body.restaurant.logoUrl).toBe(SQ)
        expect(body.branch.splashScreen.logoUrl).toBe(SQ)
    })

    it('falls back to another uploaded logo when the picked one is missing', async () => {
        const s = await shop()
        await AdminSetting.create({ adminId: s.admin._id, appearance: { customerLogo: 'icon', horizontalLogoUrl: HZ } })
        expect((await menu(s)).restaurant).toMatchObject({ logoUrl: HZ, logoWide: true })
    })

    it('rejects an unknown choice', async () => {
        const s = await shop()
        expect((await asUser(s.token).patch('/admin/settings').send({ appearance: { customerLogo: 'banner' } })).status).toBe(400)
    })
})
