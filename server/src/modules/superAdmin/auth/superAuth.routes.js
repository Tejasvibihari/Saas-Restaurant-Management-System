import express from 'express'
import rateLimit from 'express-rate-limit'
import { requireSuperAdmin } from '../../../middleware/requireSuperAdmin.js'
import { login, me, signUp } from './superAuth.controller.js'

const router = express.Router()
const authRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many authentication attempts. Try again later.' },
})

router.post('/signup', authRateLimit, signUp)
router.post('/login', authRateLimit, login)
// Session check for the super panel's sign-in guard (BUG-017).
router.get('/me', requireSuperAdmin, me)

export default router