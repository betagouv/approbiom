import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
    readJourneys,
    renderJourneys,
    replaceJourneySection,
} from './journeys.ts'

const WIDGETS_DIR = 'widgets'

function e2eFiles(widgetDir: string): string[] {
    const e2eDir = join(widgetDir, 'e2e')
    if (!existsSync(e2eDir)) return []
    return readdirSync(e2eDir)
        .filter((file) => file.endsWith('.e2e.ts'))
        .sort()
        .map((file) => join(e2eDir, file))
}

for (const widget of readdirSync(WIDGETS_DIR).sort()) {
    const widgetDir = join(WIDGETS_DIR, widget)
    const files = e2eFiles(widgetDir)
    if (files.length === 0) continue

    const journeys = files.flatMap((file) =>
        readJourneys(readFileSync(file, 'utf8'), file)
    )
    const readmePath = join(widgetDir, 'README.md')
    const readme = existsSync(readmePath)
        ? readFileSync(readmePath, 'utf8')
        : `# ${widget}\n`
    const updated = replaceJourneySection(readme, renderJourneys(journeys))

    if (updated === readme) {
        console.log(`${readmePath} is up to date.`)
    } else {
        writeFileSync(readmePath, updated)
        console.log(`${readmePath} updated.`)
    }
}
