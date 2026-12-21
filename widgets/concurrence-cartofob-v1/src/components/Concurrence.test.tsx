import {
    cleanup,
    fireEvent,
    render,
    screen,
    within,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import L from 'leaflet'
import type { DepartementsByRegion } from '@shared/core/application/ports/referentiel-geo'
import type { Approvisionnement } from '@shared/core/domain/entities/approvisionnement'
import type { Entreprise } from '@shared/core/domain/entities/entreprise'
import {
    DEPARTEMENT_FRANCAIS,
    PAYS_ETRANGER,
} from '@shared/core/domain/value-objects/provenance'
import Concurrence from './Concurrence'
import type { ConcurrenceRow } from '../load-concurrence'
import type { ConsommationCartofob } from '../cartofob/consommations'
import {
    fournisseurEntreprise,
    fournisseurSansSiret,
} from '@shared/core/domain/value-objects/fournisseur'

const scieriePicard: Entreprise = {
    siret: '11111111111111',
    denomination: 'Scierie Picard',
}

const forstGmbh: Entreprise = {
    siret: '22222222222222',
    denomination: 'Forst GmbH',
}

const nouvelleAquitaine: DepartementsByRegion = {
    region: { reg: '75', libelle: 'Nouvelle-Aquitaine' },
    departements: [
        { dep: '87', libelle: 'Haute-Vienne' },
        { dep: '24', libelle: 'Dordogne' },
    ],
}

const deHauteVienne: Approvisionnement = {
    id: 1,
    planDApprovisionnement: 1,
    ressource: 'Plaquettes forestières',
    provenance: { source: DEPARTEMENT_FRANCAIS, code: '87' },
    fournisseur: fournisseurEntreprise(scieriePicard.siret),
    tonnageTotal: 120,
}

const dAllemagne: Approvisionnement = {
    id: 2,
    planDApprovisionnement: 1,
    ressource: 'Plaquettes forestières',
    provenance: { source: PAYS_ETRANGER, libelle: 'Allemagne' },
    fournisseur: fournisseurEntreprise(forstGmbh.siret),
    tonnageTotal: 80,
}

const saintJunien: ConcurrenceRow = {
    plan: {
        id: 1,
        installationNom: 'RC Saint Junien',
        typeDePlan: 'création',
        departementDeSituation: 'Haute-Vienne',
        installationCommune: '87154',
        statut: 'projet',
    },
    ressource: 'Plaquettes forestières',
    ressourceCode: '1A-PFA',
    ressourceFamille: '1 Bois coupé',
    approvisionnements: [deHauteVienne, dAllemagne],
    tonnageTotal: 200,
}

/** The same plan, moved or renamed, as another row of the table. */
const planLike = (
    overrides: Partial<ConcurrenceRow['plan']>
): ConcurrenceRow['plan'] => ({ ...saintJunien.plan, ...overrides })

/** Saint-Junien. */
const getCommuneCenterPosition = () => ({
    latitude: 45.88,
    longitude: 0.9,
})

const getCommuneNom = (codeCommune: string) =>
    ({ '87154': 'Saint-Junien', '87085': 'Limoges' })[codeCommune]

/** A square around Saint-Junien. */
const getContour = () => [
    [
        { latitude: 45.8, longitude: 0.8 },
        { latitude: 45.8, longitude: 1.0 },
        { latitude: 45.9, longitude: 1.0 },
        { latitude: 45.9, longitude: 0.8 },
    ],
]

function renderConcurrence(
    rows: readonly ConcurrenceRow[] = [saintJunien],
    consommationsCartofob: readonly ConsommationCartofob[] = []
) {
    return render(
        <Concurrence
            approvisionnementsByPlanAndRessource={rows}
            consommationsCartofob={consommationsCartofob}
            departementsByRegion={[nouvelleAquitaine]}
            fournisseurs={[scieriePicard, forstGmbh]}
            getCommuneCenterPosition={getCommuneCenterPosition}
            getCommuneNom={getCommuneNom}
            getDepartementContour={getContour}
            getCountryContour={getContour}
        />
    )
}

/** Provenances, fournisseurs and tonnage of the one ressource row on screen. */
const ressourceCells = () => {
    const row = within(screen.getByRole('table'))
        .getByText('Plaquettes forestières')
        .closest('tr')
    if (row === null) throw new Error('No ressource row')

    // The first cell holds the plan's selection, empty on a ressource row.
    const [, provenances, fournisseurs, tonnage] = within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent)

    return { provenances, fournisseurs, tonnage }
}

