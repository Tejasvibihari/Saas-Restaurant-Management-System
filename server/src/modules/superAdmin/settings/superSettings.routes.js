import express from 'express'
import { requireSuperAdmin } from '../../../middleware/requireSuperAdmin.js'
import {
    createSettings,
    getSettings,
    updateSettings,
} from './superSettings.controller.js'

const router = express.Router()

router.use(requireSuperAdmin)
router.get('/', getSettings)
router.post('/', createSettings)
router.patch('/', updateSettings)

export default router
