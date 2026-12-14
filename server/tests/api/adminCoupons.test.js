import mongoose from 'mongoose'
import { describe, expect, it } from 'vitest'
import Coupon from '../../src/models/admin/coupon.model.js'
import { anon, asUser } from '../helpers/api.js'
import { createBranch, createCoupon, createManager, createRestaurant, createStaff } from '../helpers/factories.js'

const C = '/admin/coupons'

describe('POST /admin/coupons', () => {
    it('201 normalises the code and stores the rules', async () => {
        const { token } = await createRestaurant()
        const res = await asUser(token).post(C).send({
            code: ' summer 25! ',
            title: 'Summer',
            discountType: 'percentage',
            discountValue: 25,
            maxDiscount: 100,
            minOrderAmount: 200,
            usageLimit: 50,
            perUserLimit: 1,
            validFrom: '2026-01-01',
            validUntil: '2027-01-01',
        })
        expect(res.status).toBe(201)
        expect(res.body.coupon).toMatchObject({ code: 'SUMMER25', discountType: 'percentage', discountValue: 25, maxDiscount: 100, usageLimit: 50, perUserLimit: 1, isActive: true })
    })

    it('flat coupons ignore maxDiscount', async () => {
        const { token } = await createRestaurant()
        const res = await asUser(token).post(C).send({ code: 'FLAT', discountType: 'flat', discountValue: 50, maxDiscount: 10 })
        expect(res.body.coupon.maxDiscount).toBeNull()
    })

    it.each([
        [{ code: 'AB', discountValue: 10 }, 400],
        [{ code: 'GOOD', discountValue: 0 }, 400],
        [{ code: 'GOOD', discountValue: 'x' }, 400],
        [{ code: 'GOOD', discountValue: 101 }, 400],
        [{ code: 'GOOD', discountValue: 10, validFrom: '2027-01-01', validUntil: '2026-01-01' }, 400],
        [{ code: 'GOOD', discountValue: 10, branchId: 'x' }, 400],
        [{ code: 'GOOD', discountValue: 10, branchId: String(new mongoose.Types.ObjectId()) }, 404],
    ])('validation %#', async (body, status) => {
        const { token } = await createRestaurant()
        expect((await asUser(token).post(C).send(body)).status).toBe(status)
    })

    it('409 for a duplicate code in the same restaurant; other restaurants can reuse it', async () => {
        const A = await createRestaurant()
        const B = await createRestaurant()
        await asUser(A.token).post(C).send({ code: 'DUP', discountValue: 5 })
        expect((await asUser(A.token).post(C).send({ code: 'dup', discountValue: 5 })).status).toBe(409)
        expect((await asUser(B.token).post(C).send({ code: 'DUP', discountValue: 5 })).status).toBe(201)
    })

    it('cannot attach a coupon to another tenant\'s branch', async () => {
        const A = await createRestaurant()
        const B = await createRestaurant()
        expect((await asUser(A.token).post(C).send({ code: 'X1X', discountValue: 5, branchId: String(B.branch._id) })).status).toBe(404)
    })

    it('a manager\'s coupon is always pinned to their own branch', async () => {
        const { admin, branch } = await createRestaurant()
        const b2 = await createBranch(admin)
        const { token } = await createManager(admin, b2)
        const res = await asUser(token).post(C).send({ code: 'MGR', discountValue: 5, branchId: String(branch._id) })
        expect(res.body.coupon.branchId).toBe(String(b2._id))
    })

    it('staff get 403, anonymous 401', async () => {
        const { admin, branch } = await createRestaurant()
        const { token } = await createStaff(admin, branch, { role: 'cashier' })
        expect((await asUser(token).post(C).send({ code: 'NOPE', discountValue: 5 })).status).toBe(403)
        expect((await anon.get(C)).status).toBe(401)
    })
})

describe('GET /admin/coupons', () => {
    it('owner sees all; a branch filter shows branch + all-branch coupons; managers only their scope', async () => {
        const { admin, branch, token } = await createRestaurant()
        const b2 = await createBranch(admin)
        await createCoupon(admin, { code: 'ALL' })
        await createCoupon(admin, { code: 'MAIN', branchId: branch._id })
        await createCoupon(admin, { code: 'SECOND', branchId: b2._id })
        expect((await asUser(token).get(C)).body.coupons).toHaveLength(3)
        const filtered = (await asUser(token).get(`${C}?branchId=${b2._id}`)).body.coupons.map((c) => c.code).sort()
        expect(filtered).toEqual(['ALL', 'SECOND'])
        const { token: m } = await createManager(admin, branch)
        const mine = await asUser(m).get(`${C}?branchId=${b2._id}`)
        expect(mine.body.coupons.map((c) => c.code).sort()).toEqual(['ALL', 'MAIN'])
        expect(mine.body.branches).toHaveLength(1)
        const all = mine.body.coupons.find((c) => c.code === 'ALL')
        expect(all.branchName).toBe('All Branches')
    })

    it('never lists another tenant\'s coupons', async () => {
        const A = await createRestaurant()
        const B = await createRestaurant()
        await createCoupon(B.admin, { code: 'THEIRS' })
        expect((await asUser(A.token).get(C)).body.coupons).toHaveLength(0)
        expect((await asUser(A.token).get(`${C}?branchId=bad`)).status).toBe(400)
    })
})

