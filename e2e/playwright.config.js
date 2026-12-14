import { defineConfig, devices } from '@playwright/test'

// Ports are pinned here (CLI flags / env only, the apps' own configs are untouched):
// API 3019 (+ control 3020), super 5183, admin 5184, customer 5185, landing 3100.
// They differ from the usual dev ports (5173-5175) so E2E can run while your own dev servers are up.
const API = 'http://localhost:3019'
const reuse = !process.env.CI && process.env.E2E_REUSE === '1'

const vite = (app, port) => ({
    command: `npm run dev -- --port ${port} --strictPort --bypass-lock`,
    cwd: `../${app}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: reuse,
    timeout: 120_000,
    env: {
        VITE_API_URL: API,
        VITE_CUSTOMER_URL: 'http://localhost:5185',
        VITE_ADMIN_URL: 'http://localhost:5184',
        VITE_SUPER_ADMIN_URL: 'http://localhost:5183',
        VITE_GOOGLE_CLIENT_ID: '',
    },
})

export default defineConfig({
    testDir: './tests',
    outputDir: './test-results',
    fullyParallel: false,
    workers: 1, // one shared seeded database; specs run in order
    retries: process.env.CI ? 1 : 0,
    timeout: 60_000,
    expect: { timeout: 10_000 },
    reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
    globalTeardown: './support/globalTeardown.js',
    use: {
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
        video: 'off',
        actionTimeout: 15_000,
    },
    projects: [
        // Logs in once per role through the real login pages and saves the sessions (auth rate limits are 10-20 per 15 min).
        { name: 'setup', testMatch: /auth\.setup\.js/ },
        { name: 'chromium', use: { ...devices['Desktop Chrome'] }, dependencies: ['setup'], testIgnore: /auth\.setup\.js/ },
    ],
    webServer: [
        {
            command: 'node support/server.mjs',
            url: 'http://127.0.0.1:3020/health',
            reuseExistingServer: reuse,
            timeout: 120_000,
            stdout: 'pipe',
        },
        vite('super', 5183),
        vite('admin', 5184),
        vite('customer', 5185),
        {
            command: 'npx next dev --port 3100',
            cwd: '../landing',
            env: { NEXT_PUBLIC_ADMIN_URL: 'http://localhost:5184', NEXT_PUBLIC_SITE_URL: 'http://localhost:3100' },
            url: 'http://localhost:3100',
            reuseExistingServer: reuse,
            timeout: 180_000,
        },
    ],
})
