import { describe, expect, it } from 'vitest'
import { formatSourceInstallation } from './source-installation'

describe('formatSourceInstallation', () => {
    it('writes the name and the date first, then the source keys', () => {
        expect(
            formatSourceInstallation({
                nom: 'Cartofob',
                date: '2026-03-27',
                identifiants: { num_site: 12, num_activite: 34 },
            })
        ).toBe(
            '{"nom":"Cartofob","date":"2026-03-27","num_site":12,"num_activite":34}'
        )
    })
})
