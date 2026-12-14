import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Commune } from '@shared/core/domain/value-objects/commune'

type CodeCommune = Commune['codeInsee']

export type LocatedPlan<Id> = {
    id: Id
    communeDeSituation: CodeCommune | null
}

export type PlanSelection<Id> = {
    /** Checked in the table: one plan at a time. */
    selectedPlanId: Id | undefined
    /** Its pin pressed: the commune picked, or that of the plan checked when
     * it is the commune's only one. A click on the pin releases either. */
    pressedCommune: CodeCommune | null
    /** The plan checked, or every plan of the commune picked. */
    selectedPlanIds: readonly Id[]
    /** Those hovered, in the table or on the map: their pins enlarged. */
    hoveredPlanIds: readonly Id[]
    /** Those hovered, else those selected: in pink on the map, their rows
     * tinted. */
    highlightedPlanIds: readonly Id[]
    /** A new object each time a plan is checked or a pin picked, even the
     * same: the map zooms on their pin. */
    zoomOn: Readonly<{ planIds: readonly Id[] }> | undefined
    /** Checks the plan, or none. */
    selectPlan: (planId: Id | undefined) => void
    /** Picks every plan of the commune, or none when they were the selection;
     * checks the commune's only plan, or none when it was checked. True when
     * it selects. */
    selectCommune: (codeCommune: CodeCommune) => boolean
    /** As a row starts or stops being hovered or focused. */
    hoverPlan: (planId: Id, hovered: boolean) => void
    /** As a pin starts or stops being hovered or focused. */
    hoverCommune: (codeCommune: CodeCommune, hovered: boolean) => void
}

/** What a table selecting through this hook says of it. */
export const PLAN_SELECTION_HINT =
    'Sélectionnez un plan pour voir ses provenances sur la carte. Échap pour désélectionner.'

/** The name of its selection column. */
export const PLAN_SELECTION_COLUMN = 'Sélection (un plan à la fois)'

const NO_PLAN_IDS: readonly never[] = []

/**
 * One plan checked in a table, or the plans of one pin picked on the map.
 * Escape releases them, and so do the filters as they hide them.
 *
 * @param plans Those shown, memoized: a hover ends when they change.
 * @param listening Whether Escape releases the selection: not while hidden.
 */
export function usePlanSelection<Id>(
    plans: readonly LocatedPlan<Id>[],
    listening = true
): PlanSelection<Id> {
    const [selection, setSelection] = useState<
        | { kind: 'plan'; planId: Id }
        | { kind: 'commune'; codeCommune: CodeCommune }
        | null
    >(null)

    const getPlanIdsOf = useCallback(
        (codeCommune: CodeCommune) =>
            plans
                .filter(
                    ({ communeDeSituation }) =>
                        communeDeSituation === codeCommune
                )
                .map(({ id }) => id),
        [plans]
    )

    const selectedPlanIds = useMemo(() => {
        if (selection === null) return []
        if (selection.kind === 'commune')
            return getPlanIdsOf(selection.codeCommune)
        return plans.some(({ id }) => id === selection.planId)
            ? [selection.planId]
            : []
    }, [selection, plans, getPlanIdsOf])

    // What the filters hide leaves the selection for good: it comes back
    // unselected. Adjusted while rendering, as React's docs advise over an
    // effect, so no frame shows the stale selection.
    if (selection !== null && selectedPlanIds.length === 0) {
        setSelection(null)
    }

    const [zoomed, setZoomed] = useState<{ planIds: readonly Id[] }>()

    const selectPlan = useCallback((planId: Id | undefined) => {
        if (planId === undefined) {
            setSelection(null)
            return
        }
        setSelection({ kind: 'plan', planId })
        setZoomed({ planIds: [planId] })
    }, [])

    const pressedCommune = useMemo(() => {
        if (selection === null) return null
        if (selection.kind === 'commune') return selection.codeCommune
        const checked = plans.find(({ id }) => id === selection.planId)
        if (checked === undefined || checked.communeDeSituation === null)
            return null
        return getPlanIdsOf(checked.communeDeSituation).length === 1
            ? checked.communeDeSituation
            : null
    }, [selection, plans, getPlanIdsOf])

    const selectCommune = useCallback(
        (codeCommune: CodeCommune) => {
            if (pressedCommune === codeCommune) {
                setSelection(null)
                return false
            }
            const planIds = getPlanIdsOf(codeCommune)
            // As a click on its row would.
            if (planIds.length === 1) {
                selectPlan(planIds[0])
                return true
            }
            setSelection({ kind: 'commune', codeCommune })
            setZoomed({ planIds })
            return true
        },
        [pressedCommune, getPlanIdsOf, selectPlan]
    )

    const hasSelection = selection !== null
    useEffect(() => {
        if (!hasSelection || !listening) return

        const onEscape = (event: KeyboardEvent) => {
            // Left to a filter's list, the search's suggestions or a pin's
            // label, which mark the Escape that closes them.
            if (event.key !== 'Escape' || event.defaultPrevented) return
            // In a text field, Escape clears it: one undoing at a time.
            if (
                event.target instanceof Element &&
                event.target.matches(
                    'input:not([type="radio"], [type="checkbox"]), textarea'
                )
            )
                return
            setSelection(null)
        }
        document.addEventListener('keydown', onEscape)
        return () => document.removeEventListener('keydown', onEscape)
    }, [hasSelection, listening])

    // Shown in place of the selection while it lasts. Keyed by what is
    // hovered, so the end of one hover does not cut short the next.
    const [hovered, setHovered] = useState<{
        key: string
        planIds: readonly Id[]
        plans: readonly LocatedPlan<Id>[]
    } | null>(null)
    const hover = useCallback(
        (key: string, planIds: readonly Id[], isHovered: boolean) =>
            setHovered((current) =>
                isHovered
                    ? { key, planIds, plans }
                    : current?.key === key
                      ? null
                      : current
            ),
        [plans]
    )

    const hoverPlan = useCallback(
        (planId: Id, isHovered: boolean) =>
            hover(`plan-${String(planId)}`, [planId], isHovered),
        [hover]
    )

    const hoverCommune = useCallback(
        (codeCommune: CodeCommune, isHovered: boolean) =>
            hover(
                `commune-${codeCommune}`,
                getPlanIdsOf(codeCommune),
                isHovered
            ),
        [hover, getPlanIdsOf]
    )

    // Rows that change under the pointer send no mouseleave: a hover ends
    // with the plans it began on.
    const hoveredPlanIds =
        hovered !== null && hovered.plans === plans ? hovered.planIds : null

    return {
        selectedPlanId:
            selection?.kind === 'plan' ? selectedPlanIds[0] : undefined,
        pressedCommune,
        selectedPlanIds,
        hoveredPlanIds: hoveredPlanIds ?? NO_PLAN_IDS,
        highlightedPlanIds: hoveredPlanIds ?? selectedPlanIds,
        zoomOn: selection === null ? undefined : zoomed,
        selectPlan,
        selectCommune,
        hoverPlan,
        hoverCommune,
    }
}
