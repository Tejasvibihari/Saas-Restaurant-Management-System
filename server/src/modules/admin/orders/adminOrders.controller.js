import * as orderService from './adminOrders.service.js'

function getActorBranchId(request) {
    return request.userType !== 'admin' ? request.branchId : null
}

/** Owner, branch manager, or staff holding billing.collect: the only people who may mark a bill paid. */
function canCollectPayment(request) {
    if (request.userType === 'admin' || request.userType === 'branch_manager') return true
    const perms = Array.isArray(request.permissions) ? request.permissions : []
    return perms.includes('*') || perms.includes('billing.collect')
}

function getActorName(request) {
    return request.authUser?.name || request.admin?.restaurantName || 'Staff'
}

export async function getOrders(request, response) {
    const orders = await orderService.listOrders(
        request.admin._id,
        request.query.branchId,
        request.query,
        getActorBranchId(request),
    )
    response.json({ orders })
}

export async function getCustomers(request, response) {
    const customers = await orderService.listBranchCustomers(
        request.admin._id,
        request.query.branchId,
        request.query,
        getActorBranchId(request),
    )
    response.json({ customers })
}

export async function updateStatus(request, response) {
    const order = await orderService.updateOrderStatus(
        request.admin._id,
        request.params.id,
        request.body ?? {},
        getActorBranchId(request),
        getActorName(request),
        {
            canCollectPayment: canCollectPayment(request),
            canStepBack: request.userType === 'admin' || request.userType === 'branch_manager',
        },
    )
    response.json({ order })
}

export async function verifyPayment(request, response) {
    const order = await orderService.verifyOrderPayment(
        request.admin._id,
        request.params.id,
        request.body?.action,
        getActorBranchId(request),
        getActorName(request),
    )
    response.json({ order })
}

export async function getPosContext(request, response) {
    const context = await orderService.getPosContext(
        request.admin._id,
        request.query.branchId,
        getActorBranchId(request),
        { view: request.query.view },
    )
    response.json(context)
}

function canApplyDiscount(request) {
    if (request.userType === 'admin' || request.userType === 'branch_manager') return true
    if (request.authUser?.role === 'cashier') return true
    const perms = Array.isArray(request.permissions) ? request.permissions : []
    return perms.includes('*') || perms.includes('billing.collect')
}

export async function createManualOrder(request, response) {
    const order = await orderService.createManualOrder(
        request.admin._id,
        request.body ?? {},
        getActorBranchId(request),
        getActorName(request),
        canApplyDiscount(request),
    )
    response.status(201).json({ order })
}

export async function applyDiscount(request, response) {
    const order = await orderService.applyManualDiscount(
        request.admin._id,
        request.params.id,
        request.body ?? {},
        getActorBranchId(request),
        getActorName(request),
    )
    response.json({ order })
}
