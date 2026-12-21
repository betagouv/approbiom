import {
    asNumber,
    asString,
    fetchRows,
    fetchRowsOnce,
} from '@shared/infrastructure/grist/helpers/grist-helpers'
import { gristReady } from '@shared/infrastructure/grist/helpers/grist-ready'
import { COLUMNS, TABLE } from '@shared/infrastructure/grist/types/grist-tables'
import type {
    ConsommationCartofobLue,
    ConsommationCartofobPort,
} from './consommation-port'

export const TABLE_CONSOMMATION_CARTOFOB = 'Consommation_Cartofob'
const TABLE_INSEE_COMMUNE = 'INSEE_Commune'

const COLUMNS_CONSOMMATION_CARTOFOB = [
    'Installation',
    'Annee',
    'Region_de_provenance',
    'Ressource',
    'Quantite_kTB_',
    'Cartofob_Type_Donnee',
    'Source',
]

/** A Ref cell holds a rowId; 0 when empty. */
const asRef = (value: unknown): number | null => {
    const id = asNumber(value)
    return id === undefined || id === 0 ? null : id
}

export function createGristConsommationCartofobPort(): ConsommationCartofobPort {
    return {
        async list(): Promise<ConsommationCartofobLue[]> {
            await gristReady()

            const [
                consommations,
                regions,
                ressources,
                installations,
                communes,
            ] = await Promise.all([
                fetchRows(
                    TABLE_CONSOMMATION_CARTOFOB,
                    COLUMNS_CONSOMMATION_CARTOFOB
                ),
                fetchRowsOnce(TABLE.region, COLUMNS.region),
                fetchRowsOnce(TABLE.metaRessource, COLUMNS.metaRessource),
                fetchRowsOnce(TABLE.installation, ['id', 'Commune']),
                fetchRowsOnce(TABLE_INSEE_COMMUNE, ['id', 'COM']),
            ])

            const codeCommuneById = new Map(
                communes.map((commune) => [
                    asNumber(commune.id),
                    asString(commune.COM),
                ])
            )
            const communeByInstallation = new Map(
                installations.map((installation) => {
                    const communeId = asRef(installation.Commune)
                    return [
                        asNumber(installation.id),
                        communeId === null
                            ? null
                            : codeCommuneById.get(communeId) || null,
                    ]
                })
            )

            const regionById = new Map(
                regions.map((region) => [
                    asNumber(region.id),
                    {
                        reg: asString(region.REG),
                        libelle: asString(region.LIBELLE),
                    },
                ])
            )
            const codeRessourceById = new Map(
                ressources.map((ressource) => [
                    asNumber(ressource.id),
                    asString(ressource.Code_ressource_Approbiom),
                ])
            )

            return consommations.map((row): ConsommationCartofobLue => {
                const regionId = asRef(row.Region_de_provenance)
                const ressourceId = asRef(row.Ressource)
                const installationId = asRef(row.Installation)
                return {
                    installationId,
                    installationCommune:
                        installationId === null
                            ? null
                            : (communeByInstallation.get(installationId) ??
                              null),
                    annee: asNumber(row.Annee) ?? null,
                    region:
                        regionId === null
                            ? null
                            : (regionById.get(regionId) ?? null),
                    ressourceCode:
                        ressourceId === null
                            ? null
                            : codeRessourceById.get(ressourceId) || null,
                    quantiteKtb: asNumber(row.Quantite_kTB_) ?? null,
                    typeDonnee: asNumber(row.Cartofob_Type_Donnee) ?? null,
                    source: asString(row.Source),
                }
            })
        },
    }
}
