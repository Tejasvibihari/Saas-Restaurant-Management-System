import express from 'express'
import { requireAdmin } from '../../../middleware/requireAdmin.js'
import {
    getSettings,
    resetSettings,
    updateSettings,
} from './adminSettings.controller.js'

const router = express.Router()

router.use(requireAdmin)
router.get('/', getSettings)
router.patch('/', updateSettings)
router.post('/reset', resetSettings)

export default router
