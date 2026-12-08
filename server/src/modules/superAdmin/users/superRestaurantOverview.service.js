import mongoose from 'mongoose'
import Admin from '../../../models/admin/admin.model.js'
import Branch from '../../../models/admin/branch.model.js'
import BranchManager from '../../../models/admin/branchManager.model.js'
import BranchStaff from '../../../models/admin/branchStaff.model.js'
import Coupon from '../../../models/admin/coupon.model.js'
import InventoryItem from '../../../models/admin/inventoryItem.model.js'
import MenuCategory from '../../../models/admin/menuCategory.model.js'
import MenuItem from '../../../models/admin/menuItem.model.js'
import Order from '../../../models/admin/order.model.js'
import Table from '../../../models/admin/table.model.js'
import { assertObjectId, HttpError } from '../../../utils/http.js'

/**
 * Everything about one restaurant (Admin) on one screen, for the Super Admin:
 * the owner and subscription, then per-branch staff, tables, menu, inventory
 * and order / revenue numbers, plus restaurant-wide trends and mixes.
 *
 * Revenue counts paid, non-cancelled orders (same rule as the admin app).
 */

const TIMEZONE = 'Asia/Kolkata'
const ALLOWED_RANGES = [7, 30, 90]
const DAY_MS = 24 * 60 * 60 * 1000
const OPEN_ORDER_STATUSES = ['placed', 'preparing', 'ready', 'served']

function parseRange(value) {
    if (value === undefined) return 30
    const days = Number.parseInt(value, 10)
    if (!ALLOWED_RANGES.includes(days)) {
        throw new HttpError(400, `"days" must be one of ${ALLOWED_RANGES.join(', ')}.`)
    }
    return days
}

function dayKey(date) {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: TIMEZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(date)
}

const round = (n) => Math.round((Number(n) || 0) * 100) / 100

/** Rows of { _id: { branch, key }, count } -> Map(branchId -> { key: count }) */
function nestedCounts(rows) {
    const map = new Map()
    for (const row of rows) {
        const branch = String(row._id.branch)
        const bucket = map.get(branch) ?? {}
        bucket[row._id.key ?? 'unknown'] = row.count
        map.set(branch, bucket)
    }
    return map
}

const byBranch = (rows) => new Map(rows.map((row) => [String(row._id), row]))

function sumValues(obj = {}) {
    return Object.values(obj).reduce((a, b) => a + b, 0)
}

function mergeCounts(maps) {
    const total = {}
    for (const bucket of maps) {
        for (const [key, count] of Object.entries(bucket)) {
            total[key] = (total[key] ?? 0) + count
        }
    }
    return total
}

