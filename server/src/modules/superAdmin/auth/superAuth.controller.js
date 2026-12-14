import { recordSuperAuditLog } from '../auditLogs/superAuditLogs.service.js'
import {
    authenticateSuperAdmin,
    registerSuperAdmin,
} from './superAuth.service.js'

const AUTH_COOKIE = 'superAdminToken'
const TOKEN_MAX_AGE = 24 * 60 * 60 * 1000

function setAuthCookie(response, token) {
    response.cookie(AUTH_COOKIE, token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: TOKEN_MAX_AGE,
        path: '/',
    })
}

function toPublicSuperAdmin(superAdmin) {
    return {
        id: superAdmin.id,
        name: superAdmin.name,
        email: superAdmin.email,
        role: superAdmin.role,
    }
}

export async function signUp(request, response) {
    const { superAdmin, token } = await registerSuperAdmin(
        request.body ?? {},
    )
    setAuthCookie(response, token)

    await recordSuperAuditLog({
        request,
        actor: superAdmin,
        action: 'auth.signup',
        category: 'auth',
        targetType: 'SuperAdmin',
        targetId: superAdmin.id,
        targetLabel: superAdmin.email,
        summary: `Super-admin account created (${superAdmin.email})`,
    })

    response.status(201).json({
        message: 'Super-admin account created.',
        user: toPublicSuperAdmin(superAdmin),
    })
}

export async function login(request, response) {
    const { superAdmin, token } = await authenticateSuperAdmin(
        request.body ?? {},
    )
    setAuthCookie(response, token)

    await recordSuperAuditLog({
        request,
        actor: superAdmin,
        action: 'auth.login',
        category: 'auth',
        targetType: 'SuperAdmin',
        targetId: superAdmin.id,
        targetLabel: superAdmin.email,
        summary: `Super-admin logged in (${superAdmin.email})`,
    })

    response.json({
        message: 'Login successful.',
        user: toPublicSuperAdmin(superAdmin),
    })
}
/** The signed-in super admin; requireSuperAdmin has already checked the session. */
export async function me(request, response) {
    response.json({ user: toPublicSuperAdmin(request.superAdmin) })
}
