import { formatSourceInstallation } from '@shared/core/domain/value-objects/source-installation'
import { creerChercheurDeDoublons, formatDoublons } from './doublons'
import {
    cleActivite,
    preparerConsommations,
    type ConsommationsPreparees,
} from './preparer-consommations'
import { FICHIER_ACTIVITES } from './read-export'
import { DATE_DONNEES, SOURCE_NOM } from './source'
import type {
    ActiviteCartofob,
    ErreurBloquante,
    ExportCartofob,
    InstallationACreer,
    Referentiels,
    SiteCartofob,
} from './types'

const TABLE_ACTIVITES = 'Cartofob_Activite_x_Usage_Type'

export type ImportPrepare = {
    activitesLues: number
    installations: readonly InstallationACreer[]
    ecartees: number
    sansCommune: number
    doublons: { activites: number; installations: number }
    consommations: Omit<ConsommationsPreparees, 'erreurs'>
    erreurs: readonly ErreurBloquante[]
}

const comparable = (nom: string) => nom.replace(/\s+/g, ' ').toLowerCase()

export function nomInstallation(nomSite: string, nomActivite: string): string {
    if (nomActivite === '') return nomSite
    if (nomSite === '') return nomActivite

    return comparable(nomSite) === comparable(nomActivite)
        ? nomSite
        : `${nomSite} – ${nomActivite}`
}

/** INSEE codes lose their leading zero when stored as numbers: 1004 is 01004. */
const codeInsee = (code: string) =>
    /^\d{1,4}$/.test(code) ? code.padStart(5, '0') : code

type Capacite = Pick<
    InstallationACreer,
    'puissanceMw' | 'capaciteProductionKtb'
>

const COLONNE_PAR_UNITE = {
    MW: 'puissanceMw',
    kTB: 'capaciteProductionKtb',
} as const satisfies Record<string, keyof Capacite>

function capacite(
    activite: ActiviteCartofob
): Capacite | Omit<ErreurBloquante, 'numSite' | 'numActivite'> {
    const brute = activite.capaciteProd
    const valeur =
        typeof brute === 'number'
            ? brute
            : brute === null
              ? 0
              : Number(brute.replace(',', '.'))

    if (!Number.isFinite(valeur)) {
        return {
            erreur: 'Capacité illisible',
            source: FICHIER_ACTIVITES,
            valeur: String(brute),
            explication: 'CAPACITE_PROD doit être un nombre.',
        }
    }

    const vide = { puissanceMw: null, capaciteProductionKtb: null }
    const unite = activite.uniteProduction

    if (!Object.hasOwn(COLONNE_PAR_UNITE, unite)) {
        if (unite === '' && valeur === 0) return vide

        return {
            erreur: 'Unité inconnue',
            source: FICHIER_ACTIVITES,
            valeur: unite || '(vide)',
            explication: 'Seules les unités MW et kTB sont acceptées.',
        }
    }

    if (valeur === 0) return vide

    return {
        ...vide,
        [COLONNE_PAR_UNITE[unite as keyof typeof COLONNE_PAR_UNITE]]: valeur,
    }
}

function correspondance(
    activite: ActiviteCartofob,
    referentiels: Referentiels
):
    | Pick<InstallationACreer, 'usageDetailleId' | 'typeId'>
    | Omit<ErreurBloquante, 'numSite' | 'numActivite'>[] {
    const trouvee =
        activite.activite === null
            ? undefined
            : referentiels.activites.get(activite.activite)

    if (trouvee === undefined) {
        return [
            {
                erreur: 'Correspondance inconnue',
                source: TABLE_ACTIVITES,
                valeur: String(activite.activite ?? '(vide)'),
                explication:
                    'Le code ACTIVITE est absent de la colonne activite_ppale.',
            },
        ]
    }

    const usageDetailleId =
        referentiels.usagesParLibelle.get(trouvee.usageDetaille) ?? null
    const typeId = referentiels.typesParLibelle.get(trouvee.type) ?? null

    const erreurs = [
        trouvee.usageDetaille !== '' && usageDetailleId === null
            ? { valeur: trouvee.usageDetaille, table: 'Usage' }
            : null,
        trouvee.type !== '' && typeId === null
            ? { valeur: trouvee.type, table: 'Type_d_installation' }
            : null,
    ]
        .filter((erreur) => erreur !== null)
        .map(({ valeur, table }) => ({
            erreur: 'Correspondance inconnue',
            source: TABLE_ACTIVITES,
            valeur,
            explication: `Code ACTIVITE ${activite.activite} : la valeur ne correspond à aucun libellé de la table ${table}.`,
        }))

    return erreurs.length > 0 ? erreurs : { usageDetailleId, typeId }
}

