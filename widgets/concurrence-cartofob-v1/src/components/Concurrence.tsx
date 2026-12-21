import '@gouvfr/dsfr/dist/component/alert/alert.main.min.css'
import '@gouvfr/dsfr/dist/utility/icons/icons-media/icons-media.main.min.css'
import './Concurrence.css'
import type {
    PlansMapApprovisionnement,
    PlansMapPlan,
} from '@shared/react/ui/components/PlansMap'
import Alert from '@shared/react/ui/components/Alert'
import Tabs from '@shared/react/ui/components/Tabs'
import Toggle from '@shared/react/ui/components/Toggle'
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
import CartofobTable from './CartofobTable'
import ConcurrenceMap, { type CartofobMapInstallation } from './ConcurrenceMap'
import {
    buildInstallationsCartofob,
    getTypeDeDonneeLabel,
    getTypesDeDonnee,
    TYPE_CONSOMMATION_REELLE,
    type ConsommationCartofob,
} from '../cartofob/consommations'
import { getPlanLabel, INSTALLATION_SANS_NOM } from '../plan-label'
import type { PlanDApprovisionnement } from '@shared/core/domain/entities/plan-d-approvisionnement'
import { PLAN_STATUT_PROJECT } from '@shared/core/domain/value-objects/plan-statut'

