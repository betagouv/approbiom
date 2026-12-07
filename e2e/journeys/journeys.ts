import ts from 'typescript'

export type JourneyTest = {
    kind: 'test'
    title: string
    prerequisites: string[]
    actions: string[]
    expectedResults: string[]
}

export type JourneyGroup = {
    kind: 'describe'
    title: string
    prerequisites: string[]
    children: JourneyNode[]
}

export type JourneyNode = JourneyTest | JourneyGroup

export const SECTION_START = '<!-- e2e-journeys:start -->'
export const SECTION_END = '<!-- e2e-journeys:end -->'
const SECTION_TITLE = '### Tests E2E'

const PREREQUISITE_ANNOTATION = 'Prérequis'
const EXPECTED_RESULT = /^Résultat attendu\s*:\s*/i
const ACTION_NUMBER = /^\d+\.\s+/

const TEST_MODIFIERS = new Set(['only', 'skip', 'fixme', 'fail'])
const DESCRIBE_MODIFIERS = new Set([
    'only',
    'skip',
    'fixme',
    'serial',
    'parallel',
])

// `test.describe.serial(...)` gives ['test', 'describe', 'serial'].
function calleePath(expression: ts.Expression): string[] | null {
    if (ts.isIdentifier(expression)) return [expression.text]
    if (ts.isPropertyAccessExpression(expression)) {
        const path = calleePath(expression.expression)
        return path && [...path, expression.name.text]
    }
    return null
}

function isDescribe(path: string[]): boolean {
    return (
        path[0] === 'test' &&
        path[1] === 'describe' &&
        path.slice(2).every((part) => DESCRIBE_MODIFIERS.has(part))
    )
}

function isTest(path: string[]): boolean {
    return (
        path[0] === 'test' &&
        path.slice(1).every((part) => TEST_MODIFIERS.has(part))
    )
}

function isStep(path: string[]): boolean {
    return path.length === 2 && path[0] === 'test' && path[1] === 'step'
}

function stringConstants(
    sourceFile: ts.SourceFile
): Map<string, ts.Expression> {
    const constants = new Map<string, ts.Expression>()
    for (const statement of sourceFile.statements) {
        if (
            !ts.isVariableStatement(statement) ||
            !(statement.declarationList.flags & ts.NodeFlags.Const)
        ) {
            continue
        }
        for (const declaration of statement.declarationList.declarations) {
            if (ts.isIdentifier(declaration.name) && declaration.initializer) {
                constants.set(declaration.name.text, declaration.initializer)
            }
        }
    }
    return constants
}

class TitleReader {
    private readonly sourceFile: ts.SourceFile
    private readonly constants: Map<string, ts.Expression>

    constructor(sourceFile: ts.SourceFile) {
        this.sourceFile = sourceFile
        this.constants = stringConstants(sourceFile)
    }

    read(expression: ts.Expression | undefined, node: ts.Node): string {
        const text = expression && this.evaluate(expression, new Set())
        if (text === null || text === undefined) {
            throw this.error(
                node,
                'the text must be a string, a template or a top-level string constant.'
            )
        }
        return text
    }

    error(node: ts.Node, message: string): Error {
        const { line } = this.sourceFile.getLineAndCharacterOfPosition(
            node.getStart(this.sourceFile)
        )
        return new Error(`${this.sourceFile.fileName}:${line + 1}: ${message}`)
    }

    private evaluate(
        expression: ts.Expression,
        visiting: Set<string>
    ): string | null {
        if (
            ts.isStringLiteral(expression) ||
            ts.isNoSubstitutionTemplateLiteral(expression)
        ) {
            return expression.text
        }
        if (
            ts.isParenthesizedExpression(expression) ||
            ts.isAsExpression(expression)
        ) {
            return this.evaluate(expression.expression, visiting)
        }
        if (ts.isTemplateExpression(expression)) {
            let text = expression.head.text
            for (const span of expression.templateSpans) {
                const value = this.evaluate(span.expression, visiting)
                if (value === null) return null
                text += value + span.literal.text
            }
            return text
        }
        if (
            ts.isBinaryExpression(expression) &&
            expression.operatorToken.kind === ts.SyntaxKind.PlusToken
        ) {
            const left = this.evaluate(expression.left, visiting)
            const right = this.evaluate(expression.right, visiting)
            return left === null || right === null ? null : left + right
        }
        if (ts.isIdentifier(expression)) {
            const initializer = this.constants.get(expression.text)
            if (!initializer || visiting.has(expression.text)) return null
            return this.evaluate(
                initializer,
                new Set([...visiting, expression.text])
            )
        }
        return null
    }
}

function lastFunction(call: ts.CallExpression): ts.Node | undefined {
    return [...call.arguments]
        .reverse()
        .find(
            (argument) =>
                ts.isArrowFunction(argument) ||
                ts.isFunctionExpression(argument)
        )
}

function propertyValue(
    object: ts.ObjectLiteralExpression,
    name: string
): ts.Expression | undefined {
    for (const property of object.properties) {
        if (
            ts.isPropertyAssignment(property) &&
            (ts.isIdentifier(property.name) ||
                ts.isStringLiteral(property.name)) &&
            property.name.text === name
        ) {
            return property.initializer
        }
    }
    return undefined
}

