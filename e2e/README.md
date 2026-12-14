# E2E tests

## What you should know about E2E tests

E2E tests are run with Playwright against the `template-approbiom.grist` document.

This template contains the structure of Approbiom Grist document without the real data, plus fictitious seed data for the E2E tests (see [Seed data](#seed-data)).

The template is versioned (see `e2e/template-approbiom-version.md`).

## Keeping the template and production in sync

The structure is the tables, columns, column types, column formulas, pages content, etc. Every step below is done by hand.

1. **Change made in production.** As soon as the technical team changes the structure of the Approbiom production document on Grist, report this change on the template on the `main` branch ([re-export it](#how-to-update-the-approbiom-template-document) or apply the same change).
2. **Change made in the code.** When a feature needs a new structure (for example, a new column), apply it to `e2e/template-approbiom.grist` and list it under "Changes to report in production" in `e2e/template-approbiom-version.md`.
3. **Production release.** At each production release, **before deploying the widgets**, diff the template in the code with the production document, and report the differences on Grist by hand: a widget that reads or writes a column missing in production fails. Then remove the reported changes from `e2e/template-approbiom-version.md`.

Before re-exporting the template from production, check that "Changes to report in production" is empty: otherwise these changes would be lost, and must be applied again to the new template.

## How to update the Approbiom template document

1. Export it from Grist.gouv with "Download document" → "template" (structure only, no data)
2. Update `e2e/template-approbiom-version.md`, with the download date and time.
3. Add the reference tables
    - Meta_Ressource
    - INSEE_Commune
    - INSEE_Departement
    - INSEE_Region
    - Usage_Principal
    - Usage
    - Type_d_installation
4. Replace all widget URLs with local URLs.
5. Set the attachment storage to internal.
6. Save it as `e2e/template-approbiom.grist`.
7. Add the seed data: `pnpm run test:e2e:seed`.

## Seed data

`e2e/seed/data.ts` describes fictitious plans, suppliers, attachments and supplies, chosen to cover:

- the E2E tests of the import widget (see `widgets/approvisionnements-import-document/README.md`);
- the map of the home page: two installations in the same commune, and two plans for the same installation, each with its supplies.

A test that reads the `Approvisionnement` table filters it by its plan (`fetchApprovisionnementsOf` in `e2e/grist-api.ts`): the seed holds supplies of other plans.

`pnpm run test:e2e:seed` writes them into `e2e/template-approbiom.grist`. It needs the E2E Grist (`pnpm run test:e2e:up`): it imports the template, adds the data through the Grist API, downloads the result over the template, then deletes the imported document.

The script adds only what the template lacks: an installation already there keeps its plans as they are. To change the plans of a seeded installation, start again from a freshly exported template.

## User journeys

E2E tests translate the user journeys written in natural language. To share one document between the business and technical teams, the `e2e/journeys/write-journeys.ts` script generates these journeys from the code of the Playwright tests, without running them.

Conventions:

- `test.describe('Widget …')`: the widget under test.
- Annotation `{ type: 'Prérequis', description: '…' }`, in the second argument of `test.describe` or `test`: the prerequisites (for example, the Grist page to start from).
- `test('…')`: a journey, whose title says what must work.
- `test.step('1. …')`: a numbered action of the journey.
- `test.step('Résultat attendu : …')`: what must be observed.

Write the steps in the test itself: steps inside a helper function do not appear in the documentation.

To generate the journeys:

```bash
pnpm run test:e2e:docs
```

The script writes the journeys in the "Tests E2E" section of each widget's README, between the `<!-- e2e-journeys:start -->` and `<!-- e2e-journeys:end -->` markers. Do not edit this section by hand: run the command again after each change to the tests.
