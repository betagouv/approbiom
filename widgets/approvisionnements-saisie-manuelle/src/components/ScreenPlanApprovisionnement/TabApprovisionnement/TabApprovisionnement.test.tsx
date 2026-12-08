import { afterEach, describe, expect, it, vi } from 'vitest'
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from '@testing-library/react'
import type { Approvisionnement } from '@shared/core/domain/entities/approvisionnement'
import { DEPARTEMENT_FRANCAIS } from '@shared/core/domain/value-objects/provenance'
import { OtherProvenancesNotCreatedError } from '../../usePlanData'
import TabApprovisionnement, {
    type TabApprovisionnementProps,
} from './TabApprovisionnement'
import {
    fournisseurEntreprise,
    fournisseurSansSiret,
} from '@shared/core/domain/value-objects/fournisseur'

const REFERENTIELS = {
    entreprises: [
        { siret: '00000000000001', denomination: 'BOIS FICTIF ENERGIE' },
    ],
    ressources: [
        {
            code: '1A-PFA',
            ademeCode: '2017-1A-PFA',
            famille: '1 Bois coupé',
            title: 'Plaquettes forestières',
            description: 'Plaquettes forestières dont souches et rémanents',
        },
    ],
    departementsByRegion: [
        {
            region: { reg: '75', libelle: 'Nouvelle-Aquitaine' },
            departements: [
                { dep: '19', libelle: 'Corrèze' },
                { dep: '87', libelle: 'Haute-Vienne' },
            ],
        },
    ],
}

function approvisionnement(
    id: number,
    dep: string,
    fournisseur: string | null = '00000000000001'
): Approvisionnement {
    return {
        id,
        planDApprovisionnement: 1,
        fournisseur:
            fournisseur === null
                ? undefined
                : fournisseurEntreprise(fournisseur),
        ressource: '1A-PFA',
        provenance: { source: DEPARTEMENT_FRANCAIS, code: dep },
        tonnageTotal: 1200.5,
    }
}

function renderTab(
    approvisionnements: readonly Approvisionnement[],
    {
        onCreate = vi.fn(() => Promise.resolve()),
        onDuplicate = vi.fn(() => Promise.resolve()),
        onUpdate = vi.fn(() => Promise.resolve()),
        onDelete = vi.fn(() => Promise.resolve()),
    }: {
        onCreate?: TabApprovisionnementProps['onCreate']
        onDuplicate?: TabApprovisionnementProps['onDuplicate']
        onUpdate?: TabApprovisionnementProps['onUpdate']
        onDelete?: TabApprovisionnementProps['onDelete']
    } = {}
) {
    render(
        <TabApprovisionnement
            approvisionnements={approvisionnements}
            documentNames={new Map([[341, 'plan-bcib-2023.xlsx']])}
            pays={[{ libelle: 'Espagne' }]}
            onCreate={onCreate}
            onDuplicate={onDuplicate}
            onUpdate={onUpdate}
            onDelete={onDelete}
            onCreateEntreprise={() => Promise.resolve()}
            findEntrepriseBySiret={() =>
                Promise.resolve({ status: 'notfound' })
            }
            {...REFERENTIELS}
        />
    )
}

const dialog = () => screen.getByRole('dialog')

function pick(list: HTMLElement, label: string) {
    const option = within(list).getByRole('option', { name: label })
    fireEvent.change(list, {
        target: { value: option.getAttribute('value') },
    })
}

const provenances = () =>
    within(dialog()).getAllByRole('combobox', { name: /^Provenance/ })

function typePercentage(index: number, value: string) {
    const input = within(dialog()).getAllByRole('textbox', {
        name: /^Répartition/,
    })[index]
    fireEvent.change(input, { target: { value } })
    fireEvent.blur(input)
}

const addProvenance = () =>
    fireEvent.click(
        within(dialog()).getByRole('button', {
            name: 'Ajouter une provenance',
        })
    )

const bodyRows = () => screen.getAllByRole('row').slice(1)

afterEach(cleanup)

