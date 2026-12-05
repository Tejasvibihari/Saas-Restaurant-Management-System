import express from 'express'
import { requireSession } from '../../../middleware/requireAdmin.js'
import { getAdminDashboard } from './adminDashboard.service.js'

const router = express.Router()

router.use(requireSession)

router.get('/', async (request, response) => {
    const dashboard = await getAdminDashboard(request)
    response.json(dashboard)
})

export default router
