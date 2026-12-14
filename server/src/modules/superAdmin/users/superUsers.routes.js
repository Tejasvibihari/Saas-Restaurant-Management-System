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
import { deleteAdminAccount } from './superAccountDeletion.service.js'
import superActAsRoutes from './superActAs.routes.js'
import { recordSuperAuditLog } from '../auditLogs/superAuditLogs.service.js'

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
router.use('/:id/act', superActAsRoutes)

// Permanently deletes the admin and ALL their data + uploaded images.
router.delete('/:id', async (request, response) => {
    const result = await deleteAdminAccount(request.params.id, {
        confirmText: request.body?.confirmText,
    })
    const label = result.admin.restaurantName || result.admin.email || result.admin.phone || result.admin.id
    await recordSuperAuditLog({
        request,
        action: 'user.delete',
        category: 'users',
        severity: 'critical',
        targetType: 'Admin',
        targetId: result.admin.id,
        targetLabel: label,
        summary: `Permanently deleted admin account ${label} and all its data`,
        metadata: { ...result.admin, deleted: result.deleted, filesDeleted: result.filesDeleted },
    })
    response.json({ message: 'Account permanently deleted.', ...result })
})

export default router
