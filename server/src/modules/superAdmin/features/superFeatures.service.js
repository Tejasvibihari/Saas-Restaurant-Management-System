import Feature, {
    FEATURE_CATEGORIES,
    FEATURE_KEY_PATTERN,
    FEATURE_VALUE_TYPES,
} from '../../../models/superAdmin/features.model.js'
import Plan from '../../../models/superAdmin/plans.model.js'
import {
    HttpError,
    assertKnownFields,
    assertObjectId,
    escapeRegExp,
    isPlainObject,
    parseBooleanQuery,
    parseStringQuery,
} from '../../../utils/http.js'

const CREATE_FIELDS = [
    'key',
    'name',
    'description',
    'category',
    'valueType',
    'unit',
    'dependsOn',
    'isActive',
    'sortOrder',
]
const UPDATE_FIELDS = CREATE_FIELDS.filter(
    (field) => field !== 'key' && field !== 'valueType',
)
const IMMUTABLE_FIELDS = ['key', 'valueType']
const MAX_IMPORT_SIZE = 500

/* -------------------------------------------------------------------
   Input validation
-------------------------------------------------------------------- */

function requireString(value, field, { max, allowEmpty = false }) {
    if (typeof value !== 'string') {
        throw new HttpError(400, `"${field}" must be a string.`)
    }
    const trimmed = value.trim()
    if (!allowEmpty && trimmed.length === 0) {
        throw new HttpError(400, `"${field}" cannot be empty.`)
    }
    if (trimmed.length > max) {
        throw new HttpError(400, `"${field}" must be ${max} characters or fewer.`)
    }
    return trimmed
}

/**
 * Validates and normalises feature fields. Only fields present in `input`
 * appear in the result, so it works for both create and partial update.
 */
function parseFeatureInput(input, { mode }) {
    if (!isPlainObject(input)) {
        throw new HttpError(400, 'A feature must be provided as an object.')
    }
    assertKnownFields(input, mode === 'create' ? CREATE_FIELDS : UPDATE_FIELDS)

    const data = {}

    if (mode === 'create') {
        const key = requireString(input.key ?? '', 'key', { max: 64 }).toLowerCase()
        if (!FEATURE_KEY_PATTERN.test(key)) {
            throw new HttpError(
                400,
                '"key" must start with a letter and use only lowercase letters, numbers and underscores (2 to 64 characters).',
            )
        }
        data.key = key
        data.name = requireString(input.name ?? '', 'name', { max: 100 })
        data.valueType = input.valueType ?? 'boolean'
    } else if (input.name !== undefined) {
        data.name = requireString(input.name, 'name', { max: 100 })
    }

    if (data.valueType !== undefined && !FEATURE_VALUE_TYPES.includes(data.valueType)) {
        throw new HttpError(
            400,
            `"valueType" must be one of: ${FEATURE_VALUE_TYPES.join(', ')}.`,
        )
    }

    if (input.description !== undefined) {
        data.description = requireString(input.description, 'description', {
            max: 500,
            allowEmpty: true,
        })
    }

    if (input.category !== undefined) {
        if (!FEATURE_CATEGORIES.includes(input.category)) {
            throw new HttpError(
                400,
                `"category" must be one of: ${FEATURE_CATEGORIES.join(', ')}.`,
            )
        }
        data.category = input.category
    }

    if (input.unit !== undefined && input.unit !== null) {
        data.unit = requireString(input.unit, 'unit', { max: 30 })
    }

    if (input.dependsOn !== undefined) {
        if (!Array.isArray(input.dependsOn) || input.dependsOn.length > 20) {
            throw new HttpError(400, '"dependsOn" must be a list of up to 20 feature keys.')
        }
        const keys = input.dependsOn.map((item) =>
            requireString(item, 'dependsOn', { max: 64 }).toLowerCase(),
        )
        for (const key of keys) {
            if (!FEATURE_KEY_PATTERN.test(key)) {
                throw new HttpError(400, `"dependsOn" contains an invalid feature key "${key}".`)
            }
        }
        data.dependsOn = [...new Set(keys)]
    }

    if (input.isActive !== undefined) {
        if (typeof input.isActive !== 'boolean') {
            throw new HttpError(400, '"isActive" must be true or false.')
        }
        data.isActive = input.isActive
    }

    if (input.sortOrder !== undefined) {
        if (!Number.isInteger(input.sortOrder) || Math.abs(input.sortOrder) > 1_000_000) {
            throw new HttpError(400, '"sortOrder" must be a whole number.')
        }
        data.sortOrder = input.sortOrder
    }

    return data
}

