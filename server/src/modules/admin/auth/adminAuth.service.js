import crypto from 'node:crypto'
import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import {
    googleAllowedClientIds,
    googleClientId,
    googleClientSecret,
    googleRedirectUri,
    jwtSecret,
} from '../../../config/env.js'
import Admin from '../../../models/admin/admin.model.js'
import BranchManager from '../../../models/admin/branchManager.model.js'
import BranchStaff from '../../../models/admin/branchStaff.model.js'
import SignupOtp from '../../../models/admin/signupOtp.model.js'
import Plan from '../../../models/superAdmin/plans.model.js'
import SuperSetting from '../../../models/superAdmin/superSetting.model.js'
import { HttpError } from '../../../utils/http.js'
import { sendAuthOtpEmail } from '../../../services/notificationDispatch.service.js'
import { getAdminSettings } from '../settings/adminSettings.service.js'

const SALT_ROUNDS = 12
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MAX_FAILED_ATTEMPTS = 5
const LOCKOUT_MINUTES = 15

function ensureJwtSecret() {
    if (typeof jwtSecret !== 'string' || Buffer.byteLength(jwtSecret) < 32) {
        throw new HttpError(
            503,
            'Authentication is not configured. Set JWT_SECRET to at least 32 characters.',
        )
    }
}

function createToken(admin) {
    return jwt.sign({ role: admin.role }, jwtSecret, {
        subject: admin.id,
        expiresIn: '7d',
    })
}

function validateEmail(email) {
    if (typeof email !== 'string') {
        throw new HttpError(400, 'A valid email address is required.')
    }
    const normalized = email.trim().toLowerCase()
    if (!normalized || normalized.length > 254 || !EMAIL_PATTERN.test(normalized)) {
        throw new HttpError(400, 'A valid email address is required.')
    }
    return normalized
}

function validatePassword(password) {
    if (
        typeof password !== 'string' ||
        password.length < 8 ||
        Buffer.byteLength(password, 'utf8') > 72
    ) {
        throw new HttpError(400, 'Password must be 8 to 72 characters long.')
    }
    return password
}

async function resolveDefaultSubscription() {
    let plan = null
    const settings = await SuperSetting.findOne({ key: 'global' }).lean()
    if (settings?.onboarding?.defaultPlanId) {
        plan = await Plan.findById(settings.onboarding.defaultPlanId).populate('features.feature')
    }
    if (!plan) {
        plan = await Plan.findOne({
            slug: { $in: ['enterprise', 'pro', 'premium'] },
            isActive: true,
        })
            .sort({ 'pricing.monthly': -1 })
            .populate('features.feature')
    }
    if (!plan) {
        plan = await Plan.findOne({ isActive: true })
            .sort({ 'pricing.monthly': -1 })
            .populate('features.feature')
    }
    if (!plan) return undefined

    const features = plan.features
        .filter((item) => item.feature?.key)
        .map((item) => ({
            featureId: item.feature._id,
            key: item.feature.key,
            name: item.feature.name ?? '',
            valueType: item.feature.valueType ?? 'boolean',
            enabled: Boolean(item.enabled),
            limit: item.limit ?? null,
        }))

    const rawTrialDays = settings?.subscription?.trialDays
    const trialDays =
        typeof rawTrialDays === 'number' && Number.isFinite(rawTrialDays) && rawTrialDays >= 0
            ? rawTrialDays
            : 365

    const now = new Date()
    const endsAt =
        trialDays > 0 ? new Date(now.getTime() + trialDays * 24 * 60 * 60 * 1000) : null

    return {
        planId: plan._id,
        planName: plan.name,
        planSlug: plan.slug,
        billingCycle: 'free',
        status: trialDays > 0 ? 'trial' : 'active',
        trialEndsAt: endsAt,
        currentPeriodStart: now,
        currentPeriodEnd: endsAt,
        features,
    }
}

