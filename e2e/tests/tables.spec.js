import { URLS, expect, getSeed, test } from '../support/fixtures.js'

/**
 * Tables & QR, as the second restaurant (Dosa Hut): its branch starts without a geo-fence,
 * so the "geo-fence first" rule can be seen before tables are created.
 * The tests share one signed-in page and run in order.
 */
test.describe.configure({ mode: 'serial' })

test.describe('Tables & QR', () => {
    /** @type {import('@playwright/test').Page} */
    let page

    test.beforeAll(async ({ browser }) => {
        const seed = await getSeed()
        page = await browser.newPage({ storageState: { cookies: [], origins: [] } })
        await page.goto(`${URLS.admin}/login`)
        await page.getByLabel('Email address').fill(seed.other.email)
        await page.getByLabel('Password', { exact: true }).fill(seed.password)
        await page.getByRole('button', { name: 'Sign in', exact: true }).click()
        await expect(page.getByRole('heading', { name: 'Restaurant Dashboard', level: 1 })).toBeVisible()
    })

    test.afterAll(async () => {
        await page?.close()
    })

    test('a branch without a geo-fence cannot get tables (UI and API)', async ({ seed }) => {
        await page.goto(`${URLS.admin}/tables`)
        await expect(page.getByText('Geo-fence setup required:')).toBeVisible()
        await expect(page.getByRole('button', { name: '+ Add Tables' })).toBeDisabled()

        const res = await page.request.post(`${URLS.api}/admin/tables`, {
            data: { branchId: seed.other.branchId, tableNumber: 'X1', orderType: 'dine_in' },
        })
        expect(res.status()).toBe(400)
        expect((await res.json()).message).toBe('Please set up the branch geo-fence (GPS location & radius) before creating tables.')
    })

    test('saving the geo-fence unlocks table creation', async () => {
        await page.getByPlaceholder('25.5941').fill('12.9352')
        await page.getByPlaceholder('85.1376').fill('77.6245')
        await page.getByRole('button', { name: 'Save geo-fence' }).click()
        await expect(page.getByText('Geo-fence setup required:')).toBeHidden()
        await expect(page.getByRole('button', { name: '+ Add Tables' })).toBeEnabled()

        await page.reload()
        await expect(page.getByPlaceholder('25.5941')).toHaveValue('12.9352')
    })

    test('create a table; it gets its own QR code', async () => {
        await page.getByRole('button', { name: '+ Add Tables' }).click()
        const dialog = page.getByRole('dialog', { name: 'Add Dine-in Tables' })
        await dialog.getByPlaceholder('e.g. T-01, A1, VIP-2').fill('D1')
        await dialog.getByPlaceholder('e.g. Window Booth').fill('Window Booth')
        await dialog.getByRole('button', { name: 'Create table' }).click()
        await expect(dialog).toBeHidden()

        await expect(page.getByRole('heading', { name: 'Table D1', level: 3 })).toBeVisible()
        await expect(page.getByRole('img', { name: 'QR code for table D1' })).toBeVisible()
    })

    test('download a table QR as a PNG', async () => {
        const card = page.locator('div')
            .filter({ has: page.getByRole('heading', { name: 'Table D1', level: 3 }) })
            .filter({ has: page.getByRole('button', { name: 'Download QR' }) }).last()
        const downloading = page.waitForEvent('download')
        await card.getByRole('button', { name: 'Download QR' }).click()
        const download = await downloading
        expect(download.suggestedFilename()).toBe('table-D1-qr.png')
        const chunks = []
        for await (const chunk of await download.createReadStream()) chunks.push(chunk)
        const png = Buffer.concat(chunks)
        expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a') // PNG signature
        expect(png.length).toBeGreaterThan(2000)
    })

    test("the table's QR link opens that table's menu in the customer app", async ({ browser, seed }) => {
        const list = await (await page.request.get(`${URLS.api}/admin/tables?branchId=${seed.other.branchId}`)).json()
        const tables = list.tables ?? list.items ?? list
        const d1 = tables.find((t) => t.tableNumber === 'D1')
        expect(d1?.qrToken).toBeTruthy()

        const customer = await browser.newPage({ storageState: { cookies: [], origins: [] } })
        const params = new URLSearchParams({ branch: seed.other.branchId, type: 'dine_in', table: 'D1', token: d1.qrToken })
        await customer.goto(`${URLS.customer}/menu?${params}`)
        await expect(customer.getByText('Table D1').first()).toBeVisible()
        await expect(customer.getByText('Dosa Hut').first()).toBeVisible()
        await customer.close()
    })
})
