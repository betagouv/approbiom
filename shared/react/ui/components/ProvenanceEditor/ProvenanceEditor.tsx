import './ProvenanceEditor.css'
import '@gouvfr/dsfr/dist/component/button/button.main.min.css'
import '@gouvfr/dsfr/dist/component/input/input.main.min.css'
import '@gouvfr/dsfr/dist/utility/icons/icons-system/icons-system.main.min.css'

import { useId, useState } from 'react'
import Alert from '@shared/react/ui/components/Alert'
import Select, { type SelectItem } from '@shared/react/ui/components/Select'
import Toggle from '@shared/react/ui/components/Toggle'
import type { DepartementsByRegion } from '@shared/core/application/ports/referentiel-geo'
import type { Pays } from '@shared/core/domain/value-objects/pays'
import {
    DEPARTEMENT_FRANCAIS,
    PAYS_ETRANGER,
} from '@shared/core/domain/value-objects/provenance'
import type { ProvenanceRepartition } from '@shared/core/domain/value-objects/extracted-approvisionnement-provenance-repartition'
import { formatNumber } from '@shared/react/format'

// Select values are compared with ===, hence a single string key.
function keyOf({ source, provenance }: ProvenanceRepartition): string | null {
    return provenance === '' ? null : `${source}|${provenance}`
}

function fromKey(
    key: string
): Pick<ProvenanceRepartition, 'source' | 'provenance'> {
    const [source, provenance] = key.split('|')

    return {
        source: source === PAYS_ETRANGER ? PAYS_ETRANGER : DEPARTEMENT_FRANCAIS,
        provenance,
    }
}

const round = (value: number) => Math.round(value * 100) / 100

type Row = ProvenanceRepartition & { key: number }

type Draft = { key: number; field: 'percentage' | 'tonnage'; text: string }

export type ProvenanceEditorProps = {
    distribution: readonly ProvenanceRepartition[]
    tonnage: number
    departementsByRegion: readonly DepartementsByRegion[]
    pays: readonly Pays[]
    /** Shown while the distribution has no provenance. */
    emptyMessage: string
    onChange: (distribution: ProvenanceRepartition[]) => void
}

