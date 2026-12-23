import mongoose from 'mongoose'
import { describe, expect, it } from 'vitest'
import AdminSetting from '../../src/models/admin/adminSetting.model.js'
import InventoryItem from '../../src/models/admin/inventoryItem.model.js'
import Notification from '../../src/models/admin/notification.model.js'
import Order from '../../src/models/admin/order.model.js'
import { anon, asUser } from '../helpers/api.js'
import {
    createBranch,
    createInventoryItem,
    createManager,
    createMenuItem,
    createOrder,
    createRestaurant,
    createStaff,
    createTable,
} from '../helpers/factories.js'

const O = '/admin/orders'
const fakeId = () => String(new mongoose.Types.ObjectId())

async function shop() {
    const r = await createRestaurant()
    const table = await createTable(r.admin, r.branch, { tableNumber: 'T1' })
    const dish = await createMenuItem(r.admin, { branchId: r.branch._id, name: 'Dosa', price: 120 })
    return { ...r, table, dish }
}

const manual = (s, over = {}) => ({ tableId: String(s.table._id), items: [{ menuItemId: String(s.dish._id), quantity: 2 }], customerName: 'Walk-in', ...over })

describe('GET /admin/orders', () => {
    it('lists newest first with status filters (active / single status / all)', async () => {
        const s = await shop()
        await createOrder(s.admin, s.branch, s.table, { status: 'placed' })
        await createOrder(s.admin, s.branch, s.table, { status: 'completed' })
        await createOrder(s.admin, s.branch, s.table, { status: 'ready' })
        const get = (q = '') => asUser(s.token).get(`${O}${q}`)
        expect((await get()).body.orders).toHaveLength(3)
        expect((await get('?status=active')).body.orders).toHaveLength(2)
        expect((await get('?status=completed')).body.orders).toHaveLength(1)
        expect((await get('?status=all')).body.orders).toHaveLength(3)
        expect((await get('?status=bogus')).body.orders).toHaveLength(3)
        expect((await get('?branchId=nope')).status).toBe(400)
    })

    it('never returns another tenant\'s orders; managers only see their branch', async () => {
        const A = await shop()
        const B = await shop()
        await createOrder(B.admin, B.branch, B.table)
        expect((await asUser(A.token).get(O)).body.orders).toHaveLength(0)
        expect((await asUser(A.token).get(`${O}?branchId=${B.branch._id}`)).body.orders).toHaveLength(0)

        const b2 = await createBranch(A.admin)
        const t2 = await createTable(A.admin, b2)
        await createOrder(A.admin, A.branch, A.table)
        await createOrder(A.admin, b2, t2)
        const { token } = await createManager(A.admin, b2)
        const res = await asUser(token).get(`${O}?branchId=${A.branch._id}`)
        expect(res.body.orders).toHaveLength(1)
        expect(res.body.orders[0].branchId).toBe(String(b2._id))
    })

    it('permission matrix for staff', async () => {
        const s = await shop()
        const { token: kitchen } = await createStaff(s.admin, s.branch, { role: 'kitchen' })
        const { token: host } = await createStaff(s.admin, s.branch, { role: 'other', permissions: ['tables.manage'] })
        expect((await asUser(kitchen).get(O)).status).toBe(200)
        expect((await asUser(host).get(O)).status).toBe(403)
        expect((await anon.get(O)).status).toBe(401)
    })
})

