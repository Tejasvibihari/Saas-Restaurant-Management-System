import jwt from 'jsonwebtoken'
import { jwtSecret } from '../config/env.js'
import SuperAdmin from '../models/superAdmin/superAdmin.model.js'

const AUTH_COOKIE = 'superAdminToken'

function getAuthToken(request) {
    const cookieHeader = request.headers.cookie
    if (typeof cookieHeader !== 'string') return null

    const cookie = cookieHeader
        .split(';')
        .map((part) => part.trim())
        .find((part) => part.startsWith(`${AUTH_COOKIE}=`))

    if (!cookie) return null

    try {
        return decodeURIComponent(cookie.slice(AUTH_COOKIE.length + 1))
    } catch {
        return null
    }
}

export async function requireSuperAdmin(request, response, next) {
    const token = getAuthToken(request)
    if (!token) {
        return response.status(401).json({ message: 'Authentication required.' })
    }

    if (typeof jwtSecret !== 'string' || Buffer.byteLength(jwtSecret) < 32) {
        return response
            .status(503)
            .json({ message: 'Authentication is not configured.' })
    }

    let payload
    try {
        payload = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] })
    } catch {
        return response
            .status(401)
            .json({ message: 'Your session is invalid or has expired.' })
    }

    if (
        typeof payload !== 'object' ||
        payload.role !== 'superAdmin' ||
        typeof payload.sub !== 'string' ||
        typeof payload.exp !== 'number' ||
        !/^[a-f\d]{24}$/i.test(payload.sub)
    ) {
        return response
            .status(401)
            .json({ message: 'Your session is invalid or has expired.' })
    }

    const superAdmin = await SuperAdmin.findById(payload.sub).select(
        '_id role name email',
    )
    if (!superAdmin || superAdmin.role !== 'superAdmin') {
        return response
            .status(401)
            .json({ message: 'Your session is invalid or has expired.' })
    }

    request.superAdmin = superAdmin
    return next()
}
