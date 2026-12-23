import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import { describe, expect, it } from 'vitest'
import Admin from '../../src/models/admin/admin.model.js'
import BranchManager from '../../src/models/admin/branchManager.model.js'
import BranchStaff from '../../src/models/admin/branchStaff.model.js'
import SignupOtp from '../../src/models/admin/signupOtp.model.js'
import { anon, asUser } from '../helpers/api.js'
import { createManager, createPlan, createRestaurant, createStaff, PASSWORD, PIN, uniq } from '../helpers/factories.js'
import { lastOtpFor, mailOutbox } from '../helpers/mail.js'

const AUTH = '/admin/auth'
const email = () => `${uniq('user')}@example.test`

describe('POST /admin/auth/signup (direct email + password)', () => {
    it('201 creates an unverified owner, sets a cookie, never returns the hash', async () => {
        const e = email()
        const res = await anon.post(`${AUTH}/signup`).send({ name: 'New Owner', email: e.toUpperCase(), password: PASSWORD })
        expect(res.status).toBe(201)
        expect(res.body.user.email).toBe(e)
        expect(res.body.token).toBeTruthy()
        expect(res.headers['set-cookie'].join(';')).toMatch(/adminToken=.*HttpOnly/i)
        expect(JSON.stringify(res.body)).not.toMatch(/passwordHash/)
        const saved = await Admin.findOne({ email: e }).select('+passwordHash')
        expect(saved.passwordHash).not.toBe(PASSWORD)
        expect(await bcrypt.compare(PASSWORD, saved.passwordHash)).toBe(true)
    })

    it('assigns the default active plan as a subscription', async () => {
        await createPlan({ slug: 'pro', name: 'Pro', isActive: true })
        const res = await anon.post(`${AUTH}/signup`).send({ email: email(), password: PASSWORD })
        expect(res.status).toBe(201)
        expect(res.body.user.subscription.planSlug).toBe('pro')
        expect(res.body.user.subscription.status).toBe('trial')
    })

    it('409 for a duplicate email (case-insensitive)', async () => {
        const e = email()
        await anon.post(`${AUTH}/signup`).send({ email: e, password: PASSWORD })
        const res = await anon.post(`${AUTH}/signup`).send({ email: e.toUpperCase(), password: PASSWORD })
        expect(res.status).toBe(409)
    })

    it.each([
        [{ email: 'bad', password: PASSWORD }, /valid email/],
        [{ email: 'a@b.co', password: 'short' }, /8 to 72/],
        [{ email: 'a@b.co', password: 'x'.repeat(73) }, /8 to 72/],
        [{ email: 'a@b.co', password: PASSWORD, name: 'n'.repeat(101) }, /100 characters/],
        [{}, /valid email/],
    ])('400 for invalid input %#', async (body, msg) => {
        const res = await anon.post(`${AUTH}/signup`).send(body)
        expect(res.status).toBe(400)
        expect(res.body.message).toMatch(msg)
    })
})

