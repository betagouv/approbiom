import { useEffect, useRef, useState } from 'react'
import AsyncGate from '@shared/react/ui/components/AsyncGate'
import Tabs from '@shared/react/ui/components/Tabs'
import { useAsyncState } from '@shared/react/hooks/UseAsyncState'
import OngletImport from './components/OngletImport'
import OngletRegles from './components/OngletRegles'
import { chargerOutil } from './import/run-import'
import type { CartofobPorts } from './ports'

export default function App({ ports }: { ports: CartofobPorts }) {
    const state = useAsyncState(() => chargerOutil(ports))
    const [onglet, setOnglet] = useState('import')
    // From a successful import until the reload shows it.
    const [rechargement, setRechargement] = useState(false)
    const [ouvertParImport, setOuvertParImport] = useState(false)
    const titreCompteRendu = useRef<HTMLHeadingElement>(null)

    const importFait = state.data?.version?.importFaitLe != null

    if (rechargement && importFait) {
        setRechargement(false)
        setOnglet('compte-rendu')
        setOuvertParImport(true)
    }

    // Once the panel shows: a hidden element cannot take the focus.
    useEffect(() => {
        if (ouvertParImport && onglet === 'compte-rendu') {
            titreCompteRendu.current?.focus()
        }
    }, [ouvertParImport, onglet])

    return (
        <main className="widget-cartofob fr-container fr-py-2w">
            <h1 className="fr-h3">Outil import Cartofob</h1>
            <AsyncGate state={state}>
                {(outil) => {
                    const version = outil.version

                    return (
                        <Tabs
                            label="Outil import Cartofob"
                            currentId={onglet}
                            onSelect={(id) => {
                                setOuvertParImport(false)
                                setOnglet(id)
                            }}
                            items={[
                                {
                                    id: 'import',
                                    label: 'Import',
                                    content: (
                                        <OngletImport
                                            ports={ports}
                                            outil={outil}
                                            rechargement={rechargement}
                                            onImporte={() => {
                                                setRechargement(true)
                                                state.refresh()
                                            }}
                                        />
                                    ),
                                },
                                {
                                    id: 'regles',
                                    label: 'Règles métiers',
                                    content: (
                                        <OngletRegles
                                            tables={outil.tables}
                                            version={version}
                                        />
                                    ),
                                },
                                {
                                    id: 'structure',
                                    label: 'Modifications de structure',
                                    content: (
                                        <div className="cartofob-texte">
                                            {version?.modificationsStructure}
                                        </div>
                                    ),
                                },
                                {
                                    id: 'compte-rendu',
                                    label: 'Compte-rendu',
                                    disabled: !version?.importFaitLe,
                                    content: (
                                        <>
                                            <h2
                                                ref={titreCompteRendu}
                                                tabIndex={-1}
                                                className="fr-sr-only"
                                            >
                                                Compte-rendu
                                            </h2>
                                            <div className="cartofob-texte">
                                                {version?.compteRendu}
                                            </div>
                                        </>
                                    ),
                                },
                            ]}
                        />
                    )
                }}
            </AsyncGate>
        </main>
    )
}
