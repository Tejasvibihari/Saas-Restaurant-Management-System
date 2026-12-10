import * as menuService from './adminMenu.service.js'
import {
    listAiModelsForAdmin,
    unlockPremiumModels,
} from '../../../services/premiumAi.service.js'

function getActorBranchId(request) {
    return request.userType !== 'admin' ? request.branchId : null
}

async function resolveTargetBranch(request) {
    const requested = request.query?.branchId || request.body?.branchId
    return menuService.resolveMenuBranch(
        request.admin._id,
        requested,
        getActorBranchId(request),
    )
}

export async function getCategories(request, response) {
    const branch = await resolveTargetBranch(request)
    const categories = await menuService.listCategories(request.admin._id, branch._id)
    response.json({ branchId: String(branch._id), categories })
}

export async function createCategory(request, response) {
    const branch = await resolveTargetBranch(request)
    const category = await menuService.createCategory(
        request.admin._id,
        branch._id,
        request.body ?? {},
    )
    response.status(201).json({ category })
}

export async function updateCategory(request, response) {
    const category = await menuService.updateCategory(
        request.admin._id,
        request.params.id,
        request.body ?? {},
        getActorBranchId(request),
    )
    response.json({ category })
}

export async function deleteCategory(request, response) {
    await menuService.deleteCategory(
        request.admin._id,
        request.params.id,
        getActorBranchId(request),
    )
    response.json({ message: 'Category deleted.' })
}

export async function seedCategories(request, response) {
    const branch = await resolveTargetBranch(request)
    const categories = await menuService.seedDefaultCategories(
        request.admin._id,
        branch._id,
    )
    response.status(201).json({ categories })
}

export async function getItems(request, response) {
    const branch = await resolveTargetBranch(request)
    const items = await menuService.listItems(
        request.admin._id,
        branch._id,
        request.query,
    )
    response.json({ branchId: String(branch._id), items })
}

export async function createItem(request, response) {
    const branch = await resolveTargetBranch(request)
    const item = await menuService.createItem(
        request.admin._id,
        branch._id,
        request.body ?? {},
    )
    response.status(201).json({ item })
}

export async function updateItem(request, response) {
    const item = await menuService.updateItem(
        request.admin._id,
        request.params.id,
        request.body ?? {},
        getActorBranchId(request),
    )
    response.json({ item })
}

export async function deleteItem(request, response) {
    await menuService.deleteItem(
        request.admin._id,
        request.params.id,
        getActorBranchId(request),
    )
    response.json({ message: 'Menu item deleted.' })
}

export async function bulkDeleteItems(request, response) {
    const result = await menuService.bulkDeleteItems(
        request.admin._id,
        request.body?.itemIds,
        getActorBranchId(request),
    )
    response.json({
        message: `${result.deletedCount} menu items deleted.`,
        deletedCount: result.deletedCount,
    })
}

export async function searchImages(request, response) {
    const result = await menuService.searchDishImages(request.query.q, {
        category: request.query.category,
        web: request.query.web,
        local: request.query.local,
    })
    response.json(result)
}

export async function generateDescription(request, response) {
    const result = await menuService.generateDishDescription(request.body ?? {})
    response.json(result)
}

export async function extractFromFile(request, response) {
    const result = await menuService.extractMenuFromFile(request.body ?? {}, {
        adminId: request.admin._id,
    })
    response.json(result)
}

export async function getAiModels(request, response) {
    response.json(await listAiModelsForAdmin())
}

export async function unlockAiModels(request, response) {
    response.json(await unlockPremiumModels(request.admin._id, request.body?.pin))
}

export async function bulkImport(request, response) {
    const branch = await resolveTargetBranch(request)
    const result = await menuService.bulkImportMenu(
        request.admin._id,
        branch._id,
        request.body ?? {},
    )
    response.status(201).json(result)
}
