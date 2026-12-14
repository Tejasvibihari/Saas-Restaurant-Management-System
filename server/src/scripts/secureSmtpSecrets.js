/**
 * One-time migration (BUG-014). NOT run automatically. Dry run by default: changes nothing.
 *
 *   npm run migrate:smtp-secrets             # report only
 *   npm run migrate:smtp-secrets -- --apply  # encrypt + scrub
 *
 * Step A: the platform SMTP password in super_settings is encrypted if it is still plain text.
 * Step B: secrets already copied into super_audit_logs metadata (mainly old "settings.update"
 *         payloads) are replaced with "[REDACTED]". Only those values change; no entry is deleted.
 *
 * The output contains counts and document ids only, never a password or any part of one.
 * Safe to run more than once: encrypted / redacted values are skipped.
 */
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import mongoose from 'mongoose'
import SuperAuditLog from '../models/superAdmin/superAuditLog.model.js'
import SuperSetting from '../models/superAdmin/superSetting.model.js'
import { containsSecrets, redactSecrets } from '../utils/redactSecrets.js'
import { encryptSecret, isEncryptedSecret, isValidEncryptionKey } from '../utils/secretBox.js'

/** Returns { settings: { id, state: 'none'|'empty'|'encrypted'|'plain', changed }, auditLogs: { ids, changed } }. */
export async function secureSmtpSecrets({ apply = false } = {}) {
    if (!isValidEncryptionKey(process.env.SETTINGS_ENCRYPTION_KEY)) {
        throw new Error('SETTINGS_ENCRYPTION_KEY must be set to 64 hex characters before running this script.')
    }

    // Step A: settings (read raw, so no schema default or JSON masking gets in the way)
    const settingsDocs = await SuperSetting.collection
        .find({}, { projection: { 'notifications.smtp.pass': 1 } })
        .toArray()
    const settings = []
    for (const doc of settingsDocs) {
        const pass = doc.notifications?.smtp?.pass
        const state = !pass ? 'empty' : isEncryptedSecret(pass) ? 'encrypted' : 'plain'
        let changed = false
        if (state === 'plain' && apply) {
            const res = await SuperSetting.collection.updateOne(
                { _id: doc._id, 'notifications.smtp.pass': pass },
                { $set: { 'notifications.smtp.pass': encryptSecret(pass) } },
            )
            changed = res.modifiedCount === 1
        }
        settings.push({ id: String(doc._id), state, changed })
    }

    // Step B: audit log metadata
    const ids = []
    let changed = 0
    const cursor = SuperAuditLog.collection.find(
        { metadata: { $type: 'object' } },
        { projection: { metadata: 1 } },
    )
    for await (const entry of cursor) {
        if (!containsSecrets(entry.metadata)) continue
        ids.push(String(entry._id))
        if (apply) {
            const res = await SuperAuditLog.collection.updateOne(
                { _id: entry._id },
                { $set: { metadata: redactSecrets(entry.metadata) } },
            )
            changed += res.modifiedCount
        }
    }

    return { settings, auditLogs: { ids, changed } }
}

export function formatReport({ settings, auditLogs }, apply) {
    const lines = []
    if (settings.length === 0) lines.push('Settings: no platform settings document.')
    for (const s of settings) {
        const what = { empty: 'no SMTP password saved', encrypted: 'already encrypted', plain: 'PLAIN TEXT' }[s.state]
        lines.push(`Settings ${s.id}: ${what}${s.state === 'plain' ? (apply ? (s.changed ? ' -> encrypted' : ' -> not changed (it changed meanwhile, run again)') : ' -> would encrypt') : ''}`)
    }
    lines.push(`Audit log entries holding a secret: ${auditLogs.ids.length}${apply ? `, scrubbed: ${auditLogs.changed}` : ''}`)
    for (const id of auditLogs.ids) lines.push(`  - ${id}`)
    lines.push(apply ? 'Done.' : 'Dry run: nothing changed. Re-run with --apply to encrypt and scrub.')
    return lines.join('\n')
}

async function main(argv) {
    const apply = argv.includes('--apply')
    const { mongoUri } = await import('../config/env.js')
    await mongoose.connect(mongoUri)
    try {
        console.log(formatReport(await secureSmtpSecrets({ apply }), apply))
    } finally {
        await mongoose.disconnect()
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
    main(process.argv.slice(2)).catch((error) => {
        console.error(error.message)
        process.exitCode = 1
    })
}
