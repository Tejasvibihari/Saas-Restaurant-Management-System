import mongoose from 'mongoose'

const { Schema } = mongoose

const notificationSchema = new Schema(
    {
        adminId: {
            type: Schema.Types.ObjectId,
            ref: 'Admin',
            required: true,
            index: true,
        },
        branchId: {
            type: Schema.Types.ObjectId,
            ref: 'Branch',
            required: true,
            index: true,
        },
        orderId: {
            type: Schema.Types.ObjectId,
            ref: 'Order',
            default: null,
        },
        eventType: {
            type: String,
            enum: [
                'order_created',
                'order_updated',
                'order_cancelled',
                'payment_submitted',
                'payment_confirmed',
                'support_reply',
                'low_inventory',
            ],
            required: true,
        },
        /** Roles allowed to receive this notification (e.g. owner, branch_manager, kitchen, waiter, cashier) */
        targetRoles: {
            type: [String],
            default: ['owner', 'branch_manager'],
        },
        title: { type: String, required: true, trim: true, maxlength: 120 },
        message: { type: String, required: true, trim: true, maxlength: 300 },
        readBy: {
            type: [String],
            default: [],
        },
    },
    {
        timestamps: true,
        collection: 'notifications',
    },
)

notificationSchema.index({ adminId: 1, branchId: 1, createdAt: -1 })

const Notification =
    mongoose.models.Notification ||
    mongoose.model('Notification', notificationSchema)

export default Notification
