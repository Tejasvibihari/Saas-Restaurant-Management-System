import jwt from 'jsonwebtoken'
import { jwtSecret } from '../config/env.js'

/**
 * Owner / manager / staff sessions stay signed in until the user logs out.
 *
 * A session token lives SESSION_TTL_DAYS, and every authenticated request made
 * with a token older than RENEW_AFTER_SECONDS gets a fresh one back (the
 * `X-Session-Token` header plus a renewed cookie). So a restaurant that opens
 * the app at least once a year is never signed out by a timer. Suspending a
 * staff member or owner still ends their session on the next request, because
 * every request re-reads the account.
 */
export const SESSION_TTL_DAYS = 365
export const SESSION_TTL_SECONDS = SESSION_TTL_DAYS * 24 * 60 * 60
export const SESSION_TTL_MS = SESSION_TTL_SECONDS * 1000
const RENEW_AFTER_SECONDS = 24 * 60 * 60

export const AUTH_COOKIE = 'adminToken'
export const SESSION_HEADER = 'X-Session-Token'

const SESSION_CLAIMS = ['role', 'userType', 'adminId', 'branchId']

export function signSessionToken(claims, subject) {
    return jwt.sign(claims, jwtSecret, {
        subject: String(subject),
        expiresIn: SESSION_TTL_SECONDS,
    })
}

function isHttpsRequest(request) {
    if (request.secure) return true
    const proto = String(request.headers['x-forwarded-proto'] ?? '').toLowerCase()
    if (proto.includes('https')) return true
    const origin = String(request.headers.origin ?? '').toLowerCase()
    return origin.startsWith('https://')
}

function cookieOptions(request) {
    const isHttps = isHttpsRequest(request)
    return {
        httpOnly: true,
        secure: isHttps,
        sameSite: isHttps ? 'none' : 'lax',
        path: '/',
    }
}

export function setAuthCookie(request, response, token) {
    response.cookie(AUTH_COOKIE, token, { ...cookieOptions(request), maxAge: SESSION_TTL_MS })
}

export function clearAuthCookie(request, response) {
    response.clearCookie(AUTH_COOKIE, cookieOptions(request))
}

/** Sends a renewed token when the verified one is more than a day old. */
export function renewSessionIfStale(request, response, payload) {
    if (typeof payload?.iat !== 'number') return
    const ageSeconds = Math.floor(Date.now() / 1000) - payload.iat
    if (ageSeconds < RENEW_AFTER_SECONDS) return

    const claims = {}
    for (const key of SESSION_CLAIMS) {
        if (payload[key] !== undefined) claims[key] = payload[key]
    }
    const token = signSessionToken(claims, payload.sub)
    response.setHeader(SESSION_HEADER, token)
    const cookieHeader = request.headers.cookie
    if (typeof cookieHeader === 'string' && cookieHeader.includes(`${AUTH_COOKIE}=`)) {
        setAuthCookie(request, response, token)
    }
}
