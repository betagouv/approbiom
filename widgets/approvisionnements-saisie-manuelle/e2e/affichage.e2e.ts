import { expect, test } from 'e2e/fixtures'

test.describe('Widget Saisir des approvisionnements : affichage', () => {
    test(
        "Le widget s'affiche sur la page « Créer manuellement ».",
        {
            annotation: {
                type: 'Prérequis',
                description:
                    'Aller sur la page « Créer manuellement » du document Approbiom',
            },
        },
        async ({ page, gristDoc, gristPages, widgets }) => {
            await page.goto(
                `/doc/${gristDoc}/p/${gristPages.creerManuellement}`
            )

            await test.step('Résultat attendu : le titre « Saisir des approvisionnements » apparaît.', async () => {
                await expect(
                    widgets.saisieManuelle.getByRole('heading', {
                        name: 'Saisir des approvisionnements',
                    })
                ).toBeVisible()
            })
        }
    )

    test(
        "Le widget s'affiche sur la page « 5. Corrections > Approvisionnements ».",
        {
            annotation: {
                type: 'Prérequis',
                description:
                    'Aller sur la page « 5. Corrections > Approvisionnements » du document Approbiom',
            },
        },
        async ({ page, gristDoc, gristPages, widgets }) => {
            await page.goto(
                `/doc/${gristDoc}/p/${gristPages.correctionsApprovisionnements}`
            )

            await test.step('Résultat attendu : le titre « Saisir des approvisionnements » apparaît.', async () => {
                await expect(
                    widgets.saisieManuelle.getByRole('heading', {
                        name: 'Saisir des approvisionnements',
                    })
                ).toBeVisible()
            })
        }
    )
})
