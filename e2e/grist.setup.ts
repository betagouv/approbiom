import { test as setup, expect } from '@playwright/test'
import { AUTH_FILE } from './auth'

setup('authenticate', async ({ page }) => {
    // Without a login system, /login signs in as GRIST_DEFAULT_EMAIL, shown as "You".
    await page.goto('/login')

    await expect(
        page.getByRole('heading', { name: 'Welcome to Grist, You!' })
    ).toBeVisible()

    await page.context().storageState({ path: AUTH_FILE })
})
