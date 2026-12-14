import '@gouvfr/dsfr/dist/component/radio/radio.main.min.css'
import './SelectionRadio.css'

export type SelectionRadioProps = {
    id: string
    /** Shared by the radios of one table: one checked at a time. */
    name: string
    checked: boolean
    /** Read by screen readers only: the radio stands alone in its cell. */
    label: string
    onChange: (checked: boolean) => void
}

/** Selects one row of a table, or none: checked again, it unchecks. */
export default function SelectionRadio({
    id,
    name,
    checked,
    label,
    onChange,
}: SelectionRadioProps) {
    return (
        <div className="fr-radio-group fr-radio-group--sm shared-selection-radio">
            <input
                type="radio"
                id={id}
                name={name}
                checked={checked}
                onChange={(event) => onChange(event.target.checked)}
                // A checked radio fires no change: clicked again, it unchecks
                // by hand.
                onClick={checked ? () => onChange(false) : undefined}
            />
            <label className="fr-label" htmlFor={id}>
                {/* The radio is drawn on the label: only its text goes, kept
                    for screen readers. */}
                <span className="fr-sr-only">{label}</span>
            </label>
        </div>
    )
}
