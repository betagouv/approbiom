import { defineConfig, devices } from '@playwright/test'

// Read from ".env" file.
process.loadEnvFile()

export default defineConfig({
    testDir: './widgets',
    testMatch: '**/*.e2e.ts',
    // Run all tests in parallel.
    fullyParallel: true,

    // Limit the whole test run, so that it fails with a report instead of hanging.
    globalTimeout: 60 * 60 * 1000,

    // Reporter to use
    reporter: 'html',

    use: {
        // Base URL to use in actions like `await page.goto('/')`.
        baseURL: process.env.GRIST_DEV_URL,

        trace: 'retain-on-failure',
    },
    // Configure projects for major browsers.
    projects: [
        {
            name: 'chromium',
            use: { ...devices['Desktop Chrome'] },
        },
    ],
    webServer: {
        command: 'pnpm run dev:vite',
        url: 'http://localhost:5173',
        reuseExistingServer: true,
    },
})
