import Feature from '../../../models/superAdmin/features.model.js'
import Plan, { PLAN_SLUG_PATTERN } from '../../../models/superAdmin/plans.model.js'
import SuperSetting from '../../../models/superAdmin/superSetting.model.js'
import {
    HttpError,
    assertKnownFields,
    assertObjectId,
    escapeRegExp,
    isObjectId,
    isPlainObject,
    parseBooleanQuery,
    parseStringQuery,
} from '../../../utils/http.js'

const PLAN_FIELDS = [
    'name',
    'slug',
    'description',
    'currency',
    'pricing',
    'trialDays',
    'features',
    'isActive',
    'isPublic',
    'isFeatured',
    'sortOrder',
]
const PLAN_FEATURE_FIELDS = ['feature', 'enabled', 'limit']
const MAX_PLAN_FEATURES = 200
const MAX_PRICE = 1_000_000_000

/** Shape of `features.feature` in responses. */
const FEATURE_POPULATE = {
    path: 'features.feature',
    select: 'key name category valueType unit',
}

function slugify(value) {
    return value
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 100)
}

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

function requireBoolean(value, field) {
    if (typeof value !== 'boolean') {
        throw new HttpError(400, `"${field}" must be true or false.`)
    }
    return value
}

function parsePrice(value, field) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > MAX_PRICE) {
        throw new HttpError(400, `"${field}" must be a number of 0 or more.`)
    }
    return value
}

/** Validates the plan's own fields (not its feature list). */
function parsePlanInput(input, { mode }) {
    if (!isPlainObject(input)) {
        throw new HttpError(400, 'A plan must be provided as an object.')
    }
    assertKnownFields(input, PLAN_FIELDS)

    const data = {}

    if (mode === 'create' || input.name !== undefined) {
        data.name = requireString(input.name ?? '', 'name', { max: 100 })
    }

    if (input.slug !== undefined) {
        data.slug = requireString(input.slug, 'slug', { max: 100 }).toLowerCase()
    } else if (mode === 'create') {
        data.slug = slugify(data.name)
    }
    if (data.slug !== undefined && !PLAN_SLUG_PATTERN.test(data.slug)) {
        throw new HttpError(
            400,
            '"slug" may only contain lowercase letters, numbers and single hyphens.',
        )
    }

    if (input.description !== undefined) {
        data.description = requireString(input.description, 'description', {
            max: 500,
            allowEmpty: true,
        })
    }

    if (input.currency !== undefined) {
        const currency = requireString(input.currency, 'currency', { max: 3 }).toUpperCase()
        if (!/^[A-Z]{3}$/.test(currency)) {
            throw new HttpError(400, '"currency" must be a 3-letter ISO 4217 code, e.g. "INR".')
        }
        data.currency = currency
    }

    if (input.pricing !== undefined) {
        if (!isPlainObject(input.pricing)) {
            throw new HttpError(400, '"pricing" must be an object like { "monthly": 999, "yearly": 9999 }.')
        }
        for (const cycle of Object.keys(input.pricing)) {
            if (cycle !== 'monthly' && cycle !== 'yearly') {
                throw new HttpError(400, `Unknown pricing field "${cycle}".`)
            }
        }
        data.pricing = {}
        if (input.pricing.monthly !== undefined) {
            data.pricing.monthly = parsePrice(input.pricing.monthly, 'pricing.monthly')
        }
        if (input.pricing.yearly !== undefined) {
            data.pricing.yearly = parsePrice(input.pricing.yearly, 'pricing.yearly')
        }
    }

    if (input.trialDays !== undefined) {
        if (
            input.trialDays !== null &&
            (!Number.isInteger(input.trialDays) || input.trialDays < 0 || input.trialDays > 365)
        ) {
            throw new HttpError(400, '"trialDays" must be a whole number from 0 to 365, or null for the platform default.')
        }
        data.trialDays = input.trialDays
    }

    for (const flag of ['isActive', 'isPublic', 'isFeatured']) {
        if (input[flag] !== undefined) data[flag] = requireBoolean(input[flag], flag)
    }

    if (input.sortOrder !== undefined) {
        if (!Number.isInteger(input.sortOrder) || Math.abs(input.sortOrder) > 1_000_000) {
            throw new HttpError(400, '"sortOrder" must be a whole number.')
        }
        data.sortOrder = input.sortOrder
    }

    return data
}

