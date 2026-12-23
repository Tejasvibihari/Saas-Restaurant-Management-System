import mongoose from "mongoose";

/**
 * AdminSetting: per-admin configuration schema for the restaurant owner's
 * dashboard and default preferences across their branches.
 *
 * Exactly ONE document exists per Admin (keyed by unique `adminId`).
 * All query, validation, and update logic lives in `adminSettings.service.js`.
 */

const { Schema } = mongoose;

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
            primaryColor: { type: String, default: "#165823" },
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
            waveColor: { type: String, default: "#165823" },
            waveGradient: {
                colors: { type: [String], default: ["#165823", "#a78bfa"] },
                angle: { type: Number, default: 135 },
            },
            sidebarCollapsed: { type: Boolean, default: false },
            compactMode: { type: Boolean, default: false },
            logoUrl: { type: String },
            squareLogoUrl: { type: String, default: "" },
            horizontalLogoUrl: { type: String, default: "" },
            iconLogoUrl: { type: String, default: "" },
            faviconUrl: { type: String },
            /** Logo customers see on the QR menu and splash screen of every branch. */
            customerLogo: {
                type: String,
                enum: ["square", "horizontal", "icon", "none"],
                default: "square",
            },
        },

        /* 2. GENERAL: regional & formatting defaults for the owner panel */
        general: {
            defaultTimezone: { type: String, default: "Asia/Kolkata" },
            defaultLanguage: { type: String, default: "en" },
            defaultCurrency: { type: String, default: "INR" },
            dateFormat: { type: String, default: "DD/MM/YYYY" },
            timeFormat: { type: String, default: "12h" },
        },

        /* 3. NOTIFICATIONS: owner alerts, WhatsApp credentials & customer alerts */
        notifications: {
            emailEnabled: { type: Boolean, default: true },
            whatsappEnabled: { type: Boolean, default: false },
            pushEnabled: { type: Boolean, default: true },
            soundEnabled: { type: Boolean, default: true },
            customerAlertsEnabled: { type: Boolean, default: true },
            whatsapp: {
                phoneNumberId: { type: String, default: "" },
                businessAccountId: { type: String, default: "" },
                accessToken: { type: String, default: "" },
                recipientPhone: { type: String, default: "" },
            },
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
            deliveryCharge: { type: Number, default: 0 },
            freeDeliveryThreshold: { type: Number, default: 0 },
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
            /** Name(s) printed at the top of thermal receipts. */
            receiptNameDisplay: {
                type: String,
                enum: ["both", "restaurant", "branch"],
                default: "both",
            },
            /**
             * GST invoice (tax charged, GSTIN and tax lines printed) or a plain
             * bill (no tax charged or printed). Defaults to GST so existing
             * restaurants keep charging the tax rate they configured.
             */
            gstEnabled: { type: Boolean, default: true },
            /** GST line on the bill: CGST + SGST halves, or one "GST" line. */
            gstDisplay: {
                type: String,
                enum: ["split", "single"],
                default: "split",
            },
            /** Optional heading printed above the bill, e.g. "TAX INVOICE". */
            invoiceTitle: { type: String, trim: true, maxlength: 40, default: "" },
            fssaiNumber: { type: String, trim: true, maxlength: 20, default: "" },
            /** Extra lines under the header, e.g. { label: "PAN", value: "ABCDE1234F" }. */
            customFields: {
                type: [
                    {
                        _id: false,
                        label: { type: String, trim: true, maxlength: 30, default: "" },
                        value: { type: String, trim: true, maxlength: 80, default: "" },
                    },
                ],
                default: [],
                validate: {
                    validator: (list) => !Array.isArray(list) || list.length <= 6,
                    message: "Add at most 6 custom invoice lines.",
                },
            },
            /** What the printed bill shows. */
            show: {
                gstin: { type: Boolean, default: true },
                fssai: { type: Boolean, default: true },
                address: { type: Boolean, default: true },
                phone: { type: Boolean, default: true },
                customerName: { type: Boolean, default: true },
                customerPhone: { type: Boolean, default: false },
                orderNumber: { type: Boolean, default: true },
                tableNumber: { type: Boolean, default: true },
                customizations: { type: Boolean, default: true },
                paymentInfo: { type: Boolean, default: true },
                footer: { type: Boolean, default: true },
            },
        },
    },
    {
        timestamps: true,
        collection: "admin_settings",
    },
);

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
