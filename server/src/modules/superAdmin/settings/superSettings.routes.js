import express from 'express'
import { requireSuperAdmin } from '../../../middleware/requireSuperAdmin.js'
import {
    clearAiPin,
    createSettings,
    getAiPin,
    getSettings,
    setAiPin,
    updateSettings,
} from './superSettings.controller.js'

const router = express.Router()

router.use(requireSuperAdmin)
router.get('/', getSettings)
router.post('/', createSettings)
router.patch('/', updateSettings)

router.get('/ai-pin', getAiPin)
router.put('/ai-pin', setAiPin)
router.delete('/ai-pin', clearAiPin)

export default router
