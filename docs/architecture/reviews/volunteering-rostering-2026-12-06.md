# Volunteering and Rostering – Deep-Dive Review (2026-12-06)

## Volunteer steps

### Walkthrough: from opening the app to being signed up for a department and position

1. **Open the app (`#/home` — `js/app.js`, `renderHome()`, `shell()`):**
   - On a phone, the bottom tab bar (`js/app.js:557-559`) shows **Home**, **Me**, **Messages**, **People**, and **More**. On Home under **Apps**, there is a section titled **Church family and serving** (`js/access.js:288`), which shows `People`, `Care Groups`, `Midweek Groups`, etc. — **not** `Rosters` (hidden for volunteers when `Me` is on via `offMenu` in `js/mod-rosters.js:1071`) and **not** `Me` (which sits alone at the top with no heading in `Access.MENU`). A volunteer who looks under **Church family and serving** finds nothing about volunteering.
2. **Tap 1 — Open Me (`#/me` — `js/mod-me.js`, `renderDetails()`):**
   - Lands on **My details**, not Serving. There is no prompt here encouraging someone who doesn't serve yet to sign up, nor a badge indicating they serve. *(Note: `docs/ROADMAP.md` Phase 3, lines 105–110, already plans to rework `Me` vs `Church family and serving` and add a Volunteer chip.)*
3. **Tap 2 — Tap the `Serving` tab (`#/me/serve` — `js/mod-me.js`, `renderServe()`):**
   - Shows four stacked sections: **1. Coming up**, **2. Where I serve** (when on a team), **3. When I can serve** (`Days away` and `Serve with family or friends`), and **4. Where would you like to help?** at the bottom (`js/mod-me.js:192-220`).
   - If the volunteer already serves in 1–2 positions, they must scroll past the first three sections to find **Where would you like to help?**.
4. **Tap 3 (if needed) — Pick a Sunday or special service (`js/mod-me.js:198-204`, `me:slot`):**
   - The app pre-selects a service (`pickSlot`), or the volunteer taps one of the coloured service cards.
5. **Tap 4 — Tap a position chip under a department (`js/mod-me.js:206-213`, `me:offer` → `offerDialog()`):**
   - Displays department boxes (`dept`) with position chips (`+ Sound`, `+ Reading`). **Position descriptions (`p.tooltip`) are not shown** here or in `offerDialog()`, even though coordinators and pastors can write tooltips (`js/mod-rosters.js:1352`) and tooltips appear in **Where I serve** (`js/mod-me.js:184`). A new volunteer has to know already what "Service Leading" or "Extra Slot" entails.
6. **Taps 5–6 (optional) — Choose services and frequency inside `offerDialog()` (`js/mod-me.js:257-276`):**
   - If the position runs at multiple services, all services or the clicked service are pre-ticked (`#mo-slots`).
   - Frequency defaults to `weekly` (*"Whenever necessary (could be every week)"*), and **there is no "Every 2 weeks" (`fortnightly`) option** in `FREQ` (`js/mod-me.js:12`), even though `freqText()` (`js/mod-me.js:27`) and the rostering engine (`js/roster.js:32`) both support `fortnightly`.
7. **Tap 7 — Tap `Send to the roster coordinator` (`js/mod-me.js:275, 323-339`, `me:send`):**
   - Saves a `serveOffers` request (`status: 'waiting'`). Total: **6–7 taps across 2 pages + 1 modal** (plus scrolling).
   - The volunteer is **not** signed up yet; the position chip changes to an amber **Asked** tag (`js/mod-me.js:209`) and lists `Waiting for the roster coordinator` (`js/mod-me.js:249`). Clicking **Asked** only lets them **Withdraw** or **Close** (`asked()` in `js/mod-me.js:319`), not edit their offer. They cannot tell who the coordinator is or how long approval takes. *(Note: `docs/ROADMAP.md` lines 111 and 142–143 already plan declining feedback and "open vs needs-approval" positions.)*

### Suggestions (Volunteer steps)

1. **Show position tooltips (`p.tooltip`) when choosing where to help and inside `offerDialog()`**
   - **Options & trade-offs:**
     - *Option A:* Show `p.tooltip` as a short muted description inside `offerDialog()` (`js/mod-me.js:261`) right under the header. Trade-off: adds 1–2 lines to the modal, zero clutter on the chip grid.
     - *Option B:* Also attach `H.tip(p.tooltip)` beside each position chip in **Where would you like to help?** (`js/mod-me.js:211`). Trade-off: lets volunteers preview duties before opening the dialog, though chip wrapping gets slightly busier on small phones.
   - **Affects:** `js/mod-me.js` (`renderServe()`, `offerDialog()`).
   - **Rough effort:** Small UI change (only uses `p.tooltip` already in `positions`).
   - **Roadmap:** Partially related to Phase 3 line 140 (future **Serve** page using tooltips), but showing tooltips in the existing signup flow is a small immediate step not listed separately.