describe('POST /admin/auth/login', () => {
    it('200 with correct credentials; token works on /me', async () => {
        const { admin } = await createRestaurant({ email: 'login.ok@example.test' })
        const res = await anon.post(`${AUTH}/login`).send({ email: 'LOGIN.OK@example.test', password: PASSWORD })
        expect(res.status).toBe(200)
        expect(String(res.body.user.id)).toBe(String(admin._id))
        const me = await asUser(res.body.token).get(`${AUTH}/me`)
        expect(me.status).toBe(200)
    })

    it('401 for a wrong password and an unknown email (same message)', async () => {
        await createRestaurant({ email: 'login.wrong@example.test' })
        const a = await anon.post(`${AUTH}/login`).send({ email: 'login.wrong@example.test', password: 'WrongPass123' })
        const b = await anon.post(`${AUTH}/login`).send({ email: 'nobody@example.test', password: 'WrongPass123' })
        expect(a.status).toBe(401)
        expect(b.status).toBe(401)
        expect(a.body.message).toBe(b.body.message)
    })

    it('locks the account after 5 failed attempts (429), even with the right password', async () => {
        await createRestaurant({ email: 'lock@example.test' })
        for (let i = 0; i < 5; i++) {
            const r = await anon.post(`${AUTH}/login`).send({ email: 'lock@example.test', password: 'WrongPass123' })
            expect(r.status).toBe(401)
        }
        const res = await anon.post(`${AUTH}/login`).send({ email: 'lock@example.test', password: PASSWORD })
        expect(res.status).toBe(429)
        expect(res.body.message).toMatch(/locked/)
    })

    it('a successful login resets the failed-attempt counter', async () => {
        const { admin } = await createRestaurant({ email: 'reset.count@example.test' })
        await anon.post(`${AUTH}/login`).send({ email: 'reset.count@example.test', password: 'WrongPass123' })
        await anon.post(`${AUTH}/login`).send({ email: 'reset.count@example.test', password: PASSWORD })
        const saved = await Admin.findById(admin._id).select('+failedLoginAttempts')
        expect(saved.failedLoginAttempts).toBe(0)
    })

    it('403 for a suspended owner', async () => {
        await createRestaurant({ email: 'susp@example.test', status: 'suspended' })
        const res = await anon.post(`${AUTH}/login`).send({ email: 'susp@example.test', password: PASSWORD })
        expect(res.status).toBe(403)
    })

    it('401 for a Google-only account (no password)', async () => {
        await Admin.create({ email: 'google.only@example.test', authProviders: ['google'], emailVerified: true })
        const res = await anon.post(`${AUTH}/login`).send({ email: 'google.only@example.test', password: PASSWORD })
        expect(res.status).toBe(401)
        expect(res.body.message).toMatch(/Google/)
    })

    it('403 EMAIL_NOT_VERIFIED and emails a code; /verify-email then signs in', async () => {
        await createRestaurant({ email: 'unverified@example.test', emailVerified: false })
        const res = await anon.post(`${AUTH}/login`).send({ email: 'unverified@example.test', password: PASSWORD })
        expect(res.status).toBe(403)
        expect(res.body.code).toBe('EMAIL_NOT_VERIFIED')
        expect(res.body.email).toBe('unverified@example.test')
        const code = lastOtpFor('unverified@example.test')

        const bad = await anon.post(`${AUTH}/verify-email`).send({ email: 'unverified@example.test', code: code === '111111' ? '222222' : '111111' })
        expect(bad.status).toBe(400)

        const ok = await anon.post(`${AUTH}/verify-email`).send({ email: 'unverified@example.test', code })
        expect(ok.status).toBe(200)
        expect(ok.body.token).toBeTruthy()
        expect((await Admin.findOne({ email: 'unverified@example.test' })).emailVerified).toBe(true)

        const reuse = await anon.post(`${AUTH}/verify-email`).send({ email: 'unverified@example.test', code })
        expect(reuse.status).toBe(400)
    })

    it('400 for invalid payload', async () => {
        expect((await anon.post(`${AUTH}/login`).send({ email: 'x', password: PASSWORD })).status).toBe(400)
        expect((await anon.post(`${AUTH}/login`).send({ email: 'a@b.co' })).status).toBe(400)
    })

    it('429 after 20 auth requests from one IP in the window', async () => {
        let last
        for (let i = 0; i < 21; i++) {
            last = await anon.post(`${AUTH}/login`).send({ email: 'x' })
        }
        expect(last.status).toBe(429)
        expect(last.body.message).toMatch(/Too many authentication attempts/)
    })
})

describe('email OTP verification edge cases', () => {
    it('expired code → 400; 5 wrong attempts → 429', async () => {
        await createRestaurant({ email: 'otp.edge@example.test', emailVerified: false })
        await anon.post(`${AUTH}/login`).send({ email: 'otp.edge@example.test', password: PASSWORD })
        const code = lastOtpFor('otp.edge@example.test')
        const wrong = code === '123123' ? '321321' : '123123'
        for (let i = 0; i < 5; i++) {
            expect((await anon.post(`${AUTH}/verify-email`).send({ email: 'otp.edge@example.test', code: wrong })).status).toBe(400)
        }
        const locked = await anon.post(`${AUTH}/verify-email`).send({ email: 'otp.edge@example.test', code })
        expect(locked.status).toBe(429)

        await SignupOtp.updateMany({}, { attempts: 0, expiresAt: new Date(Date.now() - 1000) })
        const expired = await anon.post(`${AUTH}/verify-email`).send({ email: 'otp.edge@example.test', code })
        expect(expired.status).toBe(400)
        expect(expired.body.message).toMatch(/expired/)
    })

    it('400 when the code is not 6 digits', async () => {
        const res = await anon.post(`${AUTH}/verify-email`).send({ email: 'a@b.co', code: '12' })
        expect(res.status).toBe(400)
    })

    it('verify-email for a deleted account → 404', async () => {
        const { admin } = await createRestaurant({ email: 'gone@example.test', emailVerified: false })
        await anon.post(`${AUTH}/login`).send({ email: 'gone@example.test', password: PASSWORD })
        const code = lastOtpFor('gone@example.test')
        await Admin.deleteOne({ _id: admin._id })
        expect((await anon.post(`${AUTH}/verify-email`).send({ email: 'gone@example.test', code })).status).toBe(404)
    })

    it('verify-email for a suspended account → 403', async () => {
        const { admin } = await createRestaurant({ email: 'vsusp@example.test', emailVerified: false })
        await anon.post(`${AUTH}/login`).send({ email: 'vsusp@example.test', password: PASSWORD })
        const code = lastOtpFor('vsusp@example.test')
        await Admin.updateOne({ _id: admin._id }, { status: 'suspended' })
        expect((await anon.post(`${AUTH}/verify-email`).send({ email: 'vsusp@example.test', code })).status).toBe(403)
    })
})

