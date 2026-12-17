// Super admin: restaurant accounts (list/detail/edit/subscription/delete), act-as setup, dashboard and support inbox.
import fs from 'node:fs'
import path from 'node:path'
import mongoose from 'mongoose'
import { describe, expect, it } from 'vitest'
import Admin from '../../src/models/admin/admin.model.js'
import AdminSetting from '../../src/models/admin/adminSetting.model.js'
import Branch from '../../src/models/admin/branch.model.js'
import MenuCategory from '../../src/models/admin/menuCategory.model.js'
import MenuItem from '../../src/models/admin/menuItem.model.js'
import Notification from '../../src/models/admin/notification.model.js'
import Order from '../../src/models/admin/order.model.js'
import SuperAuditLog from '../../src/models/superAdmin/superAuditLog.model.js'
import SuperNotification from '../../src/models/superAdmin/superNotification.model.js'
import SupportThread from '../../src/models/support/supportThread.model.js'
import { UPLOADS_ROOT } from '../../src/services/upload.service.js'
import { anon, asSuper, asUser, PNG_DATA_URL } from '../helpers/api.js'
import {
    createFeature,
    createInventoryItem,
    createManager,
    createMenuItem,
    createOrder,
    createPlan,
    createRestaurant,
    createStaff,
    createSuperAdmin,
    createTable,
    PASSWORD,
} from '../helpers/factories.js'