export default function ProvenanceEditor({
    distribution,
    tonnage,
    departementsByRegion,
    pays,
    emptyMessage,
    onChange,
}: ProvenanceEditorProps) {
    const id = useId()
    const [rows, setRows] = useState<Row[]>(() =>
        distribution.map((repartition, key) => ({ ...repartition, key }))
    )
    const [nextKey, setNextKey] = useState(distribution.length)
    const [draft, setDraft] = useState<Draft | null>(null)
    const [openedComments, setOpenedComments] = useState<ReadonlySet<number>>(
        () => new Set()
    )

    const options: SelectItem<string>[] = [
        ...departementsByRegion.map(({ region, departements }) => ({
            id: region.reg,
            label: region.libelle,
            options: departements.map(({ dep, libelle }) => ({
                value: `${DEPARTEMENT_FRANCAIS}|${dep}`,
                label: `${dep} – ${libelle}`,
            })),
        })),
        {
            id: 'pays',
            label: 'Pays étrangers',
            options: pays.map(({ libelle }) => ({
                value: `${PAYS_ETRANGER}|${libelle}`,
                label: libelle,
            })),
        },
    ]

    const tonnageOf = (percentage: number) => (tonnage * percentage) / 100
    const percentageOf = (rowTonnage: number) =>
        tonnage === 0 ? 0 : (rowTonnage / tonnage) * 100

    function commit(next: Row[]) {
        setRows(next)
        onChange(
            next.map(
                ({
                    source,
                    provenance,
                    percentage,
                    hypothese,
                    commentaire,
                }) => ({
                    source,
                    provenance,
                    percentage,
                    hypothese: hypothese ?? false,
                    commentaire: commentaire ?? '',
                })
            )
        )
    }

    function update(key: number, changes: Partial<ProvenanceRepartition>) {
        return rows.map((row) =>
            row.key === key ? { ...row, ...changes } : row
        )
    }

    function type(row: Row, field: Draft['field'], text: string) {
        setDraft({ key: row.key, field, text })

        const value = Number(text.replace(/\s/g, '').replace(',', '.'))
        if (text === '' || Number.isNaN(value)) return

        setRows(
            update(row.key, {
                percentage:
                    field === 'percentage' ? value : percentageOf(value),
            })
        )
    }

    function valueOf(row: Row, field: Draft['field']): string {
        if (draft?.key === row.key && draft.field === field) return draft.text

        return String(
            round(
                field === 'percentage'
                    ? row.percentage
                    : tonnageOf(row.percentage)
            )
        ).replace('.', ',')
    }

    function leave() {
        setDraft(null)
        commit(rows)
    }

    const totalPercentage = rows.reduce(
        (total, row) => total + row.percentage,
        0
    )
    const not100 = rows.length > 0 && Math.abs(totalPercentage - 100) > 0.05

    return (
        <div className="provenance-editor">
            <div className="fr-mb-1w">
                <Alert severity="info" size="sm">
                    Si vous ne connaissez pas la provenance, cochez Hypothèse et
                    indiquez le département de l&apos;installation.
                </Alert>
            </div>
            {rows.length === 0 ? (
                <p className="fr-text--sm fr-my-1w provenance-editor__mention">
                    {emptyMessage}
                </p>
            ) : (
                <ul className="fr-raw-list provenance-editor__rows">
                    {rows.map((row, index) => {
                        const percentageId = `${id}-${row.key}-percentage`
                        const tonnageId = `${id}-${row.key}-tonnage`
                        const commentaireId = `${id}-${row.key}-commentaire`
                        const ofProvenance = (
                            <span className="fr-sr-only">
                                sur la provenance {index + 1}
                            </span>
                        )
                        const commentOpened = openedComments.has(row.key)

                        return (
                            <li
                                key={row.key}
                                className="provenance-editor__item"
                            >
                                <div className="provenance-editor__row">
                                    <div className="provenance-editor__provenance">
                                        <Select
                                            label="Provenance"
                                            placeholder="Choisir"
                                            options={options}
                                            value={keyOf(row)}
                                            onChange={(key) =>
                                                commit(
                                                    update(
                                                        row.key,
                                                        fromKey(key)
                                                    )
                                                )
                                            }
                                        />
                                        <div className="provenance-editor__hypothese">
                                            <Toggle
                                                label={
                                                    <>
                                                        Hypothèse {ofProvenance}
                                                    </>
                                                }
                                                labelLeft
                                                checked={row.hypothese ?? false}
                                                onChange={(hypothese) =>
                                                    commit(
                                                        update(row.key, {
                                                            hypothese,
                                                        })
                                                    )
                                                }
                                            />
                                        </div>
                                    </div>
                                    <div className="fr-input-group provenance-editor__number">
                                        <label
                                            className="fr-label"
                                            htmlFor={percentageId}
                                        >
                                            Répartition (%)
                                        </label>
                                        <input
                                            id={percentageId}
                                            className="fr-input"
                                            inputMode="decimal"
                                            value={valueOf(row, 'percentage')}
                                            onChange={(event) =>
                                                type(
                                                    row,
                                                    'percentage',
                                                    event.target.value
                                                )
                                            }
                                            onBlur={leave}
                                        />
                                    </div>
                                    <div className="fr-input-group provenance-editor__number">
                                        <label
                                            className="fr-label"
                                            htmlFor={tonnageId}
                                        >
                                            Tonnage (t MV/an)
                                        </label>
                                        <input
                                            id={tonnageId}
                                            className="fr-input"
                                            inputMode="decimal"
                                            value={valueOf(row, 'tonnage')}
                                            onChange={(event) =>
                                                type(
                                                    row,
                                                    'tonnage',
                                                    event.target.value
                                                )
                                            }
                                            onBlur={leave}
                                        />
                                    </div>
                                    <button
                                        type="button"
                                        className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-delete-line"
                                        title={`Supprimer la provenance ${index + 1}`}
                                        onClick={() =>
                                            commit(
                                                rows.filter(
                                                    ({ key }) => key !== row.key
                                                )
                                            )
                                        }
                                    >
                                        Supprimer la provenance {index + 1}
                                    </button>
                                </div>
                                {row.hypothese && (
                                    <p className="fr-message fr-message--info fr-m-0">
                                        La provenance est une hypothèse.
                                    </p>
                                )}
                                {commentOpened || row.commentaire ? (
                                    <div className="fr-input-group fr-mb-0 provenance-editor__comment">
                                        <label
                                            className="fr-label"
                                            htmlFor={commentaireId}
                                        >
                                            Commentaire {ofProvenance}
                                            <span className="fr-hint-text">
                                                Indications sur
                                                l&apos;approvisionnement :
                                                hypothèses, fiabilité des
                                                données…
                                            </span>
                                        </label>
                                        <textarea
                                            id={commentaireId}
                                            className="fr-input"
                                            rows={2}
                                            // Only when just asked for: not when reopening a commented line.
                                            autoFocus={commentOpened}
                                            value={row.commentaire ?? ''}
                                            onChange={(event) => {
                                                // Keeps the field shown once its comment is erased.
                                                setOpenedComments(
                                                    new Set(openedComments).add(
                                                        row.key
                                                    )
                                                )
                                                commit(
                                                    update(row.key, {
                                                        commentaire:
                                                            event.target.value,
                                                    })
                                                )
                                            }}
                                        />
                                    </div>
                                ) : (
                                    <div>
                                        <button
                                            type="button"
                                            className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-btn--icon-left fr-icon-add-line"
                                            onClick={() =>
                                                setOpenedComments(
                                                    new Set(openedComments).add(
                                                        row.key
                                                    )
                                                )
                                            }
                                        >
                                            Ajouter un commentaire{' '}
                                            {ofProvenance}
                                        </button>
                                    </div>
                                )}
                            </li>
                        )
                    })}
                </ul>
            )}

            <div className="provenance-editor__foot">
                <button
                    type="button"
                    className="fr-btn fr-btn--secondary fr-btn--sm fr-btn--icon-left fr-icon-add-line"
                    onClick={() => {
                        commit([
                            ...rows,
                            {
                                key: nextKey,
                                source: DEPARTEMENT_FRANCAIS,
                                provenance: '',
                                // What the others leave, so that the total starts at 100 %.
                                percentage: Math.max(
                                    0,
                                    round(100 - totalPercentage)
                                ),
                            },
                        ])
                        setNextKey(nextKey + 1)
                    }}
                >
                    Ajouter une provenance
                </button>
                <div className="provenance-editor__total">
                    <p
                        className={`fr-text--sm fr-m-0 provenance-editor__total-value${not100 ? ' provenance-editor__total-value--warning' : ''}`}
                    >
                        Total : {formatNumber(totalPercentage)} % ·{' '}
                        {formatNumber(tonnageOf(totalPercentage))} t MV/an
                    </p>
                    {not100 && (
                        <p className="fr-message fr-message--info fr-m-0">
                            La répartition ne fait pas 100 %.
                        </p>
                    )}
                </div>
            </div>
        </div>
    )
}
