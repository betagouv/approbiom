import type {
    DepartementsByRegion,
    ReferentielGeoPort,
} from '@shared/core/application/ports/referentiel-geo'
import type { Commune } from '@shared/core/domain/value-objects/commune'
import { isCodeDepartement } from '@shared/core/domain/value-objects/departement'
import { formatNumber } from '@shared/react/format'

export type PlansMapApprovisionnement = {
    /** A département code or a country libellé. */
    provenance: string
    tonnageTotal: number
}

/** « Nom (code INSEE) », or the code alone when the référentiel cannot name it. */
export function getCommuneLabel(
    codeCommune: Commune['codeInsee'],
    getCommuneNom: ReferentielGeoPort['getCommuneNom']
): string {
    const nom = getCommuneNom(codeCommune)
    return nom === undefined ? codeCommune : `${nom} (${codeCommune})`
}

/** « Creuse (23) : 400 t, Belgique : 80 t »: départements by code, then
 * countries, then those left empty, each once with its tonnage added up. */
export function formatProvenances(
    approvisionnements: readonly PlansMapApprovisionnement[],
    departementsByRegion: readonly DepartementsByRegion[]
): string {
    const libelles = new Map(
        departementsByRegion
            .flatMap(({ departements }) => departements)
            .map(({ dep, libelle }) => [dep, libelle])
    )
    // Not the type guard itself: negated, it would narrow a string to never.
    const isDepartement = (provenance: string): boolean =>
        isCodeDepartement(provenance)
    const tonnages = new Map<string, number>()
    approvisionnements.forEach(({ provenance, tonnageTotal }) => {
        tonnages.set(provenance, (tonnages.get(provenance) ?? 0) + tonnageTotal)
    })
    const unique = [...tonnages.keys()]
    const withTonnage = (provenance: string, label: string) =>
        `${label} : ${formatNumber(tonnages.get(provenance) ?? 0)} t`
    const departements = unique
        .filter(isDepartement)
        .toSorted((a, b) => a.localeCompare(b, 'fr', { numeric: true }))
        .map((code) => {
            const libelle = libelles.get(code)
            return withTonnage(
                code,
                libelle === undefined ? code : `${libelle} (${code})`
            )
        })
    const countries = unique
        .filter((provenance) => provenance !== '' && !isDepartement(provenance))
        .toSorted((a, b) => a.localeCompare(b, 'fr'))
        .map((country) => withTonnage(country, country))
    // As the adapter reads « France » with no département.
    const unknown = tonnages.has('')
        ? [withTonnage('', 'Provenance non renseignée')]
        : []

    return [...departements, ...countries, ...unknown].join(', ')
}
