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

/**
 * Opens every link in the app's main navigation and returns what went wrong on the way:
 * console errors, page errors and API responses >= 400. Cancelled requests (React StrictMode
 * unmounting in dev) are not failures and are ignored.
 */
export async function sweepNav(page, baseUrl, startPath = '/') {
    const problems = []
    let where = ''
    page.on('console', (m) => m.type() === 'error' && problems.push(`${where}: console: ${m.text()}`))
    page.on('pageerror', (e) => problems.push(`${where}: pageerror: ${e.message}`))
    page.on('response', (r) => r.status() >= 400 && problems.push(`${where}: HTTP ${r.status()} ${r.request().method()} ${r.url()}`))
    await page.goto(baseUrl + startPath)
    const hrefs = await page.getByRole('navigation').first().getByRole('link')
        .evaluateAll((links) => links.map((a) => a.getAttribute('href')).filter((h) => h && h.startsWith('/')))
    expect(hrefs.length).toBeGreaterThan(3)
    const visited = []
    for (const href of [...new Set(hrefs)]) {
        where = href
        await page.goto(baseUrl + href)
        await page.waitForLoadState('networkidle')
        await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
        visited.push(href)
    }
    return { visited, problems }
}

export { expect }
