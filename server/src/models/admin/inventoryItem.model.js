import mongoose from 'mongoose'

const { Schema } = mongoose

export const INVENTORY_UNITS = ['kg', 'g', 'l', 'ml', 'pcs', 'pkt', 'box']
/**
 * How an item is used in the restaurant:
 *  - ingredient: raw material consumed through dish recipes (rice, paneer, oil)
 *  - packaged:   ready-to-sell packet/bottle sold as-is (water bottle, cold drink, chips)
 *  - supply:     non-food consumables (parcel boxes, napkins, gas cylinder)
 */
export const INVENTORY_ITEM_TYPES = ['ingredient', 'packaged', 'supply']

export const INVENTORY_CATEGORIES = [
    'Vegetables',
    'Dairy',
    'Meat & Poultry',
    'Spices & Condiments',
    'Grains & Flour',
    'Beverages',
    'Packaged Food & Snacks',
    'Packaging',
    'Cleaning & Supplies',
    'Other',
]

const inventoryItemSchema = new Schema(
    {
        adminId: {
            type: Schema.Types.ObjectId,
            ref: 'Admin',
            required: true,
            index: true,
        },
        branchId: {
            type: Schema.Types.ObjectId,
            ref: 'Branch',
            required: true,
            index: true,
        },
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 120,
        },
        sku: {
            type: String,
            trim: true,
            maxlength: 40,
            default: '',
        },
        category: {
            type: String,
            trim: true,
            maxlength: 80,
            default: 'Other',
        },
        itemType: {
            type: String,
            enum: INVENTORY_ITEM_TYPES,
            default: 'ingredient',
        },
        unit: {
            type: String,
            enum: INVENTORY_UNITS,
            default: 'kg',
        },
        /** Optional pack/sub-unit size per 1 counting unit (e.g. 1 pkt = 500 ml, or 1 box = 12 pcs) */
        packSize: {
            type: Number,
            min: 0.001,
            default: 1,
        },
        packUnit: {
            type: String,
            enum: ['', ...INVENTORY_UNITS],
            default: '',
        },
        currentStock: {
            type: Number,
            required: true,
            min: 0,
            default: 0,
        },
        minStock: {
            type: Number,
            min: 0,
            default: 5,
        },
        /** Ideal stock level to refill up to. Used for "how much to buy" suggestions. */
        parLevel: {
            type: Number,
            min: 0,
            default: 0,
        },
        costPerUnit: {
            type: Number,
            min: 0,
            default: 0,
        },
        /** When stock reaches 0, linked menu dishes are hidden from ordering and shown again after restock. */
        autoToggleMenu: {
            type: Boolean,
            default: true,
        },
        /** Optional best-before date of the current batch (milk, paneer, bread…). */
        expiresAt: {
            type: Date,
            default: null,
        },
        supplierName: {
            type: String,
            trim: true,
            maxlength: 100,
            default: '',
        },
        supplierPhone: {
            type: String,
            trim: true,
            maxlength: 20,
            default: '',
        },
        lastRestockedAt: {
            type: Date,
            default: null,
        },
        isActive: {
            type: Boolean,
            default: true,
        },
    },
    {
        timestamps: true,
        collection: 'inventory_items',
    },
)

inventoryItemSchema.index({ adminId: 1, branchId: 1, name: 1 })
inventoryItemSchema.index({ adminId: 1, branchId: 1, isActive: 1, category: 1 })

inventoryItemSchema.methods.toClient = function toClient() {
    const obj = this.toObject()
    return {
        id: String(obj._id),
        branchId: String(obj.branchId),
        name: obj.name,
        sku: obj.sku || '',
        category: obj.category || 'Other',
        itemType: obj.itemType || 'ingredient',
        unit: obj.unit || 'kg',
        packSize: Number(obj.packSize) > 0 ? Number(obj.packSize) : 1,
        packUnit: obj.packUnit || '',
        totalContent:
            Math.round(
                (Number(obj.currentStock) || 0) *
                    (Number(obj.packSize) > 0 ? Number(obj.packSize) : 1) *
                    1000,
            ) / 1000,
        currentStock: Math.round((Number(obj.currentStock) || 0) * 1000) / 1000,
        minStock: Number(obj.minStock) || 0,
        parLevel: Number(obj.parLevel) || 0,
        costPerUnit: Number(obj.costPerUnit) || 0,
        autoToggleMenu: obj.autoToggleMenu !== false,
        expiresAt: obj.expiresAt || null,
        isExpired: Boolean(obj.expiresAt && new Date(obj.expiresAt).getTime() < Date.now()),
        isExpiringSoon: Boolean(
            obj.expiresAt &&
                new Date(obj.expiresAt).getTime() >= Date.now() &&
                new Date(obj.expiresAt).getTime() - Date.now() <= 3 * 24 * 60 * 60 * 1000,
        ),
        stockValue:
            Math.round((Number(obj.currentStock) || 0) * (Number(obj.costPerUnit) || 0) * 100) / 100,
        isLowStock: (Number(obj.currentStock) || 0) <= (Number(obj.minStock) || 0),
        isOutOfStock: (Number(obj.currentStock) || 0) <= 0,
        supplierName: obj.supplierName || '',
        supplierPhone: obj.supplierPhone || '',
        lastRestockedAt: obj.lastRestockedAt,
        updatedAt: obj.updatedAt,
    }
}

const InventoryItem = mongoose.model('InventoryItem', inventoryItemSchema)
export default InventoryItem
