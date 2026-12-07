import type { ApprovisionnementGroupedByPlanAndRessource } from '@shared/core/application/ports/approvisionnement'
import type { Approvisionnement } from '@shared/core/domain/entities/approvisionnement'
import {
    fournisseurKey,
    normalizeFournisseur,
    type Fournisseur,
} from '@shared/core/domain/value-objects/fournisseur'

export type ApprovisionnementGroupedByPlanRessourceAndFournisseur =
    ApprovisionnementGroupedByPlanAndRessource & {
        fournisseur?: Fournisseur
    }

const pairKey = ({
    planDApprovisionnement,
    ressource,
}: Pick<Approvisionnement, 'planDApprovisionnement' | 'ressource'>) =>
    `${planDApprovisionnement}|${ressource}`

/**
 * Sums the tonnages by plan, ressource and fournisseur: by SIRET, or by
 * dénomination for a fournisseur sans SIRET. Groups come in the order their
 * first approvisionnement does.
 */
export function groupByPlanRessourceAndFournisseur(
    approvisionnements: readonly Approvisionnement[]
): ApprovisionnementGroupedByPlanRessourceAndFournisseur[] {
    const totalByPair = new Map<string, number>()
    const groups = new Map<
        string,
        Omit<
            ApprovisionnementGroupedByPlanRessourceAndFournisseur,
            'repartition'
        >
    >()

    for (const approvisionnement of approvisionnements) {
        const { planDApprovisionnement, ressource, tonnageTotal } =
            approvisionnement
        const fournisseur = normalizeFournisseur(approvisionnement.fournisseur)
        const pair = pairKey(approvisionnement)
        const key = `${pair}|${fournisseurKey(fournisseur)}`

        totalByPair.set(pair, (totalByPair.get(pair) ?? 0) + tonnageTotal)

        const group = groups.get(key)
        if (group) group.tonnageTotal += tonnageTotal
        else
            groups.set(key, {
                planDApprovisionnement,
                ressource,
                tonnageTotal,
                ...(fournisseur && { fournisseur }),
            })
    }

    return [...groups.values()].map((group) => {
        const total = totalByPair.get(pairKey(group)) ?? 0

        return { ...group, repartition: total ? group.tonnageTotal / total : 0 }
    })
}
