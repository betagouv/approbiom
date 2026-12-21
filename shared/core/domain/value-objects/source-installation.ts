/** Where an imported installation comes from, kept as JSON in the Installation « Source » column. */
export type SourceInstallation = {
    nom: string
    // Date of the source's data, ISO 8601: `2026-03-27`.
    date: string
    // The source's own keys for the installation, e.g. `num_site`.
    identifiants: Readonly<Record<string, string | number>>
}

export function formatSourceInstallation({
    nom,
    date,
    identifiants,
}: SourceInstallation): string {
    return JSON.stringify({ nom, date, ...identifiants })
}
