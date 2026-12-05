import { adminClientUrl } from '../../../config/env.js'
import {
    authenticateAdmin,
    authenticateStaffOrManager,
    authenticateWithGoogle,
    buildGoogleOAuthUrl,
    completeOtpSignup,
    exchangeGoogleCode,
    registerAdmin,
    requestSignupOtp,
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
    const { admin, token } = await authenticateAdmin(request.body ?? {})
    setAuthCookie(request, response, token)

    response.json({
        message: 'Login successful.',
        user: admin.toPublic(),
        token,
    })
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

export async function googleCallback(request, response) {
    const { code, state, error } = request.query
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
