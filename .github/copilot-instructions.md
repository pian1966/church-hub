# Church & Trellis – instructions for GitHub Copilot

**Before changing anything, read `CLAUDE.md` (the project map and house rules) and `AGENTS.md` (how AI agents work here),
and follow them exactly.** They apply to Copilot too. When this file and `CLAUDE.md` disagree, `CLAUDE.md` wins.

The rules that matter most – and that were missed in November 2026:

## 1. Security rules: check every role, never just the one you're adding
- Who may see or do what on screen is kept in one place, `js/access.js` (see CLAUDE.md): add a new part's permissions there,
  never as settings of its own.
- Who may see or change what is enforced by `firestore.rules`. When you give a role new access, also check that it can
  **only** reach what it should: a person who may manage *some* records must not be able to change, delete or replace the
  files of records they may **not** see, nor change a record so that they can see it (e.g. open up a private staff contract).
- Writes need the same limits as reads. A copy of a file (e.g. a preview) must be checkable against the original.
- Don't let a role grant itself access by writing to a list the rules trust; tie such lists to something visible
  (e.g. real membership of a leadership group).
- **Never write a test that approves a weakness** to make it pass. Tests in `tests/rules.test.mjs` should try the
  attacks: the wrong role, someone else's record, a private record, changing the access field.
- Firestore allows 1000 steps per request: check costly things (membership lookups) once per rule, not in every helper.
- Change `firestore.rules`, `plan()` in `js/store.js`, the POLICY copy in `tests/fake-firebase.js` and the tests together.
  Plain keyboard characters only in `firestore.rules` (no curly quotes or long dashes).

## 2. Screen layout: design the page, don't add another button
Follow "Screen layout" in `CLAUDE.md`. In short:
- Page title, a one-line explanation, **one main button**; everything else in one `Hub.menu(T('More'), [...])`.
- Tabs as `<nav class="seg">` **under** the title, the same on every page.
- A row's rare or destructive actions (purge, take out, mark lost) in its `Hub.menu('⋯', [...], 'row-menu', label)`,
  never a big red button on every row.
- Don't show empty sections, empty filter tabs or two "nothing here" messages. Fold search, sort and filters in a
  `<details>` until they are used. Sentence case ("On loan", not "On Loan"). Check every new screen at 390px wide.
- Before adding a setting, make sure something uses it, and put it where people would look for it.

## 3. Translations: translate, never copy the English
Every new screen text goes through `T('…')`, with a line in `js/i18n/<area>.js` (English, Afrikaans, isiZulu, isiXhosa)
**and** in `js/lang/st.js` (Sesotho). Leave the other 21 `js/lang/<code>.js` files alone: they are translated in one go
before a release (`docs/RELEASE.md`). Write a real translation – never copy the English in. Don't read the big language files: find a
neighbouring English line with grep and add yours next to it.

## 4. Every change
- Work on your own branch from the latest `main`; finish with a pull request. Never push to `main`.
- Never change `js/version.js` or `js/file-versions.js`, never write `?v=` and never run a stamp tool: the version number and the fingerprints are made when the site is published (`docs/PUBLISHING.md`; `CLAUDE.md`, "Version and fingerprints"). `index.html` changes only to add or remove a file's line; on a merge conflict there, keep the lines from both sides (never drop a `<script>` or `<link>` line).
- For the next few days, on a branch started before 23 Dec 2026: when you bring main in, take main's `js/version.js` and `js/file-versions.js`, take main's `index.html`, and add back only your own new lines.
- Never edit `docs/CHANGELOG.md`, `docs/ROADMAP.md` or a list everyone shares for changelog, roadmap or What's new lines. Write two small files of your own instead (`CLAUDE.md`, "Rules"; if a name is taken, add `-2`; `node tests/new-lines.test.js` checks them):
  - `docs/changes/<date>-<thread>.md`, one per pull request (GitHub's check fails a change to the app without it): the changelog line with no version number, then a `Roadmap:` list if needed. For example, `docs/changes/2026-12-31-roster-one-page.md`:
    ```markdown
    - ✅ **The roster prints on one page** (31 Dec 2026, branch and thread `roster-one-page`, Sonnet 5.6, effort high): the dates now
      run across the page, so a month fits on one sheet. No rules or access change.

    Roadmap:
    - done: ⬜ Print the roster on one page
    - add under Phase 3 – Rosters: ⬜ Print two months side by side
    ```
  - `news/<date>-<thread>.json`, one per What's new line, only for something people would notice, in all five languages. For example, `news/2026-12-31-roster-one-page.json`:
    ```json
    {
      "date": "2026-12-31",
      "who": ["admin", "rosters"],
      "app": "rosters",
      "btn": ["Rosters"],
      "text": {
        "en": "The roster now prints on one page.",
        "af": "Die rooster word nou op een bladsy gedruk.",
        "zu": "Irosta manje iphrintwa ekhasini elilodwa.",
        "xh": "Irosta ngoku iprintwa kwiphepha elinye.",
        "st": "Lenane jwale le hatiswa leqepheng le le leng."
      }
    }
    ```
- On a branch started before these small files: when you bring main in, take main's `docs/CHANGELOG.md` and `docs/ROADMAP.md`, and write your lines as those files instead.
- The weekly release, and only it, updates the brochures, the slides, the setup tool's list of things to switch on (`GROW`, `COMING`), Did you know? tips, the manual's `Checked against version` lines, the roadmap and the `reviewed-for` marks (`CLAUDE.md`, "The weekly release"). A sentence your change makes untrue is still corrected in your pull request.
- Help answers people's questions only from `docs/help/*.md`: when a screen, button or menu changes, change its answer in the same pull request (`CLAUDE.md`, "Help answers").
- The manual (`docs/manual/`, shown at `/manual/`) describes screens with pictures: when a screen, button or menu a manual page describes changes, update the page and take its pictures again (`node tools/manual-shots.js`; its `Checked against version` line names the version in `js/version.js`), or write `no manual change` on the pull request's `Manual:` line (`CLAUDE.md`, "The manual").
- A new part of the app gets an item in the setup tool, and a changed setup step is changed there (`site/setup-kit.js`; `CLAUDE.md`, "Setup tool").
- Run the tests (`AGENTS.md`, "Running the tests") and make sure GitHub's checks are green.
- Keep code readable: short lines, one helper for one job (don't write the same logic twice), comments in plain English.
- The repository is public: never add real church data, names, emails, keys or passwords.
- Explain changes to the church in plain English, without code words.
