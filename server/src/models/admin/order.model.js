import mongoose from 'mongoose'

const { Schema } = mongoose

const orderItemSchema = new Schema(
    {
        menuItemId: {
            type: Schema.Types.ObjectId,
            ref: 'MenuItem',
            required: true,
        },
        name: { type: String, required: true, trim: true, maxlength: 120 },
        foodType: {
            type: String,
            enum: ['veg', 'non_veg', 'egg'],
            default: 'veg',
        },
        variantName: { type: String, trim: true, maxlength: 60, default: '' },
        customizations: [
            {
                groupName: { type: String, trim: true, maxlength: 80 },
                optionNames: [{ type: String, trim: true, maxlength: 80 }],
                extraPrice: { type: Number, min: 0, default: 0 },
            },
        ],
        unitPrice: { type: Number, required: true, min: 0 },
        quantity: { type: Number, required: true, min: 1, max: 99 },
        lineTotal: { type: Number, required: true, min: 0 },
        notes: { type: String, trim: true, maxlength: 200, default: '' },
        addedAt: { type: Date, default: Date.now },
    },
    { _id: true },
)

const orderSchema = new Schema(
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
        tableId: {
            type: Schema.Types.ObjectId,
            ref: 'Table',
            required: true,
            index: true,
        },
        orderNumber: {
            type: String,
            required: true,
            trim: true,
            index: true,
        },
        sessionId: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100,
            index: true,
        },
        orderType: {
            type: String,
            enum: ['dine_in', 'takeaway', 'delivery'],
            default: 'dine_in',
        },
        tableNumber: {
            type: String,
            trim: true,
            default: 'TAKEAWAY',
        },
        customerName: { type: String, trim: true, maxlength: 80, default: '' },
        customerPhone: { type: String, trim: true, maxlength: 20, default: '' },
        customerNote: { type: String, trim: true, maxlength: 300, default: '' },

        items: { type: [orderItemSchema], default: [] },
        subtotal: { type: Number, required: true, min: 0, default: 0 },
        couponCode: { type: String, trim: true, uppercase: true, default: '' },
        discountAmount: { type: Number, min: 0, default: 0 },
        manualDiscountType: { type: String, enum: ['', 'percentage', 'flat'], default: '' },
        manualDiscountValue: { type: Number, min: 0, default: 0 },
        manualDiscountBy: { type: String, trim: true, default: '' },
        taxRate: { type: Number, min: 0, default: 0 },
        taxInclusive: { type: Boolean, default: false },
        taxAmount: { type: Number, min: 0, default: 0 },
        serviceChargePercent: { type: Number, min: 0, default: 0 },
        serviceChargeAmount: { type: Number, min: 0, default: 0 },
        deliveryCharge: { type: Number, min: 0, default: 0 },
        totalAmount: { type: Number, required: true, min: 0, default: 0 },

        invoice: {
            invoiceNumber: { type: String, trim: true, default: '' },
            issuedAt: { type: Date, default: null },
            businessTaxId: { type: String, trim: true, default: '' },
            receiptFooter: { type: String, trim: true, default: '' },
            restaurantName: { type: String, trim: true, default: '' },
            branchName: { type: String, trim: true, default: '' },
            branchAddress: { type: String, trim: true, default: '' },
            branchPhone: { type: String, trim: true, default: '' },
            /* Snapshot of Settings > Billing when the invoice was issued. */
            gstEnabled: { type: Boolean, default: true },
            fssaiNumber: { type: String, trim: true, default: '' },
            invoiceTitle: { type: String, trim: true, default: '' },
            customFields: {
                type: [
                    {
                        _id: false,
                        label: { type: String, trim: true, default: '' },
                        value: { type: String, trim: true, default: '' },
                    },
                ],
                default: [],
            },
        },

        status: {
            type: String,
            enum: ['placed', 'preparing', 'ready', 'served', 'completed', 'cancelled'],
            default: 'placed',
            index: true,
        },
        sessionClosed: {
            type: Boolean,
            default: false,
            index: true,
        },

        paymentMode: {
            type: String,
            enum: ['pay_at_desk', 'manual_upi', 'razorpay'],
            default: 'pay_at_desk',
        },
        paymentStatus: {
            type: String,
            enum: ['unpaid', 'verification_pending', 'paid', 'rejected'],
            default: 'unpaid',
            index: true,
        },
        paymentApp: {
            type: String,
            trim: true,
            maxlength: 40,
            default: '',
        },
        paymentReference: {
            type: String,
            trim: true,
            maxlength: 120,
            default: '',
        },
        paymentScreenshotUrl: {
            type: String,
            trim: true,
            default: '',
        },
        paidAt: { type: Date, default: null },
        confirmedByName: { type: String, trim: true, maxlength: 100, default: '' },
    },
    {
        timestamps: true,
        collection: 'orders',
    },
)

orderSchema.index({ branchId: 1, sessionId: 1, sessionClosed: 1 })
orderSchema.index({ adminId: 1, branchId: 1, createdAt: -1 })
// Running orders per branch (POS / table status screens poll this).
orderSchema.index({ adminId: 1, branchId: 1, sessionClosed: 1, status: 1 })

const Order = mongoose.models.Order || mongoose.model('Order', orderSchema)

export default Order
