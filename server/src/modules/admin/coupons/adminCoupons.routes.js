import express from 'express'
import { requireManagerOrOwner, requireSession } from '../../../middleware/requireAdmin.js'
import {
    createCoupon,
    deleteCoupon,
    getCoupons,
    updateCoupon,
} from './adminCoupons.controller.js'

const router = express.Router()

router.use(requireSession, requireManagerOrOwner)

router.get('/', getCoupons)
router.post('/', createCoupon)
router.patch('/:id', updateCoupon)
router.delete('/:id', deleteCoupon)

export default router