type Props = {
    approvisionnementsByPlanAndRessource: readonly ConcurrenceRow[]
    departementsByRegion: readonly DepartementsByRegion[]
    fournisseurs: readonly Entreprise[]
    consommationsCartofob: readonly ConsommationCartofob[]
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

const INITIAL_TYPES = [String(TYPE_CONSOMMATION_REELLE)]

const TAB_PLANS = 'plans'
const TAB_CARTOFOB = 'cartofob'

export default function Concurrence({
    approvisionnementsByPlanAndRessource,
    departementsByRegion,
    fournisseurs: entreprises,
    consommationsCartofob,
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
    const [typesDeDonnee, setTypesDeDonnee] = useState<string[]>(INITIAL_TYPES)
    const [showCartofob, setShowCartofob] = useState(false)
    const [tab, setTab] = useState(TAB_PLANS)
    const [isMapExpanded, setIsMapExpanded] = useState(false)
    // The map zooms on the selection last made: a plan's or an installation's.
    const [zoomOnCartofob, setZoomOnCartofob] = useState(false)

    const resetFilters = () => {
        setRessource([])
        setProvenances([])
        setFournisseurs([])
        setPlanStatut(INITIAL_PLAN_STATUT)
        setTypesDeDonnee(INITIAL_TYPES)
    }

    const ressourceOptions = getOptions(
        [
            ...approvisionnementsByPlanAndRessource.map(
                (item) => item.ressource
            ),
            ...(showCartofob
                ? consommationsCartofob.map((item) => item.ressource.title)
                : []),
        ],
        (title) => title
    )
    const typeDeDonneeOptions: MultiSelectOption<string>[] = useMemo(
        () =>
            getTypesDeDonnee(consommationsCartofob).map((typeDonnee) => ({
                value: String(typeDonnee),
                label: getTypeDeDonneeLabel(typeDonnee),
            })),
        [consommationsCartofob]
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

    const installationsCartofob = useMemo(
        () =>
            showCartofob
                ? buildInstallationsCartofob(
                      consommationsCartofob,
                      {
                          types: typesDeDonnee.map(Number),
                          ressources: ressource,
                          provenances,
                      },
                      departementsByRegion
                  )
                : [],
        [
            showCartofob,
            consommationsCartofob,
            typesDeDonnee,
            ressource,
            provenances,
            departementsByRegion,
        ]
    )

    const mapInstallationsCartofob = useMemo(
        () =>
            installationsCartofob.map(
                ({ installation, regions }): CartofobMapInstallation => ({
                    id: installation.id,
                    communeDeSituation: installation.commune,
                    label: installation.nom || INSTALLATION_SANS_NOM,
                    pinName: installation.nom || INSTALLATION_SANS_NOM,
                    regions,
                })
            ),
        [installationsCartofob]
    )

    // One plan checked in the table, or every plan of a pin clicked on the map.
    const selection = usePlanSelection(mapPlans)
    // Its own: a plan and an installation can be compared on the map.
    const cartofobSelection = usePlanSelection(mapInstallationsCartofob)
    const [reveal, setReveal] = useState<{ planIds: readonly PlanId[] }>()

    const { selectCommune, selectPlan } = selection
    const {
        selectCommune: selectCartofobCommune,
        selectPlan: selectInstallation,
    } = cartofobSelection
    const pickCommune = useCallback(
        (codeCommune: Commune['codeInsee']) => {
            const hasPlans = mapPlans.some(
                ({ communeDeSituation }) => communeDeSituation === codeCommune
            )
            const hasInstallations = mapInstallationsCartofob.some(
                ({ communeDeSituation }) => communeDeSituation === codeCommune
            )
            if (hasInstallations) selectCartofobCommune(codeCommune)
            setZoomOnCartofob(!hasPlans)
            if (!hasPlans || !selectCommune(codeCommune)) return
            setReveal({
                planIds: mapPlans
                    .filter(
                        ({ communeDeSituation }) =>
                            communeDeSituation === codeCommune
                    )
                    .map(({ id }) => id),
            })
        },
        [
            selectCommune,
            selectCartofobCommune,
            mapPlans,
            mapInstallationsCartofob,
        ]
    )

    const pickPlan = useCallback(
        (planId: PlanId | undefined) => {
            setZoomOnCartofob(false)
            selectPlan(planId)
        },
        [selectPlan]
    )

    const pickInstallation = useCallback(
        (installationId: number | undefined) => {
            // Released, the map goes back to the plan selected, if any.
            setZoomOnCartofob(installationId !== undefined)
            selectInstallation(installationId)
        },
        [selectInstallation]
    )

    const toggleCartofob = (checked: boolean) => {
        setShowCartofob(checked)
        if (!checked) {
            setTab(TAB_PLANS)
            setZoomOnCartofob(false)
            // A ressource only Cartofob has would filter the plans unseen.
            const ressourcesDesPlans = new Set(
                approvisionnementsByPlanAndRessource.map(
                    (item) => item.ressource
                )
            )
            setRessource(
                ressource.filter((title) => ressourcesDesPlans.has(title))
            )
        }
    }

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

    const plansTable = (
        <div className="concurrence__tab-content">
            <div className="concurrence__filters concurrence__filters--tab">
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
                        label="Fournisseur"
                        options={fournisseurOptions}
                        selectedValues={fournisseurs}
                        onSelectionChange={setFournisseurs}
                        searchable
                    />
                </div>
            </div>
            <div className="concurrence__table">
                <ConcurrenceTable
                    plansConcurrents={plansConcurrents}
                    selectedPlanId={selection.selectedPlanId}
                    highlightedPlanIds={selection.highlightedPlanIds}
                    onSelect={pickPlan}
                    onPlanHover={selection.hoverPlan}
                    reveal={reveal}
                />
            </div>
        </div>
    )

    const cartofobTable = (
        <div className="concurrence__tab-content">
            <div className="concurrence__filters concurrence__filters--tab">
                <div className="concurrence__filter">
                    <MultiSelect
                        label="Type de donnée"
                        options={typeDeDonneeOptions}
                        selectedValues={typesDeDonnee}
                        onSelectionChange={setTypesDeDonnee}
                    />
                </div>
            </div>
            {typesDeDonnee.length > 1 && (
                <div className="concurrence__tab-notice">
                    <Alert severity="info" size="sm">
                        Plusieurs types de donnée sont choisis : pour chaque
                        installation, seule l&apos;année la plus récente est
                        affichée, tous types confondus.
                    </Alert>
                </div>
            )}
            <div className="concurrence__table">
                <CartofobTable
                    installations={installationsCartofob}
                    selectedId={cartofobSelection.selectedPlanId}
                    highlightedIds={cartofobSelection.highlightedPlanIds}
                    onSelect={pickInstallation}
                    onHover={cartofobSelection.hoverPlan}
                />
            </div>
        </div>
    )

    return (
        <div className="concurrence">
            <h1 className="fr-h6 concurrence__title">
                Concurrence et conflits d&apos;usages potentiels entre projets
            </h1>
            <div className="concurrence__filters">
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
                <button
                    type="button"
                    className="fr-btn fr-btn--secondary fr-btn--icon-left fr-icon-refresh-line"
                    onClick={resetFilters}
                >
                    Tout réinitialiser
                </button>
            </div>

            <section
                aria-label="Carte"
                className={
                    isMapExpanded
                        ? 'concurrence__map concurrence__map--expanded'
                        : 'concurrence__map'
                }
            >
                <div className="concurrence__map-toolbar">
                    <Toggle
                        label="Afficher les consommations Cartofob"
                        checked={showCartofob}
                        onChange={toggleCartofob}
                    />
                    <button
                        type="button"
                        className="fr-btn fr-btn--secondary fr-btn--sm fr-btn--icon-left fr-icon-fullscreen-line"
                        onClick={() => setIsMapExpanded(!isMapExpanded)}
                    >
                        {isMapExpanded
                            ? 'Réduire la carte'
                            : 'Agrandir la carte'}
                    </button>
                </div>
                <div className="concurrence__map-canvas">
                    <ConcurrenceMap
                        plans={mapPlans}
                        getApprovisionnementsOf={getApprovisionnementsOf}
                        selection={selection}
                        installationsCartofob={mapInstallationsCartofob}
                        cartofobSelection={cartofobSelection}
                        zoomOnCartofob={zoomOnCartofob}
                        departementsByRegion={departementsByRegion}
                        getCommuneNom={getCommuneNom}
                        getCommuneCenterPosition={getCommuneCenterPosition}
                        getDepartementContour={getDepartementContour}
                        getCountryContour={getCountryContour}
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
            </section>

            <div className="concurrence__tables">
                <Tabs
                    label="Tableaux"
                    currentId={tab}
                    onSelect={setTab}
                    items={[
                        {
                            id: TAB_PLANS,
                            label: `Plans d'approvisionnement (${plansConcurrents.length})`,
                            content: plansTable,
                        },
                        ...(showCartofob
                            ? [
                                  {
                                      id: TAB_CARTOFOB,
                                      label: `Consommations Cartofob (${installationsCartofob.length})`,
                                      content: cartofobTable,
                                  },
                              ]
                            : []),
                    ]}
                />
            </div>
        </div>
    )
}
