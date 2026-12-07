import { describe, expect, it } from 'vitest'
import type { Approvisionnement } from '@shared/core/domain/entities/approvisionnement'
import {
    fournisseurEntreprise,
    fournisseurSansSiret,
    SANS_SIRET,
} from '@shared/core/domain/value-objects/fournisseur'
import { DEPARTEMENT_FRANCAIS } from '@shared/core/domain/value-objects/provenance'
import { groupByPlanRessourceAndFournisseur } from './group-by-fournisseur'

let nextId = 1
const approvisionnement = (
    changes: Partial<Approvisionnement>
): Approvisionnement => ({
    id: nextId++,
    planDApprovisionnement: 1,
    ressource: '1A-PFA',
    provenance: { source: DEPARTEMENT_FRANCAIS, code: '19' },
    tonnageTotal: 100,
    ...changes,
})

const SCIERIE = fournisseurEntreprise('11111111111111')
const HOLZWERK = fournisseurSansSiret('Holzwerk Fiktiv GmbH')

describe('groupByPlanRessourceAndFournisseur', () => {
    it('sums by SIRET, then by dénomination, with each share of the ressource', () => {
        expect(
            groupByPlanRessourceAndFournisseur([
                approvisionnement({ fournisseur: SCIERIE, tonnageTotal: 300 }),
                approvisionnement({ fournisseur: HOLZWERK, tonnageTotal: 100 }),
                approvisionnement({ fournisseur: SCIERIE, tonnageTotal: 100 }),
                approvisionnement({
                    fournisseur: {
                        type: SANS_SIRET,
                        denomination: ' Holzwerk Fiktiv GmbH ',
                    },
                    tonnageTotal: 300,
                }),
                approvisionnement({ tonnageTotal: 200 }),
            ])
        ).toEqual([
            {
                planDApprovisionnement: 1,
                ressource: '1A-PFA',
                fournisseur: SCIERIE,
                tonnageTotal: 400,
                repartition: 0.4,
            },
            {
                planDApprovisionnement: 1,
                ressource: '1A-PFA',
                fournisseur: HOLZWERK,
                tonnageTotal: 400,
                repartition: 0.4,
            },
            {
                planDApprovisionnement: 1,
                ressource: '1A-PFA',
                tonnageTotal: 200,
                repartition: 0.2,
            },
        ])
    })

    it('keeps two dénominations apart when only their case differs', () => {
        const groups = groupByPlanRessourceAndFournisseur([
            approvisionnement({ fournisseur: HOLZWERK }),
            approvisionnement({
                fournisseur: fournisseurSansSiret('holzwerk fiktiv gmbh'),
            }),
        ])

        expect(groups).toHaveLength(2)
    })

    it('counts a blank dénomination as a fournisseur non renseigné', () => {
        const [group, ...others] = groupByPlanRessourceAndFournisseur([
            approvisionnement({}),
            approvisionnement({
                fournisseur: { type: SANS_SIRET, denomination: '  ' },
            }),
        ])

        expect(others).toEqual([])
        expect(group).not.toHaveProperty('fournisseur')
        expect(group.tonnageTotal).toBe(200)
    })

    it('keeps plans and ressources apart', () => {
        const groups = groupByPlanRessourceAndFournisseur([
            approvisionnement({ fournisseur: SCIERIE }),
            approvisionnement({ fournisseur: SCIERIE, ressource: '2B-CIB' }),
            approvisionnement({
                fournisseur: SCIERIE,
                planDApprovisionnement: 2,
            }),
        ])

        expect(groups.map(({ repartition }) => repartition)).toEqual([1, 1, 1])
    })

    it('gives a share of 0 to a ressource weighing nothing', () => {
        const [group] = groupByPlanRessourceAndFournisseur([
            approvisionnement({ fournisseur: SCIERIE, tonnageTotal: 0 }),
        ])

        expect(group.repartition).toBe(0)
    })
})
