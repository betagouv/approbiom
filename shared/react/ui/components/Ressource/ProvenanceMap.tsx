import { useMemo } from 'react'
import { latLngBounds, type LatLngTuple } from 'leaflet'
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
    /** Pans to the commune, keeping the zoom, each time a new object comes. */
    centerOn?: Readonly<{ codeCommune: Commune['codeInsee'] }>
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

const MINIMUM_FILL_OPACITY = 0.15
const MAXIMUM_FILL_OPACITY = 0.6

function span(ring: readonly LatLngTuple[]): number {
    const latitudes = ring.map(([latitude]) => latitude)
    const longitudes = ring.map(([, longitude]) => longitude)

    return Math.max(
        Math.max(...latitudes) - Math.min(...latitudes),
        Math.max(...longitudes) - Math.min(...longitudes)
    )
}

function getFillOpacity(tonnage: number, heaviest: number): number {
    if (heaviest <= 0) return MINIMUM_FILL_OPACITY

    const share = Math.min(Math.max(tonnage / heaviest, 0), 1)

    return (
        MINIMUM_FILL_OPACITY +
        share * (MAXIMUM_FILL_OPACITY - MINIMUM_FILL_OPACITY)
    )
}

export default function ProvenanceMap({
    approvisionnements,
    communes,
    getCommuneCenterPosition,
    getDepartementContour,
    getCountryContour,
    getCommuneMarker,
    centerOn,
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

    const panTo = useMemo(() => {
        if (centerOn === undefined) return undefined

        const position = getCommuneCenterPosition(centerOn.codeCommune)
        return position === undefined ? undefined : toLatLng(position)
    }, [centerOn, getCommuneCenterPosition])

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

        const getTonnageTotal = (provenance: Provenance): number =>
            approvisionnements
                .filter(
                    ({ provenance: named }) =>
                        getProvenanceLabel(named) ===
                        getProvenanceLabel(provenance)
                )
                .reduce((total, { tonnageTotal }) => total + tonnageTotal, 0)

        const provenances = [
            ...new Set(
                approvisionnements.map(({ provenance }) =>
                    getProvenanceLabel(provenance)
                )
            ),
        ].map(toProvenance)

        const heaviest = Math.max(0, ...provenances.map(getTonnageTotal))

        const polygons = provenances
            .map((provenance) => ({
                latlngs: getContour(provenance),
                options: {
                    fillOpacity: getFillOpacity(
                        getTonnageTotal(provenance),
                        heaviest
                    ),
                },
            }))
            .filter(({ latlngs }) => latlngs.length > 0) satisfies NonNullable<
            MapProps['polygons']
        >

        const positions = placedCommunes.map(({ position }) => position)

        const framed = polygons.flatMap(({ latlngs }) =>
            latlngs.reduce((widest, ring) =>
                span(ring) > span(widest) ? ring : widest
            )
        )

        if (polygons.length === 0 && positions.length === 0) return null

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
    ])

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
                polygons={view.polygons}
                markers={markers}
                panTo={panTo}
            />
        </div>
    )
}
