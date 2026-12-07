import { fetchRecords } from 'e2e/grist-api'
import { expect, test } from 'e2e/fixtures'

// A seed plan without any approvisionnement.
const PLAN = 'Réseau de chaleur de Montclair'
const PAGE = 'Créer manuellement'
const COMMENTAIRE = 'Provenance déduite du siège du fournisseur, à confirmer.'

test.describe(
    'Widget Saisir des approvisionnements',
    {
        annotation: {
            type: 'Prérequis',
            description: `Aller sur la page « ${PAGE} » du document Approbiom`,
        },
    },
    () => {
        test("L'hypothèse et le commentaire d'un approvisionnement s'enregistrent et se modifient.", async ({
            page,
            gristDoc,
            gristPages,
            widgets,
            request,
            baseURL,
        }) => {
            const widget = widgets.saisieManuelle
            const dialog = widget.getByRole('dialog')
            const hypotheseSwitch = dialog.getByRole('checkbox', {
                name: 'Hypothèse sur la provenance',
            })
            const hypotheseBadge = widget
                .getByRole('cell')
                .getByText('Hypothèse', { exact: true })
            // The approvisionnement this journey creates, found by its tonnage.
            const created = async () => {
                if (!baseURL) throw new Error('baseURL is not set.')
                const records = await fetchRecords(
                    { request, baseURL },
                    gristDoc,
                    'Approvisionnement'
                )
                return records.find(
                    ({ fields }) => fields.Total_en_tMv_an_ === 400
                )?.fields
            }

            await page.goto(
                `/doc/${gristDoc}/p/${gristPages.creerManuellement}`
            )

            await test.step(`1. Sélectionner le plan "${PLAN}"`, async () => {
                await widget
                    .getByRole('combobox', { name: "Plan d'approvisionnement" })
                    .fill('montclair')
                await widget.getByRole('option', { name: PLAN }).click()
                await expect(
                    widget.getByRole('heading', { name: PLAN })
                ).toBeVisible()
            })

            await test.step('2. Cliquer sur « Ajouter des approvisionnements », puis remplir la ressource, la provenance « 19 – Corrèze » et le tonnage', async () => {
                await widget
                    .getByRole('button', {
                        name: 'Ajouter des approvisionnements',
                    })
                    .click()
                await dialog
                    .getByRole('combobox', { name: /Ressource/ })
                    .selectOption({ label: '1A-PFA · Plaquettes forestières' })
                await dialog
                    .getByRole('combobox', { name: /Provenance/ })
                    .selectOption({ label: '19 – Corrèze' })
                await dialog
                    .getByRole('textbox', { name: /Tonnage/ })
                    .fill('400')
            })

            await test.step("3. Activer l'interrupteur « Hypothèse », cliquer sur « Ajouter un commentaire », puis écrire un commentaire", async () => {
                // Clicks the label: the DSFR toggle's label covers its input.
                await dialog
                    .locator('label', {
                        hasText: 'Hypothèse sur la provenance',
                    })
                    .click()
                await expect(hypotheseSwitch).toBeChecked()
                await dialog
                    .getByRole('button', { name: 'Ajouter un commentaire' })
                    .click()
                await dialog
                    .getByRole('textbox', { name: /Commentaire/ })
                    .fill(COMMENTAIRE)
            })

            await test.step("4. Cliquer sur « Créer l'approvisionnement »", async () => {
                await dialog
                    .getByRole('button', { name: "Créer l'approvisionnement" })
                    .click()
                await expect(dialog).toBeHidden()
            })

            await test.step('Résultat attendu : la ligne affiche un badge « Hypothèse » ; dans Grist, « Hypothèse » est coché et le commentaire est enregistré.', async () => {
                await expect(hypotheseBadge).toBeVisible()
                expect(await created()).toMatchObject({
                    Hypothese: true,
                    Commentaire: COMMENTAIRE,
                })
            })

            await test.step("5. Cliquer sur « Modifier » sur la ligne créée, désactiver l'interrupteur « Hypothèse », puis cliquer sur « Enregistrer »", async () => {
                await widget.getByRole('button', { name: /^Modifier/ }).click()
                await expect(hypotheseSwitch).toBeChecked()
                await expect(
                    dialog.getByRole('textbox', { name: /Commentaire/ })
                ).toHaveValue(COMMENTAIRE)
                await dialog
                    .locator('label', {
                        hasText: 'Hypothèse sur la provenance',
                    })
                    .click()
                await dialog
                    .getByRole('button', { name: 'Enregistrer' })
                    .click()
                await expect(dialog).toBeHidden()
            })

            await test.step('Résultat attendu : le badge « Hypothèse » disparaît et le commentaire est conservé.', async () => {
                await expect(hypotheseBadge).toBeHidden()
                await expect.poll(created).toMatchObject({
                    Hypothese: false,
                    Commentaire: COMMENTAIRE,
                })
            })
        })
    }
)
