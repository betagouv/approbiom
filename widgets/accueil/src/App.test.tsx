import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import L from 'leaflet'
import {
    AccessDeniedError,
    DataSourceUnavailableError,
} from '@shared/core/errors'
import type { InstructionPort } from '@shared/core/application/ports/instruction'
import type { ProgrammeAidePort } from '@shared/core/application/ports/programme-aide'
import type { PlanPort } from '@shared/core/application/ports/plan-d-approvisionnement'
import type { PlanDApprovisionnement as Plan } from '@shared/core/domain/entities/plan-d-approvisionnement'
import type { Crb } from '@shared/core/domain/entities/crb'
import type { DemandeSubvention } from '@shared/core/domain/entities/demande-subvention'
import type { Installation } from '@shared/core/domain/entities/installation'
import type { Instruction } from '@shared/core/domain/entities/instruction'
import type { ProgrammeAide } from '@shared/core/domain/entities/programme-aide'
import type { DepartementsByRegion } from '@shared/core/application/ports/referentiel-geo'
import { DEPARTEMENT_FRANCAIS } from '@shared/core/domain/value-objects/provenance'
import App from './App'
import type { AccueilPorts } from './load-accueil'

const rows =
    <T,>(value: readonly T[]) =>
    () =>
        Promise.resolve(value)

const planPort = (list: PlanPort['list']): PlanPort => ({ list })

// No test here writes: a write reaching the port fails loudly.
const instructionPort = (
    list: InstructionPort['list'] = rows([])
): InstructionPort => ({
    list,
    update: () =>
        Promise.reject(new Error('no instruction is written by these tests')),
})

const programmeAidePort = (
    list: ProgrammeAidePort['list'] = rows([])
): ProgrammeAidePort => ({
    list,
    update: () =>
        Promise.reject(
            new Error("no programme d'aide is written by these tests")
        ),
})

function fakePorts(overrides: Partial<AccueilPorts> = {}): AccueilPorts {
    return {
        plans: { list: rows([]) },
        installations: { list: rows([]) },
        approvisionnements: {
            list: rows([]),
            create: () => Promise.resolve([]),
            update: () => Promise.resolve(),
            delete: () => Promise.resolve(),
            listPaysDeProvenance: rows([]),
            addPaysDeProvenance: () => Promise.resolve(),
        },
        ressources: { list: rows([]) },
        entreprises: { list: rows([]), create: () => Promise.resolve() },
        listDepartementsByRegion: rows([]),
        getCommuneCenterPosition: () => ({ latitude: 0, longitude: 0 }),
        getCommuneNom: () => undefined,
        getDepartementContour: () => [],
        getCountryContour: () => [],
        demandesSubvention: { list: rows([]) },
        programmesAide: programmeAidePort(),
        instructions: instructionPort(),
        crbs: { list: rows([]) },
        attachments: {
            listByPlan: rows([]),
            getFileUrl: () => Promise.resolve(''),
        },
        ...overrides,
    }
}

const saintJunien: Plan = {
    id: 1,
    nom: 'RC Saint Junien',
    installation: 1,
    typeDePlan: 'création',
    usage: 'énergie',
    natureDonnee: 'prévision',
    statut: 'en fonctionnement',
    createdBy: null,
    createdAt: null,
}

// 87154 is Saint-Junien's commune code; the header's département 87 is derived
// from it.
const saintJunienInstallation: Installation = {
    id: 1,
    nom: 'Chaufferie du Moulin',
    commune: '87154',
}

const bciat: ProgrammeAide = {
    id: 1,
    year: 2023,
    name: 'Biomasse Chaleur Industrie Agriculture Tertiaire',
    shortName: 'BCIAT',
    appelAProjet: 'BCIAT (2023)',
    laureat: null,
}

const nouvelleAquitaineInsee: DepartementsByRegion = {
    region: { reg: '75', libelle: 'Nouvelle-Aquitaine' },
    departements: [{ dep: '87', libelle: 'Haute-Vienne' }],
}

const demandeBciat: DemandeSubvention = {
    id: 1,
    programmeAide: bciat.id,
    planDApprovisionnement: saintJunien.id,
}

const crbNouvelleAquitaine: Crb = { id: 1, name: 'Nouvelle Aquitaine' }

const nouvelleAquitaine: Instruction = {
    id: 1,
    crb: crbNouvelleAquitaine.id,
    subvention: demandeBciat.id,
    name: 'Instruction 1',
    avisCrbRequis: true,
    dateSaisineCrb: new Date('2026-03-15'),
    dateAvisCrb: new Date('2026-08-05'),
    avisCRB: 'Avis favorable',
    dateAvisPrefet: null,
    avisPrefet: 'En attente',
    phase: 'Avis préfet en attente',
}

/**
 * Each plan at its own installation: rows are found by the installation's name.
 */
function withInstallations(
    ...entries: [plan: Plan, nom: string, commune?: string][]
): Pick<AccueilPorts, 'plans' | 'installations'> {
    return {
        plans: planPort(
            rows(entries.map(([plan]) => ({ ...plan, installation: plan.id })))
        ),
        installations: {
            list: rows(
                entries.map(([plan, nom, commune = '87154']) => ({
                    id: plan.id,
                    nom,
                    commune,
                }))
            ),
        },
    }
}

/** One row of plaquettes per entry, from the département given. */
function approvisionnementsFrom(
    ...entries: [plan: Plan, codeDepartement: string][]
): AccueilPorts['approvisionnements'] {
    return {
        ...fakePorts().approvisionnements,
        list: rows(
            entries.map(([plan, code], index) => ({
                id: index + 1,
                planDApprovisionnement: plan.id,
                ressource: 'PF',
                provenance: { source: DEPARTEMENT_FRANCAIS, code },
                tonnageTotal: 100,
            }))
        ),
    }
}

/** A square around Limoges, standing in for whatever the référentiel holds. */
const contour = [
    [
        { latitude: 45.8, longitude: 1.2 },
        { latitude: 45.8, longitude: 1.3 },
        { latitude: 45.9, longitude: 1.3 },
        { latitude: 45.9, longitude: 1.2 },
    ],
]

