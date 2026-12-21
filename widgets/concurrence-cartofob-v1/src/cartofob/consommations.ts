import type { DepartementsByRegion } from '@shared/core/application/ports/referentiel-geo'
import type { Installation } from '@shared/core/domain/entities/installation'
import type { Commune } from '@shared/core/domain/value-objects/commune'
import type { Region } from '@shared/core/domain/value-objects/region'
import type { Ressource } from '@shared/core/domain/value-objects/ressource'

/** Cartofob's TYPE_DONNEES: 10 is the only real consumption. */
export const TYPE_CONSOMMATION_REELLE = 10

const TYPES_DE_DONNEE: Readonly<Record<number, string>> = {
    10: 'Consommation réelle',
    9: "Plan d'approvisionnement",
    11: "Avenant au plan d'approvisionnement",
    8: 'Estimation',
    5: 'Information terrain',
    1: 'Statistiques publiques',
    6: 'Donnée entreprise',
}

export function getTypeDeDonneeLabel(typeDonnee: number): string {
    return TYPES_DE_DONNEE[typeDonnee] ?? `Type ${typeDonnee}`
}

export type InstallationCartofob = {
    id: Installation['id']
    nom: Installation['nom']
    commune: Commune['codeInsee'] | null
    departementDeSituation: string
}

export type ConsommationCartofob = {
    installation: InstallationCartofob
    annee: number
    /** `null` for Cartofob's 99 (France), 100 (abroad) and unknown codes. */
    region: Pick<Region, 'reg' | 'libelle'> | null
    ressource: Pick<Ressource, 'code' | 'title' | 'famille'>
    /** In tonnes: Cartofob's kTB times 1 000. */
    tonnage: number
    typeDonnee: number
    source: string
}

export type FiltresCartofob = {
    /** None: no installation shown. */
    types: readonly number[]
    /** Ressource titles; none: every ressource. */
    ressources: readonly string[]
    /** Département codes or country libellés, as the Provenance filter
     * gives them; none: every provenance. */
    provenances: readonly string[]
}

export type RessourceCartofob = {
    nom: Ressource['title']
    code: Ressource['code']
    famille: Ressource['famille']
    /** Région libellés, sorted. */
    regions: string[]
    sansRegion: boolean
    types: number[]
    sources: string[]
    tonnage: number
}

export type InstallationCartofobAffichee = {
    installation: InstallationCartofob
    /** The latest year known for the types chosen. */
    annee: number
    ressources: RessourceCartofob[]
    /** Région codes, for the map. */
    regions: string[]
    tonnage: number
}

const byLabel = (a: string, b: string) => a.localeCompare(b, 'fr')

const compareNoms = (a: string, b: string) =>
    Number(a === '') - Number(b === '') ||
    a.localeCompare(b, 'fr', { numeric: true })

function getDepartementsByReg(
    departementsByRegion: readonly DepartementsByRegion[]
): Map<Region['reg'], Set<string>> {
    return new Map(
        departementsByRegion.map(({ region, departements }) => [
            region.reg,
            new Set(departements.map(({ dep }) => dep)),
        ])
    )
}

function groupByRessource(
    consommations: readonly ConsommationCartofob[]
): RessourceCartofob[] {
    const byCode = new Map<string, ConsommationCartofob[]>()
    consommations.forEach((consommation) => {
        const group = byCode.get(consommation.ressource.code) ?? []
        group.push(consommation)
        byCode.set(consommation.ressource.code, group)
    })

    return [...byCode.values()]
        .map((group): RessourceCartofob => {
            const { ressource } = group[0]
            return {
                nom: ressource.title,
                code: ressource.code,
                famille: ressource.famille,
                regions: [
                    ...new Set(
                        group.flatMap(({ region }) =>
                            region === null ? [] : [region.libelle]
                        )
                    ),
                ].toSorted(byLabel),
                sansRegion: group.some(({ region }) => region === null),
                types: [
                    ...new Set(group.map(({ typeDonnee }) => typeDonnee)),
                ].toSorted((a, b) => b - a),
                sources: [
                    ...new Set(
                        group.flatMap(({ source }) =>
                            source === '' ? [] : [source]
                        )
                    ),
                ].toSorted(byLabel),
                tonnage: group.reduce((sum, { tonnage }) => sum + tonnage, 0),
            }
        })
        .toSorted((a, b) => byLabel(a.nom, b.nom))
}

/**
 * The installations to show, each at the latest year known for the types
 * chosen, all types together: the Ressource and Provenance filters then keep
 * that year's consumptions. A consumption without région goes once a
 * provenance is chosen; one with a région stays when its région holds a
 * département chosen.
 */
export function buildInstallationsCartofob(
    consommations: readonly ConsommationCartofob[],
    filtres: FiltresCartofob,
    departementsByRegion: readonly DepartementsByRegion[]
): InstallationCartofobAffichee[] {
    const types = new Set(filtres.types)
    const departementsByReg = getDepartementsByReg(departementsByRegion)

    const isProvenanceRetenue = ({ region }: ConsommationCartofob) => {
        if (filtres.provenances.length === 0) return true
        if (region === null) return false
        const departements = departementsByReg.get(region.reg)
        return filtres.provenances.some((provenance) =>
            departements?.has(provenance)
        )
    }

    const byInstallation = new Map<number, ConsommationCartofob[]>()
    consommations
        .filter(({ typeDonnee }) => types.has(typeDonnee))
        .forEach((consommation) => {
            const group = byInstallation.get(consommation.installation.id) ?? []
            group.push(consommation)
            byInstallation.set(consommation.installation.id, group)
        })

    return [...byInstallation.values()]
        .flatMap((group): InstallationCartofobAffichee[] => {
            const annee = Math.max(...group.map(({ annee }) => annee))
            const retenues = group.filter(
                (consommation) =>
                    consommation.annee === annee &&
                    (filtres.ressources.length === 0 ||
                        filtres.ressources.includes(
                            consommation.ressource.title
                        )) &&
                    isProvenanceRetenue(consommation)
            )
            if (retenues.length === 0) return []

            const ressources = groupByRessource(retenues)
            return [
                {
                    installation: group[0].installation,
                    annee,
                    ressources,
                    regions: [
                        ...new Set(
                            retenues.flatMap(({ region }) =>
                                region === null ? [] : [region.reg]
                            )
                        ),
                    ],
                    tonnage: ressources.reduce(
                        (sum, { tonnage }) => sum + tonnage,
                        0
                    ),
                },
            ]
        })
        .toSorted((a, b) => compareNoms(a.installation.nom, b.installation.nom))
}

/** The types of data the consumptions hold, most common first. */
export function getTypesDeDonnee(
    consommations: readonly ConsommationCartofob[]
): number[] {
    const counts = new Map<number, number>()
    consommations.forEach(({ typeDonnee }) =>
        counts.set(typeDonnee, (counts.get(typeDonnee) ?? 0) + 1)
    )
    return [...counts.entries()]
        .toSorted(([typeA, a], [typeB, b]) => b - a || typeA - typeB)
        .map(([typeDonnee]) => typeDonnee)
}
