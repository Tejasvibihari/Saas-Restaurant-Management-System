import { URLS, expect, test } from '../support/fixtures.js'

const menuUrl = (seed, table, type) =>
    `${URLS.customer}/menu?${new URLSearchParams({ branch: seed.main.branchId, type, table: table.number ?? 'TAKEAWAY', token: table.qrToken })}`

/** Adds a dish to the cart from its menu card. */
async function addDish(page, name) {
    // nearest ancestor of the dish heading that has an "+ Add" button = that dish's card
    await page.getByRole('heading', { name, level: 3 }).first()
        .locator('xpath=ancestor::div[.//button[normalize-space()="+ Add"]][1]')
        .getByRole('button', { name: '+ Add' }).first().click()
}

async function openCart(page) {
    await page.getByRole('button', { name: /View Cart & Order/ }).click()
}

async function fillCustomer(page) {
    await page.getByPlaceholder('e.g. Rahul Kumar').fill('Rahul Kumar')
    await page.getByPlaceholder('9876543210').fill('9876543210')
}

test.describe('Customer app', () => {
    test('opening the site without a QR code shows the "scan the QR" page', async ({ page }) => {
        await page.goto(`${URLS.customer}/`)
        await expect(page.getByRole('heading', { name: /wrong kitchen/i })).toBeVisible()
    })

    test('an invalid QR token is refused', async ({ page, seed }) => {
        await page.goto(`${URLS.customer}/menu?branch=${seed.main.branchId}&type=takeaway&table=X&token=not-a-real-token`)
        await expect(page.getByText(/invalid|expired|not found/i).first()).toBeVisible()
        await expect(page.getByRole('heading', { name: 'Paneer Tikka' })).toHaveCount(0)
    })

    test('takeaway: menu → cart → coupon → place order → order panel → cancel', async ({ page, seed, consoleErrors }) => {
        await page.goto(menuUrl(seed, seed.main.takeaway, 'takeaway'))
        await expect(page.getByRole('heading', { name: 'Main Branch', level: 1 })).toBeVisible()
        await expect(page.getByText('Spice Route').first()).toBeVisible()

        await addDish(page, 'Paneer Tikka')
        await addDish(page, 'Butter Naan')
        await openCart(page)
        await fillCustomer(page)
        await page.getByPlaceholder('Enter code (e.g. SAVE20)').fill('welcome10')
        await page.getByRole('button', { name: 'Apply' }).click()
        await expect(page.getByText(/WELCOME10 applied · You save ₹25/)).toBeVisible()
        await page.getByRole('button', { name: 'Place Order' }).click()

        await expect(page.getByText('Placed').first()).toBeVisible()
        await expect(page.getByText('1x Paneer Tikka')).toBeVisible()
        await page.getByRole('button', { name: 'Cancel Order' }).click()
        await page.getByRole('button', { name: 'Yes, Cancel Order' }).click()
        await expect(page.getByText(/cancelled/i).first()).toBeVisible()
        expect(consoleErrors.filter((e) => !/favicon|Failed to load resource/i.test(e))).toEqual([])
    })

    // BUG-018: the cart validates and shows the coupon discount, but placeOrder (useBranchMenu.js) never sends
    // couponCode, so the order is charged in full and the coupon is never recorded.
    test('BUG-018: an applied coupon is charged on the placed order', async ({ page, seed }) => {
        test.fail(true, 'BUG-018: customer app drops couponCode when placing the order')
        await page.goto(menuUrl(seed, seed.main.takeaway, 'takeaway'))
        await addDish(page, 'Paneer Tikka')
        await addDish(page, 'Butter Naan')
        await openCart(page)
        await fillCustomer(page)
        await page.getByPlaceholder('Enter code (e.g. SAVE20)').fill('WELCOME10')
        await page.getByRole('button', { name: 'Apply' }).click()
        await expect(page.getByText(/You save ₹25/)).toBeVisible()
        await page.getByRole('button', { name: 'Place Order' }).click()
        await expect(page.getByText('Placed').first()).toBeVisible()
        await expect(page.getByText('₹225').first()).toBeVisible({ timeout: 5000 }) // 250 - 10%
    })

    test('an unknown coupon shows an error and no discount', async ({ page, seed }) => {
        await page.goto(menuUrl(seed, seed.main.takeaway, 'takeaway'))
        await addDish(page, 'Butter Naan')
        await openCart(page)
        await page.getByPlaceholder('Enter code (e.g. SAVE20)').fill('NOPE99')
        await page.getByRole('button', { name: 'Apply' }).click()
        await expect(page.getByText(/invalid or inactive/i)).toBeVisible()
        await expect(page.getByText(/applied · You save/)).toHaveCount(0)
    })

    test.describe('dine-in inside the geo-fence', () => {
        test.use({ permissions: ['geolocation'], geolocation: { latitude: 12.9716, longitude: 77.5946 } })

        test('the order is placed', async ({ page, seed }) => {
            await page.goto(menuUrl(seed, seed.main.table2, 'dine_in'))
            await addDish(page, 'Paneer Tikka')
            await openCart(page)
            await fillCustomer(page)
            const allow = page.getByRole('button', { name: 'Allow Location' })
            if (await allow.isVisible()) await allow.click()
            await expect(page.getByText('Table location verified')).toBeVisible()
            await page.getByRole('button', { name: 'Place Order' }).click()
            await expect(page.getByText('Placed').first()).toBeVisible()
        })
    })

    test.describe('dine-in outside the geo-fence', () => {
        // About 5 km from the branch.
        test.use({ permissions: ['geolocation'], geolocation: { latitude: 13.0166, longitude: 77.5946 } })

        test('the order is refused with the distance', async ({ page, seed }) => {
            await page.goto(menuUrl(seed, seed.main.table2, 'dine_in'))
            await addDish(page, 'Butter Naan')
            await openCart(page)
            await fillCustomer(page)
            const allow = page.getByRole('button', { name: 'Allow Location' })
            if (await allow.isVisible()) await allow.click()
            await page.getByRole('button', { name: 'Place Order' }).click()
            await expect(page.getByText(/away from Main Branch/)).toBeVisible()
        })
    })
})
