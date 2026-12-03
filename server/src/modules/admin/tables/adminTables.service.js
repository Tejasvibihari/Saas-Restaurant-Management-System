import crypto from 'node:crypto'
import Branch from '../../../models/admin/branch.model.js'
import Table, { TABLE_NUMBER_PATTERN } from '../../../models/admin/table.model.js'
import { assertObjectId, HttpError } from '../../../utils/http.js'

const VALID_STATUSES = ['available', 'occupied', 'reserved', 'inactive']

function generateQrToken() {
    return crypto.randomBytes(12).toString('hex')
}

export function calculateDistanceMeters(lat1, lon1, lat2, lon2) {
    const R = 6371000
    const toRad = (deg) => (deg * Math.PI) / 180
    const dLat = toRad(lat2 - lat1)
    const dLon = toRad(lon2 - lon1)
    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
    return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)))
}

async function resolveAdminBranch(adminId, branchId, actorBranchId = null) {
    const targetBranchId = actorBranchId || branchId
    if (targetBranchId) {
        assertObjectId(targetBranchId, 'branchId')
        const branch = await Branch.findOne({ _id: targetBranchId, adminId })
        if (!branch) throw new HttpError(404, 'Branch not found.')
        return branch
    }

    let branch = await Branch.findOne({ adminId }).sort({
        isMainBranch: -1,
        createdAt: 1,
    })

    if (!branch) {
        branch = await Branch.create({
            adminId,
            name: 'Main Branch',
            isMainBranch: true,
            contactNumber: '0000000000',
            managerType: 'owner',
        })
    }

    return branch
}

export async function getTablesOverview(adminId, branchId, actorBranchId = null) {
    const activeBranch = await resolveAdminBranch(adminId, branchId, actorBranchId)
    const branches = actorBranchId
        ? [activeBranch.toObject()]
        : await Branch.find({ adminId })
              .sort({ isMainBranch: -1, createdAt: 1 })
              .lean()

    const tables = await Table.find({
        adminId,
        branchId: activeBranch._id,
    }).sort({ orderType: -1, area: 1, tableNumber: 1 })

    return {
        branches: branches.length > 0 ? branches : [activeBranch.toObject()],
        branch: activeBranch.toObject(),
        tables: tables.map((t) => t.toClient()),
    }
}

export async function createTable(adminId, body = {}, actorBranchId = null) {
    const branch = await resolveAdminBranch(adminId, body.branchId, actorBranchId)
    const orderType = body.orderType === 'takeaway' ? 'takeaway' : 'dine_in'

    let tableNumber = 'TAKEAWAY'
    if (orderType === 'dine_in') {
        tableNumber =
            typeof body.tableNumber === 'string'
                ? body.tableNumber.trim().toUpperCase()
                : ''
        if (!tableNumber || !TABLE_NUMBER_PATTERN.test(tableNumber)) {
            throw new HttpError(
                400,
                'Table number must be alphanumeric (e.g. T-01, A1, 10).',
            )
        }
    }

    if (
        await Table.exists({
            branchId: branch._id,
            orderType,
            tableNumber,
        })
    ) {
        throw new HttpError(
            409,
            orderType === 'takeaway'
                ? 'Takeaway QR code already exists for this branch.'
                : `Table "${tableNumber}" already exists in this branch.`,
        )
    }

    const table = await Table.create({
        adminId,
        branchId: branch._id,
        orderType,
        tableNumber,
        label: String(body.label ?? '').trim().slice(0, 80),
        area:
            orderType === 'takeaway'
                ? 'Counter'
                : String(body.area ?? 'Main Hall').trim().slice(0, 80) || 'Main Hall',
        capacity:
            orderType === 'takeaway'
                ? 1
                : Math.min(50, Math.max(1, parseInt(body.capacity, 10) || 4)),
        qrToken: generateQrToken(),
        status: VALID_STATUSES.includes(body.status) ? body.status : 'available',
    })

    return table.toClient()
}

export async function bulkCreateTables(adminId, body = {}, actorBranchId = null) {
    const branch = await resolveAdminBranch(adminId, body.branchId, actorBranchId)
    const prefix = String(body.prefix ?? 'T-').trim().toUpperCase().slice(0, 12)
    const startNumber = Math.max(1, parseInt(body.startNumber, 10) || 1)
    const count = Math.min(50, Math.max(1, parseInt(body.count, 10) || 5))
    const area = String(body.area ?? 'Main Hall').trim().slice(0, 80) || 'Main Hall'
    const capacity = Math.min(50, Math.max(1, parseInt(body.capacity, 10) || 4))
    const padWidth = startNumber + count - 1 >= 10 ? 2 : 1

    const created = []
    for (let i = 0; i < count; i++) {
        const num = String(startNumber + i).padStart(padWidth, '0')
        const tableNumber = `${prefix}${num}`
        if (!TABLE_NUMBER_PATTERN.test(tableNumber)) continue

        const exists = await Table.exists({
            branchId: branch._id,
            orderType: 'dine_in',
            tableNumber,
        })
        if (exists) continue

        const doc = await Table.create({
            adminId,
            branchId: branch._id,
            orderType: 'dine_in',
            tableNumber,
            area,
            capacity,
            qrToken: generateQrToken(),
            status: 'available',
        })
        created.push(doc.toClient())
    }

    return created
}

