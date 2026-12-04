import * as staffService from './adminStaff.service.js'
import { HttpError } from '../../../utils/http.js'

function getActorBranchId(request) {
    return request.userType !== 'admin' ? request.branchId : null
}

function assertActorBranchAccess(request, branchId) {
    const actorBranchId = getActorBranchId(request)
    if (actorBranchId && String(actorBranchId) !== String(branchId)) {
        throw new HttpError(403, 'You can only manage your assigned branch.')
    }
}

export async function getBranches(request, response) {
    const branches = await staffService.listBranchesWithSummary(
        request.admin._id,
        getActorBranchId(request),
    )
    response.json({
        branches,
        metadata: staffService.getStaffMetadata(),
    })
}

export async function createBranch(request, response) {
    const branch = await staffService.createBranch(request.admin, request.body ?? {})
    response.status(201).json({ branch })
}

export async function updateBranchManager(request, response) {
    const branch = await staffService.updateBranchManager(
        request.admin._id,
        request.params.branchId,
        request.body ?? {},
    )
    response.json({ branch })
}

export async function setMainBranch(request, response) {
    if (request.userType !== 'admin') {
        throw new HttpError(403, 'Only the restaurant owner can change the Main Branch.')
    }
    const branches = await staffService.setMainBranch(
        request.admin._id,
        request.params.branchId,
    )
    response.json({ branches })
}

export async function deleteBranch(request, response) {
    await staffService.deleteBranch(request.admin._id, request.params.branchId)
    response.json({ message: 'Branch deleted.' })
}

export async function getBranchStaff(request, response) {
    assertActorBranchAccess(request, request.params.branchId)
    const staff = await staffService.listBranchStaff(
        request.admin._id,
        request.params.branchId,
        request.query,
    )
    response.json({ staff })
}

export async function createBranchStaff(request, response) {
    assertActorBranchAccess(request, request.params.branchId)
    const staff = await staffService.createBranchStaff(
        request.admin,
        request.params.branchId,
        request.body ?? {},
    )
    response.status(201).json({ staff })
}

export async function updateBranchStaff(request, response) {
    const staff = await staffService.updateBranchStaff(
        request.admin._id,
        request.params.staffId,
        request.body ?? {},
    )
    response.json({ staff })
}

export async function deleteBranchStaff(request, response) {
    await staffService.deleteBranchStaff(request.admin._id, request.params.staffId)
    response.json({ message: 'Staff member deleted.' })
}

export async function bulkDeleteBranchStaff(request, response) {
    const result = await staffService.bulkDeleteBranchStaff(
        request.admin._id,
        request.body?.staffIds,
    )
    response.json({
        message: `${result.deletedCount} staff members removed.`,
        deletedCount: result.deletedCount,
    })
}
