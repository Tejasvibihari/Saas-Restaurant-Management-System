import mongoose from "mongoose";

/**
 * MenuItem: customizable restaurant menu item or combo deal belonging to an Admin.
 *
 * Supports:
 *   - Variants / sizes / portions (e.g. Regular/Medium/Large, Quarter/Half/Full)
 *   - Customization / add-on groups (e.g. Pizza Crust, Extra Toppings, Spicy Level)
 *   - Combo deals bundling multiple items
 *   - Timed discounts / offers (percentage or flat, with optional start/end window)
 */

const { Schema } = mongoose;

const variantSchema = new Schema(
    {
        name: { type: String, required: true, trim: true, maxlength: 60 },
        price: { type: Number, required: true, min: 0 },
        isDefault: { type: Boolean, default: false },
        isAvailable: { type: Boolean, default: true },
    },
    { _id: true },
);

const customizationOptionSchema = new Schema(
    {
        name: { type: String, required: true, trim: true, maxlength: 80 },
        price: { type: Number, min: 0, default: 0 },
        isDefault: { type: Boolean, default: false },
        isAvailable: { type: Boolean, default: true },
    },
    { _id: true },
);

const customizationGroupSchema = new Schema(
    {
        name: { type: String, required: true, trim: true, maxlength: 80 },
        selectionType: {
            type: String,
            enum: ["single", "multiple"],
            default: "single",
        },
        required: { type: Boolean, default: false },
        minSelect: { type: Number, min: 0, default: 0 },
        maxSelect: { type: Number, min: 1, default: 5 },
        options: { type: [customizationOptionSchema], default: [] },
    },
    { _id: true },
);

const comboItemSchema = new Schema(
    {
        itemId: { type: Schema.Types.ObjectId, ref: "MenuItem", default: null },
        name: { type: String, required: true, trim: true, maxlength: 120 },
        variantName: { type: String, trim: true, maxlength: 60, default: "" },
        quantity: { type: Number, min: 1, default: 1 },
    },
    { _id: false },
);

const discountSchema = new Schema(
    {
        enabled: { type: Boolean, default: false },
        type: {
            type: String,
            enum: ["percentage", "flat"],
            default: "percentage",
        },
        value: { type: Number, min: 0, default: 0 },
        label: { type: String, trim: true, maxlength: 80, default: "" },
        startsAt: { type: Date, default: null },
        endsAt: { type: Date, default: null },
    },
    { _id: false },
);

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
        categoryId: {
            type: Schema.Types.ObjectId,
            ref: "MenuCategory",
            default: null,
            index: true,
        },
        /** Category name snapshot (kept for quick filtering & onboarding compatibility). */
        category: {
            type: String,
            trim: true,
            maxlength: 80,
            default: null,
        },

        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 120,
        },
        description: {
            type: String,
            trim: true,
            maxlength: 500,
            default: "",
        },
        imageUrl: {
            type: String,
            trim: true,
            default: "",
        },
        foodType: {
            type: String,
            enum: ["veg", "non_veg", "egg", "vegan"],
            default: "veg",
        },
        /** Base price (used when `variants` is empty, or as the starting price). */
        price: {
            type: Number,
            required: true,
            min: 0,
        },
        prepTimeMinutes: {
            type: Number,
            min: 0,
            default: 15,
        },
        tags: {
            type: [String],
            default: [],
        },
        isFeatured: {
            type: Boolean,
            default: false,
        },
        isAvailable: {
            type: Boolean,
            default: true,
        },
        /**
         * True when the inventory system (not a person) marked this dish unavailable because
         * a linked stock item ran out. It is switched back on automatically after restock.
         */
        autoDisabledByInventory: {
            type: Boolean,
            default: false,
        },
        /** Optional recipe ingredients linked to InventoryItem for auto-deduction on orders */
        ingredients: {
            type: [
                {
                    inventoryItemId: {
                        type: Schema.Types.ObjectId,
                        ref: "InventoryItem",
                        required: true,
                    },
                    name: { type: String, trim: true, default: "" },
                    quantityPerUnit: { type: Number, min: 0, required: true },
                    unit: { type: String, trim: true, default: "" },
                    variantName: { type: String, trim: true, default: "" },
                    customizationOption: { type: String, trim: true, default: "" },
                },
            ],
            default: [],
        },

        /* Variants & Customizations */
        variants: {
            type: [variantSchema],
            default: [],
        },
        customizationGroups: {
            type: [customizationGroupSchema],
            default: [],
        },

        /* Combo Deals */
        isCombo: {
            type: Boolean,
            default: false,
        },
        comboItems: {
            type: [comboItemSchema],
            default: [],
        },

        /* Timed Offer / Discount */
        discount: {
            type: discountSchema,
            default: () => ({}),
        },
    },
    {
        timestamps: true,
        collection: "menu_items",
    },
);

menuItemSchema.index({ adminId: 1, categoryId: 1, name: 1 });
menuItemSchema.index({ adminId: 1, category: 1, name: 1 });
// POS menu: available items of one branch, by name.
menuItemSchema.index({ adminId: 1, branchId: 1, isAvailable: 1, name: 1 });

menuItemSchema.methods.toClient = function toClient() {
    return {
        id: this._id,
        adminId: this.adminId,
        branchId: this.branchId,
        categoryId: this.categoryId,
        category: this.category,
        name: this.name,
        description: this.description,
        imageUrl: this.imageUrl,
        foodType: this.foodType,
        price: this.price,
        prepTimeMinutes: this.prepTimeMinutes,
        tags: this.tags,
        isFeatured: this.isFeatured,
        isAvailable: this.isAvailable,
        autoDisabledByInventory: Boolean(this.autoDisabledByInventory),
        ingredients: Array.isArray(this.ingredients)
            ? this.ingredients.map((ing) => ({
                  inventoryItemId: String(ing.inventoryItemId),
                  name: ing.name || '',
                  quantityPerUnit: Number(ing.quantityPerUnit) || 0,
                  unit: ing.unit || '',
                  variantName: ing.variantName || '',
                  customizationOption: ing.customizationOption || '',
              }))
            : [],
        variants: this.variants,
        customizationGroups: this.customizationGroups,
        isCombo: this.isCombo,
        comboItems: this.comboItems,
        discount: this.discount,
        createdAt: this.createdAt,
        updatedAt: this.updatedAt,
    };
};

const MenuItem =
    mongoose.models.MenuItem || mongoose.model("MenuItem", menuItemSchema);

export default MenuItem;
