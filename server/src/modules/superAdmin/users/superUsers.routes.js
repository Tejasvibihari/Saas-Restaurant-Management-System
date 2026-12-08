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
import { getRestaurantOverview } from './superRestaurantOverview.service.js'

const router = express.Router()

router.use(requireSuperAdmin)
router.get('/', getUsers)
router.get('/:id', getUser)
router.get('/:id/overview', async (request, response) => {
    const overview = await getRestaurantOverview(request.params.id, request.query)
    response.json(overview)
})
router.patch('/:id/status', updateUserStatus)
router.patch('/:id/profile', updateUserProfile)
router.patch('/:id/branches/:branchId', updateUserBranch)
router.patch('/:id/subscription', updateUserSubscription)

export default router
