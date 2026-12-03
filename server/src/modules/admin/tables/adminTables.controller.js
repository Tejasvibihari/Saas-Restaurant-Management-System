import * as tableService from './adminTables.service.js'

export async function getOverview(request, response) {
    const result = await tableService.getTablesOverview(
        request.admin._id,
        request.query.branchId,
    )
    response.json(result)
}

export async function createTable(request, response) {
    const table = await tableService.createTable(
        request.admin._id,
        request.body ?? {},
    )
    response.status(201).json({ table })
}

export async function bulkCreateTables(request, response) {
    const tables = await tableService.bulkCreateTables(
        request.admin._id,
        request.body ?? {},
    )
    response.status(201).json({ count: tables.length, tables })
}

export async function updateTable(request, response) {
    const table = await tableService.updateTable(
        request.admin._id,
        request.params.id,
        request.body ?? {},
    )
    response.json({ table })
}

export async function deleteTable(request, response) {
    await tableService.deleteTable(request.admin._id, request.params.id)
    response.json({ message: 'Table deleted.' })
}

export async function bulkDeleteTables(request, response) {
    const result = await tableService.bulkDeleteTables(
        request.admin._id,
        request.body?.tableIds,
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
    )
    response.json({ branch })
}

export async function verifyGeofence(request, response) {
    const result = await tableService.verifyTableGeofence(
        request.admin._id,
        request.body ?? {},
    )
    response.json(result)
}
