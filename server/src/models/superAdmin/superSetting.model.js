import mongoose from "mongoose";

/**
 * SuperSetting: platform-wide configuration owned by the Super Admin.
 *
 * Exactly ONE document exists (a singleton, identified by key = "global").
 * Every restaurant (tenant) is affected by these values.
 *
 * This file only defines the SHAPE of the data (types + defaults).
 * Validation (ranges, formats, allowed values) is handled elsewhere, e.g. in
 * the request validators. The "e.g." notes below are hints for that layer.
 *
 * Do NOT store real secrets here (payment secret keys, JWT secrets). Keep those in
 * environment variables or a secret manager. The one exception, notifications.smtp.pass,
 * is stored encrypted (utils/secretBox.js) and is removed from every JSON response.
 *
 * Usage
 *   const settings = await SuperSetting.getSettings();
 *   await SuperSetting.updateSettings({ security: { pinLength: 6 } }, adminId);
 *   res.json(settings.toPublic());   // safe subset for login pages / tenant apps
 */

const { Schema } = mongoose;

const SINGLETON_KEY = "global";

// Sections a caller may update through updateSettings().
const SECTIONS = [
    "general",
    "security",
    "maintenance",
    "onboarding",
    "subscription",
    "billing",
    "payments",
    "notifications",
    "limits",
    "dataRetention",
    "legal",
];

