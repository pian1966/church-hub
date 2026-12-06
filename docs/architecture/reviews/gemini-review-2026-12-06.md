# Church & Trellis – Review (2026-12-06)

## Documentation

1. **Demo mode wording in Help (`docs/help/getting-started.md`, lines 249–250)**
   - **Problem:** The Help answer says *"Changes stay in your browser; **Reset demo** starts again."* However, the new demo mode warning banner in `0.138.1` (`js/app.js:571`) tells users **"Demo mode — any changes will not be saved."** While demo changes are temporarily held in browser storage until reset, saying "Changes stay in your browser" next to a banner that says "any changes will not be saved" may confuse non-technical users.
   - **Evidence checked:** `docs/help/getting-started.md:249-250`, `js/app.js:571`, `docs/CHANGELOG.md:7`.
   - **Suggested change:** Update `docs/help/getting-started.md` to match the banner's plain-English message (e.g. *"Any changes you make are temporary and won't be saved to a real church; **Reset demo** starts again."*).

2. **Old product name ("Church Hub") in `docs/CHANGELOG.md` (lines 4, 19, 25, 67, 101, 117, 164, 217–258, 400–411)**
   - **Problem:** `docs/CHANGELOG.md` still refers to **Church Hub** in its intro (line 4) and in many historical entries. While historical entries are fine to leave as history, the intro on line 4 (*"Nobody needs to read this to work on Church Hub"*) could be updated to **Church & Trellis** for consistency.
   - **Evidence checked:** `docs/CHANGELOG.md:4`, `site/index.html`, `brochure.html`.
   - **Suggested change:** Update *"Church Hub"* in `docs/CHANGELOG.md` line 4 to *"Church & Trellis"*.

3. **Brochure `reviewed-for` minor version (`brochure.html`, line 13)**
   - **Problem:** `brochure.html` has `<meta name="reviewed-for" content="0.138">`, while `js/version.js` is `0.138.1`. `tests/versions.test.js` checks the major.minor (`0.138`) and passes, so this is only a patch-level difference, but worth noting if patch releases change user-facing behaviour.
   - **Evidence checked:** `brochure.html:13`, `js/version.js:8`.
   - **Suggested change:** Keep `0.138` until the next minor release, or bump to `0.138.1` if desired.

## App suggestions

1. **Silent truncation of "To do" list on Home (`js/app.js`, `renderHome()`, line 657)**
   - **Problem:** `todos.slice(0, 8)` caps the Home "To do" list at 8 items with no "+ N more" indicator. If an administrator or pastor has more than 8 pending items, the remaining items are silently hidden.
   - **Evidence checked:** `js/app.js:657-659`.
   - **Suggested change:** When `todos.length > 8`, show a subtle note below the list (e.g. *"Showing 8 of {n} items"*).

2. **Demo sign-in dropdown omits roles (`js/app.js`, `renderSignIn()`, line 905)**
   - **Problem:** In demo mode, the "Or anyone else" `<select id="si-any">` dropdown lists people alphabetically by name without their role. Someone testing a specific role from that dropdown cannot see which role they are picking until after they sign in.
   - **Evidence checked:** `js/app.js:905-906`.
   - **Suggested change:** Include the role label in each `<option>`, e.g. `Name (Role)`.

## Needs checking

- **Full `docs/help/*.md` and `docs/presentation/build.js` line-by-line audit:** Only targeted checks for version numbers, old names ("Church Hub"), and demo wording were run; a full line-by-line check of every help article and speaker note against every `js/mod-*.js` screen was not completed in this pass.
- **Individual `js/mod-*.js` screens:** Only `js/app.js` (Home and sign-in flow) was inspected in detail; individual module screens (`js/mod-*.js`) were not audited one by one.
