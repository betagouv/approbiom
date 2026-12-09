import { expect, test } from 'e2e/fixtures'

test.describe('Widget Suivi utilisateur : affichage', () => {
    test(
        "Le widget s'affiche sur la page « 🖱️ Suivi utilisateur ».",
        {
            annotation: {
                type: 'Prérequis',
                description:
                    'Aller sur la page « 🖱️ Suivi utilisateur » du document Approbiom',
            },
        },
        async ({ page, gristDoc, gristPages, widgets }) => {
            await page.goto(`/doc/${gristDoc}/p/${gristPages.suiviUtilisateur}`)

            await test.step('Résultat attendu : le titre « Suivi des interactions utilisateur » apparaît.', async () => {
                await expect(
                    widgets.suiviUtilisateur.getByRole('heading', {
                        name: 'Suivi des interactions utilisateur',
                    })
                ).toBeVisible()
            })
        }
    )
})
