import crypto from 'node:crypto'
import bcrypt from 'bcrypt'
import Branch from '../../../models/admin/branch.model.js'
import BranchManager from '../../../models/admin/branchManager.model.js'
import BranchStaff, { STAFF_ROLES } from '../../../models/admin/branchStaff.model.js'
import MenuCategory from '../../../models/admin/menuCategory.model.js'
import MenuItem from '../../../models/admin/menuItem.model.js'
import Table from '../../../models/admin/table.model.js'
import SuperSetting from '../../../models/superAdmin/superSetting.model.js'
import {
    assertObjectId,
    escapeRegExp,
    HttpError,
    parseStringQuery,
} from '../../../utils/http.js'
import {
    ROLE_DEFAULT_PERMISSIONS,
    sanitizePermissions,
    STAFF_PERMISSION_CATALOG,
} from './staffPermissions.js'
import { copyMenuFromMainBranch } from '../menu/adminMenu.service.js'
import { bulkCreateTables, createTable } from '../tables/adminTables.service.js'
import { isBlankPin, resolveStaffPin } from './staffPin.js'
import { assertPhoneUnused, normalizePhone } from './phoneMatch.js'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_PATTERN = /^\+?[0-9\s\-()]{7,20}$/

function parseContact(contact = {}, { requirePhone = false } = {}) {
    const rawEmail = typeof contact.email === 'string' ? contact.email.trim().toLowerCase() : ''
    const rawPhone = normalizePhone(contact.phone)

    if (requirePhone && !rawPhone) {
        throw new HttpError(400, 'Mobile number is required.')
    }
    if (!rawEmail && !rawPhone) {
        throw new HttpError(400, 'Email or mobile number is required.')
    }
    if (rawEmail && !EMAIL_PATTERN.test(rawEmail)) {
        throw new HttpError(400, 'Enter a valid email address.')
    }
    if (rawPhone && !PHONE_PATTERN.test(rawPhone)) {
        throw new HttpError(400, 'Enter a valid mobile number.')
    }

    return {
        ...(rawEmail ? { email: rawEmail } : {}),
        ...(rawPhone ? { phone: rawPhone } : {}),
    }
}

async function assertManagerAvailable({ email, phone }, excludeBranchId = null) {
    const or = []
    if (email) or.push({ email })
    if (phone) or.push({ phone })
    if (or.length === 0) return

    const existing = await BranchManager.findOne({
        $or: or,
        ...(excludeBranchId ? { branchId: { $ne: excludeBranchId } } : {}),
        inviteStatus: { $ne: 'revoked' },
    })
    if (existing) {
        throw new HttpError(
            409,
            'This manager is already assigned to another branch. Each manager can manage only one branch.',
        )
    }
    // Same number in another format, or used by a staff account (BUG-005).
    await assertPhoneUnused(phone, { ignoreManagerBranchId: excludeBranchId })

    // Free up any previously revoked manager records with the same contact
    await BranchManager.deleteMany({
        $or: or,
        inviteStatus: 'revoked',
        ...(excludeBranchId ? { branchId: { $ne: excludeBranchId } } : {}),
    })
}

/* -------------------------------------------------------------------
   Branches & 1:1 Manager Assignment
-------------------------------------------------------------------- */

export async function listBranchesWithSummary(adminId, actorBranchId = null) {
    const branchFilter = actorBranchId ? { adminId, _id: actorBranchId } : { adminId }
    const [branches, managers, staffCounts] = await Promise.all([
        Branch.find(branchFilter).sort({ isMainBranch: -1, createdAt: 1 }).lean(),
        BranchManager.find({ adminId, inviteStatus: { $ne: 'revoked' } }).lean(),
        BranchStaff.aggregate([
            { $match: { adminId } },
            { $group: { _id: '$branchId', count: { $sum: 1 } } },
        ]),
    ])

    const managerByBranch = new Map(managers.map((m) => [String(m.branchId), m]))
    const countByBranch = new Map(staffCounts.map((s) => [String(s._id), s.count]))

    return branches.map((b) => {
        const mgr = managerByBranch.get(String(b._id))
        return {
            ...b,
            id: b._id,
            staffCount: countByBranch.get(String(b._id)) ?? 0,
            manager: mgr
                ? {
                      id: mgr._id,
                      name: mgr.name,
                      email: mgr.email ?? null,
                      phone: mgr.phone ?? null,
                      inviteStatus: mgr.inviteStatus,
                      status: mgr.status,
                  }
                : null,
        }
    })
}

