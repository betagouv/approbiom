import type { DepartementsByRegion } from '@shared/core/application/ports/referentiel-geo'
import type { Approvisionnement } from '@shared/core/domain/entities/approvisionnement'
import {
    fournisseurKey,
    normalizeFournisseur,
    type Fournisseur,
} from '@shared/core/domain/value-objects/fournisseur'
import {
    getProvenanceLabel,
    PAYS_ETRANGER,
} from '@shared/core/domain/value-objects/provenance'

export type ApprovisionnementGroupedByPlanAndRessource = Pick<
    Approvisionnement,
    'planDApprovisionnement' | 'ressource' | 'tonnageTotal'
> & {
    /** The group's share of its (plan, ressource) tonnage, between 0 and 1. */
    repartition: number
}

export type ApprovisionnementGroupedByPlanRessourceAndRegionOuPays =
    ApprovisionnementGroupedByPlanAndRessource & {
        /** The région libellé of a département, or a foreign country's libellé. */
        regionOuPays: string
    }

export type ApprovisionnementGroupedByPlanRessourceAndProvenance =
    ApprovisionnementGroupedByPlanAndRessource & {
        /** A département code, or a foreign country's libellé. */
        provenance: string
    }

export type ApprovisionnementGroupedByPlanRessourceAndFournisseur =
    ApprovisionnementGroupedByPlanAndRessource & {
        fournisseur?: Fournisseur
    }

type Subgroup<Fields> = { key: string; fields: Fields }

const pairKey = ({
    planDApprovisionnement,
    ressource,
}: Pick<Approvisionnement, 'planDApprovisionnement' | 'ressource'>) =>
    `${planDApprovisionnement}|${ressource}`

/**
 * Sums the tonnages by plan, ressource and the subgroup `subgroupOf` gives.
 * Groups come in the order their first approvisionnement does.
 */
function groupByPlanRessourceAnd<Fields extends object>(
    approvisionnements: readonly Approvisionnement[],
    subgroupOf: (approvisionnement: Approvisionnement) => Subgroup<Fields>
): (ApprovisionnementGroupedByPlanAndRessource & Fields)[] {
    const totalByPair = new Map<string, number>()
    const groups = new Map<
        string,
        Omit<ApprovisionnementGroupedByPlanAndRessource, 'repartition'> & Fields
    >()

    for (const approvisionnement of approvisionnements) {
        const { planDApprovisionnement, ressource, tonnageTotal } =
            approvisionnement
        const { key: subgroupKey, fields } = subgroupOf(approvisionnement)
        const pair = pairKey(approvisionnement)
        const key = `${pair}|${subgroupKey}`

        totalByPair.set(pair, (totalByPair.get(pair) ?? 0) + tonnageTotal)

        const group = groups.get(key)
        if (group) group.tonnageTotal += tonnageTotal
        else
            groups.set(key, {
                planDApprovisionnement,
                ressource,
                tonnageTotal,
                ...fields,
            })
    }

    return [...groups.values()].map((group) => {
        const total = totalByPair.get(pairKey(group)) ?? 0

        return { ...group, repartition: total ? group.tonnageTotal / total : 0 }
    })
}

export function groupByPlanAndRessource(
    approvisionnements: readonly Approvisionnement[]
): ApprovisionnementGroupedByPlanAndRessource[] {
    return groupByPlanRessourceAnd(approvisionnements, () => ({
        key: '',
        fields: {},
    }))
}

export function groupByPlanRessourceAndProvenance(
    approvisionnements: readonly Approvisionnement[]
): ApprovisionnementGroupedByPlanRessourceAndProvenance[] {
    return groupByPlanRessourceAnd(approvisionnements, ({ provenance }) => {
        const label = getProvenanceLabel(provenance)

        return { key: label, fields: { provenance: label } }
    })
}

/** A département whose région is unknown falls in the '' group. */
export function groupByPlanRessourceAndRegionOuPays(
    approvisionnements: readonly Approvisionnement[],
    departementsByRegion: readonly DepartementsByRegion[]
): ApprovisionnementGroupedByPlanRessourceAndRegionOuPays[] {
    const regionByDep = new Map(
        departementsByRegion.flatMap(({ region, departements }) =>
            departements.map(({ dep }) => [dep, region.libelle] as const)
        )
    )

    return groupByPlanRessourceAnd(approvisionnements, ({ provenance }) => {
        const regionOuPays =
            provenance.source === PAYS_ETRANGER
                ? provenance.libelle
                : (regionByDep.get(provenance.code) ?? '')

        return { key: regionOuPays, fields: { regionOuPays } }
    })
}

/** By SIRET, or by dénomination for a fournisseur sans SIRET. */
export function groupByPlanRessourceAndFournisseur(
    approvisionnements: readonly Approvisionnement[]
): ApprovisionnementGroupedByPlanRessourceAndFournisseur[] {
    return groupByPlanRessourceAnd(approvisionnements, (approvisionnement) => {
        const fournisseur = normalizeFournisseur(approvisionnement.fournisseur)

        return {
            key: fournisseurKey(fournisseur),
            fields: fournisseur ? { fournisseur } : {},
        }
    })
}
