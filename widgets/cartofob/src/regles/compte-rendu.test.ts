import { describe, expect, it } from 'vitest'
import { compteRendu } from './compte-rendu'
import type { ImportPrepare } from './preparer-import'
import type { ConsommationACreer, InstallationACreer } from './types'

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
        aCreer: Array.from({ length: 7145 }, () => ({}) as ConsommationACreer),
        reelles: 1863,
        sansInstallation: 45,
        sansRegion: 1729,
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
                '- 7\u202f145 consommations créées dans Consommation_Cartofob, dont 1\u202f863 de type 10 (CONSOMMATION REELLE).',
                '- 45 consommations sans installation : activité non importée.',
                '- 1\u202f729 consommations sans région de provenance : code 99 (FRANCE), 100 (HORS FRANCE) ou inconnu de INSEE_Region.',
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
