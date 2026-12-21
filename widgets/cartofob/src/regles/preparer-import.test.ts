import { describe, expect, it } from 'vitest'
import { nomInstallation, preparerImport } from './preparer-import'
import type {
    ActiviteCartofob,
    InstallationExistante,
    Referentiels,
    SiteCartofob,
} from './types'

const USSEL = { id: 10, com: '19275', libelle: 'Ussel' }

function referentiels(
    installations: readonly InstallationExistante[] = []
): Referentiels {
    return {
        communes: new Map([
            ['19275', USSEL],
            ['01004', { id: 11, com: '01004', libelle: 'Ambérieu-en-Bugey' }],
        ]),
        usagesParLibelle: new Map([
            ['chaleur urbaine', 1],
            ['BO', 2],
        ]),
        typesParLibelle: new Map([['ligne de sciage', 3]]),
        activites: new Map([
            [14, { usageDetaille: 'chaleur urbaine', type: '' }],
            [3, { usageDetaille: 'BO', type: 'ligne de sciage' }],
            [16, { usageDetaille: '', type: '' }],
        ]),
        textesGeographiques: [],
        installations,
        regionsParCode: new Map(),
        produits: new Map(),
        ressourcesParCode: new Map(),
    }
}

const site = (champs: Partial<SiteCartofob> = {}): SiteCartofob => ({
    numSite: 1,
    nomSite: 'EHPAD',
    codeInsee: '19275',
    ville: 'Ussel',
    ...champs,
})

const activite = (
    champs: Partial<ActiviteCartofob> = {}
): ActiviteCartofob => ({
    numActivite: 1,
    numSite: 1,
    nomActivite: 'Chaufferie',
    maitreOuvrage: '',
    activite: 14,
    capaciteProd: '1.5',
    uniteProduction: 'MW',
    ...champs,
})

const preparer = (
    activites: ActiviteCartofob[],
    sites: SiteCartofob[] = [site()],
    installations?: InstallationExistante[]
) =>
    preparerImport(
        { sites, activites, consommations: [] },
        referentiels(installations)
    )

describe('nomInstallation', () => {
    it('joins the site and activity names when they differ', () => {
        expect(nomInstallation('EHPAD', 'Chaufferie')).toBe(
            'EHPAD – Chaufferie'
        )
    })

    it('keeps one name when they only differ by case or spaces, or one is empty', () => {
        expect(nomInstallation('Scierie  Dupont', 'scierie dupont')).toBe(
            'Scierie  Dupont'
        )
        expect(nomInstallation('EHPAD', '')).toBe('EHPAD')
        expect(nomInstallation('', 'Chaufferie')).toBe('Chaufferie')
    })
})

