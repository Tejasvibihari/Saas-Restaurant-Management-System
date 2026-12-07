import express from 'express'
import rateLimit from 'express-rate-limit'
import { requireSession } from '../../../middleware/requireAdmin.js'
import {
    forgotPassword,
    googleAuth,
    googleCallback,
    googleMobileStart,
    exchangeGoogleMobileTicket,
    googleRedirect,
    login,
    logout,
    me,
    resendLoginVerification,
    resetPassword,
    signUp,
    signupComplete,
    signupOtp,
    signupVerify,
    staffForgotPin,
    staffLogin,
    staffResetPin,
    updateOwnPin,
    verifyLoginEmail,
} from './adminAuth.controller.js'

const router = express.Router()

const authRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many authentication attempts. Try again later.' },
})

router.post('/signup', authRateLimit, signUp)
router.post('/signup/otp', authRateLimit, signupOtp)
router.post('/signup/verify', authRateLimit, signupVerify)
router.post('/signup/complete', authRateLimit, signupComplete)
router.post('/login', authRateLimit, login)
router.post('/verify-email', authRateLimit, verifyLoginEmail)
router.post('/resend-verification', authRateLimit, resendLoginVerification)
router.post('/forgot-password', authRateLimit, forgotPassword)
router.post('/reset-password', authRateLimit, resetPassword)
router.post('/staff-login', authRateLimit, staffLogin)
router.post('/staff-forgot-pin', authRateLimit, staffForgotPin)
router.post('/staff-reset-pin', authRateLimit, staffResetPin)
router.patch('/change-pin', requireSession, updateOwnPin)
router.post('/google', authRateLimit, googleAuth)
router.post('/google/mobile/start', authRateLimit, googleMobileStart)
router.post('/google/mobile/exchange', authRateLimit, exchangeGoogleMobileTicket)
router.get('/google', googleRedirect)
router.get('/google/callback', googleCallback)
router.post('/logout', logout)
router.get('/me', requireSession, me)

export default router
