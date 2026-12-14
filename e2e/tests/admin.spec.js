import { URLS, expect, getOutbox, test } from '../support/fixtures.js'

const OWNER = '.auth/owner.json'
const go = (page, path) => page.goto(`${URLS.admin}${path}`)
const main = (page) => page.getByRole('main')

/** The admin panel's own confirmation dialog: the primary action is the last button. */
async function confirmAction(page, name) {
    const box = page.getByRole('alertdialog').or(page.getByRole('dialog')).last()
    await expect(box).toBeVisible()
    await (name ? box.getByRole('button', { name }) : box.getByRole('button').last()).click()
}

async function staffLogin(page, phone, pin) {
    await go(page, '/login')
    await page.getByRole('button', { name: 'Staff / Manager (PIN)' }).click()
    await page.getByLabel('Mobile number').fill(phone)
    await page.getByLabel('6-digit PIN').fill(pin)
    await page.getByRole('button', { name: 'Sign in with PIN' }).click()
}

test.describe('Admin: sign-in', () => {
    test('owner: wrong password shows an error', async ({ page, seed }) => {
        await go(page, '/login')
        await page.getByLabel('Email address').fill(seed.main.email)
        await page.getByLabel('Password', { exact: true }).fill('Wrong-password-1')
        await page.getByRole('button', { name: 'Sign in', exact: true }).click()
        await expect(page.getByText(/invalid|incorrect|wrong/i).first()).toBeVisible()
        await expect(page).toHaveURL(/\/login/)
    })

    test('kitchen staff signs in with PIN and only sees permitted pages', async ({ page, seed }) => {
        await staffLogin(page, seed.main.kitchen.phone, seed.staffPin)
        await expect(page).not.toHaveURL(/\/login/)
        const nav = page.getByRole('navigation').first()
        await expect(nav.getByRole('link', { name: 'Orders' })).toBeVisible()
        await expect(nav.getByRole('link', { name: 'Branches & Staff' })).toHaveCount(0)
        await expect(nav.getByRole('link', { name: 'Coupons' })).toHaveCount(0)
        await expect(nav.getByRole('link', { name: 'Settings' })).toHaveCount(0)

        // Typing the URL does not open the staff page either.
        await go(page, '/staff')
        await expect(main(page).getByRole('button', { name: '+ Add Staff' })).toHaveCount(0)
    })

    test('staff: wrong PIN is refused', async ({ page, seed }) => {
        await staffLogin(page, seed.main.cashier.phone, '000000')
        await expect(page.getByText(/invalid|incorrect|wrong/i).first()).toBeVisible()
        await expect(page).toHaveURL(/\/login/)
    })
})

test.describe('Admin: signup', () => {
    test('new owner: email OTP verifies the account and opens onboarding', async ({ page }) => {
        const email = `new-owner-${Date.now()}@e2e.test`
        await go(page, '/signup')
        await page.getByLabel('Full name').fill('Neha New')
        await page.getByLabel('Email or mobile number').fill(email)
        await page.getByRole('button', { name: 'Send verification code' }).click()

        let code
        await expect(async () => {
            const mail = (await getOutbox()).findLast((m) => m.to === email)
            code = String(mail?.text ?? mail?.html ?? '').match(/\b(\d{6})\b/)?.[1]
            expect(code).toBeTruthy()
        }).toPass({ timeout: 10_000 })

        await expect(page.getByRole('heading', { name: 'Verify your email' })).toBeVisible()
        for (const [i, d] of [...code].entries()) await page.getByLabel(`Digit ${i + 1} of 6`).fill(d)
        const verify = page.getByRole('button', { name: 'Verify', exact: true })
        if (await verify.isEnabled()) await verify.click()
        await expect(page.getByRole('heading', { name: 'Verify your email' })).toBeHidden()
        await expect(page).not.toHaveURL(/\/login/)
    })
})

