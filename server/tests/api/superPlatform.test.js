// Super admin: features, plans, platform settings, premium AI PIN, app releases (+ public version check), audit logs.
import mongoose from 'mongoose'
import { describe, expect, it } from 'vitest'
import Feature from '../../src/models/superAdmin/features.model.js'
import Plan from '../../src/models/superAdmin/plans.model.js'
import SuperAuditLog from '../../src/models/superAdmin/superAuditLog.model.js'
import SuperSetting from '../../src/models/superAdmin/superSetting.model.js'
import { recordSuperAuditLog } from '../../src/modules/superAdmin/auditLogs/superAuditLogs.service.js'
import { decryptSecret } from '../../src/utils/secretBox.js'
import { anon, asSuper, asUser } from '../helpers/api.js'
import { createFeature, createPlan, createRestaurant, createSuperAdmin } from '../helpers/factories.js'

const S = '/super-admin'
const fakeId = () => String(new mongoose.Types.ObjectId())
const lastAudit = () => SuperAuditLog.findOne().sort({ createdAt: -1, _id: -1 })

describe('auth guard on every super admin area', () => {
    it.each(['features', 'plans', 'settings', 'settings/ai-pin', 'app-releases', 'audit-logs', 'dashboard', 'support/threads', 'users'])(
        '/%s: 401 without the cookie, 401 with an owner token',
        async (area) => {
            const { token } = await createRestaurant()
            expect((await anon.get(`${S}/${area}`)).status).toBe(401)
            expect((await asUser(token).get(`${S}/${area}`)).status).toBe(401)
        },
    )
})

