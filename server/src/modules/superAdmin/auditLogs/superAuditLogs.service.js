import mongoose from 'mongoose'
import SuperAdmin from '../../../models/superAdmin/superAdmin.model.js'
import SuperAuditLog, {
    AUDIT_CATEGORIES,
    AUDIT_SEVERITIES,
    AUDIT_STATUSES,
} from '../../../models/superAdmin/superAuditLog.model.js'
import { redactSecrets } from '../../../utils/redactSecrets.js'

function extractRequestMeta(request) {
    if (!request) return { ipAddress: '', userAgent: '' }
    const forwarded = request.headers?.['x-forwarded-for']
    const rawIp =
        (typeof forwarded === 'string' && forwarded.split(',')[0]?.trim()) ||
        request.ip ||
        request.socket?.remoteAddress ||
        ''
    const ipAddress = String(rawIp).replace(/^::ffff:/, '').slice(0, 100)
    const userAgent = String(request.headers?.['user-agent'] || '').slice(0, 400)
    return { ipAddress, userAgent }
}

/**
 * Record an immutable audit log entry for super-admin actions.
 * Never throws so primary operations cannot fail due to audit persistence.
 */
export async function recordSuperAuditLog({
    request = null,
    actor = null,
    action,
    category = 'system',
    severity = 'info',
    status = 'success',
    targetType = '',
    targetId = '',
    targetLabel = '',
    summary,
    metadata = null,
}) {
    try {
        const resolvedActor = actor || request?.superAdmin || null
        let actorId = resolvedActor?._id || resolvedActor?.id || null
        let actorName = resolvedActor?.name || ''
        let actorEmail = resolvedActor?.email || ''
        const actorRole = resolvedActor?.role || 'superAdmin'

        if (actorId && (!actorName || !actorEmail)) {
            const doc = await SuperAdmin.findById(actorId)
                .select('name email role')
                .lean()
            if (doc) {
                actorName = actorName || doc.name || ''
                actorEmail = actorEmail || doc.email || ''
            }
        }

        const { ipAddress, userAgent } = extractRequestMeta(request)

        const entry = await SuperAuditLog.create({
            actorId: mongoose.isValidObjectId(actorId) ? actorId : null,
            actorName: actorName || actorEmail || 'Super Admin',
            actorEmail,
            actorRole,
            action: String(action || 'system.event').slice(0, 100),
            category: AUDIT_CATEGORIES.includes(category) ? category : 'system',
            severity: AUDIT_SEVERITIES.includes(severity) ? severity : 'info',
            status: AUDIT_STATUSES.includes(status) ? status : 'success',
            targetType: String(targetType || '').slice(0, 60),
            targetId: targetId ? String(targetId).slice(0, 120) : '',
            targetLabel: String(targetLabel || '').slice(0, 200),
            summary: String(summary || action || 'Action recorded').slice(0, 500),
            // BUG-014: passwords, tokens, PINs etc. never reach the audit log.
            metadata: metadata == null ? null : redactSecrets(metadata),
            ipAddress,
            userAgent,
        })

        return entry.toClient()
    } catch (error) {
        console.error('[SuperAuditLog] Failed to record audit entry:', error?.message)
        return null
    }
}

function buildFilterQuery(query = {}) {
    const filter = {}

    if (query.category && AUDIT_CATEGORIES.includes(query.category)) {
        filter.category = query.category
    }
    if (query.severity && AUDIT_SEVERITIES.includes(query.severity)) {
        filter.severity = query.severity
    }
    if (query.status && AUDIT_STATUSES.includes(query.status)) {
        filter.status = query.status
    }
    if (query.action && typeof query.action === 'string' && query.action.trim()) {
        filter.action = query.action.trim()
    }
    if (query.actorId && mongoose.isValidObjectId(query.actorId)) {
        filter.actorId = query.actorId
    }

    if (query.fromDate || query.toDate) {
        const createdAt = {}
        if (query.fromDate) {
            const from = new Date(query.fromDate)
            if (!Number.isNaN(from.getTime())) createdAt.$gte = from
        }
        if (query.toDate) {
            const to = new Date(query.toDate)
            if (!Number.isNaN(to.getTime())) {
                to.setHours(23, 59, 59, 999)
                createdAt.$lte = to
            }
        }
        if (Object.keys(createdAt).length > 0) {
            filter.createdAt = createdAt
        }
    }

    if (query.search && typeof query.search === 'string' && query.search.trim()) {
        const escaped = query.search
            .trim()
            .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        const regex = new RegExp(escaped, 'i')
        filter.$or = [
            { action: regex },
            { summary: regex },
            { actorName: regex },
            { actorEmail: regex },
            { targetLabel: regex },
            { targetId: regex },
            { ipAddress: regex },
        ]
    }

    return filter
}

