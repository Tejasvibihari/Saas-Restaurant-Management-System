import express from 'express'
import { requireAdmin } from '../../../middleware/requireAdmin.js'
import {
    bulkCreateTables,
    bulkDeleteTables,
    createTable,
    deleteTable,
    getOverview,
    updateGeofence,
    updateTable,
    verifyGeofence,
} from './adminTables.controller.js'

const router = express.Router()

router.use(requireAdmin)

router.get('/', getOverview)
router.post('/', createTable)
router.post('/bulk-create', bulkCreateTables)
router.post('/bulk-delete', bulkDeleteTables)
router.patch('/:id', updateTable)
router.delete('/:id', deleteTable)

router.patch('/branches/:branchId/geofence', updateGeofence)
router.post('/verify-location', verifyGeofence)

export default router
