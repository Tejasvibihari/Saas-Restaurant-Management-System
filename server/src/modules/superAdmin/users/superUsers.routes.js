import express from 'express'
import { requireSuperAdmin } from '../../../middleware/requireSuperAdmin.js'
import {
    getUser,
    getUsers,
    updateUserBranch,
    updateUserProfile,
    updateUserStatus,
    updateUserSubscription,
} from './superUsers.controller.js'

const router = express.Router()

router.use(requireSuperAdmin)
router.get('/', getUsers)
router.get('/:id', getUser)
router.patch('/:id/status', updateUserStatus)
router.patch('/:id/profile', updateUserProfile)
router.patch('/:id/branches/:branchId', updateUserBranch)
router.patch('/:id/subscription', updateUserSubscription)

export default router
