# Church & Trellis – for AI coding agents (Jules, Antigravity / Gemini and others)

**Read `CLAUDE.md` first and follow it exactly.** It is the project map (which file does what) and the house rules,
written for Claude but meant for every agent working on Church & Trellis. When this file and `CLAUDE.md` disagree, `CLAUDE.md` wins.

The rules people most often miss:
- Every new piece of screen text goes through `T('…')`, with a line in `js/i18n/<area>.js` (English, Afrikaans, isiZulu,
  isiXhosa) **and** in `js/lang/st.js` (Sesotho). The other 21 `js/lang/<code>.js` files are translated in one go before a
  release (`docs/RELEASE.md`) – don't add lines to them. `node tests/i18n.test.js` must pass.
- Never change `js/version.js` or `js/file-versions.js`, never write `?v=` and never run a stamp tool: the version number and the
  fingerprints are made when the site is published (`docs/PUBLISHING.md`). `index.html` changes only to add or remove a file's line.
  Brochures, slides, the setup tool's lists, Did you know? tips, the manual's version lines and the `reviewed-for` marks wait for the
  weekly release (`CLAUDE.md`, "The weekly release") – but a sentence your change makes untrue is
  corrected in your pull request (`CLAUDE.md`, "Version and fingerprints"). `node tests/versions.test.js` must pass.
- Changing who may see what means changing `firestore.rules`, `plan()` in `js/store.js`, `tests/fake-firebase.js` and
  the tests together – GitHub then publishes the rules after the merge (docs/RULES-AUTOPUBLISH.md, once set up; otherwise tell the church to re-publish them).
- Keep the setup tool (`site/setup-kit.js`) in step: a new part of the app gets an item there, and a changed setup step is changed
  there (`CLAUDE.md`, "Setup tool"); `node tests/setup-kit.test.js` must pass. Other new things to switch on are added at the weekly release.
- The repository is public: never add real church data, names, emails, keys or passwords.
- The church is not technical: explain changes in plain English, without code words.

## Working alongside Claude
Claude also works on this repository, often at the same time.
- Start every task from the latest `main`, on your own branch, and finish with a pull request. Never push to `main`.
- If you run on someone's computer (Antigravity), before changing any file run `git switch main`, `git pull`, then
  `git switch -c <short-name-for-the-task>`. When done, push that branch and open a pull request (or tell the person how).
- Keep a pull request to one job. If GitHub says it has conflicts, update the branch from `main`. In `index.html`, keep the
  lines from **both** sides (never drop a `<script>` or `<link>` line).
- For the next few days, on a branch started before 23 Dec 2026: when you bring main in, take main's `js/version.js` and
  `js/file-versions.js`, take main's `index.html`, and add back only your own new lines.
- On a branch started before the small files below: when you bring main in, take main's `docs/CHANGELOG.md` and `docs/ROADMAP.md`, and
  write your changelog and What's new lines as those files instead (`CLAUDE.md`, "Version and fingerprints").

## Changelog, roadmap and What's new: two small files of your own
Never edit `docs/CHANGELOG.md`, `docs/ROADMAP.md` or a list everyone shares for these lines (`CLAUDE.md`, "Rules";
`node tests/new-lines.test.js` checks the files). If a file name is already taken, add `-2`.

1. `docs/changes/<date>-<thread>.md`, one per pull request (GitHub's check fails a change to the app without it): the changelog line
   with no version number, then a `Roadmap:` list if needed. For example, `docs/changes/2026-12-31-roster-one-page.md`:
   ```markdown
   - ✅ **The roster prints on one page** (31 Dec 2026, branch and thread `roster-one-page`, Sonnet 5.6, effort high): the dates now
     run across the page, so a month fits on one sheet. No rules or access change.

   Roadmap:
   - done: ⬜ Print the roster on one page
   - add under Phase 3 – Rosters: ⬜ Print two months side by side
   ```
2. `news/<date>-<thread>.json`, one per What's new line, only for something people would notice, in all five languages. For
   example, `news/2026-12-31-roster-one-page.json`:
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

## Running the tests
Plain HTML/CSS/JavaScript, no build step; Node 22.
- The manual: `node tests/manual.test.js` (quick); pictures are retaken with `node tools/manual-shots.js` (`CLAUDE.md`, "The manual").
- Rules files and languages: `node tests/<name>.test.js` (the list is in `.github/workflows/tests.yml`).
- The browser test: `npm i --no-save playwright@1 && npx playwright install chromium`, then only the parts for the area you
  changed (`PARTS=… node tests/app.test.js`; `CLAUDE.md`, "Before pushing"). GitHub runs the whole test.
- The security rules test needs the Firestore emulator (Java): `npm i --no-save firebase-tools@15 @firebase/rules-unit-testing@6 firebase@13`,
  then `npx firebase emulators:exec --only firestore --project demo-church-hub "node tests/rules.test.mjs"`.
GitHub runs all of them once a pull request is open (and on main after each merge), not on a branch push alone: open the pull request to have your branch tested. It must be green before it is merged.