const mapPins = (container: HTMLElement) =>
    [
        ...container.querySelectorAll<HTMLImageElement>(
            '.leaflet-marker-pane img'
        ),
    ].map(({ alt }) => alt)

/** Overlay pane only: the attribution control draws SVG paths of its own. */
const mapZones = (container: HTMLElement) =>
    container.querySelectorAll('.leaflet-overlay-pane path')

/** Drawn in DSFR's pink-tuile-main-556. */
const pinkZones = (container: HTMLElement) =>
    [...mapZones(container)].filter(
        (path) => path.getAttribute('fill') === '#ce614a'
    )

const findMap = async () => {
    const map = await screen.findByRole('region', {
        name: 'Carte des plans affichés',
    })
    // Leaflet is built in an effect, after the section is committed. Or
    // nothing to place: an alert says so.
    await waitFor(() =>
        expect(
            map.querySelector('.leaflet-container, .fr-alert')
        ).not.toBeNull()
    )
    return map
}

const search = (text: string) => {
    fireEvent.change(
        screen.getByRole('combobox', { name: 'Rechercher un plan' }),
        { target: { value: text } }
    )
    fireEvent.click(screen.getByRole('button', { name: 'Rechercher' }))
}

const openPlan = async () =>
    fireEvent.click(
        await screen.findByRole('button', { name: /^Voir le plan/ })
    )

afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
})

