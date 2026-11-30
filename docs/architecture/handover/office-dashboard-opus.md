# The owner's office and dashboard – the part for Opus

**Model: Senior (Opus)** for tasks 060 (the office project and its rules) and 063 (the office robot). Task 064 (the owner's page with sign-in
and real figures) is Middle (Sonnet), once the rules exist. The Light model that ran the first version must not do the rules or sign-in.

## Where things stand (0.123.0, pull request 389)
- `office.html`, `office/office-rules.js` (pure sums, tested by `tests/office.test.js`), `office/office-page.js` (the screen) and
  `office/sample.js` (made-up data only). The page shows sample data, has no sign-in yet, and is marked `noindex`.
- `OfficeData.load` in `office/office-page.js` is the single place real data plugs in. Keep its return shape:
  `{ churches, monthly, modules }`, the same shapes as `office/sample.js`.
- Read first: `docs/CREATOR-DASHBOARD.md` (what each church reports, counts only), `docs/architecture/tasks/060-office-project.md`,
  `063-office-robot.md`, `064-office-page.md`, and `docs/ROADMAP.md` under "The office".

## Paste this to Opus
> You are working on Church & Trellis (read `CLAUDE.md`, `docs/architecture/MODELS.md`, `docs/POPIA.md` and `docs/CREATOR-DASHBOARD.md`).
> Work on your own branch from the latest `main` (check it first). Say which tier you are running at.
>
> 1. **Task 060:** build `office/firestore.rules`, `office/firebase.json`, `js/office-config.js` (public config only) and the rules tests
>    `tests/office-rules.test.mjs` (add to `tests.yml`), as specified in `docs/architecture/tasks/060-office-project.md`. A verified Google user
>    may create only their own church entry; nobody may list churches; only owner emails read grants and all churches. Add no fields about people.
> 2. **Task 063:** the office robot (`robot/`) writes each church's counts only (the fields in `docs/CREATOR-DASHBOARD.md`), never names,
>    emails or dates of individuals. Its log is public: print no names, dates or emails.
> 3. Do not change the sample data or the page. Leave `OfficeData.load` for task 064.
> 4. Check nothing in the repository holds real keys, church data or account details. The owner does the Firebase, Google and GitHub
>    clicks (`docs/OFFICE-SETUP.md`); tell them what to click, and never ask for passwords.
> 5. Run the rules tests and the quick tests, then push and report what needs the owner to do.

## Notes for the owner
- Nothing from the dashboard goes live until the office project exists. Until then the page shows sample data only.
- Merge pull request 389 first, so this work starts from the page.
