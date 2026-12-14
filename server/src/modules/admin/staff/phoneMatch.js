import BranchManager from '../../../models/admin/branchManager.model.js'
import BranchStaff from '../../../models/admin/branchStaff.model.js'
import { HttpError } from '../../../utils/http.js'

/**
 * Staff and managers sign in with mobile number + PIN, and login matches a number by its last
 * 10 digits (adminAuth.service.js). So "9822200012", "+919822200012" and "09822200012" are the
 * same login and must belong to one account only (BUG-005).
 */

/** Removes spaces, dashes, dots and brackets: "+91 98222-00012" → "+919822200012". */
export function normalizePhone(raw) {
    return typeof raw === 'string' ? raw.trim().replace(/[\s\-().]/g, '') : ''
}

/** The part login compares: the last 10 digits (or all digits for shorter numbers). */
export function phoneKey(raw) {
    const digits = normalizePhone(raw).replace(/\D/g, '')
    return digits.length >= 10 ? digits.slice(-10) : digits
}

/** A query matching any stored phone that is the same login number. */
export function samePhoneQuery(raw) {
    const key = phoneKey(raw)
    return key ? { phone: new RegExp(`${key}$`) } : null
}

/**
 * 409 when the number already belongs to a staff member or an active (not revoked) branch manager,
 * in any restaurant. `ignoreManagerBranchId` skips that branch's own manager (re-saving them).
 */
export async function assertPhoneUnused(raw, { ignoreManagerBranchId = null } = {}) {
    const query = samePhoneQuery(raw)
    if (!query) return
    if (await BranchStaff.exists(query)) {
        throw new HttpError(409, 'This mobile number is already used by a staff account.')
    }
    const manager = await BranchManager.exists({
        ...query,
        inviteStatus: { $ne: 'revoked' },
        ...(ignoreManagerBranchId ? { branchId: { $ne: ignoreManagerBranchId } } : {}),
    })
    if (manager) {
        throw new HttpError(409, 'This mobile number is already used by a branch manager.')
    }
}
