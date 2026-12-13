import * as tableService from './adminTables.service.js'

function getActorBranchId(request) {
    return request.userType !== 'admin' ? request.branchId : null
}

export async function getOverview(request, response) {
    const result = await tableService.getTablesOverview(
        request.admin._id,
        request.query.branchId,
        getActorBranchId(request),
    )
    response.json(result)
}

export async function createTable(request, response) {
    const table = await tableService.createTable(
        request.admin._id,
        request.body ?? {},
        getActorBranchId(request),
    )
    response.status(201).json({ table })
}

export async function bulkCreateTables(request, response) {
    const tables = await tableService.bulkCreateTables(
        request.admin._id,
        request.body ?? {},
        getActorBranchId(request),
    )
    response.status(201).json({ count: tables.length, tables })
}

export async function updateTable(request, response) {
    const table = await tableService.updateTable(
        request.admin._id,
        request.params.id,
        request.body ?? {},
        getActorBranchId(request),
    )
    response.json({ table })
}

export async function deleteTable(request, response) {
    await tableService.deleteTable(
        request.admin._id,
        request.params.id,
        getActorBranchId(request),
    )
    response.json({ message: 'Table deleted.' })
}

export async function bulkDeleteTables(request, response) {
    const result = await tableService.bulkDeleteTables(
        request.admin._id,
        request.body?.tableIds,
        getActorBranchId(request),
    )
    response.json({
        message: `${result.deletedCount} tables deleted.`,
        deletedCount: result.deletedCount,
    })
}

export async function updateGeofence(request, response) {
    const branch = await tableService.updateBranchGeofence(
        request.admin._id,
        request.params.branchId,
        request.body ?? {},
        getActorBranchId(request),
    )
    response.json({ branch })
}

export async function updateTheme(request, response) {
    const branch = await tableService.updateBranchTheme(
        request.admin._id,
        request.params.branchId,
        request.body ?? {},
        getActorBranchId(request),
    )
    response.json({ branch })
}

export async function updateSplash(request, response) {
    const branch = await tableService.updateBranchSplash(
        request.admin._id,
        request.params.branchId,
        request.body ?? {},
        getActorBranchId(request),
    )
    response.json({ branch })
}

export async function updateQrDesign(request, response) {
    const branch = await tableService.updateBranchQrDesign(
        request.admin._id,
        request.params.branchId,
        request.body ?? {},
        getActorBranchId(request),
    )
    response.json({ branch })
}

export async function updateOrderSettings(request, response) {
    const branch = await tableService.updateBranchOrderSettings(
        request.admin._id,
        request.params.branchId,
        request.body ?? {},
        getActorBranchId(request),
    )
    response.json({ branch })
}

export async function generateThemeAi(request, response) {
    const result = await tableService.generateBranchThemeWithAi(request.body ?? {})
    response.json(result)
}

export async function verifyGeofence(request, response) {
    const result = await tableService.verifyTableGeofence(
        request.admin._id,
        request.body ?? {},
    )
    response.json(result)
}
