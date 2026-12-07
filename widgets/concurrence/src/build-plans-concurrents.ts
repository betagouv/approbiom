import type { Approvisionnement } from '@shared/core/domain/entities/approvisionnement'
import type { Entreprise } from '@shared/core/domain/entities/entreprise'
import type { Ressource } from '@shared/core/domain/value-objects/ressource'
import {
    fournisseurEntreprise,
    fournisseurKey,
    fournisseurLabel,
    normalizeFournisseur,
    SANS_SIRET,
} from '@shared/core/domain/value-objects/fournisseur'
import { getProvenanceLabel } from '@shared/core/domain/value-objects/provenance'
import type { ConcurrenceRow, PlanConcurrence } from './load-concurrence'

/** True when the approvisionnement matches the Provenance and Fournisseur filters. */
export type GetIsApprovisionnementRetenu = (
    approvisionnement: Approvisionnement
) => boolean

export const FOURNISSEUR_NON_RENSEIGNE = 'Non renseigné'

export type RessourceConcurrente = {
    nom: Ressource['title']
    code: Ressource['code']
    famille: Ressource['famille']
    provenancesRetenues: string[]
    fournisseursRetenus: string[]
    tonnageRetenu: number
    tonnageTotal: number
}

export type PlanConcurrent = {
    plan: PlanConcurrence
    ressources: RessourceConcurrente[]
    tonnageRetenu: number
    tonnageTotal: number
}

const byProvenance = (a: string, b: string) =>
    a.localeCompare(b, 'fr', { numeric: true })

const compareNoms = (a: string, b: string) =>
    Number(a === '') - Number(b === '') ||
    a.localeCompare(b, 'fr', { numeric: true })

/** By installation, then type de plan; what has no name comes last. */
const byInstallation = (a: PlanConcurrent, b: PlanConcurrent) =>
    compareNoms(a.plan.installationNom, b.plan.installationNom) ||
    compareNoms(a.plan.typeDePlan, b.plan.typeDePlan)

const byFournisseur = (a: string, b: string) =>
    Number(a === FOURNISSEUR_NON_RENSEIGNE) -
        Number(b === FOURNISSEUR_NON_RENSEIGNE) || a.localeCompare(b, 'fr')

/** The labels of at least one approvisionnement retenu, each named once. */
function labelsRetenus(
    approvisionnementsRetenus: readonly Approvisionnement[],
    labelOf: (approvisionnement: Approvisionnement) => string,
    compare: (a: string, b: string) => number
): string[] {
    return [...new Set(approvisionnementsRetenus.map(labelOf))].toSorted(
        compare
    )
}

/**
 * Groups the (plan, ressource) rows by plan, keeping only the ressources with
 * at least one approvisionnement retenu, and the plans left with some. Plans
 * are sorted by installation name, and carry the sum of the tonnages of the
 * ressources kept.
 */
export function buildPlansConcurrents(
    approvisionnementsByPlanAndRessource: readonly ConcurrenceRow[],
    getIsApprovisionnementRetenu: GetIsApprovisionnementRetenu,
    denominationBySiret: ReadonlyMap<Entreprise['siret'], string>
): PlanConcurrent[] {
    const labelOf = ({ fournisseur }: Approvisionnement) =>
        fournisseurLabel(
            normalizeFournisseur(fournisseur),
            denominationBySiret
        ) ?? FOURNISSEUR_NON_RENSEIGNE

    const rowsByPlan = new Map<PlanConcurrence['id'], ConcurrenceRow[]>()
    for (const row of approvisionnementsByPlanAndRessource) {
        const rows = rowsByPlan.get(row.plan.id) ?? []
        rows.push(row)
        rowsByPlan.set(row.plan.id, rows)
    }

    return [...rowsByPlan.values()]
        .map((rows) => {
            const ressources = rows
                .filter((row) =>
                    row.approvisionnements.some(getIsApprovisionnementRetenu)
                )
                .map((row): RessourceConcurrente => {
                    const retenus = row.approvisionnements.filter(
                        getIsApprovisionnementRetenu
                    )

                    return {
                        nom: row.ressource,
                        code: row.ressourceCode,
                        famille: row.ressourceFamille,
                        provenancesRetenues: labelsRetenus(
                            retenus,
                            ({ provenance }) => getProvenanceLabel(provenance),
                            byProvenance
                        ),
                        fournisseursRetenus: labelsRetenus(
                            retenus,
                            labelOf,
                            byFournisseur
                        ),
                        tonnageRetenu: retenus.reduce(
                            (sum, { tonnageTotal }) => sum + tonnageTotal,
                            0
                        ),
                        tonnageTotal: row.tonnageTotal,
                    }
                })

            return {
                plan: rows[0].plan,
                ressources,
                tonnageRetenu: ressources.reduce(
                    (sum, { tonnageRetenu }) => sum + tonnageRetenu,
                    0
                ),
                tonnageTotal: ressources.reduce(
                    (sum, { tonnageTotal }) => sum + tonnageTotal,
                    0
                ),
            }
        })
        .filter(({ ressources }) => ressources.length > 0)
        .toSorted(byInstallation)
}

export type FournisseurOption = { value: string; label: string }

/**
 * Every entreprise of the directory, and every fournisseur sans SIRET named by
 * an approvisionnement, by label. Values are `fournisseurKey`s.
 */
export function getFournisseurOptions(
    entreprises: readonly Entreprise[],
    approvisionnementsByPlanAndRessource: readonly ConcurrenceRow[]
): FournisseurOption[] {
    const labelByKey = new Map<string, string>()

    const denominationBySiret = new Map(
        entreprises.map(({ siret, denomination }) => [siret, denomination])
    )

    for (const { siret } of entreprises) {
        const fournisseur = fournisseurEntreprise(siret)
        labelByKey.set(
            fournisseurKey(fournisseur),
            fournisseurLabel(fournisseur, denominationBySiret) ?? siret
        )
    }

    for (const { approvisionnements } of approvisionnementsByPlanAndRessource)
        for (const approvisionnement of approvisionnements) {
            const fournisseur = normalizeFournisseur(
                approvisionnement.fournisseur
            )
            if (fournisseur?.type === SANS_SIRET)
                labelByKey.set(
                    fournisseurKey(fournisseur),
                    fournisseur.denomination
                )
        }

    return [...labelByKey]
        .map(([value, label]) => ({ value, label }))
        .toSorted((a, b) => a.label.localeCompare(b.label, 'fr'))
}
