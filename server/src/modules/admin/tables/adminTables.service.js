import crypto from 'node:crypto'
import Branch from '../../../models/admin/branch.model.js'
import SuperSetting from '../../../models/superAdmin/superSetting.model.js'
import Table, { TABLE_NUMBER_PATTERN } from '../../../models/admin/table.model.js'
import { deleteLocalUpload, saveBase64Image } from '../../../services/upload.service.js'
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

/** Platform credit printed on QR cards; controlled from super admin settings. */
export async function getQrCredit() {
    try {
        const settings = await SuperSetting.getSettings()
        const text = String(settings?.general?.qrCreditText ?? '').trim()
        return { enabled: settings?.general?.qrCreditEnabled !== false && Boolean(text), text }
    } catch {
        return { enabled: false, text: '' }
    }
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
        qrCredit: await getQrCredit(),
    }
}

function assertBranchGeofenceConfigured(branch) {
    const lat = branch?.geofence?.latitude
    const lng = branch?.geofence?.longitude
    if (
        lat === null ||
        lat === undefined ||
        lng === null ||
        lng === undefined ||
        Number.isNaN(Number(lat)) ||
        Number.isNaN(Number(lng))
    ) {
        throw new HttpError(
            400,
            'Please set up the branch geo-fence (GPS location & radius) before creating tables.',
        )
    }
}

export async function createTable(adminId, body = {}, actorBranchId = null) {
    const branch = await resolveAdminBranch(adminId, body.branchId, actorBranchId)
    assertBranchGeofenceConfigured(branch)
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
    assertBranchGeofenceConfigured(branch)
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
    // Geo-fencing is mandatory and cannot be disabled by any admin or manager
    const enabled = true
    const radiusMeters = Math.min(
        5000,
        Math.max(10, Number(body.radiusMeters) || 100),
    )

    let latitude = body.latitude === '' || body.latitude === null ? null : Number(body.latitude)
    let longitude = body.longitude === '' || body.longitude === null ? null : Number(body.longitude)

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
            'Valid restaurant latitude and longitude are required. Geo-fencing cannot be turned off.',
        )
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

const HEX_COLOR_PATTERN = /^#[0-9a-f]{6}$/i

function parseHexColor(value, label, fallback) {
    if (value === undefined || value === null || value === '') return fallback
    const trimmed = String(value).trim()
    if (!HEX_COLOR_PATTERN.test(trimmed)) {
        throw new HttpError(400, `${label} must be a 6-digit hex color (e.g. #165823).`)
    }
    return trimmed.toLowerCase()
}

export async function updateBranchTheme(adminId, branchId, body = {}, actorBranchId = null) {
    const branch = await resolveAdminBranch(adminId, branchId, actorBranchId)
    const current = branch.customerTheme ?? {}

    branch.customerTheme = {
        preset:
            typeof body.preset === 'string' && body.preset.trim()
                ? body.preset.trim().slice(0, 40)
                : current.preset || 'classic',
        primaryColor: parseHexColor(body.primaryColor, 'Primary color', current.primaryColor || '#165823'),
        secondaryColor: parseHexColor(body.secondaryColor, 'Secondary color', current.secondaryColor || '#f59e0b'),
        backgroundColor: parseHexColor(body.backgroundColor, 'Background color', current.backgroundColor || '#f8fafc'),
        surfaceColor: parseHexColor(body.surfaceColor, 'Surface color', current.surfaceColor || '#ffffff'),
        textColor: parseHexColor(body.textColor, 'Text color', current.textColor || '#0f172a'),
    }

    await branch.save()
    return branch.toObject()
}

async function resolveSplashImage(nextUrl, previousUrl, adminId) {
    if (nextUrl === undefined) return { url: previousUrl ?? '', toDelete: null }
    if (!nextUrl) {
        return {
            url: '',
            toDelete: previousUrl?.startsWith('/uploads/') ? previousUrl : null,
        }
    }
    const trimmed = String(nextUrl).trim()
    if (trimmed.startsWith('data:image/')) {
        const saved = await saveBase64Image(trimmed, {
            folder: `admin/${adminId}/branches`,
            prefix: 'splash',
        })
        return {
            url: saved,
            toDelete:
                previousUrl?.startsWith('/uploads/') && previousUrl !== saved
                    ? previousUrl
                    : null,
        }
    }
    return {
        url: trimmed,
        toDelete:
            previousUrl?.startsWith('/uploads/') && previousUrl !== trimmed
                ? previousUrl
                : null,
    }
}

