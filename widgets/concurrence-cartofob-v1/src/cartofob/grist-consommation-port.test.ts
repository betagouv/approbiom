import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ColumnMajorTable } from '@shared/infrastructure/grist/helpers/grist-helpers'
import { createGristConsommationCartofobPort } from './grist-consommation-port'

function mockGrist(tables: Record<string, ColumnMajorTable>) {
    vi.stubGlobal('grist', {
        docApi: {
            fetchTable: (tableId: string) =>
                Promise.resolve(tables[tableId] ?? {}),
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

afterEach(() => {
    vi.unstubAllGlobals()
})

describe('createGristConsommationCartofobPort', () => {
    it('reads each consumption with its région and ressource code, an empty Ref as null', async () => {
        mockGrist({
            Consommation_Cartofob: {
                id: [1, 2],
                Installation: [12, 0],
                Annee: [2021, 2023],
                Region_de_provenance: [5, 0],
                Ressource: [8, 0],
                Quantite_kTB_: [65.48842, null],
                Cartofob_Type_Donnee: [10, 9],
                Source: ['ADEME', ''],
            },
            INSEE_Region: { id: [5], REG: ['44'], LIBELLE: ['Grand Est'] },
            Meta_Ressource: { id: [8], Code_ressource_Approbiom: ['1A-PF'] },
            Installation: { id: [12], Commune: [40] },
            INSEE_Commune: { id: [40], COM: ['51038'] },
        })

        expect(await createGristConsommationCartofobPort().list()).toEqual([
            {
                installationId: 12,
                installationCommune: '51038',
                annee: 2021,
                region: { reg: '44', libelle: 'Grand Est' },
                ressourceCode: '1A-PF',
                quantiteKtb: 65.48842,
                typeDonnee: 10,
                source: 'ADEME',
            },
            {
                installationId: null,
                installationCommune: null,
                annee: 2023,
                region: null,
                ressourceCode: null,
                quantiteKtb: null,
                typeDonnee: 9,
                source: '',
            },
        ])
    })
})
