import { describe, expect, it } from 'vitest'
import { cleActivite, preparerConsommations } from './preparer-consommations'
import type { ConsommationCartofob, Referentiels } from './types'

const REFERENTIELS: Referentiels = {
    communes: new Map(),
    usagesParLibelle: new Map(),
    typesParLibelle: new Map(),
    activites: new Map(),
    textesGeographiques: [],
    installations: [],
    regionsParCode: new Map([
        ['75', 1],
        ['01', 2],
    ]),
    produits: new Map([
        ['1A-PF', '1A-PFA'],
        ['NC', 'Autre'],
        ['3B-DB', '3BR1-BFVBD'],
    ]),
    ressourcesParCode: new Map([
        ['1A-PFA', 10],
        ['Autre', 17],
    ]),
}

const consommation = (
    champs: Partial<ConsommationCartofob> = {}
): ConsommationCartofob => ({
    numSite: 1,
    numActivite: 1,
    annee: 2023,
    produitConsomme: '1A-PF',
    regOrigine: 75,
    quantite: '0.6',
    uniteConso: 'kTB',
    typeDonnees: 10,
    source: 'ADEME',
    ...champs,
})

const preparer = (
    consommations: ConsommationCartofob[],
    activites: string[] = [cleActivite(1, 1)]
) => preparerConsommations(consommations, new Set(activites), REFERENTIELS)

describe('preparerConsommations', () => {
    it('keeps the year, quantity, type and raw source, and links the region and resource', () => {
        expect(preparer([consommation()]).aCreer).toEqual([
            {
                annee: 2023,
                regionId: 1,
                ressourceId: 10,
                quantiteKtb: 0.6,
                typeDonnees: 10,
                source: 'ADEME',
                cartofobSource:
                    '{"nom":"Cartofob","date":"2026-03-27","num_site":1,"num_activite":1,"annee":2023,"produit_consomme":"1A-PF","reg_origine":75}',
            },
        ])
    })

    it('starts the Cartofob_Source like the Source of the installation', () => {
        const [{ cartofobSource }] = preparer([consommation()]).aCreer

        expect(cartofobSource).toMatch(
            /^\{"nom":"Cartofob","date":"2026-03-27","num_site":1,"num_activite":1,/
        )
    })

    it('imports every data type and counts the real consumptions', () => {
        const prepare = preparer([
            consommation({ typeDonnees: 10 }),
            consommation({ typeDonnees: 9 }),
            consommation({ typeDonnees: null }),
        ])

        expect(prepare.aCreer).toHaveLength(3)
        expect(prepare.reelles).toBe(1)
    })

    it('pads a region code and leaves the region empty when INSEE does not know it', () => {
        const prepare = preparer([
            consommation({ regOrigine: 1 }),
            consommation({ regOrigine: 99 }),
            consommation({ regOrigine: 100 }),
            consommation({ regOrigine: null }),
        ])

        expect(prepare.aCreer.map(({ regionId }) => regionId)).toEqual([
            2,
            null,
            null,
            null,
        ])
        expect(prepare.sansRegion).toBe(3)
    })

    it('imports a consumption whose activity has no installation, and counts it', () => {
        const prepare = preparer([consommation(), consommation({ numSite: 2 })])

        expect(prepare.aCreer).toHaveLength(2)
        expect(prepare.sansInstallation).toBe(1)
    })

    it('keeps an empty quantity empty', () => {
        expect(
            preparer([consommation({ quantite: null })]).aCreer[0].quantiteKtb
        ).toBeNull()
    })

    it('blocks on an unknown unit, an unreadable quantity or an unknown product', () => {
        const prepare = preparer([
            consommation({ numActivite: 1, uniteConso: 'GWh' }),
            consommation({ numActivite: 2, quantite: 'beaucoup' }),
            consommation({ numActivite: 3, produitConsomme: 'XX' }),
            consommation({ numActivite: 4, produitConsomme: '3B-DB' }),
        ])

        expect(prepare.aCreer).toEqual([])
        expect(
            prepare.erreurs.map(({ erreur, numActivite, valeur }) => [
                erreur,
                numActivite,
                valeur,
            ])
        ).toEqual([
            ['Unité inconnue', 1, 'GWh'],
            ['Quantité illisible', 2, 'beaucoup'],
            ['Correspondance inconnue', 3, 'XX'],
            ['Correspondance inconnue', 4, '3BR1-BFVBD'],
        ])
    })
})
