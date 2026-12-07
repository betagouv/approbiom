import type { ApprovisionnementPort } from '@shared/core/application/ports/approvisionnement'
import type {
    DepartementsByRegion,
    ReferentielGeoPort,
} from '@shared/core/application/ports/referentiel-geo'
import type { EntreprisePort } from '@shared/core/application/ports/entreprise'
import type { RessourcesPort } from '@shared/core/application/ports/ressources'
import {
    groupByPlanAndRessource,
    groupByPlanRessourceAndFournisseur,
    groupByPlanRessourceAndProvenance,
    groupByPlanRessourceAndRegionOuPays,
    type ApprovisionnementGroupedByPlanAndRessource,
    type ApprovisionnementGroupedByPlanRessourceAndFournisseur,
    type ApprovisionnementGroupedByPlanRessourceAndProvenance,
    type ApprovisionnementGroupedByPlanRessourceAndRegionOuPays,
} from '@shared/core/application/services/group-approvisionnements'
import type { Entreprise } from '@shared/core/domain/entities/entreprise'
import { fournisseurLabel } from '@shared/core/domain/value-objects/fournisseur'
import type { PlanDApprovisionnement as Plan } from '@shared/core/domain/entities/plan-d-approvisionnement'
import type { Ressource } from '@shared/core/domain/value-objects/ressource'

const UNKNOWN = 'Inconnu'

type StatsRessource = Pick<Ressource, 'code' | 'title'>

export type Group = {
    label: string
    tonnageTotal: number
    repartition: number
}

export type ProvenanceGroup = Group & {
    /** A département code, or a foreign country's libellé. */
    provenance: string
}

export type ApprovisionnementStatsByRessource = {
    ressource: StatsRessource
    tonnageTotal: number
    /** Between 0 and 1. */
    repartition: number
    byRegionOuPays: readonly Group[]
    byProvenance: readonly ProvenanceGroup[]
    byFournisseur: readonly Group[]
}

export type ApprovisionnementByRessourceStats =
    readonly ApprovisionnementStatsByRessource[]

export type ApprovisionnementByRessourceStatsPorts = {
    approvisionnements: ApprovisionnementPort
    ressources: RessourcesPort
    entreprises: EntreprisePort
    listDepartementsByRegion: ReferentielGeoPort['listDepartementsByRegion']
}

export type ApprovisionnementByRessourceStatsSources = {
    plan: Plan['id']
    totals: readonly ApprovisionnementGroupedByPlanAndRessource[]
    byRegionOuPays: readonly ApprovisionnementGroupedByPlanRessourceAndRegionOuPays[]
    byProvenance: readonly ApprovisionnementGroupedByPlanRessourceAndProvenance[]
    byFournisseur: readonly ApprovisionnementGroupedByPlanRessourceAndFournisseur[]
    ressources: readonly StatsRessource[]
    entreprises: readonly Entreprise[]
    departementsByRegion: readonly DepartementsByRegion[]
}

export type ApprovisionnementByRessourceStatsByPlan = ReadonlyMap<
    Plan['id'],
    ApprovisionnementByRessourceStats
>

export type ApprovisionnementByRessourceStatsByPlanSources = Omit<
    ApprovisionnementByRessourceStatsSources,
    'plan'
>

function measures(
    row: ApprovisionnementGroupedByPlanAndRessource,
    label: string
): Group {
    return {
        label: label || UNKNOWN,
        tonnageTotal: row.tonnageTotal,
        repartition: row.repartition,
    }
}

function groupsByRessource<
    T extends ApprovisionnementGroupedByPlanAndRessource,
    G extends Group,
>(rows: readonly T[], toGroup: (row: T) => G): Map<Ressource['code'], G[]> {
    const byRessource = new Map<Ressource['code'], G[]>()

    for (const row of rows) {
        const groups = byRessource.get(row.ressource) ?? []

        groups.push(toGroup(row))

        byRessource.set(row.ressource, groups)
    }

    return byRessource
}

function rowsByPlan<T extends ApprovisionnementGroupedByPlanAndRessource>(
    rows: readonly T[]
): Map<Plan['id'], T[]> {
    const byPlan = new Map<Plan['id'], T[]>()

    for (const row of rows) {
        const planRows = byPlan.get(row.planDApprovisionnement) ?? []

        planRows.push(row)

        byPlan.set(row.planDApprovisionnement, planRows)
    }

    return byPlan
}

