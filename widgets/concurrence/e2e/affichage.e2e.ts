import { expect, test } from 'e2e/fixtures'

test.describe('Widget Concurrence : affichage', () => {
    test(
        "Le widget s'affiche sur la page « 🥊 Concurrence ».",
        {
            annotation: {
                type: 'Prérequis',
                description:
                    'Aller sur la page « 🥊 Concurrence » du document Approbiom',
            },
        },
        async ({ page, gristDoc, gristPages, widgets }) => {
            await page.goto(`/doc/${gristDoc}/p/${gristPages.concurrence}`)

            await test.step("Résultat attendu : le titre « Concurrence et conflits d'usages potentiels entre projets » apparaît.", async () => {
                await expect(
                    widgets.concurrence.getByRole('heading', {
                        name: "Concurrence et conflits d'usages potentiels entre projets",
                    })
                ).toBeVisible()
            })
        }
    )
})
