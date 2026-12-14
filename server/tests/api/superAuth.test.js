import bcrypt from 'bcrypt'
import { describe, expect, it } from 'vitest'
import SuperAdmin from '../../src/models/superAdmin/superAdmin.model.js'
import SuperAuditLog from '../../src/models/superAdmin/superAuditLog.model.js'
import { anon, api, V1 } from '../helpers/api.js'
import { createSuperAdmin, PASSWORD, SUPER_PIN } from '../helpers/factories.js'

const AUTH = '/super-admin/auth'
const SIGNUP_PIN = '246810'
const body = (over = {}) => ({ email: 'root@example.test', password: PASSWORD, pin: '1357', signupPin: SIGNUP_PIN, name: 'Root', ...over })

describe('POST /super-admin/auth/signup', () => {
    it('201 creates a super admin, sets an httpOnly cookie, hashes password and PIN, writes an audit log', async () => {
        const res = await anon.post(`${AUTH}/signup`).send(body())
        expect(res.status).toBe(201)
        expect(res.body.user).toMatchObject({ email: 'root@example.test', role: 'superAdmin', name: 'Root' })
        expect(res.body.token).toBeUndefined()
        expect(res.headers['set-cookie'].join(';')).toMatch(/superAdminToken=.*HttpOnly/i)
        const saved = await SuperAdmin.findOne({ email: 'root@example.test' }).select('+passwordHash +loginPinHash')
        expect(await bcrypt.compare(PASSWORD, saved.passwordHash)).toBe(true)
        expect(await bcrypt.compare('1357', saved.loginPinHash)).toBe(true)
        expect(await SuperAuditLog.countDocuments({ action: 'auth.signup' })).toBe(1)
    })

    it('the cookie it sets opens protected routes', async () => {
        const res = await anon.post(`${AUTH}/signup`).send(body())
        const cookie = res.headers['set-cookie'][0].split(';')[0]
        expect((await api().get(`${V1}/super-admin/dashboard`).set('Cookie', cookie)).status).toBe(200)
    })

    it('403 with a wrong signup PIN', async () => {
        const res = await anon.post(`${AUTH}/signup`).send(body({ signupPin: '000000' }))
        expect(res.status).toBe(403)
        expect(await SuperAdmin.countDocuments()).toBe(0)
    })

    it('409 for a duplicate email', async () => {
        await anon.post(`${AUTH}/signup`).send(body())
        expect((await anon.post(`${AUTH}/signup`).send(body({ email: 'ROOT@example.test' }))).status).toBe(409)
    })

    it.each([
        [{ email: 'bad' }, /valid email/],
        [{ email: 7 }, /valid email/],
        [{ password: 'short' }, /8 to 72/],
        [{ pin: '12345' }, /4-digit/],
        [{ pin: 1234 }, /4-digit/],
        [{ name: 'n'.repeat(101) }, /100 characters/],
    ])('400 for invalid input %#', async (over, msg) => {
        const res = await anon.post(`${AUTH}/signup`).send(body(over))
        expect(res.status).toBe(400)
        expect(res.body.message).toMatch(msg)
    })

    it('429 after 10 requests in the window', async () => {
        let last
        for (let i = 0; i < 11; i++) last = await anon.post(`${AUTH}/signup`).send({})
        expect(last.status).toBe(429)
    })
})

describe('POST /super-admin/auth/login', () => {
    it('200 with email + password + PIN; writes an audit log', async () => {
        await createSuperAdmin({ fields: { email: 'boss@example.test' } })
        const res = await anon.post(`${AUTH}/login`).send({ email: 'Boss@Example.test', password: PASSWORD, pin: SUPER_PIN })
        expect(res.status).toBe(200)
        expect(res.headers['set-cookie'].join(';')).toMatch(/superAdminToken=/)
        expect(await SuperAuditLog.countDocuments({ action: 'auth.login' })).toBe(1)
    })

    it('401 for a wrong password, a wrong PIN, or an unknown email (same message)', async () => {
        await createSuperAdmin({ fields: { email: 'boss@example.test' } })
        const a = await anon.post(`${AUTH}/login`).send({ email: 'boss@example.test', password: 'WrongPass99', pin: SUPER_PIN })
        const b = await anon.post(`${AUTH}/login`).send({ email: 'boss@example.test', password: PASSWORD, pin: '9999' })
        const c = await anon.post(`${AUTH}/login`).send({ email: 'none@example.test', password: PASSWORD, pin: SUPER_PIN })
        for (const r of [a, b, c]) expect(r.status).toBe(401)
        expect(new Set([a.body.message, b.body.message, c.body.message]).size).toBe(1)
    })

    it('400 for a missing PIN', async () => {
        expect((await anon.post(`${AUTH}/login`).send({ email: 'a@b.co', password: PASSWORD })).status).toBe(400)
    })
})
