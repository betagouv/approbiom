import { describe, expect, it } from 'vitest'
import {
    readJourneys,
    renderJourneys,
    replaceJourneySection,
    SECTION_END,
    SECTION_START,
} from './journeys.ts'

const read = (source: string) => readJourneys(source, 'widget.e2e.ts')

describe('readJourneys', () => {
    it('reads describes, tests and their steps in order', () => {
        const journeys = read(`
            test.describe('Widget', () => {
                test.beforeEach(async () => {
                    await test.step('Ignored setup step', async () => {})
                })

                test('Le premier parcours', async () => {
                    await test.step('1. Choisir le plan', async () => {})
                    await test.step('2. Extraire', async () => {})
                    await test.step('Résultat attendu : les lignes sont extraites', async () => {})
                })
            })
        `)

        expect(journeys).toEqual([
            {
                kind: 'describe',
                title: 'Widget',
                prerequisites: [],
                children: [
                    {
                        kind: 'test',
                        title: 'Le premier parcours',
                        prerequisites: [],
                        actions: ['Choisir le plan', 'Extraire'],
                        expectedResults: ['les lignes sont extraites'],
                    },
                ],
            },
        ])
    })

    it('resolves templates and top-level string constants in titles', () => {
        const journeys = read(`
            const PLAN = 'Hôpital'
            const LABEL = \`plan \${PLAN}\`
            test(\`Choisir le \${LABEL}\`, async () => {
                await test.step('1. Chercher ' + PLAN, async () => {})
            })
        `)

        expect(journeys).toEqual([
            expect.objectContaining({
                title: 'Choisir le plan Hôpital',
                actions: ['Chercher Hôpital'],
            }),
        ])
    })

    it('reads nested describes and test modifiers', () => {
        const journeys = read(`
            test.describe.serial('A', () => {
                test.describe('B', () => {
                    test.skip('Skipped', async () => {})
                })
                test.only('Focused', async () => {})
            })
        `)

        expect(journeys).toEqual([
            {
                kind: 'describe',
                title: 'A',
                prerequisites: [],
                children: [
                    {
                        kind: 'describe',
                        title: 'B',
                        prerequisites: [],
                        children: [
                            expect.objectContaining({ title: 'Skipped' }),
                        ],
                    },
                    expect.objectContaining({ title: 'Focused' }),
                ],
            },
        ])
    })

    it('ignores conditional skips inside a test', () => {
        const journeys = read(`
            test('Parcours', async ({ browserName }) => {
                test.skip(browserName === 'webkit', 'Not supported')
            })
        `)

        expect(journeys).toEqual([
            expect.objectContaining({ title: 'Parcours', actions: [] }),
        ])
    })

    it('reads the prerequisites from the annotations of describes and tests', () => {
        const journeys = read(`
            const PAGE = 'Créer automatiquement'
            test.describe(
                'Widget',
                { annotation: { type: 'Prérequis', description: \`Aller sur la page \${PAGE}\` } },
                () => {
                    test(
                        'Parcours',
                        {
                            tag: '@import',
                            annotation: [
                                { type: 'issue', description: 'https://example.test/1' },
                                { type: 'Prérequis', description: 'Un plan existe' },
                            ],
                        },
                        async () => {}
                    )
                }
            )
        `)

        expect(journeys).toEqual([
            expect.objectContaining({
                prerequisites: ['Aller sur la page Créer automatiquement'],
                children: [
                    expect.objectContaining({
                        prerequisites: ['Un plan existe'],
                    }),
                ],
            }),
        ])
    })

    it('says where a title cannot be read', () => {
        expect(() =>
            read(`
                test(makeTitle(), async () => {})
            `)
        ).toThrow('widget.e2e.ts:2: the text must be a string')
    })
})

describe('renderJourneys', () => {
    it('renders groups as headings and steps as lists', () => {
        const markdown = renderJourneys([
            {
                kind: 'describe',
                title: 'Widget',
                prerequisites: ['aller sur la page'],
                children: [
                    {
                        kind: 'test',
                        title: 'Parcours',
                        prerequisites: ['un plan existe'],
                        actions: ['Choisir le plan', 'Extraire'],
                        expectedResults: ['les lignes sont extraites'],
                    },
                    {
                        kind: 'test',
                        title: 'Sans étape',
                        prerequisites: [],
                        actions: [],
                        expectedResults: [],
                    },
                ],
            },
        ])

        expect(markdown).toBe(
            [
                '#### Widget',
                '**Prérequis**',
                '- aller sur la page',
                '##### Parcours',
                '**Prérequis**',
                '- un plan existe',
                '**Actions**',
                '1. Choisir le plan\n2. Extraire',
                '**Résultat attendu**',
                '- les lignes sont extraites',
                '##### Sans étape',
            ].join('\n\n')
        )
    })
})

describe('replaceJourneySection', () => {
    it('appends a section to a README without markers', () => {
        const readme = replaceJourneySection('# Widget\n\nIntro.\n', 'JOURNEYS')

        expect(readme).toMatch(
            new RegExp(
                `^# Widget\\n\\nIntro\\.\\n\\n### Tests E2E\\n\\n${SECTION_START}\\n.*\\n\\nJOURNEYS\\n\\n${SECTION_END}\\n$`
            )
        )
    })

    it('only replaces what is between the markers', () => {
        const readme = `Before\n${SECTION_START}\nold\n${SECTION_END}\nAfter\n`

        const updated = replaceJourneySection(readme, 'NEW')

        expect(updated.startsWith(`Before\n${SECTION_START}\n`)).toBe(true)
        expect(updated.endsWith(`\nNEW\n\n${SECTION_END}\nAfter\n`)).toBe(true)
        expect(updated).not.toContain('old')
    })

    it('gives the same README when run twice', () => {
        const once = replaceJourneySection('# Widget\n', 'JOURNEYS')

        expect(replaceJourneySection(once, 'JOURNEYS')).toBe(once)
    })

    it('refuses a README with a missing marker', () => {
        expect(() =>
            replaceJourneySection(`${SECTION_END}\n`, 'JOURNEYS')
        ).toThrow('must contain')
    })
})