export async function createBranch(admin, body = {}) {
    const adminId = admin._id
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    if (!name || name.length > 120) {
        throw new HttpError(400, 'Branch name is required (max 120 characters).')
    }

    const contactNumber =
        typeof body.contactNumber === 'string' ? body.contactNumber.trim() : ''
    if (!contactNumber) {
        throw new HttpError(400, 'Branch contact number is required.')
    }

    // BUG-006: tables need the branch geo-fence (dine-in ordering is only allowed inside it), and a branch
    // that is being created has none yet. Refuse up front instead of creating and rolling back.
    if (body.tables?.enabled) {
        throw new HttpError(
            400,
            'Create the branch first, then set its geo-fence in Tables & QR before adding tables.',
        )
    }

    const existingCount = await Branch.countDocuments({ adminId })
    const maxBranches = admin.getFeatureLimit?.('max_branches')
    if (typeof maxBranches === 'number' && maxBranches > 0 && existingCount >= maxBranches) {
        throw new HttpError(
            403,
            `Your current plan allows up to ${maxBranches} ${maxBranches === 1 ? 'branch' : 'branches'}. Upgrade your plan to add more.`,
        )
    }

    const ownerAlreadyManagesOne = await Branch.exists({
        adminId,
        managerType: 'owner',
    })

    const requestedType = body.managerType === 'owner' ? 'owner' : 'assigned'
    if (requestedType === 'owner' && ownerAlreadyManagesOne) {
        throw new HttpError(
            400,
            'You already manage another branch. Assign a dedicated branch manager for this branch.',
        )
    }

    let contact = null
    let managerName = ''
    if (requestedType === 'assigned') {
        const mgr = body.manager ?? {}
        managerName = typeof mgr.name === 'string' ? mgr.name.trim() : ''
        if (!managerName || managerName.length > 100) {
            throw new HttpError(400, 'Branch manager name is required.')
        }
        contact = parseContact(mgr, { requirePhone: true })
        await assertManagerAvailable(contact)
    }

    const rawAddr = body.address
    const address =
        typeof rawAddr === 'string'
            ? { fullAddress: rawAddr.trim().slice(0, 400) }
            : {
                  fullAddress: String(rawAddr?.fullAddress ?? '').trim().slice(0, 400),
                  city: String(rawAddr?.city ?? '').trim().slice(0, 80),
                  country: String(rawAddr?.country ?? '').trim().slice(0, 80),
              }

    const branch = await Branch.create({
        adminId,
        name,
        restaurantName:
            String(body.restaurantName ?? '').trim().slice(0, 120) ||
            admin.restaurant?.name ||
            '',
        isMainBranch: existingCount === 0,
        address,
        contactNumber,
        managerType: requestedType,
        managerId: null,
    })

    let createdManagerId = null
    let generatedPin = null
    try {
        if (requestedType === 'assigned') {
            const rawToken = crypto.randomBytes(24).toString('hex')
            const inviteTokenHash = crypto
                .createHash('sha256')
                .update(rawToken)
                .digest('hex')

            const { pin, generated } = resolveStaffPin(body.manager?.pin)
            const pinHash = await bcrypt.hash(pin, 12)
            if (generated) generatedPin = pin
            const manager = await BranchManager.create({
                adminId,
                branchId: branch._id,
                name: managerName,
                ...contact,
                pinHash,
                inviteStatus: 'accepted',
                inviteTokenHash,
                inviteExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
                status: 'active',
            })
            createdManagerId = manager._id
            branch.managerId = manager._id
            await branch.save()
        }

        if (body.copyMenuFromMainBranch === true) {
            await copyMenuFromMainBranch(adminId, branch._id)
        }

        if (body.tables?.enabled) {
            const count = parseInt(body.tables.count, 10) || 0
            if (count > 0) {
                await bulkCreateTables(adminId, {
                    branchId: branch._id,
                    prefix: body.tables.prefix,
                    startNumber: body.tables.startNumber,
                    count,
                    area: body.tables.area,
                    capacity: body.tables.capacity,
                })
            }
            if (body.tables.createTakeaway === true) {
                await createTable(adminId, {
                    branchId: branch._id,
                    orderType: 'takeaway',
                })
            }
        }
    } catch (error) {
        await Promise.allSettled([
            createdManagerId ? BranchManager.deleteOne({ _id: createdManagerId }) : Promise.resolve(),
            Branch.deleteOne({ _id: branch._id }),
        ])
        throw error
    }

    const list = await listBranchesWithSummary(adminId)
    const summary = list.find((b) => String(b._id) === String(branch._id))
    // A generated PIN is returned this once so the owner can pass it on; only its hash is stored.
    return { branch: summary, generatedPin }
}

