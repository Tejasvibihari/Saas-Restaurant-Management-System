import { recordSuperAuditLog } from '../auditLogs/superAuditLogs.service.js'
import * as planService from './superPlans.service.js'

export async function createPlan(request, response) {
    const plan = await planService.createPlan(request.body ?? {}, request.superAdmin._id)
    await recordSuperAuditLog({
        request,
        action: 'plan.create',
        category: 'plans',
        targetType: 'Plan',
        targetId: plan._id || plan.id,
        targetLabel: plan.name || plan.key,
        summary: `Created plan "${plan.name || plan.key}"`,
        metadata: { key: plan.key, priceMonthly: plan.priceMonthly },
    })
    response.status(201).json({ plan, entitlements: plan.toEntitlements() })
}

export async function getPlans(request, response) {
    const plans = await planService.listPlans(request.query)
    response.json({ count: plans.length, plans })
}

export async function getPlan(request, response) {
    const plan = await planService.getPlan(request.params.id)
    response.json({ plan, entitlements: plan.toEntitlements() })
}

export async function updatePlan(request, response) {
    const plan = await planService.updatePlan(
        request.params.id,
        request.body ?? {},
        request.superAdmin._id,
    )
    await recordSuperAuditLog({
        request,
        action: 'plan.update',
        category: 'plans',
        targetType: 'Plan',
        targetId: plan._id || plan.id || request.params.id,
        targetLabel: plan.name || plan.key,
        summary: `Updated plan "${plan.name || plan.key}"`,
        metadata: { updatedFields: Object.keys(request.body ?? {}) },
    })
    response.json({ plan, entitlements: plan.toEntitlements() })
}

export async function deletePlan(request, response) {
    await planService.deletePlan(request.params.id)
    await recordSuperAuditLog({
        request,
        action: 'plan.delete',
        category: 'plans',
        severity: 'warning',
        targetType: 'Plan',
        targetId: request.params.id,
        summary: `Deleted plan (${request.params.id})`,
    })
    response.json({ message: 'Plan deleted.' })
}
