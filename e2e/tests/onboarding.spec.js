import { CONTROL, URLS, expect, getOutbox, test } from '../support/fixtures.js'

/**
 * Full owner signup: email code → password → the 7 onboarding steps → paid plan through Razorpay.
 *
 * Razorpay is faked on both sides, nothing reaches razorpay.com:
 * - Browser: checkout.razorpay.com/v1/checkout.js is route-intercepted and replaced by a tiny `window.Razorpay`
 *   that asks the test to "pay" (exposeFunction) instead of opening Razorpay's popup.
 * - Server: support/server.mjs answers api.razorpay.com in-process (create order, fetch order) with test keys.
 *   POST :3020/razorpay/pay returns what Razorpay Checkout would hand the browser: order id, payment id and the
 *   HMAC signature (or a forged one).
 */
const FAKE_CHECKOUT = `
window.Razorpay = function (options) {
    const handlers = {}
    return {
        on(event, fn) { handlers[event] = fn },
        async open() {
            const result = await window.__e2eCheckout({
                key: options.key, amount: options.amount, currency: options.currency,
                order_id: options.order_id, description: options.description,
            })
            if (result.failed) handlers['payment.failed']?.({ error: { description: result.description } })
            else options.handler(result)
        },
    }
}`

test.describe('Owner signup and onboarding', () => {
    test('signup → 7 steps → pay for Pro with Razorpay (forged payment refused, real one activates)', async ({ page, request, seed }) => {
        test.setTimeout(120_000)
        const email = `neha-${Date.now()}@e2e.test`
        const checkouts = []
        let payMode = 'forge'

        await page.route('https://checkout.razorpay.com/**', (route) =>
            route.fulfill({ contentType: 'text/javascript', body: FAKE_CHECKOUT }))
        await page.exposeFunction('__e2eCheckout', async (options) => {
            checkouts.push(options)
            const res = await request.post(`${CONTROL}/razorpay/pay`, { data: { orderId: options.order_id, forge: payMode === 'forge' } })
            return res.json()
        })

        // Step 1: account (email code from the outbox, then a password)
        await page.goto(`${URLS.admin}/signup`)
        await page.getByLabel('Full name').fill('Neha New')
        await page.getByLabel('Email or mobile number').fill(email)
        await page.getByRole('button', { name: 'Send verification code' }).click()
        await expect(page.getByRole('heading', { name: 'Verify your email' })).toBeVisible()
        let code
        await expect(async () => {
            const mail = (await getOutbox()).findLast((m) => m.to === email)
            code = String(mail?.text ?? '').match(/\b(\d{6})\b/)?.[1]
            expect(code).toBeTruthy()
        }).toPass({ timeout: 10_000 })
        for (const [i, d] of [...code].entries()) await page.getByLabel(`Digit ${i + 1} of 6`).fill(d)
        await page.getByRole('button', { name: 'Verify', exact: true }).click()
        await expect(page.getByRole('heading', { name: 'Create a password' })).toBeVisible()
        await page.getByLabel('Password', { exact: true }).fill(seed.password)
        await page.getByRole('button', { name: 'Create account' }).click()

        // Step 2: identity
        await expect(page.getByText('Step 2 of 7 · Identity')).toBeVisible()
        await page.getByLabel('Restaurant name').fill("Neha's Kitchen")
        await page.getByLabel('Cuisine / category').selectOption({ label: 'North Indian' })
        await page.getByLabel('City').fill('Patna')
        await page.getByRole('button', { name: 'Continue' }).click()

        // Step 3: branch (required fields are checked first)
        await expect(page.getByText('Step 3 of 7 · Branch')).toBeVisible()
        await page.getByRole('button', { name: 'Continue' }).click()
        await expect(page.getByRole('alert').filter({ hasText: 'Enter the branch address.' })).toBeVisible()
        await page.getByLabel('Branch name').fill('Boring Road')
        await page.getByLabel('Address').fill('12 Boring Road, Patna')
        await page.getByLabel('Contact number').fill('9876501234')
        await page.getByRole('button', { name: 'Continue' }).click()

        // Step 4: manager (owner manages it)
        await expect(page.getByText('Step 4 of 7 · Manager')).toBeVisible()
        await page.getByRole('radio', { name: /^I will manage this branch/ }).check()
        await page.getByRole('button', { name: 'Continue' }).click()

        // Step 5: menu
        await expect(page.getByText('Step 5 of 7 · Menu')).toBeVisible()
        await page.getByRole('radio', { name: /^Add menu items manually/ }).check()
        await page.getByLabel('Item 1 name').fill('Dal Makhani')
        await page.getByLabel('Item 1 price').fill('180')
        await page.getByRole('button', { name: 'Save & continue' }).click()

        // Step 6: theme
        await expect(page.getByText('Step 6 of 7 · Theme')).toBeVisible()
        await expect(page.getByRole('radio', { name: /^North Indian/ })).toBeChecked() // suggested from the cuisine
        await page.getByRole('button', { name: 'Apply theme' }).click()

        // Step 7: plan + payment
        await expect(page.getByRole('heading', { name: 'Your restaurant is ready!' })).toBeVisible()
        await page.getByRole('button', { name: /^Pro ₹499\/mo/ }).click()
        const pay = page.getByRole('button', { name: 'Pay ₹499 & Activate Pro' })

        // A payment with a forged signature is refused, and onboarding stays open.
        await pay.click()
        await expect(page.getByText('Payment signature verification failed.')).toBeVisible()
        await expect(page).toHaveURL(/\/onboarding$/)

        // A real payment activates Pro and opens the dashboard.
        payMode = 'pay'
        await pay.click()
        await expect(page.getByRole('heading', { name: 'Restaurant Dashboard', level: 1 })).toBeVisible()

        // Checkout was opened with the server's order: test key, ₹499 in paise.
        expect(checkouts).toHaveLength(2)
        for (const c of checkouts) {
            expect(c).toMatchObject({ key: 'rzp_test_e2e', amount: 49900, currency: 'INR', description: 'Pro (monthly)' })
            expect(c.order_id).toMatch(/^order_E2E/)
        }

        // The account really has Pro now (server state, not just the UI).
        const me = await (await page.request.get(`${URLS.api}/admin/auth/me`)).json()
        expect(me.user.onboarding.isComplete).toBe(true)
        expect(me.user.subscription).toMatchObject({ planSlug: 'pro', status: 'active', billingCycle: 'monthly' })
        expect(me.user.subscription.features.map((f) => f.key)).toContain('kitchen_display')

        // The Razorpay order was created for this account, plan and cycle.
        const orders = await (await request.get(`${CONTROL}/razorpay/orders`)).json()
        const paid = orders.find((o) => o.id === checkouts[1].order_id)
        expect(paid).toMatchObject({ amount: 49900, status: 'paid', notes: { adminId: me.user.id, planId: seed.proPlan.id, billingCycle: 'monthly' } })

        // The menu step's dish exists.
        await page.goto(`${URLS.admin}/menu`)
        await expect(page.getByRole('heading', { name: 'Dal Makhani', level: 3 })).toBeVisible()
    })
})
