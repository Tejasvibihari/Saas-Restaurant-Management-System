import express from 'express'
import { requireSession } from '../../../middleware/requireAdmin.js'
import {
    getNotifications,
    markAllRead,
    markRead,
} from './adminNotifications.controller.js'

const router = express.Router()

router.use(requireSession)

router.get('/', getNotifications)
router.patch('/read-all', markAllRead)
router.patch('/:id/read', markRead)

export default router
