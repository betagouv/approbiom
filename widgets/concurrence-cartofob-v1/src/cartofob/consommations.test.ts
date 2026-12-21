import { describe, expect, it } from 'vitest'
import type { DepartementsByRegion } from '@shared/core/application/ports/referentiel-geo'
import {
    buildInstallationsCartofob,
    getTypeDeDonneeLabel,
    getTypesDeDonnee,
    type ConsommationCartofob,
    type FiltresCartofob,
} from './consommations'

const grandEst: DepartementsByRegion = {
    region: { reg: '44', libelle: 'Grand Est' },
    departements: [
        { dep: '51', libelle: 'Marne' },
        { dep: '67', libelle: 'Bas-Rhin' },
    ],
}

const hautsDeFrance: DepartementsByRegion = {
    region: { reg: '32', libelle: 'Hauts-de-France' },
    departements: [{ dep: '02', libelle: 'Aisne' }],
}

const regions = [grandEst, hautsDeFrance]

const uvbb = {
    id: 1,
    nom: 'U.V.B.B.',
    commune: '51038',
    departementDeSituation: 'Marne',
}

const plaquettes = {
    code: '1A-PF',
    title: 'Plaquettes forestières',
    famille: '1 Bois coupé',
}

const connexes = {
    code: '2B-CIB',
    title: 'Connexes de scierie',
    famille: '2 Coproduits 1ère transfo Bois',
}

const consommation: ConsommationCartofob = {
    installation: uvbb,
    annee: 2021,
    region: grandEst.region,
    ressource: plaquettes,
    tonnage: 65_000,
    typeDonnee: 10,
    source: 'ADEME',
}

const reelles: FiltresCartofob = {
    types: [10],
    ressources: [],
    provenances: [],
}

describe('buildInstallationsCartofob', () => {
    it('groups an installation’s consumptions by ressource, with their régions, types, sources and tonnage', () => {
        const [installation] = buildInstallationsCartofob(
            [
                consommation,
                {
                    ...consommation,
                    region: hautsDeFrance.region,
                    tonnage: 1_000,
                },
                { ...consommation, region: null, tonnage: 500, source: '' },
                { ...consommation, ressource: connexes, tonnage: 3_000 },
            ],
            reelles,
            regions
        )

        expect(installation).toEqual({
            installation: uvbb,
            annee: 2021,
            ressources: [
                {
                    nom: 'Connexes de scierie',
                    code: '2B-CIB',
                    famille: '2 Coproduits 1ère transfo Bois',
                    regions: ['Grand Est'],
                    sansRegion: false,
                    types: [10],
                    sources: ['ADEME'],
                    tonnage: 3_000,
                },
                {
                    nom: 'Plaquettes forestières',
                    code: '1A-PF',
                    famille: '1 Bois coupé',
                    regions: ['Grand Est', 'Hauts-de-France'],
                    sansRegion: true,
                    types: [10],
                    sources: ['ADEME'],
                    tonnage: 66_500,
                },
            ],
            regions: ['44', '32'],
            tonnage: 69_500,
        })
    })

    it('keeps only the latest year known for the types chosen', () => {
        const [installation] = buildInstallationsCartofob(
            [
                { ...consommation, annee: 2019, tonnage: 1 },
                { ...consommation, annee: 2021, tonnage: 2 },
                { ...consommation, annee: 2023, typeDonnee: 9, tonnage: 4 },
            ],
            reelles,
            regions
        )

        expect(installation).toMatchObject({ annee: 2021, tonnage: 2 })
    })

    it('takes the latest year of all the types chosen together', () => {
        const [installation] = buildInstallationsCartofob(
            [
                { ...consommation, annee: 2021, tonnage: 2 },
                { ...consommation, annee: 2023, typeDonnee: 9, tonnage: 4 },
            ],
            { ...reelles, types: [10, 9] },
            regions
        )

        expect(installation).toMatchObject({
            annee: 2023,
            tonnage: 4,
            ressources: [{ types: [9] }],
        })
    })

    it('shows no installation when no type is chosen', () => {
        expect(
            buildInstallationsCartofob(
                [consommation],
                { ...reelles, types: [] },
                regions
            )
        ).toEqual([])
    })

    it('keeps the ressources chosen, and the installations left with some', () => {
        const installations = buildInstallationsCartofob(
            [
                consommation,
                { ...consommation, ressource: connexes },
                {
                    ...consommation,
                    installation: { ...uvbb, id: 2, nom: 'EBB' },
                },
            ],
            { ...reelles, ressources: ['Connexes de scierie'] },
            regions
        )

        expect(
            installations.map(({ installation, ressources }) => [
                installation.nom,
                ressources.map(({ nom }) => nom),
            ])
        ).toEqual([['U.V.B.B.', ['Connexes de scierie']]])
    })

    it('keeps a consumption whose région holds a département chosen, and leaves out those without région', () => {
        const [installation] = buildInstallationsCartofob(
            [
                consommation,
                { ...consommation, region: hautsDeFrance.region },
                { ...consommation, region: null },
            ],
            { ...reelles, provenances: ['67', 'Allemagne'] },
            regions
        )

        expect(installation.ressources).toEqual([
            expect.objectContaining({
                regions: ['Grand Est'],
                sansRegion: false,
            }),
        ])
        expect(installation.regions).toEqual(['44'])
    })

    it('sorts the installations by name, those without one last', () => {
        const installations = buildInstallationsCartofob(
            [
                consommation,
                {
                    ...consommation,
                    installation: { ...uvbb, id: 2, nom: '' },
                },
                {
                    ...consommation,
                    installation: { ...uvbb, id: 3, nom: 'EBB' },
                },
            ],
            reelles,
            regions
        )

        expect(
            installations.map(({ installation }) => installation.id)
        ).toEqual([3, 1, 2])
    })
})

describe('getTypesDeDonnee', () => {
    it('lists the types present, the most common first', () => {
        expect(
            getTypesDeDonnee([
                { ...consommation, typeDonnee: 9 },
                { ...consommation, typeDonnee: 10 },
                { ...consommation, typeDonnee: 9 },
            ])
        ).toEqual([9, 10])
    })
})

describe('getTypeDeDonneeLabel', () => {
    it('names Cartofob’s types, and the others by their code', () => {
        expect(getTypeDeDonneeLabel(10)).toBe('Consommation réelle')
        expect(getTypeDeDonneeLabel(12)).toBe('Type 12')
    })
})
