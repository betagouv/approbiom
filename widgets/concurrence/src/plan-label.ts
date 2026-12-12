import type { PlanConcurrence } from './load-concurrence'

/** Names a plan whose installation Grist gives no name for. */
export const INSTALLATION_SANS_NOM = 'Installation sans nom'

/** Its installation, then its type: an installation can have several plans. */
export function getPlanLabel(
    plan: Pick<PlanConcurrence, 'installationNom' | 'typeDePlan'>
): string {
    const nom = plan.installationNom || INSTALLATION_SANS_NOM

    return plan.typeDePlan === '' ? nom : `${nom} (${plan.typeDePlan})`
}
