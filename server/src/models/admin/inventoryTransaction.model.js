import mongoose from 'mongoose'

const { Schema } = mongoose

export const TRANSACTION_TYPES = [
    'restock',
    'usage',
    'wastage',
    'adjustment',
    'order_deduction',
    'order_restore',
    'stock_count',
]

const inventoryTransactionSchema = new Schema(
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
        inventoryItemId: {
            type: Schema.Types.ObjectId,
            ref: 'InventoryItem',
            required: true,
            index: true,
        },
        itemName: {
            type: String,
            required: true,
            trim: true,
        },
        unit: {
            type: String,
            required: true,
            trim: true,
        },
        type: {
            type: String,
            enum: TRANSACTION_TYPES,
            required: true,
            index: true,
        },
        quantityDelta: {
            type: Number,
            required: true,
        },
        previousStock: {
            type: Number,
            required: true,
        },
        newStock: {
            type: Number,
            required: true,
        },
        unitCost: {
            type: Number,
            default: 0,
        },
        totalCost: {
            type: Number,
            default: 0,
        },
        orderId: {
            type: Schema.Types.ObjectId,
            ref: 'Order',
            default: null,
        },
        note: {
            type: String,
            trim: true,
            maxlength: 250,
            default: '',
        },
        performedByName: {
            type: String,
            trim: true,
            default: 'System',
        },
    },
    {
        timestamps: true,
        collection: 'inventory_transactions',
    },
)

inventoryTransactionSchema.index({ branchId: 1, createdAt: -1 })

inventoryTransactionSchema.index({ inventoryItemId: 1, type: 1, createdAt: -1 })
inventoryTransactionSchema.index({ orderId: 1, type: 1 })

const InventoryTransaction = mongoose.model(
    'InventoryTransaction',
    inventoryTransactionSchema,
)
export default InventoryTransaction
