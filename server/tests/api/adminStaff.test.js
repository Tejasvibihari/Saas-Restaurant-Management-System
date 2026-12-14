import mongoose from 'mongoose'
import { describe, expect, it } from 'vitest'
import Admin from '../../src/models/admin/admin.model.js'
import Branch from '../../src/models/admin/branch.model.js'
import BranchManager from '../../src/models/admin/branchManager.model.js'
import BranchStaff from '../../src/models/admin/branchStaff.model.js'
import MenuItem from '../../src/models/admin/menuItem.model.js'
import Table from '../../src/models/admin/table.model.js'
import { anon, asUser } from '../helpers/api.js'
import {
    createBranch,
    createManager,
    createMenuItem,
    createRestaurant,
    createStaff,
    createTable,
    PIN,
} from '../helpers/factories.js'

const ST = '/admin/staff'
const newManager = (phone = '9811100001', over = {}) => ({ name: 'Mgr', phone, email: `${phone}@example.test`, pin: '135790', ...over })
const fakeId = () => String(new mongoose.Types.ObjectId())
const staffLogin = async (phone, pin) => (await anon.post('/admin/auth/staff-login').send({ phone, pin })).status

async function withLimit(admin, key, limit) {
    await Admin.updateOne(
        { _id: admin._id },
        { $push: { 'subscription.features': { featureId: new mongoose.Types.ObjectId(), key, valueType: 'limit', enabled: true, limit } } },
    )
}

