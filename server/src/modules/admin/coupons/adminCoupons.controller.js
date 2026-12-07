import * as couponService from './adminCoupons.service.js'

function getActorBranchId(request) {
    return request.userType !== 'admin' ? request.branchId : null
}

export async function getCoupons(request, response) {
    const data = await couponService.listCoupons(
        request.admin._id,
        request.query.branchId,
        getActorBranchId(request),
    )
    response.json(data)
}

export async function createCoupon(request, response) {
    const coupon = await couponService.createCoupon(
        request.admin._id,
        request.body ?? {},
        getActorBranchId(request),
    )
    response.status(201).json({ coupon })
}

export async function updateCoupon(request, response) {
    const coupon = await couponService.updateCoupon(
        request.admin._id,
        request.params.id,
        request.body ?? {},
        getActorBranchId(request),
    )
    response.json({ coupon })
}

export async function deleteCoupon(request, response) {
    await couponService.deleteCoupon(
        request.admin._id,
        request.params.id,
        getActorBranchId(request),
    )
    response.json({ message: 'Coupon deleted.' })
}