export async function registerAdmin({ name, email, password }) {
    ensureJwtSecret()
    const normalizedEmail = validateEmail(email)
    const validPassword = validatePassword(password)

    if (name !== undefined && (typeof name !== 'string' || name.trim().length > 100)) {
        throw new HttpError(400, 'Name must be 100 characters or fewer.')
    }

    if (await Admin.exists({ email: normalizedEmail })) {
        throw new HttpError(409, 'An account with this email already exists.')
    }

    const [passwordHash, subscription] = await Promise.all([
        bcrypt.hash(validPassword, SALT_ROUNDS),
        resolveDefaultSubscription(),
    ])

    const admin = await Admin.create({
        name: name?.trim() || '',
        email: normalizedEmail,
        passwordHash,
        authProviders: ['local'],
        lastLoginAt: new Date(),
        lastLoginProvider: 'local',
        ...(subscription ? { subscription } : {}),
    })

    await getAdminSettings(admin._id)

    return { admin, token: createToken(admin) }
}

export async function authenticateAdmin({ email, password }) {
    ensureJwtSecret()
    const normalizedEmail = validateEmail(email)
    const validPassword = validatePassword(password)

    const admin = await Admin.findOne({ email: normalizedEmail }).select(
        '+passwordHash +failedLoginAttempts +lockUntil',
    )

    if (!admin) {
        throw new HttpError(401, 'Invalid email or password.')
    }

    if (admin.status === 'suspended') {
        throw new HttpError(403, 'Your account has been suspended.')
    }

    if (admin.isLocked()) {
        throw new HttpError(429, 'Account temporarily locked due to failed attempts. Try again later.')
    }

    if (!admin.passwordHash) {
        throw new HttpError(401, 'This account uses Google sign-in. Continue with Google.')
    }

    const matches = await bcrypt.compare(validPassword, admin.passwordHash)
    if (!matches) {
        admin.failedLoginAttempts = (admin.failedLoginAttempts || 0) + 1
        if (admin.failedLoginAttempts >= MAX_FAILED_ATTEMPTS) {
            admin.lockUntil = new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000)
        }
        await admin.save()
        throw new HttpError(401, 'Invalid email or password.')
    }

    admin.failedLoginAttempts = 0
    admin.lockUntil = null

    if (!admin.emailVerified) {
        const { sent } = await issueEmailOtp({
            purpose: 'email_verify',
            email: admin.email,
            subject: 'Verify your email address',
            heading: 'Email Verification Code',
        })
        await admin.save()
        const err = new HttpError(
            403,
            sent
                ? 'Please verify your email address. We sent a 6-digit verification code to your email.'
                : 'Please verify your email address before signing in.',
        )
        err.code = 'EMAIL_NOT_VERIFIED'
        err.email = admin.email
        throw err
    }

    admin.lastLoginAt = new Date()
    admin.lastLoginProvider = 'local'
    await admin.save()

    return { admin, token: createToken(admin) }
}

async function verifyGoogleProfile({ idToken, accessToken }) {
    if (typeof idToken === 'string' && idToken.trim()) {
        const res = await fetch(
            `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken.trim())}`,
        )
        if (!res.ok) {
            throw new HttpError(401, 'Invalid Google credential.')
        }
        const info = await res.json()
        if (googleAllowedClientIds.length > 0 && !googleAllowedClientIds.includes(info.aud)) {
            throw new HttpError(401, 'Google token audience mismatch.')
        }
        if (info.email_verified !== 'true' && info.email_verified !== true) {
            throw new HttpError(401, 'Google account email is not verified.')
        }
        return {
            googleId: info.sub,
            email: info.email?.toLowerCase().trim(),
            name: info.name || '',
            avatarUrl: info.picture || '',
        }
    }

    if (typeof accessToken === 'string' && accessToken.trim()) {
        const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
            headers: { Authorization: `Bearer ${accessToken.trim()}` },
        })
        if (!res.ok) {
            throw new HttpError(401, 'Invalid Google access token.')
        }
        const info = await res.json()
        if (!info.email || info.email_verified === false) {
            throw new HttpError(401, 'Google account email is not verified.')
        }
        return {
            googleId: info.sub,
            email: info.email.toLowerCase().trim(),
            name: info.name || '',
            avatarUrl: info.picture || '',
        }
    }

    throw new HttpError(400, 'Google credential or access token is required.')
}