export async function listAuditLogs(query = {}) {
    const page = Math.max(1, Number.parseInt(query.page, 10) || 1)
    const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 20))
    const sortOrder = query.sortOrder === 'asc' ? 1 : -1

    const filter = buildFilterQuery(query)
    const todayStart = new Date()
    todayStart.setHours(0, 0, 0, 0)

    const [
        total,
        rows,
        allTimeTotal,
        todayCount,
        warningOrCriticalCount,
        authCount,
    ] = await Promise.all([
        SuperAuditLog.countDocuments(filter),
        SuperAuditLog.find(filter)
            .sort({ createdAt: sortOrder, _id: sortOrder })
            .skip((page - 1) * limit)
            .limit(limit),
        SuperAuditLog.countDocuments({}),
        SuperAuditLog.countDocuments({ createdAt: { $gte: todayStart } }),
        SuperAuditLog.countDocuments({
            severity: { $in: ['warning', 'critical'] },
        }),
        SuperAuditLog.countDocuments({ category: 'auth' }),
    ])

    const totalPages = Math.max(1, Math.ceil(total / limit))

    return {
        logs: rows.map((row) => row.toClient()),
        pagination: {
            page,
            limit,
            total,
            totalPages,
            hasPrev: page > 1,
            hasNext: page < totalPages,
        },
        summary: {
            allTimeTotal,
            todayCount,
            warningOrCriticalCount,
            authCount,
        },
    }
}

export async function getAuditLog(id) {
    if (!mongoose.isValidObjectId(id)) {
        throw Object.assign(new Error('Invalid audit log ID.'), { statusCode: 400 })
    }
    const log = await SuperAuditLog.findById(id)
    if (!log) {
        throw Object.assign(new Error('Audit log entry not found.'), {
            statusCode: 404,
        })
    }
    return log.toClient()
}

// Spreadsheets run a cell that starts with = + - @ (or a tab / CR before them) as a formula.
const FORMULA_START = /^[=+\-@\t\r]/

export function escapeCsvCell(value) {
    let str = value == null ? '' : String(value)
    // BUG-015: a leading ' makes Excel / Sheets show the text instead of running it.
    if (FORMULA_START.test(str)) str = `'${str}`
    if (/[",\n\r]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`
    }
    return str
}

export async function exportAuditLogsCsv(query = {}) {
    const filter = buildFilterQuery(query)
    const rows = await SuperAuditLog.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .limit(2000)

    const headers = [
        'Timestamp',
        'Actor Name',
        'Actor Email',
        'Category',
        'Action',
        'Severity',
        'Status',
        'Target Type',
        'Target ID',
        'Target Label',
        'Summary',
        'IP Address',
    ]

    const lines = [headers.map(escapeCsvCell).join(',')]
    for (const row of rows) {
        lines.push(
            [
                row.createdAt ? new Date(row.createdAt).toISOString() : '',
                row.actorName,
                row.actorEmail,
                row.category,
                row.action,
                row.severity,
                row.status,
                row.targetType,
                row.targetId,
                row.targetLabel,
                row.summary,
                row.ipAddress,
            ]
                .map(escapeCsvCell)
                .join(','),
        )
    }

    return lines.join('\r\n')
}