export async function updateBranchSplash(adminId, branchId, body = {}, actorBranchId = null) {
    const branch = await resolveAdminBranch(adminId, branchId, actorBranchId)
    const current = branch.splashScreen ?? {}

    const [logoRes, extraRes] = await Promise.all([
        resolveSplashImage(body.logoUrl, current.logoUrl, adminId),
        resolveSplashImage(body.extraImageUrl, current.extraImageUrl, adminId),
    ])

    branch.splashScreen = {
        enabled: body.enabled !== undefined ? Boolean(body.enabled) : current.enabled !== false,
        useMainBranchSplash:
            !branch.isMainBranch && body.useMainBranchSplash !== undefined
                ? Boolean(body.useMainBranchSplash)
                : Boolean(!branch.isMainBranch && current.useMainBranchSplash),
        header:
            body.header !== undefined
                ? String(body.header ?? '').trim().slice(0, 80)
                : current.header ?? 'Namaste & Welcome',
        heading:
            body.heading !== undefined
                ? String(body.heading ?? '').trim().slice(0, 120)
                : current.heading ?? '',
        logoUrl: logoRes.url,
        extraImageUrl: extraRes.url,
        quote:
            body.quote !== undefined
                ? String(body.quote ?? '').trim().slice(0, 220)
                : current.quote ?? 'Good food is the foundation of genuine happiness.',
        description:
            body.description !== undefined
                ? String(body.description ?? '').trim().slice(0, 300)
                : current.description ?? 'Freshly prepared dishes crafted for your table.',
        footer:
            body.footer !== undefined
                ? String(body.footer ?? '').trim().slice(0, 120)
                : current.footer ?? 'Tap below or wait a moment to explore the menu',
        floatingIcon:
            body.floatingIcon !== undefined
                ? String(body.floatingIcon ?? 'food').trim().slice(0, 30) || 'food'
                : current.floatingIcon ?? 'food',
        durationSeconds: Math.min(
            10,
            Math.max(1, Number(body.durationSeconds ?? current.durationSeconds) || 3),
        ),
    }

    await branch.save()

    await Promise.all([
        logoRes.toDelete ? deleteLocalUpload(logoRes.toDelete, adminId) : Promise.resolve(),
        extraRes.toDelete ? deleteLocalUpload(extraRes.toDelete, adminId) : Promise.resolve(),
    ])

    return branch.toObject()
}

/* ------------------------------------------------------------------ */
/* QR Print Studio: printable table-card design                        */
/* ------------------------------------------------------------------ */

const QR_DESIGN_UPLOAD_FOLDER = 'admin/qr-designs'
const QR_DESIGN_MAX_ELEMENTS = 60
const QR_DESIGN_MAX_JSON_BYTES = 200 * 1024
const QR_DESIGN_MAX_IMAGE_BYTES = 5 * 1024 * 1024

/** Generic, defensive clean-up of the free-form design JSON. */
function cleanDesignValue(value, depth = 0) {
    if (depth > 6) return undefined
    if (value === null) return null
    if (typeof value === 'boolean') return value
    if (typeof value === 'number') {
        if (!Number.isFinite(value)) return 0
        return Math.max(-100000, Math.min(100000, value))
    }
    if (typeof value === 'string') return value.slice(0, 600)
    if (Array.isArray(value)) {
        return value
            .slice(0, 100)
            .map((item) => cleanDesignValue(item, depth + 1))
            .filter((item) => item !== undefined)
    }
    if (typeof value === 'object') {
        const out = {}
        for (const [key, inner] of Object.entries(value)) {
            // Mongo-unsafe keys and prototype tricks are dropped.
            if (!key || key.includes('$') || key.includes('.') || key === '__proto__') continue
            if (key.length > 40) continue
            const cleaned = cleanDesignValue(inner, depth + 1)
            if (cleaned !== undefined) out[key] = cleaned
        }
        return out
    }
    return undefined
}

function isAllowedImageRef(url) {
    if (!url) return true
    return (
        url.startsWith('/uploads/') ||
        url.startsWith('/food/') ||
        /^https?:\/\//i.test(url) ||
        url.startsWith('data:image/')
    )
}

