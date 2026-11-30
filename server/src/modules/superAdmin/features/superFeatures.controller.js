import * as featureService from './superFeatures.service.js'

export async function createFeature(request, response) {
    const feature = await featureService.createFeature(
        request.body ?? {},
        request.superAdmin._id,
    )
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
    response.json({ feature })
}

export async function deleteFeature(request, response) {
    await featureService.deleteFeature(request.params.id)
    response.json({ message: 'Feature deleted.' })
}
