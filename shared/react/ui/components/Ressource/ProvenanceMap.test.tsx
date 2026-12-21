import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import L from 'leaflet'
import type { ReferentielGeoPort } from '@shared/core/application/ports/referentiel-geo'
import { toProvenance } from '@shared/core/domain/value-objects/provenance'
import ProvenanceMap, {
    getHeaviestTonnage,
    type ProvenanceMapProps,
} from './ProvenanceMap'

afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
})

/** A square around Bordeaux, standing in for whatever the référentiel holds. */
const contour = [
    [
        { latitude: 44.8, longitude: -0.6 },
        { latitude: 44.8, longitude: -0.5 },
        { latitude: 44.9, longitude: -0.5 },
        { latitude: 44.9, longitude: -0.6 },
    ],
]

function contours() {
    return {
        getCommuneCenterPosition: vi
            .fn<ReferentielGeoPort['getCommuneCenterPosition']>()
            .mockReturnValue({ latitude: 44.84, longitude: -0.58 }),
        getDepartementContour: vi
            .fn<ReferentielGeoPort['getDepartementContour']>()
            .mockReturnValue(contour),
        getCountryContour: vi
            .fn<ReferentielGeoPort['getCountryContour']>()
            .mockReturnValue(contour),
    }
}

/** Overlay pane only: the attribution control draws SVG paths of its own. */
function polygons(container: HTMLElement): NodeListOf<SVGPathElement> {
    return container.querySelectorAll('.leaflet-overlay-pane path')
}

function markers(container: HTMLElement): NodeListOf<HTMLImageElement> {
    return container.querySelectorAll('.leaflet-marker-pane img')
}

const NOTHING_DRAWN = /Aucun lieu n'a pu être situé/

/** Rows with equal tonnage, for tests not about shading. */
function drawnFrom(
    ...places: string[]
): ProvenanceMapProps['approvisionnements'] {
    return places.map((place) => ({
        provenance: toProvenance(place),
        tonnageTotal: 1000,
    }))
}