export function composeApprovisionnementStats({
    plan,
    totals,
    byRegionOuPays,
    byProvenance,
    byFournisseur,
    ressources,
    entreprises,
    departementsByRegion,
}: ApprovisionnementByRessourceStatsSources): ApprovisionnementByRessourceStats {
    const ressourceByCode = new Map(
        ressources.map((ressource) => [ressource.code, ressource])
    )

    const nameBySiret = new Map(
        entreprises.map(({ siret, denomination }) => [siret, denomination])
    )

    const labelByDep = new Map(
        departementsByRegion.flatMap(({ departements }) =>
            departements.map(({ dep, libelle }) => [dep, libelle] as const)
        )
    )

    const forPlan = <T extends ApprovisionnementGroupedByPlanAndRessource>(
        rows: readonly T[]
    ) => rows.filter((row) => row.planDApprovisionnement === plan)

    const regionsOuPays = groupsByRessource(forPlan(byRegionOuPays), (row) =>
        measures(row, row.regionOuPays)
    )

    const provenances = groupsByRessource(forPlan(byProvenance), (row) => ({
        ...measures(row, labelByDep.get(row.provenance) || row.provenance),
        provenance: row.provenance,
    }))

    const fournisseurs = groupsByRessource(forPlan(byFournisseur), (row) =>
        measures(row, fournisseurLabel(row.fournisseur, nameBySiret) ?? UNKNOWN)
    )

    const totalsForPlan = forPlan(totals)

    const approvisionnementStatsByRessource = totalsForPlan.map(
        ({ ressource: code, tonnageTotal, repartition }) => ({
            ressource: ressourceByCode.get(code) ?? { code, title: code },
            tonnageTotal,
            repartition,
            byRegionOuPays: regionsOuPays.get(code) ?? [],
            byProvenance: provenances.get(code) ?? [],
            byFournisseur: fournisseurs.get(code) ?? [],
        })
    )

    return approvisionnementStatsByRessource
}

/** Plans come in the order the totals first name them. */
export function composeApprovisionnementStatsByPlan({
    totals,
    byRegionOuPays,
    byProvenance,
    byFournisseur,
    ...directories
}: ApprovisionnementByRessourceStatsByPlanSources): ApprovisionnementByRessourceStatsByPlan {
    const totalsByPlan = rowsByPlan(totals)
    const regionsOuPaysByPlan = rowsByPlan(byRegionOuPays)
    const provenancesByPlan = rowsByPlan(byProvenance)
    const fournisseursByPlan = rowsByPlan(byFournisseur)

    return new Map(
        [...totalsByPlan].map(([plan, planTotals]) => [
            plan,
            composeApprovisionnementStats({
                plan,
                totals: planTotals,
                byRegionOuPays: regionsOuPaysByPlan.get(plan) ?? [],
                byProvenance: provenancesByPlan.get(plan) ?? [],
                byFournisseur: fournisseursByPlan.get(plan) ?? [],
                ...directories,
            }),
        ])
    )
}

async function loadApprovisionnementStatsSources(
    ports: ApprovisionnementByRessourceStatsPorts
): Promise<ApprovisionnementByRessourceStatsByPlanSources> {
    const [approvisionnements, ressources, entreprises, departementsByRegion] =
        await Promise.all([
            ports.approvisionnements.list(),
            ports.ressources.list(['code', 'title']),
            ports.entreprises.list(),
            ports.listDepartementsByRegion(),
        ])

    return {
        totals: groupByPlanAndRessource(approvisionnements),
        byRegionOuPays: groupByPlanRessourceAndRegionOuPays(
            approvisionnements,
            departementsByRegion
        ),
        byProvenance: groupByPlanRessourceAndProvenance(approvisionnements),
        byFournisseur: groupByPlanRessourceAndFournisseur(approvisionnements),
        ressources,
        entreprises,
        departementsByRegion,
    }
}

export async function getApprovisionnementByRessourceStats(
    ports: ApprovisionnementByRessourceStatsPorts,
    plan: Plan['id']
): Promise<ApprovisionnementByRessourceStats> {
    return composeApprovisionnementStats({
        plan,
        ...(await loadApprovisionnementStatsSources(ports)),
    })
}

export async function getApprovisionnementByRessourceStatsByPlan(
    ports: ApprovisionnementByRessourceStatsPorts
): Promise<ApprovisionnementByRessourceStatsByPlan> {
    return composeApprovisionnementStatsByPlan(
        await loadApprovisionnementStatsSources(ports)
    )
}