describe('POST /admin/auth/resend-verification', () => {
    it('sends a new code to an unverified owner', async () => {
        await createRestaurant({ email: 'resend@example.test', emailVerified: false })
        const res = await anon.post(`${AUTH}/resend-verification`).send({ email: 'resend@example.test' })
        expect(res.status).toBe(200)
        expect(res.body.resendInSeconds).toBe(30)
        expect(mailOutbox).toHaveLength(1)
    })

    it('does not reveal whether an account exists, and sends nothing', async () => {
        await createRestaurant({ email: 'verified@example.test' })
        const a = await anon.post(`${AUTH}/resend-verification`).send({ email: 'nobody@example.test' })
        const b = await anon.post(`${AUTH}/resend-verification`).send({ email: 'verified@example.test' })
        expect(a.status).toBe(200)
        expect(b.body).toEqual(a.body)
        expect(mailOutbox).toHaveLength(0)
    })

    it('400 for a bad email', async () => {
        expect((await anon.post(`${AUTH}/resend-verification`).send({ email: 42 })).status).toBe(400)
    })
})

describe('forgot / reset password', () => {
    it('full flow: reset code works once, old password stops working', async () => {
        await createRestaurant({ email: 'forgot@example.test' })
        const req = await anon.post(`${AUTH}/forgot-password`).send({ email: 'forgot@example.test' })
        expect(req.status).toBe(200)
        const code = lastOtpFor('forgot@example.test')

        const res = await anon.post(`${AUTH}/reset-password`).send({ email: 'forgot@example.test', code, newPassword: 'BrandNewPass1' })
        expect(res.status).toBe(200)

        expect((await anon.post(`${AUTH}/login`).send({ email: 'forgot@example.test', password: PASSWORD })).status).toBe(401)
        expect((await anon.post(`${AUTH}/login`).send({ email: 'forgot@example.test', password: 'BrandNewPass1' })).status).toBe(200)

        const again = await anon.post(`${AUTH}/reset-password`).send({ email: 'forgot@example.test', code, newPassword: 'Another123' })
        expect(again.status).toBe(400)
    })

    it('reset also unlocks a locked account and adds the local provider', async () => {
        await Admin.create({ email: 'gonly@example.test', authProviders: ['google'], emailVerified: true, lockUntil: new Date(Date.now() + 60000) })
        await anon.post(`${AUTH}/forgot-password`).send({ email: 'gonly@example.test' })
        const code = lastOtpFor('gonly@example.test')
        expect((await anon.post(`${AUTH}/reset-password`).send({ email: 'gonly@example.test', code, newPassword: 'BrandNewPass1' })).status).toBe(200)
        const saved = await Admin.findOne({ email: 'gonly@example.test' }).select('+lockUntil')
        expect(saved.authProviders).toEqual(expect.arrayContaining(['google', 'local']))
        expect(saved.lockUntil).toBeNull()
    })

    it('same response for unknown and suspended emails; no email sent', async () => {
        await createRestaurant({ email: 'fsusp@example.test', status: 'suspended' })
        const a = await anon.post(`${AUTH}/forgot-password`).send({ email: 'unknown@example.test' })
        const b = await anon.post(`${AUTH}/forgot-password`).send({ email: 'fsusp@example.test' })
        expect(a.body).toEqual(b.body)
        expect(mailOutbox).toHaveLength(0)
    })

    it('400 for a weak new password; 400 for a code that was never issued', async () => {
        await createRestaurant({ email: 'weak@example.test' })
        expect((await anon.post(`${AUTH}/reset-password`).send({ email: 'weak@example.test', code: '123456', newPassword: 'short' })).status).toBe(400)
        expect((await anon.post(`${AUTH}/reset-password`).send({ email: 'weak@example.test', code: '123456', newPassword: 'LongEnough1' })).status).toBe(400)
    })

    it('404 when the account is removed between request and reset; 403 when suspended', async () => {
        const { admin } = await createRestaurant({ email: 'rm@example.test' })
        await anon.post(`${AUTH}/forgot-password`).send({ email: 'rm@example.test' })
        const code = lastOtpFor('rm@example.test')
        await Admin.updateOne({ _id: admin._id }, { status: 'suspended' })
        expect((await anon.post(`${AUTH}/reset-password`).send({ email: 'rm@example.test', code, newPassword: 'LongEnough1' })).status).toBe(403)
        await Admin.deleteOne({ _id: admin._id })
        expect((await anon.post(`${AUTH}/reset-password`).send({ email: 'rm@example.test', code, newPassword: 'LongEnough1' })).status).toBe(404)
    })

    it('when SMTP fails, the request still answers 200 (no account enumeration)', async () => {
        const nodemailer = (await import('nodemailer')).default
        nodemailer.createTransport.mockImplementationOnce(() => ({ sendMail: async () => { throw new Error('smtp down') } }))
        const errSpy = (await import('vitest')).vi.spyOn(console, 'error').mockImplementation(() => {})
        await createRestaurant({ email: 'smtpdown@example.test' })
        const res = await anon.post(`${AUTH}/forgot-password`).send({ email: 'smtpdown@example.test' })
        expect(res.status).toBe(200)
        errSpy.mockRestore()
    })
})