export async function updateBranchDetails(adminId, branchId, body = {}) {
    assertObjectId(branchId, 'branchId')
    const branch = await Branch.findOne({ _id: branchId, adminId })
    if (!branch) throw new HttpError(404, 'Branch not found.')

    if (body.name !== undefined) {
        const name = String(body.name ?? '').trim().slice(0, 120)
        if (!name) throw new HttpError(400, 'Branch identifier cannot be empty.')
        branch.name = name
    }

    if (body.restaurantName !== undefined) {
        branch.restaurantName = String(body.restaurantName ?? '').trim().slice(0, 120)
    }

    if (body.contactNumber !== undefined) {
        const contact = String(body.contactNumber ?? '').trim().slice(0, 20)
        if (!contact) throw new HttpError(400, 'Branch contact number cannot be empty.')
        branch.contactNumber = contact
    }

    if (body.status !== undefined && ['active', 'inactive'].includes(body.status)) {
        branch.status = body.status
    }

    if (body.address && typeof body.address === 'object') {
        const existing = branch.address?.toObject?.() ?? branch.address ?? {}
        branch.address = {
            ...existing,
            ...(body.address.fullAddress !== undefined
                ? { fullAddress: String(body.address.fullAddress ?? '').trim().slice(0, 400) }
                : {}),
            ...(body.address.city !== undefined
                ? { city: String(body.address.city ?? '').trim().slice(0, 80) }
                : {}),
            ...(body.address.state !== undefined
                ? { state: String(body.address.state ?? '').trim().slice(0, 80) }
                : {}),
            ...(body.address.postalCode !== undefined
                ? { postalCode: String(body.address.postalCode ?? '').trim().slice(0, 20) }
                : {}),
        }
    }

    await branch.save()

    const list = await listBranchesWithSummary(adminId, branchId)
    return list.find((b) => String(b._id) === String(branch._id))
}

export async function updateBranchManager(adminId, branchId, body = {}) {
    assertObjectId(branchId, 'branchId')
    const branch = await Branch.findOne({ _id: branchId, adminId })
    if (!branch) throw new HttpError(404, 'Branch not found.')

    const nextType = body.managerType === 'owner' ? 'owner' : 'assigned'
    let generatedPin = null

    if (nextType === 'owner') {
        const ownerManagesOther = await Branch.exists({
            adminId,
            managerType: 'owner',
            _id: { $ne: branch._id },
        })
        if (ownerManagesOther) {
            throw new HttpError(
                400,
                'You are already managing another branch. Assign a dedicated manager instead.',
            )
        }

        branch.managerType = 'owner'
        branch.managerId = null
        await branch.save()

        await BranchManager.updateMany(
            { adminId, branchId: branch._id, inviteStatus: { $ne: 'revoked' } },
            { $set: { inviteStatus: 'revoked' } },
        )
    } else {
        const mgr = body.manager ?? {}
        const managerName = typeof mgr.name === 'string' ? mgr.name.trim() : ''
        if (!managerName || managerName.length > 100) {
            throw new HttpError(400, 'Branch manager name is required.')
        }
        const contact = parseContact(mgr, { requirePhone: true })
        await assertManagerAvailable(contact, branch._id)

        const rawToken = crypto.randomBytes(24).toString('hex')
        const inviteTokenHash = crypto
            .createHash('sha256')
            .update(rawToken)
            .digest('hex')
        let manager = await BranchManager.findOne({ adminId, branchId: branch._id }).select('+pinHash')
        // Editing the same person without a new PIN keeps their PIN. A different person, or a manager
        // with no PIN yet, gets the owner's PIN or a random one, never the previous manager's.
        const samePerson =
            manager &&
            manager.inviteStatus !== 'revoked' &&
            (manager.email ?? null) === (contact.email ?? null) &&
            (manager.phone ?? null) === (contact.phone ?? null)
        let pinHash = null
        if (!(samePerson && manager.pinHash && isBlankPin(mgr.pin))) {
            const { pin, generated } = resolveStaffPin(mgr.pin)
            pinHash = await bcrypt.hash(pin, 12)
            if (generated) generatedPin = pin
        }

        if (manager) {
            manager.name = managerName
            manager.email = contact.email ?? undefined
            manager.phone = contact.phone ?? undefined
            if (pinHash) manager.pinHash = pinHash
            manager.inviteStatus = 'accepted'
            manager.inviteTokenHash = inviteTokenHash
            manager.inviteExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
            manager.status = 'active'
            await manager.save()
        } else {
            manager = await BranchManager.create({
                adminId,
                branchId: branch._id,
                name: managerName,
                ...contact,
                pinHash,
                inviteStatus: 'accepted',
                inviteTokenHash,
                inviteExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
                status: 'active',
            })
        }

        branch.managerType = 'assigned'
        branch.managerId = manager._id
        await branch.save()
    }

    const list = await listBranchesWithSummary(adminId)
    return { branch: list.find((b) => String(b._id) === String(branch._id)), generatedPin }
}