describe('ProvenanceMap', () => {
    it('draws one outline per département of provenance', () => {
        const {
            getCommuneCenterPosition,
            getDepartementContour,
            getCountryContour,
        } = contours()

        const { container } = render(
            <ProvenanceMap
                approvisionnements={drawnFrom('33', '64')}
                communes={[]}
                getCommuneCenterPosition={getCommuneCenterPosition}
                getDepartementContour={getDepartementContour}
                getCountryContour={getCountryContour}
            />
        )

        expect(getDepartementContour.mock.calls.map(([code]) => code)).toEqual([
            '33',
            '64',
        ])
        expect(getCountryContour).not.toHaveBeenCalled()
        expect(polygons(container)).toHaveLength(2)
    })

    it('draws a foreign provenance by the name it is written under', () => {
        const {
            getCommuneCenterPosition,
            getDepartementContour,
            getCountryContour,
        } = contours()

        const { container } = render(
            <ProvenanceMap
                approvisionnements={drawnFrom('Espagne')}
                communes={[]}
                getCommuneCenterPosition={getCommuneCenterPosition}
                getDepartementContour={getDepartementContour}
                getCountryContour={getCountryContour}
            />
        )

        expect(getCountryContour).toHaveBeenCalledWith('Espagne')
        expect(getDepartementContour).not.toHaveBeenCalled()
        expect(polygons(container)).toHaveLength(1)
    })

    it('draws départements and countries on the same map', () => {
        const {
            getCommuneCenterPosition,
            getDepartementContour,
            getCountryContour,
        } = contours()

        const { container } = render(
            <ProvenanceMap
                approvisionnements={drawnFrom('64', 'Espagne')}
                communes={[]}
                getCommuneCenterPosition={getCommuneCenterPosition}
                getDepartementContour={getDepartementContour}
                getCountryContour={getCountryContour}
            />
        )

        expect(polygons(container)).toHaveLength(2)
    })

    it('reads a provenance once, however many rows name it', () => {
        const {
            getCommuneCenterPosition,
            getDepartementContour,
            getCountryContour,
        } = contours()

        render(
            <ProvenanceMap
                approvisionnements={drawnFrom('33', '33')}
                communes={[]}
                getCommuneCenterPosition={getCommuneCenterPosition}
                getDepartementContour={getDepartementContour}
                getCountryContour={getCountryContour}
            />
        )

        expect(getDepartementContour).toHaveBeenCalledTimes(1)
    })

    it('shades the heavier provenance darker by default', () => {
        const {
            getCommuneCenterPosition,
            getDepartementContour,
            getCountryContour,
        } = contours()

        const { container } = render(
            <ProvenanceMap
                approvisionnements={[
                    { provenance: toProvenance('33'), tonnageTotal: 100 },
                    { provenance: toProvenance('64'), tonnageTotal: 1000 },
                ]}
                communes={[]}
                getCommuneCenterPosition={getCommuneCenterPosition}
                getDepartementContour={getDepartementContour}
                getCountryContour={getCountryContour}
            />
        )

        const [light, dark] = [...polygons(container)].map((path) =>
            Number(path.getAttribute('fill-opacity'))
        )
        expect(light).toBeLessThan(dark)
        expect(
            [...polygons(container)].map((path) => path.getAttribute('fill'))
        ).toEqual(['#000091', '#000091'])
    })

    it('keeps the tonnage shade of a provenance in pink', () => {
        const props: ProvenanceMapProps = {
            approvisionnements: [
                { provenance: toProvenance('33'), tonnageTotal: 100 },
                { provenance: toProvenance('64'), tonnageTotal: 1000 },
            ],
            communes: [],
            ...contours(),
        }
        const { container, rerender } = render(<ProvenanceMap {...props} />)
        const opacityOf33 = () =>
            [...polygons(container)]
                .find((path) => path.getAttribute('fill') === '#ce614a')
                ?.getAttribute('fill-opacity')
        const [blue] = [...polygons(container)].map((path) =>
            path.getAttribute('fill-opacity')
        )

        rerender(<ProvenanceMap {...props} highlightedProvenances={['33']} />)

        expect(opacityOf33()).toBe(blue)
    })

    it('gives the tonnage drawn darkest, each provenance added up', () => {
        expect(
            getHeaviestTonnage([
                { provenance: toProvenance('33'), tonnageTotal: 100 },
                { provenance: toProvenance('64'), tonnageTotal: 300 },
                { provenance: toProvenance('33'), tonnageTotal: 250 },
            ])
        ).toBe(350)
        expect(getHeaviestTonnage([])).toBe(0)
    })

    it('draws the highlighted provenances in pink, above the others', () => {
        const {
            getCommuneCenterPosition,
            getDepartementContour,
            getCountryContour,
        } = contours()

        const { container } = render(
            <ProvenanceMap
                approvisionnements={drawnFrom('33', '64', '40')}
                communes={[]}
                getCommuneCenterPosition={getCommuneCenterPosition}
                getDepartementContour={getDepartementContour}
                getCountryContour={getCountryContour}
                highlightedProvenances={['33']}
            />
        )

        expect(
            [...polygons(container)].map((path) => path.getAttribute('fill'))
        ).toEqual(['#000091', '#000091', '#ce614a'])
        expect(
            [...polygons(container)].map((path) =>
                path.getAttribute('stroke-width')
            )
        ).toEqual(['3', '3', '5'])
    })

    it('draws the areas above the provenances, below the pink ones', () => {
        const {
            getCommuneCenterPosition,
            getDepartementContour,
            getCountryContour,
        } = contours()

        const { container } = render(
            <ProvenanceMap
                approvisionnements={drawnFrom('33', '64')}
                communes={[]}
                getCommuneCenterPosition={getCommuneCenterPosition}
                getDepartementContour={getDepartementContour}
                getCountryContour={getCountryContour}
                highlightedProvenances={['33']}
                areas={[
                    {
                        latlngs: [
                            [44, 0],
                            [45, 0],
                            [45, 1],
                        ],
                        options: { color: '#3a3a3a' },
                    },
                ]}
            />
        )

        expect(
            [...polygons(container)].map((path) => path.getAttribute('stroke'))
        ).toEqual(['#000091', '#3a3a3a', '#ce614a'])
    })

    it('keeps the frame when the highlight changes', () => {
        const fitBounds = vi.spyOn(L.Map.prototype, 'fitBounds')
        const props: ProvenanceMapProps = {
            approvisionnements: drawnFrom('33', '64'),
            communes: [],
            ...contours(),
        }
        const { rerender } = render(<ProvenanceMap {...props} />)

        rerender(<ProvenanceMap {...props} highlightedProvenances={['64']} />)

        expect(fitBounds).toHaveBeenCalledTimes(1)
        fitBounds.mockRestore()
    })

    describe('frameCommunes', () => {
        /** A square far from the communes: around Corsica. */
        const farContour = [
            [
                { latitude: 41.5, longitude: 8.6 },
                { latitude: 41.5, longitude: 9.5 },
                { latitude: 43, longitude: 9.5 },
                { latitude: 43, longitude: 8.6 },
            ],
        ]
        const positions: Record<
            string,
            { latitude: number; longitude: number }
        > = {
            '33063': { latitude: 44.84, longitude: -0.58 },
            '87085': { latitude: 45.83, longitude: 1.26 },
            '19031': { latitude: 45.16, longitude: 1.53 },
        }
        const props = (communes: string[]): ProvenanceMapProps => ({
            approvisionnements: drawnFrom('2A'),
            communes,
            ...contours(),
            getCommuneCenterPosition: (code) => positions[code],
            getDepartementContour: () => farContour,
            frameCommunes: true,
        })
        /** Where Leaflet centres a frame: its middle, as projected. */
        const centreOf = (bounds: L.LatLngBounds) => {
            const projection = L.Projection.SphericalMercator
            return projection.unproject(
                projection
                    .project(bounds.getSouthWest())
                    .add(projection.project(bounds.getNorthEast()))
                    .divideBy(2)
            )
        }

        it('frames the communes alone, centred on their barycentre', () => {
            const fitBounds = vi.spyOn(L.Map.prototype, 'fitBounds')

            render(<ProvenanceMap {...props(['33063', '87085', '19031'])} />)

            const frame = fitBounds.mock.lastCall?.[0] as L.LatLngBounds
            expect(centreOf(frame).lat).toBeCloseTo(45.277, 3)
            expect(centreOf(frame).lng).toBeCloseTo(0.737, 3)
            Object.values(positions).forEach(({ latitude, longitude }) => {
                expect(frame.pad(0.01).contains([latitude, longitude])).toBe(
                    true
                )
            })
            expect(frame.contains([42, 9])).toBe(false)
        })

        it('leaves room around the pins farthest from the barycentre', () => {
            const fitBounds = vi.spyOn(L.Map.prototype, 'fitBounds')

            render(<ProvenanceMap {...props(['33063', '87085'])} />)

            // Bordeaux the westmost, Limoges the eastmost.
            const frame = fitBounds.mock.lastCall?.[0] as L.LatLngBounds
            expect(frame.getWest()).toBeLessThan(-0.58 - 0.1)
            expect(frame.getEast()).toBeGreaterThan(1.26 + 0.1)
        })

        it('zooms in no closer than a département', () => {
            const fitBounds = vi.spyOn(L.Map.prototype, 'fitBounds')

            render(<ProvenanceMap {...props(['87085'])} />)

            const [frame, options] = fitBounds.mock.lastCall ?? []
            expect(centreOf(frame as L.LatLngBounds).lat).toBeCloseTo(45.83)
            expect(centreOf(frame as L.LatLngBounds).lng).toBeCloseTo(1.26)
            expect(options).toEqual({ maxZoom: 9 })
        })

        it('frames the provenances without a pin', () => {
            const fitBounds = vi.spyOn(L.Map.prototype, 'fitBounds')

            render(<ProvenanceMap {...props([])} />)

            const frame = fitBounds.mock.lastCall?.[0] as L.LatLngBounds
            expect(frame.pad(0.01).contains([42, 9])).toBe(true)
        })
    })

    describe('zoomOn', () => {
        /** Where the map centres, and the frame it zooms to hold. */
        const zoomedOn = (
            zoomOn: ProvenanceMapProps['zoomOn'],
            approvisionnements = drawnFrom('33')
        ) => {
            const setView = vi.spyOn(L.Map.prototype, 'setView')
            const getBoundsZoom = vi.spyOn(L.Map.prototype, 'getBoundsZoom')
            const props: ProvenanceMapProps = {
                approvisionnements,
                communes: ['33063'],
                ...contours(),
            }
            const { rerender } = render(<ProvenanceMap {...props} />)
            rerender(<ProvenanceMap {...props} zoomOn={zoomOn} />)
            const center = L.latLng(
                setView.mock.lastCall?.[0] as L.LatLngExpression
            )
            const frame = getBoundsZoom.mock.lastCall?.[0] as L.LatLngBounds
            setView.mockRestore()
            getBoundsZoom.mockRestore()
            return { center, frame }
        }

        it('centres on the commune, its provenances in view', () => {
            // The pin at 44.84, -0.58; the square up to 44.9, -0.5.
            const { center, frame } = zoomedOn({
                codeCommune: '33063',
                provenances: ['33'],
            })

            expect(center.lat).toBeCloseTo(44.84)
            expect(center.lng).toBeCloseTo(-0.58)
            expect(frame.pad(0.01).contains([44.9, -0.5])).toBe(true)
        })

        it('leaves a provenance far away out of the zoom', () => {
            const farContour = [
                [
                    { latitude: 14.4, longitude: -61.2 },
                    { latitude: 14.4, longitude: -60.8 },
                    { latitude: 14.9, longitude: -60.8 },
                ],
            ]
            const setView = vi.spyOn(L.Map.prototype, 'setView')
            const getBoundsZoom = vi.spyOn(L.Map.prototype, 'getBoundsZoom')
            const props: ProvenanceMapProps = {
                approvisionnements: drawnFrom('33', '972'),
                communes: ['33063'],
                ...contours(),
                getDepartementContour: (code) =>
                    code === '972' ? farContour : contour,
            }
            const { rerender } = render(<ProvenanceMap {...props} />)

            rerender(
                <ProvenanceMap
                    {...props}
                    zoomOn={{
                        codeCommune: '33063',
                        provenances: ['33', '972'],
                    }}
                />
            )

            const frame = getBoundsZoom.mock.lastCall?.[0] as L.LatLngBounds
            expect(frame.pad(0.01).contains([44.9, -0.5])).toBe(true)
            expect(frame.pad(0.01).contains([14.4, -61.2])).toBe(false)
            setView.mockRestore()
            getBoundsZoom.mockRestore()
        })

        it('frames the provenances alone without a commune', () => {
            const { center } = zoomedOn({
                codeCommune: null,
                provenances: ['33'],
            })

            expect(center.lat).toBeCloseTo(44.85)
            expect(center.lng).toBeCloseTo(-0.55)
        })

        it('centres on the commune alone without provenances', () => {
            const { center } = zoomedOn({
                codeCommune: '33063',
                provenances: [],
            })

            expect(center.lat).toBeCloseTo(44.84)
            expect(center.lng).toBeCloseTo(-0.58)
        })
    })

    it('draws what it can when a provenance is not held', () => {
        const { getCommuneCenterPosition, getDepartementContour } = contours()

        const { container } = render(
            <ProvenanceMap
                approvisionnements={drawnFrom('64', 'Sylvanie')}
                communes={[]}
                getCommuneCenterPosition={getCommuneCenterPosition}
                getDepartementContour={getDepartementContour}
                getCountryContour={() => []}
            />
        )

        expect(polygons(container)).toHaveLength(1)
    })

    it('marks the commune an installation sits at', () => {
        const {
            getCommuneCenterPosition,
            getDepartementContour,
            getCountryContour,
        } = contours()

        const { container } = render(
            <ProvenanceMap
                approvisionnements={drawnFrom('33')}
                communes={['33063']}
                getCommuneCenterPosition={getCommuneCenterPosition}
                getDepartementContour={getDepartementContour}
                getCountryContour={getCountryContour}
            />
        )

        expect(getCommuneCenterPosition).toHaveBeenCalledWith('33063')
        expect(markers(container)).toHaveLength(1)
    })

    it('gives each commune pin what getCommuneMarker says of it', () => {
        const {
            getCommuneCenterPosition,
            getDepartementContour,
            getCountryContour,
        } = contours()

        render(
            <ProvenanceMap
                approvisionnements={drawnFrom('33')}
                communes={['33063', '33281']}
                getCommuneCenterPosition={getCommuneCenterPosition}
                getDepartementContour={getDepartementContour}
                getCountryContour={getCountryContour}
                getCommuneMarker={(codeCommune) => ({
                    alt: `Commune ${codeCommune}`,
                })}
            />
        )

        expect(screen.getByAltText('Commune 33063')).toBeDefined()
        expect(screen.getByAltText('Commune 33281')).toBeDefined()
    })

    it('leaves a plain commune pin as it is when hovered', () => {
        const {
            getCommuneCenterPosition,
            getDepartementContour,
            getCountryContour,
        } = contours()

        const { container } = render(
            <ProvenanceMap
                approvisionnements={drawnFrom('33')}
                communes={['33063']}
                getCommuneCenterPosition={getCommuneCenterPosition}
                getDepartementContour={getDepartementContour}
                getCountryContour={getCountryContour}
            />
        )
        const [pin] = markers(container)

        fireEvent.mouseOver(pin)

        expect(pin.style.width).toBe('25px')
    })

    it('reads a commune once, however many rows name it', () => {
        const {
            getCommuneCenterPosition,
            getDepartementContour,
            getCountryContour,
        } = contours()

        const { container } = render(
            <ProvenanceMap
                approvisionnements={drawnFrom('33')}
                communes={['33063', '33063', '33281']}
                getCommuneCenterPosition={getCommuneCenterPosition}
                getDepartementContour={getDepartementContour}
                getCountryContour={getCountryContour}
            />
        )

        expect(getCommuneCenterPosition).toHaveBeenCalledTimes(2)
        expect(markers(container)).toHaveLength(2)
    })

    it('marks the communes it can when one is not held', () => {
        const { getDepartementContour, getCountryContour } = contours()
        const getCommuneCenterPosition = vi
            .fn<ReferentielGeoPort['getCommuneCenterPosition']>()
            .mockImplementation((codeCommune) =>
                codeCommune === '00000'
                    ? undefined
                    : { latitude: 44.84, longitude: -0.58 }
            )

        const { container } = render(
            <ProvenanceMap
                approvisionnements={drawnFrom('33')}
                communes={['33063', '00000']}
                getCommuneCenterPosition={getCommuneCenterPosition}
                getDepartementContour={getDepartementContour}
                getCountryContour={getCountryContour}
            />
        )

        expect(markers(container)).toHaveLength(1)
        expect(polygons(container)).toHaveLength(1)
    })

    it('says as much when no commune can be placed', () => {
        const { getDepartementContour, getCountryContour } = contours()

        render(
            <ProvenanceMap
                approvisionnements={[]}
                communes={['00000']}
                getCommuneCenterPosition={() => undefined}
                getDepartementContour={getDepartementContour}
                getCountryContour={getCountryContour}
            />
        )

        expect(screen.getByText(NOTHING_DRAWN)).toBeDefined()
    })

    it('draws what it can when a département is not held', () => {
        const { getCommuneCenterPosition, getCountryContour } = contours()

        const { container } = render(
            <ProvenanceMap
                approvisionnements={drawnFrom('33', '64')}
                communes={[]}
                getCommuneCenterPosition={getCommuneCenterPosition}
                getDepartementContour={(code) => (code === '64' ? [] : contour)}
                getCountryContour={getCountryContour}
            />
        )

        expect(polygons(container)).toHaveLength(1)
    })

    it('draws a map of markers alone', () => {
        const {
            getCommuneCenterPosition,
            getDepartementContour,
            getCountryContour,
        } = contours()

        const { container } = render(
            <ProvenanceMap
                approvisionnements={[]}
                communes={['33063', '33281']}
                getCommuneCenterPosition={getCommuneCenterPosition}
                getDepartementContour={getDepartementContour}
                getCountryContour={getCountryContour}
            />
        )

        expect(polygons(container)).toHaveLength(0)
        expect(markers(container)).toHaveLength(2)
        expect(screen.queryByText(NOTHING_DRAWN)).toBeNull()
    })

    it('says as much when there is nothing to place at all', () => {
        const {
            getCommuneCenterPosition,
            getDepartementContour,
            getCountryContour,
        } = contours()

        render(
            <ProvenanceMap
                approvisionnements={[]}
                communes={[]}
                getCommuneCenterPosition={getCommuneCenterPosition}
                getDepartementContour={getDepartementContour}
                getCountryContour={getCountryContour}
            />
        )

        expect(screen.getByText(NOTHING_DRAWN)).toBeDefined()
    })

    it('says as much when no provenance can be placed', () => {
        const { getCommuneCenterPosition, getDepartementContour } = contours()

        render(
            <ProvenanceMap
                approvisionnements={drawnFrom('Sylvanie')}
                communes={[]}
                getCommuneCenterPosition={getCommuneCenterPosition}
                getDepartementContour={getDepartementContour}
                getCountryContour={() => []}
            />
        )

        expect(screen.getByText(NOTHING_DRAWN)).toBeDefined()
    })
})