describe('OTP signup: /signup/otp → /signup/verify → /signup/complete', () => {
    it('email flow creates a verified owner at the restaurant onboarding step', async () => {
        const e = email()
        const identifier = { type: 'email', value: e }
        const otp = await anon.post(`${AUTH}/signup/otp`).send({ name: 'Asha', identifier })
        expect(otp.status).toBe(200)
        expect(otp.body.emailSent).toBe(true)
        const code = lastOtpFor(e)

        const verify = await anon.post(`${AUTH}/signup/verify`).send({ identifier, code })
        expect(verify.status).toBe(200)
        const { verificationToken } = verify.body
        expect(verificationToken).toBeTruthy()

        const done = await anon.post(`${AUTH}/signup/complete`).send({ name: 'Asha', identifier, verificationToken, password: PASSWORD })
        expect(done.status).toBe(201)
        expect(done.body.user.emailVerified).toBe(true)
        expect(done.body.user.onboarding.currentStep).toBe('restaurant')
        expect(await SignupOtp.countDocuments({ value: e })).toBe(0)
    })

    it('phone flow stores an OTP (no SMS is sent) and completes with phoneVerified', async () => {
        const identifier = { type: 'phone', value: '+91 98765 43210' }
        const otp = await anon.post(`${AUTH}/signup/otp`).send({ identifier })
        expect(otp.status).toBe(200)
        expect(mailOutbox).toHaveLength(0)
        // The code is only logged on the server; plant a known one to finish the flow.
        const crypto = await import('node:crypto')
        await SignupOtp.updateOne({ type: 'phone' }, { codeHash: crypto.createHash('sha256').update('654321').digest('hex') })
        const verify = await anon.post(`${AUTH}/signup/verify`).send({ identifier, code: '654321' })
        expect(verify.status).toBe(200)
        const done = await anon.post(`${AUTH}/signup/complete`).send({ name: 'P', identifier, verificationToken: verify.body.verificationToken, password: PASSWORD })
        expect(done.status).toBe(201)
        expect(done.body.user.phone).toBe('+919876543210')
        expect(done.body.user.phoneVerified).toBe(true)
    })

    it('409 when the email or phone is already registered', async () => {
        await createRestaurant({ email: 'taken@example.test' })
        const res = await anon.post(`${AUTH}/signup/otp`).send({ identifier: { type: 'email', value: 'taken@example.test' } })
        expect(res.status).toBe(409)
        await Admin.create({ phone: '+919999999999' })
        const p = await anon.post(`${AUTH}/signup/otp`).send({ identifier: { type: 'phone', value: '+919999999999' } })
        expect(p.status).toBe(409)
        expect(p.body.message).toMatch(/mobile/)
    })

    it.each([
        [{ identifier: null }, /required/],
        [{ identifier: { type: 'fax', value: '1' } }, /email" or "phone/],
        [{ identifier: { type: 'phone', value: 'abc' } }, /mobile number/],
        [{ identifier: { type: 'email', value: 'x@' } }, /valid email/],
        [{ name: 'n'.repeat(101), identifier: { type: 'email', value: 'a@b.co' } }, /100 characters/],
    ])('/signup/otp 400 for invalid input %#', async (body, msg) => {
        const res = await anon.post(`${AUTH}/signup/otp`).send(body)
        expect(res.status).toBe(400)
        expect(res.body.message).toMatch(msg)
    })

    it('/signup/verify: bad format, no code issued, wrong code, too many attempts', async () => {
        const identifier = { type: 'email', value: email() }
        expect((await anon.post(`${AUTH}/signup/verify`).send({ identifier, code: 'abc' })).status).toBe(400)
        expect((await anon.post(`${AUTH}/signup/verify`).send({ identifier, code: '123456' })).body.message).toMatch(/expired/)
        await anon.post(`${AUTH}/signup/otp`).send({ identifier })
        const code = lastOtpFor(identifier.value)
        const wrong = code === '000001' ? '000002' : '000001'
        for (let i = 0; i < 5; i++) {
            expect((await anon.post(`${AUTH}/signup/verify`).send({ identifier, code: wrong })).status).toBe(400)
        }
        expect((await anon.post(`${AUTH}/signup/verify`).send({ identifier, code })).status).toBe(429)
    })

    it('/signup/complete rejects missing, forged, expired and mismatched tokens', async () => {
        const identifier = { type: 'email', value: email() }
        const base = { name: 'X', identifier, password: PASSWORD }
        expect((await anon.post(`${AUTH}/signup/complete`).send(base)).status).toBe(401)
        expect((await anon.post(`${AUTH}/signup/complete`).send({ ...base, verificationToken: 'garbage' })).status).toBe(401)

        const secret = process.env.JWT_SECRET
        const expired = jwt.sign({ purpose: 'admin_signup', ...identifier, exp: Math.floor(Date.now() / 1000) - 1 }, secret)
        expect((await anon.post(`${AUTH}/signup/complete`).send({ ...base, verificationToken: expired })).status).toBe(401)

        const other = jwt.sign({ purpose: 'admin_signup', type: 'email', value: 'someone.else@example.test' }, secret, { expiresIn: '5m' })
        const mismatch = await anon.post(`${AUTH}/signup/complete`).send({ ...base, verificationToken: other })
        expect(mismatch.status).toBe(401)
        expect(mismatch.body.message).toMatch(/does not match/)

        const wrongPurpose = jwt.sign({ purpose: 'login', ...identifier }, secret, { expiresIn: '5m' })
        expect((await anon.post(`${AUTH}/signup/complete`).send({ ...base, verificationToken: wrongPurpose })).status).toBe(401)
    })

    it('/signup/complete 400 without a name; 409 if the account appeared meanwhile', async () => {
        const identifier = { type: 'email', value: email() }
        const token = jwt.sign({ purpose: 'admin_signup', ...identifier }, process.env.JWT_SECRET, { expiresIn: '5m' })
        expect((await anon.post(`${AUTH}/signup/complete`).send({ identifier, verificationToken: token, password: PASSWORD })).status).toBe(400)
        await Admin.create({ email: identifier.value })
        expect((await anon.post(`${AUTH}/signup/complete`).send({ name: 'X', identifier, verificationToken: token, password: PASSWORD })).status).toBe(409)
    })
})

