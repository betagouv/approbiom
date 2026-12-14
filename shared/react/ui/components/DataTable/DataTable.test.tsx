import {
    cleanup,
    fireEvent,
    render,
    screen,
    within,
} from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import DataTable from './DataTable'

type Plan = {
    nom: string
    statut: string
}

const plans: Plan[] = [
    { nom: 'Plan Nord', statut: 'En cours' },
    { nom: 'Plan Sud', statut: 'Terminé' },
]

const columns = [
    { id: 'nom', header: 'Nom', render: (plan: Plan) => plan.nom },
    { id: 'statut', header: 'Statut', render: (plan: Plan) => plan.statut },
]

afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
})

describe('DataTable', () => {
    it('renders the table caption', () => {
        render(
            <DataTable
                caption="Plans d’approvisionnement"
                rows={plans}
                columns={columns}
            />
        )

        expect(
            screen.getByRole('table', { name: 'Plans d’approvisionnement' })
        ).toBeDefined()
    })

    it('keeps a hidden caption as the table name', () => {
        render(
            <DataTable
                caption="Plans d’approvisionnement"
                hideCaption
                rows={plans}
                columns={columns}
            />
        )

        const table = screen.getByRole('table', {
            name: 'Plans d’approvisionnement',
        })
        const caption = screen.getByText('Plans d’approvisionnement')

        expect(table).toBeDefined()
        expect(caption.closest('.fr-sr-only')).not.toBeNull()
    })

    it('draws the header actions on the title line, keeping the table name', () => {
        render(
            <DataTable
                caption="Plans d’approvisionnement"
                showResultCount
                headerActions={<button type="button">Rechercher</button>}
                rows={plans}
                columns={columns}
            />
        )

        expect(
            screen.getByRole('table', {
                name: 'Plans d’approvisionnement 2 résultats',
            })
        ).toBeDefined()
        expect(
            screen
                .getByRole('button', { name: 'Rechercher' })
                .closest('.shared-data-table__header-title')
        ).not.toBeNull()
    })

    it('keeps the header actions on screen when the title is hidden', () => {
        render(
            <DataTable
                caption="Plans d’approvisionnement"
                hideCaption
                headerActions={<button type="button">Rechercher</button>}
                rows={plans}
                columns={columns}
            />
        )

        expect(
            screen
                .getByRole('button', { name: 'Rechercher' })
                .closest('.fr-sr-only')
        ).toBeNull()
    })

    it('renders all column headers', () => {
        render(
            <DataTable
                caption="Plans d’approvisionnement"
                rows={plans}
                columns={columns}
            />
        )

        const headers = screen.getAllByRole('columnheader')

        expect(headers.map((header) => header.textContent)).toEqual([
            'Nom',
            'Statut',
        ])
    })

    const selectionLabel = (plan: Plan) => `Sélectionner ${plan.nom}`

    const getCheckbox = (name: string) => screen.getByRole('checkbox', { name })

    it('does not render selection checkboxes when selection is disabled', () => {
        render(
            <DataTable
                caption="Plans d’approvisionnement"
                rows={plans}
                columns={columns}
            />
        )

        expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
        expect(screen.getAllByRole('columnheader')).toHaveLength(2)
    })

    it('renders one checkbox per row and a select-all checkbox', () => {
        render(
            <DataTable
                caption="Plans d’approvisionnement"
                rows={plans}
                columns={columns}
                selectedRows={[]}
                selectionLabel={selectionLabel}
                onSelectionChange={vi.fn()}
            />
        )

        expect(screen.getAllByRole('checkbox')).toHaveLength(plans.length + 1)
        expect(getCheckbox('Tout sélectionner')).toBeDefined()
        expect(getCheckbox('Sélectionner Plan Nord')).toBeDefined()
        expect(getCheckbox('Sélectionner Plan Sud')).toBeDefined()
    })

    it('adds a row to the selection when its checkbox is checked', () => {
        const onSelectionChange = vi.fn<(rows: Plan[]) => void>()
        render(
            <DataTable
                caption="Plans d’approvisionnement"
                rows={plans}
                columns={columns}
                selectedRows={[]}
                selectionLabel={selectionLabel}
                onSelectionChange={onSelectionChange}
            />
        )

        fireEvent.click(getCheckbox('Sélectionner Plan Nord'))

        expect(onSelectionChange).toHaveBeenCalledTimes(1)
        expect(onSelectionChange.mock.calls[0][0][0]).toBe(plans[0])
    })

    it('removes a row from the selection when its checkbox is unchecked', () => {
        const onSelectionChange = vi.fn()
        render(
            <DataTable
                caption="Plans d’approvisionnement"
                rows={plans}
                columns={columns}
                selectedRows={plans}
                selectionLabel={selectionLabel}
                onSelectionChange={onSelectionChange}
            />
        )

        fireEvent.click(getCheckbox('Sélectionner Plan Nord'))

        expect(onSelectionChange).toHaveBeenCalledTimes(1)
        expect(onSelectionChange).toHaveBeenCalledWith([plans[1]])
    })

    it('selects all rows from the header checkbox', () => {
        const onSelectionChange = vi.fn()
        render(
            <DataTable
                caption="Plans d’approvisionnement"
                rows={plans}
                columns={columns}
                selectedRows={[]}
                selectionLabel={selectionLabel}
                onSelectionChange={onSelectionChange}
            />
        )

        fireEvent.click(getCheckbox('Tout sélectionner'))

        expect(onSelectionChange).toHaveBeenCalledWith(plans)
    })

    it('clears all rows from the header checkbox', () => {
        const onSelectionChange = vi.fn()
        render(
            <DataTable
                caption="Plans d’approvisionnement"
                rows={plans}
                columns={columns}
                selectedRows={plans}
                selectionLabel={selectionLabel}
                onSelectionChange={onSelectionChange}
            />
        )

        fireEvent.click(getCheckbox('Tout sélectionner'))

        expect(onSelectionChange).toHaveBeenCalledWith([])
    })

    describe('single selection', () => {
        const getRadio = (name: string) => screen.getByRole('radio', { name })

        const renderSingle = (
            props: Partial<Parameters<typeof DataTable<Plan>>[0]> = {}
        ) => {
            const onSelectionChange = vi.fn<(rows: Plan[]) => void>()
            render(
                <DataTable
                    caption="Plans d’approvisionnement"
                    rows={plans}
                    columns={columns}
                    selectedRows={[]}
                    selectionLabel={selectionLabel}
                    onSelectionChange={onSelectionChange}
                    selectionMode="single"
                    {...props}
                />
            )
            return onSelectionChange
        }

        it('offers one radio per row, in one group, and no « Tout sélectionner »', () => {
            renderSingle()

            const radios = screen.getAllByRole<HTMLInputElement>('radio')
            expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
            expect(radios).toHaveLength(plans.length)
            expect(new Set(radios.map(({ name }) => name)).size).toBe(1)
        })

        it('keeps the radio’s name off screen', () => {
            renderSingle()

            expect(screen.getByText('Sélectionner Plan Nord').className).toBe(
                'fr-sr-only'
            )
        })

        it('leaves a row alone when its text is being selected', () => {
            const onSelectionChange = renderSingle({ selectOnRowClick: true })
            const getSelection = vi
                .spyOn(window, 'getSelection')
                .mockReturnValue({ toString: () => 'Terminé' } as Selection)

            fireEvent.click(screen.getByText('Terminé'))

            expect(onSelectionChange).not.toHaveBeenCalled()
            getSelection.mockRestore()
        })

        it('names the selection column as asked', () => {
            renderSingle({ selectionHeader: 'Sélection (un plan à la fois)' })

            expect(
                screen.getByRole('columnheader', {
                    name: 'Sélection (un plan à la fois)',
                })
            ).toBeDefined()
        })

        it('replaces the selection with the row checked', () => {
            const onSelectionChange = renderSingle({ selectedRows: [plans[0]] })

            fireEvent.click(getRadio('Sélectionner Plan Sud'))

            expect(onSelectionChange).toHaveBeenCalledWith([plans[1]])
        })

        it('empties the selection when its row is unchecked', () => {
            const onSelectionChange = renderSingle({ selectedRows: [plans[0]] })

            fireEvent.click(getRadio('Sélectionner Plan Nord'))

            expect(onSelectionChange).toHaveBeenCalledWith([])
        })

        it('toggles a row clicked anywhere, when asked to', () => {
            const onSelectionChange = renderSingle({ selectOnRowClick: true })

            fireEvent.click(screen.getByText('Terminé'))

            expect(onSelectionChange).toHaveBeenCalledWith([plans[1]])
        })

        it('leaves a click on a row alone unless asked', () => {
            const onSelectionChange = renderSingle()

            fireEvent.click(screen.getByText('Terminé'))

            expect(onSelectionChange).not.toHaveBeenCalled()
        })

        it('leaves to a control of its own a click inside a row', () => {
            const onSelectionChange = renderSingle({
                selectOnRowClick: true,
                columns: [
                    ...columns,
                    {
                        id: 'action',
                        header: 'Action',
                        render: (plan: Plan) => (
                            <button type="button">Voir {plan.nom}</button>
                        ),
                    },
                ],
            })

            fireEvent.click(
                screen.getByRole('button', { name: 'Voir Plan Sud' })
            )

            expect(onSelectionChange).not.toHaveBeenCalled()
        })

        it('unchecks a row clicked again anywhere', () => {
            const onSelectionChange = renderSingle({
                selectedRows: [plans[1]],
                selectOnRowClick: true,
            })

            fireEvent.click(screen.getByText('Terminé'))

            expect(onSelectionChange).toHaveBeenCalledWith([])
        })

        it('checks a row once when its radio is clicked', () => {
            const onSelectionChange = renderSingle({ selectOnRowClick: true })

            fireEvent.click(getRadio('Sélectionner Plan Sud'))

            expect(onSelectionChange).toHaveBeenCalledTimes(1)
        })
    })

    it('marks the rows it is asked to highlight', () => {
        render(
            <DataTable
                caption="Plans d’approvisionnement"
                rows={plans}
                columns={columns}
                highlightedRows={[plans[1]]}
            />
        )
        const rowOf = (nom: string) => screen.getByText(nom).closest('tr')

        expect(
            rowOf('Plan Sud')?.classList.contains(
                'shared-data-table__row--highlighted'
            )
        ).toBe(true)
        expect(
            rowOf('Plan Nord')?.classList.contains(
                'shared-data-table__row--highlighted'
            )
        ).toBe(false)
    })

    it('tells as the pointer comes into a row and leaves it, or the focus', () => {
        const onRowHover = vi.fn()
        render(
            <DataTable
                caption="Plans d’approvisionnement"
                rows={plans}
                columns={columns}
                selectionMode="single"
                selectedRows={[]}
                onSelectionChange={() => {}}
                onRowHover={onRowHover}
            />
        )
        const row = screen.getByText('Plan Sud').closest('tr') as Element

        fireEvent.mouseEnter(row)
        fireEvent.mouseLeave(row)
        fireEvent.focus(within(row as HTMLElement).getByRole('radio'))
        fireEvent.blur(within(row as HTMLElement).getByRole('radio'))

        expect(onRowHover.mock.calls).toEqual([
            [plans[1], true],
            [plans[1], false],
            [plans[1], true],
            [plans[1], false],
        ])
    })

    describe('sorting', () => {
        type Ressource = { nom: string; tonnage: number }

        // By code point "É" sorts after "P", and as text 9 / 10 / 100 read 10, 100, 9.
        const ressources: Ressource[] = [
            { nom: 'Plaquettes', tonnage: 10 },
            { nom: 'Broyat', tonnage: 100 },
            { nom: 'Écorces', tonnage: 9 },
        ]

        const sortableColumns = [
            {
                id: 'nom',
                header: 'Nom',
                render: (ressource: Ressource) => ressource.nom,
                sortBy: (ressource: Ressource) => ressource.nom,
            },
            {
                id: 'tonnage',
                header: 'Tonnage',
                render: (ressource: Ressource) => `${ressource.tonnage} t`,
                sortBy: (ressource: Ressource) => ressource.tonnage,
            },
        ]

        const renderTable = () =>
            render(
                <DataTable
                    caption="Ressources"
                    rows={ressources}
                    columns={sortableColumns}
                />
            )

        // Every sort button is named "Trier": only its header tells them apart.
        const headerFor = (name: string) =>
            screen.getByRole('columnheader', { name: new RegExp(name) })

        const sortButtonFor = (name: string) =>
            within(headerFor(name)).getByRole('button')

        const columnValues = (index: number) =>
            screen
                .getAllByRole('row')
                // Drops the header row, leaving the body in display order.
                .slice(1)
                .map((row) => row.querySelectorAll('td')[index].textContent)

        it('renders no sort button on a column that did not ask for one', () => {
            render(
                <DataTable
                    caption="Plans d’approvisionnement"
                    rows={plans}
                    columns={columns}
                />
            )

            expect(screen.queryAllByRole('button')).toHaveLength(0)
            // Not even `aria-sort="none"`, which means sortable but unsorted.
            expect(
                screen.getAllByRole('columnheader')[0].getAttribute('aria-sort')
            ).toBeNull()
        })

        it('starts unsorted, in the order the rows were given', () => {
            renderTable()

            expect(columnValues(0)).toEqual(['Plaquettes', 'Broyat', 'Écorces'])
            expect(headerFor('Nom').getAttribute('aria-sort')).toBe('none')
        })

        it('sorts ascending on the first click', () => {
            renderTable()

            fireEvent.click(sortButtonFor('Nom'))

            expect(columnValues(0)).toEqual(['Broyat', 'Écorces', 'Plaquettes'])
            expect(headerFor('Nom').getAttribute('aria-sort')).toBe('ascending')
        })

        it('sorts descending on the second click', () => {
            renderTable()

            fireEvent.click(sortButtonFor('Nom'))
            fireEvent.click(sortButtonFor('Nom'))

            expect(columnValues(0)).toEqual(['Plaquettes', 'Écorces', 'Broyat'])
            expect(headerFor('Nom').getAttribute('aria-sort')).toBe(
                'descending'
            )
        })

        it('goes back to ascending on the third click, never to unsorted', () => {
            renderTable()

            fireEvent.click(sortButtonFor('Nom'))
            fireEvent.click(sortButtonFor('Nom'))
            fireEvent.click(sortButtonFor('Nom'))

            expect(columnValues(0)).toEqual(['Broyat', 'Écorces', 'Plaquettes'])
            expect(headerFor('Nom').getAttribute('aria-sort')).toBe('ascending')
        })

        it('restarts from ascending when another column takes over', () => {
            renderTable()

            fireEvent.click(sortButtonFor('Nom'))
            fireEvent.click(sortButtonFor('Nom'))
            fireEvent.click(sortButtonFor('Tonnage'))

            expect(headerFor('Tonnage').getAttribute('aria-sort')).toBe(
                'ascending'
            )
            expect(headerFor('Nom').getAttribute('aria-sort')).toBe('none')
        })

        it('sorts numbers numerically rather than as text', () => {
            renderTable()

            fireEvent.click(sortButtonFor('Tonnage'))

            expect(columnValues(1)).toEqual(['9 t', '10 t', '100 t'])
        })

        it('sorts on `sortBy`, not on what the cell displays', () => {
            renderTable()

            fireEvent.click(sortButtonFor('Tonnage'))

            expect(columnValues(0)).toEqual(['Écorces', 'Plaquettes', 'Broyat'])
        })

        it('leaves the array it was given untouched', () => {
            const givenOrder = [...ressources]
            renderTable()

            fireEvent.click(sortButtonFor('Nom'))

            expect(ressources).toEqual(givenOrder)
        })
    })
})
