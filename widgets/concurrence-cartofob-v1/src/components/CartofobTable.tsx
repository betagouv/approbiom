// https://www.systeme-de-design.gouv.fr/version-courante/fr/composants/tableau
// A complex table (merged cells): every cell names its headers through
// `headers`/`id`, and a summary describes how it reads.
import '@gouvfr/dsfr/dist/component/table/table.main.min.css'
import '@gouvfr/dsfr/dist/utility/icons/icons-map/icons-map.main.min.css'
import './ConcurrenceTable.css'
import SelectionRadio from '@shared/react/ui/components/SelectionRadio'
import { isRowPick, rowHoverHandlers } from '@shared/react/ui/row-pick'
import { formatNumber } from '@shared/react/format'
import { useId } from 'react'
import {
    getTypeDeDonneeLabel,
    type InstallationCartofobAffichee,
} from '../cartofob/consommations'
import { INSTALLATION_SANS_NOM } from '../plan-label'
import { Labels, RessourceName } from './ConcurrenceTable'

type InstallationId = InstallationCartofobAffichee['installation']['id']

type Props = {
    installations: readonly InstallationCartofobAffichee[]
    selectedId: InstallationId | undefined
    highlightedIds?: readonly InstallationId[]
    onSelect: (id: InstallationId | undefined) => void
    onHover?: (id: InstallationId, hovered: boolean) => void
}

/** Every column but the selection: the installation header spans them. */
const HEADER_COLSPAN = 6

export const CARTOFOB_SELECTION_HINT =
    'Sélectionnez une installation pour voir ses régions de provenance sur la carte. Échap pour désélectionner.'

const NON_RENSEIGNEE = 'non renseignée'

