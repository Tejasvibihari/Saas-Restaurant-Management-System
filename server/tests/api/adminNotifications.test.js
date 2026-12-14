import mongoose from 'mongoose'
import { describe, expect, it, vi } from 'vitest'
import AdminSetting from '../../src/models/admin/adminSetting.model.js'
import DevicePushToken from '../../src/models/admin/devicePushToken.model.js'
import Notification from '../../src/models/admin/notification.model.js'
import SuperSetting from '../../src/models/superAdmin/superSetting.model.js'
import {
    emitOrderNotification,
    emitSupportReplyNotification,
    getActorId,
    getActorRoleKey,
    resolveTargetRoles,
} from '../../src/modules/admin/notifications/adminNotifications.service.js'
import { anon, asUser } from '../helpers/api.js'
import { createBranch, createManager, createRestaurant, createStaff } from '../helpers/factories.js'
import { fetchCalls, routeFetch } from '../helpers/fetch.js'

const N = '/admin/notifications'
const expoToken = (n) => `ExponentPushToken[device-${n}]`
vi.spyOn(console, 'log').mockImplementation(() => {})

async function notify(admin, branch, eventType = 'order_created', extra = {}) {
    return emitOrderNotification({ adminId: admin._id, branch: branch.toObject ? branch.toObject() : branch, eventType, title: `T ${eventType}`, message: 'm', ...extra })
}

describe('resolveTargetRoles (unit)', () => {
    it('uses branch routing per event, defaults otherwise', () => {
        expect(resolveTargetRoles({}, 'order_created')).toEqual(['owner', 'branch_manager', 'kitchen', 'waiter'])
        expect(resolveTargetRoles({}, 'order_cancelled')).toContain('kitchen')
        expect(resolveTargetRoles({}, 'payment_submitted')).toContain('cashier')
        expect(resolveTargetRoles({ orderSettings: { notifications: { orderCreatedRoles: ['kitchen'] } } }, 'order_updated')).toEqual(['kitchen'])
    })

    it('drops the owner when the branch has an assigned manager', () => {
        expect(resolveTargetRoles({ managerType: 'assigned' }, 'order_created')).not.toContain('owner')
    })
})

describe('getActorRoleKey / getActorId (unit)', () => {
    it('maps request types to role keys and ids', () => {
        expect(getActorRoleKey({ userType: 'admin' })).toBe('owner')
        expect(getActorRoleKey({ userType: 'branch_manager' })).toBe('branch_manager')
        expect(getActorRoleKey({ userType: 'staff', authUser: { role: 'kitchen' } })).toBe('kitchen')
        expect(getActorRoleKey({ userType: 'staff', authUser: {} })).toBe('staff')
        expect(getActorId({ authUser: { id: 'a' } })).toBe('a')
        expect(getActorId({ admin: { _id: 'x' } })).toBe('x')
    })
})

