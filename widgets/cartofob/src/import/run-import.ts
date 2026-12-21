import type {
    CartofobPorts,
    FichierDocument,
    TableAffichee,
    VersionImport,
} from '../ports'
import { compteRendu } from '../regles/compte-rendu'
import { preparerImport } from '../regles/preparer-import'
import { DATE_DONNEES } from '../regles/source'
import {
    estFichierAttendu,
    lireExport,
    type ExportLu,
} from '../regles/read-export'
import type { ErreurBloquante, ExportCartofob } from '../regles/types'

export type Outil = {
    version: VersionImport | null
    fichiers: readonly FichierDocument[]
    // null without a version to read.
    exportLu: ExportLu | null
    tables: readonly TableAffichee[]
}

export type ResultatImport =
    | { statut: 'bloque'; erreurs: readonly ErreurBloquante[] }
    | { statut: 'fait' }

export class DejaImporteError extends Error {}

export async function chargerOutil(ports: CartofobPorts): Promise<Outil> {
    const [version, tables] = await Promise.all([
        ports.versions.derniere(),
        ports.regles.tables(),
    ])

    if (version === null) {
        return { version, fichiers: [], exportLu: null, tables }
    }

    const fichiers = await ports.fichiers.lister(version.documentIds)
    const contenus = await Promise.all(
        fichiers
            .filter(({ nom }) => estFichierAttendu(nom))
            .map(async ({ id, nom }) => ({
                nom,
                contenu: await ports.fichiers.telecharger(id),
            }))
    )
    const autresFichiers = fichiers
        .filter(({ nom }) => !estFichierAttendu(nom))
        .map(({ nom }) => nom)

    return {
        version,
        fichiers,
        exportLu: lireExport(contenus, autresFichiers),
        tables,
    }
}

/** Writes nothing when an error blocks the import, nor when the version was already imported. */
export async function lancerImport(
    ports: CartofobPorts,
    version: VersionImport,
    exportCartofob: ExportCartofob,
    maintenant: () => Date = () => new Date()
): Promise<ResultatImport> {
    // Read again: someone may have imported it since the widget was opened.
    const actuelle = await ports.versions.derniere()
    if (actuelle?.id !== version.id || actuelle.importFaitLe !== null) {
        throw new DejaImporteError(
            `La version ${version.version} a déjà été importée, ou n’est plus la dernière de Cartofob_outil_import. Rechargez le widget.`
        )
    }

    const resultat = preparerImport(
        exportCartofob,
        await ports.referentiels.charger()
    )

    if (resultat.erreurs.length > 0) {
        return { statut: 'bloque', erreurs: resultat.erreurs }
    }

    const faitLe = maintenant()

    await ports.import.enregistrer({
        versionId: version.id,
        installations: resultat.installations,
        consommations: resultat.consommations.aCreer,
        faitLe,
        compteRendu: compteRendu({
            version: version.version,
            faitLe,
            dateDonnees: DATE_DONNEES,
            resultat,
        }),
    })

    return { statut: 'fait' }
}
