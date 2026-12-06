import express from 'express'
import {
    requireManagerOrOwner,
    requirePermission,
    requireSession,
} from '../../../middleware/requireAdmin.js'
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

router.get(
    '/',
    requirePermission('tables.manage', 'orders.view', 'orders.create'),
    getOverview,
)
router.post('/', requirePermission('tables.manage'), createTable)
router.post('/bulk-create', requirePermission('tables.manage'), bulkCreateTables)
router.post('/bulk-delete', requirePermission('tables.manage'), bulkDeleteTables)
router.patch('/:id', requirePermission('tables.manage'), updateTable)
router.delete('/:id', requirePermission('tables.manage'), deleteTable)

router.patch('/branches/:branchId/geofence', requireManagerOrOwner, updateGeofence)
router.patch('/branches/:branchId/theme', requireManagerOrOwner, updateTheme)
router.patch('/branches/:branchId/splash', requireManagerOrOwner, updateSplash)
router.patch(
    '/branches/:branchId/order-settings',
    requireManagerOrOwner,
    updateOrderSettings,
)
router.post('/theme/generate-ai', requireManagerOrOwner, generateThemeAi)
router.post('/verify-location', verifyGeofence)

export default router
