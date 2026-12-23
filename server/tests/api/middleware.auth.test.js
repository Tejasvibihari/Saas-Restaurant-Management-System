import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'
import { describe, expect, it } from 'vitest'
import Admin from '../../src/models/admin/admin.model.js'
import BranchManager from '../../src/models/admin/branchManager.model.js'
import BranchStaff from '../../src/models/admin/branchStaff.model.js'
import SuperAdmin from '../../src/models/superAdmin/superAdmin.model.js'
import { anon, api, asSuper, asUser, V1 } from '../helpers/api.js'
import {
    createManager,
    createRestaurant,
    createStaff,
    createSuperAdmin,
    ownerToken,
    superToken,
} from '../helpers/factories.js'

const SECRET = () => process.env.JWT_SECRET

describe('requireSession / requireAdmin (restaurant tokens)', () => {
    it('401 with no token', async () => {
        const res = await anon.get('/admin/auth/me')
        expect(res.status).toBe(401)
        expect(res.body.message).toMatch(/Authentication required/)
    })

    it('401 with a malformed token', async () => {
        const res = await asUser('not-a-jwt').get('/admin/auth/me')
        expect(res.status).toBe(401)
    })

    it('401 with a token signed by another secret', async () => {
        const { admin } = await createRestaurant()
        const res = await asUser(ownerToken(admin, { secret: 'x'.repeat(40) })).get('/admin/auth/me')
        expect(res.status).toBe(401)
    })

    it('401 with an expired token', async () => {
        const { admin } = await createRestaurant()
        const token = jwt.sign({ role: 'admin', exp: Math.floor(Date.now() / 1000) - 60 }, SECRET(), { subject: String(admin._id) })
        const res = await asUser(token).get('/admin/auth/me')
        expect(res.status).toBe(401)
    })

    it('401 with a non-HS256 (alg: none) token', async () => {
        const { admin } = await createRestaurant()
        const token = jwt.sign({ role: 'admin' }, null, { algorithm: 'none', subject: String(admin._id), expiresIn: '1h' })
        const res = await asUser(token).get('/admin/auth/me')
        expect(res.status).toBe(401)
    })

    it('401 when the token has no exp claim', async () => {
        const { admin } = await createRestaurant()
        const token = jwt.sign({ role: 'admin' }, SECRET(), { subject: String(admin._id) })
        const res = await asUser(token).get('/admin/auth/me')
        expect(res.status).toBe(401)
    })

    it('401 when sub is not an ObjectId', async () => {
        const token = jwt.sign({ role: 'admin' }, SECRET(), { subject: 'abc', expiresIn: '1h' })
        const res = await asUser(token).get('/admin/auth/me')
        expect(res.status).toBe(401)
    })

    it('401 for a deleted owner', async () => {
        const { admin, token } = await createRestaurant()
        await Admin.deleteOne({ _id: admin._id })
        const res = await asUser(token).get('/admin/auth/me')
        expect(res.status).toBe(401)
    })

    it('401 for an unknown userType', async () => {
        const token = jwt.sign({ role: 'x', userType: 'hacker' }, SECRET(), { subject: String(new mongoose.Types.ObjectId()), expiresIn: '1h' })
        const res = await asUser(token).get('/admin/auth/me')
        expect(res.status).toBe(401)
    })

    it('a super-admin token is not accepted as an owner session', async () => {
        const { superAdmin } = await createSuperAdmin()
        const res = await asUser(superToken(superAdmin)).get('/admin/auth/me')
        expect(res.status).toBe(401)
    })

    it('403 for a suspended owner', async () => {
        const { admin, token } = await createRestaurant()
        await Admin.updateOne({ _id: admin._id }, { status: 'suspended' })
        const res = await asUser(token).get('/admin/auth/me')
        expect(res.status).toBe(403)
        expect(res.body.message).toMatch(/suspended/)
    })

    it('accepts the adminToken cookie as well as a Bearer header', async () => {
        const { token, admin } = await createRestaurant()
        const res = await api().get(`${V1}/admin/auth/me`).set('Cookie', `adminToken=${token}`)
        expect(res.status).toBe(200)
        expect(String(res.body.user.id)).toBe(String(admin._id))
    })

    it('ignores a cookie with a broken URI encoding', async () => {
        const res = await api().get(`${V1}/admin/auth/me`).set('Cookie', 'adminToken=%E0%A4%A')
        expect(res.status).toBe(401)
    })

    it('owner /me returns the public profile and no password hash', async () => {
        const { token } = await createRestaurant()
        const res = await asUser(token).get('/admin/auth/me')
        expect(res.status).toBe(200)
        expect(res.body.user.userType).toBe('admin')
        expect(JSON.stringify(res.body)).not.toMatch(/passwordHash/)
    })

    describe('branch manager sessions', () => {
        it('/me returns manager with wildcard permissions', async () => {
            const { admin, branch } = await createRestaurant()
            const { token } = await createManager(admin, branch)
            const res = await asUser(token).get('/admin/auth/me')
            expect(res.status).toBe(200)
            expect(res.body.user.userType).toBe('branch_manager')
            expect(res.body.user.permissions).toEqual(['*'])
        })

        it('401 when the manager is suspended', async () => {
            const { admin, branch } = await createRestaurant()
            const { manager, token } = await createManager(admin, branch)
            await BranchManager.updateOne({ _id: manager._id }, { status: 'suspended' })
            expect((await asUser(token).get('/admin/auth/me')).status).toBe(401)
        })

        it('401 when the manager is deleted', async () => {
            const { admin, branch } = await createRestaurant()
            const { manager, token } = await createManager(admin, branch)
            await BranchManager.deleteOne({ _id: manager._id })
            expect((await asUser(token).get('/admin/auth/me')).status).toBe(401)
        })

        it('403 when the owner is suspended', async () => {
            const { admin, branch } = await createRestaurant()
            const { token } = await createManager(admin, branch)
            await Admin.updateOne({ _id: admin._id }, { status: 'suspended' })
            const res = await asUser(token).get('/admin/auth/me')
            expect(res.status).toBe(403)
            expect(res.body.message).toMatch(/Owner account is unavailable/)
        })

        it('requireAdmin blocks a manager (owner-only route)', async () => {
            const { admin, branch } = await createRestaurant()
            const { token } = await createManager(admin, branch)
            const res = await asUser(token).patch('/admin/settings').send({})
            expect(res.status).toBe(403)
            expect(res.body.message).toMatch(/Only the restaurant owner/)
        })
    })

    describe('staff sessions', () => {
        it('/me returns staff with their own permissions', async () => {
            const { admin, branch } = await createRestaurant()
            const { token } = await createStaff(admin, branch, { role: 'kitchen' })
            const res = await asUser(token).get('/admin/auth/me')
            expect(res.status).toBe(200)
            expect(res.body.user.userType).toBe('staff')
            expect(res.body.user.permissions).toContain('kitchen.kds')
        })

        it.each(['suspended', 'inactive'])('401 when staff is %s', async (status) => {
            const { admin, branch } = await createRestaurant()
            const { staff, token } = await createStaff(admin, branch)
            await BranchStaff.updateOne({ _id: staff._id }, { status })
            expect((await asUser(token).get('/admin/auth/me')).status).toBe(401)
        })

        it('401 when staff is deleted', async () => {
            const { admin, branch } = await createRestaurant()
            const { staff, token } = await createStaff(admin, branch)
            await BranchStaff.deleteOne({ _id: staff._id })
            expect((await asUser(token).get('/admin/auth/me')).status).toBe(401)
        })

        it('403 when the owner is suspended', async () => {
            const { admin, branch } = await createRestaurant()
            const { token } = await createStaff(admin, branch)
            await Admin.updateOne({ _id: admin._id }, { status: 'suspended' })
            expect((await asUser(token).get('/admin/auth/me')).status).toBe(403)
        })

        it('requireManagerOrOwner blocks staff', async () => {
            const { admin, branch } = await createRestaurant()
            const { token } = await createStaff(admin, branch, { role: 'cashier' })
            const res = await asUser(token).get('/admin/coupons')
            expect(res.status).toBe(403)
            expect(res.body.message).toMatch(/owner or branch manager/)
        })

        it('requirePermission blocks staff without the permission', async () => {
            const { admin, branch } = await createRestaurant()
            const { token } = await createStaff(admin, branch, { role: 'other', permissions: ['menu.view'] })
            const res = await asUser(token).get('/admin/orders')
            expect(res.status).toBe(403)
            expect(res.body.message).toMatch(/permission/)
        })

        it('requirePermission allows staff with one of the permissions', async () => {
            const { admin, branch } = await createRestaurant()
            const { token } = await createStaff(admin, branch, { role: 'other', permissions: ['kitchen.kds'] })
            const res = await asUser(token).get('/admin/orders')
            expect(res.status).toBe(200)
        })

        it('requirePermission allows the * wildcard', async () => {
            const { admin, branch } = await createRestaurant()
            const { token } = await createStaff(admin, branch, { role: 'other', permissions: ['*'] })
            expect((await asUser(token).get('/admin/orders')).status).toBe(200)
        })
    })
})

