import type { ReactNode } from 'react'

export type ToggleProps = {
    // A node, so that a visually hidden part can tell several toggles apart.
    label: ReactNode
    description?: string
    checked: boolean
    onChange: (checked: boolean) => void
    disabled?: boolean
    // DSFR's `fr-toggle--label-left`.
    labelLeft?: boolean
    // Draws « Activé » / « Désactivé » beside the switch.
    showState?: boolean
}
