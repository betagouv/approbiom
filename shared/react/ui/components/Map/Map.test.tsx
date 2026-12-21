import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import iconUrl from 'leaflet/dist/images/marker-icon.png'
import L from 'leaflet'
import Map from './Map'

afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.useRealTimers()
})

describe('Map', () => {
    it('displays two pins if two marker positions are provided', () => {
        render(
            <Map
                center={[51.505, -0.09]}
                markers={[
                    { position: [51.5007, -0.1246] },
                    { position: [51.5055, -0.0754] },
                ]}
            />
        )

        expect(screen.getAllByAltText('Marker')).toHaveLength(2)
    })

    it('fits its tiles to its container when the page resizes it', () => {
        let onResize: () => void = () => {}
        vi.stubGlobal(
            'ResizeObserver',
            class {
                constructor(callback: () => void) {
                    onResize = callback
                }
                observe() {}
                disconnect() {}
            }
        )
        const invalidateSize = vi.spyOn(L.Map.prototype, 'invalidateSize')
        render(<Map center={[51.505, -0.09]} />)

        onResize()

        expect(invalidateSize).toHaveBeenCalled()
        invalidateSize.mockRestore()
        vi.unstubAllGlobals()
    })

    // Leaflet guesses its image folder from the stylesheet, which breaks once
    // bundled; the guess looks plausible in dev, so only the asset URL tells.
    it('points a pin at the bundled icon rather than a guessed path', () => {
        render(
            <Map
                center={[51.505, -0.09]}
                markers={[{ position: [51.5007, -0.1246] }]}
            />
        )

        const pin = screen.getByAltText('Marker')

        expect(pin.getAttribute('src')).toBe(iconUrl)
    })

    it('draws a polygon with the options it is given', () => {
        const { container } = render(
            <Map
                center={[51.505, -0.09]}
                polygons={[
                    {
                        latlngs: [
                            [51.5, -0.1],
                            [51.51, -0.1],
                            [51.51, -0.12],
                        ],
                        options: { color: '#000091' },
                    },
                ]}
            />
        )

        const polygon = container.querySelector('.leaflet-overlay-pane path')

        expect(polygon?.getAttribute('stroke')).toBe('#000091')
    })
})

const position = [51.5007, -0.1246] as const satisfies [number, number]

const label = { titles: ['Chaufferie du Plateau'], subtitle: 'Valbourg (53)' }

const labelText = () =>
    document.querySelector('.map__label')?.textContent ?? null

