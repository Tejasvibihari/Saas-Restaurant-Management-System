import crypto from 'node:crypto'
import bcrypt from 'bcrypt'
import mongoose from 'mongoose'
import jwt from 'jsonwebtoken'
import Admin from '../../src/models/admin/admin.model.js'
import Branch from '../../src/models/admin/branch.model.js'
import BranchManager from '../../src/models/admin/branchManager.model.js'
import BranchStaff from '../../src/models/admin/branchStaff.model.js'
import Coupon from '../../src/models/admin/coupon.model.js'
import InventoryItem from '../../src/models/admin/inventoryItem.model.js'
import MenuCategory from '../../src/models/admin/menuCategory.model.js'
import MenuItem from '../../src/models/admin/menuItem.model.js'
import Order from '../../src/models/admin/order.model.js'
import Table from '../../src/models/admin/table.model.js'
import Feature from '../../src/models/superAdmin/features.model.js'
import Plan from '../../src/models/superAdmin/plans.model.js'
import SuperAdmin from '../../src/models/superAdmin/superAdmin.model.js'
import { ROLE_DEFAULT_PERMISSIONS } from '../../src/modules/admin/staff/staffPermissions.js'

const SECRET = () => process.env.JWT_SECRET
// Low bcrypt cost keeps the suite fast; bcrypt.compare works with any cost.
const hash = (value) => bcrypt.hash(value, 4)

let seq = 0
export const uniq = (prefix = 'x') => `${prefix}${Date.now().toString(36)}${(seq++).toString(36)}`
/** 10-digit Indian-style mobile number, unique per call. */
export const uniqPhone = () => `9${String(100000000 + ((Date.now() + seq++) % 899999999)).padStart(9, '0')}`

export const PASSWORD = 'Str0ngPass!word'
export const PIN = '123456'
export const SUPER_PIN = '4321'

/* ---------------- tokens (signed exactly like the app does) ---------------- */

export function ownerToken(admin, opts = {}) {
    return jwt.sign({ role: 'admin' }, opts.secret ?? SECRET(), {
        subject: String(admin._id),
        expiresIn: opts.expiresIn ?? '7d',
    })
}

export function managerToken(manager) {
    return jwt.sign(
        { role: 'branch_manager', userType: 'branch_manager', adminId: String(manager.adminId), branchId: String(manager.branchId) },
        SECRET(),
        { subject: String(manager._id), expiresIn: '7d' },
    )
}

export function staffToken(staff) {
    return jwt.sign(
        { role: staff.role, userType: 'staff', adminId: String(staff.adminId), branchId: String(staff.branchId) },
        SECRET(),
        { subject: String(staff._id), expiresIn: '7d' },
    )
}

export function superToken(superAdmin, opts = {}) {
    return jwt.sign({ role: 'superAdmin' }, opts.secret ?? SECRET(), {
        subject: String(superAdmin._id),
        expiresIn: opts.expiresIn ?? '1d',
    })
}

/* ---------------- platform ---------------- */

export async function createSuperAdmin(overrides = {}) {
    const doc = await SuperAdmin.create({
        name: 'Platform Admin',
        email: `${uniq('super')}@example.test`,
        passwordHash: await hash(overrides.password ?? PASSWORD),
        loginPinHash: await hash(overrides.pin ?? SUPER_PIN),
        ...overrides.fields,
    })
    return { superAdmin: doc, token: superToken(doc) }
}

export async function createFeature(overrides = {}) {
    return Feature.create({
        key: uniq('feat_').toLowerCase(),
        name: 'Test feature',
        ...overrides,
    })
}

export async function createPlan(overrides = {}) {
    return Plan.create({
        name: 'Pro',
        slug: uniq('plan-').toLowerCase(),
        ...overrides,
    })
}

/* ---------------- restaurant tenant ---------------- */

/**
 * Creates an owner (Admin) with a completed onboarding and one main branch.
 * Returns { admin, branch, token }.
 */
export async function createRestaurant(overrides = {}) {
    const email = overrides.email ?? `${uniq('owner')}@example.test`
    const admin = await Admin.create({
        name: overrides.name ?? 'Owner',
        email,
        passwordHash: await hash(overrides.password ?? PASSWORD),
        emailVerified: overrides.emailVerified ?? true,
        status: overrides.status ?? 'active',
        restaurant: { name: overrides.restaurantName ?? uniq('Resto ') },
        onboarding: {
            isComplete: overrides.onboardingComplete ?? true,
            currentStep: overrides.onboardingComplete === false ? 'restaurant' : 'completed',
        },
        ...(overrides.subscription ? { subscription: overrides.subscription } : {}),
    })
    const branch = await createBranch(admin, { isMainBranch: true, name: 'Main Branch', ...overrides.branch })
    return { admin, branch, token: ownerToken(admin) }
}

