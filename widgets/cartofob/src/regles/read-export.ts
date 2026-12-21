import * as XLSX from 'xlsx'
import type {
    ActiviteCartofob,
    ErreurBloquante,
    ExportCartofob,
    SiteCartofob,
} from './types'

export const FICHIER_SITES = 'ind_site.xlsx'
export const FICHIER_ACTIVITES = 'ind_activite.xlsx'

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

const ATTENDUS = [FICHIER_SITES, FICHIER_ACTIVITES]

/** Only these files are read: the others need not even be downloaded. */
export const estFichierAttendu = (nom: string) =>
    ATTENDUS.includes(nomCourt(nom))

/**
 * Reads ind_site.xlsx and ind_activite.xlsx, recognised by name; the other files are
 * ignored. Every missing file or column is reported, not only the first one.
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
    const lus = ATTENDUS.map((attendu) => {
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

        const lu = lireFeuille(
            trouves[0],
            attendu === FICHIER_SITES ? COLONNES_SITES : COLONNES_ACTIVITES
        )
        if ('erreurs' in lu) {
            erreurs.push(...lu.erreurs)
            return []
        }

        return lu.lignes
    })

    if (erreurs.length > 0) return { erreurs, fichiersIgnores }

    const [lignesSites, lignesActivites] = lus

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
        capaciteProd:
            typeof ligne.CAPACITE_PROD === 'number'
                ? ligne.CAPACITE_PROD
                : texte(ligne.CAPACITE_PROD) || null,
        uniteProduction: texte(ligne.UNITE_PRODUCTION),
    }))

    return {
        export: { sites, activites },
        fichiersLus: [
            { nom: FICHIER_SITES, lignes: sites.length },
            { nom: FICHIER_ACTIVITES, lignes: activites.length },
        ],
        fichiersIgnores,
    }
}
