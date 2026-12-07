import express from 'express'
import { requireManagerOrOwner, requireSession } from '../../../middleware/requireAdmin.js'
import {
    getAdminSupportThread,
    markAdminSupportRead,
    sendAdminSupportMessage,
} from '../../support/support.service.js'

const router = express.Router()

router.use(requireSession, requireManagerOrOwner)

router.get('/', async (request, response) => {
    const result = await getAdminSupportThread(request.admin)
    response.json(result)
})

router.post('/messages', async (request, response) => {
    const senderName = request.authUser?.name || request.admin?.name || 'Admin'
    const result = await sendAdminSupportMessage(request.admin, {
        text: request.body?.text,
        senderName,
    })
    response.status(201).json(result)
})

router.patch('/read', async (request, response) => {
    const result = await markAdminSupportRead(request.admin)
    response.json(result)
})

export default router