describe('App', () => {
    it('renders the screen once the plans have loaded', async () => {
        render(<App {...fakePorts()} />)

        expect(
            await screen.findByRole('heading', {
                level: 1,
                name: 'Suivi des plans d’approvisionnement',
            })
        ).toBeDefined()
    })

    it('reads only the code and title of the ressources', async () => {
        const list = vi.fn(rows([]))
        render(<App {...fakePorts({ ressources: { list } })} />)

        await screen.findByRole('heading', { level: 1 })

        expect(list).toHaveBeenCalledWith(['code', 'title'])
    })

    it('says so when the page is not running inside Grist', async () => {
        render(
            <App
                {...fakePorts({
                    plans: planPort(() =>
                        Promise.reject(
                            new DataSourceUnavailableError('no grist')
                        )
                    ),
                })}
            />
        )

        expect(
            await screen.findByText(/n’est pas ouverte dans Grist/)
        ).toBeDefined()
    })

    it('says so when the document refuses to be read', async () => {
        render(
            <App
                {...fakePorts({
                    plans: planPort(() =>
                        Promise.reject(new AccessDeniedError('read only'))
                    ),
                })}
            />
        )

        expect(
            await screen.findByText(/besoin d’un accès complet au document/)
        ).toBeDefined()
    })

    it('shows the message of any other failure', async () => {
        render(
            <App
                {...fakePorts({
                    plans: planPort(() =>
                        Promise.reject(new Error('Table not found'))
                    ),
                })}
            />
        )

        expect(await screen.findByText(/Table not found/)).toBeDefined()
    })

    it('opens the plan whose button was clicked', async () => {
        render(<App {...fakePorts({ plans: planPort(rows([saintJunien])) })} />)

        await openPlan()

        expect(
            screen.getByRole('heading', { level: 1, name: 'RC Saint Junien' })
        ).toBeDefined()
        expect(
            screen.getByRole('navigation', { name: 'Sections du plan' })
        ).toBeDefined()
    })

    it('puts the list back when the plan is closed', async () => {
        render(<App {...fakePorts({ plans: planPort(rows([saintJunien])) })} />)

        await openPlan()
        fireEvent.click(screen.getByRole('button', { name: 'Accueil' }))

        expect(
            screen.getByRole('heading', {
                level: 1,
                name: 'Suivi des plans d’approvisionnement',
            })
        ).toBeDefined()
    })

    it('keeps the search when the user comes back from a plan', async () => {
        render(
            <App
                {...fakePorts({
                    plans: planPort(
                        rows([
                            saintJunien,
                            { ...saintJunien, id: 2, nom: 'RC Limoges' },
                        ])
                    ),
                })}
            />
        )
        const search = () =>
            screen.getByRole<HTMLInputElement>('combobox', {
                name: 'Rechercher un plan',
            })

        fireEvent.change(
            await screen.findByRole('combobox', { name: 'Rechercher un plan' }),
            {
                target: { value: 'Saint' },
            }
        )
        fireEvent.click(screen.getByRole('button', { name: 'Rechercher' }))
        await openPlan()
        fireEvent.click(screen.getByRole('button', { name: 'Accueil' }))

        expect(search().value).toBe('Saint')
        expect(
            screen.getAllByRole('button', { name: /^Voir le plan/ })
        ).toHaveLength(1)
    })

    it('sorts the plans by usage principal', async () => {
        render(
            <App
                {...fakePorts(
                    withInstallations(
                        [{ ...saintJunien, id: 1 }, 'Chaufferie A'],
                        [
                            { ...saintJunien, id: 2, usage: 'chimie' },
                            'Chaufferie B',
                        ],
                        [
                            { ...saintJunien, id: 3, usage: 'matériau' },
                            'Chaufferie C',
                        ]
                    )
                )}
            />
        )
        const sortByUsage = within(
            await screen.findByRole('columnheader', {
                name: /Usage principal/,
            })
        ).getByRole('button', { name: 'Trier' })
        const nomColumn = screen
            .getAllByRole('columnheader')
            .findIndex((header) => header.textContent?.startsWith('Nom'))
        const planNames = () =>
            screen
                .getAllByRole('row')
                .slice(1)
                .map(
                    (row) =>
                        within(row).getAllByRole('cell')[nomColumn].textContent
                )

        fireEvent.click(sortByUsage)
        expect(planNames()).toEqual([
            'Chaufferie B',
            'Chaufferie A',
            'Chaufferie C',
        ])

        fireEvent.click(sortByUsage)
        expect(planNames()).toEqual([
            'Chaufferie C',
            'Chaufferie A',
            'Chaufferie B',
        ])
    })

    it('names each plan after its installation, not after itself', async () => {
        render(
            <App
                {...fakePorts(
                    withInstallations(
                        [saintJunien, 'Chaufferie du Moulin'],
                        // The document leaves this installation unnamed.
                        [{ ...saintJunien, id: 2, nom: 'RC Limoges' }, '']
                    )
                )}
            />
        )
        await screen.findByRole('columnheader', {
            name: /Nom de l’installation/,
        })
        const nomColumn = screen
            .getAllByRole('columnheader')
            .findIndex((header) =>
                header.textContent?.startsWith('Nom de l’installation')
            )
        const noms = screen
            .getAllByRole('row')
            .slice(1)
            .map(
                (row) => within(row).getAllByRole('cell')[nomColumn].textContent
            )

        expect(noms).toEqual(['Chaufferie du Moulin', '—'])
    })

    it('names each « Voir le plan » button after its plan', async () => {
        render(
            <App
                {...fakePorts({
                    plans: planPort(
                        rows([
                            saintJunien,
                            { ...saintJunien, id: 2, nom: 'RC Limoges' },
                        ])
                    ),
                })}
            />
        )

        expect(
            await screen.findByRole('button', {
                name: 'Voir le plan RC Saint Junien',
            })
        ).toBeDefined()
        expect(
            screen.getByRole('button', { name: 'Voir le plan RC Limoges' })
        ).toBeDefined()
    })

    it('lists the appels à projet of each plan, in place of the nature de la donnée', async () => {
        render(
            <App
                {...fakePorts({
                    ...withInstallations(
                        [saintJunien, 'Chaufferie du Moulin'],
                        [{ ...saintJunien, id: 2 }, 'Chaufferie des Prés']
                    ),
                    demandesSubvention: { list: rows([demandeBciat]) },
                    programmesAide: programmeAidePort(rows([bciat])),
                })}
            />
        )
        await screen.findByRole('columnheader', { name: /Appel à projet/ })
        const headers = screen.getAllByRole('columnheader')
        const appelColumn = headers.findIndex((header) =>
            header.textContent?.startsWith('Appel à projet')
        )
        const appelOf = (nom: string) => {
            const row = screen
                .getAllByRole('row')
                .find((row) => row.textContent?.includes(nom))
            return within(row!).getAllByRole('cell')[appelColumn].textContent
        }

        expect(
            headers.some((header) =>
                header.textContent?.includes('Nature de la donnée')
            )
        ).toBe(false)
        expect(appelOf('Chaufferie du Moulin')).toBe('BCIAT (2023)')
        expect(appelOf('Chaufferie des Prés')).toBe('—')
    })

    it('shows the commune de l’installation of each plan, with its code INSEE', async () => {
        render(
            <App
                {...fakePorts({
                    ...withInstallations(
                        [saintJunien, 'Chaufferie du Moulin'],
                        // Placed nowhere: the document gives it no commune.
                        [{ ...saintJunien, id: 2 }, 'Chaufferie des Prés', '']
                    ),
                    getCommuneNom: (code) =>
                        code === '87154' ? 'Saint-Junien' : undefined,
                })}
            />
        )
        await screen.findByRole('columnheader', {
            name: /Commune de l’installation/,
        })
        const communeColumn = screen
            .getAllByRole('columnheader')
            .findIndex((header) =>
                header.textContent?.startsWith('Commune de l’installation')
            )
        const communeOf = (nom: string) => {
            const row = screen
                .getAllByRole('row')
                .find((row) => row.textContent?.includes(nom))
            return within(row!).getAllByRole('cell')[communeColumn].textContent
        }

        expect(communeOf('Chaufferie du Moulin')).toBe('Saint-Junien (87154)')
        expect(communeOf('Chaufferie des Prés')).toBe('—')
    })

    it('narrows the plans to those the picked CRB instructs', async () => {
        render(
            <App
                {...fakePorts({
                    ...withInstallations(
                        [saintJunien, 'Chaufferie du Moulin'],
                        [{ ...saintJunien, id: 2 }, 'Chaufferie des Prés']
                    ),
                    demandesSubvention: { list: rows([demandeBciat]) },
                    programmesAide: programmeAidePort(rows([bciat])),
                    instructions: instructionPort(rows([nouvelleAquitaine])),
                    crbs: { list: rows([crbNouvelleAquitaine]) },
                })}
            />
        )

        fireEvent.click(
            await screen.findByRole('button', { name: /CRB instructeur/ })
        )
        fireEvent.click(
            screen.getByRole('checkbox', { name: 'Nouvelle Aquitaine' })
        )

        expect(screen.getByText('1 résultat')).toBeDefined()
        expect(screen.getByText('Chaufferie du Moulin')).toBeDefined()
        expect(screen.queryByText('Chaufferie des Prés')).toBeNull()
    })

    it.each([
        'Usage principal',
        'Département de situation',
        'Appel à projet',
        'Fournisseurs',
        'CRB instructeur',
    ])('offers a search in the %s filter', async (filter) => {
        render(<App {...fakePorts()} />)

        fireEvent.click(
            await screen.findByRole('button', {
                name: new RegExp(`^${filter}`),
            })
        )

        expect(
            screen.getByRole('searchbox', { name: `Rechercher dans ${filter}` })
        ).toBeDefined()
    })

    it('offers no search in the Statut filter, short enough to scan', async () => {
        render(<App {...fakePorts()} />)

        fireEvent.click(await screen.findByRole('button', { name: /^Statut/ }))

        expect(
            screen.queryByRole('searchbox', { name: 'Rechercher dans Statut' })
        ).toBeNull()
    })

    it('narrows the options of a filter to those searched', async () => {
        render(
            <App
                {...fakePorts({
                    ...withInstallations(
                        [saintJunien, 'Chaufferie du Moulin'],
                        [{ ...saintJunien, id: 2 }, 'Chaufferie des Prés']
                    ),
                    demandesSubvention: { list: rows([demandeBciat]) },
                    programmesAide: programmeAidePort(rows([bciat])),
                    instructions: instructionPort(
                        rows([
                            nouvelleAquitaine,
                            { ...nouvelleAquitaine, id: 2, crb: 2 },
                        ])
                    ),
                    crbs: {
                        list: rows([
                            crbNouvelleAquitaine,
                            { id: 2, name: 'Occitanie' },
                        ]),
                    },
                })}
            />
        )

        fireEvent.click(
            await screen.findByRole('button', { name: /^CRB instructeur/ })
        )
        fireEvent.change(
            screen.getByRole('searchbox', {
                name: 'Rechercher dans CRB instructeur',
            }),
            { target: { value: 'occi' } }
        )

        expect(screen.getByRole('checkbox', { name: 'Occitanie' })).toBeDefined()
        expect(
            screen.queryByRole('checkbox', { name: 'Nouvelle Aquitaine' })
        ).toBeNull()
    })

    it('opens the plan on the chronologies of its instructions', async () => {
        render(
            <App
                {...fakePorts({
                    plans: planPort(rows([saintJunien])),
                    demandesSubvention: { list: rows([demandeBciat]) },
                    programmesAide: programmeAidePort(rows([bciat])),
                    instructions: instructionPort(rows([nouvelleAquitaine])),
                    crbs: { list: rows([crbNouvelleAquitaine]) },
                })}
            />
        )

        await openPlan()

        expect(
            screen.getByRole('heading', {
                name: 'Chronologie de l’instruction - BCIAT 2023',
            })
        ).toBeDefined()
        expect(
            screen.getByRole('heading', { name: 'Nouvelle Aquitaine' })
        ).toBeDefined()
        expect(screen.getByText('5 août 2026')).toBeDefined()
        expect(screen.getByText('Avis favorable')).toBeDefined()
    })

    it('names the région under the plan’s title, and no appel à projet', async () => {
        render(
            <App
                {...fakePorts({
                    plans: planPort(rows([saintJunien])),
                    installations: {
                        list: rows([saintJunienInstallation]),
                    },
                    demandesSubvention: { list: rows([demandeBciat]) },
                    programmesAide: programmeAidePort(rows([bciat])),
                    listDepartementsByRegion: rows([nouvelleAquitaineInsee]),
                })}
            />
        )

        await openPlan()

        // The stylesheet draws the « : » after each term.
        expect(
            screen.getAllByRole('term').map((term) => term.textContent)
        ).toEqual(["Région de l'installation"])
        expect(
            screen.getAllByRole('definition').map((value) => value.textContent)
        ).toEqual(['Nouvelle-Aquitaine'])
    })

    it('says as much when the région cannot be answered', async () => {
        // No référentiel names the région of the plan's département.
        render(<App {...fakePorts({ plans: planPort(rows([saintJunien])) })} />)

        await openPlan()

        expect(screen.getAllByText('—', { selector: 'dd' })).toHaveLength(1)
    })

    it('leaves the fil d’instruction empty for a plan with no demande', async () => {
        render(
            <App
                {...fakePorts({
                    plans: planPort(rows([saintJunien])),
                    programmesAide: programmeAidePort(rows([bciat])),
                    instructions: instructionPort(rows([nouvelleAquitaine])),
                })}
            />
        )

        await openPlan()

        expect(
            screen.getByText(
                'Aucune demande de subvention n’est rattachée à ce plan.'
            )
        ).toBeDefined()
    })

    it('shows the plan’s ressources under the Ressources section', async () => {
        render(
            <App
                {...fakePorts({
                    plans: planPort(rows([saintJunien])),
                    approvisionnements: {
                        list: rows([
                            {
                                id: 1,
                                planDApprovisionnement: saintJunien.id,
                                ressource: 'PF',
                                provenance: {
                                    source: DEPARTEMENT_FRANCAIS,
                                    code: '87',
                                },
                                tonnageTotal: 120,
                            },
                        ]),
                        create: () => Promise.resolve([]),
                        update: () => Promise.resolve(),
                        delete: () => Promise.resolve(),
                        listPaysDeProvenance: rows([]),
                        addPaysDeProvenance: () => Promise.resolve(),
                    },
                    ressources: {
                        list: rows([
                            {
                                code: 'PF',
                                ademeCode: '',
                                famille: '',
                                title: 'Plaquettes forestières',
                                description: '',
                            },
                        ]),
                    },
                })}
            />
        )

        await openPlan()
        fireEvent.click(screen.getByRole('button', { name: 'Ressources' }))

        expect(await screen.findByText('Plaquettes forestières')).toBeDefined()
        expect(screen.queryByRole('combobox')).toBeNull()
    })

    it('reads the attachments of the opened plan only, once its tab is opened', async () => {
        const listByPlan = vi.fn(
            rows([
                {
                    id: 341,
                    planDApprovisionnement: saintJunien.id,
                    type: 'excel ademe',
                    name: 'plan-saint-junien.xlsx',
                    sizeInBytes: 2048,
                },
            ])
        )
        render(
            <App
                {...fakePorts({
                    plans: planPort(rows([saintJunien])),
                    attachments: {
                        listByPlan,
                        getFileUrl: () => Promise.resolve(''),
                    },
                })}
            />
        )

        await openPlan()
        expect(listByPlan).not.toHaveBeenCalled()

        fireEvent.click(screen.getByRole('button', { name: 'Pièces jointes' }))

        expect(await screen.findByText('plan-saint-junien.xlsx')).toBeDefined()
        expect(listByPlan).toHaveBeenCalledWith(saintJunien.id)
    })

    describe('the map', () => {
        const limoges: Plan = { ...saintJunien, id: 2, nom: 'RC Limoges' }

        const getCommuneNom = (code: string) =>
            ({ '87154': 'Saint-Junien', '87085': 'Limoges' })[code]

        it('pins the commune of each shown installation, named after it', async () => {
            const { container } = render(
                <App
                    {...fakePorts({
                        ...withInstallations(
                            [saintJunien, 'Chaufferie du Moulin', '87154'],
                            [limoges, 'Chaufferie des Prés', '87085']
                        ),
                        getCommuneNom,
                    })}
                />
            )

            await findMap()

            expect(mapPins(container)).toEqual([
                'Saint-Junien (87154) : Chaufferie du Moulin',
                'Limoges (87085) : Chaufferie des Prés',
            ])
        })

        it('explains the pins and the tonnage scale in a legend', async () => {
            render(
                <App
                    {...fakePorts({
                        ...withInstallations([
                            saintJunien,
                            'Chaufferie du Moulin',
                        ]),
                        approvisionnements: approvisionnementsFrom(
                            [saintJunien, '87'],
                            [saintJunien, '87'],
                            [saintJunien, '23']
                        ),
                        getDepartementContour: () => contour,
                    })}
                />
            )

            await findMap()

            const legend = within(screen.getByRole('list', { name: 'Légende' }))
            expect(legend.getByText("Commune de l'installation")).toBeDefined()
            expect(
                legend.getByText('Provenance(s), selon le tonnage')
            ).toBeDefined()
            // The heaviest provenance: the Haute-Vienne's two 100 t.
            expect(legend.getByText('0 t')).toBeDefined()
            expect(legend.getByText('200 t')).toBeDefined()
            expect(
                legend.getByText('Provenance(s) du plan sélectionné ou survolé')
            ).toBeDefined()
        })

        it('shades the provenances by tonnage', async () => {
            const { container } = render(
                <App
                    {...fakePorts({
                        ...withInstallations([
                            saintJunien,
                            'Chaufferie du Moulin',
                        ]),
                        approvisionnements: approvisionnementsFrom(
                            [saintJunien, '87'],
                            [saintJunien, '87'],
                            [saintJunien, '23']
                        ),
                        getDepartementContour: () => contour,
                    })}
                />
            )

            await findMap()

            const [haute, creuse] = [...mapZones(container)].map((path) =>
                Number(path.getAttribute('fill-opacity'))
            )
            expect(creuse).toBeLessThan(haute)
        })

        it('puts the installations of one commune under one pin', async () => {
            const { container } = render(
                <App
                    {...fakePorts({
                        ...withInstallations(
                            [saintJunien, 'Chaufferie du Moulin', '87154'],
                            [limoges, 'Chaufferie des Prés', '87154']
                        ),
                        getCommuneNom,
                    })}
                />
            )

            await findMap()

            expect(mapPins(container)).toEqual([
                'Saint-Junien (87154) : Chaufferie du Moulin, Chaufferie des Prés',
            ])
        })

        it('colours the départements the shown plans draw from', async () => {
            const getDepartementContour = vi.fn(() => contour)
            const { container } = render(
                <App
                    {...fakePorts({
                        ...withInstallations(
                            [saintJunien, 'Chaufferie du Moulin'],
                            [limoges, 'Chaufferie des Prés']
                        ),
                        approvisionnements: approvisionnementsFrom(
                            [saintJunien, '87'],
                            [limoges, '23'],
                            [limoges, '87']
                        ),
                        getDepartementContour,
                    })}
                />
            )

            await findMap()

            expect(mapZones(container)).toHaveLength(2)
        })

        describe('a clicked pin', () => {
            // jsdom lays nothing out: each row 40px high, one under the other.
            const ROW_HEIGHT = 40
            const scrollTo = vi.fn()
            const scrollIntoView = vi.fn()

            beforeEach(() => {
                scrollTo.mockClear()
                scrollIntoView.mockClear()
                HTMLElement.prototype.scrollTo = scrollTo
                HTMLElement.prototype.scrollIntoView = scrollIntoView
                // A table taller than its container, as on a wide screen.
                vi.spyOn(
                    Element.prototype,
                    'scrollHeight',
                    'get'
                ).mockReturnValue(1000)
                vi.spyOn(
                    HTMLElement.prototype,
                    'getBoundingClientRect'
                ).mockImplementation(function (this: HTMLElement) {
                    const top =
                        this instanceof HTMLTableRowElement
                            ? this.sectionRowIndex * ROW_HEIGHT
                            : 0
                    return DOMRect.fromRect({ y: top, height: ROW_HEIGHT })
                })
            })

            afterEach(() => {
                delete (HTMLElement.prototype as Partial<HTMLElement>).scrollTo
                delete (HTMLElement.prototype as Partial<HTMLElement>)
                    .scrollIntoView
                vi.restoreAllMocks()
            })

            // Centred in a container of no height.
            const scrolledRow = () => {
                const { top } = scrollTo.mock.lastCall?.[0] as { top: number }
                return document.querySelectorAll('tbody tr')[
                    (top - ROW_HEIGHT / 2) / ROW_HEIGHT
                ]?.textContent
            }

            it('scrolls the table to the installation of its commune', async () => {
                const { container } = render(
                    <App
                        {...fakePorts({
                            ...withInstallations(
                                [saintJunien, 'Chaufferie du Moulin', '87154'],
                                [limoges, 'Chaufferie des Prés', '87085']
                            ),
                            getCommuneNom,
                        })}
                    />
                )
                await findMap()

                fireEvent.click(
                    within(container).getByAltText(
                        'Limoges (87085) : Chaufferie des Prés'
                    )
                )

                expect(scrollTo).toHaveBeenCalledTimes(1)
                expect(
                    (scrollTo.mock.contexts[0] as Element).className
                ).toContain('fr-table__container')
                expect(scrolledRow()).toContain('Chaufferie des Prés')
            })

            it('scrolls to the first row of its commune, in the table’s order', async () => {
                const { container } = render(
                    <App
                        {...fakePorts({
                            ...withInstallations(
                                [saintJunien, 'Chaufferie du Moulin', '87154'],
                                [limoges, 'Chaufferie des Prés', '87154']
                            ),
                            getCommuneNom,
                        })}
                    />
                )
                await findMap()
                // By name: « des Prés » comes before « du Moulin ».
                fireEvent.click(
                    within(
                        screen.getByRole('columnheader', {
                            name: /Nom de l’installation/,
                        })
                    ).getByRole('button', { name: 'Trier' })
                )

                fireEvent.click(within(container).getByAltText(/^Saint-Junien/))

                expect(scrolledRow()).toContain('Chaufferie des Prés')
            })

            it('scrolls the page to the row when the table does not scroll', async () => {
                // Stacked on a narrow screen: the table grows with its rows.
                vi.spyOn(
                    Element.prototype,
                    'scrollHeight',
                    'get'
                ).mockReturnValue(0)
                const { container } = render(
                    <App
                        {...fakePorts({
                            ...withInstallations(
                                [saintJunien, 'Chaufferie du Moulin', '87154'],
                                [limoges, 'Chaufferie des Prés', '87085']
                            ),
                            getCommuneNom,
                        })}
                    />
                )
                await findMap()

                fireEvent.click(
                    within(container).getByAltText(
                        'Limoges (87085) : Chaufferie des Prés'
                    )
                )

                expect(scrollTo).not.toHaveBeenCalled()
                expect(scrollIntoView).toHaveBeenCalledTimes(1)
                expect(
                    (scrollIntoView.mock.contexts[0] as Element).textContent
                ).toContain('Chaufferie des Prés')
            })
        })

        describe('selecting and hovering a plan or a pin', () => {
            const getDepartementContour = () => contour

            // Two plans at Saint-Junien, each from its own département.
            const sharingACommune = () =>
                fakePorts({
                    ...withInstallations(
                        [saintJunien, 'Chaufferie du Moulin', '87154'],
                        [limoges, 'Chaufferie des Prés', '87154']
                    ),
                    approvisionnements: approvisionnementsFrom(
                        [saintJunien, '87'],
                        [limoges, '23']
                    ),
                    getCommuneNom,
                    getDepartementContour,
                })

            const pin = (container: HTMLElement) =>
                within(container).getByAltText(/^Saint-Junien/)
            const rowRadio = (nom: string) =>
                screen.getByRole<HTMLInputElement>('radio', {
                    name: `Sélectionner le plan ${nom}`,
                })
            const row = (installation: string) =>
                screen.getByText(installation).closest('tr') as HTMLElement

            beforeEach(() => {
                // jsdom has neither, which a pin click calls.
                HTMLElement.prototype.scrollTo = vi.fn()
                HTMLElement.prototype.scrollIntoView = vi.fn()
            })

            afterEach(() => {
                delete (HTMLElement.prototype as Partial<HTMLElement>).scrollTo
                delete (HTMLElement.prototype as Partial<HTMLElement>)
                    .scrollIntoView
            })

            it('draws in pink the provenances of every plan of a clicked pin', async () => {
                const { container } = render(<App {...sharingACommune()} />)
                await findMap()

                fireEvent.click(pin(container))

                expect(pinkZones(container)).toHaveLength(2)
                expect(rowRadio('RC Saint Junien').checked).toBe(false)
            })

            it('draws them back in blue on a second click on the pin', async () => {
                const { container } = render(<App {...sharingACommune()} />)
                await findMap()

                fireEvent.click(pin(container))
                fireEvent.click(pin(container))

                expect(pinkZones(container)).toHaveLength(0)
                expect(mapZones(container)).toHaveLength(2)
            })

            it('draws in pink the provenances of the one plan checked in the table', async () => {
                const { container } = render(<App {...sharingACommune()} />)
                await findMap()

                fireEvent.click(rowRadio('RC Limoges'))

                expect(rowRadio('RC Limoges').checked).toBe(true)
                expect(pinkZones(container)).toHaveLength(1)
                // Pressing it would pick its commune, not release the plan.
                expect(pin(container).getAttribute('aria-pressed')).toBe(
                    'false'
                )
            })

            it('presses the pin clicked, and releases it on a second click', async () => {
                const { container } = render(<App {...sharingACommune()} />)
                await findMap()

                fireEvent.click(pin(container))
                expect(pin(container).getAttribute('aria-pressed')).toBe('true')

                fireEvent.click(pin(container))
                expect(pin(container).getAttribute('aria-pressed')).toBe(
                    'false'
                )
            })

            it('leaves the pin of a selected plan at its size, in pink', async () => {
                const { container } = render(<App {...sharingACommune()} />)
                await findMap()

                fireEvent.click(rowRadio('RC Limoges'))

                expect(pin(container).style.width).toBe('25px')
                expect(pin(container).getAttribute('src')).toContain(
                    encodeURIComponent('#ce614a')
                )
            })

            it('announces the provenances of the selection to screen readers', async () => {
                render(<App {...sharingACommune()} />)
                await findMap()

                fireEvent.click(rowRadio('RC Limoges'))

                expect(screen.getByRole('status').textContent).toBe(
                    'Provenance(s) du plan RC Limoges : 23 : 100 t.'
                )
                expect(screen.getByRole('status').className).toBe('fr-sr-only')

                fireEvent.click(rowRadio('RC Limoges'))

                expect(screen.getByRole('status').textContent).toBe('')
            })

            it('says on screen when a selected plan has no provenance', async () => {
                render(
                    <App
                        {...fakePorts({
                            ...sharingACommune(),
                            approvisionnements: approvisionnementsFrom([
                                saintJunien,
                                '87',
                            ]),
                        })}
                    />
                )
                await findMap()

                fireEvent.click(rowRadio('RC Limoges'))

                const status = screen.getByRole('status')
                expect(status.textContent).toBe(
                    'Aucun approvisionnement n’a été défini pour ce plan.'
                )
                // The map cannot show an absence: said on screen too.
                expect(status.className).toBe('shared-plans-map__status')
            })

            it('shows on screen the provenances of a plan the map cannot draw', async () => {
                render(
                    <App
                        {...fakePorts({
                            ...sharingACommune(),
                            approvisionnements: approvisionnementsFrom([
                                limoges,
                                '',
                            ]),
                        })}
                    />
                )
                await findMap()

                fireEvent.click(rowRadio('RC Limoges'))

                const status = screen.getByRole('status')
                expect(status.textContent).toBe(
                    'Provenance(s) du plan RC Limoges : Provenance non renseignée : 100 t.'
                )
                expect(status.className).toBe('shared-plans-map__status')
            })

            it('says on screen when the plans of a clicked pin have no provenance', async () => {
                const { container } = render(
                    <App
                        {...fakePorts({
                            ...withInstallations(
                                [saintJunien, 'Chaufferie du Moulin', '87154'],
                                [limoges, 'Chaufferie des Prés', '87154']
                            ),
                            getCommuneNom,
                        })}
                    />
                )
                await findMap()

                fireEvent.click(pin(container))

                expect(screen.getByRole('status').textContent).toBe(
                    'Aucun approvisionnement n’a été défini pour ces plans.'
                )
            })

            it('shows the selection again when a search takes the hovered row away', async () => {
                const { container } = render(<App {...sharingACommune()} />)
                await findMap()
                fireEvent.click(rowRadio('RC Limoges'))
                fireEvent.mouseEnter(row('Chaufferie du Moulin'))

                search('Limoges')

                expect(screen.queryByText('Chaufferie du Moulin')).toBeNull()
                expect(pinkZones(container)).toHaveLength(1)
            })

            it('announces the provenances of all the plans of a clicked pin', async () => {
                const { container } = render(<App {...sharingACommune()} />)
                await findMap()

                fireEvent.click(pin(container))

                expect(screen.getByRole('status').textContent).toBe(
                    'Provenance(s) des 2 plans de Saint-Junien (87154) : 23 : 100 t, 87 : 100 t.'
                )
            })

            it('lists the provenances of every plan shown, for screen readers', async () => {
                render(<App {...sharingACommune()} />)
                await findMap()

                expect(
                    screen.getByText(
                        'Provenance(s) des plans affichés : 23 : 100 t, 87 : 100 t.'
                    ).className
                ).toBe('fr-sr-only')
            })

            it('keeps the rows of a clicked pin tinted', async () => {
                const { container } = render(<App {...sharingACommune()} />)
                await findMap()

                fireEvent.click(pin(container))

                expect(
                    container.querySelectorAll(
                        '.shared-data-table__row--highlighted'
                    )
                ).toHaveLength(2)
            })

            it('keeps the selection when Escape closes a hovered pin’s label', async () => {
                const { container } = render(<App {...sharingACommune()} />)
                await findMap()
                fireEvent.click(rowRadio('RC Limoges'))
                fireEvent.mouseOver(pin(container))

                fireEvent.keyDown(document.body, { key: 'Escape' })
                expect(screen.getByRole('status').textContent).not.toBe('')

                fireEvent.keyDown(document.body, { key: 'Escape' })
                expect(screen.getByRole('status').textContent).toBe('')
            })

            it('keeps the selection when Escape clears the search field', async () => {
                render(<App {...sharingACommune()} />)
                await findMap()
                fireEvent.click(rowRadio('RC Limoges'))

                fireEvent.keyDown(
                    screen.getByRole('combobox', {
                        name: 'Rechercher un plan',
                    }),
                    { key: 'Escape' }
                )

                expect(screen.getByRole('status').textContent).not.toBe('')
            })

            it('selects the plan on a click anywhere on its row', async () => {
                const { container } = render(<App {...sharingACommune()} />)
                await findMap()

                fireEvent.click(screen.getByText('Chaufferie des Prés'))

                expect(rowRadio('RC Limoges').checked).toBe(true)
                expect(pinkZones(container)).toHaveLength(1)
            })

            it('selects one plan at a time', async () => {
                const { container } = render(<App {...sharingACommune()} />)
                await findMap()

                fireEvent.click(rowRadio('RC Limoges'))
                fireEvent.click(rowRadio('RC Saint Junien'))

                expect(rowRadio('RC Limoges').checked).toBe(false)
                expect(pinkZones(container)).toHaveLength(1)
            })

            it('unselects the plan when its row is clicked again', async () => {
                const { container } = render(<App {...sharingACommune()} />)
                await findMap()

                fireEvent.click(rowRadio('RC Limoges'))
                fireEvent.click(rowRadio('RC Limoges'))

                expect(pinkZones(container)).toHaveLength(0)
            })

            it('unchecks the row when a pin is clicked', async () => {
                const { container } = render(<App {...sharingACommune()} />)
                await findMap()

                fireEvent.click(rowRadio('RC Limoges'))
                fireEvent.click(pin(container))

                expect(rowRadio('RC Limoges').checked).toBe(false)
                expect(pinkZones(container)).toHaveLength(2)
            })

            it('frames the map on the communes, not on the provenances', async () => {
                const fitBounds = vi.spyOn(L.Map.prototype, 'fitBounds')
                render(
                    <App
                        {...fakePorts({
                            ...withInstallations(
                                [saintJunien, 'Chaufferie du Moulin', '87154'],
                                [limoges, 'Chaufferie des Prés', '87085']
                            ),
                            approvisionnements: approvisionnementsFrom([
                                limoges,
                                '2A',
                            ]),
                            // Around Corsica, far from both communes.
                            getDepartementContour: () => [
                                [
                                    { latitude: 41.5, longitude: 8.6 },
                                    { latitude: 43, longitude: 9.5 },
                                ],
                            ],
                            getCommuneCenterPosition: (code) =>
                                code === '87085'
                                    ? { latitude: 45.83, longitude: 1.26 }
                                    : { latitude: 45.88, longitude: 0.9 },
                        })}
                    />
                )
                await findMap()

                const frame = fitBounds.mock.lastCall?.[0] as L.LatLngBounds
                expect(frame.contains([45.83, 1.26])).toBe(true)
                expect(frame.contains([45.88, 0.9])).toBe(true)
                expect(frame.contains([42, 9])).toBe(false)
            })

            it('centres the map on the pin of a checked row, its provenances in view', async () => {
                const { container } = render(
                    <App
                        {...fakePorts({
                            ...withInstallations(
                                [saintJunien, 'Chaufferie du Moulin', '87154'],
                                [limoges, 'Chaufferie des Prés', '87085']
                            ),
                            approvisionnements: approvisionnementsFrom([
                                limoges,
                                '87',
                            ]),
                            getDepartementContour: () => contour,
                            getCommuneCenterPosition: (code) =>
                                code === '87085'
                                    ? { latitude: 45.83, longitude: 1.26 }
                                    : { latitude: 45.88, longitude: 0.9 },
                        })}
                    />
                )
                await findMap()
                const setView = vi.spyOn(L.Map.prototype, 'setView')
                const getBoundsZoom = vi.spyOn(L.Map.prototype, 'getBoundsZoom')

                fireEvent.click(screen.getByText('Chaufferie des Prés'))

                expect(
                    L.latLng(setView.mock.lastCall?.[0] as L.LatLngExpression)
                ).toEqual(L.latLng(45.83, 1.26))
                const frame = getBoundsZoom.mock.lastCall?.[0] as L.LatLngBounds
                expect(frame.pad(0.01).contains([45.9, 1.3])).toBe(true)
                expect(mapPins(container)).toHaveLength(2)
                setView.mockRestore()
                getBoundsZoom.mockRestore()
            })

            it('unselects on Escape', async () => {
                const { container } = render(<App {...sharingACommune()} />)
                await findMap()
                fireEvent.click(rowRadio('RC Limoges'))

                fireEvent.keyDown(document.body, { key: 'Escape' })

                expect(pinkZones(container)).toHaveLength(0)
            })

            it('keeps the selection when Escape only closes a filter', async () => {
                const { container } = render(<App {...sharingACommune()} />)
                await findMap()
                fireEvent.click(rowRadio('RC Limoges'))
                fireEvent.click(screen.getByRole('button', { name: /Statut/ }))

                fireEvent.keyDown(screen.getAllByRole('checkbox')[0], {
                    key: 'Escape',
                })

                expect(pinkZones(container)).toHaveLength(1)
            })

            it('unselects for good a plan the search hides', async () => {
                const { container } = render(<App {...sharingACommune()} />)
                await findMap()
                fireEvent.click(rowRadio('RC Limoges'))

                search('Saint')
                search('')

                expect(mapZones(container)).toHaveLength(2)
                expect(pinkZones(container)).toHaveLength(0)
            })

            it('draws in pink the provenances of a hovered row while it lasts', async () => {
                const { container } = render(<App {...sharingACommune()} />)
                await findMap()

                fireEvent.mouseEnter(row('Chaufferie des Prés'))
                expect(pinkZones(container)).toHaveLength(1)

                fireEvent.mouseLeave(row('Chaufferie des Prés'))
                expect(pinkZones(container)).toHaveLength(0)
            })

            it('draws in pink the provenances of a focused pin while it lasts', async () => {
                const { container } = render(<App {...sharingACommune()} />)
                await findMap()

                fireEvent.focus(pin(container))
                expect(pinkZones(container)).toHaveLength(2)

                fireEvent.blur(pin(container))
                expect(pinkZones(container)).toHaveLength(0)
            })

            it('tints the rows of a hovered pin, and a hovered row', async () => {
                const { container } = render(<App {...sharingACommune()} />)
                await findMap()
                const tinted = () =>
                    container.querySelectorAll(
                        '.shared-data-table__row--highlighted'
                    ).length

                fireEvent.focus(pin(container))
                expect(tinted()).toBe(2)
                fireEvent.blur(pin(container))

                fireEvent.mouseEnter(row('Chaufferie des Prés'))
                expect(tinted()).toBe(1)
                fireEvent.mouseLeave(row('Chaufferie des Prés'))
                expect(tinted()).toBe(0)
            })

            it('turns the pin of a hovered row pink and enlarges it, its label hidden', async () => {
                const { container } = render(<App {...sharingACommune()} />)
                await findMap()
                const isPink = () =>
                    pin(container)
                        .getAttribute('src')
                        ?.includes(encodeURIComponent('#ce614a'))

                fireEvent.mouseEnter(row('Chaufferie des Prés'))
                expect(isPink()).toBe(true)
                expect(pin(container).style.width).toBe('35px')
                expect(document.querySelector('.map__label')).toBeNull()

                fireEvent.mouseLeave(row('Chaufferie des Prés'))
                expect(isPink()).toBe(false)
                expect(pin(container).style.width).toBe('25px')
            })

            it('comes back to the selection when the hover ends', async () => {
                const { container } = render(<App {...sharingACommune()} />)
                await findMap()
                fireEvent.click(rowRadio('RC Limoges'))

                fireEvent.focus(pin(container))
                expect(pinkZones(container)).toHaveLength(2)

                fireEvent.blur(pin(container))
                expect(pinkZones(container)).toHaveLength(1)
            })
        })

        it('is taken down while a plan is open, and put back after', async () => {
            render(
                <App {...fakePorts({ plans: planPort(rows([saintJunien])) })} />
            )
            await findMap()

            await openPlan()
            expect(
                screen.queryByRole('region', {
                    name: 'Carte des plans affichés',
                })
            ).toBeNull()

            fireEvent.click(screen.getByRole('button', { name: 'Accueil' }))
            expect(await findMap()).toBeDefined()
        })

        it('shows only the plans the table shows, once searched', async () => {
            const getDepartementContour = vi.fn(() => contour)
            const { container } = render(
                <App
                    {...fakePorts({
                        ...withInstallations(
                            [saintJunien, 'Chaufferie du Moulin', '87154'],
                            [limoges, 'Chaufferie des Prés', '87085']
                        ),
                        approvisionnements: approvisionnementsFrom(
                            [saintJunien, '87'],
                            [limoges, '23']
                        ),
                        getCommuneNom,
                        getDepartementContour,
                    })}
                />
            )
            await findMap()

            search('Saint')

            expect(mapPins(container)).toEqual([
                'Saint-Junien (87154) : Chaufferie du Moulin',
            ])
            expect(mapZones(container)).toHaveLength(1)
            expect(getDepartementContour).toHaveBeenLastCalledWith('87')
        })
    })
})
