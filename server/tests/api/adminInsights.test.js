// Dashboard, reports and the restaurant ↔ platform support chat.
import { describe, expect, it } from 'vitest'
import SuperNotification from '../../src/models/superAdmin/superNotification.model.js'
import SuperSetting from '../../src/models/superAdmin/superSetting.model.js'
import SupportThread from '../../src/models/support/supportThread.model.js'
import { anon, asUser } from '../helpers/api.js'
import { createBranch, createManager, createMenuItem, createOrder, createRestaurant, createStaff, createTable } from '../helpers/factories.js'
import { fetchCalls, routeFetch } from '../helpers/fetch.js'

async function withOrders() {
    const r = await createRestaurant()
    const b2 = await createBranch(r.admin, { name: 'Second' })
    const t1 = await createTable(r.admin, r.branch)
    const t2 = await createTable(r.admin, b2)
    await createMenuItem(r.admin, { branchId: r.branch._id })
    await createOrder(r.admin, r.branch, t1, { status: 'completed', paymentStatus: 'paid', totalAmount: 300, taxAmount: 15 })
    await createOrder(r.admin, r.branch, t1, { status: 'placed', paymentStatus: 'unpaid', totalAmount: 100, customerPhone: '9000000009' })
    await createOrder(r.admin, r.branch, t1, { status: 'cancelled', paymentStatus: 'unpaid', totalAmount: 999 })
    await createOrder(r.admin, b2, t2, { status: 'completed', paymentStatus: 'paid', totalAmount: 500 })
    return { ...r, b2 }
}

describe('GET /admin/dashboard', () => {
    it('owner: defaults to the main branch; scope=all aggregates every branch', async () => {
        const { token, branch } = await withOrders()
        const main = await asUser(token).get('/admin/dashboard')
        expect(main.status).toBe(200)
        expect(main.body).toMatchObject({ role: 'admin', scope: 'branch', selectedBranchId: String(branch._id) })
        expect(main.body.kpis.totalOrders).toBe(3)
        expect(main.body.subscription).toBeTruthy()
        const all = await asUser(token).get('/admin/dashboard?scope=all')
        expect(all.body.scope).toBe('all')
        expect(all.body.kpis.totalOrders).toBe(4)
        expect(all.body.branches).toHaveLength(2)
    })

    it('owner can pick a branch; 400 for a bad id; another tenant\'s branch shows nothing', async () => {
        const A = await withOrders()
        const B = await withOrders()
        expect((await asUser(A.token).get(`/admin/dashboard?branchId=${A.b2._id}`)).body.kpis.totalOrders).toBe(1)
        expect((await asUser(A.token).get('/admin/dashboard?branchId=x')).status).toBe(400)
        const foreign = await asUser(A.token).get(`/admin/dashboard?branchId=${B.branch._id}`)
        expect(foreign.body.kpis.totalOrders).toBe(0)
        expect(foreign.body.recentOrders).toHaveLength(0)
        // the branch switcher still lists only A's own branches
        expect(foreign.body.branches.map((b) => b.id).sort()).toEqual([String(A.branch._id), String(A.b2._id)].sort())
    })

    it('manager and staff are locked to their branch and never get subscription data', async () => {
        const { admin, b2 } = await withOrders()
        const { token: m } = await createManager(admin, b2)
        const res = await asUser(m).get('/admin/dashboard?scope=all&branchId=x')
        expect(res.body).toMatchObject({ role: 'branch_manager', scope: 'branch', selectedBranchId: String(b2._id), subscription: null })
        expect(res.body.kpis.totalOrders).toBe(1)
        const { token: s } = await createStaff(admin, b2, { role: 'waiter' })
        expect((await asUser(s).get('/admin/dashboard')).body.kpis.totalOrders).toBe(1)
    })

    it('401 anonymous', async () => {
        expect((await anon.get('/admin/dashboard')).status).toBe(401)
    })
})

