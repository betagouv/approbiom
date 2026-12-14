import AsyncGate from '@shared/react/ui/components/AsyncGate'
import { useAsyncState } from '@shared/react/hooks/UseAsyncState'
import type { PlanDetail } from '@shared/core/application/services/plan-detail'
import { useState } from 'react'
import PageAccueil from './components/PageAccueil/PageAccueil'
import Plan from './components/Plan/Plan'
import { loadAccueil, type AccueilPorts } from './load-accueil'

export default function App(ports: AccueilPorts) {
    const state = useAsyncState(() => loadAccueil(ports))

    const [selectedPlanId, setSelectedPlanId] = useState<
        PlanDetail['id'] | null
    >(null)

    return (
        <main className="widget-accueil">
            <AsyncGate state={state}>
                {({
                    plansApprovisionnement,
                    programmesAide,
                    departementsByRegion,
                    approvisionnementByRessourceStatsList,
                    updateInstruction,
                    updateIsPlanLaureatForProgrammeAide,
                }) => {
                    const selectedPlan =
                        plansApprovisionnement.find(
                            (plan) => plan.id === selectedPlanId
                        ) ?? null

                    return (
                        <>
                            {/* Hidden, not unmounted, so the search and filters
                                survive. */}
                            <div hidden={selectedPlan !== null}>
                                <PageAccueil
                                    isShown={selectedPlan === null}
                                    plansApprovisionnement={
                                        plansApprovisionnement
                                    }
                                    departementsByRegion={departementsByRegion}
                                    programmesAide={programmesAide}
                                    approvisionnementStatsByPlan={
                                        approvisionnementByRessourceStatsList
                                    }
                                    getCommuneNom={ports.getCommuneNom}
                                    getCommuneCenterPosition={
                                        ports.getCommuneCenterPosition
                                    }
                                    getDepartementContour={
                                        ports.getDepartementContour
                                    }
                                    getCountryContour={ports.getCountryContour}
                                    onOpenPlan={(plan) =>
                                        setSelectedPlanId(plan.id)
                                    }
                                />
                            </div>
                            {selectedPlan !== null && (
                                <Plan
                                    // Remounts per plan, to read its own
                                    // statistics.
                                    key={selectedPlan.id}
                                    plan={selectedPlan}
                                    approvisionnementStatsByRessource={
                                        approvisionnementByRessourceStatsList.get(
                                            selectedPlan.id
                                        ) ?? []
                                    }
                                    listAttachments={() =>
                                        ports.attachments.listByPlan(
                                            selectedPlan.id
                                        )
                                    }
                                    getFileUrl={(id) =>
                                        ports.attachments.getFileUrl(id)
                                    }
                                    getCommuneCenterPosition={
                                        ports.getCommuneCenterPosition
                                    }
                                    getDepartementContour={
                                        ports.getDepartementContour
                                    }
                                    getCountryContour={ports.getCountryContour}
                                    updateInstruction={updateInstruction}
                                    updateIsPlanLaureatForProgrammeAide={
                                        updateIsPlanLaureatForProgrammeAide
                                    }
                                    refresh={state.refresh}
                                    onClose={() => setSelectedPlanId(null)}
                                />
                            )}
                        </>
                    )
                }}
            </AsyncGate>
        </main>
    )
}
