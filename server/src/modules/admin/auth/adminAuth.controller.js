import { adminClientUrl, googleMobileRedirectUri } from '../../../config/env.js'
import crypto from 'node:crypto'
import MobileOAuthTicket from '../../../models/admin/mobileOAuthTicket.model.js'
import {
    authenticateAdmin,
    authenticateStaffOrManager,
    authenticateWithGoogle,
    buildGoogleOAuthUrl,
    changeOwnPin,
    createGoogleMobileState,
    completeOtpSignup,
    exchangeGoogleCode,
    readGoogleMobileState,
    registerAdmin,
    requestPasswordReset,
    requestSignupOtp,
    requestStaffPinReset,
    resendLoginEmailOtp,
    resetPasswordWithOtp,
    resetStaffPinWithOtp,
    verifyLoginEmailOtp,
    verifySignupOtp,
} from './adminAuth.service.js'

const AUTH_COOKIE = 'adminToken'
const TOKEN_MAX_AGE = 7 * 24 * 60 * 60 * 1000

function isHttpsRequest(request) {
    if (request.secure) return true
    const proto = String(request.headers['x-forwarded-proto'] ?? '').toLowerCase()
    if (proto.includes('https')) return true
    const origin = String(request.headers.origin ?? '').toLowerCase()
    return origin.startsWith('https://')
}

function setAuthCookie(request, response, token) {
    const isHttps = isHttpsRequest(request)
    response.cookie(AUTH_COOKIE, token, {
        httpOnly: true,
        secure: isHttps,
        sameSite: isHttps ? 'none' : 'lax',
        maxAge: TOKEN_MAX_AGE,
        path: '/',
    })
}

function clearAuthCookie(request, response) {
    const isHttps = isHttpsRequest(request)
    response.clearCookie(AUTH_COOKIE, {
        httpOnly: true,
        secure: isHttps,
        sameSite: isHttps ? 'none' : 'lax',
        path: '/',
    })
}

function sanitizeRedirect(raw) {
    if (typeof raw !== 'string') return '/'
    const trimmed = raw.trim()
    if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/'
    return trimmed
}

export async function signUp(request, response) {
    const { admin, token } = await registerAdmin(request.body ?? {})
    setAuthCookie(request, response, token)

    response.status(201).json({
        message: 'Admin account created.',
        user: admin.toPublic(),
        token,
    })
}

export async function login(request, response) {
    try {
        const { admin, token } = await authenticateAdmin(request.body ?? {})
        setAuthCookie(request, response, token)

        response.json({
            message: 'Login successful.',
            user: admin.toPublic(),
            token,
        })
    } catch (err) {
        if (err?.code === 'EMAIL_NOT_VERIFIED') {
            return response.status(403).json({
                message: err.message,
                code: 'EMAIL_NOT_VERIFIED',
                email: err.email,
            })
        }
        throw err
    }
}

export async function verifyLoginEmail(request, response) {
    const { admin, token } = await verifyLoginEmailOtp(request.body ?? {})
    setAuthCookie(request, response, token)
    response.json({
        message: 'Email verified and signed in.',
        user: admin.toPublic(),
        token,
    })
}

export async function resendLoginVerification(request, response) {
    const result = await resendLoginEmailOtp(request.body ?? {})
    response.json(result)
}

export async function forgotPassword(request, response) {
    const result = await requestPasswordReset(request.body ?? {})
    response.json(result)
}

export async function resetPassword(request, response) {
    const result = await resetPasswordWithOtp(request.body ?? {})
    response.json(result)
}

export async function updateOwnPin(request, response) {
    const result = await changeOwnPin(request, request.body ?? {})
    response.json(result)
}

export async function staffForgotPin(request, response) {
    const result = await requestStaffPinReset(request.body ?? {})
    response.json(result)
}

export async function staffResetPin(request, response) {
    const result = await resetStaffPinWithOtp(request.body ?? {})
    response.json(result)
}

export async function googleAuth(request, response) {
    const { admin, token, isNew } = await authenticateWithGoogle(request.body ?? {})
    setAuthCookie(request, response, token)

    response.status(isNew ? 201 : 200).json({
        message: isNew ? 'Admin account created with Google.' : 'Google login successful.',
        user: admin.toPublic(),
        token,
    })
}

export async function googleRedirect(request, response) {
    const redirect = sanitizeRedirect(request.query.redirect)
    const url = buildGoogleOAuthUrl(redirect)
    response.redirect(url)
}