const superSettingSchema = new Schema(
    {
        /** Fixed value that guarantees a single settings document. */
        key: { type: String, default: SINGLETON_KEY, unique: true },

        /* 1. GENERAL: platform identity and regional defaults */
        general: {
            platformName: { type: String, default: "Restaurant" },
            legalCompanyName: { type: String, default: "" },
            logoUrl: { type: String },
            faviconUrl: { type: String },
            websiteUrl: { type: String },
            supportEmail: { type: String, default: "" },
            supportPhone: { type: String, default: "" },
            supportWhatsapp: { type: String, default: "" },
            supportAvailable: { type: Boolean, default: true },
            supportAiAutoReply: { type: Boolean, default: true },
            address: {
                line1: { type: String },
                line2: { type: String },
                city: { type: String },
                state: { type: String },
                country: { type: String },
                postalCode: { type: String },
            },
            defaultTimezone: { type: String, default: "Asia/Kolkata" }, // IANA, e.g. "Asia/Kolkata"
            defaultLanguage: { type: String, default: "en" },
            defaultCurrency: { type: String, default: "INR" }, // ISO 4217, e.g. "INR"
            dateFormat: { type: String, default: "DD/MM/YYYY" }, // DD/MM/YYYY | MM/DD/YYYY | YYYY-MM-DD
            timeFormat: { type: String, default: "12h" }, // 12h | 24h
            deliveryEnabled: { type: Boolean, default: false },
            /** Small credit printed on every restaurant QR card (designed, printed or downloaded). */
            qrCreditEnabled: { type: Boolean, default: true },
            qrCreditText: { type: String, trim: true, maxlength: 60, default: "by Root Technology" },
        },

        /* 2. SECURITY: rules for signing in to the admin panel */
        security: {
            passwordPolicy: {
                minLength: { type: Number, default: 8 },
                requireUppercase: { type: Boolean, default: true },
                requireLowercase: { type: Boolean, default: true },
                requireNumber: { type: Boolean, default: true },
                requireSymbol: { type: Boolean, default: false },
            },
            pinLength: { type: Number, default: 4 }, // 4 or 6; applies to new/changed PINs
            maxLoginAttempts: { type: Number, default: 5 },
            lockoutMinutes: { type: Number, default: 15 },
            sessionTimeoutMinutes: { type: Number, default: 60 }, // idle timeout
            refreshTokenDays: { type: Number, default: 7 },
            requireTwoFactor: { type: Boolean, default: false },
            ipAllowlist: { type: [String], default: [] }, // empty = allow any IP; IPs or CIDR ranges
        },

        /* 3. MAINTENANCE: planned downtime switch */
        maintenance: {
            enabled: { type: Boolean, default: false },
            message: {
                type: String,
                default: "We're performing scheduled maintenance. Please check back soon.",
            },
            startsAt: { type: Date },
            endsAt: { type: Date },
        },

        /* 4. ONBOARDING: how new restaurants join */
        onboarding: {
            allowSelfSignup: { type: Boolean, default: false },
            requireEmailVerification: { type: Boolean, default: true },
            requireManualApproval: { type: Boolean, default: true },
            defaultPlanId: { type: Schema.Types.ObjectId, ref: "Plan", default: null },
        },

        /* 5. SUBSCRIPTION: trial, expiry and renewal behaviour */
        subscription: {
            trialDays: { type: Number, default: 365 },
            gracePeriodDays: { type: Number, default: 7 },
            autoSuspendAfterGrace: { type: Boolean, default: true },
            renewalReminderDays: { type: [Number], default: [7, 3, 1] }, // days before expiry
            allowPlanDowngrade: { type: Boolean, default: true },
            prorateUpgrades: { type: Boolean, default: true },
        },

        /* 6. BILLING: tax and invoice appearance */
        billing: {
            taxName: { type: String, default: "Tax" }, // GST, VAT...
            defaultTaxRate: { type: Number, default: 0 }, // percent
            taxInclusivePricing: { type: Boolean, default: false },
            companyTaxId: { type: String }, // GSTIN, VAT number...
            invoicePrefix: { type: String, default: "INV" },
            invoiceFooter: { type: String },
        },

        /* 7. PAYMENTS: gateway that collects subscription fees (public data only) */
        payments: {
            provider: { type: String, default: "none" }, // none | stripe | razorpay | paypal
            mode: { type: String, default: "test" }, // test | live
            publicKey: { type: String },
        },

        /* 8. NOTIFICATIONS: outgoing email identity, SMTP, WhatsApp templates & platform channels */
        notifications: {
            fromName: { type: String },
            fromEmail: { type: String },
            replyToEmail: { type: String },
            adminAlertEmails: { type: [String], default: [] },
            channels: {
                emailEnabled: { type: Boolean, default: true },
                whatsappEnabled: { type: Boolean, default: true },
                pushEnabled: { type: Boolean, default: true },
                soundEnabled: { type: Boolean, default: true },
            },
            smtp: {
                host: { type: String, default: "" },
                port: { type: Number, default: 587 },
                secure: { type: Boolean, default: false },
                user: { type: String, default: "" },
                pass: { type: String, default: "" },
            },
            whatsappTemplate: {
                orderAlertTemplateName: { type: String, default: "order_alert" },
                customerAlertTemplateName: {
                    type: String,
                    default: "customer_order_update",
                },
                languageCode: { type: String, default: "en" },
                bodyTemplate: {
                    type: String,
                    default:
                        "Hello {{customerName}}, your order #{{orderNumber}} at {{restaurantName}} is {{status}}. Total: {{total}}.",
                },
            },
            events: {
                newRestaurant: { type: Boolean, default: true },
                paymentFailed: { type: Boolean, default: true },
                subscriptionExpiring: { type: Boolean, default: true },
                newSupportTicket: { type: Boolean, default: true },
                securityAlert: { type: Boolean, default: true },
            },
        },

        /* 9. LIMITS: protect the platform from abuse */
        limits: {
            apiRateLimit: {
                windowSeconds: { type: Number, default: 60 },
                maxRequests: { type: Number, default: 120 },
            },
            upload: {
                maxFileSizeMB: { type: Number, default: 5 },
                allowedMimeTypes: {
                    type: [String],
                    default: ["image/jpeg", "image/png", "image/webp", "application/pdf"],
                },
            },
        },

        /* 10. DATA RETENTION: how long records are kept */
        dataRetention: {
            auditLogRetentionDays: { type: Number, default: 365 },
            deletedRestaurantRetentionDays: { type: Number, default: 30 },
        },

        /* 11. LEGAL: links shown at sign-up and in the footer */
        legal: {
            termsUrl: { type: String },
            privacyUrl: { type: String },
            cookiePolicyUrl: { type: String },
        },

        /* 12. AI: PIN that restaurants must enter to use premium (OpenAI) models.
           Managed only through /super-admin/settings/ai-pin, never via PATCH.
           The hash is never selected by default and never sent to clients. */
        ai: {
            premiumPinHash: { type: String, default: "", select: false },
            premiumPinUpdatedAt: { type: Date, default: null },
        },

        /* Meta */
        updatedBy: { type: Schema.Types.ObjectId, ref: "SuperAdmin", default: null },
    },
    {
        timestamps: true,
        collection: "super_settings",
        toJSON: {
            transform(_doc, ret) {
                if (ret.ai) delete ret.ai.premiumPinHash;
                // BUG-014: the SMTP password never leaves the server; clients only learn whether one is saved.
                if (ret.notifications?.smtp) {
                    ret.notifications.smtp.passSet = Boolean(ret.notifications.smtp.pass);
                    ret.notifications.smtp.pass = "";
                }
                return ret;
            },
        },
    },
);