describe('requireSuperAdmin', () => {
    it('401 with no cookie', async () => {
        const res = await anon.get('/super-admin/dashboard')
        expect(res.status).toBe(401)
    })

    it('ignores a Bearer header (cookie only)', async () => {
        const { token } = await createSuperAdmin()
        const res = await api().get(`${V1}/super-admin/dashboard`).set('Authorization', `Bearer ${token}`)
        expect(res.status).toBe(401)
    })

    it('200 with a valid cookie', async () => {
        const { token } = await createSuperAdmin()
        expect((await asSuper(token).get('/super-admin/dashboard')).status).toBe(200)
    })

    it('401 with a wrong-secret token', async () => {
        const { superAdmin } = await createSuperAdmin()
        expect((await asSuper(superToken(superAdmin, { secret: 'y'.repeat(40) })).get('/super-admin/dashboard')).status).toBe(401)
    })

    it('401 with an expired token', async () => {
        const { superAdmin } = await createSuperAdmin()
        const token = jwt.sign({ role: 'superAdmin', exp: Math.floor(Date.now() / 1000) - 5 }, SECRET(), { subject: String(superAdmin._id) })
        expect((await asSuper(token).get('/super-admin/dashboard')).status).toBe(401)
    })

    it('401 for an owner token placed in the super cookie', async () => {
        const { token } = await createRestaurant()
        expect((await asSuper(token).get('/super-admin/dashboard')).status).toBe(401)
    })

    it('401 when sub is not an ObjectId', async () => {
        const token = jwt.sign({ role: 'superAdmin' }, SECRET(), { subject: 'nope', expiresIn: '1h' })
        expect((await asSuper(token).get('/super-admin/dashboard')).status).toBe(401)
    })

    it('401 for a deleted super admin', async () => {
        const { superAdmin, token } = await createSuperAdmin()
        await SuperAdmin.deleteOne({ _id: superAdmin._id })
        expect((await asSuper(token).get('/super-admin/dashboard')).status).toBe(401)
    })

    it('ignores a cookie with a broken URI encoding', async () => {
        const res = await api().get(`${V1}/super-admin/dashboard`).set('Cookie', 'superAdminToken=%E0%A4%A')
        expect(res.status).toBe(401)
    })
})