async function upsertGoogleAdmin(profile) {
    ensureJwtSecret()
    if (!profile.googleId || !profile.email) {
        throw new HttpError(401, 'Unable to read Google account profile.')
    }

    let admin = await Admin.findOne({
        $or: [{ googleId: profile.googleId }, { email: profile.email }],
    }).select('+googleId')

    if (admin) {
        if (admin.status === 'suspended') {
            throw new HttpError(403, 'Your account has been suspended.')
        }
        if (!admin.googleId) admin.googleId = profile.googleId
        if (!admin.authProviders.includes('google')) {
            admin.authProviders.push('google')
        }
        admin.emailVerified = true
        if (!admin.name && profile.name) admin.name = profile.name
        if (!admin.avatarUrl && profile.avatarUrl) admin.avatarUrl = profile.avatarUrl
        admin.lastLoginAt = new Date()
        admin.lastLoginProvider = 'google'
        await admin.save()

        return { admin, token: createToken(admin), isNew: false }
    }

    const subscription = await resolveDefaultSubscription()
    admin = await Admin.create({
        name: profile.name || '',
        email: profile.email,
        avatarUrl: profile.avatarUrl || undefined,
        googleId: profile.googleId,
        authProviders: ['google'],
        emailVerified: true,
        lastLoginAt: new Date(),
        lastLoginProvider: 'google',
        ...(subscription ? { subscription } : {}),
    })

    await getAdminSettings(admin._id)

    return { admin, token: createToken(admin), isNew: true }
}

export async function authenticateWithGoogle(payload) {
    const profile = await verifyGoogleProfile(payload)
    return upsertGoogleAdmin(profile)
}

export function buildGoogleOAuthUrl(state = '/', redirectUri = googleRedirectUri) {
    if (!googleClientId || !googleClientSecret) {
        throw new HttpError(
            503,
            'Google OAuth is not configured on the server. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.',
        )
    }

    const params = new URLSearchParams({
        client_id: googleClientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'openid email profile',
        access_type: 'online',
        prompt: 'select_account',
        state,
    })

    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
}

export function createGoogleMobileState(clientState, redirectUri) {
    if (!/^[a-f0-9]{64}$/.test(clientState) || !googleClientSecret) {
        throw new HttpError(400, 'A valid mobile OAuth state is required.')
    }

    const issuedAt = Math.floor(Date.now() / 1000)
    const encodedRedirectUri = Buffer.from(redirectUri).toString('base64url')
    const payload = `mobile.${issuedAt}.${clientState}.${encodedRedirectUri}`
    const signature = crypto
        .createHmac('sha256', googleClientSecret)
        .update(payload)
        .digest('base64url')

    return `${payload}.${signature}`
}

export function readGoogleMobileState(state) {
    if (typeof state !== 'string') return null

    const [prefix, issuedAtValue, clientState, encodedRedirectUri, signature, ...extra] = state.split('.')
    if (
        prefix !== 'mobile' ||
        extra.length ||
        !/^\d{10}$/.test(issuedAtValue || '') ||
        !/^[a-f0-9]{64}$/.test(clientState || '') ||
        !/^[A-Za-z0-9_-]+$/.test(encodedRedirectUri || '') ||
        !/^[A-Za-z0-9_-]{43}$/.test(signature || '') ||
        !googleClientSecret
    ) return null

    const issuedAt = Number(issuedAtValue)
    const now = Math.floor(Date.now() / 1000)
    if (issuedAt > now + 60 || now - issuedAt > 10 * 60) return null

    const payload = `mobile.${issuedAtValue}.${clientState}.${encodedRedirectUri}`
    const expected = crypto.createHmac('sha256', googleClientSecret).update(payload).digest()
    const received = Buffer.from(signature, 'base64url')
    if (received.length !== expected.length || !crypto.timingSafeEqual(received, expected)) return null

    try {
        const redirectUri = Buffer.from(encodedRedirectUri, 'base64url').toString('utf8')
        const parsed = new URL(redirectUri)
        const isAppScheme =
            ['saasrestaurant:', 'com.tejasvibihari.saasrestaurant:'].includes(parsed.protocol) &&
            parsed.hostname === 'oauth' &&
            parsed.pathname === '/google' &&
            !parsed.search && !parsed.hash
        const hostParts = parsed.hostname.split('.').map(Number)
        const isPrivateLanIp =
            hostParts.length === 4 &&
            hostParts.every((part) => Number.isInteger(part) && part >= 0 && part <= 255) &&
            (hostParts[0] === 10 ||
                hostParts[0] === 127 ||
                (hostParts[0] === 172 && hostParts[1] >= 16 && hostParts[1] <= 31) ||
                (hostParts[0] === 192 && hostParts[1] === 168))
        const isExpoGoDevScheme =
            process.env.NODE_ENV !== 'production' &&
            parsed.protocol === 'exp:' &&
            (parsed.hostname === 'localhost' || isPrivateLanIp) &&
            parsed.pathname === '/--/oauth/google' &&
            !parsed.search && !parsed.hash
        if (!isAppScheme && !isExpoGoDevScheme) return null
        return { clientState, redirectUri }
    } catch {
        return null
    }
}

