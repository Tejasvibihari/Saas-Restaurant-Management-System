import { test as setup, expect } from '@playwright/test'
import { URLS, getSeed } from '../support/fixtures.js'

export const AUTH = { super: '.auth/super.json', owner: '.auth/owner.json' }

setup('super admin signs in (email, password, PIN)', async ({ page }) => {
    const seed = await getSeed()
    await page.goto(`${URLS.super}/login`)
    await page.getByLabel('Email').fill(seed.superAdmin.email)
    await page.getByLabel('Password', { exact: true }).fill(seed.password)
    for (const [i, digit] of [...seed.superPin].entries()) {
        await page.getByLabel(`PIN digit ${i + 1} of ${seed.superPin.length}`).fill(digit)
    }
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page).toHaveURL(/\/dashboard$/)
    await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible()
    await page.context().storageState({ path: AUTH.super })
})

setup('restaurant owner signs in (email + password)', async ({ page }) => {
    const seed = await getSeed()
    await page.goto(`${URLS.admin}/login`)
    await page.getByLabel('Email address').fill(seed.main.email)
    await page.getByLabel('Password', { exact: true }).fill(seed.password)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Restaurant Dashboard', level: 1 })).toBeVisible()
    await page.context().storageState({ path: AUTH.owner })
})
