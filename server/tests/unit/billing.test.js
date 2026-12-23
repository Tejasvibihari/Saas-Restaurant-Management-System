import { describe, expect, it } from 'vitest'
import AdminSetting from '../../src/models/admin/adminSetting.model.js'
import { computeOrderCharges, generateInvoiceForOrder } from '../../src/services/billing.service.js'
import { createRestaurant } from '../helpers/factories.js'

const ops = (operations) => ({ operations })

describe('computeOrderCharges', () => {
    it('no settings: total = subtotal', () => {
        expect(computeOrderCharges(250, 'dine_in', null)).toEqual({
            subtotal: 250,
            discountAmount: 0,
            taxRate: 0,
            taxInclusive: false,
            taxAmount: 0,
            serviceChargePercent: 0,
            serviceChargeAmount: 0,
            deliveryCharge: 0,
            totalAmount: 250,
        })
    })

    it('plain (non-GST) bill charges no tax even when a rate is set', () => {
        const r = computeOrderCharges(1000, 'dine_in', { operations: { defaultTaxRate: 5, taxInclusivePricing: true }, billing: { gstEnabled: false } })
        expect(r.taxRate).toBe(0)
        expect(r.taxInclusive).toBe(false)
        expect(r.taxAmount).toBe(0)
        expect(r.totalAmount).toBe(1000)
    })

    it('exclusive tax is added on top', () => {
        const r = computeOrderCharges(1000, 'dine_in', ops({ defaultTaxRate: 5 }))
        expect(r.taxAmount).toBe(50)
        expect(r.totalAmount).toBe(1050)
    })

    it('inclusive tax is extracted from the price and not added again', () => {
        const r = computeOrderCharges(1050, 'dine_in', ops({ defaultTaxRate: 5, taxInclusivePricing: true }))
        expect(r.taxAmount).toBe(50)
        expect(r.totalAmount).toBe(1050)
    })

    it('service charge and tax are both computed on the discounted subtotal', () => {
        const r = computeOrderCharges(1000, 'dine_in', ops({ defaultTaxRate: 10, serviceChargePercent: 5 }), 200)
        expect(r.discountAmount).toBe(200)
        expect(r.serviceChargeAmount).toBe(40)
        expect(r.taxAmount).toBe(80)
        expect(r.totalAmount).toBe(920)
    })

    it('discount is capped at the subtotal and never negative', () => {
        expect(computeOrderCharges(100, 'dine_in', null, 500)).toMatchObject({ discountAmount: 100, totalAmount: 0 })
        expect(computeOrderCharges(100, 'dine_in', null, -50)).toMatchObject({ discountAmount: 0, totalAmount: 100 })
    })

    it('delivery charge only for delivery orders, waived at/above the free threshold', () => {
        const s = ops({ deliveryCharge: 40, freeDeliveryThreshold: 500 })
        expect(computeOrderCharges(300, 'delivery', s).deliveryCharge).toBe(40)
        expect(computeOrderCharges(500, 'delivery', s).deliveryCharge).toBe(0)
        expect(computeOrderCharges(300, 'takeaway', s).deliveryCharge).toBe(0)
        expect(computeOrderCharges(300, 'delivery', ops({ deliveryCharge: 40 })).deliveryCharge).toBe(40)
    })

    it('rounds to 2 decimals and ignores negative or non-numeric rates', () => {
        const r = computeOrderCharges(99.999, 'dine_in', ops({ defaultTaxRate: 'abc', serviceChargePercent: -5 }))
        expect(r).toMatchObject({ subtotal: 100, taxRate: 0, serviceChargePercent: 0, totalAmount: 100 })
        const t = computeOrderCharges(33.33, 'dine_in', ops({ defaultTaxRate: 18 }))
        expect(t.taxAmount).toBe(6)
        expect(t.totalAmount).toBe(39.33)
    })

    it('non-numeric subtotal is treated as 0', () => {
        expect(computeOrderCharges('x', 'dine_in', null).totalAmount).toBe(0)
    })
})

describe('generateInvoiceForOrder', () => {
    it('builds an invoice from settings, branch and order number', async () => {
        const { admin, branch } = await createRestaurant({ restaurantName: 'Spice Hub' })
        await AdminSetting.create({ adminId: admin._id, billing: { invoicePrefix: 'SH', businessTaxId: 'GST123', receiptFooter: 'Come again' } })
        branch.address = { fullAddress: '1 MG Road' }
        const order = { orderNumber: 'ORD-00042', paidAt: new Date('2026-01-01') }
        const inv = await generateInvoiceForOrder(order, admin._id, branch)
        expect(inv).toMatchObject({
            invoiceNumber: 'SH-00042',
            businessTaxId: 'GST123',
            receiptFooter: 'Come again',
            branchName: branch.name,
            branchAddress: '1 MG Road',
            branchPhone: branch.contactNumber,
        })
        expect(inv.restaurantName).toBeTruthy()
        expect(order.invoice).toBe(inv)
    })

    it('defaults: INV prefix, default footer, id suffix, falls back to the owner restaurant name', async () => {
        const { admin } = await createRestaurant({ restaurantName: 'Fallback Name' })
        const order = { _id: 'aaaaaaaaaaaaaaaaaabcdef1' }
        const inv = await generateInvoiceForOrder(order, admin._id, null)
        expect(inv.invoiceNumber).toBe('INV-BCDEF1')
        expect(inv.receiptFooter).toBe('Thank you for dining with us!')
        expect(inv.restaurantName).toBe('Fallback Name')
    })

    it('is idempotent: an existing invoice is returned unchanged', async () => {
        const existing = { invoiceNumber: 'X-1' }
        expect(await generateInvoiceForOrder({ invoice: existing }, null, null)).toBe(existing)
    })
})
