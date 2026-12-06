import mongoose from 'mongoose'

const { Schema } = mongoose

const devicePushTokenSchema = new Schema(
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
            default: null,
        },
        actorId: {
            type: String,
            required: true,
            index: true,
        },
        roleKey: {
            type: String,
            required: true,
        },
        permissions: {
            type: [String],
            default: [],
        },
        token: {
            type: String,
            required: true,
            unique: true,
            trim: true,
        },
        platform: {
            type: String,
            enum: ['android', 'ios', 'web'],
            default: 'android',
        },
    },
    {
        timestamps: true,
        collection: 'device_push_tokens',
    },
)

devicePushTokenSchema.index({ adminId: 1, roleKey: 1, branchId: 1 })

const DevicePushToken =
    mongoose.models.DevicePushToken ||
    mongoose.model('DevicePushToken', devicePushTokenSchema)

export default DevicePushToken
