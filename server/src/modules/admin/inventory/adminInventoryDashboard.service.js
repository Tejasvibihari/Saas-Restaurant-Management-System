import Branch from '../../../models/admin/branch.model.js'
import BranchStaff from '../../../models/admin/branchStaff.model.js'
import InventoryExpense from '../../../models/admin/inventoryExpense.model.js'
import InventoryItem from '../../../models/admin/inventoryItem.model.js'
import InventoryTransaction from '../../../models/admin/inventoryTransaction.model.js'
import { assertObjectId, HttpError, isObjectId } from '../../../utils/http.js'
import { resolveInventoryBranch } from './adminInventory.service.js'

/* -------------------------------------------------------------------
   Time helpers (all bucketing happens in the restaurant's time zone)
-------------------------------------------------------------------- */

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS
const MAX_SPAN_DAYS = 3 * 366
const DEFAULT_TZ = 'Asia/Kolkata'
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100
}

function round3(n) {
    return Math.round((Number(n) || 0) * 1000) / 1000
}

/**
 * Browsers (Chrome/ICU) often report legacy IANA aliases such as
 * "Asia/Calcutta". Node's Intl accepts them but MongoDB's bundled tz
 * database may not ("unrecognized time zone identifier"), which breaks
 * $dateToString. Map them to canonical names before use.
 */
const TZ_ALIASES = {
    'Asia/Calcutta': 'Asia/Kolkata',
    'Asia/Katmandu': 'Asia/Kathmandu',
    'Asia/Saigon': 'Asia/Ho_Chi_Minh',
    'Asia/Rangoon': 'Asia/Yangon',
    'Asia/Dacca': 'Asia/Dhaka',
    'Asia/Thimbu': 'Asia/Thimphu',
    'Asia/Ulan_Bator': 'Asia/Ulaanbaatar',
    'Asia/Macao': 'Asia/Macau',
    'Asia/Chongqing': 'Asia/Shanghai',
    'Asia/Chungking': 'Asia/Shanghai',
    'Asia/Harbin': 'Asia/Shanghai',
    'Asia/Istanbul': 'Europe/Istanbul',
    'Asia/Tel_Aviv': 'Asia/Jerusalem',
    'Europe/Kyiv': 'Europe/Kiev',
    'America/Buenos_Aires': 'America/Argentina/Buenos_Aires',
    'America/Indianapolis': 'America/Indiana/Indianapolis',
    'Atlantic/Faeroe': 'Atlantic/Faroe',
    'Pacific/Truk': 'Pacific/Chuuk',
    'Pacific/Ponape': 'Pacific/Pohnpei',
    'Calcutta': 'Asia/Kolkata',
    'IST': 'Asia/Kolkata',
}

function safeTimeZone(raw) {
    if (typeof raw !== 'string' || !raw.trim()) return DEFAULT_TZ
    const name = TZ_ALIASES[raw.trim()] || raw.trim()
    try {
        new Intl.DateTimeFormat('en-US', { timeZone: name })
        return name
    } catch {
        return DEFAULT_TZ
    }
}

const partsCache = new Map()
function zonedParts(date, tz) {
    let fmt = partsCache.get(tz)
    if (!fmt) {
        fmt = new Intl.DateTimeFormat('en-US', {
            timeZone: tz,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hourCycle: 'h23',
        })
        partsCache.set(tz, fmt)
    }
    const out = {}
    for (const p of fmt.formatToParts(date)) {
        if (p.type !== 'literal') out[p.type] = Number(p.value)
    }
    return out
}

/** Converts a wall-clock date in `tz` to the real UTC instant. */
function zonedToUtc(year, month, day, tz) {
    const guess = Date.UTC(year, month - 1, day)
    const p = zonedParts(new Date(guess), tz)
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
    return new Date(guess - (asUtc - guess))
}

function monthKey(year, month) {
    return `${year}-${String(month).padStart(2, '0')}`
}

function monthLabel(key) {
    const [y, m] = key.split('-').map(Number)
    return `${MONTHS[m - 1]} ${y}`
}

/** Start of today / this month / last month / next month in the given time zone. */
function calendarMarks(tz, now = new Date()) {
    const p = zonedParts(now, tz)
    const prevY = p.month === 1 ? p.year - 1 : p.year
    const prevM = p.month === 1 ? 12 : p.month - 1
    const nextY = p.month === 12 ? p.year + 1 : p.year
    const nextM = p.month === 12 ? 1 : p.month + 1
    return {
        today: zonedToUtc(p.year, p.month, p.day, tz),
        thisMonth: zonedToUtc(p.year, p.month, 1, tz),
        lastMonth: zonedToUtc(prevY, prevM, 1, tz),
        nextMonth: zonedToUtc(nextY, nextM, 1, tz),
        thisMonthKey: monthKey(p.year, p.month),
        lastMonthKey: monthKey(prevY, prevM),
    }
}

