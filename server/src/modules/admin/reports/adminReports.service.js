import mongoose from 'mongoose'
import Branch from '../../../models/admin/branch.model.js'
import Order from '../../../models/admin/order.model.js'
import { assertObjectId } from '../../../utils/http.js'

function parseDateBound(raw, endOfDay = false) {
    if (typeof raw !== 'string' || !raw.trim()) return null
    const d = new Date(raw.trim())
    if (Number.isNaN(d.getTime())) return null
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
        if (endOfDay) d.setHours(23, 59, 59, 999)
        else d.setHours(0, 0, 0, 0)
    }
    return d
}

function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100
}

export async function getAdminReports(request) {
    const adminId = request.admin._id
    const isOwner = request.userType === 'admin'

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
    }

    const endDate = parseDateBound(request.query.endDate, true) ?? new Date()
    const defaultStart = new Date(endDate)
    defaultStart.setDate(defaultStart.getDate() - 29)
    defaultStart.setHours(0, 0, 0, 0)
    const startDate = parseDateBound(request.query.startDate, false) ?? defaultStart

    const scopedMatch = {
        adminId,
        ...(selectedBranchId ? { branchId: selectedBranchId } : {}),
        createdAt: { $gte: startDate, $lte: endDate },
    }

    const [branches, summaryRaw, dailyRaw, topDishesRaw, paymentRaw, orderTypeRaw] =
        await Promise.all([
            Branch.find(
                isOwner ? { adminId } : { adminId, ...(selectedBranchId ? { _id: selectedBranchId } : {}) },
            )
                .sort({ isMainBranch: -1, createdAt: 1 })
                .select('name isMainBranch')
                .lean(),
            Order.aggregate([
                { $match: scopedMatch },
                {
                    $group: {
                        _id: null,
                        totalOrders: { $sum: 1 },
                        completedOrders: {
                            $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] },
                        },
                        cancelledOrders: {
                            $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] },
                        },
                        paidOrders: {
                            $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, 1, 0] },
                        },
                        paidRevenue: {
                            $sum: {
                                $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$totalAmount', 0],
                            },
                        },
                        taxCollected: {
                            $sum: {
                                $cond: [{ $eq: ['$paymentStatus', 'paid'] }, { $ifNull: ['$taxAmount', 0] }, 0],
                            },
                        },
                        serviceChargeCollected: {
                            $sum: {
                                $cond: [
                                    { $eq: ['$paymentStatus', 'paid'] },
                                    { $ifNull: ['$serviceChargeAmount', 0] },
                                    0,
                                ],
                            },
                        },
                        deliveryChargeCollected: {
                            $sum: {
                                $cond: [
                                    { $eq: ['$paymentStatus', 'paid'] },
                                    { $ifNull: ['$deliveryCharge', 0] },
                                    0,
                                ],
                            },
                        },
                    },
                },
            ]),
            Order.aggregate([
                { $match: { ...scopedMatch, status: { $ne: 'cancelled' } } },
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
                        tax: {
                            $sum: {
                                $cond: [{ $eq: ['$paymentStatus', 'paid'] }, { $ifNull: ['$taxAmount', 0] }, 0],
                            },
                        },
                        serviceCharge: {
                            $sum: {
                                $cond: [
                                    { $eq: ['$paymentStatus', 'paid'] },
                                    { $ifNull: ['$serviceChargeAmount', 0] },
                                    0,
                                ],
                            },
                        },
                    },
                },
                { $sort: { _id: 1 } },
            ]),
            Order.aggregate([
                { $match: { ...scopedMatch, status: { $ne: 'cancelled' } } },
                { $unwind: '$items' },
                {
                    $group: {
                        _id: '$items.name',
                        foodType: { $first: '$items.foodType' },
                        quantity: { $sum: '$items.quantity' },
                        revenue: { $sum: '$items.lineTotal' },
                    },
                },
                { $sort: { quantity: -1, revenue: -1 } },
                { $limit: 15 },
            ]),
            Order.aggregate([
                { $match: { ...scopedMatch, status: { $ne: 'cancelled' } } },
                {
                    $group: {
                        _id: {
                            mode: '$paymentMode',
                            status: '$paymentStatus',
                        },
                        count: { $sum: 1 },
                        amount: { $sum: '$totalAmount' },
                    },
                },
                { $sort: { count: -1 } },
            ]),
            Order.aggregate([
                { $match: { ...scopedMatch, status: { $ne: 'cancelled' } } },
                {
                    $group: {
                        _id: '$orderType',
                        count: { $sum: 1 },
                        revenue: { $sum: '$totalAmount' },
                    },
                },
            ]),
        ])

    const s = summaryRaw[0] ?? {
        totalOrders: 0,
        completedOrders: 0,
        cancelledOrders: 0,
        paidOrders: 0,
        paidRevenue: 0,
        taxCollected: 0,
        serviceChargeCollected: 0,
        deliveryChargeCollected: 0,
    }

    const dailySales = dailyRaw.map((d) => ({
        date: d._id,
        label: new Date(`${d._id}T00:00:00`).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
        }),
        orders: d.orders || 0,
        revenue: round2(d.revenue),
        tax: round2(d.tax),
        serviceCharge: round2(d.serviceCharge),
    }))

    return {
        range: {
            startDate: startDate.toISOString().slice(0, 10),
            endDate: endDate.toISOString().slice(0, 10),
        },
        branches: branches.map((b) => ({
            id: String(b._id),
            name: b.name,
            isMainBranch: Boolean(b.isMainBranch),
        })),
        summary: {
            totalOrders: s.totalOrders,
            completedOrders: s.completedOrders,
            cancelledOrders: s.cancelledOrders,
            paidOrders: s.paidOrders,
            paidRevenue: round2(s.paidRevenue),
            averageOrderValue: s.paidOrders > 0 ? round2(s.paidRevenue / s.paidOrders) : 0,
            taxCollected: round2(s.taxCollected),
            serviceChargeCollected: round2(s.serviceChargeCollected),
            deliveryChargeCollected: round2(s.deliveryChargeCollected),
        },
        dailySales,
        topDishes: topDishesRaw.map((d) => ({
            name: d._id || 'Item',
            foodType: d.foodType || 'veg',
            quantity: d.quantity || 0,
            revenue: round2(d.revenue),
        })),
        paymentBreakdown: paymentRaw.map((p) => ({
            paymentMode: p._id?.mode || 'pay_at_desk',
            paymentStatus: p._id?.status || 'unpaid',
            count: p.count || 0,
            amount: round2(p.amount),
        })),
        orderTypeBreakdown: orderTypeRaw.map((t) => ({
            orderType: t._id || 'dine_in',
            count: t.count || 0,
            revenue: round2(t.revenue),
        })),
    }
}
