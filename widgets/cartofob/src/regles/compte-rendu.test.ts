import { describe, expect, it } from 'vitest'
import { compteRendu } from './compte-rendu'
import type { ImportPrepare } from './preparer-import'
import type { InstallationACreer } from './types'

const resultat = (champs: Partial<ImportPrepare>): ImportPrepare => ({
    activitesLues: 2583,
    installations: Array.from(
        { length: 2568 },
        () => ({}) as InstallationACreer
    ),
    ecartees: 15,
    sansCommune: 24,
    doublons: { activites: 95, installations: 102 },
    consommations: {
        aCreer: [],
        reelles: 0,
        sansInstallation: 0,
        sansRegion: 0,
    },
    erreurs: [],
    ...champs,
})

describe('compteRendu', () => {
    it('gives the date, at Paris time, and the counts', () => {
        expect(
            compteRendu({
                version: 'v1',
                faitLe: new Date('2026-12-21T14:42:00Z'),
                dateDonnees: '2026-03-27',
                resultat: resultat({}),
            })
        ).toBe(
            [
                'Compte-rendu import Cartofob v1',
                'Import fait le 21/12/2026 à 15:42 · Export Cartofob du 27/03/2026',
                '',
                '- 2\u202f568 installations créées sur 2\u202f583 activités lues.',
                '- 15 activités non importées : ni NOM_SITE ni NOM_ACTIVITE.',
                '- ⚠ 24 installations créées sans commune : code INSEE introuvable.',
                '- 95 activités ressemblent à 102 installations déjà présentes : voir la colonne « Cartofob Doublon ».',
            ].join('\n')
        )
    })

    it('raises no alert when every installation has its commune', () => {
        expect(
            compteRendu({
                version: 'v1',
                faitLe: new Date('2026-12-21T14:42:00Z'),
                dateDonnees: '2026-03-27',
                resultat: resultat({ sansCommune: 0 }),
            })
        ).toContain('\n- 0 installations créées sans commune')
    })
})