describe('TabApprovisionnement', () => {
    it('shows each approvisionnement in a named table', () => {
        renderTab([approvisionnement(1, '19')])

        expect(
            screen.getByRole('table', { name: 'Approvisionnements du plan' })
        ).toBeTruthy()
        // Intl separates thousands with a narrow no-break space.
        expect(
            within(bodyRows()[0])
                .getAllByRole('cell')
                .map((cell) => cell.textContent.replace(/\s/g, ' '))
        ).toEqual([
            "Modifier l'approvisionnement BOIS FICTIF ENERGIE, 1A-PFA · Plaquettes forestières, Corrèze (19)Dupliquer l'approvisionnement BOIS FICTIF ENERGIE, 1A-PFA · Plaquettes forestières, Corrèze (19)Supprimer l'approvisionnement BOIS FICTIF ENERGIE, 1A-PFA · Plaquettes forestières, Corrèze (19)",
            'Pas de doublon',
            'BOIS FICTIF ENERGIE',
            '1A-PFA · Plaquettes forestières',
            'Corrèze (19)',
            '1 200,5',
            '',
            'Saisie manuelle',
        ])
    })

    it("shows an approvisionnement's comment", () => {
        renderTab([
            { ...approvisionnement(1, '19'), commentaire: 'À confirmer' },
        ])

        expect(
            within(bodyRows()[0]).getByRole('cell', { name: 'À confirmer' })
        ).toBeTruthy()
    })

    it('explains that each provenance is an approvisionnement of its own', () => {
        renderTab([approvisionnement(1, '19')])

        expect(
            screen.getByText(
                /^Chaque approvisionnement correspond à un fournisseur, une ressource et une provenance\./
            )
        ).toBeTruthy()
    })

    it('names the document an approvisionnement was imported from', () => {
        renderTab([{ ...approvisionnement(1, '19'), source: 341 }])

        expect(
            screen.getByRole('cell', { name: 'plan-bcib-2023.xlsx' })
        ).toBeTruthy()
    })

    it('says when the plan does not give the fournisseur', () => {
        renderTab([approvisionnement(1, '19', null)])

        expect(screen.getByText('Non renseigné')).toBeTruthy()
    })

    it('says nothing of duplicates when there are none', () => {
        renderTab([approvisionnement(1, '19'), approvisionnement(2, '87')])

        expect(screen.queryByText(/à corriger/)).toBeNull()
    })

    it('counts the groups of duplicates', () => {
        renderTab([
            approvisionnement(1, '19'),
            approvisionnement(2, '19'),
            approvisionnement(3, '87', null),
            approvisionnement(4, '87', null),
        ])

        expect(screen.getByText('2 doublons à corriger')).toBeTruthy()
        expect(screen.getAllByText('Doublon A')).toHaveLength(2)
        expect(screen.getAllByText('Doublon B')).toHaveLength(2)
    })

    it('shows only the duplicates, then every row again', () => {
        renderTab([
            approvisionnement(1, '19'),
            approvisionnement(2, '19'),
            approvisionnement(3, '87'),
        ])

        fireEvent.click(
            screen.getByRole('button', {
                name: 'Afficher uniquement les doublons',
            })
        )
        expect(bodyRows()).toHaveLength(2)

        fireEvent.click(
            screen.getByRole('button', { name: 'Afficher toutes les lignes' })
        )
        expect(bodyRows()).toHaveLength(3)
    })

    it('offers to type the approvisionnements in when the plan has none', () => {
        renderTab([])

        expect(
            screen.getByText('Aucun approvisionnement pour ce plan')
        ).toBeTruthy()
        expect(
            screen.getByText('Ajoutez-les par saisie manuelle.')
        ).toBeTruthy()
    })

    it('marks a provenance that is a hypothesis with a badge', () => {
        renderTab([
            approvisionnement(1, '19'),
            { ...approvisionnement(2, '87'), hypothese: true },
        ])

        const badges = screen.getAllByText('Hypothèse')
        expect(badges).toHaveLength(1)
        expect(badges[0].closest('tr')?.textContent).toContain(
            'Haute-Vienne (87)'
        )
    })

    describe('dupliquer', () => {
        it('creates a copy at once, leaving the approvisionnement as it is', async () => {
            const onDuplicate = vi.fn(() => Promise.resolve())
            const onUpdate = vi.fn(() => Promise.resolve())
            renderTab([approvisionnement(1, '19')], {
                onDuplicate,
                onUpdate,
            })

            fireEvent.click(screen.getByRole('button', { name: /^Dupliquer/ }))

            await waitFor(() =>
                expect(onDuplicate).toHaveBeenCalledWith({
                    fournisseur: fournisseurEntreprise('00000000000001'),
                    ressource: '1A-PFA',
                    provenance: { source: DEPARTEMENT_FRANCAIS, code: '19' },
                    tonnageTotal: 1200.5,
                })
            )
            expect(screen.queryByRole('dialog')).toBeNull()
            expect(onUpdate).not.toHaveBeenCalled()
        })

        it('says when the copy could not be created', async () => {
            renderTab([approvisionnement(1, '19')], {
                onDuplicate: () => Promise.reject(new Error('Grist')),
            })

            fireEvent.click(screen.getByRole('button', { name: /^Dupliquer/ }))

            expect((await screen.findByRole('alert')).textContent).toMatch(
                /La duplication a échoué/
            )
        })
    })

    describe('modifier', () => {
        it('opens on the approvisionnement as it is', () => {
            renderTab([approvisionnement(1, '19')])

            fireEvent.click(screen.getByRole('button', { name: /^Modifier/ }))

            expect(
                within(dialog()).getByRole<HTMLInputElement>('combobox', {
                    name: /Fournisseur/,
                }).value
            ).toBe('BOIS FICTIF ENERGIE — 00000000000001')
            expect(
                within(dialog()).getByRole<HTMLInputElement>('textbox', {
                    name: /^Tonnage total/,
                }).value
            ).toBe('1200,5')
        })

        it('shows a fournisseur sans SIRET, and keeps it when saved', async () => {
            const onUpdate = vi.fn(() => Promise.resolve())
            const holzwerk = fournisseurSansSiret('Holzwerk Fiktiv GmbH')
            renderTab(
                [{ ...approvisionnement(1, '19'), fournisseur: holzwerk }],
                { onUpdate }
            )

            fireEvent.click(screen.getByRole('button', { name: /^Modifier/ }))

            expect(
                within(dialog()).getByRole<HTMLInputElement>('combobox', {
                    name: /Fournisseur/,
                }).value
            ).toBe('Holzwerk Fiktiv GmbH — sans SIRET')

            fireEvent.click(
                within(dialog()).getByRole('button', { name: 'Enregistrer' })
            )

            await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
            expect(onUpdate).toHaveBeenCalledWith(1, [
                expect.objectContaining({ fournisseur: holzwerk }),
            ])
        })

        it('replaces the fournisseur with one sans SIRET', async () => {
            const onUpdate = vi.fn(() => Promise.resolve())
            renderTab([approvisionnement(1, '19')], { onUpdate })

            fireEvent.click(screen.getByRole('button', { name: /^Modifier/ }))
            const fournisseur = within(dialog()).getByRole('combobox', {
                name: /Fournisseur/,
            })
            fireEvent.change(fournisseur, {
                target: { value: 'Holzwerk Fiktiv GmbH' },
            })
            fireEvent.keyDown(fournisseur, { key: 'Enter' })
            fireEvent.click(within(dialog()).getByLabelText('Étranger'))
            fireEvent.click(within(dialog()).getByLabelText('Sans SIRET'))
            fireEvent.click(
                within(dialog()).getByRole('button', {
                    name: 'Ajouter le fournisseur',
                })
            )
            fireEvent.click(
                within(dialog()).getByRole('button', { name: 'Enregistrer' })
            )

            await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
            expect(onUpdate).toHaveBeenCalledWith(1, [
                expect.objectContaining({
                    fournisseur: fournisseurSansSiret('Holzwerk Fiktiv GmbH'),
                }),
            ])
        })

        it('saves the fields and closes', async () => {
            const onUpdate = vi.fn(() => Promise.resolve())
            renderTab([approvisionnement(1, '19')], { onUpdate })

            fireEvent.click(screen.getByRole('button', { name: /^Modifier/ }))
            fireEvent.change(
                within(dialog()).getByRole('textbox', {
                    name: /^Tonnage total/,
                }),
                { target: { value: '900' } }
            )
            fireEvent.click(
                within(dialog()).getByRole('button', { name: 'Enregistrer' })
            )

            await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
            expect(onUpdate).toHaveBeenCalledWith(1, [
                {
                    fournisseur: fournisseurEntreprise('00000000000001'),
                    ressource: '1A-PFA',
                    provenance: { source: DEPARTEMENT_FRANCAIS, code: '19' },
                    tonnageTotal: 900,
                    hypothese: false,
                    commentaire: '',
                },
            ])
        })

        it('saves the hypothesis and the comment', async () => {
            const onUpdate = vi.fn(() => Promise.resolve())
            renderTab([approvisionnement(1, '19')], { onUpdate })

            fireEvent.click(screen.getByRole('button', { name: /^Modifier/ }))
            expect(
                within(dialog()).queryByRole('textbox', { name: /Commentaire/ })
            ).toBeNull()
            fireEvent.click(
                within(dialog()).getByRole('checkbox', {
                    name: 'Hypothèse sur la provenance 1',
                })
            )
            expect(
                within(dialog()).getByText('La provenance est une hypothèse.')
            ).toBeTruthy()
            fireEvent.click(
                within(dialog()).getByRole('button', {
                    name: 'Ajouter un commentaire sur la provenance 1',
                })
            )
            fireEvent.change(
                within(dialog()).getByRole('textbox', { name: /Commentaire/ }),
                { target: { value: 'À confirmer' } }
            )
            fireEvent.click(
                within(dialog()).getByRole('button', { name: 'Enregistrer' })
            )

            await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
            expect(onUpdate).toHaveBeenCalledWith(1, [
                expect.objectContaining({
                    hypothese: true,
                    commentaire: 'À confirmer',
                }),
            ])
        })

        it('shows the comment of a commented approvisionnement, even once erased', () => {
            renderTab([
                {
                    ...approvisionnement(1, '19'),
                    hypothese: true,
                    commentaire: 'À confirmer',
                },
            ])

            fireEvent.click(screen.getByRole('button', { name: /^Modifier/ }))
            const commentaire = () =>
                within(dialog()).queryByRole<HTMLTextAreaElement>('textbox', {
                    name: /Commentaire/,
                })
            expect(commentaire()?.value).toBe('À confirmer')
            expect(
                within(dialog()).getByRole<HTMLInputElement>('checkbox', {
                    name: 'Hypothèse sur la provenance 1',
                }).checked
            ).toBe(true)

            fireEvent.change(commentaire()!, { target: { value: '' } })

            expect(commentaire()).not.toBeNull()
        })

        it('replaces the approvisionnement with one per provenance', async () => {
            const onUpdate = vi.fn(() => Promise.resolve())
            renderTab([approvisionnement(1, '19')], { onUpdate })

            fireEvent.click(screen.getByRole('button', { name: /^Modifier/ }))
            fireEvent.change(
                within(dialog()).getByRole('textbox', {
                    name: /^Tonnage total/,
                }),
                { target: { value: '1000' } }
            )
            typePercentage(0, '70')
            addProvenance()
            pick(provenances()[1], '87 – Haute-Vienne')
            typePercentage(1, '30')
            fireEvent.click(
                within(dialog()).getByRole('button', { name: 'Enregistrer' })
            )

            await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
            expect(onUpdate).toHaveBeenCalledWith(1, [
                expect.objectContaining({
                    provenance: { source: DEPARTEMENT_FRANCAIS, code: '19' },
                    tonnageTotal: 700,
                }),
                expect.objectContaining({
                    provenance: { source: DEPARTEMENT_FRANCAIS, code: '87' },
                    tonnageTotal: 300,
                }),
            ])
        })

        it('says when only the first provenance could be saved', async () => {
            renderTab([approvisionnement(1, '19')], {
                onUpdate: () =>
                    Promise.reject(new OtherProvenancesNotCreatedError()),
            })

            fireEvent.click(screen.getByRole('button', { name: /^Modifier/ }))
            typePercentage(0, '70')
            addProvenance()
            pick(provenances()[1], '87 – Haute-Vienne')
            typePercentage(1, '30')
            fireEvent.click(
                within(dialog()).getByRole('button', { name: 'Enregistrer' })
            )

            expect(
                await within(dialog()).findByText(
                    /la première provenance a été enregistrée, pas les autres/
                )
            ).toBeTruthy()
        })

        it('stays open and says so when the save fails', async () => {
            renderTab([approvisionnement(1, '19')], {
                onUpdate: () => Promise.reject(new Error('Grist')),
            })

            fireEvent.click(screen.getByRole('button', { name: /^Modifier/ }))
            fireEvent.click(
                within(dialog()).getByRole('button', { name: 'Enregistrer' })
            )

            expect(
                await within(dialog()).findByText(/L'enregistrement a échoué/)
            ).toBeTruthy()
        })

        it('cannot save a negative tonnage', () => {
            renderTab([approvisionnement(1, '19')])

            fireEvent.click(screen.getByRole('button', { name: /^Modifier/ }))
            fireEvent.change(
                within(dialog()).getByRole('textbox', {
                    name: /^Tonnage total/,
                }),
                { target: { value: '-3' } }
            )

            expect(
                within(dialog()).getByRole<HTMLButtonElement>('button', {
                    name: 'Enregistrer',
                }).disabled
            ).toBe(true)
            expect(
                within(dialog()).getByText(
                    'Saisissez un tonnage supérieur ou égal à 0.'
                )
            ).toBeTruthy()
        })
    })

    describe('supprimer', () => {
        it('recalls the approvisionnement before deleting it', async () => {
            const onDelete = vi.fn(() => Promise.resolve())
            renderTab([approvisionnement(1, '19')], { onDelete })

            fireEvent.click(screen.getByRole('button', { name: /^Supprimer/ }))
            expect(
                within(dialog()).getByText(
                    /^Corrèze \(19\) · 1\s200,5\st MV\/an$/
                )
            ).toBeTruthy()
            fireEvent.click(
                within(dialog()).getByRole('button', { name: 'Supprimer' })
            )

            await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
            expect(onDelete).toHaveBeenCalledWith(1)
        })

        it('stays open and says so when the deletion fails', async () => {
            renderTab([approvisionnement(1, '19')], {
                onDelete: () => Promise.reject(new Error('Grist')),
            })

            fireEvent.click(screen.getByRole('button', { name: /^Supprimer/ }))
            fireEvent.click(
                within(dialog()).getByRole('button', { name: 'Supprimer' })
            )

            expect(
                (await within(dialog()).findByRole('alert')).textContent
            ).toMatch(/La suppression a échoué/)
        })
    })

    describe('ajouter', () => {
        const openForm = () =>
            fireEvent.click(
                screen.getByRole('button', {
                    name: 'Ajouter des approvisionnements',
                })
            )

        it('opens the form at once, from an empty plan', () => {
            renderTab([])

            openForm()

            expect(
                within(dialog()).getByRole('heading', {
                    name: 'Créer un ou plusieurs approvisionnements',
                })
            ).toBeTruthy()
        })

        it('reminds to give the département of the installation when the provenance is unknown', () => {
            renderTab([])

            openForm()

            expect(
                within(dialog()).getByText(
                    "Si vous ne connaissez pas la provenance, cochez Hypothèse et indiquez le département de l'installation."
                )
            ).toBeTruthy()
            expect(
                within(dialog()).queryByRole('button', {
                    name: /Créer un pays/,
                })
            ).toBeNull()
        })

        it('creates one approvisionnement per provenance', async () => {
            const onCreate = vi.fn(() => Promise.resolve())
            renderTab([], { onCreate })

            openForm()
            pick(
                within(dialog()).getByRole('combobox', { name: /Ressource/ }),
                '1A-PFA · Plaquettes forestières'
            )
            fireEvent.change(
                within(dialog()).getByRole('textbox', {
                    name: /^Tonnage total/,
                }),
                { target: { value: '1000' } }
            )
            pick(provenances()[0], '19 – Corrèze')
            typePercentage(0, '60')
            addProvenance()
            pick(provenances()[1], '87 – Haute-Vienne')
            typePercentage(1, '30')

            expect(
                within(dialog()).getByText('La répartition ne fait pas 100 %.')
            ).toBeTruthy()
            fireEvent.click(
                within(dialog()).getByRole('button', {
                    name: 'Créer les 2 approvisionnements',
                })
            )

            await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
            expect(onCreate).toHaveBeenCalledWith([
                expect.objectContaining({
                    provenance: { source: DEPARTEMENT_FRANCAIS, code: '19' },
                    tonnageTotal: 600,
                }),
                expect.objectContaining({
                    provenance: { source: DEPARTEMENT_FRANCAIS, code: '87' },
                    tonnageTotal: 300,
                }),
            ])
        })

        it('waits for every provenance to be chosen', () => {
            renderTab([])

            openForm()
            pick(
                within(dialog()).getByRole('combobox', { name: /Ressource/ }),
                '1A-PFA · Plaquettes forestières'
            )
            fireEvent.change(
                within(dialog()).getByRole('textbox', {
                    name: /^Tonnage total/,
                }),
                { target: { value: '1000' } }
            )
            pick(provenances()[0], '19 – Corrèze')
            addProvenance()

            expect(
                within(dialog()).getByRole<HTMLButtonElement>('button', {
                    name: 'Créer les 2 approvisionnements',
                }).disabled
            ).toBe(true)
            expect(
                within(dialog()).getByText(
                    'Pour enregistrer, renseignez chaque provenance, une répartition supérieure à 0 % pour chaque provenance.'
                )
            ).toBeTruthy()
        })
    })
})
