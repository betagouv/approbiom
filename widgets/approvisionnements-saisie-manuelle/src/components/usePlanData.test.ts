import { describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import type { Approvisionnement } from '@shared/core/domain/entities/approvisionnement'
import { DEPARTEMENT_FRANCAIS } from '@shared/core/domain/value-objects/provenance'
import type { EditableFields } from '../approvisionnement-form'
import {
    OtherProvenancesNotCreatedError,
    usePlanData,
    type PlanDataSources,
} from './usePlanData'

const APPROVISIONNEMENT: Approvisionnement = {
    id: 1,
    planDApprovisionnement: 30,
    ressource: '1A-PFA',
    provenance: { source: DEPARTEMENT_FRANCAIS, code: '19' },
    tonnageTotal: 100,
}

function renderData(sources: Partial<PlanDataSources> = {}) {
    return renderHook(() =>
        usePlanData({
            approvisionnements: [APPROVISIONNEMENT],
            entreprises: [],
            createApprovisionnements: () => Promise.resolve([2]),
            updateApprovisionnement: () => Promise.resolve(),
            deleteApprovisionnement: () => Promise.resolve(),
            createEntreprise: () => Promise.resolve(),
            ...sources,
        })
    )
}

describe('usePlanData', () => {
    it('adds a created approvisionnement with the id it was given', async () => {
        const { result } = renderData()

        await act(() =>
            result.current.create(30, [
                {
                    ressource: '2A-CIB',
                    provenance: { source: DEPARTEMENT_FRANCAIS, code: '23' },
                    tonnageTotal: 50,
                    fournisseur: undefined,
                },
            ])
        )

        expect(result.current.approvisionnements.map(({ id }) => id)).toEqual([
            1, 2,
        ])
    })

    it('replaces an approvisionnement with one per provenance, from the same document', async () => {
        const createApprovisionnements = vi.fn(() => Promise.resolve([2]))
        const updateApprovisionnement = vi.fn(() => Promise.resolve())
        const { result } = renderData({
            approvisionnements: [{ ...APPROVISIONNEMENT, source: 341 }],
            createApprovisionnements,
            updateApprovisionnement,
        })
        const fields = (
            code: string,
            tonnageTotal: number
        ): EditableFields => ({
            ressource: '1A-PFA',
            provenance: { source: DEPARTEMENT_FRANCAIS, code },
            tonnageTotal,
            fournisseur: undefined,
        })

        await act(() =>
            result.current.replace(1, [fields('19', 70), fields('23', 30)])
        )

        expect(updateApprovisionnement).toHaveBeenCalledWith(
            1,
            fields('19', 70)
        )
        expect(createApprovisionnements).toHaveBeenCalledWith([
            { planDApprovisionnement: 30, source: 341, ...fields('23', 30) },
        ])
        expect(
            result.current.approvisionnements.map(({ id, tonnageTotal }) => [
                id,
                tonnageTotal,
            ])
        ).toEqual([
            [1, 70],
            [2, 30],
        ])
    })

    it('keeps the update when the other provenances could not be created', async () => {
        const { result } = renderData({
            createApprovisionnements: () => Promise.reject(new Error('Grist')),
        })
        const fields = (
            code: string,
            tonnageTotal: number
        ): EditableFields => ({
            ressource: '1A-PFA',
            provenance: { source: DEPARTEMENT_FRANCAIS, code },
            tonnageTotal,
            fournisseur: undefined,
        })

        let failure: unknown
        await act(() =>
            result.current
                .replace(1, [fields('19', 70), fields('23', 30)])
                .catch((error: unknown) => {
                    failure = error
                })
        )

        expect(failure).toBeInstanceOf(OtherProvenancesNotCreatedError)

        expect(result.current.approvisionnements).toEqual([
            { ...APPROVISIONNEMENT, ...fields('19', 70) },
        ])
    })

    it('updates then removes an approvisionnement', async () => {
        const createApprovisionnements = vi.fn(() => Promise.resolve([]))
        const { result } = renderData({ createApprovisionnements })

        await act(() =>
            result.current.replace(1, [
                {
                    ressource: '1A-PFA',
                    provenance: { source: DEPARTEMENT_FRANCAIS, code: '19' },
                    tonnageTotal: 80,
                    fournisseur: undefined,
                },
            ])
        )
        expect(result.current.approvisionnements[0].tonnageTotal).toBe(80)
        expect(createApprovisionnements).not.toHaveBeenCalled()

        await act(() => result.current.remove(1))
        expect(result.current.approvisionnements).toEqual([])
    })
})
