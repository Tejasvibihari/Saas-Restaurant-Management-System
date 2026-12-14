import fs from 'node:fs'
import path from 'node:path'
import mongoose from 'mongoose'
import { describe, expect, it } from 'vitest'
import AdminSetting from '../../src/models/admin/adminSetting.model.js'
import Branch from '../../src/models/admin/branch.model.js'
import Coupon from '../../src/models/admin/coupon.model.js'
import InventoryItem from '../../src/models/admin/inventoryItem.model.js'
import Notification from '../../src/models/admin/notification.model.js'
import Order from '../../src/models/admin/order.model.js'
import SuperSetting from '../../src/models/superAdmin/superSetting.model.js'
import { UPLOADS_ROOT } from '../../src/services/upload.service.js'
import { anon, PNG_DATA_URL } from '../helpers/api.js'
import { createCoupon, createInventoryItem, createMenuItem, createRestaurant, createTable } from '../helpers/factories.js'

const P = '/public/orders'
const GEO = { enabled: true, latitude: 12.9716, longitude: 77.5946, radiusMeters: 100 }
const SESSION = 'device-session-123'
const CUSTOMER = { customerName: 'Asha', customerPhone: '98765 43210' }
const onDisk = (p) => fs.existsSync(path.join(UPLOADS_ROOT, p.replace(/^\/uploads\//, '')))

/** A restaurant with a geofenced branch, a dine-in table, a takeaway QR and two dishes. */
async function shop(over = {}) {
    const r = await createRestaurant({ branch: { geofence: GEO, ...over.branch } })
    const table = await createTable(r.admin, r.branch, { tableNumber: 'T1' })
    const takeaway = await createTable(r.admin, r.branch, { orderType: 'takeaway' })
    const dish = await createMenuItem(r.admin, { branchId: r.branch._id, name: 'Paneer', price: 200 })
    const pizza = await createMenuItem(r.admin, {
        branchId: r.branch._id,
        name: 'Pizza',
        price: 0,
        variants: [{ name: 'Small', price: 150 }, { name: 'Large', price: 300, isDefault: true }, { name: 'XL', price: 400, isAvailable: false }],
        customizationGroups: [{ name: 'Crust', required: true, options: [{ name: 'Thin', price: 0 }, { name: 'Cheese burst', price: 80 }, { name: 'Gold', price: 999, isAvailable: false }] }],
    })
    return { ...r, table, takeaway, dish, pizza }
}

const takeawayOrder = (s, over = {}) =>
    anon.post(P).send({ token: s.takeaway.qrToken, sessionId: SESSION, ...CUSTOMER, items: [{ menuItemId: String(s.dish._id), quantity: 2 }], ...over })

describe('POST /public/orders: placing an order', () => {
    it('takeaway order: 201, prices recalculated on the server, notification created', async () => {
        const s = await shop()
        const res = await takeawayOrder(s, { items: [{ menuItemId: String(s.dish._id), quantity: 2, unitPrice: 1, lineTotal: 2 }], subtotal: 2, totalAmount: 2 })
        expect(res.status).toBe(201)
        expect(res.body.isUpdate).toBe(false)
        const o = res.body.order
        expect(o).toMatchObject({ orderType: 'takeaway', status: 'placed', paymentStatus: 'unpaid', subtotal: 400, totalAmount: 400, customerPhone: '9876543210' })
        expect(o.items[0]).toMatchObject({ name: 'Paneer', unitPrice: 200, quantity: 2, lineTotal: 400 })
        expect(o.orderNumber).toMatch(/^ORD-\d{7}$/)
        expect(await Notification.countDocuments({ adminId: s.admin._id, eventType: 'order_created' })).toBe(1)
    })

    it('applies variants, customisations, offers, tax and service charge from settings', async () => {
        const s = await shop()
        await AdminSetting.create({ adminId: s.admin._id, operations: { defaultTaxRate: 5, serviceChargePercent: 10 } })
        await s.dish.updateOne({ discount: { enabled: true, type: 'percentage', value: 50 } })
        const res = await takeawayOrder(s, {
            items: [
                { menuItemId: String(s.pizza._id), variantName: 'Small', quantity: 1, customizations: [{ groupName: 'Crust', optionNames: ['Cheese burst', 'Gold'] }] },
                { menuItemId: String(s.dish._id), quantity: 1 },
            ],
        })
        expect(res.status).toBe(201)
        const [pizza, paneer] = res.body.order.items
        expect(pizza).toMatchObject({ variantName: 'Small', unitPrice: 230 }) // unavailable "Gold" option ignored
        expect(pizza.customizations[0].optionNames).toEqual(['Cheese burst'])
        expect(paneer.unitPrice).toBe(100) // 50% offer
        expect(res.body.order).toMatchObject({ subtotal: 330, serviceChargeAmount: 33, taxAmount: 16.5, totalAmount: 379.5 })
    })

    it('falls back to the default variant when none is chosen; 400 for an unavailable variant', async () => {
        const s = await shop()
        const def = await takeawayOrder(s, { items: [{ menuItemId: String(s.pizza._id), customizations: [{ groupName: 'Crust', optionNames: ['Thin'] }] }] })
        expect(def.body.order.items[0]).toMatchObject({ variantName: 'Large', unitPrice: 300 })
        const xl = await takeawayOrder(s, { sessionId: 'other-session', items: [{ menuItemId: String(s.pizza._id), variantName: 'XL', customizations: [{ groupName: 'Crust', optionNames: ['Thin'] }] }] })
        expect(xl.status).toBe(400)
    })

    it('400 when a required customisation is missing', async () => {
        const s = await shop()
        const res = await takeawayOrder(s, { items: [{ menuItemId: String(s.pizza._id) }] })
        expect(res.status).toBe(400)
        expect(res.body.message).toMatch(/Please select "Crust"/)
    })

    it('quantity is clamped to 1..99', async () => {
        const s = await shop()
        const res = await takeawayOrder(s, { items: [{ menuItemId: String(s.dish._id), quantity: 1000 }] })
        expect(res.body.order.items[0].quantity).toBe(99)
    })

    it('a second order from the same device session appends to the open order (200)', async () => {
        const s = await shop()
        await takeawayOrder(s)
        const res = await anon.post(P).send({ token: s.takeaway.qrToken, sessionId: SESSION, items: [{ menuItemId: String(s.dish._id), quantity: 1 }] })
        expect(res.status).toBe(200)
        expect(res.body.isUpdate).toBe(true)
        expect(res.body.order.items).toHaveLength(2)
        expect(res.body.order.subtotal).toBe(600)
        expect(await Order.countDocuments()).toBe(1)
    })

    it.each([
        [{ token: undefined }, 403],
        [{ token: 'unknown-token' }, 404],
        [{ branchId: 'nope' }, 400],
        [{ sessionId: 'abc' }, 400],
        [{ items: [] }, 400],
        [{ items: [{ menuItemId: 'nope' }] }, 400],
        [{ items: [{ menuItemId: String(new mongoose.Types.ObjectId()) }] }, 404],
        [{ customerName: '' }, 400],
        [{ customerPhone: '12345' }, 400],
    ])('validation %#: %j → %i', async (over, status) => {
        const s = await shop()
        expect((await takeawayOrder(s, over)).status).toBe(status)
    })

    it('400 for an out-of-stock dish', async () => {
        const s = await shop()
        await s.dish.updateOne({ isAvailable: false })
        expect((await takeawayOrder(s)).status).toBe(400)
    })

    it('403 when online ordering is paused, or the branch is inactive (404)', async () => {
        const s = await shop({ branch: { orderSettings: { orderingEnabled: false } } })
        expect((await takeawayOrder(s)).status).toBe(403)
        await Branch.updateOne({ _id: s.branch._id }, { status: 'inactive' })
        expect((await takeawayOrder(s)).status).toBe(404)
    })

    it('QR token + a mismatched branchId is rejected', async () => {
        const s = await shop()
        const other = await shop()
        expect((await takeawayOrder(s, { branchId: String(other.branch._id) })).status).toBe(404)
    })

    describe('dine-in geofence', () => {
        const dineIn = (s, over = {}) =>
            anon.post(P).send({ token: s.table.qrToken, sessionId: SESSION, ...CUSTOMER, items: [{ menuItemId: String(s.dish._id) }], ...over })

        it('201 inside the radius', async () => {
            const s = await shop()
            const res = await dineIn(s, { latitude: GEO.latitude + 0.0003, longitude: GEO.longitude })
            expect(res.status).toBe(201)
            expect(res.body.order).toMatchObject({ orderType: 'dine_in', tableNumber: 'T1' })
        })

        it('403 outside the radius, without location, or when no geofence is configured', async () => {
            const s = await shop()
            expect((await dineIn(s, { latitude: 13.1, longitude: 77.6 })).body.message).toMatch(/away from/)
            expect((await dineIn(s)).status).toBe(403)
            expect((await dineIn(s, { latitude: 'x', longitude: 'y' })).status).toBe(403)
            await Branch.updateOne({ _id: s.branch._id }, { 'geofence.latitude': null })
            expect((await dineIn(s, { latitude: GEO.latitude, longitude: GEO.longitude })).body.message).toMatch(/geo-fence is not configured/)
        })
    })

    it('delivery orders are refused unless the platform enables delivery', async () => {
        const s = await shop()
        expect((await takeawayOrder(s, { orderType: 'delivery' })).status).toBe(403)
        await SuperSetting.getSettings()
        await SuperSetting.updateOne({ key: 'global' }, { 'general.deliveryEnabled': true })
        expect((await takeawayOrder(s, { orderType: 'delivery' })).status).toBe(201)
    })

    it('payment mode: honours an enabled mode, otherwise the branch default', async () => {
        const s = await shop({ branch: { orderSettings: { paymentModes: ['manual_upi', 'pay_at_desk'], upiId: 'x@upi' } } })
        expect((await takeawayOrder(s, { paymentMode: 'pay_at_desk' })).body.order.paymentMode).toBe('pay_at_desk')
        expect((await takeawayOrder(s, { sessionId: 'session-two', paymentMode: 'razorpay' })).body.order.paymentMode).toBe('manual_upi')
    })

    it('deducts linked inventory when the order is placed', async () => {
        const s = await shop()
        const rice = await createInventoryItem(s.admin, s.branch, { name: 'Rice', unit: 'kg', currentStock: 10 })
        await s.dish.updateOne({ ingredients: [{ inventoryItemId: rice._id, name: 'Rice', quantityPerUnit: 0.5, unit: 'kg' }] })
        await takeawayOrder(s)
        expect((await InventoryItem.findById(rice._id)).currentStock).toBe(9)
    })

    it('never uses a dish from another restaurant (tenant isolation)', async () => {
        const s = await shop()
        const other = await shop()
        const res = await takeawayOrder(s, { items: [{ menuItemId: String(other.dish._id) }] })
        expect(res.status).toBe(404)
    })
})

describe('coupons on public orders', () => {
    it('applies a valid coupon and records the redemption', async () => {
        const s = await shop()
        const c = await createCoupon(s.admin, { code: 'WELCOME10', discountType: 'percentage', discountValue: 10 })
        const res = await takeawayOrder(s, { couponCode: 'welcome10' })
        expect(res.status).toBe(201)
        expect(res.body.order.totalAmount).toBe(360)
        const saved = await Coupon.findById(c._id)
        expect(saved.usedCount).toBe(1)
        expect(saved.recentRedemptions[0].orderNumber).toBe(res.body.order.orderNumber)
    })

    it('rejects invalid, expired, not-yet-active, over-limit, below-minimum and other-tenant coupons', async () => {
        const s = await shop()
        const other = await shop()
        await createCoupon(other.admin, { code: 'THEIRS' })
        await createCoupon(s.admin, { code: 'OLD', validUntil: new Date(Date.now() - 86400000) })
        await createCoupon(s.admin, { code: 'SOON', validFrom: new Date(Date.now() + 86400000) })
        await createCoupon(s.admin, { code: 'USEDUP', usageLimit: 1, usedCount: 1 })
        await createCoupon(s.admin, { code: 'BIGSPEND', minOrderAmount: 1000 })
        await createCoupon(s.admin, { code: 'OFF', isActive: false })
        for (const code of ['NOPE', 'THEIRS', 'OLD', 'SOON', 'USEDUP', 'BIGSPEND', 'OFF']) {
            const res = await takeawayOrder(s, { couponCode: code })
            expect(res.status, code).toBeGreaterThanOrEqual(400)
        }
        expect(await Order.countDocuments()).toBe(0)
    })

    it('per-customer limit counts previous orders by phone', async () => {
        const s = await shop()
        await createCoupon(s.admin, { code: 'ONCE', perUserLimit: 1 })
        expect((await takeawayOrder(s, { couponCode: 'ONCE' })).status).toBe(201)
        await Order.updateMany({}, { sessionClosed: true, status: 'completed' })
        const again = await takeawayOrder(s, { couponCode: 'ONCE', sessionId: 'second-session' })
        expect(again.status).toBe(400)
        expect(again.body.message).toMatch(/maximum 1/)
    })

    it('POST /validate-coupon: computes the discount without placing an order', async () => {
        const s = await shop()
        await createCoupon(s.admin, { code: 'FLAT50', discountType: 'flat', discountValue: 50 })
        await createCoupon(s.admin, { code: 'CAP', discountType: 'percentage', discountValue: 50, maxDiscount: 75 })
        const ok = await anon.post(`${P}/validate-coupon`).send({ qrToken: s.takeaway.qrToken, code: 'flat50', subtotal: 400 })
        expect(ok.status).toBe(200)
        expect(ok.body.discountAmount).toBe(50)
        expect((await anon.post(`${P}/validate-coupon`).send({ qrToken: s.takeaway.qrToken, code: 'CAP', subtotal: 400 })).body.discountAmount).toBe(75)
        expect((await anon.post(`${P}/validate-coupon`).send({ qrToken: s.takeaway.qrToken, code: 'FLAT50', subtotal: 30 })).body.discountAmount).toBe(30)
        expect((await anon.post(`${P}/validate-coupon`).send({ code: 'X' })).status).toBe(400)
        expect((await anon.post(`${P}/validate-coupon`).send({ qrToken: 'nope', code: 'X' })).status).toBe(404)
        expect((await anon.post(`${P}/validate-coupon`).send({ qrToken: s.takeaway.qrToken })).status).toBe(400)
        expect(await Order.countDocuments()).toBe(0)
    })

    // BUG-010 (FIXED): a coupon already on the order is not counted again when items are added.
    it('BUG-010: adding items to an order with the same coupon does not count the coupon twice', async () => {
        const s = await shop()
        const c = await createCoupon(s.admin, { code: 'TWICE' })
        await takeawayOrder(s, { couponCode: 'TWICE' })
        await anon.post(P).send({ token: s.takeaway.qrToken, sessionId: SESSION, couponCode: 'TWICE', items: [{ menuItemId: String(s.dish._id) }] })
        expect((await Coupon.findById(c._id)).usedCount).toBe(1)
    })

    it('BUG-010: with perUserLimit 1 and usageLimit 1, adding items keeps the discount and is not refused', async () => {
        const s = await shop()
        const c = await createCoupon(s.admin, { code: 'ONCE', discountType: 'flat', discountValue: 20, perUserLimit: 1, usageLimit: 1 })
        const first = (await takeawayOrder(s, { couponCode: 'ONCE', customerPhone: '9800000001' })).body.order
        expect((await Order.findById(first.id)).discountAmount).toBe(20)
        const add = { token: s.takeaway.qrToken, sessionId: SESSION, items: [{ menuItemId: String(s.dish._id) }] }
        const resent = await anon.post(P).send({ ...add, couponCode: 'once' })
        expect(resent.status).toBe(200)
        const silent = await anon.post(P).send(add) // the customer app does not resend the code
        expect(silent.status).toBe(200)
        const order = await Order.findById(first.id)
        expect(order.items).toHaveLength(3)
        expect(order.couponCode).toBe('ONCE')
        expect(order.discountAmount).toBe(20)
        const coupon = await Coupon.findById(c._id)
        expect(coupon.usedCount).toBe(1)
        expect(coupon.recentRedemptions).toHaveLength(1)
    })

    it('BUG-010: adding a coupon for the first time while adding items still counts it once', async () => {
        const s = await shop()
        const c = await createCoupon(s.admin, { code: 'LATER' })
        await takeawayOrder(s)
        const res = await anon.post(P).send({ token: s.takeaway.qrToken, sessionId: SESSION, couponCode: 'LATER', items: [{ menuItemId: String(s.dish._id) }] })
        expect(res.status).toBe(200)
        expect((await Coupon.findById(c._id)).usedCount).toBe(1)
        // a used-up coupon cannot be added to another order
        await Coupon.updateOne({ _id: c._id }, { usageLimit: 1 })
        const other = await anon.post(P).send({ token: s.takeaway.qrToken, sessionId: 'other-device', couponCode: 'LATER', items: [{ menuItemId: String(s.dish._id) }] })
        expect(other.status).toBe(400)
    })
})

describe('GET /public/orders/active', () => {
    it('returns the open order for this table + session only', async () => {
        const s = await shop()
        const placed = (await takeawayOrder(s)).body.order
        const q = (token, sessionId) => anon.get(`${P}/active?token=${token}&sessionId=${sessionId}`)
        expect((await q(s.takeaway.qrToken, SESSION)).body.order.id).toBe(placed.id)
        expect((await q(s.takeaway.qrToken, 'someone-else')).body.order).toBeNull()
        expect((await q(s.table.qrToken, SESSION)).body.order).toBeNull()
        expect((await anon.get(`${P}/active?token=${s.takeaway.qrToken}`)).body.order).toBeNull()
        expect((await q('bad', SESSION)).status).toBe(404)
    })
})

describe('POST /public/orders/:id/submit-payment', () => {
    it('stores the screenshot and moves the order to verification_pending', async () => {
        const s = await shop()
        const order = (await takeawayOrder(s)).body.order
        const res = await anon.post(`${P}/${order.id}/submit-payment`).send({ token: s.takeaway.qrToken, sessionId: SESSION, paymentApp: 'gpay', paymentReference: 'UTR123', screenshotDataUrl: PNG_DATA_URL })
        expect(res.status).toBe(200)
        expect(res.body.order).toMatchObject({ paymentStatus: 'verification_pending', paymentApp: 'gpay', paymentReference: 'UTR123' })
        expect(res.body.order.paymentScreenshotUrl).toMatch(new RegExp(`^/uploads/admin/${s.admin._id}/payments/`))
        expect(onDisk(res.body.order.paymentScreenshotUrl)).toBe(true)
        expect(await Notification.countDocuments({ eventType: 'payment_submitted' })).toBe(1)
    })

    it('404 for another session, another branch\'s QR, or a closed order; 400 bad id or bad image', async () => {
        const s = await shop()
        const other = await shop()
        const order = (await takeawayOrder(s)).body.order
        const url = `${P}/${order.id}/submit-payment`
        expect((await anon.post(url).send({ token: s.takeaway.qrToken, sessionId: 'thief-session' })).status).toBe(404)
        expect((await anon.post(url).send({ token: other.takeaway.qrToken, sessionId: SESSION })).status).toBe(404)
        expect((await anon.post(`${P}/nope/submit-payment`).send({ token: s.takeaway.qrToken, sessionId: SESSION })).status).toBe(400)
        expect((await anon.post(url).send({ token: s.takeaway.qrToken, sessionId: SESSION, screenshotDataUrl: 'data:image/png;base64,***' })).status).toBe(400)
        await Order.updateOne({ _id: order.id }, { sessionClosed: true })
        expect((await anon.post(url).send({ token: s.takeaway.qrToken, sessionId: SESSION })).status).toBe(404)
    })

    // BUG-002 (FIXED): SVG screenshots (which can carry scripts) are refused.
    it('BUG-002: an SVG "screenshot" is rejected', async () => {
        const s = await shop()
        const order = (await takeawayOrder(s)).body.order
        const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(document.domain)</script></svg>').toString('base64')
        const res = await anon.post(`${P}/${order.id}/submit-payment`).send({ token: s.takeaway.qrToken, sessionId: SESSION, screenshotDataUrl: `data:image/svg+xml;base64,${svg}` })
        expect(res.status).toBe(400)
    })

    // BUG-009 (FIXED): a paid order is never sent back to verification.
    it('BUG-009: submit-payment does not downgrade an order that is already paid', async () => {
        const s = await shop()
        const order = (await takeawayOrder(s)).body.order
        await Order.updateOne({ _id: order.id }, { paymentStatus: 'paid' })
        const res = await anon.post(`${P}/${order.id}/submit-payment`).send({ token: s.takeaway.qrToken, sessionId: SESSION })
        expect(res.status).toBe(400)
        expect((await Order.findById(order.id)).paymentStatus).toBe('paid')
    })

    it('BUG-009: a rejected or pending payment can be re-submitted', async () => {
        const s = await shop()
        const order = (await takeawayOrder(s)).body.order
        for (const paymentStatus of ['rejected', 'verification_pending']) {
            await Order.updateOne({ _id: order.id }, { paymentStatus })
            const res = await anon.post(`${P}/${order.id}/submit-payment`).send({ token: s.takeaway.qrToken, sessionId: SESSION, paymentReference: 'UTR9' })
            expect(res.status).toBe(200)
            expect((await Order.findById(order.id)).paymentStatus).toBe('verification_pending')
        }
    })
})

describe('POST /public/orders/:id/cancel', () => {
    it('cancels a just-placed order, closes the session and notifies staff', async () => {
        const s = await shop()
        const order = (await takeawayOrder(s)).body.order
        const res = await anon.post(`${P}/${order.id}/cancel`).send({ token: s.takeaway.qrToken, sessionId: SESSION })
        expect(res.status).toBe(200)
        expect(res.body.order).toMatchObject({ status: 'cancelled', sessionClosed: true })
        expect(await Notification.countDocuments({ eventType: 'order_cancelled' })).toBe(1)
    })

    it('400 once the kitchen started; 404 for another session', async () => {
        const s = await shop()
        const order = (await takeawayOrder(s)).body.order
        expect((await anon.post(`${P}/${order.id}/cancel`).send({ token: s.takeaway.qrToken, sessionId: 'other-device' })).status).toBe(404)
        await Order.updateOne({ _id: order.id }, { status: 'preparing' })
        expect((await anon.post(`${P}/${order.id}/cancel`).send({ token: s.takeaway.qrToken, sessionId: SESSION })).status).toBe(400)
    })

    it('BUG-009: a customer cannot cancel an order that is paid or awaiting payment verification', async () => {
        const s = await shop()
        const order = (await takeawayOrder(s)).body.order
        for (const paymentStatus of ['paid', 'verification_pending']) {
            await Order.updateOne({ _id: order.id }, { paymentStatus })
            expect((await anon.post(`${P}/${order.id}/cancel`).send({ token: s.takeaway.qrToken, sessionId: SESSION })).status).toBe(400)
        }
        expect((await Order.findById(order.id)).status).toBe('placed')
        await Order.updateOne({ _id: order.id }, { paymentStatus: 'rejected' })
        expect((await anon.post(`${P}/${order.id}/cancel`).send({ token: s.takeaway.qrToken, sessionId: SESSION })).status).toBe(200)
    })
})
