import { afterEach, describe, expect, it, vi } from 'vitest'
import {
    DEPARTEMENT_FRANCAIS,
    PAYS_ETRANGER,
} from '@shared/core/domain/value-objects/provenance'
import type { ColumnMajorTable } from '../../helpers/grist-helpers'
import { COLUMNS, TABLE } from '../../types/grist-tables'
import { createGristApprovisionnementPort } from './grist-adapter-approvisionnement'
import {
    fournisseurEntreprise,
    fournisseurSansSiret,
} from '@shared/core/domain/value-objects/fournisseur'

const REFERENCED_TABLES: Record<string, ColumnMajorTable> = {
    [TABLE.metaRessource]: {
        id: [1],
        Code_ressource_Approbiom: ['PF'],
    },
    [TABLE.entreprise]: {
        id: [1],
        Siret: ['11111111111111'],
        Denomination: ['Scierie Picard'],
    },
    [TABLE.departement]: {
        id: [1, 2],
        DEP: ['87', '2A'],
        LIBELLE: ['Haute-Vienne', 'Corse-du-Sud'],
        REG: [1, 1],
    },
    [TABLE.attachment]: {
        id: [4],
        Plan_d_approvisionnement: [160],
        piece_jointe: [['L', 20]],
        type: ['excel ademe'],
    },
}

function mockGrist(approvisionnements: ColumnMajorTable) {
    const tables: Record<string, ColumnMajorTable> = {
        ...REFERENCED_TABLES,
        [TABLE.approvisionnement]: approvisionnements,
    }

    vi.stubGlobal('grist', {
        docApi: {
            fetchTable: vi.fn((tableId: string) =>
                Promise.resolve(tables[tableId])
            ),
        },
        ready: vi.fn(),
        onOptions: (
            handler: (
                options: unknown,
                settings: { accessLevel: string }
            ) => void
        ) => handler({}, { accessLevel: 'full' }),
    })
}

function drawnFrom(
    cells: readonly (readonly [departement: number, provenance: unknown])[]
): ColumnMajorTable {
    return {
        id: cells.map((_, index) => index + 1),
        Plan_d_approvisionnement: cells.map(() => 1),
        Ressource: cells.map(() => 1),
        Departement_de_provenance: cells.map(([departement]) => departement),
        Provenance: cells.map(([, provenance]) => provenance),
        Fournisseur: cells.map(() => 1),
        Denomination_entreprise_sans_siret: cells.map(() => ''),
        Total_en_tMv_an_: cells.map(() => 120),
        Source: cells.map(() => 0),
        Hypothese: cells.map(() => false),
        Commentaire: cells.map(() => ''),
    }
}

const provenancesOf = async () =>
    (await createGristApprovisionnementPort().list()).map(
        ({ provenance }) => provenance
    )

afterEach(() => {
    vi.unstubAllGlobals()
})

