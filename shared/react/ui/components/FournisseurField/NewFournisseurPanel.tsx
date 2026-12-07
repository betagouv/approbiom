import './NewFournisseurPanel.css'
import '@gouvfr/dsfr/dist/component/form/form.main.min.css'
import '@gouvfr/dsfr/dist/component/input/input.main.min.css'
import '@gouvfr/dsfr/dist/component/button/button.main.min.css'
import '@gouvfr/dsfr/dist/component/link/link.main.min.css'
import '@gouvfr/dsfr/dist/component/radio/radio.main.min.css'
import '@gouvfr/dsfr/dist/utility/icons/icons-system/icons-system.main.min.css'
import '@gouvfr/dsfr/dist/utility/icons/icons-arrows/icons-arrows.main.min.css'

import { useEffect, useId, useRef, useState } from 'react'
import type { Entreprise } from '@shared/core/domain/entities/entreprise'
import {
    fournisseurSansSiret,
    type Fournisseur,
} from '@shared/core/domain/value-objects/fournisseur'
import Select from '@shared/react/ui/components/Select'
import { annuaireSearchUrl } from '@shared/infrastructure/referentiel-entreprise/annuaire-entreprises'
import type { SiretLookup } from '@shared/core/application/services/find-entreprise-by-siret'
import { digitsOf } from '@shared/core/domain/value-objects/siret'
import { checkSiret } from './siret'

type LookupResult = SiretLookup | { status: 'error' }

const FRANCE = 'france'
const ETRANGER = 'etranger'
type Pays = typeof FRANCE | typeof ETRANGER

const PAYS_OPTIONS = [
    { value: FRANCE, label: 'France' },
    { value: ETRANGER, label: 'Étranger' },
] as const satisfies readonly { value: Pays; label: string }[]

export type SansSiretChoice = {
    initialDenomination: string
    onSelect: (fournisseur: Fournisseur) => void
}

export type NewFournisseurPanelProps = {
    initialSiret: string
    annuaireQuery: string
    entreprises: readonly Entreprise[]
    findEntrepriseBySiret: (siret: string) => Promise<SiretLookup>
    onCreate: (entreprise: Entreprise) => Promise<void>
    onSelectExisting: (entreprise: Entreprise) => void
    onClose: () => void
    /** Given, a foreign fournisseur can also be taken by its dénomination. */
    sansSiret?: SansSiretChoice
}