function collectDesignUploads(design) {
    const urls = new Set()
    if (!design || typeof design !== 'object') return urls
    const add = (u) => {
        if (
            typeof u === 'string' &&
            (u.startsWith(`/uploads/${QR_DESIGN_UPLOAD_FOLDER}/`) ||
                /^\/uploads\/admin\/[a-f\d]{24}\/qr-designs\//i.test(u))
        ) {
            urls.add(u)
        }
    }
    add(design.logoUrl)
    add(design.background?.imageUrl)
    if (Array.isArray(design.elements)) {
        for (const el of design.elements) add(el?.src)
    }
    return urls
}

async function persistDesignImage(value, adminId) {
    if (typeof value !== 'string') return ''
    const trimmed = value.trim()
    if (!trimmed) return ''
    if (!isAllowedImageRef(trimmed)) {
        throw new HttpError(400, 'Unsupported image reference in QR design.')
    }
    if (trimmed.startsWith('data:image/')) {
        // base64 payload is ~4/3 of the binary size
        if (trimmed.length * 0.75 > QR_DESIGN_MAX_IMAGE_BYTES) {
            throw new HttpError(400, 'Each QR design image must be 5 MB or smaller.')
        }
        return saveBase64Image(trimmed, {
            folder: adminId ? `admin/${adminId}/qr-designs` : QR_DESIGN_UPLOAD_FOLDER,
            prefix: 'qr',
        })
    }
    return trimmed.slice(0, 600)
}

export async function updateBranchQrDesign(adminId, branchId, body = {}, actorBranchId = null) {
    const branch = await resolveAdminBranch(adminId, branchId, actorBranchId)
    const previous = branch.qrPrintDesign ?? null

    // `design: null` resets the branch back to the default template.
    if (body.design === null) {
        branch.qrPrintDesign = null
        branch.markModified('qrPrintDesign')
        await branch.save()
        await Promise.all([...collectDesignUploads(previous)].map((u) => deleteLocalUpload(u, adminId)))
        return branch.toObject()
    }

    const raw = body.design
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        throw new HttpError(400, 'A QR design object is required.')
    }
    if (!Array.isArray(raw.elements)) {
        throw new HttpError(400, 'QR design must contain an elements list.')
    }
    if (raw.elements.length > QR_DESIGN_MAX_ELEMENTS) {
        throw new HttpError(400, `A QR design can have at most ${QR_DESIGN_MAX_ELEMENTS} elements.`)
    }

    // Only keep well-formed element objects; order is preserved from here on.
    const rawElements = raw.elements.filter(
        (el) => el && typeof el === 'object' && !Array.isArray(el) && typeof el.type === 'string',
    )

    // Pull image payloads out first so they don't count against the JSON budget.
    const logoSource = raw.logoUrl
    const bgSource = raw.background?.imageUrl
    const elementSources = rawElements.map((el) => (el.type === 'image' ? el.src : undefined))

    const stripped = {
        ...raw,
        logoUrl: '',
        background:
            raw.background && typeof raw.background === 'object' ? { ...raw.background, imageUrl: '' } : {},
        elements: rawElements.map((el) => (el.type === 'image' ? { ...el, src: '' } : el)),
    }

    if (Buffer.byteLength(JSON.stringify(stripped), 'utf8') > QR_DESIGN_MAX_JSON_BYTES) {
        throw new HttpError(400, 'QR design is too large.')
    }

    const design = cleanDesignValue(stripped)

    const [logoUrl, bgUrl, ...elementUrls] = await Promise.all([
        persistDesignImage(logoSource, adminId),
        persistDesignImage(bgSource, adminId),
        ...elementSources.map((src) => (src === undefined ? Promise.resolve(undefined) : persistDesignImage(src, adminId))),
    ])

    design.logoUrl = logoUrl
    design.background = { ...(design.background || {}), imageUrl: bgUrl }
    design.elements = (design.elements || []).map((el, i) =>
        el.type === 'image' ? { ...el, src: elementUrls[i] ?? '' } : el,
    )
    design.version = 1
    design.updatedAt = new Date().toISOString()

    branch.qrPrintDesign = design
    branch.markModified('qrPrintDesign')
    await branch.save()

    // Remove uploads that are no longer referenced by the design.
    const stillUsed = collectDesignUploads(design)
    const orphaned = [...collectDesignUploads(previous)].filter((u) => !stillUsed.has(u))
    await Promise.all(orphaned.map((u) => deleteLocalUpload(u, adminId)))

    return branch.toObject()
}