describe('GET /admin/orders/pos-context and /customers', () => {
    it('pos-context returns the branch menu and tables', async () => {
        const s = await shop()
        const res = await asUser(s.token).get(`${O}/pos-context`)
        expect(res.status).toBe(200)
        expect(JSON.stringify(res.body)).toMatch(/Dosa/)
        expect(JSON.stringify(res.body)).toMatch(/T1/)
    })

    it('pos-context view=tables skips the menu; view=menu skips the tables', async () => {
        const s = await shop()
        const tables = await asUser(s.token).get(`${O}/pos-context?view=tables`)
        expect(tables.status).toBe(200)
        expect(tables.body.items).toBeUndefined()
        expect(JSON.stringify(tables.body.availableTables)).toMatch(/T1/)
        const menu = await asUser(s.token).get(`${O}/pos-context?view=menu`)
        expect(menu.status).toBe(200)
        expect(menu.body.availableTables).toBeUndefined()
        expect(JSON.stringify(menu.body.items)).toMatch(/Dosa/)
    })

    it('pos-context for another tenant\'s branch → 404', async () => {
        const A = await shop()
        const B = await shop()
        expect((await asUser(A.token).get(`${O}/pos-context?branchId=${B.branch._id}`)).status).toBe(404)
    })

    it('customers aggregates by phone; owner/manager only', async () => {
        const s = await shop()
        await createOrder(s.admin, s.branch, s.table, { customerName: 'Ravi', customerPhone: '9000000001' })
        await createOrder(s.admin, s.branch, s.table, { customerName: 'Ravi', customerPhone: '9000000001' })
        const res = await asUser(s.token).get(`${O}/customers`)
        expect(res.status).toBe(200)
        expect(res.body.customers).toHaveLength(1)
        expect(JSON.stringify(res.body.customers[0])).toMatch(/9000000001/)
        const { token } = await createStaff(s.admin, s.branch, { role: 'cashier' })
        expect((await asUser(token).get(`${O}/customers`)).status).toBe(403)
    })
})

describe('POST /admin/orders/manual (POS)', () => {
    it('201 creates an order with server-side prices', async () => {
        const s = await shop()
        const res = await asUser(s.token).post(`${O}/manual`).send(manual(s, { items: [{ menuItemId: String(s.dish._id), quantity: 2, unitPrice: 1 }] }))
        expect(res.status).toBe(201)
        expect(res.body.order).toMatchObject({ subtotal: 240, totalAmount: 240, status: 'placed' })
    })

    it('a second POS order on the same open table appends to it', async () => {
        const s = await shop()
        await asUser(s.token).post(`${O}/manual`).send(manual(s))
        const res = await asUser(s.token).post(`${O}/manual`).send(manual(s, { items: [{ menuItemId: String(s.dish._id), quantity: 1 }] }))
        expect(res.status).toBe(201)
        expect(res.body.order.items).toHaveLength(2)
        expect(await Order.countDocuments()).toBe(1)
    })

    it('manual discount: owner/cashier allowed, waiter refused, >100% refused', async () => {
        const s = await shop()
        const ok = await asUser(s.token).post(`${O}/manual`).send(manual(s, { discountType: 'percentage', discountValue: 10 }))
        expect(ok.body.order.totalAmount).toBe(216)
        const t2 = await createTable(s.admin, s.branch, { tableNumber: 'T2' })
        const { token: waiter } = await createStaff(s.admin, s.branch, { role: 'waiter' })
        expect((await asUser(waiter).post(`${O}/manual`).send(manual(s, { tableId: String(t2._id), discountValue: 10 }))).status).toBe(403)
        expect((await asUser(s.token).post(`${O}/manual`).send(manual(s, { tableId: String(t2._id), discountType: 'percentage', discountValue: 150 }))).status).toBe(400)
        const { token: cashier } = await createStaff(s.admin, s.branch, { role: 'cashier' })
        expect((await asUser(cashier).post(`${O}/manual`).send(manual(s, { tableId: String(t2._id), discountType: 'flat', discountValue: 20 }))).status).toBe(201)
    })

    it.each([
        [{ tableId: 'bad' }, 400],
        [{ tableId: String(new mongoose.Types.ObjectId()) }, 404],
        [{ items: [] }, 400],
        [{ items: [{ menuItemId: 'x' }] }, 400],
        [{ items: [{ menuItemId: String(new mongoose.Types.ObjectId()) }] }, 404],
    ])('validation %#', async (over, status) => {
        const s = await shop()
        expect((await asUser(s.token).post(`${O}/manual`).send(manual(s, over))).status).toBe(status)
    })

    it('cannot use another tenant\'s table or dish', async () => {
        const A = await shop()
        const B = await shop()
        expect((await asUser(A.token).post(`${O}/manual`).send(manual(A, { tableId: String(B.table._id) }))).status).toBe(404)
        expect((await asUser(A.token).post(`${O}/manual`).send(manual(A, { items: [{ menuItemId: String(B.dish._id) }] }))).status).toBe(404)
    })

    it('staff need orders.create', async () => {
        const s = await shop()
        const { token } = await createStaff(s.admin, s.branch, { role: 'kitchen' })
        expect((await asUser(token).post(`${O}/manual`).send(manual(s))).status).toBe(403)
    })
})

