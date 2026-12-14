import mongoose from 'mongoose'

/**
 * SubscriptionPayment: one row per Razorpay payment that activated a plan.
 * The unique index on paymentId makes each payment usable exactly once.
 */

const { Schema } = mongoose

const subscriptionPaymentSchema = new Schema(
    {
        paymentId: { type: String, required: true, unique: true, trim: true },
        orderId: { type: String, required: true, trim: true },
        adminId: { type: Schema.Types.ObjectId, ref: 'Admin', required: true, index: true },
        planId: { type: Schema.Types.ObjectId, ref: 'Plan', required: true },
        billingCycle: { type: String, enum: ['monthly', 'yearly'], required: true },
        amount: { type: Number, required: true },
        currency: { type: String, default: 'INR' },
    },
    { timestamps: true },
)

const SubscriptionPayment =
    mongoose.models.SubscriptionPayment ||
    mongoose.model('SubscriptionPayment', subscriptionPaymentSchema)

export default SubscriptionPayment
