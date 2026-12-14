import { describe, expect, it } from 'vitest'
import { formatProvenances, getCommuneLabel } from './labels'

describe('getCommuneLabel', () => {
    it('names the commune, then its INSEE code', () => {
        expect(getCommuneLabel('87085', () => 'Limoges')).toBe(
            'Limoges (87085)'
        )
    })

    it('keeps the code alone when the référentiel cannot name it', () => {
        expect(getCommuneLabel('87085', () => undefined)).toBe('87085')
    })
})

describe('formatProvenances', () => {
    const departementsByRegion = [
        {
            region: { libelle: 'Nouvelle-Aquitaine', reg: '75' },
            departements: [
                { dep: '23', libelle: 'Creuse' },
                { dep: '87', libelle: 'Haute-Vienne' },
            ],
        },
    ]

    const from = (...entries: [string, number][]) =>
        entries.map(([provenance, tonnageTotal]) => ({
            provenance,
            tonnageTotal,
        }))

    it('names each département once, by code, then the countries, with their tonnage added up', () => {
        expect(
            formatProvenances(
                from(
                    ['87', 100],
                    ['Espagne', 20],
                    ['23', 1500],
                    ['Belgique', 30],
                    ['87', 250]
                ),
                departementsByRegion
            )
        ).toBe(
            'Creuse (23) : 1\u202f500 t, Haute-Vienne (87) : 350 t, Belgique : 30 t, Espagne : 20 t'
        )
    })

    it('names a provenance left empty, last', () => {
        expect(
            formatProvenances(
                from(['', 50], ['Espagne', 20], ['23', 100]),
                departementsByRegion
            )
        ).toBe(
            'Creuse (23) : 100 t, Espagne : 20 t, Provenance non renseignée : 50 t'
        )
    })

    it('keeps the code of a département it cannot name', () => {
        expect(
            formatProvenances(from(['19', 12.5]), departementsByRegion)
        ).toBe('19 : 12,5 t')
    })
})
