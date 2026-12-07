import * as orderService from './adminOrders.service.js'

function getActorBranchId(request) {
    return request.userType !== 'admin' ? request.branchId : null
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
    )
    response.json(context)
}

export async function createManualOrder(request, response) {
    const order = await orderService.createManualOrder(
        request.admin._id,
        request.body ?? {},
        getActorBranchId(request),
        getActorName(request),
    )
    response.status(201).json({ order })
}
