import express from 'express'
import { requireSuperAdmin } from '../../../middleware/requireSuperAdmin.js'
import { getUser, getUsers, updateUserStatus } from './superUsers.controller.js'

const router = express.Router()

router.use(requireSuperAdmin)
router.get('/', getUsers)
router.get('/:id', getUser)
router.patch('/:id/status', updateUserStatus)

export default router