describe('/super-admin/features', () => {
    it('create → list (filters) → get → update → delete, with audit entries', async () => {
        const { token, superAdmin } = await createSuperAdmin()
        const c = await asSuper(token).post(`${S}/features`).send({ key: 'QR_Ordering', name: 'QR ordering', category: 'service' })
        expect(c.status).toBe(201)
        expect(c.body.feature).toMatchObject({ key: 'qr_ordering', valueType: 'boolean', isActive: true })
        expect(await lastAudit()).toMatchObject({ action: 'feature.create', category: 'features' })
        expect(String((await lastAudit()).actorId)).toBe(String(superAdmin._id))

        await asSuper(token).post(`${S}/features`).send({ key: 'max_tables', name: 'Tables', valueType: 'limit', unit: 'tables', category: 'branch' })
        expect((await asSuper(token).get(`${S}/features`)).body.count).toBe(2)
        expect((await asSuper(token).get(`${S}/features?valueType=limit`)).body.count).toBe(1)
        expect((await asSuper(token).get(`${S}/features?category=nope`)).status).toBe(400)

        const id = c.body.feature._id ?? c.body.feature.id
        expect((await asSuper(token).get(`${S}/features/${id}`)).body.feature.key).toBe('qr_ordering')
        const u = await asSuper(token).patch(`${S}/features/${id}`).send({ name: 'QR ordering v2', isActive: false })
        expect(u.body.feature).toMatchObject({ name: 'QR ordering v2', isActive: false })
        expect((await asSuper(token).delete(`${S}/features/${id}`)).status).toBe(200)
        expect((await asSuper(token).get(`${S}/features/${id}`)).status).toBe(404)
    })

    it.each([
        [{ name: 'x' }, /key/],
        [{ key: '1bad', name: 'x' }, /must start with a letter/],
        [{ key: 'ok_key' }, /name/],
        [{ key: 'ok_key', name: 'x', valueType: 'string' }, /valueType/],
        [{ key: 'ok_key', name: 'x', unit: 'pcs' }, /only allowed on "limit"/],
        [{ key: 'ok_key', name: 'x', dependsOn: ['ghost'] }, /unknown feature/],
        [{ key: 'ok_key', name: 'x', dependsOn: ['ok_key'] }, /itself/],
        [{ key: 'ok_key', name: 'x', isActive: 'yes' }, /true or false/],
        [{ key: 'ok_key', name: 'x', sortOrder: 1.5 }, /whole number/],
        [{ key: 'ok_key', name: 'x', hacker: true }, /hacker/],
    ])('400 for %j', async (body, msg) => {
        const { token } = await createSuperAdmin()
        const res = await asSuper(token).post(`${S}/features`).send(body)
        expect(res.status).toBe(400)
        expect(res.body.message).toMatch(msg)
    })

    it('409 duplicate key; key/valueType are immutable; circular dependencies are refused', async () => {
        const { token } = await createSuperAdmin()
        const a = await createFeature({ key: 'feat_a' })
        const b = await createFeature({ key: 'feat_b', dependsOn: ['feat_a'] })
        expect((await asSuper(token).post(`${S}/features`).send({ key: 'feat_a', name: 'dup' })).status).toBe(409)
        expect((await asSuper(token).patch(`${S}/features/${a._id}`).send({ key: 'other' })).status).toBe(400)
        expect((await asSuper(token).patch(`${S}/features/${a._id}`).send({ valueType: 'limit' })).status).toBe(400)
        expect((await asSuper(token).patch(`${S}/features/${a._id}`).send({})).status).toBe(400)
        const loop = await asSuper(token).patch(`${S}/features/${a._id}`).send({ dependsOn: ['feat_b'] })
        expect(loop.status).toBe(400)
        expect(loop.body.message).toMatch(/Circular dependency/)
        // deletion is blocked while something depends on it or a plan uses it
        expect((await asSuper(token).delete(`${S}/features/${a._id}`)).status).toBe(409)
        await createPlan({ features: [{ feature: b._id, enabled: true }] })
        expect((await asSuper(token).delete(`${S}/features/${b._id}`)).status).toBe(409)
    })

    it('POST /bulk imports, skips existing keys, and overwrites on request', async () => {
        const { token } = await createSuperAdmin()
        await createFeature({ key: 'existing', name: 'Old' })
        const r1 = await asSuper(token).post(`${S}/features/bulk`).send({ features: [{ key: 'existing', name: 'New' }, { key: 'fresh', name: 'Fresh' }] })
        expect(r1.status).toBe(201)
        expect(r1.body).toMatchObject({ created: ['fresh'], skipped: ['existing'] })
        const r2 = await asSuper(token).post(`${S}/features/bulk`).send({ overwrite: true, features: [{ key: 'existing', name: 'New' }] })
        expect(r2.status).toBe(200)
        expect((await Feature.findOne({ key: 'existing' })).name).toBe('New')
        expect((await asSuper(token).post(`${S}/features/bulk`).send({ features: [] })).status).toBe(400)
        expect((await asSuper(token).post(`${S}/features/bulk`).send({ features: [{ key: 'dupe', name: 'a' }, { key: 'dupe', name: 'b' }] })).status).toBe(400)
    })

    it('400 / 404 for bad and unknown ids', async () => {
        const { token } = await createSuperAdmin()
        expect((await asSuper(token).get(`${S}/features/nope`)).status).toBe(400)
        expect((await asSuper(token).get(`${S}/features/${fakeId()}`)).status).toBe(404)
    })
})

