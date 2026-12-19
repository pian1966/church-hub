# Church & Trellis – Architecture & Codebase Review (2026-12-19)

Review of Church & Trellis (`0.138.1`), highlighting standout strengths and identifying potential pitfalls and shortcomings for Claude to investigate and address.

---

## Highlights & Standout Features

1. **Zero-Build, Low-Bandwidth PWA Architecture**
   - Plain HTML/CSS/JavaScript with no build step (`index.html`), content-hashed `?v=` cache-busting via `tools/stamp-files.js` (verified by `tests/versions.test.js`), and a network-first-with-timeout (`SLOW_MS = 7000`) service worker (`sw.js`) tailored for weak mobile connections.

2. **Privacy-by-Design & POPIA Alignment**
   - **Split-document person model** (`js/store.js`, `firestore.rules`): sensitive records (`medical`, `notes`, `officeNotes`, `idNumbers`) live in separate collections so Administrators cannot read pastoral or children's medical notes, and version history (`history`) excludes medical notes, photos, ID numbers, and PINs.
   - **Privacy-preserving AI search** (`js/ask-ai.js`): sends only field schemas and safe option lists (`SAFE_LISTS`) to Gemini—never member names, households, or contact details—and validates Gemini's JSON output (`check()`) against the user's allowed fields.

3. **Firestore Quota & Offline Engineering**
   - **Delta sync** (`GONE_LISTS`, server-timestamp `_at`, and tiered deletion tombstones `gone` / `goneStaff` / `goneOffice` in `js/store.js`) avoids re-downloading whole collections on repeat opens.
   - **Field-level offline outbox & merge** (`js/offline.js`: `Offline.merge`, `Offline.resolve`) queues everyday changes (`WAIT`) offline and resolves field-by-field clashes back online, while `sharedComputer()` disables persistence and wipes data on sign-out.
   - **Transaction-safe Petty Cash** (`firestore.rules` lines 1279–1514, `js/petty.js`): enforces server-verified running balances (`pettyCashMoved`), multi-step approvals, month-end counts, and inter-tin transfers directly in security rules.

4. **Pure-Rules + Multi-Layer Testing Discipline**
   - Business logic is isolated into pure, Node-testable modules (`tests/*.test.js`), paired with Firestore emulator rules tests (`tests/rules.test.mjs`), 4-way parallel Playwright E2E tests (`.github/workflows/tests.yml`), and consistency guards (`tests/versions.test.js`, `tests/i18n.test.js`, `tests/setup-kit.test.js`, `tests/help.test.js`).

5. **Accessibility for Non-Technical, Multi-Lingual Churches**
   - Supports 22+ language files (with English, Afrikaans, isiZulu, isiXhosa, and Sesotho kept continuously in sync), single-use invite + 6-digit PIN sign-in for members without email (`invites` / `pinLogins`), and a secret-free PayFast Cloudflare Worker doorway (`tools/payfast-door.mjs`).

---

## Potential Pitfalls & Shortcomings

### 1. Cross-Church `localStorage` Collisions in Multi-Church Mode (`?c=<projectId>`)
- **Where:** `js/store.js` (`OUT_KEY`, `OWNER_KEY`, `SYNC_KEY`, `WHO_KEY`, `LIVE_KEY`, `STAMP_KEY`, `STAMPED_KEY`, `church_hub_pref_*`) vs `js/church.js` (`church_hub_church:<projectId>`).
- **Issue:** While `js/church.js` isolates each church's Firebase config by `projectId`, `js/store.js` keys critical per-user/per-device state only by `session.email` (or globally) without `projectId`:
  - `OUT_KEY` (`church_hub_waiting:<email>`)
  - `OWNER_KEY` (`church_hub_offline_owner`)
  - `SYNC_KEY` (`church_hub_sync:<email>:<personId>:<role>:<can>`)
  - `WHO_KEY`, `LIVE_KEY`, `STAMP_KEY`, `STAMPED_KEY`, and `church_hub_pref_*`
