import Admin from '../../../models/admin/admin.model.js'
import Branch from '../../../models/admin/branch.model.js'
import Order from '../../../models/admin/order.model.js'
import Plan from '../../../models/superAdmin/plans.model.js'
import SuperAuditLog from '../../../models/superAdmin/superAuditLog.model.js'
import SupportThread from '../../../models/support/supportThread.model.js'
import { HttpError } from '../../../utils/http.js'

/**
 * Platform-wide overview for the Super Admin dashboard.
 *
 * Every number is computed from live collections: tenants (Admin), their
 * branches and orders, subscriptions (embedded on Admin), support threads
 * and the audit log. Daily buckets use the platform timezone below.
 */

const TIMEZONE = 'Asia/Kolkata'
const ALLOWED_RANGES = [7, 30, 90]
const DAY_MS = 24 * 60 * 60 * 1000

function parseRange(value) {
    if (value === undefined) return 30
    const days = Number.parseInt(value, 10)
    if (!ALLOWED_RANGES.includes(days)) {
        throw new HttpError(400, `"days" must be one of ${ALLOWED_RANGES.join(', ')}.`)
    }
    return days
}

/** YYYY-MM-DD of `date` in the platform timezone (matches $dateToString). */
function dayKey(date) {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: TIMEZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(date)
}

function buildDayKeys(days, now) {
    const keys = []
    for (let i = days - 1; i >= 0; i -= 1) {
        keys.push(dayKey(new Date(now.getTime() - i * DAY_MS)))
    }
    return keys
}

/** Percent change from `previous` to `current`; null when there is no baseline. */
function percentChange(current, previous) {
    if (!previous) return current ? null : 0
    return Math.round(((current - previous) / previous) * 1000) / 10
}

const dayBucket = {
    $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: TIMEZONE },
}

const BILLABLE_ORDER = { status: { $ne: 'cancelled' }, paymentStatus: 'paid' }

async function orderStats(from, to) {
    const [row] = await Order.aggregate([
        { $match: { createdAt: { $gte: from, $lt: to }, ...BILLABLE_ORDER } },
        { $group: { _id: null, gmv: { $sum: '$totalAmount' }, orders: { $sum: 1 } } },
    ])
    return { gmv: row?.gmv ?? 0, orders: row?.orders ?? 0 }
}

