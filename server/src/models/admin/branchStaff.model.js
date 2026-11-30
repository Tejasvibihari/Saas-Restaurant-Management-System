import mongoose from "mongoose";

/**
 * BranchStaff: operational staff members assigned to a specific Branch
 * (e.g. waiters, cashiers, kitchen staff, delivery riders, hosts).
 *
 * Scoped to both an owner (`adminId`) and a physical branch (`branchId`).
 * Supports email/phone login or quick POS PIN login (`pinHash`).
 */

const { Schema } = mongoose;

export const STAFF_ROLES = [
    "cashier",
    "waiter",
    "kitchen",
    "delivery",
    "host",
    "other",
];

const branchStaffSchema = new Schema(
    {
        adminId: {
            type: Schema.Types.ObjectId,
            ref: "Admin",
            required: true,
            index: true,
        },
        branchId: {
            type: Schema.Types.ObjectId,
            ref: "Branch",
            required: true,
            index: true,
        },

        /* Profile & Contact */
        name: {
            type: String,
            required: true,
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

        /* Role & Permissions */
        role: {
            type: String,
            enum: STAFF_ROLES,
            default: "waiter",
        },
        permissions: {
            type: [String],
            default: [],
        },
        employmentType: {
            type: String,
            enum: ["full_time", "part_time", "contract"],
            default: "full_time",
        },
        joinedAt: {
            type: Date,
            default: Date.now,
        },

        /* Authentication (password + optional quick POS PIN) */
        passwordHash: {
            type: String,
            select: false,
        },
        pinHash: {
            type: String,
            select: false,
        },

        /* Invitation & Account Lifecycle */
        inviteStatus: {
            type: String,
            enum: ["pending", "accepted", "expired", "revoked"],
            default: "pending",
        },
        inviteTokenHash: {
            type: String,
            select: false,
        },
        inviteExpiresAt: {
            type: Date,
            default: null,
        },
        status: {
            type: String,
            enum: ["invited", "active", "inactive", "suspended"],
            default: "invited",
        },
        lastLoginAt: {
            type: Date,
            default: null,
        },
    },
    {
        timestamps: true,
        collection: "branch_staff",
    },
);

branchStaffSchema.index({ adminId: 1, branchId: 1, status: 1 });

/* Ensure at least an email or mobile number is provided */
branchStaffSchema.pre("validate", function () {
    if (!this.email && !this.phone) {
        this.invalidate("email", "Either email or mobile number is required.");
    }
});

branchStaffSchema.methods.toPublic = function toPublic() {
    return {
        id: this._id,
        adminId: this.adminId,
        branchId: this.branchId,
        name: this.name,
        email: this.email ?? null,
        phone: this.phone ?? null,
        avatarUrl: this.avatarUrl ?? null,
        role: this.role,
        permissions: this.permissions,
        employmentType: this.employmentType,
        joinedAt: this.joinedAt,
        inviteStatus: this.inviteStatus,
        status: this.status,
        lastLoginAt: this.lastLoginAt,
        createdAt: this.createdAt,
        updatedAt: this.updatedAt,
    };
};

const BranchStaff =
    mongoose.models.BranchStaff ||
    mongoose.model("BranchStaff", branchStaffSchema);

export default BranchStaff;
