---
name: grist-apply-changes
description: Generate the curl command that applies the pending Grist structure changes (the "Changes to report in production" table of e2e/template-approbiom-version.md) to the staging or production Approbiom document on Grist.gouv, through the Grist API /apply endpoint. Use this skill whenever the user wants to report, apply, sync or push template structure changes (new, modified, renamed or removed columns or tables) to the staging or prod Grist document, or asks for "the command to update staging/prod", even if they don't name the file or the API.
---

# Apply template structure changes to a Grist document

The E2E template `e2e/template-approbiom.grist` evolves with the code. Every structure change made to it is listed under "Changes to report in production" in `e2e/template-approbiom-version.md` (see `e2e/README.md`). Those changes must be reported on the staging document before validating widgets there, and on the production document before deploying widgets to production: a widget that reads or writes a missing column fails.

This skill turns that table into one `curl` command the user runs themselves. Generate the command only: never run it, never look for the document ID or the API key. The user fills them in.

## Steps

1. **Target.** Find out whether the target is staging or production from the request. If it is not said, ask. The command is the same for both; only `DOC_ID` differs, and the production case adds the cleanup reminder of step 6.

2. **Read the pending changes.** Read the "Changes to report in production" table in `e2e/template-approbiom-version.md`. Take every row, in order: there is no tracking of what was already reported to staging. If the table is empty, say so and stop.

3. **Complete each change from the template.** The table is a human summary; the template holds the exact definition. Read it with `sqlite3` (a `.grist` file is a SQLite database):

    ```bash
    sqlite3 -header e2e/template-approbiom.grist "
      select t.tableId, c.colId, c.type, c.label, c.isFormula, c.formula,
             c.widgetOptions, c.untieColIdFromLabel, c.visibleCol, c.recalcWhen, c.recalcDeps
      from _grist_Tables_column c join _grist_Tables t on t.id = c.parentId
      where t.tableId = '<Table>' and c.colId = '<colId>'"
    ```

    For a new table, query all its columns (drop the `colId` filter, skip `manualSort` and columns starting with `gristHelper_`).

    Interpret the result:
    - `isFormula = 1` with an empty `formula` is an empty column not yet used. Create it as a data column (`"isFormula": false`) with its type, since the widgets will write to it.
    - `isFormula = 1` with a formula is a formula column: send `isFormula` and `formula`.
    - `isFormula = 0` with a formula is a data column with a trigger formula. `recalcDeps` holds row IDs of the template, which differ in the target document: send the formula and `recalcWhen`, and list "set the trigger columns" as a manual step.
    - `widgetOptions` is a JSON string in the template and must stay a JSON string in the action (escaped quotes), not a nested object. Skip it when empty.
    - `Ref:<Table>` and `RefList:<Table>` columns: `visibleCol` is a row ID of the template, so don't send it. List "set the column to show (SHOW COLUMN)" as a manual step.

    A removed column or table no longer exists in the template, and a rename only shows the new name: rely on the table row for the old name. If a row is ambiguous or doesn't match the template, ask instead of guessing.

4. **Translate into Grist user actions.**

    | Change            | Action                                                                                                       |
    | ----------------- | ------------------------------------------------------------------------------------------------------------ |
    | Add a column      | `["AddColumn", "<Table>", "<colId>", {"type": …, "label": …, "isFormula": …, "formula": …, "widgetOptions": "…"}]` |
    | Modify a column   | `["ModifyColumn", "<Table>", "<colId>", {<only the changed fields>}]`                                        |
    | Rename a column   | `["RenameColumn", "<Table>", "<oldColId>", "<newColId>"]`                                                    |
    | Remove a column   | `["RemoveColumn", "<Table>", "<colId>"]`                                                                     |
    | Add a table       | `["AddTable", "<Table>", [{"id": "<colId>", "type": …, "label": …, "isFormula": …, "formula": …}, …]]`       |
    | Rename a table    | `["RenameTable", "<OldTable>", "<NewTable>"]`                                                                |
    | Remove a table    | `["RemoveTable", "<Table>"]`                                                                                 |

    `AddTable` also creates a page for the new table. Page layout (pages, widgets, which columns a widget shows) is out of scope of this skill: if the template shows a new column in a page widget, say so as a manual step, don't generate it. `AddColumn` already adds the column to the raw data and the record card.

    Keep the order of the table rows, so that an action never depends on a later one (a column added to a table created further down, a rename before a modification).

5. **Write the command.** One request with all the actions, so that Grist applies them atomically: if one fails, none is applied.

    ```bash
    curl -sS -X POST "https://grist.numerique.gouv.fr/api/docs/$DOC_ID/apply" \
      -H "Authorization: Bearer $GRIST_API_KEY" \
      -H "Content-Type: application/json" \
      --data-binary @- <<'EOF'
    [
      ["AddColumn", "Approvisionnement", "Hypothese",
        {"type": "Bool", "label": "Hypothèse", "isFormula": false, "widgetOptions": "{\"widget\":\"Switch\"}"}]
    ]
    EOF
    ```

    The quoted heredoc (`<<'EOF'`) keeps the JSON as is: no shell escaping of quotes, accents or `$` in formulas. Check that the JSON parses before giving it (for example by piping it into `python3 -m json.tool`).

6. **Answer.** Give the command in one `bash` block, then in a few short lines:
    - set `DOC_ID` (staging or prod document) and `GRIST_API_KEY` (Grist profile settings → API key) before running it;
    - Grist silently renames a column whose ID is taken (`Hypothese2`): check the `retValues` of the response;
    - the manual steps found in step 3 and 4, if any;
    - for production only: once the command succeeded, the rows can be removed from "Changes to report in production". Remind it, don't edit the file.
