import { describe, expect, it } from 'vitest'
import {
    creerChercheurDeDoublons,
    formatDoublons,
    motsDistinctifs,
} from './doublons'
import type { InstallationExistante } from './types'

const USSEL = { id: 10, com: '19275', libelle: 'Ussel' }

function installation(
    champs: Partial<InstallationExistante>
): InstallationExistante {
    return {
        id: 1,
        nom: '',
        exploitant: '',
        proprietaire: '',
        commune: USSEL,
        ...champs,
    }
}

const activite = {
    codeInsee: '19275',
    ville: 'Ussel',
    nomSite: 'Panneaux de Corrèze',
    nomActivite: 'Chaudière 4',
    maitreOuvrage: '',
}

describe('motsDistinctifs', () => {
    it('drops accents, case, short words, generic and frequent words', () => {
        expect(
            motsDistinctifs(
                ['Chaufferie bois de l’EHPAD Les Œillets - Pôle 2'],
                []
            )
        ).toEqual(new Set(['oeillets']))
    })

    it('drops the words it is told to', () => {
        expect(
            motsDistinctifs(['Polyrey Ussel'], [new Set(['ussel'])])
        ).toEqual(new Set(['polyrey']))
    })
})

describe('creerChercheurDeDoublons', () => {
    it('flags an installation of the same commune sharing a distinctive word', () => {
        const panneaux = installation({ id: 148, nom: 'Panneaux de Corrèze' })

        expect(creerChercheurDeDoublons([panneaux], [])(activite)).toEqual([
            panneaux,
        ])
    })

    it('reads the exploitant and the propriétaire too', () => {
        const exploitee = installation({
            nom: 'Chaufferie',
            exploitant: 'Corrèze Bois',
        })

        expect(creerChercheurDeDoublons([exploitee], [])(activite)).toEqual([
            exploitee,
        ])
    })

    it('ignores an installation of another commune or without one', () => {
        const ailleurs = installation({
            nom: 'Panneaux de Corrèze',
            commune: { id: 11, com: '19031', libelle: 'Brive-la-Gaillarde' },
        })
        const sansCommune = installation({
            nom: 'Panneaux de Corrèze',
            commune: null,
        })

        expect(
            creerChercheurDeDoublons([ailleurs, sansCommune], [])(activite)
        ).toEqual([])
    })

    it('does not count the commune, département or région names as distinctive', () => {
        const homonyme = installation({ nom: 'Chaufferie de Corrèze à Ussel' })

        expect(
            creerChercheurDeDoublons([homonyme], ['Corrèze'])(activite)
        ).toEqual([])
        expect(
            creerChercheurDeDoublons(
                [installation({ nom: 'RCU Ussel' })],
                []
            )({
                ...activite,
                nomSite: 'Ussel',
            })
        ).toEqual([])
    })
})

describe('formatDoublons', () => {
    it('lists « id – nom », by id', () => {
        expect(
            formatDoublons([
                installation({
                    id: 148,
                    nom: 'Panneaux de Corrèze Chaudière 4',
                }),
                installation({ id: 73, nom: 'Chaudière Polyrey' }),
            ])
        ).toBe('73 – Chaudière Polyrey ; 148 – Panneaux de Corrèze Chaudière 4')
    })
})