const VALID_PAYMENT_MODES = ['pay_at_desk', 'manual_upi', 'razorpay']
const VALID_NOTIFY_ROLES = [
    'owner',
    'branch_manager',
    'kitchen',
    'waiter',
    'cashier',
    'delivery',
    'host',
]

function sanitizeRoleList(raw, fallback) {
    if (!Array.isArray(raw)) return fallback
    const clean = Array.from(
        new Set(raw.filter((r) => VALID_NOTIFY_ROLES.includes(r))),
    )
    return clean
}

export async function updateBranchOrderSettings(
    adminId,
    branchId,
    body = {},
    actorBranchId = null,
) {
    const branch = await resolveAdminBranch(adminId, branchId, actorBranchId)
    const current = branch.orderSettings ?? {}
    const currentNotif = current.notifications ?? {}

    const currentModes =
        Array.isArray(current.paymentModes) && current.paymentModes.length > 0
            ? current.paymentModes.filter((m) => VALID_PAYMENT_MODES.includes(m))
            : [
                  VALID_PAYMENT_MODES.includes(current.paymentMode)
                      ? current.paymentMode
                      : 'pay_at_desk',
              ]

    let paymentModes = currentModes
    if (Array.isArray(body.paymentModes)) {
        paymentModes = Array.from(
            new Set(body.paymentModes.filter((m) => VALID_PAYMENT_MODES.includes(m))),
        )
        if (paymentModes.length === 0) {
            throw new HttpError(400, 'Select at least one payment option.')
        }
    } else if (VALID_PAYMENT_MODES.includes(body.paymentMode)) {
        paymentModes = [body.paymentMode]
    }
    const paymentMode = paymentModes[0]

    const upiId =
        body.upiId !== undefined
            ? String(body.upiId ?? '').trim().slice(0, 100)
            : current.upiId ?? ''

    if (paymentModes.includes('manual_upi') && !upiId) {
        throw new HttpError(400, 'UPI ID is required when Manual UPI Payment is enabled.')
    }

    branch.orderSettings = {
        orderingEnabled:
            body.orderingEnabled !== undefined
                ? Boolean(body.orderingEnabled)
                : current.orderingEnabled !== false,
        paymentMode,
        paymentModes,
        upiId,
        upiMerchantName:
            body.upiMerchantName !== undefined
                ? String(body.upiMerchantName ?? '').trim().slice(0, 100)
                : current.upiMerchantName ?? '',
        merchantPhone:
            body.merchantPhone !== undefined
                ? String(body.merchantPhone ?? '').trim().slice(0, 20)
                : current.merchantPhone ?? '',
        notifications: {
            orderCreatedRoles: sanitizeRoleList(
                body.notifications?.orderCreatedRoles,
                currentNotif.orderCreatedRoles ?? ['owner', 'branch_manager', 'kitchen', 'waiter'],
            ),
            orderCancelledRoles: sanitizeRoleList(
                body.notifications?.orderCancelledRoles,
                currentNotif.orderCancelledRoles ?? ['owner', 'branch_manager', 'kitchen', 'waiter'],
            ),
            paymentRoles: sanitizeRoleList(
                body.notifications?.paymentRoles,
                currentNotif.paymentRoles ?? ['owner', 'branch_manager', 'cashier', 'waiter'],
            ),
        },
    }

    await branch.save()
    return branch.toObject()
}