/** Reads ?from=&to=&granularity= and returns a validated range + bucket list. */
function parseRange(query, tz) {
    const now = new Date()
    let to = query.to ? new Date(query.to) : now
    let from = query.from ? new Date(query.from) : new Date(now.getTime() - 7 * DAY_MS)
    if (Number.isNaN(to.getTime())) to = now
    if (Number.isNaN(from.getTime())) from = new Date(to.getTime() - 7 * DAY_MS)
    if (from > to) [from, to] = [to, from]
    if (to - from > MAX_SPAN_DAYS * DAY_MS) from = new Date(to.getTime() - MAX_SPAN_DAYS * DAY_MS)

    const spanDays = (to - from) / DAY_MS
    let granularity = ['hour', 'day', 'month'].includes(query.granularity) ? query.granularity : null
    if (!granularity) granularity = spanDays <= 1.5 ? 'hour' : spanDays <= 62 ? 'day' : 'month'
    // Keep charts readable: never more than ~70 bars.
    if (granularity === 'hour' && spanDays > 3) granularity = 'day'
    if (granularity === 'day' && spanDays > 70) granularity = 'month'

    const format = granularity === 'hour' ? '%Y-%m-%d %H' : granularity === 'day' ? '%Y-%m-%d' : '%Y-%m'

    const buckets = []
    const seen = new Set()
    const step = granularity === 'hour' ? HOUR_MS : granularity === 'day' ? 6 * HOUR_MS : DAY_MS
    for (let t = from.getTime(); t <= to.getTime(); t += step) {
        const p = zonedParts(new Date(t), tz)
        const d = `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`
        const key =
            granularity === 'hour' ? `${d} ${String(p.hour).padStart(2, '0')}` : granularity === 'day' ? d : monthKey(p.year, p.month)
        if (seen.has(key)) continue
        seen.add(key)
        const label =
            granularity === 'hour'
                ? `${String(p.hour).padStart(2, '0')}:00`
                : granularity === 'day'
                  ? `${p.day} ${MONTHS[p.month - 1]}`
                  : `${MONTHS[p.month - 1]} ${String(p.year).slice(2)}`
        buckets.push({ key, label })
    }
    // Make sure the final partial bucket (e.g. the current hour) is present.
    const last = zonedParts(to, tz)
    const lastDay = `${last.year}-${String(last.month).padStart(2, '0')}-${String(last.day).padStart(2, '0')}`
    const lastKey =
        granularity === 'hour' ? `${lastDay} ${String(last.hour).padStart(2, '0')}` : granularity === 'day' ? lastDay : monthKey(last.year, last.month)
    if (!seen.has(lastKey)) {
        buckets.push({
            key: lastKey,
            label:
                granularity === 'hour'
                    ? `${String(last.hour).padStart(2, '0')}:00`
                    : granularity === 'day'
                      ? `${last.day} ${MONTHS[last.month - 1]}`
                      : `${MONTHS[last.month - 1]} ${String(last.year).slice(2)}`,
        })
    }

    return { from, to, granularity, format, buckets }
}

/** Single branch, or every branch for the owner when scope=all. */
async function resolveScope(adminId, query, actorBranchId) {
    if (!actorBranchId && query.scope === 'all') {
        const branches = await Branch.find({ adminId }).select('name').lean()
        return {
            match: { adminId },
            label: 'All branches',
            branchNames: new Map(branches.map((b) => [String(b._id), b.name])),
            branch: null,
        }
    }
    const branch = await resolveInventoryBranch(adminId, query.branchId, actorBranchId)
    return {
        match: { adminId, branchId: branch._id },
        label: branch.name,
        branchNames: new Map([[String(branch._id), branch.name]]),
        branch,
    }
}

/* -------------------------------------------------------------------
   Inventory dashboard
-------------------------------------------------------------------- */

const VALUE_BY_TYPE = {
    $switch: {
        branches: [
            { case: { $eq: ['$type', 'order_restore'] }, then: { $multiply: ['$totalCost', -1] } },
        ],
        default: '$totalCost',
    },
}