/**
 * Turns the request's feature list into stored plan features.
 *
 * Each item is { feature, enabled?, limit? } where `feature` is a feature id
 * or key. Rules enforced here:
 *  - the feature exists, and is active (unless the plan already had it)
 *  - boolean features take no limit; limit features need one (null = unlimited)
 *  - every enabled feature has its dependsOn features enabled in the same plan
 *
 * @param {Set<string>} alreadyInPlan  feature ids the plan holds today
 */
async function resolvePlanFeatures(items, alreadyInPlan = new Set()) {
    if (!Array.isArray(items)) {
        throw new HttpError(400, '"features" must be a list.')
    }
    if (items.length > MAX_PLAN_FEATURES) {
        throw new HttpError(400, `A plan can hold at most ${MAX_PLAN_FEATURES} features.`)
    }

    const refs = items.map((item, index) => {
        if (!isPlainObject(item)) {
            throw new HttpError(400, `features[${index}] must be an object.`)
        }
        assertKnownFields(item, PLAN_FEATURE_FIELDS)
        if (typeof item.feature !== 'string' || item.feature.trim() === '') {
            throw new HttpError(400, `features[${index}].feature must be a feature id or key.`)
        }
        return item.feature.trim()
    })

    const ids = refs.filter(isObjectId)
    const keys = refs.filter((ref) => !isObjectId(ref)).map((ref) => ref.toLowerCase())
    const found =
        refs.length === 0
            ? []
            : await Feature.find({ $or: [{ _id: { $in: ids } }, { key: { $in: keys } }] })

    const byId = new Map(found.map((feature) => [String(feature._id), feature]))
    const byKey = new Map(found.map((feature) => [feature.key, feature]))

    const seen = new Set()
    const resolved = items.map((item, index) => {
        const ref = refs[index]
        const feature = isObjectId(ref) ? byId.get(ref) : byKey.get(ref.toLowerCase())
        if (!feature) throw new HttpError(400, `Unknown feature "${ref}".`)

        const id = String(feature._id)
        if (seen.has(id)) {
            throw new HttpError(400, `Feature "${feature.key}" is listed more than once.`)
        }
        seen.add(id)

        if (!feature.isActive && !alreadyInPlan.has(id)) {
            throw new HttpError(400, `Feature "${feature.key}" is inactive and cannot be added to a plan.`)
        }

        const enabled = item.enabled === undefined ? true : requireBoolean(item.enabled, `features[${index}].enabled`)

        let limit = null
        if (feature.valueType === 'boolean') {
            if (item.limit !== undefined && item.limit !== null) {
                throw new HttpError(400, `Feature "${feature.key}" is on/off only and does not take a limit.`)
            }
        } else if (enabled) {
            if (item.limit === undefined) {
                throw new HttpError(
                    400,
                    `Feature "${feature.key}" needs a "limit": a whole number, or null for unlimited.`,
                )
            }
            if (item.limit !== null && (!Number.isInteger(item.limit) || item.limit < 0)) {
                throw new HttpError(
                    400,
                    `"limit" for "${feature.key}" must be a whole number of 0 or more, or null for unlimited.`,
                )
            }
            limit = item.limit
        }

        return { feature, enabled, limit }
    })

    const enabledKeys = new Set(
        resolved.filter((entry) => entry.enabled).map((entry) => entry.feature.key),
    )
    for (const { feature, enabled } of resolved) {
        if (!enabled) continue
        for (const dependency of feature.dependsOn ?? []) {
            if (!enabledKeys.has(dependency)) {
                throw new HttpError(
                    400,
                    `Feature "${feature.key}" requires "${dependency}", which is not enabled in this plan.`,
                )
            }
        }
    }

    return resolved.map(({ feature, enabled, limit }) => ({
        feature: feature._id,
        enabled,
        limit,
    }))
}

function rethrowDuplicateSlug(error, slug) {
    if (error?.code === 11000) {
        throw new HttpError(409, `A plan with slug "${slug}" already exists.`)
    }
    throw error
}

/* -------------------------------------------------------------------
   Operations
-------------------------------------------------------------------- */

export async function createPlan(body, adminId) {
    const data = parsePlanInput(body, { mode: 'create' })
    if (!data.slug) {
        throw new HttpError(400, 'Could not build a slug from "name"; provide "slug".')
    }
    data.features = await resolvePlanFeatures(body.features ?? [])

    try {
        const plan = await Plan.create({ ...data, createdBy: adminId, updatedBy: adminId })
        return await plan.populate(FEATURE_POPULATE)
    } catch (error) {
        return rethrowDuplicateSlug(error, data.slug)
    }
}

