import mongoose from 'mongoose'

export const AUDIT_CATEGORIES = [
    'auth',
    'features',
    'plans',
    'users',
    'subscriptions',
    'settings',
    'releases',
    'system',
]

export const AUDIT_SEVERITIES = ['info', 'warning', 'critical']

export const AUDIT_STATUSES = ['success', 'failure']

const superAuditLogSchema = new mongoose.Schema(
    {
        actorId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'SuperAdmin',
            default: null,
            index: true,
        },
        actorName: {
            type: String,
            trim: true,
            default: 'System',
            maxlength: 120,
        },
        actorEmail: {
            type: String,
            trim: true,
            lowercase: true,
            default: '',
            maxlength: 254,
        },
        actorRole: {
            type: String,
            trim: true,
            default: 'superAdmin',
            maxlength: 40,
        },
        action: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100,
            index: true,
        },
        category: {
            type: String,
            required: true,
            enum: AUDIT_CATEGORIES,
            default: 'system',
            index: true,
        },
        severity: {
            type: String,
            enum: AUDIT_SEVERITIES,
            default: 'info',
            index: true,
        },
        status: {
            type: String,
            enum: AUDIT_STATUSES,
            default: 'success',
            index: true,
        },
        targetType: {
            type: String,
            trim: true,
            default: '',
            maxlength: 60,
        },
        targetId: {
            type: String,
            trim: true,
            default: '',
            maxlength: 120,
        },
        targetLabel: {
            type: String,
            trim: true,
            default: '',
            maxlength: 200,
        },
        summary: {
            type: String,
            required: true,
            trim: true,
            maxlength: 500,
        },
        metadata: {
            type: mongoose.Schema.Types.Mixed,
            default: null,
        },
        ipAddress: {
            type: String,
            trim: true,
            default: '',
            maxlength: 100,
        },
        userAgent: {
            type: String,
            trim: true,
            default: '',
            maxlength: 400,
        },
    },
    {
        timestamps: { createdAt: true, updatedAt: false },
        collection: 'super_audit_logs',
    },
)

superAuditLogSchema.index({ createdAt: -1 })
superAuditLogSchema.index({ category: 1, createdAt: -1 })
superAuditLogSchema.index({ severity: 1, createdAt: -1 })

superAuditLogSchema.methods.toClient = function toClient() {
    return {
        id: String(this._id),
        actorId: this.actorId ? String(this.actorId) : null,
        actorName: this.actorName,
        actorEmail: this.actorEmail,
        actorRole: this.actorRole,
        action: this.action,
        category: this.category,
        severity: this.severity,
        status: this.status,
        targetType: this.targetType,
        targetId: this.targetId,
        targetLabel: this.targetLabel,
        summary: this.summary,
        metadata: this.metadata,
        ipAddress: this.ipAddress,
        userAgent: this.userAgent,
        createdAt: this.createdAt,
    }
}

const SuperAuditLog =
    mongoose.models.SuperAuditLog ||
    mongoose.model('SuperAuditLog', superAuditLogSchema)

export default SuperAuditLog