describe('staff / manager PIN login', () => {
    it('staff logs in with phone + PIN; phone formats are normalised', async () => {
        const { admin, branch } = await createRestaurant()
        const { staff } = await createStaff(admin, branch, { phone: '9876500001' })
        for (const phone of ['9876500001', '+91 98765-00001', '098765 00001']) {
            const res = await anon.post(`${AUTH}/staff-login`).send({ phone, pin: PIN })
            expect(res.status).toBe(200)
            expect(res.body.user.userType).toBe('staff')
            expect(String(res.body.user.id)).toBe(String(staff._id))
        }
        const me = await asUser((await anon.post(`${AUTH}/staff-login`).send({ phone: '9876500001', pin: PIN })).body.token).get(`${AUTH}/me`)
        expect(me.status).toBe(200)
    })

    it('manager logs in; invite becomes accepted and status active', async () => {
        const { admin, branch } = await createRestaurant()
        const { manager } = await createManager(admin, branch, { phone: '9876500002', status: 'invited', inviteStatus: 'pending' })
        const res = await anon.post(`${AUTH}/staff-login`).send({ phone: '9876500002', pin: PIN })
        expect(res.status).toBe(200)
        expect(res.body.user.userType).toBe('branch_manager')
        expect(res.body.user.permissions).toEqual(['*'])
        const saved = await BranchManager.findById(manager._id)
        expect(saved.status).toBe('active')
        expect(saved.inviteStatus).toBe('accepted')
    })

    it('401 for a wrong PIN (staff and manager) and an unknown phone', async () => {
        const { admin, branch } = await createRestaurant()
        await createStaff(admin, branch, { phone: '9876500003' })
        await createManager(admin, branch, { phone: '9876500004' })
        expect((await anon.post(`${AUTH}/staff-login`).send({ phone: '9876500003', pin: '000000' })).status).toBe(401)
        expect((await anon.post(`${AUTH}/staff-login`).send({ phone: '9876500004', pin: '000000' })).status).toBe(401)
        expect((await anon.post(`${AUTH}/staff-login`).send({ phone: '9000000099', pin: PIN })).status).toBe(401)
    })

    it('403 for suspended or inactive staff, and for a suspended manager', async () => {
        const { admin, branch } = await createRestaurant()
        await createStaff(admin, branch, { phone: '9876500005', status: 'suspended' })
        await createStaff(admin, branch, { phone: '9876500006', status: 'inactive' })
        await createManager(admin, branch, { phone: '9876500007', status: 'suspended' })
        expect((await anon.post(`${AUTH}/staff-login`).send({ phone: '9876500005', pin: PIN })).status).toBe(403)
        expect((await anon.post(`${AUTH}/staff-login`).send({ phone: '9876500006', pin: PIN })).status).toBe(403)
        expect((await anon.post(`${AUTH}/staff-login`).send({ phone: '9876500007', pin: PIN })).status).toBe(403)
    })

    it('a revoked manager invite cannot log in', async () => {
        const { admin, branch } = await createRestaurant()
        await createManager(admin, branch, { phone: '9876500008', inviteStatus: 'revoked' })
        expect((await anon.post(`${AUTH}/staff-login`).send({ phone: '9876500008', pin: PIN })).status).toBe(401)
    })

    it.each([
        [{ phone: 'abc', pin: PIN }, /mobile number/],
        [{ phone: '9876500009', pin: '12' }, /6-digit/],
        [{}, /mobile number/],
    ])('400 for invalid input %#', async (body, msg) => {
        const res = await anon.post(`${AUTH}/staff-login`).send(body)
        expect(res.status).toBe(400)
        expect(res.body.message).toMatch(msg)
    })
})