2. **Align frequency choices and default in `offerDialog()` (add "Every 2 weeks" and avoid defaulting to weekly)**
   - **Options & trade-offs:**
     - *Option A:* Add `'fortnightly'` (*"Every 2 weeks"*) to `FREQ` in `js/mod-me.js:12` (and `js/mod-rosters.js:7` + `js/people/profile.js:324`) and default new offers to `'monthly'` or leave unselected so the volunteer consciously picks. Trade-off: requires picking a radio button (1 extra tap if unselected), but stops accidental weekly sign-ups and aligns all three places (`Me`, `Rosters → Teams`, `People → Volunteering`).
     - *Option B:* Keep `'weekly'` as default and only add `'fortnightly'` to `FREQ`. Trade-off: fewer taps, but volunteers who skim still default to every week.
   - **Affects:** `js/mod-me.js` (`FREQ`, `offerDialog()`), `js/mod-rosters.js` (`FREQ`), `js/people/profile.js` (`volunteerDialog()`), `js/i18n/rosters.js`.
   - **Rough effort:** Small wording + list alignment change (engine `js/roster.js:32` already supports `fortnightly`).
   - **Roadmap:** Not covered in `docs/ROADMAP.md`.

3. **Make "Where would you like to help?" easy to reach without scrolling past 3 sections**
   - **Options & trade-offs:**
     - *Option A:* Add a secondary button **Offer to help** in the `Me → Serving` header (`head()` in `js/mod-me.js:152`) that scrolls directly to `#serve-offer` when the person already serves. Trade-off: keeps the single-page layout intact while saving scrolling on phones.
     - *Option B:* Move **Where would you like to help?** under **Church family and serving** (`docs/ROADMAP.md:105-110`). Trade-off: larger navigation rework, already planned.
   - **Affects:** `js/mod-me.js` (`renderServe()`).
   - **Rough effort:** Wording / small UI anchor change.
   - **Roadmap:** Related to Phase 3 lines 105–110 (moving serving options to Church family and serving) and line 140 (Serve page).

4. **Clarify the "Asked" chip wording and let volunteers edit a waiting offer**
   - **Options & trade-offs:**
     - *Option A:* Change `"Asked"` on the chip (`js/mod-me.js:209`) to `"Offered"` (or `"Pending"`), so it doesn't sound like the coordinator asked the volunteer, and let `asked()` (`js/mod-me.js:319`) open `offerDialog()` prefilled with their pending offer (plus a **Withdraw** button). Trade-off: slightly richer modal, saves withdraw-then-reapply when they want to fix a service time or note.
     - *Option B:* Wording-only change (`"Asked"` → `"Offered"`). Trade-off: minimal code change, still requires withdraw + re-offer to edit.
   - **Affects:** `js/mod-me.js` (`renderServe()`, `asked()`), `js/i18n/rosters.js`.
   - **Rough effort:** Wording change (Option B) or small UI logic change (Option A).
   - **Roadmap:** Not covered in `docs/ROADMAP.md` (line 111 covers coordinator declines, not editing/clarity while waiting).

---

## Administrator steps

### Walkthrough: creating a roster for a service or a month, filling positions, handling declines, and telling people

1. **Creating a roster for a service or a month (`js/mod-settings.js:61-87` vs `js/mod-rosters.js`):**
   - **Major gap:** Dated `services` records (next 4/8/13 weeks of Sundays, or a special service date) are **not** created in **Rosters**. They live in **Settings → Church Services** (`renderServices()` in `js/mod-settings.js:61-87`).
   - By `js/access.js:29` and `js/mod-settings.js:659, 669`, a **Roster coordinator** (`appRole: 'rosters'`, `perms: ['people.basic', 'rosters.manage', 'rosters.view']`) **cannot open Settings at all**! Only an Administrator (or a Pastor with the `settings` tick) can add upcoming service dates.
   - Even for an Administrator, **Settings → Church Services → Every week** (`js/mod-settings.js:74-76`) has a single-service dropdown (`#sv-slot`). A church with 3 Sunday services (8am, 10am, 5pm) must repeat the form **3 separate times** to create one month of services, then navigate back to **Rosters**.
   - **Rosters → Services** (`js/mod-rosters.js:735-757`) only configures look, mood, communion pattern, and which departments/positions belong to each slot — it has no way to add dated Sundays to the calendar.
