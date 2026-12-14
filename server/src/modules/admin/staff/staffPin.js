import crypto from 'node:crypto'
import { HttpError } from '../../../utils/http.js'

const PIN_PATTERN = /^\d{6}$/

/** A random 6-digit login PIN (crypto-strength). */
export function generateStaffPin() {
    return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0')
}

const isBlank = (value) => value === undefined || value === null || value === ''

/**
 * The PIN for a new or reset staff/manager login: the 6-digit PIN the owner chose, or a fresh
 * random one when none was given. `generated` tells the caller to return the PIN to the owner
 * once, because it is stored only as a hash.
 */
export function resolveStaffPin(rawPin) {
    if (isBlank(rawPin)) {
        return { pin: generateStaffPin(), generated: true }
    }
    const pin = String(rawPin).trim()
    if (!PIN_PATTERN.test(pin)) {
        throw new HttpError(400, 'Login PIN must be exactly 6 digits.')
    }
    return { pin, generated: false }
}

export { isBlank as isBlankPin }