describe('POST /admin/staff/branches (owner only)', () => {
    it('201 creates a branch with an assigned manager who can log in with the PIN', async () => {
        const { token } = await createRestaurant()
        const res = await asUser(token).post(`${ST}/branches`).send({ name: 'Downtown', contactNumber: '9000011111', address: '12 MG Road', manager: newManager() })
        expect(res.status).toBe(201)
        expect(res.body.branch.name).toBe('Downtown')
        expect(res.body.branch.isMainBranch).toBe(false)
        const login = await anon.post('/admin/auth/staff-login').send({ phone: '9811100001', pin: '135790' })
        expect(login.status).toBe(200)
        expect(login.body.user.userType).toBe('branch_manager')
    })

    it('copies the main branch menu into the new branch', async () => {
        const { token, admin } = await createRestaurant()
        await createMenuItem(admin, { name: 'Main dish' })
        const res = await asUser(token).post(`${ST}/branches`).send({
            name: 'With menu',
            contactNumber: '9000011112',
            manager: newManager('9811100002'),
            copyMenuFromMainBranch: true,
        })
        expect(res.status).toBe(201)
        expect(await MenuItem.countDocuments({ adminId: admin._id, branchId: res.body.branch._id })).toBeGreaterThanOrEqual(1)
    })

    // BUG-006 (FIXED): tables need a geo-fence, which a new branch cannot have yet. The Add Branch form no
    // longer offers "Create tables now"; the server refuses it up front, creating nothing.
    it('BUG-006: asking for tables while creating a branch is refused up front; nothing is created', async () => {
        const { token, admin } = await createRestaurant()
        const res = await asUser(token).post(`${ST}/branches`).send({
            name: 'With tables',
            contactNumber: '9000011113',
            manager: newManager('9811100009'),
            tables: { enabled: true, count: 3, prefix: 'T', startNumber: 1, createTakeaway: true },
        })
        expect(res.status).toBe(400)
        expect(res.body.message).toMatch(/geo-fence/)
        expect(await Branch.exists({ adminId: admin._id, name: 'With tables' })).toBeFalsy()
        expect(await BranchManager.exists({ phone: '9811100009' })).toBeFalsy()
        expect(await Table.countDocuments({ adminId: admin._id })).toBe(0)
    })

    it('BUG-006: the same branch is created without tables, then tables work once the geo-fence is set', async () => {
        const { token, admin } = await createRestaurant()
        const res = await asUser(token).post(`${ST}/branches`).send({
            name: 'Later tables',
            contactNumber: '9000011114',
            manager: newManager('9811100019'),
            tables: { enabled: false },
        })
        expect(res.status).toBe(201)
        const branchId = res.body.branch._id
        await Branch.updateOne({ _id: branchId }, { geofence: { latitude: 28.61, longitude: 77.21, radiusMeters: 100 } })
        const tables = await asUser(token).post('/admin/tables/bulk-create').send({ branchId, prefix: 'T', startNumber: 1, count: 2 })
        expect(tables.status).toBe(201)
        expect(await Table.countDocuments({ adminId: admin._id, branchId })).toBe(2)
    })

    // BUG-004 (FIXED): no shared default PIN. A manager created without a PIN gets a random one,
    // returned once in the create response and never again.
    it('BUG-004: a manager created without a PIN gets a random PIN, returned once', async () => {
        const { token } = await createRestaurant()
        const res = await asUser(token).post(`${ST}/branches`).send({ name: 'NoPin', contactNumber: '9', manager: { name: 'M', phone: '9811100015' } })
        expect(res.status).toBe(201)
        expect(res.body.generatedPin).toMatch(/^\d{6}$/)
        expect(await staffLogin('9811100015', res.body.generatedPin)).toBe(200)
        expect(await staffLogin('9811100015', '801109')).toBe(401)
        expect(JSON.stringify((await asUser(token).get(`${ST}/branches`)).body)).not.toMatch(/generatedPin|pinHash/)
    })

    it('a manager created with a chosen PIN: no PIN in the response', async () => {
        const { token } = await createRestaurant()
        const res = await asUser(token).post(`${ST}/branches`).send({ name: 'Chosen', contactNumber: '9', manager: newManager('9811100016') })
        expect(res.status).toBe(201)
        expect(res.body.generatedPin).toBeUndefined()
        expect(await staffLogin('9811100016', '135790')).toBe(200)
    })

    it('400 when the owner already manages a branch and asks to manage another', async () => {
        const { token } = await createRestaurant()
        const res = await asUser(token).post(`${ST}/branches`).send({ name: 'B2', contactNumber: '9000000001', managerType: 'owner' })
        expect(res.status).toBe(400)
    })

    it.each([
        [{ contactNumber: '9000000001', manager: newManager() }, /name is required/],
        [{ name: 'n'.repeat(121), contactNumber: '9', manager: newManager() }, /name is required/],
        [{ name: 'X', manager: newManager() }, /contact number/],
        [{ name: 'X', contactNumber: '9', manager: { phone: '9811100003' } }, /manager name/],
        [{ name: 'X', contactNumber: '9', manager: { name: 'M', email: 'm@example.test' } }, /Mobile number is required/],
        [{ name: 'X', contactNumber: '9', manager: { name: 'M', phone: 'abc' } }, /valid mobile/],
        [{ name: 'X', contactNumber: '9', manager: { name: 'M', phone: '9811100004', email: 'bad' } }, /valid email/],
        [{ name: 'X', contactNumber: '9', manager: { name: 'M', phone: '9811100005', pin: '12' } }, /6 digits/],
    ])('400 for invalid input %#', async (body, msg) => {
        const { token } = await createRestaurant()
        const res = await asUser(token).post(`${ST}/branches`).send(body)
        expect(res.status).toBe(400)
        expect(res.body.message).toMatch(msg)
    })

    it('a failed manager PIN leaves no orphan branch behind', async () => {
        const { token, admin } = await createRestaurant()
        await asUser(token).post(`${ST}/branches`).send({ name: 'Orphan', contactNumber: '9', manager: newManager('9811100006', { pin: 'abcdef' }) })
        expect(await Branch.countDocuments({ adminId: admin._id })).toBe(1)
    })

    it('409 when the manager already manages another branch (any restaurant)', async () => {
        const A = await createRestaurant()
        const B = await createRestaurant()
        await createManager(A.admin, A.branch, { phone: '9811100007' })
        const res = await asUser(B.token).post(`${ST}/branches`).send({ name: 'X', contactNumber: '9', manager: newManager('9811100007') })
        expect(res.status).toBe(409)
    })

    it('403 when the plan branch limit is reached', async () => {
        const { token, admin } = await createRestaurant()
        await withLimit(admin, 'max_branches', 1)
        const res = await asUser(token).post(`${ST}/branches`).send({ name: 'X', contactNumber: '9', manager: newManager('9811100008') })
        expect(res.status).toBe(403)
        expect(res.body.message).toMatch(/up to 1 branch/)
    })

    it('403 for a manager, 401 anonymous', async () => {
        const { admin, branch } = await createRestaurant()
        const { token } = await createManager(admin, branch)
        expect((await asUser(token).post(`${ST}/branches`).send({})).status).toBe(403)
        expect((await anon.post(`${ST}/branches`).send({})).status).toBe(401)
    })
})

