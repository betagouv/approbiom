import { request } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import {
    addRecords,
    deleteDocument,
    downloadDocument,
    fetchRecords,
    importDocument,
    uploadAttachment,
    type GristApi,
} from '../grist-api.ts'
import { attachmentFile } from './attachment-files.ts'
import { ENTREPRISES, PLANS } from './data.ts'

const TEMPLATE_PATH = 'e2e/template-approbiom.grist'

process.loadEnvFile('.env.e2e')

// Grist Date cells hold seconds since the epoch.
const firstDayOfYear = (year: number) => Date.UTC(year, 0, 1) / 1000

async function findCommuneId(
    api: GristApi,
    docId: string,
    insee: string
): Promise<number> {
    const [commune] = await fetchRecords(api, docId, 'INSEE_Commune', {
        COM: [insee],
        TYPECOM: ['COM'],
    })
    if (!commune) {
        throw new Error(`Commune ${insee} not found in INSEE_Commune.`)
    }
    return commune.id
}

async function ensureEmpty(api: GristApi, docId: string): Promise<void> {
    const plans = await fetchRecords(api, docId, 'Plan_d_approvisionnement')
    if (plans.length > 0) {
        throw new Error(
            `${TEMPLATE_PATH} already has plans: seed a freshly exported template.`
        )
    }
}

async function seed(api: GristApi, docId: string): Promise<void> {
    await addRecords(
        api,
        docId,
        'Entreprise',
        ENTREPRISES.map(({ siret, denomination }) => ({
            Siret: siret,
            Denomination: denomination,
        }))
    )

    for (const plan of PLANS) {
        const [installationId] = await addRecords(api, docId, 'Installation', [
            {
                Nom: plan.installation,
                Commune: await findCommuneId(api, docId, plan.communeInsee),
            },
        ])
        const [planId] = await addRecords(
            api,
            docId,
            'Plan_d_approvisionnement',
            [
                {
                    Installation: installationId,
                    Type_de_plan: plan.typeDePlan,
                    Statut: plan.statut,
                },
            ]
        )

        if (plan.appelAProjet) {
            const [progAideId] = await addRecords(api, docId, 'Prog_aides', [
                {
                    Nom_raccourci: plan.appelAProjet.nomRaccourci,
                    Annee: firstDayOfYear(plan.appelAProjet.annee),
                },
            ])
            await addRecords(api, docId, 'Demande_subvention', [
                {
                    Programme_d_aide: progAideId,
                    Plan_d_approvisionnement: planId,
                },
            ])
        }

        for (const attachment of plan.attachments) {
            const attachmentId = await uploadAttachment(
                api,
                docId,
                attachmentFile(attachment)
            )
            await addRecords(api, docId, 'Piece_jointe', [
                {
                    Plan_d_approvisionnement: planId,
                    type: attachment.type,
                    piece_jointe: ['L', attachmentId],
                },
            ])
        }
    }
}

/**
 * Add seeds in the Approbiom template document
 */
async function main(): Promise<void> {
    const gristUrl = process.env.GRIST_DEV_URL
    if (!gristUrl) {
        throw new Error('GRIST_DEV_URL is not set in .env.e2e.')
    }

    const context = await request.newContext()
    // Without a login system, /login signs in as GRIST_DEFAULT_EMAIL.
    await context.get(`${gristUrl}/login`)

    const api = { request: context, baseURL: `${gristUrl}/o/docs` }
    const docId = await importDocument(api, TEMPLATE_PATH)
    try {
        await ensureEmpty(api, docId)
        await seed(api, docId)
        writeFileSync(TEMPLATE_PATH, await downloadDocument(api, docId))
        console.log(`${TEMPLATE_PATH} seeded.`)
    } finally {
        await deleteDocument(api, docId)
        await context.dispose()
    }
}

await main()
