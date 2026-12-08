import { describe, expect, it } from 'vitest'
import type { Approvisionnement } from '@shared/core/domain/entities/approvisionnement'
import {
    DEPARTEMENT_FRANCAIS,
    PAYS_ETRANGER,
} from '@shared/core/domain/value-objects/provenance'
import {
    EMPTY_FORM,
    missingFields,
    parseTonnage,
    toEditableFields,
    toForm,
} from './approvisionnement-form'
import type { ProvenanceRepartition } from '@shared/core/domain/value-objects/extracted-approvisionnement-provenance-repartition'
import { fournisseurEntreprise } from '@shared/core/domain/value-objects/fournisseur'

const APPROVISIONNEMENT: Approvisionnement = {
    id: 4,
    planDApprovisionnement: 1,
    fournisseur: fournisseurEntreprise('00000000000002'),
    ressource: '1A-PFA',
    provenance: { source: DEPARTEMENT_FRANCAIS, code: '19' },
    tonnageTotal: 1200.5,
}

describe('parseTonnage', () => {
    it.each([
        ['1200', 1200],
        ['1 200,5', 1200.5],
        ['1200.5', 1200.5],
        [' 0,25 ', 0.25],
        ['0', 0],
    ])('reads « %s »', (text, tonnage) => {
        expect(parseTonnage(text)).toBe(tonnage)
    })

    it.each(['', '-3', 'abc', '1,2,3'])('refuses « %s »', (text) => {
        expect(parseTonnage(text)).toBeNull()
    })
})

const REPARTITION: ProvenanceRepartition = {
    source: DEPARTEMENT_FRANCAIS,
    provenance: '19',
    percentage: 100,
    hypothese: false,
    commentaire: '',
}

describe('toForm', () => {
    it('fills the fields with the approvisionnement, as its only provenance', () => {
        expect(toForm(APPROVISIONNEMENT)).toEqual({
            fournisseur: fournisseurEntreprise('00000000000002'),
            ressource: '1A-PFA',
            tonnage: '1200,5',
            distribution: [REPARTITION],
        })
    })

    it('keeps a fournisseur left out as « Non renseigné »', () => {
        expect(
            toForm({ ...APPROVISIONNEMENT, fournisseur: undefined }).fournisseur
        ).toBeUndefined()
    })

    it('reads a country as a country', () => {
        expect(
            toForm({
                ...APPROVISIONNEMENT,
                provenance: { source: PAYS_ETRANGER, libelle: 'Espagne' },
            }).distribution
        ).toEqual([
            { ...REPARTITION, source: PAYS_ETRANGER, provenance: 'Espagne' },
        ])
    })

    it('leaves a blank département to be chosen again', () => {
        expect(
            toForm({
                ...APPROVISIONNEMENT,
                provenance: { source: DEPARTEMENT_FRANCAIS, code: '' },
            }).distribution[0].provenance
        ).toBe('')
    })
})

describe('missingFields', () => {
    it('asks for everything on an empty form', () => {
        expect(missingFields(EMPTY_FORM)).toEqual([
            'la ressource',
            'un tonnage total supérieur ou égal à 0',
            'la provenance',
        ])
    })

    it('asks for each provenance when there are several', () => {
        expect(
            missingFields({
                ...toForm(APPROVISIONNEMENT),
                distribution: [REPARTITION, { ...REPARTITION, provenance: '' }],
            })
        ).toEqual(['chaque provenance'])
    })

    it('asks for a répartition above 0 % for each provenance', () => {
        expect(
            missingFields({
                ...toForm(APPROVISIONNEMENT),
                distribution: [REPARTITION, { ...REPARTITION, percentage: 0 }],
            })
        ).toEqual(['une répartition supérieure à 0 % pour chaque provenance'])
    })

    it('asks for a provenance when none is left', () => {
        expect(
            missingFields({ ...toForm(APPROVISIONNEMENT), distribution: [] })
        ).toEqual(['au moins une provenance'])
    })
})

describe('toEditableFields', () => {
    it('gives back what the form was filled with', () => {
        const { fournisseur, ressource, provenance, tonnageTotal } =
            APPROVISIONNEMENT

        expect(toEditableFields(toForm(APPROVISIONNEMENT))).toEqual([
            {
                fournisseur,
                ressource,
                provenance,
                tonnageTotal,
                hypothese: false,
                commentaire: '',
            },
        ])
    })

    it('gives one approvisionnement per provenance, with its share of the tonnage', () => {
        const fields = toEditableFields({
            ...toForm(APPROVISIONNEMENT),
            tonnage: '1000',
            distribution: [
                { ...REPARTITION, percentage: 60 },
                {
                    source: PAYS_ETRANGER,
                    provenance: 'Espagne',
                    percentage: 30,
                    hypothese: true,
                    commentaire: 'À confirmer',
                },
            ],
        })

        expect(fields).toMatchObject([
            {
                provenance: { source: DEPARTEMENT_FRANCAIS, code: '19' },
                tonnageTotal: 600,
                hypothese: false,
                commentaire: '',
            },
            {
                provenance: { source: PAYS_ETRANGER, libelle: 'Espagne' },
                tonnageTotal: 300,
                hypothese: true,
                commentaire: 'À confirmer',
            },
        ])
    })

    it('keeps the hypothesis and the comment of the approvisionnement', () => {
        const fields = toEditableFields(
            toForm({
                ...APPROVISIONNEMENT,
                hypothese: true,
                commentaire: 'À confirmer',
            })
        )

        expect(fields).toMatchObject([
            { hypothese: true, commentaire: 'À confirmer' },
        ])
    })

    it('writes « Non renseigné » as no fournisseur', () => {
        expect(
            toEditableFields({
                ...toForm(APPROVISIONNEMENT),
                fournisseur: undefined,
            })?.[0]
        ).toHaveProperty('fournisseur', undefined)
    })

    it('cannot save an empty form', () => {
        expect(toEditableFields(EMPTY_FORM)).toBeNull()
    })

    it.each([
        ['ressource', null],
        ['tonnage', ''],
        ['distribution', []],
        ['distribution', [{ ...REPARTITION, provenance: '' }]],
    ])('cannot be saved without a %s', (field, value) => {
        expect(
            toEditableFields({ ...toForm(APPROVISIONNEMENT), [field]: value })
        ).toBeNull()
    })
})