describe('GET /admin/staff/branches', () => {
    it('owner sees all branches with staff counts; manager sees only their branch', async () => {
        const { token, admin, branch } = await createRestaurant()
        const b2 = await createBranch(admin)
        const { token: mTok } = await createManager(admin, b2)
        await createStaff(admin, branch)
        await createStaff(admin, branch)
        const owner = await asUser(token).get(`${ST}/branches`)
        expect(owner.status).toBe(200)
        expect(owner.body.branches).toHaveLength(2)
        expect(owner.body.metadata).toBeTruthy()
        const main = owner.body.branches.find((b) => String(b._id) === String(branch._id))
        expect(JSON.stringify(main)).toMatch(/2/)
        const mgr = await asUser(mTok).get(`${ST}/branches`)
        expect(mgr.body.branches.map((b) => String(b._id))).toEqual([String(b2._id)])
    })

    it('staff needs staff.view or staff.manage', async () => {
        const { admin, branch } = await createRestaurant()
        const { token: waiter } = await createStaff(admin, branch, { role: 'waiter' })
        const { token: viewer } = await createStaff(admin, branch, { role: 'other', permissions: ['staff.view'] })
        expect((await asUser(waiter).get(`${ST}/branches`)).status).toBe(403)
        expect((await asUser(viewer).get(`${ST}/branches`)).status).toBe(200)
    })

    it('never lists another restaurant\'s branches', async () => {
        const A = await createRestaurant()
        const B = await createRestaurant()
        const res = await asUser(A.token).get(`${ST}/branches`)
        expect(res.body.branches.map((b) => String(b._id))).not.toContain(String(B.branch._id))
    })
})

describe('PATCH /admin/staff/branches/:branchId (details)', () => {
    it('owner updates name, contact and address', async () => {
        const { token, branch } = await createRestaurant()
        const res = await asUser(token).patch(`${ST}/branches/${branch._id}`).send({ name: 'Renamed', contactNumber: '9123456789' })
        expect(res.status).toBe(200)
        expect((await Branch.findById(branch._id)).name).toBe('Renamed')
    })

    it('400 for empty name/contact; 400 bad id; 404 unknown; 404 other tenant', async () => {
        const A = await createRestaurant()
        const B = await createRestaurant()
        expect((await asUser(A.token).patch(`${ST}/branches/${A.branch._id}`).send({ name: ' ' })).status).toBe(400)
        expect((await asUser(A.token).patch(`${ST}/branches/${A.branch._id}`).send({ contactNumber: '' })).status).toBe(400)
        expect((await asUser(A.token).patch(`${ST}/branches/bad`).send({})).status).toBe(400)
        expect((await asUser(A.token).patch(`${ST}/branches/${fakeId()}`).send({})).status).toBe(404)
        expect((await asUser(A.token).patch(`${ST}/branches/${B.branch._id}`).send({ name: 'Pwned' })).status).toBe(404)
        expect((await Branch.findById(B.branch._id)).name).not.toBe('Pwned')
    })

    it('a manager can update only their own branch', async () => {
        const { admin, branch } = await createRestaurant()
        const b2 = await createBranch(admin)
        const { token } = await createManager(admin, b2)
        expect((await asUser(token).patch(`${ST}/branches/${b2._id}`).send({ name: 'Mine' })).status).toBe(200)
        expect((await asUser(token).patch(`${ST}/branches/${branch._id}`).send({ name: 'Not mine' })).status).toBe(403)
    })

    it('staff cannot update branch details', async () => {
        const { admin, branch } = await createRestaurant()
        const { token } = await createStaff(admin, branch, { permissions: ['*'] })
        expect((await asUser(token).patch(`${ST}/branches/${branch._id}`).send({ name: 'x' })).status).toBe(403)
    })
})