/** Owner action: give the branch manager a new PIN (the owner's choice, or a random one returned once). */
export async function resetBranchManagerPin(adminId, branchId, body = {}) {
    assertObjectId(branchId, 'branchId')
    const branch = await Branch.findOne({ _id: branchId, adminId })
    if (!branch) throw new HttpError(404, 'Branch not found.')
    const manager =
        branch.managerType === 'assigned' && branch.managerId
            ? await BranchManager.findOne({ _id: branch.managerId, adminId, inviteStatus: { $ne: 'revoked' } })
            : null
    if (!manager) throw new HttpError(404, 'This branch has no assigned manager.')

    const { pin, generated } = resolveStaffPin(body.pin)
    manager.pinHash = await bcrypt.hash(pin, 12)
    await manager.save()
    return { manager: manager.toPublic(), generatedPin: generated ? pin : null }
}

export async function deleteBranch(adminId, branchId) {
    assertObjectId(branchId, 'branchId')
    const branch = await Branch.findOne({ _id: branchId, adminId })
    if (!branch) throw new HttpError(404, 'Branch not found.')
    if (branch.isMainBranch) {
        throw new HttpError(400, 'Main Branch cannot be deleted.')
    }

    const count = await Branch.countDocuments({ adminId })
    if (count <= 1) {
        throw new HttpError(400, 'Every restaurant must have at least one branch.')
    }

    await Branch.deleteOne({ _id: branch._id, adminId })

    await Promise.all([
        BranchManager.deleteMany({ adminId, branchId }),
        BranchStaff.deleteMany({ adminId, branchId }),
        Table.deleteMany({ adminId, branchId }),
        MenuItem.deleteMany({ adminId, branchId }),
        MenuCategory.deleteMany({ adminId, branchId }),
    ])
}

/* -------------------------------------------------------------------
   Branch-Scoped Staff & Permissions
-------------------------------------------------------------------- */

export async function getStaffMetadata() {
    const superSetting = await SuperSetting.getSettings()
    const deliveryEnabled = Boolean(superSetting?.general?.deliveryEnabled)
    const roles = deliveryEnabled
        ? STAFF_ROLES
        : STAFF_ROLES.filter((r) => r !== 'delivery')
    return {
        roles,
        deliveryEnabled,
        permissions: STAFF_PERMISSION_CATALOG,
        roleDefaults: ROLE_DEFAULT_PERMISSIONS,
    }
}

export async function listBranchStaff(adminId, branchId, query = {}) {
    assertObjectId(branchId, 'branchId')
    const branchExists = await Branch.exists({ _id: branchId, adminId })
    if (!branchExists) throw new HttpError(404, 'Branch not found.')

    const search = parseStringQuery(query.search, 'search')
    const role = parseStringQuery(query.role, 'role')
    const status = parseStringQuery(query.status, 'status')

    const filter = { adminId, branchId }
    if (search) {
        const rx = new RegExp(escapeRegExp(search), 'i')
        filter.$or = [{ name: rx }, { email: rx }, { phone: rx }]
    }
    if (role && role !== 'all') {
        if (!STAFF_ROLES.includes(role)) {
            throw new HttpError(400, `Invalid staff role "${role}".`)
        }
        filter.role = role
    }
    if (status && status !== 'all') {
        filter.status = status
    }

    const staff = await BranchStaff.find(filter).sort({ createdAt: -1 })
    return staff.map((s) => s.toPublic())
}

