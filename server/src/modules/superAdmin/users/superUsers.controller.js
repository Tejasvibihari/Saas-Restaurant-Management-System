import { recordSuperAuditLog } from '../auditLogs/superAuditLogs.service.js'
import * as userService from './superUsers.service.js'

export async function getUsers(request, response) {
    const result = await userService.listUsers(request.query)
    response.json(result)
}

export async function getUser(request, response) {
    const user = await userService.getUser(request.params.id)
    response.json({ user })
}

export async function updateUserStatus(request, response) {
    const user = await userService.updateUserStatus(
        request.params.id,
        request.body?.status,
    )
    await recordSuperAuditLog({
        request,
        action: 'user.status_update',
        category: 'users',
        severity: request.body?.status === 'suspended' ? 'warning' : 'info',
        targetType: 'Admin',
        targetId: request.params.id,
        targetLabel: user?.email || user?.name || request.params.id,
        summary: `Updated admin status to "${request.body?.status}" for ${user?.email || request.params.id}`,
        metadata: { status: request.body?.status },
    })
    response.json({ message: 'User status updated.', user })
}

export async function updateUserSubscription(request, response) {
    const user = await userService.updateUserSubscription(
        request.params.id,
        request.body ?? {},
    )
    await recordSuperAuditLog({
        request,
        action: 'user.subscription_update',
        category: 'subscriptions',
        targetType: 'Admin',
        targetId: request.params.id,
        targetLabel: user?.email || user?.name || request.params.id,
        summary: `Updated subscription & features for ${user?.email || request.params.id}`,
        metadata: request.body ?? {},
    })
    response.json({ message: 'User plan & features updated.', user })
}

export async function updateUserProfile(request, response) {
    const user = await userService.updateUserProfile(
        request.params.id,
        request.body ?? {},
    )
    await recordSuperAuditLog({
        request,
        action: 'user.profile_update',
        category: 'users',
        targetType: 'Admin',
        targetId: request.params.id,
        targetLabel: user?.email || user?.name || request.params.id,
        summary: `Updated admin profile for ${user?.email || request.params.id}`,
        metadata: { updatedFields: Object.keys(request.body ?? {}) },
    })
    response.json({ message: 'Admin profile updated.', user })
}

export async function updateUserBranch(request, response) {
    const user = await userService.updateUserBranch(
        request.params.id,
        request.params.branchId,
        request.body ?? {},
    )
    await recordSuperAuditLog({
        request,
        action: 'user.branch_update',
        category: 'users',
        targetType: 'Branch',
        targetId: request.params.branchId,
        targetLabel: `${user?.email || request.params.id} · ${request.params.branchId}`,
        summary: `Updated branch ${request.params.branchId} for ${user?.email || request.params.id}`,
        metadata: {
            adminId: request.params.id,
            updatedFields: Object.keys(request.body ?? {}),
        },
    })
    response.json({ message: 'Branch updated.', user })
}
