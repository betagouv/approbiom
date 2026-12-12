// https://www.systeme-de-design.gouv.fr/version-courante/fr/composants/tableau
// A complex table (merged cells): every cell names its headers through
// `headers`/`id`, and a summary describes how it reads.
import '@gouvfr/dsfr/dist/component/table/table.main.min.css'
import '@gouvfr/dsfr/dist/component/checkbox/checkbox.main.min.css'
import '@gouvfr/dsfr/dist/component/button/button.main.min.css'
import '@gouvfr/dsfr/dist/utility/icons/icons-arrows/icons-arrows.main.min.css'
import '@gouvfr/dsfr/dist/utility/icons/icons-map/icons-map.main.min.css'
import './ConcurrenceTable.css'
import TagStatut from '@shared/react/ui/components/TagStatut'
import TagTypeDePlan from '@shared/react/ui/components/TagTypeDePlan'
import { getRessourceIcon } from '@shared/react/ui/ressource-icon'
import { formatNumber } from '@shared/react/format'
import {
    type CSSProperties,
    useEffect,
    useId,
    useLayoutEffect,
    useRef,
    useState,
} from 'react'
import type {
    PlanConcurrent,
    RessourceConcurrente,
} from '../build-plans-concurrents'
import { type PlanId, toggleAllPlans, togglePlan } from '../selection-plans'
import { getPlanLabel, INSTALLATION_SANS_NOM } from '../plan-label'

type Props = {
    plansConcurrents: readonly PlanConcurrent[]
    selectedPlanIds: readonly PlanId[]
    onSelectionChange: (selection: PlanId[]) => void
    /** A plan ticked on its own, not by « Tout sélectionner ». */
    onPlanChecked?: (planId: PlanId) => void
    /** Unfolds these plans and scrolls to the first, each time a new object comes. */
    reveal?: Readonly<{ planIds: readonly PlanId[] }>
}

/** Every column but the selection: the plan header spans them. */
const PLAN_HEADER_COLSPAN = 4

function Labels({ labels }: { labels: readonly string[] }) {
    return (
        labels.length > 0 && (
            <p className="concurrence-table__line">{labels.join(', ')}</p>
        )
    )
}

function Tonnages({
    tonnageRetenu,
    tonnageTotal,
}: {
    tonnageRetenu: number
    tonnageTotal: number
}) {
    return (
        <>
            {formatNumber(tonnageRetenu)}{' '}
            <span className="concurrence-table__mention">retenus</span>{' '}
            <span aria-hidden="true">/</span>
            <span className="fr-sr-only">sur</span> {formatNumber(tonnageTotal)}
        </>
    )
}

function RessourceName({ ressource }: { ressource: RessourceConcurrente }) {
    const { iconClassName, colorToken, familleLabel } = getRessourceIcon(
        ressource.code,
        ressource.famille
    )
    const style = { color: `var(${colorToken})` }

    return (
        <span className="concurrence-table__ressource">
            {/* Hidden: its name would come before the ressource in the row
                header read out for every cell. */}
            <span
                className={`${iconClassName} fr-icon--sm`}
                style={style}
                aria-hidden="true"
                title={familleLabel === '' ? undefined : familleLabel}
            />
            <span>
                {ressource.nom}
                {familleLabel !== '' && (
                    <span className="fr-sr-only">
                        {' '}
                        (famille : {familleLabel})
                    </span>
                )}
            </span>
        </span>
    )
}

