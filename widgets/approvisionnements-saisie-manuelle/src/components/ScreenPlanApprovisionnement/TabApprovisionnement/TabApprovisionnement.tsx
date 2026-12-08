import './TabApprovisionnement.css'
import '@gouvfr/dsfr/dist/component/button/button.main.min.css'
import '@gouvfr/dsfr/dist/utility/icons/icons-system/icons-system.main.min.css'
import '@gouvfr/dsfr/dist/utility/icons/icons-design/icons-design.main.min.css'
import '@gouvfr/dsfr/dist/utility/icons/icons-business/icons-business.main.min.css'

import { useState } from 'react'
import Alert from '@shared/react/ui/components/Alert'
import Badge from '@shared/react/ui/components/Badge'
import DataTable, { type Column } from '@shared/react/ui/components/DataTable'
import type { Approvisionnement } from '@shared/core/domain/entities/approvisionnement'
import type { Attachment } from '@shared/core/domain/entities/attachment'
import type { Entreprise } from '@shared/core/domain/entities/entreprise'
import type { Pays } from '@shared/core/domain/value-objects/pays'
import {
    toApprovisionnementRows,
    type ApprovisionnementRow,
} from '../../../approvisionnement-rows'
import type { Referentiels } from '../../../referentiels'
import {
    EMPTY_FORM,
    toForm,
    type EditableFields,
} from '../../../approvisionnement-form'
import type { SiretLookup } from '@shared/core/application/services/find-entreprise-by-siret'
import { FOURNISSEUR_NOT_GIVEN } from '@shared/react/ui/components/FournisseurField'
import { OtherProvenancesNotCreatedError } from '../../usePlanData'
import EmptyPlan from '../EmptyPlan'
import ApprovisionnementModal from './ApprovisionnementModal'
import DeleteApprovisionnementModal from './DeleteApprovisionnementModal'
import { formatNumber, plural } from '@shared/react/format'

const DATA_COLUMNS: readonly Column<ApprovisionnementRow>[] = [
    {
        id: 'controle',
        header: 'Contrôle',
        render: ({ duplicate }) =>
            duplicate ? (
                <Badge size="sm" status="error">
                    Doublon {duplicate}
                </Badge>
            ) : (
                <Badge size="sm" status="success">
                    Pas de doublon
                </Badge>
            ),
    },
    {
        id: 'fournisseur',
        header: 'Fournisseur',
        render: ({ fournisseur }) =>
            fournisseur ?? (
                <span className="tab-approvisionnement__mention">
                    {FOURNISSEUR_NOT_GIVEN}
                </span>
            ),
    },
    { id: 'ressource', header: 'Ressource', render: (row) => row.ressource },
    {
        id: 'provenance',
        header: 'Provenance',
        render: ({ provenance, hypothese }) => (
            <div className="tab-approvisionnement__provenance">
                {provenance}
                {hypothese && (
                    <Badge size="sm" status="warning">
                        Hypothèse
                    </Badge>
                )}
            </div>
        ),
    },
    {
        id: 'tonnage',
        header: (
            <span className="tab-approvisionnement__number">
                Tonnage (t MV/an)
            </span>
        ),
        render: ({ tonnage }) => (
            <span className="tab-approvisionnement__number">
                {formatNumber(tonnage)}
            </span>
        ),
    },
    {
        id: 'commentaire',
        header: 'Commentaire',
        render: ({ commentaire }) => (
            <span className="tab-approvisionnement__commentaire">
                {commentaire}
            </span>
        ),
    },
    {
        id: 'source',
        header: 'Source',
        render: ({ source }) =>
            source === null ? (
                <span className="tab-approvisionnement__mention">
                    Saisie manuelle
                </span>
            ) : (
                <span className="tab-approvisionnement__source">{source}</span>
            ),
    },
]

// Announced after an action: otherwise every row's buttons read the same.
const describe = ({
    fournisseur,
    ressource,
    provenance,
}: ApprovisionnementRow) =>
    ` l'approvisionnement ${fournisseur ?? FOURNISSEUR_NOT_GIVEN}, ${ressource}, ${provenance}`