describe('Map pins', () => {
    it('names a pin by its text alternative', () => {
        render(
            <Map center={position} markers={[{ position, alt: 'Valbourg' }]} />
        )

        expect(screen.getByRole('button', { name: 'Valbourg' })).toBeTruthy()
    })

    it('shows the label of a hovered pin, title then subtitle', () => {
        render(<Map center={position} markers={[{ position, label }]} />)
        fireEvent.mouseOver(screen.getByAltText('Marker'))

        const lines = [...document.querySelectorAll('.map__label p')].map(
            (line) => line.textContent
        )
        expect(lines).toEqual(['Chaufferie du Plateau', 'Valbourg (53)'])
    })

    it('shows no label for a pin neither hovered nor focused', () => {
        render(<Map center={position} markers={[{ position, label }]} />)

        expect(labelText()).toBeNull()
    })

    it('reads label titles as text, not HTML', () => {
        render(
            <Map
                center={position}
                markers={[
                    {
                        position,
                        label: { titles: ['<b>Ferme</b>'] },
                    },
                ]}
            />
        )
        fireEvent.mouseOver(screen.getByAltText('Marker'))

        expect(labelText()).toBe('<b>Ferme</b>')
        expect(document.querySelector('.map__label b')).toBeNull()
    })

    it('enlarges a hovered pin and shows its label until the mouse leaves', () => {
        vi.useFakeTimers()
        render(<Map center={position} markers={[{ position, label }]} />)
        const pin = screen.getByAltText('Marker')

        fireEvent.mouseOver(pin)

        expect(pin.style.width).toBe('35px')
        expect(labelText()).toBe('Chaufferie du PlateauValbourg (53)')

        fireEvent.mouseOut(pin)
        vi.runAllTimers()

        expect(pin.style.width).toBe('25px')
        expect(labelText()).toBeNull()
    })

    it('keeps the label while the pointer moves from the pin onto it', () => {
        vi.useFakeTimers()
        render(<Map center={position} markers={[{ position, label }]} />)
        const pin = screen.getByAltText('Marker')
        fireEvent.mouseOver(pin)

        const tooltip = document.querySelector('.map__label')!
        fireEvent.mouseOut(pin, { relatedTarget: tooltip })
        fireEvent.mouseOver(tooltip, { relatedTarget: pin })
        vi.runAllTimers()

        expect(labelText()).not.toBeNull()

        fireEvent.mouseOut(tooltip)
        vi.runAllTimers()

        expect(labelText()).toBeNull()
    })

    it('dismisses a hovered pin label on Escape, wherever the focus is', () => {
        render(<Map center={position} markers={[{ position, label }]} />)
        fireEvent.mouseOver(screen.getByAltText('Marker'))

        fireEvent.keyDown(document.body, { key: 'Escape' })

        expect(labelText()).toBeNull()
    })

    it('leaves a pin with nothing to show nor do as it is when hovered', () => {
        render(<Map center={position} markers={[{ position }]} />)
        const pin = screen.getByAltText('Marker')

        fireEvent.mouseOver(pin)
        fireEvent.focus(pin)

        expect(pin.style.width).toBe('25px')
    })

    it('shows a focused pin label, which Escape dismisses', () => {
        render(<Map center={position} markers={[{ position, label }]} />)
        const pin = screen.getByAltText('Marker')

        fireEvent.focus(pin)

        expect(labelText()).not.toBeNull()

        fireEvent.keyDown(pin, { key: 'Escape' })

        expect(labelText()).toBeNull()
        expect(pin.style.width).toBe('25px')
    })

    it('calls back on a click, on Enter and on Space', () => {
        const onClick = vi.fn()
        render(<Map center={position} markers={[{ position, onClick }]} />)
        const pin = screen.getByAltText('Marker')

        fireEvent.click(pin)
        fireEvent.keyDown(pin, { key: 'Enter' })
        fireEvent.keyDown(pin, { key: ' ' })

        expect(onClick).toHaveBeenCalledTimes(3)
    })

    it('tells whether a clickable pin is pressed', () => {
        render(
            <Map
                center={position}
                markers={[{ position, pressed: true, onClick: () => {} }]}
            />
        )

        expect(screen.getByAltText('Marker').getAttribute('aria-pressed')).toBe(
            'true'
        )
    })

    it('leaves a clickable pin with no selection unpressed and untold', () => {
        render(
            <Map
                center={position}
                markers={[{ position, onClick: () => {} }]}
            />
        )

        expect(screen.getByAltText('Marker').hasAttribute('aria-pressed')).toBe(
            false
        )
    })

    it('tells when a pin starts and stops being highlighted', () => {
        const onHighlightChange = vi.fn()
        render(
            <Map
                center={position}
                markers={[{ position, label, onHighlightChange }]}
            />
        )
        const pin = screen.getByAltText('Marker')

        pin.focus()
        pin.blur()

        expect(onHighlightChange.mock.calls).toEqual([[true], [false]])
    })

    it('tells a highlighted pin is no longer when it is taken away', () => {
        const onHighlightChange = vi.fn()
        const { rerender } = render(
            <Map
                center={position}
                markers={[{ position, label, onHighlightChange }]}
            />
        )
        screen.getByAltText('Marker').focus()

        rerender(<Map center={position} markers={[]} />)

        expect(onHighlightChange).toHaveBeenLastCalledWith(false)
    })

    it('tells the page an Escape that closes a label is spent', () => {
        render(
            <Map
                center={position}
                markers={[{ position, label: { titles: ['Valbois'] } }]}
            />
        )
        fireEvent.mouseOver(screen.getByAltText('Marker'))

        // fireEvent answers false when the event was default-prevented.
        expect(fireEvent.keyDown(document.body, { key: 'Escape' })).toBe(false)
        expect(fireEvent.keyDown(document.body, { key: 'Escape' })).toBe(true)
    })

    it('passes the highlight on when a highlighted pin becomes another place’s', () => {
        const first = vi.fn()
        const second = vi.fn()
        const { rerender } = render(
            <Map
                center={position}
                markers={[{ position, onClick() {}, onHighlightChange: first }]}
            />
        )
        fireEvent.focus(screen.getByAltText('Marker'))

        rerender(
            <Map
                center={position}
                markers={[
                    {
                        position: [51.6, 0],
                        onClick() {},
                        onHighlightChange: second,
                    },
                ]}
            />
        )

        expect(first).toHaveBeenLastCalledWith(false)
        expect(second).toHaveBeenLastCalledWith(true)
    })

    it('draws a pin in the colour given, and Leaflet’s blue without', () => {
        const { rerender } = render(
            <Map center={position} markers={[{ position, color: '#ce614a' }]} />
        )
        const pin = screen.getByAltText('Marker')

        expect(pin.getAttribute('src')).toContain(encodeURIComponent('#ce614a'))

        rerender(<Map center={position} markers={[{ position }]} />)

        expect(pin.getAttribute('src')).not.toContain('svg')
    })

    it('keeps the focused pin when the markers change', () => {
        const { rerender } = render(
            <Map center={position} markers={[{ position, label }]} />
        )
        const pin = screen.getByAltText('Marker')
        pin.focus()

        rerender(
            <Map
                center={position}
                markers={[{ position, label, color: '#ce614a' }]}
            />
        )

        expect(document.activeElement).toBe(pin)
        expect(pin.getAttribute('src')).toContain(encodeURIComponent('#ce614a'))
    })

    it('takes no focus a press gives for a highlight, only that of the keyboard', () => {
        const onHighlightChange = vi.fn()
        render(
            <Map
                center={position}
                markers={[{ position, label, onHighlightChange }]}
            />
        )
        const pin = screen.getByAltText('Marker')

        fireEvent.mouseDown(pin)
        fireEvent.focus(pin)
        fireEvent.mouseUp(pin)

        expect(onHighlightChange).not.toHaveBeenCalled()
        expect(labelText()).toBeNull()

        fireEvent.blur(pin)
        fireEvent.focus(pin)

        expect(onHighlightChange).toHaveBeenLastCalledWith(true)
    })

    it('takes the keyboard focus again after a press released off the pin', () => {
        const onHighlightChange = vi.fn()
        render(
            <Map
                center={position}
                markers={[{ position, label, onHighlightChange }]}
            />
        )
        const pin = screen.getByAltText('Marker')

        fireEvent.mouseDown(pin)
        fireEvent.focus(pin)
        fireEvent.blur(pin)
        fireEvent.focus(pin)

        expect(onHighlightChange).toHaveBeenLastCalledWith(true)
    })

    it('enlarges a pin hovered elsewhere, its label hidden', () => {
        render(
            <Map
                center={position}
                markers={[{ position, label, enlarged: true }]}
            />
        )

        expect(screen.getByAltText('Marker').style.width).toBe('35px')
        expect(labelText()).toBeNull()
    })

    it('lifts a coloured pin above the others', () => {
        render(
            <Map
                center={position}
                markers={[
                    { position, alt: 'Rose', color: '#ce614a' },
                    { position, alt: 'Bleu' },
                ]}
            />
        )

        expect(
            Number(screen.getByAltText('Rose').style.zIndex)
        ).toBeGreaterThan(Number(screen.getByAltText('Bleu').style.zIndex))
    })

    it('removes the pins no longer given', () => {
        const { rerender } = render(
            <Map
                center={position}
                markers={[{ position }, { position: [51.5055, -0.0754] }]}
            />
        )

        rerender(<Map center={position} markers={[{ position }]} />)

        expect(screen.getAllByAltText('Marker')).toHaveLength(1)
    })
})

