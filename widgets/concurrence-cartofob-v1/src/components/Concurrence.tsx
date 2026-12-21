import '@gouvfr/dsfr/dist/component/alert/alert.main.min.css'
import './Concurrence.css'
import PlansMap, {
    type PlansMapApprovisionnement,
    type PlansMapPlan,
} from '@shared/react/ui/components/PlansMap'
import { usePlanSelection } from '@shared/react/hooks/usePlanSelection'
import MultiSelect, {
    type MultiSelectGroup,
    type MultiSelectOption,
} from '@shared/react/ui/components/MultiSelect'
import { getOptions } from '@shared/react/ui/components/MultiSelect/getOptions'
import type {
    DepartementsByRegion,
    ReferentielGeoPort,
} from '@shared/core/application/ports/referentiel-geo'
import {
    fournisseurKey,
    normalizeFournisseur,
} from '@shared/core/domain/value-objects/fournisseur'
import {
    getProvenanceLabel,
    PAYS_ETRANGER,
} from '@shared/core/domain/value-objects/provenance'
import type { Commune } from '@shared/core/domain/value-objects/commune'

import { useCallback, useMemo, useState } from 'react'
import type { Entreprise } from '@shared/core/domain/entities/entreprise'
import type {
    ConcurrenceRow,
    PlanConcurrence,
    PlanId,
} from '../load-concurrence'
import {
    buildPlansConcurrents,
    getFournisseurOptions,
    type GetIsApprovisionnementRetenu,
} from '../build-plans-concurrents'
import ConcurrenceTable from './ConcurrenceTable'
import { getPlanLabel } from '../plan-label'
import type { PlanDApprovisionnement } from '@shared/core/domain/entities/plan-d-approvisionnement'
import { PLAN_STATUT_PROJECT } from '@shared/core/domain/value-objects/plan-statut'

type Props = {
    approvisionnementsByPlanAndRessource: readonly ConcurrenceRow[]
    departementsByRegion: readonly DepartementsByRegion[]
    fournisseurs: readonly Entreprise[]
    getCommuneCenterPosition: ReferentielGeoPort['getCommuneCenterPosition']
    getCommuneNom: ReferentielGeoPort['getCommuneNom']
    getDepartementContour: ReferentielGeoPort['getDepartementContour']
    getCountryContour: ReferentielGeoPort['getCountryContour']
}

const byLabel = (a: string, b: string) => a.localeCompare(b, 'fr')

function getSansCommuneMessage(plans: readonly PlanConcurrence[]): string {
    const noms = plans.map((plan) => `« ${getPlanLabel(plan)} »`).join(', ')

    return plans.length === 1
        ? `${noms} n'a pas de commune d'installation : il n'apparaît pas sur la carte.`
        : `${noms} n'ont pas de commune d'installation : ils n'apparaissent pas sur la carte.`
}

const INITIAL_PLAN_STATUT: PlanDApprovisionnement['statut'][] = [
    PLAN_STATUT_PROJECT,
]

