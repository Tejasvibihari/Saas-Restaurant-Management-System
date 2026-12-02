import Admin from '../../../models/admin/admin.model.js'
import {
    assertObjectId,
    escapeRegExp,
    HttpError,
    parseBooleanQuery,
    parseStringQuery,
} from '../../../utils/http.js'

const VALID_STATUSES = ['active', 'pending', 'suspended']
const VALID_PROVIDERS = ['local', 'google']
const VALID_SUBSCRIPTION_STATUSES = ['none', 'trial', 'active', 'past_due', 'cancelled']

const SORT_FIELD_MAP = {
    createdAt: 'createdAt',
    name: 'name',
    email: 'email',
    status: 'status',
    lastLoginAt: 'lastLoginAt',
    subscriptionStatus: 'subscription.status',
}

function parsePositiveInt(value, fallback, { min = 1, max = 100 } = {}) {
    if (value === undefined || value === '') return fallback
    const parsed = Number(value)
    if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
        throw new HttpError(400, `Expected an integer between ${min} and ${max}.`)
    }
    return parsed
}

export async function listUsers(query = {}) {
    const search = parseStringQuery(query.search, 'search')
    const status = parseStringQuery(query.status, 'status')
    const provider = parseStringQuery(query.provider, 'provider')
    const subscriptionStatus = parseStringQuery(
        query.subscriptionStatus,
        'subscriptionStatus',
    )
    const verified = parseBooleanQuery(query.verified, 'verified')

    const sortKey = parseStringQuery(query.sortBy, 'sortBy') || 'createdAt'
    const sortOrder = parseStringQuery(query.sortOrder, 'sortOrder') || 'desc'

    if (!Object.hasOwn(SORT_FIELD_MAP, sortKey)) {
        throw new HttpError(400, `Invalid sortBy field "${sortKey}".`)
    }
    if (!['asc', 'desc'].includes(sortOrder)) {
        throw new HttpError(400, 'sortOrder must be "asc" or "desc".')
    }

    const page = parsePositiveInt(query.page, 1, { min: 1, max: 10000 })
    const limit = parsePositiveInt(query.limit, 10, { min: 1, max: 100 })

    const filter = {}

    if (search) {
        const rx = new RegExp(escapeRegExp(search), 'i')
        filter.$or = [
            { name: rx },
            { email: rx },
            { phone: rx },
            { 'subscription.planName': rx },
        ]
    }

    if (status && status !== 'all') {
        if (!VALID_STATUSES.includes(status)) {
            throw new HttpError(400, `Invalid status "${status}".`)
        }
        filter.status = status
    }

    if (provider && provider !== 'all') {
        if (!VALID_PROVIDERS.includes(provider)) {
            throw new HttpError(400, `Invalid provider "${provider}".`)
        }
        filter.authProviders = provider
    }

    if (subscriptionStatus && subscriptionStatus !== 'all') {
        if (!VALID_SUBSCRIPTION_STATUSES.includes(subscriptionStatus)) {
            throw new HttpError(
                400,
                `Invalid subscriptionStatus "${subscriptionStatus}".`,
            )
        }
        filter['subscription.status'] = subscriptionStatus
    }

    if (verified !== undefined) {
        if (verified) {
            filter.$and = [
                ...(filter.$and ?? []),
                { $or: [{ emailVerified: true }, { phoneVerified: true }] },
            ]
        } else {
            filter.emailVerified = false
            filter.phoneVerified = false
        }
    }

    const dbSortField = SORT_FIELD_MAP[sortKey]
    const sortDir = sortOrder === 'asc' ? 1 : -1
    const sort = { [dbSortField]: sortDir, _id: sortDir }

    const skip = (page - 1) * limit
    const [admins, total] = await Promise.all([
        Admin.find(filter).sort(sort).skip(skip).limit(limit),
        Admin.countDocuments(filter),
    ])

    const totalPages = Math.max(1, Math.ceil(total / limit))

    return {
        users: admins.map((admin) => admin.toPublic()),
        pagination: {
            page,
            limit,
            total,
            totalPages,
            hasPrev: page > 1,
            hasNext: page < totalPages,
        },
    }
}

export async function getUser(id) {
    assertObjectId(id, 'user id')
    const admin = await Admin.findById(id)
    if (!admin) {
        throw new HttpError(404, 'User not found.')
    }
    return admin.toPublic()
}

export async function updateUserStatus(id, status) {
    assertObjectId(id, 'user id')
    if (typeof status !== 'string' || !VALID_STATUSES.includes(status)) {
        throw new HttpError(400, 'Status must be "active", "pending", or "suspended".')
    }

    const admin = await Admin.findByIdAndUpdate(
        id,
        { $set: { status } },
        { new: true, runValidators: true },
    )
    if (!admin) {
        throw new HttpError(404, 'User not found.')
    }

    return admin.toPublic()
}
