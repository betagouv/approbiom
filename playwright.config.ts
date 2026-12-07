import { defineConfig, devices } from '@playwright/test'
import { AUTH_FILE } from './e2e/auth'

// Read from ".env.e2e" file.
process.loadEnvFile('.env.e2e')

export default defineConfig({
    testMatch: '**/*.e2e.ts',
    // Run all tests in parallel.
    fullyParallel: true,

    // Limit the whole test run, so that it fails with a report instead of hanging.
    globalTimeout: 60 * 60 * 1000,

    // Reporter to use
    reporter: [['html', { open: 'never' }]],

    use: {
        // Base URL to use in actions like `await page.goto('/')`.
        baseURL: `${process.env.GRIST_DEV_URL}/o/docs`,
        trace: 'retain-on-failure',
    },

    projects: [
        { name: 'setup', testMatch: 'e2e/grist.setup.ts' },
        {
            name: 'chromium',
            use: {
                ...devices['Desktop Chrome'], // Use prepared auth state.
                storageState: AUTH_FILE,
            },
            dependencies: ['setup'],
        },
    ],
    webServer: {
        command: 'pnpm run dev:vite',
        url: process.env.WIDGETS_DEV_URL,
        reuseExistingServer: true,
    },
})