export async function exchangeGoogleCode(code, redirectUri = googleRedirectUri) {
    if (!googleClientId || !googleClientSecret) {
        throw new HttpError(503, 'Google OAuth is not configured on the server.')
    }

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            code,
            client_id: googleClientId,
            client_secret: googleClientSecret,
            redirect_uri: redirectUri,
            grant_type: 'authorization_code',
        }),
    })

    if (!tokenRes.ok) {
        throw new HttpError(401, 'Failed to exchange Google authorization code.')
    }

    const tokens = await tokenRes.json()
    const profile = await verifyGoogleProfile({
        idToken: tokens.id_token,
        accessToken: tokens.access_token,
    })

    return upsertGoogleAdmin(profile)
}

/* -------------------------------------------------------------------
   Staff & Branch Manager Mobile + PIN Login
-------------------------------------------------------------------- */

export async function authenticateStaffOrManager({ phone, pin }) {
    ensureJwtSecret()
    const cleanedPhone =
        typeof phone === 'string' ? phone.trim().replace(/[\s\-().]/g, '') : ''
    if (!cleanedPhone || !PHONE_PATTERN.test(cleanedPhone)) {
        throw new HttpError(400, 'Enter a valid mobile number.')
    }

    const digits = cleanedPhone.replace(/\D/g, '')
    const last10 = digits.length >= 10 ? digits.slice(-10) : digits
    const phoneCandidates = Array.from(
        new Set([
            cleanedPhone,
            digits,
            last10,
            last10 ? `+91${last10}` : '',
            last10 ? `91${last10}` : '',
            last10 ? `0${last10}` : '',
        ].filter(Boolean)),
    )
    const phoneQuery =
        last10.length === 10
            ? { $or: [{ phone: { $in: phoneCandidates } }, { phone: new RegExp(`${last10}$`) }] }
            : { phone: { $in: phoneCandidates } }

    const cleanedPin = typeof pin === 'string' ? pin.trim() : ''
    if (!/^\d{6}$/.test(cleanedPin)) {
        throw new HttpError(400, 'Enter your 6-digit login PIN.')
    }

    // Check BranchManager and BranchStaff (if a phone exists in both, allow whichever matches the active account + PIN)
    const staff = await BranchStaff.findOne(phoneQuery).select('+pinHash')
    if (
        staff &&
        staff.status !== 'suspended' &&
        staff.status !== 'inactive' &&
        staff.pinHash &&
        (await bcrypt.compare(cleanedPin, staff.pinHash))
    ) {
        staff.lastLoginAt = new Date()
        await staff.save()

        const token = jwt.sign(
            {
                role: staff.role,
                userType: 'staff',
                adminId: String(staff.adminId),
                branchId: String(staff.branchId),
            },
            jwtSecret,
            { subject: staff.id, expiresIn: '7d' },
        )

        return {
            user: { ...staff.toPublic(), userType: 'staff' },
            token,
        }
    }

    const manager = await BranchManager.findOne({
        ...phoneQuery,
        inviteStatus: { $ne: 'revoked' },
    }).select('+pinHash')
    if (manager) {
        if (manager.status === 'suspended') {
            throw new HttpError(403, 'Your manager account is suspended.')
        }
        if (!manager.pinHash || !(await bcrypt.compare(cleanedPin, manager.pinHash))) {
            throw new HttpError(401, 'Invalid mobile number or PIN.')
        }
        manager.lastLoginAt = new Date()
        manager.status = 'active'
        manager.inviteStatus = 'accepted'
        await manager.save()

        const token = jwt.sign(
            {
                role: manager.role,
                userType: 'branch_manager',
                adminId: String(manager.adminId),
                branchId: String(manager.branchId),
            },
            jwtSecret,
            { subject: manager.id, expiresIn: '7d' },
        )

        return {
            user: {
                ...manager.toPublic(),
                userType: 'branch_manager',
                permissions: ['*'],
            },
            token,
        }
    }

    if (staff && (staff.status === 'suspended' || staff.status === 'inactive')) {
        throw new HttpError(403, 'Your staff account is inactive or suspended.')
    }

    throw new HttpError(401, 'Invalid mobile number or PIN.')
}

