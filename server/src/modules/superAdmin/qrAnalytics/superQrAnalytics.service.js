import mongoose from 'mongoose'
import Admin from '../../../models/admin/admin.model.js'
import QrEvent, { QR_EVENT_TYPES } from '../../../models/admin/qrEvent.model.js'
import { assertObjectId, HttpError } from '../../../utils/http.js'

/**
 * QR menu analytics for the super admin: scans per day, unique visitors and
 * what customers did after scanning, for the platform or one restaurant.
 *
 * Days are whole calendar days in the platform timezone; "today" is partial, so
 * the previous period is cut at the same time of day to compare like with like.
 */

const TIMEZONE = 'Asia/Kolkata'
const UTC_OFFSET = '+05:30'
const ALLOWED_RANGES = [7, 30, 90]
const DAY_MS = 24 * 60 * 60 * 1000
const MAX_RESTAURANTS = 100
const TOP_LIMIT = 10

function parseRange(value) {
    if (value === undefined) return 30
    const days = Number(value)
    if (!ALLOWED_RANGES.includes(days)) {
        throw new HttpError(400, `"days" must be one of ${ALLOWED_RANGES.join(', ')}.`)
    }
    return days
}

const dayFormat = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
})

/** Percent change from `previous` to `current`; null when there is no baseline. */
function percentChange(current, previous) {
    if (!previous) return current ? null : 0
    return Math.round(((current - previous) / previous) * 1000) / 10
}

const countIf = (type) => ({ $sum: { $cond: [{ $eq: ['$type', type] }, '$events', 0] } })

/** { scan: { events, visitors }, dish_view: … } for the matched events. */
async function totalsByType(match) {
    const rows = await QrEvent.aggregate([
        { $match: match },
        { $group: { _id: { type: '$type', visitorId: '$visitorId' }, events: { $sum: 1 } } },
        { $group: { _id: '$_id.type', events: { $sum: '$events' }, visitors: { $sum: 1 } } },
    ])
    const totals = Object.fromEntries(
        QR_EVENT_TYPES.map((type) => [type, { events: 0, visitors: 0 }]),
    )
    for (const row of rows) {
        totals[row._id] = { events: row.events, visitors: row.visitors }
    }
    return totals
}

/** Scans and unique scanning visitors, grouped by `key`. */
function scansBy(match, key) {
    return [
        { $match: { ...match, type: 'scan' } },
        { $group: { _id: { key, visitorId: '$visitorId' }, scans: { $sum: 1 } } },
        { $group: { _id: '$_id.key', scans: { $sum: '$scans' }, visitors: { $sum: 1 } } },
    ]
}

const lookupRestaurant = (localField) => [
    {
        $lookup: {
            from: 'admins',
            localField,
            foreignField: '_id',
            as: 'admin',
            pipeline: [{ $project: { name: 1, 'restaurant.name': 1, 'restaurant.city': 1 } }],
        },
    },
    { $unwind: { path: '$admin', preserveNullAndEmptyArrays: true } },
]

const restaurantName = (admin) =>
    admin?.restaurant?.name || admin?.name || 'Unknown restaurant'

