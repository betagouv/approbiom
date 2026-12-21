import { createGristAttachmentPort } from '@shared/infrastructure/grist/adapters/grist-adapter-attachment'
import { getAttachmentsMetadata } from '@shared/infrastructure/grist/helpers/grist-attachments'
import {
    asDate,
    asIdList,
    asNumber,
    asString,
    fetchRows,
    type GristRow,
} from '@shared/infrastructure/grist/helpers/grist-helpers'
import { gristReady } from '@shared/infrastructure/grist/helpers/grist-ready'
import { TABLE } from '@shared/infrastructure/grist/types/grist-tables'
import type { CartofobPorts, TableAffichee, VersionImport } from '../ports'
import type {
    CommuneApprobiom,
    CorrespondanceActivite,
    InstallationExistante,
    Referentiels,
} from '../regles/types'

export const TABLE_CARTOFOB = {
    outilImport: 'Cartofob_outil_import',
    correspondance: 'Cartofob_Correspondance',
    activites: 'Cartofob_Activite_x_Usage_Type',
    produits: 'Cartofob_Produit_x_Ressource',
    consommations: 'Consommation_Cartofob',
} as const

const COLUMNS_OUTIL_IMPORT = [
    'id',
    'Version',
    'Decisions_metier',
    'Modifications_structure',
    'Document',
    'Import_fait_le',
    'Compte_rendu',
]

async function derniereVersion(): Promise<VersionImport | null> {
    await gristReady()

    const rows = await fetchRows(
        TABLE_CARTOFOB.outilImport,
        COLUMNS_OUTIL_IMPORT
    )
    const derniere = rows.toSorted(
        (a, b) => (asNumber(b.id) ?? 0) - (asNumber(a.id) ?? 0)
    )[0]

    if (derniere === undefined) return null

    return {
        id: asNumber(derniere.id) ?? 0,
        version: asString(derniere.Version),
        decisionsMetier: asString(derniere.Decisions_metier),
        modificationsStructure: asString(derniere.Modifications_structure),
        documentIds: asIdList(derniere.Document),
        importFaitLe: asDate(derniere.Import_fait_le),
        compteRendu: asString(derniere.Compte_rendu),
    }
}

const TYPE_COMMUNE = 'COM'

/** A commune déléguée may share its code with its commune: the commune wins. */
function communesParCode(
    rows: readonly GristRow[]
): Map<string, CommuneApprobiom> {
    const communes = new Map<string, CommuneApprobiom>()

    for (const row of rows.toSorted(
        (a, b) =>
            Number(asString(b.TYPECOM) === TYPE_COMMUNE) -
            Number(asString(a.TYPECOM) === TYPE_COMMUNE)
    )) {
        const com = asString(row.COM)
        if (com === '' || communes.has(com)) continue

        communes.set(com, {
            id: asNumber(row.id) ?? 0,
            com,
            libelle: asString(row.LIBELLE),
        })
    }

    return communes
}

function indexPar(rows: readonly GristRow[], colonne: string) {
    return new Map(
        rows
            .filter((row) => asString(row[colonne]) !== '')
            .map((row) => [asString(row[colonne]), asNumber(row.id) ?? 0])
    )
}

const textesDe = (rows: readonly GristRow[]) =>
    rows.flatMap((row) =>
        Object.values(row).filter(
            (value): value is string => typeof value === 'string'
        )
    )

async function chargerReferentiels(): Promise<Referentiels> {
    await gristReady()

    const [
        communes,
        usages,
        types,
        activites,
        departements,
        regions,
        installations,
        produits,
        ressources,
    ] = await Promise.all([
        fetchRows('INSEE_Commune', ['id', 'COM', 'TYPECOM', 'LIBELLE']),
        fetchRows('Usage', ['id', 'Libelle']),
        fetchRows('Type_d_installation', ['id', 'Type_installation']),
        fetchRows(TABLE_CARTOFOB.activites, [
            'activite_ppale',
            'Correspondance_usage_detaille_Approbiom',
            'Correspondance_type_installation_Approbiom',
        ]),
        fetchRows(TABLE.departement),
        fetchRows(TABLE.region),
        fetchRows(TABLE.installation, [
            'id',
            'Nom',
            'Exploitant',
            'Proprietaire',
            'Commune',
        ]),
        fetchRows(TABLE_CARTOFOB.produits, [
            'Cartofob_produit_consomme',
            'Code_ressource_Approbiom',
        ]),
        fetchRows(TABLE.metaRessource, ['id', 'Code_ressource_Approbiom']),
    ])

    const parCode = communesParCode(communes)
    const parId = new Map([...parCode.values()].map((c) => [c.id, c]))
    // A commune déléguée left out of `parCode` is still some installation's commune.
    for (const row of communes) {
        const id = asNumber(row.id) ?? 0
        if (!parId.has(id)) {
            parId.set(id, {
                id,
                com: asString(row.COM),
                libelle: asString(row.LIBELLE),
            })
        }
    }

    return {
        communes: parCode,
        usagesParLibelle: indexPar(usages, 'Libelle'),
        typesParLibelle: indexPar(types, 'Type_installation'),
        activites: new Map(
            activites.map((row): [number, CorrespondanceActivite] => [
                asNumber(row.activite_ppale) ?? -1,
                {
                    usageDetaille: asString(
                        row.Correspondance_usage_detaille_Approbiom
                    ),
                    type: asString(
                        row.Correspondance_type_installation_Approbiom
                    ),
                },
            ])
        ),
        textesGeographiques: [...textesDe(departements), ...textesDe(regions)],
        installations: installations.map((row): InstallationExistante => ({
            id: asNumber(row.id) ?? 0,
            nom: asString(row.Nom),
            exploitant: asString(row.Exploitant),
            proprietaire: asString(row.Proprietaire),
            commune: parId.get(asNumber(row.Commune) ?? 0) ?? null,
        })),
        regionsParCode: indexPar(regions, 'REG'),
        produits: new Map(
            produits
                .filter((row) => asString(row.Cartofob_produit_consomme) !== '')
                .map((row) => [
                    asString(row.Cartofob_produit_consomme),
                    asString(row.Code_ressource_Approbiom),
                ])
        ),
        ressourcesParCode: indexPar(ressources, 'Code_ressource_Approbiom'),
    }
}

