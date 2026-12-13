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
    updateQrDesign,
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
router.post('/', requireManagerOrOwner, createTable)
router.post('/bulk-create', requireManagerOrOwner, bulkCreateTables)
router.post('/bulk-delete', requireManagerOrOwner, bulkDeleteTables)
router.patch('/:id', requireManagerOrOwner, updateTable)
router.delete('/:id', requireManagerOrOwner, deleteTable)

router.patch('/branches/:branchId/geofence', requireManagerOrOwner, updateGeofence)
router.patch('/branches/:branchId/theme', requireManagerOrOwner, updateTheme)
router.patch('/branches/:branchId/splash', requireManagerOrOwner, updateSplash)
router.patch(
    '/branches/:branchId/order-settings',
    requireManagerOrOwner,
    updateOrderSettings,
)
router.patch('/branches/:branchId/qr-design', requireManagerOrOwner, updateQrDesign)
router.post('/theme/generate-ai', requireManagerOrOwner, generateThemeAi)
router.post('/verify-location', verifyGeofence)

export default router
