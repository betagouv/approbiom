import '@gouvfr/dsfr/dist/component/button/button.main.min.css'
import { useEffect, useRef, useState } from 'react'
import Alert from '@shared/react/ui/components/Alert'
import DataTable from '@shared/react/ui/components/DataTable'
import Modal from '@shared/react/ui/components/Modal'
import { lancerImport, type Outil } from '../import/run-import'
import { dateFr, nombre } from '../regles/format'
import { DATE_DONNEES } from '../regles/source'
import type { CartofobPorts } from '../ports'
import type { ErreurBloquante } from '../regles/types'

type Etat =
    | { etape: 'pret' }
    | { etape: 'confirmation' }
    | { etape: 'en-cours' }
    | { etape: 'bloque'; erreurs: readonly ErreurBloquante[] }
    | { etape: 'echec'; message: string }

const DATE_HEURE = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    dateStyle: 'short',
    timeStyle: 'short',
})

function TableErreurs({ erreurs }: { erreurs: readonly ErreurBloquante[] }) {
    return (
        <DataTable
            caption="Détail des erreurs"
            rows={erreurs}
            multiLine
            columns={[
                { id: 'erreur', header: 'Erreur', render: (e) => e.erreur },
                {
                    id: 'source',
                    header: 'Fichier ou table',
                    render: (e) => e.source,
                },
                {
                    id: 'site',
                    header: 'NUM_SITE',
                    render: (e) => e.numSite ?? '—',
                },
                {
                    id: 'activite',
                    header: 'NUM_ACTIVITE',
                    render: (e) => e.numActivite ?? '—',
                },
                {
                    id: 'valeur',
                    header: 'Valeur fautive',
                    render: (e) => e.valeur ?? '—',
                },
                {
                    id: 'explication',
                    header: 'Explication',
                    render: (e) => e.explication,
                },
            ]}
        />
    )
}

function Bloque({
    erreurs,
    onRetour,
}: {
    erreurs: readonly ErreurBloquante[]
    onRetour: () => void
}) {
    // « Confirmer l’import », which had the focus, is gone.
    const zone = useRef<HTMLDivElement>(null)
    useEffect(() => zone.current?.focus(), [])

    return (
        <div ref={zone} tabIndex={-1}>
            <Alert
                severity="error"
                title="L’import a été bloqué : rien n’a été écrit dans le document"
            >
                {erreurs.length > 1
                    ? `${nombre(erreurs.length)} erreurs empêchent l’import.`
                    : 'Une erreur empêche l’import.'}{' '}
                Corrigez les fichiers Cartofob ou les tables de correspondance,
                puis relancez l’import.
            </Alert>
            <TableErreurs erreurs={erreurs} />
            <button
                type="button"
                className="fr-btn fr-btn--secondary"
                onClick={onRetour}
            >
                Revenir à l’import
            </button>
        </div>
    )
}

