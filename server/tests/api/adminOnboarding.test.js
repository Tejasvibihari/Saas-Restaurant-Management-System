import crypto from 'node:crypto'
import mongoose from 'mongoose'
import { describe, expect, it } from 'vitest'
import Admin from '../../src/models/admin/admin.model.js'
import AdminSetting from '../../src/models/admin/adminSetting.model.js'
import Branch from '../../src/models/admin/branch.model.js'
import BranchManager from '../../src/models/admin/branchManager.model.js'
import MenuItem from '../../src/models/admin/menuItem.model.js'
import SubscriptionPayment from '../../src/models/admin/subscriptionPayment.model.js'
import { anon, asUser } from '../helpers/api.js'
import { createBranch, createFeature, createManager, createMenuItem, createPlan, createRestaurant, createStaff } from '../helpers/factories.js'
import { routeFetch } from '../helpers/fetch.js'

const OB = '/admin/onboarding'
const sign = (orderId, paymentId, secret = process.env.RAZORPAY_KEY_SECRET) =>
    crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex')

/** In-memory Razorpay: POST /v1/orders stores the order, GET /v1/orders/:id returns it. */
function fakeRazorpay() {
    const orders = new Map()
    let n = 0
    routeFetch([[/api\.razorpay\.com\/v1\/orders/, (url, init) => {
        if (init?.method === 'POST') {
            const body = JSON.parse(init.body)
            const order = { id: `order_${++n}_${Date.now()}`, amount: body.amount, currency: body.currency, notes: body.notes, status: 'created' }
            orders.set(order.id, order)
            return { body: order }
        }
        const order = orders.get(decodeURIComponent(url.split('/').pop()))
        return order ? { body: { ...order, status: 'paid' } } : { status: 400, body: { error: { description: 'The id provided does not exist' } } }
    }]])
}

async function createRzOrder(token, plan, billingCycle = 'monthly') {
    const res = await asUser(token).post(`${OB}/razorpay/order`).send({ planId: String(plan._id), billingCycle })
    return res.body.orderId
}

const paidProof = (plan, orderId, paymentId = `pay_${orderId}`) => ({
    planId: String(plan._id),
    razorpay_order_id: orderId,
    razorpay_payment_id: paymentId,
    razorpay_signature: sign(orderId, paymentId),
})

/** A freshly signed-up owner (no branch yet) at the restaurant step. */
async function newOwner() {
    const r = await createRestaurant({ onboardingComplete: false })
    await Branch.deleteMany({ adminId: r.admin._id })
    return r
}

