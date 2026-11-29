import express from 'express'
import superAuthRoutes from '../modules/superAdmin/auth/superAuth.routes.js'

const router = express.Router()

router.use('/super-admin/auth', superAuthRoutes)

router.get('/health', (request, response) => {
    response.json({ status: 'ok' })
})

export default router