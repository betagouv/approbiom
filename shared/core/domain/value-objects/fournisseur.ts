import type { Siret } from '@shared/core/domain/value-objects/siret'

export const ENTREPRISE = 'entreprise'

/** A foreign fournisseur whose SIRET is unknown, named by its dénomination. */
export const SANS_SIRET = 'sans-siret'

export type Fournisseur =
    | { type: typeof ENTREPRISE; siret: Siret }
    | { type: typeof SANS_SIRET; denomination: string }

export const fournisseurEntreprise = (siret: Siret): Fournisseur => ({
    type: ENTREPRISE,
    siret,
})

/** A blank dénomination counts as a fournisseur non renseigné. */
export function fournisseurSansSiret(
    denomination: string
): Fournisseur | undefined {
    const trimmed = denomination.trim()

    return trimmed === ''
        ? undefined
        : { type: SANS_SIRET, denomination: trimmed }
}

/** Trims a dénomination, and drops a blank one. */
export const normalizeFournisseur = (
    fournisseur: Fournisseur | null | undefined
): Fournisseur | undefined =>
    fournisseur?.type === SANS_SIRET
        ? fournisseurSansSiret(fournisseur.denomination)
        : (fournisseur ?? undefined)

/** Equal for the same fournisseur; empty for a fournisseur non renseigné. */
export function fournisseurKey(fournisseur: Fournisseur | undefined): string {
    if (fournisseur === undefined) return ''
    if (fournisseur.type === ENTREPRISE)
        return `${ENTREPRISE}|${fournisseur.siret}`

    const denomination = fournisseur.denomination.trim()

    return denomination === '' ? '' : `${SANS_SIRET}|${denomination}`
}

export const sameFournisseur = (
    a: Fournisseur | undefined,
    b: Fournisseur | undefined
) => fournisseurKey(a) === fournisseurKey(b)

/**
 * The dénomination of an entreprise, or its SIRET when it is not in the
 * directory; undefined for a fournisseur non renseigné.
 */
export function fournisseurLabel(
    fournisseur: Fournisseur | undefined,
    denominationBySiret: ReadonlyMap<Siret, string>
): string | undefined {
    if (fournisseur === undefined) return undefined
    if (fournisseur.type === ENTREPRISE)
        return denominationBySiret.get(fournisseur.siret) || fournisseur.siret

    return fournisseur.denomination.trim() || undefined
}

export const siretOf = (fournisseur: Fournisseur | undefined) =>
    fournisseur?.type === ENTREPRISE ? fournisseur.siret : undefined
