import { test as base, expect } from '@playwright/test'

export const URLS = {
    api: 'http://localhost:3019/api/v1',
    super: 'http://localhost:5183',
    admin: 'http://localhost:5184',
    customer: 'http://localhost:5185',
    landing: 'http://localhost:3100',
}

/** Control API of support/server.mjs (test-only; not part of the app). */
export const CONTROL = 'http://127.0.0.1:3020'

let seedCache
export async function getSeed() {
    seedCache ??= await (await fetch(`${CONTROL}/seed`)).json()
    return seedCache
}

export async function getOutbox() {
    return (await fetch(`${CONTROL}/outbox`)).json()
}

/** `seed` fixture: the fixed E2E data. `consoleErrors`: page errors collected during the test. */
export const test = base.extend({
    // eslint-disable-next-line no-empty-pattern
    seed: async ({}, use) => use(await getSeed()),
    consoleErrors: async ({ page }, use) => {
        const errors = []
        page.on('pageerror', (e) => errors.push(e.message))
        page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
        await use(errors)
    },
})

export { expect }