describe('GET /admin/reports', () => {
    it('summarises paid revenue, tax and statuses for the date range', async () => {
        const { token } = await withOrders()
        const res = await asUser(token).get('/admin/reports')
        expect(res.status).toBe(200)
        expect(res.body.summary).toMatchObject({ totalOrders: 4, completedOrders: 2, cancelledOrders: 1, paidOrders: 2, paidRevenue: 800, averageOrderValue: 400, taxCollected: 15 })
        expect(res.body.branches).toHaveLength(2)
        expect(res.body.range.endDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    })

    it('honours branch and date filters', async () => {
        const { token, b2 } = await withOrders()
        expect((await asUser(token).get(`/admin/reports?branchId=${b2._id}`)).body.summary.totalOrders).toBe(1)
        const past = await asUser(token).get('/admin/reports?startDate=2020-01-01&endDate=2020-01-31')
        expect(past.body.summary.totalOrders).toBe(0)
        expect(past.body.range).toEqual({ startDate: expect.stringMatching(/^20(19-12-31|20-01-01)$/), endDate: expect.stringMatching(/^2020-01-3[01]$/) })
        expect((await asUser(token).get('/admin/reports?branchId=x')).status).toBe(400)
    })

    it('manager sees only their branch; staff get 403; other tenant sees nothing', async () => {
        const A = await withOrders()
        const B = await createRestaurant()
        const { token: m } = await createManager(A.admin, A.b2)
        expect((await asUser(m).get(`/admin/reports?branchId=${A.branch._id}`)).body.summary.totalOrders).toBe(1)
        const { token: s } = await createStaff(A.admin, A.branch, { role: 'cashier' })
        expect((await asUser(s).get('/admin/reports')).status).toBe(403)
        expect((await asUser(B.token).get(`/admin/reports?branchId=${A.branch._id}`)).body.summary.totalOrders).toBe(0)
    })
})

describe('/admin/support', () => {
    it('GET creates the thread once and returns contact info', async () => {
        const { token, admin } = await createRestaurant({ restaurantName: 'Curry Co' })
        await SuperSetting.getSettings()
        await SuperSetting.updateOne({ key: 'global' }, { 'general.supportEmail': 'help@platform.test', 'general.platformName': 'Platform' })
        const res = await asUser(token).get('/admin/support')
        expect(res.status).toBe(200)
        expect(res.body.thread).toMatchObject({ restaurantName: 'Curry Co', status: 'open', messages: [] })
        expect(res.body.contact).toMatchObject({ platformName: 'Platform', supportEmail: 'help@platform.test' })
        await asUser(token).get('/admin/support')
        expect(await SupportThread.countDocuments({ adminId: admin._id })).toBe(1)
    })

    it('POST /messages stores the message, notifies the platform and adds the fallback AI reply (no Gemini key)', async () => {
        const { token, admin } = await createRestaurant()
        const res = await asUser(token).post('/admin/support/messages').send({ text: '  QR codes not scanning  ' })
        expect(res.status).toBe(201)
        const msgs = res.body.thread.messages
        expect(msgs[0]).toMatchObject({ senderType: 'admin', text: 'QR codes not scanning' })
        expect(msgs[1]).toMatchObject({ senderType: 'ai' })
        expect(res.body.thread.unreadBySuperAdmin).toBe(1)
        expect(await SuperNotification.countDocuments({ adminId: admin._id, type: 'support_message' })).toBe(1)
        expect(fetchCalls()).toHaveLength(0)
    })

    it('uses Gemini for the AI reply when a key is configured', async () => {
        const { token } = await createRestaurant()
        process.env.GEMINI_API_KEY = 'test-gemini'
        try {
            routeFetch([['generativelanguage.googleapis.com', () => ({ body: { candidates: [{ content: { parts: [{ text: 'Which branch is affected?' }] } }] } })]])
            const res = await asUser(token).post('/admin/support/messages').send({ text: 'help' })
            expect(res.body.thread.messages[1].text).toBe('Which branch is affected?')
            expect(fetchCalls('generativelanguage')[0][0]).not.toContain('undefined')
        } finally {
            process.env.GEMINI_API_KEY = ''
        }
    })

    it('no AI reply when auto-reply is switched off', async () => {
        const { token } = await createRestaurant()
        await SuperSetting.getSettings()
        await SuperSetting.updateOne({ key: 'global' }, { 'general.supportAiAutoReply': false })
        const res = await asUser(token).post('/admin/support/messages').send({ text: 'hello' })
        expect(res.body.thread.messages).toHaveLength(1)
    })

    it('400 for empty or too-long messages', async () => {
        const { token } = await createRestaurant()
        expect((await asUser(token).post('/admin/support/messages').send({ text: '   ' })).status).toBe(400)
        expect((await asUser(token).post('/admin/support/messages').send({ text: 'x'.repeat(4001) })).status).toBe(400)
    })

    it('PATCH /read clears unread replies; managers share the owner\'s thread; staff 403', async () => {
        const { token, admin, branch } = await createRestaurant()
        await asUser(token).get('/admin/support')
        await SupportThread.updateOne({ adminId: admin._id }, { $push: { messages: { senderType: 'super_admin', text: 'Fixed', readByAdmin: false } }, unreadByAdmin: 1 })
        expect((await asUser(token).patch('/admin/support/read')).body).toEqual({ ok: true })
        const t = await SupportThread.findOne({ adminId: admin._id })
        expect(t.unreadByAdmin).toBe(0)
        expect(t.messages[0].readByAdmin).toBe(true)
        const { token: m } = await createManager(admin, branch)
        expect((await asUser(m).get('/admin/support')).body.thread.messages).toHaveLength(1)
        const { token: s } = await createStaff(admin, branch)
        expect((await asUser(s).get('/admin/support')).status).toBe(403)
    })

    it('read with no thread yet is a no-op', async () => {
        const { token } = await createRestaurant()
        expect((await asUser(token).patch('/admin/support/read')).body).toEqual({ ok: true })
    })
})
