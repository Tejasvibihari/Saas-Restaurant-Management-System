import express from 'express'
import { requireAdmin } from '../../../middleware/requireAdmin.js'
import {
    complete,
    getState,
    saveBranch,
    saveManager,
    saveMenu,
    saveRestaurant,
    saveTheme,
} from './adminOnboarding.controller.js'

const router = express.Router()

router.use(requireAdmin)
router.get('/', getState)
router.patch('/restaurant', saveRestaurant)
router.patch('/branch', saveBranch)
router.patch('/manager', saveManager)
router.patch('/menu', saveMenu)
router.patch('/theme', saveTheme)
router.post('/complete', complete)

export default router