describe('onboarding wizard steps', () => {
    it('walks restaurant → branch → manager → menu → theme → complete', async () => {
        const { token, admin } = await newOwner()
        const api = asUser(token)

        const s0 = await api.get(OB)
        expect(s0.status).toBe(200)
        expect(s0.body.branch).toBeNull()

        const r = await api.patch(`${OB}/restaurant`).send({ name: 'Tandoor House', category: 'cafe', cuisine: 'North Indian', country: 'India', city: 'Delhi' })
        expect(r.status).toBe(200)
        expect(r.body.user.restaurant).toMatchObject({ name: 'Tandoor House', category: 'cafe', city: 'Delhi' })
        expect(r.body.user.onboarding.currentStep).toBe('branch')

        const b = await api.patch(`${OB}/branch`).send({ contactNumber: '9811111111', address: { fullAddress: '1 Main St', city: 'Delhi', postalCode: '110001' } })
        expect(b.status).toBe(200)
        expect(b.body.branch).toMatchObject({ name: 'Main Branch', isMainBranch: true })
        expect(b.body.user.onboarding.currentStep).toBe('manager')

        const m = await api.patch(`${OB}/manager`).send({ managerType: 'assigned', manager: { name: 'Meera', identifier: { type: 'phone', value: '98111 22222' } } })
        expect(m.status).toBe(200)
        expect(await BranchManager.countDocuments({ adminId: admin._id })).toBe(1)

        const menu = await api.patch(`${OB}/menu`).send({ choice: 'manual_items', items: [{ name: 'Naan', price: 40, category: 'Breads' }, { name: '', price: 1 }, { name: 'Bad', price: -1 }] })
        expect(menu.status).toBe(200)
        expect(await MenuItem.countDocuments({ adminId: admin._id })).toBe(1)

        const theme = await api.patch(`${OB}/theme`).send({ cuisineTheme: 'north_indian', primaryColor: '#AA3300' })
        expect(theme.status).toBe(200)
        expect((await AdminSetting.findOne({ adminId: admin._id })).appearance.cuisineTheme).toBe('north_indian')

        const done = await api.post(`${OB}/complete`)
        expect(done.body.user.onboarding).toMatchObject({ isComplete: true, currentStep: 'completed' })
        expect(done.body.user.onboarding.completedAt).toBeTruthy()
    })

    it('branch step accepts a plain address string and updates the existing main branch', async () => {
        const { token, admin } = await createRestaurant({ onboardingComplete: false })
        const res = await asUser(token).patch(`${OB}/branch`).send({ name: 'HQ', contactNumber: '9', address: 'Street 1' })
        expect(res.status).toBe(200)
        expect(await Branch.countDocuments({ adminId: admin._id })).toBe(1)
        expect(res.body.branch.name).toBe('HQ')
    })

    it('BUG-004: manager step issues a random PIN once; saving the same person keeps it, a new person gets a new one', async () => {
        const { token } = await newOwner()
        await asUser(token).patch(`${OB}/branch`).send({ contactNumber: '9', address: 'x' })
        const save = (phone) => asUser(token).patch(`${OB}/manager`).send({ managerType: 'assigned', manager: { name: 'Meera', identifier: { type: 'phone', value: phone } } })
        const login = async (phone, pin) => (await anon.post('/admin/auth/staff-login').send({ phone, pin })).status

        const first = await save('9811133331')
        expect(first.status).toBe(200)
        expect(first.body.generatedPin).toMatch(/^\d{6}$/)
        expect(await login('9811133331', '801109')).toBe(401)
        expect(await login('9811133331', first.body.generatedPin)).toBe(200)

        const again = await save('9811133331')
        expect(again.body.generatedPin).toBeUndefined()

        const other = await save('9811133332')
        expect(other.body.generatedPin).toMatch(/^\d{6}$/)
        expect(await login('9811133332', other.body.generatedPin)).toBe(200)
    })

    it('BUG-005: manager step refuses a number already used by staff (any format, any restaurant)', async () => {
        const other = await createRestaurant()
        await createStaff(other.admin, other.branch, { phone: '9811144441' })
        const { token } = await newOwner()
        await asUser(token).patch(`${OB}/branch`).send({ contactNumber: '9', address: 'x' })
        const res = await asUser(token).patch(`${OB}/manager`).send({ managerType: 'assigned', manager: { name: 'M', identifier: { type: 'phone', value: '+91 98111-44441' } } })
        expect(res.status).toBe(409)
        const ok = await asUser(token).patch(`${OB}/manager`).send({ managerType: 'assigned', manager: { name: 'M', identifier: { type: 'phone', value: '+91 98111-44442' } } })
        expect(ok.status).toBe(200)
        expect(ok.body.manager.phone).toBe('+919811144442')
        // saving the same manager again is fine
        expect((await asUser(token).patch(`${OB}/manager`).send({ managerType: 'assigned', manager: { name: 'M', identifier: { type: 'phone', value: '9811144442' } } })).status).toBe(200)
    })

    it('manager step: owner-managed; 400 for bad type, missing branch, missing contact', async () => {
        const { token } = await newOwner()
        expect((await asUser(token).patch(`${OB}/manager`).send({ managerType: 'owner' })).status).toBe(400) // no branch yet
        await asUser(token).patch(`${OB}/branch`).send({ contactNumber: '9', address: 'x' })
        expect((await asUser(token).patch(`${OB}/manager`).send({ managerType: 'owner' })).status).toBe(200)
        expect((await asUser(token).patch(`${OB}/manager`).send({ managerType: 'boss' })).status).toBe(400)
        expect((await asUser(token).patch(`${OB}/manager`).send({ managerType: 'assigned', manager: { name: 'M' } })).status).toBe(400)
        expect((await asUser(token).patch(`${OB}/manager`).send({ managerType: 'assigned', manager: { identifier: { type: 'email', value: 'm@x.co' } } })).status).toBe(400)
    })

    it.each([
        ['restaurant', {}, /Restaurant name/],
        ['restaurant', { name: 'X', country: 'IN' }, /City/],
        ['restaurant', { name: 'x'.repeat(121), country: 'IN', city: 'D' }, /120 characters/],
        ['branch', { address: 'x' }, /Contact number/],
        ['branch', { contactNumber: '9' }, /address/],
        ['menu', { choice: 'pizza' }, /menu setup choice/],
        ['theme', { cuisineTheme: 'martian' }, /cuisine theme/],
        ['theme', { primaryColor: 'blue' }, /hex color/],
    ])('PATCH %s → 400 for %j', async (step, body, msg) => {
        const { token } = await newOwner()
        const res = await asUser(token).patch(`${OB}/${step}`).send(body)
        expect(res.status).toBe(400)
        expect(res.body.message).toMatch(msg)
    })

    it('menu step "skipped" keeps existing dishes', async () => {
        const { token, admin } = await createRestaurant({ onboardingComplete: false })
        await createMenuItem(admin)
        await asUser(token).patch(`${OB}/menu`).send({ choice: 'skipped', items: [{ name: 'x', price: 1 }] })
        expect(await MenuItem.countDocuments({ adminId: admin._id })).toBe(1)
    })

    it('owner only: manager and staff get 403, anonymous 401', async () => {
        const { admin, branch } = await createRestaurant()
        const { token: m } = await createManager(admin, branch)
        const { token: s } = await createStaff(admin, branch)
        expect((await asUser(m).get(OB)).status).toBe(403)
        expect((await asUser(s).get(OB)).status).toBe(403)
        expect((await anon.get(OB)).status).toBe(401)
    })

    // BUG-012 (FIXED): the menu step is refused after onboarding, and during onboarding it only
    // replaces the main branch's items.
    it('BUG-012: re-sending the onboarding menu step does not wipe an established menu', async () => {
        const { token, admin, branch } = await createRestaurant()
        const b2 = await createBranch(admin)
        await createMenuItem(admin, { branchId: b2._id, name: 'Signature dish' })
        await createMenuItem(admin, { branchId: branch._id, name: 'Main dish' })
        const res = await asUser(token).patch(`${OB}/menu`).send({ choice: 'manual_items', items: [{ name: 'Tea', price: 10 }] })
        expect(res.status).toBe(409)
        expect(await MenuItem.exists({ adminId: admin._id, name: 'Signature dish' })).toBeTruthy()
        expect(await MenuItem.exists({ adminId: admin._id, name: 'Main dish' })).toBeTruthy()
        expect(await MenuItem.exists({ adminId: admin._id, name: 'Tea' })).toBeFalsy()
        expect((await asUser(token).patch(`${OB}/menu`).send({ choice: 'skipped' })).status).toBe(409)
    })

    it('BUG-012: during onboarding, re-sending the menu step replaces only the main branch\'s items', async () => {
        const { token, admin, branch } = await createRestaurant({ onboardingComplete: false })
        const b2 = await createBranch(admin)
        await createMenuItem(admin, { branchId: b2._id, name: 'Other branch dish' })
        await createMenuItem(admin, { name: 'Old starter dish', branchId: branch._id })
        const B = await createRestaurant()
        await createMenuItem(B.admin, { branchId: B.branch._id, name: 'B dish' })

        const first = await asUser(token).patch(`${OB}/menu`).send({ choice: 'manual_items', items: [{ name: 'Tea', price: 10 }] })
        expect(first.status).toBe(200)
        await asUser(token).patch(`${OB}/menu`).send({ choice: 'manual_items', items: [{ name: 'Coffee', price: 20 }] })

        const mainNames = (await MenuItem.find({ adminId: admin._id, branchId: branch._id })).map((i) => i.name)
        expect(mainNames).toEqual(['Coffee'])
        expect(await MenuItem.exists({ adminId: admin._id, name: 'Other branch dish' })).toBeTruthy()
        expect(await MenuItem.exists({ adminId: B.admin._id, name: 'B dish' })).toBeTruthy()
    })
})