export async function getRestaurantOverview(id, query = {}) {
    assertObjectId(id, 'user id')
    const days = parseRange(query.days)

    const admin = await Admin.findById(id)
    if (!admin) throw new HttpError(404, 'User not found.')

    const adminId = new mongoose.Types.ObjectId(id)
    const now = new Date()
    const periodStart = new Date(now.getTime() - days * DAY_MS)
    const previousStart = new Date(periodStart.getTime() - days * DAY_MS)
    const mine = { adminId }
    const inPeriod = { ...mine, createdAt: { $gte: periodStart, $lt: now } }
    const dayBucket = {
        $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: TIMEZONE },
    }
    const paidRevenue = {
        $cond: [
            {
                $and: [
                    { $eq: ['$paymentStatus', 'paid'] },
                    { $ne: ['$status', 'cancelled'] },
                ],
            },
            '$totalAmount',
            0,
        ],
    }
    const isCancelled = { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] }
    const notCancelled = { $cond: [{ $eq: ['$status', 'cancelled'] }, 0, 1] }

    const [
        branches,
        managers,
        staff,
        tableRows,
        tableCapacityRows,
        menuRows,
        categoryRows,
        couponRows,
        inventoryRows,
        allTimeOrderRows,
        periodOrderRows,
        previousOrderRow,
        openOrderRows,
        trendRows,
        orderTypeRows,
        paymentModeRows,
        statusRows,
        topItemRows,
        customerRow,
        recentOrders,
    ] = await Promise.all([
        Branch.find(mine).sort({ isMainBranch: -1, createdAt: 1 }).lean(),
        BranchManager.find({ ...mine, inviteStatus: { $ne: 'revoked' } })
            .select('branchId name email phone status inviteStatus lastLoginAt')
            .lean(),
        BranchStaff.find({ ...mine, inviteStatus: { $ne: 'revoked' } })
            .select('branchId name email phone role status employmentType joinedAt lastLoginAt')
            .sort({ name: 1 })
            .lean(),
        Table.aggregate([
            { $match: mine },
            { $group: { _id: { branch: '$branchId', key: '$status' }, count: { $sum: 1 } } },
        ]),
        Table.aggregate([
            { $match: mine },
            {
                $group: {
                    _id: '$branchId',
                    capacity: { $sum: { $ifNull: ['$capacity', 0] } },
                    dineIn: { $sum: { $cond: [{ $eq: ['$orderType', 'takeaway'] }, 0, 1] } },
                    takeaway: { $sum: { $cond: [{ $eq: ['$orderType', 'takeaway'] }, 1, 0] } },
                },
            },
        ]),
        MenuItem.aggregate([
            { $match: mine },
            {
                $group: {
                    _id: '$branchId',
                    total: { $sum: 1 },
                    available: { $sum: { $cond: [{ $eq: ['$isAvailable', false] }, 0, 1] } },
                },
            },
        ]),
        MenuCategory.aggregate([
            { $match: mine },
            { $group: { _id: '$branchId', count: { $sum: 1 } } },
        ]),
        Coupon.aggregate([
            { $match: mine },
            {
                $group: {
                    _id: '$branchId',
                    total: { $sum: 1 },
                    active: { $sum: { $cond: ['$isActive', 1, 0] } },
                    redemptions: { $sum: { $ifNull: ['$usedCount', 0] } },
                    discountGiven: { $sum: { $ifNull: ['$totalDiscountGiven', 0] } },
                },
            },
        ]),
        InventoryItem.aggregate([
            { $match: { ...mine, isActive: { $ne: false } } },
            {
                $group: {
                    _id: '$branchId',
                    total: { $sum: 1 },
                    lowStock: {
                        $sum: {
                            $cond: [
                                {
                                    $lte: [
                                        { $ifNull: ['$currentStock', 0] },
                                        { $ifNull: ['$minStock', 0] },
                                    ],
                                },
                                1,
                                0,
                            ],
                        },
                    },
                    stockValue: {
                        $sum: {
                            $multiply: [
                                { $ifNull: ['$currentStock', 0] },
                                { $ifNull: ['$costPerUnit', 0] },
                            ],
                        },
                    },
                },
            },
        ]),
        Order.aggregate([
            { $match: mine },
            {
                $group: {
                    _id: '$branchId',
                    orders: { $sum: notCancelled },
                    revenue: { $sum: paidRevenue },
                    lastOrderAt: { $max: '$createdAt' },
                },
            },
        ]),
        Order.aggregate([
            { $match: inPeriod },
            {
                $group: {
                    _id: '$branchId',
                    orders: { $sum: notCancelled },
                    cancelled: { $sum: isCancelled },
                    revenue: { $sum: paidRevenue },
                    paidOrders: {
                        $sum: {
                            $cond: [
                                {
                                    $and: [
                                        { $eq: ['$paymentStatus', 'paid'] },
                                        { $ne: ['$status', 'cancelled'] },
                                    ],
                                },
                                1,
                                0,
                            ],
                        },
                    },
                    unpaid: {
                        $sum: {
                            $cond: [
                                {
                                    $and: [
                                        { $in: ['$paymentStatus', ['unpaid', 'verification_pending']] },
                                        { $ne: ['$status', 'cancelled'] },
                                    ],
                                },
                                1,
                                0,
                            ],
                        },
                    },
                    discounts: { $sum: { $ifNull: ['$discountAmount', 0] } },
                },
            },
        ]),
        Order.aggregate([
            { $match: { ...mine, createdAt: { $gte: previousStart, $lt: periodStart } } },
            {
                $group: {
                    _id: null,
                    orders: { $sum: notCancelled },
                    revenue: { $sum: paidRevenue },
                },
            },
        ]),
        Order.aggregate([
            { $match: { ...mine, status: { $in: OPEN_ORDER_STATUSES } } },
            { $group: { _id: '$branchId', count: { $sum: 1 } } },
        ]),
        Order.aggregate([
            { $match: inPeriod },
            {
                $group: {
                    _id: dayBucket,
                    orders: { $sum: notCancelled },
                    revenue: { $sum: paidRevenue },
                },
            },
        ]),
        Order.aggregate([
            { $match: { ...inPeriod, status: { $ne: 'cancelled' } } },
            { $group: { _id: '$orderType', count: { $sum: 1 }, revenue: { $sum: paidRevenue } } },
            { $sort: { count: -1 } },
        ]),
        Order.aggregate([
            { $match: { ...inPeriod, status: { $ne: 'cancelled' } } },
            { $group: { _id: '$paymentMode', count: { $sum: 1 }, revenue: { $sum: paidRevenue } } },
            { $sort: { count: -1 } },
        ]),
        Order.aggregate([
            { $match: inPeriod },
            { $group: { _id: '$status', count: { $sum: 1 } } },
        ]),
        Order.aggregate([
            { $match: { ...inPeriod, status: { $ne: 'cancelled' } } },
            { $unwind: '$items' },
            {
                $group: {
                    _id: '$items.name',
                    quantity: { $sum: '$items.quantity' },
                    revenue: { $sum: '$items.lineTotal' },
                    foodType: { $first: '$items.foodType' },
                },
            },
            { $sort: { quantity: -1, revenue: -1 } },
            { $limit: 8 },
        ]),
        Order.aggregate([
            { $match: { ...inPeriod, status: { $ne: 'cancelled' }, customerPhone: { $nin: ['', null] } } },
            { $group: { _id: '$customerPhone', orders: { $sum: 1 } } },
            {
                $group: {
                    _id: null,
                    unique: { $sum: 1 },
                    repeat: { $sum: { $cond: [{ $gt: ['$orders', 1] }, 1, 0] } },
                },
            },
        ]),
        Order.find(mine)
            .sort({ createdAt: -1 })
            .limit(10)
            .select('orderNumber branchId orderType tableNumber customerName totalAmount status paymentStatus paymentMode createdAt')
            .lean(),
    ])

    /* Per-branch lookups */
    const managerByBranch = new Map(managers.map((m) => [String(m.branchId), m]))
    const tableStatusByBranch = nestedCounts(tableRows)
    const tableInfoByBranch = byBranch(tableCapacityRows)
    const menuByBranch = byBranch(menuRows)
    const categoriesByBranch = byBranch(categoryRows)
    const couponsByBranch = byBranch(couponRows)
    const inventoryByBranch = byBranch(inventoryRows)
    const allTimeByBranch = byBranch(allTimeOrderRows)
    const periodByBranch = byBranch(periodOrderRows)
    const openByBranch = byBranch(openOrderRows)
    const branchNameById = new Map(branches.map((b) => [String(b._id), b.name]))

    const staffByBranch = new Map()
    for (const person of staff) {
        const key = String(person.branchId)
        const list = staffByBranch.get(key) ?? []
        list.push(person)
        staffByBranch.set(key, list)
    }

    const branchSummaries = branches.map((branch) => {
        const key = String(branch._id)
        const branchStaff = staffByBranch.get(key) ?? []
        const roles = {}
        for (const person of branchStaff) roles[person.role] = (roles[person.role] ?? 0) + 1
        const tableStatus = tableStatusByBranch.get(key) ?? {}
        const tableInfo = tableInfoByBranch.get(key)
        const period = periodByBranch.get(key)
        const allTime = allTimeByBranch.get(key)
        const manager = managerByBranch.get(key)
        const periodOrders = period?.orders ?? 0
        const paidOrders = period?.paidOrders ?? 0

        return {
            id: key,
            name: branch.name,
            restaurantName: branch.restaurantName || '',
            isMainBranch: Boolean(branch.isMainBranch),
            status: branch.status,
            city: branch.address?.city || '',
            address: branch.address?.fullAddress || '',
            contactNumber: branch.contactNumber || '',
            orderingEnabled: branch.orderSettings?.orderingEnabled ?? true,
            paymentMode: branch.orderSettings?.paymentMode || '',
            createdAt: branch.createdAt,
            manager: manager
                ? {
                      name: manager.name || '',
                      contact: manager.email || manager.phone || '',
                      status: manager.status,
                      lastLoginAt: manager.lastLoginAt,
                  }
                : null,
            managerType: branch.managerType || (manager ? 'assigned' : 'owner'),
            staff: {
                total: branchStaff.length,
                active: branchStaff.filter((p) => p.status === 'active').length,
                roles,
                members: branchStaff.map((p) => ({
                    id: String(p._id),
                    name: p.name || '',
                    contact: p.email || p.phone || '',
                    role: p.role,
                    status: p.status,
                    employmentType: p.employmentType || '',
                    lastLoginAt: p.lastLoginAt ?? null,
                })),
            },
            tables: {
                total: sumValues(tableStatus),
                byStatus: tableStatus,
                capacity: tableInfo?.capacity ?? 0,
                dineIn: tableInfo?.dineIn ?? 0,
                takeaway: tableInfo?.takeaway ?? 0,
            },
            menu: {
                items: menuByBranch.get(key)?.total ?? 0,
                available: menuByBranch.get(key)?.available ?? 0,
                categories: categoriesByBranch.get(key)?.count ?? 0,
            },
            coupons: {
                total: couponsByBranch.get(key)?.total ?? 0,
                active: couponsByBranch.get(key)?.active ?? 0,
                redemptions: couponsByBranch.get(key)?.redemptions ?? 0,
            },
            inventory: {
                items: inventoryByBranch.get(key)?.total ?? 0,
                lowStock: inventoryByBranch.get(key)?.lowStock ?? 0,
                stockValue: round(inventoryByBranch.get(key)?.stockValue),
            },
            orders: {
                allTime: allTime?.orders ?? 0,
                allTimeRevenue: round(allTime?.revenue),
                period: periodOrders,
                periodRevenue: round(period?.revenue),
                cancelled: period?.cancelled ?? 0,
                unpaid: period?.unpaid ?? 0,
                open: openByBranch.get(key)?.count ?? 0,
                avgOrderValue: paidOrders ? round((period?.revenue ?? 0) / paidOrders) : 0,
                lastOrderAt: allTime?.lastOrderAt ?? null,
            },
        }
    })

    /* Restaurant-wide totals */
    const sum = (pick) => branchSummaries.reduce((acc, b) => acc + pick(b), 0)
    const periodRevenue = sum((b) => b.orders.periodRevenue)
    const periodOrders = sum((b) => b.orders.period)
    const paidOrdersTotal = periodOrderRows.reduce((acc, r) => acc + (r.paidOrders ?? 0), 0)
    const previous = previousOrderRow[0] ?? { orders: 0, revenue: 0 }
    const change = (current, prev) =>
        prev ? Math.round(((current - prev) / prev) * 1000) / 10 : current ? null : 0

    const revenueByDay = new Map(trendRows.map((r) => [r._id, r]))
    const trend = []
    for (let i = days - 1; i >= 0; i -= 1) {
        const date = dayKey(new Date(now.getTime() - i * DAY_MS))
        trend.push({
            date,
            orders: revenueByDay.get(date)?.orders ?? 0,
            revenue: Math.round(revenueByDay.get(date)?.revenue ?? 0),
        })
    }

    const statusMix = {}
    for (const row of statusRows) statusMix[row._id] = row.count

    const publicAdmin = admin.toPublic()

    return {
        range: { days, from: periodStart, to: now, timezone: TIMEZONE },
        restaurant: {
            id: String(admin._id),
            name: publicAdmin.restaurant?.name || '',
            category: publicAdmin.restaurant?.category || '',
            cuisine: publicAdmin.restaurant?.cuisine || '',
            city: publicAdmin.restaurant?.city || '',
            country: publicAdmin.restaurant?.country || '',
            logoUrl: publicAdmin.restaurant?.logoUrl || '',
            owner: {
                name: publicAdmin.name,
                email: publicAdmin.email,
                phone: publicAdmin.phone,
                avatarUrl: publicAdmin.avatarUrl,
                status: publicAdmin.status,
                emailVerified: publicAdmin.emailVerified,
                phoneVerified: publicAdmin.phoneVerified,
                authProviders: publicAdmin.authProviders,
                lastLoginAt: publicAdmin.lastLoginAt,
                createdAt: publicAdmin.createdAt,
            },
            onboarding: publicAdmin.onboarding,
            subscription: {
                planName: admin.subscription?.planName || '',
                billingCycle: admin.subscription?.billingCycle || 'free',
                status: admin.subscription?.status || 'none',
                trialEndsAt: admin.subscription?.trialEndsAt ?? null,
                currentPeriodEnd: admin.subscription?.currentPeriodEnd ?? null,
                enabledFeatures: (admin.subscription?.features ?? []).filter((f) => f.enabled).length,
                features: (admin.subscription?.features ?? []).map((f) => ({
                    key: f.key,
                    name: f.name || f.key,
                    enabled: f.enabled,
                    valueType: f.valueType,
                    limit: f.limit,
                })),
            },
        },
        totals: {
            branches: branchSummaries.length,
            activeBranches: branchSummaries.filter((b) => b.status === 'active').length,
            managers: managers.length,
            staff: staff.length,
            activeStaff: staff.filter((p) => p.status === 'active').length,
            staffRoles: mergeCounts(branchSummaries.map((b) => b.staff.roles)),
            tables: sum((b) => b.tables.total),
            seats: sum((b) => b.tables.capacity),
            tableStatus: mergeCounts(branchSummaries.map((b) => b.tables.byStatus)),
            menuItems: sum((b) => b.menu.items),
            availableMenuItems: sum((b) => b.menu.available),
            categories: sum((b) => b.menu.categories),
            activeCoupons: sum((b) => b.coupons.active),
            inventoryItems: sum((b) => b.inventory.items),
            lowStockItems: sum((b) => b.inventory.lowStock),
            openOrders: sum((b) => b.orders.open),
            allTimeOrders: sum((b) => b.orders.allTime),
            allTimeRevenue: round(sum((b) => b.orders.allTimeRevenue)),
            orders: {
                current: periodOrders,
                previous: previous.orders,
                change: change(periodOrders, previous.orders),
            },
            revenue: {
                current: round(periodRevenue),
                previous: round(previous.revenue),
                change: change(periodRevenue, previous.revenue),
            },
            avgOrderValue: paidOrdersTotal ? round(periodRevenue / paidOrdersTotal) : 0,
            cancelledOrders: sum((b) => b.orders.cancelled),
            unpaidOrders: sum((b) => b.orders.unpaid),
            discounts: round(periodOrderRows.reduce((acc, r) => acc + (r.discounts ?? 0), 0)),
            customers: {
                unique: customerRow[0]?.unique ?? 0,
                repeat: customerRow[0]?.repeat ?? 0,
            },
        },
        branches: branchSummaries,
        trend,
        mix: {
            orderType: orderTypeRows.map((r) => ({ key: r._id, count: r.count, revenue: round(r.revenue) })),
            paymentMode: paymentModeRows.map((r) => ({ key: r._id, count: r.count, revenue: round(r.revenue) })),
            status: statusMix,
        },
        topItems: topItemRows.map((r) => ({
            name: r._id,
            quantity: r.quantity,
            revenue: round(r.revenue),
            foodType: r.foodType,
        })),
        recentOrders: recentOrders.map((o) => ({
            id: String(o._id),
            orderNumber: o.orderNumber,
            branch: branchNameById.get(String(o.branchId)) || '',
            orderType: o.orderType,
            tableNumber: o.tableNumber,
            customerName: o.customerName || '',
            totalAmount: round(o.totalAmount),
            status: o.status,
            paymentStatus: o.paymentStatus,
            paymentMode: o.paymentMode,
            createdAt: o.createdAt,
        })),
    }
}