export async function updateTable(adminId, tableId, body = {}, actorBranchId = null) {
    assertObjectId(tableId, 'table id')
    const table = await Table.findOne({
        _id: tableId,
        adminId,
        ...(actorBranchId ? { branchId: actorBranchId } : {}),
    })
    if (!table) throw new HttpError(404, 'Table not found.')

    if (body.tableNumber !== undefined && table.orderType === 'dine_in') {
        const nextNum = String(body.tableNumber).trim().toUpperCase()
        if (!nextNum || !TABLE_NUMBER_PATTERN.test(nextNum)) {
            throw new HttpError(
                400,
                'Table number must be alphanumeric (e.g. T-01, A1, 10).',
            )
        }
        const conflict = await Table.exists({
            branchId: table.branchId,
            orderType: 'dine_in',
            tableNumber: nextNum,
            _id: { $ne: table._id },
        })
        if (conflict) {
            throw new HttpError(409, `Table "${nextNum}" already exists.`)
        }
        table.tableNumber = nextNum
    }

    if (body.label !== undefined) {
        table.label = String(body.label ?? '').trim().slice(0, 80)
    }
    if (body.area !== undefined) {
        table.area = String(body.area ?? 'Main Hall').trim().slice(0, 80) || 'Main Hall'
    }
    if (body.capacity !== undefined && table.orderType === 'dine_in') {
        table.capacity = Math.min(50, Math.max(1, parseInt(body.capacity, 10) || 4))
    }
    if (body.status !== undefined) {
        if (!VALID_STATUSES.includes(body.status)) {
            throw new HttpError(400, 'Invalid table status.')
        }
        table.status = body.status
    }
    if (body.regenerateQr === true) {
        table.qrToken = generateQrToken()
    }

    await table.save()
    return table.toClient()
}

export async function deleteTable(adminId, tableId, actorBranchId = null) {
    assertObjectId(tableId, 'table id')
    const table = await Table.findOneAndDelete({
        _id: tableId,
        adminId,
        ...(actorBranchId ? { branchId: actorBranchId } : {}),
    })
    if (!table) throw new HttpError(404, 'Table not found.')
}

export async function bulkDeleteTables(adminId, tableIds, actorBranchId = null) {
    if (!Array.isArray(tableIds) || tableIds.length === 0) {
        throw new HttpError(400, 'Select at least one table to delete.')
    }
    for (const id of tableIds) {
        assertObjectId(id, 'table id')
    }
    const result = await Table.deleteMany({
        _id: { $in: tableIds },
        adminId,
        ...(actorBranchId ? { branchId: actorBranchId } : {}),
    })
    return { deletedCount: result.deletedCount ?? 0 }
}

export async function updateBranchGeofence(adminId, branchId, body = {}, actorBranchId = null) {
    const branch = await resolveAdminBranch(adminId, branchId, actorBranchId)
    const enabled = Boolean(body.enabled)
    const radiusMeters = Math.min(
        5000,
        Math.max(10, Number(body.radiusMeters) || 100),
    )

    let latitude = body.latitude === '' || body.latitude === null ? null : Number(body.latitude)
    let longitude = body.longitude === '' || body.longitude === null ? null : Number(body.longitude)

    if (enabled) {
        if (
            latitude === null ||
            longitude === null ||
            Number.isNaN(latitude) ||
            Number.isNaN(longitude) ||
            latitude < -90 ||
            latitude > 90 ||
            longitude < -180 ||
            longitude > 180
        ) {
            throw new HttpError(
                400,
                'Valid restaurant latitude and longitude are required when geo-fencing is enabled.',
            )
        }
    }

    branch.geofence = {
        enabled,
        latitude: Number.isNaN(latitude) ? null : latitude,
        longitude: Number.isNaN(longitude) ? null : longitude,
        radiusMeters,
    }
    await branch.save()

    return branch.toObject()
}

export async function verifyTableGeofence(adminId, body = {}) {
    const { qrToken, latitude, longitude } = body
    const table = await Table.findOne({ adminId, qrToken })
    if (!table) throw new HttpError(404, 'QR code not found.')

    const branch = await Branch.findById(table.branchId).lean()
    if (!branch) throw new HttpError(404, 'Branch not found.')

    if (table.orderType === 'takeaway' || !branch.geofence?.enabled) {
        return {
            allowed: true,
            orderType: table.orderType,
            tableNumber: table.tableNumber,
            geofenceEnabled: Boolean(branch.geofence?.enabled),
            distanceMeters: 0,
        }
    }

    const lat = Number(latitude)
    const lng = Number(longitude)
    if (Number.isNaN(lat) || Number.isNaN(lng)) {
        throw new HttpError(400, 'Customer GPS coordinates are required for dine-in.')
    }

    const distanceMeters = calculateDistanceMeters(
        branch.geofence.latitude,
        branch.geofence.longitude,
        lat,
        lng,
    )
    const allowed = distanceMeters <= (branch.geofence.radiusMeters ?? 100)

    return {
        allowed,
        orderType: table.orderType,
        tableNumber: table.tableNumber,
        geofenceEnabled: true,
        radiusMeters: branch.geofence.radiusMeters,
        distanceMeters,
    }
}