describe('PATCH / DELETE /admin/coupons/:id', () => {
    it('updates fields and validates them', async () => {
        const { admin, token } = await createRestaurant()
        const c = await createCoupon(admin, { code: 'EDIT' })
        const ok = await asUser(token).patch(`${C}/${c._id}`).send({ code: 'edited', discountType: 'flat', discountValue: 30, isActive: false })
        expect(ok.body.coupon).toMatchObject({ code: 'EDITED', discountType: 'flat', discountValue: 30, isActive: false })
        await createCoupon(admin, { code: 'TAKEN' })
        expect((await asUser(token).patch(`${C}/${c._id}`).send({ code: 'TAKEN' })).status).toBe(409)
        expect((await asUser(token).patch(`${C}/${c._id}`).send({ code: 'A' })).status).toBe(400)
        expect((await asUser(token).patch(`${C}/${c._id}`).send({ discountValue: -1 })).status).toBe(400)
        expect((await asUser(token).patch(`${C}/${c._id}`).send({ discountType: 'percentage', discountValue: 150 })).status).toBe(400)
    })

    it('delete removes the coupon; 404 afterwards', async () => {
        const { admin, token } = await createRestaurant()
        const c = await createCoupon(admin)
        expect((await asUser(token).delete(`${C}/${c._id}`)).status).toBe(200)
        expect((await asUser(token).delete(`${C}/${c._id}`)).status).toBe(404)
    })

    it('another tenant\'s coupon → 404 and unchanged', async () => {
        const A = await createRestaurant()
        const B = await createRestaurant()
        const c = await createCoupon(B.admin, { code: 'SAFE' })
        expect((await asUser(A.token).patch(`${C}/${c._id}`).send({ discountValue: 99 })).status).toBe(404)
        expect((await asUser(A.token).delete(`${C}/${c._id}`)).status).toBe(404)
        expect((await Coupon.findById(c._id)).discountValue).toBe(c.discountValue)
    })

    it('a manager cannot edit or delete a coupon of another branch (403)', async () => {
        const { admin, branch } = await createRestaurant()
        const b2 = await createBranch(admin)
        const c = await createCoupon(admin, { branchId: b2._id })
        const { token } = await createManager(admin, branch)
        expect((await asUser(token).patch(`${C}/${c._id}`).send({ discountValue: 1 })).status).toBe(403)
        expect((await asUser(token).delete(`${C}/${c._id}`)).status).toBe(403)
    })

    // BUG-013 (FIXED): restaurant-wide coupons are owner-only; a moved coupon must stay in the restaurant.
    it('BUG-013: a branch manager cannot delete a restaurant-wide coupon', async () => {
        const { admin, branch } = await createRestaurant()
        const c = await createCoupon(admin, { code: 'OWNERWIDE', branchId: null })
        const { token } = await createManager(admin, branch)
        expect((await asUser(token).delete(`${C}/${c._id}`)).status).toBe(403)
        expect(await Coupon.exists({ _id: c._id })).toBeTruthy()
    })

    it('BUG-013: a branch manager cannot edit or pause a restaurant-wide coupon; their own branch coupon still works', async () => {
        const { admin, branch } = await createRestaurant()
        const wide = await createCoupon(admin, { code: 'WIDE1', branchId: null, discountValue: 10 })
        const own = await createCoupon(admin, { code: 'OWN1', branchId: branch._id })
        const { token } = await createManager(admin, branch)
        expect((await asUser(token).patch(`${C}/${wide._id}`).send({ discountValue: 90 })).status).toBe(403)
        expect((await asUser(token).patch(`${C}/${wide._id}`).send({ isActive: false })).status).toBe(403)
        expect(await Coupon.findById(wide._id)).toMatchObject({ discountValue: 10, isActive: true })
        expect((await asUser(token).patch(`${C}/${own._id}`).send({ isActive: false })).status).toBe(200)
        expect((await asUser(token).delete(`${C}/${own._id}`)).status).toBe(200)
    })

    it('BUG-013: an owner cannot move a coupon onto another tenant\'s branch', async () => {
        const A = await createRestaurant()
        const B = await createRestaurant()
        const c = await createCoupon(A.admin)
        const res = await asUser(A.token).patch(`${C}/${c._id}`).send({ branchId: String(B.branch._id) })
        expect(res.status).toBe(404)
        expect((await Coupon.findById(c._id)).branchId).toBeNull()
        expect((await asUser(A.token).patch(`${C}/${c._id}`).send({ branchId: String(new mongoose.Types.ObjectId()) })).status).toBe(404)
    })

    it('BUG-013: an owner can still move a coupon to their own branch and back to all branches', async () => {
        const { admin, branch, token } = await createRestaurant()
        const c = await createCoupon(admin)
        expect((await asUser(token).patch(`${C}/${c._id}`).send({ branchId: String(branch._id) })).body.coupon.branchId).toBe(String(branch._id))
        expect((await asUser(token).patch(`${C}/${c._id}`).send({ branchId: null })).body.coupon.branchId).toBeNull()
    })
})
