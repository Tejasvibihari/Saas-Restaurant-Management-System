import mongoose from "mongoose";

/**
 * MenuItem: restaurant menu item belonging to an Admin (and optionally a Branch).
 * Created during onboarding or later in the Menu management section.
 */

const { Schema } = mongoose;

const menuItemSchema = new Schema(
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
            default: null,
            index: true,
        },
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 120,
        },
        category: {
            type: String,
            trim: true,
            maxlength: 80,
            default: null,
        },
        price: {
            type: Number,
            required: true,
            min: 0,
        },
        isAvailable: {
            type: Boolean,
            default: true,
        },
    },
    {
        timestamps: true,
        collection: "menu_items",
    },
);

menuItemSchema.index({ adminId: 1, category: 1, name: 1 });

const MenuItem =
    mongoose.models.MenuItem || mongoose.model("MenuItem", menuItemSchema);

export default MenuItem;
