// Tenant isolation sweep (TEST_PLAN checks T1/T2): restaurant A's owner, manager and staff aim every
// id-taking route at restaurant B's records. Nothing may succeed, and B's data must be unchanged afterwards.
import { beforeEach, describe, expect, it } from 'vitest'
import Branch from '../../src/models/admin/branch.model.js'
import BranchManager from '../../src/models/admin/branchManager.model.js'
import BranchStaff from '../../src/models/admin/branchStaff.model.js'
import Coupon from '../../src/models/admin/coupon.model.js'
import InventoryItem from '../../src/models/admin/inventoryItem.model.js'
import MenuCategory from '../../src/models/admin/menuCategory.model.js'
import MenuItem from '../../src/models/admin/menuItem.model.js'
import Order from '../../src/models/admin/order.model.js'
import Table from '../../src/models/admin/table.model.js'
import { asUser } from '../helpers/api.js'
import { createOrder, createTenantPair } from '../helpers/factories.js'

/** Every write route that takes an id, aimed at B's records. */
const WRITES = (B) => [
    ['patch', `/admin/menu/categories/${B.category._id}`, { name: 'pwned' }],
    ['delete', `/admin/menu/categories/${B.category._id}`],
    ['patch', `/admin/menu/items/${B.item._id}`, { name: 'pwned', price: 1 }],
    ['delete', `/admin/menu/items/${B.item._id}`],
    ['post', '/admin/menu/items/bulk-delete', { ids: [String(B.item._id)] }],
    ['post', '/admin/menu/items', { name: 'Planted', price: 1, branchId: String(B.branch._id) }],
    ['patch', `/admin/tables/${B.table._id}`, { tableNumber: 'pwned' }],
    ['delete', `/admin/tables/${B.table._id}`],
    ['post', '/admin/tables/bulk-delete', { ids: [String(B.table._id)] }],
    ['post', '/admin/tables', { tableNumber: 'Planted', branchId: String(B.branch._id) }],
    ['patch', `/admin/tables/branches/${B.branch._id}/geofence`, { enabled: false }],
    ['patch', `/admin/tables/branches/${B.branch._id}/theme`, { primaryColor: '#000000' }],
    ['patch', `/admin/tables/branches/${B.branch._id}/splash`, { heading: 'pwned' }],
    ['patch', `/admin/tables/branches/${B.branch._id}/qr-design`, { title: 'pwned' }],
    ['patch', `/admin/staff/branches/${B.branch._id}`, { name: 'pwned' }],
    ['delete', `/admin/staff/branches/${B.branch2._id}`],
    ['patch', `/admin/staff/branches/${B.branch._id}/manager`, { managerType: 'owner' }],
    ['patch', `/admin/staff/${B.staff._id}`, { name: 'pwned', status: 'inactive' }],
    ['delete', `/admin/staff/${B.staff._id}`],
    ['post', '/admin/staff/bulk-delete', { ids: [String(B.staff._id)] }],
    ['post', '/admin/staff', { name: 'Planted', role: 'waiter', phone: '9123456789', branchId: String(B.branch._id) }],
    ['patch', `/admin/coupons/${B.coupon._id}`, { discountValue: 99 }],
    ['delete', `/admin/coupons/${B.coupon._id}`],
    ['patch', `/admin/inventory/${B.inventory._id}`, { name: 'pwned' }],
    ['post', `/admin/inventory/${B.inventory._id}/adjust`, { type: 'wastage', quantity: 5 }],
    ['put', `/admin/inventory/${B.inventory._id}/links`, { links: [] }],
    ['delete', `/admin/inventory/${B.inventory._id}`],
    ['patch', `/admin/orders/${B.order._id}/status`, { status: 'cancelled' }],
    ['patch', `/admin/orders/${B.order._id}/verify-payment`, { action: 'confirm' }],
    ['patch', `/admin/orders/${B.order._id}/discount`, { discountValue: 50 }],
    ['post', '/admin/orders/manual', { tableId: String(B.table._id), items: [{ menuItemId: String(B.item._id) }] }],
]

/** Read routes that take B's branch id: they must fail or show nothing of B. */
const READS = (B) => [
    `/admin/orders?branchId=${B.branch._id}`,
    `/admin/orders/pos-context?branchId=${B.branch._id}`,
    `/admin/menu/items?branchId=${B.branch._id}`,
    `/admin/menu/categories?branchId=${B.branch._id}`,
    `/admin/tables?branchId=${B.branch._id}`,
    `/admin/staff?branchId=${B.branch._id}`,
    `/admin/inventory?branchId=${B.branch._id}`,
    `/admin/inventory/transactions?branchId=${B.branch._id}`,
    `/admin/inventory/expenses?branchId=${B.branch._id}`,
    `/admin/coupons?branchId=${B.branch._id}`,
    `/admin/dashboard?branchId=${B.branch._id}`,
    `/admin/reports?branchId=${B.branch._id}`,
    `/admin/inventory/${B.inventory._id}/links`,
]

