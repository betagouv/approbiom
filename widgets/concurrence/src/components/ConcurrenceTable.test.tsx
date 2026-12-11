import {
    cleanup,
    fireEvent,
    render,
    screen,
    within,
} from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type {
    PlanConcurrent,
    RessourceConcurrente,
} from '../build-plans-concurrents'
import ConcurrenceTable from './ConcurrenceTable'

const plaquettes: RessourceConcurrente = {
    nom: 'Plaquettes forestières',
    code: '1A-PFA',
    famille: '1 Bois coupé',
    provenancesRetenues: ['17', '79'],
    fournisseursRetenus: ['Scierie Exemple'],
    tonnageRetenu: 6500,
    tonnageTotal: 12000,
}

const connexes: RessourceConcurrente = {
    nom: 'Connexes de scierie',
    code: '2B-CIB',
    famille: '2 Coproduits 1ère transfo Bois',
    provenancesRetenues: ['86'],
    fournisseursRetenus: ['Non renseigné'],
    tonnageRetenu: 5800,
    tonnageTotal: 5800,
}

const plan = (id: number, ressources: RessourceConcurrente[]) =>
    ({
        plan: {
            id,
            installationNom: `Chaufferie fictive ${id}`,
            typeDePlan: 'création',
            departementDeSituation: 'Charente-Maritime',
            installationCommune: null,
            statut: 'projet',
        },
        ressources,
        tonnageRetenu: ressources.reduce(
            (sum, { tonnageRetenu }) => sum + tonnageRetenu,
            0
        ),
        tonnageTotal: ressources.reduce(
            (sum, { tonnageTotal }) => sum + tonnageTotal,
            0
        ),
    }) satisfies PlanConcurrent

/** A table nothing is selected in, that ignores what is clicked. */
const noSelection = { selectedPlanIds: [], onSelectionChange: () => {} }

afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
})

