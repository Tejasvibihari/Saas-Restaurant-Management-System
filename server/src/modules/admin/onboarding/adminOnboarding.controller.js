import * as onboardingService from './adminOnboarding.service.js'

export async function getState(request, response) {
    const result = await onboardingService.getOnboardingState(request.admin)
    response.json(result)
}

export async function saveRestaurant(request, response) {
    const result = await onboardingService.saveRestaurantStep(
        request.admin,
        request.body ?? {},
    )
    response.json(result)
}

export async function saveBranch(request, response) {
    const result = await onboardingService.saveBranchStep(
        request.admin,
        request.body ?? {},
    )
    response.json(result)
}

export async function saveManager(request, response) {
    const result = await onboardingService.saveManagerStep(
        request.admin,
        request.body ?? {},
    )
    response.json(result)
}

export async function saveMenu(request, response) {
    const result = await onboardingService.saveMenuStep(
        request.admin,
        request.body ?? {},
    )
    response.json(result)
}

export async function saveTheme(request, response) {
    const result = await onboardingService.saveThemeStep(
        request.admin,
        request.body ?? {},
    )
    response.json(result)
}

export async function complete(request, response) {
    const result = await onboardingService.completeOnboarding(request.admin)
    response.json(result)
}

export async function getPlans(request, response) {
    const result = await onboardingService.getOnboardingPlans(request.admin)
    response.json(result)
}

export async function createRazorpayOrder(request, response) {
    const result = await onboardingService.createOnboardingRazorpayOrder(
        request.admin,
        request.body ?? {},
    )
    response.json(result)
}

export async function verifyRazorpayPayment(request, response) {
    const result = await onboardingService.verifyOnboardingRazorpayPayment(
        request.admin,
        request.body ?? {},
    )
    response.json(result)
}