describe('PATCH /admin/auth/change-pin', () => {
    it('staff changes their PIN; the old one stops working', async () => {
        const { admin, branch } = await createRestaurant()
        const { token } = await createStaff(admin, branch, { phone: '9876500010' })
        const res = await asUser(token).patch(`${AUTH}/change-pin`).send({ currentPin: PIN, newPin: '654321' })
        expect(res.status).toBe(200)
        expect((await anon.post(`${AUTH}/staff-login`).send({ phone: '9876500010', pin: PIN })).status).toBe(401)
        expect((await anon.post(`${AUTH}/staff-login`).send({ phone: '9876500010', pin: '654321' })).status).toBe(200)
    })

    it('manager can change PIN', async () => {
        const { admin, branch } = await createRestaurant()
        const { token } = await createManager(admin, branch)
        expect((await asUser(token).patch(`${AUTH}/change-pin`).send({ currentPin: PIN, newPin: '111222' })).status).toBe(200)
    })

    it('400 wrong current PIN (not 401: that would sign the user out); 400 malformed PINs; 403 for owners; 401 without session', async () => {
        const { admin, branch, token: ownerTok } = await createRestaurant()
        const { token } = await createStaff(admin, branch)
        expect((await asUser(token).patch(`${AUTH}/change-pin`).send({ currentPin: '999999', newPin: '111222' })).status).toBe(400)
        expect((await asUser(token).patch(`${AUTH}/change-pin`).send({ currentPin: '1', newPin: '111222' })).status).toBe(400)
        expect((await asUser(token).patch(`${AUTH}/change-pin`).send({ currentPin: PIN, newPin: '12ab56' })).status).toBe(400)
        expect((await asUser(ownerTok).patch(`${AUTH}/change-pin`).send({ currentPin: PIN, newPin: '111222' })).status).toBe(403)
        expect((await anon.patch(`${AUTH}/change-pin`).send({})).status).toBe(401)
    })
})

