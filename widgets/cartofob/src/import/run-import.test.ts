import { describe, expect, it, vi } from 'vitest'
import type { CartofobPorts, VersionImport } from '../ports'
import type { ExportCartofob, Referentiels } from '../regles/types'
import { chargerOutil, DejaImporteError, lancerImport } from './run-import'

const VERSION: VersionImport = {
    id: 1,
    version: 'v1',
    decisionsMetier: '',
    modificationsStructure: '',
    documentIds: [7],
    importFaitLe: null,
    compteRendu: '',
}

const REFERENTIELS: Referentiels = {
    communes: new Map([['19275', { id: 10, com: '19275', libelle: 'Ussel' }]]),
    usagesParLibelle: new Map([['chaleur urbaine', 1]]),
    typesParLibelle: new Map(),
    activites: new Map([[14, { usageDetaille: 'chaleur urbaine', type: '' }]]),
    textesGeographiques: [],
    installations: [],
    regionsParCode: new Map([['75', 1]]),
    produits: new Map([['1A-PF', '1A-PFA']]),
    ressourcesParCode: new Map([['1A-PFA', 10]]),
}

const EXPORT: ExportCartofob = {
    sites: [
        { numSite: 1, nomSite: 'EHPAD', codeInsee: '19275', ville: 'Ussel' },
    ],
    activites: [
        {
            numActivite: 1,
            numSite: 1,
            nomActivite: 'Chaufferie',
            maitreOuvrage: '',
            activite: 14,
            capaciteProd: 1.5,
            uniteProduction: 'MW',
        },
    ],
    consommations: [
        {
            numSite: 1,
            numActivite: 1,
            annee: 2023,
            produitConsomme: '1A-PF',
            regOrigine: 75,
            quantite: 2,
            uniteConso: 'kTB',
            typeDonnees: 10,
            source: 'ADEME',
        },
    ],
}

function fakePorts(version: VersionImport | null = VERSION) {
    const enregistrer = vi.fn(() => Promise.resolve())
    const telecharger = vi.fn(() => Promise.resolve(new ArrayBuffer(0)))

    const ports: CartofobPorts = {
        versions: { derniere: () => Promise.resolve(version) },
        fichiers: {
            lister: () => Promise.resolve([{ id: 7, nom: 'notes.txt' }]),
            telecharger,
        },
        referentiels: { charger: () => Promise.resolve(REFERENTIELS) },
        regles: { tables: () => Promise.resolve([]) },
        import: { enregistrer },
    }

    return { ports, enregistrer, telecharger }
}

const MAINTENANT = () => new Date('2026-12-21T14:42:00Z')

describe('chargerOutil', () => {
    it('names the ignored files without downloading them', async () => {
        const { ports, telecharger } = fakePorts()

        const outil = await chargerOutil(ports)

        expect(outil.fichiers).toEqual([{ id: 7, nom: 'notes.txt' }])
        expect(outil.exportLu).toMatchObject({
            fichiersIgnores: ['notes.txt'],
        })
        expect(telecharger).not.toHaveBeenCalled()
    })

    it('reads no file without a version', async () => {
        const { ports } = fakePorts(null)

        await expect(chargerOutil(ports)).resolves.toMatchObject({
            version: null,
            exportLu: null,
        })
    })
})

describe('lancerImport', () => {
    it('creates the installations and their consumptions, and writes the report in one go', async () => {
        const { ports, enregistrer } = fakePorts()

        await expect(
            lancerImport(ports, VERSION, EXPORT, MAINTENANT)
        ).resolves.toEqual({
            statut: 'fait',
        })

        expect(enregistrer).toHaveBeenCalledWith({
            versionId: 1,
            installations: [
                expect.objectContaining({ nom: 'EHPAD – Chaufferie' }),
            ],
            consommations: [
                expect.objectContaining({ annee: 2023, ressourceId: 10 }),
            ],
            faitLe: MAINTENANT(),
            compteRendu: expect.stringContaining(
                'Import fait le 21/12/2026 à 15:42'
            ) as string,
        })
    })

    it('writes nothing when an error blocks the import', async () => {
        const { ports, enregistrer } = fakePorts()
        const enGWh = {
            ...EXPORT,
            activites: [{ ...EXPORT.activites[0], uniteProduction: 'GWh' }],
        }

        await expect(
            lancerImport(ports, VERSION, enGWh, MAINTENANT)
        ).resolves.toMatchObject({
            statut: 'bloque',
            erreurs: [{ erreur: 'Unité inconnue' }],
        })
        expect(enregistrer).not.toHaveBeenCalled()
    })

    it('refuses a version imported since the widget was opened', async () => {
        const { ports, enregistrer } = fakePorts({
            ...VERSION,
            importFaitLe: MAINTENANT(),
        })

        await expect(
            lancerImport(ports, VERSION, EXPORT, MAINTENANT)
        ).rejects.toThrow(DejaImporteError)
        expect(enregistrer).not.toHaveBeenCalled()
    })

    it('refuses a version that is no longer the last one', async () => {
        const { ports, enregistrer } = fakePorts({ ...VERSION, id: 2 })

        await expect(
            lancerImport(ports, VERSION, EXPORT, MAINTENANT)
        ).rejects.toThrow(DejaImporteError)
        expect(enregistrer).not.toHaveBeenCalled()
    })
})
