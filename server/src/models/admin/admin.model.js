import mongoose from "mongoose";

/**
 * Admin: restaurant owner account who owns and manages all branches of their brand.
 *
 * This represents the owner profile & their restaurant's main identity, NOT a
 * specific physical branch (branches live in the separate Branch model).
 *
 * Supports:
 *   1. Email or mobile number signup + OTP verification + password
 *   2. Google OAuth signup/login (googleId + emailVerified)
 *   3. Account linking (both "local" and "google" in authProviders)
 *   4. Embedded subscription plan snapshot + included features for fast entitlement checks
 *   5. Onboarding step tracking (account -> restaurant -> branch -> manager -> menu -> theme -> completed)
 */

const { Schema } = mongoose;

export const ONBOARDING_STEPS = [
    "account",
    "restaurant",
    "branch",
    "manager",
    "menu",
    "theme",
    "completed",
];

const subscribedFeatureSchema = new Schema(
    {
        featureId: { type: Schema.Types.ObjectId, ref: "Feature", required: true },
        key: { type: String, required: true, trim: true, lowercase: true },
        name: { type: String, trim: true, default: "" },
        valueType: { type: String, enum: ["boolean", "limit"], default: "boolean" },
        enabled: { type: Boolean, default: true },
        /** Only for limit-type features. null = unlimited. */
        limit: { type: Number, min: 0, default: null },
    },
    { _id: false },
);

const adminSchema = new Schema(
    {
        /* 1. Profile & Contact (email or mobile number) */
        name: {
            type: String,
            trim: true,
            maxlength: 100,
        },
        email: {
            type: String,
            unique: true,
            sparse: true,
            lowercase: true,
            trim: true,
            maxlength: 254,
            match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
        },
        phone: {
            type: String,
            unique: true,
            sparse: true,
            trim: true,
            maxlength: 20,
        },
        avatarUrl: {
            type: String,
            trim: true,
        },

        /* 2. Restaurant Main Identity (owner-level; branches are separate) */
        restaurant: {
            name: { type: String, trim: true, maxlength: 120, default: "" },
            category: { type: String, trim: true, maxlength: 80, default: "" },
            cuisine: { type: String, trim: true, maxlength: 80, default: "" },
            country: { type: String, trim: true, maxlength: 80, default: "" },
            city: { type: String, trim: true, maxlength: 80, default: "" },
            logoUrl: { type: String, trim: true },
        },

        /* 3. Authentication (local email/phone + password, and Google OAuth) */
        passwordHash: {
            type: String,
            select: false,
        },
        googleId: {
            type: String,
            unique: true,
            sparse: true,
            select: false,
        },
        authProviders: {
            type: [String],
            enum: ["local", "google"],
            default: ["local"],
        },
        emailVerified: {
            type: Boolean,
            default: false,
        },
        phoneVerified: {
            type: Boolean,
            default: false,
        },

        /* 4. Role & Account Lifecycle */
        role: {
            type: String,
            enum: ["admin"],
            default: "admin",
            immutable: true,
        },
        status: {
            type: String,
            enum: ["active", "pending", "suspended"],
            default: "active",
        },

        /* 5. Onboarding Flow State */
        onboarding: {
            isComplete: { type: Boolean, default: false },
            currentStep: {
                type: String,
                enum: ONBOARDING_STEPS,
                default: "account",
            },
            menuSetupChoice: {
                type: String,
                enum: ["manual_items", "categories_and_items", "skipped", null],
                default: null,
            },
            completedAt: { type: Date, default: null },
        },

        /* 6. Subscription Plan & Included Features */
        subscription: {
            planId: {
                type: Schema.Types.ObjectId,
                ref: "Plan",
                default: null,
            },
            planName: { type: String, trim: true, default: "" },
            planSlug: { type: String, trim: true, lowercase: true, default: "" },
            billingCycle: {
                type: String,
                enum: ["free", "monthly", "yearly"],
                default: "free",
            },
            status: {
                type: String,
                enum: ["none", "trial", "active", "past_due", "cancelled"],
                default: "none",
            },
            trialEndsAt: { type: Date, default: null },
            currentPeriodStart: { type: Date, default: null },
            currentPeriodEnd: { type: Date, default: null },
            /** Snapshot of features included in the admin's active plan. */
            features: {
                type: [subscribedFeatureSchema],
                default: [],
            },
        },

        /* 7. Security & Login Tracking */
        lastLoginAt: {
            type: Date,
            default: null,
        },
        lastLoginProvider: {
            type: String,
            enum: ["local", "google"],
            default: null,
        },
        failedLoginAttempts: {
            type: Number,
            default: 0,
            select: false,
        },
        lockUntil: {
            type: Date,
            default: null,
            select: false,
        },
    },
    {
        timestamps: true,
        collection: "admins",
    },
);

/* Ensure at least an email or mobile number is present */
adminSchema.pre("validate", function () {
    if (!this.email && !this.phone) {
        this.invalidate("email", "Either email or mobile number is required.");
    }
});

/* -------------------------------------------------------------------
   Instance methods
-------------------------------------------------------------------- */

/** True when the account is currently locked due to repeated failed logins. */
adminSchema.methods.isLocked = function isLocked(now = new Date()) {
    return Boolean(this.lockUntil && this.lockUntil > now);
};

/** True when the admin's subscription includes `featureKey` and it is enabled. */
adminSchema.methods.hasFeature = function hasFeature(featureKey) {
    const item = this.subscription?.features?.find((f) => f.key === featureKey);
    return Boolean(item?.enabled);
};

/**
 * Returns the numeric limit for a limit-type feature, `null` for unlimited,
 * or `0` if the feature is missing or disabled.
 */
adminSchema.methods.getFeatureLimit = function getFeatureLimit(featureKey) {
    const item = this.subscription?.features?.find((f) => f.key === featureKey);
    if (!item || !item.enabled) return 0;
    return item.limit ?? null;
};

/** Safe profile object for API responses (strips internal security fields). */
adminSchema.methods.toPublic = function toPublic() {
    return {
        id: this._id,
        name: this.name ?? "",
        email: this.email ?? null,
        phone: this.phone ?? null,
        avatarUrl: this.avatarUrl ?? null,
        restaurant: this.restaurant,
        authProviders: this.authProviders,
        emailVerified: this.emailVerified,
        phoneVerified: this.phoneVerified,
        role: this.role,
        status: this.status,
        onboarding: this.onboarding,
        subscription: this.subscription,
        lastLoginAt: this.lastLoginAt,
        createdAt: this.createdAt,
        updatedAt: this.updatedAt,
    };
};

const Admin = mongoose.models.Admin || mongoose.model("Admin", adminSchema);

export default Admin;
