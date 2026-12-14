import { URLS, expect, test } from '../support/fixtures.js'

const PAGES = ['/', '/contact', '/privacy', '/terms', '/refund-policy', '/cookie-policy', '/acceptable-use']

test.describe('Landing site', () => {
    for (const path of PAGES) {
        test(`${path} renders with a title, description and no errors`, async ({ page, consoleErrors }) => {
            const res = await page.goto(`${URLS.landing}${path}`)
            expect(res.status()).toBe(200)
            await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
            await expect(page).toHaveTitle(/.+/)
            await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /.{20,}/)
            expect(consoleErrors.filter((e) => !/favicon|Download the React DevTools|HMR/i.test(e))).toEqual([])
        })
    }

    test('call-to-action links point at the admin login and signup pages', async ({ page }) => {
        await page.goto(`${URLS.landing}/`)
        const hrefs = await page.locator('a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href')))
        expect(hrefs).toContain(`${URLS.admin}/signup`)
        expect(hrefs).toContain(`${URLS.admin}/login`)
    })

    test('SEO basics: canonical link, Open Graph title, robots.txt and sitemap', async ({ page, request }) => {
        await page.goto(`${URLS.landing}/`)
        await expect(page.locator('link[rel="canonical"]')).toHaveCount(1)
        await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', /.+/)
        expect((await request.get(`${URLS.landing}/robots.txt`)).status()).toBe(200)
        expect((await request.get(`${URLS.landing}/sitemap.xml`)).status()).toBe(200)
    })
})
