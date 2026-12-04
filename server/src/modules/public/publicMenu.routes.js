import express from 'express'
import Admin from '../../models/admin/admin.model.js'
import Branch from '../../models/admin/branch.model.js'
import Table from '../../models/admin/table.model.js'
import { assertObjectId, HttpError } from '../../utils/http.js'

const router = express.Router()

const DEFAULT_THEME = {
    preset: 'classic',
    primaryColor: '#165823',
    secondaryColor: '#f59e0b',
    backgroundColor: '#f8fafc',
    surfaceColor: '#ffffff',
    textColor: '#0f172a',
}

/**
 * Public QR landing endpoint:
 * GET /api/v1/public/menu/branch?branchId=...&token=...
 * Returns restaurant info, branch name, per-branch color palette, and matched table.
 */
router.get('/branch', async (request, response) => {
    const branchId = typeof request.query.branchId === 'string' ? request.query.branchId.trim() : ''
    const token = typeof request.query.token === 'string' ? request.query.token.trim() : ''

    let branch = null
    let table = null

    if (branchId) {
        assertObjectId(branchId, 'branchId')
        branch = await Branch.findOne({ _id: branchId, status: 'active' }).lean()
    } else if (token) {
        table = await Table.findOne({ qrToken: token }).lean()
        if (table) {
            branch = await Branch.findOne({ _id: table.branchId, status: 'active' }).lean()
        }
    }

    if (!branch) {
        throw new HttpError(404, 'Branch not found or inactive.')
    }

    if (!table && token) {
        table = await Table.findOne({ branchId: branch._id, qrToken: token }).lean()
    }

    const admin = await Admin.findById(branch.adminId)
        .select('restaurantName businessType status')
        .lean()

    if (!admin || admin.status === 'suspended') {
        throw new HttpError(404, 'Restaurant is currently unavailable.')
    }

    response.json({
        restaurant: {
            name: admin.restaurantName || 'Restaurant',
            businessType: admin.businessType || 'Restaurant',
        },
        branch: {
            id: String(branch._id),
            name: branch.name,
            isMainBranch: Boolean(branch.isMainBranch),
            contactNumber: branch.contactNumber || '',
            address: branch.address?.fullAddress || branch.address?.city || '',
            geofenceEnabled: Boolean(branch.geofence?.enabled),
            customerTheme: {
                ...DEFAULT_THEME,
                ...(branch.customerTheme ?? {}),
            },
        },
        table: table
            ? {
                  id: String(table._id),
                  orderType: table.orderType,
                  tableNumber: table.tableNumber,
                  area: table.area,
                  capacity: table.capacity,
                  status: table.status,
              }
            : null,
    })
})

export default router