export default function ConcurrenceTable({
    plansConcurrents,
    selectedPlanIds,
    onSelectionChange,
    onPlanChecked,
    reveal,
}: Props) {
    const id = useId()
    const titleId = `${id}-title`
    const countId = `${id}-count`
    const summaryId = `${id}-summary`
    const selectAllId = `${id}-select-all`
    const columnIds = {
        selection: `${id}-col-selection`,
        ressource: `${id}-col-ressource`,
        provenances: `${id}-col-provenances`,
        fournisseurs: `${id}-col-fournisseurs`,
        tonnage: `${id}-col-tonnage`,
    }

    const [collapsedPlans, setCollapsedPlans] = useState<ReadonlySet<number>>(
        new Set()
    )

    function toggleFolded(planId: number) {
        setCollapsedPlans((current) => {
            const next = new Set(current)
            if (!next.delete(planId)) next.add(planId)
            return next
        })
    }

    // Unfolded while rendering, so the scroll below finds the plans open.
    const [revealed, setRevealed] = useState(reveal)
    if (reveal !== revealed) {
        setRevealed(reveal)
        if (reveal !== undefined) {
            setCollapsedPlans((current) => {
                const next = new Set(current)
                reveal.planIds.forEach((planId) => next.delete(planId))
                return next
            })
        }
    }

    useEffect(() => {
        const [first] = reveal?.planIds ?? []
        if (first === undefined) return

        document
            .getElementById(`${id}-plan-${first}`)
            ?.scrollIntoView({ block: 'start' })
    }, [id, reveal])

    // WCAG 2.4.11: the stuck header wraps when the column narrows, so the room
    // a focused toggle keeps below it follows its actual height.
    const theadRef = useRef<HTMLTableSectionElement>(null)
    const [headerHeight, setHeaderHeight] = useState<number | null>(null)
    useLayoutEffect(() => {
        const thead = theadRef.current
        if (thead === null || typeof ResizeObserver === 'undefined') return

        const observer = new ResizeObserver(() =>
            setHeaderHeight(thead.getBoundingClientRect().height)
        )
        observer.observe(thead)
        return () => observer.disconnect()
    }, [])

    // Takes the focus back from « Tout désélectionner », which unmounts.
    const selectAllRef = useRef<HTMLInputElement | null>(null)

    const count = plansConcurrents.length
    const shownPlanIds = plansConcurrents.map(({ plan }) => plan.id)
    const selectedCount = shownPlanIds.filter((planId) =>
        selectedPlanIds.includes(planId)
    ).length
    const allSelected = count > 0 && selectedCount === count

    return (
        <div
            className="fr-table fr-table--bordered fr-table--multiline concurrence-table"
            style={
                headerHeight === null
                    ? undefined
                    : ({
                          '--concurrence-table-header-height': `${headerHeight}px`,
                      } as CSSProperties)
            }
        >
            {/* Outside `fr-table__wrapper`, the scrolling box, so the title does
                not scroll away with the rows. */}
            <div className="concurrence-table__header">
                <div>
                    <h2 id={titleId} className="concurrence-table__title">
                        Plans d&apos;approvisionnement concernés
                    </h2>
                    <p className="concurrence-table__subtitle">
                        <span id={countId} aria-live="polite">
                            {count === 0
                                ? 'Aucun plan ne correspond à votre recherche'
                                : count === 1
                                  ? '1 plan correspond à votre recherche'
                                  : `${count} plans correspondent à votre recherche`}
                        </span>
                    </p>
                </div>
                <div className="concurrence-table__selection">
                    {/* Always rendered: a live region added with its text is not announced. */}
                    <p
                        className="concurrence-table__selection-count"
                        aria-live="polite"
                    >
                        {selectedCount === 0
                            ? ''
                            : selectedCount === 1
                              ? '1 plan sélectionné'
                              : `${selectedCount} plans sélectionnés`}
                    </p>
                    {selectedCount > 0 && (
                        <button
                            type="button"
                            className="fr-btn fr-btn--tertiary fr-btn--sm"
                            onClick={() => {
                                onSelectionChange([])
                                selectAllRef.current?.focus()
                            }}
                        >
                            Tout désélectionner
                        </button>
                    )}
                </div>
            </div>
            <p id={summaryId} className="fr-sr-only">
                Le tableau regroupe les ressources par plan
                d&apos;approvisionnement. Chaque plan est une ligne
                d&apos;en-tête, avec son tonnage, suivie d&apos;une ligne par
                ressource ayant au moins un approvisionnement retenu. Les
                approvisionnements retenus sont ceux dont la provenance et le
                fournisseur figurent dans votre sélection. Pour chaque
                ressource, les provenances et les fournisseurs sont ceux
                d&apos;au moins un approvisionnement retenu. Le tonnage donne le
                tonnage retenu sur le tonnage total, en tonne de matière brute ;
                celui d&apos;un plan est la somme des ressources affichées. Le
                nom de l&apos;installation de chaque plan est un bouton qui
                replie ou déplie ses ressources. La case à cocher devant chaque
                plan le sélectionne.
            </p>
            <div className="fr-table__wrapper">
                {/* Focusable so keyboard users can scroll the rows between two
                    plan toggles. */}
                <div
                    className="fr-table__container concurrence-table__scroller"
                    tabIndex={0}
                    role="region"
                    aria-labelledby={titleId}
                >
                    <div className="fr-table__content">
                        <table
                            aria-labelledby={`${titleId} ${countId}`}
                            aria-describedby={summaryId}
                        >
                            <thead ref={theadRef}>
                                <tr>
                                    <th
                                        id={columnIds.selection}
                                        className="fr-cell--fixed"
                                    >
                                        <div className="fr-checkbox-group fr-checkbox-group--sm">
                                            <input
                                                type="checkbox"
                                                id={selectAllId}
                                                checked={allSelected}
                                                disabled={count === 0}
                                                // `indeterminate` has no HTML attribute.
                                                ref={(input) => {
                                                    selectAllRef.current = input
                                                    if (input)
                                                        input.indeterminate =
                                                            selectedCount > 0 &&
                                                            !allSelected
                                                }}
                                                onChange={() =>
                                                    onSelectionChange(
                                                        toggleAllPlans(
                                                            selectedPlanIds,
                                                            shownPlanIds
                                                        )
                                                    )
                                                }
                                            />
                                            <label
                                                className="fr-label"
                                                htmlFor={selectAllId}
                                            >
                                                Tout sélectionner
                                            </label>
                                        </div>
                                    </th>
                                    <th id={columnIds.ressource}>Ressource</th>
                                    <th id={columnIds.provenances}>
                                        Provenances
                                    </th>
                                    <th id={columnIds.fournisseurs}>
                                        Fournisseurs
                                    </th>
                                    <th
                                        id={columnIds.tonnage}
                                        className="concurrence-table__tonnage-header"
                                    >
                                        Tonnage (en tonne de matière brute)
                                    </th>
                                </tr>
                            </thead>
                            {plansConcurrents.map((planConcurrent) => {
                                const { plan, ressources } = planConcurrent
                                const planHeaderId = `${id}-plan-${plan.id}`
                                const rowId = (index: number) =>
                                    `${planHeaderId}-row-${index}`
                                const isCollapsed = collapsedPlans.has(plan.id)
                                const isSelected = selectedPlanIds.includes(
                                    plan.id
                                )
                                const checkboxId = `${planHeaderId}-select`
                                const controlledRows = ressources
                                    .map((_, index) => rowId(index))
                                    .join(' ')

                                return (
                                    <tbody
                                        key={plan.id}
                                        className={
                                            isSelected
                                                ? 'concurrence-table__plan-group--selected'
                                                : undefined
                                        }
                                    >
                                        <tr
                                            className="concurrence-table__plan"
                                            // DSFR marks a selected row with this attribute.
                                            aria-selected={isSelected}
                                        >
                                            <td
                                                className="fr-cell--fixed"
                                                headers={`${columnIds.selection} ${planHeaderId}`}
                                            >
                                                <div className="fr-checkbox-group fr-checkbox-group--sm">
                                                    <input
                                                        type="checkbox"
                                                        id={checkboxId}
                                                        checked={isSelected}
                                                        onChange={() => {
                                                            onSelectionChange(
                                                                togglePlan(
                                                                    selectedPlanIds,
                                                                    plan.id
                                                                )
                                                            )
                                                            if (!isSelected)
                                                                onPlanChecked?.(
                                                                    plan.id
                                                                )
                                                        }}
                                                    />
                                                    <label
                                                        className="fr-label"
                                                        htmlFor={checkboxId}
                                                    >
                                                        Sélectionner le plan{' '}
                                                        {getPlanLabel(plan)}
                                                    </label>
                                                </div>
                                            </td>
                                            {/* DSFR: the toggle's click area
                                                spreads over the whole cell. */}
                                            <th
                                                id={planHeaderId}
                                                colSpan={PLAN_HEADER_COLSPAN}
                                                className="fr-enlarge-button"
                                            >
                                                <div className="concurrence-table__plan-header">
                                                    <button
                                                        type="button"
                                                        className="concurrence-table__toggle"
                                                        aria-expanded={
                                                            !isCollapsed
                                                        }
                                                        aria-controls={
                                                            controlledRows ||
                                                            undefined
                                                        }
                                                        onClick={() =>
                                                            toggleFolded(
                                                                plan.id
                                                            )
                                                        }
                                                    >
                                                        <span
                                                            className="fr-icon-arrow-down-s-line concurrence-table__chevron"
                                                            aria-hidden="true"
                                                        />
                                                        {plan.installationNom ||
                                                            INSTALLATION_SANS_NOM}
                                                        {/* Tells apart the toggles of
                                                            an installation's plans. */}
                                                        {plan.typeDePlan !==
                                                            '' && (
                                                            <>
                                                                {' '}
                                                                <span className="fr-sr-only">
                                                                    (
                                                                    {
                                                                        plan.typeDePlan
                                                                    }
                                                                    )
                                                                </span>
                                                            </>
                                                        )}
                                                    </button>
                                                    {/* Hidden: the toggle names it. */}
                                                    {plan.typeDePlan !== '' && (
                                                        <div aria-hidden="true">
                                                            <TagTypeDePlan
                                                                typeDePlan={
                                                                    plan.typeDePlan
                                                                }
                                                            />
                                                        </div>
                                                    )}
                                                    {plan.statut !== '' && (
                                                        <div>
                                                            <span className="fr-sr-only">
                                                                Statut :{' '}
                                                            </span>
                                                            <TagStatut
                                                                statut={
                                                                    plan.statut
                                                                }
                                                            />
                                                        </div>
                                                    )}
                                                    {plan.departementDeSituation !==
                                                        '' && (
                                                        <span className="concurrence-table__departement">
                                                            <span
                                                                className="fr-icon-map-pin-2-line fr-icon--sm"
                                                                aria-hidden="true"
                                                            />
                                                            {
                                                                plan.departementDeSituation
                                                            }
                                                        </span>
                                                    )}
                                                    {/* In the header, so the toggle's click
                                                        area spans the whole row. */}
                                                    <span className="concurrence-table__plan-tonnage">
                                                        <span className="fr-sr-only">
                                                            Tonnage :{' '}
                                                        </span>
                                                        <Tonnages
                                                            tonnageRetenu={
                                                                planConcurrent.tonnageRetenu
                                                            }
                                                            tonnageTotal={
                                                                planConcurrent.tonnageTotal
                                                            }
                                                        />
                                                    </span>
                                                </div>
                                            </th>
                                        </tr>
                                        {ressources.map((ressource, index) => {
                                            const ressourceHeaderId = `${planHeaderId}-ressource-${index}`
                                            const cellHeaders = (
                                                columnId: string
                                            ) =>
                                                `${columnId} ${planHeaderId} ${ressourceHeaderId}`

                                            return (
                                                <tr
                                                    key={index}
                                                    id={rowId(index)}
                                                    hidden={isCollapsed}
                                                    className="concurrence-table__row"
                                                    aria-selected={isSelected}
                                                >
                                                    {/* The plan's checkbox selects its ressources too. */}
                                                    <td
                                                        className="fr-cell--fixed"
                                                        headers={cellHeaders(
                                                            columnIds.selection
                                                        )}
                                                    />
                                                    <th
                                                        id={ressourceHeaderId}
                                                        headers={`${columnIds.ressource} ${planHeaderId}`}
                                                    >
                                                        <RessourceName
                                                            ressource={
                                                                ressource
                                                            }
                                                        />
                                                    </th>
                                                    <td
                                                        headers={cellHeaders(
                                                            columnIds.provenances
                                                        )}
                                                    >
                                                        <Labels
                                                            labels={
                                                                ressource.provenancesRetenues
                                                            }
                                                        />
                                                    </td>
                                                    <td
                                                        headers={cellHeaders(
                                                            columnIds.fournisseurs
                                                        )}
                                                    >
                                                        <Labels
                                                            labels={
                                                                ressource.fournisseursRetenus
                                                            }
                                                        />
                                                    </td>
                                                    <td
                                                        headers={cellHeaders(
                                                            columnIds.tonnage
                                                        )}
                                                    >
                                                        <Tonnages
                                                            tonnageRetenu={
                                                                ressource.tonnageRetenu
                                                            }
                                                            tonnageTotal={
                                                                ressource.tonnageTotal
                                                            }
                                                        />
                                                    </td>
                                                </tr>
                                            )
                                        })}
                                    </tbody>
                                )
                            })}
                        </table>
                    </div>
                </div>
            </div>
        </div>
    )
}
