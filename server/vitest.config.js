import { defineConfig } from 'vitest/config'

export default defineConfig({
    test: {
        environment: 'node',
        globals: false,
        // One in-memory MongoDB for the run; each test file gets its own database.
        globalSetup: ['./tests/setup/globalSetup.js'],
        // env.js runs first so nothing can import config/env.js with the real .env values.
        setupFiles: ['./tests/setup/env.js', './tests/setup/db.js'],
        include: ['tests/**/*.test.js'],
        pool: 'forks',
        testTimeout: 30_000,
        hookTimeout: 120_000,
        coverage: {
            provider: 'v8',
            include: ['src/**/*.js', 'index.js'],
            exclude: ['src/seeds/**'],
            reporter: ['text-summary', 'text', 'html', 'json-summary'],
            reportsDirectory: './coverage',
            thresholds: {
                lines: 80,
                // Higher bar for the security- and money-critical code.
                'src/middleware/**': { lines: 90 },
                'src/modules/admin/auth/**': { lines: 90 },
                'src/modules/superAdmin/auth/**': { lines: 90 },
                'src/modules/admin/staff/staffPermissions.js': { lines: 90 },
                'src/services/billing.service.js': { lines: 90 },
            },
        },
    },
})
