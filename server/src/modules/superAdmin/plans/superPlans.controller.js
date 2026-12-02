import * as planService from './superPlans.service.js'

export async function createPlan(request, response) {
    const plan = await planService.createPlan(request.body ?? {}, request.superAdmin._id)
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
    response.json({ plan, entitlements: plan.toEntitlements() })
}

export async function deletePlan(request, response) {
    await planService.deletePlan(request.params.id)
    response.json({ message: 'Plan deleted.' })
}
