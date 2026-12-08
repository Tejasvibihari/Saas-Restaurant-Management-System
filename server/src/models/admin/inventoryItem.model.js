import mongoose from 'mongoose'

const { Schema } = mongoose

export const INVENTORY_UNITS = ['kg', 'g', 'l', 'ml', 'pcs', 'pkt', 'box']
export const INVENTORY_CATEGORIES = [
    'Vegetables',
    'Dairy',
    'Meat & Poultry',
    'Spices & Condiments',
    'Grains & Flour',
    'Beverages',
    'Packaging',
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
        costPerUnit: {
            type: Number,
            min: 0,
            default: 0,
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

inventoryItemSchema.methods.toClient = function toClient() {
    const obj = this.toObject()
    return {
        id: String(obj._id),
        branchId: String(obj.branchId),
        name: obj.name,
        sku: obj.sku || '',
        category: obj.category || 'Other',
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
        costPerUnit: Number(obj.costPerUnit) || 0,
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
