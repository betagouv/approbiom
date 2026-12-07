import { describe, expect, it } from 'vitest'
import type { Crb } from '@shared/core/domain/entities/crb'
import type { DemandeSubvention } from '@shared/core/domain/entities/demande-subvention'
import type { Entreprise } from '@shared/core/domain/entities/entreprise'
import type { Instruction } from '@shared/core/domain/entities/instruction'
import type { ProgrammeAide } from '@shared/core/domain/entities/programme-aide'
import {
    fournisseurEntreprise,
    fournisseurSansSiret,
    type Fournisseur,
} from '@shared/core/domain/value-objects/fournisseur'

import {
    getAppelsAProjet,
    composePlanDetails,
    type PlanDetail,
    type PlanDetailSources,
} from '@shared/core/application/services/plan-detail'

import type { PlanDApprovisionnement as Plan } from '@shared/core/domain/entities/plan-d-approvisionnement'

function plan(overrides: Partial<Plan> = {}): Plan {
    return {
        id: 1,
        nom: 'RCU Val Fleuri',
        installation: 1,
        typeDePlan: 'création',
        usage: 'énergie',
        natureDonnee: 'prévision',
        statut: 'projet',
        createdBy: null,
        createdAt: null,
        ...overrides,
    }
}

function programmeAide(overrides: Partial<ProgrammeAide> = {}): ProgrammeAide {
    return {
        id: 1,
        year: 2023,
        name: 'Biomasse Chaleur Industrie Agriculture Tertiaire',
        shortName: 'BCIAT',
        appelAProjet: 'BCIAT (2023)',
        laureat: null,
        ...overrides,
    }
}

const crbs: readonly Crb[] = [
    { id: 1, name: 'Nouvelle Aquitaine' },
    { id: 2, name: 'Occitanie' },
    { id: 3, name: 'Bretagne' },
    { id: 4, name: 'Grand Est' },
]

function instruction(overrides: Partial<Instruction> = {}): Instruction {
    return {
        id: 1,
        crb: 1,
        subvention: 1,
        name: 'Instruction 1',
        avisCrbRequis: true,
        dateSaisineCrb: null,
        dateAvisCrb: null,
        avisCRB: 'En attente',
        dateAvisPrefet: null,
        avisPrefet: 'En attente',
        phase: "En cours d'instruction",
        ...overrides,
    }
}

const valFleuri = plan()
const clairVillage = plan({ id: 2, nom: 'RCU Clair-Village' })

const bciat = programmeAide()
const bcib = programmeAide({
    id: 2,
    shortName: 'BCIB',
    appelAProjet: 'BCIB (2024)',
})

const demandeBciat: DemandeSubvention = {
    id: 1,
    programmeAide: bciat.id,
    planDApprovisionnement: valFleuri.id,
}

const demandeBcib: DemandeSubvention = {
    id: 2,
    programmeAide: bcib.id,
    planDApprovisionnement: valFleuri.id,
}

// Same programme, another plan.
const demandeVoisine: DemandeSubvention = {
    id: 3,
    programmeAide: bciat.id,
    planDApprovisionnement: clairVillage.id,
}

const scieriePicard: Entreprise = {
    siret: '11111111111111',
    denomination: 'Scierie Picard',
}
const cooperativeDuBois: Entreprise = {
    siret: '22222222222222',
    denomination: 'Coopérative du Bois',
}

const nouvelleAquitaine = instruction()
const occitanie = instruction({ id: 2, crb: 2, name: 'Instruction 2' })
const bretagne = instruction({
    id: 3,
    crb: 3,
    name: 'Instruction 3',
    subvention: demandeBcib.id,
})
const voisine = instruction({
    id: 4,
    crb: 4,
    name: 'Instruction 4',
    subvention: demandeVoisine.id,
})

function sources(
    overrides: Partial<PlanDetailSources> = {}
): PlanDetailSources {
    return {
        plans: [valFleuri, clairVillage],
        installations: [],
        departementsByRegion: [],
        demandesSubvention: [demandeBciat, demandeBcib, demandeVoisine],
        programmesAide: [bciat, bcib],
        instructions: [nouvelleAquitaine, occitanie, bretagne, voisine],
        crbs,
        approvisionnements: [],
        entreprises: [scieriePicard, cooperativeDuBois],
        ...overrides,
    }
}

