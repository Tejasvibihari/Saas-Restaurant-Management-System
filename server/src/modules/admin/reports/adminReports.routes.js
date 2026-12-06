import express from 'express'
import {
    requireManagerOrOwner,
    requireSession,
} from '../../../middleware/requireAdmin.js'
import { getAdminReports } from './adminReports.service.js'

const router = express.Router()

router.use(requireSession, requireManagerOrOwner)

router.get('/', async (request, response) => {
    const report = await getAdminReports(request)
    response.json(report)
})

export default router