describe('createGristApprovisionnementPort', () => {
    it('reads the id of each approvisionnement', async () => {
        mockGrist({
            ...drawnFrom([
                [1, '87'],
                [1, '87'],
            ]),
            id: [12, 30],
        })

        const ids = (await createGristApprovisionnementPort().list()).map(
            ({ id }) => id
        )

        expect(ids).toEqual([12, 30])
    })

    it('reads the file an imported approvisionnement comes from', async () => {
        mockGrist({
            ...drawnFrom([
                [1, '87'],
                [1, '87'],
            ]),
            Source: [4, 0],
        })

        const sources = (await createGristApprovisionnementPort().list()).map(
            ({ source }) => source
        )

        expect(sources).toEqual([20, undefined])
    })

    it('reads the hypothesis and the comment of each approvisionnement', async () => {
        mockGrist({
            ...drawnFrom([
                [1, '87'],
                [1, '87'],
            ]),
            Hypothese: [true, 0],
            Commentaire: ['À confirmer', ''],
        })

        const read = (await createGristApprovisionnementPort().list()).map(
            ({ hypothese, commentaire }) => ({ hypothese, commentaire })
        )

        expect(read).toEqual([
            { hypothese: true, commentaire: 'À confirmer' },
            { hypothese: false, commentaire: '' },
        ])
    })

    it('reads a hypothesis Grist gives as 1', async () => {
        mockGrist({ ...drawnFrom([[1, '87']]), Hypothese: [1] })

        const [{ hypothese }] = await createGristApprovisionnementPort().list()

        expect(hypothese).toBe(true)
    })

    it('reads a fournisseur left empty as undefined', async () => {
        mockGrist({
            ...drawnFrom([
                [1, '87'],
                [1, '87'],
            ]),
            Fournisseur: [1, 0],
        })

        const fournisseurs = (
            await createGristApprovisionnementPort().list()
        ).map(({ fournisseur }) => fournisseur)

        expect(fournisseurs).toEqual([
            fournisseurEntreprise('11111111111111'),
            undefined,
        ])
    })

    it('reads a fournisseur sans SIRET off its dénomination', async () => {
        mockGrist({
            ...drawnFrom([
                [1, '87'],
                [1, '87'],
                [1, '87'],
            ]),
            Fournisseur: [0, 0, 1],
            Denomination_entreprise_sans_siret: [
                '  Holzwerk Fiktiv GmbH ',
                '   ',
                'Ignorée',
            ],
        })

        const fournisseurs = (
            await createGristApprovisionnementPort().list()
        ).map(({ fournisseur }) => fournisseur)

        expect(fournisseurs).toEqual([
            fournisseurSansSiret('Holzwerk Fiktiv GmbH'),
            undefined,
            fournisseurEntreprise('11111111111111'),
        ])
    })

    it('reads a provenance inside France off the département Ref', async () => {
        mockGrist(drawnFrom([[1, '87']]))

        await expect(provenancesOf()).resolves.toEqual([
            { source: DEPARTEMENT_FRANCAIS, code: '87' },
        ])
    })

    it('reads a provenance outside France off the text column', async () => {
        mockGrist(drawnFrom([[0, 'Allemagne']]))

        await expect(provenancesOf()).resolves.toEqual([
            { source: PAYS_ETRANGER, libelle: 'Allemagne' },
        ])
    })

    it('reads both kinds in a single load', async () => {
        mockGrist(
            drawnFrom([
                [1, '87'],
                [0, 'Allemagne'],
                [2, '2A'],
            ])
        )

        await expect(provenancesOf()).resolves.toEqual([
            { source: DEPARTEMENT_FRANCAIS, code: '87' },
            { source: PAYS_ETRANGER, libelle: 'Allemagne' },
            { source: DEPARTEMENT_FRANCAIS, code: '2A' },
        ])
    })

    it('takes the département code from the Ref, not from the text', async () => {
        mockGrist(drawnFrom([[1, 'Allemagne']]))

        await expect(provenancesOf()).resolves.toEqual([
            { source: DEPARTEMENT_FRANCAIS, code: '87' },
        ])
    })

    it('places a row filling neither cell nowhere, inside France', async () => {
        mockGrist(
            drawnFrom([
                [0, ''],
                [0, null],
            ])
        )

        await expect(provenancesOf()).resolves.toEqual([
            { source: DEPARTEMENT_FRANCAIS, code: '' },
            { source: DEPARTEMENT_FRANCAIS, code: '' },
        ])
    })

    it('refuses a document whose approvisionnements have no provenance column', async () => {
        const columns = drawnFrom([[0, 'Allemagne']])
        delete columns.Provenance

        mockGrist(columns)

        await expect(createGristApprovisionnementPort().list()).rejects.toThrow(
            /Provenance/
        )
    })

    describe('the ventilations of the ressource screen', () => {
        const summarised = (
            column: string,
            groups: readonly string[]
        ): ColumnMajorTable => ({
            Plan_d_approvisionnement: groups.map(() => 1),
            Ressource: groups.map(() => 1),
            Total_en_tMv_an_: groups.map(() => 120),
            Repartition: groups.map(() => 0.5),
            [column]: [...groups],
        })

        function mockSummary(tableId: string, columns: ColumnMajorTable) {
            vi.stubGlobal('grist', {
                docApi: {
                    fetchTable: vi.fn((requested: string) =>
                        Promise.resolve(
                            requested === tableId
                                ? columns
                                : REFERENCED_TABLES[requested]
                        )
                    ),
                },
                ready: vi.fn(),
            })
        }

        it('reads a région and a pays out of the same column', async () => {
            mockSummary(
                TABLE.totalByRegionOuPays,
                summarised(COLUMNS.totalByRegionOuPays[4], [
                    'Nouvelle-Aquitaine',
                    'Allemagne',
                ])
            )

            const groups =
                await createGristApprovisionnementPort().listGroupedByPlanRessourceAndRegionOuPays()

            expect(groups.map((group) => group.regionOuPays)).toEqual([
                'Nouvelle-Aquitaine',
                'Allemagne',
            ])
        })

        it('reads a département and a pays out of the provenance column', async () => {
            mockSummary(
                TABLE.totalByProvenance,
                summarised(COLUMNS.totalByProvenance[4], ['87', 'Allemagne'])
            )

            const groups =
                await createGristApprovisionnementPort().listGroupedByPlanRessourceAndProvenance()

            expect(groups.map((group) => group.provenance)).toEqual([
                '87',
                'Allemagne',
            ])
        })
    })
})

