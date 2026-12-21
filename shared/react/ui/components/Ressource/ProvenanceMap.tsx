import { useMemo } from 'react'
import {
    latLng,
    latLngBounds,
    Projection,
    type LatLng,
    type LatLngBounds,
    type LatLngTuple,
} from 'leaflet'
import Alert from '@shared/react/ui/components/Alert'
import Map from '@shared/react/ui/components/Map'
import type { ReferentielGeoPort } from '@shared/core/application/ports/referentiel-geo'
import type { Commune } from '@shared/core/domain/value-objects/commune'
import { isCodeDepartement } from '@shared/core/domain/value-objects/departement'
import {
    getProvenanceLabel,
    toProvenance,
    type Provenance,
} from '@shared/core/domain/value-objects/provenance'
import type { Approvisionnement } from '@shared/core/domain/entities/approvisionnement'
import type { MapMarker, MapProps } from '../Map/Map'

export type ProvenanceMapProps = {
    approvisionnements: readonly Pick<
        Approvisionnement,
        'tonnageTotal' | 'provenance'
    >[]
    communes: readonly Commune['codeInsee'][]
    getCommuneCenterPosition: ReferentielGeoPort['getCommuneCenterPosition']
    getDepartementContour: ReferentielGeoPort['getDepartementContour']
    getCountryContour: ReferentielGeoPort['getCountryContour']
    /** All but the position of each commune's pin; plain pins without it. */
    getCommuneMarker?: (
        codeCommune: Commune['codeInsee']
    ) => Omit<MapMarker, 'position'>
    /** Centres on the commune's pin, zoomed out enough to show these
     * provenances, but those over 1,500 km away; again when the provenances
     * drawn change. Without a commune, frames the provenances. While set, the
     * map no longer frames all it draws. */
    zoomOn?: Readonly<{
        codeCommune: Commune['codeInsee'] | null
        provenances: readonly string[]
    }>
    /** Frames the communes' pins alone, centred on their barycentre, no
     * closer than a département. Without a pin, frames the provenances. */
    frameCommunes?: boolean
    /** What lies over the map, such as a legend: see Map. */
    keepPinsClearOf?: MapProps['keepPinsClearOf']
    /** Drawn in pink, above the others: département codes or country libellés. */
    highlightedProvenances?: readonly string[]
    /** Other areas, such as régions, drawn above the provenances but below
     * the pink ones; they do not count in the frame. */
    areas?: MapProps['polygons']
}

function toLatLng({
    latitude,
    longitude,
}: {
    latitude: number
    longitude: number
}): LatLngTuple {
    return [latitude, longitude]
}

/** The heavier a provenance, the darker: from the lightest, for none, to the
 * darkest, for the heaviest shown. */
export const LIGHTEST_FILL_OPACITY = 0.15
export const DARKEST_FILL_OPACITY = 0.6

/** Every provenance, on every map. DSFR's blue-france-sun-113: 15:1 on
 * white (WCAG 1.4.11), 3.9:1 against the pink, so the two tell apart without
 * their hue (WCAG 1.4.1). */
export const PROVENANCE_COLOR = '#000091'

/** Past it, a provenance does not count in the zoom on a commune: Europe. */
const FOCUS_MAX_DISTANCE_M = 1_500_000

/** Communes framed alone: their département around them, at least. */
const COMMUNES_MAX_ZOOM = 9
/** Room around the pins of a frame on the communes, past the farthest: off
 * the map's edges and the legend. */
const COMMUNES_FRAME_MARGIN = 0.3

/** DSFR's pink-tuile-main-556. */
export const HIGHLIGHT_COLOR = '#ce614a'
/** Thicker than Leaflet's 3, another cue than the colour. */
export const HIGHLIGHT_WEIGHT = 5

function span(ring: readonly LatLngTuple[]): number {
    const latitudes = ring.map(([latitude]) => latitude)
    const longitudes = ring.map(([, longitude]) => longitude)

    return Math.max(
        Math.max(...latitudes) - Math.min(...latitudes),
        Math.max(...longitudes) - Math.min(...longitudes)
    )
}