export async function getInventoryDashboard(adminId, query = {}, actorBranchId = null) {
    const tz = safeTimeZone(query.tz)
    const scope = await resolveScope(adminId, query, actorBranchId)
    const range = parseRange(query, tz)
    const txMatch = { ...scope.match, createdAt: { $gte: range.from, $lte: range.to } }

    const [trendRows, categoryRows, itemRows, typeRows, items, cashTrendRows, cashTotals] = await Promise.all([
        // 1. Bought / used / wasted per time bucket
        InventoryTransaction.aggregate([
            { $match: txMatch },
            {
                $group: {
                    _id: {
                        key: { $dateToString: { date: '$createdAt', format: range.format, timezone: tz } },
                        type: '$type',
                    },
                    value: { $sum: VALUE_BY_TYPE },
                    count: { $sum: 1 },
                },
            },
        ]),
        // 2. Spend & consumption by category
        InventoryTransaction.aggregate([
            { $match: { ...txMatch, type: { $in: ['restock', 'usage', 'order_deduction', 'order_restore', 'wastage'] } } },
            {
                $lookup: {
                    from: 'inventory_items',
                    localField: 'inventoryItemId',
                    foreignField: '_id',
                    as: 'item',
                },
            },
            {
                $group: {
                    _id: { $ifNull: [{ $arrayElemAt: ['$item.category', 0] }, 'Other'] },
                    bought: { $sum: { $cond: [{ $eq: ['$type', 'restock'] }, '$totalCost', 0] } },
                    used: {
                        $sum: {
                            $switch: {
                                branches: [
                                    { case: { $in: ['$type', ['usage', 'order_deduction']] }, then: '$totalCost' },
                                    { case: { $eq: ['$type', 'order_restore'] }, then: { $multiply: ['$totalCost', -1] } },
                                ],
                                default: 0,
                            },
                        },
                    },
                    wasted: { $sum: { $cond: [{ $eq: ['$type', 'wastage'] }, '$totalCost', 0] } },
                },
            },
        ]),
        // 3. Per item: used & wasted
        InventoryTransaction.aggregate([
            { $match: { ...txMatch, type: { $in: ['usage', 'order_deduction', 'order_restore', 'wastage'] } } },
            {
                $group: {
                    _id: '$itemName',
                    unit: { $first: '$unit' },
                    usedQty: {
                        $sum: {
                            $switch: {
                                branches: [
                                    { case: { $in: ['$type', ['usage', 'order_deduction']] }, then: { $abs: '$quantityDelta' } },
                                    { case: { $eq: ['$type', 'order_restore'] }, then: { $multiply: ['$quantityDelta', -1] } },
                                ],
                                default: 0,
                            },
                        },
                    },
                    usedValue: {
                        $sum: {
                            $switch: {
                                branches: [
                                    { case: { $in: ['$type', ['usage', 'order_deduction']] }, then: '$totalCost' },
                                    { case: { $eq: ['$type', 'order_restore'] }, then: { $multiply: ['$totalCost', -1] } },
                                ],
                                default: 0,
                            },
                        },
                    },
                    wastedQty: { $sum: { $cond: [{ $eq: ['$type', 'wastage'] }, { $abs: '$quantityDelta' }, 0] } },
                    wastedValue: { $sum: { $cond: [{ $eq: ['$type', 'wastage'] }, '$totalCost', 0] } },
                },
            },
        ]),
        // 4. How stock left the store (sold / used by hand / wasted / count corrections)
        InventoryTransaction.aggregate([
            { $match: { ...txMatch, quantityDelta: { $lt: 0 } } },
            { $group: { _id: '$type', value: { $sum: '$totalCost' }, count: { $sum: 1 } } },
        ]),
        // 5. Current stock (not time-based)
        InventoryItem.find({ ...scope.match, isActive: true })
            .select('name category currentStock minStock costPerUnit unit')
            .lean(),
        // 6. Staff cash given per bucket
        InventoryExpense.aggregate([
            { $match: txMatch },
            {
                $group: {
                    _id: { $dateToString: { date: '$createdAt', format: range.format, timezone: tz } },
                    amount: { $sum: '$amount' },
                },
            },
        ]),
        InventoryExpense.aggregate([
            { $match: txMatch },
            {
                $group: {
                    _id: null,
                    given: { $sum: '$amount' },
                    pending: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, '$amount', 0] } },
                    salaryDeducted: {
                        $sum: { $cond: [{ $eq: ['$settlementMethod', 'salary_deduction'] }, '$amount', 0] },
                    },
                    cashReturned: {
                        $sum: {
                            $cond: [
                                { $and: [{ $eq: ['$status', 'settled'] }, { $ne: ['$settlementMethod', 'salary_deduction'] }] },
                                '$amount',
                                0,
                            ],
                        },
                    },
                    count: { $sum: 1 },
                },
            },
        ]),
    ])

    // Trend buckets (zero-filled)
    const trendMap = new Map(range.buckets.map((b) => [b.key, { ...b, bought: 0, used: 0, wasted: 0, staffCash: 0 }]))
    let autoDeductions = 0
    for (const r of trendRows) {
        const row = trendMap.get(r._id.key)
        if (r._id.type === 'order_deduction') autoDeductions += r.count
        if (!row) continue
        if (r._id.type === 'restock') row.bought += r.value
        else if (['usage', 'order_deduction', 'order_restore'].includes(r._id.type)) row.used += r.value
        else if (r._id.type === 'wastage') row.wasted += r.value
    }
    for (const r of cashTrendRows) {
        const row = trendMap.get(r._id)
        if (row) row.staffCash += r.amount
    }
    const trend = [...trendMap.values()].map((r) => ({
        ...r,
        bought: round2(r.bought),
        used: round2(Math.max(0, r.used)),
        wasted: round2(r.wasted),
        staffCash: round2(r.staffCash),
    }))

    const totals = trend.reduce(
        (acc, r) => ({
            bought: acc.bought + r.bought,
            used: acc.used + r.used,
            wasted: acc.wasted + r.wasted,
        }),
        { bought: 0, used: 0, wasted: 0 },
    )

    // Current stock health
    let stockValue = 0
    const health = { healthy: 0, low: 0, out: 0 }
    const stockByCategory = new Map()
    for (const i of items) {
        const qty = Number(i.currentStock) || 0
        const value = qty * (Number(i.costPerUnit) || 0)
        stockValue += value
        if (qty <= 0) health.out += 1
        else if (qty <= (Number(i.minStock) || 0)) health.low += 1
        else health.healthy += 1
        stockByCategory.set(i.category || 'Other', (stockByCategory.get(i.category || 'Other') || 0) + value)
    }

    const outflowLabels = {
        order_deduction: 'Sold with orders',
        usage: 'Used in kitchen',
        wastage: 'Wasted',
        stock_count: 'Count shortfall',
        adjustment: 'Count corrections',
    }

    const cash = cashTotals[0] || {}
    return {
        scope: { label: scope.label, branchId: scope.branch ? String(scope.branch._id) : null },
        range: {
            from: range.from,
            to: range.to,
            granularity: range.granularity,
            timeZone: tz,
        },
        kpis: {
            bought: round2(totals.bought),
            used: round2(totals.used),
            wasted: round2(totals.wasted),
            wastePercent: totals.used + totals.wasted > 0 ? round2((totals.wasted / (totals.used + totals.wasted)) * 100) : 0,
            stockValue: round2(stockValue),
            itemCount: items.length,
            lowCount: health.low,
            outCount: health.out,
            autoDeductions,
            staffCashGiven: round2(cash.given),
            staffCashPending: round2(cash.pending),
            staffCashSalaryDeducted: round2(cash.salaryDeducted),
            staffCashReturned: round2(cash.cashReturned),
            staffCashCount: cash.count || 0,
        },
        trend,
        categories: categoryRows
            .map((c) => ({ category: c._id, bought: round2(c.bought), used: round2(Math.max(0, c.used)), wasted: round2(c.wasted) }))
            .sort((a, b) => b.bought + b.used - (a.bought + a.used)),
        stockByCategory: [...stockByCategory.entries()]
            .map(([category, value]) => ({ category, value: round2(value) }))
            .filter((c) => c.value > 0)
            .sort((a, b) => b.value - a.value),
        stockHealth: health,
        outflow: typeRows
            .filter((t) => outflowLabels[t._id])
            .map((t) => ({ type: t._id, label: outflowLabels[t._id], value: round2(t.value), count: t.count }))
            .sort((a, b) => b.value - a.value),
        topUsed: itemRows
            .filter((r) => r.usedValue > 0 || r.usedQty > 0)
            .sort((a, b) => b.usedValue - a.usedValue || b.usedQty - a.usedQty)
            .slice(0, 8)
            .map((r) => ({ name: r._id, unit: r.unit, quantity: round3(Math.max(0, r.usedQty)), value: round2(Math.max(0, r.usedValue)) })),
        topWasted: itemRows
            .filter((r) => r.wastedQty > 0)
            .sort((a, b) => b.wastedValue - a.wastedValue || b.wastedQty - a.wastedQty)
            .slice(0, 5)
            .map((r) => ({ name: r._id, unit: r.unit, quantity: round3(r.wastedQty), value: round2(r.wastedValue) })),
        lowItems: items
            .filter((i) => (Number(i.currentStock) || 0) <= (Number(i.minStock) || 0))
            .sort((a, b) => (Number(a.currentStock) || 0) - (Number(b.currentStock) || 0))
            .slice(0, 6)
            .map((i) => ({ name: i.name, unit: i.unit, currentStock: round3(i.currentStock), minStock: Number(i.minStock) || 0 })),
    }
}

