import '@gouvfr/dsfr/dist/component/button/button.main.min.css'
import '@gouvfr/dsfr/dist/component/link/link.main.min.css'
import '@gouvfr/dsfr/dist/utility/icons/icons-user/icons-user.main.min.css'

import './PageAccueil.css'
import DataTable, { type Column } from '@shared/react/ui/components/DataTable'
import MultiSelect from '@shared/react/ui/components/MultiSelect'
import SearchBar from '@shared/react/ui/components/SearchBar'
import TagStatut from '@shared/react/ui/components/TagStatut'
import TagTypeDePlan from '@shared/react/ui/components/TagTypeDePlan'
import TagUsage from '../TagUsage'
import AccueilMap from '../AccueilMap/AccueilMap'
import type { Crb } from '@shared/core/domain/entities/crb'
import type { Departement } from '@shared/core/domain/value-objects/departement'
import type { FournisseurDuPlan } from '@shared/core/application/services/plan-detail'
import type { ApprovisionnementByRessourceStatsByPlan } from '@shared/core/application/services/approvisionnement-stats'
import type { ProgrammeAide } from '@shared/core/domain/entities/programme-aide'
import type {
    DepartementsByRegion,
    ReferentielGeoPort,
} from '@shared/core/application/ports/referentiel-geo'
import {
    getAppelsAProjet,
    type PlanDetail,
} from '@shared/core/application/services/plan-detail'
import { useCallback, useMemo, useRef, useState } from 'react'
import {
    PLAN_SELECTION_COLUMN,
    PLAN_SELECTION_HINT,
    usePlanSelection,
} from '@shared/react/hooks/usePlanSelection'
import { prefersReducedMotion } from '@shared/react/reduced-motion'
import {
    getAppelAProjetOptions,
    getCommuneDeSituationLabel,
    getCrbOptions,
    getDepartementOptions,
    getFilteredRows,
    getFournisseurOptions,
    getPlanLabel,
    getPlanNames,
    getStatutOptions,
    getUsageOptions,
} from '../../utils'

function getColumns(
    onOpenPlan: (plan: PlanDetail) => void,
    getCommuneNom: ReferentielGeoPort['getCommuneNom']
): readonly Column<PlanDetail>[] {
    return [
        {
            id: 'action',
            header: 'Action',

            // Several plans share an installation, hence the plan's name in the
            // label. It opens with the visible text (WCAG 2.5.3); a hidden
            // span's space would collapse in a flex button.
            render: (plan) => (
                <button
                    type="button"
                    className="fr-btn fr-btn--secondary fr-btn--sm"
                    aria-label={
                        plan.nom === '' ? undefined : `Voir le plan ${plan.nom}`
                    }
                    onClick={() => onOpenPlan(plan)}
                >
                    Voir le plan
                </button>
            ),
        },
        {
            id: 'statut',
            header: 'Statut',
            render: (plan) => <TagStatut statut={plan.statut} />,
        },
        {
            id: 'nom-installation',
            header: 'Nom de l’installation',
            render: (plan) => (
                <span
                    className="accueil__nom-installation"
                    // Where a pin of the map scrolls to.
                    data-commune={plan.communeDeSituation ?? undefined}
                >
                    {plan.installationNom ?? '—'}
                </span>
            ),
            sortBy: (plan) => plan.installationNom ?? '',
        },
        {
            id: 'type',
            header: 'Type de plan',
            render: (plan) => <TagTypeDePlan typeDePlan={plan.typeDePlan} />,
        },
        {
            id: 'usage',
            header: 'Usage principal',
            render: (plan) =>
                plan.usage === null ? '—' : <TagUsage usage={plan.usage} />,
            sortBy: (plan) => plan.usage ?? '',
        },
        {
            id: 'appel-a-projet',
            header: 'Appel à projet',
            render: (plan) => {
                const appels = getAppelsAProjet(plan)
                return appels.length === 0 ? '—' : appels.join(', ')
            },
        },
        {
            id: 'commune-de-situation',
            header: 'Commune de l’installation',
            render: (plan) =>
                getCommuneDeSituationLabel(plan, getCommuneNom) ?? '—',
            sortBy: (plan) =>
                getCommuneDeSituationLabel(plan, getCommuneNom) ?? '',
        },
    ]
}