describe('ConcurrenceTable', () => {
    it('counts the plans, and draws no total row', () => {
        render(
            <ConcurrenceTable
                {...noSelection}
                plansConcurrents={[plan(1, [plaquettes]), plan(2, [connexes])]}
            />
        )

        expect(
            screen.getByRole('table', {
                name: "Plans d'approvisionnement concernés 2 plans correspondent à votre recherche",
            })
        ).toBeDefined()
        expect(document.querySelector('tfoot')).toBeNull()
        expect(screen.getAllByRole('row')).toHaveLength(1 + 2 * 2)
    })

    it('titles the tonnage column with its unit', () => {
        render(
            <ConcurrenceTable
                {...noSelection}
                plansConcurrents={[plan(1, [plaquettes])]}
            />
        )

        expect(
            screen.getByRole('columnheader', { name: /^Tonnage/ }).textContent
        ).toBe('Tonnage (en tonne de matière brute)')
    })

    it('reads each plan as a group header, with its type, statut and département', () => {
        render(
            <ConcurrenceTable
                {...noSelection}
                plansConcurrents={[plan(1, [plaquettes])]}
            />
        )

        const header = screen
            .getByRole('button', { name: 'Chaufferie fictive 1 (création)' })
            .closest('th')

        expect(header?.colSpan).toBe(4)
        expect(header?.className).toContain('fr-enlarge-button')
        expect(header?.textContent).toContain('création')
        expect(header?.textContent).toContain('Statut : projet')
        expect(header?.textContent).toContain('Charente-Maritime')
    })

    it('shows the tonnage of each plan in its header, so the whole row toggles it', () => {
        render(
            <ConcurrenceTable
                {...noSelection}
                plansConcurrents={[plan(1, [plaquettes, connexes])]}
            />
        )

        const header = screen
            .getByRole('button', { name: 'Chaufferie fictive 1 (création)' })
            .closest('th')!
        const cells = within(header.closest('tr')!).getAllByRole('cell')

        expect(header.textContent?.replace(/\s/g, ' ')).toContain(
            'Tonnage : 12 300 retenus /sur 17 800'
        )
        // Only the selection cell sits beside the header.
        expect(cells).toHaveLength(1)
    })

    it('lists only the retenus, unlabelled, and the tonnage retenu over the total', () => {
        render(
            <ConcurrenceTable
                {...noSelection}
                plansConcurrents={[plan(1, [plaquettes])]}
            />
        )

        const cells = within(
            screen.getByText('Plaquettes forestières').closest('tr')!
        ).getAllByRole('cell')

        expect(
            cells.map((cell) => cell.textContent?.replace(/\s/g, ' '))
        ).toEqual([
            '',
            '17, 79',
            'Scierie Exemple',
            '6 500 retenus /sur 12 000',
        ])
    })

    it('names the famille of each ressource after its name', () => {
        render(
            <ConcurrenceTable
                {...noSelection}
                plansConcurrents={[plan(1, [connexes])]}
            />
        )

        expect(
            screen.getByText('Connexes de scierie').closest('th')?.textContent
        ).toBe('Connexes de scierie (famille : Coproduits 1ère transfo Bois)')
        expect(screen.queryByRole('img')).toBeNull()
    })

    it('ties every cell to headers that exist', () => {
        const { container } = render(
            <ConcurrenceTable
                {...noSelection}
                plansConcurrents={[
                    plan(1, [plaquettes, connexes]),
                    plan(2, [plaquettes]),
                ]}
            />
        )

        const cells = container.querySelectorAll('tbody td, tbody th[headers]')
        // Per ressource row: selection, provenances, fournisseurs, tonnage and
        // its header; per plan row: selection.
        expect(cells).toHaveLength(3 * 5 + 2)

        for (const cell of cells) {
            const ids = cell.getAttribute('headers')?.split(' ') ?? []
            expect(ids.length).toBeGreaterThanOrEqual(2)
            for (const id of ids) {
                expect(document.getElementById(id)?.tagName).toBe('TH')
            }
        }
    })

    it('folds and unfolds the ressources of a plan', () => {
        render(
            <ConcurrenceTable
                {...noSelection}
                plansConcurrents={[plan(1, [plaquettes])]}
            />
        )

        const toggle = screen.getByRole('button', {
            name: 'Chaufferie fictive 1 (création)',
        })
        const row = screen.getByText('Plaquettes forestières').closest('tr')!

        expect(toggle.getAttribute('aria-expanded')).toBe('true')
        expect(toggle.getAttribute('aria-controls')).toBe(row.id)
        expect(row.hidden).toBe(false)

        fireEvent.click(toggle)

        expect(toggle.getAttribute('aria-expanded')).toBe('false')
        expect(row.hidden).toBe(true)

        fireEvent.click(toggle)

        expect(row.hidden).toBe(false)
    })

    it('lets keyboard users reach the scrolling area', () => {
        render(
            <ConcurrenceTable
                {...noSelection}
                plansConcurrents={[plan(1, [plaquettes])]}
            />
        )

        const region = screen.getByRole('region', {
            name: "Plans d'approvisionnement concernés",
        })

        expect(region.tabIndex).toBe(0)
        expect(within(region).getByRole('table')).toBeDefined()
    })

    it('keeps the focused toggle below the sticky header, however tall', () => {
        vi.stubGlobal(
            'ResizeObserver',
            class {
                constructor(private readonly callback: () => void) {}
                observe() {
                    this.callback()
                }
                disconnect() {}
            }
        )
        vi.spyOn(
            HTMLTableSectionElement.prototype,
            'getBoundingClientRect'
        ).mockReturnValue({ height: 120 } as DOMRect)

        const { container } = render(
            <ConcurrenceTable
                {...noSelection}
                plansConcurrents={[plan(1, [plaquettes])]}
            />
        )

        expect(
            container
                .querySelector<HTMLElement>('.concurrence-table')
                ?.style.getPropertyValue('--concurrence-table-header-height')
        ).toBe('120px')
    })

    it('tells apart the toggles of two plans of one installation', () => {
        const creation = plan(1, [plaquettes])
        const modification = plan(2, [plaquettes])
        render(
            <ConcurrenceTable
                {...noSelection}
                plansConcurrents={[
                    creation,
                    {
                        ...modification,
                        plan: {
                            ...modification.plan,
                            installationNom: 'Chaufferie fictive 1',
                            typeDePlan: 'modification',
                        },
                    },
                ]}
            />
        )

        expect(
            screen
                .getAllByRole('button')
                .map((button) => button.textContent?.trim())
        ).toEqual([
            'Chaufferie fictive 1 (création)',
            'Chaufferie fictive 1 (modification)',
        ])
        expect(
            screen.getByRole('button', {
                name: 'Chaufferie fictive 1 (modification)',
            })
        ).toBeDefined()
    })

    it('names the toggle of a plan whose installation and type are unknown', () => {
        const sansNom = plan(1, [plaquettes])
        render(
            <ConcurrenceTable
                {...noSelection}
                plansConcurrents={[
                    {
                        ...sansNom,
                        plan: {
                            ...sansNom.plan,
                            installationNom: '',
                            typeDePlan: '',
                        },
                    },
                ]}
            />
        )

        expect(
            screen.getByRole('button', { name: 'Installation sans nom' })
        ).toBeDefined()
    })

    it('says so when no plan is left', () => {
        render(<ConcurrenceTable {...noSelection} plansConcurrents={[]} />)

        expect(
            screen.getByRole('table', {
                name: "Plans d'approvisionnement concernés Aucun plan ne correspond à votre recherche",
            })
        ).toBeDefined()
        expect(document.querySelector('tbody')).toBeNull()
    })
})