/* -------------------------------------------------------------------
   Staff cash → salary deduction
-------------------------------------------------------------------- */

function staffKey(e) {
    return e.staffId ? `id:${String(e.staffId)}` : `name:${String(e.staffName || '').trim().toLowerCase()}`
}

/**
 * Per staff member: how much they took today / this month / last month, and how much is
 * still pending (to be cut from salary). This is what the manager looks at on salary day.
 */
export async function getStaffCashSummary(adminId, query = {}, actorBranchId = null) {
    const tz = safeTimeZone(query.tz)
    const scope = await resolveScope(adminId, query, actorBranchId)
    const marks = calendarMarks(tz)

    const [expenses, staff] = await Promise.all([
        InventoryExpense.find({
            ...scope.match,
            $or: [{ status: 'pending' }, { createdAt: { $gte: marks.lastMonth } }],
        })
            .select('branchId staffId staffName staffRole amount status settlementMethod salaryMonth createdAt')
            .lean(),
        BranchStaff.find({ ...scope.match }).select('name role branchId status').lean(),
    ])

    const rows = new Map()
    const ensure = (key, base) => {
        if (!rows.has(key)) {
            rows.set(key, {
                key,
                staffId: base.staffId ? String(base.staffId) : null,
                staffName: base.staffName,
                staffRole: base.staffRole || '',
                branchId: String(base.branchId),
                branchName: scope.branchNames.get(String(base.branchId)) || '',
                today: 0,
                thisMonth: 0,
                lastMonth: 0,
                pendingTotal: 0,
                pendingThisMonth: 0,
                pendingLastMonthAndBefore: 0,
                pendingCount: 0,
                deductedThisMonthSalary: 0,
                deductedLastMonthSalary: 0,
            })
        }
        return rows.get(key)
    }

    for (const s of staff) {
        if (s.status && s.status !== 'active') continue
        ensure(`${String(s.branchId)}|id:${String(s._id)}`, {
            staffId: s._id,
            staffName: s.name,
            staffRole: s.role,
            branchId: s.branchId,
        })
    }

    for (const e of expenses) {
        const row = ensure(`${String(e.branchId)}|${staffKey(e)}`, e)
        const at = new Date(e.createdAt)
        const amount = Number(e.amount) || 0
        if (at >= marks.today) row.today += amount
        if (at >= marks.thisMonth) row.thisMonth += amount
        else if (at >= marks.lastMonth) row.lastMonth += amount
        if (e.status === 'pending') {
            row.pendingTotal += amount
            row.pendingCount += 1
            if (at >= marks.thisMonth) row.pendingThisMonth += amount
            else row.pendingLastMonthAndBefore += amount
        } else if (e.settlementMethod === 'salary_deduction') {
            if (e.salaryMonth === marks.thisMonthKey) row.deductedThisMonthSalary += amount
            if (e.salaryMonth === marks.lastMonthKey) row.deductedLastMonthSalary += amount
        }
    }

    const list = [...rows.values()]
        .map((r) => ({
            ...r,
            today: round2(r.today),
            thisMonth: round2(r.thisMonth),
            lastMonth: round2(r.lastMonth),
            pendingTotal: round2(r.pendingTotal),
            pendingThisMonth: round2(r.pendingThisMonth),
            pendingLastMonthAndBefore: round2(r.pendingLastMonthAndBefore),
            deductedThisMonthSalary: round2(r.deductedThisMonthSalary),
            deductedLastMonthSalary: round2(r.deductedLastMonthSalary),
        }))
        .sort((a, b) => b.pendingTotal - a.pendingTotal || b.thisMonth - a.thisMonth || a.staffName.localeCompare(b.staffName))

    const sum = (k) => round2(list.reduce((s, r) => s + r[k], 0))
    return {
        scope: { label: scope.label, branchId: scope.branch ? String(scope.branch._id) : null },
        months: {
            thisMonth: { key: marks.thisMonthKey, label: monthLabel(marks.thisMonthKey) },
            lastMonth: { key: marks.lastMonthKey, label: monthLabel(marks.lastMonthKey) },
        },
        totals: {
            today: sum('today'),
            thisMonth: sum('thisMonth'),
            lastMonth: sum('lastMonth'),
            pendingTotal: sum('pendingTotal'),
            pendingThisMonth: sum('pendingThisMonth'),
            pendingLastMonthAndBefore: sum('pendingLastMonthAndBefore'),
            deductedThisMonthSalary: sum('deductedThisMonthSalary'),
            deductedLastMonthSalary: sum('deductedLastMonthSalary'),
        },
        staff: list,
    }
}

