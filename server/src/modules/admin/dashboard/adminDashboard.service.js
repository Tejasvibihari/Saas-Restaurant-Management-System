import mongoose from 'mongoose'
import Branch from '../../../models/admin/branch.model.js'
import BranchStaff from '../../../models/admin/branchStaff.model.js'
import MenuItem from '../../../models/admin/menuItem.model.js'
import Order from '../../../models/admin/order.model.js'
import Table from '../../../models/admin/table.model.js'
import { assertObjectId } from '../../../utils/http.js'

export async function getAdminDashboard(request) {
    const adminId = request.admin._id
    const isOwner = request.userType === 'admin'
    const scope = typeof request.query.scope === 'string' ? request.query.scope.trim() : ''

    let selectedBranchId = null
    if (!isOwner) {
        selectedBranchId = request.branchId
            ? new mongoose.Types.ObjectId(request.branchId)
            : null
    } else if (
        typeof request.query.branchId === 'string' &&
        request.query.branchId.trim()
    ) {
        assertObjectId(request.query.branchId.trim(), 'branchId')
        selectedBranchId = new mongoose.Types.ObjectId(request.query.branchId.trim())
    } else if (scope !== 'all') {
        const mainBranch =
            (await Branch.findOne({ adminId, isMainBranch: true }).select('_id').lean()) ||
            (await Branch.findOne({ adminId }).sort({ createdAt: 1 }).select('_id').lean())
        if (mainBranch?._id) {
            selectedBranchId = mainBranch._id
        }
    }

    const branchFilter = {
        adminId,
        ...(selectedBranchId ? { _id: selectedBranchId } : {}),
    }
    const scopedFilter = {
        adminId,
        ...(selectedBranchId ? { branchId: selectedBranchId } : {}),
    }

    const startOfToday = new Date()
    startOfToday.setHours(0, 0, 0, 0)

    const sevenDaysAgo = new Date(startOfToday)
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6)

    const [
        allBranches,
        tables,
        menuItems,
        staffList,
        ordersSummary,
        statusCountsRaw,
        recentOrders,
        dailyTrendRaw,
        branchBreakdownRaw,
        activeTableIds,
        uniquePhones,
        topDishesRaw,
        orderTypeSplitRaw,
    ] = await Promise.all([
        Branch.find(isOwner ? { adminId } : branchFilter)
            .sort({ isMainBranch: -1, createdAt: 1 })
            .select('name isMainBranch status orderSettings.paymentMode orderSettings.orderingEnabled')
            .lean(),
        Table.find(scopedFilter).select('_id branchId isActive orderType').lean(),
        MenuItem.find(scopedFilter).select('_id branchId isAvailable').lean(),
        BranchStaff.find(scopedFilter).select('_id branchId status').lean(),
        Order.aggregate([
            { $match: scopedFilter },
            {
                $group: {
                    _id: null,
                    totalOrders: { $sum: 1 },
                    todayOrders: {
                        $sum: {
                            $cond: [
                                {
                                    $and: [
                                        { $gte: ['$createdAt', startOfToday] },
                                        { $ne: ['$status', 'cancelled'] },
                                    ],
                                },
                                1,
                                0,
                            ],
                        },
                    },
                    totalRevenue: {
                        $sum: {
                            $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$totalAmount', 0],
                        },
                    },
                    todayRevenue: {
                        $sum: {
                            $cond: [
                                {
                                    $and: [
                                        { $eq: ['$paymentStatus', 'paid'] },
                                        { $gte: ['$createdAt', startOfToday] },
                                    ],
                                },
                                '$totalAmount',
                                0,
                            ],
                        },
                    },
                    pendingPayments: {
                        $sum: {
                            $cond: [
                                { $eq: ['$paymentStatus', 'verification_pending'] },
                                1,
                                0,
                            ],
                        },
                    },
                },
            },
        ]),
        Order.aggregate([
            { $match: scopedFilter },
            { $group: { _id: '$status', count: { $sum: 1 } } },
        ]),
        Order.find(scopedFilter)
            .sort({ createdAt: -1 })
            .limit(8)
            .select(
                'orderNumber branchId orderType tableNumber customerName totalAmount status paymentStatus createdAt',
            )
            .lean(),
        Order.aggregate([
            {
                $match: {
                    ...scopedFilter,
                    createdAt: { $gte: sevenDaysAgo },
                    status: { $ne: 'cancelled' },
                },
            },
            {
                $group: {
                    _id: {
                        $dateToString: { format: '%Y-%m-%d', date: '$createdAt' },
                    },
                    orders: { $sum: 1 },
                    revenue: {
                        $sum: {
                            $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$totalAmount', 0],
                        },
                    },
                },
            },
            { $sort: { _id: 1 } },
        ]),
        isOwner
            ? Order.aggregate([
                  { $match: { adminId } },
                  {
                      $group: {
                          _id: '$branchId',
                          totalOrders: { $sum: 1 },
                          activeOrders: {
                              $sum: {
                                  $cond: [
                                      {
                                          $in: [
                                              '$status',
                                              ['placed', 'preparing', 'ready', 'served'],
                                          ],
                                      },
                                      1,
                                      0,
                                  ],
                              },
                          },
                          todayOrders: {
                              $sum: {
                                  $cond: [
                                      {
                                          $and: [
                                              { $gte: ['$createdAt', startOfToday] },
                                              { $ne: ['$status', 'cancelled'] },
                                          ],
                                      },
                                      1,
                                      0,
                                  ],
                              },
                          },
                          todayRevenue: {
                              $sum: {
                                  $cond: [
                                      {
                                          $and: [
                                              { $eq: ['$paymentStatus', 'paid'] },
                                              { $gte: ['$createdAt', startOfToday] },
                                          ],
                                      },
                                      '$totalAmount',
                                      0,
                                  ],
                              },
                          },
                      },
                  },
              ])
            : Promise.resolve([]),
        Order.distinct('tableId', {
            ...scopedFilter,
            sessionClosed: false,
            status: { $nin: ['completed', 'cancelled'] },
        }),
        Order.distinct('customerPhone', {
            ...scopedFilter,
            customerPhone: { $ne: '' },
        }),
        Order.aggregate([
            { $match: { ...scopedFilter, status: { $ne: 'cancelled' } } },
            { $unwind: '$items' },
            {
                $group: {
                    _id: '$items.name',
                    quantity: { $sum: '$items.quantity' },
                    revenue: { $sum: '$items.lineTotal' },
                },
            },
            { $sort: { quantity: -1, revenue: -1 } },
            { $limit: 6 },
        ]),
        Order.aggregate([
            { $match: { ...scopedFilter, status: { $ne: 'cancelled' } } },
            {
                $group: {
                    _id: '$orderType',
                    count: { $sum: 1 },
                    revenue: { $sum: '$totalAmount' },
                },
            },
        ]),
    ])

    const summary = ordersSummary[0] ?? {
        totalOrders: 0,
        todayOrders: 0,
        totalRevenue: 0,
        todayRevenue: 0,
        pendingPayments: 0,
    }

    const statusCounts = {
        placed: 0,
        preparing: 0,
        ready: 0,
        served: 0,
        completed: 0,
        cancelled: 0,
    }
    for (const row of statusCountsRaw) {
        if (row._id && Object.hasOwn(statusCounts, row._id)) {
            statusCounts[row._id] = row.count
        }
    }

    const activeOrders =
        statusCounts.placed +
        statusCounts.preparing +
        statusCounts.ready +
        statusCounts.served

    // Build complete 7-day trend array
    const trendMap = new Map(dailyTrendRaw.map((d) => [d._id, d]))
    const dailyTrend = []
    for (let i = 6; i >= 0; i--) {
        const d = new Date(startOfToday)
        d.setDate(d.getDate() - i)
        const iso = d.toISOString().slice(0, 10)
        const entry = trendMap.get(iso)
        dailyTrend.push({
            date: iso,
            label: d.toLocaleDateString(undefined, { weekday: 'short' }),
            orders: entry?.orders ?? 0,
            revenue: Math.round((entry?.revenue ?? 0) * 100) / 100,
        })
    }

    const branchOrderMap = new Map(
        branchBreakdownRaw.map((b) => [String(b._id), b]),
    )

    const branches = allBranches.map((b) => {
        const bid = String(b._id)
        const ord = branchOrderMap.get(bid)
        return {
            id: bid,
            name: b.name,
            isMainBranch: Boolean(b.isMainBranch),
            status: b.status,
            paymentMode: b.orderSettings?.paymentMode || 'pay_at_desk',
            orderingEnabled: b.orderSettings?.orderingEnabled !== false,
            tableCount: tables.filter((t) => String(t.branchId) === bid).length,
            menuItemCount: menuItems.filter((m) => String(m.branchId) === bid).length,
            staffCount: staffList.filter(
                (s) => String(s.branchId) === bid && s.status === 'active',
            ).length,
            todayOrders: ord?.todayOrders ?? 0,
            activeOrders: ord?.activeOrders ?? 0,
            todayRevenue: Math.round((ord?.todayRevenue ?? 0) * 100) / 100,
        }
    })

    const sub = request.admin?.subscription
    const subEnd = sub?.trialEndsAt || sub?.currentPeriodEnd
    const daysLeft = subEnd
        ? Math.ceil((new Date(subEnd).getTime() - Date.now()) / 86400000)
        : null

    return {
        role: request.userType,
        scope: isOwner ? (selectedBranchId ? 'branch' : 'all') : 'branch',
        selectedBranchId: selectedBranchId ? String(selectedBranchId) : null,
        subscription: isOwner
            ? {
                  planName: sub?.planName || 'No Plan',
                  status: sub?.status || 'none',
                  daysLeft,
              }
            : null,
        kpis: {
            todayRevenue: Math.round(summary.todayRevenue * 100) / 100,
            totalRevenue: Math.round(summary.totalRevenue * 100) / 100,
            todayOrders: summary.todayOrders,
            totalOrders: summary.totalOrders,
            activeOrders,
            pendingPayments: summary.pendingPayments,
            totalTables: tables.length,
            occupiedTables: activeTableIds.length,
            totalMenuItems: menuItems.length,
            availableMenuItems: menuItems.filter((m) => m.isAvailable !== false).length,
            activeStaff: staffList.filter((s) => s.status === 'active').length,
            totalCustomers: uniquePhones.length,
        },
        statusCounts,
        dailyTrend,
        topDishes: topDishesRaw.map((d) => ({
            name: d._id || 'Item',
            quantity: d.quantity || 0,
            revenue: Math.round((d.revenue || 0) * 100) / 100,
        })),
        orderTypeSplit: orderTypeSplitRaw.map((t) => ({
            orderType: t._id || 'dine_in',
            count: t.count || 0,
            revenue: Math.round((t.revenue || 0) * 100) / 100,
        })),
        recentOrders: recentOrders.map((o) => ({
            id: String(o._id),
            orderNumber: o.orderNumber,
            branchId: String(o.branchId),
            orderType: o.orderType,
            tableNumber: o.tableNumber,
            customerName: o.customerName,
            totalAmount: o.totalAmount,
            status: o.status,
            paymentStatus: o.paymentStatus,
            createdAt: o.createdAt,
        })),
        branches,
    }
}
