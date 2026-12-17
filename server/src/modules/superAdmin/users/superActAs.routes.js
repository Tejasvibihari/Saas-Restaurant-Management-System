import express from 'express'
import Admin from '../../../models/admin/admin.model.js'
import adminInventoryRoutes from '../../admin/inventory/adminInventory.routes.js'
import adminMenuRoutes from '../../admin/menu/adminMenu.routes.js'
import adminSettingsRoutes from '../../admin/settings/adminSettings.routes.js'
import adminStaffRoutes from '../../admin/staff/adminStaff.routes.js'
import adminTablesRoutes from '../../admin/tables/adminTables.routes.js'
import { assertObjectId, HttpError } from '../../../utils/http.js'
import { recordSuperAuditLog } from '../auditLogs/superAuditLogs.service.js'

/**
 * Lets a super admin set up a restaurant exactly like its owner would, by
 * running the owner's own admin routes (menu incl. AI import / AI
 * descriptions / image search, tables, QR designs, branch theme & splash,
 * restaurant settings).
 *
 * Mounted at `/super-admin/users/:id/act` behind requireSuperAdmin, so
 * `/super-admin/users/:id/act/menu/items` === `/admin/menu/items` for owner `:id`.
 * Images are stored by the same services, in the same folders.
 */
const router = express.Router({ mergeParams: true })

router.use(async (request, response, next) => {
    assertObjectId(request.params.id, 'admin id')
    const admin = await Admin.findById(request.params.id)
    if (!admin || admin.role !== 'admin') throw new HttpError(404, 'Admin not found.')

    // Same request shape requireSession builds for a logged-in owner.
    request.superActing = true
    request.admin = admin
    request.userType = 'admin'
    request.branchId = null
    request.permissions = ['*']
    request.authUser = { ...admin.toPublic(), userType: 'admin' }

    // Every successful change is written to the super admin audit log.
    if (request.method !== 'GET') {
        response.on('finish', () => {
            if (response.statusCode >= 400) return
            const label = admin.restaurant?.name || admin.email || admin.phone || String(admin._id)
            const area = request.originalUrl.split('/act/')[1]?.split('?')[0] ?? ''
            // Section names only: settings values can hold credentials (WhatsApp token).
            const sections =
                area === 'settings' ? Object.keys(request.body ?? {}) : undefined
            recordSuperAuditLog({
                request,
                action: `restaurant.setup.${request.method.toLowerCase()}`,
                category: 'users',
                severity:
                    request.method === 'DELETE' || area.includes('delete') || area === 'settings/reset'
                        ? 'warning'
                        : 'info',
                targetType: 'Admin',
                targetId: String(admin._id),
                targetLabel: label,
                summary: `${request.method} ${area} for ${label}`,
                metadata: { adminId: String(admin._id), path: area, ...(sections && { sections }) },
            })
        })
    }
    next()
})

// Read-only helpers the menu screen needs (branch list, inventory for recipes).
function readOnly(request, response, next) {
    if (request.method === 'GET') return next()
    return response.status(405).json({ message: 'Not available from the super admin panel.' })
}

router.use('/menu', adminMenuRoutes)
router.use('/tables', adminTablesRoutes)
router.use('/settings', adminSettingsRoutes)
router.use('/staff', readOnly, adminStaffRoutes)
router.use('/inventory', readOnly, adminInventoryRoutes)

export default router