describe('preparerImport', () => {
    it('turns an activity into an installation', () => {
        const { installations, erreurs } = preparer([activite()])

        expect(erreurs).toEqual([])
        expect(installations).toEqual([
            expect.objectContaining({
                nom: 'EHPAD – Chaufferie',
                communeId: 10,
                usageDetailleId: 1,
                typeId: null,
                puissanceMw: 1.5,
                capaciteProductionKtb: null,
                source: '{"nom":"Cartofob","date":"2026-03-27","num_site":1,"num_activite":1}',
                doublons: '',
            }),
        ])
    })

    it('reads the usage and the type from the activity code', () => {
        const [installation] = preparer([
            activite({ activite: 3 }),
        ]).installations

        expect(installation).toMatchObject({ usageDetailleId: 2, typeId: 3 })
    })

    it('leaves out an activity with neither site nor activity name', () => {
        const resultat = preparer(
            [activite({ nomActivite: '' })],
            [site({ nomSite: '' })]
        )

        expect(resultat).toMatchObject({
            activitesLues: 1,
            ecartees: 1,
            installations: [],
        })
    })

    it('creates an installation without commune when the INSEE code is unknown', () => {
        const resultat = preparer([activite()], [site({ codeInsee: '19200' })])

        expect(resultat.sansCommune).toBe(1)
        expect(resultat.installations[0].communeId).toBeNull()
    })

    it('pads an INSEE code that lost its leading zero', () => {
        const [installation] = preparer(
            [activite()],
            [site({ codeInsee: '1004' })]
        ).installations

        expect(installation.communeId).toBe(11)
    })

    it('puts kTB in the production capacity, and leaves 0 or nothing empty', () => {
        const [ktb, zero, vide] = preparer([
            activite({ capaciteProd: 26, uniteProduction: 'kTB' }),
            activite({ capaciteProd: '0', uniteProduction: 'MW' }),
            activite({ capaciteProd: null, uniteProduction: 'MW' }),
        ]).installations

        expect(ktb).toMatchObject({
            puissanceMw: null,
            capaciteProductionKtb: 26,
        })
        expect(zero).toMatchObject({
            puissanceMw: null,
            capaciteProductionKtb: null,
        })
        expect(vide).toMatchObject({
            puissanceMw: null,
            capaciteProductionKtb: null,
        })
    })

    it('blocks on an unknown unit, an unreadable capacity or an unknown correspondence', () => {
        const { erreurs } = preparer([
            activite({ numActivite: 1, uniteProduction: 'GWh' }),
            activite({ numActivite: 2, capaciteProd: 'beaucoup' }),
            activite({ numActivite: 3, activite: 99 }),
            activite({ numActivite: 4, numSite: 7 }),
        ])

        expect(
            erreurs.map(({ erreur, numActivite, valeur }) => [
                erreur,
                numActivite,
                valeur,
            ])
        ).toEqual([
            ['Unité inconnue', 1, 'GWh'],
            ['Capacité illisible', 2, 'beaucoup'],
            ['Correspondance inconnue', 3, '99'],
            ['Site inconnu', 4, '7'],
        ])
    })

    it('blocks on a usage or type label missing from Approbiom', () => {
        const prepare = preparerImport(
            {
                sites: [site()],
                activites: [activite({ activite: 3 })],
                consommations: [],
            },
            { ...referentiels(), typesParLibelle: new Map() }
        )

        expect(prepare.erreurs).toEqual([
            expect.objectContaining({
                erreur: 'Correspondance inconnue',
                valeur: 'ligne de sciage',
                explication: expect.stringContaining(
                    'Type_d_installation'
                ) as string,
            }),
        ])
    })

    it('flags and counts possible duplicates', () => {
        const ehpad = {
            id: 5,
            nom: 'EHPAD Ussel',
            exploitant: '',
            proprietaire: '',
            commune: USSEL,
        }
        const resultat = preparer(
            [
                activite({ nomActivite: 'Résidence Les Tilleuls' }),
                activite({ numActivite: 2, nomActivite: 'Tilleuls' }),
            ],
            [site({ nomSite: 'Les Tilleuls' })],
            [{ ...ehpad, nom: 'Résidence Les Tilleuls' }]
        )

        expect(resultat.installations.map(({ doublons }) => doublons)).toEqual([
            '5 – Résidence Les Tilleuls',
            '5 – Résidence Les Tilleuls',
        ])
        expect(resultat.doublons).toEqual({ activites: 2, installations: 1 })
    })

    it('prepares the consumptions too, and blocks on their errors', () => {
        const consommation = {
            numSite: 1,
            numActivite: 1,
            annee: 2023,
            produitConsomme: '1A-PF',
            regOrigine: 75,
            quantite: 2,
            uniteConso: 'kTB',
            typeDonnees: 10,
            source: 'ADEME',
        }
        const resultat = preparerImport(
            {
                sites: [site(), site({ numSite: 2, nomSite: '' })],
                activites: [
                    activite(),
                    activite({ numSite: 2, nomActivite: '' }),
                ],
                consommations: [
                    consommation,
                    { ...consommation, numSite: 2 },
                    { ...consommation, uniteConso: 'GWh' },
                ],
            },
            {
                ...referentiels(),
                produits: new Map([['1A-PF', '1A-PFA']]),
                ressourcesParCode: new Map([['1A-PFA', 10]]),
            }
        )

        expect(resultat.consommations).toMatchObject({
            reelles: 2,
            sansInstallation: 1,
        })
        expect(resultat.erreurs.map(({ erreur }) => erreur)).toEqual([
            'Unité inconnue',
        ])
    })
})