describe('PATCH /admin/orders/:id/status', () => {
    it('moves through statuses; completing a pay-at-desk order marks it paid with an invoice', async () => {
        const s = await shop()
        const o = await createOrder(s.admin, s.branch, s.table, { paymentMode: 'pay_at_desk' })
        for (const status of ['preparing', 'ready', 'served']) {
            const r = await asUser(s.token).patch(`${O}/${o._id}/status`).send({ status })
            expect(r.body.order.status).toBe(status)
        }
        const done = await asUser(s.token).patch(`${O}/${o._id}/status`).send({ status: 'completed' })
        expect(done.body.order).toMatchObject({ status: 'completed', paymentStatus: 'paid', sessionClosed: true })
        expect(done.body.order.invoice.invoiceNumber).toMatch(/^INV-/)
    })

    it('markPaid marks paid and issues an invoice with the configured prefix', async () => {
        const s = await shop()
        await AdminSetting.create({ adminId: s.admin._id, billing: { invoicePrefix: 'DS' } })
        const o = await createOrder(s.admin, s.branch, s.table, { paymentMode: 'manual_upi' })
        const res = await asUser(s.token).patch(`${O}/${o._id}/status`).send({ status: 'served', markPaid: true })
        expect(res.body.order.paymentStatus).toBe('paid')
        expect(res.body.order.invoice.invoiceNumber).toMatch(/^DS-/)
    })

    it('cancelling restores deducted inventory once and notifies', async () => {
        const s = await shop()
        const rice = await createInventoryItem(s.admin, s.branch, { currentStock: 10, unit: 'kg' })
        await s.dish.updateOne({ ingredients: [{ inventoryItemId: rice._id, name: 'Rice', quantityPerUnit: 1, unit: 'kg' }] })
        const placed = await asUser(s.token).post(`${O}/manual`).send(manual(s))
        expect((await InventoryItem.findById(rice._id)).currentStock).toBe(8)
        const id = placed.body.order._id ?? placed.body.order.id
        await asUser(s.token).patch(`${O}/${id}/status`).send({ status: 'cancelled' })
        await asUser(s.token).patch(`${O}/${id}/status`).send({ status: 'cancelled' })
        expect((await InventoryItem.findById(rice._id)).currentStock).toBe(10)
        expect(await Notification.countDocuments({ eventType: 'order_cancelled' })).toBeGreaterThanOrEqual(1)
    })

    it('400 invalid status / id; 404 unknown or other tenant', async () => {
        const A = await shop()
        const B = await shop()
        const bo = await createOrder(B.admin, B.branch, B.table)
        expect((await asUser(A.token).patch(`${O}/${bo._id}/status`).send({ status: 'flying' })).status).toBe(400)
        expect((await asUser(A.token).patch(`${O}/nope/status`).send({ status: 'ready' })).status).toBe(400)
        expect((await asUser(A.token).patch(`${O}/${fakeId()}/status`).send({ status: 'ready' })).status).toBe(404)
        expect((await asUser(A.token).patch(`${O}/${bo._id}/status`).send({ status: 'cancelled' })).status).toBe(404)
        expect((await Order.findById(bo._id)).status).toBe('placed')
    })

    it('kitchen (kitchen.kds) may update status; a staff member without status permissions may not', async () => {
        const s = await shop()
        const o = await createOrder(s.admin, s.branch, s.table)
        const { token: kitchen } = await createStaff(s.admin, s.branch, { role: 'kitchen' })
        const { token: host } = await createStaff(s.admin, s.branch, { role: 'host' })
        expect((await asUser(kitchen).patch(`${O}/${o._id}/status`).send({ status: 'preparing' })).status).toBe(200)
        expect((await asUser(host).patch(`${O}/${o._id}/status`).send({ status: 'ready' })).status).toBe(403)
    })

    // BUG-008 (FIXED): marking a bill paid needs billing.collect (or owner / manager).
    it('BUG-008: kitchen staff without billing.collect cannot mark an order paid', async () => {
        const s = await shop()
        const o = await createOrder(s.admin, s.branch, s.table, { paymentMode: 'manual_upi' })
        const { token } = await createStaff(s.admin, s.branch, { role: 'kitchen' })
        const res = await asUser(token).patch(`${O}/${o._id}/status`).send({ status: 'ready', markPaid: true })
        expect(res.status).toBe(403)
        const saved = await Order.findById(o._id)
        expect(saved.paymentStatus).toBe('unpaid')
        expect(saved.status).toBe('placed') // nothing changed
        expect(saved.invoice?.invoiceNumber).toBeFalsy()
    })

    it('BUG-008: delivery and waiter staff cannot mark paid either; markPaid:false is fine', async () => {
        const s = await shop()
        const o = await createOrder(s.admin, s.branch, s.table, { paymentMode: 'manual_upi' })
        for (const role of ['delivery', 'waiter']) {
            const { token } = await createStaff(s.admin, s.branch, { role })
            expect((await asUser(token).patch(`${O}/${o._id}/status`).send({ status: 'ready', markPaid: true })).status).toBe(403)
            expect((await asUser(token).patch(`${O}/${o._id}/status`).send({ status: 'ready', markPaid: false })).status).toBe(200)
        }
        expect((await Order.findById(o._id)).paymentStatus).toBe('unpaid')
    })

    it('BUG-008: staff without billing.collect cannot complete an unpaid pay-at-desk order (it would mark it paid)', async () => {
        const s = await shop()
        const o = await createOrder(s.admin, s.branch, s.table, { paymentMode: 'pay_at_desk', status: 'served' })
        const { token } = await createStaff(s.admin, s.branch, { role: 'waiter' })
        const res = await asUser(token).patch(`${O}/${o._id}/status`).send({ status: 'completed' })
        expect(res.status).toBe(403)
        expect(await Order.findById(o._id)).toMatchObject({ status: 'served', paymentStatus: 'unpaid' })

        // Once a cashier has collected it, the waiter can close it.
        await Order.updateOne({ _id: o._id }, { paymentStatus: 'paid' })
        expect((await asUser(token).patch(`${O}/${o._id}/status`).send({ status: 'completed' })).status).toBe(200)
    })

    it('BUG-008: cashier (billing.collect), manager and owner can mark paid', async () => {
        const s = await shop()
        const { token: cashier } = await createStaff(s.admin, s.branch, { role: 'cashier' })
        const { token: custom } = await createStaff(s.admin, s.branch, { role: 'other', permissions: ['orders.update_status', 'billing.collect'] })
        const { token: manager } = await createManager(s.admin, s.branch)
        for (const token of [cashier, custom, manager, s.token]) {
            const o = await createOrder(s.admin, s.branch, s.table, { paymentMode: 'manual_upi' })
            const res = await asUser(token).patch(`${O}/${o._id}/status`).send({ status: 'served', markPaid: true })
            expect(res.status).toBe(200)
            expect(res.body.order.paymentStatus).toBe('paid')
        }
        const desk = await createOrder(s.admin, s.branch, s.table, { paymentMode: 'pay_at_desk', status: 'served' })
        expect((await asUser(cashier).patch(`${O}/${desk._id}/status`).send({ status: 'completed', markPaid: true })).body.order.paymentStatus).toBe('paid')
    })

    // BUG-009 (FIXED): order status state machine.
    it('BUG-009: a completed order cannot be moved back to "placed"', async () => {
        const s = await shop()
        const o = await createOrder(s.admin, s.branch, s.table, { status: 'completed', sessionClosed: true, paymentStatus: 'paid' })
        const res = await asUser(s.token).patch(`${O}/${o._id}/status`).send({ status: 'placed' })
        expect(res.status).toBe(400)
    })

    it('BUG-009: completed and cancelled are final, even one step back by the owner', async () => {
        const s = await shop()
        const done = await createOrder(s.admin, s.branch, s.table, { status: 'completed', sessionClosed: true, paymentStatus: 'paid' })
        const gone = await createOrder(s.admin, s.branch, s.table, { status: 'cancelled', sessionClosed: true })
        for (const status of ['served', 'placed', 'cancelled']) {
            expect((await asUser(s.token).patch(`${O}/${done._id}/status`).send({ status })).status).toBe(400)
        }
        for (const status of ['placed', 'served', 'completed']) {
            expect((await asUser(s.token).patch(`${O}/${gone._id}/status`).send({ status })).status).toBe(400)
        }
        expect(await Order.findById(done._id)).toMatchObject({ status: 'completed' })
        expect(await Order.findById(gone._id)).toMatchObject({ status: 'cancelled' })
    })

    it('BUG-009: forward moves may skip steps; repeating the same status is a no-op', async () => {
        const s = await shop()
        const { token: kitchen } = await createStaff(s.admin, s.branch, { role: 'kitchen' })
        const o = await createOrder(s.admin, s.branch, s.table)
        expect((await asUser(kitchen).patch(`${O}/${o._id}/status`).send({ status: 'ready' })).body.order.status).toBe('ready')
        const again = await asUser(kitchen).patch(`${O}/${o._id}/status`).send({ status: 'ready' })
        expect(again.status).toBe(200)
        expect(again.body.order.status).toBe('ready')
    })

    it('BUG-009: owner and manager may move ONE step back; staff may not; never two steps', async () => {
        const s = await shop()
        const { token: manager } = await createManager(s.admin, s.branch)
        const { token: kitchen } = await createStaff(s.admin, s.branch, { role: 'kitchen' })
        const o = await createOrder(s.admin, s.branch, s.table, { status: 'served' })
        const to = (token, status) => asUser(token).patch(`${O}/${o._id}/status`).send({ status })

        expect((await to(kitchen, 'ready')).status).toBe(403)
        expect((await to(s.token, 'preparing')).status).toBe(400) // two steps back
        expect((await to(s.token, 'ready')).body.order.status).toBe('ready')
        expect((await to(manager, 'preparing')).body.order.status).toBe('preparing')
        expect((await to(manager, 'placed')).body.order.status).toBe('placed')
        expect((await Order.findById(o._id)).status).toBe('placed')
    })

    it('BUG-009: cancelling a paid or payment-pending order needs a collector; markPaid on a cancel is refused', async () => {
        const s = await shop()
        const { token: waiter } = await createStaff(s.admin, s.branch, { role: 'waiter' })
        const { token: cashier } = await createStaff(s.admin, s.branch, { role: 'cashier' })
        for (const paymentStatus of ['paid', 'verification_pending']) {
            const o = await createOrder(s.admin, s.branch, s.table, { paymentMode: 'manual_upi', paymentStatus })
            expect((await asUser(waiter).patch(`${O}/${o._id}/status`).send({ status: 'cancelled' })).status).toBe(403)
            expect((await asUser(cashier).patch(`${O}/${o._id}/status`).send({ status: 'cancelled' })).body.order.status).toBe('cancelled')
        }
        const unpaid = await createOrder(s.admin, s.branch, s.table)
        expect((await asUser(waiter).patch(`${O}/${unpaid._id}/status`).send({ status: 'cancelled' })).status).toBe(200)

        const other = await createOrder(s.admin, s.branch, s.table)
        expect((await asUser(s.token).patch(`${O}/${other._id}/status`).send({ status: 'cancelled', markPaid: true })).status).toBe(400)
        expect((await Order.findById(other._id)).paymentStatus).toBe('unpaid')
    })

    it('BUG-009: markPaid on an already-paid order keeps the first invoice', async () => {
        const s = await shop()
        const o = await createOrder(s.admin, s.branch, s.table, { paymentMode: 'manual_upi' })
        const first = (await asUser(s.token).patch(`${O}/${o._id}/status`).send({ status: 'served', markPaid: true })).body.order
        const again = (await asUser(s.token).patch(`${O}/${o._id}/status`).send({ status: 'served', markPaid: true })).body.order
        expect(again.invoice.invoiceNumber).toBe(first.invoice.invoiceNumber)
        expect(again.paidAt).toBe(first.paidAt)
    })
})