2. **Filling positions (`js/mod-rosters.js:443-544, 684-709, 1142-1206`):**
   - **Auto-fill (`autofill` / `keep`):** Previews dashed suggestions across all visible services (`inView()`), respecting `away` dates, `together`/`apart` groups, `frequency`, and `communion`. Clicking **Keep these and ask people** (`keep()` in `js/mod-rosters.js:1154`) saves them and calls `tell(kept, 'ask')`, sending **one grouped Message per person**.
   - **Manual fill (`+ Add someone` → `assignDialog()` → `pick()`):** Tapping **+ Add someone** (`js/mod-rosters.js:531`) opens `assignDialog()` (`js/mod-rosters.js:684`), which lists team members sorted **alphabetically** (not by fairness/last served) and marks everyone simply `Available` or `Not available`. Picking someone (`pick()` in `js/mod-rosters.js:1195`) **immediately saves and immediately sends a Message** (`tell([added], 'ask')`) — so manually filling 4 Sundays sends 4 separate Messages to the same volunteer and leaves no draft buffer. *(Note: `docs/ROADMAP.md` line 157 already plans Draft → Publish, and line 159 plans green/amber/red slot availability.)*
   - On a phone (`narrow()`), `phoneCols()` (`js/mod-rosters.js:266`) caps the matrix at **2–3 columns** and hides the `1 month` / `1 quarter` / `Fit my screen` buttons (`js/mod-rosters.js:481`).
3. **Handling someone who cannot serve (`reply()`, `slotDialog()`, `assignDialog()`):**
   - If a volunteer taps **Can't make it** in the app and has eligible cover on their team who sign in, `coverDialog()` (`js/mod-rosters.js:96`) lets them ask a peer (`serveSwaps`). Otherwise (or after asking), `tellDeclined()` (`js/mod-rosters.js:75`) sends a Message to `S.rosterTeam()` (Admins, Roster coordinators, and `rosterExtra`), **without** a direct link to jump to that service/position.
   - On the matrix, the declined chip stays grey (`status: 'declined'`) beside a new `+ Add someone` button (`js/mod-rosters.js:522, 531`). Clicking the declined chip opens `slotDialog()`, where **Change person** replaces and deletes the declined assignment (`S.remove` in `js/mod-rosters.js:1201`), losing the declined history, whereas clicking `+ Add someone` leaves the grey declined chip in the cell permanently unless manually removed.
   - If a coordinator manually marks a slot **Mark "can't make it"** in `slotDialog()` (`status` action in `js/mod-rosters.js:1180`), it does **not** trigger `tellDeclined()` or offer cover, unlike a volunteer declining.
4. **How people get the roster & telling them about changes (`tell()`, `untell()`, `cancelSave()`, `printDialog()`):**
   - Volunteers who can sign in get in-app **Messages** (`kind: 'roster'`) and see turns on **Me → Serving**.
   - Volunteers who **cannot sign in yet** (`!signsIn(pid)`) are silently skipped by `tell()`, `awayask`, and `cancelService()`. The coordinator only sees a toast count like `"3 can't sign in to Church & Trellis yet – reach them by email, WhatsApp or SMS"` (`toldText()` in `js/mod-rosters.js:70`) — **without naming who those 3 people are, what dates they were given, or their contact details**.
   - To share with non-app users or print for a noticeboard, the coordinator can open **Print** → **Download PDF** (`RosterPDF.make` in `js/roster-pdf.js`) or **Print**, which generates clean per-service A4 sheets.
   - If someone is taken off (`remove` in `js/mod-rosters.js:1183`), `untell()` smartly retracts unread messages or sends `"No longer needed"`. However, cancelling a service (`cancelDialog()` in `js/mod-rosters.js:424`) leaves `"Let the people serving know"` **unticked by default**, and changing communion (`setCommunion()`) sends no notice even if communion roles were affected.
   - On **Teams**, clicking `×` (`unskill` in `js/mod-rosters.js:1420`) removes a volunteer from a position **with no confirmation** and **leaves their upcoming assignments orphaned** on the roster.

### Suggestions (Administrator steps)

1. **Let Roster coordinators create upcoming service dates directly inside Rosters (and add all regular Sunday services in one tap)**
   - **Options & trade-offs:**
     - *Option A:* Add an **"Add upcoming services"** button/modal on **Rosters** (e.g. when viewing the end of the schedule or under `Rosters → Services`) with an **"All regular services"** tick-all option for 4/8/13 weeks, while keeping service-time/venue definitions in `Settings → Church Services`. Trade-off: Roster coordinators no longer get blocked waiting on an Administrator to generate dates, and multi-service churches avoid repeating the form 3 times. *Note:* would need a check on whether `firestore.rules` permits the `rosters` role to create `services` documents (not suggesting rule edits here, just flagging the dependency).
     - *Option B:* Keep date generation in `Settings → Church Services` (`js/mod-settings.js:74-76`) for Admins, but add an **"All regular services"** option there and a link from `Rosters` when no future services exist. Trade-off: no permission/logic change needed, but Roster coordinators still cannot generate dates themselves.
   - **Affects:** `js/mod-rosters.js` (`renderMatrix()` / `renderServices()`), `js/mod-settings.js` (`renderServices()`), and role permissions check.
   - **Rough effort:** New modal/UI control + logic/rules check for `rosters` role writing `services` (Option A) or small UI improvement in `Settings` (Option B).
   - **Roadmap:** Not covered in `docs/ROADMAP.md` Phase 3 or 4.

