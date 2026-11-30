import mongoose from 'mongoose'

/**
 * Feature: one capability of the restaurant platform that the Super Admin
 * can switch on or off (or put a limit on) inside a Plan.
 *
 * Examples
 *   dine_in        boolean   "Dine-in service"
 *   delivery       boolean   "Delivery service"
 *   shared_menu    boolean   "One menu shared by all branches"
 *   max_branches   limit     "Number of branches"  (unit: "branches")
 *
 * valueType
 *   boolean  a plan either includes the feature or it does not
 *   limit    a plan includes it with a number (e.g. 3 branches); the plan
 *            stores `limit: null` to mean "unlimited"
 *
 * `key` and `valueType` never change after creation because plans and, later,
 * the tenant apps refer to features by key.
 *
 * `dependsOn` lists feature keys that must also be enabled in a plan for this
 * one to work (e.g. table_management needs dine_in). The plan API enforces it.
 */

const { Schema } = mongoose

export const FEATURE_CATEGORIES = [
    'service',
    'branch',
    'menu',
    'orders',
    'payments',
    'staff',
    'inventory',
    'customers',
    'marketing',
    'reports',
    'integrations',
    'branding',
    'support',
    'other',
]

export const FEATURE_VALUE_TYPES = ['boolean', 'limit']

export const FEATURE_KEY_PATTERN = /^[a-z][a-z0-9_]{1,63}$/

const featureSchema = new Schema(
    {
        /** Stable machine name, e.g. "dine_in". Used in code and in plans. */
        key: {
            type: String,
            required: true,
            unique: true,
            trim: true,
            lowercase: true,
            immutable: true,
            match: FEATURE_KEY_PATTERN,
        },
        name: { type: String, required: true, trim: true, maxlength: 100 },
        description: { type: String, trim: true, maxlength: 500, default: '' },
        category: {
            type: String,
            enum: FEATURE_CATEGORIES,
            default: 'other',
        },
        valueType: {
            type: String,
            enum: FEATURE_VALUE_TYPES,
            default: 'boolean',
            immutable: true,
        },
        /** Label for the number of a limit feature, e.g. "branches". */
        unit: { type: String, trim: true, maxlength: 30 },
        /** Keys of features that must be enabled alongside this one. */
        dependsOn: {
            type: [{ type: String, trim: true, lowercase: true, match: FEATURE_KEY_PATTERN }],
            default: [],
        },
        /** Inactive features cannot be added to new plans. */
        isActive: { type: Boolean, default: true },
        /** Display order inside a category (lower first). */
        sortOrder: { type: Number, default: 0 },

        createdBy: { type: Schema.Types.ObjectId, ref: 'SuperAdmin', default: null },
        updatedBy: { type: Schema.Types.ObjectId, ref: 'SuperAdmin', default: null },
    },
    {
        timestamps: true,
        collection: 'features',
    },
)

featureSchema.index({ category: 1, sortOrder: 1, name: 1 })

const Feature = mongoose.models.Feature || mongoose.model('Feature', featureSchema)

export default Feature