describe('PATCH /admin/staff/branches/:branchId/manager (owner only)', () => {
    it('assigns a new manager, then switches back to owner (manager invite revoked)', async () => {
        const { token, admin } = await createRestaurant()
        const b2 = await createBranch(admin, { managerType: 'assigned' })
        const assign = await asUser(token).patch(`${ST}/branches/${b2._id}/manager`).send({ manager: newManager('9811100010') })
        expect(assign.status).toBe(200)
        expect(await BranchManager.countDocuments({ branchId: b2._id, inviteStatus: 'accepted' })).toBe(1)

        // re-assign updates the same record
        const again = await asUser(token).patch(`${ST}/branches/${b2._id}/manager`).send({ manager: newManager('9811100011') })
        expect(again.status).toBe(200)
        expect(await BranchManager.countDocuments({ branchId: b2._id })).toBe(1)

        // main branch is owner-managed, so making the owner manager of b2 is refused
        expect((await asUser(token).patch(`${ST}/branches/${b2._id}/manager`).send({ managerType: 'owner' })).status).toBe(400)
    })

    it('switching to owner revokes the manager, who can no longer log in', async () => {
        const { token, admin, branch } = await createRestaurant({ branch: { managerType: 'assigned' } })
        await createManager(admin, branch, { phone: '9811100012' })
        const res = await asUser(token).patch(`${ST}/branches/${branch._id}/manager`).send({ managerType: 'owner' })
        expect(res.status).toBe(200)
        expect((await BranchManager.findOne({ branchId: branch._id })).inviteStatus).toBe('revoked')
        expect((await anon.post('/admin/auth/staff-login').send({ phone: '9811100012', pin: PIN })).status).toBe(401)
    })

    it('400 bad id, 404 unknown/other tenant, 400 missing manager name', async () => {
        const A = await createRestaurant()
        const B = await createRestaurant()
        expect((await asUser(A.token).patch(`${ST}/branches/x/manager`).send({})).status).toBe(400)
        expect((await asUser(A.token).patch(`${ST}/branches/${B.branch._id}/manager`).send({ manager: newManager('9811100013') })).status).toBe(404)
        expect((await asUser(A.token).patch(`${ST}/branches/${A.branch._id}/manager`).send({ manager: { phone: '9811100014' } })).status).toBe(400)
    })
})

describe('DELETE /admin/staff/branches/:branchId (owner only)', () => {
    it('deletes a secondary branch and its staff, managers, tables and menu', async () => {
        const { token, admin } = await createRestaurant()
        const b2 = await createBranch(admin)
        await createStaff(admin, b2)
        await createManager(admin, b2)
        await createTable(admin, b2)
        await createMenuItem(admin, { branchId: b2._id })
        const res = await asUser(token).delete(`${ST}/branches/${b2._id}`)
        expect(res.status).toBe(200)
        for (const M of [Branch, BranchStaff, BranchManager, Table, MenuItem]) {
            expect(await M.countDocuments({ ...(M === Branch ? { _id: b2._id } : { branchId: b2._id }) })).toBe(0)
        }
    })

    it('400 for the main branch; 404 for another tenant\'s branch (which survives)', async () => {
        const A = await createRestaurant()
        const B = await createRestaurant()
        const b2 = await createBranch(B.admin)
        expect((await asUser(A.token).delete(`${ST}/branches/${A.branch._id}`)).status).toBe(400)
        expect((await asUser(A.token).delete(`${ST}/branches/${b2._id}`)).status).toBe(404)
        expect(await Branch.exists({ _id: b2._id })).toBeTruthy()
    })
})

