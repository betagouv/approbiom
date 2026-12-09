import { expect, test } from 'e2e/fixtures'

test.describe('Widget Accueil : affichage', () => {
    test(
        "Le widget s'affiche sur la page « 🏠 Accueil ».",
        {
            annotation: {
                type: 'Prérequis',
                description:
                    'Aller sur la page « 🏠 Accueil » du document Approbiom',
            },
        },
        async ({ page, gristDoc, gristPages, widgets }) => {
            await page.goto(`/doc/${gristDoc}/p/${gristPages.accueil}`)

            await test.step('Résultat attendu : le titre « Suivi des plans d’approvisionnement » apparaît.', async () => {
                await expect(
                    widgets.accueil.getByRole('heading', {
                        name: 'Suivi des plans d’approvisionnement',
                    })
                ).toBeVisible()
            })
        }
    )

    test(
        "Le widget s'affiche sur la page « 4. Vérifications ».",
        {
            annotation: {
                type: 'Prérequis',
                description:
                    'Aller sur la page « 4. Vérifications » du document Approbiom',
            },
        },
        async ({ page, gristDoc, gristPages, widgets }) => {
            await page.goto(`/doc/${gristDoc}/p/${gristPages.verifications}`)

            await test.step('Résultat attendu : le titre « Suivi des plans d’approvisionnement » apparaît.', async () => {
                await expect(
                    widgets.accueil.getByRole('heading', {
                        name: 'Suivi des plans d’approvisionnement',
                    })
                ).toBeVisible()
            })
        }
    )
})
