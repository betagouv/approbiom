import { describe, expect, it } from 'vitest'
import type { Approvisionnement } from '@shared/core/domain/entities/approvisionnement'
import {
    fournisseurEntreprise,
    fournisseurSansSiret,
    SANS_SIRET,
} from '@shared/core/domain/value-objects/fournisseur'
import {
    DEPARTEMENT_FRANCAIS,
    PAYS_ETRANGER,
} from '@shared/core/domain/value-objects/provenance'
import {
    groupByPlanAndRessource,
    groupByPlanRessourceAndFournisseur,
    groupByPlanRessourceAndProvenance,
    groupByPlanRessourceAndRegionOuPays,
} from './group-approvisionnements'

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

const CORREZE = { source: DEPARTEMENT_FRANCAIS, code: '19' } as const
const HAUTE_VIENNE = { source: DEPARTEMENT_FRANCAIS, code: '87' } as const
const CANTAL = { source: DEPARTEMENT_FRANCAIS, code: '15' } as const
const ALLEMAGNE = { source: PAYS_ETRANGER, libelle: 'Allemagne' } as const

const DEPARTEMENTS_BY_REGION = [
    {
        region: { reg: '75', libelle: 'Nouvelle-Aquitaine' },
        departements: [
            { dep: '19', libelle: 'Corrèze' },
            { dep: '87', libelle: 'Haute-Vienne' },
        ],
    },
    {
        region: { reg: '84', libelle: 'Auvergne-Rhône-Alpes' },
        departements: [{ dep: '15', libelle: 'Cantal' }],
    },
]

describe('groupByPlanAndRessource', () => {
    it('sums by plan and ressource, each weighing the whole of itself', () => {
        expect(
            groupByPlanAndRessource([
                approvisionnement({ tonnageTotal: 300 }),
                approvisionnement({ ressource: '2B-CIB', tonnageTotal: 50 }),
                approvisionnement({ tonnageTotal: 100 }),
                approvisionnement({ planDApprovisionnement: 2 }),
            ])
        ).toEqual([
            {
                planDApprovisionnement: 1,
                ressource: '1A-PFA',
                tonnageTotal: 400,
                repartition: 1,
            },
            {
                planDApprovisionnement: 1,
                ressource: '2B-CIB',
                tonnageTotal: 50,
                repartition: 1,
            },
            {
                planDApprovisionnement: 2,
                ressource: '1A-PFA',
                tonnageTotal: 100,
                repartition: 1,
            },
        ])
    })

    it('gives a share of 0 to a ressource weighing nothing', () => {
        const [group] = groupByPlanAndRessource([
            approvisionnement({ tonnageTotal: 0 }),
        ])

        expect(group.repartition).toBe(0)
    })
})

describe('groupByPlanRessourceAndProvenance', () => {
    it('sums by département code or pays libellé, with each share of the ressource', () => {
        expect(
            groupByPlanRessourceAndProvenance([
                approvisionnement({ provenance: CORREZE, tonnageTotal: 300 }),
                approvisionnement({ provenance: ALLEMAGNE, tonnageTotal: 100 }),
                approvisionnement({ provenance: CORREZE, tonnageTotal: 100 }),
            ])
        ).toEqual([
            {
                planDApprovisionnement: 1,
                ressource: '1A-PFA',
                provenance: '19',
                tonnageTotal: 400,
                repartition: 0.8,
            },
            {
                planDApprovisionnement: 1,
                ressource: '1A-PFA',
                provenance: 'Allemagne',
                tonnageTotal: 100,
                repartition: 0.2,
            },
        ])
    })

    it('keeps plans and ressources apart', () => {
        const groups = groupByPlanRessourceAndProvenance([
            approvisionnement({}),
            approvisionnement({ ressource: '2B-CIB' }),
            approvisionnement({ planDApprovisionnement: 2 }),
        ])

        expect(groups.map(({ repartition }) => repartition)).toEqual([1, 1, 1])
    })
})

describe('groupByPlanRessourceAndRegionOuPays', () => {
    it('sums the départements of a same région, and each pays apart', () => {
        expect(
            groupByPlanRessourceAndRegionOuPays(
                [
                    approvisionnement({
                        provenance: CORREZE,
                        tonnageTotal: 100,
                    }),
                    approvisionnement({
                        provenance: CANTAL,
                        tonnageTotal: 100,
                    }),
                    approvisionnement({
                        provenance: HAUTE_VIENNE,
                        tonnageTotal: 200,
                    }),
                    approvisionnement({
                        provenance: ALLEMAGNE,
                        tonnageTotal: 100,
                    }),
                ],
                DEPARTEMENTS_BY_REGION
            )
        ).toEqual([
            {
                planDApprovisionnement: 1,
                ressource: '1A-PFA',
                regionOuPays: 'Nouvelle-Aquitaine',
                tonnageTotal: 300,
                repartition: 0.6,
            },
            {
                planDApprovisionnement: 1,
                ressource: '1A-PFA',
                regionOuPays: 'Auvergne-Rhône-Alpes',
                tonnageTotal: 100,
                repartition: 0.2,
            },
            {
                planDApprovisionnement: 1,
                ressource: '1A-PFA',
                regionOuPays: 'Allemagne',
                tonnageTotal: 100,
                repartition: 0.2,
            },
        ])
    })

    it('leaves the région blank for a département out of the référentiel', () => {
        const [group] = groupByPlanRessourceAndRegionOuPays(
            [approvisionnement({ provenance: CORREZE })],
            []
        )

        expect(group.regionOuPays).toBe('')
    })
})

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
