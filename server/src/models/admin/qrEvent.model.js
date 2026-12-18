import mongoose from 'mongoose'

/**
 * QrEvent: one interaction of a customer with the QR menu.
 *
 * Written by `POST /public/analytics/events`, read by the super admin's QR
 * analytics. `visitorId` is a random id kept in the customer's browser: it is
 * only used to count unique visitors and is never linked to a name or phone.
 */

const { Schema } = mongoose

export const QR_EVENT_TYPES = ['scan', 'dish_view', 'add_to_cart', 'order_placed']

/** Events that are about one dish. */
export const DISH_EVENT_TYPES = ['dish_view', 'add_to_cart']

const qrEventSchema = new Schema(
    {
        adminId: { type: Schema.Types.ObjectId, ref: 'Admin', required: true },
        branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true },
        tableId: { type: Schema.Types.ObjectId, ref: 'Table', required: true },
        type: { type: String, enum: QR_EVENT_TYPES, required: true },
        visitorId: { type: String, required: true, maxlength: 64 },
        // Kept on the event so the history survives a deleted or renamed table.
        orderType: { type: String, enum: ['dine_in', 'takeaway'], default: 'dine_in' },
        tableNumber: { type: String, default: '' },
        menuItemId: { type: Schema.Types.ObjectId, ref: 'MenuItem' },
    },
    {
        timestamps: { createdAt: true, updatedAt: false },
        collection: 'qr_events',
    },
)

qrEventSchema.index({ createdAt: -1 })
qrEventSchema.index({ adminId: 1, createdAt: -1 })

const QrEvent = mongoose.models.QrEvent || mongoose.model('QrEvent', qrEventSchema)

export default QrEvent