/* -------------------------------------------------------------------
   Helpers
-------------------------------------------------------------------- */

const isPlainObject = (value) =>
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    !(value instanceof Date) &&
    !(value instanceof mongoose.Types.ObjectId);

/** { a: { b: 1 } } -> { "a.b": 1 }. Arrays and primitives are leaves. */
export function flattenToDotPaths(obj, prefix = "", out = {}) {
    for (const [k, v] of Object.entries(obj)) {
        const path = prefix ? `${prefix}.${k}` : k;
        if (isPlainObject(v) && Object.keys(v).length > 0) flattenToDotPaths(v, path, out);
        else out[path] = v;
    }
    return out;
}

/* -------------------------------------------------------------------
   Statics
-------------------------------------------------------------------- */

/** Returns the settings document, creating it with defaults on first use. */
superSettingSchema.statics.getSettings = function getSettings() {
    return this.findOneAndUpdate(
        { key: SINGLETON_KEY },
        { $setOnInsert: { key: SINGLETON_KEY } },
        { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true },
    );
};

/**
 * Partially updates settings. Only the fields you pass are changed, so
 * { security: { pinLength: 6 } } will not reset the rest of `security`.
 * Input is NOT validated here; validate before calling.
 *
 * @param {object} patch   e.g. { general: { platformName: "Acme" } }
 * @param {string} adminId _id of the super admin making the change
 */
superSettingSchema.statics.updateSettings = function updateSettings(patch, adminId) {
    const clean = {};
    for (const section of SECTIONS) {
        if (isPlainObject(patch?.[section])) clean[section] = patch[section];
    }

    return this.findOneAndUpdate(
        { key: SINGLETON_KEY },
        {
            $set: { ...flattenToDotPaths(clean), updatedBy: adminId ?? null },
            $setOnInsert: { key: SINGLETON_KEY },
        },
        {
            returnDocument: 'after',
            upsert: true,
            setDefaultsOnInsert: true,
            runValidators: true,
        },
    );
};

/* -------------------------------------------------------------------
   Instance methods
-------------------------------------------------------------------- */

/**
 * Safe subset that can be sent to anyone (login page, restaurant apps).
 * Never include IP allowlists, alert emails or anything operational.
 */
superSettingSchema.methods.toPublic = function toPublic() {
    const s = this.toObject();
    return {
        platformName: s.general.platformName,
        logoUrl: s.general.logoUrl ?? null,
        faviconUrl: s.general.faviconUrl ?? null,
        supportEmail: s.general.supportEmail ?? null,
        supportPhone: s.general.supportPhone ?? null,
        defaultLanguage: s.general.defaultLanguage,
        defaultCurrency: s.general.defaultCurrency,
        defaultTimezone: s.general.defaultTimezone,
        dateFormat: s.general.dateFormat,
        timeFormat: s.general.timeFormat,
        maintenance: {
            enabled: s.maintenance.enabled,
            message: s.maintenance.message,
            endsAt: s.maintenance.endsAt ?? null,
        },
        onboarding: { allowSelfSignup: s.onboarding.allowSelfSignup },
        features: {
            deliveryEnabled: Boolean(s.general?.deliveryEnabled),
        },
        passwordPolicy: s.security.passwordPolicy,
        pinLength: s.security.pinLength,
        legal: s.legal,
    };
};

/** True while maintenance mode is on and inside its (optional) time window. */
superSettingSchema.methods.isMaintenanceActive = function isMaintenanceActive(now = new Date()) {
    const m = this.maintenance;
    if (!m.enabled) return false;
    if (m.startsAt && now < m.startsAt) return false;
    if (m.endsAt && now > m.endsAt) return false;
    return true;
};

const SuperSetting =
    mongoose.models.SuperSetting || mongoose.model("SuperSetting", superSettingSchema);

export default SuperSetting;