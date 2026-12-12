import mongoose from 'mongoose'

/**
 * AppRelease: one published build of a mobile app on one platform.
 *
 * The mobile app calls GET /api/v1/public/app-version/check on launch with its
 * own version; the server compares it with the active releases here and tells
 * it whether an update exists and whether it is forced:
 *
 *   - updateType "optional": the user may skip it ("Update" / "Later").
 *   - updateType "force":    every install older than this release is blocked
 *                            until it updates, even if newer optional
 *                            releases exist on top of it.
 *
 * So "minimum supported version" is simply the newest release marked "force".
 *
 * `app` lets one backend serve several apps (e.g. "admin", "customer").
 */

const { Schema } = mongoose

export const APP_RELEASE_PLATFORMS = ['android', 'ios']
export const APP_RELEASE_UPDATE_TYPES = ['optional', 'force']
export const APP_KEY_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

const appReleaseSchema = new Schema(
    {
        app: {
            type: String,
            required: true,
            trim: true,
            lowercase: true,
            maxlength: 40,
            match: APP_KEY_PATTERN,
            default: 'admin',
        },
        platform: {
            type: String,
            required: true,
            enum: APP_RELEASE_PLATFORMS,
        },
        /** Normalized "major.minor.patch" (e.g. "1.4.0"). */
        version: { type: String, required: true, trim: true, maxlength: 20 },
        /** major * 1e8 + minor * 1e4 + patch, for sorting / range queries. */
        versionSort: { type: Number, required: true },
        /** Android versionCode / iOS CFBundleVersion. Optional tie-breaker. */
        buildNumber: {
            type: Number,
            min: 0,
            default: null,
            validate: {
                validator: (value) => value === null || Number.isInteger(value),
                message: 'buildNumber must be a whole number.',
            },
        },
        updateType: {
            type: String,
            enum: APP_RELEASE_UPDATE_TYPES,
            default: 'optional',
        },
        /** Short heading shown in the update popup, e.g. "New: Inventory reports". */
        title: { type: String, trim: true, maxlength: 120, default: '' },
        /** Plain text, one change per line. */
        releaseNotes: { type: String, trim: true, maxlength: 4000, default: '' },
        /** Play Store / App Store link. Falls back to an older release's link when empty. */
        storeUrl: { type: String, trim: true, maxlength: 500, default: '' },

        /** Inactive releases are ignored by the check (e.g. a pulled build). */
        isActive: { type: Boolean, default: true },
        /** Releases dated in the future are ignored until then (store review lag). */
        releasedAt: { type: Date, default: Date.now },

        createdBy: { type: Schema.Types.ObjectId, ref: 'SuperAdmin', default: null },
        updatedBy: { type: Schema.Types.ObjectId, ref: 'SuperAdmin', default: null },
    },
    {
        timestamps: true,
        collection: 'app_releases',
    },
)

appReleaseSchema.index({ app: 1, platform: 1, version: 1 }, { unique: true })
appReleaseSchema.index({ app: 1, platform: 1, isActive: 1, versionSort: -1 })

const AppRelease =
    mongoose.models.AppRelease || mongoose.model('AppRelease', appReleaseSchema)

export default AppRelease
