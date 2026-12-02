import mongoose from 'mongoose'

const superAdminSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            trim: true,
            maxlength: 100,
        },
        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true,
            maxlength: 254,
            match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
        },
        passwordHash: {
            type: String,
            required: true,
            select: false,
        },
        loginPinHash: {
            type: String,
            required: true,
            select: false,
        },
        role: {
            type: String,
            enum: ['superAdmin'],
            default: 'superAdmin',
            immutable: true,
        },
    },
    { timestamps: true },
)

const SuperAdmin =
    mongoose.models.SuperAdmin ||
    mongoose.model('SuperAdmin', superAdminSchema)

export default SuperAdmin