const AI_FALLBACK_THEMES = [
    {
        keywords: ['dark', 'night', 'lounge', 'bar', 'cocktail', 'neon', 'cyber', 'pub'],
        themeName: 'Midnight Lounge',
        rationale: 'Deep slate canvas with vibrant violet and neon pink accents for evening dining.',
        theme: {
            preset: 'ai',
            primaryColor: '#8b5cf6',
            secondaryColor: '#ec4899',
            backgroundColor: '#0f172a',
            surfaceColor: '#1e293b',
            textColor: '#f8fafc',
        },
    },
    {
        keywords: ['indian', 'tandoor', 'spice', 'spicy', 'mughlai', 'biryani', 'curry', 'royal'],
        themeName: 'Royal Spice & Saffron',
        rationale: 'Rich crimson and warm saffron tones inspired by traditional spice kitchens.',
        theme: {
            preset: 'ai',
            primaryColor: '#991b1b',
            secondaryColor: '#d97706',
            backgroundColor: '#fffbeb',
            surfaceColor: '#ffffff',
            textColor: '#27140d',
        },
    },
    {
        keywords: ['south', 'vegan', 'veg', 'leaf', 'green', 'organic', 'healthy', 'salad'],
        themeName: 'Botanical Fresh',
        rationale: 'Crisp banana-leaf green with warm brass accents and clean ivory cards.',
        theme: {
            preset: 'ai',
            primaryColor: '#15803d',
            secondaryColor: '#ca8a04',
            backgroundColor: '#f4fbf6',
            surfaceColor: '#ffffff',
            textColor: '#0f291e',
        },
    },
    {
        keywords: ['sea', 'coastal', 'fish', 'ocean', 'sushi', 'japanese', 'aqua'],
        themeName: 'Coastal Breeze',
        rationale: 'Refreshing ocean teal and sky blue on a clean seafoam background.',
        theme: {
            preset: 'ai',
            primaryColor: '#0f766e',
            secondaryColor: '#0284c7',
            backgroundColor: '#f0fdfa',
            surfaceColor: '#ffffff',
            textColor: '#0f2926',
        },
    },
    {
        keywords: ['cafe', 'coffee', 'bakery', 'dessert', 'latte', 'pastry', 'warm'],
        themeName: 'Artisan Roast',
        rationale: 'Espresso brown paired with caramel gold and creamy parchment surfaces.',
        theme: {
            preset: 'ai',
            primaryColor: '#78350f',
            secondaryColor: '#d97706',
            backgroundColor: '#fefce8',
            surfaceColor: '#ffffff',
            textColor: '#291808',
        },
    },
]

