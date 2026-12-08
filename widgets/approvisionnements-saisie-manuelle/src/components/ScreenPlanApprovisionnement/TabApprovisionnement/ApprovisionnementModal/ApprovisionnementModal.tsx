import './ApprovisionnementModal.css'
import '@gouvfr/dsfr/dist/component/form/form.main.min.css'
import '@gouvfr/dsfr/dist/component/input/input.main.min.css'
import '@gouvfr/dsfr/dist/component/button/button.main.min.css'
import '@gouvfr/dsfr/dist/utility/icons/icons-system/icons-system.main.min.css'

import { useId, useState } from 'react'
import Alert from '@shared/react/ui/components/Alert'
import Modal from '@shared/react/ui/components/Modal'
import Select from '@shared/react/ui/components/Select'
import ProvenanceEditor from '@shared/react/ui/components/ProvenanceEditor'
import type { Entreprise } from '@shared/core/domain/entities/entreprise'
import type { Pays } from '@shared/core/domain/value-objects/pays'
import type { Referentiels } from '../../../../referentiels'
import {
    missingFields,
    parseTonnage,
    toEditableFields,
    type ApprovisionnementForm,
    type EditableFields,
} from '../../../../approvisionnement-form'
import type { SiretLookup } from '@shared/core/application/services/find-entreprise-by-siret'
import FournisseurField from '@shared/react/ui/components/FournisseurField'

export type ApprovisionnementModalProps = Referentiels & {
    pays: readonly Pays[]
    title: string
    /** Given the number of approvisionnements the form will save. */
    submitLabel: (count: number) => string
    initial: ApprovisionnementForm
    failureMessage: (error: unknown) => string
    onSubmit: (fields: EditableFields[]) => Promise<void>
    onClose: () => void
    onCreateEntreprise: (entreprise: Entreprise) => Promise<void>
    findEntrepriseBySiret: (siret: string) => Promise<SiretLookup>
}

export default function ApprovisionnementModal({
    entreprises,
    ressources,
    departementsByRegion,
    pays,
    title,
    submitLabel,
    initial,
    failureMessage,
    onSubmit,
    onClose,
    onCreateEntreprise,
    findEntrepriseBySiret,
}: ApprovisionnementModalProps) {
    const tonnageId = useId()
    const [form, setForm] = useState(initial)
    const [tonnageTouched, setTonnageTouched] = useState(false)
    const [saving, setSaving] = useState(false)
    const [failure, setFailure] = useState<string | null>(null)

    const set = (changes: Partial<ApprovisionnementForm>) =>
        setForm((previous) => ({ ...previous, ...changes }))

    const ressourceOptions = ressources.map(({ code, title }) => ({
        value: code,
        label: `${code} · ${title}`,
    }))

    const fields = toEditableFields(form)
    const tonnage = parseTonnage(form.tonnage)
    const tonnageInvalid =
        (tonnageTouched || form.tonnage.trim() !== '') && tonnage === null
    const missing = missingFields(form)

    async function submit() {
        if (!fields) return

        setSaving(true)
        setFailure(null)
        try {
            await onSubmit(fields)
        } catch (error) {
            setFailure(failureMessage(error))
            setSaving(false)
        }
    }

    return (
        <Modal
            open
            onClose={onClose}
            title={title}
            size="lg"
            actions={
                <ul className="fr-btns-group fr-btns-group--right fr-btns-group--inline-reverse fr-btns-group--inline-lg fr-btns-group--icon-left">
                    <li>
                        <button
                            type="button"
                            className="fr-btn fr-icon-check-line"
                            disabled={!fields || saving}
                            onClick={() => void submit()}
                        >
                            {submitLabel(form.distribution.length)}
                        </button>
                    </li>
                    <li>
                        <button
                            type="button"
                            className="fr-btn fr-btn--secondary"
                            onClick={onClose}
                        >
                            Annuler
                        </button>
                    </li>
                </ul>
            }
        >
            <div className="approvisionnement-modal">
                {failure && (
                    <Alert severity="error" size="sm">
                        {failure}
                    </Alert>
                )}

                <div>
                    <FournisseurField
                        entreprises={entreprises}
                        value={form.fournisseur}
                        onChange={(fournisseur) => set({ fournisseur })}
                        onCreate={onCreateEntreprise}
                        findEntrepriseBySiret={findEntrepriseBySiret}
                    />
                </div>
                <div className="approvisionnement-modal__row">
                    <div className="approvisionnement-modal__ressource">
                        <Select
                            label="Ressource"
                            description="Obligatoire"
                            placeholder="Choisir une ressource"
                            options={ressourceOptions}
                            value={form.ressource}
                            onChange={(ressource) => set({ ressource })}
                        />
                    </div>
                    <div
                        className={`fr-input-group fr-mb-0 approvisionnement-modal__tonnage${tonnageInvalid ? ' fr-input-group--error' : ''}`}
                    >
                        <label className="fr-label" htmlFor={tonnageId}>
                            Tonnage total (t MV/an)
                            <span className="fr-hint-text">Obligatoire</span>
                        </label>
                        <input
                            id={tonnageId}
                            className={`fr-input approvisionnement-modal__number${tonnageInvalid ? ' fr-input--error' : ''}`}
                            inputMode="decimal"
                            value={form.tonnage}
                            aria-describedby={
                                tonnageInvalid
                                    ? `${tonnageId}-message`
                                    : undefined
                            }
                            onChange={(event) =>
                                set({ tonnage: event.target.value })
                            }
                            onBlur={() => setTonnageTouched(true)}
                        />
                        {tonnageInvalid && (
                            <div
                                className="fr-messages-group"
                                id={`${tonnageId}-message`}
                            >
                                <p className="fr-message fr-message--error">
                                    Saisissez un tonnage supérieur ou égal à 0.
                                </p>
                            </div>
                        )}
                    </div>
                </div>

                <fieldset className="fr-fieldset fr-mb-0 approvisionnement-modal__repartition">
                    <legend className="fr-fieldset__legend fr-text--regular fr-text--sm fr-p-0 fr-mb-1w">
                        Répartition par provenance
                    </legend>
                    <ProvenanceEditor
                        distribution={form.distribution}
                        tonnage={tonnage ?? 0}
                        departementsByRegion={departementsByRegion}
                        pays={pays}
                        emptyMessage="Ajoutez au moins une provenance."
                        onChange={(distribution) => set({ distribution })}
                    />
                </fieldset>

                {missing.length > 0 && (
                    <p className="fr-text--sm fr-m-0 approvisionnement-modal__mention">
                        Pour enregistrer, renseignez {missing.join(', ')}.
                    </p>
                )}
            </div>
        </Modal>
    )
}