/**
 * Salary day: marks a staff member's pending cash as "deducted from <month> salary".
 *
 * body: { branchId, staffId?, staffName?, salaryMonth: "YYYY-MM", include: "upto_month" | "all", tz }
 *  - upto_month (default): only cash taken up to the end of that salary month
 *  - all: every pending amount
 */
export async function settleStaffCashInSalary(adminId, body = {}, actorBranchId = null, actorName = 'Admin') {
    const tz = safeTimeZone(body.tz)
    const branch = await resolveInventoryBranch(adminId, body.branchId, actorBranchId)
    const salaryMonth = String(body.salaryMonth || '')
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(salaryMonth)) {
        throw new HttpError(400, 'Choose which month\'s salary this is for.')
    }

    const filter = { adminId, branchId: branch._id, status: 'pending' }
    if (body.staffId) {
        assertObjectId(String(body.staffId), 'staffId')
        filter.staffId = body.staffId
    } else {
        const name = typeof body.staffName === 'string' ? body.staffName.trim() : ''
        if (!name) throw new HttpError(400, 'Pick the staff member.')
        filter.staffId = null
        filter.staffName = new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i')
    }

    if (body.include !== 'all') {
        const [y, m] = salaryMonth.split('-').map(Number)
        const endOfMonth = zonedToUtc(m === 12 ? y + 1 : y, m === 12 ? 1 : m + 1, 1, tz)
        filter.createdAt = { $lt: endOfMonth }
    }
    if (Array.isArray(body.expenseIds) && body.expenseIds.length > 0) {
        filter._id = { $in: body.expenseIds.filter((id) => isObjectId(String(id))) }
    }

    const pending = await InventoryExpense.find(filter).select('amount staffName').lean()
    if (pending.length === 0) {
        throw new HttpError(400, 'Nothing pending to deduct for this staff member.')
    }
    const total = round2(pending.reduce((s, e) => s + (Number(e.amount) || 0), 0))

    await InventoryExpense.updateMany(
        { _id: { $in: pending.map((e) => e._id) }, status: 'pending' },
        {
            $set: {
                status: 'settled',
                settlementMethod: 'salary_deduction',
                salaryMonth,
                settledAt: new Date(),
                settledByName: actorName,
            },
        },
    )

    return {
        staffName: pending[0].staffName,
        salaryMonth,
        salaryMonthLabel: monthLabel(salaryMonth),
        count: pending.length,
        total,
    }
}

/** Undo a salary deduction for one staff member and month (in case of a mistake). */
export async function undoSalaryDeduction(adminId, body = {}, actorBranchId = null) {
    const branch = await resolveInventoryBranch(adminId, body.branchId, actorBranchId)
    const salaryMonth = String(body.salaryMonth || '')
    if (!/^\d{4}-\d{2}$/.test(salaryMonth)) throw new HttpError(400, 'Invalid salary month.')
    const filter = {
        adminId,
        branchId: branch._id,
        status: 'settled',
        settlementMethod: 'salary_deduction',
        salaryMonth,
    }
    if (body.staffId && isObjectId(String(body.staffId))) filter.staffId = body.staffId
    else if (typeof body.staffName === 'string' && body.staffName.trim()) {
        filter.staffId = null
        filter.staffName = new RegExp(`^${body.staffName.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i')
    } else throw new HttpError(400, 'Pick the staff member.')

    const res = await InventoryExpense.updateMany(filter, {
        $set: { status: 'pending', settlementMethod: '', salaryMonth: '', settledAt: null, settledByName: '' },
    })
    return { restored: res.modifiedCount }
}
