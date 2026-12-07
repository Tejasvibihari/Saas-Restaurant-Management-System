import mongoose from "mongoose";

/**
 * SignupOtp: short-lived OTP record for Admin email/phone verification during
 * onboarding account creation. Automatically deleted by MongoDB TTL index.
 */

const { Schema } = mongoose;

const signupOtpSchema = new Schema(
    {
        purpose: {
            type: String,
            enum: ["signup", "email_verify", "password_reset", "pin_reset"],
            default: "signup",
        },
        type: {
            type: String,
            enum: ["email", "phone"],
            required: true,
        },
        value: {
            type: String,
            required: true,
            trim: true,
            lowercase: true,
        },
        codeHash: {
            type: String,
            required: true,
        },
        attempts: {
            type: Number,
            default: 0,
        },
        verifiedAt: {
            type: Date,
            default: null,
        },
        expiresAt: {
            type: Date,
            required: true,
            index: { expires: 0 },
        },
    },
    {
        timestamps: true,
        collection: "admin_signup_otps",
    },
);

signupOtpSchema.index({ purpose: 1, type: 1, value: 1 });

const SignupOtp =
    mongoose.models.SignupOtp || mongoose.model("SignupOtp", signupOtpSchema);

export default SignupOtp;