describe('staff PIN reset by email', () => {
    it('full flow for staff with an email', async () => {
        const { admin, branch } = await createRestaurant()
        await createStaff(admin, branch, { phone: '9876500011', email: 'staff.reset@example.test' })
        const req = await anon.post(`${AUTH}/staff-forgot-pin`).send({ phone: '+919876500011' })
        expect(req.status).toBe(200)
        const code = lastOtpFor('staff.reset@example.test')
        const res = await anon.post(`${AUTH}/staff-reset-pin`).send({ phone: '9876500011', code, newPin: '777888' })
        expect(res.status).toBe(200)
        expect((await anon.post(`${AUTH}/staff-login`).send({ phone: '9876500011', pin: '777888' })).status).toBe(200)
    })

    it('manager can reset their PIN too', async () => {
        const { admin, branch } = await createRestaurant()
        await createManager(admin, branch, { phone: '9876500012', email: 'mgr.reset@example.test' })
        await anon.post(`${AUTH}/staff-forgot-pin`).send({ phone: '9876500012' })
        const code = lastOtpFor('mgr.reset@example.test')
        expect((await anon.post(`${AUTH}/staff-reset-pin`).send({ phone: '9876500012', code, newPin: '777888' })).status).toBe(200)
    })

    it('same answer and no email when the phone is unknown or has no email', async () => {
        const { admin, branch } = await createRestaurant()
        await createStaff(admin, branch, { phone: '9876500013' })
        const a = await anon.post(`${AUTH}/staff-forgot-pin`).send({ phone: '9876500013' })
        const b = await anon.post(`${AUTH}/staff-forgot-pin`).send({ phone: '9000000001' })
        expect(a.status).toBe(200)
        expect(a.body).toEqual(b.body)
        expect(mailOutbox).toHaveLength(0)
    })

    it('400 bad phone, 400 bad new PIN, 400 wrong code, 404 account gone', async () => {
        const { admin, branch } = await createRestaurant()
        const { staff } = await createStaff(admin, branch, { phone: '9876500014', email: 'gone.staff@example.test' })
        expect((await anon.post(`${AUTH}/staff-forgot-pin`).send({ phone: 'x' })).status).toBe(400)
        await anon.post(`${AUTH}/staff-forgot-pin`).send({ phone: '9876500014' })
        const code = lastOtpFor('gone.staff@example.test')
        expect((await anon.post(`${AUTH}/staff-reset-pin`).send({ phone: '9876500014', code, newPin: '12' })).status).toBe(400)
        const wrong = code === '100000' ? '100001' : '100000'
        expect((await anon.post(`${AUTH}/staff-reset-pin`).send({ phone: '9876500014', code: wrong, newPin: '777888' })).status).toBe(400)
        await BranchStaff.deleteOne({ _id: staff._id })
        expect((await anon.post(`${AUTH}/staff-reset-pin`).send({ phone: '9876500014', code, newPin: '777888' })).status).toBe(404)
    })
})

describe('POST /admin/auth/logout', () => {
    it('clears the auth cookie', async () => {
        const res = await anon.post(`${AUTH}/logout`)
        expect(res.status).toBe(200)
        expect(res.headers['set-cookie'].join(';')).toMatch(/adminToken=;/)
    })

    it('uses Secure + SameSite=None behind HTTPS', async () => {
        const res = await anon.post(`${AUTH}/logout`).set('X-Forwarded-Proto', 'https')
        const cookie = res.headers['set-cookie'].join(';')
        expect(cookie).toMatch(/Secure/)
        expect(cookie).toMatch(/SameSite=None/i)
    })
})
