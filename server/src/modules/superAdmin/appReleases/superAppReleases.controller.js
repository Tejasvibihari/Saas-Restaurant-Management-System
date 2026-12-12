import { recordSuperAuditLog } from '../auditLogs/superAuditLogs.service.js'
import * as releaseService from './superAppReleases.service.js'

const label = (release) => `${release.app} ${release.platform} v${release.version}`

export async function getReleases(request, response) {
    const releases = await releaseService.listReleases(request.query)
    response.json({ count: releases.length, releases })
}

export async function getRelease(request, response) {
    const release = await releaseService.getRelease(request.params.id)
    response.json({ release })
}

export async function createRelease(request, response) {
    const release = await releaseService.createRelease(request.body ?? {}, request.superAdmin._id)
    await recordSuperAuditLog({
        request,
        action: 'release.create',
        category: 'releases',
        severity: release.updateType === 'force' ? 'warning' : 'info',
        targetType: 'AppRelease',
        targetId: release._id,
        targetLabel: label(release),
        summary: `Published ${release.updateType} update ${label(release)}`,
        metadata: { updateType: release.updateType, buildNumber: release.buildNumber },
    })
    response.status(201).json({ release })
}

export async function updateRelease(request, response) {
    const release = await releaseService.updateRelease(
        request.params.id,
        request.body ?? {},
        request.superAdmin._id,
    )
    await recordSuperAuditLog({
        request,
        action: 'release.update',
        category: 'releases',
        targetType: 'AppRelease',
        targetId: release._id,
        targetLabel: label(release),
        summary: `Updated release ${label(release)}`,
        metadata: { updatedFields: Object.keys(request.body ?? {}) },
    })
    response.json({ release })
}

export async function deleteRelease(request, response) {
    const release = await releaseService.deleteRelease(request.params.id)
    await recordSuperAuditLog({
        request,
        action: 'release.delete',
        category: 'releases',
        severity: 'warning',
        targetType: 'AppRelease',
        targetId: release._id,
        targetLabel: label(release),
        summary: `Deleted release ${label(release)}`,
    })
    response.json({ message: 'Release deleted.' })
}