describe('emitOrderNotification', () => {
    it('creates a notification for the routed roles', async () => {
        const { admin, branch } = await createRestaurant()
        const n = await notify(admin, branch)
        expect(n.targetRoles).toEqual(['owner', 'branch_manager', 'kitchen', 'waiter'])
        expect(await Notification.countDocuments({ adminId: admin._id })).toBe(1)
    })

    it('skips events the owner disabled in settings', async () => {
        const { admin, branch } = await createRestaurant()
        await AdminSetting.create({ adminId: admin._id, notifications: { events: { newOrder: false } } })
        expect(await notify(admin, branch)).toBeNull()
        expect(await Notification.countDocuments()).toBe(0)
    })

    it('pushes to matching Expo tokens only (role, branch, permissions) and drops DeviceNotRegistered tokens', async () => {
        const { admin, branch } = await createRestaurant()
        const other = await createBranch(admin)
        const base = { adminId: admin._id, platform: 'android' }
        await DevicePushToken.create([
            { ...base, actorId: 'owner', roleKey: 'owner', token: expoToken('owner') },
            { ...base, actorId: 'k1', roleKey: 'kitchen', branchId: branch._id, permissions: ['kitchen.kds'], token: expoToken('kitchen') },
            { ...base, actorId: 'k2', roleKey: 'kitchen', branchId: other._id, permissions: ['kitchen.kds'], token: expoToken('other-branch') },
            { ...base, actorId: 'h1', roleKey: 'host', branchId: branch._id, permissions: ['tables.manage'], token: expoToken('host') },
            { ...base, actorId: 'w1', roleKey: 'waiter', branchId: branch._id, permissions: [], token: expoToken('no-perms') },
            { ...base, actorId: 'x', roleKey: 'waiter', branchId: branch._id, permissions: ['orders.view'], token: 'not-an-expo-token' },
        ])
        let sent
        routeFetch([['exp.host/--/api/v2/push/send', (u, init) => {
            sent = JSON.parse(init.body)
            return { body: { data: sent.map((m) => (m.to === expoToken('kitchen') ? { status: 'error', details: { error: 'DeviceNotRegistered' } } : { status: 'error', details: { error: 'MessageTooBig' } })) } }
        }]])
        await notify(admin, branch, 'order_created', { orderData: { total: 450 } })
        await vi.waitFor(async () => expect(await DevicePushToken.exists({ token: expoToken('kitchen') })).toBeNull())
        expect(sent.map((m) => m.to).sort()).toEqual([expoToken('kitchen'), expoToken('owner')].sort())
        expect(sent[0].title).toBe('New Order Received ₹450')
        expect(sent[0].data).toMatchObject({ type: 'order_created', branchId: String(branch._id) })
    })

    it('does not push when push is disabled by the platform', async () => {
        const { admin, branch } = await createRestaurant()
        await DevicePushToken.create({ adminId: admin._id, actorId: 'o', roleKey: 'owner', token: expoToken('o') })
        await SuperSetting.getSettings()
        await SuperSetting.updateOne({ key: 'global' }, { 'notifications.channels.pushEnabled': false })
        await notify(admin, branch)
        await new Promise((r) => setTimeout(r, 50))
        expect(fetchCalls('exp.host')).toHaveLength(0)
    })

    it('an Expo outage is logged, not thrown', async () => {
        const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
        const { admin, branch } = await createRestaurant()
        await DevicePushToken.create({ adminId: admin._id, actorId: 'o', roleKey: 'owner', token: expoToken('o') })
        routeFetch([['exp.host', () => ({ status: 503, body: {} })]])
        await expect(notify(admin, branch)).resolves.toBeTruthy()
        await vi.waitFor(() => expect(errSpy).toHaveBeenCalledWith(expect.stringMatching(/Expo send failed \(503\)/)))
        errSpy.mockRestore()
    })

    it('checks receipts after 15s and removes tokens reported as DeviceNotRegistered', async () => {
        const { admin, branch } = await createRestaurant()
        await DevicePushToken.create({ adminId: admin._id, actorId: 'o', roleKey: 'owner', token: expoToken('o') })
        routeFetch([
            ['push/send', () => ({ body: { data: [{ status: 'ok', id: 'r1' }] } })],
            ['push/getReceipts', () => ({ body: { data: { r1: { status: 'error', details: { error: 'DeviceNotRegistered' } } } } })],
        ])
        vi.useFakeTimers({ toFake: ['setTimeout'] })
        await notify(admin, branch)
        await vi.waitFor(() => expect(fetchCalls('push/send')).toHaveLength(1))
        await vi.advanceTimersByTimeAsync(15000)
        vi.useRealTimers()
        await vi.waitFor(async () => expect(await DevicePushToken.countDocuments()).toBe(0))
    })

    it('emitSupportReplyNotification targets owner and manager; no branch → null', async () => {
        const { admin, branch } = await createRestaurant()
        expect(await emitSupportReplyNotification({ adminId: admin._id, branch: null })).toBeNull()
        const n = await emitSupportReplyNotification({ adminId: admin._id, branch: branch.toObject(), title: 'Re: help', message: 'x'.repeat(400) })
        expect(n.targetRoles).toEqual(['owner', 'branch_manager'])
        expect(n.message).toHaveLength(300)
    })
})

