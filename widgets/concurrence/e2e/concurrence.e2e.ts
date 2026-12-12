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

// The seed has no approvisionnement, and the widget lists only plans with one.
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
        'Un plan sélectionné dans le tableau ou sur la carte est mis en avant dans les deux.',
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
            const checkbox = (plan: string) =>
                widget.getByRole('checkbox', {
                    name: `Sélectionner le plan ${plan} (création)`,
                })
            // A pin is named by its commune, then its plans.
            const pin = (plan: string) =>
                widget.getByRole('button', { name: new RegExp(` : ${plan}`) })
            const labels = widget.locator('.leaflet-tooltip-pane')

            await page.goto(`/doc/${gristDoc}/p/${gristPages.concurrence}`)

            await test.step(`1. Cocher le plan « ${VALBOIS} » dans le tableau`, async () => {
                await checkbox(VALBOIS).check()
            })

            await test.step(`Résultat attendu : sur la carte, le pin de « ${VALBOIS} » est sélectionné et son étiquette affiche le nom du plan.`, async () => {
                await expect(pin(VALBOIS)).toHaveAttribute(
                    'aria-pressed',
                    'true'
                )
                await expect(
                    labels.getByText(`${VALBOIS} (création)`)
                ).toBeVisible()
            })

            await test.step(`2. Cliquer sur le pin de « ${MONTCLAIR} » sur la carte`, async () => {
                await pin(MONTCLAIR).click()
            })

            await test.step(`Résultat attendu : seul le plan « ${MONTCLAIR} » reste sélectionné, dans le tableau comme sur la carte.`, async () => {
                await expect(checkbox(MONTCLAIR)).toBeChecked()
                await expect(checkbox(VALBOIS)).not.toBeChecked()
                await expect(
                    widget.getByText('1 plan sélectionné')
                ).toBeVisible()
                await expect(
                    labels.getByText(`${MONTCLAIR} (création)`)
                ).toBeVisible()
                await expect(
                    labels.getByText(`${VALBOIS} (création)`)
                ).toBeHidden()
            })

            await test.step(`3. Survoler le pin de « ${VALBOIS} »`, async () => {
                await pin(VALBOIS).hover()
            })

            await test.step('Résultat attendu : son étiquette apparaît.', async () => {
                await expect(
                    labels.getByText(`${VALBOIS} (création)`)
                ).toBeVisible()
            })

            await test.step('4. Appuyer sur Échap', async () => {
                await page.keyboard.press('Escape')
            })

            await test.step("Résultat attendu : l'étiquette disparaît.", async () => {
                await expect(
                    labels.getByText(`${VALBOIS} (création)`)
                ).toBeHidden()
            })
        }
    )
})
