import express from 'express'
import rateLimit from 'express-rate-limit'
import { requireAdmin } from '../../../middleware/requireAdmin.js'
import {
    googleAuth,
    googleCallback,
    googleRedirect,
    login,
    logout,
    me,
    signUp,
    signupComplete,
    signupOtp,
    signupVerify,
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
router.post('/google', authRateLimit, googleAuth)
router.get('/google', googleRedirect)
router.get('/google/callback', googleCallback)
router.post('/logout', logout)
router.get('/me', requireAdmin, me)

export default router
