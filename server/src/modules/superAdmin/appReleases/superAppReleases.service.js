import AppRelease, {
    APP_KEY_PATTERN,
    APP_RELEASE_PLATFORMS,
    APP_RELEASE_UPDATE_TYPES,
} from '../../../models/superAdmin/appRelease.model.js'
import {
    HttpError,
    assertKnownFields,
    assertObjectId,
    isPlainObject,
    parseStringQuery,
} from '../../../utils/http.js'
import { parseVersion } from '../../../utils/semver.js'

const RELEASE_FIELDS = [
    'app',
    'platform',
    'version',
    'buildNumber',
    'updateType',
    'title',
    'releaseNotes',
    'storeUrl',
    'isActive',
    'releasedAt',
]

// http(s) links, plus the native store schemes.
const STORE_URL_PATTERN = /^(https?:\/\/|market:\/\/|itms-apps:\/\/)\S+$/i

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

export function parseAppKey(value, field = 'app') {
    const app = requireString(value, field, { max: 40 }).toLowerCase()
    if (!APP_KEY_PATTERN.test(app)) {
        throw new HttpError(400, `"${field}" may only contain lowercase letters, numbers and hyphens.`)
    }
    return app
}

export function parsePlatform(value, field = 'platform') {
    if (!APP_RELEASE_PLATFORMS.includes(value)) {
        throw new HttpError(400, `"${field}" must be one of: ${APP_RELEASE_PLATFORMS.join(', ')}.`)
    }
    return value
}

export function parseBuildNumber(value, field = 'buildNumber') {
    if (value === null || value === '') return null
    const number = typeof value === 'string' ? Number(value) : value
    if (!Number.isInteger(number) || number < 0 || number > 2_100_000_000) {
        throw new HttpError(400, `"${field}" must be a whole number of 0 or more.`)
    }
    return number
}

function parseReleaseInput(input, { mode }) {
    if (!isPlainObject(input)) {
        throw new HttpError(400, 'A release must be provided as an object.')
    }
    assertKnownFields(input, RELEASE_FIELDS)

    const data = {}

    if (input.app !== undefined) data.app = parseAppKey(input.app)
    else if (mode === 'create') data.app = 'admin'

    if (mode === 'create' || input.platform !== undefined) {
        data.platform = parsePlatform(input.platform)
    }

    if (mode === 'create' || input.version !== undefined) {
        const parsed = parseVersion(input.version)
        if (!parsed) {
            throw new HttpError(400, '"version" must look like 1.4.2 (numbers only).')
        }
        data.version = parsed.normalized
        data.versionSort = parsed.sortKey
    }

    if (input.buildNumber !== undefined) data.buildNumber = parseBuildNumber(input.buildNumber)

    if (input.updateType !== undefined) {
        if (!APP_RELEASE_UPDATE_TYPES.includes(input.updateType)) {
            throw new HttpError(400, '"updateType" must be "optional" or "force".')
        }
        data.updateType = input.updateType
    }

    if (input.title !== undefined) {
        data.title = requireString(input.title, 'title', { max: 120, allowEmpty: true })
    }
    if (input.releaseNotes !== undefined) {
        data.releaseNotes = requireString(input.releaseNotes, 'releaseNotes', {
            max: 4000,
            allowEmpty: true,
        })
    }
    if (input.storeUrl !== undefined) {
        const storeUrl = requireString(input.storeUrl, 'storeUrl', { max: 500, allowEmpty: true })
        if (storeUrl && !STORE_URL_PATTERN.test(storeUrl)) {
            throw new HttpError(400, '"storeUrl" must be an https://, market:// or itms-apps:// link.')
        }
        data.storeUrl = storeUrl
    }

    if (input.isActive !== undefined) {
        if (typeof input.isActive !== 'boolean') {
            throw new HttpError(400, '"isActive" must be true or false.')
        }
        data.isActive = input.isActive
    }

    if (input.releasedAt !== undefined) {
        const date = input.releasedAt === null ? new Date() : new Date(input.releasedAt)
        if (Number.isNaN(date.getTime())) {
            throw new HttpError(400, '"releasedAt" must be a valid date.')
        }
        data.releasedAt = date
    }

    return data
}

