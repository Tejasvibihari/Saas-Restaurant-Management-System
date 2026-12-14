// One-time migration script src/scripts/assignStaffPins.js (BUG-004 follow-up), run against the
// per-file test database. The CLI part (connects to MONGODB_URI) is never run here.
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import bcrypt from 'bcrypt'
import { describe, expect, it } from 'vitest'
import BranchManager from '../../src/models/admin/branchManager.model.js'
import BranchStaff from '../../src/models/admin/branchStaff.model.js'
import { assignStaffPins, writePinReports } from '../../src/scripts/assignStaffPins.js'
import { anon } from '../helpers/api.js'
import { createBranch, createManager, createRestaurant, createStaff, PIN, uniqPhone } from '../helpers/factories.js'

const staffLogin = async (phone, pin) => (await anon.post('/admin/auth/staff-login').send({ phone, pin })).status

async function seed() {
    const A = await createRestaurant({ restaurantName: 'Spice Route' })
    const B = await createRestaurant({ restaurantName: 'Dosa Hut' })
    const bBranch2 = await createBranch(B.admin, { managerType: 'assigned', name: 'Second' })

    const noPin = await createStaff(A.admin, A.branch, { name: 'No Pin', phone: uniqPhone() })
    await BranchStaff.updateOne({ _id: noPin.staff._id }, { $unset: { pinHash: 1 } })
    const oldDefault = await createStaff(A.admin, A.branch, { name: 'Old Default', phone: uniqPhone(), pin: '801109' })
    const ownPin = await createStaff(A.admin, A.branch, { name: 'Own Pin', phone: uniqPhone() }) // has PIN 123456
    const mgr = await createManager(B.admin, bBranch2, { phone: uniqPhone() })
    await BranchManager.updateOne({ _id: mgr.manager._id }, { $unset: { pinHash: 1 } })
    const revoked = await createManager(B.admin, B.branch, { phone: uniqPhone(), inviteStatus: 'revoked', assign: false })
    await BranchManager.updateOne({ _id: revoked.manager._id }, { $unset: { pinHash: 1 } })

    return { A, B, noPin: noPin.staff, oldDefault: oldDefault.staff, ownPin: ownPin.staff, mgr: mgr.manager, revoked: revoked.manager }
}

describe('assignStaffPins migration (BUG-004 follow-up)', () => {
    it('dry run lists accounts with no PIN or the old default PIN, per restaurant, and changes nothing', async () => {
        const s = await seed()
        const result = await assignStaffPins({ apply: false })
        const byName = Object.fromEntries(result.map((r) => [r.restaurantName, r]))
        expect(Object.keys(byName).sort()).toEqual(['Dosa Hut', 'Spice Route'])
        expect(byName['Spice Route'].rows.map((r) => [r.name, r.reason]).sort()).toEqual([
            ['No Pin', 'no_pin'],
            ['Old Default', 'old_default_pin'],
        ])
        expect(byName['Dosa Hut'].rows).toHaveLength(1)
        expect(byName['Dosa Hut'].rows[0]).toMatchObject({ type: 'manager', branchName: 'Second', reason: 'no_pin', pin: null })

        expect((await BranchStaff.findById(s.noPin._id).select('+pinHash')).pinHash).toBeUndefined()
        expect(await staffLogin(s.oldDefault.phone, '801109')).toBe(200) // still on the old PIN
    })

    it('apply sets a random PIN on each, returns it once, and leaves everyone else alone', async () => {
        const s = await seed()
        const result = await assignStaffPins({ apply: true })
        const rows = result.flatMap((r) => r.rows)
        expect(rows).toHaveLength(3)
        for (const row of rows) expect(row.pin).toMatch(/^\d{6}$/)
        const pinFor = (id) => rows.find((r) => r.id === String(id)).pin

        expect(await staffLogin(s.noPin.phone, pinFor(s.noPin._id))).toBe(200)
        expect(await staffLogin(s.oldDefault.phone, '801109')).toBe(401)
        expect(await staffLogin(s.oldDefault.phone, pinFor(s.oldDefault._id))).toBe(200)
        expect(await staffLogin(s.mgr.phone, pinFor(s.mgr._id))).toBe(200)
        expect(await staffLogin(s.ownPin.phone, PIN)).toBe(200) // own PIN untouched
        expect((await BranchManager.findById(s.revoked._id).select('+pinHash')).pinHash).toBeUndefined() // revoked skipped

        expect(await assignStaffPins({ apply: true })).toEqual([]) // second run: nothing left
    })

    it('--skip-old-default only fixes accounts with no PIN', async () => {
        const s = await seed()
        await assignStaffPins({ apply: true, includeOldDefault: false })
        const stored = await BranchStaff.findById(s.oldDefault._id).select('+pinHash')
        expect(await bcrypt.compare('801109', stored.pinHash)).toBe(true)
    })

    it('writes one CSV per restaurant with the new PINs; spreadsheet formulas are neutralised', async () => {
        const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pin-migration-'))
        try {
            const files = await writePinReports(
                [
                    {
                        adminId: 'a1',
                        restaurantName: 'Spice Route',
                        ownerName: 'Owner',
                        ownerEmail: 'o@example.test',
                        rows: [{ type: 'staff', branchName: 'Main', role: 'waiter', name: '=HYPERLINK("x")', phone: '+919800000000', email: '', pin: '042137' }],
                    },
                    { adminId: 'b2', restaurantName: '', ownerName: '', ownerEmail: '', rows: [{ type: 'manager', branchName: 'Two', role: 'manager', name: 'M', phone: '9', email: '', pin: '000123' }] },
                ],
                dir,
            )
            expect(files.map((f) => path.basename(f)).sort()).toEqual(['restaurant-b2.csv', 'spice-route-a1.csv'])
            const text = await fs.readFile(path.join(dir, 'spice-route-a1.csv'), 'utf8')
            expect(text).toContain('Branch,Type,Role,Name,Phone,Email,New PIN')
            expect(text).toContain(',042137')
            expect(text).toContain(`"'=HYPERLINK(""x"")"`)
            expect(text).toContain("'+919800000000")
        } finally {
            await fs.rm(dir, { recursive: true, force: true })
        }
    })
})
