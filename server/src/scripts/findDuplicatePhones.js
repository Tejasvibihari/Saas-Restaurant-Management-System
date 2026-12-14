/**
 * Report only (BUG-005): lists staff and branch-manager accounts that share a login mobile number,
 * compared the way login compares them (last 10 digits). Changes nothing.
 *
 * Usage (from server/):  npm run report:duplicate-phones
 *
 * For each group, one person cannot sign in (login picks one account). Fix each group by hand:
 * change or remove the extra account in the admin panel.
 */
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import mongoose from 'mongoose'
import Admin from '../models/admin/admin.model.js'
import Branch from '../models/admin/branch.model.js'
import BranchManager from '../models/admin/branchManager.model.js'
import BranchStaff from '../models/admin/branchStaff.model.js'
import { phoneKey } from '../modules/admin/staff/phoneMatch.js'

/** Returns [{ key, accounts: [{ type, id, name, phone, adminId, restaurantName, branchName, status }] }]. */
export async function findDuplicatePhoneAccounts() {
    const [staff, managers] = await Promise.all([
        BranchStaff.find({ phone: { $nin: [null, ''] } }).select('adminId branchId name phone status').lean(),
        BranchManager.find({ phone: { $nin: [null, ''] }, inviteStatus: { $ne: 'revoked' } })
            .select('adminId branchId name phone status')
            .lean(),
    ])

    const groups = new Map()
    for (const [type, list] of [['staff', staff], ['manager', managers]]) {
        for (const account of list) {
            const key = phoneKey(account.phone)
            if (!key) continue
            if (!groups.has(key)) groups.set(key, [])
            groups.get(key).push({ type, ...account })
        }
    }
    const duplicates = [...groups.entries()].filter(([, accounts]) => accounts.length > 1)
    if (duplicates.length === 0) return []

    const all = duplicates.flatMap(([, accounts]) => accounts)
    const [admins, branches] = await Promise.all([
        Admin.find({ _id: { $in: [...new Set(all.map((a) => String(a.adminId)))] } }).select('restaurant').lean(),
        Branch.find({ _id: { $in: [...new Set(all.map((a) => String(a.branchId)))] } }).select('name').lean(),
    ])
    const restaurantName = new Map(admins.map((a) => [String(a._id), a.restaurant?.name || '']))
    const branchName = new Map(branches.map((b) => [String(b._id), b.name || '']))

    return duplicates
        .map(([key, accounts]) => ({
            key,
            accounts: accounts.map((a) => ({
                type: a.type,
                id: String(a._id),
                name: a.name || '',
                phone: a.phone,
                adminId: String(a.adminId),
                restaurantName: restaurantName.get(String(a.adminId)) || '',
                branchName: branchName.get(String(a.branchId)) || '',
                status: a.status || '',
            })),
        }))
        .sort((x, y) => x.key.localeCompare(y.key))
}

async function main() {
    const { mongoUri } = await import('../config/env.js')
    await mongoose.connect(mongoUri)
    try {
        const groups = await findDuplicatePhoneAccounts()
        if (groups.length === 0) {
            console.log('No duplicate staff/manager mobile numbers found.')
            return
        }
        console.log(`${groups.length} mobile number(s) are shared by more than one account (report only, nothing changed):\n`)
        for (const group of groups) {
            console.log(`…${group.key.slice(-4)} (${group.accounts.length} accounts)`)
            for (const a of group.accounts) {
                console.log(`  - ${a.type.padEnd(7)} ${a.id}  ${a.name}  ${a.phone}  ${a.restaurantName} / ${a.branchName}  [${a.status}]`)
            }
        }
    } finally {
        await mongoose.disconnect()
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
    main().catch((error) => {
        console.error(error)
        process.exitCode = 1
    })
}
