import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import SelectionRadio from './SelectionRadio'

afterEach(() => {
    cleanup()
})

describe('SelectionRadio', () => {
    const radio = () =>
        screen.getByRole<HTMLInputElement>('radio', {
            name: 'Sélectionner le plan A',
        })

    it('is named for screen readers only', () => {
        render(
            <SelectionRadio
                id="a"
                name="selection"
                checked={false}
                label="Sélectionner le plan A"
                onChange={() => {}}
            />
        )

        expect(radio().labels?.[0].querySelector('.fr-sr-only')).not.toBeNull()
    })

    it('checks on a click', () => {
        const onChange = vi.fn()
        render(
            <SelectionRadio
                id="a"
                name="selection"
                checked={false}
                label="Sélectionner le plan A"
                onChange={onChange}
            />
        )

        fireEvent.click(radio())

        expect(onChange).toHaveBeenCalledExactlyOnceWith(true)
    })

    it('unchecks when clicked again', () => {
        const onChange = vi.fn()
        render(
            <SelectionRadio
                id="a"
                name="selection"
                checked
                label="Sélectionner le plan A"
                onChange={onChange}
            />
        )

        fireEvent.click(radio())

        expect(onChange).toHaveBeenCalledExactlyOnceWith(false)
    })
})