const demandesOf = (plans: readonly PlanDetail[], id: Plan['id']) =>
    plans.find((plan) => plan.id === id)?.demandesSubvention ?? []

const nouvelleAquitaineInsee = {
    region: { reg: '75', libelle: 'Nouvelle-Aquitaine' },
    departements: [{ dep: '87', libelle: 'Haute-Vienne' }],
}

describe('composePlanDetails', () => {
    // 87085 is Saint-Junien, Haute-Vienne, Nouvelle-Aquitaine.
    it('places a plan at the commune of its installation', () => {
        const [premier] = composePlanDetails(
            sources({
                installations: [
                    { id: 1, nom: 'Chaufferie du Moulin', commune: '87085' },
                ],
                departementsByRegion: [nouvelleAquitaineInsee],
            })
        )

        expect(premier).toMatchObject({
            communeDeSituation: '87085',
            departementDeSituation: '87',
            installationRegion: 'Nouvelle-Aquitaine',
        })
    })

    it('names a plan after its installation', () => {
        const [premier] = composePlanDetails(
            sources({
                installations: [
                    { id: 1, nom: 'Chaufferie du Moulin', commune: '87085' },
                ],
            })
        )

        expect(premier.installationNom).toBe('Chaufferie du Moulin')
    })

    it('gives no installation name when the document leaves it empty', () => {
        const [premier] = composePlanDetails(
            sources({ installations: [{ id: 1, nom: '', commune: '87085' }] })
        )

        expect(premier.installationNom).toBeNull()
    })

    it('places a plan nowhere when no installation answers for it', () => {
        const [premier] = composePlanDetails(sources({ installations: [] }))

        expect(premier).toMatchObject({
            installationNom: null,
            communeDeSituation: null,
            departementDeSituation: null,
            installationRegion: null,
        })
    })

    it('names no région when the référentiel gathers no département', () => {
        const [premier] = composePlanDetails(
            sources({
                installations: [
                    { id: 1, nom: 'Chaufferie du Moulin', commune: '87085' },
                ],
                departementsByRegion: [],
            })
        )

        expect(premier).toMatchObject({
            departementDeSituation: '87',
            installationRegion: null,
        })
    })

    it('hangs one demande per programme the plan asked a subvention from', () => {
        expect(
            demandesOf(composePlanDetails(sources()), valFleuri.id).map(
                ({ programmeAide }) => programmeAide.shortName
            )
        ).toEqual(['BCIAT', 'BCIB'])
    })

    it('gathers the instructions of each demande under it', () => {
        const [premiere, seconde] = demandesOf(
            composePlanDetails(sources()),
            valFleuri.id
        )

        expect(premiere.instructions).toEqual([
            { ...nouvelleAquitaine, crbName: 'Nouvelle Aquitaine' },
            { ...occitanie, crbName: 'Occitanie' },
        ])
        expect(seconde.instructions).toEqual([
            { ...bretagne, crbName: 'Bretagne' },
        ])
    })

    it('reads no name for a CRB the document cannot name', () => {
        const inconnu = instruction({ crb: 99 })

        const [premiere] = demandesOf(
            composePlanDetails(sources({ instructions: [inconnu] })),
            valFleuri.id
        )

        expect(premiere.instructions).toEqual([{ ...inconnu, crbName: '' }])
    })

    it('leaves the demandes of every other plan where they are', () => {
        expect(
            demandesOf(composePlanDetails(sources()), valFleuri.id).flatMap(
                ({ instructions }) => instructions
            )
        ).not.toContainEqual({ ...voisine, crbName: 'Grand Est' })
    })

    it('reads nothing into a plan that carries no demande', () => {
        expect(
            demandesOf(
                composePlanDetails(sources({ demandesSubvention: [] })),
                valFleuri.id
            )
        ).toEqual([])
    })

    it('keeps two demandes filed under the same programme apart', () => {
        const secondeDemande: DemandeSubvention = { ...demandeBciat, id: 4 }
        const occitanieBis = instruction({ id: 5, crb: 2, subvention: 4 })

        const demandes = demandesOf(
            composePlanDetails(
                sources({
                    demandesSubvention: [demandeBciat, secondeDemande],
                    instructions: [nouvelleAquitaine, occitanieBis],
                })
            ),
            valFleuri.id
        )

        expect(demandes).toHaveLength(2)
        expect(demandes[1].instructions).toEqual([
            { ...occitanieBis, crbName: 'Occitanie' },
        ])
    })

    it('leaves out a demande whose programme cannot be named', () => {
        expect(
            demandesOf(
                composePlanDetails(sources({ programmesAide: [bcib] })),
                valFleuri.id
            )
        ).toHaveLength(1)
    })

    it('never hangs instructions on an unresolved demande', () => {
        // An empty Ref reads as 0 on both sides.
        const orpheline = instruction({ id: 6, crb: 5, subvention: 0 })

        expect(
            demandesOf(
                composePlanDetails(
                    sources({
                        demandesSubvention: [{ ...demandeBciat, id: 0 }],
                        instructions: [orpheline],
                    })
                ),
                valFleuri.id
            )[0].instructions
        ).toEqual([])
    })
})

