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
    const [branches, metadata] = await Promise.all([
        staffService.listBranchesWithSummary(
            request.admin._id,
            getActorBranchId(request),
        ),
        staffService.getStaffMetadata(),
    ])
    response.json({
        branches,
        metadata,
    })
}

export async function createBranch(request, response) {
    const branch = await staffService.createBranch(request.admin, request.body ?? {})
    response.status(201).json({ branch })
}

export async function updateBranchDetails(request, response) {
    assertActorBranchAccess(request, request.params.branchId)
    const branch = await staffService.updateBranchDetails(
        request.admin._id,
        request.params.branchId,
        request.body ?? {},
    )
    response.json({ branch })
}

export async function updateBranchManager(request, response) {
    const branch = await staffService.updateBranchManager(
        request.admin._id,
        request.params.branchId,
        request.body ?? {},
    )
    response.json({ branch })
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
        getActorBranchId(request),
    )
    response.json({ staff })
}

export async function deleteBranchStaff(request, response) {
    await staffService.deleteBranchStaff(
        request.admin._id,
        request.params.staffId,
        getActorBranchId(request),
    )
    response.json({ message: 'Staff member deleted.' })
}

export async function bulkDeleteBranchStaff(request, response) {
    const result = await staffService.bulkDeleteBranchStaff(
        request.admin._id,
        request.body?.staffIds,
        getActorBranchId(request),
    )
    response.json({
        message: `${result.deletedCount} staff members removed.`,
        deletedCount: result.deletedCount,
    })
}
