import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import AdminSetting from '../../src/models/admin/adminSetting.model.js'
import Admin from '../../src/models/admin/admin.model.js'
import SuperSetting from '../../src/models/superAdmin/superSetting.model.js'
import { UPLOADS_ROOT } from '../../src/services/upload.service.js'
import { anon, asUser, PNG_DATA_URL } from '../helpers/api.js'
import { createManager, createRestaurant, createStaff } from '../helpers/factories.js'

const S = '/admin/settings'
const uploadPath = (publicPath) => path.join(UPLOADS_ROOT, publicPath.replace(/^\/uploads\//, ''))

describe('GET /admin/settings', () => {
    it('creates defaults on first read and returns platform channel meta', async () => {
        const { token, admin } = await createRestaurant({ restaurantName: 'Spice Hub' })
        const res = await asUser(token).get(S)
        expect(res.status).toBe(200)
        expect(res.body.settings.general.defaultCurrency).toBe('INR')
        expect(res.body.restaurant.name).toBe('Spice Hub')
        expect(res.body.platformChannels).toMatchObject({ emailEnabled: true, pushEnabled: true })
        expect(res.body.whatsappTemplate.orderAlertTemplateName).toBe('order_alert')
        expect(await AdminSetting.countDocuments({ adminId: admin._id })).toBe(1)
    })

    it('reflects channels disabled by the super admin', async () => {
        const { token } = await createRestaurant()
        await SuperSetting.getSettings()
        await SuperSetting.updateOne({ key: 'global' }, { 'notifications.channels.pushEnabled': false })
        const res = await asUser(token).get(S)
        expect(res.body.platformChannels.pushEnabled).toBe(false)
    })

    it('is readable by managers and staff of the restaurant', async () => {
        const { admin, branch } = await createRestaurant()
        const { token: m } = await createManager(admin, branch)
        const { token: s } = await createStaff(admin, branch)
        expect((await asUser(m).get(S)).status).toBe(200)
        expect((await asUser(s).get(S)).status).toBe(200)
    })

    it('401 without a token', async () => {
        expect((await anon.get(S)).status).toBe(401)
    })
})

describe('PATCH /admin/settings (owner only)', () => {
    it('updates nested fields without touching the rest', async () => {
        const { token } = await createRestaurant()
        const res = await asUser(token).patch(S).send({ operations: { defaultTaxRate: 5 }, general: { timeFormat: '24h' } })
        expect(res.status).toBe(200)
        expect(res.body.settings.operations.defaultTaxRate).toBe(5)
        expect(res.body.settings.general.timeFormat).toBe('24h')
        expect(res.body.settings.general.defaultCurrency).toBe('INR')
    })

    it('updates deeply nested fields (notifications.events)', async () => {
        const { token } = await createRestaurant()
        const res = await asUser(token).patch(S).send({ notifications: { events: { newOrder: false } } })
        expect(res.status).toBe(200)
        expect(res.body.settings.notifications.events.newOrder).toBe(false)
        expect(res.body.settings.notifications.events.orderCancelled).toBe(true)
    })

    it('updates restaurant profile fields, trimmed and capped', async () => {
        const { token, admin } = await createRestaurant()
        const res = await asUser(token).patch(S).send({ restaurant: { name: '  New Name  ', cuisine: 'c'.repeat(200), city: 'Pune', country: 'IN' } })
        expect(res.status).toBe(200)
        const saved = await Admin.findById(admin._id)
        expect(saved.restaurant.name).toBe('New Name')
        expect(saved.restaurant.cuisine).toHaveLength(80)
        expect(saved.restaurant.city).toBe('Pune')
    })

    it.each([
        [{ unknownSection: { a: 1 } }, /Unknown settings section/],
        [{ general: { nope: 1 } }, /Unknown setting field/],
        [{ general: 'x' }, /must be an object/],
        [{ general: { dateFormat: 'YY' } }, /Invalid value/],
        [{ general: { timeFormat: '13h' } }, /Invalid value/],
        [{ general: {} }, /At least one setting field/],
        [{ appearance: { theme: 'neon' } }, /./],
        [{ billing: { receiptNameDisplay: 'nobody' } }, /./],
        [{ appearance: { logoUrl: 'javascript:alert(1)' } }, /http\(s\) URL/],
        [{ appearance: { logoUrl: 42 } }, /valid image URL/],
        [{ general: { defaultCurrency: { nested: true } } }, /Unknown setting field/],
    ])('400 for invalid input %#', async (body, msg) => {
        const { token } = await createRestaurant()
        const res = await asUser(token).patch(S).send(body)
        expect(res.status).toBe(400)
        expect(res.body.message).toMatch(msg)
    })

    it('saves a base64 logo to /uploads and replaces (deletes) the previous file', async () => {
        const { token, admin } = await createRestaurant()
        const first = await asUser(token).patch(S).send({ appearance: { logoUrl: PNG_DATA_URL } })
        expect(first.status).toBe(200)
        const firstPath = first.body.settings.appearance.logoUrl
        expect(firstPath).toMatch(new RegExp(`^/uploads/admin/${admin._id}/logos/logoUrl-.*\\.png$`))
        expect(fs.existsSync(uploadPath(firstPath))).toBe(true)

        const second = await asUser(token).patch(S).send({ appearance: { logoUrl: PNG_DATA_URL } })
        expect(second.body.settings.appearance.logoUrl).not.toBe(firstPath)
        expect(fs.existsSync(uploadPath(firstPath))).toBe(false)

        const cleared = await asUser(token).patch(S).send({ appearance: { logoUrl: '' } })
        expect(cleared.status).toBe(200)
        expect(fs.existsSync(uploadPath(second.body.settings.appearance.logoUrl))).toBe(false)
    })

    it('accepts an https logo URL as-is', async () => {
        const { token } = await createRestaurant()
        const res = await asUser(token).patch(S).send({ appearance: { horizontalLogoUrl: 'https://cdn.example/logo.png' } })
        expect(res.body.settings.appearance.horizontalLogoUrl).toBe('https://cdn.example/logo.png')
    })

    it('BUG-002: 400 for an SVG logo data URL; nothing is stored', async () => {
        const { token } = await createRestaurant()
        const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>').toString('base64')
        const res = await asUser(token).patch(S).send({ appearance: { logoUrl: `data:image/svg+xml;base64,${svg}` } })
        expect(res.status).toBe(400)
        expect((await asUser(token).get(S)).body.settings.appearance.logoUrl || '').not.toMatch(/svg/)
    })

    it('400 for an unsupported image type inside a data URL', async () => {
        const { token } = await createRestaurant()
        const res = await asUser(token).patch(S).send({ appearance: { logoUrl: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' } })
        expect(res.status).toBe(400)
    })

    it('403 for a manager or staff member', async () => {
        const { admin, branch } = await createRestaurant()
        const { token: m } = await createManager(admin, branch)
        const { token: s } = await createStaff(admin, branch)
        expect((await asUser(m).patch(S).send({ operations: { defaultTaxRate: 1 } })).status).toBe(403)
        expect((await asUser(s).patch(S).send({ operations: { defaultTaxRate: 1 } })).status).toBe(403)
    })

    it('tenant isolation: one owner never changes another owner\'s settings', async () => {
        const A = await createRestaurant()
        const B = await createRestaurant()
        await asUser(A.token).patch(S).send({ operations: { defaultTaxRate: 18 } })
        const b = await asUser(B.token).get(S)
        expect(b.body.settings.operations.defaultTaxRate).toBe(0)
    })

    // BUG-003 (FIXED): pointing a logo at another tenant's upload and clearing it no longer deletes their file.
    it('BUG-003: an owner cannot delete another restaurant\'s uploaded file through logo replacement', async () => {
        const A = await createRestaurant()
        const B = await createRestaurant()
        const bLogo = (await asUser(B.token).patch(S).send({ appearance: { logoUrl: PNG_DATA_URL } })).body.settings.appearance.logoUrl
        expect(fs.existsSync(uploadPath(bLogo))).toBe(true)

        await asUser(A.token).patch(S).send({ appearance: { logoUrl: bLogo } })
        await asUser(A.token).patch(S).send({ appearance: { logoUrl: '' } })

        expect(fs.existsSync(uploadPath(bLogo))).toBe(true)
    })

    it('BUG-003: replacing your own logo still deletes your old file', async () => {
        const { token } = await createRestaurant()
        const first = (await asUser(token).patch(S).send({ appearance: { logoUrl: PNG_DATA_URL } })).body.settings.appearance.logoUrl
        expect(fs.existsSync(uploadPath(first))).toBe(true)
        await asUser(token).patch(S).send({ appearance: { logoUrl: PNG_DATA_URL } })
        expect(fs.existsSync(uploadPath(first))).toBe(false)
    })
})

describe('POST /admin/settings/reset', () => {
    it('restores schema defaults', async () => {
        const { token } = await createRestaurant()
        await asUser(token).patch(S).send({ operations: { defaultTaxRate: 12 } })
        const res = await asUser(token).post(`${S}/reset`)
        expect(res.status).toBe(200)
        expect(res.body.settings.operations.defaultTaxRate).toBe(0)
    })

    it('403 for staff, 401 anonymous', async () => {
        const { admin, branch } = await createRestaurant()
        const { token } = await createStaff(admin, branch)
        expect((await asUser(token).post(`${S}/reset`)).status).toBe(403)
        expect((await anon.post(`${S}/reset`)).status).toBe(401)
    })
})
