import jwt from 'jsonwebtoken'
import { jwtSecret } from '../config/env.js'
import Admin from '../models/admin/admin.model.js'
import BranchManager from '../models/admin/branchManager.model.js'
import BranchStaff from '../models/admin/branchStaff.model.js'
import { AUTH_COOKIE, renewSessionIfStale } from '../utils/sessionToken.js'

function getAuthToken(request) {
    const authHeader = request.headers.authorization
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
        return authHeader.slice(7).trim()
    }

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

async function resolveSession(request, response) {
    const token = getAuthToken(request)
    if (!token) {
        response.status(401).json({ message: 'Authentication required.' })
        return null
    }

    if (typeof jwtSecret !== 'string' || Buffer.byteLength(jwtSecret) < 32) {
        response.status(503).json({ message: 'Authentication is not configured.' })
        return null
    }

    let payload
    try {
        payload = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] })
    } catch {
        response
            .status(401)
            .json({ message: 'Your session is invalid or has expired.' })
        return null
    }

    if (
        typeof payload !== 'object' ||
        typeof payload.sub !== 'string' ||
        typeof payload.exp !== 'number' ||
        !/^[a-f\d]{24}$/i.test(payload.sub)
    ) {
        response
            .status(401)
            .json({ message: 'Your session is invalid or has expired.' })
        return null
    }

    request.sessionPayload = payload
    const userType = payload.userType || 'admin'

    if (userType === 'admin' && payload.role === 'admin') {
        const admin = await Admin.findById(payload.sub)
        if (!admin || admin.role !== 'admin') {
            response
                .status(401)
                .json({ message: 'Your session is invalid or has expired.' })
            return null
        }
        if (admin.status === 'suspended') {
            response.status(403).json({ message: 'Your account has been suspended.' })
            return null
        }
        return {
            userType: 'admin',
            admin,
            authUser: { ...admin.toPublic(), userType: 'admin' },
            permissions: ['*'],
            branchId: null,
        }
    }

    if (userType === 'branch_manager') {
        const manager = await BranchManager.findById(payload.sub)
        if (!manager || manager.status === 'suspended') {
            response
                .status(401)
                .json({ message: 'Your session is invalid or has expired.' })
            return null
        }
        const admin = await Admin.findById(manager.adminId)
        if (!admin || admin.status === 'suspended') {
            response.status(403).json({ message: 'Owner account is unavailable.' })
            return null
        }
        return {
            userType: 'branch_manager',
            admin,
            authUser: {
                ...manager.toPublic(),
                userType: 'branch_manager',
                permissions: ['*'],
            },
            permissions: ['*'],
            branchId: manager.branchId ? String(manager.branchId) : null,
        }
    }

    if (userType === 'staff') {
        const staff = await BranchStaff.findById(payload.sub)
        if (!staff || staff.status === 'suspended' || staff.status === 'inactive') {
            response
                .status(401)
                .json({ message: 'Your session is invalid or has expired.' })
            return null
        }
        const admin = await Admin.findById(staff.adminId)
        if (!admin || admin.status === 'suspended') {
            response.status(403).json({ message: 'Owner account is unavailable.' })
            return null
        }
        return {
            userType: 'staff',
            admin,
            authUser: {
                ...staff.toPublic(),
                userType: 'staff',
            },
            permissions: staff.permissions ?? [],
            branchId: staff.branchId ? String(staff.branchId) : null,
        }
    }

    response.status(401).json({ message: 'Your session is invalid or has expired.' })
    return null
}

/** Allows any authenticated Owner, Branch Manager, or Branch Staff. */
export async function requireSession(request, response, next) {
    // Super admin acting as this owner (set only by the super-admin bridge
    // after requireSuperAdmin; see superActAs.routes.js).
    if (request.superActing) return next()
    const session = await resolveSession(request, response)
    if (!session) return undefined
    renewSessionIfStale(request, response, request.sessionPayload)

    request.admin = session.admin
    request.authUser = session.authUser
    request.userType = session.userType
    request.branchId = session.branchId
    request.permissions = session.permissions
    return next()
}

/** Strictly requires the Restaurant Owner (Admin) account. */
export async function requireAdmin(request, response, next) {
    if (request.superActing) return next()
    const session = await resolveSession(request, response)
    if (!session) return undefined

    if (session.userType !== 'admin') {
        return response
            .status(403)
            .json({ message: 'Only the restaurant owner can access this section.' })
    }
    renewSessionIfStale(request, response, request.sessionPayload)

    request.admin = session.admin
    request.authUser = session.authUser
    request.userType = session.userType
    return next()
}

/** Requires Owner (admin) or Branch Manager (branch_manager); blocks regular staff. */
export function requireManagerOrOwner(request, response, next) {
    if (request.userType === 'admin' || request.userType === 'branch_manager') {
        return next()
    }
    return response
        .status(403)
        .json({ message: 'Only the owner or branch manager can perform this action.' })
}

/** Requires Owner, Branch Manager, or a Staff member holding at least one listed permission. */
export function requirePermission(...allowed) {
    return (request, response, next) => {
        if (request.userType === 'admin' || request.userType === 'branch_manager') {
            return next()
        }
        const perms = Array.isArray(request.permissions) ? request.permissions : []
        if (perms.includes('*') || allowed.some((p) => perms.includes(p))) {
            return next()
        }
        return response
            .status(403)
            .json({ message: 'You do not have permission to perform this action.' })
    }
}
