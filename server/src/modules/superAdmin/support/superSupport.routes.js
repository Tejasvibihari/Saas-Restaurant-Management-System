import express from 'express'
import { requireSuperAdmin } from '../../../middleware/requireSuperAdmin.js'
import {
    getSuperSupportThread,
    getSupportContactInfo,
    listSuperNotifications,
    listSuperSupportThreads,
    markAllSuperNotificationsRead,
    markSuperNotificationRead,
    sendSuperSupportMessage,
    updateSuperSupportThreadStatus,
} from '../../support/support.service.js'

const router = express.Router()

router.use(requireSuperAdmin)

router.get('/contact', async (_request, response) => {
    const contact = await getSupportContactInfo()
    response.json({ contact })
})

router.get('/notifications', async (_request, response) => {
    const result = await listSuperNotifications()
    response.json(result)
})

router.patch('/notifications/read-all', async (_request, response) => {
    const result = await markAllSuperNotificationsRead()
    response.json(result)
})

router.patch('/notifications/:id/read', async (request, response) => {
    const result = await markSuperNotificationRead(request.params.id)
    response.json(result)
})

router.get('/threads', async (request, response) => {
    const result = await listSuperSupportThreads({
        search: request.query?.search,
        status: request.query?.status,
    })
    response.json(result)
})

router.get('/threads/:id', async (request, response) => {
    const thread = await getSuperSupportThread(request.params.id)
    response.json({ thread })
})

router.post('/threads/:id/messages', async (request, response) => {
    const thread = await sendSuperSupportMessage(
        request.superAdmin,
        request.params.id,
        request.body ?? {},
    )
    response.status(201).json({ thread })
})

router.patch('/threads/:id/status', async (request, response) => {
    const thread = await updateSuperSupportThreadStatus(
        request.params.id,
        request.body?.status,
    )
    response.json({ thread })
})

export default router
