import express from 'express'
import { requireSuperAdmin } from '../../../middleware/requireSuperAdmin.js'
import { getQrAnalytics } from './superQrAnalytics.service.js'

const router = express.Router()

router.use(requireSuperAdmin)
router.get('/', async (request, response) => {
    response.json(await getQrAnalytics(request.query))
})

export default router