/* -------------------------------------------------------------------
   OTP Signup Flow (email or mobile -> verify OTP -> set password)
-------------------------------------------------------------------- */

const PHONE_PATTERN = /^\+?[0-9\s\-()]{7,20}$/

function normalizeIdentifier(identifier) {
    if (!identifier || typeof identifier !== 'object') {
        throw new HttpError(400, 'Email or mobile number is required.')
    }
    const { type, value } = identifier
    if (type === 'email') {
        return { type: 'email', value: validateEmail(value) }
    }
    if (type === 'phone') {
        if (typeof value !== 'string' || !PHONE_PATTERN.test(value.trim())) {
            throw new HttpError(400, 'A valid mobile number is required.')
        }
        return { type: 'phone', value: value.trim().replace(/\s+/g, '') }
    }
    throw new HttpError(400, 'Identifier type must be "email" or "phone".')
}

function hashOtp(code) {
    return crypto.createHash('sha256').update(String(code)).digest('hex')
}

async function issueEmailOtp({ purpose, email, subject, heading }) {
    const normalizedEmail = validateEmail(email)
    const code = String(crypto.randomInt(100000, 1000000))
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000)

    await SignupOtp.findOneAndUpdate(
        { purpose, type: 'email', value: normalizedEmail },
        {
            $set: {
                purpose,
                codeHash: hashOtp(code),
                attempts: 0,
                verifiedAt: null,
                expiresAt,
            },
        },
        { upsert: true, returnDocument: 'after' },
    )

    let sent = false
    try {
        sent = await sendAuthOtpEmail({
            to: normalizedEmail,
            subject,
            text: `${heading}\n\nYour 6-digit verification code is: ${code}\n\nThis code expires in 10 minutes. If you did not request this, please ignore this email.`,
            html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:20px;border:1px solid #e5e7eb;border-radius:12px"><h2 style="margin:0 0 12px;color:#111827">${heading}</h2><p style="color:#4b5563;font-size:14px">Use the 6-digit code below to continue. It expires in 10 minutes.</p><div style="margin:20px 0;padding:14px;background:#f3f4f6;border-radius:8px;text-align:center;font-size:28px;font-weight:700;letter-spacing:6px;color:#111827">${code}</div><p style="color:#6b7280;font-size:12px">If you did not request this code, you can safely ignore this email.</p></div>`,
        })
    } catch (err) {
        console.error('[SMTP Auth Email Error]', err?.message || err)
        sent = false
    }

    if (process.env.NODE_ENV !== 'production') {
        console.info(`[Admin Auth OTP:${purpose}] email=${normalizedEmail} code=${code} smtpSent=${sent}`)
    }

    return { sent, email: normalizedEmail }
}

async function verifyScopedOtp({ purpose, type, value, code }) {
    if (typeof code !== 'string' || !/^\d{6}$/.test(code.trim())) {
        throw new HttpError(400, 'Enter the 6-digit verification code.')
    }
    const record = await SignupOtp.findOne({ purpose, type, value })
    if (!record || record.expiresAt <= new Date()) {
        throw new HttpError(400, 'Verification code has expired. Request a new one.')
    }
    if (record.attempts >= 5) {
        throw new HttpError(429, 'Too many incorrect attempts. Request a new code.')
    }
    const expected = Buffer.from(record.codeHash, 'hex')
    const candidate = Buffer.from(hashOtp(code.trim()), 'hex')
    const matches =
        expected.length === candidate.length &&
        crypto.timingSafeEqual(expected, candidate)
    if (!matches) {
        record.attempts += 1
        await record.save()
        throw new HttpError(400, 'That code is incorrect. Please try again.')
    }
    return record
}