describe('Map framing', () => {
    it('keeps its framing when only the markers change', () => {
        const fitBounds = vi.spyOn(L.Map.prototype, 'fitBounds')
        const bounds = L.latLngBounds([position, [51.5055, -0.0754]])
        const { rerender } = render(
            <Map center={position} bounds={bounds} markers={[{ position }]} />
        )
        fitBounds.mockClear()

        rerender(
            <Map
                center={position}
                bounds={bounds}
                markers={[{ position, color: '#ce614a' }]}
            />
        )

        expect(fitBounds).not.toHaveBeenCalled()
    })

    it('keeps a focus when what it frames changes, and frames all after', () => {
        const fitBounds = vi.spyOn(L.Map.prototype, 'fitBounds')
        const setView = vi.spyOn(L.Map.prototype, 'setView')
        const focusOn = { center: [45, 1] as L.LatLngTuple, around: [] }
        const { rerender } = render(
            <Map
                center={position}
                bounds={L.latLngBounds([position, [51.5, 0]])}
                focusOn={focusOn}
            />
        )
        fitBounds.mockClear()

        const other = L.latLngBounds([position, [52, 1]])
        rerender(<Map center={position} bounds={other} focusOn={focusOn} />)
        expect(fitBounds).not.toHaveBeenCalled()
        expect(setView.mock.lastCall?.[0]).toEqual([45, 1])

        rerender(<Map center={position} bounds={other} />)
        expect(fitBounds.mock.lastCall?.[0]).toBe(other)
    })

    it('zooms in no closer than maxZoom on bounds', () => {
        const fitBounds = vi.spyOn(L.Map.prototype, 'fitBounds')
        const bounds = L.latLngBounds([position, position])

        render(<Map center={position} bounds={bounds} maxZoom={9} />)

        expect(fitBounds).toHaveBeenLastCalledWith(bounds, { maxZoom: 9 })
    })
    it('centres on each new focusOn, framing what is around in mirror', () => {
        const setView = vi.spyOn(L.Map.prototype, 'setView')
        const getBoundsZoom = vi.spyOn(L.Map.prototype, 'getBoundsZoom')
        const focusOn = {
            center: [45, 1] as L.LatLngTuple,
            around: [[45.5, 1.5] as L.LatLngTuple],
        }
        const { rerender } = render(<Map center={position} />)

        rerender(<Map center={position} focusOn={focusOn} />)
        rerender(<Map center={position} focusOn={focusOn} />)

        expect(getBoundsZoom).toHaveBeenCalledTimes(1)
        const frame = getBoundsZoom.mock.lastCall?.[0] as L.LatLngBounds
        expect(frame.pad(0.01).contains([45.5, 1.5])).toBe(true)
        expect(frame.getWest()).toBeCloseTo(0.5)
        expect(setView.mock.lastCall?.[0]).toEqual([45, 1])
    })

    describe('focusOn zoom, on a 400 × 300 map', () => {
        const zoomFor = (around: L.LatLngTuple[]) => {
            // A new point each time: Leaflet divides the one it gets in place.
            vi.spyOn(L.Map.prototype, 'getSize').mockImplementation(() =>
                L.point(400, 300)
            )
            const setView = vi.spyOn(L.Map.prototype, 'setView')
            const { rerender } = render(<Map center={position} />)
            rerender(
                <Map center={position} focusOn={{ center: [45, 1], around }} />
            )
            return setView.mock.lastCall?.[1]
        }

        it('zooms out past a département to show what is far around', () => {
            expect(zoomFor([[48.85, 2.35]])).toBeLessThan(9)
        })

        it('stops at a département with nothing around', () => {
            expect(zoomFor([])).toBe(9)
        })
    })
})

