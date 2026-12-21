import { describe, expect, it, vi } from 'vitest'
import type { Approvisionnement } from '@shared/core/domain/entities/approvisionnement'
import type { PlanDApprovisionnement } from '@shared/core/domain/entities/plan-d-approvisionnement'
import { DEPARTEMENT_FRANCAIS } from '@shared/core/domain/value-objects/provenance'
import { loadConcurrence, type ConcurrencePorts } from './load-concurrence'
import type { ConsommationCartofobLue } from './cartofob/consommation-port'

const consommationLue: ConsommationCartofobLue = {
    installationId: 3,
    installationCommune: null,
    annee: 2021,
    region: { reg: '75', libelle: 'Nouvelle-Aquitaine' },
    ressourceCode: '2B-CIB',
    quantiteKtb: 1.5,
    typeDonnee: 10,
    source: 'ADEME',
}

const approvisionnement: Approvisionnement = {
    id: 1,
    planDApprovisionnement: 7,
    ressource: '2B-CIB',
    provenance: { source: DEPARTEMENT_FRANCAIS, code: '17' },
    tonnageTotal: 300,
}

const plan = {
    id: 7,
    nom: 'Chaufferie fictive - création - projet',
    installation: 3,
    typeDePlan: 'création',
    statut: 'projet',
} as PlanDApprovisionnement

const listRessources = vi.fn(() =>
    Promise.resolve([
        {
            code: '2B-CIB',
            title: 'Connexes de scierie',
            famille: '2 Coproduits 1ère transfo Bois',
        },
    ])
)

/** Only what loadConcurrence reads; the other port methods are never called. */
function ports(
    approvisionnements: Approvisionnement[],
    consommations: ConsommationCartofobLue[] = []
): ConcurrencePorts {
    return {
        approvisionnements: {
            list: () => Promise.resolve(approvisionnements),
        },
        plans: { list: () => Promise.resolve([plan]) },
        installations: {
            list: () =>
                Promise.resolve([
                    { id: 3, nom: 'Chaufferie fictive', commune: '17300' },
                ]),
        },
        ressources: { list: listRessources },
        entreprises: { list: () => Promise.resolve([]) },
        consommationsCartofob: { list: () => Promise.resolve(consommations) },
        referentielGeo: {
            listDepartementsByRegion: () =>
                Promise.resolve([
                    {
                        region: { reg: '75', libelle: 'Nouvelle-Aquitaine' },
                        departements: [
                            { dep: '17', libelle: 'Charente-Maritime' },
                        ],
                    },
                ]),
            getCommuneCenterPosition: () => undefined,
            getCommuneNom: () => undefined,
            getDepartementContour: () => [],
            getCountryContour: () => [],
        },
    } as unknown as ConcurrencePorts
}

describe('loadConcurrence', () => {
    it('keys each row by its plan id, with its installation, type, ressource code and famille', async () => {
        const { approvisionnementsByPlanAndRessource } = await loadConcurrence(
            ports([approvisionnement])
        )

        expect(approvisionnementsByPlanAndRessource).toEqual([
            {
                plan: {
                    id: 7,
                    installationNom: 'Chaufferie fictive',
                    typeDePlan: 'création',
                    departementDeSituation: 'Charente-Maritime',
                    installationCommune: '17300',
                    statut: 'projet',
                },
                ressource: 'Connexes de scierie',
                ressourceCode: '2B-CIB',
                ressourceFamille: '2 Coproduits 1ère transfo Bois',
                approvisionnements: [approvisionnement],
                tonnageTotal: 300,
            },
        ])
    })

    it('keeps the plan id and the code of what the référentiels do not hold', async () => {
        const [row] = (
            await loadConcurrence(
                ports([
                    {
                        ...approvisionnement,
                        planDApprovisionnement: 99,
                        ressource: 'XX',
                    },
                ])
            )
        ).approvisionnementsByPlanAndRessource

        expect(row).toMatchObject({
            plan: { id: 99, installationNom: '', typeDePlan: '' },
            ressource: 'XX',
            ressourceCode: 'XX',
            ressourceFamille: '',
        })
    })

    it('asks only for the ressource properties it shows', async () => {
        await loadConcurrence(ports([]))

        expect(listRessources).toHaveBeenCalledWith([
            'code',
            'title',
            'famille',
        ])
    })

    it('gives each Cartofob consumption its installation, ressource and tonnage in tonnes', async () => {
        const { consommationsCartofob } = await loadConcurrence(
            ports([], [consommationLue])
        )

        expect(consommationsCartofob).toEqual([
            {
                installation: {
                    id: 3,
                    nom: 'Chaufferie fictive',
                    commune: '17300',
                    departementDeSituation: 'Charente-Maritime',
                },
                annee: 2021,
                region: { reg: '75', libelle: 'Nouvelle-Aquitaine' },
                ressource: {
                    code: '2B-CIB',
                    title: 'Connexes de scierie',
                    famille: '2 Coproduits 1ère transfo Bois',
                },
                tonnage: 1500,
                typeDonnee: 10,
                source: 'ADEME',
            },
        ])
    })

    it('places a Cartofob installation without plan at its own commune', async () => {
        const [consommation] = (
            await loadConcurrence(
                ports(
                    [],
                    [{ ...consommationLue, installationCommune: '51038' }]
                )
            )
        ).consommationsCartofob

        expect(consommation.installation.commune).toBe('51038')
    })

    it('leaves out a Cartofob consumption it cannot place or read', async () => {
        const { consommationsCartofob } = await loadConcurrence(
            ports(
                [],
                [
                    { ...consommationLue, installationId: null },
                    { ...consommationLue, installationId: 404 },
                    { ...consommationLue, ressourceCode: 'XX' },
                    { ...consommationLue, quantiteKtb: null },
                    { ...consommationLue, annee: null },
                    { ...consommationLue, typeDonnee: null },
                ]
            )
        )

        expect(consommationsCartofob).toEqual([])
    })
})
