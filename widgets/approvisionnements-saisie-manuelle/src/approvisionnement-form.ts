import type { Approvisionnement } from '@shared/core/domain/entities/approvisionnement'
import type { Fournisseur } from '@shared/core/domain/value-objects/fournisseur'
import {
    provenanceOf,
    type ProvenanceRepartition,
} from '@shared/core/domain/value-objects/extracted-approvisionnement-provenance-repartition'
import {
    DEPARTEMENT_FRANCAIS,
    PAYS_ETRANGER,
} from '@shared/core/domain/value-objects/provenance'
import { isValidTonnage } from '@shared/core/domain/value-objects/tonnage'

export type ApprovisionnementForm = {
    fournisseur: Fournisseur | undefined
    ressource: string | null
    /** The tonnage of every provenance together, as typed. */
    tonnage: string
    distribution: ProvenanceRepartition[]
}

/** The fields of one approvisionnement: the form gives one per provenance. */
export type EditableFields = Pick<
    Approvisionnement,
    | 'fournisseur'
    | 'ressource'
    | 'provenance'
    | 'tonnageTotal'
    | 'hypothese'
    | 'commentaire'
>

export function parseTonnage(text: string): number | null {
    const tonnage = Number(text.replace(/\s/g, '').replace(',', '.'))

    return text.trim() !== '' && isValidTonnage(tonnage) ? tonnage : null
}

const NUMBER = new Intl.NumberFormat('fr-FR', {
    maximumFractionDigits: 3,
    useGrouping: false,
})

export function toForm(
    approvisionnement: Approvisionnement
): ApprovisionnementForm {
    const {
        fournisseur,
        ressource,
        provenance,
        tonnageTotal,
        hypothese,
        commentaire,
    } = approvisionnement

    return {
        fournisseur,
        ressource,
        tonnage: NUMBER.format(tonnageTotal),
        distribution: [
            {
                source: provenance.source,
                provenance:
                    provenance.source === PAYS_ETRANGER
                        ? provenance.libelle
                        : provenance.code,
                percentage: 100,
                hypothese: hypothese ?? false,
                commentaire: commentaire ?? '',
            },
        ],
    }
}

export const EMPTY_FORM: ApprovisionnementForm = {
    fournisseur: undefined,
    ressource: null,
    tonnage: '',
    distribution: [
        {
            source: DEPARTEMENT_FRANCAIS,
            provenance: '',
            percentage: 100,
            hypothese: false,
            commentaire: '',
        },
    ],
}

export function missingFields(form: ApprovisionnementForm): string[] {
    const { ressource, tonnage, distribution } = form
    const unchosen = distribution.filter(
        ({ provenance }) => provenance === ''
    ).length

    return [
        ressource === null && 'la ressource',
        parseTonnage(tonnage) === null &&
            'un tonnage total supérieur ou égal à 0',
        distribution.length === 0 && 'au moins une provenance',
        unchosen > 0 &&
            (distribution.length > 1 ? 'chaque provenance' : 'la provenance'),
        // A provenance at 0 % would be saved as an approvisionnement of 0 t.
        distribution.some(({ percentage }) => !(percentage > 0)) &&
            (distribution.length > 1
                ? 'une répartition supérieure à 0 % pour chaque provenance'
                : 'une répartition supérieure à 0 %'),
    ].filter((field) => field !== false)
}

export function toEditableFields(
    form: ApprovisionnementForm
): EditableFields[] | null {
    const tonnage = parseTonnage(form.tonnage)
    if (
        form.ressource === null ||
        tonnage === null ||
        missingFields(form).length > 0
    )
        return null

    const { fournisseur, ressource } = form

    return form.distribution.map((repartition) => ({
        fournisseur,
        ressource,
        provenance: provenanceOf(repartition),
        tonnageTotal: (tonnage * repartition.percentage) / 100,
        hypothese: repartition.hypothese ?? false,
        commentaire: repartition.commentaire ?? '',
    }))
}
