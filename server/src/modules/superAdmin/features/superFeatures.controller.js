import { recordSuperAuditLog } from '../auditLogs/superAuditLogs.service.js'
import * as featureService from './superFeatures.service.js'

export async function createFeature(request, response) {
    const feature = await featureService.createFeature(
        request.body ?? {},
        request.superAdmin._id,
    )
    await recordSuperAuditLog({
        request,
        action: 'feature.create',
        category: 'features',
        targetType: 'Feature',
        targetId: feature._id || feature.id,
        targetLabel: feature.name || feature.key,
        summary: `Created feature "${feature.name || feature.key}"`,
        metadata: { key: feature.key, category: feature.category },
    })
    response.status(201).json({ feature })
}

export async function bulkCreateFeatures(request, response) {
    const body = request.body ?? {}
    const overwrite = body.overwrite === true
    const result = await featureService.importFeatures(
        body.features,
        { overwrite },
        request.superAdmin._id,
    )
    await recordSuperAuditLog({
        request,
        action: 'feature.import',
        category: 'features',
        targetType: 'Feature',
        targetLabel: `Bulk import (${result.created.length} created)`,
        summary: `Imported features (created: ${result.created.length}, updated: ${result.updated?.length ?? 0}, skipped: ${result.skipped?.length ?? 0})`,
        metadata: {
            overwrite,
            createdCount: result.created.length,
            updatedCount: result.updated?.length ?? 0,
            skippedCount: result.skipped?.length ?? 0,
        },
    })
    response.status(result.created.length > 0 ? 201 : 200).json(result)
}

export async function getFeatures(request, response) {
    const features = await featureService.listFeatures(request.query)
    response.json({ count: features.length, features })
}

export async function getFeature(request, response) {
    const feature = await featureService.getFeature(request.params.id)
    response.json({ feature })
}

export async function updateFeature(request, response) {
    const feature = await featureService.updateFeature(
        request.params.id,
        request.body ?? {},
        request.superAdmin._id,
    )
    await recordSuperAuditLog({
        request,
        action: 'feature.update',
        category: 'features',
        targetType: 'Feature',
        targetId: feature._id || feature.id || request.params.id,
        targetLabel: feature.name || feature.key,
        summary: `Updated feature "${feature.name || feature.key}"`,
        metadata: { updatedFields: Object.keys(request.body ?? {}) },
    })
    response.json({ feature })
}

export async function deleteFeature(request, response) {
    await featureService.deleteFeature(request.params.id)
    await recordSuperAuditLog({
        request,
        action: 'feature.delete',
        category: 'features',
        severity: 'warning',
        targetType: 'Feature',
        targetId: request.params.id,
        summary: `Deleted feature (${request.params.id})`,
    })
    response.json({ message: 'Feature deleted.' })
}
