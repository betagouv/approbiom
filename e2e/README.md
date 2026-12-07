# E2E tests

## What you should know about E2E tests

E2E tests are run with Playwright against the `template-approbiom.grist` document.

This template contains the structure of Approbiom Grist document without the real data, plus fictitious seed data for the E2E tests (see [Seed data](#seed-data)).

`template-approbiom.grist` document must be updated by developers whenever the structure (tables, columns, columns type, columns formula, pages content, etc.) of Approbiom Grist production document is modified.

After each export, point the custom widgets to the local Vite server instead of GitHub Pages:

```bash
sqlite3 e2e/template-approbiom.grist "update _grist_Views_section set options = replace(replace(options, 'https://betagouv.github.io/approbiom/prod/', 'http://localhost:5173/'), 'https://betagouv.github.io/approbiom/staging/', 'http://localhost:5173/')"
```

Then store the attachments inside the document. The production document uses Grist.gouv's external attachment store, which the local Grist does not have: attachments would not be saved, and the document would not be self-contained.

```bash
sqlite3 e2e/template-approbiom.grist "update _grist_DocInfo set documentSettings = json_remove(documentSettings, '$.attachmentStoreId')"
```

This is the same as choosing "Internal" in Grist's document settings, under "Attachment storage".

The template is versioned (see `e2e/template-approbiom-version.md`).

## How to update the Approbiom template document ?

1. Export it from Grist.gouv with "Download document" → "template" (structure only, no data)
2. Update `e2e/template-approbiom-version.md`.
3. Add the reference tables
    - Meta_Ressource
    - INSEE_Commune
    - INSEE_Departement
    - INSEE_Region
    - Usage_principal
    - Type_d_installation
4. Replace all widget URLs with local URLs.
5. Set the attachment storage to internal.
6. Save it as `e2e/template-approbiom.grist`.
7. Add the seed data: `pnpm run test:e2e:seed`.

## Seed data

`e2e/seed/data.ts` describes fictitious plans, suppliers and attachments, chosen to cover the E2E tests of the import widget (see `widgets/approvisionnements-import-document/README.md`):

`pnpm run test:e2e:seed` writes them into `e2e/template-approbiom.grist`. It needs the E2E Grist (`pnpm run test:e2e:up`): it imports the template, adds the data through the Grist API, downloads the result over the template, then deletes the imported document.

The script refuses a template that already has plans: to change the seed data, start again from a freshly exported template.