type CodeCommune = NonNullable<PlanDetail['communeDeSituation']>

export type PageAccueilProps = {
    plansApprovisionnement: readonly PlanDetail[]
    departementsByRegion: readonly DepartementsByRegion[]
    programmesAide: readonly ProgrammeAide[]
    approvisionnementStatsByPlan: ApprovisionnementByRessourceStatsByPlan
    getCommuneNom: ReferentielGeoPort['getCommuneNom']
    getCommuneCenterPosition: ReferentielGeoPort['getCommuneCenterPosition']
    getDepartementContour: ReferentielGeoPort['getDepartementContour']
    getCountryContour: ReferentielGeoPort['getCountryContour']
    onOpenPlan: (plan: PlanDetail) => void
    /** False while hidden behind an opened plan. */
    isShown: boolean
}

export default function PageAccueil({
    plansApprovisionnement,
    departementsByRegion,
    programmesAide,
    approvisionnementStatsByPlan,
    getCommuneNom,
    getCommuneCenterPosition,
    getDepartementContour,
    getCountryContour,
    onOpenPlan,
    isShown,
}: PageAccueilProps) {
    const [nom, setNom] = useState('')
    const [statuts, setStatuts] = useState<string[]>([])
    const [usages, setUsages] = useState<string[]>([])
    const [departements, setDepartements] = useState<Departement['dep'][]>([])
    const [appelsAProjet, setAppelsAProjet] = useState<
        ProgrammeAide['appelAProjet'][]
    >([])
    const [fournisseurs, setFournisseurs] = useState<
        FournisseurDuPlan['key'][]
    >([])
    const [crbs, setCrbs] = useState<Crb['id'][]>([])

    const statutOptions = getStatutOptions(plansApprovisionnement)

    const usageOptions = getUsageOptions(plansApprovisionnement)

    const planNames = getPlanNames(plansApprovisionnement)

    const departementOptions = getDepartementOptions(departementsByRegion)

    const appelAProjetOptions = getAppelAProjetOptions(programmesAide)

    const fournisseurOptions = getFournisseurOptions(plansApprovisionnement)

    const crbOptions = getCrbOptions(plansApprovisionnement)

    // Memoized: the map reframes on the plans it shows each time they change.
    const displayedRows = useMemo(
        () =>
            getFilteredRows(plansApprovisionnement, {
                nom,
                statuts,
                usages,
                departements,
                appelsAProjet,
                fournisseurs,
                crbs,
            }),
        [
            plansApprovisionnement,
            nom,
            statuts,
            usages,
            departements,
            appelsAProjet,
            fournisseurs,
            crbs,
        ]
    )

    const columns = useMemo(
        () => getColumns(onOpenPlan, getCommuneNom),
        [onOpenPlan, getCommuneNom]
    )

    // One row checked in the table, or every plan of a pin clicked on the map.
    const selection = usePlanSelection(displayedRows, isShown)

    const selectedRows = useMemo(
        () => displayedRows.filter(({ id }) => id === selection.selectedPlanId),
        [selection.selectedPlanId, displayedRows]
    )

    // As on the map: those of what is hovered, else of the selection, so the
    // rows of a pin picked stay marked.
    const highlightedRows = useMemo(
        () =>
            displayedRows.filter(({ id }) =>
                selection.highlightedPlanIds.includes(id)
            ),
        [selection.highlightedPlanIds, displayedRows]
    )

    const tableRef = useRef<HTMLDivElement>(null)

    // The first row on screen, so the table's own sort counts. Only the
    // table scrolls: the page would take the focused pin off screen.
    const revealCommune = useCallback((codeCommune: CodeCommune) => {
        const cells =
            tableRef.current?.querySelectorAll<HTMLElement>('[data-commune]') ??
            []
        const row = [...cells]
            .find(({ dataset }) => dataset.commune === codeCommune)
            ?.closest('tr')
        const container = row?.closest<HTMLElement>('.fr-table__container')
        if (!row || !container) return

        // Stacked on a narrow screen, the table grows with its rows: the page
        // scrolls instead.
        if (container.scrollHeight <= container.clientHeight) {
            row.scrollIntoView({
                block: 'nearest',
                behavior: prefersReducedMotion() ? 'auto' : 'smooth',
            })
            return
        }

        const rowBox = row.getBoundingClientRect()
        const containerBox = container.getBoundingClientRect()
        container.scrollTo({
            top:
                container.scrollTop +
                rowBox.top -
                containerBox.top -
                (container.clientHeight - rowBox.height) / 2,
            behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        })
    }, [])

    // Scrolls only to a selection.
    const { selectCommune } = selection
    const pickCommune = useCallback(
        (codeCommune: CodeCommune) => {
            if (selectCommune(codeCommune)) revealCommune(codeCommune)
        },
        [selectCommune, revealCommune]
    )

    return (
        <div className="accueil fr-p-2w">
            <h1 className="fr-h3 accueil__title">
                Suivi des plans d’approvisionnement
            </h1>

            <SearchBar
                label="Rechercher un plan"
                placeholder="Rechercher un plan"
                suggestions={planNames}
                onSearch={setNom}
            />

            <div className="accueil__filters">
                <div className="accueil__filter">
                    <MultiSelect
                        label="Statut"
                        options={statutOptions}
                        selectedValues={statuts}
                        onSelectionChange={setStatuts}
                    />
                </div>

                <div className="accueil__filter">
                    <MultiSelect
                        label="Usage principal"
                        options={usageOptions}
                        selectedValues={usages}
                        onSelectionChange={setUsages}
                        searchable
                    />
                </div>

                <div className="accueil__filter">
                    <MultiSelect
                        label="Département de situation"
                        options={departementOptions}
                        selectedValues={departements}
                        onSelectionChange={setDepartements}
                        searchable
                    />
                </div>

                <div className="accueil__filter">
                    <MultiSelect
                        label="Appel à projet"
                        options={appelAProjetOptions}
                        selectedValues={appelsAProjet}
                        onSelectionChange={setAppelsAProjet}
                        searchable
                    />
                </div>

                <div className="accueil__filter">
                    <MultiSelect
                        label="Fournisseurs"
                        options={fournisseurOptions}
                        selectedValues={fournisseurs}
                        onSelectionChange={setFournisseurs}
                        searchable
                    />
                </div>

                <div className="accueil__filter">
                    <MultiSelect
                        label="CRB instructeur"
                        options={crbOptions}
                        selectedValues={crbs}
                        onSelectionChange={setCrbs}
                        searchable
                    />
                </div>
            </div>

            <div className="accueil__results">
                <div className="accueil__table" ref={tableRef}>
                    <DataTable
                        caption="Liste des plans d’approvisionnement"
                        rows={displayedRows}
                        columns={columns}
                        showResultCount
                        description={PLAN_SELECTION_HINT}
                        selectedRows={selectedRows}
                        onSelectionChange={([plan]) =>
                            selection.selectPlan(plan?.id)
                        }
                        selectionLabel={(plan) =>
                            `Sélectionner le plan ${getPlanLabel(plan)}`
                        }
                        selectionMode="single"
                        selectionHeader={PLAN_SELECTION_COLUMN}
                        selectOnRowClick
                        onRowHover={(plan, hovered) =>
                            selection.hoverPlan(plan.id, hovered)
                        }
                        highlightedRows={highlightedRows}
                        bordered
                        stickyHeader
                    />
                </div>

                {/* Unmounted while hidden: Leaflet would measure, and frame
                    the plans in, an empty box. It frames them anew on return. */}
                {isShown && (
                    <AccueilMap
                        plans={displayedRows}
                        approvisionnementStatsByPlan={
                            approvisionnementStatsByPlan
                        }
                        departementsByRegion={departementsByRegion}
                        getCommuneNom={getCommuneNom}
                        getCommuneCenterPosition={getCommuneCenterPosition}
                        getDepartementContour={getDepartementContour}
                        getCountryContour={getCountryContour}
                        selection={selection}
                        onCommuneClick={pickCommune}
                    />
                )}
            </div>
        </div>
    )
}