describe('sliding session renewal', () => {
    it('a fresh token is not renewed', async () => {
        const { admin } = await createRestaurant()
        const res = await asUser(ownerToken(admin)).get('/admin/auth/me')
        expect(res.status).toBe(200)
        expect(res.headers['x-session-token']).toBeUndefined()
    })

    it('a token older than a day comes back renewed for a year, with the same identity', async () => {
        const { admin } = await createRestaurant()
        const twoDaysAgo = Math.floor(Date.now() / 1000) - 2 * 24 * 60 * 60
        const old = jwt.sign({ role: 'admin', iat: twoDaysAgo }, SECRET(), { subject: String(admin._id), expiresIn: '7d' })
        const res = await asUser(old).get('/admin/auth/me')
        expect(res.status).toBe(200)
        const renewed = res.headers['x-session-token']
        expect(typeof renewed).toBe('string')
        const payload = jwt.verify(renewed, SECRET())
        expect(payload.sub).toBe(String(admin._id))
        expect(payload.role).toBe('admin')
        expect(payload.exp - payload.iat).toBeGreaterThanOrEqual(364 * 24 * 60 * 60)
        expect((await asUser(renewed).get('/admin/auth/me')).status).toBe(200)
    })

    it('staff claims survive renewal', async () => {
        const { admin, branch } = await createRestaurant()
        const { staff } = await createStaff(admin, branch)
        const old = jwt.sign(
            { role: staff.role, userType: 'staff', adminId: String(admin._id), branchId: String(branch._id), iat: Math.floor(Date.now() / 1000) - 3 * 86400 },
            SECRET(),
            { subject: String(staff._id), expiresIn: '7d' },
        )
        const res = await asUser(old).get('/admin/auth/me')
        expect(res.status).toBe(200)
        const payload = jwt.verify(res.headers['x-session-token'], SECRET())
        expect(payload).toMatchObject({ userType: 'staff', branchId: String(branch._id), adminId: String(admin._id), sub: String(staff._id) })
    })
})
