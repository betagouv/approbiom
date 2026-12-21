export type SiteCartofob = {
    numSite: number
    nomSite: string
    codeInsee: string
    ville: string
}

export type ActiviteCartofob = {
    numActivite: number
    numSite: number
    nomActivite: string
    maitreOuvrage: string
    activite: number | null
    capaciteProd: string | number | null
    uniteProduction: string
}

/** A row of ind_conso_detail: what an activity consumed one year, of one product from one region. */
export type ConsommationCartofob = {
    numSite: number
    numActivite: number
    annee: number
    produitConsomme: string
    regOrigine: number | null
    quantite: string | number | null
    uniteConso: string
    typeDonnees: number | null
    source: string
}

export type ExportCartofob = {
    sites: readonly SiteCartofob[]
    activites: readonly ActiviteCartofob[]
    consommations: readonly ConsommationCartofob[]
}

export type ErreurBloquante = {
    erreur: string
    source: string
    numSite?: number
    numActivite?: number
    valeur?: string
    explication: string
}

export type CommuneApprobiom = {
    id: number
    com: string
    libelle: string
}

export type InstallationExistante = {
    id: number
    nom: string
    exploitant: string
    proprietaire: string
    commune: CommuneApprobiom | null
}

export type CorrespondanceActivite = {
    usageDetaille: string
    type: string
}

export type Referentiels = {
    // By COM code; a commune is preferred to a commune déléguée of the same code.
    communes: ReadonlyMap<string, CommuneApprobiom>
    usagesParLibelle: ReadonlyMap<string, number>
    typesParLibelle: ReadonlyMap<string, number>
    activites: ReadonlyMap<number, CorrespondanceActivite>
    // Every text of INSEE_Departement and INSEE_Region: their words are never distinctive.
    textesGeographiques: readonly string[]
    installations: readonly InstallationExistante[]
    // By REG code, such as « 44 ».
    regionsParCode: ReadonlyMap<string, number>
    // Cartofob_Produit_x_Ressource: PRODUIT_CONSOMME → Code_ressource_Approbiom.
    produits: ReadonlyMap<string, string>
    ressourcesParCode: ReadonlyMap<string, number>
}

export type InstallationACreer = {
    numSite: number
    numActivite: number
    nom: string
    communeId: number | null
    codeInsee: string
    ville: string
    maitreOuvrage: string
    nomSite: string
    nomActivite: string
    usageDetailleId: number | null
    typeId: number | null
    puissanceMw: number | null
    capaciteProductionKtb: number | null
    source: string
    doublons: string
}

export type ConsommationACreer = {
    annee: number
    regionId: number | null
    ressourceId: number
    quantiteKtb: number | null
    typeDonnees: number | null
    source: string
    cartofobSource: string
}