async function snapshotB(B) {
    const [branches, managers, staff, tables, cats, items, coupons, stock, orders] = await Promise.all([
        Branch.find({ adminId: B.admin._id }).sort({ _id: 1 }).lean(),
        BranchManager.find({ adminId: B.admin._id }).sort({ _id: 1 }).lean(),
        BranchStaff.find({ adminId: B.admin._id }).sort({ _id: 1 }).lean(),
        Table.find({ adminId: B.admin._id }).sort({ _id: 1 }).lean(),
        MenuCategory.find({ adminId: B.admin._id }).sort({ _id: 1 }).lean(),
        MenuItem.find({ adminId: B.admin._id }).sort({ _id: 1 }).lean(),
        Coupon.find({ adminId: B.admin._id }).sort({ _id: 1 }).lean(),
        InventoryItem.find({ adminId: B.admin._id }).sort({ _id: 1 }).lean(),
        Order.find({ adminId: B.admin._id }).sort({ _id: 1 }).lean(),
    ])
    // updatedAt may not move either, so compare everything
    return JSON.stringify({ branches, managers, staff, tables, cats, items, coupons, stock, orders })
}

let A
let B
beforeEach(async () => {
    ;({ A, B } = await createTenantPair())
    B.order = await createOrder(B.admin, B.branch, B.table, { customerName: 'B-only customer' })
})

// Managers are pinned to their own branch: branch-scoped routes ignore the branch in the URL/body and
// act on the manager's branch instead. Those may return 2xx, but must change A's branch, never B's.
const MANAGER_OWN_BRANCH = ['POST /admin/menu/items', 'PATCH /admin/tables/branches/:b/theme', 'PATCH /admin/tables/branches/:b/splash']
const routeKey = (method, url) => `${method.toUpperCase()} ${url.replace(String(B.branch._id), ':b')}`

describe.each([
    ['owner', () => A.token, []],
    ['manager', () => A.managerToken, MANAGER_OWN_BRANCH],
    ['staff', () => A.staffToken, []],
])('tenant A %s → tenant B records', (_label, tokenOf, allowedOwnBranch) => {
    it('every write is refused and B is unchanged', async () => {
        const before = await snapshotB(B)
        const results = []
        for (const [method, url, body] of WRITES(B)) {
            const res = await asUser(tokenOf())[method](url).send(body ?? {})
            results.push([routeKey(method, url), res.status])
        }
        const succeeded = results.filter(([key, status]) => status < 400 && !allowedOwnBranch.includes(key))
        expect(succeeded, `writes that returned 2xx: ${JSON.stringify(succeeded)}`).toEqual([])
        expect(await snapshotB(B)).toBe(before)
        // nothing was planted under B
        expect(await MenuItem.exists({ adminId: B.admin._id, name: 'Planted' })).toBeNull()
        expect(await Table.exists({ adminId: B.admin._id, tableNumber: 'Planted' })).toBeNull()
        expect(await BranchStaff.exists({ adminId: B.admin._id, name: 'Planted' })).toBeNull()
    })

    it('reads aimed at B never return B\'s data', async () => {
        const markers = [B.item.name, B.category.name, B.table.qrToken, String(B.staff._id), String(B.item._id), String(B.table._id), B.coupon.code, B.inventory.name, 'B-only customer', B.order.orderNumber]
        for (const url of READS(B)) {
            const res = await asUser(tokenOf()).get(url)
            const text = JSON.stringify(res.body)
            for (const m of markers) expect(text, `${url} leaked "${m}" (status ${res.status})`).not.toContain(m)
        }
    })
})

describe('cross-branch inside one tenant', () => {
    it('A\'s manager of branch 1 cannot change branch 2 records', async () => {
        const t2 = await Table.create({ adminId: A.admin._id, branchId: A.branch2._id, tableNumber: 'B2-1', qrToken: 'qr-b2-1' })
        const r1 = await asUser(A.managerToken).patch(`/admin/tables/${t2._id}`).send({ tableNumber: 'moved' })
        const r2 = await asUser(A.managerToken).delete(`/admin/tables/${t2._id}`)
        const r3 = await asUser(A.managerToken).patch(`/admin/staff/branches/${A.branch2._id}`).send({ name: 'renamed' })
        expect([r1.status, r2.status, r3.status].every((s) => s >= 400)).toBe(true)
        expect((await Table.findById(t2._id)).tableNumber).toBe('B2-1')
        expect((await Branch.findById(A.branch2._id)).name).not.toBe('renamed')
    })
})
