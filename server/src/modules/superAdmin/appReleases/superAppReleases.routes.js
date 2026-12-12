import express from 'express'
import { requireSuperAdmin } from '../../../middleware/requireSuperAdmin.js'
import {
    createRelease,
    deleteRelease,
    getRelease,
    getReleases,
    updateRelease,
} from './superAppReleases.controller.js'

const router = express.Router()

router.use(requireSuperAdmin)
router.get('/', getReleases)
router.post('/', createRelease)
router.get('/:id', getRelease)
router.patch('/:id', updateRelease)
router.delete('/:id', deleteRelease)

export default router
