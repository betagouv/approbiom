const NOMBRE = new Intl.NumberFormat('fr-FR')

export const nombre = (valeur: number) => NOMBRE.format(valeur)

/** `2026-03-27` → `27/03/2026`. */
export const dateFr = (iso: string) => iso.split('-').reverse().join('/')
