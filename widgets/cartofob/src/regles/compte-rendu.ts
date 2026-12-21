import { dateFr, nombre } from './format'
import type { ImportPrepare } from './preparer-import'

const DATE_HEURE = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
})

function dateHeure(date: Date): string {
    const parts = Object.fromEntries(
        DATE_HEURE.formatToParts(date).map(({ type, value }) => [type, value])
    )

    return `${parts.day}/${parts.month}/${parts.year} à ${parts.hour}:${parts.minute}`
}

/** Plain text, Markdown-like: stored as is in Cartofob_outil_import and shown as is. */
export function compteRendu({
    version,
    faitLe,
    dateDonnees,
    resultat,
}: {
    version: string
    faitLe: Date
    dateDonnees: string
    resultat: ImportPrepare
}): string {
    const {
        activitesLues,
        installations,
        ecartees,
        sansCommune,
        doublons,
        consommations,
    } = resultat

    return [
        `Compte-rendu import Cartofob ${version}`,
        `Import fait le ${dateHeure(faitLe)} · Export Cartofob du ${dateFr(dateDonnees)}`,
        '',
        `- ${nombre(installations.length)} installations créées sur ${nombre(activitesLues)} activités lues.`,
        `- ${nombre(ecartees)} activités non importées : ni NOM_SITE ni NOM_ACTIVITE.`,
        `- ${sansCommune > 0 ? '⚠ ' : ''}${nombre(sansCommune)} installations créées sans commune : code INSEE introuvable.`,
        `- ${nombre(doublons.activites)} activités ressemblent à ${nombre(doublons.installations)} installations déjà présentes : voir la colonne « Cartofob Doublon ».`,
        `- ${nombre(consommations.aCreer.length)} consommations créées dans Consommation_Cartofob, dont ${nombre(consommations.reelles)} de type 10 (CONSOMMATION REELLE).`,
        `- ${nombre(consommations.sansInstallation)} consommations sans installation : activité non importée.`,
        `- ${nombre(consommations.sansRegion)} consommations sans région de provenance : code 99 (FRANCE), 100 (HORS FRANCE) ou inconnu de INSEE_Region.`,
    ].join('\n')
}