- **Risk:** If a pastor, admin, or tester signs into two different churches (`?c=church-a` and `?c=church-b`) on the same browser with the same email, an offline outbox queued for Church A can be loaded (`outLoad()`) and flushed (`sendWaiting()`) into Church B, and delta-sync cursors (`SYNC_KEY`) will collide.
- **Suggested action:** Namespace `localStorage` keys in `Live` (`js/store.js`) by `cfg.projectId` (e.g. `church_hub_waiting:<projectId>:<email>`).

### 2. Duplicate `<script>` Tag in `index.html`
- **Where:** `index.html` lines 129–131; `tests/versions.test.js` lines 21–26.
- **Issue:** `js/version.js?v=53d14d040f` is loaded **three times consecutively** in `index.html` (likely from a merge-conflict resolution). `tests/versions.test.js` uses a `Set` to verify every file is loaded at least once, so it does not catch duplicate `<script>` or `<link>` tags.
- **Suggested action:** Remove the two duplicate `js/version.js` `<script>` tags in `index.html` and add a duplicate-tag check to `tests/versions.test.js`.

### 3. Phone-Number Enumeration via Anonymous Auth on `pinLogins`
- **Where:** `firestore.rules` lines 169–173; `js/store.js` line 762.
- **Issue:** `match /pinLogins/{login}` allows `get` whenever `request.auth != null`. Because anonymous sign-in is enabled for the PIN login flow, any unauthenticated script can call `signInAnonymously()` and probe `pinLogins/{phoneNumber}` to check whether a phone number is registered at that church—unless App Check (`appCheckFirestore`) is enabled, which is off by default to save mobile data.
- **Suggested action:** Document this trade-off clearly for churches choosing whether to enable `appCheckFirestore`, or consider whether `pinLogins` should be protected/rate-limited when App Check is off.

### 4. Monolithic Files & Global-Namespace Fragility
- **Where:** `js/store.js` (2,899 lines), `js/mod-library.js` (1,687 lines), `js/app.js` (1,682 lines), `firestore.rules` (1,599 lines), `js/mod-rosters.js` (1,424 lines), and ~115+ `<script>` tags in `index.html`.
- **Issue:** All browser scripts share the global namespace with no module isolation. Accidental global variable collisions or script-order mistakes are only caught at runtime/E2E.
- **Suggested action:** Keep splitting large modules (as done for `js/people/*`), and consider a lightweight CI check for duplicate top-level globals or unintended leaks.

### 5. Whole-Collection Client Caching & Startup Read Amplification
- **Where:** `js/store.js` (`plan()`, lines 1095–1197).
- **Issue:** `plan()` attaches ~25–35 collection/query listeners for staff/admins and holds all records in memory (`db`). While `_at` delta sync reduces repeat reads, **first-time sign-in, shared-computer mode, and the 3-day `FULL_EVERY` refresh** still pull whole collections—creating memory pressure on low-end phones and Spark-plan 50k reads/day risk as churches grow (noted as R5 in `docs/architecture/RISKS.md`, but not yet mitigated in `Store`).
- **Suggested action:** Measure read counts on larger churches (task 030) and consider lazy-loading or bundling read-heavy collections (e.g. `directory`, historical `assignments` / `messages`).

### 6. XSS Surface from Manual `innerHTML` + `esc()`
- **Where:** 86 `.innerHTML =` assignments across `js/` (plus inline `<script>` blocks in `index.html`).
- **Issue:** UI rendering relies on manual `esc(...)` calls during HTML string concatenation, with no static lint check or Content Security Policy blocking inline scripts. Missing `esc()` on any user-controlled field (name, note, or URL) risks stored XSS.
- **Suggested action:** Add a lightweight static check in `tests/` for unescaped interpolations in `.innerHTML` / HTML template builders, and consider moving inline `<script>` blocks out of `index.html` so a stricter CSP is possible later.

### 7. Operational Coupling Across `access.js` / `store.js` / `firestore.rules` / `fake-firebase.js`
- **Where:** `js/access.js`, `js/store.js` (`plan()`), `firestore.rules`, `tests/fake-firebase.js`.
- **Issue:** Every permission change requires manually updating four places in lockstep, and churches without automated rules publishing (`docs/RULES-AUTOPUBLISH.md`) can lag on security rule updates (`RISKS.md` R4).
- **Suggested action:** Continue expanding `tests/access.test.js` parity checks across all four layers so drift is caught automatically in CI.