/** Leaflet draws a marker as an image in its own pane, a polygon as a path. */
const markers = (container: HTMLElement) =>
    container.querySelectorAll('.leaflet-marker-pane img')

const polygons = (container: HTMLElement) =>
    container.querySelectorAll('.leaflet-overlay-pane path')

const openProvenanceFilter = () =>
    fireEvent.click(screen.getByRole('button', { name: /Provenance/ }))

const check = (name: string) =>
    fireEvent.click(screen.getByRole('checkbox', { name }))

afterEach(() => {
    cleanup()
})

describe('Concurrence', () => {
    it('shows both kinds of provenance in the same cell', () => {
        renderConcurrence()

        expect(ressourceCells().provenances).toBe('87, Allemagne')
    })

    // The document stores Scierie Picard before Forst GmbH.
    it('offers the fournisseurs in alphabetical order', () => {
        renderConcurrence()
        fireEvent.click(screen.getByRole('button', { name: /Fournisseur/ }))

        expect(
            within(screen.getByRole('group', { name: 'Fournisseur' }))
                .getAllByRole<HTMLInputElement>('checkbox')
                .map((checkbox) => checkbox.labels?.[0]?.textContent)
        ).toEqual(['Forst GmbH', 'Scierie Picard'])
    })

    it('names the fournisseurs retenus in alphabetical order', () => {
        renderConcurrence()

        expect(screen.getByText('Forst GmbH, Scierie Picard')).toBeDefined()
    })

    it('offers départements under their région, and pays étrangers apart', () => {
        renderConcurrence()
        openProvenanceFilter()

        expect(screen.getByRole('checkbox', { name: '87' })).toBeDefined()
        expect(
            screen.getByRole('checkbox', { name: 'Allemagne' })
        ).toBeDefined()
        expect(screen.getByText('Nouvelle-Aquitaine')).toBeDefined()
        expect(screen.getByText('Pays étrangers')).toBeDefined()
    })

    it('offers a département no plan draws from', () => {
        renderConcurrence()
        openProvenanceFilter()

        expect(screen.getByRole('checkbox', { name: '24' })).toBeDefined()
    })

    it('names a country once, however many draw on it', () => {
        renderConcurrence([
            {
                ...saintJunien,
                approvisionnements: [
                    dAllemagne,
                    {
                        ...dAllemagne,
                        fournisseur: fournisseurEntreprise(scieriePicard.siret),
                    },
                ],
            },
        ])
        openProvenanceFilter()

        expect(
            screen.getAllByRole('checkbox', { name: 'Allemagne' })
        ).toHaveLength(1)
    })

    it('names each provenance once in the provenances cell', () => {
        renderConcurrence([
            {
                ...saintJunien,
                approvisionnements: [
                    deHauteVienne,
                    {
                        ...deHauteVienne,
                        fournisseur: fournisseurEntreprise(forstGmbh.siret),
                    },
                    dAllemagne,
                ],
            },
        ])

        expect(ressourceCells().provenances).toBe('87, Allemagne')
    })

    it('narrows the retained tonnage to a foreign provenance', () => {
        renderConcurrence()
        openProvenanceFilter()
        check('Allemagne')

        expect(ressourceCells()).toEqual({
            provenances: 'Allemagne',
            fournisseurs: 'Forst GmbH',
            tonnage: '80 retenus /sur 200',
        })
    })

    it('narrows the retained tonnage to a fournisseur sans SIRET', () => {
        const dEspagne: Approvisionnement = {
            id: 3,
            planDApprovisionnement: 1,
            ressource: 'Plaquettes forestières',
            provenance: { source: PAYS_ETRANGER, libelle: 'Espagne' },
            fournisseur: fournisseurSansSiret('Maderas Ficticias SL'),
            tonnageTotal: 50,
        }
        renderConcurrence([
            {
                ...saintJunien,
                approvisionnements: [deHauteVienne, dAllemagne, dEspagne],
                tonnageTotal: 250,
            },
        ])
        fireEvent.click(screen.getByRole('button', { name: /Fournisseur/ }))
        check('Maderas Ficticias SL')

        expect(ressourceCells()).toEqual({
            provenances: 'Espagne',
            fournisseurs: 'Maderas Ficticias SL',
            tonnage: '50 retenus /sur 250',
        })
    })

    it('narrows the retained tonnage to a French provenance', () => {
        renderConcurrence()
        openProvenanceFilter()
        check('87')

        expect(ressourceCells()).toMatchObject({
            provenances: '87',
            tonnage: '120 retenus /sur 200',
        })
    })

    it('drops a plan no selected provenance reaches', () => {
        renderConcurrence([
            saintJunien,
            {
                ...saintJunien,
                plan: planLike({ id: 2, installationNom: 'RCU Clair-Village' }),
                approvisionnements: [deHauteVienne],
            },
        ])
        openProvenanceFilter()
        check('Allemagne')

        expect(screen.getByText('RC Saint Junien')).toBeDefined()
        expect(screen.queryByText('RCU Clair-Village')).toBeNull()
    })

    it('shows only the ressources left with something retenu', () => {
        renderConcurrence([
            saintJunien,
            {
                ...saintJunien,
                ressource: 'Bois bûche',
                ressourceCode: '1B-BBU',
                approvisionnements: [deHauteVienne],
                tonnageTotal: 120,
            },
        ])
        openProvenanceFilter()
        check('Allemagne')

        const table = within(screen.getByRole('table'))
        expect(table.getByText('Plaquettes forestières')).toBeDefined()
        expect(table.queryByText('Bois bûche')).toBeNull()
    })

    // 87085 is Limoges, 87154 Saint-Junien. Rows are per ressource: one plan
    // can hold several.
    it('marks each commune the retained plans sit at, once', () => {
        const { container } = renderConcurrence([
            saintJunien,
            { ...saintJunien, ressource: 'Bois bûche' },
            {
                ...saintJunien,
                plan: planLike({
                    id: 3,
                    installationNom: 'RCU Limoges',
                    installationCommune: '87085',
                }),
            },
        ])

        expect(markers(container)).toHaveLength(2)
    })

    it('marks only the plans the filters leave', () => {
        const { container } = renderConcurrence([
            saintJunien,
            {
                ...saintJunien,
                plan: planLike({
                    id: 3,
                    installationNom: 'RCU Limoges',
                    installationCommune: '87085',
                }),
                approvisionnements: [deHauteVienne],
            },
        ])

        expect(markers(container)).toHaveLength(2)

        openProvenanceFilter()
        check('Allemagne')

        expect(markers(container)).toHaveLength(1)
    })

    it('says the pins are the installations of the plans', () => {
        renderConcurrence([saintJunien])

        expect(screen.getByText("Commune de l'installation")).toBeDefined()
    })

    it('draws the provenances of a plan it cannot situate', () => {
        const { container } = renderConcurrence([
            { ...saintJunien, plan: planLike({ installationCommune: null }) },
        ])

        expect(markers(container)).toHaveLength(0)
        expect(polygons(container)).toHaveLength(2)
        expect(
            screen.getByText('Provenance(s), selon le tonnage')
        ).toBeDefined()
    })

    it('says as much when the filters leave nothing to place', () => {
        renderConcurrence([])

        expect(screen.getByText(/Aucun lieu n'a pu être situé/)).toBeDefined()
    })

    it('offers no pays group when no plan draws from abroad', () => {
        renderConcurrence([
            { ...saintJunien, approvisionnements: [deHauteVienne] },
        ])
        openProvenanceFilter()

        expect(screen.queryByText('Pays étrangers')).toBeNull()
    })

    it('resets every filter to how the screen opens', () => {
        const isChecked = (name: string) =>
            screen.getByRole<HTMLInputElement>('checkbox', { name }).checked
        renderConcurrence([
            saintJunien,
            {
                ...saintJunien,
                plan: planLike({ id: 2, statut: 'en service' }),
                ressource: 'Granulés',
            },
        ])
        for (const filter of [
            'Statut',
            'Ressource',
            'Provenance',
            'Fournisseur',
        ])
            fireEvent.click(
                screen.getByRole('button', { name: new RegExp(filter) })
            )
        check('en service')
        check('Granulés')
        check('87')
        check('Scierie Picard')

        fireEvent.click(
            screen.getByRole('button', { name: 'Tout réinitialiser' })
        )

        expect(isChecked('projet')).toBe(true)
        expect(isChecked('en service')).toBe(false)
        expect(isChecked('Granulés')).toBe(false)
        expect(isChecked('87')).toBe(false)
        expect(isChecked('Scierie Picard')).toBe(false)
        expect(ressourceCells().tonnage).toContain('200')
    })
})

describe('Concurrence selection', () => {
    const enService: ConcurrenceRow = {
        ...saintJunien,
        plan: planLike({
            id: 2,
            installationNom: 'Chaufferie du Plateau',
            statut: 'en service',
        }),
    }

    const planRadio = (installationNom: string) =>
        screen.queryByRole<HTMLInputElement>('radio', {
            name: `Sélectionner le plan ${installationNom} (création)`,
        })

    it('selects one plan at a time from the table', () => {
        renderConcurrence([saintJunien, enService])
        fireEvent.click(screen.getByRole('button', { name: /Statut/ }))
        check('en service')

        fireEvent.click(planRadio('RC Saint Junien')!)
        fireEvent.click(planRadio('Chaufferie du Plateau')!)

        expect(planRadio('RC Saint Junien')?.checked).toBe(false)
        expect(planRadio('Chaufferie du Plateau')?.checked).toBe(true)
    })

    it('unselects the plan on Escape', () => {
        renderConcurrence()
        fireEvent.click(planRadio('RC Saint Junien')!)

        fireEvent.keyDown(document.body, { key: 'Escape' })

        expect(planRadio('RC Saint Junien')?.checked).toBe(false)
    })

    it('unselects for good a plan the filters hide', () => {
        renderConcurrence([saintJunien, enService])
        fireEvent.click(screen.getByRole('button', { name: /Statut/ }))
        check('en service')
        fireEvent.click(planRadio('Chaufferie du Plateau')!)

        check('en service')

        expect(planRadio('Chaufferie du Plateau')).toBeNull()

        check('en service')

        expect(planRadio('Chaufferie du Plateau')?.checked).toBe(false)
    })

    it('keeps the plan selected while the filters still show it', () => {
        renderConcurrence([saintJunien, enService])
        fireEvent.click(screen.getByRole('button', { name: /Statut/ }))
        check('en service')
        fireEvent.click(planRadio('RC Saint Junien')!)

        check('en service')

        expect(planRadio('RC Saint Junien')?.checked).toBe(true)
    })
})

describe('Concurrence map selection', () => {
    const limoges: ConcurrenceRow = {
        ...saintJunien,
        plan: planLike({
            id: 3,
            installationNom: 'RCU Limoges',
            installationCommune: '87085',
        }),
    }

    /** The same commune as RC Saint Junien. */
    const voisin: ConcurrenceRow = {
        ...saintJunien,
        plan: planLike({ id: 4, installationNom: 'Ferme des Aulnes' }),
    }

    const planRadio = (name: string) =>
        screen.getByRole<HTMLInputElement>('radio', {
            name: `Sélectionner le plan ${name}`,
        })

    const pin = (name: string | RegExp) => screen.getByRole('button', { name })

    const labelLines = () =>
        [...document.querySelectorAll('.map__label p')].map(
            (line) => line.textContent
        )

    const pinkZones = (container: HTMLElement) =>
        [...polygons(container)].filter(
            (path) => path.getAttribute('fill') === '#ce614a'
        )

    const group = (installationNom: string) =>
        screen
            .getByRole('button', { name: `${installationNom} (création)` })
            .closest('tbody') as HTMLElement

    // jsdom has no scrollIntoView.
    const scrollIntoView = vi.fn()

    beforeEach(() => {
        scrollIntoView.mockClear()
        Element.prototype.scrollIntoView = scrollIntoView
    })

    afterEach(() => {
        vi.restoreAllMocks()
        delete (Element.prototype as Partial<Element>).scrollIntoView
    })

    // The table, and so each pin, lists plans in alphabetical order.

    it('names each pin by its commune and its plans', () => {
        renderConcurrence([saintJunien, voisin, limoges])

        expect(
            pin(
                'Saint-Junien (87154) : Ferme des Aulnes (création), RC Saint Junien (création)'
            )
        ).toBeDefined()
        expect(pin('Limoges (87085) : RCU Limoges (création)')).toBeDefined()
    })

    it('draws the provenances of a plan checked in the table in pink, its pin too', () => {
        const { container } = renderConcurrence([saintJunien, limoges])

        fireEvent.click(planRadio('RCU Limoges (création)'))

        expect(pinkZones(container)).toHaveLength(2)
        expect(pin(/^Limoges/).getAttribute('src')).toContain(
            encodeURIComponent('#ce614a')
        )
        // Enlarged only while hovered: a selection shows in pink.
        expect(pin(/^Limoges/).style.width).toBe('25px')
        // Its only plan: a click on it would uncheck the plan.
        expect(pin(/^Limoges/).getAttribute('aria-pressed')).toBe('true')
    })

    it('draws in pink only the provenances the filters keep', () => {
        const { container } = renderConcurrence([saintJunien])
        openProvenanceFilter()
        check('87')

        fireEvent.click(planRadio('RC Saint Junien (création)'))

        expect(polygons(container)).toHaveLength(1)
        expect(pinkZones(container)).toHaveLength(1)
    })

    it('draws the provenances of a hovered plan in pink, its pin enlarged', () => {
        const { container } = renderConcurrence([saintJunien, limoges])

        fireEvent.mouseEnter(group('RCU Limoges'))

        expect(pinkZones(container)).toHaveLength(2)
        expect(pin(/^Limoges/).style.width).toBe('35px')
        expect(pin(/^Saint-Junien/).style.width).toBe('25px')

        fireEvent.mouseLeave(group('RCU Limoges'))

        expect(pin(/^Limoges/).style.width).toBe('25px')
    })

    it('labels a hovered pin with all its plans', () => {
        renderConcurrence([saintJunien, voisin])

        fireEvent.mouseOver(pin(/^Saint-Junien/))

        expect(labelLines()).toEqual([
            'Ferme des Aulnes (création)',
            'RC Saint Junien (création)',
            'Saint-Junien (87154)',
        ])
    })

    it('checks the only plan of a clicked pin, then unchecks it', () => {
        renderConcurrence([saintJunien, voisin, limoges])
        fireEvent.click(planRadio('RC Saint Junien (création)'))

        fireEvent.click(pin(/^Limoges/))

        expect(planRadio('RCU Limoges (création)').checked).toBe(true)
        expect(planRadio('RC Saint Junien (création)').checked).toBe(false)
        expect(pin(/^Limoges/).getAttribute('aria-pressed')).toBe('true')

        fireEvent.click(pin(/^Limoges/))

        expect(planRadio('RCU Limoges (création)').checked).toBe(false)
        expect(pin(/^Limoges/).getAttribute('aria-pressed')).toBe('false')
    })

    it('picks the commune of a clicked pin: its plans tinted, none checked', () => {
        renderConcurrence([saintJunien, voisin, limoges])
        fireEvent.click(planRadio('RCU Limoges (création)'))

        fireEvent.click(pin(/^Saint-Junien/))

        expect(pin(/^Saint-Junien/).getAttribute('aria-pressed')).toBe('true')
        expect(planRadio('RCU Limoges (création)').checked).toBe(false)
        expect(planRadio('RC Saint Junien (création)').checked).toBe(false)
        expect(group('RC Saint Junien').className).toBe(
            'concurrence-table__plan-group--highlighted'
        )
        expect(group('Ferme des Aulnes').className).toBe(
            'concurrence-table__plan-group--highlighted'
        )
        expect(group('RCU Limoges').className).toBe('')
    })

    it('centres the map on a clicked pin', () => {
        const setView = vi.spyOn(L.Map.prototype, 'setView')
        const fitBounds = vi.spyOn(L.Map.prototype, 'fitBounds')
        renderConcurrence([saintJunien, limoges])
        setView.mockClear()
        fitBounds.mockClear()

        fireEvent.click(pin(/^Saint-Junien/))

        expect(fitBounds).not.toHaveBeenCalled()
        // The one position the fake référentiel gives: Saint-Junien's.
        expect(
            L.latLng(setView.mock.lastCall?.[0] as L.LatLngExpression)
        ).toEqual(L.latLng(45.88, 0.9))
    })

    it('releases the commune of a pin clicked again', () => {
        renderConcurrence([saintJunien, limoges, voisin])

        fireEvent.click(pin(/^Saint-Junien/))
        fireEvent.click(pin(/^Saint-Junien/))

        expect(pin(/^Saint-Junien/).getAttribute('aria-pressed')).toBe('false')
        expect(group('RC Saint Junien').className).toBe('')
    })

    it('unfolds the plans of a clicked pin and scrolls to the first', () => {
        renderConcurrence([saintJunien, voisin])
        const toggle = (name: string) =>
            screen.getByRole('button', { name: `${name} (création)` })
        fireEvent.click(toggle('RC Saint Junien'))

        fireEvent.click(pin(/^Saint-Junien/))

        expect(toggle('RC Saint Junien').getAttribute('aria-expanded')).toBe(
            'true'
        )
        expect(scrollIntoView).toHaveBeenCalledTimes(1)
        expect(scrollIntoView.mock.contexts[0]).toBe(
            toggle('Ferme des Aulnes').closest('tr')
        )
    })

    it('scrolls nowhere when a pin click releases its commune', () => {
        renderConcurrence([saintJunien, voisin])
        fireEvent.click(pin(/^Saint-Junien/))
        scrollIntoView.mockClear()

        fireEvent.click(pin(/^Saint-Junien/))

        expect(scrollIntoView).not.toHaveBeenCalled()
    })

    it('frames the map on the commune of the plans, not on their provenances', () => {
        const fitBounds = vi.spyOn(L.Map.prototype, 'fitBounds')

        renderConcurrence()

        // One commune, no closer than its département; the Allemagne left out.
        const [frame, options] = fitBounds.mock.lastCall ?? []
        const centre = (frame as L.LatLngBounds).getCenter()
        expect(centre.lat).toBeCloseTo(45.88)
        expect(centre.lng).toBeCloseTo(0.9)
        expect(options).toEqual({ maxZoom: 9 })
    })

    it('centres the map on the pin of a plan checked in the table', () => {
        const setView = vi.spyOn(L.Map.prototype, 'setView')
        renderConcurrence([saintJunien, limoges])

        fireEvent.click(planRadio('RCU Limoges (création)'))

        // The one position the fake référentiel gives: Saint-Junien's.
        expect(
            L.latLng(setView.mock.lastCall?.[0] as L.LatLngExpression)
        ).toEqual(L.latLng(45.88, 0.9))
    })

    it('says a selected plan with no commune is not on the map', () => {
        renderConcurrence([
            { ...saintJunien, plan: planLike({ installationCommune: null }) },
        ])

        fireEvent.click(planRadio('RC Saint Junien (création)'))

        expect(
            screen.getByText(
                "« RC Saint Junien (création) » n'a pas de commune d'installation : il n'apparaît pas sur la carte."
            )
        ).toBeDefined()
    })

    it('says nothing of a plan with no commune left unselected', () => {
        renderConcurrence([
            { ...saintJunien, plan: planLike({ installationCommune: null }) },
        ])

        expect(screen.queryByText(/pas de commune/)).toBeNull()
    })

    it('says the provenances of the plan selected to screen readers', () => {
        renderConcurrence([saintJunien])

        fireEvent.click(planRadio('RC Saint Junien (création)'))

        expect(screen.getByRole('status').textContent).toBe(
            'Provenance(s) du plan RC Saint Junien (création) : Haute-Vienne (87) : 120 t, Allemagne : 80 t.'
        )
    })
})

describe('Concurrence with the Cartofob consumptions', () => {
    const marne: DepartementsByRegion = {
        region: { reg: '44', libelle: 'Grand Est' },
        departements: [{ dep: '51', libelle: 'Marne' }],
    }

    const uvbb: ConsommationCartofob = {
        installation: {
            id: 10,
            nom: 'U.V.B.B.',
            commune: '87085',
            departementDeSituation: 'Haute-Vienne',
        },
        annee: 2021,
        region: nouvelleAquitaine.region,
        ressource: {
            code: '1A-PFA',
            title: 'Plaquettes forestières',
            famille: '1 Bois coupé',
        },
        tonnage: 65_000,
        typeDonnee: 10,
        source: 'ADEME',
    }

    const estimation: ConsommationCartofob = {
        ...uvbb,
        annee: 2023,
        region: marne.region,
        tonnage: 1_000,
        typeDonnee: 8,
    }

    const renderWithCartofob = (
        consommations: readonly ConsommationCartofob[] = [uvbb]
    ) =>
        render(
            <Concurrence
                approvisionnementsByPlanAndRessource={[saintJunien]}
                consommationsCartofob={consommations}
                departementsByRegion={[nouvelleAquitaine, marne]}
                fournisseurs={[scieriePicard, forstGmbh]}
                getCommuneCenterPosition={getCommuneCenterPosition}
                getCommuneNom={getCommuneNom}
                getDepartementContour={getContour}
                getCountryContour={getContour}
            />
        )

    const showCartofob = () =>
        fireEvent.click(
            screen.getByRole('checkbox', {
                name: 'Afficher les consommations Cartofob',
            })
        )

    const cartofobTab = () =>
        screen.queryByRole('tab', { name: /Consommations Cartofob/ })

    const hatches = (container: HTMLElement) =>
        container.querySelectorAll(
            '.leaflet-overlay-pane path.concurrence-map__hatch'
        )

    const selectedHatches = (container: HTMLElement) =>
        container.querySelectorAll(
            '.leaflet-overlay-pane path.concurrence-map__hatch--selected'
        )

    it('hides the Cartofob consumptions until asked', () => {
        const { container } = renderWithCartofob()

        expect(cartofobTab()).toBeNull()
        expect(markers(container)).toHaveLength(1)
        expect(hatches(container)).toHaveLength(0)
    })

    it('shows their installations as pins, their régions hatched, and their tab', () => {
        const { container } = renderWithCartofob()

        showCartofob()

        expect(cartofobTab()?.textContent).toBe('Consommations Cartofob (1)')
        expect(markers(container)).toHaveLength(2)
        // Nouvelle-Aquitaine's two départements.
        expect(hatches(container)).toHaveLength(2)
    })

    it('puts one pin on a commune with both a plan and an installation', () => {
        const { container } = renderWithCartofob([
            {
                ...uvbb,
                installation: { ...uvbb.installation, commune: '87154' },
            },
        ])

        showCartofob()

        expect(markers(container)).toHaveLength(1)
        expect(markers(container)[0].getAttribute('alt')).toBe(
            'Saint-Junien (87154) : RC Saint Junien (création), U.V.B.B.'
        )
    })

    it('lists the installations at the latest year of real consumption by default', () => {
        renderWithCartofob([uvbb, estimation])
        showCartofob()
        fireEvent.click(cartofobTab() as HTMLElement)

        const table = screen.getByRole('table', {
            name: /Consommations Cartofob/,
        })
        expect(within(table).getByText('U.V.B.B.')).toBeDefined()
        expect(within(table).getByText('2021')).toBeDefined()
        expect(within(table).getByText('Consommation réelle')).toBeDefined()
        expect(within(table).getByText('ADEME')).toBeDefined()
        expect(within(table).getAllByText('65 000')).toHaveLength(2)
    })

    it('warns that only the latest year shows when several types are chosen', () => {
        renderWithCartofob([uvbb, estimation])
        showCartofob()
        fireEvent.click(cartofobTab() as HTMLElement)
        expect(screen.queryByText(/Plusieurs types de donnée/)).toBeNull()

        fireEvent.click(screen.getByRole('button', { name: /Type de donnée/ }))
        check('Estimation')

        expect(screen.getByText(/Plusieurs types de donnée/)).toBeDefined()
        const table = screen.getByRole('table', {
            name: /Consommations Cartofob/,
        })
        expect(within(table).getByText('2023')).toBeDefined()
    })

    it('keeps a consumption whose région holds a provenance chosen', () => {
        renderWithCartofob([
            uvbb,
            {
                ...uvbb,
                installation: { ...uvbb.installation, id: 11, nom: 'EBB' },
                region: marne.region,
            },
        ])
        showCartofob()
        openProvenanceFilter()

        check('87')

        expect(cartofobTab()?.textContent).toBe('Consommations Cartofob (1)')
    })

    it('hatches the régions of the installation selected in its own colour, the plan selected kept in pink', () => {
        const { container } = renderWithCartofob()
        fireEvent.click(
            screen.getByRole('radio', {
                name: 'Sélectionner le plan RC Saint Junien (création)',
            })
        )
        showCartofob()
        fireEvent.click(cartofobTab() as HTMLElement)

        fireEvent.click(
            screen.getByRole('radio', {
                name: 'Sélectionner l’installation U.V.B.B.',
            })
        )

        expect(selectedHatches(container)).toHaveLength(2)
        expect(hatches(container)).toHaveLength(0)
        expect(
            [...polygons(container)].some(
                (path) => path.getAttribute('fill') === '#ce614a'
            )
        ).toBe(true)
        expect(screen.getByRole('status').textContent).toBe(
            'Provenance(s) du plan RC Saint Junien (création) : Haute-Vienne (87) : 120 t, Allemagne : 80 t. Région(s) de provenance de U.V.B.B. : Nouvelle-Aquitaine.'
        )
    })

    it('selects the installation of a pin it alone stands at, the plan selected kept', () => {
        const { container } = renderWithCartofob()
        fireEvent.click(
            screen.getByRole('radio', {
                name: 'Sélectionner le plan RC Saint Junien (création)',
            })
        )
        showCartofob()

        fireEvent.click(screen.getByRole('button', { name: /^Limoges/ }))

        expect(selectedHatches(container)).toHaveLength(2)
        expect(
            screen.getByRole<HTMLInputElement>('radio', {
                name: 'Sélectionner le plan RC Saint Junien (création)',
            }).checked
        ).toBe(true)
        expect(screen.getByRole('status').textContent).toContain(
            'Région(s) de provenance de U.V.B.B. : Nouvelle-Aquitaine.'
        )
    })

    it('drops a ressource only Cartofob has when its consumptions are hidden', () => {
        renderWithCartofob([
            {
                ...uvbb,
                ressource: {
                    code: '2B-CIB',
                    title: 'Connexes de scierie',
                    famille: '2 Coproduits 1ère transfo Bois',
                },
            },
        ])
        showCartofob()
        fireEvent.click(screen.getByRole('button', { name: /Ressource/ }))
        check('Connexes de scierie')

        showCartofob()

        expect(ressourceCells().tonnage).toContain('200')
    })

    it('goes back to the plans when the consumptions are hidden again', () => {
        renderWithCartofob()
        showCartofob()
        fireEvent.click(cartofobTab() as HTMLElement)

        showCartofob()

        expect(cartofobTab()).toBeNull()
        expect(
            screen
                .getByRole('tab', { name: /Plans d'approvisionnement/ })
                .getAttribute('aria-selected')
        ).toBe('true')
    })

    it('offers the ressources of the consumptions shown', () => {
        renderWithCartofob([
            {
                ...uvbb,
                ressource: {
                    code: '2B-CIB',
                    title: 'Connexes de scierie',
                    famille: '2 Coproduits 1ère transfo Bois',
                },
            },
        ])
        fireEvent.click(screen.getByRole('button', { name: /Ressource/ }))
        expect(
            screen.queryByRole('checkbox', { name: 'Connexes de scierie' })
        ).toBeNull()

        showCartofob()

        expect(
            screen.getByRole('checkbox', { name: 'Connexes de scierie' })
        ).toBeDefined()
    })
})