describe('/super-admin/plans', () => {
    it('creates a plan with features by id or key, auto slug, and lists it', async () => {
        const { token } = await createSuperAdmin()
        const qr = await createFeature({ key: 'qr_ordering', name: 'QR' })
        await createFeature({ key: 'max_tables', name: 'Tables', valueType: 'limit' })
        const res = await asSuper(token).post(`${S}/plans`).send({
            name: 'Growth Plan',
            pricing: { monthly: 999, yearly: 9999 },
            features: [{ feature: String(qr._id) }, { feature: 'max_tables', limit: 20 }],
        })
        expect(res.status).toBe(201)
        expect(res.body.plan).toMatchObject({ name: 'Growth Plan', slug: 'growth-plan' })
        expect(res.body.plan.features.map((f) => f.feature.key)).toEqual(['qr_ordering', 'max_tables'])
        expect(res.body.plan.features[1].limit).toBe(20)
        const list = await asSuper(token).get(`${S}/plans?search=growth`)
        expect(list.body.plans ?? list.body).toBeTruthy()
        expect(JSON.stringify(list.body)).toMatch(/growth-plan/)
    })

    it.each([
        [{ name: '' }, /name/],
        [{ name: 'P', slug: 'Bad Slug' }, /slug/],
        [{ name: 'P', currency: 'RUPEES' }, /currency/],
        [{ name: 'P', pricing: { weekly: 1 } }, /Unknown pricing/],
        [{ name: 'P', pricing: { monthly: -1 } }, /0 or more/],
        [{ name: 'P', trialDays: 400 }, /trialDays/],
        [{ name: 'P', features: 'all' }, /must be a list/],
        [{ name: 'P', features: [{ feature: 'ghost' }] }, /Unknown feature/],
        [{ name: 'P', foo: 1 }, /foo/],
    ])('400 for %j', async (body, msg) => {
        const { token } = await createSuperAdmin()
        const res = await asSuper(token).post(`${S}/plans`).send(body)
        expect(res.status).toBe(400)
        expect(res.body.message).toMatch(msg)
    })

    it('feature rules: limits, duplicates, inactive features and dependencies', async () => {
        const { token } = await createSuperAdmin()
        await createFeature({ key: 'base', name: 'Base' })
        await createFeature({ key: 'addon', name: 'Addon', dependsOn: ['base'] })
        await createFeature({ key: 'lim', name: 'Lim', valueType: 'limit' })
        await createFeature({ key: 'retired', name: 'Retired', isActive: false })
        const post = (features) => asSuper(token).post(`${S}/plans`).send({ name: 'P', slug: `p-${Math.random().toString(36).slice(2, 8)}`, features })
        expect((await post([{ feature: 'base', limit: 5 }])).body.message).toMatch(/does not take a limit/)
        expect((await post([{ feature: 'lim' }])).body.message).toMatch(/needs a "limit"/)
        expect((await post([{ feature: 'lim', limit: -1 }])).status).toBe(400)
        expect((await post([{ feature: 'base' }, { feature: 'base' }])).body.message).toMatch(/more than once/)
        expect((await post([{ feature: 'retired' }])).body.message).toMatch(/inactive/)
        expect((await post([{ feature: 'addon' }])).body.message).toMatch(/requires "base"/)
        expect((await post([{ feature: 'addon' }, { feature: 'base' }, { feature: 'lim', limit: null }])).status).toBe(201)
    })

    it('409 duplicate slug; update and delete; the default plan is protected', async () => {
        const { token } = await createSuperAdmin()
        const plan = await createPlan({ slug: 'starter' })
        expect((await asSuper(token).post(`${S}/plans`).send({ name: 'Starter' })).status).toBe(409)
        const u = await asSuper(token).patch(`${S}/plans/${plan._id}`).send({ pricing: { monthly: 199 }, isFeatured: true })
        expect(u.body.plan).toMatchObject({ isFeatured: true, pricing: expect.objectContaining({ monthly: 199 }) })
        expect((await asSuper(token).patch(`${S}/plans/${plan._id}`).send({})).status).toBe(400)

        await SuperSetting.getSettings()
        await SuperSetting.updateOne({ key: 'global' }, { 'onboarding.defaultPlanId': plan._id })
        expect((await asSuper(token).patch(`${S}/plans/${plan._id}`).send({ isActive: false })).status).toBe(409)
        expect((await asSuper(token).delete(`${S}/plans/${plan._id}`)).status).toBe(409)
        await SuperSetting.updateOne({ key: 'global' }, { 'onboarding.defaultPlanId': null })
        expect((await asSuper(token).delete(`${S}/plans/${plan._id}`)).status).toBe(200)
        expect(await Plan.exists({ _id: plan._id })).toBeNull()
        expect((await asSuper(token).get(`${S}/plans/${plan._id}`)).status).toBe(404)
    })
})

