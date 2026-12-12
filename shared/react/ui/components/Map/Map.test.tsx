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
    it('enlarges a selected pin only', () => {
        render(
            <Map
                center={position}
                markers={[
                    { position, alt: 'Choisie', selected: true },
                    { position: [51.5055, -0.0754], alt: 'Autre' },
                ]}
            />
        )

        expect(screen.getByAltText('Choisie').style.width).toBe('35px')
        expect(screen.getByAltText('Autre').style.width).toBe('25px')
    })

    it('names a pin by its text alternative', () => {
        render(
            <Map center={position} markers={[{ position, alt: 'Valbourg' }]} />
        )

        expect(screen.getByRole('button', { name: 'Valbourg' })).toBeTruthy()
    })

    it('shows the label of a selected pin, title then subtitle', () => {
        render(
            <Map
                center={position}
                markers={[{ position, selected: true, label }]}
            />
        )

        const lines = [...document.querySelectorAll('.map__label p')].map(
            (line) => line.textContent
        )
        expect(lines).toEqual(['Chaufferie du Plateau', 'Valbourg (53)'])
    })

    it('shows no label for a pin neither selected nor hovered', () => {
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
                        selected: true,
                        label: { titles: ['<b>Ferme</b>'] },
                    },
                ]}
            />
        )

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

    it('lets the pointer through the label of a selected pin not hovered', () => {
        render(
            <Map
                center={position}
                markers={[{ position, selected: true, label }]}
            />
        )
        const tooltip = document.querySelector('.map__label')!

        expect(tooltip.classList).toContain('map__label--passive')

        fireEvent.mouseOver(screen.getByAltText('Marker'))

        expect(tooltip.classList).not.toContain('map__label--passive')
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

    it('shows the hover label over the selected one while hovered', () => {
        vi.useFakeTimers()
        render(
            <Map
                center={position}
                markers={[
                    {
                        position,
                        selected: true,
                        label: { titles: ['Tous les plans'] },
                        selectedLabel: { titles: ['Le plan choisi'] },
                    },
                ]}
            />
        )
        const pin = screen.getByAltText('Marker')

        expect(labelText()).toBe('Le plan choisi')

        fireEvent.mouseOver(pin)

        expect(labelText()).toBe('Tous les plans')

        fireEvent.mouseOut(pin)
        vi.runAllTimers()

        expect(labelText()).toBe('Le plan choisi')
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
                markers={[{ position, selected: true, onClick: () => {} }]}
            />
        )

        expect(screen.getByAltText('Marker').getAttribute('aria-pressed')).toBe(
            'true'
        )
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
                markers={[{ position, label, selected: true }]}
            />
        )

        expect(document.activeElement).toBe(pin)
        expect(pin.style.width).toBe('35px')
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
                markers={[{ position, selected: true }]}
            />
        )

        expect(fitBounds).not.toHaveBeenCalled()
    })

    it('pans to each new panTo, keeping the zoom', () => {
        const panTo = vi.spyOn(L.Map.prototype, 'panTo')
        const target: [number, number] = [51.5055, -0.0754]
        const { rerender } = render(<Map center={position} zoom={9} />)

        rerender(<Map center={position} zoom={9} panTo={target} />)
        rerender(<Map center={position} zoom={9} panTo={target} />)
        rerender(<Map center={position} zoom={9} panTo={[...target]} />)

        expect(panTo).toHaveBeenCalledTimes(2)
        expect(panTo).toHaveBeenLastCalledWith(target)
    })
})