export default function OngletImport({
    ports,
    outil,
    rechargement,
    onImporte,
}: {
    ports: CartofobPorts
    outil: Outil
    // The import is written, the widget is reading it back.
    rechargement: boolean
    onImporte: () => void
}) {
    const [etat, setEtat] = useState<Etat>({ etape: 'pret' })
    const { version, fichiers, exportLu } = outil
    const enCours = etat.etape === 'en-cours' || rechargement

    // « Lancer l’import », where the modal returns the focus, is disabled meanwhile.
    const zoneEnCours = useRef<HTMLDivElement>(null)
    useEffect(() => {
        if (enCours) zoneEnCours.current?.focus()
    }, [enCours])

    if (version === null || exportLu === null) {
        return (
            <Alert severity="info" title="Aucune version à importer">
                Ajoutez une ligne à la table Cartofob_outil_import, avec les
                fichiers envoyés par Cartofob dans la colonne Document.
            </Alert>
        )
    }

    if (etat.etape === 'bloque') {
        return (
            <Bloque
                erreurs={etat.erreurs}
                onRetour={() => setEtat({ etape: 'pret' })}
            />
        )
    }

    const exportCartofob = 'export' in exportLu ? exportLu.export : null

    async function importer() {
        if (version === null || exportCartofob === null) return

        setEtat({ etape: 'en-cours' })
        try {
            const resultat = await lancerImport(ports, version, exportCartofob)
            if (resultat.statut === 'bloque') {
                setEtat({ etape: 'bloque', erreurs: resultat.erreurs })
                return
            }
            setEtat({ etape: 'pret' })
            onImporte()
        } catch (cause) {
            setEtat({
                etape: 'echec',
                message: cause instanceof Error ? cause.message : String(cause),
            })
        }
    }

    return (
        <>
            <DataTable
                caption="Version à importer"
                multiLine
                description="Lue dans la table Cartofob_outil_import du document Grist."
                rows={[version]}
                columns={[
                    {
                        id: 'version',
                        header: 'Version',
                        render: (v) => v.version,
                    },
                    {
                        id: 'document',
                        header: 'Document',
                        render: () =>
                            fichiers.length === 0
                                ? 'Aucun fichier'
                                : fichiers.map(({ nom }) => nom).join(', '),
                    },
                ]}
            />

            {'export' in exportLu ? (
                <DataTable
                    caption="Fichiers reconnus"
                    multiLine
                    rows={[
                        ...exportLu.fichiersLus.map((fichier) => ({
                            nom: fichier.nom,
                            lignes: `${nombre(fichier.lignes)} lignes`,
                            verification: '✓ Colonnes attendues présentes',
                        })),
                        ...(exportLu.fichiersIgnores.length > 0
                            ? [
                                  {
                                      nom:
                                          exportLu.fichiersIgnores.length > 1
                                              ? `${exportLu.fichiersIgnores.length} autres fichiers`
                                              : '1 autre fichier',
                                      lignes: '—',
                                      verification: `${exportLu.fichiersIgnores.length > 1 ? 'Ignorés' : 'Ignoré'} : ${exportLu.fichiersIgnores.join(', ')}`,
                                  },
                              ]
                            : []),
                    ]}
                    columns={[
                        { id: 'nom', header: 'Fichier', render: (f) => f.nom },
                        {
                            id: 'lignes',
                            header: 'Lignes lues',
                            render: (f) => f.lignes,
                        },
                        {
                            id: 'verification',
                            header: 'Vérification',
                            render: (f) => f.verification,
                        },
                    ]}
                />
            ) : (
                <>
                    <Alert severity="error" title="Fichiers incomplets">
                        Les fichiers joints à la version ne permettent pas
                        l’import.
                    </Alert>
                    <TableErreurs erreurs={exportLu.erreurs} />
                </>
            )}

            {version.importFaitLe && (
                <Alert severity="info" title="Version déjà importée">
                    La version {version.version} a été importée le{' '}
                    {DATE_HEURE.format(version.importFaitLe)}. Pour importer à
                    nouveau, repartez d’une copie neuve du document de
                    Production.
                </Alert>
            )}

            <div ref={zoneEnCours} tabIndex={-1}>
                {enCours && (
                    <Alert severity="info" title="Import en cours">
                        Ne fermez pas la page.
                    </Alert>
                )}
            </div>

            {etat.etape === 'echec' && (
                <Alert severity="error" title="L’import a échoué">
                    {etat.message}
                </Alert>
            )}

            <div className="cartofob-actions">
                <button
                    type="button"
                    className="fr-btn"
                    disabled={
                        exportCartofob === null ||
                        version.importFaitLe !== null ||
                        enCours
                    }
                    onClick={() => setEtat({ etape: 'confirmation' })}
                >
                    Lancer l’import
                </button>
            </div>

            <Modal
                open={etat.etape === 'confirmation'}
                onClose={() => setEtat({ etape: 'pret' })}
                title="Confirmer l’import"
                actions={
                    <ul className="fr-btns-group fr-btns-group--right fr-btns-group--inline-reverse fr-btns-group--inline-lg">
                        <li>
                            <button
                                type="button"
                                className="fr-btn"
                                onClick={() => void importer()}
                            >
                                Confirmer l’import
                            </button>
                        </li>
                        <li>
                            <button
                                type="button"
                                className="fr-btn fr-btn--secondary"
                                onClick={() => setEtat({ etape: 'pret' })}
                            >
                                Annuler
                            </button>
                        </li>
                    </ul>
                }
            >
                <p>
                    Les activités de l’export Cartofob du {dateFr(DATE_DONNEES)}{' '}
                    vont être ajoutées comme nouvelles installations dans la
                    table Installation, et leurs consommations dans la table
                    Consommation_Cartofob. Les données déjà présentes dans
                    Approbiom ne seront ni modifiées ni supprimées.
                </p>
            </Modal>
        </>
    )
}
