import express from 'express'
import { requireAdmin } from '../../../middleware/requireAdmin.js'
import {
    complete,
    createRazorpayOrder,
    getPlans,
    getState,
    saveBranch,
    saveManager,
    saveMenu,
    saveRestaurant,
    saveTheme,
    verifyRazorpayPayment,
} from './adminOnboarding.controller.js'

const router = express.Router()

router.use(requireAdmin)
router.get('/', getState)
router.get('/plans', getPlans)
router.patch('/restaurant', saveRestaurant)
router.patch('/branch', saveBranch)
router.patch('/manager', saveManager)
router.patch('/menu', saveMenu)
router.patch('/theme', saveTheme)
router.post('/razorpay/order', createRazorpayOrder)
router.post('/razorpay/verify', verifyRazorpayPayment)
router.post('/complete', complete)

export default router
