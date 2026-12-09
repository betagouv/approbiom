import { test as base, type FrameLocator } from '@playwright/test'
import { deleteDocument, importDocument } from './grist-api.ts'

const GRIST_DOC_APPROBIOM_TEMPLATE_URL = './e2e/template-approbiom.grist'

const WIDGET_FOLDERS = {
    accueil: 'accueil',
    concurrence: 'concurrence',
    importDocument: 'approvisionnements-import-document',
    rechercherEntreprise: 'rechercher-entreprise',
    ressource: 'ressource',
    saisieManuelle: 'approvisionnements-saisie-manuelle',
    suiviUtilisateur: 'suivi-utilisateur',
} as const

const GRIST_PAGES = {
    accueil: 89,
    ressources: 104,
    concurrence: 109,
    planDApprovisionnement: 102,
    creerAutomatiquement: 118,
    creerManuellement: 113,
    verifications: 108,
    correctionsApprovisionnements: 119,
    suiviUtilisateur: 121,
} as const

type WidgetName = keyof typeof WIDGET_FOLDERS

type E2EFixtures = {
    gristDoc: string
    widgets: Record<WidgetName, FrameLocator>
    gristPages: typeof GRIST_PAGES
}

export const test = base.extend<E2EFixtures>({
    widgets: async ({ page }, use) => {
        const widgetsDevUrl = process.env.WIDGETS_DEV_URL
        if (!widgetsDevUrl) {
            throw new Error('WIDGETS_DEV_URL is not set in .env.e2e.')
        }
        const entries = Object.entries(WIDGET_FOLDERS).map(([name, folder]) => {
            const widgetURL = new URL(`${folder}/`, `${widgetsDevUrl}/`).href
            return [name, page.frameLocator(`iframe[src^="${widgetURL}"]`)]
        })
        await use(
            Object.fromEntries(entries) as Record<WidgetName, FrameLocator>
        )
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
