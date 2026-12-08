import {
    DEPARTEMENT_FRANCAIS,
    PAYS_ETRANGER,
    type Provenance,
} from '@shared/core/domain/value-objects/provenance'

export const EXPLICIT = 'Explicite'
export const EVEN_SPLIT = 'Répartition égale'
export const NEEDS_REVIEW = 'À vérifier'
export const UNRESOLVED = 'Non résolu'

export type Confidence =
    | typeof EXPLICIT
    | typeof EVEN_SPLIT
    | typeof NEEDS_REVIEW
    | typeof UNRESOLVED

export type ProvenanceRepartition = {
    source: Provenance['source']
    provenance: string
    percentage: number
    // Optional: lines extracted before these fields existed have neither.
    hypothese?: boolean
    commentaire?: string
}

export type ProvenanceParseResults = {
    distribution: ProvenanceRepartition[]
    confidence: Confidence
    unrecognized: string[]
}

export const provenanceOf = ({
    source,
    provenance,
}: Pick<ProvenanceRepartition, 'source' | 'provenance'>): Provenance =>
    source === PAYS_ETRANGER
        ? { source: PAYS_ETRANGER, libelle: provenance }
        : { source: DEPARTEMENT_FRANCAIS, code: provenance }
