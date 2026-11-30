import express from 'express'
import { requireSuperAdmin } from '../../../middleware/requireSuperAdmin.js'
import {
    createPlan,
    getPlan,
    getPlans,
    updatePlan,
} from './superPlans.controller.js'

const router = express.Router()

router.use(requireSuperAdmin)
router.get('/', getPlans)
router.post('/', createPlan)
router.get('/:id', getPlan)
router.patch('/:id', updatePlan)

export default router
