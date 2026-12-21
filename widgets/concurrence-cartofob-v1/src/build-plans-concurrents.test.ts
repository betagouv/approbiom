import { describe, expect, it } from 'vitest'
import type { Approvisionnement } from '@shared/core/domain/entities/approvisionnement'
import {
    fournisseurEntreprise,
    fournisseurSansSiret,
    sameFournisseur,
} from '@shared/core/domain/value-objects/fournisseur'
import {
    DEPARTEMENT_FRANCAIS,
    PAYS_ETRANGER,
} from '@shared/core/domain/value-objects/provenance'
import {
    buildPlansConcurrents,
    getFournisseurOptions,
    type GetIsApprovisionnementRetenu,
} from './build-plans-concurrents'
import type { ConcurrenceRow } from './load-concurrence'

const SCIERIE_EXEMPLE = fournisseurEntreprise('11111111111111')
const FORET_FICTIVE = fournisseurEntreprise('22222222222222')

const denominationBySiret = new Map([
    ['11111111111111', 'Scierie Exemple'],
    ['22222222222222', 'Forêt Fictive'],
])

let nextId = 1
function approvisionnement(
    overrides: Partial<Approvisionnement> & { dep?: string }
): Approvisionnement {
    const { dep = '17', ...rest } = overrides

    return {
        id: nextId++,
        planDApprovisionnement: 1,
        ressource: '1A-PFA',
        provenance: { source: DEPARTEMENT_FRANCAIS, code: dep },
        fournisseur: SCIERIE_EXEMPLE,
        tonnageTotal: 100,
        ...rest,
    }
}

function row(
    planId: number,
    approvisionnements: readonly Approvisionnement[],
    overrides: Partial<ConcurrenceRow> = {}
): ConcurrenceRow {
    return {
        plan: {
            id: planId,
            installationNom: `Installation fictive ${planId}`,
            typeDePlan: 'création',
            departementDeSituation: 'Charente-Maritime',
            installationCommune: null,
            statut: 'projet',
        },
        ressource: 'Plaquettes forestières',
        ressourceCode: '1A-PFA',
        ressourceFamille: '1 Bois coupé',
        approvisionnements,
        tonnageTotal: approvisionnements.reduce(
            (sum, { tonnageTotal }) => sum + tonnageTotal,
            0
        ),
        ...overrides,
    }
}

const tousRetenus: GetIsApprovisionnementRetenu = () => true
const provenance =
    (...deps: string[]): GetIsApprovisionnementRetenu =>
    ({ provenance }) =>
        provenance.source === DEPARTEMENT_FRANCAIS &&
        deps.includes(provenance.code)