2. **Show *who* could not be reached in Messages (with their turns and copy/email/WhatsApp links)**
   - **Options & trade-offs:**
     - *Option A:* When `tell()`, `awaysend`, or `cancelSave()` finishes with `missed > 0`, show a dismissible summary box or modal listing the exact people who can't sign in, their assigned dates/positions, and one-tap **Copy text** / `mailto:` / `wa.me` links using contact details already in `people`. Trade-off: adds one extra dialog/banner only when people are missed, saving manual lookup in **People**.
     - *Option B:* Put a persistent `"Not on app yet"` badge/filter on the matrix legend so coordinators can view them anytime. Trade-off: less intrusive after sending, but takes extra clicks to gather each person's turns.
   - **Affects:** `js/mod-rosters.js` (`tell()`, `toldText()`, `tellService()`, `awaysend()`).
   - **Rough effort:** UI + small helper formatting turns per missed person (no backend/API needed; uses existing `people` and `assignments`).
   - **Roadmap:** Phase 3 lines 168–175 plan server/robot email and WhatsApp Business integration later; this is a zero-cost client-side bridge for today.

3. **Warn and clean up when removing a volunteer from a team (`unskill`) if they have upcoming turns**
   - **Options & trade-offs:**
     - *Option A:* Before `S.remove('skills', ...)` in `unskill()` (`js/mod-rosters.js:1420`), check if the person has upcoming `assignments` for that position; if so, ask in a confirmation modal whether to keep those turns or take them off (calling `untell()`). Trade-off: 1 extra confirmation tap when removing someone, prevents accidental clicks and orphaned roster slots.
     - *Option B:* Simply require `H.confirmBtn(el)` (two-tap confirm) on `unskill`. Trade-off: minimal code (1 line), prevents misclicks, though upcoming turns would still remain unless removed separately.
   - **Affects:** `js/mod-rosters.js` (`unskill()`).
   - **Rough effort:** Small logic + modal/confirm change.
   - **Roadmap:** Not covered in `docs/ROADMAP.md`.

4. **Sort `assignDialog()` candidates by fairness ("last served") and show when they last served**
   - **Options & trade-offs:**
     - *Option A:* Reuse `RosterCore` `lastServed` / `turnsIn` logic so `assignDialog()` (`js/mod-rosters.js:684`) sorts available volunteers longest-since-last-served first and shows `"Last served 5 weeks ago"` (or `"Hasn't served yet"`) on each row. Trade-off: alphabetical order changes to fairness order (easy to scan with browser find or a small filter), making manual gap-filling and replacement picks as fair as `autoFill`.
     - *Option B:* Keep alphabetical sort and only show `"Last served N weeks ago"` as hint text. Trade-off: predictable A–Z list for finding a specific person by name, while still surfacing fairness info.
   - **Affects:** `js/mod-rosters.js` (`assignDialog()`), `js/roster.js` (expose helper).
   - **Rough effort:** Small logic + UI change.
   - **Roadmap:** Complements Phase 3 line 159 (green/amber/red slot picker) and line 170 (suggesting free replacement).

5. **Add a direct roster link in `tellDeclined()` messages and tidy declined chips in cells**
   - **Options & trade-offs:**
     - *Option A:* Include the date or a `#/rosters` hint in `tellDeclined()` (`js/mod-rosters.js:75`), and add a quick `"Clear declined"` / `"Replace"` flow so replacing via `+ Add someone` optionally clears the grey declined chip once the slot is refilled. Trade-off: keeps declined chips out of the way after filling, while keeping audit history in the log.
     - *Option B:* Keep the grey declined chip visible until the service passes (current behaviour) and only add a `"View roster"` link/hint in the decline message. Trade-off: zero matrix logic change, coordinators still see at a glance who declined.
   - **Affects:** `js/mod-rosters.js` (`tellDeclined()`, `pick()` / `renderMatrix()`).
   - **Rough effort:** Small wording / UI change.
   - **Roadmap:** Not covered in `docs/ROADMAP.md`.

6. **Default "Let the people serving know" to checked (or show who is affected) when cancelling a service**
   - **Options & trade-offs:**
     - *Option A:* Pre-check `#cx-tell` in `cancelDialog()` (`js/mod-rosters.js:424`) when `canTell` is true, so volunteers aren't accidentally left thinking a cancelled service is still on. Trade-off: if an Admin is cancelling a placeholder service during setup, they have to untick it once.
     - *Option B:* Keep it unchecked, or auto-check only when at least 1 person has `accepted` a turn. Trade-off: avoids notifying people on an unconfirmed draft, while protecting confirmed volunteers.
   - **Affects:** `js/mod-rosters.js` (`cancelDialog()`).
   - **Rough effort:** 1-line UI/logic change.
   - **Roadmap:** Not covered in `docs/ROADMAP.md`.

