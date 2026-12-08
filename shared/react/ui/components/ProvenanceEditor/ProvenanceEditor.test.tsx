import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { PAYS_ETRANGER } from '@shared/core/domain/value-objects/provenance'
import type { ProvenanceRepartition } from '@shared/core/domain/value-objects/extracted-approvisionnement-provenance-repartition'
import ProvenanceEditor from './ProvenanceEditor'

function renderEditor(repartition: Partial<ProvenanceRepartition> = {}) {
    const onChange = vi.fn()
    render(
        <ProvenanceEditor
            distribution={[
                {
                    source: PAYS_ETRANGER,
                    provenance: 'Espagne',
                    percentage: 60,
                    ...repartition,
                },
            ]}
            tonnage={22056}
            departementsByRegion={[
                {
                    region: { reg: '44', libelle: 'Grand Est' },
                    departements: [{ dep: '57', libelle: 'Moselle' }],
                },
            ]}
            pays={[{ libelle: 'Espagne' }]}
            emptyMessage="Aucune provenance."
            onChange={onChange}
        />
    )

    return onChange
}

const tonnageField = () =>
    screen.getByRole<HTMLInputElement>('textbox', { name: 'Tonnage (t MV/an)' })

afterEach(cleanup)

describe('ProvenanceEditor', () => {
    it('starts each département with its number, so that typing it finds it', () => {
        renderEditor()

        expect(
            screen.getByRole('option', { name: '57 – Moselle' })
        ).toBeTruthy()
    })

    it('writes a tonnage with a decimal comma', () => {
        renderEditor()

        expect(tonnageField().value).toBe('13233,6')
    })

    it('reads a tonnage typed with spaces and a comma', () => {
        const onChange = renderEditor()

        fireEvent.change(tonnageField(), { target: { value: '11 028' } })
        fireEvent.blur(tonnageField())

        expect(onChange).toHaveBeenCalledWith([
            {
                source: PAYS_ETRANGER,
                provenance: 'Espagne',
                percentage: 50,
                hypothese: false,
                commentaire: '',
            },
        ])
    })

    it('marks a provenance as a hypothesis', () => {
        const onChange = renderEditor()

        fireEvent.click(
            screen.getByRole('checkbox', {
                name: 'Hypothèse sur la provenance 1',
            })
        )

        expect(onChange).toHaveBeenCalledWith([
            expect.objectContaining({ hypothese: true }),
        ])
        expect(
            screen.getByText('La provenance est une hypothèse.')
        ).toBeTruthy()
    })

    it('shows the comment field only once asked for', () => {
        const onChange = renderEditor()
        const commentaire = () =>
            screen.queryByRole('textbox', {
                name: /Commentaire sur la provenance 1/,
            })
        expect(commentaire()).toBeNull()

        fireEvent.click(
            screen.getByRole('button', {
                name: 'Ajouter un commentaire sur la provenance 1',
            })
        )
        fireEvent.change(commentaire()!, { target: { value: 'À confirmer' } })

        expect(onChange).toHaveBeenLastCalledWith([
            expect.objectContaining({ commentaire: 'À confirmer' }),
        ])
    })

    it('shows the comment field of an already commented provenance', () => {
        renderEditor({ hypothese: true, commentaire: 'À confirmer' })

        expect(
            screen.getByRole<HTMLTextAreaElement>('textbox', {
                name: /Commentaire sur la provenance 1/,
            }).value
        ).toBe('À confirmer')
        expect(
            screen.getByRole<HTMLInputElement>('checkbox', {
                name: 'Hypothèse sur la provenance 1',
            }).checked
        ).toBe(true)
    })

    it('keeps the comment field shown once its comment is erased', () => {
        renderEditor({ commentaire: 'À confirmer' })
        const commentaire = () =>
            screen.queryByRole('textbox', {
                name: /Commentaire sur la provenance 1/,
            })

        fireEvent.change(commentaire()!, { target: { value: '' } })

        expect(commentaire()).not.toBeNull()
    })

    it('starts an added provenance with what the others leave of 100 %', () => {
        const onChange = renderEditor()

        fireEvent.click(
            screen.getByRole('button', { name: 'Ajouter une provenance' })
        )

        expect(onChange).toHaveBeenLastCalledWith([
            expect.objectContaining({ provenance: 'Espagne', percentage: 60 }),
            expect.objectContaining({ provenance: '', percentage: 40 }),
        ])
    })

    it('starts an added provenance at 0 % once the others make 100 %', () => {
        const onChange = renderEditor({ percentage: 100 })

        fireEvent.click(
            screen.getByRole('button', { name: 'Ajouter une provenance' })
        )

        expect(onChange).toHaveBeenLastCalledWith([
            expect.objectContaining({ percentage: 100 }),
            expect.objectContaining({ provenance: '', percentage: 0 }),
        ])
    })
})
