import { formatSourceInstallation } from '@shared/core/domain/value-objects/source-installation'
import { DATE_DONNEES, SOURCE_NOM } from './source'
import { lireNombre } from './format'
import { FICHIER_CONSOMMATIONS } from './read-export'
import type {
    ConsommationACreer,
    ConsommationCartofob,
    ErreurBloquante,
    Referentiels,
} from './types'

const TABLE_PRODUITS = 'Cartofob_Produit_x_Ressource'
const UNITE = 'kTB'
// fo_mofob_doc_type_donnee: CONSOMMATION REELLE.
export const TYPE_CONSOMMATION_REELLE = 10

export type ConsommationsPreparees = {
    aCreer: readonly ConsommationACreer[]
    reelles: number
    sansInstallation: number
    sansRegion: number
    erreurs: readonly ErreurBloquante[]
}

export const cleActivite = (numSite: number, numActivite: number) =>
    `${numSite}/${numActivite}`

type Erreur = Omit<ErreurBloquante, 'numSite' | 'numActivite'>

const estErreur = (lue: unknown): lue is Erreur =>
    typeof lue === 'object' && lue !== null && 'erreur' in lue

function quantite(consommation: ConsommationCartofob): number | null | Erreur {
    const brute = consommation.quantite
    const valeur = brute === null ? null : lireNombre(brute)

    if (valeur !== null && !Number.isFinite(valeur)) {
        return {
            erreur: 'Quantité illisible',
            source: FICHIER_CONSOMMATIONS,
            valeur: String(brute),
            explication: 'Q_CONSOMME doit être un nombre.',
        }
    }

    return valeur
}

function ressource(
    { produitConsomme }: ConsommationCartofob,
    referentiels: Referentiels
): number | Erreur {
    const code = referentiels.produits.get(produitConsomme)

    if (code === undefined) {
        return {
            erreur: 'Correspondance inconnue',
            source: TABLE_PRODUITS,
            valeur: produitConsomme || '(vide)',
            explication:
                'Le code PRODUIT_CONSOMME est absent de la colonne Cartofob produit_consomme.',
        }
    }

    return (
        referentiels.ressourcesParCode.get(code) ?? {
            erreur: 'Correspondance inconnue',
            source: TABLE_PRODUITS,
            valeur: code,
            explication: `Produit ${produitConsomme} : la valeur ne correspond à aucun code ressource de la table Meta_Ressource.`,
        }
    )
}

/**
 * Turns every Cartofob consumption into a row to create, whatever its data type. The
 * installation is not chosen here: a Grist formula finds it by its Source.
 */
export function preparerConsommations(
    consommations: readonly ConsommationCartofob[],
    activitesImportees: ReadonlySet<string>,
    referentiels: Referentiels
): ConsommationsPreparees {
    const erreurs: ErreurBloquante[] = []
    const aCreer: ConsommationACreer[] = []
    let sansInstallation = 0

    for (const consommation of consommations) {
        const identifiants = {
            numSite: consommation.numSite,
            numActivite: consommation.numActivite,
        }
        const quantiteLue = quantite(consommation)
        const ressourceLue = ressource(consommation, referentiels)
        const uniteLue: Erreur | null =
            consommation.uniteConso === UNITE
                ? null
                : {
                      erreur: 'Unité inconnue',
                      source: FICHIER_CONSOMMATIONS,
                      valeur: consommation.uniteConso || '(vide)',
                      explication: 'Seule l’unité kTB est acceptée.',
                  }

        if (
            estErreur(quantiteLue) ||
            estErreur(ressourceLue) ||
            uniteLue !== null
        ) {
            erreurs.push(
                ...[quantiteLue, ressourceLue, uniteLue]
                    .filter(estErreur)
                    .map((erreur) => ({ ...identifiants, ...erreur }))
            )
            continue
        }

        if (
            !activitesImportees.has(
                cleActivite(consommation.numSite, consommation.numActivite)
            )
        ) {
            sansInstallation++
        }

        const { regOrigine, typeDonnees } = consommation

        aCreer.push({
            annee: consommation.annee,
            regionId:
                regOrigine === null
                    ? null
                    : (referentiels.regionsParCode.get(
                          String(regOrigine).padStart(2, '0')
                      ) ?? null),
            ressourceId: ressourceLue,
            quantiteKtb: quantiteLue,
            typeDonnees,
            source: consommation.source,
            cartofobSource: formatSourceInstallation({
                nom: SOURCE_NOM,
                date: DATE_DONNEES,
                identifiants: {
                    num_site: consommation.numSite,
                    num_activite: consommation.numActivite,
                    annee: consommation.annee,
                    produit_consomme: consommation.produitConsomme,
                    ...(regOrigine === null ? {} : { reg_origine: regOrigine }),
                    // A same line may come as a plan (9) and as real (10).
                    ...(typeDonnees === null
                        ? {}
                        : { type_donnees: typeDonnees }),
                },
            }),
        })
    }

    return {
        aCreer,
        reelles: aCreer.filter(
            ({ typeDonnees }) => typeDonnees === TYPE_CONSOMMATION_REELLE
        ).length,
        sansInstallation,
        sansRegion: aCreer.filter(({ regionId }) => regionId === null).length,
        erreurs,
    }
}