const U = '/super-admin/users'
const fakeId = () => String(new mongoose.Types.ObjectId())
const diskPath = (publicPath) => path.join(UPLOADS_ROOT, publicPath.replace(/^\/uploads\//, ''))

describe('GET /super-admin/users', () => {
    it('lists restaurants with search, filters, sorting and pagination', async () => {
        const { token } = await createSuperAdmin()
        await createRestaurant({ restaurantName: 'Spice Route', status: 'active' })
        await createRestaurant({ restaurantName: 'Bean Bar', status: 'suspended' })
        await createRestaurant({ restaurantName: 'Noodle Nook', emailVerified: false })
        const all = await asSuper(token).get(`${U}?limit=2`)
        expect(all.status).toBe(200)
        expect(all.body.users).toHaveLength(2)
        expect(all.body.pagination).toMatchObject({ total: 3, totalPages: 2, hasNext: true, hasPrev: false })
        expect(JSON.stringify(all.body)).not.toMatch(/passwordHash|\$2[aby]\$/)
        expect((await asSuper(token).get(`${U}?search=spice`)).body.users).toHaveLength(1)
        expect((await asSuper(token).get(`${U}?search=(`)).status).toBe(200)
        expect((await asSuper(token).get(`${U}?status=suspended`)).body.users).toHaveLength(1)
        expect((await asSuper(token).get(`${U}?verified=false`)).body.users).toHaveLength(1)
        expect((await asSuper(token).get(`${U}?sortBy=name&sortOrder=asc`)).status).toBe(200)
    })

    it.each(['status=banned', 'provider=facebook', 'subscriptionStatus=gold', 'sortBy=passwordHash', 'sortOrder=up', 'page=0', 'limit=1000', 'verified=maybe'])(
        '400 for ?%s',
        async (q) => {
            const { token } = await createSuperAdmin()
            expect((await asSuper(token).get(`${U}?${q}`)).status).toBe(400)
        },
    )
})

describe('GET /super-admin/users/:id and /overview', () => {
    it('returns the account with branches and per-branch counts', async () => {
        const { token } = await createSuperAdmin()
        const { admin, branch } = await createRestaurant()
        await createManager(admin, branch)
        await createStaff(admin, branch)
        const table = await createTable(admin, branch)
        await createOrder(admin, branch, table)
        const res = await asSuper(token).get(`${U}/${admin._id}`)
        expect(res.status).toBe(200)
        expect(res.body.user.branches[0]).toMatchObject({ staffCount: 1, tableCount: 1, orderCount: 1 })
        expect(res.body.user.branches[0].manager).toBeTruthy()
        expect(JSON.stringify(res.body)).not.toMatch(/pinHash|passwordHash/)
        expect((await asSuper(token).get(`${U}/nope`)).status).toBe(400)
        expect((await asSuper(token).get(`${U}/${fakeId()}`)).status).toBe(404)
    })

    it('overview: KPIs over 7/30/90 days only', async () => {
        const { token } = await createSuperAdmin()
        const { admin, branch } = await createRestaurant()
        const table = await createTable(admin, branch)
        await createOrder(admin, branch, table, { paymentStatus: 'paid', status: 'completed', totalAmount: 250 })
        const res = await asSuper(token).get(`${U}/${admin._id}/overview?days=7`)
        expect(res.status).toBe(200)
        expect(res.body.totals.revenue.current).toBe(250)
        expect(res.body.totals.allTimeOrders).toBe(1)
        expect(res.body.recentOrders).toHaveLength(1)
        expect((await asSuper(token).get(`${U}/${admin._id}/overview?days=14`)).status).toBe(400)
        expect((await asSuper(token).get(`${U}/${fakeId()}/overview`)).status).toBe(404)
    })
})

describe('PATCH status / profile / branch', () => {
    it('suspending blocks the owner immediately; re-activating restores access; audit logged', async () => {
        const { token } = await createSuperAdmin()
        const owner = await createRestaurant()
        const res = await asSuper(token).patch(`${U}/${owner.admin._id}/status`).send({ status: 'suspended' })
        expect(res.body.user.status).toBe('suspended')
        expect((await asUser(owner.token).get('/admin/dashboard')).status).toBe(403)
        expect(await SuperAuditLog.findOne({ action: 'user.status_update' })).toMatchObject({ severity: 'warning' })
        await asSuper(token).patch(`${U}/${owner.admin._id}/status`).send({ status: 'active' })
        expect((await asUser(owner.token).get('/admin/dashboard')).status).toBe(200)
        expect((await asSuper(token).patch(`${U}/${owner.admin._id}/status`).send({ status: 'deleted' })).status).toBe(400)
        expect((await asSuper(token).patch(`${U}/${fakeId()}/status`).send({ status: 'active' })).status).toBe(404)
    })

    it('profile edits; an email already used by another account → 409', async () => {
        const { token } = await createSuperAdmin()
        const A = await createRestaurant()
        const B = await createRestaurant()
        const res = await asSuper(token).patch(`${U}/${A.admin._id}/profile`).send({ name: 'New Owner', restaurant: { name: 'Renamed', city: 'Pune' } })
        expect(res.body.user).toMatchObject({ name: 'New Owner' })
        expect(res.body.user.restaurant).toMatchObject({ name: 'Renamed', city: 'Pune' })
        expect((await asSuper(token).patch(`${U}/${A.admin._id}/profile`).send({ email: B.admin.email })).status).toBe(409)
    })

    it('branch edits are scoped to that owner', async () => {
        const { token } = await createSuperAdmin()
        const A = await createRestaurant()
        const B = await createRestaurant()
        const ok = await asSuper(token).patch(`${U}/${A.admin._id}/branches/${A.branch._id}`).send({ name: 'HQ', orderingEnabled: false, paymentMode: 'manual_upi', upiId: 'shop@upi' })
        expect(ok.status).toBe(200)
        const saved = await Branch.findById(A.branch._id)
        expect(saved).toMatchObject({ name: 'HQ' })
        expect(saved.orderSettings).toMatchObject({ orderingEnabled: false, paymentMode: 'manual_upi', upiId: 'shop@upi' })
        expect((await asSuper(token).patch(`${U}/${A.admin._id}/branches/${B.branch._id}`).send({ name: 'x' })).status).toBe(404)
        expect((await asSuper(token).patch(`${U}/${A.admin._id}/branches/${A.branch._id}`).send({ name: ' ' })).status).toBe(400)
    })
})

describe('PATCH /super-admin/users/:id/subscription', () => {
    it('assigning a plan copies its features; custom features override; dates and validation', async () => {
        const { token } = await createSuperAdmin()
        const { admin } = await createRestaurant()
        const tables = await createFeature({ key: 'max_tables', name: 'Tables', valueType: 'limit' })
        const qr = await createFeature({ key: 'qr', name: 'QR' })
        const plan = await createPlan({ name: 'Pro', slug: 'pro', features: [{ feature: tables._id, enabled: true, limit: 10 }] })

        const a = await asSuper(token).patch(`${U}/${admin._id}/subscription`).send({ planId: String(plan._id), status: 'active', billingCycle: 'monthly', durationDays: 30 })
        expect(a.body.user.subscription).toMatchObject({ planSlug: 'pro', status: 'active', billingCycle: 'monthly' })
        expect(a.body.user.subscription.features).toEqual([expect.objectContaining({ key: 'max_tables', limit: 10 })])
        expect(new Date(a.body.user.subscription.currentPeriodEnd) - new Date(a.body.user.subscription.currentPeriodStart)).toBe(30 * 86400000)

        const b = await asSuper(token).patch(`${U}/${admin._id}/subscription`).send({ features: [{ featureId: String(qr._id), enabled: true }, { featureId: String(tables._id), enabled: true, limit: '5' }, { featureId: 'bad' }] })
        expect(b.body.user.subscription.features.map((f) => [f.key, f.limit])).toEqual([['qr', null], ['max_tables', 5]])
        expect((await Admin.findById(admin._id)).getFeatureLimit('max_tables')).toBe(5)

        const send = (body) => asSuper(token).patch(`${U}/${admin._id}/subscription`).send(body)
        expect((await send({ status: 'gold' })).status).toBe(400)
        expect((await send({ billingCycle: 'weekly' })).status).toBe(400)
        expect((await send({ currentPeriodStart: 'x' })).status).toBe(400)
        expect((await send({ currentPeriodStart: '2026-05-01', currentPeriodEnd: '2026-04-01' })).status).toBe(400)
        expect((await send({ planId: fakeId() })).status).toBe(404)
        expect((await send({ planId: null })).body.user.subscription.planName).toBe('')
        expect(await SuperAuditLog.countDocuments({ action: 'user.subscription_update' })).toBeGreaterThanOrEqual(3)
    })
})

describe('DELETE /super-admin/users/:id', () => {
    it('requires typing the email, then removes every record and file of that account only', async () => {
        const { token } = await createSuperAdmin()
        const A = await createRestaurant()
        const B = await createRestaurant()
        const logo = (await asUser(A.token).patch('/admin/settings').send({ appearance: { logoUrl: PNG_DATA_URL } })).body.settings.appearance.logoUrl
        expect(fs.existsSync(diskPath(logo))).toBe(true)
        const tA = await createTable(A.admin, A.branch)
        await createOrder(A.admin, A.branch, tA)
        await createMenuItem(A.admin)
        await createInventoryItem(A.admin, A.branch)
        const tB = await createTable(B.admin, B.branch)
        await createOrder(B.admin, B.branch, tB)

        expect((await asSuper(token).delete(`${U}/${A.admin._id}`).send({ confirmText: 'wrong@x.test' })).status).toBe(400)
        expect((await asSuper(token).delete(`${U}/${A.admin._id}`).send({})).status).toBe(400)

        const res = await asSuper(token).delete(`${U}/${A.admin._id}`).send({ confirmText: A.admin.email.toUpperCase() })
        expect(res.status).toBe(200)
        expect(res.body.deleted).toMatchObject({ admin: 1, orders: 1, tables: 1, branches: 1, menuItems: 1, inventoryItems: 1, settings: 1 })
        expect(await Admin.exists({ _id: A.admin._id })).toBeNull()
        expect(await Order.countDocuments({ adminId: A.admin._id })).toBe(0)
        expect(fs.existsSync(diskPath(logo))).toBe(false)
        expect(fs.existsSync(path.join(UPLOADS_ROOT, 'admin', String(A.admin._id)))).toBe(false)
        expect(await SuperAuditLog.findOne({ action: 'user.delete' })).toMatchObject({ severity: 'critical' })

        // B is untouched and the email can sign up again
        expect(await Order.countDocuments({ adminId: B.admin._id })).toBe(1)
        expect((await asUser(B.token).get('/admin/dashboard')).status).toBe(200)
        expect((await asSuper(token).delete(`${U}/${A.admin._id}`).send({ confirmText: A.admin.email })).status).toBe(404)
        const again = await anon.post('/admin/auth/signup').send({ name: 'Back', email: A.admin.email, password: PASSWORD })
        expect(again.status).toBeLessThan(300)
    })

    // BUG-003 (FIXED): account deletion only removes files inside the deleted account's own folder.
    it('BUG-003: deleting restaurant A never deletes restaurant B\'s files', async () => {
        const { token } = await createSuperAdmin()
        const A = await createRestaurant()
        const B = await createRestaurant()
        const bLogo = (await asUser(B.token).patch('/admin/settings').send({ appearance: { logoUrl: PNG_DATA_URL } })).body.settings.appearance.logoUrl
        await AdminSetting.updateOne({ adminId: A.admin._id }, { 'appearance.logoUrl': bLogo }, { upsert: true })
        await asSuper(token).delete(`${U}/${A.admin._id}`).send({ confirmText: A.admin.email })
        expect(fs.existsSync(diskPath(bLogo))).toBe(true)
    })
})

describe('act-as: /super-admin/users/:id/act/*', () => {
    it('runs the owner\'s menu and tables routes for that restaurant and audits every change', async () => {
        const { token } = await createSuperAdmin()
        const { admin } = await createRestaurant()
        const act = `${U}/${admin._id}/act`
        const cat = await asSuper(token).post(`${act}/menu/categories`).send({ name: 'Starters' })
        expect(cat.status).toBe(201)
        expect(await MenuCategory.countDocuments({ adminId: admin._id, name: 'Starters' })).toBe(1)
        expect((await asSuper(token).get(`${act}/menu/categories`)).status).toBe(200)
        expect((await asSuper(token).get(`${act}/tables`)).status).toBe(200)
        const log = await SuperAuditLog.findOne({ action: 'restaurant.setup.post' })
        expect(log).toMatchObject({ targetId: String(admin._id), category: 'users' })
        expect(log.metadata.path).toMatch(/^menu\/categories/)
        expect(await SuperAuditLog.countDocuments({ action: 'restaurant.setup.get' })).toBe(0)
    })

    it('staff and inventory are read-only (405 for writes); reads work', async () => {
        const { token } = await createSuperAdmin()
        const { admin } = await createRestaurant()
        const act = `${U}/${admin._id}/act`
        expect((await asSuper(token).get(`${act}/staff/branches`)).status).toBe(200)
        expect((await asSuper(token).get(`${act}/inventory`)).status).toBe(200)
        expect((await asSuper(token).post(`${act}/staff`).send({ name: 'x' })).status).toBe(405)
        expect((await asSuper(token).post(`${act}/inventory`).send({ name: 'x' })).status).toBe(405)
        expect((await asSuper(token).delete(`${act}/inventory/${fakeId()}`)).status).toBe(405)
    })

    it('reads, updates and resets the restaurant settings; the audit log keeps section names, not values', async () => {
        const { token } = await createSuperAdmin()
        const { admin } = await createRestaurant({ restaurantName: 'Old Name' })
        const other = await createRestaurant()
        const act = `${U}/${admin._id}/act/settings`
        expect((await asSuper(token).get(act)).body.settings.billing.receiptNameDisplay).toBe('both')
        const res = await asSuper(token).patch(act).send({
            billing: { receiptNameDisplay: 'branch' },
            notifications: { whatsapp: { accessToken: 'SECRET-TOKEN' } },
            restaurant: { name: 'New Name' },
        })
        expect(res.status).toBe(200)
        expect(res.body.settings.billing.receiptNameDisplay).toBe('branch')
        expect((await Admin.findById(admin._id)).restaurant.name).toBe('New Name')
        expect((await asUser(other.token).get('/admin/settings')).body.settings.billing.receiptNameDisplay).toBe('both')
        const log = await SuperAuditLog.findOne({ action: 'restaurant.setup.patch' }).lean()
        expect(log.metadata.sections).toEqual(['billing', 'notifications', 'restaurant'])
        expect(JSON.stringify(log)).not.toContain('SECRET-TOKEN')
        const reset = await asSuper(token).post(`${act}/reset`)
        expect(reset.body.settings.billing.receiptNameDisplay).toBe('both')
    })

    it('404 for unknown ids, 400 for bad ids, failed writes are not audited, and owners cannot use it', async () => {
        const { token } = await createSuperAdmin()
        const owner = await createRestaurant()
        expect((await asSuper(token).get(`${U}/${fakeId()}/act/menu/categories`)).status).toBe(404)
        expect((await asSuper(token).get(`${U}/nope/act/menu/categories`)).status).toBe(400)
        await asSuper(token).post(`${U}/${owner.admin._id}/act/menu/categories`).send({})
        expect(await SuperAuditLog.countDocuments({ action: 'restaurant.setup.post' })).toBe(0)
        expect((await asUser(owner.token).get(`${U}/${owner.admin._id}/act/menu/categories`)).status).toBe(401)
        expect((await anon.get(`${U}/${owner.admin._id}/act/menu/categories`)).status).toBe(401)
    })
})

describe('GET /super-admin/dashboard', () => {
    it('returns platform KPIs for 7/30/90 days', async () => {
        const { token } = await createSuperAdmin()
        const A = await createRestaurant()
        await createRestaurant({ status: 'suspended' })
        const t = await createTable(A.admin, A.branch)
        await createOrder(A.admin, A.branch, t, { paymentStatus: 'paid', status: 'completed', totalAmount: 1000 })
        const res = await asSuper(token).get('/super-admin/dashboard?days=7')
        expect(res.status).toBe(200)
        expect(res.body.kpis.tenants).toMatchObject({ total: 2, suspended: 1 })
        expect(res.body.kpis.gmv.current).toBe(1000)
        expect(res.body.topRestaurants[0]).toMatchObject({ id: String(A.admin._id), gmv: 1000 })
        expect((await asSuper(token).get('/super-admin/dashboard?days=3')).status).toBe(400)
    })
})

describe('/super-admin/support', () => {
    async function threadFrom(owner) {
        await asUser(owner.token).post('/admin/support/messages').send({ text: 'Printer not working' })
        return SupportThread.findOne({ adminId: owner.admin._id })
    }

    it('inbox: list with search/status, open marks read, reply notifies the restaurant, resolve', async () => {
        const { token } = await createSuperAdmin()
        const owner = await createRestaurant({ restaurantName: 'Dosa Den' })
        await createRestaurant()
        const thread = await threadFrom(owner)

        const list = await asSuper(token).get('/super-admin/support/threads?search=dosa')
        expect(list.body.threads).toHaveLength(1)
        expect(list.body.totalUnread).toBeGreaterThanOrEqual(1)
        expect((await asSuper(token).get('/super-admin/support/threads?status=resolved')).body.threads).toHaveLength(0)

        const open = await asSuper(token).get(`/super-admin/support/threads/${thread._id}`)
        expect(open.body.thread.unreadBySuperAdmin).toBe(0)

        const reply = await asSuper(token).post(`/super-admin/support/threads/${thread._id}/messages`).send({ text: 'Restart it please' })
        expect(reply.status).toBe(201)
        expect(reply.body.thread).toMatchObject({ lastSender: 'super_admin', unreadByAdmin: 1 })
        expect(await Notification.countDocuments({ adminId: owner.admin._id, eventType: 'support_reply' })).toBe(1)
        expect((await asUser(owner.token).get('/admin/support')).body.thread.messages.at(-1).text).toBe('Restart it please')

        expect((await asSuper(token).patch(`/super-admin/support/threads/${thread._id}/status`).send({ status: 'resolved' })).body.thread.status).toBe('resolved')
        expect((await asSuper(token).patch(`/super-admin/support/threads/${thread._id}/status`).send({ status: 'closed' })).status).toBe(400)
    })

    it('validation and 404s', async () => {
        const { token } = await createSuperAdmin()
        const owner = await createRestaurant()
        const thread = await threadFrom(owner)
        expect((await asSuper(token).post(`/super-admin/support/threads/${thread._id}/messages`).send({ text: ' ' })).status).toBe(400)
        expect((await asSuper(token).post(`/super-admin/support/threads/${thread._id}/messages`).send({ text: 'x'.repeat(4001) })).status).toBe(400)
        expect((await asSuper(token).post(`/super-admin/support/threads/${fakeId()}/messages`).send({ text: 'hi' })).status).toBe(404)
        expect((await asSuper(token).get(`/super-admin/support/threads/${fakeId()}`)).status).toBe(404)
        expect((await asSuper(token).get('/super-admin/support/threads/nope')).status).toBe(400)
        expect((await asSuper(token).patch(`/super-admin/support/threads/${fakeId()}/status`).send({ status: 'open' })).status).toBe(404)
    })

    it('notifications and contact info', async () => {
        const { token } = await createSuperAdmin()
        const owner = await createRestaurant()
        await threadFrom(owner)
        const n = await asSuper(token).get('/super-admin/support/notifications')
        expect(n.body.unreadCount).toBe(1)
        await asSuper(token).patch(`/super-admin/support/notifications/${n.body.notifications[0].id}/read`)
        expect((await asSuper(token).get('/super-admin/support/notifications')).body.unreadCount).toBe(0)
        await SuperNotification.create({ type: 'support_message', title: 't', description: 'd' })
        await asSuper(token).patch('/super-admin/support/notifications/read-all')
        expect(await SuperNotification.countDocuments({ read: false })).toBe(0)
        expect((await asSuper(token).patch('/super-admin/support/notifications/nope/read')).status).toBe(400)
        expect((await asSuper(token).get('/super-admin/support/contact')).body.contact).toHaveProperty('platformName')
    })
})
