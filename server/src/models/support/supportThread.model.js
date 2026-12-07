import mongoose from 'mongoose'

const { Schema } = mongoose

const supportMessageSchema = new Schema(
    {
        senderType: {
            type: String,
            enum: ['admin', 'super_admin', 'ai'],
            required: true,
        },
        senderName: {
            type: String,
            trim: true,
            maxlength: 120,
            default: '',
        },
        text: {
            type: String,
            required: true,
            trim: true,
            maxlength: 4000,
        },
        readByAdmin: { type: Boolean, default: false },
        readBySuperAdmin: { type: Boolean, default: false },
        readAt: { type: Date, default: null },
    },
    { timestamps: true },
)

const supportThreadSchema = new Schema(
    {
        adminId: {
            type: Schema.Types.ObjectId,
            ref: 'Admin',
            required: true,
            unique: true,
            index: true,
        },
        restaurantName: { type: String, trim: true, default: '' },
        adminName: { type: String, trim: true, default: '' },
        adminEmail: { type: String, trim: true, default: '' },
        adminPhone: { type: String, trim: true, default: '' },
        status: {
            type: String,
            enum: ['open', 'resolved'],
            default: 'open',
            index: true,
        },
        unreadByAdmin: { type: Number, default: 0, min: 0 },
        unreadBySuperAdmin: { type: Number, default: 0, min: 0 },
        lastMessageText: { type: String, trim: true, default: '' },
        lastMessageAt: { type: Date, default: Date.now, index: true },
        lastSender: {
            type: String,
            enum: ['admin', 'super_admin', 'ai', ''],
            default: '',
        },
        collectedQuerySummary: { type: String, trim: true, default: '' },
        messages: { type: [supportMessageSchema], default: [] },
    },
    {
        timestamps: true,
        collection: 'support_threads',
    },
)

const SupportThread =
    mongoose.models.SupportThread ||
    mongoose.model('SupportThread', supportThreadSchema)

export default SupportThread