describe('branch staff CRUD', () => {
    it('owner creates staff with role defaults; staff can log in with the PIN', async () => {
        const { token, branch } = await createRestaurant()
        const res = await asUser(token).post(`${ST}/branches/${branch._id}/staff`).send({ name: 'Ravi', phone: '9822200001', role: 'kitchen', pin: '246802' })
        expect(res.status).toBe(201)
        expect(res.body.staff.permissions).toEqual(expect.arrayContaining(['kitchen.kds', 'orders.view']))
        expect(JSON.stringify(res.body)).not.toMatch(/pinHash/)
        expect((await anon.post('/admin/auth/staff-login').send({ phone: '9822200001', pin: '246802' })).status).toBe(200)
    })

    it('custom permissions are filtered to known keys; unknown role falls back to waiter', async () => {
        const { token, branch } = await createRestaurant()
        const res = await asUser(token).post(`${ST}/branches/${branch._id}/staff`).send({ name: 'X', phone: '9822200002', role: 'astronaut', permissions: ['orders.view', 'root.everything', '*'] })
        expect(res.status).toBe(201)
        expect(res.body.staff.role).toBe('waiter')
        expect(res.body.staff.permissions).toEqual(['orders.view'])
    })

    it('409 for a duplicate phone; 400 missing name/phone; 404 other tenant branch', async () => {
        const A = await createRestaurant()
        const B = await createRestaurant()
        await asUser(A.token).post(`${ST}/branches/${A.branch._id}/staff`).send({ name: 'X', phone: '9822200003' })
        expect((await asUser(A.token).post(`${ST}/branches/${A.branch._id}/staff`).send({ name: 'Y', phone: '9822200003' })).status).toBe(409)
        expect((await asUser(A.token).post(`${ST}/branches/${A.branch._id}/staff`).send({ phone: '9822200004' })).status).toBe(400)
        expect((await asUser(A.token).post(`${ST}/branches/${A.branch._id}/staff`).send({ name: 'Z' })).status).toBe(400)
        expect((await asUser(A.token).post(`${ST}/branches/${B.branch._id}/staff`).send({ name: 'Z', phone: '9822200005' })).status).toBe(404)
        expect(await BranchStaff.countDocuments({ adminId: A.admin._id, branchId: B.branch._id })).toBe(0)
    })

    it('403 when the plan staff limit is reached', async () => {
        const { token, admin, branch } = await createRestaurant()
        await withLimit(admin, 'max_staff', 1)
        await createStaff(admin, branch)
        const res = await asUser(token).post(`${ST}/branches/${branch._id}/staff`).send({ name: 'Over', phone: '9822200006' })
        expect(res.status).toBe(403)
    })

    it('manager can manage staff only in their own branch', async () => {
        const { admin, branch } = await createRestaurant()
        const b2 = await createBranch(admin)
        const { token } = await createManager(admin, b2)
        expect((await asUser(token).post(`${ST}/branches/${b2._id}/staff`).send({ name: 'Ok', phone: '9822200007' })).status).toBe(201)
        expect((await asUser(token).post(`${ST}/branches/${branch._id}/staff`).send({ name: 'No', phone: '9822200008' })).status).toBe(403)
        expect((await asUser(token).get(`${ST}/branches/${branch._id}/staff`)).status).toBe(403)
        const { staff: other } = await createStaff(admin, branch)
        expect((await asUser(token).patch(`${ST}/${other._id}`).send({ name: 'Hijack' })).status).toBe(404)
        expect((await asUser(token).delete(`${ST}/${other._id}`)).status).toBe(404)
        expect((await asUser(token).post(`${ST}/bulk-delete`).send({ staffIds: [String(other._id)] })).body.deletedCount).toBe(0)
        expect(await BranchStaff.exists({ _id: other._id })).toBeTruthy()
    })

    it('GET staff list with role filter; 400 for an invalid role filter', async () => {
        const { token, admin, branch } = await createRestaurant()
        await createStaff(admin, branch, { role: 'kitchen' })
        await createStaff(admin, branch, { role: 'waiter' })
        const all = await asUser(token).get(`${ST}/branches/${branch._id}/staff`)
        expect(all.body.staff).toHaveLength(2)
        const kitchen = await asUser(token).get(`${ST}/branches/${branch._id}/staff?role=kitchen`)
        expect(kitchen.body.staff).toHaveLength(1)
        expect((await asUser(token).get(`${ST}/branches/${branch._id}/staff?role=pilot`)).status).toBe(400)
        expect((await asUser(token).get(`${ST}/branches/${fakeId()}/staff`)).status).toBe(404)
    })

    it('PATCH staff: role, permissions, status, PIN; validation errors', async () => {
        const { token, admin, branch } = await createRestaurant()
        const { staff, token: sTok } = await createStaff(admin, branch, { phone: '9822200009' })
        const res = await asUser(token).patch(`${ST}/${staff._id}`).send({ name: 'Renamed', role: 'cashier', permissions: ['billing.collect'], employmentType: 'part_time', pin: '999000' })
        expect(res.status).toBe(200)
        expect(res.body.staff).toMatchObject({ name: 'Renamed', role: 'cashier', permissions: ['billing.collect'], employmentType: 'part_time' })
        expect((await anon.post('/admin/auth/staff-login').send({ phone: '9822200009', pin: '999000' })).status).toBe(200)

        for (const body of [{ name: '' }, { role: 'pilot' }, { employmentType: 'x' }, { status: 'x' }, { pin: '1' }]) {
            expect((await asUser(token).patch(`${ST}/${staff._id}`).send(body)).status).toBe(400)
        }

        // Suspending a staff member kills their existing session.
        await asUser(token).patch(`${ST}/${staff._id}`).send({ status: 'suspended' })
        expect((await asUser(sTok).get('/admin/auth/me')).status).toBe(401)
    })

    it('DELETE and bulk-delete; cross-tenant ids are ignored', async () => {
        const A = await createRestaurant()
        const B = await createRestaurant()
        const { staff: a1 } = await createStaff(A.admin, A.branch)
        const { staff: a2 } = await createStaff(A.admin, A.branch)
        const { staff: b1 } = await createStaff(B.admin, B.branch)
        expect((await asUser(A.token).delete(`${ST}/${a1._id}`)).status).toBe(200)
        expect((await asUser(A.token).delete(`${ST}/${a1._id}`)).status).toBe(404)
        expect((await asUser(A.token).delete(`${ST}/${b1._id}`)).status).toBe(404)
        const bulk = await asUser(A.token).post(`${ST}/bulk-delete`).send({ staffIds: [String(a2._id), String(b1._id)] })
        expect(bulk.body.deletedCount).toBe(1)
        expect(await BranchStaff.exists({ _id: b1._id })).toBeTruthy()
        expect((await asUser(A.token).post(`${ST}/bulk-delete`).send({ staffIds: [] })).status).toBe(400)
        expect((await asUser(A.token).post(`${ST}/bulk-delete`).send({ staffIds: ['nope'] })).status).toBe(400)
        expect((await asUser(A.token).patch(`${ST}/nope`).send({})).status).toBe(400)
    })

    it('staff without staff.manage cannot create, edit or delete staff', async () => {
        const { admin, branch } = await createRestaurant()
        const { token, staff } = await createStaff(admin, branch, { role: 'other', permissions: ['staff.view'] })
        expect((await asUser(token).post(`${ST}/branches/${branch._id}/staff`).send({ name: 'x', phone: '9822200010' })).status).toBe(403)
        expect((await asUser(token).patch(`${ST}/${staff._id}`).send({ permissions: ['*'] })).status).toBe(403)
        expect((await asUser(token).delete(`${ST}/${staff._id}`)).status).toBe(403)
    })

    // BUG-004 (FIXED): no shared default PIN. Staff created without one get their own random PIN,
    // returned once in the create response.
    it('BUG-004: staff created without a PIN get their own random PIN, returned once', async () => {
        const { token, branch } = await createRestaurant()
        const a = await asUser(token).post(`${ST}/branches/${branch._id}/staff`).send({ name: 'NoPin', phone: '9822200011' })
        const b = await asUser(token).post(`${ST}/branches/${branch._id}/staff`).send({ name: 'NoPin2', phone: '9822200012' })
        expect(a.status).toBe(201)
        expect(a.body.generatedPin).toMatch(/^\d{6}$/)
        expect(b.body.generatedPin).toMatch(/^\d{6}$/)
        expect(a.body.generatedPin).not.toBe(b.body.generatedPin)
        expect(await staffLogin('9822200011', a.body.generatedPin)).toBe(200)
        expect(await staffLogin('9822200011', '801109')).toBe(401)
        expect(JSON.stringify((await asUser(token).get(`${ST}/branches/${branch._id}/staff`)).body)).not.toMatch(/generatedPin|pinHash/)
    })

    it('staff created with a chosen PIN: no PIN in the response', async () => {
        const { token, branch } = await createRestaurant()
        const res = await asUser(token).post(`${ST}/branches/${branch._id}/staff`).send({ name: 'Chosen', phone: '9822200013', pin: '864201' })
        expect(res.status).toBe(201)
        expect(res.body.generatedPin).toBeUndefined()
        expect(await staffLogin('9822200013', '864201')).toBe(200)
    })

    // BUG-005 (FIXED): numbers are compared by their last 10 digits, like login, across staff and managers.
    it('BUG-005: the same mobile number in two formats is rejected as a duplicate', async () => {
        const A = await createRestaurant()
        const B = await createRestaurant()
        await asUser(A.token).post(`${ST}/branches/${A.branch._id}/staff`).send({ name: 'A', phone: '9822200012', pin: '111111' })
        const res = await asUser(B.token).post(`${ST}/branches/${B.branch._id}/staff`).send({ name: 'B', phone: '+919822200012', pin: '222222' })
        expect(res.status).toBe(409)
    })

    it('BUG-005: other formats (0-prefix, 91, dashes, spaces) are the same number; a different number is fine', async () => {
        const { token, branch } = await createRestaurant()
        await asUser(token).post(`${ST}/branches/${branch._id}/staff`).send({ name: 'A', phone: '9822200020' })
        for (const phone of ['09822200020', '919822200020', '+91 98222-00020', '(982) 220-0020']) {
            expect((await asUser(token).post(`${ST}/branches/${branch._id}/staff`).send({ name: 'Dup', phone })).status).toBe(409)
        }
        const other = await asUser(token).post(`${ST}/branches/${branch._id}/staff`).send({ name: 'B', phone: '+91 98222-00021', pin: '123123' })
        expect(other.status).toBe(201)
        expect(other.body.staff.phone).toBe('+919822200021') // stored without spaces/dashes
        expect(await staffLogin('9822200021', '123123')).toBe(200)
    })

    it('BUG-005: a staff number cannot become a manager number, and a manager number cannot become a staff number', async () => {
        const A = await createRestaurant()
        const B = await createRestaurant()
        await asUser(A.token).post(`${ST}/branches/${A.branch._id}/staff`).send({ name: 'Staff', phone: '9822200030' })
        const asManager = await asUser(B.token).post(`${ST}/branches`).send({ name: 'X', contactNumber: '9', manager: newManager('+919822200030') })
        expect(asManager.status).toBe(409)
        expect(await Branch.exists({ adminId: B.admin._id, name: 'X' })).toBeFalsy()

        await asUser(B.token).post(`${ST}/branches`).send({ name: 'Y', contactNumber: '9', manager: newManager('9822200031') })
        expect((await asUser(A.token).post(`${ST}/branches/${A.branch._id}/staff`).send({ name: 'S', phone: '09822200031' })).status).toBe(409)
        const b2 = await createBranch(A.admin, { managerType: 'assigned' })
        expect((await asUser(A.token).patch(`${ST}/branches/${b2._id}/manager`).send({ manager: newManager('919822200031') })).status).toBe(409)
    })

    it('BUG-005: re-saving the same branch manager with a reformatted number is allowed', async () => {
        const { token, admin } = await createRestaurant()
        const b2 = await createBranch(admin, { managerType: 'assigned' })
        const url = `${ST}/branches/${b2._id}/manager`
        expect((await asUser(token).patch(url).send({ manager: newManager('9822200040') })).status).toBe(200)
        expect((await asUser(token).patch(url).send({ manager: newManager('+91 98222 00040', { email: '9822200040@example.test' }) })).status).toBe(200)
    })
})

