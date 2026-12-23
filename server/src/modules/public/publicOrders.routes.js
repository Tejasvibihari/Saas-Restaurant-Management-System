import express from 'express'
import AdminSetting from '../../models/admin/adminSetting.model.js'
import Branch from '../../models/admin/branch.model.js'
import MenuItem from '../../models/admin/menuItem.model.js'
import Order from '../../models/admin/order.model.js'
import Table from '../../models/admin/table.model.js'
import SuperSetting from '../../models/superAdmin/superSetting.model.js'
import { computeOrderCharges } from '../../services/billing.service.js'
import { saveBase64Image } from '../../services/upload.service.js'
import { assertObjectId, HttpError } from '../../utils/http.js'
import {
    normalizeCode,
    recordCouponRedemption,
    validateAndComputeCoupon,
} from '../admin/coupons/adminCoupons.service.js'
import { emitOrderNotification } from '../admin/notifications/adminNotifications.service.js'
import { deductInventoryForOrder } from '../admin/inventory/adminInventory.service.js'

const router = express.Router()

function calculateDistanceMeters(lat1, lon1, lat2, lon2) {
    const toRad = (deg) => (deg * Math.PI) / 180
    const R = 6371000
    const dLat = toRad(lat2 - lat1)
    const dLon = toRad(lon2 - lon1)
    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

function applyOfferPrice(basePrice, discount) {
    const price = Number(basePrice) || 0
    if (!discount?.enabled || !(Number(discount.value) > 0)) return price
    const now = new Date()
    if (discount.startsAt && new Date(discount.startsAt) > now) return price
    if (discount.endsAt && new Date(discount.endsAt) < now) return price
    if (discount.type === 'percentage') {
        return Math.max(0, Math.round(price * (1 - Number(discount.value) / 100)))
    }
    return Math.max(0, Math.round(price - Number(discount.value)))
}

function serializeOrder(order) {
    return {
        id: String(order._id),
        orderNumber: order.orderNumber,
        branchId: String(order.branchId),
        tableId: String(order.tableId),
        orderType: order.orderType,
        tableNumber: order.tableNumber,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        customerNote: order.customerNote,
        items: order.items,
        subtotal: order.subtotal,
        taxRate: order.taxRate ?? 0,
        taxInclusive: Boolean(order.taxInclusive),
        taxAmount: order.taxAmount ?? 0,
        serviceChargePercent: order.serviceChargePercent ?? 0,
        serviceChargeAmount: order.serviceChargeAmount ?? 0,
        deliveryCharge: order.deliveryCharge ?? 0,
        totalAmount: order.totalAmount,
        invoice: order.invoice ?? null,
        status: order.status,
        sessionClosed: order.sessionClosed,
        paymentMode: order.paymentMode,
        paymentStatus: order.paymentStatus,
        paymentApp: order.paymentApp,
        paymentReference: order.paymentReference,
        paymentScreenshotUrl: order.paymentScreenshotUrl,
        createdAt: order.createdAt,
        updatedAt: order.updatedAt,
    }
}

async function resolveQrTableAndBranch(token, branchId = '') {
    if (!token || typeof token !== 'string') {
        throw new HttpError(403, 'A valid QR token is required.')
    }
    if (branchId) assertObjectId(branchId, 'branchId')

    const table = await Table.findOne({
        qrToken: token.trim(),
        ...(branchId ? { branchId } : {}),
    }).lean()
    if (!table) throw new HttpError(404, 'Invalid or expired QR code.')

    const branch = await Branch.findOne({
        _id: table.branchId,
        status: 'active',
    }).lean()
    if (!branch) throw new HttpError(404, 'Branch not found or inactive.')

    return { table, branch }
}

/** GET /api/v1/public/orders/active?token=...&sessionId=... */
router.get('/active', async (request, response) => {
    const token = String(request.query.token ?? '').trim()
    const sessionId = String(request.query.sessionId ?? '').trim()
    const branchId = String(request.query.branchId ?? '').trim()

    if (!sessionId) {
        return response.json({ order: null })
    }

    const { table, branch } = await resolveQrTableAndBranch(token, branchId)
    const order = await Order.findOne({
        branchId: branch._id,
        tableId: table._id,
        sessionId,
        sessionClosed: false,
        status: { $nin: ['completed', 'cancelled'] },
    }).lean()

    return response.json({ order: order ? serializeOrder(order) : null })
})

/**
 * POST /api/v1/public/orders
 * Creates a new order or appends items to an open device session order.
 * Re-validates all item prices, variants, and customizations from MenuItem in DB.
 */
router.post('/', async (request, response) => {
    const body = request.body ?? {}
    const { table, branch } = await resolveQrTableAndBranch(body.token, body.branchId)

    if (branch.orderSettings?.orderingEnabled === false) {
        throw new HttpError(403, 'Online ordering is currently paused for this branch.')
    }

    if (table.orderType === 'dine_in') {
        const geoLat = branch.geofence?.latitude
        const geoLng = branch.geofence?.longitude
        if (geoLat == null || geoLng == null) {
            throw new HttpError(
                403,
                'Restaurant geo-fence is not configured yet. Please contact staff.',
            )
        }
        const custLat = Number(body.latitude)
        const custLng = Number(body.longitude)
        if (
            body.latitude === undefined ||
            body.longitude === undefined ||
            Number.isNaN(custLat) ||
            Number.isNaN(custLng)
        ) {
            throw new HttpError(
                403,
                'Location permission is required to place a dine-in order at this table.',
            )
        }
        const radius = Number(branch.geofence?.radiusMeters) || 100
        const dist = calculateDistanceMeters(geoLat, geoLng, custLat, custLng)
        if (dist > radius) {
            throw new HttpError(
                403,
                `You appear to be ${Math.round(dist)}m away from ${branch.name}. Dine-in orders are only allowed within ${radius}m of the restaurant.`,
            )
        }
    }

    if (body.orderType === 'delivery' || table.orderType === 'delivery') {
        const superSetting = await SuperSetting.getSettings()
        if (!superSetting?.general?.deliveryEnabled) {
            throw new HttpError(
                403,
                'Delivery is currently disabled. Only Dine-In and Takeaway orders are available.',
            )
        }
    }

    const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : ''
    if (!sessionId || sessionId.length < 6) {
        throw new HttpError(400, 'Valid device sessionId is required.')
    }

    const rawItems = Array.isArray(body.items) ? body.items : []
    if (rawItems.length === 0) {
        throw new HttpError(400, 'Add at least one dish to place an order.')
    }

    const menuItemIds = rawItems.map((entry) => entry.menuItemId).filter(Boolean)
    for (const id of menuItemIds) assertObjectId(id, 'menuItemId')

    const dbItems = await MenuItem.find({
        _id: { $in: menuItemIds },
        adminId: branch.adminId,
        branchId: branch._id,
    }).lean()
    const itemMap = new Map(dbItems.map((it) => [String(it._id), it]))

    const normalizedItems = []
    for (const entry of rawItems) {
        const dbItem = itemMap.get(String(entry.menuItemId))
        if (!dbItem) {
            throw new HttpError(404, 'One or more selected dishes do not exist in this branch.')
        }
        if (dbItem.isAvailable === false) {
            throw new HttpError(400, `"${dbItem.name}" is currently out of stock.`)
        }

        const quantity = Math.min(99, Math.max(1, parseInt(entry.quantity, 10) || 1))
        let basePrice = dbItem.price ?? 0
        let variantName = ''

        if (Array.isArray(dbItem.variants) && dbItem.variants.length > 0) {
            const chosenVariant =
                dbItem.variants.find((v) => v.name === entry.variantName) ||
                dbItem.variants.find((v) => v.isDefault) ||
                dbItem.variants[0]
            if (chosenVariant.isAvailable === false) {
                throw new HttpError(
                    400,
                    `"${dbItem.name} (${chosenVariant.name})" is unavailable.`,
                )
            }
            basePrice = chosenVariant.price
            variantName = chosenVariant.name
        }

        const discountedBase = applyOfferPrice(basePrice, dbItem.discount)

        const selectedCustomizations = []
        let customizationExtra = 0
        const reqCustomizations = Array.isArray(entry.customizations)
            ? entry.customizations
            : []

        for (const group of dbItem.customizationGroups ?? []) {
            const match = reqCustomizations.find((c) => c.groupName === group.name)
            const chosenNames = Array.isArray(match?.optionNames)
                ? match.optionNames
                : []
            if (group.required && chosenNames.length === 0) {
                throw new HttpError(
                    400,
                    `Please select "${group.name}" for "${dbItem.name}".`,
                )
            }
            if (chosenNames.length > 0) {
                let groupExtra = 0
                const validNames = []
                for (const optName of chosenNames) {
                    const opt = (group.options ?? []).find((o) => o.name === optName)
                    if (opt && opt.isAvailable !== false) {
                        validNames.push(opt.name)
                        groupExtra += Number(opt.price) || 0
                    }
                }
                if (validNames.length > 0) {
                    customizationExtra += groupExtra
                    selectedCustomizations.push({
                        groupName: group.name,
                        optionNames: validNames,
                        extraPrice: groupExtra,
                    })
                }
            }
        }

        const unitPrice = discountedBase + customizationExtra
        normalizedItems.push({
            menuItemId: dbItem._id,
            name: dbItem.name,
            foodType: dbItem.foodType || 'veg',
            variantName,
            customizations: selectedCustomizations,
            unitPrice,
            quantity,
            lineTotal: unitPrice * quantity,
            notes: String(entry.notes ?? '').trim().slice(0, 200),
        })
    }

    let order = await Order.findOne({
        branchId: branch._id,
        tableId: table._id,
        sessionId,
        sessionClosed: false,
        status: { $nin: ['completed', 'cancelled'] },
    })

    const isUpdate = Boolean(order)
    const customerName = String(body.customerName ?? '').trim().slice(0, 80)
    const customerPhone = String(body.customerPhone ?? '').replace(/\D/g, '').slice(-15)

    if (!isUpdate) {
        if (!customerName) {
            throw new HttpError(400, 'Please enter your name.')
        }
        if (!customerPhone || customerPhone.length < 10) {
            throw new HttpError(400, 'Please enter a valid 10-digit mobile number.')
        }
    }

    const adminSetting = await AdminSetting.findOne({ adminId: branch.adminId })
        .select('operations billing.gstEnabled')
        .lean()

    if (order) {
        order.items.push(...normalizedItems)
        const subtotal = order.items.reduce((sum, it) => sum + it.lineTotal, 0)
        const activeCouponCode =
            typeof body.couponCode === 'string' && body.couponCode.trim()
                ? body.couponCode.trim()
                : order.couponCode
        let discountAmount = 0
        let appliedCoupon = null
        // BUG-010: the coupon already on this order was counted when it was first applied.
        const couponAlreadyOnOrder =
            Boolean(order.couponCode) && normalizeCode(order.couponCode) === normalizeCode(activeCouponCode)
        if (activeCouponCode) {
            try {
                const validated = await validateAndComputeCoupon({
                    adminId: branch.adminId,
                    branchId: branch._id,
                    code: activeCouponCode,
                    subtotal,
                    customerPhone: customerPhone || order.customerPhone,
                    alreadyRedeemedOrderId: couponAlreadyOnOrder ? order._id : null,
                })
                discountAmount = validated.discountAmount
                appliedCoupon = validated
                order.couponCode = validated.summary.code
            } catch (err) {
                if (typeof body.couponCode === 'string' && body.couponCode.trim()) {
                    throw err
                }
            }
        }
        const charges = computeOrderCharges(subtotal, order.orderType, adminSetting, discountAmount)
        Object.assign(order, charges)
        if (customerName) order.customerName = customerName
        if (customerPhone) order.customerPhone = customerPhone
        if (body.customerNote) {
            order.customerNote = String(body.customerNote).trim().slice(0, 300)
        }
        await order.save()
        if (
            appliedCoupon &&
            !couponAlreadyOnOrder &&
            typeof body.couponCode === 'string' &&
            body.couponCode.trim()
        ) {
            await recordCouponRedemption({
                couponId: appliedCoupon.coupon._id,
                orderId: order._id,
                orderNumber: order.orderNumber,
                customerName: order.customerName,
                customerPhone: order.customerPhone,
                discountAmount,
                orderTotal: order.totalAmount,
            })
        }
    } else {
        const orderNumber = `ORD-${Date.now().toString().slice(-5)}${Math.floor(10 + Math.random() * 90)}`
        const subtotal = normalizedItems.reduce((sum, it) => sum + it.lineTotal, 0)
        let discountAmount = 0
        let appliedCoupon = null
        if (typeof body.couponCode === 'string' && body.couponCode.trim()) {
            appliedCoupon = await validateAndComputeCoupon({
                adminId: branch.adminId,
                branchId: branch._id,
                code: body.couponCode,
                subtotal,
                customerPhone,
            })
            discountAmount = appliedCoupon.discountAmount
        }
        const charges = computeOrderCharges(subtotal, table.orderType, adminSetting, discountAmount)
        order = await Order.create({
            adminId: branch.adminId,
            branchId: branch._id,
            tableId: table._id,
            orderNumber,
            sessionId,
            orderType: table.orderType,
            tableNumber: table.tableNumber,
            customerName,
            customerPhone,
            customerNote: String(body.customerNote ?? '').trim().slice(0, 300),
            items: normalizedItems,
            couponCode: appliedCoupon ? appliedCoupon.summary.code : '',
            ...charges,
            status: 'placed',
            paymentMode: (() => {
                const enabledModes =
                    Array.isArray(branch.orderSettings?.paymentModes) &&
                    branch.orderSettings.paymentModes.length > 0
                        ? branch.orderSettings.paymentModes
                        : [branch.orderSettings?.paymentMode || 'pay_at_desk']
                return enabledModes.includes(body.paymentMode)
                    ? body.paymentMode
                    : enabledModes[0]
            })(),
            paymentStatus: 'unpaid',
        })
        if (appliedCoupon) {
            await recordCouponRedemption({
                couponId: appliedCoupon.coupon._id,
                orderId: order._id,
                orderNumber: order.orderNumber,
                customerName: order.customerName,
                customerPhone: order.customerPhone,
                discountAmount,
                orderTotal: order.totalAmount,
            })
        }
    }

    const tableLabel =
        table.orderType === 'takeaway' ? 'Takeaway' : `Table ${table.tableNumber}`
    await emitOrderNotification({
        adminId: branch.adminId,
        branch,
        orderId: order._id,
        eventType: isUpdate ? 'order_updated' : 'order_created',
        title: isUpdate
            ? `Items Added — ${order.orderNumber}`
            : `New Order ${order.orderNumber}`,
        message: `${tableLabel}: ${normalizedItems.reduce((s, i) => s + i.quantity, 0)} item(s) · ₹${order.totalAmount}`,
        orderData: {
            orderNumber: order.orderNumber,
            customerName: order.customerName,
            customerPhone: order.customerPhone,
            total: order.totalAmount,
        },
    })

    await deductInventoryForOrder(order, normalizedItems)

    response.status(isUpdate ? 200 : 201).json({
        order: serializeOrder(order),
        isUpdate,
    })
})

/** POST /api/v1/public/orders/:orderId/submit-payment */
router.post('/:orderId/submit-payment', async (request, response) => {
    assertObjectId(request.params.orderId, 'orderId')
    const body = request.body ?? {}
    const { branch } = await resolveQrTableAndBranch(body.token, body.branchId)
    const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : ''

    const order = await Order.findOne({
        _id: request.params.orderId,
        branchId: branch._id,
        sessionId,
        sessionClosed: false,
    })
    if (!order) throw new HttpError(404, 'Active order not found.')
    // BUG-009: a confirmed payment is never sent back to verification.
    if (order.paymentStatus === 'paid') {
        throw new HttpError(400, 'This order is already paid.')
    }

    let screenshotUrl = order.paymentScreenshotUrl || ''
    if (
        typeof body.screenshotDataUrl === 'string' &&
        body.screenshotDataUrl.startsWith('data:image/')
    ) {
        screenshotUrl = await saveBase64Image(body.screenshotDataUrl, {
            folder: `admin/${order.adminId}/payments`,
            prefix: 'payment',
        })
    }

    order.paymentApp = String(body.paymentApp ?? 'upi').trim().slice(0, 40)
    order.paymentReference = String(body.paymentReference ?? '').trim().slice(0, 120)
    order.paymentScreenshotUrl = screenshotUrl
    order.paymentStatus = 'verification_pending'
    await order.save()

    await emitOrderNotification({
        adminId: branch.adminId,
        branch,
        orderId: order._id,
        eventType: 'payment_submitted',
        title: `Payment Verification — ${order.orderNumber}`,
        message: `₹${order.totalAmount} paid via ${order.paymentApp.toUpperCase()}. Please verify screenshot.`,
    })

    response.json({ order: serializeOrder(order) })
})

/** POST /api/v1/public/orders/:orderId/cancel */
router.post('/:orderId/cancel', async (request, response) => {
    assertObjectId(request.params.orderId, 'orderId')
    const body = request.body ?? {}
    const { table, branch } = await resolveQrTableAndBranch(body.token, body.branchId)
    const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : ''

    const order = await Order.findOne({
        _id: request.params.orderId,
        branchId: branch._id,
        sessionId,
        sessionClosed: false,
    })
    if (!order) throw new HttpError(404, 'Active order not found.')
    if (order.status !== 'placed') {
        throw new HttpError(
            400,
            'Order is already being prepared and cannot be cancelled here.',
        )
    }
    if (['paid', 'verification_pending'].includes(order.paymentStatus)) {
        throw new HttpError(400, 'A payment has been made for this order. Please ask the staff to cancel it.')
    }

    order.status = 'cancelled'
    order.sessionClosed = true
    await order.save()

    await emitOrderNotification({
        adminId: branch.adminId,
        branch,
        orderId: order._id,
        eventType: 'order_cancelled',
        title: `Order ${order.orderNumber} Cancelled`,
        message: `Customer at ${table.orderType === 'takeaway' ? 'Takeaway' : `Table ${table.tableNumber}`} cancelled the order.`,
    })

    response.json({ order: serializeOrder(order) })
})

/** POST /api/v1/public/orders/validate-coupon */
router.post('/validate-coupon', async (request, response) => {
    const body = request.body ?? {}
    const qrToken = String(body.qrToken ?? '').trim()
    if (!qrToken) {
        throw new HttpError(400, 'Valid table qrToken is required.')
    }
    const table = await Table.findOne({ qrToken }).lean()
    if (!table) throw new HttpError(404, 'Table QR not found.')

    const branch = await Branch.findById(table.branchId).lean()
    if (!branch) throw new HttpError(404, 'Branch not found.')

    const result = await validateAndComputeCoupon({
        adminId: branch.adminId,
        branchId: branch._id,
        code: body.code,
        subtotal: body.subtotal,
        customerPhone: body.customerPhone,
    })

    response.json({
        coupon: result.summary,
        discountAmount: result.discountAmount,
    })
})

export default router