export async function verifyLoginEmailOtp({ email, code }) {
    ensureJwtSecret()
    const normalizedEmail = validateEmail(email)
    const record = await verifyScopedOtp({
        purpose: 'email_verify',
        type: 'email',
        value: normalizedEmail,
        code,
    })

    const admin = await Admin.findOne({ email: normalizedEmail })
    if (!admin) throw new HttpError(404, 'Account not found.')
    if (admin.status === 'suspended') {
        throw new HttpError(403, 'Your account has been suspended.')
    }

    admin.emailVerified = true
    admin.failedLoginAttempts = 0
    admin.lockUntil = null
    admin.lastLoginAt = new Date()
    admin.lastLoginProvider = 'local'
    await Promise.all([admin.save(), SignupOtp.deleteOne({ _id: record._id })])

    return { admin, token: createToken(admin) }
}

export async function resendLoginEmailOtp({ email }) {
    const normalizedEmail = validateEmail(email)
    const admin = await Admin.findOne({ email: normalizedEmail }).select('emailVerified status')
    if (!admin || admin.status === 'suspended' || admin.emailVerified) {
        return { resendInSeconds: 30 }
    }
    await issueEmailOtp({
        purpose: 'email_verify',
        email: normalizedEmail,
        subject: 'Verify your email address',
        heading: 'Email Verification Code',
    })
    return { resendInSeconds: 30 }
}

export async function requestPasswordReset({ email }) {
    const normalizedEmail = validateEmail(email)
    const admin = await Admin.findOne({ email: normalizedEmail }).select('status')
    if (admin && admin.status !== 'suspended') {
        await issueEmailOtp({
            purpose: 'password_reset',
            email: normalizedEmail,
            subject: 'Reset your password',
            heading: 'Password Reset Code',
        })
    }
    return {
        message: 'If an account exists for that email, a 6-digit reset code has been sent.',
        resendInSeconds: 30,
    }
}

export async function resetPasswordWithOtp({ email, code, newPassword }) {
    ensureJwtSecret()
    const normalizedEmail = validateEmail(email)
    const validPassword = validatePassword(newPassword)
    const record = await verifyScopedOtp({
        purpose: 'password_reset',
        type: 'email',
        value: normalizedEmail,
        code,
    })

    const admin = await Admin.findOne({ email: normalizedEmail }).select(
        '+passwordHash +failedLoginAttempts +lockUntil',
    )
    if (!admin) throw new HttpError(404, 'Account not found.')
    if (admin.status === 'suspended') {
        throw new HttpError(403, 'Your account has been suspended.')
    }

    admin.passwordHash = await bcrypt.hash(validPassword, SALT_ROUNDS)
    if (!admin.authProviders.includes('local')) {
        admin.authProviders.push('local')
    }
    admin.emailVerified = true
    admin.failedLoginAttempts = 0
    admin.lockUntil = null
    await Promise.all([admin.save(), SignupOtp.deleteOne({ _id: record._id })])

    return { message: 'Password reset successfully. You can now sign in.' }
}

export async function changeOwnPin(request, { currentPin, newPin } = {}) {
    if (request.userType !== 'staff' && request.userType !== 'branch_manager') {
        throw new HttpError(403, 'Only staff and branch managers have a login PIN.')
    }
    const cur = typeof currentPin === 'string' ? currentPin.trim() : ''
    const next = typeof newPin === 'string' ? newPin.trim() : ''
    if (!/^\d{6}$/.test(cur)) {
        throw new HttpError(400, 'Enter your current 6-digit PIN.')
    }
    if (!/^\d{6}$/.test(next)) {
        throw new HttpError(400, 'New PIN must be exactly 6 digits.')
    }

    const Model = request.userType === 'branch_manager' ? BranchManager : BranchStaff
    const account = await Model.findById(request.authUser.id).select('+pinHash')
    if (!account) throw new HttpError(404, 'Account not found.')

    if (!account.pinHash || !(await bcrypt.compare(cur, account.pinHash))) {
        throw new HttpError(401, 'Current PIN is incorrect.')
    }

    account.pinHash = await bcrypt.hash(next, SALT_ROUNDS)
    await account.save()
    return { message: 'Your 6-digit PIN has been updated.' }
}

