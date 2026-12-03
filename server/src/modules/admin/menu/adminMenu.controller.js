import * as menuService from './adminMenu.service.js'

export async function getCategories(request, response) {
    const categories = await menuService.listCategories(request.admin._id)
    response.json({ categories })
}

export async function createCategory(request, response) {
    const category = await menuService.createCategory(
        request.admin._id,
        request.body ?? {},
    )
    response.status(201).json({ category })
}

export async function updateCategory(request, response) {
    const category = await menuService.updateCategory(
        request.admin._id,
        request.params.id,
        request.body ?? {},
    )
    response.json({ category })
}

export async function deleteCategory(request, response) {
    await menuService.deleteCategory(request.admin._id, request.params.id)
    response.json({ message: 'Category deleted.' })
}

export async function seedCategories(request, response) {
    const categories = await menuService.seedDefaultCategories(request.admin._id)
    response.status(201).json({ categories })
}

export async function getItems(request, response) {
    const items = await menuService.listItems(request.admin._id, request.query)
    response.json({ items })
}

export async function createItem(request, response) {
    const item = await menuService.createItem(request.admin._id, request.body ?? {})
    response.status(201).json({ item })
}

export async function updateItem(request, response) {
    const item = await menuService.updateItem(
        request.admin._id,
        request.params.id,
        request.body ?? {},
    )
    response.json({ item })
}

export async function deleteItem(request, response) {
    await menuService.deleteItem(request.admin._id, request.params.id)
    response.json({ message: 'Menu item deleted.' })
}

export async function bulkDeleteItems(request, response) {
    const result = await menuService.bulkDeleteItems(
        request.admin._id,
        request.body?.itemIds,
    )
    response.json({
        message: `${result.deletedCount} menu items deleted.`,
        deletedCount: result.deletedCount,
    })
}

export async function searchImages(request, response) {
    const result = await menuService.searchDishImages(request.query.q)
    response.json(result)
}

export async function generateDescription(request, response) {
    const result = await menuService.generateDishDescription(request.body ?? {})
    response.json(result)
}

export async function extractFromFile(request, response) {
    const result = await menuService.extractMenuFromFile(request.body ?? {})
    response.json(result)
}

export async function bulkImport(request, response) {
    const result = await menuService.bulkImportMenu(
        request.admin._id,
        request.body ?? {},
    )
    response.status(201).json(result)
}
