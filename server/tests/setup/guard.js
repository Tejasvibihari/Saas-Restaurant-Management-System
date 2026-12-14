/**
 * Refuses to run tests against anything except a local *_test database.
 * The production/dev database (saas_restaurant_management) can never match.
 */
export function assertSafeTestDatabase(uri) {
    let parsed
    try {
        parsed = new URL(uri)
    } catch {
        throw new Error('[test-guard] MONGODB_URI is not a valid URL; refusing to run.')
    }
    const host = parsed.hostname
    const dbName = parsed.pathname.replace(/^\//, '')
    const isLocal = host === '127.0.0.1' || host === 'localhost'
    const isTestDb = /_test$/.test(dbName)
    if (!isLocal || !isTestDb || dbName === 'saas_restaurant_management') {
        throw new Error(
            `[test-guard] Refusing to run: tests may only use a local database whose name ends in "_test" (got host "${host}", db "${dbName}").`,
        )
    }
}
