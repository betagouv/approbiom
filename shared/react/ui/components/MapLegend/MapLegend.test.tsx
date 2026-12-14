import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import MapLegend from './MapLegend'

afterEach(cleanup)

describe('MapLegend', () => {
    it('says what a pin stands for', () => {
        render(<MapLegend pinLabel="Commune de l'installation" />)

        expect(screen.getAllByRole('listitem')).toHaveLength(1)
        expect(screen.getByText("Commune de l'installation")).toBeDefined()
    })

    it('says what each colour of area stands for', () => {
        render(
            <MapLegend
                pinLabel="Commune de l'installation"
                zones={[
                    { label: 'Provenance', color: '#3388ff', fillOpacity: 0.4 },
                    { label: 'Sélection', color: '#ce614a', fillOpacity: 0.4 },
                ]}
            />
        )

        expect(
            screen
                .getAllByRole('listitem')
                .map(({ textContent }) => textContent)
        ).toEqual(["Commune de l'installation", 'Provenance', 'Sélection'])
    })

    it('is named, and outlines each area as thick as on the map', () => {
        const { container } = render(
            <MapLegend
                pinLabel="Commune de l'installation"
                zones={[
                    {
                        label: 'Sélection',
                        color: '#ce614a',
                        fillOpacity: 0.4,
                        weight: 5,
                    },
                ]}
            />
        )

        expect(screen.getByRole('list', { name: 'Légende' })).toBeDefined()
        expect(
            container.querySelector<HTMLElement>('.shared-map-legend__zone')
                ?.style.borderWidth
        ).toBe('5px')
    })

    it('shows the scale of the shades between its two ends', () => {
        const { container } = render(
            <MapLegend
                pinLabel="Commune de l'installation"
                scale={{
                    label: 'Provenance(s), selon le tonnage',
                    color: '#000091',
                    fillOpacities: [0.15, 0.6],
                    ends: ['0 t', '1 200 t'],
                }}
            />
        )

        const [, scale] = screen.getAllByRole('listitem')
        expect(scale.textContent).toBe(
            'Provenance(s), selon le tonnage : du plus clair, 0 t, au plus foncé, 1 200 t'
        )
        expect(
            container.querySelector<HTMLElement>('.shared-map-legend__gradient')
                ?.style.backgroundImage
        ).toContain('linear-gradient')
    })
})
