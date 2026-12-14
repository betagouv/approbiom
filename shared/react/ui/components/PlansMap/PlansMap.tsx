import './PlansMap.css'
import { type ReactNode, useCallback, useMemo, useRef } from 'react'
import MapLegend, {
    type MapLegendScale,
} from '@shared/react/ui/components/MapLegend'
import ProvenanceMap, {
    DARKEST_FILL_OPACITY,
    getHeaviestTonnage,
    HIGHLIGHT_COLOR,
    HIGHLIGHT_WEIGHT,
    LIGHTEST_FILL_OPACITY,
    PROVENANCE_COLOR,
    type ProvenanceMapProps,
} from '@shared/react/ui/components/Ressource/ProvenanceMap'
import type {
    DepartementsByRegion,
    ReferentielGeoPort,
} from '@shared/core/application/ports/referentiel-geo'
import type { Commune } from '@shared/core/domain/value-objects/commune'
import { toProvenance } from '@shared/core/domain/value-objects/provenance'
import type {
    PlanSelection,
    LocatedPlan,
} from '@shared/react/hooks/usePlanSelection'
import { formatNumber } from '@shared/react/format'
import {
    formatProvenances,
    getCommuneLabel,
    type PlansMapApprovisionnement,
} from './labels'

export type PlansMapPlan<Id> = LocatedPlan<Id> & {
    /** In what is said of the selection: « du plan … ». */
    label: string
    /** On its pin, among the others of its commune: its installation, say. */
    pinName: string | null
}

export type { PlansMapApprovisionnement }

export type PlansMapProps<Id> = {
    plans: readonly PlansMapPlan<Id>[]
    /** Those drawn for the plan: memoized, the map redraws when it changes. */
    getApprovisionnementsOf: (
        plan: PlansMapPlan<Id>
    ) => readonly PlansMapApprovisionnement[]
    departementsByRegion: readonly DepartementsByRegion[]
    getCommuneNom: ReferentielGeoPort['getCommuneNom']
    getCommuneCenterPosition: ReferentielGeoPort['getCommuneCenterPosition']
    getDepartementContour: ReferentielGeoPort['getDepartementContour']
    getCountryContour: ReferentielGeoPort['getCountryContour']
    selection: PlanSelection<Id>
    /** A pin clicked: picks its commune, through `selection` or more. */
    onCommuneClick: (codeCommune: Commune['codeInsee']) => void
    /** Above the legend, such as an alert. */
    notice?: ReactNode
}

const HIGHLIGHT_LEGEND_FILL_OPACITY =
    (LIGHTEST_FILL_OPACITY + DARKEST_FILL_OPACITY) / 2

/**
 * The plans' installations as pins, their provenances as areas shaded by
 * tonnage; those of the selection, or of what is hovered, in pink. Fills its
 * parent's height.
 */
