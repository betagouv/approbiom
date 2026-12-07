import { describe, expect, it } from 'vitest'
import {
    NON_VERIFIEE,
    VERIFIEE,
} from '@shared/core/domain/value-objects/extracted-approvisionnement-controle'
import {
    DEPARTEMENT_FRANCAIS,
    PAYS_ETRANGER,
} from '@shared/core/domain/value-objects/provenance'
import {
    countVerified,
    isNot100,
    isVerifiable,
    toApprovisionnements,
    type ExtractedApprovisionnement,
} from './extracted-approvisionnement'
import {
    fournisseurEntreprise,
    SANS_SIRET,
} from '@shared/core/domain/value-objects/fournisseur'

const RESSOURCE = {
    code: '1A-PFA',
    ademeCode: '2017-1A-PFA',
    famille: '1 Bois coupé',
    title: 'Plaquettes forestières',
    description: '',
}

function line(
    percentages: readonly (number | null)[],
    changes: Partial<ExtractedApprovisionnement['derived']> = {},
    controle: ExtractedApprovisionnement['controle'] = NON_VERIFIEE
): ExtractedApprovisionnement {
    return {
        id: 1,
        controle,
        extractedAt: new Date(),
        read: {
            document: 'plan.xlsx',
            excelRow: 17,
            supplier: 'Scierie',
            resource: 'Plaquettes',
            tonnage: 1000,
            rawProvenance: '',
            additionalData: 'PCI: 2,8',
        },
        derived: {
            parsedProvenance: {
                distribution: percentages.map((percentage) => ({
                    source: DEPARTEMENT_FRANCAIS,
                    provenance: percentage === null ? '' : '19',
                    percentage: percentage ?? 0,
                })),
                confidence: 'Explicite',
                unrecognized: [],
            },
            matchedFournisseur: null,
            matchedRessource: RESSOURCE,
            ...changes,
        },
    }
}

describe('isVerifiable', () => {
    it('takes a ressource and provenances, without fournisseur', () => {
        expect(isVerifiable(line([60, 40]))).toBe(true)
    })

    it('waits for a ressource', () => {
        expect(isVerifiable(line([100], { matchedRessource: null }))).toBe(
            false
        )
    })

    it('waits for a provenance', () => {
        expect(isVerifiable(line([]))).toBe(false)
        expect(isVerifiable(line([50, null]))).toBe(false)
    })

    it('does not mind a total off 100 %', () => {
        expect(isVerifiable(line([60]))).toBe(true)
    })
})

describe('isNot100', () => {
    it('says when the total is off 100 %', () => {
        expect(isNot100(line([60]))).toBe(true)
        expect(isNot100(line([33.33, 33.33, 33.34]))).toBe(false)
        expect(isNot100(line([]))).toBe(false)
    })
})

describe('countVerified', () => {
    it('counts the verified lines', () => {
        expect(
            countVerified([
                line([100], {}, NON_VERIFIEE),
                line([100], {}, VERIFIEE),
            ])
        ).toBe(1)
    })
})

describe('toApprovisionnements', () => {
    const twoProvenances = (
        changes: Partial<ExtractedApprovisionnement['derived']> = {}
    ) =>
        line([], {
            parsedProvenance: {
                distribution: [
                    {
                        source: DEPARTEMENT_FRANCAIS,
                        provenance: '19',
                        percentage: 60,
                    },
                    {
                        source: PAYS_ETRANGER,
                        provenance: 'Espagne',
                        percentage: 40,
                    },
                ],
                confidence: 'Explicite',
                unrecognized: [],
            },
            matchedFournisseur: fournisseurEntreprise('00000000000001'),
            ...changes,
        })

    it('makes one approvisionnement per provenance, from the document', () => {
        expect(toApprovisionnements(twoProvenances(), 30, 341)).toEqual([
            {
                planDApprovisionnement: 30,
                fournisseur: fournisseurEntreprise('00000000000001'),
                ressource: '1A-PFA',
                provenance: { source: DEPARTEMENT_FRANCAIS, code: '19' },
                tonnageTotal: 600,
                additionalDataFromDocument: 'PCI: 2,8',
                source: 341,
                hypothese: false,
                commentaire: '',
            },
            {
                planDApprovisionnement: 30,
                fournisseur: fournisseurEntreprise('00000000000001'),
                ressource: '1A-PFA',
                provenance: { source: PAYS_ETRANGER, libelle: 'Espagne' },
                tonnageTotal: 400,
                additionalDataFromDocument: 'PCI: 2,8',
                source: 341,
                hypothese: false,
                commentaire: '',
            },
        ])
    })

    it("carries each provenance's hypothesis and comment", () => {
        const withHypothese = twoProvenances()
        withHypothese.derived.parsedProvenance.distribution[1] = {
            ...withHypothese.derived.parsedProvenance.distribution[1],
            hypothese: true,
            commentaire: 'À confirmer',
        }

        expect(
            toApprovisionnements(withHypothese, 30, 341).map(
                ({ hypothese, commentaire }) => ({ hypothese, commentaire })
            )
        ).toEqual([
            { hypothese: false, commentaire: '' },
            { hypothese: true, commentaire: 'À confirmer' },
        ])
    })

    it('leaves the fournisseur out when none was chosen', () => {
        const [approvisionnement] = toApprovisionnements(
            twoProvenances({ matchedFournisseur: null }),
            30,
            341
        )

        expect(approvisionnement.fournisseur).toBeUndefined()
    })

    it('carries a fournisseur sans SIRET, trimmed', () => {
        const [approvisionnement] = toApprovisionnements(
            twoProvenances({
                matchedFournisseur: {
                    type: SANS_SIRET,
                    denomination: ' Holzwerk Fiktiv ',
                },
            }),
            30,
            341
        )

        expect(approvisionnement.fournisseur).toEqual({
            type: SANS_SIRET,
            denomination: 'Holzwerk Fiktiv',
        })
    })

    it('leaves the fournisseur out for a blank dénomination', () => {
        const [approvisionnement] = toApprovisionnements(
            twoProvenances({
                matchedFournisseur: { type: SANS_SIRET, denomination: ' ' },
            }),
            30,
            341
        )

        expect(approvisionnement.fournisseur).toBeUndefined()
    })

    it('makes none for a line without ressource', () => {
        expect(
            toApprovisionnements(
                twoProvenances({ matchedRessource: null }),
                30,
                341
            )
        ).toEqual([])
    })
})
