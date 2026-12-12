import express from 'express'
import rateLimit from 'express-rate-limit'
import {
    checkForUpdate,
    parseAppKey,
    parseBuildNumber,
    parsePlatform,
} from '../superAdmin/appReleases/superAppReleases.service.js'
import { HttpError } from '../../utils/http.js'

const router = express.Router()

const checkRateLimit = rateLimit({
    windowMs: 60 * 1000,
    limit: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many version checks. Try again in a minute.' },
})

function queryString(value) {
    return typeof value === 'string' ? value.trim() : ''
}

/**
 * Mobile app version check (no login needed, so it works before sign-in):
 *
 *   GET /api/v1/public/app-version/check
 *       ?platform=android|ios
 *       &version=1.2.0
 *       &build=12        (optional: versionCode / CFBundleVersion)
 *       &app=admin       (optional, default "admin")
 *
 * -> { status: "none" | "optional" | "force", updateAvailable, forceUpdate,
 *      latestVersion, minimumSupportedVersion, title, storeUrl, releases[] }
 */
router.get('/check', checkRateLimit, async (request, response) => {
    const version = queryString(request.query.version)
    if (!version) throw new HttpError(400, '"version" is required.')

    const appQuery = queryString(request.query.app)
    const buildQuery = queryString(request.query.build)

    const result = await checkForUpdate({
        app: appQuery ? parseAppKey(appQuery) : 'admin',
        platform: parsePlatform(queryString(request.query.platform)),
        version,
        buildNumber: buildQuery ? parseBuildNumber(buildQuery, 'build') : null,
    })

    response.set('Cache-Control', 'no-store')
    response.json(result)
})

export default router
