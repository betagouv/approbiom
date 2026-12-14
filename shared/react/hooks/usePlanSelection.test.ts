import { act, cleanup, fireEvent, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { type LocatedPlan, usePlanSelection } from './usePlanSelection'

const valbourg = { id: 1, communeDeSituation: '53100' }
const voisin = { id: 2, communeDeSituation: '53100' }
const sansCommune = { id: 3, communeDeSituation: null }
const seulASaCommune = { id: 4, communeDeSituation: '87154' }
const allPlans: readonly LocatedPlan<number>[] = [
    valbourg,
    voisin,
    sansCommune,
    seulASaCommune,
]

const renderSelection = (plans = allPlans) =>
    renderHook(({ shown }) => usePlanSelection(shown), {
        initialProps: { shown: plans },
    })

afterEach(() => {
    cleanup()
    document.body.replaceChildren()
})

describe('usePlanSelection', () => {
    it('checks one plan at a time, and zooms on each', () => {
        const { result } = renderSelection()

        act(() => result.current.selectPlan(1))
        const firstZoom = result.current.zoomOn
        act(() => result.current.selectPlan(2))

        expect(result.current.selectedPlanId).toBe(2)
        expect(result.current.selectedPlanIds).toEqual([2])
        expect(result.current.zoomOn).toEqual({ planIds: [2] })
        expect(result.current.zoomOn).not.toBe(firstZoom)
    })

    it('picks every plan of a commune, zooming on them, then releases them', () => {
        const { result } = renderSelection()

        let picked = false
        act(() => {
            picked = result.current.selectCommune('53100')
        })

        expect(picked).toBe(true)
        expect(result.current.pressedCommune).toBe('53100')
        expect(result.current.selectedPlanIds).toEqual([1, 2])
        expect(result.current.selectedPlanId).toBeUndefined()
        expect(result.current.zoomOn).toEqual({ planIds: [1, 2] })

        act(() => {
            picked = result.current.selectCommune('53100')
        })

        expect(picked).toBe(false)
        expect(result.current.selectedPlanIds).toEqual([])
        expect(result.current.zoomOn).toBeUndefined()
    })

    it('checks the only plan of a commune picked, then unchecks it', () => {
        const { result } = renderSelection()

        let picked = false
        act(() => {
            picked = result.current.selectCommune('87154')
        })

        expect(picked).toBe(true)
        expect(result.current.selectedPlanId).toBe(4)
        expect(result.current.pressedCommune).toBe('87154')
        expect(result.current.zoomOn).toEqual({ planIds: [4] })

        act(() => {
            picked = result.current.selectCommune('87154')
        })

        expect(picked).toBe(false)
        expect(result.current.selectedPlanId).toBeUndefined()
        expect(result.current.pressedCommune).toBeNull()
    })

    it('releases a commune picked once the filters leave it one plan', () => {
        const { result, rerender } = renderSelection()
        act(() => {
            result.current.selectCommune('53100')
        })
        rerender({ shown: [valbourg, sansCommune, seulASaCommune] })

        let picked = true
        act(() => {
            picked = result.current.selectCommune('53100')
        })

        expect(picked).toBe(false)
        expect(result.current.pressedCommune).toBeNull()
        expect(result.current.selectedPlanIds).toEqual([])
    })

    it('presses the pin of a plan checked, when the only one of its commune', () => {
        const { result } = renderSelection()

        act(() => result.current.selectPlan(4))

        expect(result.current.pressedCommune).toBe('87154')

        act(() => result.current.selectPlan(1))

        expect(result.current.pressedCommune).toBeNull()

        act(() => result.current.selectPlan(3))

        expect(result.current.pressedCommune).toBeNull()
    })

    it('checks a plan in place of the commune picked', () => {
        const { result } = renderSelection()
        act(() => {
            result.current.selectCommune('53100')
        })

        act(() => result.current.selectPlan(3))

        expect(result.current.pressedCommune).toBeNull()
        expect(result.current.selectedPlanId).toBe(3)
        expect(result.current.zoomOn).toEqual({ planIds: [3] })
    })

    it('releases for good a plan the filters hide', () => {
        const { result, rerender } = renderSelection()
        act(() => result.current.selectPlan(3))

        rerender({ shown: [valbourg, voisin] })
        rerender({ shown: allPlans })

        expect(result.current.selectedPlanId).toBeUndefined()
    })

    it('highlights what is hovered over the selection, until it ends', () => {
        const { result } = renderSelection()
        act(() => result.current.selectPlan(3))

        act(() => result.current.hoverCommune('53100', true))

        expect(result.current.highlightedPlanIds).toEqual([1, 2])

        act(() => result.current.hoverPlan(1, true))
        act(() => result.current.hoverCommune('53100', false))

        expect(result.current.highlightedPlanIds).toEqual([1])

        act(() => result.current.hoverPlan(1, false))

        expect(result.current.highlightedPlanIds).toEqual([3])
    })

    it('tells the plans hovered apart from those selected', () => {
        const { result } = renderSelection()
        act(() => result.current.selectPlan(3))

        expect(result.current.hoveredPlanIds).toEqual([])

        act(() => result.current.hoverPlan(1, true))

        expect(result.current.hoveredPlanIds).toEqual([1])
    })

    it('ends a hover when the plans shown change', () => {
        const { result, rerender } = renderSelection()
        act(() => result.current.hoverPlan(1, true))

        rerender({ shown: [valbourg, voisin] })

        expect(result.current.highlightedPlanIds).toEqual([])
    })

    it('releases the selection on Escape, but not from a text field', () => {
        const { result } = renderSelection()
        act(() => result.current.selectPlan(1))
        const field = document.createElement('input')
        document.body.append(field)

        fireEvent.keyDown(field, { key: 'Escape' })

        expect(result.current.selectedPlanId).toBe(1)

        fireEvent.keyDown(document.body, { key: 'Escape' })

        expect(result.current.selectedPlanId).toBeUndefined()
    })

    it('releases the selection on Escape from its radio', () => {
        const { result } = renderSelection()
        act(() => result.current.selectPlan(1))
        const radio = document.createElement('input')
        radio.type = 'radio'
        document.body.append(radio)

        fireEvent.keyDown(radio, { key: 'Escape' })

        expect(result.current.selectedPlanId).toBeUndefined()
    })

    it('leaves Escape alone while not listening, as when hidden', () => {
        const { result } = renderHook(() => usePlanSelection(allPlans, false))
        act(() => result.current.selectPlan(1))

        fireEvent.keyDown(document.body, { key: 'Escape' })

        expect(result.current.selectedPlanId).toBe(1)
    })

    it('leaves an Escape another part of the page already handled', () => {
        const { result } = renderSelection()
        act(() => result.current.selectPlan(1))
        const event = new KeyboardEvent('keydown', {
            key: 'Escape',
            cancelable: true,
        })
        event.preventDefault()

        act(() => {
            document.dispatchEvent(event)
        })

        expect(result.current.selectedPlanId).toBe(1)
    })
})
