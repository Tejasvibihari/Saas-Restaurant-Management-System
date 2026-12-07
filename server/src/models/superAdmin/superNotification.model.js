import mongoose from 'mongoose'

const { Schema } = mongoose

const superNotificationSchema = new Schema(
    {
        type: {
            type: String,
            enum: ['support_message', 'system'],
            default: 'support_message',
        },
        threadId: {
            type: Schema.Types.ObjectId,
            ref: 'SupportThread',
            default: null,
        },
        adminId: {
            type: Schema.Types.ObjectId,
            ref: 'Admin',
            default: null,
        },
        title: { type: String, required: true, trim: true, maxlength: 140 },
        description: { type: String, required: true, trim: true, maxlength: 300 },
        read: { type: Boolean, default: false, index: true },
    },
    {
        timestamps: true,
        collection: 'super_notifications',
    },
)

superNotificationSchema.index({ createdAt: -1 })

const SuperNotification =
    mongoose.models.SuperNotification ||
    mongoose.model('SuperNotification', superNotificationSchema)

export default SuperNotification