/** A unit only makes sense for limit features. */
function assertUnitMatchesType(data, valueType) {
    if (data.unit !== undefined && valueType !== 'limit') {
        throw new HttpError(400, '"unit" is only allowed on "limit" features.')
    }
}

/**
 * Checks that every dependency exists and that no circular chain
 * (a needs b, b needs a) is created. `changes` maps feature key -> the
 * dependsOn list that is about to be written.
 */
async function assertDependencyGraph(changes) {
    const existing = await Feature.find({}).select('key dependsOn').lean()
    const graph = new Map(existing.map((feature) => [feature.key, feature.dependsOn ?? []]))
    for (const [key, dependsOn] of changes) graph.set(key, dependsOn)

    for (const [key, dependsOn] of changes) {
        for (const dependency of dependsOn) {
            if (dependency === key) {
                throw new HttpError(400, `Feature "${key}" cannot depend on itself.`)
            }
            if (!graph.has(dependency)) {
                throw new HttpError(
                    400,
                    `Feature "${key}" depends on unknown feature "${dependency}".`,
                )
            }
        }
    }

    const visiting = new Set()
    const done = new Set()
    const visit = (key, trail) => {
        if (done.has(key)) return
        if (visiting.has(key)) {
            throw new HttpError(
                400,
                `Circular dependency: ${[...trail.slice(trail.indexOf(key)), key].join(' -> ')}.`,
            )
        }
        visiting.add(key)
        for (const dependency of graph.get(key) ?? []) visit(dependency, [...trail, key])
        visiting.delete(key)
        done.add(key)
    }
    for (const key of changes.keys()) visit(key, [])
}

function rethrowDuplicate(error, key) {
    if (error?.code === 11000) {
        throw new HttpError(409, `A feature with key "${key}" already exists.`)
    }
    throw error
}

/* -------------------------------------------------------------------
   Operations
-------------------------------------------------------------------- */

export async function createFeature(body, adminId) {
    const data = parseFeatureInput(body, { mode: 'create' })
    assertUnitMatchesType(data, data.valueType)
    await assertDependencyGraph(new Map([[data.key, data.dependsOn ?? []]]))

    try {
        return await Feature.create({ ...data, createdBy: adminId, updatedBy: adminId })
    } catch (error) {
        return rethrowDuplicate(error, data.key)
    }
}

export async function listFeatures(query = {}) {
    const filter = {}

    const category = parseStringQuery(query.category, 'category')
    if (category !== undefined) {
        if (!FEATURE_CATEGORIES.includes(category)) {
            throw new HttpError(400, `"category" must be one of: ${FEATURE_CATEGORIES.join(', ')}.`)
        }
        filter.category = category
    }

    const valueType = parseStringQuery(query.valueType, 'valueType')
    if (valueType !== undefined) {
        if (!FEATURE_VALUE_TYPES.includes(valueType)) {
            throw new HttpError(400, `"valueType" must be one of: ${FEATURE_VALUE_TYPES.join(', ')}.`)
        }
        filter.valueType = valueType
    }

    const isActive = parseBooleanQuery(query.isActive, 'isActive')
    if (isActive !== undefined) filter.isActive = isActive

    const search = parseStringQuery(query.search, 'search')
    if (search) {
        const pattern = new RegExp(escapeRegExp(search.slice(0, 100)), 'i')
        filter.$or = [{ name: pattern }, { key: pattern }]
    }

    return Feature.find(filter).sort({ category: 1, sortOrder: 1, name: 1 })
}

export async function getFeature(id) {
    assertObjectId(id, 'feature id')
    const feature = await Feature.findById(id)
    if (!feature) throw new HttpError(404, 'Feature not found.')
    return feature
}

