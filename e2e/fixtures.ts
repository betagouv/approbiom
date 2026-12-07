import { test as base, type APIRequestContext } from '@playwright/test'
import { readFileSync } from 'node:fs'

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
        const workspaceId = await getFirstWorkspaceId(request, baseURL)
        const buffer = readFileSync(GRIST_DOC_APPROBIOM_TEMPLATE_URL)

        const response = await request.post(
            `${baseURL}/api/workspaces/${workspaceId}/import`,
            {
                multipart: {
                    upload: {
                        buffer,
                        name: 'template-approbiom.grist',
                        mimeType: 'application/x-sqlite3',
                    },
                },
                headers: { 'X-Requested-With': 'XMLHttpRequest' },
            }
        )

        if (!response.ok()) {
            throw new Error(
                `Approbiom Grist Document could not be uploaded (status ${response.status()}): ${await response.text()}`
            )
        }

        const jsonResponse: unknown = await response.json()
        if (!(
            isObject(jsonResponse) &&
            'id' in jsonResponse &&
            typeof jsonResponse.id === 'string'
        )) {
            throw new Error('Unexpected Grist import response.')
        }

        const { id: docId } = jsonResponse

        await use(docId)

        const deleteResponse = await request.delete(
            `${baseURL}/api/docs/${docId}`,
            { headers: { 'X-Requested-With': 'XMLHttpRequest' } }
        )
        if (!deleteResponse.ok()) {
            throw new Error(
                `Grist document ${docId} could not be deleted (status ${deleteResponse.status()}).`
            )
        }
    },
})

async function getFirstWorkspaceId(
    request: APIRequestContext,
    baseURL: string | undefined
): Promise<number> {
    const response = await request.get(`${baseURL}/api/orgs/current/workspaces`)
    if (!response.ok()) {
        throw new Error(
            `Grist workspaces could not be listed (status ${response.status()}).`
        )
    }
    const workspaces = (await response.json()) as { id: number }[]
    if (workspaces.length === 0) {
        throw new Error('No Grist workspace found.')
    }
    return workspaces[0].id
}

function isObject(value: unknown): value is object {
    return typeof value === 'object' && value !== null
}

export { expect } from '@playwright/test'