export async function createBranch(admin, overrides = {}) {
    return Branch.create({
        adminId: admin._id,
        name: uniq('Branch '),
        restaurantName: admin.restaurant?.name ?? '',
        contactNumber: '9000000000',
        ...overrides,
    })
}

export async function createManager(admin, branch, overrides = {}) {
    const manager = await BranchManager.create({
        adminId: admin._id,
        branchId: branch._id,
        name: 'Branch Manager',
        phone: overrides.phone ?? uniqPhone(),
        email: overrides.email ?? `${uniq('mgr')}@example.test`,
        pinHash: await hash(overrides.pin ?? PIN),
        status: overrides.status ?? 'active',
        inviteStatus: overrides.inviteStatus ?? 'accepted',
    })
    if (overrides.assign !== false) {
        await Branch.updateOne({ _id: branch._id }, { managerType: 'assigned', managerId: manager._id })
    }
    return { manager, token: managerToken(manager) }
}

export async function createStaff(admin, branch, overrides = {}) {
    const role = overrides.role ?? 'waiter'
    const staff = await BranchStaff.create({
        adminId: admin._id,
        branchId: branch._id,
        name: overrides.name ?? `Staff ${role}`,
        phone: overrides.phone ?? uniqPhone(),
        ...(overrides.email !== undefined ? { email: overrides.email } : {}),
        role,
        permissions: overrides.permissions ?? ROLE_DEFAULT_PERMISSIONS[role] ?? [],
        pinHash: await hash(overrides.pin ?? PIN),
        status: overrides.status ?? 'active',
        inviteStatus: 'accepted',
    })
    return { staff, token: staffToken(staff) }
}

export async function createCategory(admin, overrides = {}) {
    const name = overrides.name ?? uniq('Category ')
    return MenuCategory.create({
        adminId: admin._id,
        name,
        slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        ...overrides,
    })
}

export async function createMenuItem(admin, overrides = {}) {
    return MenuItem.create({
        adminId: admin._id,
        name: uniq('Dish '),
        price: 100,
        ...overrides,
    })
}

export async function createTable(admin, branch, overrides = {}) {
    return Table.create({
        adminId: admin._id,
        branchId: branch._id,
        tableNumber: overrides.tableNumber ?? uniq('T').toUpperCase().slice(0, 20),
        qrToken: overrides.qrToken ?? crypto.randomBytes(16).toString('hex'),
        ...overrides,
    })
}

export async function createCoupon(admin, overrides = {}) {
    return Coupon.create({
        adminId: admin._id,
        code: overrides.code ?? uniq('SAVE').toUpperCase(),
        discountType: 'percentage',
        discountValue: 10,
        ...overrides,
    })
}

export async function createInventoryItem(admin, branch, overrides = {}) {
    return InventoryItem.create({
        adminId: admin._id,
        branchId: branch._id,
        name: uniq('Ingredient '),
        unit: 'kg',
        currentStock: 10,
        ...overrides,
    })
}

export async function createOrder(admin, branch, table, overrides = {}) {
    const items = overrides.items ?? [
        { menuItemId: overrides.menuItemId ?? new mongoose.Types.ObjectId(), name: 'Dish', unitPrice: 100, quantity: 2, lineTotal: 200 },
    ]
    const subtotal = items.reduce((s, i) => s + i.lineTotal, 0)
    return Order.create({
        adminId: admin._id,
        branchId: branch._id,
        tableId: table._id,
        orderNumber: overrides.orderNumber ?? uniq('ORD-').toUpperCase(),
        sessionId: overrides.sessionId ?? uniq('sess-'),
        orderType: table.orderType,
        tableNumber: table.tableNumber,
        items,
        subtotal,
        totalAmount: subtotal,
        ...overrides,
        items,
    })
}

/**
 * Two complete, independent restaurants for tenant-isolation tests.
 * Each has: owner, main + second branch, manager (main), staff (main), table, category, item, coupon, inventory item.
 */
export async function createTenantPair() {
    const build = async (label) => {
        const r = await createRestaurant({ restaurantName: `Resto ${label}` })
        const branch2 = await createBranch(r.admin, { name: `${label} Second` })
        const mgr = await createManager(r.admin, r.branch)
        const waiter = await createStaff(r.admin, r.branch, { role: 'waiter' })
        const table = await createTable(r.admin, r.branch)
        const category = await createCategory(r.admin)
        const item = await createMenuItem(r.admin, { categoryId: category._id, category: category.name })
        const coupon = await createCoupon(r.admin)
        const inventory = await createInventoryItem(r.admin, r.branch)
        return { ...r, branch2, manager: mgr.manager, managerToken: mgr.token, staff: waiter.staff, staffToken: waiter.token, table, category, item, coupon, inventory }
    }
    return { A: await build('A'), B: await build('B') }
}