export default function CartofobTable({
    installations,
    selectedId,
    highlightedIds = [],
    onSelect,
    onHover,
}: Props) {
    const id = useId()
    const titleId = `${id}-title`
    const countId = `${id}-count`
    const summaryId = `${id}-summary`
    const hintId = `${id}-hint`
    const columnIds = {
        selection: `${id}-col-selection`,
        ressource: `${id}-col-ressource`,
        regions: `${id}-col-regions`,
        annee: `${id}-col-annee`,
        type: `${id}-col-type`,
        source: `${id}-col-source`,
        tonnage: `${id}-col-tonnage`,
    }
    const count = installations.length

    return (
        <div className="fr-table fr-table--bordered fr-table--multiline concurrence-table">
            <div className="concurrence-table__header">
                <div>
                    <h2 id={titleId} className="concurrence-table__title">
                        Consommations Cartofob
                    </h2>
                    <p className="concurrence-table__subtitle">
                        <span id={countId} aria-live="polite">
                            {count === 0
                                ? 'Aucune installation ne correspond à votre recherche'
                                : count === 1
                                  ? '1 installation correspond à votre recherche'
                                  : `${count} installations correspondent à votre recherche`}
                        </span>
                    </p>
                    <p id={hintId} className="concurrence-table__subtitle">
                        {CARTOFOB_SELECTION_HINT}
                    </p>
                </div>
            </div>
            <p id={summaryId} className="fr-sr-only">
                Le tableau regroupe par installation les consommations recensées
                par Cartofob, à la dernière année connue des types de donnée
                choisis. Chaque installation est une ligne d&apos;en-tête, avec
                son tonnage, suivie d&apos;une ligne par ressource. Les
                provenances sont des régions. Le tonnage est en tonne de matière
                brute. Le bouton radio devant chaque installation la
                sélectionne, une installation à la fois.
            </p>
            <div className="fr-table__wrapper">
                <div
                    className="fr-table__container concurrence-table__scroller"
                    tabIndex={0}
                    role="region"
                    aria-labelledby={titleId}
                >
                    <div className="fr-table__content">
                        <table
                            aria-labelledby={`${titleId} ${countId}`}
                            aria-describedby={`${hintId} ${summaryId}`}
                        >
                            <thead>
                                <tr>
                                    <th
                                        id={columnIds.selection}
                                        className="fr-cell--fixed"
                                    >
                                        <span className="fr-sr-only">
                                            Sélection (une installation à la
                                            fois)
                                        </span>
                                    </th>
                                    <th id={columnIds.ressource}>Ressource</th>
                                    <th id={columnIds.regions}>
                                        Provenances (régions)
                                    </th>
                                    <th id={columnIds.annee}>Année</th>
                                    <th id={columnIds.type}>Type de donnée</th>
                                    <th id={columnIds.source}>Source</th>
                                    <th
                                        id={columnIds.tonnage}
                                        className="concurrence-table__tonnage-header"
                                    >
                                        Tonnage (en tonne de matière brute)
                                    </th>
                                </tr>
                            </thead>
                            {installations.map(
                                ({
                                    installation,
                                    annee,
                                    ressources,
                                    tonnage,
                                }) => {
                                    const headerId = `${id}-installation-${installation.id}`
                                    const nom =
                                        installation.nom ||
                                        INSTALLATION_SANS_NOM
                                    const isSelected =
                                        selectedId === installation.id
                                    const isHighlighted =
                                        highlightedIds.includes(installation.id)

                                    return (
                                        <tbody
                                            key={installation.id}
                                            className={
                                                isSelected
                                                    ? 'concurrence-table__plan-group--selected'
                                                    : isHighlighted
                                                      ? 'concurrence-table__plan-group--highlighted'
                                                      : undefined
                                            }
                                            onClick={(event) => {
                                                if (isRowPick(event))
                                                    onSelect(
                                                        isSelected
                                                            ? undefined
                                                            : installation.id
                                                    )
                                            }}
                                            {...rowHoverHandlers(
                                                onHover &&
                                                    ((hovered) =>
                                                        onHover(
                                                            installation.id,
                                                            hovered
                                                        ))
                                            )}
                                        >
                                            <tr
                                                className="concurrence-table__plan"
                                                aria-selected={isSelected}
                                            >
                                                <td
                                                    className="fr-cell--fixed"
                                                    headers={`${columnIds.selection} ${headerId}`}
                                                >
                                                    <SelectionRadio
                                                        id={`${headerId}-select`}
                                                        name={`${id}-selection`}
                                                        checked={isSelected}
                                                        label={`Sélectionner l’installation ${nom}`}
                                                        onChange={(checked) =>
                                                            onSelect(
                                                                checked
                                                                    ? installation.id
                                                                    : undefined
                                                            )
                                                        }
                                                    />
                                                </td>
                                                <th
                                                    id={headerId}
                                                    colSpan={HEADER_COLSPAN}
                                                >
                                                    <div className="concurrence-table__plan-header">
                                                        <span>{nom}</span>
                                                        {installation.departementDeSituation !==
                                                            '' && (
                                                            <span className="concurrence-table__departement">
                                                                <span
                                                                    className="fr-icon-map-pin-2-line fr-icon--sm"
                                                                    aria-hidden="true"
                                                                />
                                                                {
                                                                    installation.departementDeSituation
                                                                }
                                                            </span>
                                                        )}
                                                        <span className="concurrence-table__plan-tonnage">
                                                            <span className="fr-sr-only">
                                                                Tonnage :{' '}
                                                            </span>
                                                            {formatNumber(
                                                                tonnage
                                                            )}
                                                        </span>
                                                    </div>
                                                </th>
                                            </tr>
                                            {ressources.map(
                                                (ressource, index) => {
                                                    const ressourceHeaderId = `${headerId}-ressource-${index}`
                                                    const cellHeaders = (
                                                        columnId: string
                                                    ) =>
                                                        `${columnId} ${headerId} ${ressourceHeaderId}`

                                                    return (
                                                        <tr
                                                            key={ressource.code}
                                                            className="concurrence-table__row"
                                                            aria-selected={
                                                                isSelected
                                                            }
                                                        >
                                                            <td
                                                                className="fr-cell--fixed"
                                                                headers={cellHeaders(
                                                                    columnIds.selection
                                                                )}
                                                            />
                                                            <th
                                                                id={
                                                                    ressourceHeaderId
                                                                }
                                                                headers={`${columnIds.ressource} ${headerId}`}
                                                            >
                                                                <RessourceName
                                                                    ressource={
                                                                        ressource
                                                                    }
                                                                />
                                                            </th>
                                                            <td
                                                                headers={cellHeaders(
                                                                    columnIds.regions
                                                                )}
                                                            >
                                                                <Labels
                                                                    labels={[
                                                                        ...ressource.regions,
                                                                        ...(ressource.sansRegion
                                                                            ? [
                                                                                  NON_RENSEIGNEE,
                                                                              ]
                                                                            : []),
                                                                    ]}
                                                                />
                                                            </td>
                                                            <td
                                                                headers={cellHeaders(
                                                                    columnIds.annee
                                                                )}
                                                            >
                                                                {annee}
                                                            </td>
                                                            <td
                                                                headers={cellHeaders(
                                                                    columnIds.type
                                                                )}
                                                            >
                                                                <Labels
                                                                    labels={ressource.types.map(
                                                                        getTypeDeDonneeLabel
                                                                    )}
                                                                />
                                                            </td>
                                                            <td
                                                                headers={cellHeaders(
                                                                    columnIds.source
                                                                )}
                                                            >
                                                                <Labels
                                                                    labels={
                                                                        ressource.sources
                                                                    }
                                                                />
                                                            </td>
                                                            <td
                                                                headers={cellHeaders(
                                                                    columnIds.tonnage
                                                                )}
                                                            >
                                                                {formatNumber(
                                                                    ressource.tonnage
                                                                )}
                                                            </td>
                                                        </tr>
                                                    )
                                                }
                                            )}
                                        </tbody>
                                    )
                                }
                            )}
                        </table>
                    </div>
                </div>
            </div>
        </div>
    )
}
