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

    response.json({
        message: 'Login successful.',
        user: toPublicSuperAdmin(superAdmin),
    })
}