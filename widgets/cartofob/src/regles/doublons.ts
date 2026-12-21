import type { InstallationExistante } from './types'

// Frozen: changing a list changes which installations are flagged.
const GENERIQUES = new Set(
    `de du des la le les l d et a au aux en sur pour par avec dans un une
    chaudiere chaudieres chaufferie chaufferies chauffage bois biomasse biomasses energie
    energies rc rcu reseau reseaux chaleur commune ville centre installation projet centrale
    creation extension mise place realisation investissement sas sa sarl sasu ets
    etablissements societe groupe france cre cre2 cre3 cre4 cre5 mw kw mwh automatique ligne
    unite granulation scierie scieries sciage usine industrie industries`.split(
        /\s+/
    )
)

// The 86 words found in at least 8 Cartofob site names on 27/03/2026.
const FREQUENTS = new Set(
    `agricole agricoles air alimente alimenter aquatique batiment batiments biofely cadre
    centralisee chateau chauffer cogeneration collective college communal communaute communaux
    communes construction cooperative copeaux cuisines dalkia dechiquete desservant distillerie
    dun earl ecole ehpad engie entreprise fils fonctionnant fonds freres gaec gaz generateur
    grand habitat hlm hopital hospitalier industrielle jean laiterie logements luzeal lycee
    mairie mais maison menuiserie metropole mixte mont nouvelle oeuvre ouest pays pierre piscine
    plaquettes pole production quartier realiser renouvelable residence retraite saint sci
    scolaire sechage sechoirs serres services site sud syndicat urbain vapeur zac`.split(
        /\s+/
    )
)

const LONGUEUR_MINIMALE = 3

/** Accents dropped, « œ » and « æ » spelled out, lower case, split on anything but a letter. */
function mots(texte: string): string[] {
    return (
        texte
            .normalize('NFKD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/œ/g, 'oe')
            .replace(/æ/g, 'ae')
            .match(/[a-z]+/g) ?? []
    ).filter((mot) => mot.length >= LONGUEUR_MINIMALE)
}

export function motsDe(textes: readonly string[]): Set<string> {
    return new Set(textes.flatMap(mots))
}

export function motsDistinctifs(
    textes: readonly string[],
    retires: readonly ReadonlySet<string>[]
): Set<string> {
    return new Set(
        textes
            .flatMap(mots)
            .filter(
                (mot) =>
                    !GENERIQUES.has(mot) &&
                    !FREQUENTS.has(mot) &&
                    !retires.some((liste) => liste.has(mot))
            )
    )
}

export type ActiviteAComparer = {
    codeInsee: string
    ville: string
    nomSite: string
    nomActivite: string
    maitreOuvrage: string
}

/**
 * Same commune (CODE_INSEE is the COM of the installation's commune) and at least one
 * distinctive word in common. Commune words of either side are not distinctive.
 */
export function creerChercheurDeDoublons(
    installations: readonly InstallationExistante[],
    textesGeographiques: readonly string[]
): (activite: ActiviteAComparer) => InstallationExistante[] {
    const motsGeographiques = motsDe(textesGeographiques)

    const parCommune = new Map<string, InstallationExistante[]>()
    for (const installation of installations) {
        if (installation.commune === null) continue

        const com = installation.commune.com
        parCommune.set(com, [...(parCommune.get(com) ?? []), installation])
    }

    return (activite) =>
        (parCommune.get(activite.codeInsee) ?? []).filter((installation) => {
            const retires = [
                motsGeographiques,
                motsDe([installation.commune?.libelle ?? '', activite.ville]),
            ]

            const motsApprobiom = motsDistinctifs(
                [
                    installation.nom,
                    installation.exploitant,
                    installation.proprietaire,
                ],
                retires
            )

            return [
                ...motsDistinctifs(
                    [
                        activite.nomSite,
                        activite.nomActivite,
                        activite.maitreOuvrage,
                    ],
                    retires
                ),
            ].some((mot) => motsApprobiom.has(mot))
        })
}

export function formatDoublons(
    installations: readonly InstallationExistante[]
): string {
    return installations
        .toSorted((a, b) => a.id - b.id)
        .map(({ id, nom }) => `${id} – ${nom}`)
        .join(' ; ')
}
