const NOMBRE = new Intl.NumberFormat('fr-FR')

export const nombre = (valeur: number) => NOMBRE.format(valeur)

/** Cartofob cells hold numbers or text such as « 0.6 » or « 0,6 »; NaN when unreadable. */
export const lireNombre = (brute: string | number) =>
    typeof brute === 'number' ? brute : Number(brute.replace(',', '.'))

/** `2026-03-27` → `27/03/2026`. */
export const dateFr = (iso: string) => iso.split('-').reverse().join('/')
