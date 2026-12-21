import { describe, expect, it } from 'vitest'
import { getPlanLabel } from './plan-label'

describe('getPlanLabel', () => {
    it('names the installation, then the type of plan', () => {
        expect(
            getPlanLabel({
                installationNom: 'Chaufferie du Plateau',
                typeDePlan: 'création',
            })
        ).toBe('Chaufferie du Plateau (création)')
    })

    it('leaves out a type Grist does not give', () => {
        expect(
            getPlanLabel({
                installationNom: 'Ferme des Aulnes',
                typeDePlan: '',
            })
        ).toBe('Ferme des Aulnes')
    })

    it('stands in for an installation with no name', () => {
        expect(getPlanLabel({ installationNom: '', typeDePlan: '' })).toBe(
            'Installation sans nom'
        )
    })
})