describe('PATCH /admin/orders/:id/verify-payment', () => {
    it('confirm: paid + completed + closed + invoice + notification; reject: rejected', async () => {
        const s = await shop()
        const o = await createOrder(s.admin, s.branch, s.table, { paymentMode: 'manual_upi', paymentStatus: 'verification_pending' })
        const res = await asUser(s.token).patch(`${O}/${o._id}/verify-payment`).send({ action: 'confirm' })
        expect(res.body.order).toMatchObject({ paymentStatus: 'paid', status: 'completed', sessionClosed: true })
        expect(res.body.order.invoice.invoiceNumber).toBeTruthy()
        expect(await Notification.countDocuments({ eventType: 'payment_confirmed' })).toBe(1)

        const o2 = await createOrder(s.admin, s.branch, s.table, { paymentMode: 'manual_upi', paymentStatus: 'verification_pending' })
        expect((await asUser(s.token).patch(`${O}/${o2._id}/verify-payment`).send({ action: 'reject' })).body.order.paymentStatus).toBe('rejected')
        expect((await asUser(s.token).patch(`${O}/${o2._id}/verify-payment`).send({ action: 'maybe' })).status).toBe(400)
    })

    it('needs a collector (billing.collect / manager / owner); other tenant → 404', async () => {
        const A = await shop()
        const B = await shop()
        const bo = await createOrder(B.admin, B.branch, B.table)
        expect((await asUser(A.token).patch(`${O}/${bo._id}/verify-payment`).send({ action: 'confirm' })).status).toBe(404)
        const { token } = await createStaff(A.admin, A.branch, { role: 'host' })
        const ao = await createOrder(A.admin, A.branch, A.table)
        expect((await asUser(token).patch(`${O}/${ao._id}/verify-payment`).send({ action: 'confirm' })).status).toBe(403)
    })

    it('BUG-009: waiter and kitchen (orders.update_status) cannot confirm or reject; cashier and manager can', async () => {
        const s = await shop()
        const { token: manager } = await createManager(s.admin, s.branch)
        const { token: cashier } = await createStaff(s.admin, s.branch, { role: 'cashier' })
        const pending = () => createOrder(s.admin, s.branch, s.table, { paymentMode: 'manual_upi', paymentStatus: 'verification_pending' })
        for (const role of ['waiter', 'kitchen']) {
            const { token } = await createStaff(s.admin, s.branch, { role })
            const o = await pending()
            expect((await asUser(token).patch(`${O}/${o._id}/verify-payment`).send({ action: 'confirm' })).status).toBe(403)
            expect((await asUser(token).patch(`${O}/${o._id}/verify-payment`).send({ action: 'reject' })).status).toBe(403)
            expect((await Order.findById(o._id)).paymentStatus).toBe('verification_pending')
        }
        expect((await asUser(cashier).patch(`${O}/${(await pending())._id}/verify-payment`).send({ action: 'reject' })).body.order.paymentStatus).toBe('rejected')
        expect((await asUser(manager).patch(`${O}/${(await pending())._id}/verify-payment`).send({ action: 'confirm' })).body.order.paymentStatus).toBe('paid')
    })

    it('BUG-009: confirming payment on a cancelled order is refused', async () => {
        const s = await shop()
        const o = await createOrder(s.admin, s.branch, s.table, { status: 'cancelled', sessionClosed: true })
        const res = await asUser(s.token).patch(`${O}/${o._id}/verify-payment`).send({ action: 'confirm' })
        expect(res.status).toBe(400)
        expect(await Order.findById(o._id)).toMatchObject({ status: 'cancelled', paymentStatus: 'unpaid' })
        expect((await asUser(s.token).patch(`${O}/${o._id}/verify-payment`).send({ action: 'reject' })).status).toBe(400)
    })

    it('BUG-009: confirm twice is refused (one invoice); reject only a submitted payment', async () => {
        const s = await shop()
        const o = await createOrder(s.admin, s.branch, s.table, { paymentMode: 'manual_upi', paymentStatus: 'verification_pending' })
        const first = await asUser(s.token).patch(`${O}/${o._id}/verify-payment`).send({ action: 'confirm' })
        expect(first.status).toBe(200)
        expect((await asUser(s.token).patch(`${O}/${o._id}/verify-payment`).send({ action: 'confirm' })).status).toBe(400)
        expect((await asUser(s.token).patch(`${O}/${o._id}/verify-payment`).send({ action: 'reject' })).status).toBe(400)
        expect((await Order.findById(o._id)).invoice.invoiceNumber).toBe(first.body.order.invoice.invoiceNumber)

        for (const paymentStatus of ['unpaid', 'rejected']) {
            const x = await createOrder(s.admin, s.branch, s.table, { paymentMode: 'manual_upi', paymentStatus })
            expect((await asUser(s.token).patch(`${O}/${x._id}/verify-payment`).send({ action: 'reject' })).status).toBe(400)
            // staff may still confirm a payment they received directly
            expect((await asUser(s.token).patch(`${O}/${x._id}/verify-payment`).send({ action: 'confirm' })).body.order.paymentStatus).toBe('paid')
        }
    })
})