describe('GET /admin/onboarding/plans', () => {
    it('lists active plans cheapest first with enabled features and Razorpay config', async () => {
        const { token } = await newOwner()
        const f = await createFeature({ key: 'qr_ordering', name: 'QR Ordering' })
        await createPlan({ name: 'Pro', pricing: { monthly: 999, yearly: 9999 }, features: [{ feature: f._id, enabled: true }] })
        await createPlan({ name: 'Free', pricing: { monthly: 0, yearly: 0 } })
        await createPlan({ name: 'Hidden', isActive: false })
        const res = await asUser(token).get(`${OB}/plans`)
        expect(res.status).toBe(200)
        expect(res.body.plans.map((p) => p.name)).toEqual(['Free', 'Pro'])
        expect(res.body.plans[1].features[0]).toMatchObject({ key: 'qr_ordering', name: 'QR Ordering' })
        expect(res.body.razorpay).toEqual({ enabled: true, keyId: 'rzp_test_dummykey', payeeName: 'Test Payee' })
        expect(JSON.stringify(res.body)).not.toMatch(/rzp_test_dummysecret/)
    })
})

describe('Razorpay subscription payment', () => {
    it('create order: amount comes from the plan (paise), never from the client', async () => {
        const { token } = await newOwner()
        const plan = await createPlan({ pricing: { monthly: 499, yearly: 4990 } })
        let sentBody
        routeFetch([['api.razorpay.com/v1/orders', (url, init) => {
            sentBody = JSON.parse(init.body)
            expect(init.headers.Authorization).toBe(`Basic ${Buffer.from('rzp_test_dummykey:rzp_test_dummysecret').toString('base64')}`)
            return { body: { id: 'order_123', amount: sentBody.amount, currency: 'INR' } }
        }]])
        const res = await asUser(token).post(`${OB}/razorpay/order`).send({ planId: String(plan._id), billingCycle: 'yearly', amount: 1 })
        expect(res.status).toBe(200)
        expect(sentBody.amount).toBe(499000)
        expect(res.body).toMatchObject({ freePlan: false, orderId: 'order_123', amount: 499000, keyId: 'rzp_test_dummykey' })
        expect(JSON.stringify(res.body)).not.toMatch(/dummysecret/)
    })

    it('create order: free plan needs no payment; 404 inactive/unknown plan; 400 bad id; 502 Razorpay failure', async () => {
        const { token } = await newOwner()
        const free = await createPlan({ pricing: { monthly: 0 } })
        const off = await createPlan({ pricing: { monthly: 10 }, isActive: false })
        const paid = await createPlan({ pricing: { monthly: 10 } })
        const post = (body) => asUser(token).post(`${OB}/razorpay/order`).send(body)
        expect((await post({ planId: String(free._id) })).body).toMatchObject({ freePlan: true })
        expect((await post({ planId: String(off._id) })).status).toBe(404)
        expect((await post({ planId: String(new mongoose.Types.ObjectId()) })).status).toBe(404)
        expect((await post({ planId: 'x' })).status).toBe(400)
        routeFetch([['api.razorpay.com', () => ({ status: 401, body: { error: { description: 'Authentication failed' } } })]])
        const fail = await post({ planId: String(paid._id) })
        expect(fail.status).toBe(502)
        expect(fail.body.message).toBe('Authentication failed')
    })

    it('verify: valid signature activates the plan with its features and completes onboarding', async () => {
        const { token, admin } = await newOwner()
        const f = await createFeature({ key: 'max_branches', name: 'Branches', valueType: 'limit' })
        const plan = await createPlan({ name: 'Growth', slug: 'growth', pricing: { monthly: 499 }, features: [{ feature: f._id, enabled: true, limit: 3 }] })
        fakeRazorpay()
        const orderId = await createRzOrder(token, plan)
        const res = await asUser(token).post(`${OB}/razorpay/verify`).send(paidProof(plan, orderId))
        expect(res.status).toBe(200)
        expect(res.body.user.subscription).toMatchObject({ planSlug: 'growth', billingCycle: 'monthly', status: 'active' })
        expect(res.body.user.subscription.features[0]).toMatchObject({ key: 'max_branches', limit: 3 })
        expect(res.body.user.onboarding.isComplete).toBe(true)
        const saved = await Admin.findById(admin._id)
        expect(saved.getFeatureLimit('max_branches')).toBe(3)
        expect(await SubscriptionPayment.findOne({ orderId })).toMatchObject({ amount: 49900, billingCycle: 'monthly' })
    })

    it('verify: 400 for a bad signature or missing fields; nothing changes', async () => {
        const { token, admin } = await newOwner()
        const plan = await createPlan({ pricing: { monthly: 499 } })
        const base = { planId: String(plan._id), razorpay_order_id: 'order_1', razorpay_payment_id: 'pay_1' }
        expect((await asUser(token).post(`${OB}/razorpay/verify`).send({ ...base, razorpay_signature: sign('order_1', 'pay_1', 'wrong-secret') })).status).toBe(400)
        expect((await asUser(token).post(`${OB}/razorpay/verify`).send({ ...base, razorpay_signature: sign('order_1', 'pay_2') })).status).toBe(400)
        expect((await asUser(token).post(`${OB}/razorpay/verify`).send(base)).status).toBe(400)
        expect((await Admin.findById(admin._id)).subscription.status).not.toBe('active')
    })

    it('verify: a free plan activates without payment details (billingCycle free)', async () => {
        const { token } = await newOwner()
        const plan = await createPlan({ pricing: { monthly: 0 } })
        const res = await asUser(token).post(`${OB}/razorpay/verify`).send({ planId: String(plan._id) })
        expect(res.status).toBe(200)
        expect(res.body.user.subscription.billingCycle).toBe('free')
    })

    // BUG-011 (FIXED): the Razorpay order is fetched and must match account, plan, cycle and price;
    // each payment id can be used once.
    it('BUG-011: a payment made for a cheap plan cannot activate an expensive yearly plan', async () => {
        const { token, admin } = await newOwner()
        const cheap = await createPlan({ name: 'Basic', pricing: { monthly: 99, yearly: 999 } })
        const premium = await createPlan({ name: 'Enterprise', pricing: { monthly: 9999, yearly: 99999 } })
        fakeRazorpay()
        const orderId = await createRzOrder(token, cheap)
        // customer pays ₹99 for the cheap order, then submits the proof against the Enterprise plan
        const res = await asUser(token).post(`${OB}/razorpay/verify`).send({ ...paidProof(premium, orderId), billingCycle: 'yearly' })
        expect(res.status).toBe(400)
        expect((await Admin.findById(admin._id)).subscription.status).not.toBe('active')
    })

    it('BUG-011: one payment cannot activate a second account (replay)', async () => {
        const A = await newOwner()
        const B = await newOwner()
        const plan = await createPlan({ pricing: { monthly: 499 } })
        fakeRazorpay()
        const proof = paidProof(plan, await createRzOrder(A.token, plan))
        expect((await asUser(A.token).post(`${OB}/razorpay/verify`).send(proof)).status).toBe(200)
        expect((await asUser(B.token).post(`${OB}/razorpay/verify`).send(proof)).status).toBe(400)
        expect((await Admin.findById(B.admin._id)).subscription.status).not.toBe('active')
    })

    it('BUG-011: the same payment cannot be used twice by the same account', async () => {
        const { token } = await newOwner()
        const plan = await createPlan({ pricing: { monthly: 499 } })
        fakeRazorpay()
        const proof = paidProof(plan, await createRzOrder(token, plan))
        expect((await asUser(token).post(`${OB}/razorpay/verify`).send(proof)).status).toBe(200)
        const again = await asUser(token).post(`${OB}/razorpay/verify`).send(proof)
        expect(again.status).toBe(400)
        expect(again.body.message).toMatch(/already been used/)
    })

    it('BUG-011: a monthly payment cannot be claimed as yearly on the same plan', async () => {
        const { token } = await newOwner()
        const plan = await createPlan({ pricing: { monthly: 499, yearly: 4990 } })
        fakeRazorpay()
        const proof = paidProof(plan, await createRzOrder(token, plan, 'monthly'))
        expect((await asUser(token).post(`${OB}/razorpay/verify`).send({ ...proof, billingCycle: 'yearly' })).status).toBe(400)
    })

    it('verify: 502 when Razorpay cannot confirm the order; nothing is recorded', async () => {
        const { token } = await newOwner()
        const plan = await createPlan({ pricing: { monthly: 499 } })
        routeFetch([['api.razorpay.com', () => ({ status: 500, body: {} })]])
        const res = await asUser(token).post(`${OB}/razorpay/verify`).send(paidProof(plan, 'order_x'))
        expect(res.status).toBe(502)
        expect(await SubscriptionPayment.countDocuments()).toBe(0)
    })
})
