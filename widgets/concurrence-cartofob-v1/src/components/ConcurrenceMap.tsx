import '@shared/react/ui/components/PlansMap/PlansMap.css'
import './ConcurrenceMap.css'
import { type ReactNode, useCallback, useMemo, useRef } from 'react'
import MapLegend, {
    type MapLegendScale,
    type MapLegendZone,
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
import type { PlansMapPlan } from '@shared/react/ui/components/PlansMap'
import type {
    DepartementsByRegion,
    ReferentielGeoPort,
} from '@shared/core/application/ports/referentiel-geo'
import type { Commune } from '@shared/core/domain/value-objects/commune'
import type { Region } from '@shared/core/domain/value-objects/region'
import { toProvenance } from '@shared/core/domain/value-objects/provenance'
import type { PlanSelection } from '@shared/react/hooks/usePlanSelection'
import { formatNumber } from '@shared/react/format'
import {
    formatProvenances,
    getCommuneLabel,
    type PlansMapApprovisionnement,
} from '@shared/react/ui/components/PlansMap/labels'

/** An installation of Consommation_Cartofob, located as a plan is. */
export type CartofobMapInstallation = PlansMapPlan<number> & {
    regions: readonly Region['reg'][]
}

export type ConcurrenceMapProps<Id> = {
    plans: readonly PlansMapPlan<Id>[]
    getApprovisionnementsOf: (
        plan: PlansMapPlan<Id>
    ) => readonly PlansMapApprovisionnement[]
    selection: PlanSelection<Id>
    /** None while the Cartofob consumptions are hidden. */
    installationsCartofob: readonly CartofobMapInstallation[]
    cartofobSelection: PlanSelection<number>
    /** Which selection the map last zoomed on. */
    zoomOnCartofob: boolean
    departementsByRegion: readonly DepartementsByRegion[]
    getCommuneNom: ReferentielGeoPort['getCommuneNom']
    getCommuneCenterPosition: ReferentielGeoPort['getCommuneCenterPosition']
    getDepartementContour: ReferentielGeoPort['getDepartementContour']
    getCountryContour: ReferentielGeoPort['getCountryContour']
    onCommuneClick: (codeCommune: Commune['codeInsee']) => void
    notice?: ReactNode
}

/** DSFR's green-archipel-sun-391: 6.4:1 on white, darker than the pink, so
 * the two selections tell apart without their hue (WCAG 1.4.1). */
export const CARTOFOB_HIGHLIGHT_COLOR = '#006a6f'
/** DSFR's grey-200: the régions of the installations not selected. */
export const CARTOFOB_COLOR = '#3a3a3a'

const HATCH_CLASS = 'concurrence-map__hatch'
const HATCH_SELECTED_CLASS = 'concurrence-map__hatch--selected'

const HIGHLIGHT_LEGEND_FILL_OPACITY =
    (LIGHTEST_FILL_OPACITY + DARKEST_FILL_OPACITY) / 2

const toLatLngs = (contour: { latitude: number; longitude: number }[][]) =>
    contour.map((ring) =>
        ring.map(({ latitude, longitude }): [number, number] => [
            latitude,
            longitude,
        ])
    )

/**
 * The plans' installations and those of Cartofob as pins, one per commune;
 * the plans' provenances shaded by tonnage, the Cartofob régions hatched.
 * Each has its own selection: a plan's provenances in pink, an installation's
 * régions in green. Fills its parent's height.
 */
export default function ConcurrenceMap<Id>({
    plans,
    getApprovisionnementsOf,
    selection,
    installationsCartofob,
    cartofobSelection,
    zoomOnCartofob,
    departementsByRegion,
    getCommuneNom,
    getCommuneCenterPosition,
    getDepartementContour,
    getCountryContour,
    onCommuneClick,
    notice,
}: ConcurrenceMapProps<Id>) {
    const overlayRef = useRef<HTMLDivElement>(null)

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
                plans.filter(({ id }) =>
                    selection.highlightedPlanIds.includes(id)
                )
            ).map(({ provenance }) => provenance),
        [plans, selection.highlightedPlanIds, getProvenancesOf]
    )

    const shownProvenances = useMemo(
        () => formatProvenances(getProvenancesOf(plans), departementsByRegion),
        [plans, getProvenancesOf, departementsByRegion]
    )

    const regionByReg = useMemo(
        () =>
            new Map(
                departementsByRegion.map((entry) => [entry.region.reg, entry])
            ),
        [departementsByRegion]
    )

    const regionLabels = useCallback(
        (regs: readonly string[]) =>
            regs
                .map((reg) => regionByReg.get(reg)?.region.libelle ?? reg)
                .toSorted((a, b) => a.localeCompare(b, 'fr'))
                .join(', '),
        [regionByReg]
    )

    const selectionStatus = useMemo(() => {
        const texts: string[] = []
        let shown = false

        const selected = plans.filter(({ id }) =>
            selection.selectedPlanIds.includes(id)
        )
        const [first] = selected
        if (first !== undefined) {
            const whose =
                selected.length === 1 || first.communeDeSituation === null
                    ? `du plan ${first.label}`
                    : `des ${selected.length} plans de ${getCommuneLabel(first.communeDeSituation, getCommuneNom)}`
            const provenances = formatProvenances(
                getProvenancesOf(selected),
                departementsByRegion
            )
            if (provenances === '') {
                texts.push(
                    selected.length === 1
                        ? 'Aucun approvisionnement n’a été défini pour ce plan.'
                        : 'Aucun approvisionnement n’a été défini pour ces plans.'
                )
                shown = true
            } else {
                texts.push(`Provenance(s) ${whose} : ${provenances}.`)
                shown ||= getProvenancesOf(selected).every(
                    ({ provenance }) => provenance === ''
                )
            }
        }

        const installations = installationsCartofob.filter(({ id }) =>
            cartofobSelection.selectedPlanIds.includes(id)
        )
        if (installations.length > 0) {
            const whose = installations.map(({ label }) => label).join(', ')
            const regions = regionLabels([
                ...new Set(installations.flatMap(({ regions }) => regions)),
            ])
            if (regions === '') {
                texts.push(`Aucune région de provenance connue pour ${whose}.`)
                shown = true
            } else {
                texts.push(`Région(s) de provenance de ${whose} : ${regions}.`)
            }
        }

        return { text: texts.join(' '), shown }
    }, [
        plans,
        selection.selectedPlanIds,
        installationsCartofob,
        cartofobSelection.selectedPlanIds,
        getProvenancesOf,
        departementsByRegion,
        getCommuneNom,
        regionLabels,
    ])

    const zoomOn = useMemo(() => {
        if (zoomOnCartofob) {
            const [first] = installationsCartofob.filter(({ id }) =>
                cartofobSelection.zoomOn?.planIds.includes(id)
            )
            return first === undefined
                ? undefined
                : { codeCommune: first.communeDeSituation, provenances: [] }
        }

        const zoomed = plans.filter(({ id }) =>
            selection.zoomOn?.planIds.includes(id)
        )
        const [first] = zoomed
        if (first === undefined) return undefined

        return {
            codeCommune: first.communeDeSituation,
            provenances: getProvenancesOf(zoomed).map(
                ({ provenance }) => provenance
            ),
        }
    }, [
        zoomOnCartofob,
        installationsCartofob,
        cartofobSelection.zoomOn,
        selection.zoomOn,
        plans,
        getProvenancesOf,
    ])

    const communes = useMemo(
        () =>
            [...plans, ...installationsCartofob]
                .map(({ communeDeSituation }) => communeDeSituation)
                .filter((commune) => commune !== null),
        [plans, installationsCartofob]
    )

    // A région is its départements, each hatched: the map holds no région
    // contour. Those of the selection over the others.
    const areas = useMemo(() => {
        const highlighted = new Set(
            installationsCartofob
                .filter(({ id }) =>
                    cartofobSelection.highlightedPlanIds.includes(id)
                )
                .flatMap(({ regions }) => regions)
        )
        const regions = [
            ...new Set(installationsCartofob.flatMap(({ regions }) => regions)),
        ]
        const draw = (reg: string, isHighlighted: boolean) =>
            (regionByReg.get(reg)?.departements ?? []).flatMap(({ dep }) => {
                const latlngs = toLatLngs(getDepartementContour(dep))
                return latlngs.length === 0
                    ? []
                    : [
                          {
                              latlngs,
                              options: isHighlighted
                                  ? {
                                        color: CARTOFOB_HIGHLIGHT_COLOR,
                                        weight: 2,
                                        fillOpacity: 1,
                                        className: HATCH_SELECTED_CLASS,
                                    }
                                  : {
                                        color: CARTOFOB_COLOR,
                                        weight: 1,
                                        fillOpacity: 1,
                                        className: HATCH_CLASS,
                                    },
                          },
                      ]
            })

        return [
            ...regions
                .filter((reg) => !highlighted.has(reg))
                .flatMap((reg) => draw(reg, false)),
            ...[...highlighted].flatMap((reg) => draw(reg, true)),
        ]
    }, [
        installationsCartofob,
        cartofobSelection.highlightedPlanIds,
        regionByReg,
        getDepartementContour,
    ])

    const getCommuneMarker: NonNullable<
        ProvenanceMapProps['getCommuneMarker']
    > = useCallback(
        (codeCommune) => {
            const ofCommune = <T extends PlansMapPlan<unknown>>(
                items: readonly T[]
            ) =>
                items.filter(
                    ({ communeDeSituation }) =>
                        communeDeSituation === codeCommune
                )
            const plansOfCommune = ofCommune(plans)
            const cartofobOfCommune = ofCommune(installationsCartofob)
            const names = [
                ...new Set(
                    [...plansOfCommune, ...cartofobOfCommune].flatMap(
                        ({ pinName }) => (pinName === null ? [] : [pinName])
                    )
                ),
            ]
            const isPlanHighlighted = plansOfCommune.some(({ id }) =>
                selection.highlightedPlanIds.includes(id)
            )
            const isCartofobHighlighted = cartofobOfCommune.some(({ id }) =>
                cartofobSelection.highlightedPlanIds.includes(id)
            )
            const isHovered =
                plansOfCommune.some(({ id }) =>
                    selection.hoveredPlanIds.includes(id)
                ) ||
                cartofobOfCommune.some(({ id }) =>
                    cartofobSelection.hoveredPlanIds.includes(id)
                )
            const commune = getCommuneLabel(codeCommune, getCommuneNom)

            return {
                alt:
                    names.length === 0
                        ? commune
                        : `${commune} : ${names.join(', ')}`,
                pressed:
                    codeCommune === selection.pressedCommune ||
                    codeCommune === cartofobSelection.pressedCommune,
                enlarged: isHovered,
                color: isPlanHighlighted
                    ? HIGHLIGHT_COLOR
                    : isCartofobHighlighted
                      ? CARTOFOB_HIGHLIGHT_COLOR
                      : undefined,
                label: { titles: names, subtitle: commune },
                onClick: () => onCommuneClick(codeCommune),
                // Each selection only for its own pins: hovering a commune
                // it has nothing at would clear its highlight.
                onHighlightChange: (hovered) => {
                    if (plansOfCommune.length > 0)
                        selection.hoverCommune(codeCommune, hovered)
                    if (cartofobOfCommune.length > 0)
                        cartofobSelection.hoverCommune(codeCommune, hovered)
                },
            }
        },
        [
            plans,
            installationsCartofob,
            selection,
            cartofobSelection,
            getCommuneNom,
            onCommuneClick,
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

    const zones: MapLegendZone[] = [
        ...(approvisionnements.length > 0
            ? [
                  {
                      label: 'Provenance(s) du plan sélectionné ou survolé',
                      color: HIGHLIGHT_COLOR,
                      fillOpacity: HIGHLIGHT_LEGEND_FILL_OPACITY,
                      weight: HIGHLIGHT_WEIGHT,
                  },
              ]
            : []),
        ...(areas.length > 0
            ? [
                  {
                      label: 'Région(s) de provenance Cartofob',
                      color: CARTOFOB_COLOR,
                      fillOpacity: 0,
                      weight: 1,
                      hatched: true,
                  },
                  {
                      label: 'Région(s) de l’installation Cartofob sélectionnée ou survolée',
                      color: CARTOFOB_HIGHLIGHT_COLOR,
                      fillOpacity: 0,
                      weight: 2,
                      hatched: true,
                  },
              ]
            : []),
    ]

    return (
        <div className="shared-plans-map">
            {/* The hatches the régions are filled with, by their class. */}
            <svg className="concurrence-map__patterns" aria-hidden="true">
                <defs>
                    <pattern
                        id="concurrence-map-hatch"
                        width="8"
                        height="8"
                        patternUnits="userSpaceOnUse"
                        patternTransform="rotate(45)"
                    >
                        <line
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="8"
                            stroke={CARTOFOB_COLOR}
                            strokeWidth="1.5"
                            strokeOpacity="0.6"
                        />
                    </pattern>
                    <pattern
                        id="concurrence-map-hatch-selected"
                        width="8"
                        height="8"
                        patternUnits="userSpaceOnUse"
                        patternTransform="rotate(45)"
                    >
                        <line
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="8"
                            stroke={CARTOFOB_HIGHLIGHT_COLOR}
                            strokeWidth="3"
                        />
                    </pattern>
                </defs>
            </svg>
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
            {installationsCartofob.length > 0 && (
                <p className="fr-sr-only">
                    Région(s) de provenance des installations Cartofob affichées
                    :{' '}
                    {regionLabels([
                        ...new Set(
                            installationsCartofob.flatMap(
                                ({ regions }) => regions
                            )
                        ),
                    ]) || 'aucune'}
                    .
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
                    areas={areas}
                />
                <div className="shared-plans-map__overlay" ref={overlayRef}>
                    {notice}
                    {(communes.length > 0 || approvisionnements.length > 0) && (
                        <MapLegend
                            pinLabel={
                                installationsCartofob.length > 0
                                    ? 'Commune de l’installation : plan ou installation Cartofob'
                                    : "Commune de l'installation"
                            }
                            scale={
                                approvisionnements.length > 0
                                    ? scale
                                    : undefined
                            }
                            zones={zones}
                        />
                    )}
                </div>
            </div>
        </div>
    )
}
