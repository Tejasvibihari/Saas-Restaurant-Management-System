import Admin from '../models/admin/admin.model.js'
import AdminSetting from '../models/admin/adminSetting.model.js'

function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100
}

export function computeOrderCharges(subtotal, orderType, adminSetting, discountAmount = 0) {
    const ops = adminSetting?.operations ?? {}
    // A plain (non-GST) bill charges no tax. The billing section is only
    // present when the caller selected it; without it, keep the tax.
    const gstEnabled = adminSetting?.billing?.gstEnabled !== false
    const sub = round2(subtotal)
    const discount = Math.min(sub, Math.max(0, round2(discountAmount)))
    const discountedSub = Math.max(0, round2(sub - discount))
    const taxRate = gstEnabled ? Math.max(0, Number(ops.defaultTaxRate) || 0) : 0
    const taxInclusive = gstEnabled && Boolean(ops.taxInclusivePricing)
    const serviceChargePercent = Math.max(0, Number(ops.serviceChargePercent) || 0)

    const serviceChargeAmount = round2(discountedSub * (serviceChargePercent / 100))

    let taxAmount = 0
    if (taxRate > 0) {
        taxAmount = taxInclusive
            ? round2(discountedSub - discountedSub / (1 + taxRate / 100))
            : round2(discountedSub * (taxRate / 100))
    }

    let deliveryCharge = 0
    const configuredDelivery = Math.max(0, Number(ops.deliveryCharge) || 0)
    if (orderType === 'delivery' && configuredDelivery > 0) {
        const threshold = Math.max(0, Number(ops.freeDeliveryThreshold) || 0)
        if (threshold === 0 || sub < threshold) {
            deliveryCharge = round2(configuredDelivery)
        }
    }

    const totalAmount = round2(
        discountedSub + (taxInclusive ? 0 : taxAmount) + serviceChargeAmount + deliveryCharge,
    )

    return {
        subtotal: sub,
        discountAmount: discount,
        taxRate,
        taxInclusive,
        taxAmount,
        serviceChargePercent,
        serviceChargeAmount,
        deliveryCharge,
        totalAmount,
    }
}

export async function generateInvoiceForOrder(order, adminId, branch) {
    if (order.invoice?.invoiceNumber) return order.invoice

    const [admin, adminSetting] = await Promise.all([
        Admin.findById(adminId).select('restaurant.name restaurantName').lean(),
        AdminSetting.findOne({ adminId }).select('billing').lean(),
    ])

    const prefix = String(adminSetting?.billing?.invoicePrefix || 'INV').trim() || 'INV'
    const suffix = String(order.orderNumber || '').replace(/^ORD-/, '') || String(order._id).slice(-6).toUpperCase()
    const displayRestaurantName =
        branch?.restaurantName?.trim() ||
        admin?.restaurant?.name ||
        admin?.restaurantName ||
        branch?.name ||
        'Restaurant'

    order.invoice = {
        invoiceNumber: `${prefix}-${suffix}`,
        issuedAt: order.paidAt || new Date(),
        businessTaxId: String(adminSetting?.billing?.businessTaxId || '').trim(),
        receiptFooter:
            String(adminSetting?.billing?.receiptFooter || '').trim() ||
            'Thank you for dining with us!',
        restaurantName: displayRestaurantName,
        branchName: branch?.name || '',
        branchAddress: branch?.address?.fullAddress || branch?.address?.city || '',
        branchPhone: branch?.contactNumber || '',
        gstEnabled: adminSetting?.billing?.gstEnabled !== false,
        fssaiNumber: String(adminSetting?.billing?.fssaiNumber || '').trim(),
        invoiceTitle: String(adminSetting?.billing?.invoiceTitle || '').trim(),
        customFields: (Array.isArray(adminSetting?.billing?.customFields)
            ? adminSetting.billing.customFields
            : []
        )
            .filter((f) => f?.label?.trim() && f?.value?.trim())
            .map((f) => ({ label: f.label.trim(), value: f.value.trim() })),
    }

    return order.invoice
}
