# The owner's page: sign-in and real figures – the part for Sonnet (task 064)

**Model: Middle (Sonnet).** The office's rules and robot (tasks 060 and 063, first part) are built and live, so this is a screen
and a pure rules file with tests, following a design that is already written. Do not edit `office/firestore.rules`, `robot/office.js`,
`js/store.js` or any sign-in code of the app; if that seems needed, stop and tell the owner (that part goes up to Opus, `MODELS.md`).

## Where things stand (0.125.4)
- The office project `church-trellis-office` exists (database in Johannesburg, Google sign-in only, rules published, the owner
  `churchandtrellis@gmail.com` is in `owners`). Its public settings are in `js/office-config.js` (`window.CHURCH_TRELLIS_OFFICE`).
- The robot runs by hand or daily and writes `counts/{projectId}`, `monthly/{yyyy-mm}` and `modules/{moduleId}`. Today there are no
  churches, so those hold almost nothing (this month's row only). Rules: only an owner may read them (`office/firestore.rules`).
- `office.html` + `office/office-page.js` show **made-up sample data** from `office/sample.js`. `OfficeData.load` in
  `office/office-page.js` is the single place real data plugs in; keep its return shape `{ churches, monthly, modules }` as in `sample.js`.
- Read first: `docs/architecture/tasks/064-office-page.md`, `docs/CREATOR-DASHBOARD.md`, `docs/OFFICE-SETUP.md`, `office/firestore.rules`
  (the `owners`, `counts`, `monthly`, `modules`, `grants` blocks) and `robot/office.js` (the shape of what it writes).

## Paste this to Sonnet
> You are working on Church & Trellis (read `CLAUDE.md`, `docs/architecture/MODELS.md`, `docs/POPIA.md` and `docs/CREATOR-DASHBOARD.md`).
> Work on your own branch from the latest `main` (check it first). Say which tier you are running at; this task is Middle (Sonnet).
>
> Build task 064 as the screens and rules below. Plain HTML/JS, English only, outside the app shell, not cached by `sw.js`.
>
> 1. **Sign in with Google** on `office.html`, using the Firebase compat SDK from the same CDN and version as `js/store.js` (`firebase-app`,
>    `firebase-auth`, `firebase-firestore`), initialised from `window.CHURCH_TRELLIS_OFFICE` as a **named app** (for example `'office'`) so
>    it can never touch a church's own project. Add `js/office-config.js` to `office.html` before the page script. If the config is empty,
>    keep showing the sample data exactly as today.
> 2. **Who may see it:** after sign-in, read `owners/{email}` (the rules allow exactly this get for your own address). If it exists, show the
>    dashboard; if not, show only "This page is for Church & Trellis's owner" and a Sign out button. Nothing real is fetched or shown before
>    that check passes. Signed out: show the sign-in card and a small "Show sample figures" link (the sample stays harmless: made up).
> 3. **Real figures:** `OfficeData.load` reads `counts`, `monthly` and `modules` from the office project (the shapes in `office/sample.js`;
>    `monthly` is keyed `yyyy-mm`: sort by key and use that as the label). Keep `OfficeData.sample = false` for real data and keep the
>    banner for sample only. With no churches yet, show one friendly empty state ("No church has reported counts yet") and the
>    "Show sample figures" link, not an empty-looking page.
> 4. **Give a free year:** on a church row (a `⋯` menu, per the layout rules), a box asking for a reason (required) writes
>    `grants/{projectId}` = `{ until, why, by }` (`until` = one year from today as `YYYY-MM-DD`, `why` up to 300 characters, `by` = the owner's
>    email). Say plainly on the screen that this **records** the grant and that licences are issued by the robot later (tasks 061 and 063,
>    rest are not built yet). Never claim a licence was created.
> 5. **Download as a spreadsheet:** a CSV of the churches table, built in the browser from the loaded counts only (the same fields as the table,
>    no extra fields). Put the pure parts (CSV building with quotes escaped, one year from today, the owner check's yes/no, sorting `monthly`)
>    in `office/office-rules.js` and test them in `tests/office.test.js`.
> 6. Use `textContent`, never HTML, for anything that comes from data. Do not fetch anything from a church's own project, and add no field about
>    a person. Do not put any real figure, address or key in the repository (it is public).
> 7. Tests: the quick tests (`node tests/office.test.js` first, then the loop in `CLAUDE.md`); anything touching sign-in on the page also gets a
>    fake-Firebase test if one fits, otherwise say what you could not test. Raise the version, run `node tools/stamp-files.js`, and follow the
>    other rules in `CLAUDE.md` (changelog, roadmap, setup tool and presentation only where they apply). Push, open the pull request, and tell
>    the owner what to look at when they open `app.churchandtrellis.com/office.html` signed in as `churchandtrellis@gmail.com`.

## Notes for the owner
- Until real churches send their counts (task 062), the real dashboard will be nearly empty. That is correct.
- Merge the pull request, then open the page and sign in with Church & Trellis's Google account to check it.
