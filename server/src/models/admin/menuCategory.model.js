import mongoose from "mongoose";

/**
 * MenuCategory: food category owned by an Admin (e.g. Starter, Main Course,
 * Deals, Pizza, Roti, Rice).
 */

const { Schema } = mongoose;

const menuCategorySchema = new Schema(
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
            maxlength: 80,
        },
        slug: {
            type: String,
            required: true,
            trim: true,
            lowercase: true,
            maxlength: 100,
        },
        description: {
            type: String,
            trim: true,
            maxlength: 250,
            default: "",
        },
        imageUrl: {
            type: String,
            trim: true,
            default: "",
        },
        sortOrder: {
            type: Number,
            default: 0,
        },
        isActive: {
            type: Boolean,
            default: true,
        },
    },
    {
        timestamps: true,
        collection: "menu_categories",
    },
);

menuCategorySchema.index({ adminId: 1, branchId: 1, slug: 1 }, { unique: true });
menuCategorySchema.index({ adminId: 1, branchId: 1, sortOrder: 1, name: 1 });

menuCategorySchema.methods.toClient = function toClient() {
    return {
        id: this._id,
        adminId: this.adminId,
        branchId: this.branchId,
        name: this.name,
        slug: this.slug,
        description: this.description,
        imageUrl: this.imageUrl,
        sortOrder: this.sortOrder,
        isActive: this.isActive,
        createdAt: this.createdAt,
        updatedAt: this.updatedAt,
    };
};

const MenuCategory =
    mongoose.models.MenuCategory ||
    mongoose.model("MenuCategory", menuCategorySchema);

export default MenuCategory;
