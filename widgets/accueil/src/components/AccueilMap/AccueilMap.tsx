import './AccueilMap.css'
import { useCallback, useId, useMemo } from 'react'
import PlansMap, {
    type PlansMapPlan,
} from '@shared/react/ui/components/PlansMap'
import type {
    DepartementsByRegion,
    ReferentielGeoPort,
} from '@shared/core/application/ports/referentiel-geo'
import type { ApprovisionnementByRessourceStatsByPlan } from '@shared/core/application/services/approvisionnement-stats'
import type { PlanDetail } from '@shared/core/application/services/plan-detail'
import type { Commune } from '@shared/core/domain/value-objects/commune'
import type { PlanSelection } from '@shared/react/hooks/usePlanSelection'
import { getPlanLabel } from '../../utils'

type PlanId = PlanDetail['id']

export type AccueilMapProps = {
    plans: readonly PlanDetail[]
    approvisionnementStatsByPlan: ApprovisionnementByRessourceStatsByPlan
    departementsByRegion: readonly DepartementsByRegion[]
    getCommuneNom: ReferentielGeoPort['getCommuneNom']
    getCommuneCenterPosition: ReferentielGeoPort['getCommuneCenterPosition']
    getDepartementContour: ReferentielGeoPort['getDepartementContour']
    getCountryContour: ReferentielGeoPort['getCountryContour']
    selection: PlanSelection<PlanId>
    onCommuneClick: (codeCommune: Commune['codeInsee']) => void
}

export default function AccueilMap({
    plans,
    approvisionnementStatsByPlan,
    ...props
}: AccueilMapProps) {
    const titleId = useId()

    // On its pin, a plan goes by its installation.
    const mapPlans = useMemo(
        () =>
            plans.map((plan): PlansMapPlan<PlanId> => ({
                id: plan.id,
                communeDeSituation: plan.communeDeSituation,
                label: getPlanLabel(plan),
                pinName: plan.installationNom,
            })),
        [plans]
    )

    const getApprovisionnementsOf = useCallback(
        ({ id }: PlansMapPlan<PlanId>) =>
            (approvisionnementStatsByPlan.get(id) ?? []).flatMap(
                ({ byProvenance }) => byProvenance
            ),
        [approvisionnementStatsByPlan]
    )

    return (
        <section className="accueil__map" aria-labelledby={titleId}>
            <h2 id={titleId} className="fr-h6 accueil__map-title">
                Carte des plans affichés
            </h2>
            <PlansMap
                plans={mapPlans}
                getApprovisionnementsOf={getApprovisionnementsOf}
                {...props}
            />
        </section>
    )
}