---

## Further functionality

*(Scoped to small churches, using only data the app already holds — `people`, `families`, `teams`, `positions`, `skills`, `services`, `assignments`, `blockouts`, `groups`, `serveOffers`, `serveSwaps`, `messages` — and excluding items already planned in `docs/ROADMAP.md` Phase 3 & 4.)*

1. **Auto-fill one team or one Sunday at a time**
   - **What the change is:** Add an optional filter to **Fill the gaps for me** (`R.autoFill` in `js/roster.js:74`) — e.g. a small choice for **All teams** vs **One team** (such as Hospitality or Music), or filling a single service column from its `⋯` menu (`js/mod-rosters.js:496`).
   - **Options & trade-offs:**
     - *Option A:* Add `"Fill gaps for this service…"` in each service column's `⋯` menu and a team filter inside a small confirm popover for `"Fill the gaps for me"`. Trade-off: 1 extra tap when filling everything, huge help when only one team's roster is ready to plan.
     - *Option B:* Keep `"Fill the gaps for me"` as one click for everything, and only add `"Fill this service"` to the column `⋯` menu. Trade-off: zero extra taps on the main button.
   - **Affects:** `js/mod-rosters.js` (`renderMatrix()`, `autofill()`), `js/roster.js` (`autoFill()`).
   - **Rough effort:** Small logic + UI change.
   - **Roadmap:** Not covered in `docs/ROADMAP.md` (Phase 3 line 128–130 plans separate team-leader permissions later; this helps single coordinators right now).

2. **Filter or highlight a person on the Roster matrix**
   - **What the change is:** A small search/filter input in the matrix bar (`ro-bar` in `js/mod-rosters.js:480`) where picking a volunteer's name highlights all their chips across the visible Sundays (or filters to only the rows where they are serving).
   - **Options & trade-offs:**
     - *Option A:* Dim non-matching chips while keeping the full table layout. Trade-off: preserves context (you can still see who they serve alongside or their `together` family members) with minimal UI.
     - *Option B:* Filter rows to only positions where that person is serving. Trade-off: shorter table on large churches, hides empty slots.
   - **Affects:** `js/mod-rosters.js` (`renderMatrix()`), `css/hub.css`.
   - **Rough effort:** Small UI change (pure client-side filter over existing `assignments` and `people`).
   - **Roadmap:** Not covered in `docs/ROADMAP.md`.

3. **"Copy my upcoming dates" on `Me → Serving` (and on `Rosters` per volunteer)**
   - **What the change is:** Add a **Copy my dates** button beside **Print or download the roster** (`js/mod-me.js:151`) that copies a plain-text list of the volunteer's accepted/upcoming turns (`"Sun 13 Dec 10am · Reading\nSun 27 Dec 8am · Welcome"`) to the clipboard.
   - **Options & trade-offs:**
     - *Option A:* Plain text clipboard copy (`navigator.clipboard.writeText`). Trade-off: works everywhere with zero server/robot dependency, easy to paste into WhatsApp or a calendar note, though not a live syncing subscription.
     - *Option B:* Also generate a one-off `.ics` file download from the browser for those turns. Trade-off: opens directly in phone calendars without the server-side iCal feed, slightly more code.
   - **Affects:** `js/mod-me.js` (`renderServe()`).
   - **Rough effort:** Small UI change (uses existing `upcomingTurns()`).
   - **Roadmap:** Phase 3 line 169 plans a live robot-built calendar feed later; this gives volunteers an instant offline/client-side way to save or share their dates now.

4. **Re-apply / copy last month's or last week's pattern for a single service**
   - **What the change is:** When setting up a recurring or special service (or filling a blank Sunday manually), allow `"Copy crew from a previous service…"` from the service's `⋯` menu (`js/mod-rosters.js:496`), creating `pending` suggestions (or dashed preview) skipping anyone marked `away` on the new date.
   - **Options & trade-offs:**
     - *Option A:* Load copied assignments into `state.preview` (the same dashed preview used by `autoFill` in `js/mod-rosters.js:464`) so the coordinator reviews any `away` or `overcommitted` flashes before clicking **Keep these and ask people**. Trade-off: reuses existing preview UI, prevents accidental clashes, and lets small churches with fixed bands/teams repeat a pattern in two taps.
     - *Option B:* Save immediately as `pending` without preview. Trade-off: faster, but skips the overcommitment preview check.
   - **Affects:** `js/mod-rosters.js` (`renderMatrix()`, `state.preview`), `js/roster.js`.
   - **Rough effort:** Medium logic + UI change.
   - **Roadmap:** Phase 3 line 161 mentions "Rotating teams (A team / B team)"; copying a previous service's crew into preview is simpler and works immediately without creating named sub-teams.

