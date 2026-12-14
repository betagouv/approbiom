import { addRecords, fetchRecords, type GristApi } from 'e2e/grist-api'
import { expect, test } from 'e2e/fixtures'

// Two seed plans in « projet », the statut the widget opens on, in two communes.
const VALBOIS = 'Chaufferie Hôpital de Valbois'
const MONTCLAIR = 'Réseau de chaleur de Montclair'

async function findId(
    api: GristApi,
    docId: string,
    table: string,
    filter: Record<string, (string | number)[]>
): Promise<number> {
    const [record] = await fetchRecords(api, docId, table, filter)
    if (!record) {
        throw new Error(`No ${table} record for ${JSON.stringify(filter)}.`)
    }
    return record.id
}

// The seed plans in « projet » have no approvisionnement, and the widget lists
// only plans with one.
async function addApprovisionnement(
    api: GristApi,
    docId: string,
    installation: string
): Promise<void> {
    const installationId = await findId(api, docId, 'Installation', {
        Nom: [installation],
    })
    await addRecords(api, docId, 'Approvisionnement', [
        {
            Plan_d_approvisionnement: await findId(
                api,
                docId,
                'Plan_d_approvisionnement',
                { Installation: [installationId] }
            ),
            Ressource: await findId(api, docId, 'Meta_Ressource', {
                Code_ressource_Approbiom: ['1A-PFA'],
            }),
            Departement_de_provenance: await findId(
                api,
                docId,
                'INSEE_Departement',
                { DEP: ['19'] }
            ),
            Pays_de_provenance: 'France',
            Fournisseur: await findId(api, docId, 'Entreprise', {
                Denomination: ['Bois Énergie du Limousin'],
            }),
            Total_en_tMv_an_: 1000,
        },
    ])
}

test.describe('Widget Concurrence', () => {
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

    test(
        'Un seul plan est sélectionné à la fois, dans le tableau ou sur la carte, et mis en avant dans les deux.',
        {
            annotation: [
                {
                    type: 'Prérequis',
                    description: `Les plans « ${VALBOIS} » et « ${MONTCLAIR} », au statut projet, ont chacun un approvisionnement en plaquettes forestières.`,
                },
                {
                    type: 'Prérequis',
                    description:
                        'Aller sur la page « 🥊 Concurrence » du document Approbiom',
                },
            ],
        },
        async ({ page, request, baseURL, gristDoc, gristPages, widgets }) => {
            if (!baseURL) throw new Error('baseURL is not set.')
            const api = { request, baseURL }
            await addApprovisionnement(api, gristDoc, VALBOIS)
            await addApprovisionnement(api, gristDoc, MONTCLAIR)

            const widget = widgets.concurrence
            const radio = (plan: string) =>
                widget.getByRole('radio', {
                    name: `Sélectionner le plan ${plan} (création)`,
                })
            // DSFR draws the radio on its label, which takes the click.
            const radioLabel = (plan: string) =>
                widget.locator('label', {
                    has: widget.getByText(
                        `Sélectionner le plan ${plan} (création)`,
                        { exact: true }
                    ),
                })
            // The rows of a plan: its header row, then its ressources.
            const planRows = (plan: string) =>
                widget.locator('tbody', {
                    has: widget.getByRole('button', {
                        name: `${plan} (création)`,
                    }),
                })
            // A pin is named by its commune, then its plans, in any order.
            const pin = (plan: string) =>
                widget.getByRole('button', {
                    name: new RegExp(`(: |, )${plan}`),
                })
            // The pin of a plan selected or hovered is drawn in pink.
            const PINK = /%23ce614a/
            const labels = widget.locator('.leaflet-tooltip-pane')

            await page.goto(`/doc/${gristDoc}/p/${gristPages.concurrence}`)

            await test.step(`1. Cocher le bouton radio du plan « ${VALBOIS} » dans le tableau`, async () => {
                await radioLabel(VALBOIS).click()
            })

            await test.step(`Résultat attendu : son bouton radio est coché et, sur la carte, le pin de « ${VALBOIS} » passe en rose.`, async () => {
                await expect(radio(VALBOIS)).toBeChecked()
                await expect(pin(VALBOIS)).toHaveAttribute('src', PINK)
                await expect(pin(MONTCLAIR)).not.toHaveAttribute('src', PINK)
            })

            await test.step(`2. Cliquer sur la ligne du plan « ${MONTCLAIR} », ailleurs que sur son nom`, async () => {
                await planRows(MONTCLAIR)
                    .getByText('Bois Énergie du Limousin')
                    .click()
            })

            await test.step(`Résultat attendu : seul le plan « ${MONTCLAIR} » est sélectionné, dans le tableau comme sur la carte.`, async () => {
                await expect(radio(MONTCLAIR)).toBeChecked()
                await expect(radio(VALBOIS)).not.toBeChecked()
                await expect(pin(MONTCLAIR)).toHaveAttribute('src', PINK)
                await expect(pin(VALBOIS)).not.toHaveAttribute('src', PINK)
            })

            await test.step('3. Appuyer sur Échap', async () => {
                await page.keyboard.press('Escape')
            })

            await test.step("Résultat attendu : plus aucun plan n'est sélectionné.", async () => {
                // Its pin stays pink while the pointer rests on its row.
                await expect(radio(MONTCLAIR)).not.toBeChecked()
                await expect(radio(VALBOIS)).not.toBeChecked()
            })

            await test.step(`4. Cliquer sur le pin de « ${VALBOIS} » sur la carte, puis éloigner la souris de la carte`, async () => {
                await pin(VALBOIS).click()
                // Off the widget: no hover left to tint the rows.
                await page.mouse.move(0, 0)
            })

            await test.step(`Résultat attendu : le pin est enfoncé et les lignes de « ${VALBOIS} » sont mises en avant dans le tableau, sans que son bouton radio soit coché.`, async () => {
                await expect(pin(VALBOIS)).toHaveAttribute(
                    'aria-pressed',
                    'true'
                )
                // The hover ends shortly after the pointer leaves (WCAG 1.4.13).
                await expect(
                    labels.getByText(`${VALBOIS} (création)`)
                ).toBeHidden()
                await expect(planRows(VALBOIS)).toHaveClass(/--highlighted/)
                await expect(radio(VALBOIS)).not.toBeChecked()
            })

            await test.step(`5. Cliquer à nouveau sur le pin de « ${VALBOIS} »`, async () => {
                await pin(VALBOIS).click()
            })

            await test.step("Résultat attendu : le pin n'est plus enfoncé.", async () => {
                await expect(pin(VALBOIS)).toHaveAttribute(
                    'aria-pressed',
                    'false'
                )
            })

            await test.step(`6. Survoler le pin de « ${MONTCLAIR} »`, async () => {
                await pin(MONTCLAIR).hover()
            })

            await test.step('Résultat attendu : son étiquette apparaît.', async () => {
                await expect(
                    labels.getByText(`${MONTCLAIR} (création)`)
                ).toBeVisible()
            })

            await test.step('7. Appuyer sur Échap', async () => {
                await page.keyboard.press('Escape')
            })

            await test.step("Résultat attendu : l'étiquette disparaît.", async () => {
                await expect(
                    labels.getByText(`${MONTCLAIR} (création)`)
                ).toBeHidden()
            })
        }
    )
})