describe('GET /admin/notifications', () => {
    it('owner sees owner-targeted notifications with an unread count', async () => {
        const { admin, branch, token } = await createRestaurant()
        await notify(admin, branch)
        await notify(admin, branch, 'payment_submitted')
        const res = await asUser(token).get(N)
        expect(res.status).toBe(200)
        expect(res.body.notifications).toHaveLength(2)
        expect(res.body.unreadCount).toBe(2)
    })

    it('manager only sees their branch; staff only events matching role AND permissions', async () => {
        const { admin, branch } = await createRestaurant()
        const b2 = await createBranch(admin)
        const { token: mTok } = await createManager(admin, b2)
        const { token: kitchen } = await createStaff(admin, branch, { role: 'kitchen' })
        const { token: cashier } = await createStaff(admin, branch, { role: 'cashier' })
        const { token: nobody } = await createStaff(admin, branch, { role: 'other', permissions: ['menu.view'] })
        await notify(admin, branch)
        await notify(admin, b2)
        await notify(admin, branch, 'payment_submitted')
        expect((await asUser(mTok).get(N)).body.notifications).toHaveLength(1)
        const k = (await asUser(kitchen).get(N)).body.notifications
        expect(k.map((n) => n.eventType)).toEqual(['order_created'])
        const c = (await asUser(cashier).get(N)).body.notifications
        expect(c.map((n) => n.eventType)).toEqual(['payment_submitted'])
        expect((await asUser(nobody).get(N)).body.notifications).toEqual([])
    })

    it('never shows another tenant\'s notifications', async () => {
        const A = await createRestaurant()
        const B = await createRestaurant()
        await notify(B.admin, B.branch)
        expect((await asUser(A.token).get(N)).body.notifications).toHaveLength(0)
    })

    it('401 anonymous', async () => {
        expect((await anon.get(N)).status).toBe(401)
    })
})

describe('mark read', () => {
    it('marks one / all as read per user', async () => {
        const { admin, branch, token } = await createRestaurant()
        const n1 = await notify(admin, branch)
        await notify(admin, branch)
        expect((await asUser(token).patch(`${N}/${n1._id}/read`)).status).toBe(200)
        expect((await asUser(token).get(N)).body.unreadCount).toBe(1)
        expect((await asUser(token).patch(`${N}/read-all`)).status).toBe(200)
        expect((await asUser(token).get(N)).body.unreadCount).toBe(0)
        expect((await asUser(token).patch(`${N}/nope/read`)).status).toBe(400)
    })

    it('cannot mark another tenant\'s notification', async () => {
        const A = await createRestaurant()
        const B = await createRestaurant()
        const n = await notify(B.admin, B.branch)
        await asUser(A.token).patch(`${N}/${n._id}/read`)
        expect((await Notification.findById(n._id)).readBy).toHaveLength(0)
        expect((await asUser(A.token).patch(`${N}/${new mongoose.Types.ObjectId()}/read`)).status).toBe(200)
    })
})

describe('push token registration', () => {
    it('registers, re-registers (moves) and removes a token', async () => {
        const { admin, branch, token } = await createRestaurant()
        const { token: staffTok, staff } = await createStaff(admin, branch, { role: 'kitchen' })
        expect((await asUser(token).post(`${N}/push-token`).send({ token: expoToken(1), platform: 'ios' })).status).toBe(201)
        expect(await DevicePushToken.findOne({ token: expoToken(1) })).toMatchObject({ roleKey: 'owner', platform: 'ios' })
        await asUser(staffTok).post(`${N}/push-token`).send({ token: expoToken(1), platform: 'symbian' })
        const moved = await DevicePushToken.findOne({ token: expoToken(1) })
        expect(moved).toMatchObject({ roleKey: 'kitchen', actorId: String(staff._id), platform: 'android' })
        expect(String(moved.branchId)).toBe(String(branch._id))
        expect(await DevicePushToken.countDocuments()).toBe(1)

        await asUser(token).delete(`${N}/push-token`).send({ token: expoToken(1) }) // not the owner's any more
        expect(await DevicePushToken.countDocuments()).toBe(1)
        expect((await asUser(staffTok).delete(`${N}/push-token`).send({ token: expoToken(1) })).status).toBe(200)
        expect(await DevicePushToken.countDocuments()).toBe(0)
    })

    it('400 without a token; delete without a token is a no-op', async () => {
        const { token } = await createRestaurant()
        expect((await asUser(token).post(`${N}/push-token`).send({})).status).toBe(400)
        expect((await asUser(token).delete(`${N}/push-token`).send({})).status).toBe(200)
    })
})
