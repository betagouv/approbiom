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

async function findId(
    api: GristApi,
    docId: string,
    table: string,
    column: string,
    value: string
): Promise<number> {
    const [record] = await fetchRecords(api, docId, table, {
        [column]: [value],
    })
    if (!record) {
        throw new Error(`${value} not found in ${table}.${column}.`)
    }
    return record.id
}

/** Adds only what the template lacks, so a seeded template takes new seeds. */
async function seed(api: GristApi, docId: string): Promise<void> {
    const sirets = new Set(
        (await fetchRecords(api, docId, 'Entreprise')).map(
            ({ fields }) => fields.Siret
        )
    )
    const entreprises = ENTREPRISES.filter(({ siret }) => !sirets.has(siret))
    if (entreprises.length > 0) {
        await addRecords(
            api,
            docId,
            'Entreprise',
            entreprises.map(({ siret, denomination }) => ({
                Siret: siret,
                Denomination: denomination,
            }))
        )
    }

    // Those already there are seeded with all their plans.
    const seeded = new Set(
        (await fetchRecords(api, docId, 'Installation')).map(
            ({ fields }) => fields.Nom
        )
    )
    const skipped = new Set(
        PLANS.map(({ installation }) => installation).filter((installation) =>
            seeded.has(installation)
        )
    )
    if (skipped.size > 0) {
        console.warn(
            `Already seeded, plans left as they are: ${[...skipped].join(', ')}`
        )
    }
    const installationIds = new Map<string, number>()

    for (const plan of PLANS.filter(
        ({ installation }) => !seeded.has(installation)
    )) {
        const installationId =
            installationIds.get(plan.installation) ??
            (
                await addRecords(api, docId, 'Installation', [
                    {
                        Nom: plan.installation,
                        Commune: await findCommuneId(
                            api,
                            docId,
                            plan.communeInsee
                        ),
                    },
                ])
            )[0]
        installationIds.set(plan.installation, installationId)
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

        for (const approvisionnement of plan.approvisionnements ?? []) {
            await addRecords(api, docId, 'Approvisionnement', [
                {
                    Plan_d_approvisionnement: planId,
                    Ressource: await findId(
                        api,
                        docId,
                        'Meta_Ressource',
                        'Code_ressource_Approbiom',
                        approvisionnement.ressource
                    ),
                    Departement_de_provenance: await findId(
                        api,
                        docId,
                        'INSEE_Departement',
                        'DEP',
                        approvisionnement.departement
                    ),
                    Pays_de_provenance: 'France',
                    Total_en_tMv_an_: approvisionnement.tonnage,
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
        await seed(api, docId)
        writeFileSync(TEMPLATE_PATH, await downloadDocument(api, docId))
        console.log(`${TEMPLATE_PATH} seeded.`)
    } finally {
        await deleteDocument(api, docId)
        await context.dispose()
    }
}

await main()
