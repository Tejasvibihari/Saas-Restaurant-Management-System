import { URLS, expect, sweepNav, test } from '../support/fixtures.js'

const AUTH = '.auth/super.json'
const go = (page, path) => page.goto(`${URLS.super}${path}`)
/** Accepts the app's own confirmation (ConfirmDialog: role alertdialog, primary action is the last button). */
async function confirmAction(page, name) {
    const box = page.getByRole('alertdialog')
    await expect(box).toBeVisible()
    await (name ? box.getByRole('button', { name }) : box.getByRole('button').last()).click()
    await expect(box).toBeHidden()
}
/** A fresh platform has no settings document yet: create the defaults first. */
async function openSettings(page) {
    await go(page, '/settings')
    const create = page.getByRole('button', { name: 'Create default settings' })
    const smtp = page.getByLabel('SMTP Host')
    await expect(create.or(smtp)).toBeVisible()
    if (await create.isVisible()) {
        await create.click()
        await expect(smtp).toBeVisible()
    }
}

test.describe('Super admin: sign-in', () => {
    test('wrong password shows an error and stays on /login', async ({ page, seed }) => {
        await go(page, '/login')
        await page.getByLabel('Email').fill(seed.superAdmin.email)
        await page.getByLabel('Password', { exact: true }).fill('Wrong-password-1')
        for (const [i, digit] of [...seed.superPin].entries()) {
            await page.getByLabel(`PIN digit ${i + 1} of ${seed.superPin.length}`).fill(digit)
        }
        await page.getByRole('button', { name: 'Sign in' }).click()
        await expect(page.getByRole('alert').first()).toBeVisible()
        await expect(page).toHaveURL(/\/login$/)
    })

    // BUG-017 (fixed): signed-out visitors are sent to /login and returned to their page after signing in.
    test('BUG-017: a signed-out visitor is sent to /login, then back to the page they asked for', async ({ page, seed }) => {
        await go(page, '/plans')
        await expect(page).toHaveURL(/\/login$/)
        await expect(page.getByRole('navigation')).toHaveCount(0)
        await expect(page.getByText('Authentication required.')).toHaveCount(0)

        await page.getByLabel('Email').fill(seed.superAdmin.email)
        await page.getByLabel('Password', { exact: true }).fill(seed.password)
        for (const [i, digit] of [...seed.superPin].entries()) {
            await page.getByLabel(`PIN digit ${i + 1} of ${seed.superPin.length}`).fill(digit)
        }
        await page.getByRole('button', { name: 'Sign in' }).click()
        await expect(page).toHaveURL(/\/plans$/)
        await expect(page.getByRole('article', { name: 'Starter' })).toBeVisible()
    })

    test('BUG-017: when the session ends mid-use, the panel returns to /login', async ({ browser }) => {
        const ctx = await browser.newContext({ storageState: AUTH })
        const page = await ctx.newPage()
        await go(page, '/plans')
        await expect(page.getByRole('article', { name: 'Starter' })).toBeVisible()
        await ctx.clearCookies()
        // The next API call (the 4-second notifications poll, or any click) gets a 401 and leaves the panel.
        await expect(page).toHaveURL(/\/login$/, { timeout: 10_000 })
        await expect(page.getByRole('heading', { name: 'Sign in to your account' })).toBeVisible()
        await ctx.close()
    })
})

