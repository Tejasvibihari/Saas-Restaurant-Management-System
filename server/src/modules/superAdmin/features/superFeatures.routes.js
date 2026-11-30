import express from 'express'
import { requireSuperAdmin } from '../../../middleware/requireSuperAdmin.js'
import {
    bulkCreateFeatures,
    createFeature,
    deleteFeature,
    getFeature,
    getFeatures,
    updateFeature,
} from './superFeatures.controller.js'

const router = express.Router()

router.use(requireSuperAdmin)
router.get('/', getFeatures)
router.post('/', createFeature)
router.post('/bulk', bulkCreateFeatures)
router.get('/:id', getFeature)
router.patch('/:id', updateFeature)
router.delete('/:id', deleteFeature)

export default router
