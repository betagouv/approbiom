import { describe, expect, it } from 'vitest'
import type { Approvisionnement } from '@shared/core/domain/entities/approvisionnement'
import {
    DEPARTEMENT_FRANCAIS,
    PAYS_ETRANGER,
} from '@shared/core/domain/value-objects/provenance'
import {
    EMPTY_FORM,
    parseTonnage,
    toEditableFields,
    toForm,
} from './approvisionnement-form'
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

describe('toForm', () => {
    it('fills the fields with the approvisionnement', () => {
        expect(toForm(APPROVISIONNEMENT)).toEqual({
            fournisseur: fournisseurEntreprise('00000000000002'),
            ressource: '1A-PFA',
            provenance: 'Département français|19',
            tonnage: '1200,5',
            hypothese: false,
            commentaire: '',
        })
    })

    it('keeps a fournisseur left out as « Non renseigné »', () => {
        expect(
            toForm({ ...APPROVISIONNEMENT, fournisseur: undefined }).fournisseur
        ).toBeUndefined()
    })

    it('leaves a blank département to be chosen again', () => {
        expect(
            toForm({
                ...APPROVISIONNEMENT,
                provenance: { source: DEPARTEMENT_FRANCAIS, code: '' },
            }).provenance
        ).toBeNull()
    })
})

describe('toEditableFields', () => {
    it('gives back what the form was filled with', () => {
        const { fournisseur, ressource, provenance, tonnageTotal } =
            APPROVISIONNEMENT

        expect(toEditableFields(toForm(APPROVISIONNEMENT))).toEqual({
            fournisseur,
            ressource,
            provenance,
            tonnageTotal,
            hypothese: false,
            commentaire: '',
        })
    })

    it('keeps the hypothesis and the comment of the approvisionnement', () => {
        const fields = toEditableFields(
            toForm({
                ...APPROVISIONNEMENT,
                hypothese: true,
                commentaire: 'À confirmer',
            })
        )

        expect(fields).toMatchObject({
            hypothese: true,
            commentaire: 'À confirmer',
        })
    })

    it('reads a country back as a country', () => {
        expect(
            toEditableFields({
                ...toForm(APPROVISIONNEMENT),
                provenance: 'Pays étranger|Espagne',
            })?.provenance
        ).toEqual({ source: PAYS_ETRANGER, libelle: 'Espagne' })
    })

    it('writes « Non renseigné » as no fournisseur', () => {
        expect(
            toEditableFields({
                ...toForm(APPROVISIONNEMENT),
                fournisseur: undefined,
            })
        ).toHaveProperty('fournisseur', undefined)
    })

    it('cannot save an empty form', () => {
        expect(toEditableFields(EMPTY_FORM)).toBeNull()
    })

    it.each([
        ['ressource', null],
        ['provenance', null],
        ['tonnage', ''],
    ])('cannot be saved without a %s', (field, value) => {
        expect(
            toEditableFields({ ...toForm(APPROVISIONNEMENT), [field]: value })
        ).toBeNull()
    })
})