export async function generateBranchThemeWithAi(body = {}) {
    const branchName = typeof body.branchName === 'string' ? body.branchName.trim() : ''
    const cuisine = typeof body.cuisine === 'string' ? body.cuisine.trim() : ''
    const restaurantType = typeof body.restaurantType === 'string' ? body.restaurantType.trim() : ''
    const emotion = typeof body.emotion === 'string' ? body.emotion.trim() : ''
    const foodType = typeof body.foodType === 'string' ? body.foodType.trim() : ''
    const rawMode = typeof body.themeMode === 'string' ? body.themeMode.trim().toLowerCase() : 'light'
    const isDarkMode = rawMode.includes('dark')
    const themeModeLabel = isDarkMode ? 'Dark Mode' : 'Light Mode'
    const description = typeof body.description === 'string' ? body.description.trim() : ''
    const legacyPrompt = typeof body.prompt === 'string' ? body.prompt.trim() : ''

    // BUG-007: judge the user's answers, not the assembled prompt (it always has the brightness line).
    // branchName and themeMode are filled in by the app, so they do not count as answers.
    if (!(cuisine || restaurantType || emotion || foodType || description || legacyPrompt)) {
        throw new HttpError(400, 'Answer at least a few theme questions before generating.')
    }

    const combinedContext = [
        branchName && `Branch/Brand Name: ${branchName}`,
        cuisine && `Cuisine: ${cuisine}`,
        restaurantType && `Restaurant Type: ${restaurantType}`,
        emotion && `Desired Emotion/Vibe: ${emotion}`,
        foodType && `Food Type: ${foodType}`,
        `Theme Brightness Mode: ${themeModeLabel}`,
        description && `Additional Description: ${description}`,
        legacyPrompt && `Notes: ${legacyPrompt}`,
    ]
        .filter(Boolean)
        .join('\n')

    const modeConstraint = isDarkMode
        ? 'STRICT REQUIREMENT: Generate a DARK MODE palette. backgroundColor MUST be a dark color (luminance < 20%, e.g. #0f172a or #14110f), surfaceColor MUST be a slightly lighter dark card color (e.g. #1e293b), and textColor MUST be light (e.g. #f8fafc).'
        : 'STRICT REQUIREMENT: Generate a LIGHT MODE palette. backgroundColor MUST be a bright/soft light color (luminance > 85%, e.g. #f8fafc or #fffbeb), surfaceColor MUST be #ffffff or very light tint, and textColor MUST be dark (e.g. #0f172a).'

    const apiKey = process.env.GEMINI_API_KEY
    if (apiKey) {
        try {
            const model = process.env.GEMINI_DESCRIPTION_MODEL || 'gemini-3.5-flash-lite'
            const instruction =
                `You are a UI/UX brand designer for a restaurant QR menu app.\n` +
                `Generate an accessible, high-contrast 5-color hex palette tailored to this restaurant branch profile:\n\n` +
                `${combinedContext}\n\n` +
                `${modeConstraint}\n\n` +
                `Return ONLY valid JSON with exact keys:\n` +
                `{\n` +
                `  "themeName": "Short 2-4 word name",\n` +
                `  "rationale": "1 short sentence explaining how the colors match the cuisine, emotion, and ${themeModeLabel}",\n` +
                `  "primaryColor": "#xxxxxx",\n` +
                `  "secondaryColor": "#xxxxxx",\n` +
                `  "backgroundColor": "#xxxxxx",\n` +
                `  "surfaceColor": "#xxxxxx",\n` +
                `  "textColor": "#xxxxxx"\n` +
                `}\n` +
                `Ensure textColor has strong readable contrast against both backgroundColor and surfaceColor.`

            const res = await fetch(
                `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        contents: [{ parts: [{ text: instruction }] }],
                        generationConfig: {
                            temperature: 0.7,
                            maxOutputTokens: 250,
                        },
                    }),
                },
            )

            if (res.ok) {
                const data = await res.json()
                const rawText =
                    data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || ''
                const jsonMatch = rawText.match(/\{[\s\S]*\}/)
                if (jsonMatch) {
                    const parsed = JSON.parse(jsonMatch[0])
                    if (
                        HEX_COLOR_PATTERN.test(parsed.primaryColor) &&
                        HEX_COLOR_PATTERN.test(parsed.secondaryColor) &&
                        HEX_COLOR_PATTERN.test(parsed.backgroundColor) &&
                        HEX_COLOR_PATTERN.test(parsed.surfaceColor) &&
                        HEX_COLOR_PATTERN.test(parsed.textColor)
                    ) {
                        return {
                            themeName: String(parsed.themeName || 'AI Custom Theme').slice(0, 50),
                            rationale: String(parsed.rationale || '').slice(0, 180),
                            source: 'gemini',
                            theme: {
                                preset: 'ai',
                                primaryColor: parsed.primaryColor.toLowerCase(),
                                secondaryColor: parsed.secondaryColor.toLowerCase(),
                                backgroundColor: parsed.backgroundColor.toLowerCase(),
                                surfaceColor: parsed.surfaceColor.toLowerCase(),
                                textColor: parsed.textColor.toLowerCase(),
                            },
                        }
                    }
                }
            }
        } catch {
            // Fall through to smart keyword palette
        }
    }

    const lower = combinedContext.toLowerCase()
    const matched =
        AI_FALLBACK_THEMES.find((entry) =>
            entry.keywords.some((kw) => lower.includes(kw)),
        ) || AI_FALLBACK_THEMES[1]

    const baseTheme = matched.theme
    const resolvedTheme = isDarkMode
        ? {
              preset: 'ai',
              primaryColor: baseTheme.primaryColor,
              secondaryColor: baseTheme.secondaryColor,
              backgroundColor: '#0f172a',
              surfaceColor: '#1e293b',
              textColor: '#f8fafc',
          }
        : {
              preset: 'ai',
              primaryColor: baseTheme.primaryColor,
              secondaryColor: baseTheme.secondaryColor,
              backgroundColor:
                  baseTheme.backgroundColor === '#0f172a' ? '#f8fafc' : baseTheme.backgroundColor,
              surfaceColor:
                  baseTheme.surfaceColor === '#1e293b' ? '#ffffff' : baseTheme.surfaceColor,
              textColor:
                  baseTheme.textColor === '#f8fafc' ? '#0f172a' : baseTheme.textColor,
          }

    return {
        themeName: `${matched.themeName} (${themeModeLabel})`,
        rationale: matched.rationale,
        source: 'smart-fallback',
        theme: resolvedTheme,
    }
}

export async function verifyTableGeofence(adminId, body = {}) {
    const { qrToken, latitude, longitude } = body
    const table = await Table.findOne({ adminId, qrToken })
    if (!table) throw new HttpError(404, 'QR code not found.')

    const branch = await Branch.findById(table.branchId).lean()
    if (!branch) throw new HttpError(404, 'Branch not found.')

    if (table.orderType === 'takeaway') {
        return {
            allowed: true,
            orderType: table.orderType,
            tableNumber: table.tableNumber,
            geofenceEnabled: false,
            distanceMeters: 0,
        }
    }

    if (
        branch.geofence?.latitude == null ||
        branch.geofence?.longitude == null
    ) {
        throw new HttpError(
            403,
            'Restaurant geo-fence is not configured yet. Please contact staff.',
        )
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