const COLONNES_TECHNIQUES = /^(manualSort|gristHelper_)/

async function tablesDeRegles(): Promise<readonly TableAffichee[]> {
    await gristReady()

    const [tables, colonnes] = await Promise.all([
        fetchRows('_grist_Tables', ['id', 'tableId']),
        fetchRows('_grist_Tables_column', [
            'parentId',
            'parentPos',
            'colId',
            'label',
        ]),
    ])

    return Promise.all(
        [
            TABLE_CARTOFOB.correspondance,
            TABLE_CARTOFOB.activites,
            TABLE_CARTOFOB.produits,
        ].map(async (tableId): Promise<TableAffichee> => {
            const ref = tables.find((table) => table.tableId === tableId)?.id

            return {
                id: tableId,
                colonnes: colonnes
                    .filter(
                        (colonne) =>
                            colonne.parentId === ref &&
                            !COLONNES_TECHNIQUES.test(asString(colonne.colId))
                    )
                    .toSorted(
                        (a, b) =>
                            (asNumber(a.parentPos) ?? 0) -
                            (asNumber(b.parentPos) ?? 0)
                    )
                    .map((colonne) => ({
                        id: asString(colonne.colId),
                        libelle:
                            asString(colonne.label) || asString(colonne.colId),
                    })),
                lignes: await fetchRows(tableId),
            }
        })
    )
}

const attachments = createGristAttachmentPort()

const secondes = (date: Date) => date.getTime() / 1000

export function createGristCartofobPorts(): CartofobPorts {
    return {
        versions: { derniere: derniereVersion },

        fichiers: {
            async lister(ids) {
                const metadonnees = await getAttachmentsMetadata(ids)

                return ids.flatMap((id) => {
                    const fichier = metadonnees.get(id)
                    return fichier === undefined
                        ? []
                        : [{ id, nom: fichier.name }]
                })
            },

            async telecharger(id) {
                return (await attachments.download(id)).arrayBuffer()
            },
        },

        referentiels: { charger: chargerReferentiels },

        regles: { tables: tablesDeRegles },

        import: {
            async enregistrer({
                versionId,
                installations,
                consommations,
                faitLe,
                compteRendu,
            }) {
                await gristReady()

                const colonne = <T>(
                    valeur: (installation: (typeof installations)[number]) => T
                ) => installations.map(valeur)
                const colonneConso = <T>(
                    valeur: (consommation: (typeof consommations)[number]) => T
                ) => consommations.map(valeur)

                await grist.docApi.applyUserActions([
                    [
                        'BulkAddRecord',
                        TABLE.installation,
                        installations.map(() => null),
                        {
                            Nom: colonne(({ nom }) => nom),
                            // 0 is Grist's empty reference.
                            Commune: colonne(({ communeId }) => communeId ?? 0),
                            Usage_detaille: colonne(
                                ({ usageDetailleId }) => usageDetailleId ?? 0
                            ),
                            Type: colonne(({ typeId }) => typeId ?? 0),
                            Puissance_de_l_installation_en_Mega_Watt_: colonne(
                                ({ puissanceMw }) => puissanceMw
                            ),
                            Capacite_de_production_kTB: colonne(
                                ({ capaciteProductionKtb }) =>
                                    capaciteProductionKtb
                            ),
                            Source: colonne(({ source }) => source),
                            Cartofob_Doublon: colonne(
                                ({ doublons }) => doublons
                            ),
                        },
                    ],
                    // After the installations: their Installation formula finds them by Source.
                    [
                        'BulkAddRecord',
                        TABLE_CARTOFOB.consommations,
                        consommations.map(() => null),
                        {
                            Annee: colonneConso(({ annee }) => annee),
                            Region_de_provenance: colonneConso(
                                ({ regionId }) => regionId ?? 0
                            ),
                            Ressource: colonneConso(
                                ({ ressourceId }) => ressourceId
                            ),
                            Quantite_kTB_: colonneConso(
                                ({ quantiteKtb }) => quantiteKtb
                            ),
                            Cartofob_Type_Donnee: colonneConso(
                                ({ typeDonnees }) => typeDonnees
                            ),
                            Source: colonneConso(({ source }) => source),
                            Cartofob_Source: colonneConso(
                                ({ cartofobSource }) => cartofobSource
                            ),
                        },
                    ],
                    [
                        'UpdateRecord',
                        TABLE_CARTOFOB.outilImport,
                        versionId,
                        {
                            Import_fait_le: secondes(faitLe),
                            Compte_rendu: compteRendu,
                        },
                    ],
                ])
            },
        },
    }
}
