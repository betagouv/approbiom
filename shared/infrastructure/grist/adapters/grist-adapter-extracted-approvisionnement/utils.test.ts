import { describe, expect, it } from 'vitest'
import {
    fournisseurEntreprise,
    fournisseurSansSiret,
} from '@shared/core/domain/value-objects/fournisseur'
import type { ExtractedApprovisionnementColumn } from '../../types/grist-tables'
import { toExtractedApprovisionnement } from './utils'

const row = (
    changes: Partial<ExtractedApprovisionnementColumn>
): ExtractedApprovisionnementColumn => ({
    id: 5,
    Controle: '',
    Document: 4,
    Plan_d_approvisionnement: 160,
    Ligne_Excel: 12,
    Date_d_extraction: null,
    Document_fournisseur: 'Holzwerk Fiktiv GmbH',
    Document_ressource: '',
    Document_tonnage: '100',
    Document_repartition_par_provenance: '',
    Document_donnees_additionnelles: '',
    Fournisseur: 0,
    Denomination_entreprise_sans_siret: '',
    Ressource: 0,
    Repartition_par_provenance: '{}',
    ...changes,
})

const fournisseurOf = (
    columns: Partial<ExtractedApprovisionnementColumn>,
    siret?: string
) =>
    toExtractedApprovisionnement(row(columns), 'annexe.xlsx', siret, undefined)
        .derived.matchedFournisseur

describe('toExtractedApprovisionnement', () => {
    it('reads the entreprise the row points at', () => {
        expect(fournisseurOf({ Fournisseur: 1 }, '11111111111111')).toEqual(
            fournisseurEntreprise('11111111111111')
        )
    })

    it('reads a fournisseur sans SIRET off its dénomination', () => {
        expect(
            fournisseurOf({
                Denomination_entreprise_sans_siret: ' Holzwerk Fiktiv GmbH ',
            })
        ).toEqual(fournisseurSansSiret('Holzwerk Fiktiv GmbH'))
    })

    it('reads no fournisseur when both cells are empty', () => {
        expect(fournisseurOf({})).toBeNull()
    })
})