export async function updateFeature(id, body, adminId) {
    const feature = await getFeature(id)

    if (isPlainObject(body)) {
        for (const field of IMMUTABLE_FIELDS) {
            if (body[field] !== undefined && body[field] !== feature[field]) {
                throw new HttpError(400, `"${field}" cannot be changed after the feature is created.`)
            }
        }
    }

    const data = parseFeatureInput(
        isPlainObject(body)
            ? Object.fromEntries(
                  Object.entries(body).filter(([field]) => !IMMUTABLE_FIELDS.includes(field)),
              )
            : body,
        { mode: 'update' },
    )
    if (Object.keys(data).length === 0) {
        throw new HttpError(400, 'At least one field to update is required.')
    }
    assertUnitMatchesType({ ...data, key: feature.key }, feature.valueType)

    if (data.dependsOn !== undefined) {
        await assertDependencyGraph(new Map([[feature.key, data.dependsOn]]))
    }

    feature.set({ ...data, updatedBy: adminId })
    await feature.save()
    return feature
}

export async function deleteFeature(id) {
    const feature = await getFeature(id)

    const planCount = await Plan.countDocuments({ 'features.feature': feature._id })
    if (planCount > 0) {
        throw new HttpError(
            409,
            `Feature "${feature.key}" is used by ${planCount} plan(s). Remove it from those plans first, or set isActive to false instead.`,
        )
    }

    const dependent = await Feature.findOne({ dependsOn: feature.key }).select('key')
    if (dependent) {
        throw new HttpError(
            409,
            `Feature "${feature.key}" is required by "${dependent.key}". Remove that dependency first.`,
        )
    }

    await feature.deleteOne()
}

/**
 * Creates many features at once (used by the seed script and the bulk API).
 * Everything is validated before anything is written.
 *
 * @param {object[]} items      feature objects, same shape as createFeature
 * @param {object}   options
 * @param {boolean}  options.overwrite  false (default): keys that already exist
 *                                      are left untouched. true: their fields
 *                                      are updated to match `items`.
 * @returns {{ created: string[], updated: string[], skipped: string[] }}
 */
export async function importFeatures(items, { overwrite = false } = {}, adminId = null) {
    if (!Array.isArray(items) || items.length === 0) {
        throw new HttpError(400, '"features" must be a non-empty list.')
    }
    if (items.length > MAX_IMPORT_SIZE) {
        throw new HttpError(400, `At most ${MAX_IMPORT_SIZE} features can be imported at once.`)
    }

    const parsed = items.map((item, index) => {
        try {
            const data = parseFeatureInput(item, { mode: 'create' })
            assertUnitMatchesType(data, data.valueType)
            return data
        } catch (error) {
            if (error instanceof HttpError) {
                error.message = `features[${index}]: ${error.message}`
            }
            throw error
        }
    })

    const seen = new Set()
    for (const data of parsed) {
        if (seen.has(data.key)) {
            throw new HttpError(400, `Feature key "${data.key}" appears more than once.`)
        }
        seen.add(data.key)
    }

    const existing = await Feature.find({ key: { $in: [...seen] } })
    const existingByKey = new Map(existing.map((feature) => [feature.key, feature]))

    const toCreate = parsed.filter((data) => !existingByKey.has(data.key))
    const toUpdate = overwrite ? parsed.filter((data) => existingByKey.has(data.key)) : []
    const skipped = overwrite ? [] : parsed.filter((data) => existingByKey.has(data.key))

    for (const data of toUpdate) {
        const current = existingByKey.get(data.key)
        if (data.valueType !== current.valueType) {
            throw new HttpError(
                400,
                `Feature "${data.key}" already exists as "${current.valueType}" and its valueType cannot be changed.`,
            )
        }
    }

    await assertDependencyGraph(
        new Map([...toCreate, ...toUpdate].map((data) => [data.key, data.dependsOn ?? []])),
    )

    try {
        if (toCreate.length > 0) {
            await Feature.insertMany(
                toCreate.map((data) => ({ ...data, createdBy: adminId, updatedBy: adminId })),
            )
        }
        for (const data of toUpdate) {
            const { key, valueType, ...fields } = data
            const feature = existingByKey.get(key)
            feature.set({ ...fields, updatedBy: adminId })
            await feature.save()
        }
    } catch (error) {
        if (error?.code === 11000) {
            throw new HttpError(409, 'Some of these feature keys were created by another request. Try again.')
        }
        throw error
    }

    return {
        created: toCreate.map((data) => data.key),
        updated: toUpdate.map((data) => data.key),
        skipped: skipped.map((data) => data.key),
    }
}
