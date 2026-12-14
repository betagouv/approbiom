export type SpreadsheetLine = {
    fournisseur: string
    ressource: string
    tonnage: number
    repartition: string
}

export type SeedAttachment =
    | {
          kind: 'ademe-spreadsheet'
          name: string
          type: 'excel ademe'
          lines: SpreadsheetLine[]
      }
    | { kind: 'pdf'; name: string; type: 'autre' }

export type SeedApprovisionnement = {
    /** Code_ressource_Approbiom of Meta_Ressource. */
    ressource: string
    departement: string
    tonnage: number
}

export type SeedPlan = {
    /** Plans of the same name share one installation. */
    installation: string
    communeInsee: string
    typeDePlan: 'création' | 'modification'
    statut: 'projet' | 'en fonctionnement'
    appelAProjet: { nomRaccourci: string; annee: number } | null
    attachments: SeedAttachment[]
    approvisionnements?: SeedApprovisionnement[]
}

export const ENTREPRISES = [
    { siret: 99999999900011, denomination: 'Bois Énergie du Limousin' },
    { siret: 99999999900029, denomination: 'Écorces et Copeaux SARL' },
] as const

const BOIS_ENERGIE = ENTREPRISES[0]
const ECORCES_ET_COPEAUX = ENTREPRISES[1]

const RECOGNISED_LINES: SpreadsheetLine[] = [
    {
        fournisseur: BOIS_ENERGIE.denomination,
        ressource: 'Plaquettes forestières (1A-PFA)',
        tonnage: 1000,
        repartition: '40% Corrèze, 60% Creuse',
    },
    {
        fournisseur: `SIRET ${BOIS_ENERGIE.siret}`,
        ressource: 'Ecorces',
        tonnage: 500,
        repartition: '100% Corrèze',
    },
]

const LINES_TO_FIX: SpreadsheetLine[] = [
    {
        fournisseur: 'Fournisseur inconnu',
        ressource: 'Copeaux de lune',
        tonnage: 200,
        repartition: '100% Creuse',
    },
    {
        fournisseur: ECORCES_ET_COPEAUX.denomination,
        ressource: 'Plaquettes forestières (1A-PFA)',
        tonnage: 300,
        repartition: '50% Corrèze, 40% Haute-Vienne',
    },
    {
        fournisseur: BOIS_ENERGIE.denomination,
        ressource: 'Ecorces',
        tonnage: 100,
        repartition: '',
    },
]

export const PLANS: SeedPlan[] = [
    {
        installation: 'Chaufferie Hôpital de Valbois',
        communeInsee: '19272',
        typeDePlan: 'création',
        statut: 'projet',
        appelAProjet: { nomRaccourci: 'BCIAT', annee: 2025 },
        attachments: [
            {
                kind: 'ademe-spreadsheet',
                name: 'ADEME_plan_appro_Valbois_2025.xlsx',
                type: 'excel ademe',
                lines: [...RECOGNISED_LINES, ...LINES_TO_FIX],
            },
            {
                kind: 'ademe-spreadsheet',
                name: 'ADEME_plan_appro_Valbois_2024.xlsx',
                type: 'excel ademe',
                lines: RECOGNISED_LINES,
            },
            {
                kind: 'pdf',
                name: 'Courrier_Valbois.pdf',
                type: 'autre',
            },
        ],
    },
    {
        installation: 'Scierie des Trois Chênes',
        communeInsee: '19275',
        typeDePlan: 'modification',
        statut: 'en fonctionnement',
        appelAProjet: { nomRaccourci: 'BCIB', annee: 2024 },
        attachments: [
            {
                kind: 'ademe-spreadsheet',
                name: 'ADEME_plan_appro_Trois_Chenes.xlsx',
                type: 'excel ademe',
                lines: RECOGNISED_LINES,
            },
        ],
    },
    {
        installation: 'Réseau de chaleur de Montclair',
        communeInsee: '19031',
        typeDePlan: 'création',
        statut: 'projet',
        appelAProjet: null,
        attachments: [],
    },
    // For the home page map: two installations in Valbois's commune, and two
    // plans for the second one, each with its own provenances. Not in
    // « projet », so Concurrence, which opens on it, leaves them out.
    {
        installation: 'Chaufferie de la Piscine de Valbois',
        communeInsee: '19272',
        typeDePlan: 'création',
        statut: 'en fonctionnement',
        appelAProjet: null,
        attachments: [],
        approvisionnements: [
            { ressource: '1A-PFA', departement: '23', tonnage: 400 },
        ],
    },
    {
        installation: 'Chaufferie de la Piscine de Valbois',
        communeInsee: '19272',
        typeDePlan: 'modification',
        statut: 'en fonctionnement',
        appelAProjet: null,
        attachments: [],
        approvisionnements: [
            { ressource: '1A-PFA', departement: '19', tonnage: 600 },
            { ressource: '1A-PFA', departement: '87', tonnage: 200 },
        ],
    },
]
