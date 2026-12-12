/**
 * Tiny numeric-only semantic version helpers for mobile app versions.
 *
 * Accepted: "1", "1.2", "1.2.3" (optionally prefixed with "v"). Each part is
 * 0-9999. Missing parts count as 0, so "1.2" === "1.2.0".
 * Pre-release / build suffixes ("1.2.3-beta", "1.2.3+45") are not accepted:
 * the native build number is sent separately.
 */

const VERSION_PATTERN = /^v?(\d{1,4})(?:\.(\d{1,4}))?(?:\.(\d{1,4}))?$/

/** Returns { major, minor, patch, normalized, sortKey } or null when invalid. */
export function parseVersion(value) {
    if (typeof value !== 'string') return null
    const match = VERSION_PATTERN.exec(value.trim())
    if (!match) return null

    const major = Number(match[1])
    const minor = Number(match[2] ?? 0)
    const patch = Number(match[3] ?? 0)

    return {
        major,
        minor,
        patch,
        normalized: `${major}.${minor}.${patch}`,
        // Fits safely in a JS number and sorts the same way as the version.
        sortKey: major * 1e8 + minor * 1e4 + patch,
    }
}

/** -1 / 0 / 1. Throws on an invalid version. */
export function compareVersions(a, b) {
    const left = parseVersion(a)
    const right = parseVersion(b)
    if (!left || !right) throw new Error('Invalid version.')
    return Math.sign(left.sortKey - right.sortKey)
}