export async function createBranchStaff(admin, branchId, body = {}) {
    const adminId = admin._id
    assertObjectId(branchId, 'branchId')
    const branch = await Branch.findOne({ _id: branchId, adminId })
    if (!branch) throw new HttpError(404, 'Branch not found.')

    const name = typeof body.name === 'string' ? body.name.trim() : ''
    if (!name || name.length > 100) {
        throw new HttpError(400, 'Staff member name is required (max 100 characters).')
    }

    const maxStaff = admin.getFeatureLimit?.('max_staff')
    if (typeof maxStaff === 'number' && maxStaff > 0) {
        const totalStaff = await BranchStaff.countDocuments({ adminId })
        if (totalStaff >= maxStaff) {
            throw new HttpError(
                403,
                `Your current plan allows up to ${maxStaff} staff members.`,
            )
        }
    }

    const contact = parseContact(body, { requirePhone: true })
    const conflictOr = []
    if (contact.email) conflictOr.push({ email: contact.email })
    if (contact.phone) conflictOr.push({ phone: contact.phone })
    if (await BranchStaff.exists({ $or: conflictOr })) {
        throw new HttpError(409, 'A staff member with this email or phone already exists.')
    }
    // Same number in another format, or used by a branch manager (BUG-005).
    await assertPhoneUnused(contact.phone)

    const role = STAFF_ROLES.includes(body.role) ? body.role : 'waiter'
    const permissions = sanitizePermissions(role, body.permissions)
    const { pin, generated } = resolveStaffPin(body.pin)
    const pinHash = await bcrypt.hash(pin, 12)

    const staff = await BranchStaff.create({
        adminId,
        branchId: branch._id,
        name,
        ...contact,
        pinHash,
        role,
        permissions,
        employmentType: ['full_time', 'part_time', 'contract'].includes(
            body.employmentType,
        )
            ? body.employmentType
            : 'full_time',
        inviteStatus: 'accepted',
        status: 'active',
    })

    // A generated PIN is returned this once so the owner can pass it on; only its hash is stored.
    return { staff: staff.toPublic(), generatedPin: generated ? pin : null }
}

export async function updateBranchStaff(
    adminId,
    staffId,
    body = {},
    actorBranchId = null,
) {
    assertObjectId(staffId, 'staffId')
    const staff = await BranchStaff.findOne({
        _id: staffId,
        adminId,
        ...(actorBranchId ? { branchId: actorBranchId } : {}),
    })
    if (!staff) throw new HttpError(404, 'Staff member not found.')

    if (body.name !== undefined) {
        const name = typeof body.name === 'string' ? body.name.trim() : ''
        if (!name || name.length > 100) {
            throw new HttpError(400, 'Staff name is required.')
        }
        staff.name = name
    }

    if (body.role !== undefined) {
        if (!STAFF_ROLES.includes(body.role)) {
            throw new HttpError(400, 'Invalid staff role.')
        }
        staff.role = body.role
    }

    if (body.permissions !== undefined) {
        staff.permissions = sanitizePermissions(staff.role, body.permissions)
    }

    if (body.employmentType !== undefined) {
        if (!['full_time', 'part_time', 'contract'].includes(body.employmentType)) {
            throw new HttpError(400, 'Invalid employmentType.')
        }
        staff.employmentType = body.employmentType
    }

    if (body.status !== undefined) {
        if (!['invited', 'active', 'inactive', 'suspended'].includes(body.status)) {
            throw new HttpError(400, 'Invalid status.')
        }
        staff.status = body.status
    }

    if (!isBlankPin(body.pin)) {
        staff.pinHash = await bcrypt.hash(resolveStaffPin(body.pin).pin, 12)
    }

    await staff.save()
    return staff.toPublic()
}

/** Owner/manager action: give a staff member a new PIN (the chosen one, or a random one returned once). */
export async function resetBranchStaffPin(adminId, staffId, body = {}, actorBranchId = null) {
    assertObjectId(staffId, 'staffId')
    const staff = await BranchStaff.findOne({
        _id: staffId,
        adminId,
        ...(actorBranchId ? { branchId: actorBranchId } : {}),
    })
    if (!staff) throw new HttpError(404, 'Staff member not found.')

    const { pin, generated } = resolveStaffPin(body.pin)
    staff.pinHash = await bcrypt.hash(pin, 12)
    await staff.save()
    return { staff: staff.toPublic(), generatedPin: generated ? pin : null }
}

export async function deleteBranchStaff(adminId, staffId, actorBranchId = null) {
    assertObjectId(staffId, 'staffId')
    const deleted = await BranchStaff.findOneAndDelete({
        _id: staffId,
        adminId,
        ...(actorBranchId ? { branchId: actorBranchId } : {}),
    })
    if (!deleted) throw new HttpError(404, 'Staff member not found.')
}

export async function bulkDeleteBranchStaff(adminId, staffIds, actorBranchId = null) {
    if (!Array.isArray(staffIds) || staffIds.length === 0) {
        throw new HttpError(400, 'Select at least one staff member to delete.')
    }
    for (const id of staffIds) assertObjectId(id, 'staffId')
    const res = await BranchStaff.deleteMany({
        _id: { $in: staffIds },
        adminId,
        ...(actorBranchId ? { branchId: actorBranchId } : {}),
    })
    return { deletedCount: res.deletedCount ?? 0 }
}