describe('composePlanDetails, fournisseurs', () => {
    const approvisionnement = (
        planDApprovisionnement: Plan['id'],
        fournisseur?: Fournisseur
    ) => ({ planDApprovisionnement, fournisseur })

    const fournisseursOf = (sources: PlanDetailSources, id: Plan['id']) =>
        composePlanDetails(sources).find((plan) => plan.id === id)?.fournisseurs

    it('names each fournisseur of the plan once, sans SIRET included', () => {
        expect(
            fournisseursOf(
                sources({
                    approvisionnements: [
                        approvisionnement(
                            valFleuri.id,
                            fournisseurEntreprise(scieriePicard.siret)
                        ),
                        approvisionnement(
                            valFleuri.id,
                            fournisseurSansSiret('Holzwerk Fiktiv')
                        ),
                        approvisionnement(
                            valFleuri.id,
                            fournisseurEntreprise(scieriePicard.siret)
                        ),
                        approvisionnement(
                            valFleuri.id,
                            fournisseurSansSiret(' Holzwerk Fiktiv ')
                        ),
                        approvisionnement(valFleuri.id),
                        approvisionnement(
                            clairVillage.id,
                            fournisseurEntreprise(cooperativeDuBois.siret)
                        ),
                    ],
                }),
                valFleuri.id
            )
        ).toEqual([
            {
                key: `entreprise|${scieriePicard.siret}`,
                label: scieriePicard.denomination,
            },
            { key: 'sans-siret|Holzwerk Fiktiv', label: 'Holzwerk Fiktiv' },
        ])
    })

    it('names an entreprise missing from the directory by its SIRET', () => {
        expect(
            fournisseursOf(
                sources({
                    approvisionnements: [
                        approvisionnement(
                            valFleuri.id,
                            fournisseurEntreprise('99999999999999')
                        ),
                    ],
                }),
                valFleuri.id
            )
        ).toEqual([
            { key: 'entreprise|99999999999999', label: '99999999999999' },
        ])
    })
})

describe('getAppelsAProjet', () => {
    const appelsOf = (id: Plan['id']) => {
        const plans = composePlanDetails(sources())

        return getAppelsAProjet(plans.find((plan) => plan.id === id)!)
    }

    it('names every appel the plan’s demandes were filed under', () => {
        expect(appelsOf(valFleuri.id)).toEqual(['BCIAT (2023)', 'BCIB (2024)'])
    })

    it('names an appel once, however many demandes were filed under it', () => {
        expect(appelsOf(clairVillage.id)).toEqual(['BCIAT (2023)'])
    })

    it('reads no appel off a programme the document left without one', () => {
        const plans = composePlanDetails(
            sources({
                demandesSubvention: [demandeBciat],
                programmesAide: [programmeAide({ appelAProjet: '' })],
            })
        )

        expect(getAppelsAProjet(plans[0])).toEqual([])
    })
})
