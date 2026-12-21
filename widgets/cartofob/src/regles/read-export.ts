import * as XLSX from 'xlsx'
import type {
    ActiviteCartofob,
    ConsommationCartofob,
    ErreurBloquante,
    ExportCartofob,
    SiteCartofob,
} from './types'

export const FICHIER_SITES = 'ind_site.xlsx'
export const FICHIER_ACTIVITES = 'ind_activite.xlsx'
export const FICHIER_CONSOMMATIONS = 'ind_conso_detail.xlsx'

const COLONNES_SITES = ['NUM_SITE', 'NOM_SITE', 'CODE_INSEE', 'VILLE']

const COLONNES_ACTIVITES = [
    'NUM_ACTIVITE',
    'NUM_SITE',
    'NOM_ACTIVITE',
    'MAITRE_OUVRAGE',
    'ACTIVITE',
    'CAPACITE_PROD',
    'UNITE_PRODUCTION',
]

const COLONNES_CONSOMMATIONS = [
    'NUM_SITE',
    'NUM_ACTIVITE',
    'ANNEE',
    'PRODUIT_CONSOMME',
    'REG_ORIGINE',
    'Q_CONSOMME',
    'UNITE_CONSO',
    'TYPE_DONNEES',
    'SOURCE',
]

const COLONNES_PAR_FICHIER = [
    [FICHIER_SITES, COLONNES_SITES],
    [FICHIER_ACTIVITES, COLONNES_ACTIVITES],
    [FICHIER_CONSOMMATIONS, COLONNES_CONSOMMATIONS],
] as const

export type FichierJoint = {
    nom: string
    contenu: ArrayBuffer
}

export type FichierLu = {
    nom: string
    lignes: number
}

export type ExportLu =
    | {
          export: ExportCartofob
          fichiersLus: readonly FichierLu[]
          fichiersIgnores: readonly string[]
      }
    | {
          erreurs: readonly ErreurBloquante[]
          fichiersIgnores: readonly string[]
      }

type Ligne = Record<string, unknown>

/** Cartofob writes « NULL » for an empty cell. */
export function texte(value: unknown): string {
    if (typeof value !== 'string' && typeof value !== 'number') return ''

    const text = String(value).trim()

    return text.toUpperCase() === 'NULL' ? '' : text
}

function entier(value: unknown): number | null {
    const number = typeof value === 'number' ? value : Number(texte(value))

    return texte(value) !== '' && Number.isInteger(number) ? number : null
}

// Cartofob mixes numbers and text such as « 0.6 » in a numeric column.
const nombreOuTexte = (value: unknown) =>
    typeof value === 'number' ? value : texte(value) || null

function lireFeuille(
    fichier: FichierJoint,
    colonnes: readonly string[]
): { lignes: Ligne[] } | { erreurs: ErreurBloquante[] } {
    const workbook = XLSX.read(fichier.contenu)
    const feuille = workbook.Sheets[workbook.SheetNames[0]]

    const [entetes = []] = XLSX.utils.sheet_to_json<unknown[]>(feuille, {
        header: 1,
    })
    const manquantes = colonnes.filter(
        (colonne) => !entetes.map(texte).includes(colonne)
    )

    if (manquantes.length > 0) {
        return {
            erreurs: manquantes.map((colonne) => ({
                erreur: 'Colonne manquante',
                source: fichier.nom,
                valeur: colonne,
                explication: 'La colonne attendue est absente du fichier.',
            })),
        }
    }

    return {
        lignes: XLSX.utils.sheet_to_json<Ligne>(feuille, { defval: null }),
    }
}

const nomCourt = (nom: string) => nom.trim().toLowerCase()

const ATTENDUS: readonly string[] = COLONNES_PAR_FICHIER.map(([nom]) => nom)

/** Only these files are read: the others need not even be downloaded. */
export const estFichierAttendu = (nom: string) =>
    ATTENDUS.includes(nomCourt(nom))

/**
 * Reads ind_site.xlsx, ind_activite.xlsx and ind_conso_detail.xlsx, recognised by name; the
 * other files are ignored. Every missing file or column is reported, not only the first one.
 */
export function lireExport(
    fichiers: readonly FichierJoint[],
    autresFichiers: readonly string[] = []
): ExportLu {
    const fichiersIgnores = [
        ...autresFichiers,
        ...fichiers
            .filter(({ nom }) => !estFichierAttendu(nom))
            .map(({ nom }) => nom),
    ]

    const erreurs: ErreurBloquante[] = []
    const lus = COLONNES_PAR_FICHIER.map(([attendu, colonnes]) => {
        const trouves = fichiers.filter(({ nom }) => nomCourt(nom) === attendu)

        if (trouves.length !== 1) {
            erreurs.push({
                erreur:
                    trouves.length === 0
                        ? 'Fichier manquant'
                        : 'Fichier en double',
                source: 'Cartofob_outil_import',
                valeur: attendu,
                explication:
                    trouves.length === 0
                        ? 'Joignez ce fichier à la version dans la colonne Document.'
                        : 'Ne joignez ce fichier qu’une fois à la version.',
            })
            return []
        }

        const lu = lireFeuille(trouves[0], colonnes)
        if ('erreurs' in lu) {
            erreurs.push(...lu.erreurs)
            return []
        }

        return lu.lignes
    })

    if (erreurs.length > 0) return { erreurs, fichiersIgnores }

    const [lignesSites, lignesActivites, lignesConsommations] = lus

    const sites = lignesSites.map((ligne): SiteCartofob => ({
        numSite: entier(ligne.NUM_SITE) ?? 0,
        nomSite: texte(ligne.NOM_SITE),
        codeInsee: texte(ligne.CODE_INSEE),
        ville: texte(ligne.VILLE),
    }))

    const activites = lignesActivites.map((ligne): ActiviteCartofob => ({
        numActivite: entier(ligne.NUM_ACTIVITE) ?? 0,
        numSite: entier(ligne.NUM_SITE) ?? 0,
        nomActivite: texte(ligne.NOM_ACTIVITE),
        maitreOuvrage: texte(ligne.MAITRE_OUVRAGE),
        activite: entier(ligne.ACTIVITE),
        capaciteProd: nombreOuTexte(ligne.CAPACITE_PROD),
        uniteProduction: texte(ligne.UNITE_PRODUCTION),
    }))

    const consommations = lignesConsommations.map(
        (ligne): ConsommationCartofob => ({
            numSite: entier(ligne.NUM_SITE) ?? 0,
            numActivite: entier(ligne.NUM_ACTIVITE) ?? 0,
            annee: entier(ligne.ANNEE) ?? 0,
            produitConsomme: texte(ligne.PRODUIT_CONSOMME),
            regOrigine: entier(ligne.REG_ORIGINE),
            quantite: nombreOuTexte(ligne.Q_CONSOMME),
            uniteConso: texte(ligne.UNITE_CONSO),
            typeDonnees: entier(ligne.TYPE_DONNEES),
            source: texte(ligne.SOURCE),
        })
    )

    return {
        export: { sites, activites, consommations },
        fichiersLus: [
            { nom: FICHIER_SITES, lignes: sites.length },
            { nom: FICHIER_ACTIVITES, lignes: activites.length },
            { nom: FICHIER_CONSOMMATIONS, lignes: consommations.length },
        ],
        fichiersIgnores,
    }
}
