import { useState } from 'react'
import type { Approvisionnement } from '@shared/core/domain/entities/approvisionnement'
import type { Entreprise } from '@shared/core/domain/entities/entreprise'
import type { EditableFields } from '../approvisionnement-form'

export class OtherProvenancesNotCreatedError extends Error {}

export type PlanDataSources = {
    approvisionnements: readonly Approvisionnement[]
    entreprises: readonly Entreprise[]
    createApprovisionnements: (
        approvisionnements: readonly Omit<Approvisionnement, 'id'>[]
    ) => Promise<Approvisionnement['id'][]>
    updateApprovisionnement: (
        id: Approvisionnement['id'],
        approvisionnement: Partial<Approvisionnement>
    ) => Promise<void>
    deleteApprovisionnement: (id: Approvisionnement['id']) => Promise<void>
    createEntreprise: (entreprise: Entreprise) => Promise<void>
}

export function usePlanData({
    approvisionnements: initialApprovisionnements,
    entreprises: initialEntreprises,
    createApprovisionnements,
    updateApprovisionnement,
    deleteApprovisionnement,
    createEntreprise,
}: PlanDataSources) {
    const [approvisionnements, setApprovisionnements] = useState(
        initialApprovisionnements
    )
    const [entreprises, setEntreprises] = useState(initialEntreprises)

    return {
        approvisionnements,
        entreprises,

        create: async (
            planDApprovisionnement: Approvisionnement['planDApprovisionnement'],
            fields: readonly EditableFields[]
        ) => {
            const created = fields.map((field) => ({
                planDApprovisionnement,
                ...field,
            }))
            const ids = await createApprovisionnements(created)
            setApprovisionnements((previous) => [
                ...previous,
                ...created.map((approvisionnement, index) => ({
                    ...approvisionnement,
                    id: ids[index],
                })),
            ])
        },

        /**
         * Updates the approvisionnement with the first fields, then creates
         * one for each of the others. The update comes first, so that saving
         * again after a failed creation gives no duplicate.
         */
        replace: async (
            id: Approvisionnement['id'],
            [first, ...others]: readonly EditableFields[]
        ) => {
            const replaced = approvisionnements.find(
                (approvisionnement) => approvisionnement.id === id
            )
            if (!replaced || !first)
                throw new Error(`No approvisionnement ${id} to replace.`)

            await updateApprovisionnement(id, first)
            setApprovisionnements((previous) =>
                previous.map((approvisionnement) =>
                    approvisionnement.id === id
                        ? { ...approvisionnement, ...first }
                        : approvisionnement
                )
            )
            if (others.length === 0) return

            const {
                planDApprovisionnement,
                source,
                additionalDataFromDocument,
            } = replaced
            // The other provenances come from the same document, if any.
            const created = others.map((fields) => ({
                planDApprovisionnement,
                source,
                additionalDataFromDocument,
                ...fields,
            }))
            let ids: Approvisionnement['id'][]
            try {
                ids = await createApprovisionnements(created)
            } catch (cause) {
                throw new OtherProvenancesNotCreatedError(
                    'The first provenance was saved, not the others.',
                    { cause }
                )
            }
            setApprovisionnements((previous) => [
                ...previous,
                ...created.map((approvisionnement, index) => ({
                    ...approvisionnement,
                    id: ids[index],
                })),
            ])
        },

        remove: async (id: Approvisionnement['id']) => {
            await deleteApprovisionnement(id)
            setApprovisionnements((previous) =>
                previous.filter(
                    (approvisionnement) => approvisionnement.id !== id
                )
            )
        },

        addEntreprise: async (entreprise: Entreprise) => {
            await createEntreprise(entreprise)
            setEntreprises((previous) => [...previous, entreprise])
        },
    }
}
