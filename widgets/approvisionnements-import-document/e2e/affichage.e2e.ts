import { expect, test } from 'e2e/fixtures'

test.describe('Widget Importer des approvisionnements depuis un document : affichage', () => {
    test(
        "Le widget s'affiche sur la page « Créer automatiquement ».",
        {
            annotation: {
                type: 'Prérequis',
                description:
                    'Aller sur la page « Créer automatiquement » du document Approbiom',
            },
        },
        async ({ page, gristDoc, gristPages, widgets }) => {
            await page.goto(
                `/doc/${gristDoc}/p/${gristPages.creerAutomatiquement}`
            )

            await test.step('Résultat attendu : le titre « Importer des approvisionnements depuis un document » apparaît.', async () => {
                await expect(
                    widgets.importDocument.getByRole('heading', {
                        name: 'Importer des approvisionnements depuis un document',
                    })
                ).toBeVisible()
            })
        }
    )
})