export default function Concurrence({
    approvisionnementsByPlanAndRessource,
    departementsByRegion,
    fournisseurs: entreprises,
    getCommuneCenterPosition,
    getCommuneNom,
    getDepartementContour,
    getCountryContour,
}: Props) {
    const [ressource, setRessource] = useState<string[]>([])
    const [provenances, setProvenances] = useState<string[]>([])
    const [fournisseurs, setFournisseurs] = useState<string[]>([])
    const [planStatut, setPlanStatut] =
        useState<PlanDApprovisionnement['statut'][]>(INITIAL_PLAN_STATUT)

    const resetFilters = () => {
        setRessource([])
        setProvenances([])
        setFournisseurs([])
        setPlanStatut(INITIAL_PLAN_STATUT)
    }

    const ressourceOptions = getOptions(
        approvisionnementsByPlanAndRessource,
        (item) => item.ressource
    )
    const fournisseurOptions = getFournisseurOptions(
        entreprises,
        approvisionnementsByPlanAndRessource
    )

    const denominationBySiret = useMemo(
        () => new Map(entreprises.map((e) => [e.siret, e.denomination])),
        [entreprises]
    )

    const paysOptions = useMemo(
        () =>
            [
                ...new Set(
                    approvisionnementsByPlanAndRessource.flatMap((item) =>
                        item.approvisionnements
                            .map(({ provenance }) => provenance)
                            .filter(
                                (provenance) =>
                                    provenance.source === PAYS_ETRANGER
                            )
                            .map(getProvenanceLabel)
                    )
                ),
            ]
                .filter((libelle) => libelle !== '')
                .toSorted(byLabel)
                .map((libelle) => ({ value: libelle, label: libelle })),
        [approvisionnementsByPlanAndRessource]
    )
    const provenanceOptions: readonly MultiSelectGroup<string>[] =
        useMemo(() => {
            const regions = departementsByRegion
                .toSorted((a, b) => byLabel(a.region.libelle, b.region.libelle))
                .map(({ region, departements }) => ({
                    id: region.reg,
                    label: region.libelle,
                    options: departements.map(({ dep }) => ({
                        value: dep,
                        label: dep,
                    })),
                }))

            if (paysOptions.length === 0) return regions

            return [
                ...regions,
                {
                    id: 'pays-etrangers',
                    label: 'Pays étrangers',
                    options: paysOptions,
                },
            ]
        }, [departementsByRegion, paysOptions])
    const planStatutOptions: MultiSelectOption<string>[] = getOptions(
        approvisionnementsByPlanAndRessource,
        (item) => item.plan.statut
    )

    const getIsApprovisionnementRetenu: GetIsApprovisionnementRetenu =
        useCallback(
            (approvisionnement) =>
                (provenances.length === 0 ||
                    provenances.includes(
                        getProvenanceLabel(approvisionnement.provenance)
                    )) &&
                (fournisseurs.length === 0 ||
                    fournisseurs.includes(
                        fournisseurKey(
                            normalizeFournisseur(approvisionnement.fournisseur)
                        )
                    )),
            [provenances, fournisseurs]
        )

    const filteredRows = useMemo(
        () =>
            approvisionnementsByPlanAndRessource.filter(
                (item) =>
                    (ressource.length === 0 ||
                        ressource.includes(item.ressource)) &&
                    (planStatut.length === 0 ||
                        planStatut.includes(item.plan.statut))
            ),
        [approvisionnementsByPlanAndRessource, ressource, planStatut]
    )

    const plansConcurrents = useMemo(
        () =>
            buildPlansConcurrents(
                filteredRows,
                getIsApprovisionnementRetenu,
                denominationBySiret
            ),
        [filteredRows, getIsApprovisionnementRetenu, denominationBySiret]
    )

    // On its pin, a plan goes by its label: an installation's plans differ
    // by their type.
    const mapPlans = useMemo(
        () =>
            plansConcurrents.map(({ plan }): PlansMapPlan<PlanId> => ({
                id: plan.id,
                communeDeSituation: plan.installationCommune,
                label: getPlanLabel(plan),
                pinName: getPlanLabel(plan),
            })),
        [plansConcurrents]
    )

    // One plan checked in the table, or every plan of a pin clicked on the map.
    const selection = usePlanSelection(mapPlans)
    const [reveal, setReveal] = useState<{ planIds: readonly PlanId[] }>()

    const { selectCommune } = selection
    const pickCommune = useCallback(
        (codeCommune: Commune['codeInsee']) => {
            if (!selectCommune(codeCommune)) return
            setReveal({
                planIds: mapPlans
                    .filter(
                        ({ communeDeSituation }) =>
                            communeDeSituation === codeCommune
                    )
                    .map(({ id }) => id),
            })
        },
        [selectCommune, mapPlans]
    )

    // Only those the filters keep: as the table's columns, each plan's
    // provenances and tonnages.
    const approvisionnementsRetenusByPlan = useMemo(() => {
        const byPlan = new Map<PlanId, PlansMapApprovisionnement[]>()
        filteredRows.forEach(({ plan, approvisionnements }) => {
            byPlan.set(plan.id, [
                ...(byPlan.get(plan.id) ?? []),
                ...approvisionnements
                    .filter(getIsApprovisionnementRetenu)
                    .map(({ provenance, tonnageTotal }) => ({
                        provenance: getProvenanceLabel(provenance),
                        tonnageTotal,
                    })),
            ])
        })
        return byPlan
    }, [filteredRows, getIsApprovisionnementRetenu])

    const getApprovisionnementsOf = useCallback(
        ({ id }: PlansMapPlan<PlanId>) =>
            approvisionnementsRetenusByPlan.get(id) ?? [],
        [approvisionnementsRetenusByPlan]
    )

    const selectedSansCommune = plansConcurrents
        .map(({ plan }) => plan)
        .filter(
            ({ id, installationCommune }) =>
                installationCommune === null &&
                selection.selectedPlanIds.includes(id)
        )

    return (
        <div className="concurrence">
            <h1 className="fr-h6 concurrence__title">
                Concurrence et conflits d&apos;usages potentiels entre projets
            </h1>
            <div className="concurrence__filters">
                <div className="concurrence__filter">
                    <MultiSelect
                        label="Statut"
                        options={planStatutOptions}
                        selectedValues={planStatut}
                        onSelectionChange={setPlanStatut}
                    />
                </div>
                <div className="concurrence__filter">
                    <MultiSelect
                        label="Ressource"
                        options={ressourceOptions}
                        selectedValues={ressource}
                        onSelectionChange={setRessource}
                    />
                </div>
                <div className="concurrence__filter">
                    <MultiSelect
                        label="Provenance"
                        options={provenanceOptions}
                        selectedValues={provenances}
                        onSelectionChange={setProvenances}
                        searchable
                    />
                </div>
                <div className="concurrence__filter">
                    <MultiSelect
                        label="Fournisseur"
                        options={fournisseurOptions}
                        selectedValues={fournisseurs}
                        onSelectionChange={setFournisseurs}
                        searchable
                    />
                </div>
                <button
                    type="button"
                    className="fr-btn fr-btn--secondary fr-btn--icon-left fr-icon-refresh-line"
                    onClick={resetFilters}
                >
                    Tout réinitialiser
                </button>
            </div>
            <div className="concurrence__results">
                <div className="concurrence__table">
                    <ConcurrenceTable
                        plansConcurrents={plansConcurrents}
                        selectedPlanId={selection.selectedPlanId}
                        highlightedPlanIds={selection.highlightedPlanIds}
                        onSelect={selection.selectPlan}
                        onPlanHover={selection.hoverPlan}
                        reveal={reveal}
                    />
                </div>

                <div className="concurrence__map">
                    <PlansMap
                        plans={mapPlans}
                        getApprovisionnementsOf={getApprovisionnementsOf}
                        departementsByRegion={departementsByRegion}
                        getCommuneNom={getCommuneNom}
                        getCommuneCenterPosition={getCommuneCenterPosition}
                        getDepartementContour={getDepartementContour}
                        getCountryContour={getCountryContour}
                        selection={selection}
                        onCommuneClick={pickCommune}
                        notice={
                            // Always rendered: a live region added with its
                            // text is not announced.
                            <div aria-live="polite">
                                {selectedSansCommune.length > 0 && (
                                    <div className="fr-alert fr-alert--info fr-alert--sm concurrence__map-notice">
                                        <p>
                                            {getSansCommuneMessage(
                                                selectedSansCommune
                                            )}
                                        </p>
                                    </div>
                                )}
                            </div>
                        }
                    />
                </div>
            </div>
        </div>
    )
}
