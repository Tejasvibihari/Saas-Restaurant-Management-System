import express from 'express'
import rateLimit from 'express-rate-limit'
import { login, signUp } from './superAuth.controller.js'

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

export default router