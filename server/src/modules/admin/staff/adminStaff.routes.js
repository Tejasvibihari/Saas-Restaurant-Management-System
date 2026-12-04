import express from 'express'
import { requireSession } from '../../../middleware/requireAdmin.js'
import {
    bulkDeleteBranchStaff,
    createBranch,
    createBranchStaff,
    deleteBranch,
    deleteBranchStaff,
    getBranches,
    getBranchStaff,
    setMainBranch,
    updateBranchManager,
    updateBranchStaff,
} from './adminStaff.controller.js'

const router = express.Router()

router.use(requireSession)

router.get('/branches', getBranches)
router.post('/branches', createBranch)
router.patch('/branches/:branchId/manager', updateBranchManager)
router.patch('/branches/:branchId/main', setMainBranch)
router.delete('/branches/:branchId', deleteBranch)

router.get('/branches/:branchId/staff', getBranchStaff)
router.post('/branches/:branchId/staff', createBranchStaff)
router.post('/bulk-delete', bulkDeleteBranchStaff)
router.patch('/:staffId', updateBranchStaff)
router.delete('/:staffId', deleteBranchStaff)

export default router
