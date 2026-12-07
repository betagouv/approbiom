import '@gouvfr/dsfr/dist/component/form/form.main.min.css'
import '@gouvfr/dsfr/dist/component/radio/radio.main.min.css'

import { useId } from 'react'

export type InlineRadiosProps<T extends string> = {
    legend: string
    options: readonly { value: T; label: string }[]
    value: T
    onChange: (value: T) => void
    className?: string
}

export default function InlineRadios<T extends string>({
    legend,
    options,
    value,
    onChange,
    className,
}: InlineRadiosProps<T>) {
    const id = useId()

    return (
        <fieldset
            className={`fr-fieldset${className ? ` ${className}` : ''}`}
            aria-labelledby={`${id}-legend`}
        >
            <legend
                id={`${id}-legend`}
                className="fr-fieldset__legend--regular fr-fieldset__legend"
            >
                {legend}
            </legend>
            {options.map((option) => (
                <div
                    key={option.value}
                    className="fr-fieldset__element fr-fieldset__element--inline"
                >
                    <div className="fr-radio-group">
                        <input
                            type="radio"
                            id={`${id}-${option.value}`}
                            name={id}
                            checked={option.value === value}
                            onChange={() => onChange(option.value)}
                        />
                        <label
                            className="fr-label"
                            htmlFor={`${id}-${option.value}`}
                        >
                            {option.label}
                        </label>
                    </div>
                </div>
            ))}
        </fieldset>
    )
}