describe('createGristApprovisionnementPort().create', () => {
    function mockGristForCreate() {
        const create = vi.fn((records: unknown[]) =>
            Promise.resolve(records.map((_, index) => ({ id: 40 + index })))
        )
        const tables: Record<string, ColumnMajorTable> = {
            ...REFERENCED_TABLES,
            [TABLE.attachment]: {
                id: [4],
                Plan_d_approvisionnement: [160],
                piece_jointe: [['L', 20]],
                type: ['excel ademe'],
            },
        }

        vi.stubGlobal('grist', {
            docApi: {
                fetchTable: vi.fn((tableId: string) =>
                    Promise.resolve(tables[tableId])
                ),
            },
            getTable: () => ({ create }),
            ready: vi.fn(),
            onOptions: (
                handler: (
                    options: unknown,
                    settings: { accessLevel: string }
                ) => void
            ) => handler({}, { accessLevel: 'full' }),
        })

        return create
    }

    it('writes an approvisionnement with its Refs resolved', async () => {
        const create = mockGristForCreate()

        await createGristApprovisionnementPort().create([
            {
                planDApprovisionnement: 160,
                fournisseur: fournisseurEntreprise('11111111111111'),
                ressource: 'PF',
                provenance: { source: DEPARTEMENT_FRANCAIS, code: '2A' },
                tonnageTotal: 700,
                additionalDataFromDocument: 'PCI: 2,8',
                source: 20,
                hypothese: true,
                commentaire: 'À confirmer',
            },
            {
                planDApprovisionnement: 160,
                fournisseur: fournisseurEntreprise('11111111111111'),
                ressource: 'PF',
                provenance: { source: PAYS_ETRANGER, libelle: 'Espagne' },
                tonnageTotal: 300,
            },
        ])

        expect(create).toHaveBeenCalledWith([
            {
                fields: {
                    Plan_d_approvisionnement: 160,
                    Fournisseur: 1,
                    Denomination_entreprise_sans_siret: '',
                    Ressource: 1,
                    Departement_de_provenance: 2,
                    Pays_de_provenance: 'France',
                    Total_en_tMv_an_: 700,
                    Donnees_additionnelles_provenant_du_document: 'PCI: 2,8',
                    Source: 4,
                    Hypothese: true,
                    Commentaire: 'À confirmer',
                },
            },
            {
                fields: {
                    Plan_d_approvisionnement: 160,
                    Fournisseur: 1,
                    Denomination_entreprise_sans_siret: '',
                    Ressource: 1,
                    Departement_de_provenance: 0,
                    Pays_de_provenance: 'Espagne',
                    Total_en_tMv_an_: 300,
                    Donnees_additionnelles_provenant_du_document: '',
                    Source: 0,
                },
            },
        ])
    })

    it('gives back the ids Grist gave the rows, in their order', async () => {
        mockGristForCreate()
        const approvisionnement = {
            planDApprovisionnement: 160,
            ressource: 'PF',
            provenance: { source: DEPARTEMENT_FRANCAIS, code: '87' },
            tonnageTotal: 100,
        } as const

        await expect(
            createGristApprovisionnementPort().create([
                approvisionnement,
                approvisionnement,
            ])
        ).resolves.toEqual([40, 41])
    })

    it('writes an empty Ref for an approvisionnement without fournisseur', async () => {
        const create = mockGristForCreate()

        await createGristApprovisionnementPort().create([
            {
                planDApprovisionnement: 160,
                ressource: 'PF',
                provenance: { source: DEPARTEMENT_FRANCAIS, code: '87' },
                tonnageTotal: 100,
            },
        ])

        expect(create).toHaveBeenCalledWith([
            {
                fields: {
                    Plan_d_approvisionnement: 160,
                    Fournisseur: 0,
                    Denomination_entreprise_sans_siret: '',
                    Ressource: 1,
                    Departement_de_provenance: 1,
                    Pays_de_provenance: 'France',
                    Total_en_tMv_an_: 100,
                    Donnees_additionnelles_provenant_du_document: '',
                    Source: 0,
                },
            },
        ])
    })
})

