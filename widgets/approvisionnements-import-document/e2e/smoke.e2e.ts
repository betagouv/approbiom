import { expect, test } from 'e2e/fixtures'

const IMPORT_PAGE_ID = 118
const DEV_WIDGET_URL =
    'http://localhost:5173/approvisionnements-import-document/'

test('le widget d’import s’affiche', async ({ page, gristDoc }) => {
    await page.goto(`/doc/${gristDoc}/p/${IMPORT_PAGE_ID}`)

    const widget = page.frameLocator(`iframe[src^="${DEV_WIDGET_URL}"]`)
    await expect(
        widget.getByRole('heading', {
            name: 'Importer des approvisionnements depuis un document',
        })
    ).toBeVisible()
})
