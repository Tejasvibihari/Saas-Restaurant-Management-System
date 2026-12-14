// Report-only script src/scripts/findDuplicatePhones.js (BUG-005), run against the per-file test database.
// Duplicates are seeded directly in the database, the way old data may look; the API now refuses them.
import { describe, expect, it } from 'vitest'
import BranchManager from '../../src/models/admin/branchManager.model.js'
import BranchStaff from '../../src/models/admin/branchStaff.model.js'
import { findDuplicatePhoneAccounts } from '../../src/scripts/findDuplicatePhones.js'
import { createManager, createRestaurant, createStaff } from '../helpers/factories.js'

describe('findDuplicatePhoneAccounts (BUG-005 report)', () => {
    it('groups staff and active managers sharing the last 10 digits, across restaurants; changes nothing', async () => {
        const A = await createRestaurant({ restaurantName: 'Spice Route' })
        const B = await createRestaurant({ restaurantName: 'Dosa Hut' })
        const s1 = await createStaff(A.admin, A.branch, { name: 'Asha', phone: '9822200012' })
        const s2 = await createStaff(B.admin, B.branch, { name: 'Ravi', phone: '+919822200012' })
        const m1 = await createManager(B.admin, B.branch, { phone: '098222-00012' })
        await createManager(A.admin, A.branch, { phone: '9822200012', inviteStatus: 'revoked', assign: false }) // revoked: ignored
        await createStaff(A.admin, A.branch, { phone: '9822200099' }) // unique
        const before = await BranchStaff.countDocuments()

        const groups = await findDuplicatePhoneAccounts()
        expect(groups).toHaveLength(1)
        expect(groups[0].key).toBe('9822200012')
        expect(groups[0].accounts.map((a) => a.id).sort()).toEqual([s1.staff, s2.staff, m1.manager].map((d) => String(d._id)).sort())
        expect(groups[0].accounts.find((a) => a.name === 'Ravi')).toMatchObject({ type: 'staff', restaurantName: 'Dosa Hut' })
        expect(await BranchStaff.countDocuments()).toBe(before)
        expect(await BranchManager.countDocuments()).toBe(2)
    })

    it('returns [] when every number is unique', async () => {
        const A = await createRestaurant()
        await createStaff(A.admin, A.branch, { phone: '9822200077' })
        await createManager(A.admin, A.branch, { phone: '9822200078' })
        expect(await findDuplicatePhoneAccounts()).toEqual([])
    })
})
