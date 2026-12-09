import { expect, test } from 'e2e/fixtures'

test.describe('Widget Rechercher une entreprise : affichage', () => {
    test(
        "Le widget s'affiche sur la page « 1. Plan d'approvisionnement ».",
        {
            annotation: {
                type: 'Prérequis',
                description:
                    "Aller sur la page « 1. Plan d'approvisionnement » du document Approbiom",
            },
        },
        async ({ page, gristDoc, gristPages, widgets }) => {
            await page.goto(
                `/doc/${gristDoc}/p/${gristPages.planDApprovisionnement}`
            )

            await test.step('Résultat attendu : le titre « Rechercher une entreprise » apparaît.', async () => {
                await expect(
                    widgets.rechercherEntreprise.getByRole('heading', {
                        name: 'Rechercher une entreprise',
                    })
                ).toBeVisible()
            })
        }
    )
})
