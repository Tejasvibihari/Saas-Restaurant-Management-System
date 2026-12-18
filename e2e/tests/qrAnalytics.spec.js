import { URLS, expect, test } from '../support/fixtures.js'

const menuUrl = (seed) =>
    `${URLS.customer}/menu?${new URLSearchParams({ branch: seed.main.branchId, type: 'dine_in', table: 'T2', token: seed.main.table2.qrToken })}`
const logoIn = (page) => page.getByRole('img', { name: 'Spice Route' })
/** True once the browser has really decoded the picture (a broken image has no natural size). */
const isLoaded = (img) => img.evaluate((el) => el.complete && el.naturalWidth > 0)
const isEvent = (type) => (r) => r.url().endsWith('/public/analytics/events') && r.postDataJSON()?.type === type

/** A real PNG drawn by the browser. */
async function makePng(page, color) {
    const b64 = await page.evaluate((fill) => {
        const c = document.createElement('canvas')
        c.width = 640
        c.height = 360
        const g = c.getContext('2d')
        g.fillStyle = fill
        g.fillRect(0, 0, 640, 360)
        return c.toDataURL('image/png').split(',')[1]
    }, color)
    return Buffer.from(b64, 'base64')
}

/** Leaves the splash screen and waits until it has faded out. */
async function openMenu(page) {
    const enter = page.getByRole('button', { name: /Explore Menu/ })
    await enter.click()
    await expect(enter).toBeHidden()
}

/** Uploads a logo through the cropper of the only file field in `scope`. */
async function uploadLogo(page, scope, color) {
    const buffer = await makePng(page, color)
    await scope.locator('input[type="file"]').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer })
    const apply = page.getByRole('button', { name: 'Apply crop' })
    await expect(apply).toBeEnabled()
    await apply.click()
    await expect(apply).toBeHidden()
}

/** Clicks a save button and waits until the restaurant settings are stored. */
async function saveLogo(page, button) {
    const saved = page.waitForResponse((r) => r.url().endsWith('/admin/settings') && r.request().method() === 'PATCH')
    await page.getByRole('button', { name: button }).first().click()
    expect((await saved).status()).toBe(200)
}

test('one customer logo, shared by the settings and the splash screen pages', async ({ browser, seed }) => {
    const owner = await (await browser.newContext({ storageState: '.auth/owner.json' })).newPage()
    const customer = await (await browser.newContext()).newPage()
    const picker = owner.getByRole('group', { name: 'Logo shown to customers' })
    const choose = (name) => picker.locator('label').filter({ hasText: name }).click()
    const openSplashSettings = async () => {
        await owner.goto(`${URLS.admin}/branch-settings`)
        await owner.getByRole('button', { name: 'Splash Screen', exact: true }).click()
    }

    // Splash page: square is the default; nothing is uploaded yet, so it can be uploaded right there.
    await openSplashSettings()
    await expect(picker.getByRole('radio', { name: 'Square logo' })).toBeChecked()
    await uploadLogo(owner, picker, '#aa2222')
    await saveLogo(owner, 'Save Splash Screen')
    await expect(owner.getByText(/Saved splash screen/)).toBeVisible()
    await expect.poll(() => isLoaded(owner.getByRole('img', { name: 'Splash logo' }))).toBe(true)

    // The API is on another origin here, as in production: an unresolved /uploads path would be broken.
    await customer.goto(menuUrl(seed))
    await expect(logoIn(customer)).toHaveCount(2) // splash + menu header
    for (const i of [0, 1]) {
        await expect(logoIn(customer).nth(i)).toHaveAttribute('src', /\/logos\/squareLogoUrl/)
        await expect.poll(() => isLoaded(logoIn(customer).nth(i))).toBe(true)
    }

    // The settings page has the same logo and choice; the splash page follows a change made there.
    await owner.goto(`${URLS.admin}/settings`)
    await expect(picker.getByRole('radio', { name: 'Square logo' })).toBeChecked()
    await expect(picker.locator('img')).toHaveAttribute('src', /squareLogoUrl/)
    await choose('No logo')
    await saveLogo(owner, 'Save changes')
    await customer.reload()
    await openMenu(customer)
    await expect(logoIn(customer)).toHaveCount(0)

    await openSplashSettings()
    await expect(picker.getByRole('radio', { name: 'No logo' })).toBeChecked()
    await choose('Horizontal logo')
    await uploadLogo(owner, picker, '#2222aa')
    await saveLogo(owner, 'Save Splash Screen')
    await expect(owner.getByText(/Saved splash screen/)).toBeVisible()
    await customer.reload()
    await openMenu(customer)
    await expect(logoIn(customer)).toHaveAttribute('src', /horizontalLogoUrl/)

    await choose('Square logo')
    await saveLogo(owner, 'Save Splash Screen')
    await expect(owner.getByText(/Saved splash screen/)).toBeVisible()
})

test('QR scans and dish views reach the super admin; a page reload is not a scan', async ({ browser, seed, consoleErrors }) => {
    const superPage = await (await browser.newContext({ storageState: '.auth/super.json' })).newPage()
    const scans = async () => {
        const res = await superPage.request.get(`${URLS.api}/super-admin/qr-analytics?restaurantId=${seed.main.adminId}`)
        expect(res.status()).toBe(200)
        return (await res.json()).kpis.scansToday
    }
    const before = await scans()

    const customer = await (await browser.newContext()).newPage()
    const sent = []
    customer.on('request', (r) => r.url().endsWith('/public/analytics/events') && sent.push(r.postDataJSON().type))
    const scanned = customer.waitForResponse((r) => isEvent('scan')(r.request()))
    await customer.goto(menuUrl(seed))
    expect((await scanned).status()).toBe(204)
    await openMenu(customer)

    const viewed = customer.waitForResponse((r) => isEvent('dish_view')(r.request()))
    await customer.getByRole('button', { name: 'Read more' }).first().click()
    expect((await viewed).status()).toBe(204)

    await customer.reload()
    await openMenu(customer)
    await expect(customer.getByRole('button', { name: 'Read more' }).first()).toBeVisible()
    expect(sent).toEqual(['scan', 'dish_view'])
    expect(await scans()).toBe(before + 1)

    await superPage.goto(`${URLS.super}/qr-analytics`)
    await expect(superPage.getByRole('heading', { name: 'QR analytics', level: 1 })).toBeVisible()
    await expect(superPage.getByRole('region', { name: 'Key metrics' })).toContainText('Scans today')
    await superPage.getByRole('button', { name: seed.main.restaurantName }).click()
    await expect(superPage).toHaveURL(new RegExp(`restaurant=${seed.main.adminId}`))
    await expect(superPage.getByText(`customer activity at ${seed.main.restaurantName}`)).toBeVisible()
    await superPage.getByRole('button', { name: 'All restaurants' }).click()
    await expect(superPage.getByText('Restaurants by scans')).toBeVisible()
    expect(consoleErrors).toEqual([])
})
