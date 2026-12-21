import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { lireExport, texte, type FichierJoint } from './read-export'

function xlsx(nom: string, lignes: unknown[][]): FichierJoint {
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(
        workbook,
        XLSX.utils.aoa_to_sheet(lignes),
        'Feuil1'
    )

    return {
        nom,
        contenu: XLSX.write(workbook, {
            type: 'array',
            bookType: 'xlsx',
        }) as ArrayBuffer,
    }
}

const SITES = xlsx('ind_site.xlsx', [
    ['NUM_SITE', 'NOM_SITE', 'RAISON_SOCIALE', 'CODE_INSEE', 'VILLE'],
    [1, 'EHPAD', '0', '19275', 'Ussel'],
    [2, 'NULL', null, '2A004', 'Ajaccio'],
])

const ACTIVITES = xlsx('ind_activite.xlsx', [
    [
        'NUM_ACTIVITE',
        'NUM_SITE',
        'NOM_ACTIVITE',
        'MAITRE_OUVRAGE',
        'ACTIVITE',
        'CAPACITE_PROD',
        'UNITE_PRODUCTION',
    ],
    [1, 1, 'Chaufferie', null, 11, '1.5', 'MW'],
    [1, 2, null, 'Commune', 12, 3, 'kTB'],
])

const CONSOMMATIONS = xlsx('ind_conso_detail.xlsx', [
    [
        'NUM_SITE',
        'NUM_ACTIVITE',
        'ANNEE',
        'PRODUIT_CONSOMME',
        'REG_ORIGINE',
        'Q_CONSOMME',
        'UNITE_CONSO',
        'DATE_CREATION_FICHE',
        'TYPE_DONNEES',
        'SOURCE',
    ],
    [1, 1, 2023, '1A-PF', 75, '0.6', 'kTB', null, 10, 'ADEME'],
    [1, 1, 2023, 'NC', 99, 2, 'kTB', null, 9, 'MOFOB'],
])

describe('texte', () => {
    it('reads « NULL » and blanks as an empty cell', () => {
        expect([
            texte('NULL'),
            texte(' null '),
            texte('  '),
            texte(null),
        ]).toEqual(['', '', '', ''])
    })

    it('trims text and keeps numbers', () => {
        expect([texte(' Ussel '), texte(19275)]).toEqual(['Ussel', '19275'])
    })
})

describe('lireExport', () => {
    it('reads sites and activities, ignoring the other files', () => {
        const lu = lireExport([
            xlsx('PROD_EAB_sci.xlsx', [['A'], [1]]),
            SITES,
            ACTIVITES,
            CONSOMMATIONS,
        ])

        expect(lu).toEqual({
            export: {
                sites: [
                    {
                        numSite: 1,
                        nomSite: 'EHPAD',
                        codeInsee: '19275',
                        ville: 'Ussel',
                    },
                    {
                        numSite: 2,
                        nomSite: '',
                        codeInsee: '2A004',
                        ville: 'Ajaccio',
                    },
                ],
                activites: [
                    {
                        numActivite: 1,
                        numSite: 1,
                        nomActivite: 'Chaufferie',
                        maitreOuvrage: '',
                        activite: 11,
                        capaciteProd: '1.5',
                        uniteProduction: 'MW',
                    },
                    {
                        numActivite: 1,
                        numSite: 2,
                        nomActivite: '',
                        maitreOuvrage: 'Commune',
                        activite: 12,
                        capaciteProd: 3,
                        uniteProduction: 'kTB',
                    },
                ],
                consommations: [
                    {
                        numSite: 1,
                        numActivite: 1,
                        annee: 2023,
                        produitConsomme: '1A-PF',
                        regOrigine: 75,
                        quantite: '0.6',
                        uniteConso: 'kTB',
                        typeDonnees: 10,
                        source: 'ADEME',
                    },
                    {
                        numSite: 1,
                        numActivite: 1,
                        annee: 2023,
                        produitConsomme: 'NC',
                        regOrigine: 99,
                        quantite: 2,
                        uniteConso: 'kTB',
                        typeDonnees: 9,
                        source: 'MOFOB',
                    },
                ],
            },
            fichiersLus: [
                { nom: 'ind_site.xlsx', lignes: 2 },
                { nom: 'ind_activite.xlsx', lignes: 2 },
                { nom: 'ind_conso_detail.xlsx', lignes: 2 },
            ],
            fichiersIgnores: ['PROD_EAB_sci.xlsx'],
        })
    })

    it('reports every missing column', () => {
        const lu = lireExport([
            xlsx('ind_site.xlsx', [
                ['NUM_SITE', 'NOM_SITE'],
                [1, 'EHPAD'],
            ]),
            ACTIVITES,
            CONSOMMATIONS,
        ])

        expect(
            'erreurs' in lu &&
                lu.erreurs.map(({ erreur, valeur }) => [erreur, valeur])
        ).toEqual([
            ['Colonne manquante', 'CODE_INSEE'],
            ['Colonne manquante', 'VILLE'],
        ])
    })

    it('reports a missing or doubled file', () => {
        const lu = lireExport([SITES, SITES])

        expect(
            'erreurs' in lu &&
                lu.erreurs.map(({ erreur, valeur }) => [erreur, valeur])
        ).toEqual([
            ['Fichier en double', 'ind_site.xlsx'],
            ['Fichier manquant', 'ind_activite.xlsx'],
            ['Fichier manquant', 'ind_conso_detail.xlsx'],
        ])
    })
})
