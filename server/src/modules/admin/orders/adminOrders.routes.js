import express from 'express'
import {
    requireManagerOrOwner,
    requirePermission,
    requireSession,
} from '../../../middleware/requireAdmin.js'
import {
    getCustomers,
    getOrders,
    updateStatus,
    verifyPayment,
} from './adminOrders.controller.js'

const router = express.Router()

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
router.get('/customers', requireManagerOrOwner, getCustomers)
router.patch(
    '/:id/status',
    requirePermission('orders.update_status', 'kitchen.kds', 'billing.collect'),
    updateStatus,
)
router.patch(
    '/:id/verify-payment',
    requirePermission('billing.collect', 'orders.update_status'),
    verifyPayment,
)

export default router
