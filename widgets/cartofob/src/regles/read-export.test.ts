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
            },
            fichiersLus: [
                { nom: 'ind_site.xlsx', lignes: 2 },
                { nom: 'ind_activite.xlsx', lignes: 2 },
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
        ])
    })
})