function buildPhoneQuery(phone) {
    const cleanedPhone =
        typeof phone === 'string' ? phone.trim().replace(/[\s\-().]/g, '') : ''
    if (!cleanedPhone || !PHONE_PATTERN.test(cleanedPhone)) {
        throw new HttpError(400, 'Enter a valid mobile number.')
    }
    const digits = cleanedPhone.replace(/\D/g, '')
    const last10 = digits.length >= 10 ? digits.slice(-10) : digits
    const phoneCandidates = Array.from(
        new Set(
            [
                cleanedPhone,
                digits,
                last10,
                last10 ? `+91${last10}` : '',
                last10 ? `91${last10}` : '',
                last10 ? `0${last10}` : '',
            ].filter(Boolean),
        ),
    )
    return {
        cleanedPhone,
        last10,
        phoneQuery:
            last10.length === 10
                ? { $or: [{ phone: { $in: phoneCandidates } }, { phone: new RegExp(`${last10}$`) }] }
                : { phone: { $in: phoneCandidates } },
    }
}

export async function requestStaffPinReset({ phone } = {}) {
    const { phoneQuery, last10, cleanedPhone } = buildPhoneQuery(phone)
    const [staff, manager] = await Promise.all([
        BranchStaff.findOne(phoneQuery).select('email status name'),
        BranchManager.findOne({ ...phoneQuery, inviteStatus: { $ne: 'revoked' } }).select('email status name'),
    ])

    const account =
        (staff && staff.status !== 'suspended' && staff.status !== 'inactive' ? staff : null) ||
        (manager && manager.status !== 'suspended' ? manager : null)

    if (account?.email) {
        const key = last10 || cleanedPhone
        const code = String(crypto.randomInt(100000, 1000000))
        const expiresAt = new Date(Date.now() + 10 * 60 * 1000)

        await SignupOtp.findOneAndUpdate(
            { purpose: 'pin_reset', type: 'phone', value: key.toLowerCase() },
            {
                $set: {
                    purpose: 'pin_reset',
                    codeHash: hashOtp(code),
                    attempts: 0,
                    verifiedAt: null,
                    expiresAt,
                },
            },
            { upsert: true, returnDocument: 'after' },
        )

        await sendAuthOtpEmail({
            to: account.email,
            subject: 'Staff PIN Reset Code',
            text: `Hi ${account.name || 'Team Member'},\n\nYour 6-digit PIN reset code is: ${code}\n\nThis code expires in 10 minutes. If you do not have access to this email, ask your Restaurant Owner or Branch Manager to reset your PIN.`,
        }).catch(() => {})

        if (process.env.NODE_ENV !== 'production') {
            console.info(`[Staff PIN Reset OTP] phone=${key} email=${account.email} code=${code}`)
        }
    }

    return {
        message:
            'If a registered email is linked to this mobile number, a 6-digit reset code has been sent. Otherwise, ask your Owner or Branch Manager to reset your PIN.',
        resendInSeconds: 30,
    }
}

export async function resetStaffPinWithOtp({ phone, code, newPin } = {}) {
    const { phoneQuery, last10, cleanedPhone } = buildPhoneQuery(phone)
    const next = typeof newPin === 'string' ? newPin.trim() : ''
    if (!/^\d{6}$/.test(next)) {
        throw new HttpError(400, 'New PIN must be exactly 6 digits.')
    }

    const key = (last10 || cleanedPhone).toLowerCase()
    const record = await verifyScopedOtp({
        purpose: 'pin_reset',
        type: 'phone',
        value: key,
        code,
    })

    const [staff, manager] = await Promise.all([
        BranchStaff.findOne(phoneQuery).select('+pinHash'),
        BranchManager.findOne({ ...phoneQuery, inviteStatus: { $ne: 'revoked' } }).select('+pinHash'),
    ])

    const account =
        (staff && staff.status !== 'suspended' && staff.status !== 'inactive' ? staff : null) ||
        (manager && manager.status !== 'suspended' ? manager : null)

    if (!account) {
        throw new HttpError(404, 'Staff or manager account not found.')
    }

    account.pinHash = await bcrypt.hash(next, SALT_ROUNDS)
    await Promise.all([account.save(), SignupOtp.deleteOne({ _id: record._id })])
    return { message: 'Your 6-digit PIN has been reset. You can now sign in.' }
}

