/** WCAG 2.3.3: the user asked for no animation. */
export function prefersReducedMotion(): boolean {
    // jsdom has no matchMedia.
    return (
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
    )
}
