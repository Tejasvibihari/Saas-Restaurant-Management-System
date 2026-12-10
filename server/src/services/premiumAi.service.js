import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import { jwtSecret } from '../config/env.js'
import SuperSetting from '../models/superAdmin/superSetting.model.js'
import { HttpError } from '../utils/http.js'

/**
 * Premium AI models (OpenAI / ChatGPT) cost more than the default Gemini
 * model, so restaurants must enter a 6-digit PIN set by the Super Admin
 * before they can use one.
 *
 *   Super Admin sets the PIN  -> bcrypt hash in SuperSetting.ai.premiumPinHash
 *   Restaurant enters the PIN -> short-lived unlock token (JWT)
 *   Menu import with OpenAI   -> token checked on every request
 *
 * Changing or removing the PIN invalidates every unlock token already issued.
 */

export const PREMIUM_PIN_LENGTH = 6
const PIN_RE = /^\d{6}$/
const UNLOCK_PURPOSE = 'ai-premium-unlock'
const UNLOCK_TTL_SECONDS = 60 * 60 // 1 hour
// Separate signing key so an unlock token can never pass as a login session.
const unlockSecret = () => `${jwtSecret}:ai-premium-unlock`

export const AI_PROVIDERS = {
    gemini: {
        id: 'gemini',
        label: 'Gemini',
        envKey: 'GEMINI_API_KEY',
        premium: false,
    },
    openai: {
        id: 'openai',
        label: 'ChatGPT (OpenAI)',
        envKey: 'OPENAI_API_KEY',
        premium: true,
    },
}

export const DEFAULT_AI_PROVIDER = 'gemini'

export function isProviderConfigured(providerId) {
    const provider = AI_PROVIDERS[providerId]
    return Boolean(provider && process.env[provider.envKey])
}

async function loadPinState() {
    const doc = await SuperSetting.findOne({ key: 'global' })
        .select('+ai.premiumPinHash ai.premiumPinUpdatedAt')
        .lean()
    return {
        hash: doc?.ai?.premiumPinHash || '',
        updatedAt: doc?.ai?.premiumPinUpdatedAt ? new Date(doc.ai.premiumPinUpdatedAt) : null,
    }
}

/** Version stamp baked into unlock tokens so a PIN change revokes them. */
function pinVersion(updatedAt) {
    return updatedAt ? updatedAt.getTime() : 0
}

/* ------------------------------ Super Admin ------------------------------ */

export async function getPremiumPinStatus() {
    const { hash, updatedAt } = await loadPinState()
    return {
        pinSet: Boolean(hash),
        updatedAt,
        pinLength: PREMIUM_PIN_LENGTH,
        providers: Object.values(AI_PROVIDERS).map((p) => ({
            id: p.id,
            label: p.label,
            premium: p.premium,
            configured: isProviderConfigured(p.id),
        })),
    }
}

export async function setPremiumPin(pin, superAdminId) {
    const value = String(pin ?? '').trim()
    if (!PIN_RE.test(value)) {
        throw new HttpError(400, `The PIN must be exactly ${PREMIUM_PIN_LENGTH} digits.`)
    }
    const hash = await bcrypt.hash(value, 10)
    await SuperSetting.findOneAndUpdate(
        { key: 'global' },
        {
            $set: {
                'ai.premiumPinHash': hash,
                'ai.premiumPinUpdatedAt': new Date(),
                updatedBy: superAdminId ?? null,
            },
            $setOnInsert: { key: 'global' },
        },
        { upsert: true, setDefaultsOnInsert: true },
    )
    return getPremiumPinStatus()
}

export async function clearPremiumPin(superAdminId) {
    await SuperSetting.findOneAndUpdate(
        { key: 'global' },
        {
            $set: {
                'ai.premiumPinHash': '',
                'ai.premiumPinUpdatedAt': new Date(),
                updatedBy: superAdminId ?? null,
            },
            $setOnInsert: { key: 'global' },
        },
        { upsert: true, setDefaultsOnInsert: true },
    )
    return getPremiumPinStatus()
}

/* ------------------------------ Restaurants ------------------------------ */

export async function listAiModelsForAdmin() {
    const { hash } = await loadPinState()
    return {
        defaultProvider: DEFAULT_AI_PROVIDER,
        pinLength: PREMIUM_PIN_LENGTH,
        models: Object.values(AI_PROVIDERS).map((p) => ({
            id: p.id,
            label: p.label,
            premium: p.premium,
            configured: isProviderConfigured(p.id),
            // A premium model can only be unlocked once the Super Admin set a PIN.
            available: isProviderConfigured(p.id) && (!p.premium || Boolean(hash)),
            requiresPin: p.premium,
        })),
    }
}

export async function unlockPremiumModels(adminId, pin) {
    const value = String(pin ?? '').trim()
    if (!PIN_RE.test(value)) {
        throw new HttpError(400, `Enter the ${PREMIUM_PIN_LENGTH}-digit PIN.`)
    }
    const { hash, updatedAt } = await loadPinState()
    if (!hash) {
        throw new HttpError(403, 'ChatGPT is not enabled for your account yet. Contact support.')
    }
    const ok = await bcrypt.compare(value, hash)
    if (!ok) {
        // 400, not 401: the admin app signs the user out on any 401.
        throw new HttpError(400, 'Incorrect PIN. Please try again.')
    }
    const unlockToken = jwt.sign(
        { purpose: UNLOCK_PURPOSE, sub: String(adminId), pv: pinVersion(updatedAt) },
        unlockSecret(),
        { expiresIn: UNLOCK_TTL_SECONDS },
    )
    return {
        unlockToken,
        expiresAt: new Date(Date.now() + UNLOCK_TTL_SECONDS * 1000).toISOString(),
    }
}

/** Throws unless `token` is a valid, current unlock token for this admin. */
export async function assertPremiumUnlocked(adminId, token) {
    if (!token || typeof token !== 'string') {
        throw new HttpError(403, 'Enter the PIN to use ChatGPT.')
    }
    let payload
    try {
        payload = jwt.verify(token, unlockSecret(), { algorithms: ['HS256'] })
    } catch {
        throw new HttpError(403, 'Your ChatGPT unlock has expired. Enter the PIN again.')
    }
    const { hash, updatedAt } = await loadPinState()
    if (
        payload?.purpose !== UNLOCK_PURPOSE ||
        payload.sub !== String(adminId) ||
        !hash ||
        payload.pv !== pinVersion(updatedAt)
    ) {
        throw new HttpError(403, 'Your ChatGPT unlock is no longer valid. Enter the PIN again.')
    }
}