test.describe('Admin: owner', () => {
    test.use({ storageState: OWNER })

    test('dashboard and navigation', async ({ page, consoleErrors }) => {
        await go(page, '/')
        await expect(page.getByRole('heading', { name: 'Restaurant Dashboard', level: 1 })).toBeVisible()
        await expect(main(page)).toContainText('2 dishes · 2 staff')
        await page.getByRole('navigation').first().getByRole('link', { name: 'Menu', exact: true }).click()
        await expect(page.getByRole('heading', { name: 'Menu', level: 1 })).toBeVisible()
        expect(consoleErrors.filter((e) => !/favicon|DevTools/i.test(e))).toEqual([])
    })

    test('menu: create a category and a dish, toggle stock, delete the dish', async ({ page }) => {
        await go(page, '/menu')
        await page.getByRole('button', { name: '+ Category' }).click()
        const cat = page.getByRole('dialog', { name: 'New food category' })
        await cat.getByLabel('Category name').fill('Desserts')
        await cat.getByRole('button', { name: 'Create category' }).click()
        await expect(cat).toBeHidden()
        await expect(main(page).getByRole('button', { name: /^Desserts/ })).toBeVisible()

        await page.getByRole('button', { name: '+ Add Dish' }).click()
        const dish = page.getByRole('dialog', { name: 'Create menu item' })
        await dish.getByPlaceholder('e.g. Margherita Pizza, Veg Chowmein, Family Combo').fill('Gulab Jamun')
        await dish.getByRole('combobox').first().selectOption({ label: 'Desserts' })
        await dish.getByPlaceholder('100').fill('80')
        await dish.getByRole('button', { name: 'Add to menu' }).click()
        await expect(dish).toBeHidden()

        // innermost element holding both the dish heading and its buttons = the dish card
        const card = main(page).locator('div')
            .filter({ has: page.getByRole('heading', { name: 'Gulab Jamun', level: 3 }) })
            .filter({ has: page.getByRole('button', { name: 'Delete', exact: true }) }).last()
        await expect(card).toContainText('₹80')
        await card.getByRole('button', { name: 'In stock' }).click()
        await expect(card.getByRole('button', { name: 'Unavailable' })).toBeVisible()
        await card.getByRole('button', { name: 'Delete' }).click()
        await confirmAction(page)
        await expect(page.getByRole('heading', { name: 'Gulab Jamun', level: 3 })).toHaveCount(0)
    })

    test('take order (POS) for a table, then move it through the kitchen flow', async ({ page }) => {
        await go(page, '/take-order')
        await page.getByRole('button', { name: /^Table T1/ }).click()
        await expect(main(page)).toContainText('Taking order for Table T1.')
        await main(page).locator('div')
            .filter({ has: page.getByText('Paneer Tikka', { exact: true }) })
            .filter({ has: page.getByRole('button', { name: '+ Add' }) }).last()
            .getByRole('button', { name: '+ Add' }).click()
        await page.getByPlaceholder('Customer name (optional)').fill('Walk-in Ravi')
        await page.getByRole('button', { name: 'Place Order' }).click()
        await expect(page.getByRole('button', { name: 'Place Order' })).toBeHidden()

        await go(page, '/orders')
        const order = main(page).locator('div')
            .filter({ hasText: 'Walk-in Ravi' })
            .filter({ has: page.getByRole('button', { name: /^(Start Preparing|Mark Ready|Mark Served|Complete & Close)$/ }) }).last()
        await expect(order).toContainText('Paneer Tikka')
        for (const [action, label] of [['Start Preparing', 'Mark Ready'], ['Mark Ready', 'Mark Served'], ['Mark Served', 'Complete & Close']]) {
            await order.getByRole('button', { name: action }).click()
            await expect(order.getByRole('button', { name: label })).toBeVisible()
        }
    })

    test('coupons: create, pause and delete', async ({ page }) => {
        await go(page, '/coupons')
        await page.getByRole('button', { name: '+ Create Coupon' }).click()
        const dialog = page.getByRole('dialog').last()
        await dialog.getByPlaceholder('e.g. WELCOME20').fill('DIWALI25')
        await dialog.getByPlaceholder('e.g. Weekend 20% Off').fill('Diwali 25% off')
        await dialog.locator('input[type="number"]').first().fill('25')
        await dialog.getByRole('button', { name: 'Create Coupon' }).click()
        await expect(main(page)).toContainText('DIWALI25')

        const card = main(page).locator('div')
            .filter({ has: page.getByText('DIWALI25', { exact: true }) })
            .filter({ has: page.getByRole('button', { name: /^(Pause|Activate)$/ }) }).last()
        await card.getByRole('button', { name: 'Pause' }).click()
        await expect(card.getByRole('button', { name: 'Activate' })).toBeVisible()
        await card.getByRole('button', { name: 'Delete' }).click()
        await confirmAction(page)
        await expect(main(page)).not.toContainText('DIWALI25')
    })

    test('inventory: add stock to an item', async ({ page }) => {
        await go(page, '/inventory')
        await expect(main(page)).toContainText('20kg')
        await main(page).getByRole('button', { name: 'Add', exact: true }).first().click()
        const dialog = page.getByRole('dialog').last()
        await dialog.getByRole('spinbutton', { name: 'How much did you buy?' }).fill('5')
        await dialog.getByLabel('Note (optional)').fill('Morning delivery')
        await dialog.getByRole('button', { name: 'Add to stock' }).click()
        await expect(dialog).toBeHidden()
        await expect(main(page)).toContainText('25kg')
    })

    test('staff: add a waiter; the generated PIN is shown once and works', async ({ page, browser }) => {
        await go(page, '/staff')
        await page.getByRole('button', { name: '+ Add Staff' }).click()
        const dialog = page.getByRole('dialog', { name: 'Add Staff to Main Branch' })
        await dialog.getByPlaceholder('e.g. Amit Verma').fill('Wasim Waiter')
        await dialog.getByPlaceholder('+91 98765 00000').fill('9811100055')
        await dialog.getByRole('button', { name: 'Add staff member' }).click()

        const pinBox = page.getByRole('dialog', { name: 'Login PIN for Wasim Waiter' })
        await expect(pinBox).toBeVisible()
        const pin = (await pinBox.getByLabel(/^PIN /).innerText()).trim()
        expect(pin).toMatch(/^\d{6}$/)
        await pinBox.getByRole('button', { name: "I've noted the PIN" }).click()
        await expect(pinBox).toBeHidden()
        await expect(main(page).getByRole('heading', { name: 'Wasim Waiter', level: 3 })).toBeVisible()

        // Empty storage: browser.newContext() would otherwise inherit the owner session from test.use.
        const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } })
        const staffPage = await ctx.newPage()
        await staffLogin(staffPage, '9811100055', pin)
        await expect(staffPage).not.toHaveURL(/\/login/)
        await ctx.close()
    })

    test('reports and settings pages load', async ({ page }) => {
        await go(page, '/reports')
        await expect(page.getByRole('button', { name: 'Export CSV' })).toBeVisible()
        await go(page, '/settings')
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    })

    test('support: send a message to the super admin', async ({ page }) => {
        await go(page, '/support')
        await page.getByPlaceholder('Type your message to Super Admin…').fill('How do I add a second branch?')
        await page.getByRole('button', { name: 'Send' }).click()
        await expect(main(page)).toContainText('How do I add a second branch?')
    })

    test('logout returns to the login page', async ({ browser }) => {
        // Separate context, so the saved owner session used by the other tests stays valid.
        const ctx = await browser.newContext({ storageState: OWNER })
        const page = await ctx.newPage()
        await go(page, '/')
        await page.getByRole('button', { name: /log ?out|sign ?out/i }).or(page.getByRole('button', { name: /profile|account|menu/i })).first().click()
        const logout = page.getByRole('button', { name: /log ?out|sign ?out/i }).or(page.getByRole('menuitem', { name: /log ?out|sign ?out/i }))
        if (await logout.first().isVisible()) await logout.first().click()
        await expect(page).toHaveURL(/\/login/)
        await ctx.close()
    })
})