/**
 * Turns every Cartofob activity into an installation to create, and every consumption into
 * a row to create, without writing anything. Any blocking error means nothing must be written.
 */
export function preparerImport(
    { sites, activites, consommations }: ExportCartofob,
    referentiels: Referentiels
): ImportPrepare {
    const sitesParNumero = new Map<number, SiteCartofob>(
        sites.map((site) => [site.numSite, site])
    )
    const doublonsDe = creerChercheurDeDoublons(
        referentiels.installations,
        referentiels.textesGeographiques
    )

    const erreurs: ErreurBloquante[] = []
    const installations: InstallationACreer[] = []
    let ecartees = 0
    let activitesEnDoublon = 0
    const installationsEnDoublon = new Set<number>()

    for (const activite of activites) {
        const identifiants = {
            numSite: activite.numSite,
            numActivite: activite.numActivite,
        }
        const site = sitesParNumero.get(activite.numSite)

        if (site === undefined) {
            erreurs.push({
                ...identifiants,
                erreur: 'Site inconnu',
                source: FICHIER_ACTIVITES,
                valeur: String(activite.numSite),
                explication: 'Ce NUM_SITE est absent de ind_site.xlsx.',
            })
            continue
        }

        if (site.nomSite === '' && activite.nomActivite === '') {
            ecartees++
            continue
        }

        const capaciteLue = capacite(activite)
        const correspondanceLue = correspondance(activite, referentiels)

        if ('erreur' in capaciteLue)
            erreurs.push({ ...identifiants, ...capaciteLue })
        if (Array.isArray(correspondanceLue)) {
            erreurs.push(
                ...correspondanceLue.map((erreur) => ({
                    ...identifiants,
                    ...erreur,
                }))
            )
        }
        if ('erreur' in capaciteLue || Array.isArray(correspondanceLue))
            continue

        const code = codeInsee(site.codeInsee)
        const aComparer = {
            codeInsee: code,
            ville: site.ville,
            nomSite: site.nomSite,
            nomActivite: activite.nomActivite,
            maitreOuvrage: activite.maitreOuvrage,
        }

        const doublons = doublonsDe(aComparer)
        if (doublons.length > 0) activitesEnDoublon++
        for (const { id } of doublons) installationsEnDoublon.add(id)

        installations.push({
            ...identifiants,
            ...aComparer,
            ...capaciteLue,
            ...correspondanceLue,
            nom: nomInstallation(site.nomSite, activite.nomActivite),
            communeId: referentiels.communes.get(code)?.id ?? null,
            source: formatSourceInstallation({
                nom: SOURCE_NOM,
                date: DATE_DONNEES,
                identifiants: {
                    num_site: activite.numSite,
                    num_activite: activite.numActivite,
                },
            }),
            doublons: formatDoublons(doublons),
        })
    }

    const { erreurs: erreursConsommations, ...consommationsPreparees } =
        preparerConsommations(
            consommations,
            new Set(
                installations.map(({ numSite, numActivite }) =>
                    cleActivite(numSite, numActivite)
                )
            ),
            referentiels
        )

    return {
        activitesLues: activites.length,
        installations,
        ecartees,
        sansCommune: installations.filter(({ communeId }) => communeId === null)
            .length,
        doublons: {
            activites: activitesEnDoublon,
            installations: installationsEnDoublon.size,
        },
        consommations: consommationsPreparees,
        erreurs: [...erreurs, ...erreursConsommations],
    }
}