export default function NewFournisseurPanel({
    initialSiret,
    annuaireQuery,
    entreprises,
    findEntrepriseBySiret,
    onCreate,
    onSelectExisting,
    onClose,
    sansSiret,
}: NewFournisseurPanelProps) {
    const id = useId()
    const ids = {
        legend: `${id}-legend`,
        siret: `${id}-siret`,
        count: `${id}-siret-count`,
        siretMessages: `${id}-siret-messages`,
        denomination: `${id}-denomination`,
        denominationMessages: `${id}-denomination-messages`,
        siretChoiceLegend: `${id}-siret-choice-legend`,
        withSiret: `${id}-with-siret`,
        withoutSiret: `${id}-without-siret`,
        sansSiretDenomination: `${id}-sans-siret-denomination`,
        sansSiretMessages: `${id}-sans-siret-messages`,
    }

    const siretRef = useRef<HTMLInputElement>(null)
    const [siret, setSiret] = useState(initialSiret)
    const [touched, setTouched] = useState(false)
    const [addTried, setAddTried] = useState(false)
    const [creationFailed, setCreationFailed] = useState(false)
    // One answer per SIRET: an answer for a SIRET since changed stays here,
    // unused, rather than showing against the new one.
    const [results, setResults] = useState<Record<string, LookupResult>>({})
    const requested = useRef(new Set<string>())

    const sansSiretRef = useRef<HTMLInputElement>(null)
    const [pays, setPays] = useState<Pays>(FRANCE)
    const [withSiret, setWithSiret] = useState(true)
    const [denomination, setDenomination] = useState(
        sansSiret?.initialDenomination ?? ''
    )
    const [denominationTried, setDenominationTried] = useState(false)
    const takesSansSiret =
        sansSiret !== undefined && pays === ETRANGER && !withSiret

    const check = checkSiret(siret, entreprises)
    const current = check.ok ? check.siret : null
    const result = current === null ? undefined : results[current]
    const status = current === null ? 'idle' : (result?.status ?? 'loading')

    useEffect(() => {
        siretRef.current?.focus()
    }, [])

    useEffect(() => {
        if (current === null || requested.current.has(current)) return

        requested.current.add(current)
        findEntrepriseBySiret(current).then(
            (found) =>
                setResults((previous) => ({ ...previous, [current]: found })),
            () =>
                setResults((previous) => ({
                    ...previous,
                    [current]: { status: 'error' },
                }))
        )
    }, [current, results, findEntrepriseBySiret])

    function retry() {
        if (current === null) return

        requested.current.delete(current)
        setResults((previous) => {
            const others = { ...previous }
            delete others[current]
            return others
        })
    }

    function addSansSiret(choice: SansSiretChoice) {
        const fournisseur = fournisseurSansSiret(denomination)
        if (!fournisseur) {
            setDenominationTried(true)
            sansSiretRef.current?.focus()
            return
        }

        choice.onSelect(fournisseur)
    }

    async function add() {
        if (sansSiret && takesSansSiret) {
            addSansSiret(sansSiret)
            return
        }
        if (!check.ok) {
            setTouched(true)
            siretRef.current?.focus()
            return
        }
        if (result?.status !== 'found') {
            setAddTried(true)
            return
        }

        setCreationFailed(false)
        try {
            await onCreate({
                siret: check.siret,
                denomination: result.denomination,
            })
        } catch {
            setCreationFailed(true)
        }
    }

    const siretError =
        !check.ok && (check.immediate || touched) ? check.error : null
    const duplicate = check.ok ? undefined : check.duplicate

    const denominationMessage =
        status === 'loading'
            ? addTried
                ? {
                      severity: 'error',
                      text: 'La dénomination doit être trouvée pour ajouter le fournisseur.',
                  }
                : {
                      severity: 'info',
                      text: 'Recherche de la dénomination en cours…',
                  }
            : status === 'found'
              ? { severity: 'valid', text: 'Établissement trouvé.' }
              : status === 'notfound'
                ? {
                      severity: 'error',
                      text: 'Aucun établissement actif trouvé pour ce SIRET. Vérifiez le numéro.',
                  }
                : status === 'error'
                  ? {
                        severity: 'error',
                        text: 'Le service de recherche est momentanément indisponible.',
                    }
                  : null
    const denominationInError =
        status === 'notfound' ||
        status === 'error' ||
        denominationMessage?.severity === 'error'

    const siretState = siretError
        ? 'error'
        : status === 'found'
          ? 'valid'
          : null

    return (
        <fieldset
            className="new-fournisseur"
            aria-labelledby={ids.legend}
            onKeyDown={(event) => {
                if (event.key !== 'Escape') return

                event.preventDefault()
                event.stopPropagation()
                onClose()
            }}
        >
            <legend id={ids.legend} className="fr-h6 new-fournisseur__legend">
                Nouveau fournisseur
            </legend>

            {sansSiret && (
                <div className="new-fournisseur__pays">
                    <Select
                        label="Pays du fournisseur"
                        options={PAYS_OPTIONS}
                        value={pays}
                        onChange={(chosen) => {
                            setPays(chosen)
                            setWithSiret(true)
                        }}
                    />
                </div>
            )}

            {sansSiret && pays === ETRANGER && (
                <fieldset
                    className="fr-fieldset new-fournisseur__siret-choice"
                    aria-labelledby={ids.siretChoiceLegend}
                >
                    <legend
                        id={ids.siretChoiceLegend}
                        className="fr-fieldset__legend--regular fr-fieldset__legend"
                    >
                        Le fournisseur a-t-il un SIRET ?
                    </legend>
                    <div className="fr-fieldset__element fr-fieldset__element--inline">
                        <div className="fr-radio-group">
                            <input
                                type="radio"
                                id={ids.withSiret}
                                name={ids.siretChoiceLegend}
                                checked={withSiret}
                                onChange={() => setWithSiret(true)}
                            />
                            <label className="fr-label" htmlFor={ids.withSiret}>
                                Avec SIRET
                            </label>
                        </div>
                    </div>
                    <div className="fr-fieldset__element fr-fieldset__element--inline">
                        <div className="fr-radio-group">
                            <input
                                type="radio"
                                id={ids.withoutSiret}
                                name={ids.siretChoiceLegend}
                                checked={!withSiret}
                                onChange={() => setWithSiret(false)}
                            />
                            <label
                                className="fr-label"
                                htmlFor={ids.withoutSiret}
                            >
                                Sans SIRET
                            </label>
                        </div>
                    </div>
                </fieldset>
            )}

            {takesSansSiret ? (
                <div
                    className={`fr-input-group${denominationTried && !denomination.trim() ? ' fr-input-group--error' : ''}`}
                >
                    <label
                        className="fr-label"
                        htmlFor={ids.sansSiretDenomination}
                    >
                        Dénomination
                        <span className="fr-hint-text">
                            Pré-remplie avec le fournisseur lu dans le document.
                            Vérifiez-la.
                        </span>
                    </label>
                    <input
                        ref={sansSiretRef}
                        id={ids.sansSiretDenomination}
                        className={`fr-input${denominationTried && !denomination.trim() ? ' fr-input--error' : ''}`}
                        type="text"
                        autoComplete="off"
                        aria-invalid={denominationTried && !denomination.trim()}
                        aria-describedby={ids.sansSiretMessages}
                        value={denomination}
                        onChange={(event) =>
                            setDenomination(event.target.value)
                        }
                        onKeyDown={(event) => {
                            if (event.key !== 'Enter') return

                            event.preventDefault()
                            void add()
                        }}
                    />
                    <div
                        className="fr-messages-group"
                        id={ids.sansSiretMessages}
                        aria-live="polite"
                    >
                        {denominationTried && !denomination.trim() && (
                            <p className="fr-message fr-message--error">
                                Renseignez la dénomination du fournisseur.
                            </p>
                        )}
                    </div>
                </div>
            ) : (
                <>
                    <div
                        className={`fr-input-group${siretState ? ` fr-input-group--${siretState}` : ''}`}
                    >
                        <label className="fr-label" htmlFor={ids.siret}>
                            SIRET
                            <span className="fr-hint-text">
                                14 chiffres, figurant sur le Kbis ou l&apos;avis
                                de situation Insee. Exemple : 123 456 789 00012
                            </span>
                        </label>
                        <p className="fr-text--sm new-fournisseur__help">
                            Vous ne le connaissez pas ?{' '}
                            <a
                                className="fr-link"
                                href={annuaireSearchUrl(annuaireQuery)}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={`Chercher « ${annuaireQuery} » sur l'Annuaire des Entreprises - nouvelle fenêtre`}
                            >
                                Chercher sur l&apos;Annuaire des Entreprises
                            </a>
                        </p>
                        <input
                            ref={siretRef}
                            id={ids.siret}
                            className={`fr-input${siretState ? ` fr-input--${siretState}` : ''}`}
                            type="text"
                            inputMode="numeric"
                            autoComplete="off"
                            spellCheck={false}
                            maxLength={17}
                            aria-invalid={siretError !== null}
                            aria-describedby={`${ids.count} ${ids.siretMessages}`}
                            value={siret}
                            onChange={(event) => {
                                setSiret(event.target.value)
                                setAddTried(false)
                                setCreationFailed(false)
                            }}
                            onBlur={() => {
                                if (digitsOf(siret)) setTouched(true)
                            }}
                            onKeyDown={(event) => {
                                if (event.key !== 'Enter') return

                                event.preventDefault()
                                void add()
                            }}
                        />
                        {/* Outside the live region: it would be read at every key. */}
                        <p
                            id={ids.count}
                            className="fr-text--xs new-fournisseur__count"
                        >
                            {digitsOf(siret).replace(/\D/g, '').length} / 14
                            chiffres
                        </p>
                        <div
                            className="fr-messages-group"
                            id={ids.siretMessages}
                            aria-live="polite"
                        >
                            {siretError && (
                                <p className="fr-message fr-message--error">
                                    {siretError}
                                </p>
                            )}
                        </div>
                        {duplicate && (
                            <button
                                type="button"
                                className="fr-btn fr-btn--tertiary fr-btn--sm fr-btn--icon-left fr-icon-arrow-right-line new-fournisseur__shortcut"
                                onClick={() => onSelectExisting(duplicate)}
                            >
                                Sélectionner « {duplicate.denomination} »
                            </button>
                        )}
                    </div>

                    <div
                        className={`fr-input-group${denominationInError ? ' fr-input-group--error' : status === 'found' ? ' fr-input-group--valid' : ''}`}
                    >
                        <label className="fr-label" htmlFor={ids.denomination}>
                            Dénomination
                            <span className="fr-hint-text">
                                Renseignée automatiquement à partir du SIRET
                                (annuaire des entreprises).
                            </span>
                        </label>
                        <input
                            id={ids.denomination}
                            className="fr-input new-fournisseur__denomination"
                            type="text"
                            readOnly
                            aria-readonly="true"
                            aria-describedby={ids.denominationMessages}
                            value={
                                result?.status === 'found'
                                    ? result.denomination
                                    : ''
                            }
                            placeholder={
                                status === 'loading' ? 'Recherche…' : undefined
                            }
                        />
                        <div
                            className="fr-messages-group"
                            id={ids.denominationMessages}
                            aria-live="polite"
                        >
                            {denominationMessage && (
                                <p
                                    className={`fr-message fr-message--${denominationMessage.severity}`}
                                >
                                    {denominationMessage.text}
                                </p>
                            )}
                        </div>
                        {status === 'error' && (
                            <button
                                type="button"
                                className="fr-btn fr-btn--tertiary fr-btn--sm fr-btn--icon-left fr-icon-refresh-line new-fournisseur__shortcut"
                                onClick={retry}
                            >
                                Réessayer
                            </button>
                        )}
                    </div>
                </>
            )}

            {creationFailed && (
                <p className="fr-message fr-message--error" role="alert">
                    Le fournisseur n&apos;a pas pu être ajouté. Réessayez.
                </p>
            )}

            <ul className="fr-btns-group fr-btns-group--inline-sm fr-btns-group--sm new-fournisseur__actions">
                <li>
                    <button
                        type="button"
                        className="fr-btn"
                        onClick={() => void add()}
                    >
                        Ajouter le fournisseur
                    </button>
                </li>
                <li>
                    <button
                        type="button"
                        className="fr-btn fr-btn--tertiary"
                        onClick={onClose}
                    >
                        Annuler
                    </button>
                </li>
            </ul>
        </fieldset>
    )
}