/** Each point, moved out by the margin, and its mirror through their
 * barycentre, in the map's own projection: a frame Leaflet centres on that
 * barycentre. */
function getFrameAroundBarycentre(
    points: readonly LatLngTuple[],
    margin: number
): {
    center: LatLng
    bounds: LatLngBounds
} {
    const mean = (values: number[]) =>
        values.reduce((sum, value) => sum + value, 0) / values.length
    const center = latLng(
        mean(points.map(([latitude]) => latitude)),
        mean(points.map(([, longitude]) => longitude))
    )
    const projection = Projection.SphericalMercator
    const middle = projection.project(center)

    return {
        center,
        bounds: latLngBounds(
            points.flatMap((point) => {
                const outward = projection
                    .project(latLng(point))
                    .subtract(middle)
                    .multiplyBy(1 + margin)
                return [
                    projection.unproject(middle.add(outward)),
                    projection.unproject(middle.subtract(outward)),
                ]
            })
        ),
    }
}

function getFillOpacity(tonnage: number, heaviest: number): number {
    if (heaviest <= 0) return LIGHTEST_FILL_OPACITY

    const share = Math.min(Math.max(tonnage / heaviest, 0), 1)

    return (
        LIGHTEST_FILL_OPACITY +
        share * (DARKEST_FILL_OPACITY - LIGHTEST_FILL_OPACITY)
    )
}

/** Of each provenance, its approvisionnements' tonnages added up. */
function getTonnageByProvenance(
    approvisionnements: ProvenanceMapProps['approvisionnements']
): globalThis.Map<string, number> {
    const tonnages = new globalThis.Map<string, number>()
    approvisionnements.forEach(({ provenance, tonnageTotal }) => {
        const label = getProvenanceLabel(provenance)
        tonnages.set(label, (tonnages.get(label) ?? 0) + tonnageTotal)
    })
    return tonnages
}

/** The tonnage drawn darkest: for a legend's scale. */
export function getHeaviestTonnage(
    approvisionnements: ProvenanceMapProps['approvisionnements']
): number {
    return Math.max(0, ...getTonnageByProvenance(approvisionnements).values())
}

