import type { FrameLocator } from '@playwright/test'
import { type CellValue, fetchRecords } from 'e2e/grist-api'
import { expect, test } from 'e2e/fixtures'

const PLAN = 'Chaufferie Hôpital de Valbois'
// Its 5 lines include lines to fix, which cannot be verified as is.
const DOCUMENT_TO_EXTRACT = 'ADEME_plan_appro_Valbois_2025.xlsx'
// Its 2 lines are recognised, so they can be verified and imported.
const DOCUMENT_TO_IMPORT = 'ADEME_plan_appro_Valbois_2024.xlsx'
const PAGE = 'Créer automatiquement'

async function selectPlan(widget: FrameLocator) {
    await widget
        .getByRole('combobox', { name: "Plan d'approvisionnement" })
        .fill('ho')
    await expect(widget.getByRole('option')).toHaveText([
        `${PLAN} - création - projet`,
    ])
    await widget.getByRole('option', { name: PLAN }).click()

    await expect(widget.getByRole('heading', { name: PLAN })).toBeVisible()
    await expect(widget.locator('.plan-header dd')).toHaveText([
        'création',
        /BCIAT/,
        'projet',
    ])
}

async function selectDocument(widget: FrameLocator, name: string) {
    const card = widget.getByRole('button', { name })
    await card.click()

    await expect(card).toHaveAttribute('aria-pressed', 'true')
    await expect(
        widget.getByText(`Document sélectionné : ${name}`)
    ).toBeVisible()
}

async function extract(widget: FrameLocator) {
    await widget.getByRole('button', { name: 'Extraire les données' }).click()
    await expect(verificationTab(widget)).toHaveAttribute(
        'aria-selected',
        'true'
    )
}

// Clicks the label: the DSFR toggle's label covers its input.
async function verifyFirstUnverifiedLine(widget: FrameLocator) {
    await widget.locator('label', { hasText: 'Non vérifiée' }).first().click()
}

function verificationTab(widget: FrameLocator) {
    return widget.getByRole('tab', { name: '3. Vérification et import' })
}