export async function getQrAnalytics(query = {}) {
    const days = parseRange(query.days)

    let restaurant = null
    if (query.restaurantId !== undefined) {
        assertObjectId(query.restaurantId, 'restaurantId')
        const admin = await Admin.findById(query.restaurantId).select('name restaurant.name').lean()
        if (!admin) throw new HttpError(404, 'Restaurant not found.')
        restaurant = { id: String(admin._id), name: restaurantName(admin) }
    }
    const scope = restaurant ? { adminId: new mongoose.Types.ObjectId(restaurant.id) } : {}

    const now = new Date()
    const dayKeys = Array.from({ length: days }, (_, i) =>
        dayFormat.format(new Date(now.getTime() - (days - 1 - i) * DAY_MS)),
    )
    const from = new Date(`${dayKeys[0]}T00:00:00${UTC_OFFSET}`)
    const shift = days * DAY_MS
    const current = { ...scope, createdAt: { $gte: from, $lte: now } }
    const previous = {
        ...scope,
        createdAt: {
            $gte: new Date(from.getTime() - shift),
            $lte: new Date(now.getTime() - shift),
        },
    }

    const [totals, previousTotals, dayRows, hourRows, restaurantRows, tableRows, dishRows] =
        await Promise.all([
            totalsByType(current),
            totalsByType(previous),
            QrEvent.aggregate(
                scansBy(current, {
                    $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: TIMEZONE },
                }),
            ),
            QrEvent.aggregate(
                scansBy(current, { $hour: { date: '$createdAt', timezone: TIMEZONE } }),
            ),
            QrEvent.aggregate([
                { $match: current },
                {
                    $group: {
                        _id: { adminId: '$adminId', visitorId: '$visitorId', type: '$type' },
                        events: { $sum: 1 },
                        lastAt: { $max: '$createdAt' },
                    },
                },
                {
                    $group: {
                        _id: '$_id.adminId',
                        scans: { $sum: { $cond: [{ $eq: ['$_id.type', 'scan'] }, '$events', 0] } },
                        visitors: { $sum: { $cond: [{ $eq: ['$_id.type', 'scan'] }, 1, 0] } },
                        orders: {
                            $sum: { $cond: [{ $eq: ['$_id.type', 'order_placed'] }, '$events', 0] },
                        },
                        lastActivityAt: { $max: '$lastAt' },
                    },
                },
                { $sort: { scans: -1, _id: 1 } },
                { $limit: MAX_RESTAURANTS },
                ...lookupRestaurant('_id'),
            ]),
            QrEvent.aggregate([
                { $match: { ...current, type: 'scan' } },
                { $sort: { createdAt: 1 } },
                {
                    $group: {
                        _id: '$tableId',
                        scans: { $sum: 1 },
                        adminId: { $last: '$adminId' },
                        orderType: { $last: '$orderType' },
                        tableNumber: { $last: '$tableNumber' },
                        branchId: { $last: '$branchId' },
                    },
                },
                { $sort: { scans: -1, _id: 1 } },
                { $limit: TOP_LIMIT },
                ...lookupRestaurant('adminId'),
                {
                    $lookup: {
                        from: 'branches',
                        localField: 'branchId',
                        foreignField: '_id',
                        as: 'branch',
                        pipeline: [{ $project: { name: 1 } }],
                    },
                },
            ]),
            QrEvent.aggregate([
                { $match: { ...current, menuItemId: { $exists: true } } },
                { $group: { _id: { dish: '$menuItemId', type: '$type' }, events: { $sum: 1 }, adminId: { $first: '$adminId' } } },
                { $set: { type: '$_id.type' } },
                {
                    $group: {
                        _id: '$_id.dish',
                        adminId: { $first: '$adminId' },
                        views: countIf('dish_view'),
                        adds: countIf('add_to_cart'),
                        total: { $sum: '$events' },
                    },
                },
                { $sort: { total: -1, _id: 1 } },
                { $limit: TOP_LIMIT },
                ...lookupRestaurant('adminId'),
                {
                    $lookup: {
                        from: 'menu_items',
                        localField: '_id',
                        foreignField: '_id',
                        as: 'dish',
                        pipeline: [{ $project: { name: 1 } }],
                    },
                },
            ]),
        ])

    const scansByDay = new Map(dayRows.map((row) => [row._id, row]))
    const scansByHour = new Map(hourRows.map((row) => [row._id, row.scans]))
    const trend = dayKeys.map((date) => ({
        date,
        scans: scansByDay.get(date)?.scans ?? 0,
        visitors: scansByDay.get(date)?.visitors ?? 0,
    }))
    const metric = (type, field) => ({
        current: totals[type][field],
        previous: previousTotals[type][field],
        change: percentChange(totals[type][field], previousTotals[type][field]),
    })

    return {
        range: { days, from, to: now, timezone: TIMEZONE },
        restaurant,
        kpis: {
            scansToday: trend.at(-1).scans,
            scansYesterday: trend.at(-2).scans,
            scans: metric('scan', 'events'),
            visitors: metric('scan', 'visitors'),
            orders: metric('order_placed', 'events'),
        },
        trend,
        hours: Array.from({ length: 24 }, (_, hour) => ({
            hour,
            scans: scansByHour.get(hour) ?? 0,
        })),
        // Unique visitors per action, so one person adding five dishes counts once.
        engagement: QR_EVENT_TYPES.map((type) => ({ type, ...totals[type] })),
        restaurants: restaurantRows.map((row) => ({
            id: String(row._id),
            name: restaurantName(row.admin),
            city: row.admin?.restaurant?.city || '',
            scans: row.scans,
            visitors: row.visitors,
            orders: row.orders,
            lastActivityAt: row.lastActivityAt,
        })),
        topTables: tableRows.map((row) => ({
            id: String(row._id),
            tableNumber: row.tableNumber,
            orderType: row.orderType,
            branch: row.branch[0]?.name || '',
            restaurant: restaurantName(row.admin),
            scans: row.scans,
        })),
        topDishes: dishRows.map((row) => ({
            id: String(row._id),
            name: row.dish[0]?.name || 'Deleted dish',
            restaurant: restaurantName(row.admin),
            views: row.views,
            adds: row.adds,
        })),
    }
}