export async function requestSignupOtp({ name, identifier }) {
    if (name !== undefined && (typeof name !== 'string' || name.trim().length > 100)) {
        throw new HttpError(400, 'Name must be 100 characters or fewer.')
    }

    const normalized = normalizeIdentifier(identifier)
    if (await Admin.exists({ [normalized.type]: normalized.value })) {
        throw new HttpError(
            409,
            normalized.type === 'email'
                ? 'An account with this email already exists.'
                : 'An account with this mobile number already exists.',
        )
    }

    if (normalized.type === 'email') {
        const { sent } = await issueEmailOtp({
            purpose: 'signup',
            email: normalized.value,
            subject: 'Your verification code',
            heading: 'Verify your email address',
        })
        return { resendInSeconds: 30, emailSent: sent }
    }

    const code = String(crypto.randomInt(100000, 1000000))
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000)

    await SignupOtp.findOneAndUpdate(
        { purpose: 'signup', type: normalized.type, value: normalized.value },
        {
            $set: {
                purpose: 'signup',
                codeHash: hashOtp(code),
                attempts: 0,
                verifiedAt: null,
                expiresAt,
            },
        },
        { upsert: true, returnDocument: 'after' },
    )

    if (process.env.NODE_ENV !== 'production') {
        console.info(`[Admin Signup OTP] ${normalized.type}=${normalized.value} code=${code}`)
    }

    return { resendInSeconds: 30 }
}

export async function verifySignupOtp({ identifier, code }) {
    ensureJwtSecret()
    const normalized = normalizeIdentifier(identifier)

    if (typeof code !== 'string' || !/^\d{6}$/.test(code.trim())) {
        throw new HttpError(400, 'Enter the 6-digit verification code.')
    }

    const record = await SignupOtp.findOne({
        purpose: 'signup',
        type: normalized.type,
        value: normalized.value,
    })

    if (!record || record.expiresAt <= new Date()) {
        throw new HttpError(400, 'Verification code has expired. Request a new one.')
    }

    if (record.attempts >= 5) {
        throw new HttpError(429, 'Too many incorrect attempts. Request a new code.')
    }

    const expected = Buffer.from(record.codeHash, 'hex')
    const candidate = Buffer.from(hashOtp(code.trim()), 'hex')
    const matches =
        expected.length === candidate.length &&
        crypto.timingSafeEqual(expected, candidate)

    if (!matches) {
        record.attempts += 1
        await record.save()
        throw new HttpError(400, 'That code is incorrect. Please try again.')
    }

    record.verifiedAt = new Date()
    await record.save()

    const verificationToken = jwt.sign(
        {
            purpose: 'admin_signup',
            type: normalized.type,
            value: normalized.value,
        },
        jwtSecret,
        { expiresIn: '15m' },
    )

    return { verificationToken }
}

export async function completeOtpSignup({
    name,
    identifier,
    verificationToken,
    password,
}) {
    ensureJwtSecret()
    const normalized = normalizeIdentifier(identifier)
    const validPassword = validatePassword(password)

    if (typeof name !== 'string' || !name.trim() || name.trim().length > 100) {
        throw new HttpError(400, 'Full name is required (100 characters or fewer).')
    }

    if (typeof verificationToken !== 'string' || !verificationToken) {
        throw new HttpError(401, 'Verification token is required.')
    }

    let payload
    try {
        payload = jwt.verify(verificationToken, jwtSecret, { algorithms: ['HS256'] })
    } catch {
        throw new HttpError(401, 'Verification expired. Please verify your code again.')
    }

    if (
        payload?.purpose !== 'admin_signup' ||
        payload.type !== normalized.type ||
        payload.value !== normalized.value
    ) {
        throw new HttpError(401, 'Verification token does not match this account.')
    }

    if (await Admin.exists({ [normalized.type]: normalized.value })) {
        throw new HttpError(409, 'An account with this contact already exists.')
    }

    const [passwordHash, subscription] = await Promise.all([
        bcrypt.hash(validPassword, SALT_ROUNDS),
        resolveDefaultSubscription(),
    ])

    const admin = await Admin.create({
        name: name.trim(),
        [normalized.type]: normalized.value,
        passwordHash,
        authProviders: ['local'],
        emailVerified: normalized.type === 'email',
        phoneVerified: normalized.type === 'phone',
        onboarding: {
            isComplete: false,
            currentStep: 'restaurant',
            menuSetupChoice: null,
        },
        lastLoginAt: new Date(),
        lastLoginProvider: 'local',
        ...(subscription ? { subscription } : {}),
    })

    await Promise.all([
        getAdminSettings(admin._id),
        SignupOtp.deleteMany({ type: normalized.type, value: normalized.value }),
    ])

    return { admin, token: createToken(admin) }
}