describe('createGristApprovisionnementPort().update', () => {
    function mockGristForUpdate() {
        const update = vi.fn(() => Promise.resolve())

        vi.stubGlobal('grist', {
            docApi: {
                fetchTable: vi.fn((tableId: string) =>
                    Promise.resolve(
                        tableId === TABLE.approvisionnement
                            ? { id: [12] }
                            : REFERENCED_TABLES[tableId]
                    )
                ),
            },
            getTable: () => ({ update }),
            ready: vi.fn(),
            onOptions: (
                handler: (
                    options: unknown,
                    settings: { accessLevel: string }
                ) => void
            ) => handler({}, { accessLevel: 'full' }),
        })

        return update
    }

    it('writes the fields given, with their Refs resolved', async () => {
        const update = mockGristForUpdate()

        await createGristApprovisionnementPort().update(12, {
            fournisseur: fournisseurEntreprise('11111111111111'),
            ressource: 'PF',
            provenance: { source: DEPARTEMENT_FRANCAIS, code: '2A' },
            tonnageTotal: 450,
        })

        expect(update).toHaveBeenCalledWith({
            id: 12,
            fields: {
                Fournisseur: 1,
                Denomination_entreprise_sans_siret: '',
                Ressource: 1,
                Departement_de_provenance: 2,
                Pays_de_provenance: 'France',
                Total_en_tMv_an_: 450,
            },
        })
    })

    it('leaves the fields not given untouched', async () => {
        const update = mockGristForUpdate()

        await createGristApprovisionnementPort().update(12, {
            tonnageTotal: 450,
        })

        expect(update).toHaveBeenCalledWith({
            id: 12,
            fields: { Total_en_tMv_an_: 450 },
        })
    })

    it('clears the département of a provenance moved abroad', async () => {
        const update = mockGristForUpdate()

        await createGristApprovisionnementPort().update(12, {
            provenance: { source: PAYS_ETRANGER, libelle: 'Espagne' },
        })

        expect(update).toHaveBeenCalledWith({
            id: 12,
            fields: {
                Departement_de_provenance: 0,
                Pays_de_provenance: 'Espagne',
            },
        })
    })

    it('clears a fournisseur given as undefined', async () => {
        const update = mockGristForUpdate()

        await createGristApprovisionnementPort().update(12, {
            fournisseur: undefined,
        })

        expect(update).toHaveBeenCalledWith({
            id: 12,
            fields: { Fournisseur: 0, Denomination_entreprise_sans_siret: '' },
        })
    })

    it('writes a fournisseur sans SIRET as its dénomination, without a Ref', async () => {
        const update = mockGristForUpdate()

        await createGristApprovisionnementPort().update(12, {
            fournisseur: {
                type: 'sans-siret',
                denomination: ' Holzwerk Fiktiv ',
            },
        })

        expect(update).toHaveBeenCalledWith({
            id: 12,
            fields: {
                Fournisseur: 0,
                Denomination_entreprise_sans_siret: 'Holzwerk Fiktiv',
            },
        })
    })

    it('writes a blank dénomination as a fournisseur non renseigné', async () => {
        const update = mockGristForUpdate()

        await createGristApprovisionnementPort().update(12, {
            fournisseur: { type: 'sans-siret', denomination: '   ' },
        })

        expect(update).toHaveBeenCalledWith({
            id: 12,
            fields: { Fournisseur: 0, Denomination_entreprise_sans_siret: '' },
        })
    })
    it.each([
        [
            'fournisseur',
            { fournisseur: fournisseurEntreprise('99999999999999') },
            /Entreprise/,
        ],
        ['ressource', { ressource: 'XX' }, /Meta_Ressource/],
        [
            'département',
            { provenance: { source: DEPARTEMENT_FRANCAIS, code: '99' } },
            /INSEE_Departement/,
        ],
        ['document', { source: 999 }, /Piece_jointe/],
    ] as const)(
        'refuses a %s the document does not hold',
        async (_, approvisionnement, table) => {
            const update = mockGristForUpdate()

            await expect(
                createGristApprovisionnementPort().update(12, approvisionnement)
            ).rejects.toThrow(table)
            expect(update).not.toHaveBeenCalled()
        }
    )

    it('writes a blank département back without a Ref', async () => {
        const update = mockGristForUpdate()

        await createGristApprovisionnementPort().update(12, {
            provenance: { source: DEPARTEMENT_FRANCAIS, code: '' },
        })

        expect(update).toHaveBeenCalledWith({
            id: 12,
            fields: {
                Departement_de_provenance: 0,
                Pays_de_provenance: 'France',
            },
        })
    })
})

