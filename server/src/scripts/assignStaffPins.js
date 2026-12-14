/**
 * One-time migration (BUG-004): give a new random PIN to every staff member and branch manager who
 * has no PIN, or who still has the old built-in default PIN. Writes one CSV per restaurant so the
 * platform team can send each owner the new PINs to pass on to their staff.
 *
 * Never runs automatically. Usage (from server/):
 *   npm run migrate:staff-pins                     dry run: counts per restaurant, changes nothing
 *   npm run migrate:staff-pins -- --apply --out ./pin-migration
 *   options: --skip-old-default   only accounts with no PIN at all (skip the old-default check)
 *
 * The CSV files contain PINs in plain text: send them to owners over a private channel, then delete them.
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import bcrypt from 'bcrypt'
import mongoose from 'mongoose'
import Admin from '../models/admin/admin.model.js'
import Branch from '../models/admin/branch.model.js'
import BranchManager from '../models/admin/branchManager.model.js'
import BranchStaff from '../models/admin/branchStaff.model.js'
import { generateStaffPin } from '../modules/admin/staff/staffPin.js'

// The PIN every account created without one used to get. Kept only to find accounts still using it.
const LEGACY_DEFAULT_PIN = '801109'
const SALT_ROUNDS = 12

async function needsNewPin(account, includeOldDefault) {
    if (!account.pinHash) return 'no_pin'
    if (includeOldDefault && (await bcrypt.compare(LEGACY_DEFAULT_PIN, account.pinHash))) return 'old_default_pin'
    return null
}

/**
 * Finds the accounts that need a PIN and, when `apply` is true, sets a new random PIN on each.
 * Returns one entry per restaurant: { adminId, restaurantName, ownerName, ownerEmail, rows }, where each
 * row is { type, id, branchName, name, phone, email, role, reason, pin }. `pin` is set only when applied.
 */
export async function assignStaffPins({ apply = false, includeOldDefault = true } = {}) {
    const [staff, managers] = await Promise.all([
        BranchStaff.find({}).select('+pinHash'),
        BranchManager.find({ inviteStatus: { $ne: 'revoked' } }).select('+pinHash'),
    ])

    const found = []
    for (const [type, list] of [['staff', staff], ['manager', managers]]) {
        for (const account of list) {
            const reason = await needsNewPin(account, includeOldDefault)
            if (reason) found.push({ type, account, reason })
        }
    }
    if (found.length === 0) return []

    const branchIds = [...new Set(found.map((f) => String(f.account.branchId)))]
    const adminIds = [...new Set(found.map((f) => String(f.account.adminId)))]
    const [branches, admins] = await Promise.all([
        Branch.find({ _id: { $in: branchIds } }).select('name').lean(),
        Admin.find({ _id: { $in: adminIds } }).select('name email restaurant').lean(),
    ])
    const branchName = new Map(branches.map((b) => [String(b._id), b.name]))
    const adminById = new Map(admins.map((a) => [String(a._id), a]))

    const byRestaurant = new Map()
    for (const { type, account, reason } of found) {
        let pin = null
        if (apply) {
            pin = generateStaffPin()
            account.pinHash = await bcrypt.hash(pin, SALT_ROUNDS)
            await account.save()
        }
        const adminId = String(account.adminId)
        if (!byRestaurant.has(adminId)) {
            const owner = adminById.get(adminId)
            byRestaurant.set(adminId, {
                adminId,
                restaurantName: owner?.restaurant?.name || '',
                ownerName: owner?.name || '',
                ownerEmail: owner?.email || '',
                rows: [],
            })
        }
        byRestaurant.get(adminId).rows.push({
            type,
            id: String(account._id),
            branchName: branchName.get(String(account.branchId)) || '',
            name: account.name || '',
            phone: account.phone || '',
            email: account.email || '',
            role: account.role || type,
            reason,
            pin,
        })
    }
    return [...byRestaurant.values()]
}

// A leading = + - @ (or tab/CR) would make a spreadsheet run the cell as a formula.
function csvCell(value) {
    let text = String(value ?? '')
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

const slug = (text) => String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)

/** Writes one CSV per restaurant into `outDir`; returns the file paths. */
export async function writePinReports(restaurants, outDir) {
    await fs.mkdir(outDir, { recursive: true })
    const files = []
    for (const r of restaurants) {
        const header = ['Branch', 'Type', 'Role', 'Name', 'Phone', 'Email', 'New PIN']
        const lines = [
            `# ${csvCell(r.restaurantName || 'Restaurant')} | owner: ${csvCell(r.ownerName)} ${csvCell(r.ownerEmail)}`,
            header.join(','),
            ...r.rows.map((row) =>
                [row.branchName, row.type, row.role, row.name, row.phone, row.email, row.pin ?? ''].map(csvCell).join(','),
            ),
        ]
        const file = path.join(outDir, `${slug(r.restaurantName) || 'restaurant'}-${r.adminId}.csv`)
        await fs.writeFile(file, `${lines.join('\n')}\n`, { encoding: 'utf8', mode: 0o600 })
        files.push(file)
    }
    return files
}

async function main(argv) {
    const apply = argv.includes('--apply')
    const includeOldDefault = !argv.includes('--skip-old-default')
    const outIndex = argv.indexOf('--out')
    const outDir = path.resolve(outIndex >= 0 && argv[outIndex + 1] ? argv[outIndex + 1] : `pin-migration-${Date.now()}`)

    const { mongoUri } = await import('../config/env.js')
    await mongoose.connect(mongoUri)
    try {
        const restaurants = await assignStaffPins({ apply, includeOldDefault })
        const total = restaurants.reduce((n, r) => n + r.rows.length, 0)
        console.log(`${apply ? 'Updated' : 'Would update'} ${total} account(s) in ${restaurants.length} restaurant(s).`)
        for (const r of restaurants) {
            console.log(`  ${r.restaurantName || r.adminId}: ${r.rows.length}`)
        }
        if (!apply) {
            console.log('Dry run: nothing changed. Re-run with --apply to set new PINs and write the CSV files.')
            return
        }
        if (total > 0) {
            const files = await writePinReports(restaurants, outDir)
            console.log(`Wrote ${files.length} file(s) to ${outDir}`)
            console.log('These files contain PINs in plain text: share them privately, then delete them.')
        }
    } finally {
        await mongoose.disconnect()
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
    main(process.argv.slice(2)).catch((error) => {
        console.error(error)
        process.exitCode = 1
    })
}
