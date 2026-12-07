import { describe, expect, it } from 'vitest'
import {
    fournisseurEntreprise,
    fournisseurKey,
    fournisseurLabel,
    fournisseurSansSiret,
    normalizeFournisseur,
    SANS_SIRET,
    sameFournisseur,
    siretOf,
} from './fournisseur'

const denominationBySiret = new Map([['11111111111111', 'Scierie Exemple']])

describe('fournisseurSansSiret', () => {
    it('trims the dénomination', () => {
        expect(fournisseurSansSiret('  Holzwerk Fiktiv  ')).toEqual({
            type: SANS_SIRET,
            denomination: 'Holzwerk Fiktiv',
        })
    })

    it('reads a blank dénomination as a fournisseur non renseigné', () => {
        expect(fournisseurSansSiret('   ')).toBeUndefined()
    })
})

describe('normalizeFournisseur', () => {
    it('drops a blank dénomination', () => {
        expect(
            normalizeFournisseur({ type: SANS_SIRET, denomination: ' ' })
        ).toBeUndefined()
    })

    it('reads null as a fournisseur non renseigné', () => {
        expect(normalizeFournisseur(null)).toBeUndefined()
    })

    it('keeps an entreprise as it is', () => {
        const entreprise = fournisseurEntreprise('11111111111111')

        expect(normalizeFournisseur(entreprise)).toBe(entreprise)
    })
})

describe('sameFournisseur', () => {
    it('compares dénominations once trimmed', () => {
        expect(
            sameFournisseur(
                { type: SANS_SIRET, denomination: 'Holzwerk Fiktiv ' },
                fournisseurSansSiret('Holzwerk Fiktiv')
            )
        ).toBe(true)
    })

    it('tells dénominations apart by their case', () => {
        expect(
            sameFournisseur(
                fournisseurSansSiret('Holzwerk Fiktiv'),
                fournisseurSansSiret('holzwerk fiktiv')
            )
        ).toBe(false)
    })

    it('tells a SIRET from a dénomination made of the same text', () => {
        expect(
            sameFournisseur(
                fournisseurEntreprise('11111111111111'),
                fournisseurSansSiret('11111111111111')
            )
        ).toBe(false)
    })

    it('counts a blank dénomination as a fournisseur non renseigné', () => {
        expect(
            sameFournisseur({ type: SANS_SIRET, denomination: '' }, undefined)
        ).toBe(true)
        expect(fournisseurKey(undefined)).toBe('')
    })
})

describe('fournisseurLabel', () => {
    it('names an entreprise by its dénomination', () => {
        expect(
            fournisseurLabel(
                fournisseurEntreprise('11111111111111'),
                denominationBySiret
            )
        ).toBe('Scierie Exemple')
    })

    it('falls back on the SIRET of an entreprise missing from the directory', () => {
        expect(
            fournisseurLabel(
                fournisseurEntreprise('99999999999999'),
                denominationBySiret
            )
        ).toBe('99999999999999')
    })

    it('names a fournisseur sans SIRET by its dénomination', () => {
        expect(
            fournisseurLabel(
                fournisseurSansSiret('Holzwerk Fiktiv'),
                denominationBySiret
            )
        ).toBe('Holzwerk Fiktiv')
    })

    it('gives no label to a fournisseur non renseigné', () => {
        expect(fournisseurLabel(undefined, denominationBySiret)).toBeUndefined()
    })
})

describe('siretOf', () => {
    it('gives no SIRET for a fournisseur sans SIRET', () => {
        expect(siretOf(fournisseurSansSiret('Holzwerk Fiktiv'))).toBeUndefined()
        expect(siretOf(fournisseurEntreprise('11111111111111'))).toBe(
            '11111111111111'
        )
    })
})