export type TabApprovisionnementProps = Referentiels & {
    approvisionnements: readonly Approvisionnement[]
    documentNames: ReadonlyMap<Attachment['id'], string>
    pays: readonly Pays[]
    onCreate: (fields: EditableFields[]) => Promise<void>
    /** Replaces the approvisionnement with one per provenance of the form. */
    onUpdate: (
        id: Approvisionnement['id'],
        fields: EditableFields[]
    ) => Promise<void>
    onDelete: (id: Approvisionnement['id']) => Promise<void>
    onDuplicate: (fields: EditableFields) => Promise<void>
    onCreateEntreprise: (entreprise: Entreprise) => Promise<void>
    findEntrepriseBySiret: (siret: string) => Promise<SiretLookup>
}

export default function TabApprovisionnement({
    approvisionnements,
    documentNames,
    pays,
    onCreate,
    onUpdate,
    onDelete,
    onDuplicate,
    onCreateEntreprise,
    findEntrepriseBySiret,
    ...referentiels
}: TabApprovisionnementProps) {
    const [duplicatesOnly, setDuplicatesOnly] = useState(false)
    const [adding, setAdding] = useState(false)
    const [editedId, setEditedId] = useState<Approvisionnement['id'] | null>(
        null
    )
    const [deletedId, setDeletedId] = useState<Approvisionnement['id'] | null>(
        null
    )
    const [duplicatingId, setDuplicatingId] = useState<
        Approvisionnement['id'] | null
    >(null)
    const [duplicateFailed, setDuplicateFailed] = useState(false)

    const rows = toApprovisionnementRows(
        approvisionnements,
        referentiels,
        documentNames
    )
    const duplicateCount = new Set(
        rows.flatMap(({ duplicate }) => (duplicate ? [duplicate] : []))
    ).size
    const filtered = duplicatesOnly && duplicateCount > 0
    const shownRows = filtered
        ? rows.filter(({ duplicate }) => duplicate !== null)
        : rows

    const edited = approvisionnements.find(({ id }) => id === editedId)
    const deleted = rows.find(({ id }) => id === deletedId)

    const columns: readonly Column<ApprovisionnementRow>[] = [
        {
            id: 'actions',
            header: 'Actions',
            render: (row) => (
                <div className="tab-approvisionnement__actions">
                    <button
                        type="button"
                        className="fr-btn fr-btn--tertiary fr-btn--sm fr-icon-edit-line"
                        title="Modifier"
                        onClick={() => setEditedId(row.id)}
                    >
                        Modifier{describe(row)}
                    </button>
                    <button
                        type="button"
                        className="fr-btn fr-btn--tertiary fr-btn--sm fr-icon-stack-line"
                        title="Dupliquer"
                        disabled={duplicatingId !== null}
                        onClick={() => void duplicate(row.id)}
                    >
                        Dupliquer{describe(row)}
                    </button>
                    <button
                        type="button"
                        className="fr-btn fr-btn--tertiary fr-btn--sm fr-icon-delete-line"
                        title="Supprimer"
                        onClick={() => setDeletedId(row.id)}
                    >
                        Supprimer{describe(row)}
                    </button>
                </div>
            ),
        },
        ...DATA_COLUMNS,
    ]

    async function duplicate(id: Approvisionnement['id']) {
        const original = approvisionnements.find(
            (approvisionnement) => approvisionnement.id === id
        )
        if (!original) return

        const {
            fournisseur,
            ressource,
            provenance,
            tonnageTotal,
            hypothese,
            commentaire,
        } = original
        setDuplicatingId(id)
        setDuplicateFailed(false)
        try {
            await onDuplicate({
                fournisseur,
                ressource,
                provenance,
                tonnageTotal,
                hypothese,
                commentaire,
            })
        } catch {
            setDuplicateFailed(true)
        } finally {
            setDuplicatingId(null)
        }
    }

    const formProps = {
        ...referentiels,
        pays,
        onCreateEntreprise,
        findEntrepriseBySiret,
    }

    return (
        <div className="tab-approvisionnement">
            {duplicateCount > 0 && (
                <div className="tab-approvisionnement__duplicates">
                    <p className="fr-text--sm fr-m-0 tab-approvisionnement__duplicates-title">
                        <span
                            className="fr-icon-error-fill fr-icon--sm"
                            aria-hidden="true"
                        />
                        {plural(duplicateCount, 'doublon')} à corriger
                    </p>
                    <p className="fr-text--sm fr-m-0">
                        Deux lignes ou plus ont le même fournisseur, la même
                        ressource et la même provenance (badges de même lettre).
                        Un plan ne doit pas contenir deux fois le même
                        approvisionnement : modifiez ou supprimez les lignes en
                        trop.
                    </p>
                    <div>
                        <button
                            type="button"
                            className="fr-btn fr-btn--tertiary fr-btn--sm fr-btn--icon-left fr-icon-filter-line"
                            aria-pressed={filtered}
                            onClick={() => setDuplicatesOnly(!filtered)}
                        >
                            {filtered
                                ? 'Afficher toutes les lignes'
                                : 'Afficher uniquement les doublons'}
                        </button>
                    </div>
                </div>
            )}

            {duplicateFailed && (
                <Alert severity="error" size="sm">
                    La duplication a échoué. Aucun approvisionnement n&apos;a
                    été ajouté au plan. Réessayez.
                </Alert>
            )}

            {rows.length === 0 ? (
                <EmptyPlan />
            ) : (
                <>
                    <Alert severity="info" size="sm">
                        Chaque approvisionnement correspond à un fournisseur,
                        une ressource et une provenance. Un approvisionnement
                        saisi avec plusieurs provenances apparaît donc une fois
                        par provenance.
                    </Alert>
                    <DataTable
                        caption="Approvisionnements du plan"
                        hideCaption
                        bordered
                        multiLine
                        rows={shownRows}
                        columns={columns}
                    />
                </>
            )}

            <div className="tab-approvisionnement__footer">
                <button
                    type="button"
                    className="fr-btn fr-btn--sm fr-btn--icon-left fr-icon-add-line"
                    onClick={() => setAdding(true)}
                >
                    Ajouter des approvisionnements
                </button>
            </div>

            {adding && (
                <ApprovisionnementModal
                    {...formProps}
                    title="Créer un ou plusieurs approvisionnements"
                    submitLabel={(count) =>
                        count > 1
                            ? `Créer les ${count} approvisionnements`
                            : "Créer l'approvisionnement"
                    }
                    initial={EMPTY_FORM}
                    failureMessage={() =>
                        "La création a échoué. Aucun approvisionnement n'a été ajouté au plan. Réessayez."
                    }
                    onSubmit={async (fields) => {
                        await onCreate(fields)
                        setAdding(false)
                    }}
                    onClose={() => setAdding(false)}
                />
            )}

            {edited && (
                <ApprovisionnementModal
                    {...formProps}
                    title="Modifier l'approvisionnement"
                    submitLabel={() => 'Enregistrer'}
                    initial={toForm(edited)}
                    failureMessage={(error) =>
                        error instanceof OtherProvenancesNotCreatedError
                            ? "L'enregistrement n'est pas terminé : la première provenance a été enregistrée, pas les autres. Réessayez pour les ajouter."
                            : "L'enregistrement a échoué. Vos modifications n'ont pas été prises en compte. Réessayez."
                    }
                    onSubmit={async (fields) => {
                        await onUpdate(edited.id, fields)
                        setEditedId(null)
                    }}
                    onClose={() => setEditedId(null)}
                />
            )}
            {deleted && (
                <DeleteApprovisionnementModal
                    row={deleted}
                    onConfirm={async () => {
                        await onDelete(deleted.id)
                        setDeletedId(null)
                    }}
                    onClose={() => setDeletedId(null)}
                />
            )}
        </div>
    )
}
