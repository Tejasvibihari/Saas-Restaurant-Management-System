import express from 'express'
import { requireSuperAdmin } from '../../../middleware/requireSuperAdmin.js'
import { getDashboardOverview } from './superDashboard.service.js'

const router = express.Router()

router.use(requireSuperAdmin)
router.get('/', async (request, response) => {
    const overview = await getDashboardOverview(request.query)
    response.json(overview)
})

export default router
