import bcrypt from 'bcrypt'
import { timingSafeEqual } from 'node:crypto'
import jwt from 'jsonwebtoken'
import { jwtSecret, superAdminSignupPin } from '../../../config/env.js'
import SuperAdmin from '../../../models/superAdmin/superAdmin.model.js'

const SALT_ROUNDS = 12
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export class AuthError extends Error {
    constructor(statusCode, message) {
        super(message)
        this.statusCode = statusCode
    }
}

function validateCredentials({ email, password, pin }) {
    if (typeof email !== 'string') {
        throw new AuthError(400, 'A valid email address is required.')
    }

    const normalizedEmail = email.trim().toLowerCase()
    if (
        normalizedEmail.length > 254 ||
        !EMAIL_PATTERN.test(normalizedEmail)
    ) {
        throw new AuthError(400, 'A valid email address is required.')
    }

    if (
        typeof password !== 'string' ||
        password.length < 8 ||
        Buffer.byteLength(password, 'utf8') > 72
    ) {
        throw new AuthError(400, 'Password must be 8 to 72 bytes long.')
    }

    if (typeof pin !== 'string' || !/^\d{4}$/.test(pin)) {
        throw new AuthError(400, 'A 4-digit login PIN is required.')
    }

    return { email: normalizedEmail, password, pin }
}

function ensureJwtSecret() {
    if (typeof jwtSecret !== 'string' || Buffer.byteLength(jwtSecret) < 32) {
        throw new AuthError(
            503,
            'Authentication is not configured. Set JWT_SECRET to at least 32 characters.',
        )
    }
}

function verifySignupPin(candidate) {
    if (
        typeof superAdminSignupPin !== 'string' ||
        !/^\d{6}$/.test(superAdminSignupPin)
    ) {
        throw new AuthError(
            503,
            'Super-admin signup is not configured. Set a 6-digit SUPER_ADMIN_SIGNUP_PIN.',
        )
    }

    const candidateBytes = Buffer.from(
        typeof candidate === 'string' ? candidate : '',
    )
    const expectedBytes = Buffer.from(superAdminSignupPin)

    return (
        candidateBytes.length === expectedBytes.length &&
        timingSafeEqual(candidateBytes, expectedBytes)
    )
}

function createToken(superAdmin) {
    return jwt.sign({ role: superAdmin.role }, jwtSecret, {
        subject: superAdmin.id,
        expiresIn: '1d',
    })
}

export async function registerSuperAdmin({
    email,
    password,
    pin,
    signupPin,
    name,
}) {
    const credentials = validateCredentials({ email, password, pin })
    ensureJwtSecret()

    if (!verifySignupPin(signupPin)) {
        throw new AuthError(403, 'The super-admin signup PIN is invalid.')
    }

    if (
        name !== undefined &&
        (typeof name !== 'string' || name.trim().length > 100)
    ) {
        throw new AuthError(400, 'Name must be 100 characters or fewer.')
    }

    if (await SuperAdmin.exists({ email: credentials.email })) {
        throw new AuthError(409, 'An account with this email already exists.')
    }

    const [passwordHash, loginPinHash] = await Promise.all([
        bcrypt.hash(credentials.password, SALT_ROUNDS),
        bcrypt.hash(credentials.pin, SALT_ROUNDS),
    ])
    const details = {
        email: credentials.email,
        passwordHash,
        loginPinHash,
    }
    if (name?.trim()) details.name = name.trim()

    const superAdmin = await SuperAdmin.create(details)

    return { superAdmin, token: createToken(superAdmin) }
}

export async function authenticateSuperAdmin({ email, password, pin }) {
    const credentials = validateCredentials({ email, password, pin })
    ensureJwtSecret()
    console.log(email, password, pin)
    const superAdmin = await SuperAdmin.findOne({
        email: credentials.email,
    }).select('+passwordHash +loginPinHash')

    if (!superAdmin) {
        throw new AuthError(401, 'Invalid email, password, or PIN.')
    }

    const [passwordMatches, pinMatches] = await Promise.all([
        bcrypt.compare(credentials.password, superAdmin.passwordHash),
        bcrypt.compare(credentials.pin, superAdmin.loginPinHash),
    ])

    if (!passwordMatches || !pinMatches) {
        throw new AuthError(401, 'Invalid email, password, or PIN.')
    }

    return { superAdmin, token: createToken(superAdmin) }
}