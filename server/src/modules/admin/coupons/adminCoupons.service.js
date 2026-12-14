import Branch from '../../../models/admin/branch.model.js'
import Coupon from '../../../models/admin/coupon.model.js'
import Order from '../../../models/admin/order.model.js'
import { assertObjectId, HttpError } from '../../../utils/http.js'

function parseNullableNumber(val, { min = 0, integer = false } = {}) {
    if (val === undefined || val === null || val === '') return null
    const n = integer ? parseInt(val, 10) : Number(val)
    if (!Number.isFinite(n) || n < min) return null
    return n
}

function parseNullableDate(val) {
    if (val === undefined || val === null || val === '') return null
    const d = new Date(val)
    return Number.isNaN(d.getTime()) ? null : d
}

export function normalizeCode(raw) {
    return String(raw ?? '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '')
        .slice(0, 30)
}

export async function listCoupons(adminId, branchId, actorBranchId = null) {
    const targetBranchId = actorBranchId || branchId
    const filter = { adminId }
    if (targetBranchId) {
        assertObjectId(targetBranchId, 'branchId')
        filter.$or = [{ branchId: null }, { branchId: targetBranchId }]
    }

    const [coupons, branches] = await Promise.all([
        Coupon.find(filter).sort({ createdAt: -1 }).lean(),
        Branch.find({ adminId, ...(actorBranchId ? { _id: actorBranchId } : {}) })
            .select('name isMainBranch')
            .sort({ isMainBranch: -1, createdAt: 1 })
            .lean(),
    ])

    const branchMap = new Map(branches.map((b) => [String(b._id), b.name]))

    return {
        branches: branches.map((b) => ({
            id: String(b._id),
            name: b.name,
            isMainBranch: Boolean(b.isMainBranch),
        })),
        coupons: coupons.map((c) => ({
            id: String(c._id),
            branchId: c.branchId ? String(c.branchId) : null,
            branchName: c.branchId ? branchMap.get(String(c.branchId)) || 'Branch' : 'All Branches',
            code: c.code,
            title: c.title || '',
            description: c.description || '',
            discountType: c.discountType,
            discountValue: c.discountValue,
            maxDiscount: c.maxDiscount ?? null,
            minOrderAmount: c.minOrderAmount ?? 0,
            validFrom: c.validFrom ?? null,
            validUntil: c.validUntil ?? null,
            usageLimit: c.usageLimit ?? null,
            perUserLimit: c.perUserLimit ?? null,
            usedCount: c.usedCount ?? 0,
            totalDiscountGiven: c.totalDiscountGiven ?? 0,
            isActive: c.isActive !== false,
            recentRedemptions: c.recentRedemptions ?? [],
            createdAt: c.createdAt,
            updatedAt: c.updatedAt,
        })),
    }
}

export async function createCoupon(adminId, body = {}, actorBranchId = null) {
    const code = normalizeCode(body.code)
    if (!code || code.length < 3) {
        throw new HttpError(400, 'Coupon code must be at least 3 characters (letters, numbers, -, _).')
    }

    const discountType = body.discountType === 'flat' ? 'flat' : 'percentage'
    const discountValue = Number(body.discountValue)
    if (!Number.isFinite(discountValue) || discountValue <= 0) {
        throw new HttpError(400, 'Discount value must be greater than 0.')
    }
    if (discountType === 'percentage' && discountValue > 100) {
        throw new HttpError(400, 'Percentage discount cannot exceed 100%.')
    }

    let branchId = actorBranchId || (body.branchId ? String(body.branchId) : null)
    if (branchId) {
        assertObjectId(branchId, 'branchId')
        const branch = await Branch.findOne({ _id: branchId, adminId }).lean()
        if (!branch) throw new HttpError(404, 'Branch not found.')
    } else {
        branchId = null
    }

    const existing = await Coupon.findOne({ adminId, code }).lean()
    if (existing) {
        throw new HttpError(409, `Coupon code "${code}" already exists.`)
    }

    const validFrom = parseNullableDate(body.validFrom)
    const validUntil = parseNullableDate(body.validUntil)
    if (validFrom && validUntil && validUntil <= validFrom) {
        throw new HttpError(400, 'Valid until date must be after valid from date.')
    }

    const coupon = await Coupon.create({
        adminId,
        branchId,
        code,
        title: String(body.title ?? '').trim().slice(0, 100),
        description: String(body.description ?? '').trim().slice(0, 240),
        discountType,
        discountValue,
        maxDiscount:
            discountType === 'percentage'
                ? parseNullableNumber(body.maxDiscount, { min: 1 })
                : null,
        minOrderAmount: Math.max(0, Number(body.minOrderAmount) || 0),
        validFrom,
        validUntil,
        usageLimit: parseNullableNumber(body.usageLimit, { min: 1, integer: true }),
        perUserLimit: parseNullableNumber(body.perUserLimit, { min: 1, integer: true }),
        isActive: body.isActive !== false,
    })

    return coupon.toClient()
}

export async function updateCoupon(adminId, couponId, body = {}, actorBranchId = null) {
    assertObjectId(couponId, 'couponId')
    const coupon = await Coupon.findOne({ _id: couponId, adminId })
    if (!coupon) throw new HttpError(404, 'Coupon not found.')

    // BUG-013: a restaurant-wide coupon (branchId null) belongs to the owner, not to a branch manager.
    if (actorBranchId && String(coupon.branchId ?? '') !== String(actorBranchId)) {
        throw new HttpError(403, 'You can only modify coupons for your assigned branch.')
    }

    if (body.code !== undefined) {
        const nextCode = normalizeCode(body.code)
        if (!nextCode || nextCode.length < 3) {
            throw new HttpError(400, 'Coupon code must be at least 3 characters.')
        }
        const dup = await Coupon.findOne({
            adminId,
            code: nextCode,
            _id: { $ne: coupon._id },
        }).lean()
        if (dup) throw new HttpError(409, `Coupon code "${nextCode}" already exists.`)
        coupon.code = nextCode
    }

    if (body.title !== undefined) coupon.title = String(body.title ?? '').trim().slice(0, 100)
    if (body.description !== undefined) {
        coupon.description = String(body.description ?? '').trim().slice(0, 240)
    }
    if (body.discountType !== undefined) {
        coupon.discountType = body.discountType === 'flat' ? 'flat' : 'percentage'
    }
    if (body.discountValue !== undefined) {
        const val = Number(body.discountValue)
        if (!Number.isFinite(val) || val <= 0) {
            throw new HttpError(400, 'Discount value must be greater than 0.')
        }
        if (coupon.discountType === 'percentage' && val > 100) {
            throw new HttpError(400, 'Percentage discount cannot exceed 100%.')
        }
        coupon.discountValue = val
    }
    if (body.maxDiscount !== undefined) {
        coupon.maxDiscount =
            coupon.discountType === 'percentage'
                ? parseNullableNumber(body.maxDiscount, { min: 1 })
                : null
    }
    if (body.minOrderAmount !== undefined) {
        coupon.minOrderAmount = Math.max(0, Number(body.minOrderAmount) || 0)
    }
    if (body.validFrom !== undefined) coupon.validFrom = parseNullableDate(body.validFrom)
    if (body.validUntil !== undefined) coupon.validUntil = parseNullableDate(body.validUntil)
    if (coupon.validFrom && coupon.validUntil && coupon.validUntil <= coupon.validFrom) {
        throw new HttpError(400, 'Valid until date must be after valid from date.')
    }
    if (body.usageLimit !== undefined) {
        coupon.usageLimit = parseNullableNumber(body.usageLimit, { min: 1, integer: true })
    }
    if (body.perUserLimit !== undefined) {
        coupon.perUserLimit = parseNullableNumber(body.perUserLimit, { min: 1, integer: true })
    }
    if (body.isActive !== undefined) coupon.isActive = Boolean(body.isActive)
    if (body.branchId !== undefined && !actorBranchId) {
        if (body.branchId) {
            assertObjectId(String(body.branchId), 'branchId')
            // BUG-013: the branch must belong to this restaurant.
            if (!(await Branch.exists({ _id: body.branchId, adminId }))) {
                throw new HttpError(404, 'Branch not found.')
            }
            coupon.branchId = body.branchId
        } else {
            coupon.branchId = null
        }
    }

    await coupon.save()
    return coupon.toClient()
}

export async function deleteCoupon(adminId, couponId, actorBranchId = null) {
    assertObjectId(couponId, 'couponId')
    const coupon = await Coupon.findOne({ _id: couponId, adminId })
    if (!coupon) throw new HttpError(404, 'Coupon not found.')

    // BUG-013: a restaurant-wide coupon (branchId null) belongs to the owner, not to a branch manager.
    if (actorBranchId && String(coupon.branchId ?? '') !== String(actorBranchId)) {
        throw new HttpError(403, 'You can only delete coupons for your assigned branch.')
    }

    await Coupon.deleteOne({ _id: coupon._id })
}

export async function validateAndComputeCoupon({
    adminId,
    branchId,
    code,
    subtotal,
    customerPhone = '',
    // BUG-010: set when re-pricing an order that already used this coupon. That use is already counted,
    // so it must not count against the usage limit or the per-customer limit a second time.
    alreadyRedeemedOrderId = null,
}) {
    const cleanCode = normalizeCode(code)
    if (!cleanCode) {
        throw new HttpError(400, 'Enter a coupon code.')
    }

    const coupon = await Coupon.findOne({
        adminId,
        code: cleanCode,
        $or: [{ branchId: null }, { branchId }],
    })

    if (!coupon || !coupon.isActive) {
        throw new HttpError(404, `Coupon "${cleanCode}" is invalid or inactive.`)
    }

    const now = new Date()
    if (coupon.validFrom && now < new Date(coupon.validFrom)) {
        throw new HttpError(400, `Coupon "${cleanCode}" is not active yet.`)
    }
    if (coupon.validUntil && now > new Date(coupon.validUntil)) {
        throw new HttpError(400, `Coupon "${cleanCode}" has expired.`)
    }

    const sub = Math.max(0, Number(subtotal) || 0)
    if (coupon.minOrderAmount > 0 && sub < coupon.minOrderAmount) {
        throw new HttpError(
            400,
            `Minimum order amount of ₹${coupon.minOrderAmount} is required for "${cleanCode}".`,
        )
    }

    if (!alreadyRedeemedOrderId && coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
        throw new HttpError(400, `Coupon "${cleanCode}" has reached its usage limit.`)
    }

    const cleanPhone = String(customerPhone ?? '').replace(/\D/g, '').slice(-15)
    if (coupon.perUserLimit && cleanPhone) {
        const userUsed = await Order.countDocuments({
            adminId,
            couponCode: cleanCode,
            customerPhone: cleanPhone,
            status: { $ne: 'cancelled' },
            ...(alreadyRedeemedOrderId ? { _id: { $ne: alreadyRedeemedOrderId } } : {}),
        })
        if (userUsed >= coupon.perUserLimit) {
            throw new HttpError(
                400,
                `You have already used "${cleanCode}" the maximum ${coupon.perUserLimit} time(s).`,
            )
        }
    }

    let discountAmount = 0
    if (coupon.discountType === 'percentage') {
        discountAmount = Math.round((sub * coupon.discountValue) / 100)
        if (coupon.maxDiscount && discountAmount > coupon.maxDiscount) {
            discountAmount = coupon.maxDiscount
        }
    } else {
        discountAmount = coupon.discountValue
    }

    discountAmount = Math.min(sub, Math.max(0, Math.round(discountAmount * 100) / 100))

    return {
        coupon,
        discountAmount,
        summary: {
            code: coupon.code,
            title: coupon.title || coupon.code,
            discountType: coupon.discountType,
            discountValue: coupon.discountValue,
            maxDiscount: coupon.maxDiscount,
            minOrderAmount: coupon.minOrderAmount,
        },
    }
}

export async function recordCouponRedemption({
    couponId,
    orderId,
    orderNumber,
    customerName = '',
    customerPhone = '',
    discountAmount = 0,
    orderTotal = 0,
}) {
    if (!couponId) return
    await Coupon.updateOne(
        { _id: couponId },
        {
            $inc: {
                usedCount: 1,
                totalDiscountGiven: Math.max(0, Number(discountAmount) || 0),
            },
            $push: {
                recentRedemptions: {
                    $each: [
                        {
                            orderId,
                            orderNumber,
                            customerName,
                            customerPhone,
                            discountAmount,
                            orderTotal,
                            usedAt: new Date(),
                        },
                    ],
                    $position: 0,
                    $slice: 50,
                },
            },
        },
    )
}