5. **Per-department rostering mode: "Roster by team" vs "Roster individuals"**
   - **What the change is:** Give each department (currently called a "Team" in `teams`, e.g. *Music*, *Hospitality / Tea*, *Service Leading*) a **Rostering style** setting:
     - **Individuals (status quo / default):** Works exactly as today (e.g. *Tea*, *Welcomers*, *Readers*), where `autoFill()` picks individual volunteers by fairness, `frequency`, and `together`/`apart` groups.
     - **Rotating sub-teams / bands (e.g. "Roster by team"):** Ideal for *Music* (Band A, Band B, Band C), *Audio/Visual*, or *Kids Ministry* groups that rehearse and serve together as a unit.
   - **How this could work in detail:**
     1. **Naming & data model (important collision warning):** Because the app currently calls departments "Teams" (`teams`), calling the rotating units **"Bands / Sub-teams"** or **"Rota teams"** avoids confusing users with the department name. Also, the `crews` collection name is **already used** for *"Who's serving with you"* (`js/mod-rosters.js:143`), so sub-teams should live either on the department document itself (`team.subTeams: [{ id, name, order, times, members: [{ positionId, personId }] }]`) or in a new collection (e.g. `teamUnits`), **not** `crews`. Storing `rosteringMode: 'individual' | 'team'` and `subTeams` on `teams` means existing `teams` security rules work without adding a new collection.
     2. **One person in multiple sub-teams:** In a small church, one drummer or sound tech may serve in both Band A and Band B. Defining `members` as `[{ positionId, personId }]` inside each sub-team lets the same person appear in multiple bands (or even two positions across different bands) without duplicating their `skills` record.
     3. **Handling an away or clashing member (partial crew rule):** Unlike `together` groups with `strength: 'must'` (which skip the *entire* group if one member is away, `js/roster.js:185`), a rotating sub-team should **still be placed** when 1–2 members are away — unless its **lead/anchor position** (or a threshold) is unavailable. Away/clashing members simply leave their specific position as a visible **gap (`+ Add someone`)** labelled with who is missing (*"Band A — Drums needed (Sam is away)"*), so the coordinator can drop in a backup drummer without breaking the whole band.
     4. **Auto-fill order (`js/roster.js`, `autoFill()`):** Run **Roster-by-team departments before Individual departments** at each service. That way, if Sam plays guitar in Band A *and* is on the Tea roster, Band A keeps Sam at Music and the Tea roster simply picks another available person. Inside a team-mode department, pick the eligible sub-team (matching `slotOf(svc)`) whose `lastServed` date is oldest (fair rotation `A → B → C`). Every placed member still creates a normal `assignments` record (plus an optional `subTeamId`/`subTeamName` note in `reason`), so **Me → Serving**, **Messages**, **Days away**, **Serve swaps**, and **Print/PDF** all keep working unchanged!
     5. **Matrix UI (`js/mod-rosters.js`, `renderMatrix()`):** On a team-mode department header row (`<tr class="team-row">`), show a badge per Sunday column (e.g. `Band A`) with a one-click **"Assign / swap team…"** picker so a coordinator can place or swap an entire 5-person band in 2 taps instead of picking 5 people individually. Once placed, individual slots can still be adjusted (e.g. swapping out one sick singer).
     6. **Volunteer experience (`js/mod-me.js`):** Volunteers still offer for positions as today (`Where would you like to help?`), and the coordinator places them into Band A or Band B on `Rosters → Teams`. When someone in a band taps **Can't make it**, `coverDialog()` suggests eligible peers from the *other* bands or backup pool (`coverFor()` in `js/roster.js:425`).
   - **Options & trade-offs:**
     - *Option A (Full sub-teams stored on `teams` with auto-fill rotation + one-click matrix swap):* Cleanest UX for Music and Kids teams; handles partial availability gracefully; requires no new Firestore collection. Trade-off: adds sub-team setup UI on `Rosters → Teams` and rotation logic in `js/roster.js`.
     - *Option B (Lighter weight: named sub-team templates that pre-fill `state.preview` manually, without `autoFill` rotation):* Much simpler to build (UI-only in `js/mod-rosters.js`), lets coordinators click *"Place Band A"* on a Sunday column. Trade-off: `Fill the gaps for me` still fills individuals rather than rotating bands automatically.
   - **Affects:** `js/mod-rosters.js` (`renderTeams()`, `renderMatrix()`, `slotDialog()`), `js/roster.js` (`autoFill()`), `js/mod-me.js` (`renderServe()` badge/label), `js/i18n/rosters.js`.
   - **Rough effort:** Medium–Large logic + UI change (Option A) or Medium UI-only change (Option B).
   - **Roadmap:** Directly expands `docs/ROADMAP.md` Phase 3 line 161 (*"Rotating teams (A team / B team, bands taking turns): roster a whole team at once"*) by making it a **per-department choice** alongside individual rostering.