describe('ConcurrenceTable selection', () => {
    const selectAll = () =>
        screen.getByRole<HTMLInputElement>('checkbox', {
            name: 'Tout sélectionner',
        })

    it('selects a plan from its checkbox', () => {
        const onSelectionChange = vi.fn()
        render(
            <ConcurrenceTable
                plansConcurrents={[plan(1, [plaquettes]), plan(2, [connexes])]}
                selectedPlanIds={[2]}
                onSelectionChange={onSelectionChange}
            />
        )

        fireEvent.click(
            screen.getByRole('checkbox', {
                name: 'Sélectionner le plan Chaufferie fictive 1 (création)',
            })
        )

        expect(onSelectionChange).toHaveBeenCalledWith([2, 1])
    })

    it('marks the rows of a selected plan, ressources included', () => {
        render(
            <ConcurrenceTable
                plansConcurrents={[plan(1, [plaquettes]), plan(2, [connexes])]}
                selectedPlanIds={[1]}
                onSelectionChange={() => {}}
            />
        )

        const [selected, other] = document.querySelectorAll('tbody')

        expect(
            [...selected.rows].map((row) => row.getAttribute('aria-selected'))
        ).toEqual(['true', 'true'])
        expect(
            [...other.rows].map((row) => row.getAttribute('aria-selected'))
        ).toEqual(['false', 'false'])
        expect(
            screen.getByRole<HTMLInputElement>('checkbox', {
                name: 'Sélectionner le plan Chaufferie fictive 1 (création)',
            }).checked
        ).toBe(true)
    })

    it('selects every plan shown, then none, from the header checkbox', () => {
        const onSelectionChange = vi.fn()
        const plans = [plan(1, [plaquettes]), plan(2, [connexes])]
        const { rerender } = render(
            <ConcurrenceTable
                plansConcurrents={plans}
                selectedPlanIds={[]}
                onSelectionChange={onSelectionChange}
            />
        )

        fireEvent.click(selectAll())
        expect(onSelectionChange).toHaveBeenLastCalledWith([1, 2])

        rerender(
            <ConcurrenceTable
                plansConcurrents={plans}
                selectedPlanIds={[1, 2]}
                onSelectionChange={onSelectionChange}
            />
        )

        expect(selectAll().checked).toBe(true)
        fireEvent.click(selectAll())
        expect(onSelectionChange).toHaveBeenLastCalledWith([])
    })

    it('shows the header checkbox as mixed when only some plans are selected', () => {
        render(
            <ConcurrenceTable
                plansConcurrents={[plan(1, [plaquettes]), plan(2, [connexes])]}
                selectedPlanIds={[1]}
                onSelectionChange={() => {}}
            />
        )

        expect(selectAll().checked).toBe(false)
        expect(selectAll().indeterminate).toBe(true)
    })

    it('disables the header checkbox when no plan is shown', () => {
        render(<ConcurrenceTable {...noSelection} plansConcurrents={[]} />)

        expect(selectAll().disabled).toBe(true)
    })

    it('counts the selected plans, and clears them', () => {
        const onSelectionChange = vi.fn()
        render(
            <ConcurrenceTable
                plansConcurrents={[plan(1, [plaquettes]), plan(2, [connexes])]}
                selectedPlanIds={[1, 2]}
                onSelectionChange={onSelectionChange}
            />
        )

        expect(screen.getByText('2 plans sélectionnés')).toBeDefined()

        fireEvent.click(
            screen.getByRole('button', { name: 'Tout désélectionner' })
        )

        expect(onSelectionChange).toHaveBeenCalledWith([])
        // WCAG 2.4.3: the button goes away with the selection.
        expect(document.activeElement).toBe(selectAll())
    })

    it('offers no clearing when nothing is selected', () => {
        render(
            <ConcurrenceTable
                {...noSelection}
                plansConcurrents={[plan(1, [plaquettes])]}
            />
        )

        expect(screen.queryByText(/sélectionnés?$/)).toBeNull()
        expect(
            screen.queryByRole('button', { name: 'Tout désélectionner' })
        ).toBeNull()
    })
})
