import mongoose from 'mongoose'

const { Schema } = mongoose

const redemptionSchema = new Schema(
    {
        orderId: { type: Schema.Types.ObjectId, ref: 'Order', default: null },
        orderNumber: { type: String, trim: true, default: '' },
        customerName: { type: String, trim: true, default: '' },
        customerPhone: { type: String, trim: true, default: '' },
        discountAmount: { type: Number, min: 0, default: 0 },
        orderTotal: { type: Number, min: 0, default: 0 },
        usedAt: { type: Date, default: Date.now },
    },
    { _id: false },
)

const couponSchema = new Schema(
    {
        adminId: {
            type: Schema.Types.ObjectId,
            ref: 'Admin',
            required: true,
            index: true,
        },
        /** Null means valid across all branches of this admin. */
        branchId: {
            type: Schema.Types.ObjectId,
            ref: 'Branch',
            default: null,
            index: true,
        },
        code: {
            type: String,
            required: true,
            trim: true,
            uppercase: true,
            maxlength: 30,
        },
        title: { type: String, trim: true, maxlength: 100, default: '' },
        description: { type: String, trim: true, maxlength: 240, default: '' },

        discountType: {
            type: String,
            enum: ['percentage', 'flat'],
            default: 'percentage',
        },
        discountValue: { type: Number, required: true, min: 0 },
        /** Cap in INR for percentage discounts (null = unlimited). */
        maxDiscount: { type: Number, min: 0, default: null },
        /** Minimum cart subtotal required to apply this coupon. */
        minOrderAmount: { type: Number, min: 0, default: 0 },

        validFrom: { type: Date, default: null },
        validUntil: { type: Date, default: null },

        /** Total redemptions allowed across all customers (null = unlimited). */
        usageLimit: { type: Number, min: 1, default: null },
        /** Max redemptions per customerPhone (null = unlimited). */
        perUserLimit: { type: Number, min: 1, default: null },

        usedCount: { type: Number, min: 0, default: 0 },
        totalDiscountGiven: { type: Number, min: 0, default: 0 },
        isActive: { type: Boolean, default: true },
        recentRedemptions: { type: [redemptionSchema], default: [] },
    },
    {
        timestamps: true,
        collection: 'coupons',
    },
)

couponSchema.index({ adminId: 1, code: 1 }, { unique: true })

couponSchema.methods.toClient = function toClient() {
    return {
        id: String(this._id),
        branchId: this.branchId ? String(this.branchId) : null,
        code: this.code,
        title: this.title,
        description: this.description,
        discountType: this.discountType,
        discountValue: this.discountValue,
        maxDiscount: this.maxDiscount,
        minOrderAmount: this.minOrderAmount,
        validFrom: this.validFrom,
        validUntil: this.validUntil,
        usageLimit: this.usageLimit,
        perUserLimit: this.perUserLimit,
        usedCount: this.usedCount,
        totalDiscountGiven: this.totalDiscountGiven,
        isActive: this.isActive,
        recentRedemptions: this.recentRedemptions ?? [],
        createdAt: this.createdAt,
        updatedAt: this.updatedAt,
    }
}

const Coupon = mongoose.models.Coupon || mongoose.model('Coupon', couponSchema)

export default Coupon
