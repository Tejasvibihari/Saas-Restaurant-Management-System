import express from 'express'
import superAuthRoutes from '../modules/superAdmin/auth/superAuth.routes.js'
import superSettingsRoutes from '../modules/superAdmin/settings/superSettings.routes.js'

const router = express.Router()

router.use('/super-admin/auth', superAuthRoutes)
router.use('/super-admin/settings', superSettingsRoutes)

router.get('/health', (request, response) => {
    response.json({ status: 'ok' })
})

export default router