describe('/super-admin/settings', () => {
    it('404 before creation, POST creates once (409 after), GET returns them', async () => {
        const { token } = await createSuperAdmin()
        expect((await asSuper(token).get(`${S}/settings`)).status).toBe(404)
        expect((await asSuper(token).post(`${S}/settings`).send({ general: { platformName: 'BillSettle' } })).status).toBe(201)
        expect((await asSuper(token).post(`${S}/settings`).send({})).status).toBe(409)
        expect((await asSuper(token).get(`${S}/settings`)).body.settings.general.platformName).toBe('BillSettle')
    })

    it('PATCH updates nested fields and writes an audit entry', async () => {
        const { token } = await createSuperAdmin()
        await SuperSetting.getSettings()
        const res = await asSuper(token).patch(`${S}/settings`).send({ general: { supportEmail: 'help@x.test' }, security: { pinLength: 6 } })
        expect(res.status).toBe(200)
        expect(res.body.settings.general.supportEmail).toBe('help@x.test')
        expect(await lastAudit()).toMatchObject({ action: 'settings.update' })
    })

    it.each([
        [{}, /At least one/],
        [{ secrets: { a: 1 } }, /Unknown settings section/],
        [{ general: { nope: 1 } }, /Unknown setting field/],
        [{ general: 'x' }, /must be an object/],
        [{ security: { pinLength: 5 } }, /Invalid value/],
        [{ general: { timeFormat: '13h' } }, /Invalid value/],
        [{ payments: { mode: 'prod' } }, /Invalid value/],
    ])('400 for %j', async (body, msg) => {
        const { token } = await createSuperAdmin()
        await SuperSetting.getSettings()
        const res = await asSuper(token).patch(`${S}/settings`).send(body)
        expect(res.status).toBe(400)
        expect(res.body.message).toMatch(msg)
    })

    // BUG-014 (FIXED): the SMTP password is encrypted at rest, never returned, and never in the audit log.
    it('BUG-014: the SMTP password is not copied into the audit log', async () => {
        const { token } = await createSuperAdmin()
        await SuperSetting.getSettings()
        await asSuper(token).patch(`${S}/settings`).send({ notifications: { smtp: { pass: 'hunter2-smtp-secret' } } })
        const log = await lastAudit()
        expect(JSON.stringify(log.metadata)).not.toContain('hunter2-smtp-secret')
    })

    it('BUG-014: the password is stored encrypted and never returned; the response says whether one is saved', async () => {
        const { token } = await createSuperAdmin()
        await SuperSetting.getSettings()
        const res = await asSuper(token).patch(`${S}/settings`).send({ notifications: { smtp: { host: 'mail.x.test', user: 'u', pass: 'hunter2-smtp-secret' } } })
        expect(res.status).toBe(200)
        expect(JSON.stringify(res.body)).not.toContain('hunter2')
        expect(res.body.settings.notifications.smtp).toMatchObject({ host: 'mail.x.test', pass: '', passSet: true })
        const raw = await SuperSetting.collection.findOne({ key: 'global' })
        expect(raw.notifications.smtp.pass).toMatch(/^enc:v1:/)
        expect(decryptSecret(raw.notifications.smtp.pass)).toBe('hunter2-smtp-secret')
        const got = await asSuper(token).get(`${S}/settings`)
        expect(JSON.stringify(got.body)).not.toContain('hunter2')
        expect(got.body.settings.notifications.smtp.passSet).toBe(true)
        expect(JSON.stringify(await SuperAuditLog.find().lean())).not.toContain('hunter2')
    })

    it('BUG-014: an empty password keeps the saved one (and the other SMTP fields); null clears it', async () => {
        const { token } = await createSuperAdmin()
        await SuperSetting.getSettings()
        await asSuper(token).patch(`${S}/settings`).send({ notifications: { smtp: { host: 'mail.x.test', user: 'u', pass: 'keep-me' } } })
        const before = (await SuperSetting.collection.findOne({ key: 'global' })).notifications.smtp.pass

        expect((await asSuper(token).patch(`${S}/settings`).send({ notifications: { smtp: { pass: '' } } })).status).toBe(200)
        expect((await asSuper(token).patch(`${S}/settings`).send({ notifications: { smtp: { pass: '   ' }, fromName: 'Plat' } })).status).toBe(200)
        let smtp = (await SuperSetting.collection.findOne({ key: 'global' })).notifications.smtp
        expect(smtp).toMatchObject({ host: 'mail.x.test', user: 'u', pass: before })

        expect((await asSuper(token).patch(`${S}/settings`).send({ notifications: { smtp: { pass: 42 } } })).status).toBe(400)

        const cleared = await asSuper(token).patch(`${S}/settings`).send({ notifications: { smtp: { pass: null } } })
        expect(cleared.body.settings.notifications.smtp.passSet).toBe(false)
        smtp = (await SuperSetting.collection.findOne({ key: 'global' })).notifications.smtp
        expect(smtp).toMatchObject({ host: 'mail.x.test', user: 'u', pass: '' })
        expect((await lastAudit()).metadata.payload.notifications.smtp.pass).toBeNull()
    })

    it('BUG-014: every audit action redacts secret keys (exact names) but keeps look-alike fields', async () => {
        const { superAdmin } = await createSuperAdmin()
        await recordSuperAuditLog({ actor: superAdmin, action: 'user.subscription_update', summary: 's', metadata: { planId: 'p1', features: [{ key: 'k', apiKey: 'ak-123' }], token: 'tok-123', pinLength: 6, pincode: '560001' } })
        const log = await lastAudit()
        expect(log.metadata).toEqual({ planId: 'p1', features: [{ key: 'k', apiKey: '[REDACTED]' }], token: '[REDACTED]', pinLength: 6, pincode: '560001' })
    })

    it('AI PIN: set (6 digits only), status never exposes the hash, clear', async () => {
        const { token } = await createSuperAdmin()
        expect((await asSuper(token).get(`${S}/settings/ai-pin`)).body).toMatchObject({ pinSet: false, pinLength: 6 })
        expect((await asSuper(token).put(`${S}/settings/ai-pin`).send({ pin: '12345' })).status).toBe(400)
        expect((await asSuper(token).put(`${S}/settings/ai-pin`).send({ pin: 'abcdef' })).status).toBe(400)
        const set = await asSuper(token).put(`${S}/settings/ai-pin`).send({ pin: '654321' })
        expect(set.body.pinSet).toBe(true)
        expect(JSON.stringify(set.body)).not.toMatch(/\$2[aby]\$/)
        expect(await lastAudit()).toMatchObject({ action: 'settings.aiPin.set' })
        expect((await asSuper(token).delete(`${S}/settings/ai-pin`)).body.pinSet).toBe(false)
    })
})

