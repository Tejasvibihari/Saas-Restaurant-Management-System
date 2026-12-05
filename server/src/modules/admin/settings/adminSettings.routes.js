import express from 'express'
import { requireAdmin, requireSession } from '../../../middleware/requireAdmin.js'
import {
    getSettings,
    resetSettings,
    updateSettings,
} from './adminSettings.controller.js'

const router = express.Router()

router.get('/', requireSession, getSettings)
router.patch('/', requireAdmin, updateSettings)
router.post('/reset', requireAdmin, resetSettings)

export default router