describe('Map, a pin taking the focus', () => {
    // A 400 × 300 map, its pin at the bottom left, a legend there.
    const layOut = (pinTop: number) =>
        vi
            .spyOn(Element.prototype, 'getBoundingClientRect')
            .mockImplementation(function (this: Element) {
                if (this.classList.contains('leaflet-marker-icon'))
                    return DOMRect.fromRect({
                        x: 20,
                        y: pinTop,
                        width: 25,
                        height: 41,
                    })
                if (this.classList.contains('legend'))
                    return DOMRect.fromRect({
                        x: 0,
                        y: 240,
                        width: 200,
                        height: 60,
                    })
                return DOMRect.fromRect({ x: 0, y: 0, width: 400, height: 300 })
            })

    const focusPin = (pinTop: number) => {
        layOut(pinTop)
        const panBy = vi.spyOn(L.Map.prototype, 'panBy')
        const legend = document.createElement('div')
        legend.className = 'legend'
        render(
            <Map
                center={position}
                markers={[{ position }]}
                keepPinsClearOf={{ current: legend }}
            />
        )
        screen.getByAltText('Marker').focus()
        return panBy
    }

    it('is moved up out from under what covers the map', () => {
        const panBy = focusPin(250)

        // Its bottom, at 291, 8px above the legend's top, at 240.
        expect(panBy).toHaveBeenCalledWith([0, 59], { animate: true })
    })

    it('stays where it is when nothing covers it', () => {
        const panBy = focusPin(100)

        expect(panBy).not.toHaveBeenCalled()
    })

    it('is brought into the map when out of it', () => {
        const panBy = focusPin(-30)

        expect(panBy).toHaveBeenCalledWith([0, -38], { animate: true })
    })
})

describe('Map accessibility', () => {
    it('names the map, which takes the focus, and tells its keys', () => {
        render(<Map center={position} />)

        expect(
            screen.getByRole('region', {
                name: 'Carte',
                description: 'Flèches pour se déplacer, + et − pour zoomer.',
            })
        ).toBeDefined()
    })

    it('marks a coloured pin with a dark dot, for more than its hue', () => {
        render(<Map center={position} markers={[{ position, color: 'red' }]} />)

        expect(
            decodeURIComponent(
                screen.getByAltText('Marker').getAttribute('src') ?? ''
            )
        ).toContain('fill="#161616"')
    })

    it('titles its zoom buttons in French', () => {
        render(<Map center={position} />)

        expect(screen.getByRole('button', { name: 'Zoomer' })).toBeDefined()
        expect(screen.getByRole('button', { name: 'Dézoomer' })).toBeDefined()
    })

    it('hides its areas from screen readers, and from the pointer', () => {
        const { container } = render(
            <Map
                center={position}
                polygons={[
                    {
                        latlngs: [
                            [51.5, -0.1],
                            [51.6, 0],
                            [51.5, 0],
                        ],
                    },
                ]}
            />
        )

        expect(
            container
                .querySelector('.leaflet-overlay-pane')
                ?.getAttribute('aria-hidden')
        ).toBe('true')
        expect(
            container.querySelector('.leaflet-overlay-pane path')?.classList
        ).not.toContain('leaflet-interactive')
    })
})
