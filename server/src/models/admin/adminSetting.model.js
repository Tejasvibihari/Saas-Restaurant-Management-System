import mongoose from "mongoose";
import { flattenToDotPaths } from "../superAdmin/superSetting.model.js";

/**
 * AdminSetting: per-admin configuration for the restaurant owner's dashboard
 * and default preferences across their branches.
 *
 * Exactly ONE document exists per Admin (keyed by unique `adminId`).
 *
 * Usage
 *   const settings = await AdminSetting.getForAdmin(adminId);
 *   await AdminSetting.updateForAdmin(adminId, {
 *       appearance: { primaryColor: "#ff6b6b", waveColor: "#4ecdc4" },
 *   });
 */

const { Schema } = mongoose;

const SECTIONS = [
    "appearance",
    "general",
    "notifications",
    "operations",
    "security",
    "billing",
];

const isPlainObject = (value) =>
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    !(value instanceof Date) &&
    !(value instanceof mongoose.Types.ObjectId);

const adminSettingSchema = new Schema(
    {
        adminId: {
            type: Schema.Types.ObjectId,
            ref: "Admin",
            required: true,
            unique: true,
        },

        /* 1. APPEARANCE: dashboard theme, brand colors & click wave effect */
        appearance: {
            theme: {
                type: String,
                enum: ["dark", "light", "system"],
                default: "dark",
            },
            cuisineTheme: {
                type: String,
                enum: [
                    "north_indian",
                    "south_indian",
                    "chinese",
                    "italian",
                    "multi_cuisine",
                    "custom",
                ],
                default: "custom",
            },
            primaryColor: { type: String, default: "#8ab4ff" },
            waveEnabled: { type: Boolean, default: true },
            waveOpacity: { type: Number, default: 0.6 },
            /**
             * Wave color mode:
             *   - "random": picks random colors on each wave
             *   - "solid": uses `waveColor`
             *   - "gradient": uses `waveGradient.colors`
             */
            waveMode: {
                type: String,
                enum: ["random", "solid", "gradient"],
                default: "random",
            },
            waveColor: { type: String, default: "#8ab4ff" },
            waveGradient: {
                colors: { type: [String], default: ["#8ab4ff", "#a78bfa"] },
                angle: { type: Number, default: 135 },
            },
            sidebarCollapsed: { type: Boolean, default: false },
            compactMode: { type: Boolean, default: false },
            logoUrl: { type: String },
            faviconUrl: { type: String },
        },

        /* 2. GENERAL: regional & formatting defaults for the owner panel */
        general: {
            defaultTimezone: { type: String, default: "UTC" },
            defaultLanguage: { type: String, default: "en" },
            defaultCurrency: { type: String, default: "USD" },
            dateFormat: { type: String, default: "DD/MM/YYYY" },
            timeFormat: { type: String, default: "12h" },
        },

        /* 3. NOTIFICATIONS: owner alerts across branches */
        notifications: {
            emailEnabled: { type: Boolean, default: true },
            smsEnabled: { type: Boolean, default: false },
            pushEnabled: { type: Boolean, default: true },
            soundEnabled: { type: Boolean, default: true },
            events: {
                newOrder: { type: Boolean, default: true },
                orderCancelled: { type: Boolean, default: true },
                lowInventory: { type: Boolean, default: true },
                dailySummary: { type: Boolean, default: true },
                staffAlert: { type: Boolean, default: true },
                securityAlert: { type: Boolean, default: true },
            },
        },

        /* 4. OPERATIONS: default restaurant/branch operational settings */
        operations: {
            autoAcceptOrders: { type: Boolean, default: false },
            defaultTaxRate: { type: Number, default: 0 },
            taxInclusivePricing: { type: Boolean, default: false },
            serviceChargePercent: { type: Number, default: 0 },
            defaultPrepTimeMinutes: { type: Number, default: 15 },
            allowTableReservations: { type: Boolean, default: true },
        },

        /* 5. SECURITY: admin account security preferences */
        security: {
            twoFactorEnabled: { type: Boolean, default: false },
            sessionTimeoutMinutes: { type: Number, default: 60 },
            loginAlerts: { type: Boolean, default: true },
        },

        /* 6. BILLING: default tax & receipt settings */
        billing: {
            businessTaxId: { type: String },
            invoicePrefix: { type: String, default: "INV" },
            receiptFooter: { type: String, default: "Thank you for dining with us!" },
        },
    },
    {
        timestamps: true,
        collection: "admin_settings",
    },
);

/* -------------------------------------------------------------------
   Statics
-------------------------------------------------------------------- */

/** Returns the settings document for an admin, creating defaults on first use. */
adminSettingSchema.statics.getForAdmin = function getForAdmin(adminId) {
    return this.findOneAndUpdate(
        { adminId },
        { $setOnInsert: { adminId } },
        { new: true, upsert: true, setDefaultsOnInsert: true },
    );
};

/**
 * Partially updates an admin's settings. Only passed fields are modified.
 *
 * @param {string|mongoose.Types.ObjectId} adminId
 * @param {object} patch e.g. { appearance: { primaryColor: "#ff6b6b" } }
 */
adminSettingSchema.statics.updateForAdmin = function updateForAdmin(adminId, patch) {
    const clean = {};
    for (const section of SECTIONS) {
        if (isPlainObject(patch?.[section])) clean[section] = patch[section];
    }

    return this.findOneAndUpdate(
        { adminId },
        {
            $set: flattenToDotPaths(clean),
            $setOnInsert: { adminId },
        },
        {
            new: true,
            upsert: true,
            setDefaultsOnInsert: true,
            runValidators: true,
        },
    );
};

/* -------------------------------------------------------------------
   Instance methods
-------------------------------------------------------------------- */

/** Returns a clean client-facing settings object. */
adminSettingSchema.methods.toClient = function toClient() {
    const s = this.toObject();
    return {
        adminId: s.adminId,
        appearance: s.appearance,
        general: s.general,
        notifications: s.notifications,
        operations: s.operations,
        security: s.security,
        billing: s.billing,
        updatedAt: s.updatedAt,
    };
};

const AdminSetting =
    mongoose.models.AdminSetting ||
    mongoose.model("AdminSetting", adminSettingSchema);

export default AdminSetting;