export async function getDashboardOverview(query = {}) {
    const days = parseRange(query.days)
    const now = new Date()
    const periodStart = new Date(now.getTime() - days * DAY_MS)
    const previousStart = new Date(periodStart.getTime() - days * DAY_MS)
    const inSevenDays = new Date(now.getTime() + 7 * DAY_MS)

    const [
        tenantStatusRows,
        onboardedCount,
        signupsCurrent,
        signupsPrevious,
        subscriptionRows,
        planRows,
        branchRows,
        ordersCurrent,
        ordersPrevious,
        signupTrendRows,
        orderTrendRows,
        topRestaurantRows,
        supportRow,
        recentSignups,
        trialsEnding,
        recentActivity,
        activeSubscribers,
        plans,
    ] = await Promise.all([
        Admin.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
        Admin.countDocuments({ 'onboarding.isComplete': true }),
        Admin.countDocuments({ createdAt: { $gte: periodStart, $lt: now } }),
        Admin.countDocuments({ createdAt: { $gte: previousStart, $lt: periodStart } }),
        Admin.aggregate([{ $group: { _id: '$subscription.status', count: { $sum: 1 } } }]),
        Admin.aggregate([
            { $match: { 'subscription.status': { $in: ['trial', 'active', 'past_due'] } } },
            {
                $group: {
                    _id: { $ifNull: ['$subscription.planName', ''] },
                    count: { $sum: 1 },
                },
            },
            { $sort: { count: -1 } },
        ]),
        Branch.aggregate([{ $group: { _id: null, count: { $sum: 1 } } }]),
        orderStats(periodStart, now),
        orderStats(previousStart, periodStart),
        Admin.aggregate([
            { $match: { createdAt: { $gte: periodStart, $lt: now } } },
            { $group: { _id: dayBucket, count: { $sum: 1 } } },
        ]),
        Order.aggregate([
            { $match: { createdAt: { $gte: periodStart, $lt: now }, ...BILLABLE_ORDER } },
            {
                $group: {
                    _id: dayBucket,
                    gmv: { $sum: '$totalAmount' },
                    orders: { $sum: 1 },
                },
            },
        ]),
        Order.aggregate([
            { $match: { createdAt: { $gte: periodStart, $lt: now }, ...BILLABLE_ORDER } },
            {
                $group: {
                    _id: '$adminId',
                    gmv: { $sum: '$totalAmount' },
                    orders: { $sum: 1 },
                },
            },
            { $sort: { gmv: -1 } },
            { $limit: 5 },
            {
                $lookup: {
                    from: 'admins',
                    localField: '_id',
                    foreignField: '_id',
                    as: 'admin',
                    pipeline: [
                        { $project: { name: 1, email: 1, 'restaurant.name': 1, 'restaurant.city': 1, 'subscription.planName': 1 } },
                    ],
                },
            },
            { $unwind: { path: '$admin', preserveNullAndEmptyArrays: true } },
        ]),
        SupportThread.aggregate([
            {
                $group: {
                    _id: null,
                    open: { $sum: { $cond: [{ $eq: ['$status', 'open'] }, 1, 0] } },
                    unread: { $sum: '$unreadBySuperAdmin' },
                    awaitingReply: {
                        $sum: {
                            $cond: [
                                {
                                    $and: [
                                        { $eq: ['$status', 'open'] },
                                        { $eq: ['$lastSender', 'admin'] },
                                    ],
                                },
                                1,
                                0,
                            ],
                        },
                    },
                },
            },
        ]),
        Admin.find({})
            .sort({ createdAt: -1 })
            .limit(6)
            .select('name email phone restaurant.name restaurant.city status onboarding.isComplete subscription.planName subscription.status createdAt')
            .lean(),
        Admin.find({
            'subscription.status': 'trial',
            'subscription.trialEndsAt': { $gte: now, $lte: inSevenDays },
        })
            .sort({ 'subscription.trialEndsAt': 1 })
            .limit(6)
            .select('name email restaurant.name subscription.planName subscription.trialEndsAt')
            .lean(),
        SuperAuditLog.find({})
            .sort({ createdAt: -1 })
            .limit(6)
            .select('actorName action category severity status summary createdAt')
            .lean(),
        Admin.find({ 'subscription.status': 'active' })
            .select('subscription.planId subscription.billingCycle')
            .lean(),
        Plan.find({}).select('name pricing currency isActive').lean(),
    ])

    /* Tenants */
    const tenantsByStatus = { active: 0, pending: 0, suspended: 0 }
    for (const row of tenantStatusRows) {
        if (row._id in tenantsByStatus) tenantsByStatus[row._id] = row.count
    }
    const totalTenants = Object.values(tenantsByStatus).reduce((a, b) => a + b, 0)

    /* Subscriptions */
    const subscriptionsByStatus = { none: 0, trial: 0, active: 0, past_due: 0, cancelled: 0 }
    for (const row of subscriptionRows) {
        const key = row._id ?? 'none'
        if (key in subscriptionsByStatus) subscriptionsByStatus[key] += row.count
    }

    /* MRR: active paid subscriptions, yearly plans spread over 12 months. */
    const planById = new Map(plans.map((plan) => [String(plan._id), plan]))
    let mrr = 0
    for (const admin of activeSubscribers) {
        const plan = planById.get(String(admin.subscription?.planId))
        if (!plan) continue
        const cycle = admin.subscription?.billingCycle
        if (cycle === 'monthly') mrr += plan.pricing?.monthly ?? 0
        else if (cycle === 'yearly') mrr += (plan.pricing?.yearly ?? 0) / 12
    }
    mrr = Math.round(mrr)

    /* Trends, filled with zeros for days with no activity. */
    const signupsByDay = new Map(signupTrendRows.map((row) => [row._id, row.count]))
    const ordersByDay = new Map(orderTrendRows.map((row) => [row._id, row]))
    const trend = buildDayKeys(days, now).map((date) => ({
        date,
        signups: signupsByDay.get(date) ?? 0,
        gmv: Math.round(ordersByDay.get(date)?.gmv ?? 0),
        orders: ordersByDay.get(date)?.orders ?? 0,
    }))

    const support = supportRow[0] ?? { open: 0, unread: 0, awaitingReply: 0 }

    return {
        range: { days, from: periodStart, to: now, timezone: TIMEZONE },
        kpis: {
            tenants: {
                total: totalTenants,
                ...tenantsByStatus,
                onboarded: onboardedCount,
            },
            signups: {
                current: signupsCurrent,
                previous: signupsPrevious,
                change: percentChange(signupsCurrent, signupsPrevious),
            },
            branches: branchRows[0]?.count ?? 0,
            gmv: {
                current: Math.round(ordersCurrent.gmv),
                previous: Math.round(ordersPrevious.gmv),
                change: percentChange(ordersCurrent.gmv, ordersPrevious.gmv),
            },
            orders: {
                current: ordersCurrent.orders,
                previous: ordersPrevious.orders,
                change: percentChange(ordersCurrent.orders, ordersPrevious.orders),
            },
            mrr,
            arr: mrr * 12,
            payingSubscribers: subscriptionsByStatus.active,
        },
        subscriptions: subscriptionsByStatus,
        planDistribution: planRows.map((row) => ({
            plan: row._id || 'Unassigned',
            count: row.count,
        })),
        trend,
        topRestaurants: topRestaurantRows.map((row) => ({
            id: String(row._id),
            name: row.admin?.restaurant?.name || row.admin?.name || 'Unknown restaurant',
            owner: row.admin?.name || row.admin?.email || '',
            city: row.admin?.restaurant?.city || '',
            plan: row.admin?.subscription?.planName || '',
            gmv: Math.round(row.gmv),
            orders: row.orders,
        })),
        support: {
            open: support.open,
            unread: support.unread,
            awaitingReply: support.awaitingReply,
        },
        recentSignups: recentSignups.map((admin) => ({
            id: String(admin._id),
            name: admin.name || '',
            contact: admin.email || admin.phone || '',
            restaurant: admin.restaurant?.name || '',
            city: admin.restaurant?.city || '',
            status: admin.status,
            onboarded: Boolean(admin.onboarding?.isComplete),
            plan: admin.subscription?.planName || '',
            subscriptionStatus: admin.subscription?.status || 'none',
            createdAt: admin.createdAt,
        })),
        trialsEndingSoon: trialsEnding.map((admin) => ({
            id: String(admin._id),
            name: admin.restaurant?.name || admin.name || admin.email || '',
            plan: admin.subscription?.planName || '',
            trialEndsAt: admin.subscription?.trialEndsAt,
        })),
        recentActivity: recentActivity.map((log) => ({
            id: String(log._id),
            actorName: log.actorName,
            action: log.action,
            category: log.category,
            severity: log.severity,
            status: log.status,
            summary: log.summary || log.action,
            createdAt: log.createdAt,
        })),
    }
}
