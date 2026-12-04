import express from 'express'
import { requireSession } from '../../../middleware/requireAdmin.js'
import {
    getCustomers,
    getOrders,
    updateStatus,
    verifyPayment,
} from './adminOrders.controller.js'

const router = express.Router()

router.use(requireSession)

router.get('/', getOrders)
router.get('/customers', getCustomers)
router.patch('/:id/status', updateStatus)
router.patch('/:id/verify-payment', verifyPayment)

export default router
