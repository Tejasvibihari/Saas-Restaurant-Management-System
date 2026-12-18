import fs from 'node:fs/promises'
import path from 'node:path'
import Admin from '../../../models/admin/admin.model.js'
import AdminSetting from '../../../models/admin/adminSetting.model.js'
import Branch from '../../../models/admin/branch.model.js'
import BranchManager from '../../../models/admin/branchManager.model.js'
import BranchStaff from '../../../models/admin/branchStaff.model.js'
import Coupon from '../../../models/admin/coupon.model.js'
import DevicePushToken from '../../../models/admin/devicePushToken.model.js'
import InventoryExpense from '../../../models/admin/inventoryExpense.model.js'
import InventoryItem from '../../../models/admin/inventoryItem.model.js'
import InventoryTransaction from '../../../models/admin/inventoryTransaction.model.js'
import MenuCategory from '../../../models/admin/menuCategory.model.js'
import MenuItem from '../../../models/admin/menuItem.model.js'
import Notification from '../../../models/admin/notification.model.js'
import Order from '../../../models/admin/order.model.js'
import SignupOtp from '../../../models/admin/signupOtp.model.js'
import QrEvent from '../../../models/admin/qrEvent.model.js'
import Table from '../../../models/admin/table.model.js'
import SuperNotification from '../../../models/superAdmin/superNotification.model.js'
import SupportThread from '../../../models/support/supportThread.model.js'
import { deleteLocalUpload, UPLOADS_ROOT } from '../../../services/upload.service.js'
import { assertObjectId, HttpError } from '../../../utils/http.js'

/**
 * Every collection that stores data owned by a restaurant admin, keyed by
 * `adminId`. Deleting an account wipes all of them.
 */
const OWNED_COLLECTIONS = [
    ['orders', Order],
    ['inventoryTransactions', InventoryTransaction],
    ['inventoryExpenses', InventoryExpense],
    ['inventoryItems', InventoryItem],
    ['menuItems', MenuItem],
    ['menuCategories', MenuCategory],
    ['tables', Table],
    ['qrEvents', QrEvent],
    ['coupons', Coupon],
    ['notifications', Notification],
    ['devicePushTokens', DevicePushToken],
    ['branchStaff', BranchStaff],
    ['branchManagers', BranchManager],
    ['branches', Branch],
    ['settings', AdminSetting],
    ['supportThreads', SupportThread],
    ['superNotifications', SuperNotification],
]

const OWN_UPLOAD_RE = /^(?:https?:\/\/[^/]+)?(\/uploads\/[^\s"'?#]+)/i

/** Walks any value and collects every `/uploads/...` path it references. */
function collectUploadPaths(value, out, depth = 0) {
    if (value == null || depth > 12) return
    if (typeof value === 'string') {
        const match = OWN_UPLOAD_RE.exec(value.trim())
        if (match) out.add(match[1])
        return
    }
    if (Array.isArray(value)) {
        for (const entry of value) collectUploadPaths(entry, out, depth + 1)
        return
    }
    if (typeof value === 'object') {
        // ObjectId / Date / Buffer hold no file references.
        if (value._bsontype || value instanceof Date || Buffer.isBuffer(value)) return
        for (const entry of Object.values(value)) collectUploadPaths(entry, out, depth + 1)
    }
}

/**
 * Permanently deletes a restaurant admin and everything they own: branches,
 * managers, staff, menu, tables, orders, inventory, coupons, notifications,
 * support threads, settings and every uploaded image. After this the email /
 * phone is free again and signing up creates a brand-new account.
 */
export async function deleteAdminAccount(adminId, { confirmText } = {}) {
    assertObjectId(adminId, 'admin id')

    const admin = await Admin.findById(adminId).lean()
    if (!admin) throw new HttpError(404, 'Admin not found.')

    const expected = String(admin.email || admin.phone || '').trim().toLowerCase()
    if (
        typeof confirmText !== 'string' ||
        !expected ||
        confirmText.trim().toLowerCase() !== expected
    ) {
        throw new HttpError(
            400,
            'Type the admin email (or phone) exactly to confirm permanent deletion.',
        )
    }

    // 1. Gather every uploaded file referenced by this account before the
    //    documents that point at them disappear.
    const uploads = new Set()
    collectUploadPaths(admin, uploads)
    for (const [, Model] of OWNED_COLLECTIONS) {
        const cursor = Model.find({ adminId: admin._id }).lean().cursor()
        for await (const doc of cursor) collectUploadPaths(doc, uploads)
    }

    // 2. Delete all owned documents, then the admin itself.
    const deleted = {}
    for (const [label, Model] of OWNED_COLLECTIONS) {
        const res = await Model.deleteMany({ adminId: admin._id })
        deleted[label] = res.deletedCount ?? 0
    }

    const otpValues = [admin.email, admin.phone]
        .filter((v) => typeof v === 'string' && v.trim())
        .map((v) => v.trim().toLowerCase())
    if (otpValues.length > 0) {
        const res = await SignupOtp.deleteMany({ value: { $in: otpValues } })
        deleted.signupOtps = res.deletedCount ?? 0
    }

    await Admin.deleteOne({ _id: admin._id })
    deleted.admin = 1

    // 3. Remove the files from disk (individual references + the admin's folder).
    let filesDeleted = 0
    for (const publicPath of uploads) {
        try {
            await deleteLocalUpload(publicPath, admin._id)
            filesDeleted += 1
        } catch {
            // Missing files are fine; keep going.
        }
    }
    const adminFolder = path.resolve(UPLOADS_ROOT, 'admin', String(admin._id))
    if (adminFolder.startsWith(UPLOADS_ROOT + path.sep)) {
        await fs.rm(adminFolder, { recursive: true, force: true }).catch(() => {})
    }

    return {
        admin: {
            id: String(admin._id),
            name: admin.name || '',
            email: admin.email || '',
            phone: admin.phone || '',
            restaurantName: admin.restaurant?.name || '',
        },
        deleted,
        filesDeleted,
    }
}
