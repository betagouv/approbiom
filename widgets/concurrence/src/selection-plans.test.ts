import { describe, expect, it } from 'vitest'
import {
    keepShownPlans,
    selectPin,
    toggleAllPlans,
    togglePlan,
} from './selection-plans'

describe('togglePlan', () => {
    it('adds a plan that was not selected', () => {
        expect(togglePlan([1], 2)).toEqual([1, 2])
    })

    it('takes out a plan that was selected', () => {
        expect(togglePlan([1, 2], 1)).toEqual([2])
    })
})

describe('toggleAllPlans', () => {
    it('selects every shown plan when some are not', () => {
        expect(toggleAllPlans([2], [1, 2, 3])).toEqual([1, 2, 3])
    })

    it('selects none when every shown plan already is', () => {
        expect(toggleAllPlans([3, 1, 2], [1, 2, 3])).toEqual([])
    })

    it('selects none when no plan is shown', () => {
        expect(toggleAllPlans([], [])).toEqual([])
    })
})

describe('selectPin', () => {
    it('keeps only the plans of the pin', () => {
        expect(selectPin([3, 4], [1, 2])).toEqual([1, 2])
    })

    it('selects the whole pin when only part of it was', () => {
        expect(selectPin([1, 3], [1, 2])).toEqual([1, 2])
    })

    it('takes out the plans of the pin when they all were in', () => {
        expect(selectPin([1, 2, 3], [1, 2])).toEqual([3])
    })
})

describe('keepShownPlans', () => {
    it('takes out the plans the filters hide, in selection order', () => {
        expect(keepShownPlans([3, 1, 2], [1, 3])).toEqual([3, 1])
    })

    it('keeps the selection when every plan is still shown', () => {
        expect(keepShownPlans([1, 2], [1, 2, 3])).toEqual([1, 2])
    })
})
