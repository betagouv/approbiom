import type { Region } from '@shared/core/domain/value-objects/region'

/** A row of Consommation_Cartofob, its references read. */
export type ConsommationCartofobLue = {
    installationId: number | null
    /** The INSEE code of the installation's commune: the installation port
     * only knows that of the installations with a plan. */
    installationCommune: string | null
    annee: number | null
    region: Pick<Region, 'reg' | 'libelle'> | null
    ressourceCode: string | null
    quantiteKtb: number | null
    typeDonnee: number | null
    source: string
}

export interface ConsommationCartofobPort {
    list: () => Promise<ConsommationCartofobLue[]>
}
