import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ColumnMajorTable } from '@shared/infrastructure/grist/helpers/grist-helpers'
import { createGristCartofobPorts } from './grist-ports'

function mockGrist(tables: Record<string, ColumnMajorTable> = {}) {
    const applyUserActions = vi.fn(() => Promise.resolve())

    vi.stubGlobal('grist', {
        docApi: {
            fetchTable: (tableId: string) =>
                Promise.resolve(tables[tableId] ?? {}),
            applyUserActions,
        },
        ready: vi.fn(),
        onOptions: (
            handler: (
                options: unknown,
                settings: { accessLevel: string }
            ) => void
        ) => handler({}, { accessLevel: 'full' }),
    })

    return { applyUserActions }
}

afterEach(() => {
    vi.unstubAllGlobals()
})

describe('createGristCartofobPorts', () => {
    it('reads the last version of Cartofob_outil_import', async () => {
        mockGrist({
            Cartofob_outil_import: {
                id: [1, 2],
                Version: ['v1', 'v2'],
                Decisions_metier: ['', 'Décisions'],
                Modifications_structure: ['', 'Ajout'],
                Document: [null, ['L', 7, 8]],
                Import_fait_le: [null, 1797864120],
                Compte_rendu: ['', 'Fait'],
            },
        })

        await expect(
            createGristCartofobPorts().versions.derniere()
        ).resolves.toEqual({
            id: 2,
            version: 'v2',
            decisionsMetier: 'Décisions',
            modificationsStructure: 'Ajout',
            documentIds: [7, 8],
            importFaitLe: new Date(1797864120 * 1000),
            compteRendu: 'Fait',
        })
    })

    it('reads the communes, preferring the commune to the commune déléguée, and the regions and resources', async () => {
        mockGrist({
            INSEE_Commune: {
                id: [1, 2],
                COM: ['49092', '49092'],
                TYPECOM: ['COMD', 'COM'],
                LIBELLE: ['Chemillé', 'Chemillé-en-Anjou'],
            },
            Usage: { id: [], Libelle: [] },
            Type_d_installation: { id: [], Type_installation: [] },
            Cartofob_Activite_x_Usage_Type: {
                activite_ppale: [],
                Correspondance_usage_detaille_Approbiom: [],
                Correspondance_type_installation_Approbiom: [],
            },
            INSEE_Departement: { id: [1], LIBELLE: ['Maine-et-Loire'] },
            INSEE_Region: {
                id: [1],
                REG: ['52'],
                LIBELLE: ['Pays de la Loire'],
            },
            Installation: {
                id: [5],
                Nom: ['Chaufferie'],
                Exploitant: [null],
                Proprietaire: [null],
                Commune: [1],
            },
            Cartofob_Produit_x_Ressource: {
                Cartofob_produit_consomme: ['1A-PF'],
                Code_ressource_Approbiom: ['1A-PFA'],
            },
            Meta_Ressource: { id: [3], Code_ressource_Approbiom: ['1A-PFA'] },
        })

        const referentiels =
            await createGristCartofobPorts().referentiels.charger()

        expect(referentiels.communes.get('49092')).toEqual({
            id: 2,
            com: '49092',
            libelle: 'Chemillé-en-Anjou',
        })
        expect(referentiels.installations[0].commune).toEqual({
            id: 1,
            com: '49092',
            libelle: 'Chemillé',
        })
        expect(referentiels.textesGeographiques).toEqual([
            'Maine-et-Loire',
            '52',
            'Pays de la Loire',
        ])
        expect(referentiels.regionsParCode).toEqual(new Map([['52', 1]]))
        expect(referentiels.produits).toEqual(new Map([['1A-PF', '1A-PFA']]))
        expect(referentiels.ressourcesParCode).toEqual(new Map([['1A-PFA', 3]]))
    })

    it('adds the installations, then their consumptions, and writes the report in one Grist action', async () => {
        const { applyUserActions } = mockGrist()

        await createGristCartofobPorts().import.enregistrer({
            versionId: 1,
            faitLe: new Date(1797864120 * 1000),
            compteRendu: 'Fait',
            installations: [
                {
                    numSite: 1,
                    numActivite: 1,
                    nom: 'EHPAD – Chaufferie',
                    communeId: null,
                    codeInsee: '19200',
                    ville: 'Ussel',
                    maitreOuvrage: '',
                    nomSite: 'EHPAD',
                    nomActivite: 'Chaufferie',
                    usageDetailleId: 4,
                    typeId: null,
                    puissanceMw: 1.5,
                    capaciteProductionKtb: null,
                    source: '{"nom":"Cartofob"}',
                    doublons: '',
                },
            ],
            consommations: [
                {
                    annee: 2023,
                    regionId: null,
                    ressourceId: 10,
                    quantiteKtb: 0.6,
                    typeDonnees: 10,
                    source: 'ADEME',
                    cartofobSource: '{"nom":"Cartofob","annee":2023}',
                },
            ],
        })

        expect(applyUserActions).toHaveBeenCalledExactlyOnceWith([
            [
                'BulkAddRecord',
                'Installation',
                [null],
                {
                    Nom: ['EHPAD – Chaufferie'],
                    Commune: [0],
                    Usage_detaille: [4],
                    Type: [0],
                    Puissance_de_l_installation_en_Mega_Watt_: [1.5],
                    Capacite_de_production_kTB: [null],
                    Source: ['{"nom":"Cartofob"}'],
                    Cartofob_Doublon: [''],
                },
            ],
            [
                'BulkAddRecord',
                'Consommation_Cartofob',
                [null],
                {
                    Annee: [2023],
                    Region_de_provenance: [0],
                    Ressource: [10],
                    Quantite_kTB_: [0.6],
                    Cartofob_Type_Donnee: [10],
                    Source: ['ADEME'],
                    Cartofob_Source: ['{"nom":"Cartofob","annee":2023}'],
                },
            ],
            [
                'UpdateRecord',
                'Cartofob_outil_import',
                1,
                { Import_fait_le: 1797864120, Compte_rendu: 'Fait' },
            ],
        ])
    })
})