export async function listPlans(query = {}) {
    const filter = {}

    const isActive = parseBooleanQuery(query.isActive, 'isActive')
    if (isActive !== undefined) filter.isActive = isActive

    const isPublic = parseBooleanQuery(query.isPublic, 'isPublic')
    if (isPublic !== undefined) filter.isPublic = isPublic

    const search = parseStringQuery(query.search, 'search')
    if (search) {
        const pattern = new RegExp(escapeRegExp(search.slice(0, 100)), 'i')
        filter.$or = [{ name: pattern }, { slug: pattern }]
    }

    return Plan.find(filter)
        .sort({ sortOrder: 1, 'pricing.monthly': 1, name: 1 })
        .populate(FEATURE_POPULATE)
}

export async function getPlan(id) {
    assertObjectId(id, 'plan id')
    const plan = await Plan.findById(id).populate(FEATURE_POPULATE)
    if (!plan) throw new HttpError(404, 'Plan not found.')
    return plan
}

export async function updatePlan(id, body, adminId) {
    assertObjectId(id, 'plan id')
    const plan = await Plan.findById(id)
    if (!plan) throw new HttpError(404, 'Plan not found.')

    const data = parsePlanInput(body, { mode: 'update' })
    const { features, pricing, ...fields } = data
    if (Object.keys(data).length === 0 && body.features === undefined) {
        throw new HttpError(400, 'At least one field to update is required.')
    }

    if (fields.isActive === false && plan.isActive) {
        const settings = await SuperSetting.findOne({ key: 'global' }).select('onboarding.defaultPlanId')
        if (String(settings?.onboarding?.defaultPlanId ?? '') === String(plan._id)) {
            throw new HttpError(
                409,
                'This plan is the platform default for new restaurants. Choose another default plan in settings before deactivating it.',
            )
        }
    }

    plan.set({ ...fields, updatedBy: adminId })
    for (const [cycle, amount] of Object.entries(pricing ?? {})) {
        plan.set(`pricing.${cycle}`, amount)
    }

    if (body.features !== undefined) {
        const current = new Set(plan.features.map((item) => String(item.feature)))
        plan.features = await resolvePlanFeatures(body.features, current)
    }

    try {
        await plan.save()
    } catch (error) {
        rethrowDuplicateSlug(error, plan.slug)
    }
    return plan.populate(FEATURE_POPULATE)
}

export async function deletePlan(id) {
    assertObjectId(id, 'plan id')
    const plan = await Plan.findById(id)
    if (!plan) throw new HttpError(404, 'Plan not found.')

    const settings = await SuperSetting.findOne({ key: 'global' }).select('onboarding.defaultPlanId')
    if (String(settings?.onboarding?.defaultPlanId ?? '') === String(plan._id)) {
        throw new HttpError(
            409,
            'This plan is the platform default for new restaurants. Choose another default plan in settings before deleting it.',
        )
    }

    await plan.deleteOne()
}

/**
 * Creates (and optionally overwrites) plans from seed/import data.
 *
 * @param {object[]} items
 * @param {object}   options
 * @param {boolean}  options.overwrite  false (default): existing slugs are skipped.
 *                                      true: existing plans are updated to match `items`.
 * @returns {{ created: string[], updated: string[], skipped: string[] }}
 */
export async function importPlans(items, { overwrite = false } = {}, adminId = null) {
    if (!Array.isArray(items) || items.length === 0) {
        throw new HttpError(400, '"plans" must be a non-empty list.')
    }

    const created = []
    const updated = []
    const skipped = []

    for (const item of items) {
        const data = parsePlanInput(item, { mode: 'create' })
        if (!data.slug) {
            throw new HttpError(400, 'Could not build a slug from "name"; provide "slug".')
        }

        const existing = await Plan.findOne({ slug: data.slug })
        if (existing) {
            if (!overwrite) {
                skipped.push(data.slug)
                continue
            }
            const current = new Set(existing.features.map((entry) => String(entry.feature)))
            const resolvedFeatures = await resolvePlanFeatures(item.features ?? [], current)
            const { pricing, ...fields } = data
            existing.set({ ...fields, features: resolvedFeatures, updatedBy: adminId })
            for (const [cycle, amount] of Object.entries(pricing ?? {})) {
                existing.set(`pricing.${cycle}`, amount)
            }
            await existing.save()
            updated.push(data.slug)
            continue
        }

        data.features = await resolvePlanFeatures(item.features ?? [])
        await Plan.create({ ...data, createdBy: adminId, updatedBy: adminId })
        created.push(data.slug)
    }

    return { created, updated, skipped }
}