describe('PATCH /admin/orders/:id/discount', () => {
    it('applies a percentage or flat discount and recalculates totals; 0 removes it', async () => {
        const s = await shop()
        const o = await createOrder(s.admin, s.branch, s.table)
        const pct = await asUser(s.token).patch(`${O}/${o._id}/discount`).send({ discountType: 'percentage', discountValue: 25 })
        expect(pct.body.order).toMatchObject({ discountAmount: 50, totalAmount: 150, manualDiscountType: 'percentage' })
        const flat = await asUser(s.token).patch(`${O}/${o._id}/discount`).send({ discountType: 'flat', discountValue: 500 })
        expect(flat.body.order).toMatchObject({ discountAmount: 200, totalAmount: 0 })
        const none = await asUser(s.token).patch(`${O}/${o._id}/discount`).send({ discountValue: 0 })
        expect(none.body.order).toMatchObject({ discountAmount: 0, totalAmount: 200, manualDiscountType: '' })
    })

    it('400 for negative / >100% / closed order; cashier allowed, waiter refused', async () => {
        const s = await shop()
        const o = await createOrder(s.admin, s.branch, s.table)
        expect((await asUser(s.token).patch(`${O}/${o._id}/discount`).send({ discountValue: -5 })).status).toBe(400)
        expect((await asUser(s.token).patch(`${O}/${o._id}/discount`).send({ discountType: 'percentage', discountValue: 101 })).status).toBe(400)
        const { token: cashier } = await createStaff(s.admin, s.branch, { role: 'cashier' })
        const { token: waiter } = await createStaff(s.admin, s.branch, { role: 'waiter' })
        expect((await asUser(cashier).patch(`${O}/${o._id}/discount`).send({ discountValue: 10 })).status).toBe(200)
        expect((await asUser(waiter).patch(`${O}/${o._id}/discount`).send({ discountValue: 10 })).status).toBe(403)
        const closed = await createOrder(s.admin, s.branch, s.table, { status: 'completed', sessionClosed: true })
        expect((await asUser(s.token).patch(`${O}/${closed._id}/discount`).send({ discountValue: 10 })).status).toBe(400)
    })

    it('other tenant → 404', async () => {
        const A = await shop()
        const B = await shop()
        const bo = await createOrder(B.admin, B.branch, B.table)
        expect((await asUser(A.token).patch(`${O}/${bo._id}/discount`).send({ discountValue: 10 })).status).toBe(404)
    })
})
