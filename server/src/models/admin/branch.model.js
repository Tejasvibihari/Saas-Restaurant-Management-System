import mongoose from "mongoose";

/**
 * Branch: a physical restaurant location owned by an Admin.
 *
 * Every restaurant must have at least one branch (created during onboarding,
 * defaulting to "Main Branch"). Additional branches can be created manually
 * or automatically by the admin, subject to the plan's `max_branches` limit.
 *
 * Management:
 *   - managerType === "owner": the Admin manages this branch directly (`managerId` is null).
 *   - managerType === "assigned": a separate BranchManager account manages this branch.
 */

const { Schema } = mongoose;

const branchSchema = new Schema(
    {
        adminId: {
            type: Schema.Types.ObjectId,
            ref: "Admin",
            required: true,
            index: true,
        },
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 120,
            default: "Main Branch",
        },
        /** Optional per-branch customer-facing restaurant name (falls back to Admin's global restaurant.name) */
        restaurantName: {
            type: String,
            trim: true,
            maxlength: 120,
            default: "",
        },
        isMainBranch: {
            type: Boolean,
            default: false,
        },
        address: {
            line1: { type: String, trim: true, maxlength: 200, default: "" },
            line2: { type: String, trim: true, maxlength: 200, default: "" },
            city: { type: String, trim: true, maxlength: 80, default: "" },
            state: { type: String, trim: true, maxlength: 80, default: "" },
            country: { type: String, trim: true, maxlength: 80, default: "" },
            postalCode: { type: String, trim: true, maxlength: 20, default: "" },
            fullAddress: { type: String, trim: true, maxlength: 400, default: "" },
        },
        contactNumber: {
            type: String,
            required: true,
            trim: true,
            maxlength: 20,
        },

        /* Branch Manager Assignment */
        managerType: {
            type: String,
            enum: ["owner", "assigned"],
            default: "owner",
        },
        /** Populated only when managerType === "assigned". */
        managerId: {
            type: Schema.Types.ObjectId,
            ref: "BranchManager",
            default: null,
        },

        status: {
            type: String,
            enum: ["active", "inactive"],
            default: "active",
        },

        /* Geo-fencing for Dine-in QR orders (always required) */
        geofence: {
            enabled: { type: Boolean, default: true },
            latitude: { type: Number, default: null },
            longitude: { type: Number, default: null },
            radiusMeters: { type: Number, min: 10, max: 5000, default: 100 },
        },

        /* Per-branch customer QR menu color palette */
        customerTheme: {
            preset: { type: String, trim: true, maxlength: 40, default: "classic" },
            primaryColor: { type: String, trim: true, maxlength: 20, default: "#165823" },
            secondaryColor: { type: String, trim: true, maxlength: 20, default: "#f59e0b" },
            backgroundColor: { type: String, trim: true, maxlength: 20, default: "#f8fafc" },
            surfaceColor: { type: String, trim: true, maxlength: 20, default: "#ffffff" },
            textColor: { type: String, trim: true, maxlength: 20, default: "#0f172a" },
        },

        /* Per-branch (or shared from Main Branch) customer QR splash screen */
        splashScreen: {
            enabled: { type: Boolean, default: true },
            useMainBranchSplash: { type: Boolean, default: false },
            header: { type: String, trim: true, maxlength: 80, default: "Namaste & Welcome" },
            heading: { type: String, trim: true, maxlength: 120, default: "" },
            logoUrl: { type: String, trim: true, default: "" },
            extraImageUrl: { type: String, trim: true, default: "" },
            quote: {
                type: String,
                trim: true,
                maxlength: 220,
                default: "Good food is the foundation of genuine happiness.",
            },
            description: {
                type: String,
                trim: true,
                maxlength: 300,
                default: "Freshly prepared dishes crafted for your table.",
            },
            footer: {
                type: String,
                trim: true,
                maxlength: 120,
                default: "Tap below or wait a moment to explore the menu",
            },
            floatingIcon: {
                type: String,
                trim: true,
                maxlength: 30,
                default: "food",
            },
            durationSeconds: { type: Number, min: 1, max: 10, default: 3 },
        },

        /*
         * Per-branch printable table QR card design (QR Print Studio).
         * Free-form JSON document produced by the admin canvas editor:
         * { version, templateId, size, orientation, widthMm, heightMm,
         *   background, border, logoUrl, elements: [...] }
         * Sanitised in adminTables.service.js before saving.
         */
        qrPrintDesign: {
            type: Schema.Types.Mixed,
            default: null,
        },

        /* Per-branch customer ordering & payment settings */
        orderSettings: {
            orderingEnabled: { type: Boolean, default: true },
            paymentMode: {
                type: String,
                enum: ["pay_at_desk", "manual_upi", "razorpay"],
                default: "pay_at_desk",
            },
            paymentModes: {
                type: [String],
                enum: ["pay_at_desk", "manual_upi", "razorpay"],
                default: ["pay_at_desk"],
            },
            upiId: { type: String, trim: true, maxlength: 100, default: "" },
            upiMerchantName: { type: String, trim: true, maxlength: 100, default: "" },
            merchantPhone: { type: String, trim: true, maxlength: 20, default: "" },
            notifications: {
                orderCreatedRoles: {
                    type: [String],
                    default: ["owner", "branch_manager", "kitchen", "waiter"],
                },
                orderCancelledRoles: {
                    type: [String],
                    default: ["owner", "branch_manager", "kitchen", "waiter"],
                },
                paymentRoles: {
                    type: [String],
                    default: ["owner", "branch_manager", "cashier", "waiter"],
                },
            },
        },
    },
    {
        timestamps: true,
        collection: "branches",
    },
);

branchSchema.index({ adminId: 1, isMainBranch: -1, createdAt: 1 });

const Branch = mongoose.models.Branch || mongoose.model("Branch", branchSchema);

export default Branch;
