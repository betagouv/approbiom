import { expect, test } from 'e2e/fixtures'

test.describe('Widget Ressource : affichage', () => {
    test(
        "Le widget s'affiche sur la page « 🌽 Ressources ».",
        {
            annotation: {
                type: 'Prérequis',
                description:
                    'Aller sur la page « 🌽 Ressources » du document Approbiom',
            },
        },
        async ({ page, gristDoc, gristPages, widgets }) => {
            await page.goto(`/doc/${gristDoc}/p/${gristPages.ressources}`)

            // The widget has no heading: its search field is the first element shown.
            await test.step('Résultat attendu : le champ « Rechercher un plan d’approvisionnement » apparaît.', async () => {
                await expect(
                    widgets.ressource.getByRole('combobox', {
                        name: 'Rechercher un plan d’approvisionnement',
                    })
                ).toBeVisible()
            })
        }
    )
})