async function assertUniqueVersion({ app, platform, version }, excludeId = null) {
    const query = { app, platform, version }
    if (excludeId) query._id = { $ne: excludeId }
    if (await AppRelease.exists(query)) {
        throw new HttpError(409, `Version ${version} already exists for ${app} on ${platform}.`)
    }
}

/* -------------------------------------------------------------------
   CRUD
-------------------------------------------------------------------- */

export async function listReleases(query = {}) {
    const filter = {}
    const app = parseStringQuery(query.app, 'app')
    if (app) filter.app = parseAppKey(app)
    const platform = parseStringQuery(query.platform, 'platform')
    if (platform) filter.platform = parsePlatform(platform)

    return AppRelease.find(filter)
        .sort({ app: 1, platform: 1, versionSort: -1 })
        .limit(500)
        .lean()
}

export async function getRelease(id) {
    assertObjectId(id, 'release id')
    const release = await AppRelease.findById(id)
    if (!release) throw new HttpError(404, 'Release not found.')
    return release
}

export async function createRelease(input, actorId) {
    const data = parseReleaseInput(input, { mode: 'create' })
    await assertUniqueVersion(data)
    return AppRelease.create({ ...data, createdBy: actorId, updatedBy: actorId })
}

export async function updateRelease(id, input, actorId) {
    const release = await getRelease(id)
    const data = parseReleaseInput(input, { mode: 'update' })

    const next = {
        app: data.app ?? release.app,
        platform: data.platform ?? release.platform,
        version: data.version ?? release.version,
    }
    if (
        next.app !== release.app ||
        next.platform !== release.platform ||
        next.version !== release.version
    ) {
        await assertUniqueVersion(next, release._id)
    }

    release.set({ ...data, updatedBy: actorId })
    await release.save()
    return release
}

export async function deleteRelease(id) {
    const release = await getRelease(id)
    await release.deleteOne()
    return release
}

/* -------------------------------------------------------------------
   Version check (used by the public endpoint)
-------------------------------------------------------------------- */

function isNewerThanClient(release, client) {
    if (release.versionSort !== client.sortKey) return release.versionSort > client.sortKey
    // Same version string: only newer if both sides sent a build number.
    return (
        client.buildNumber !== null &&
        release.buildNumber !== null &&
        release.buildNumber > client.buildNumber
    )
}

/**
 * Decides what an installed app should do.
 *
 *   status "none"     up to date (or no releases configured)
 *   status "optional" a newer release exists; the user may skip it
 *   status "force"    at least one newer release is marked force; block the app
 */
export async function checkForUpdate({ app, platform, version, buildNumber = null }) {
    const client = parseVersion(version)
    if (!client) {
        throw new HttpError(400, '"version" must look like 1.4.2 (numbers only).')
    }
    client.buildNumber = buildNumber

    const releases = await AppRelease.find({
        app,
        platform,
        isActive: true,
        releasedAt: { $lte: new Date() },
    })
        .sort({ versionSort: -1, buildNumber: -1 })
        .select('version versionSort buildNumber updateType title releaseNotes storeUrl releasedAt')
        .lean()

    const latest = releases[0] ?? null
    const newer = releases.filter((release) => isNewerThanClient(release, client))
    const forced = newer.filter((release) => release.updateType === 'force')
    const minimumSupported =
        releases.find((release) => release.updateType === 'force') ?? null

    const status = forced.length > 0 ? 'force' : newer.length > 0 ? 'optional' : 'none'
    const storeUrl =
        latest?.storeUrl || releases.find((release) => release.storeUrl)?.storeUrl || ''

    return {
        status,
        updateAvailable: status !== 'none',
        forceUpdate: status === 'force',
        currentVersion: client.normalized,
        currentBuildNumber: buildNumber,
        latestVersion: latest?.version ?? client.normalized,
        latestBuildNumber: latest?.buildNumber ?? null,
        minimumSupportedVersion: minimumSupported?.version ?? null,
        title: status === 'none' ? '' : latest.title,
        storeUrl,
        // Every release the user is missing, newest first, so the popup can
        // show "what's new" across several skipped versions.
        releases: newer.map((release) => ({
            version: release.version,
            buildNumber: release.buildNumber,
            updateType: release.updateType,
            title: release.title,
            releaseNotes: release.releaseNotes,
            releasedAt: release.releasedAt,
        })),
        checkedAt: new Date().toISOString(),
    }
}
