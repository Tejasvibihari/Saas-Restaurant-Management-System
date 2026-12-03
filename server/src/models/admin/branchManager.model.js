import mongoose from "mongoose";

/**
 * BranchManager: an invited manager account for a specific Branch when the
 * owner selects "Someone else will manage this branch".
 *
 * Not created when the owner manages the branch directly.
 */

const { Schema } = mongoose;

const branchManagerSchema = new Schema(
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
        passwordHash: {
            type: String,
            select: false,
        },
        pinHash: {
            type: String,
            select: false,
        },
        role: {
            type: String,
            enum: ["branch_manager"],
            default: "branch_manager",
            immutable: true,
        },

        /* Invitation lifecycle */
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
            enum: ["invited", "active", "suspended"],
            default: "invited",
        },
        lastLoginAt: {
            type: Date,
            default: null,
        },
    },
    {
        timestamps: true,
        collection: "branch_managers",
    },
);

/* Ensure at least an email or mobile number is provided for the invitation */
branchManagerSchema.pre("validate", function () {
    if (!this.email && !this.phone) {
        this.invalidate("email", "Either email or mobile number is required.");
    }
});

branchManagerSchema.methods.toPublic = function toPublic() {
    return {
        id: this._id,
        adminId: this.adminId,
        branchId: this.branchId,
        name: this.name,
        email: this.email ?? null,
        phone: this.phone ?? null,
        role: this.role,
        inviteStatus: this.inviteStatus,
        status: this.status,
        lastLoginAt: this.lastLoginAt,
        createdAt: this.createdAt,
        updatedAt: this.updatedAt,
    };
};

const BranchManager =
    mongoose.models.BranchManager ||
    mongoose.model("BranchManager", branchManagerSchema);

export default BranchManager;
