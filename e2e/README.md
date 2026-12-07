# What you should know about E2E tests

E2E tests are run with Playwright against the `template-approbiom.grist` document.

This template contains the structure of Approbiom Grist document without the real data.

`template-approbiom.grist` document must be updated by developers whenever the structure (tables, columns, columns type, columns formula, pages content, etc.) of Approbiom Grist production document is modified.

After each export, point the custom widgets to the local Vite server instead of GitHub Pages:

```bash
sqlite3 e2e/template-approbiom.grist "update _grist_Views_section set options = replace(replace(options, 'https://betagouv.github.io/approbiom/prod/', 'http://localhost:5173/'), 'https://betagouv.github.io/approbiom/staging/', 'http://localhost:5173/')"
```

The template is versioned (see `e2e/template-approbiom-version.md`).

How to update the Approbiom template document ?

1. Export it from Grist.gouv with "Download document" → "template" (structure only, no data)
2. Add the reference tables
    - Meta_Ressource
    - INSEE_Commune
    - INSEE_Departement
    - INSEE_Region
    - Usage_principal
    - Type_d_installation
3. Replace all widget URLs with local URLs.
4. Save it as `e2e/template-approbiom.grist`.
5. Update `e2e/template-approbiom-version.md`.
