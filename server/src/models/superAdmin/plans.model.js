import mongoose from 'mongoose'

/**
 * Plan: a subscription package the Super Admin sells to restaurants. A plan
 * is a set of Features, each switched on/off, with a number for limit-type
 * features (e.g. max_branches = 3).
 *
 * One restaurant owner (admin) can run many branches; whether those branches
 * share a menu, and which of delivery / dine-in / takeaway they offer, is
 * decided purely by which features the plan contains.
 *
 * The settings model already points at this model by name
 * (onboarding.defaultPlanId -> "Plan").
 *
 * Usage
 *   const plan = await Plan.findById(id).populate('features.feature');
 *   plan.toEntitlements();
 *   // { dine_in: true, delivery: false, max_branches: 3, max_staff: null }
 */

const { Schema } = mongoose

export const PLAN_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

const planFeatureSchema = new Schema(
    {
        feature: { type: Schema.Types.ObjectId, ref: 'Feature', required: true },
        /** false = listed on the plan but switched off (shown as "not included"). */
        enabled: { type: Boolean, default: true },
        /** Only for limit-type features. null = unlimited. */
        limit: {
            type: Number,
            min: 0,
            default: null,
            validate: {
                validator: (value) => value === null || Number.isInteger(value),
                message: 'limit must be a whole number, or null for unlimited.',
            },
        },
    },
    { _id: false },
)

const planSchema = new Schema(
    {
        name: { type: String, required: true, trim: true, maxlength: 100 },
        slug: {
            type: String,
            required: true,
            unique: true,
            trim: true,
            lowercase: true,
            maxlength: 100,
            match: PLAN_SLUG_PATTERN,
        },
        description: { type: String, trim: true, maxlength: 500, default: '' },

        currency: {
            type: String,
            default: 'INR',
            uppercase: true,
            trim: true,
            match: /^[A-Z]{3}$/, // ISO 4217
        },
        /** Price per billing cycle, in major units (e.g. rupees). 0 = free. */
        pricing: {
            monthly: { type: Number, min: 0, default: 0 },
            yearly: { type: Number, min: 0, default: 0 },
        },
        /** null = use the platform default (SuperSetting.subscription.trialDays). */
        trialDays: { type: Number, min: 0, max: 365, default: null },

        features: {
            type: [planFeatureSchema],
            default: [],
            validate: {
                validator: (items) => {
                    const ids = items.map((item) => String(item.feature))
                    return new Set(ids).size === ids.length
                },
                message: 'A feature can only appear once in a plan.',
            },
        },

        isActive: { type: Boolean, default: true },
        /** Public plans are listed on the pricing / sign-up pages. */
        isPublic: { type: Boolean, default: true },
        /** Highlight as "most popular" on the pricing page. */
        isFeatured: { type: Boolean, default: false },
        sortOrder: { type: Number, default: 0 },

        createdBy: { type: Schema.Types.ObjectId, ref: 'SuperAdmin', default: null },
        updatedBy: { type: Schema.Types.ObjectId, ref: 'SuperAdmin', default: null },
    },
    {
        timestamps: true,
        collection: 'plans',
    },
)

planSchema.index({ 'features.feature': 1 })
planSchema.index({ isActive: 1, isPublic: 1, sortOrder: 1 })

/**
 * Flattens a plan whose `features.feature` is populated into a lookup the
 * tenant apps can check:
 *   boolean feature -> true / false
 *   limit feature   -> number, null (unlimited), or 0 when switched off
 * Entries whose feature is not populated (or was removed) are skipped.
 */
planSchema.methods.toEntitlements = function toEntitlements() {
    const entitlements = {}
    for (const item of this.features) {
        const feature = item.feature
        if (!feature?.key) continue

        if (feature.valueType === 'limit') {
            entitlements[feature.key] = item.enabled ? item.limit : 0
        } else {
            entitlements[feature.key] = item.enabled
        }
    }
    return entitlements
}

const Plan = mongoose.models.Plan || mongoose.model('Plan', planSchema)

export default Plan