export async function googleMobileStart(request, response) {
    const clientState = crypto.randomBytes(32).toString('hex')
    const redirectUri = typeof request.body?.redirectUri === 'string' ? request.body.redirectUri : ''
    const state = createGoogleMobileState(clientState, redirectUri)
    if (!readGoogleMobileState(state)) {
        return response.status(400).json({ message: 'A valid mobile redirect URL is required.' })
    }
    return response.json({
        state: clientState,
        authorizationUrl: buildGoogleOAuthUrl(state, googleMobileRedirectUri),
    })
}

function mobileCallbackUrl(redirectUri, params) {
    const url = new URL(redirectUri)
    for (const [key, value] of Object.entries(params)) {
        if (value) url.searchParams.set(key, value)
    }
    return url.toString()
}

export async function googleCallback(request, response) {
    const { code, state, error } = request.query
    const mobileState = typeof state === 'string' && state.startsWith('mobile.')
        ? readGoogleMobileState(state)
        : null

    if (typeof state === 'string' && state.startsWith('mobile.') && !mobileState) {
        return response.status(400).send('Invalid or expired mobile Google sign-in state.')
    }

    if (mobileState) {
        const callbackParams = { state: mobileState.clientState }
        if (error || typeof code !== 'string' || !code) {
            return response.redirect(mobileCallbackUrl(mobileState.redirectUri, {
                ...callbackParams,
                error: 'Google sign-in was cancelled.',
            }))
        }

        try {
            const { admin, token } = await exchangeGoogleCode(code, googleMobileRedirectUri)
            const ticket = crypto.randomBytes(32).toString('hex')
            await MobileOAuthTicket.create({
                ticketHash: crypto.createHash('sha256').update(ticket).digest('hex'),
                token,
                user: admin.toPublic(),
                expiresAt: new Date(Date.now() + 2 * 60 * 1000),
            })
            return response.redirect(mobileCallbackUrl(mobileState.redirectUri, {
                ...callbackParams,
                ticket,
            }))
        } catch (err) {
            return response.redirect(mobileCallbackUrl(mobileState.redirectUri, {
                ...callbackParams,
                error: err.message || 'Google sign-in failed.',
            }))
        }
    }

    const redirect = sanitizeRedirect(state)

    if (error || typeof code !== 'string' || !code) {
        return response.redirect(
            `${adminClientUrl}/login?error=${encodeURIComponent('Google sign-in was cancelled.')}`,
        )
    }

    try {
        const { token } = await exchangeGoogleCode(code)
        setAuthCookie(request, response, token)
        return response.redirect(`${adminClientUrl}${redirect}`)
    } catch (err) {
        return response.redirect(
            `${adminClientUrl}/login?error=${encodeURIComponent(err.message || 'Google sign-in failed.')}`,
        )
    }
}

export async function exchangeGoogleMobileTicket(request, response) {
    const ticket = typeof request.body?.ticket === 'string' ? request.body.ticket : ''
    if (!/^[a-f0-9]{64}$/.test(ticket)) {
        return response.status(400).json({ message: 'A valid Google sign-in ticket is required.' })
    }

    const ticketHash = crypto.createHash('sha256').update(ticket).digest('hex')
    const record = await MobileOAuthTicket.findOneAndDelete({
        ticketHash,
        expiresAt: { $gt: new Date() },
    })
    if (!record) {
        return response.status(401).json({ message: 'This Google sign-in has expired. Please try again.' })
    }

    return response.json({ token: record.token, user: record.user })
}

export async function logout(request, response) {
    clearAuthCookie(request, response)
    response.json({ message: 'Logged out.' })
}

export async function me(request, response) {
    response.json({ user: request.authUser ?? request.admin.toPublic() })
}

export async function staffLogin(request, response) {
    const { user, token } = await authenticateStaffOrManager(request.body ?? {})
    setAuthCookie(request, response, token)

    response.json({
        message: 'Login successful.',
        user,
        token,
    })
}

export async function signupOtp(request, response) {
    const result = await requestSignupOtp(request.body ?? {})
    response.json(result)
}

export async function signupVerify(request, response) {
    const result = await verifySignupOtp(request.body ?? {})
    response.json(result)
}

export async function signupComplete(request, response) {
    const { admin, token } = await completeOtpSignup(request.body ?? {})
    setAuthCookie(request, response, token)

    response.status(201).json({
        message: 'Admin account created.',
        user: admin.toPublic(),
        token,
    })
}
