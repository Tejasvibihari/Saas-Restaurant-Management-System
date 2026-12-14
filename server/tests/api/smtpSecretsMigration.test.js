// One-time migration src/scripts/secureSmtpSecrets.js (BUG-014), run against the per-file test database.
// Old data is seeded straight into the collections, the way it looks before the fix.
import { describe, expect, it } from 'vitest'
import SuperAuditLog from '../../src/models/superAdmin/superAuditLog.model.js'
import SuperSetting from '../../src/models/superAdmin/superSetting.model.js'
import { formatReport, secureSmtpSecrets } from '../../src/scripts/secureSmtpSecrets.js'
import { decryptSecret } from '../../src/utils/secretBox.js'

const SECRET = 'old-plain-smtp-pass'

async function seedOldData() {
    await SuperSetting.collection.insertOne({ key: 'global', notifications: { smtp: { host: 'mail.x.test', user: 'u', pass: SECRET } } })
    const leaky = await SuperAuditLog.collection.insertOne({
        action: 'settings.update', category: 'settings', summary: 'Updated platform settings (notifications)',
        metadata: { sections: ['notifications'], payload: { notifications: { smtp: { host: 'mail.x.test', pass: SECRET } } } },
        createdAt: new Date(),
    })
    const clean = await SuperAuditLog.collection.insertOne({
        action: 'plan.update', category: 'plans', summary: 's', metadata: { updatedFields: ['pass'], pinLength: 6, pincode: '560001' }, createdAt: new Date(),
    })
    const noMeta = await SuperAuditLog.collection.insertOne({ action: 'x', category: 'system', summary: 's', metadata: null, createdAt: new Date() })
    return { leakyId: leaky.insertedId, cleanId: clean.insertedId, noMetaId: noMeta.insertedId }
}

describe('secureSmtpSecrets (BUG-014 migration)', () => {
    it('dry run reports plain password and leaky audit entries, changes nothing, prints no secret', async () => {
        const { leakyId } = await seedOldData()
        const before = JSON.stringify([await SuperSetting.collection.find().toArray(), await SuperAuditLog.collection.find().toArray()])
        const result = await secureSmtpSecrets()
        expect(result.settings).toEqual([expect.objectContaining({ state: 'plain', changed: false })])
        expect(result.auditLogs).toEqual({ ids: [String(leakyId)], changed: 0 })
        expect(JSON.stringify([await SuperSetting.collection.find().toArray(), await SuperAuditLog.collection.find().toArray()])).toBe(before)
        const report = formatReport(result, false)
        expect(report).toMatch(/PLAIN TEXT -> would encrypt/)
        expect(report).toMatch(/Dry run: nothing changed/)
        expect(report).not.toContain(SECRET)
    })

    it('--apply encrypts the password and scrubs only the secret values; a second run is a no-op', async () => {
        const { leakyId, cleanId } = await seedOldData()
        const cleanBefore = await SuperAuditLog.collection.findOne({ _id: cleanId })
        const result = await secureSmtpSecrets({ apply: true })
        expect(result.settings[0]).toMatchObject({ state: 'plain', changed: true })
        expect(result.auditLogs.changed).toBe(1)
        expect(formatReport(result, true)).not.toContain(SECRET)

        const smtp = (await SuperSetting.collection.findOne({ key: 'global' })).notifications.smtp
        expect(smtp.pass).toMatch(/^enc:v1:/)
        expect(decryptSecret(smtp.pass)).toBe(SECRET)
        expect(smtp).toMatchObject({ host: 'mail.x.test', user: 'u' })

        const leaky = await SuperAuditLog.collection.findOne({ _id: leakyId })
        expect(leaky.metadata).toEqual({ sections: ['notifications'], payload: { notifications: { smtp: { host: 'mail.x.test', pass: '[REDACTED]' } } } })
        expect(leaky.summary).toBe('Updated platform settings (notifications)')
        expect(await SuperAuditLog.collection.findOne({ _id: cleanId })).toEqual(cleanBefore)
        expect(await SuperAuditLog.countDocuments()).toBe(3)

        const again = await secureSmtpSecrets({ apply: true })
        expect(again.settings[0]).toMatchObject({ state: 'encrypted', changed: false })
        expect(again.auditLogs).toEqual({ ids: [], changed: 0 })
    })

    it('refuses to run without a valid key', async () => {
        const key = process.env.SETTINGS_ENCRYPTION_KEY
        process.env.SETTINGS_ENCRYPTION_KEY = ''
        try {
            await expect(secureSmtpSecrets()).rejects.toThrow(/SETTINGS_ENCRYPTION_KEY/)
        } finally {
            process.env.SETTINGS_ENCRYPTION_KEY = key
        }
    })
})