describe('createGristApprovisionnementPort().delete', () => {
    it('deletes the row of the approvisionnement', async () => {
        const destroy = vi.fn(() => Promise.resolve())
        vi.stubGlobal('grist', {
            getTable: (tableId: string) => {
                expect(tableId).toBe(TABLE.approvisionnement)
                return { destroy }
            },
            ready: vi.fn(),
            onOptions: (
                handler: (
                    options: unknown,
                    settings: { accessLevel: string }
                ) => void
            ) => handler({}, { accessLevel: 'full' }),
        })

        await createGristApprovisionnementPort().delete(12)

        expect(destroy).toHaveBeenCalledWith([12])
    })
})

describe('createGristApprovisionnementPort().listPaysDeProvenance', () => {
    it('says which column holds options it cannot read', async () => {
        vi.stubGlobal('grist', {
            docApi: {
                fetchTable: vi.fn((tableId: string) =>
                    Promise.resolve(
                        {
                            _grist_Tables: {
                                id: [3],
                                tableId: [TABLE.approvisionnement],
                            },
                            _grist_Tables_column: {
                                parentId: [3],
                                colId: ['Pays_de_provenance'],
                                widgetOptions: ['{not json'],
                            },
                        }[tableId]
                    )
                ),
            },
            ready: vi.fn(),
            onOptions: (
                handler: (
                    options: unknown,
                    settings: { accessLevel: string }
                ) => void
            ) => handler({}, { accessLevel: 'full' }),
        })

        await expect(
            createGristApprovisionnementPort().listPaysDeProvenance()
        ).rejects.toThrow(/Pays_de_provenance/)
    })
})

describe('createGristApprovisionnementPort().addPaysDeProvenance', () => {
    it('adds the country to the choices of Pays_de_provenance', async () => {
        const applyUserActions = vi.fn(() => Promise.resolve())
        const tables: Record<string, ColumnMajorTable> = {
            _grist_Tables: { id: [3], tableId: [TABLE.approvisionnement] },
            _grist_Tables_column: {
                parentId: [3],
                colId: ['Pays_de_provenance'],
                widgetOptions: [
                    JSON.stringify({
                        widget: 'TextBox',
                        choices: ['France', 'Espagne'],
                    }),
                ],
            },
        }
        vi.stubGlobal('grist', {
            docApi: {
                fetchTable: vi.fn((tableId: string) =>
                    Promise.resolve(tables[tableId])
                ),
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

        await createGristApprovisionnementPort().addPaysDeProvenance({
            libelle: 'Portugal',
        })

        expect(applyUserActions).toHaveBeenCalledWith([
            [
                'ModifyColumn',
                TABLE.approvisionnement,
                'Pays_de_provenance',
                {
                    widgetOptions: JSON.stringify({
                        widget: 'TextBox',
                        choices: ['France', 'Espagne', 'Portugal'],
                    }),
                },
            ],
        ])
    })
})