describe('PIN reset (owner action, BUG-004 follow-up)', () => {
    it('POST /:staffId/reset-pin issues a new random PIN once; the old PIN stops working', async () => {
        const { token, admin, branch } = await createRestaurant()
        const { staff } = await createStaff(admin, branch, { phone: '9833300001' })
        const res = await asUser(token).post(`${ST}/${staff._id}/reset-pin`).send({})
        expect(res.status).toBe(200)
        expect(res.body.generatedPin).toMatch(/^\d{6}$/)
        expect(res.body.staff.id).toBe(String(staff._id))
        expect(JSON.stringify(res.body.staff)).not.toMatch(/pinHash/)
        expect(await staffLogin('9833300001', PIN)).toBe(401)
        expect(await staffLogin('9833300001', res.body.generatedPin)).toBe(200)
    })

    it('reset-pin with a chosen PIN uses it and returns no PIN; a bad PIN is 400', async () => {
        const { token, admin, branch } = await createRestaurant()
        const { staff } = await createStaff(admin, branch, { phone: '9833300002' })
        const res = await asUser(token).post(`${ST}/${staff._id}/reset-pin`).send({ pin: '246802' })
        expect(res.status).toBe(200)
        expect(res.body.generatedPin).toBeUndefined()
        expect(await staffLogin('9833300002', '246802')).toBe(200)
        expect((await asUser(token).post(`${ST}/${staff._id}/reset-pin`).send({ pin: '12' })).status).toBe(400)
        expect((await asUser(token).post(`${ST}/x/reset-pin`).send({})).status).toBe(400)
    })

    it('reset-pin: other restaurant 404, other branch manager 404, no staff.manage 403, anonymous 401', async () => {
        const A = await createRestaurant()
        const B = await createRestaurant()
        const { staff } = await createStaff(A.admin, A.branch, { phone: '9833300003' })
        expect((await asUser(B.token).post(`${ST}/${staff._id}/reset-pin`).send({})).status).toBe(404)
        const otherBranch = await createBranch(A.admin, { managerType: 'assigned' })
        const { token: otherMgr } = await createManager(A.admin, otherBranch)
        expect((await asUser(otherMgr).post(`${ST}/${staff._id}/reset-pin`).send({})).status).toBe(404)
        const { token: waiter } = await createStaff(A.admin, A.branch, { role: 'waiter' })
        expect((await asUser(waiter).post(`${ST}/${staff._id}/reset-pin`).send({})).status).toBe(403)
        expect((await anon.post(`${ST}/${staff._id}/reset-pin`).send({})).status).toBe(401)
        expect(await staffLogin('9833300003', PIN)).toBe(200) // unchanged by the refused calls
    })

    it('the branch manager can reset PINs of staff in their own branch', async () => {
        const { admin, branch } = await createRestaurant({ branch: { managerType: 'assigned' } })
        const { token: mgr } = await createManager(admin, branch)
        const { staff } = await createStaff(admin, branch, { phone: '9833300004' })
        const res = await asUser(mgr).post(`${ST}/${staff._id}/reset-pin`).send({})
        expect(res.status).toBe(200)
        expect(await staffLogin('9833300004', res.body.generatedPin)).toBe(200)
    })

    it('POST /branches/:id/manager/reset-pin issues the manager a new PIN once (owner only)', async () => {
        const A = await createRestaurant({ branch: { managerType: 'assigned' } })
        const B = await createRestaurant()
        const { token: mgr } = await createManager(A.admin, A.branch, { phone: '9833300005' })
        const url = `${ST}/branches/${A.branch._id}/manager/reset-pin`
        expect((await asUser(mgr).post(url).send({})).status).toBe(403)
        expect((await asUser(B.token).post(url).send({})).status).toBe(404)
        expect(await staffLogin('9833300005', PIN)).toBe(200)

        const res = await asUser(A.token).post(url).send({})
        expect(res.status).toBe(200)
        expect(res.body.generatedPin).toMatch(/^\d{6}$/)
        expect(await staffLogin('9833300005', PIN)).toBe(401)
        expect(await staffLogin('9833300005', res.body.generatedPin)).toBe(200)
        // owner-managed branch has no manager to reset
        expect((await asUser(B.token).post(`${ST}/branches/${B.branch._id}/manager/reset-pin`).send({})).status).toBe(404)
    })

    it('changing the manager: same person keeps their PIN; a new person gets a new random PIN', async () => {
        const { token, admin } = await createRestaurant()
        const b2 = await createBranch(admin, { managerType: 'assigned' })
        const url = `${ST}/branches/${b2._id}/manager`
        const first = await asUser(token).patch(url).send({ manager: { name: 'Asha', phone: '9833300006' } })
        expect(first.body.generatedPin).toMatch(/^\d{6}$/)

        const rename = await asUser(token).patch(url).send({ manager: { name: 'Asha K', phone: '9833300006' } })
        expect(rename.status).toBe(200)
        expect(rename.body.generatedPin).toBeUndefined()
        expect(await staffLogin('9833300006', first.body.generatedPin)).toBe(200)

        const swap = await asUser(token).patch(url).send({ manager: { name: 'Ravi', phone: '9833300007' } })
        expect(swap.body.generatedPin).toMatch(/^\d{6}$/)
        expect(await staffLogin('9833300007', swap.body.generatedPin)).toBe(200)
        const stored = await BranchManager.findOne({ phone: '9833300007' }).select('+pinHash')
        expect(stored.pinHash).toBeTruthy()
    })
})
