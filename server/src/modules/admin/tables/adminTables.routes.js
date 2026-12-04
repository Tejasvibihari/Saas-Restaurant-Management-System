import express from 'express'
import { requireSession } from '../../../middleware/requireAdmin.js'
import {
    bulkCreateTables,
    bulkDeleteTables,
    createTable,
    deleteTable,
    generateThemeAi,
    getOverview,
    updateGeofence,
    updateOrderSettings,
    updateSplash,
    updateTable,
    updateTheme,
    verifyGeofence,
} from './adminTables.controller.js'

const router = express.Router()

router.use(requireSession)

router.get('/', getOverview)
router.post('/', createTable)
router.post('/bulk-create', bulkCreateTables)
router.post('/bulk-delete', bulkDeleteTables)
router.patch('/:id', updateTable)
router.delete('/:id', deleteTable)

router.patch('/branches/:branchId/geofence', updateGeofence)
router.patch('/branches/:branchId/theme', updateTheme)
router.patch('/branches/:branchId/splash', updateSplash)
router.patch('/branches/:branchId/order-settings', updateOrderSettings)
router.post('/theme/generate-ai', generateThemeAi)
router.post('/verify-location', verifyGeofence)

export default router
