import { expect, test } from 'e2e/fixtures'

test('le widget d’import s’affiche', async ({
    page,
    gristDoc,
    gristPages,
    widgetURLs,
}) => {
    await page.goto(`/doc/${gristDoc}/p/${gristPages.creerAutomatiquement}`)

    const widget = page.frameLocator(
        `iframe[src^="${widgetURLs.importDocument}"]`
    )
    await expect(
        widget.getByRole('heading', {
            name: 'Importer des approvisionnements depuis un document',
        })
    ).toBeVisible()
})