export default function PlansMap<Id>({
    plans,
    getApprovisionnementsOf,
    departementsByRegion,
    getCommuneNom,
    getCommuneCenterPosition,
    getDepartementContour,
    getCountryContour,
    selection,
    onCommuneClick,
    notice,
}: PlansMapProps<Id>) {
    const overlayRef = useRef<HTMLDivElement>(null)
    const {
        selectedPlanIds,
        selectedCommune,
        hoveredPlanIds,
        highlightedPlanIds,
        zoomOn: zoomOnPlans,
        hoverCommune,
    } = selection

    const getProvenancesOf = useCallback(
        (shown: readonly PlansMapPlan<Id>[]) =>
            shown.flatMap(getApprovisionnementsOf),
        [getApprovisionnementsOf]
    )

    const approvisionnements = useMemo(
        () =>
            getProvenancesOf(plans).map(({ provenance, tonnageTotal }) => ({
                provenance: toProvenance(provenance),
                tonnageTotal,
            })),
        [plans, getProvenancesOf]
    )

    const highlightedProvenances = useMemo(
        () =>
            getProvenancesOf(
                plans.filter(({ id }) => highlightedPlanIds.includes(id))
            ).map(({ provenance }) => provenance),
        [plans, highlightedPlanIds, getProvenancesOf]
    )

    // RGAA 1.1 and 3.1: what the areas show, their shade's tonnage too, in
    // text.
    const shownProvenances = useMemo(
        () => formatProvenances(getProvenancesOf(plans), departementsByRegion),
        [plans, getProvenancesOf, departementsByRegion]
    )

    // Follows the selection only, not the hover, so as not to chatter.
    // `shown`: on screen too, for the map cannot show an absence.
    const selectionStatus = useMemo(() => {
        const selected = plans.filter(({ id }) => selectedPlanIds.includes(id))
        const [first] = selected
        if (first === undefined) return { text: '', shown: false }

        const whose =
            selected.length === 1 || first.communeDeSituation === null
                ? `du plan ${first.label}`
                : `des ${selected.length} plans de ${getCommuneLabel(first.communeDeSituation, getCommuneNom)}`
        const approvisionnements = getProvenancesOf(selected)
        const provenances = formatProvenances(
            approvisionnements,
            departementsByRegion
        )

        if (provenances !== '')
            return {
                text: `Provenance(s) ${whose} : ${provenances}.`,
                // Shown when none can be drawn.
                shown: approvisionnements.every(
                    ({ provenance }) => provenance === ''
                ),
            }

        return {
            text:
                selected.length === 1
                    ? 'Aucun approvisionnement n’a été défini pour ce plan.'
                    : 'Aucun approvisionnement n’a été défini pour ces plans.',
            shown: true,
        }
    }, [
        plans,
        selectedPlanIds,
        getProvenancesOf,
        departementsByRegion,
        getCommuneNom,
    ])

    // A plan checked, or those of a pin picked: all on one pin.
    const zoomOn = useMemo(() => {
        const zoomed = plans.filter(({ id }) =>
            zoomOnPlans?.planIds.includes(id)
        )
        const [first] = zoomed
        if (first === undefined) return undefined

        return {
            codeCommune: first.communeDeSituation,
            provenances: getProvenancesOf(zoomed).map(
                ({ provenance }) => provenance
            ),
        }
    }, [zoomOnPlans, plans, getProvenancesOf])

    const communes = useMemo(
        () =>
            plans
                .map(({ communeDeSituation }) => communeDeSituation)
                .filter((commune) => commune !== null),
        [plans]
    )

    // Several plans, or installations, may share a commune: one pin for all.
    const getCommuneMarker: NonNullable<
        ProvenanceMapProps['getCommuneMarker']
    > = useCallback(
        (codeCommune) => {
            const plansOfCommune = plans.filter(
                ({ communeDeSituation }) => communeDeSituation === codeCommune
            )
            const names = [
                ...new Set(
                    plansOfCommune.flatMap(({ pinName }) =>
                        pinName === null ? [] : [pinName]
                    )
                ),
            ]
            const isHighlighted = plansOfCommune.some(({ id }) =>
                highlightedPlanIds.includes(id)
            )
            const isHovered = plansOfCommune.some(({ id }) =>
                hoveredPlanIds.includes(id)
            )
            const commune = getCommuneLabel(codeCommune, getCommuneNom)

            return {
                alt:
                    names.length === 0
                        ? commune
                        : `${commune} : ${names.join(', ')}`,
                // Enlarged only while hovered or focused, here or in the
                // table: a selection shows in pink. Pressed only once picked
                // itself: through a row, pressing it would pick the commune,
                // not release it.
                pressed: codeCommune === selectedCommune,
                enlarged: isHovered,
                color: isHighlighted ? HIGHLIGHT_COLOR : undefined,
                label: { titles: names, subtitle: commune },
                onClick: () => onCommuneClick(codeCommune),
                onHighlightChange: (hovered) =>
                    hoverCommune(codeCommune, hovered),
            }
        },
        [
            plans,
            selectedCommune,
            hoveredPlanIds,
            highlightedPlanIds,
            getCommuneNom,
            onCommuneClick,
            hoverCommune,
        ]
    )

    const scale: MapLegendScale = useMemo(
        () => ({
            label: 'Provenance(s), selon le tonnage',
            color: PROVENANCE_COLOR,
            fillOpacities: [LIGHTEST_FILL_OPACITY, DARKEST_FILL_OPACITY],
            ends: [
                '0 t',
                `${formatNumber(getHeaviestTonnage(approvisionnements))} t`,
            ],
        }),
        [approvisionnements]
    )

    return (
        <div className="shared-plans-map">
            {/* For screen readers, the provenances the map and its legend
                show; on screen too when there is none to draw. Always
                rendered: a live region added with its text is not announced. */}
            <p
                role="status"
                className={
                    selectionStatus.shown
                        ? 'shared-plans-map__status'
                        : 'fr-sr-only'
                }
            >
                {selectionStatus.text}
            </p>
            {shownProvenances !== '' && (
                <p className="fr-sr-only">
                    Provenance(s) des plans affichés : {shownProvenances}.
                </p>
            )}
            <div className="shared-plans-map__canvas">
                <ProvenanceMap
                    approvisionnements={approvisionnements}
                    communes={communes}
                    getCommuneCenterPosition={getCommuneCenterPosition}
                    getDepartementContour={getDepartementContour}
                    getCountryContour={getCountryContour}
                    getCommuneMarker={getCommuneMarker}
                    highlightedProvenances={highlightedProvenances}
                    zoomOn={zoomOn}
                    frameCommunes
                    keepPinsClearOf={overlayRef}
                />
                <div className="shared-plans-map__overlay" ref={overlayRef}>
                    {notice}
                    {(communes.length > 0 || approvisionnements.length > 0) && (
                        <MapLegend
                            pinLabel="Commune de l'installation"
                            scale={
                                approvisionnements.length > 0
                                    ? scale
                                    : undefined
                            }
                            zones={
                                approvisionnements.length > 0
                                    ? [
                                          {
                                              label: 'Provenance(s) du plan sélectionné ou survolé',
                                              color: HIGHLIGHT_COLOR,
                                              fillOpacity:
                                                  HIGHLIGHT_LEGEND_FILL_OPACITY,
                                              weight: HIGHLIGHT_WEIGHT,
                                          },
                                      ]
                                    : []
                            }
                        />
                    )}
                </div>
            </div>
        </div>
    )
}