describe('/super-admin/app-releases and the public version check', () => {
    const release = (over = {}) => ({ platform: 'android', version: '1.2.0', updateType: 'optional', storeUrl: 'https://play.google.com/store/apps/details?id=x', ...over })

    it('CRUD with validation and duplicate protection', async () => {
        const { token } = await createSuperAdmin()
        const c = await asSuper(token).post(`${S}/app-releases`).send(release({ title: 'Faster', buildNumber: 12 }))
        expect(c.status).toBe(201)
        expect(c.body.release).toMatchObject({ app: 'admin', version: '1.2.0', buildNumber: 12 })
        const id = c.body.release._id
        expect((await asSuper(token).post(`${S}/app-releases`).send(release())).status).toBe(409)
        expect((await asSuper(token).get(`${S}/app-releases?platform=android`)).body.count).toBe(1)
        expect((await asSuper(token).get(`${S}/app-releases?platform=windows`)).status).toBe(400)
        expect((await asSuper(token).patch(`${S}/app-releases/${id}`).send({ updateType: 'force' })).body.release.updateType).toBe('force')
        expect((await asSuper(token).get(`${S}/app-releases/${id}`)).status).toBe(200)
        expect((await asSuper(token).delete(`${S}/app-releases/${id}`)).status).toBe(200)
        expect((await asSuper(token).get(`${S}/app-releases/${id}`)).status).toBe(404)
    })

    it.each([
        [{ version: 'one.two' }],
        [{ version: '1.2.0-beta' }],
        [{ platform: 'windows' }],
        [{ updateType: 'maybe' }],
        [{ storeUrl: 'javascript:alert(1)' }],
        [{ storeUrl: 'ftp://files.test/app.apk' }],
        [{ buildNumber: -1 }],
        [{ app: 'Admin App' }],
        [{ releasedAt: 'not a date' }],
        [{ isActive: 'yes' }],
    ])('400 for %j', async (over) => {
        const { token } = await createSuperAdmin()
        expect((await asSuper(token).post(`${S}/app-releases`).send(release(over))).status).toBe(400)
    })

    it('public check: none / optional / force, build numbers, future and inactive releases ignored', async () => {
        const { token } = await createSuperAdmin()
        const add = (over) => asSuper(token).post(`${S}/app-releases`).send(release(over))
        await add({ version: '1.0.0', updateType: 'force' })
        await add({ version: '1.1.0', buildNumber: 5 })
        await add({ version: '9.0.0', releasedAt: new Date(Date.now() + 86400000).toISOString() })
        await add({ version: '8.0.0', isActive: false })
        const check = (q) => anon.get(`/public/app-version/check?${q}`)

        const upToDate = await check('platform=android&version=1.1.0&build=5')
        expect(upToDate.body).toMatchObject({ status: 'none', updateAvailable: false, latestVersion: '1.1.0' })
        expect(upToDate.headers['cache-control']).toBe('no-store')

        const optional = await check('platform=android&version=1.0.0')
        expect(optional.body).toMatchObject({ status: 'optional', forceUpdate: false, minimumSupportedVersion: '1.0.0' })
        expect(optional.body.releases.map((r) => r.version)).toEqual(['1.1.0'])

        expect((await check('platform=android&version=1.1.0&build=4')).body.status).toBe('optional')
        expect((await check('platform=android&version=0.9')).body.status).toBe('force')
        expect((await check('platform=ios&version=0.1.0')).body.status).toBe('none')
        expect((await check('platform=android&version=0.9&app=waiter')).body.status).toBe('none')
    })

    it('public check validation and rate limit (60/min)', async () => {
        expect((await anon.get('/public/app-version/check?platform=android')).status).toBe(400)
        expect((await anon.get('/public/app-version/check?platform=web&version=1.0.0')).status).toBe(400)
        expect((await anon.get('/public/app-version/check?platform=android&version=abc')).status).toBe(400)
        expect((await anon.get('/public/app-version/check?platform=android&version=1.0.0&build=x')).status).toBe(400)
        // the 4 rejected requests above count towards the same 60/min budget
        let last
        for (let i = 0; i < 56; i += 1) last = await anon.get('/public/app-version/check?platform=android&version=1.0.0')
        expect(last.status).toBe(200)
        expect((await anon.get('/public/app-version/check?platform=android&version=1.0.0')).status).toBe(429)
    })
})