describe('buildPlansConcurrents', () => {
    it('keeps everything retenu when no filter is set', () => {
        const [plan] = buildPlansConcurrents(
            [
                row(1, [
                    approvisionnement({ dep: '17', tonnageTotal: 200 }),
                    approvisionnement({ dep: '79', tonnageTotal: 300 }),
                ]),
            ],
            tousRetenus,
            denominationBySiret
        )

        expect(plan.ressources[0]).toEqual({
            nom: 'Plaquettes forestières',
            code: '1A-PFA',
            famille: '1 Bois coupé',
            provenancesRetenues: ['17', '79'],
            fournisseursRetenus: ['Scierie Exemple'],
            tonnageRetenu: 500,
            tonnageTotal: 500,
        })
    })

    it('keeps only the provenances and fournisseurs retenus, and the tonnage retenu over the total', () => {
        const [plan] = buildPlansConcurrents(
            [
                row(1, [
                    approvisionnement({ dep: '17', tonnageTotal: 2500 }),
                    approvisionnement({
                        dep: '16',
                        fournisseur: FORET_FICTIVE,
                        tonnageTotal: 500,
                    }),
                ]),
            ],
            provenance('17'),
            denominationBySiret
        )

        expect(plan.ressources[0]).toMatchObject({
            provenancesRetenues: ['17'],
            fournisseursRetenus: ['Scierie Exemple'],
            tonnageRetenu: 2500,
            tonnageTotal: 3000,
        })
    })

    it('counts a provenance as retenue once one of its approvisionnements is', () => {
        const [plan] = buildPlansConcurrents(
            [
                row(1, [
                    approvisionnement({ dep: '17' }),
                    approvisionnement({
                        dep: '17',
                        fournisseur: FORET_FICTIVE,
                    }),
                ]),
            ],
            ({ fournisseur }) => sameFournisseur(fournisseur, SCIERIE_EXEMPLE),
            denominationBySiret
        )

        expect(plan.ressources[0].provenancesRetenues).toEqual(['17'])
    })

    it('drops a plan with no approvisionnement retenu', () => {
        const plans = buildPlansConcurrents(
            [
                row(1, [approvisionnement({ dep: '17' })]),
                row(2, [approvisionnement({ dep: '33' })]),
            ],
            provenance('17'),
            denominationBySiret
        )

        expect(plans.map(({ plan }) => plan.id)).toEqual([1])
    })

    it('drops the ressources without retenu of a plan that has some', () => {
        const [plan] = buildPlansConcurrents(
            [
                row(1, [approvisionnement({ dep: '17' })]),
                row(1, [approvisionnement({ dep: '86', tonnageTotal: 5800 })], {
                    ressource: 'Connexes de scierie',
                    ressourceCode: '2B-CIB',
                }),
            ],
            provenance('17'),
            denominationBySiret
        )

        expect(plan.ressources.map(({ nom }) => nom)).toEqual([
            'Plaquettes forestières',
        ])
    })

    it('keeps a ressource whose only approvisionnement retenu weighs nothing', () => {
        const [plan] = buildPlansConcurrents(
            [row(1, [approvisionnement({ dep: '17', tonnageTotal: 0 })])],
            provenance('17'),
            denominationBySiret
        )

        expect(plan.ressources[0]).toMatchObject({
            provenancesRetenues: ['17'],
            tonnageRetenu: 0,
        })
    })

    it('sums the tonnages of the plan over the ressources it keeps', () => {
        const [plan] = buildPlansConcurrents(
            [
                row(1, [
                    approvisionnement({ dep: '17', tonnageTotal: 2500 }),
                    approvisionnement({ dep: '16', tonnageTotal: 500 }),
                ]),
                row(1, [approvisionnement({ dep: '17', tonnageTotal: 1000 })], {
                    ressource: 'Bois bûche',
                    ressourceCode: '1B-BBU',
                }),
                row(1, [approvisionnement({ dep: '86', tonnageTotal: 5800 })], {
                    ressource: 'Connexes de scierie',
                    ressourceCode: '2B-CIB',
                }),
            ],
            provenance('17'),
            denominationBySiret
        )

        expect(plan).toMatchObject({ tonnageRetenu: 3500, tonnageTotal: 4000 })
    })

    it('groups by plan id, not by name', () => {
        const plans = buildPlansConcurrents(
            [
                row(1, [approvisionnement({})]),
                row(2, [approvisionnement({})], {
                    plan: { ...row(1, []).plan, id: 2 },
                }),
            ],
            tousRetenus,
            denominationBySiret
        )

        expect(plans).toHaveLength(2)
    })

    it('names a missing fournisseur « Non renseigné », listed last', () => {
        const [plan] = buildPlansConcurrents(
            [
                row(1, [
                    approvisionnement({ fournisseur: undefined }),
                    approvisionnement({ fournisseur: SCIERIE_EXEMPLE }),
                    approvisionnement({ fournisseur: FORET_FICTIVE }),
                ]),
            ],
            tousRetenus,
            denominationBySiret
        )

        expect(plan.ressources[0].fournisseursRetenus).toEqual([
            'Forêt Fictive',
            'Scierie Exemple',
            'Non renseigné',
        ])
    })

    it('names each provenance once, in numeric order, countries included', () => {
        const [plan] = buildPlansConcurrents(
            [
                row(1, [
                    approvisionnement({ dep: '79' }),
                    approvisionnement({ dep: '9' }),
                    approvisionnement({ dep: '79' }),
                    approvisionnement({
                        provenance: {
                            source: PAYS_ETRANGER,
                            libelle: 'Espagne',
                        },
                    }),
                ]),
            ],
            tousRetenus,
            denominationBySiret
        )

        expect(plan.ressources[0].provenancesRetenues).toEqual([
            '9',
            '79',
            'Espagne',
        ])
    })

    it('sorts the plans by installation, then by type, unnamed last', () => {
        const plan = (
            planId: number,
            installationNom: string,
            typeDePlan: string
        ) =>
            row(planId, [approvisionnement({})], {
                plan: { ...row(planId, []).plan, installationNom, typeDePlan },
            })

        const plans = buildPlansConcurrents(
            [
                plan(1, '', 'création'),
                plan(2, 'Réseau fictif', 'modification'),
                plan(3, 'chaufferie fictive 10', 'création'),
                plan(4, 'Réseau fictif', 'création'),
                plan(5, 'Chaufferie fictive 9', 'création'),
            ],
            tousRetenus,
            denominationBySiret
        )

        expect(
            plans.map(
                ({ plan }) => `${plan.installationNom} ${plan.typeDePlan}`
            )
        ).toEqual([
            'Chaufferie fictive 9 création',
            'chaufferie fictive 10 création',
            'Réseau fictif création',
            'Réseau fictif modification',
            ' création',
        ])
    })
})

describe('buildPlansConcurrents, fournisseurs sans SIRET', () => {
    it('names a fournisseur sans SIRET by its dénomination', () => {
        const [plan] = buildPlansConcurrents(
            [
                row(1, [
                    approvisionnement({
                        fournisseur: fournisseurSansSiret('Holzwerk Fiktiv'),
                    }),
                ]),
            ],
            tousRetenus,
            denominationBySiret
        )

        expect(plan.ressources[0].fournisseursRetenus).toEqual([
            'Holzwerk Fiktiv',
        ])
    })
})

describe('getFournisseurOptions', () => {
    it('offers the entreprises, then the fournisseurs sans SIRET named, in French order', () => {
        expect(
            getFournisseurOptions(
                [
                    {
                        siret: '11111111111111',
                        denomination: 'Scierie Exemple',
                    },
                    { siret: '33333333333333', denomination: '' },
                ],
                [
                    row(1, [
                        approvisionnement({
                            fournisseur:
                                fournisseurSansSiret('Holzwerk Fiktiv'),
                        }),
                        approvisionnement({
                            fournisseur:
                                fournisseurSansSiret('Holzwerk Fiktiv'),
                        }),
                        approvisionnement({ fournisseur: undefined }),
                    ]),
                ]
            )
        ).toEqual([
            { value: 'entreprise|33333333333333', label: '33333333333333' },
            { value: 'sans-siret|Holzwerk Fiktiv', label: 'Holzwerk Fiktiv' },
            { value: 'entreprise|11111111111111', label: 'Scierie Exemple' },
        ])
    })
})
