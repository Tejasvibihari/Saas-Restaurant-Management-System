import express from 'express'
import {
    requireAdmin,
    requireManagerOrOwner,
    requirePermission,
    requireSession,
} from '../../../middleware/requireAdmin.js'
import {
    bulkDeleteBranchStaff,
    createBranch,
    createBranchStaff,
    deleteBranch,
    deleteBranchStaff,
    getBranches,
    getBranchStaff,
    updateBranchDetails,
    updateBranchManager,
    resetBranchManagerPin,
    resetBranchStaffPin,
    updateBranchStaff,
} from './adminStaff.controller.js'

const router = express.Router()

// Branch creation, deletion, and manager assignment are Owner-only
router.post('/branches', requireAdmin, createBranch)
router.patch('/branches/:branchId/manager', requireAdmin, updateBranchManager)
router.post('/branches/:branchId/manager/reset-pin', requireAdmin, resetBranchManagerPin)
router.delete('/branches/:branchId', requireAdmin, deleteBranch)

router.use(requireSession)

// Owner can update any branch; Branch Manager can update only their assigned branch
router.patch('/branches/:branchId', requireManagerOrOwner, updateBranchDetails)

router.get('/branches', requirePermission('staff.view', 'staff.manage'), getBranches)
router.get(
    '/branches/:branchId/staff',
    requirePermission('staff.view', 'staff.manage'),
    getBranchStaff,
)
router.post(
    '/branches/:branchId/staff',
    requirePermission('staff.manage'),
    createBranchStaff,
)
router.post('/bulk-delete', requirePermission('staff.manage'), bulkDeleteBranchStaff)
router.patch('/:staffId', requirePermission('staff.manage'), updateBranchStaff)
router.post('/:staffId/reset-pin', requirePermission('staff.manage'), resetBranchStaffPin)
router.delete('/:staffId', requirePermission('staff.manage'), deleteBranchStaff)

export default router
