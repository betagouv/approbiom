import { describe, expect, it } from 'vitest'
import {
    DEPARTEMENT_FRANCAIS,
    PAYS_ETRANGER,
} from '@shared/core/domain/value-objects/provenance'
import {
    duplicateKey,
    duplicatedKeys,
    type Approvisionnement,
} from './approvisionnement'
import {
    fournisseurEntreprise,
    fournisseurSansSiret,
    SANS_SIRET,
} from '@shared/core/domain/value-objects/fournisseur'

const approvisionnement = (
    id: number,
    changes: Partial<Approvisionnement> = {}
): Approvisionnement => ({
    id,
    planDApprovisionnement: 1,
    fournisseur: fournisseurEntreprise('00000000000001'),
    ressource: '1A-PFA',
    provenance: { source: DEPARTEMENT_FRANCAIS, code: '19' },
    tonnageTotal: 100,
    ...changes,
})

describe('duplicatedKeys', () => {
    it('finds two approvisionnements with the same fournisseur, ressource and provenance', () => {
        const first = approvisionnement(1)

        expect(
            duplicatedKeys([first, approvisionnement(2, { tonnageTotal: 50 })])
        ).toEqual(new Set([duplicateKey(first)]))
    })

    it('finds none when the fournisseur differs', () => {
        expect(
            duplicatedKeys([
                approvisionnement(1),
                approvisionnement(2, {
                    fournisseur: fournisseurEntreprise('00000000000002'),
                }),
            ]).size
        ).toBe(0)
    })

    it('counts two approvisionnements without fournisseur as duplicates', () => {
        expect(
            duplicatedKeys([
                approvisionnement(1, { fournisseur: undefined }),
                approvisionnement(2, { fournisseur: undefined }),
            ]).size
        ).toBe(1)
    })

    it('tells a département from a country of the same name', () => {
        expect(
            duplicatedKeys([
                approvisionnement(1, {
                    provenance: { source: DEPARTEMENT_FRANCAIS, code: 'Gabon' },
                }),
                approvisionnement(2, {
                    provenance: { source: PAYS_ETRANGER, libelle: 'Gabon' },
                }),
            ]).size
        ).toBe(0)
    })

    it('finds two fournisseurs sans SIRET of the same dénomination, once trimmed', () => {
        expect(
            duplicatedKeys([
                approvisionnement(1, {
                    fournisseur: fournisseurSansSiret('Holzwerk Fiktiv'),
                }),
                approvisionnement(2, {
                    fournisseur: {
                        type: SANS_SIRET,
                        denomination: ' Holzwerk Fiktiv ',
                    },
                }),
            ]).size
        ).toBe(1)
    })

    it('tells two dénominations apart by their case', () => {
        expect(
            duplicatedKeys([
                approvisionnement(1, {
                    fournisseur: fournisseurSansSiret('Holzwerk Fiktiv'),
                }),
                approvisionnement(2, {
                    fournisseur: fournisseurSansSiret('holzwerk fiktiv'),
                }),
            ]).size
        ).toBe(0)
    })

    it('counts a blank dénomination as no fournisseur', () => {
        expect(
            duplicatedKeys([
                approvisionnement(1, {
                    fournisseur: { type: SANS_SIRET, denomination: '  ' },
                }),
                approvisionnement(2, { fournisseur: undefined }),
            ]).size
        ).toBe(1)
    })
})