6. **Position clashes vs. permissible double-ups at the same service**
   - **Current code behaviour (checked):** There is **no** option today for an administrator to say which positions clash or which can be combined at one service. Currently **every** second position at the same service is treated as a hard block:
     - `autoFill()` (`js/roster.js:114`) blocks anyone already assigned to that `serviceId` (`'already serving at this service'`).
     - Manual **+ Add someone** (`assignDialog()` in `js/mod-rosters.js:690`) hard-disables (`disabled`) anyone already serving at that service (`'Already serving that day'`), so a coordinator cannot even assign a compatible second role manually on a thin Sunday.
     - `coverFor()` (`js/roster.js:428`) excludes anyone already on that service, and `overcommitted()` (`js/roster.js:232`) flags any non-staff volunteer with > 1 job at the same service (`'Rostered for two jobs at the same service'`).
     - `docs/ROADMAP.md` (lines 134–135 and 163) mentions flagging *"a clashing pair of positions"* and notes *"questions still to ask the owner"*, without a design yet.
   - **How this could work (suggestions for Claude):**
     1. **Avoid an $N \times N$ pair grid:** A church with 20 positions has 190 pairs. Instead of forcing coordinators to configure 190 combinations, offer one of two simple models:
        - **Time/place tags per position (zero-grid approach):** Each position gets a simple tag in **Rosters → Teams** (e.g. *Before service* like Welcomer, *Whole service in sanctuary* like Sound or Music, *One slot during service* like Reader or Prayers, *Communion*, *After service* like Tea, *Separate room* like Creche or Kids). Two positions automatically **clash** if both occupy the whole service, one is in a separate room during the service, or both happen in the same exclusive window (e.g. two separate *Whole service* jobs) — while *Before* + *Reader* + *Communion* + *Tea* are automatically compatible. Keep an optional *"Also clashes with…"* override per position for edge cases (e.g. *Music* clashing with *Sound* even if tagged differently).
        - **Explicit "Clashes with…" / "Can double up" lists per position (symmetric):** Under each position's settings on **Rosters → Teams**, let the coordinator pick either *"Can't do at the same service as…"* (e.g. tick *Sound* ↔ *Creche*, or whole departments like *Children*), or choose a church-wide default (*"One job per service unless allowed"* vs *"Allow compatible pairs except where marked as clashing"*). Keep a sensible cap (e.g. max 2 jobs per service) so no one gets overloaded.
     2. **One-off Sunday / service exceptions (manual override in `assignDialog()`):** Even when a church normally keeps people to 1 job per service, a thin holiday Sunday or special service often requires someone to read *and* make tea (or cover two compatible spots). In `assignDialog()` (`js/mod-rosters.js:690`), stop hard-disabling people who are already serving there; instead split candidates cleanly (matching `docs/ROADMAP.md:159`'s green / amber / red list):
        - **Green:** Free that service.
        - **Amber (selectable):** Already serving in a **compatible** role (e.g. *"Serving as Reader — compatible"*), or already serving when no clash rule forbids it — coordinator can tap to assign for that particular Sunday.
        - **Red (blocked or requires explicit confirm):** Clashing role (e.g. *"Clashes with Sound Desk"*), away, or kept apart.
     3. **`autoFill()` two-pass priority (`js/roster.js`):** Always place completely **free** volunteers first (by giving anyone already holding 1 job at `svc.id` a score penalty or running compatible double-ups in a second pass only when a slot would otherwise stay empty). That way `autoFill()` never doubles someone up unnecessarily, yet still fills compatible gaps on small-church Sundays.
     4. **`overcommitted()` & `R.check()` (`js/roster.js`):** Update `overcommitted()` (`js/roster.js:232`) so two **compatible** jobs at one service do not flash as overcommitted (unless exceeding the cap, e.g. > 2 jobs), while `R.check()` (`js/roster.js:255`) raises a clear red warning if a manual edit puts someone on two **clashing** positions.
     5. **Volunteer opt-out (`Me → Serving`):** Optional small preference on a volunteer's profile/serving page (*"Prefer at most 1 job per Sunday"*), so someone who finds double-duty stressful isn't auto-filled into two roles even if compatible.
   - **Options & trade-offs:**
     - *Option A (Immediate small step — manual override only):* Change `assignDialog()` (`js/mod-rosters.js:690`) so already-serving volunteers are shown with an amber warning instead of `disabled`, and let `overcommitted()` distinguish > 2 jobs or keep the subtle warning. Zero new setup screens, immediately unblocks particular-Sunday exceptions, while `autoFill()` stays 1 job per service.
     - *Option B (Time/place tags + optional clash overrides):* Very fast setup (1 tag per position instead of 190 pairs), lets `autoFill()` safely fill compatible pairs when needed, and powers green/amber/red warnings in `assignDialog()`. Trade-off: adds one tag field on positions and clash logic in `js/roster.js`.
     - *Option C (Explicit symmetric clash/compatible picker per position):* Maximum control for churches with unusual overlaps, at the cost of more clicks during setup.
   - **Affects:** `js/roster.js` (`autoFill()`, `blocker()`, `overcommitted()`, `check()`, `coverFor()`), `js/mod-rosters.js` (`assignDialog()`, `renderTeams()`, `newpos()`, position edit modal), optionally `js/mod-me.js` (volunteer preference).
   - **Rough effort:** Tiny UI/logic change (Option A) or Medium logic + UI change (Options B/C).
   - **Roadmap:** Directly answers and extends `docs/ROADMAP.md` Phase 3 lines 134–135, 159, and 163 (*"Position clashes – already noted above; questions still to ask the owner"*).

---

## Red flags and traps to watch for

1. **Frequency choices disagree across three screens:** `Me → Serving` (`js/mod-me.js:12`) and `Rosters → Teams` (`js/mod-rosters.js:7`) offer `['weekly', 'monthly', 'quarterly', 'emergency']` (default `weekly`, missing `fortnightly`), even though `offeryes` (`js/mod-rosters.js:1405`) falls back to `'fortnightly'` and `js/roster.js:32` supports it. Meanwhile, `People → Edit volunteering` (`js/people/profile.js:324`) offers `['weekly', 'fortnightly', 'monthly', 'occasional']` (default `fortnightly`, missing `quarterly` and `emergency`). Align one shared list across all three dialogs.
2. **Existing `crews` collection name collision:** `crews` is already used by *"Who's serving with you"* (`js/mod-rosters.js:143-159`, `crews/{serviceId}`). Do **not** use `crews` as a new collection name for rotating bands/sub-teams; store sub-teams on `teams` or use a distinct name.
3. **Roster coordinators cannot create dated services:** Generating upcoming Sunday dates or special service dates lives in `Settings → Church Services` (`js/mod-settings.js:61-87`), which requires `settings.manage` (`js/mod-settings.js:659`). A `rosters`-role coordinator (`js/access.js:29`) cannot open Settings. Moving date creation into **Rosters** requires checking `firestore.rules` to ensure `rosters` can write `services`.
4. **`unskill` removes a volunteer with no confirmation and leaves orphaned turns:** Clicking `×` on **Rosters → Teams** (`js/mod-rosters.js:1420`) deletes `skills` immediately with no confirmation and leaves upcoming `assignments` on the roster.
5. **Cancelling a service defaults to *not* telling volunteers:** `#cx-tell` (*"Let the people serving know"*) in `cancelDialog()` (`js/mod-rosters.js:424`) starts unchecked.
6. **Skipped non-app users and manual message bursts:** `tell()`, `tellService()`, and `awaysend()` skip anyone who can't sign in yet and only report a count (`toldText()` in `js/mod-rosters.js:70`) without naming who was missed. Manual `pick()` (`js/mod-rosters.js:1195-1200`) also sends an immediate Message per click instead of batching until **Draft → Publish** (`docs/ROADMAP.md:157`) is built.
7. **Help vs. demo banner wording:** `docs/help/getting-started.md:249-250` still says *"Changes stay in your browser"*, whereas the `0.138.1` demo banner (`js/app.js:571`) says *"Demo mode — any changes will not be saved."*

---

## Needs checking

- **Firestore security rules for `services` (`firestore.rules`):** I did not read or propose changes to `firestore.rules` (per review instructions). Before implementing Administrator Suggestion 1 (allowing a `rosters`-role coordinator to add dated `services` inside **Rosters**), check whether `firestore.rules` currently restricts creating `services` documents to `admin` / `settings` only.
- **Individual mobile tap targets & CSS breakpoints (`css/hub.css`):** I read `js/mod-rosters.js` (`narrow()`, `phoneCols()`) and `js/mod-me.js`, but did not inspect `css/hub.css` roster styles or test the live screens in a phone viewport, so exact visual wrapping on 320px–375px screens should be checked directly in the browser.
- **In-app `Messages` screen (`js/mod-messages.js` / `js/messages.js`):** I checked how `js/mod-rosters.js` creates `Msg.rosterNote(...)` messages (`tell`, `untell`, `askSwap`, `tellDeclined`), but did not read `js/mod-messages.js` end-to-end to check how volunteers reply to roster messages directly from the **Messages** inbox vs **Me → Serving**.
