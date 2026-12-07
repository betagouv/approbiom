import { test as base } from '@playwright/test'
import { deleteDocument, importDocument } from './grist-api.ts'

const GRIST_DOC_APPROBIOM_TEMPLATE_URL = './e2e/template-approbiom.grist'

const WIDGET_FOLDERS = {
    importDocument: 'approvisionnements-import-document',
} as const

const GRIST_PAGES = {
    creerAutomatiquement: 118,
} as const

type WidgetName = keyof typeof WIDGET_FOLDERS

type E2EFixtures = {
    gristDoc: string
    widgetURLs: Record<WidgetName, string>
    gristPages: typeof GRIST_PAGES
}

export const test = base.extend<E2EFixtures>({
    widgetURLs: async ({}, use) => {
        const widgetsDevUrl = process.env.WIDGETS_DEV_URL
        if (!widgetsDevUrl) {
            throw new Error('WIDGETS_DEV_URL is not set in .env.e2e.')
        }
        const entries = Object.entries(WIDGET_FOLDERS).map(([name, folder]) => [
            name,
            new URL(`${folder}/`, `${widgetsDevUrl}/`).href,
        ])
        await use(Object.fromEntries(entries) as Record<WidgetName, string>)
    },

    gristPages: async ({}, use) => {
        await use(GRIST_PAGES)
    },

    gristDoc: async ({ baseURL, request }, use) => {
        if (!baseURL) {
            throw new Error('baseURL is not set in playwright.config.ts.')
        }
        const api = { request, baseURL }
        const docId = await importDocument(
            api,
            GRIST_DOC_APPROBIOM_TEMPLATE_URL
        )

        await use(docId)

        await deleteDocument(api, docId)
    },
})

export { expect } from '@playwright/test'
