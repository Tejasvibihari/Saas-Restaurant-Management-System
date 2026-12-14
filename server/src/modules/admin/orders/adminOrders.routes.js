import express from 'express'
import {
    requireManagerOrOwner,
    requirePermission,
    requireSession,
} from '../../../middleware/requireAdmin.js'
import {
    applyDiscount,
    createManualOrder,
    getCustomers,
    getOrders,
    getPosContext,
    updateStatus,
    verifyPayment,
} from './adminOrders.controller.js'

const router = express.Router()

function requireManagerOrCashier(request, response, next) {
    if (request.userType === 'admin' || request.userType === 'branch_manager') {
        return next()
    }
    const perms = Array.isArray(request.permissions) ? request.permissions : []
    if (
        request.authUser?.role === 'cashier' ||
        perms.includes('*') ||
        perms.includes('billing.collect')
    ) {
        return next()
    }
    return response
        .status(403)
        .json({ message: 'Only managers or cashiers can apply manual discounts.' })
}

router.use(requireSession)

router.get(
    '/',
    requirePermission(
        'orders.view',
        'orders.create',
        'orders.update_status',
        'kitchen.kds',
    ),
    getOrders,
)
router.get(
    '/pos-context',
    requirePermission('orders.create', 'orders.view', 'orders.update_status', 'kitchen.kds'),
    getPosContext,
)
router.post('/manual', requirePermission('orders.create'), createManualOrder)
router.get('/customers', requireManagerOrOwner, getCustomers)
router.patch(
    '/:id/status',
    requirePermission('orders.update_status', 'kitchen.kds', 'billing.collect'),
    updateStatus,
)
router.patch(
    '/:id/verify-payment',
    // Confirming or rejecting a payment is for collectors only: owner, manager, billing.collect.
    requirePermission('billing.collect'),
    verifyPayment,
)
router.patch('/:id/discount', requireManagerOrCashier, applyDiscount)

export default router