describe('/super-admin/audit-logs', () => {
    async function seedLogs(superAdmin) {
        await recordSuperAuditLog({ actor: superAdmin, action: 'user.delete', category: 'users', severity: 'critical', targetLabel: 'Old Cafe', summary: 'Deleted Old Cafe' })
        await recordSuperAuditLog({ actor: superAdmin, action: 'plan.update', category: 'plans', summary: 'Changed price, "quoted", and more' })
        await recordSuperAuditLog({ actor: superAdmin, action: 'settings.update', category: 'settings', summary: 'Settings' })
    }

    it('lists with filters, pagination and search; gets one', async () => {
        const { token, superAdmin } = await createSuperAdmin()
        await seedLogs(superAdmin)
        const all = await asSuper(token).get(`${S}/audit-logs?limit=2`)
        expect(all.status).toBe(200)
        expect(all.body.logs).toHaveLength(2)
        expect(all.body.pagination).toMatchObject({ total: 3, totalPages: 2 })
        expect((await asSuper(token).get(`${S}/audit-logs?severity=critical`)).body.logs).toHaveLength(1)
        expect((await asSuper(token).get(`${S}/audit-logs?category=plans`)).body.logs).toHaveLength(1)
        expect((await asSuper(token).get(`${S}/audit-logs?search=old cafe`)).body.logs).toHaveLength(1)
        expect((await asSuper(token).get(`${S}/audit-logs?search=.*`)).body.logs).toHaveLength(0)
        expect((await asSuper(token).get(`${S}/audit-logs?fromDate=2030-01-01`)).body.logs).toHaveLength(0)
        const one = all.body.logs[0]
        expect((await asSuper(token).get(`${S}/audit-logs/${one.id}`)).body.log.action).toBe(one.action)
        expect((await asSuper(token).get(`${S}/audit-logs/nope`)).status).toBe(400)
        expect((await asSuper(token).get(`${S}/audit-logs/${fakeId()}`)).status).toBe(404)
    })

    it('exports CSV with escaped quotes and commas', async () => {
        const { token, superAdmin } = await createSuperAdmin()
        await seedLogs(superAdmin)
        const res = await asSuper(token).get(`${S}/audit-logs/export`)
        expect(res.status).toBe(200)
        expect(res.headers['content-type']).toMatch(/text\/csv/)
        expect(res.headers['content-disposition']).toMatch(/attachment; filename="super-audit-logs-\d{4}-\d{2}-\d{2}\.csv"/)
        const lines = res.text.split('\r\n')
        expect(lines[0]).toMatch(/^Timestamp,Actor Name/)
        expect(lines).toHaveLength(4)
        expect(res.text).toContain('"Changed price, ""quoted"", and more"')
    })

    // BUG-015 (FIXED): cells that start with = + - @ are prefixed with ' so spreadsheets show them as text.
    // Restaurant names are chosen by restaurant owners and end up in targetLabel.
    it('BUG-015: a restaurant name like =HYPERLINK(...) is neutralised in the CSV export', async () => {
        const { token, superAdmin } = await createSuperAdmin()
        await recordSuperAuditLog({ actor: superAdmin, action: 'user.status_update', targetLabel: '=HYPERLINK("http://evil.test","Click")', summary: 's' })
        const res = await asSuper(token).get(`${S}/audit-logs/export`)
        const row = res.text.split('\r\n')[1]
        expect(row).not.toMatch(/,"?=HYPERLINK/)
        expect(row).toContain(`"'=HYPERLINK(""http://evil.test"",""Click"")"`)
    })

    it('BUG-015: every formula start character is neutralised in every text column', async () => {
        const { token, superAdmin } = await createSuperAdmin()
        await recordSuperAuditLog({ actor: superAdmin, action: 'user.status_update', targetLabel: '+cmd', summary: '@SUM(A1)' })
        await recordSuperAuditLog({ actor: superAdmin, action: 'user.status_update', targetLabel: '-2+3', summary: '\t=1+1' })
        const text = (await asSuper(token).get(`${S}/audit-logs/export`)).text
        for (const cell of ["'+cmd", "'@SUM(A1)", "'-2+3", "'=1+1"]) expect(text).toContain(cell)
        expect(text).not.toMatch(/(^|,)[=+\-@\t]/m)
    })

    it('escapeCsvCell leaves ordinary values alone', async () => {
        const { escapeCsvCell } = await import('../../src/modules/superAdmin/auditLogs/superAuditLogs.service.js')
        expect(escapeCsvCell('Spice Route')).toBe('Spice Route')
        expect(escapeCsvCell('a=b')).toBe('a=b')
        expect(escapeCsvCell(null)).toBe('')
        expect(escapeCsvCell('=1,2')).toBe(`"'=1,2"`)
        expect(escapeCsvCell('\t=1')).toBe(`'\t=1`)
    })

    it('recordSuperAuditLog never throws (bad input is stored with safe defaults)', async () => {
        const entry = await recordSuperAuditLog({ action: 'x'.repeat(200), category: 'weird', severity: 'apocalyptic', summary: '' })
        expect(entry).toMatchObject({ category: 'system', severity: 'info', actorName: 'Super Admin' })
        expect(entry.action).toHaveLength(100)
    })
})