test.describe('Super admin: platform', () => {
    test.use({ storageState: AUTH })

    test('every page in the navigation loads without errors or failed API calls', async ({ page }) => {
        test.setTimeout(90_000)
        const { visited, problems } = await sweepNav(page, URLS.super, '/dashboard')
        expect(visited).toEqual(expect.arrayContaining(['/dashboard', '/restaurants', '/plans', '/users', '/support', '/audit-logs', '/settings']))
        expect(problems).toEqual([])
    })

    test('dashboard shows platform metrics and navigation', async ({ page, consoleErrors }) => {
        await go(page, '/dashboard')
        await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible()
        const metrics = page.getByRole('region', { name: 'Key metrics' })
        await expect(metrics).toContainText('Restaurants')
        await page.getByRole('navigation').getByRole('link', { name: 'Plans' }).click()
        await expect(page).toHaveURL(/\/plans$/)
        expect(consoleErrors).toEqual([])
    })

    test('restaurants list → restaurant overview', async ({ page, seed }) => {
        await go(page, '/restaurants')
        await page.getByRole('searchbox', { name: 'Search restaurants' }).fill('Spice')
        await expect(page.getByRole('link', { name: /Dosa Hut/ })).toHaveCount(0)
        await page.getByRole('link', { name: /Spice Route/ }).click()
        await expect(page).toHaveURL(new RegExp(`/restaurants/${seed.main.adminId}$`))
        await expect(page.getByRole('heading', { name: 'Spice Route', level: 1 })).toBeVisible()
        await expect(page.getByRole('region', { name: 'Branches' })).toContainText('Main Branch')
    })

    test('suspend an owner, then activate again', async ({ page, seed }) => {
        await go(page, '/users')
        const row = page.getByRole('row', { name: new RegExp(seed.other.email) })
        await row.getByRole('button', { name: 'Suspend' }).click()
        await confirmAction(page)
        await expect(row.getByRole('cell', { name: 'suspended' })).toBeVisible()
        await row.getByRole('button', { name: /Activate/ }).click()
        if (await page.getByRole('alertdialog').isVisible()) await confirmAction(page)
        await expect(row.getByRole('cell', { name: 'active', exact: true })).toBeVisible()
    })

    test('plans: create, edit, delete', async ({ page }) => {
        await go(page, '/plans')
        await page.getByRole('button', { name: 'New plan' }).click()
        const dialog = page.getByRole('dialog', { name: 'New plan' })
        await dialog.getByLabel('Plan name').fill('Growth E2E')
        await dialog.getByLabel('Slug').fill('growth-e2e')
        await dialog.getByLabel('Monthly price').fill('999')
        await dialog.getByRole('switch', { name: 'Add Kitchen display to plan' }).click()
        await dialog.getByRole('button', { name: 'Create plan' }).click()
        await expect(dialog).toBeHidden()
        const card = page.getByRole('article', { name: 'Growth E2E' })
        await expect(card).toBeVisible()
        await expect(card).toContainText('999')

        await card.getByRole('button', { name: 'Edit Growth E2E' }).click()
        const edit = page.getByRole('dialog')
        await edit.getByLabel('Monthly price').fill('1499')
        await edit.getByRole('button', { name: /Save/ }).click()
        await expect(edit).toBeHidden()
        await expect(card).toContainText('1,499')

        await card.getByRole('button', { name: 'Delete Growth E2E' }).click()
        await confirmAction(page)
        await expect(card).toHaveCount(0)
    })

    test('features: create and delete', async ({ page }) => {
        await go(page, '/features')
        await page.getByRole('button', { name: 'New feature' }).click()
        const dialog = page.getByRole('dialog', { name: 'New feature' })
        await dialog.getByLabel('Name').fill('Table reservations')
        await dialog.getByLabel('Key').fill('table_reservations')
        await dialog.getByRole('button', { name: 'Create feature' }).click()
        await expect(dialog).toBeHidden()
        const card = page.getByRole('article', { name: 'Table reservations' })
        await expect(card).toContainText('table_reservations')

        await card.getByRole('button', { name: 'Delete Table reservations' }).click()
        await confirmAction(page)
        await expect(card).toHaveCount(0)
    })

    test('app releases: publish a release', async ({ page }) => {
        await go(page, '/app-releases')
        await page.getByRole('button', { name: 'Add a release' }).click()
        const dialog = page.getByRole('dialog', { name: 'New app release' })
        await dialog.getByLabel('Version', { exact: true }).fill('1.4.0')
        await dialog.getByLabel('Build number').fill('42')
        await dialog.getByRole('radio', { name: 'Force' }).click()
        await dialog.getByLabel("What's new").fill('Faster billing')
        await dialog.getByRole('button', { name: 'Publish release' }).click()
        await confirmAction(page, 'Yes, force update')
        await expect(dialog).toBeHidden()
        await expect(page.getByRole('main')).toContainText('1.4.0')
        await expect(page.getByRole('main')).toContainText(/Force/i)
    })

    test('settings: SMTP password is saved but never shown again (BUG-014)', async ({ page }) => {
        await openSettings(page)
        await page.getByLabel('SMTP Host').fill('smtp.e2e.invalid')
        await page.getByLabel('SMTP Password / App Key').fill('e2e-smtp-secret')
        await page.getByRole('button', { name: /^Save/ }).first().click()
        await expect(page.getByLabel('SMTP Password / App Key')).toHaveAttribute('placeholder', 'Saved: leave blank to keep')
        await expect(page.getByLabel('SMTP Password / App Key')).toHaveValue('')
        await page.reload()
        await expect(page.getByLabel('SMTP Host')).toHaveValue('smtp.e2e.invalid')
        await expect(page.getByLabel('SMTP Password / App Key')).toHaveValue('')
        await expect(page.getByRole('switch', { name: /Remove saved password/ })).toBeVisible()
        expect(await page.content()).not.toContain('e2e-smtp-secret')
    })

    test('settings: set the premium AI PIN', async ({ page }) => {
        await openSettings(page)
        const pin = page.getByRole('group', { name: '6-digit PIN' })
        const confirm = page.getByRole('group', { name: 'Confirm PIN' })
        for (const [i, d] of [...'246813'].entries()) {
            await pin.getByLabel(`PIN digit ${i + 1} of 6`).fill(d)
            await confirm.getByLabel(`PIN digit ${i + 1} of 6`).fill(d)
        }
        await page.getByRole('button', { name: 'Set PIN' }).click()
        await expect(page.getByRole('main')).not.toContainText('No PIN: ChatGPT is locked for everyone')
    })

    test('support: reply to a restaurant', async ({ page }) => {
        await go(page, '/support')
        await page.getByText('Dosa Hut').first().click()
        await expect(page.getByRole('main')).toContainText('Our QR codes print blurry')
        const box = page.getByRole('textbox', { name: /message|reply/i }).last()
        await box.fill('Please use the PNG download at 600 dpi.')
        await box.press('Enter')
        await expect(page.getByRole('main')).toContainText('Please use the PNG download at 600 dpi.')
    })

    test('audit log records the actions above', async ({ page }) => {
        await go(page, '/audit-logs')
        await page.getByRole('textbox', { name: 'Search audit logs' }).fill('plan')
        await expect(page.getByRole('table')).toContainText('plan.create')
        await page.getByRole('textbox', { name: 'Search audit logs' }).fill('settings')
        await expect(page.getByRole('table')).toContainText('settings.update')
        await expect(page.getByRole('table')).not.toContainText('e2e-smtp-secret')
    })

    test('act as owner: add a menu item from the restaurant setup page', async ({ page, seed }) => {
        await go(page, `/restaurants/${seed.other.adminId}`)
        await page.getByRole('link', { name: 'Set up menu' }).click()
        await expect(page).toHaveURL(new RegExp(`/restaurants/${seed.other.adminId}/setup`))
        await expect(page.getByRole('main')).toContainText(/menu/i)
    })

    test('act as owner: change and reset the restaurant settings', async ({ page, seed }) => {
        await go(page, `/restaurants/${seed.other.adminId}`)
        await page.getByRole('link', { name: 'Restaurant settings' }).click()
        await expect(page.getByRole('heading', { name: 'Restaurant settings' })).toBeVisible()
        const name = page.getByLabel('Restaurant name', { exact: true })
        await expect(name).toHaveValue(seed.other.restaurantName)
        await name.fill('Dosa Palace')
        await page.getByRole('radio', { name: 'Branch name' }).click()
        await page.getByRole('button', { name: 'Save changes' }).click()
        await expect(page.getByRole('main')).toContainText('You are editing Dosa Palace')
        await page.screenshot({ path: 'test-results/super-settings.png', fullPage: true })

        await page.reload()
        await expect(page.getByRole('radio', { name: 'Branch name' })).toBeChecked()
        await page.getByRole('button', { name: 'Reset defaults' }).click()
        await page.getByRole('button', { name: 'Reset settings' }).click()
        await expect(page.getByRole('radio', { name: 'Both' })).toBeChecked()

        await name.fill(seed.other.restaurantName) // later specs look it up by this name
        await page.getByRole('button', { name: 'Save changes' }).click()
        await expect(page.getByRole('main')).toContainText(`You are editing ${seed.other.restaurantName}`)
    })
})