test.describe(
    'Widget Importer des approvisionnements depuis un document',
    {
        annotation: {
            type: 'Prérequis',
            description: `Aller sur la page « ${PAGE} » du document Approbiom`,
        },
    },
    () => {
        test.beforeEach(async ({ page, gristDoc, gristPages, widgets }) => {
            await page.goto(
                `/doc/${gristDoc}/p/${gristPages.creerAutomatiquement}`
            )
            await expect(
                widgets.importDocument.getByRole('heading', {
                    name: 'Importer des approvisionnements depuis un document',
                })
            ).toBeVisible()
        })

        test("L'extraction des données d'un document Ademe valide fonctionne.", async ({
            widgets,
        }) => {
            const widget = widgets.importDocument

            await test.step(`1. Sélectionner le plan "${PLAN}"`, async () => {
                await selectPlan(widget)
            })

            await test.step('2. Sélectionner le document Ademe', async () => {
                await selectDocument(widget, DOCUMENT_TO_EXTRACT)
                await expect(
                    widget.getByRole('button', { name: 'Extraire les données' })
                ).toBeEnabled()
            })

            await test.step('3. Cliquer sur Extraire les données', async () => {
                await extract(widget)
            })

            await test.step('Résultat attendu : les données du document ont bien été extraites.', async () => {
                await expect(
                    widget.getByText(/5 lignes extraites le/)
                ).toBeVisible()
                await expect(
                    widget.getByText('0 sur 5 vérifiées')
                ).toBeVisible()
            })
        })

        test("Le travail en cours d'extraction est sauvegardé même si on quitte la page.", async ({
            page,
            widgets,
        }) => {
            const widget = widgets.importDocument

            await test.step(`1. Sélectionner le plan "${PLAN}"`, async () => {
                await selectPlan(widget)
            })

            await test.step('2. Sélectionner le document Ademe', async () => {
                await selectDocument(widget, DOCUMENT_TO_EXTRACT)
            })

            await test.step('3. Cliquer sur Extraire les données', async () => {
                await extract(widget)
            })

            await test.step("4. Activer l'interrupteur « Non vérifiée » de la première ligne", async () => {
                await verifyFirstUnverifiedLine(widget)
                await expect(
                    widget.getByText('1 sur 5 vérifiées')
                ).toBeVisible()
            })

            await test.step('5. Rafraîchir la page', async () => {
                await page.reload()
            })

            await test.step(`6. Sélectionner le plan "${PLAN}"`, async () => {
                await selectPlan(widget)
            })

            await test.step('7. Sélectionner le document Ademe', async () => {
                await selectDocument(widget, DOCUMENT_TO_EXTRACT)
            })

            await test.step('8. Cliquer sur Reprendre la vérification', async () => {
                await widget
                    .getByRole('button', { name: 'Reprendre la vérification' })
                    .click()
            })

            await test.step("Résultat attendu : l'onglet « Vérification et import » s'ouvre avec les données précédemment extraites et la ligne déjà vérifiée.", async () => {
                await expect(verificationTab(widget)).toHaveAttribute(
                    'aria-selected',
                    'true'
                )
                await expect(
                    widget.getByText(
                        /L'extraction de ce document a été faite le/
                    )
                ).toBeVisible()
                await expect(
                    widget.getByText('1 sur 5 vérifiées')
                ).toBeVisible()
            })
        })

        test("L'import des données extraites vers la table Approvisionnement fonctionne.", async ({
            widgets,
            gristDoc,
            request,
            baseURL,
        }) => {
            const widget = widgets.importDocument

            await test.step(`1. Sélectionner le plan "${PLAN}"`, async () => {
                await selectPlan(widget)
            })

            await test.step('2. Sélectionner un document Ademe dont toutes les lignes sont reconnues', async () => {
                await selectDocument(widget, DOCUMENT_TO_IMPORT)
            })

            await test.step('3. Cliquer sur Extraire les données', async () => {
                await extract(widget)
            })

            await test.step("4. Activer l'interrupteur « Non vérifiée » de chaque ligne", async () => {
                const toVerify = widget.getByRole('checkbox', {
                    name: 'Non vérifiée',
                })
                await expect(toVerify).toHaveCount(2)
                await verifyFirstUnverifiedLine(widget)
                await expect(toVerify).toHaveCount(1)
                await verifyFirstUnverifiedLine(widget)
                await expect(
                    widget.getByText('2 sur 2 vérifiées')
                ).toBeVisible()
            })

            await test.step('5. Cliquer sur Importer les lignes, puis confirmer', async () => {
                await widget
                    .getByRole('button', {
                        name: 'Importer les 2 lignes vérifiées',
                    })
                    .click()
                await widget
                    .getByRole('dialog')
                    .getByRole('button', {
                        name: 'Importer ces 3 approvisionnements',
                    })
                    .click()

                await expect(
                    widget.getByText(
                        '3 approvisionnements importés depuis 2 lignes du document.'
                    )
                ).toBeVisible()
            })

            await test.step("Résultat attendu : les données d'approvisionnements ont bien été ajoutées dans la table Approvisionnement.", async () => {
                if (!baseURL) throw new Error('baseURL is not set.')
                const api = { request, baseURL }
                const attachment = (
                    await fetchRecords(api, gristDoc, '_grist_Attachments')
                ).find(({ fields }) => fields.fileName === DOCUMENT_TO_IMPORT)
                expect(attachment).toBeDefined()
                const pieceJointe = (
                    await fetchRecords(api, gristDoc, 'Piece_jointe')
                ).find(({ fields }) =>
                    (fields.piece_jointe as CellValue[] | null)?.includes(
                        attachment?.id ?? null
                    )
                )
                expect(pieceJointe).toBeDefined()
                const records = await fetchRecords(
                    api,
                    gristDoc,
                    'Approvisionnement'
                )

                // 1000 t split 40/60 between two départements, then 500 t from one.
                expect(
                    records
                        .map(({ fields }) => fields.Total_en_tMv_an_ as number)
                        .sort((a, b) => a - b)
                ).toEqual([400, 500, 600])
                for (const { fields } of records) {
                    expect(fields.Source).toBe(pieceJointe?.id)
                }
            })
        })
    }
)