// Reads `{ annotation: { type: 'Prérequis', description } }`, the details
// argument of `test(title, details, body)` and `test.describe(title, details, body)`.
function readPrerequisites(
    call: ts.CallExpression,
    titles: TitleReader
): string[] {
    const details = call.arguments[1]
    if (!details || !ts.isObjectLiteralExpression(details)) return []

    const annotation = propertyValue(details, 'annotation')
    if (!annotation) return []
    const annotations = ts.isArrayLiteralExpression(annotation)
        ? [...annotation.elements]
        : [annotation]

    return annotations.flatMap((element) => {
        if (!ts.isObjectLiteralExpression(element)) {
            throw titles.error(element, 'the annotation must be an object.')
        }
        const type = titles.read(propertyValue(element, 'type'), element)
        return type === PREREQUISITE_ANNOTATION
            ? [titles.read(propertyValue(element, 'description'), element)]
            : []
    })
}

function readSteps(
    body: ts.Node | undefined,
    titles: TitleReader
): Pick<JourneyTest, 'actions' | 'expectedResults'> {
    const steps: Pick<JourneyTest, 'actions' | 'expectedResults'> = {
        actions: [],
        expectedResults: [],
    }

    function visit(node: ts.Node) {
        if (ts.isCallExpression(node)) {
            const path = calleePath(node.expression)
            if (path && isStep(path)) {
                const title = titles.read(node.arguments[0], node)
                if (EXPECTED_RESULT.test(title)) {
                    steps.expectedResults.push(
                        title.replace(EXPECTED_RESULT, '')
                    )
                } else {
                    steps.actions.push(title.replace(ACTION_NUMBER, ''))
                }
            }
        }
        ts.forEachChild(node, visit)
    }

    if (body) visit(body)
    return steps
}

/**
 * Reads the describe / test / test.step tree of a Playwright test file.
 * Only the steps written inside a test are found, not those in helpers it calls.
 */
export function readJourneys(source: string, fileName: string): JourneyNode[] {
    const sourceFile = ts.createSourceFile(
        fileName,
        source,
        ts.ScriptTarget.Latest,
        true,
        ts.ScriptKind.TS
    )
    const titles = new TitleReader(sourceFile)

    function visit(node: ts.Node, into: JourneyNode[]) {
        if (ts.isCallExpression(node)) {
            const path = calleePath(node.expression)
            const firstArgument = node.arguments[0]
            const hasTitle =
                firstArgument !== undefined &&
                !ts.isArrowFunction(firstArgument) &&
                !ts.isFunctionExpression(firstArgument)

            if (path && hasTitle && isDescribe(path)) {
                const group: JourneyGroup = {
                    kind: 'describe',
                    title: titles.read(firstArgument, node),
                    prerequisites: readPrerequisites(node, titles),
                    children: [],
                }
                into.push(group)
                const body = lastFunction(node)
                if (body) visit(body, group.children)
                return
            }
            // `test.skip(condition)` inside a test has no function: not a test.
            if (path && hasTitle && isTest(path) && lastFunction(node)) {
                into.push({
                    kind: 'test',
                    title: titles.read(firstArgument, node),
                    prerequisites: readPrerequisites(node, titles),
                    ...readSteps(lastFunction(node), titles),
                })
                return
            }
        }
        ts.forEachChild(node, (child) => visit(child, into))
    }

    const journeys: JourneyNode[] = []
    visit(sourceFile, journeys)
    return journeys
}

function renderList(items: string[], ordered: boolean): string[] {
    return items.map((item, index) =>
        ordered ? `${index + 1}. ${item}` : `- ${item}`
    )
}

function renderSections(
    sections: [label: string, items: string[], ordered: boolean][]
): string[] {
    return sections.flatMap(([label, items, ordered]) =>
        items.length > 0
            ? [`**${label}**`, renderList(items, ordered).join('\n')]
            : []
    )
}

function renderTest(test: JourneyTest, level: number): string[] {
    return [
        `${'#'.repeat(level)} ${test.title}`,
        ...renderSections([
            ['Prérequis', test.prerequisites, false],
            ['Actions', test.actions, true],
            ['Résultat attendu', test.expectedResults, false],
        ]),
    ]
}

function renderNodes(nodes: JourneyNode[], level: number): string[] {
    const headingLevel = Math.min(level, 6)
    return nodes.flatMap((node) =>
        node.kind === 'test'
            ? renderTest(node, headingLevel)
            : [
                  `${'#'.repeat(headingLevel)} ${node.title}`,
                  ...renderSections([['Prérequis', node.prerequisites, false]]),
                  ...renderNodes(node.children, level + 1),
              ]
    )
}

export function renderJourneys(nodes: JourneyNode[], level = 4): string {
    return renderNodes(nodes, level).join('\n\n')
}

/**
 * Puts the journeys between the section markers of a README, or appends a
 * "Tests E2E" section when the README has no markers yet.
 */
export function replaceJourneySection(
    readme: string,
    journeys: string
): string {
    const block = [
        SECTION_START,
        '<!-- Generated from the *.e2e.ts files by `pnpm run test:e2e:docs`: do not edit by hand. -->',
        '',
        journeys,
        '',
        SECTION_END,
    ].join('\n')

    const start = readme.indexOf(SECTION_START)
    const end = readme.indexOf(SECTION_END)
    if (start === -1 && end === -1) {
        return `${readme.trimEnd()}\n\n${SECTION_TITLE}\n\n${block}\n`
    }
    if (start === -1 || end === -1 || end < start) {
        throw new Error(
            `The README must contain ${SECTION_START} followed by ${SECTION_END}.`
        )
    }
    return (
        readme.slice(0, start) + block + readme.slice(end + SECTION_END.length)
    )
}
