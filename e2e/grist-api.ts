import type { APIRequestContext, APIResponse } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'

// Grist rejects state-changing requests that lack this header.
const HEADERS = { 'X-Requested-With': 'XMLHttpRequest' }

export type GristApi = { request: APIRequestContext; baseURL: string }

export type CellValue = string | number | boolean | null | CellValue[]
export type RecordFields = Record<string, CellValue>

export type UploadedFile = { name: string; mimeType: string; buffer: Buffer }

async function ensureOk(response: APIResponse, action: string): Promise<void> {
    if (!response.ok()) {
        throw new Error(
            `${action} failed (status ${response.status()}): ${await response.text()}`
        )
    }
}

function isObject(value: unknown): value is object {
    return typeof value === 'object' && value !== null
}

async function getFirstWorkspaceId({
    request,
    baseURL,
}: GristApi): Promise<number> {
    const response = await request.get(`${baseURL}/api/orgs/current/workspaces`)
    await ensureOk(response, 'Listing Grist workspaces')

    const workspaces = (await response.json()) as { id: number }[]
    if (workspaces.length === 0) {
        throw new Error('No Grist workspace found.')
    }
    return workspaces[0].id
}

export async function importDocument(
    api: GristApi,
    filePath: string
): Promise<string> {
    const workspaceId = await getFirstWorkspaceId(api)
    const response = await api.request.post(
        `${api.baseURL}/api/workspaces/${workspaceId}/import`,
        {
            multipart: {
                upload: {
                    buffer: readFileSync(filePath),
                    name: basename(filePath),
                    mimeType: 'application/x-sqlite3',
                },
            },
            headers: HEADERS,
        }
    )
    await ensureOk(response, `Importing ${filePath}`)

    const jsonResponse: unknown = await response.json()
    if (!(
        isObject(jsonResponse) &&
        'id' in jsonResponse &&
        typeof jsonResponse.id === 'string'
    )) {
        throw new Error('Unexpected Grist import response.')
    }
    return jsonResponse.id
}

export async function deleteDocument(
    { request, baseURL }: GristApi,
    docId: string
): Promise<void> {
    const response = await request.delete(`${baseURL}/api/docs/${docId}`, {
        headers: HEADERS,
    })
    await ensureOk(response, `Deleting Grist document ${docId}`)
}

export async function downloadDocument(
    { request, baseURL }: GristApi,
    docId: string
): Promise<Buffer> {
    const response = await request.get(`${baseURL}/api/docs/${docId}/download`)
    await ensureOk(response, `Downloading Grist document ${docId}`)
    return response.body()
}

export async function fetchRecords(
    { request, baseURL }: GristApi,
    docId: string,
    table: string,
    filter: Record<string, CellValue[]> = {}
): Promise<{ id: number; fields: RecordFields }[]> {
    const response = await request.get(
        `${baseURL}/api/docs/${docId}/tables/${table}/records`,
        { params: { filter: JSON.stringify(filter) } }
    )
    await ensureOk(response, `Reading table ${table}`)

    const { records } = (await response.json()) as {
        records: { id: number; fields: RecordFields }[]
    }
    return records
}

export async function addRecords(
    { request, baseURL }: GristApi,
    docId: string,
    table: string,
    records: RecordFields[]
): Promise<number[]> {
    const response = await request.post(
        `${baseURL}/api/docs/${docId}/tables/${table}/records`,
        {
            data: { records: records.map((fields) => ({ fields })) },
            headers: HEADERS,
        }
    )
    await ensureOk(response, `Adding records to ${table}`)

    const { records: added } = (await response.json()) as {
        records: { id: number }[]
    }
    return added.map(({ id }) => id)
}

export async function uploadAttachment(
    { request, baseURL }: GristApi,
    docId: string,
    file: UploadedFile
): Promise<number> {
    const response = await request.post(
        `${baseURL}/api/docs/${docId}/attachments`,
        { multipart: { upload: file }, headers: HEADERS }
    )
    await ensureOk(response, `Uploading attachment ${file.name}`)

    const [attachmentId] = (await response.json()) as number[]
    return attachmentId
}

/** Those of the plans of this installation alone: the seed holds others. */
export async function fetchApprovisionnementsOf(
    api: GristApi,
    docId: string,
    installation: string
): Promise<{ id: number; fields: RecordFields }[]> {
    const [found] = await fetchRecords(api, docId, 'Installation', {
        Nom: [installation],
    })
    if (!found) throw new Error(`No installation named ${installation}.`)

    const plans = await fetchRecords(api, docId, 'Plan_d_approvisionnement', {
        Installation: [found.id],
    })
    return fetchRecords(api, docId, 'Approvisionnement', {
        Plan_d_approvisionnement: plans.map(({ id }) => id),
    })
}
