import type { PlanConcurrence } from './load-concurrence'

export type PlanId = PlanConcurrence['id']

/** Adds the plan, or takes it out when it was in. */
export function togglePlan(
    selection: readonly PlanId[],
    planId: PlanId
): PlanId[] {
    return selection.includes(planId)
        ? selection.filter((id) => id !== planId)
        : [...selection, planId]
}

/** Every shown plan, or none when they all already are. */
export function toggleAllPlans(
    selection: readonly PlanId[],
    shownPlanIds: readonly PlanId[]
): PlanId[] {
    const allSelected =
        shownPlanIds.length > 0 &&
        shownPlanIds.every((id) => selection.includes(id))

    return allSelected ? [] : [...shownPlanIds]
}

/**
 * A pin stands for the plans of one commune: clicking it keeps only them, or
 * takes them out when they all already were in.
 */
export function selectPin(
    selection: readonly PlanId[],
    pinPlanIds: readonly PlanId[]
): PlanId[] {
    const allSelected =
        pinPlanIds.length > 0 &&
        pinPlanIds.every((id) => selection.includes(id))

    return allSelected
        ? selection.filter((id) => !pinPlanIds.includes(id))
        : [...pinPlanIds]
}

/** Takes out the plans the filters no longer show. */
export function keepShownPlans(
    selection: readonly PlanId[],
    shownPlanIds: readonly PlanId[]
): PlanId[] {
    return selection.filter((id) => shownPlanIds.includes(id))
}