export default function ProvenanceMap({
    approvisionnements,
    communes,
    getCommuneCenterPosition,
    getDepartementContour,
    getCountryContour,
    getCommuneMarker,
    zoomOn,
    highlightedProvenances,
    frameCommunes = false,
    keepPinsClearOf,
    areas,
}: ProvenanceMapProps) {
    // Unknown codes are skipped rather than thrown on.
    const placedCommunes = useMemo(
        () =>
            [...new Set(communes)].flatMap((codeCommune) => {
                const position = getCommuneCenterPosition(codeCommune)

                return position === undefined
                    ? []
                    : [{ codeCommune, position: toLatLng(position) }]
            }),
        [communes, getCommuneCenterPosition]
    )

    // Kept out of `view`: a pin's selection must not reframe the map.
    const markers = useMemo(
        () =>
            placedCommunes.map(({ codeCommune, position }): MapMarker => ({
                ...getCommuneMarker?.(codeCommune),
                position,
            })),
        [placedCommunes, getCommuneMarker]
    )

    const view = useMemo(() => {
        const toRings = (
            contour: { latitude: number; longitude: number }[][]
        ): LatLngTuple[][] =>
            contour.map((ring) =>
                ring.map(({ latitude, longitude }): LatLngTuple => [
                    latitude,
                    longitude,
                ])
            )

        const getContour = (provenance: Provenance): LatLngTuple[][] => {
            const label = getProvenanceLabel(provenance)
            return toRings(
                isCodeDepartement(label)
                    ? getDepartementContour(label)
                    : getCountryContour(label)
            )
        }

        const tonnages = getTonnageByProvenance(approvisionnements)
        const heaviest = Math.max(0, ...tonnages.values())
        const provenances = [...tonnages.keys()].map(toProvenance)

        const polygons = provenances
            .map((provenance) => ({
                label: getProvenanceLabel(provenance),
                latlngs: getContour(provenance),
                options: {
                    color: PROVENANCE_COLOR,
                    fillOpacity: getFillOpacity(
                        tonnages.get(getProvenanceLabel(provenance)) ?? 0,
                        heaviest
                    ),
                },
            }))
            .filter(({ latlngs }) => latlngs.length > 0)

        const positions = placedCommunes.map(({ position }) => position)

        const framed = polygons.flatMap(({ latlngs }) =>
            latlngs.reduce((widest, ring) =>
                span(ring) > span(widest) ? ring : widest
            )
        )

        if (polygons.length === 0 && positions.length === 0) return null

        if (frameCommunes && positions.length > 0) {
            const { center, bounds } = getFrameAroundBarycentre(
                positions,
                COMMUNES_FRAME_MARGIN
            )
            return { polygons, center, bounds, maxZoom: COMMUNES_MAX_ZOOM }
        }

        if (framed.length === 0 && positions.length === 1) {
            return { polygons, center: positions[0], bounds: undefined }
        }

        const bounds = latLngBounds([...framed, ...positions])

        return {
            polygons,
            center: bounds.getCenter(),
            bounds,
        }
    }, [
        approvisionnements,
        placedCommunes,
        getDepartementContour,
        getCountryContour,
        frameCommunes,
    ])

    // Kept out of `view`: a highlight must not reframe the map.
    const drawn = view?.polygons
    const polygons = useMemo(() => {
        const highlighted = new Set(highlightedProvenances)
        const plain: NonNullable<MapProps['polygons']> = []
        const pink: NonNullable<MapProps['polygons']> = []

        drawn?.forEach(({ label, latlngs, options }) => {
            if (highlighted.has(label)) {
                pink.push({
                    latlngs,
                    // Its tonnage's shade stays.
                    options: {
                        ...options,
                        color: HIGHLIGHT_COLOR,
                        weight: HIGHLIGHT_WEIGHT,
                    },
                })
            } else {
                plain.push({ latlngs, options })
            }
        })

        // Pink last, so drawn above the outlines around.
        return [...plain, ...(areas ?? []), ...pink]
    }, [drawn, highlightedProvenances, areas])

    const focusOn = useMemo(() => {
        if (zoomOn === undefined) return undefined

        const wanted = new Set(zoomOn.provenances)
        // Each area's widest ring, as for the frame: not its far islands.
        const rings = (drawn ?? [])
            .filter(({ label }) => wanted.has(label))
            .map(({ latlngs }) =>
                latlngs.reduce((widest, ring) =>
                    span(ring) > span(widest) ? ring : widest
                )
            )
        const position =
            zoomOn.codeCommune === null
                ? undefined
                : getCommuneCenterPosition(zoomOn.codeCommune)

        if (position === undefined) {
            const points = rings.flat()
            return points.length === 0
                ? undefined
                : { center: latLngBounds(points).getCenter(), around: points }
        }

        // Overseas or abroad, an area would zoom the map out to the world:
        // it is left to the text.
        const center = latLng(toLatLng(position))
        const around = rings
            .filter(
                (ring) =>
                    center.distanceTo(latLngBounds(ring).getCenter()) <=
                    FOCUS_MAX_DISTANCE_M
            )
            .flat()
        return { center, around }
    }, [zoomOn, drawn, getCommuneCenterPosition])

    if (view === null) {
        return (
            <Alert severity="info">
                Aucun lieu n&apos;a pu être situé sur une carte.
            </Alert>
        )
    }

    return (
        <div className="ressource__map">
            <Map
                center={view.center}
                bounds={view.bounds}
                maxZoom={view.maxZoom}
                polygons={polygons}
                markers={markers}
                focusOn={focusOn}
                keepPinsClearOf={keepPinsClearOf}
            />
        </div>
    )
}
