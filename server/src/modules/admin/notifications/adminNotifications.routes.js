import express from 'express'
import { requireSession } from '../../../middleware/requireAdmin.js'
import {
    getNotifications,
    markAllRead,
    markRead,
    registerPushToken,
    unregisterPushToken,
} from './adminNotifications.controller.js'

const router = express.Router()

router.use(requireSession)

router.get('/', getNotifications)
router.patch('/read-all', markAllRead)
router.patch('/:id/read', markRead)
router.post('/push-token', registerPushToken)
router.delete('/push-token', unregisterPushToken)

export default router
