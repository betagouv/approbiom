const INTERACTIVE =
    'a, button, input, label, select, summary, textarea, [role="button"], [role="link"], [tabindex]'

/** Whether a click on a row picks it: not when a control in the row already
 * acted, nor when it ends selecting text, to copy it or have it read out. */
export function isRowPick(event: {
    target: EventTarget | null
    currentTarget: Element
}): boolean {
    // Within the row only: a scrolling area around may be focusable.
    const control =
        event.target instanceof Element
            ? event.target.closest(INTERACTIVE)
            : null
    if (control !== null && event.currentTarget.contains(control)) return false
    return !window.getSelection()?.toString()
}

/** A row's mouse and focus handlers that tell as it starts or stops being
 * hovered or focused: none without `onHover`. */
export function rowHoverHandlers(onHover?: (hovered: boolean) => void) {
    if (onHover === undefined) return {}
    return {
        onMouseEnter: () => onHover(true),
        onMouseLeave: () => onHover(false),
        onFocus: () => onHover(true),
        onBlur: () => onHover(false),
    }
}
