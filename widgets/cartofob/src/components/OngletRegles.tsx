import DataTable from '@shared/react/ui/components/DataTable'
import type { TableAffichee, VersionImport } from '../ports'

const TITRES: Record<string, string> = {
    Cartofob_Correspondance: 'Correspondance des données',
    Cartofob_Activite_x_Usage_Type: 'Correspondance des référentiels',
    Cartofob_Produit_x_Ressource: 'Correspondance des ressources',
}

function cellule(valeur: unknown): string {
    // ChoiceList and Reference List cells arrive as ['L', ...values].
    if (Array.isArray(valeur)) return valeur.slice(1).map(cellule).join(', ')

    return typeof valeur === 'string' ||
        typeof valeur === 'number' ||
        typeof valeur === 'boolean'
        ? String(valeur)
        : ''
}

function TableRegles({ table }: { table: TableAffichee }) {
    return (
        <DataTable
            caption={`${TITRES[table.id] ?? table.id} · table ${table.id}`}
            rows={table.lignes}
            multiLine
            bordered
            columns={table.colonnes.map(({ id, libelle }) => ({
                id,
                header: libelle,
                render: (ligne: Record<string, unknown>) => cellule(ligne[id]),
            }))}
        />
    )
}

export default function OngletRegles({
    tables,
    version,
}: {
    tables: readonly TableAffichee[]
    version: VersionImport | null
}) {
    return (
        <>
            {tables.map((table) => (
                <TableRegles key={table.id} table={table} />
            ))}
            <h2 className="fr-h5">
                Décisions métier
                {version && ` · version ${version.version}`}
            </h2>
            <div className="cartofob-texte">{version?.decisionsMetier}</div>
        </>
    )
}
