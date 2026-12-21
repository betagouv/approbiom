import type {
    ConsommationACreer,
    InstallationACreer,
    Referentiels,
} from './regles/types'

/** A row of Cartofob_outil_import. */
export type VersionImport = {
    id: number
    version: string
    decisionsMetier: string
    modificationsStructure: string
    documentIds: readonly number[]
    importFaitLe: Date | null
    compteRendu: string
}

export type FichierDocument = {
    id: number
    nom: string
}

export type TableAffichee = {
    id: string
    colonnes: readonly { id: string; libelle: string }[]
    lignes: readonly Record<string, unknown>[]
}

export type EnregistrementImport = {
    versionId: VersionImport['id']
    installations: readonly InstallationACreer[]
    consommations: readonly ConsommationACreer[]
    faitLe: Date
    compteRendu: string
}

export type CartofobPorts = {
    versions: {
        // The last row of Cartofob_outil_import, null when there is none.
        derniere(): Promise<VersionImport | null>
    }
    fichiers: {
        lister(ids: readonly number[]): Promise<FichierDocument[]>
        telecharger(id: number): Promise<ArrayBuffer>
    }
    referentiels: {
        charger(): Promise<Referentiels>
    }
    regles: {
        // Cartofob_Correspondance, then the tables of correspondence of the codes.
        tables(): Promise<readonly TableAffichee[]>
    }
    import: {
        // All or nothing: the installations, their consumptions and the version's report, in one Grist action.
        enregistrer(enregistrement: EnregistrementImport): Promise<void>
    }
}
