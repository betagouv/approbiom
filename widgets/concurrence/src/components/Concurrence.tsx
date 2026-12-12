import '@gouvfr/dsfr/dist/component/alert/alert.main.min.css'
import './Concurrence.css'
import ProvenanceMap, {
    type ProvenanceMapProps,
} from '@shared/react/ui/components/Ressource/ProvenanceMap'
import markerIconUrl from 'leaflet/dist/images/marker-icon.png'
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
import {
    codeDepartementOf,
    type Commune,
} from '@shared/core/domain/value-objects/commune'

import { useCallback, useMemo, useState } from 'react'
import type { Entreprise } from '@shared/core/domain/entities/entreprise'
import type { ConcurrenceRow, PlanConcurrence } from '../load-concurrence'
import {
    buildPlansConcurrents,
    getFournisseurOptions,
    type GetIsApprovisionnementRetenu,
} from '../build-plans-concurrents'
import ConcurrenceTable from './ConcurrenceTable'
import { keepShownPlans, selectPin, type PlanId } from '../selection-plans'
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

/** « Nom (département) », or the code when the référentiel cannot name it. */
function getCommuneLabel(
    codeCommune: Commune['codeInsee'],
    getCommuneNom: ReferentielGeoPort['getCommuneNom']
): string {
    const nom = getCommuneNom(codeCommune) ?? codeCommune
    const departement = codeDepartementOf(codeCommune)

    return departement === undefined ? nom : `${nom} (${departement})`
}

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

    const [selectedPlanIds, setSelectedPlanIds] = useState<readonly PlanId[]>(
        []
    )

    // A plan the filters hide leaves the selection for good: it comes back
    // unselected. Adjusted while rendering, as React's docs advise over an
    // effect, so no frame shows the stale selection.
    // Memoized: the map's pins follow it, and are redrawn when it changes.
    const keptPlanIds = useMemo(
        () =>
            keepShownPlans(
                selectedPlanIds,
                plansConcurrents.map(({ plan }) => plan.id)
            ),
        [selectedPlanIds, plansConcurrents]
    )
    if (keptPlanIds.length !== selectedPlanIds.length) {
        setSelectedPlanIds(keptPlanIds)
    }

    const [centered, setCentered] = useState<{
        planId: PlanId
        codeCommune: Commune['codeInsee']
    }>()
    // Dropped with its plan, as the selection is, so that neither ticking it
    // again nor showing the map again pans back to it.
    if (centered !== undefined && !keptPlanIds.includes(centered.planId)) {
        setCentered(undefined)
    }
    const [reveal, setReveal] = useState<{ planIds: readonly PlanId[] }>()

    const centerOnPlan = (planId: PlanId) => {
        const codeCommune = plansConcurrents.find(
            ({ plan }) => plan.id === planId
        )?.plan.installationCommune
        if (codeCommune) setCentered({ planId, codeCommune })
    }

    const plansByCommune = useMemo(() => {
        const byCommune = new Map<Commune['codeInsee'], PlanConcurrence[]>()
        plansConcurrents.forEach(({ plan }) => {
            if (plan.installationCommune === null) return
            const plans = byCommune.get(plan.installationCommune) ?? []
            byCommune.set(plan.installationCommune, [...plans, plan])
        })
        return byCommune
    }, [plansConcurrents])

    const getCommuneMarker: NonNullable<
        ProvenanceMapProps['getCommuneMarker']
    > = useCallback(
        (codeCommune) => {
            const plans = plansByCommune.get(codeCommune) ?? []
            const planIds = plans.map(({ id }) => id)
            const selectedPlans = plans.filter(({ id }) =>
                keptPlanIds.includes(id)
            )
            const commune = getCommuneLabel(codeCommune, getCommuneNom)
            const noms = plans.map(getPlanLabel)

            return {
                alt: `${commune} : ${noms.join(', ')}`,
                selected: selectedPlans.length > 0,
                // Hovered: every plan of the pin. Selected: those ticked.
                label: { titles: noms, subtitle: commune },
                selectedLabel: {
                    titles: selectedPlans.map(getPlanLabel),
                    subtitle: commune,
                },
                onClick: () => {
                    const selection = selectPin(keptPlanIds, planIds)
                    setSelectedPlanIds(selection)
                    if (planIds.some((id) => selection.includes(id))) {
                        setReveal({ planIds })
                    }
                },
            }
        },
        [plansByCommune, keptPlanIds, getCommuneNom]
    )

    const selectedSansCommune = plansConcurrents
        .map(({ plan }) => plan)
        .filter(
            ({ id, installationCommune }) =>
                installationCommune === null && keptPlanIds.includes(id)
        )

    const communes = useMemo(
        () =>
            plansConcurrents
                .map(({ plan }) => plan.installationCommune)
                .filter((commune) => commune !== null),
        [plansConcurrents]
    )

    const approvisionnementsRetenus = useMemo(
        () =>
            filteredRows.flatMap((item) =>
                item.approvisionnements.filter(getIsApprovisionnementRetenu)
            ),
        [filteredRows, getIsApprovisionnementRetenu]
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
                        selectedPlanIds={keptPlanIds}
                        onSelectionChange={setSelectedPlanIds}
                        onPlanChecked={centerOnPlan}
                        reveal={reveal}
                    />
                </div>

                <div className="concurrence__map">
                    <ProvenanceMap
                        approvisionnements={approvisionnementsRetenus}
                        communes={communes}
                        getCommuneCenterPosition={getCommuneCenterPosition}
                        getDepartementContour={getDepartementContour}
                        getCountryContour={getCountryContour}
                        getCommuneMarker={getCommuneMarker}
                        centerOn={centered}
                    />
                    <div className="concurrence__map-overlay">
                        {/* Always rendered: a live region added with its text is not announced. */}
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
                        {communes.length > 0 && (
                            <p className="concurrence__map-legend">
                                <img
                                    className="concurrence__map-legend-pin"
                                    src={markerIconUrl}
                                    alt=""
                                />
                                Commune de l&apos;installation
                            </p>
                        )}
                    </div>
                </div>
            </div>
        </div>
    )
}
