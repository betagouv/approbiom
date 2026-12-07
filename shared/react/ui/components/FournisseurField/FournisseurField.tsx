import { useRef, useState } from 'react'
import Combobox, {
    type ComboboxHandle,
    type ComboboxMessage,
} from '@shared/react/ui/components/Combobox'
import type { Entreprise } from '@shared/core/domain/entities/entreprise'
import type { SiretLookup } from '@shared/core/application/services/find-entreprise-by-siret'
import {
    fournisseurEntreprise,
    fournisseurKey,
    normalizeFournisseur,
    SANS_SIRET,
    siretOf,
    type Fournisseur,
} from '@shared/core/domain/value-objects/fournisseur'
import { digitsOf, formatSiret } from '@shared/core/domain/value-objects/siret'
import { isNumericQuery } from './siret'
import NewFournisseurPanel from './NewFournisseurPanel'

export const FOURNISSEUR_NOT_GIVEN = 'Non renseigné'

export type FournisseurFieldProps = {
    entreprises: readonly Entreprise[]
    value: Fournisseur | undefined
    onChange: (fournisseur: Fournisseur | undefined) => void
    onCreate: (entreprise: Entreprise) => Promise<void>
    findEntrepriseBySiret: (siret: string) => Promise<SiretLookup>
    documentSupplier?: string
    message?: ComboboxMessage
}

export default function FournisseurField({
    entreprises: allEntreprises,
    value: givenValue,
    onChange,
    onCreate,
    findEntrepriseBySiret,
    documentSupplier = '',
    message,
}: FournisseurFieldProps) {
    const comboboxRef = useRef<ComboboxHandle>(null)
    const [creating, setCreating] = useState<{
        siret: string
        annuaireQuery: string
        denomination: string
    } | null>(null)
    const [created, setCreated] = useState<Entreprise | null>(null)
    const [chosenSansSiret, setChosenSansSiret] = useState<string | null>(null)
    const [cleared, setCleared] = useState(false)

    const value = normalizeFournisseur(givenValue)
    const siret = siretOf(value)
    // Shown as a choice of its own, so that it can be seen and cleared.
    const sansSiretOption =
        value?.type === SANS_SIRET
            ? {
                  value: fournisseurKey(value),
                  label: `${value.denomination} — sans SIRET`,
              }
            : undefined

    // Rows of the Entreprise table without a name cannot be told apart, and
    // may share a SIRET with a named one.
    const entreprises = allEntreprises.filter(({ denomination }) =>
        denomination.trim()
    )

    const options = [
        ...(sansSiretOption ? [sansSiretOption] : []),
        ...[...entreprises]
            .sort((a, b) => a.denomination.localeCompare(b.denomination, 'fr'))
            .map((entreprise) => ({
                value: entreprise.siret,
                label: `${entreprise.denomination} — ${entreprise.siret}`,
            })),
    ]

    const isKnownSiret = (query: string) =>
        isNumericQuery(query) &&
        entreprises.some(({ siret }) => siret === digitsOf(query))

    function closePanel() {
        setCreating(null)
        requestAnimationFrame(() => comboboxRef.current?.focus())
    }

    function choose(entreprise: Entreprise | undefined) {
        setCreated(null)
        setChosenSansSiret(null)
        setCleared(false)
        onChange(entreprise && fournisseurEntreprise(entreprise.siret))
    }

    function leaveEmpty() {
        setCleared(false)
        if (value !== undefined) choose(undefined)
    }

    const shownMessage: ComboboxMessage | undefined =
        created && created.siret === siret
            ? {
                  severity: 'valid',
                  text: `Fournisseur « ${created.denomination} » ajouté et sélectionné.`,
              }
            : value?.type === SANS_SIRET &&
                value.denomination === chosenSansSiret
              ? {
                    severity: 'valid',
                    text: `Fournisseur sans SIRET « ${value.denomination} » sélectionné.`,
                }
              : message

    return (
        <>
            <div
                onBlur={(event) => {
                    if (event.currentTarget.contains(event.relatedTarget))
                        return
                    if (
                        cleared &&
                        event.target instanceof HTMLInputElement &&
                        event.target.value.trim() === ''
                    )
                        leaveEmpty()
                }}
            >
                <Combobox
                    ref={comboboxRef}
                    label="Fournisseur"
                    hint="Recherchez par dénomination ou par SIRET. S'il n'existe pas, vous pouvez l'ajouter."
                    placeholder={FOURNISSEUR_NOT_GIVEN}
                    options={options}
                    value={
                        cleared
                            ? null
                            : (sansSiretOption?.value ?? siret ?? null)
                    }
                    onChange={(option) => {
                        if (option === null) {
                            setCleared(true)
                            return
                        }
                        if (option === sansSiretOption?.value) {
                            setCleared(false)
                            return
                        }

                        choose(
                            entreprises.find(
                                (entreprise) => entreprise.siret === option
                            )
                        )
                    }}
                    action={{
                        label: (query) =>
                            isNumericQuery(query)
                                ? `Ajouter le fournisseur avec le SIRET ${formatSiret(digitsOf(query).slice(0, 14))}`
                                : 'Ajouter un nouveau fournisseur',
                        hidden: isKnownSiret,
                        onActivate: (query) =>
                            setCreating(
                                isNumericQuery(query)
                                    ? {
                                          siret: digitsOf(query).slice(0, 14),
                                          annuaireQuery: documentSupplier,
                                          denomination: documentSupplier,
                                      }
                                    : {
                                          siret: '',
                                          annuaireQuery:
                                              query || documentSupplier,
                                          denomination:
                                              documentSupplier.trim() || query,
                                      }
                            ),
                    }}
                    message={shownMessage}
                />
            </div>
            {creating && (
                <NewFournisseurPanel
                    initialSiret={creating.siret}
                    annuaireQuery={creating.annuaireQuery}
                    entreprises={entreprises}
                    findEntrepriseBySiret={findEntrepriseBySiret}
                    onCreate={async (entreprise) => {
                        await onCreate(entreprise)
                        choose(entreprise)
                        setCreated(entreprise)
                        closePanel()
                    }}
                    onSelectExisting={(entreprise) => {
                        choose(entreprise)
                        closePanel()
                    }}
                    onClose={closePanel}
                    initialDenomination={creating.denomination}
                    denominationFromDocument={documentSupplier.trim() !== ''}
                    onSelectSansSiret={(fournisseur) => {
                        setCreated(null)
                        setCleared(false)
                        setChosenSansSiret(
                            fournisseur.type === SANS_SIRET
                                ? fournisseur.denomination
                                : null
                        )
                        onChange(fournisseur)
                        closePanel()
                    }}
                />
            )}
        </>
    )
}
