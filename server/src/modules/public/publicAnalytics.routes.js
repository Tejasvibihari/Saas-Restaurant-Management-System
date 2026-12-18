import express from 'express'
import rateLimit from 'express-rate-limit'
import MenuItem from '../../models/admin/menuItem.model.js'
import QrEvent, { DISH_EVENT_TYPES, QR_EVENT_TYPES } from '../../models/admin/qrEvent.model.js'
import Table from '../../models/admin/table.model.js'
import { assertObjectId, HttpError } from '../../utils/http.js'

const router = express.Router()

const VISITOR_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/

// Limited per QR code, not per IP: guests in a restaurant usually share one
// Wi-Fi address, and behind a proxy every request can look like the same IP.
const eventRateLimit = rateLimit({
    windowMs: 60 * 1000,
    limit: 300,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (request) => String(request.body?.token ?? ''),
    message: { message: 'Too many requests. Please try again shortly.' },
})

/**
 * Records one customer interaction with the QR menu:
 * POST /api/v1/public/analytics/events { token, visitorId, type, menuItemId? }
 */
router.post('/events', eventRateLimit, async (request, response) => {
    const { token, visitorId, type, menuItemId } = request.body ?? {}

    if (typeof token !== 'string' || !token.trim()) {
        throw new HttpError(403, 'A valid table or takeaway QR code is required.')
    }
    if (typeof visitorId !== 'string' || !VISITOR_ID_PATTERN.test(visitorId)) {
        throw new HttpError(400, 'Invalid visitorId.')
    }
    if (!QR_EVENT_TYPES.includes(type)) {
        throw new HttpError(400, `"type" must be one of ${QR_EVENT_TYPES.join(', ')}.`)
    }

    const isDishEvent = DISH_EVENT_TYPES.includes(type)
    if (isDishEvent) assertObjectId(menuItemId, 'menuItemId')

    const table = await Table.findOne({ qrToken: token.trim() })
        .select('adminId branchId orderType tableNumber')
        .lean()
    if (!table) {
        throw new HttpError(404, 'Invalid or expired QR code.')
    }
    if (
        isDishEvent &&
        !(await MenuItem.exists({ _id: menuItemId, adminId: table.adminId }))
    ) {
        throw new HttpError(404, 'Dish not found.')
    }

    await QrEvent.create({
        adminId: table.adminId,
        branchId: table.branchId,
        tableId: table._id,
        orderType: table.orderType,
        tableNumber: table.tableNumber,
        type,
        visitorId,
        ...(isDishEvent ? { menuItemId } : {}),
    })
    response.status(204).end()
})

export default router
