# Church & Trellis – roadmap

Status key: 🟡 in progress · ⬜ planned. Only work still to do is listed here; finished work moves to `docs/CHANGELOG.md` (no need to read it).

## Urgent

## Phase 1 – Foundation 🟡 – built and live (pre-release v0.1.0, 25 Oct 2026); church trial and Leave Manager import next

**Church to do – setup**
- 🟡 Tidy Privacy (Information Officer name had a placeholder – fixed in code for future setups), record own consent, approve privacy notice, register the Information Officer
- ⬜ Confirm step 8 (key restricted to the website) is done
- ⬜ Switch on Email link sign-in in Firebase (Authentication → Sign-in method → Email/Password → both switches)
- ⬜ Settings → Access and roles – choose what each role sees (name only until you do), and ask people to renew their Contact details consent under the new wording
- ⬜ Choose the Care groups ticks in Settings → Access and roles, and click **Record that they agreed** for existing Church Partners if it appears
- ⬜ Re-publish the database rules after 0.102 (people may note their first sign-in) – or let the "Publish database rules" workflow do it
- ⬜ Decide: Play Store account, organisation or personal (docs/PLAY-STORE.md); then Claude adds the app bundle (.aab) to the Android build
- ⬜ Android app setup (docs/ANDROID.md): keep ChurchHub-ANDROID_KEYSTORE.txt safe and add it as the secret, build, optional Google sign-in (Web client ID), try it, send the link
- ⬜ Set up the robot (docs/ELVANTO-ROBOT.md steps 1–5), switch over with step 6
- ⬜ Re-publish the database rules (FIREBASE-SETUP step 7) after 0.69 – Archive security fixes (or let the "Publish database rules" workflow do it)
- ⬜ Before releasing to other churches: translate the 21 extra languages in one go (`docs/RELEASE.md`; Home counts what is waiting)
- ⬜ Decide what, if anything, should show the Rector the reminders log (`turnReminders`) and the month's SMS count (`smsUse`). Both were opened to the Rector in 0.156.2 because the church asked for everything a Roster coordinator sees, but no page in the app reads either from the database today (Settings → Reminders takes the SMS count from `robotStatus`), so the two rules grant a permission nothing uses – about 54 of the 188 compiled bytes. Either give them a screen, or take the two `|| rector()` back and win the bytes
- ⬜ Volunteering translations: the isiZulu, isiXhosa and Sesotho lines added in 0.156.2 are AI drafts – a fluent speaker to read them (`docs/architecture/handover/departments-fluent-review.md` has the others)
- ⬜ Fluent speakers check the isiZulu and isiXhosa (js/i18n/*.js – one line per text); then decide whether to translate staff screens too

**Church to do – people and Leave**
- ⬜ Remove the first Elvanto import (Import page), re-export (fewer columns), import again and check
- ⬜ Check the parents/guardians of each child (Home to-do)
- ⬜ Fill in Leave → Settings (terms, allowances) and mark staff; try Leave alongside the old Leave Manager
- ⬜ Trial the Leave Manager import, compare balances, then re-import at switch-over and retire Leave Manager (archive the sheet)
- ⬜ Leave Manager check (0.160.9, merged; says so when it is waiting since 0.162.3): the owner shares the Sheet with the service account as a Viewer, confirms the
  secrets `LEAVE_SHEET_ROBOT_KEY` and `LEAVE_SHEET_ID`, an Administrator opens Church & Trellis once (so the robot's card is written), then **Run workflow**
  on **Leave Manager check**; once the noise level is known, consider flagging different dates, status or balances for matched bookings. Retire it at
  switch-over (`docs/ELVANTO-ROBOT.md` step 6)
- ⬜ Check the “lost on 1 February” rule (no carry-over) against the Basic Conditions of Employment Act with a labour adviser

**Going live**
- ⬜ Trial with 2–3 staff and made-up people; Information Officer approves privacy notice (mention sign-in accounts are held by Google outside SA) and accepts Google's data processing terms
- ⬜ Then: import real people from Elvanto (Import) and give access

**Decide**
- ⬜ Should Church Partners who aren't staff stop receiving colleagues' away dates at all (now hidden on screen only)?

**Who can see what, in one place** – built (0.96.2 `js/access.js`, 0.100.0 Settings → Access and roles). Still to do:
- ⬜ Decide what "Ministry roles the church uses" (Settings → Terminology) should do – it is saved but nothing uses it yet
  (e.g. offer those names as staff job titles, or remove it)
- ⬜ Later: choose keepers, librarians and the church secretary on the Access and roles page itself (today: each where the job is done)

- 🟡 **Saving changes offline, sent when back online** (`docs/OFFLINE-SAVING-PLAN.md`; decided 1 Dec 2026): box-by-box merge, asking only
  when two people changed the same box; a "shared or public computer" tick box at sign-in. Stage 1 (everyday things) in 0.127.0;
  ⬜ stage 2 (staff editing people, households, rosters, services, groups); ⬜ stage 3 (the rest that can wait)
- 🟡 **No more version clashes** (`claude/no-version-clashes-design.md`): 2a, the version and the fingerprints made at publishing, built 23 Dec 2026 (`docs/PUBLISHING.md`).
  ⬜ 2b: each pull request writes its changelog line and its What's new line in small files of its own; ⬜ 2c: the weekly release (raises the middle number, gathers the lines,
  does the brochures, slides and setup tool once). ⬜ Once open branches have been brought up to date: take "For the next few days" out of `CLAUDE.md`, `AGENTS.md` and
  `.github/copilot-instructions.md`. ⬜ Limit the workflows that also start on a merge in a church's own copy (the notebook sync, the thread gate, the tests) to the main repository – never `publish.yml`.
**Later (if wanted)**
- ⬜ Leave: other countries' public holidays (Leave still uses South Africa's); Elvanto calendar events for staff leave (Leave Manager's optional extra, needs an Elvanto API key)
- ⬜ Leave Manager features still not in Church & Trellis (rechecked 5 Nov 2026; the wallchart, calendar, year planner, reports,
  payroll, Dashboard, cover rules, stand-in, Change and the email prompts were added in 0.16–0.19, dark mode in 0.37.0): emails sent
  automatically (today they open ready to send) and approving from the email without signing in; a leave History page
  (the audit log has the events); holidays and school terms updating themselves; the Google Calendar mirror; the Google
  Form; help videos.
- ⬜ Languages: translations checked by fluent speakers; church wording in the other languages too
- ⬜ Chinese (Simplified, Traditional) and Japanese: add back once translated with the church meaning (Leave, Pastoral notes,
  Household, Rosters, Care groups…) and checked by a speaker; the earlier files are in the history at 0.10.0 (js/lang/zh-Hans.js,
  zh-Hant.js, ja.js). Put "Asia" back in the language list (js/i18n.js) and in tests/app/care.js.

## Phase 2 – People and pastoral care
Members see their own family (and give consent for their children), smart lists (leave out people who have died), follow-up workflows (newcomer "connect" form starts them), birthdays and key-date reminders, background-check tracking, forms, members updating their own details (with approval).
- ⬜ **Fix: a membership applicant should not see "withdraw"** (noted 5 Dec 2026): someone applying for membership should not be offered an option to withdraw their application. Check first what the membership application screen offers and who may change an application's status.
- ⬜ **Fix: Pastoral notes label** (noted 4 Dec 2026): on a person's page, "Ministers only · views are logged" sits beside the Pastoral notes heading and wraps awkwardly on a phone. Move it below the heading, as "Administrators and Ministers" sits under Church office notes. Check other sections with a lock label too.
- ⬜ **Drag and drop a photo onto a person's profile** (noted 4 Dec 2026): drag a photo from the computer, or drop it, to set someone's photo, instead of only using the upload button. Check first how the current photo upload on a person's page works (`js/people/profile.js`) and who may change a photo under the people rules.
- ⬜ **Membership application: a form at their own pace** (noted 5 Dec 2026): when someone applies for membership, they are prompted to fill in a form at their leisure, with a note that the application is only considered once the form is submitted. They are reminded until the form is done; once it is submitted, the pastors, the secretary and the council are told about the application. Check first how the membership application and its form are stored today.
- ⬜ **Membership: accepted into membership** (noted 5 Dec 2026): when someone is accepted, they are notified on their profile, and a reminder goes to the Rector and the Council until they have received their certificate. Check first how acceptance and certificates are recorded.
- ⬜ **Templates in Settings** (noted 5 Dec 2026): one place in Settings that shows every template – certificates, membership forms and membership update letters – and lets an Administrator edit each one. Check first where these templates are kept today.
- ⬜ **January renewal reminder** (noted 5 Dec 2026): an Administrator can send a reminder in January to all Church Partners asking them to renew their membership and check their personal details. Check first how membership renewal is recorded.
- ⬜ **Add a person: ask about another family member** (noted 5 Dec 2026): after someone is added, ask whether there is another family member to add. If yes, default the relevant fields from the person just added, such as surname and address, so the second person takes little typing. Check first how Add / Edit details and households work today (`js/people/edit.js`, `js/people/households.js`).
- ⬜ **Households: switch the names around** (noted 5 Dec 2026): in a household, an option to swap the order of the names, so it can read either "Jack and Ann" or "Ann and Jack". Check first how a household's name is built and whether the order is stored anywhere.
- ⬜ **Names from a photo – follow-ups** (0.106.0 built Events → From a sheet, People → From a photo and the microphone):
  record consent from a visitor card in the same step (Consent → Paper connect card); decide whether Roster coordinators and
  Children's ministry may add someone new to People when registering them for an event (the rules allow Administrators and
  Pastors only); try the same reading for attendance registers and Midweek Group sign-up sheets; share a photo straight from
  Google Photos to Church & Trellis (Share → Church & Trellis: a web share target, and an intent filter in the Android app).
- ⬜ Save searches as smart lists; use them for emails and SMS
- ⬜ Partnership applications: an email to Administrators and Pastors when one arrives, as well as the message in Messages (needs a Firebase function); apply without an account yet (email link first); print badges from the Android app
- ⬜ Ask in your own words: more kinds of questions (leave, care and midweek groups, messages), and save an asked question as a smart list
- ⬜ **Pastoral care and visits – one system** (design 10 Dec 2026: `docs/PASTORAL-VISITS-PLAN.md`; build order and prompts in the project
  document `claude/pastoral-visits-build-prompts.md`). The Care board, the Seriously ill list, Visit notes and Pastoral visits are one
  set of records: the **care list** (care levels 1 to 4, where the person is, named visitors, consent, next visit due), **visits** with a
  note the writer chooses who may read, **needs** with a person responsible and a done-by date, **"Someone is unwell"** from anyone signed
  in, dates that make follow-ups (an operation, a discharge, a death), the **communion round**, each visitor's **monthly return** and
  safeguarding dates, reminders in Messages and by email (initials only, no health details), and reports from totals. The church's paper
  pilot starts 1 March 2027.
  - Steps 1 to 4 are done and on `main` (the design, pull request 524; the data layer and rules, 0.146.9 and 0.147.1, pull request 525;
    "declined" tied to consent, 0.148.1 and 0.148.2): see `docs/CHANGELOG.md`. Rules 219,683 bytes; this module 24,699 of 24,700.
  - ⬜ **The rules do not publish themselves** (owner, then the Architect): since 0.147.1 "Publish database rules" has failed (the live
    rules are 0.147.0's). The real reason, first shown 11 Dec 2026 (run 48848747937, now printed by the workflow itself whenever a
    release is refused): `400 ... Total size of compiled executables must be smaller than 256000 bytes (actual: 260373 bytes).`
    The `409 ... already exists` before it was firebase-tools hiding this; 0.149.1 (the console's null errors) and 0.149.2 (functions
    off the database level) fixed real problems on the way, but not this one. Comments and spacing don't count, code does: estimated
    from tokens (`node tools/rules-size.mjs`; 48,450 tokens made 260,373 bytes). **0.149.3** writes checks that were written out word
    for word in many places once, as shared helpers (`okStr` 53 places, `onlyKeys` 39, `keysOnly` 29, `okReqStr` 16, `okLen` 16,
    `pettyNoOks` 5, and the existing `manager()` 39 and `churchSettings()` 4), never inside Messages, Pastoral care, settings or the
    reminder robot's records, nor anything they call (their rule steps stay as they were): 46,094 tokens, about 247,700 bytes.
    `node tools/rules-size.mjs --check <(git show 11a3198:firestore.rules) firestore.rules` proves every helper stands for exactly the
    text it replaced. The test is the publish run after the merge ("released rules firestore.rules to cloud.firestore"); if refused,
    it prints the new "actual" figure. **Pastoral care must not be switched on at a real church until the rules on `main` are live.**
  - ⬜ **The rules are at Firebase's ceiling** (the Architect's plan: `docs/architecture/handover/rules-room-plan.md`; every later rules
    change reads its sections 5 and 6 first). **True size, second reading (12 Dec 2026, after step 1 part B): 242,282** of Firebase's
    256,000 compiled bytes (form V1; there is no V2), so 13,718 bytes of real room (the first reading was 247,075). The estimate says 242,789 (0.21% high; the test stopped at 250,000 then, so 7,211 of room under the test; it stops at 247,000 since 0.160.18). The steps:
    1. **The true size, and room for D3** (`rules-room-1`; Opus, high; the Architect reads part B). Part A (`rules-room-1a`, no rule
       changed): the publish robot prints the true compiled size after each publish, "Rules size" reads it on demand,
       `node tools/rules-size.mjs --parts` reports each part, and two more watched paths (L, a petty cash spend; M, a Community board
       notice). **Part A is done** (pull request 545). **Part B is done** (`rules-room-1b`, 0.152.1, pull request 547; the Architect's read: project document
       `claude/rules-room-1b-read-fable.md`): 46,101 tokens to 45,178, 86 functions on the database level (was 92). The publish run
       released it (ruleset `f561264f-db79-4705-a8ed-db1088624404`): **4,793 true bytes saved for 923 tokens, 5.19 for each token
       removed** (the whole file is 5.363 a token). **Step 1 is finished, and D3 may start** (allowed 1,300 bytes).
    2. ✅ **D3**, the Seriously ill list's own small record: **done** (designed 12 Dec 2026, `docs/architecture/handover/d3-ill-list-design.md`;
       2b rules and data 0.156.3, pull request 577; 2d the screens 0.156.5, branch `rules-room-2-d3-screens`; 2c, the Architect's read, is still to do).
       Tokens 45,213 to 45,432, Pastoral care 35,866 to 37,043 bytes. Owner's answers 12 Dec 2026: visits kept as today, the list shows the care level with Urgent first.
    3. **The lab**: a check on every pull request that changes the rules, released there for real with the true size printed (Sonnet, medium).
       Done 15 Dec 2026: the lab project `church-trellis-rules-lab` has its own key (`FIREBASE_LAB_KEY`), the workflow
       `.github/workflows/rules-lab.yml` ran on pull request 572 and printed the true compiled size (242,469 bytes, the same as the live rules),
       Details: project document `claude/rules-lab-setup-guide.md`. "Rules lab" is also in "Protect main"'s required checks (owner, 16 Dec 2026), so it blocks a merge.
    4. **What is waiting**, each within its allowance: the Library's final lock, tasks 012 and 011, push notifications step 1, the care
       reminders by email (Opus; the Architect reads each).
    5. **One shape for notes** in Messages, then petty cash entries (the Architect designs; Opus, high). Designed 17 Dec 2026
       (`docs/architecture/handover/one-shape-notes-design.md`). **Step 1 built** (0.158.4, branch `one-shape-notes-1`, read by the
       Architect, N1r: safe): the repeated checks in Messages, the reminder records and Pastoral care written once – nothing decides
       differently. 45,835 tokens (246,320 estimated) to 45,273 (243,300); true size from the Rules lab 243,220 bytes (245,865 after PR 590);
       Messages 45 functions to 44; the database level stays at 86. Rule steps: A 820 as on `main`; B to K up 0 to 12; new paths
       O 892 (a pastoral care "help" note, the fourth on one sign-in: 886 on `main`, the closest of all to the tool's 900), P 671, Q 353.
       Status: project document `claude/one-shape-notes-1-status.md`. **Step 2a built** (0.158.5, branch `one-shape-notes-2a`, no rule
       changes): own roster and event reminders, a leader's "still to answer", the two Office notices and Petty cash's notes are worked
       out on the reader's phone (`js/notes.js`); own reminders are no longer written. Status: `claude/one-shape-notes-2a-status.md`.
       Teams T2 built (0.158.6, branch `teams-data`; the rules now about 246,739 bytes estimated); T3d merged (0.158.8); T4 screens part A built
       (0.159.0: the Teams strip, New team, Me → Serving, Serve, a person's page); T5 screens part B built (0.159.1: a team on a date in one tap,
       teams on the roster, the leader's page and the printed roster, "with {team}" in messages). T7 (help, 0.159.3) built.
       **Step 2b built** (0.159.4, branch `one-shape-notes-2b`; the owner confirmed no phone on a copy older than 0.158.5): the rules for
       those notes removed (own reminders, the Office labels, Petty cash's seven), and the app no longer writes the Office and Petty cash
       notes. 45,913 tokens (246,739 estimated) to 44,959 (241,612), exactly the design's −954. Waiting for the Architect's read (N2br).
       Status: `claude/one-shape-notes-2b-status.md`.
    6. **Round 3** (`rules-room-3`, 0.160.18, step R1 of `claude/rules-room-3-plan-fable.md`; built 22 Dec 2026, waiting for the Architect's
       read, R2): eleven repeated checks written once, nothing decides differently. 45,596 tokens to 44,549; true size (Rules lab)
       245,210 bytes to 237,744 (7,466 saved, 7.13 for each token), so 9,256 left under 247,000. Rule steps A to W as on `main`.
       Guards now: 247,000 by the estimate (our stop sign, was 250,000) and 100 functions on the database level (was 92; 95 used).
       Step B1b (0.161.0) used 2,808 bytes of it: true size 240,552, 6,448 left. Step B1c (0.162.0) used 1,727 bytes: true size
       242,279, 4,721 left. Rule steps: SA 701 (was 545), SC 725, the new SD 754; everything else as it was.
    7. **Service planning, lean**: outline, songs, readers, each designed to its allowance.
    **Three more writes are watched since 22 Dec 2026** (`rule-steps-open-paths`, the fourth on one sign-in): X, a petty cash spend sent
    with its slip, 850 steps; Y, a Keeper approving a transfer between tins, 880; Z, posting a Library review, 713 (the tool stops above 900).
    **"Is this one of us?" asked more simply** (`shared-sign-in-steps`, 0.162.4, step S1 of `claude/library-hide-steps-design-fable.md` and S1b,
    the fix after the Architect's first read; built 23 Dec 2026, waiting for the second read): `isMe` and `meIn` open the access entry at
    most twice (it was up to seven and eight times), a review's score is read once instead of twice (`moved`), and "have I reviewed this
    yet?" is asked first. `meIn` keeps `in`, one id at a time, because that is how Firebase's live service is known to prove a list a person
    asks for (`array-contains`). The same answers; refused before at 1,000 steps, now allowed: the fourth person on one sign-in hiding a
    review, any of four attendees on one sign-in looking for their own review before it exists (so none of them could post a first one), a
    Pastor with the "people" tick on a sign-in of four deleting the review of someone who has left, and the fourth person saving the Library
    checks note. 45,491 tokens to 45,414; true size (Rules lab) 242,279 bytes to 242,000, 5,000 left under 247,000. Rule steps before and
    after: A 802, B 749, C 497, D 371, E 144, F 389, G 150, H 168, I, J and K 449, L 611, P 659, Q 353, R 611, S 725, SA 701, SD 754, X 850 and Y 880
    the same; M 617 to 497, N 359 to 240, O 892 to 659, SB 473 to 353, SC 725 to 605, T 341 to 246, U 760 to 641, V 737 to 497, W 401 to 281,
    Z 713 to 539; new LA (the fourth person hides a review) 671; measured once: the Pastor's delete 743, and the Library checks note
    saved by the fourth person **910, over our own line of 900** (Firebase refuses at 1,000). The closest watched path is now Y (880), then X (850).
    ⬜ **The Library checks note at 910 steps**: the Architect decides whether its rule is made cheaper.
    ⬜ **`list.hasAny(also())` in `meIn`** would save 57 tokens (about 250 to 300 bytes); it passes the emulator, but it may be used only once
    Firebase's live service has been shown to prove a list asked for with `array-contains` that way.
    **The 1,000 steps are counted for each record of a write, not for the write as a whole**: a path's figure is that of its one padded record.
  - ⬜ **Left by the data layer for later steps:** a referral or a need's tick waiting offline (a visit does); a helper's own "the day
    before" reminder in Messages (they get the email and the "asked to help" message); a released safeguarding note whose visit is
    already deleted is never found again (the release screen should delete it); a pastor's clean-up should also ask for flags dealt
    with and past their date, and a concern contact's clean-up delete the note with its flag; after 5 years the clean-up reads more
    each day (look again then). Notes 2 to 4 of `claude/visits-data-second-read-merged-fable.md`.
  - ⬜ **Paper list: someone reopened from its summary has no "Last visited" recorded** (0.156.1): a row refused because their care was closed is
    reported, and reopening them afterwards does not record that row's paper visit. Small; the pastor can record the visit by hand.
  - ⬜ **The monthly return counts only the visits a visitor recorded themselves** (0.150.1, `Store.careMyCounts`): a visit someone else
    recorded with them named in `by` is not counted. Asking for those too (`by` array-contains, with the month) may need an index the
    church makes by hand: look at it with the Architect if visitors often go in pairs.
  - ⬜ **A reminder for people on the Seriously ill list who have died or left** (the owner's answer to D3, 12 Dec 2026: "comes later"; not designed): the list is made from the entries, so someone whose care was not closed stays on it until a pastor or the coordinator closes it.
  - ⬜ **The communion round: an empty round made too early cannot be made again** (from the Architect's read of pull request 569; not built):
    if **Make this month's list** is pressed before the care list has arrived on the phone, an empty round is made and cannot be made
    again that month. Let a round with no people and no ticks be made again (`Store.roundMake` and its one button).
  - ⬜ **Reports: two counts to be checked by the Architect** (from the read of pull request 569; read, not tried): "Left the care list" is
    counted from the phone's list, which holds only open entries, so on the live app it is always 0; and a month whose counts cannot be
    read is prepared as zero visits.
  - ⬜ **Someone who has died or left stays on the care list until their care is closed** (found by the D3 design, 12 Dec 2026; a later
    small step if the owner agrees: design section 11, question 3): nothing closes an entry by itself, and an Administrator who records
    a death cannot see the care list. The pastors' and the coordinator's Home could say how many people on the care list are marked as
    having died or left, and offer to close their care.
  - ⬜ **Notes fetched without a copy on the phone** (decision D4): a note someone opens stays in their phone's offline copy until they sign
    out, as every private record does today. Fetch notes so that no copy is kept (and say so in POPIA).
  - ⬜ **Left from step 6** (Opus; `visits-screens-opus.md` items 13–17): Count again for the coordinator, keeping the Council report's three boxes and the fuel figure, `careTally/last` keyed by `familyId`, a way in for Council members.
  - ⬜ **Yearly reminder for pastors about what is kept for safeguarding** (plan section 10; found 16 Dec 2026 while writing the Keep for safeguarding tooltip): the plan says the pastors are reminded once a year to look at what is held. Nothing sends it yet, so the screens do not promise it. Build it (a Church health line or a Messages note, counts only) and then add the sentence back to the tooltip and `docs/help/pastoral-care.md`.
  - ⬜ **Pastoral care: the Dates section and Record a visit's follow-up rows** (owner may ask for the same chips-and-calendar-button treatment as What they need; Record a visit's follow-up still uses the old `.v-need` row).
  - ⬜ **Pastoral care: should Add from the paper list be on the page too?** (asked in the pull request for `care-entry-screens`; it is still under ☰.)
  - ⬜ **Pastoral care's browser tests are unsteady on GitHub** (Sonnet, medium): in Browser D, "would now visit 7 people" and "naming a visitor who already has six people shows a gentle warning" each failed once on 12 Dec 2026 and passed on a re-run, on pull requests that don't touch Pastoral care. Make the tests in `tests/app/visits.js` wait for their data, as `1bddcc6` did for one of them.
  - ⬜ **Check whether Messages can show a late *tomorrow* reminder** (Sonnet): the email robot no longer sends "You are helping tomorrow"
    or "Please pray and make contact tomorrow" late (V1); Messages keep 7 days – can each person's own app (`Store.careTick`,
    `Visits.remindersFor`) still show one on a later day?
  - ⬜ **L1 – the church's timetable names at most 30 people** (`churchSchedule`, `js/visits.js`): in a church with many communion
    assistants, those past the 30th get no "communion round" email, silently. The people told about concerns and referrals come first,
    so they are never cut.
  - ⬜ **L2 – the pastoral care reminders switch shows "Saved" even if the database refuses it** (`Store.setSettings` returns nothing; see
    also the next line but one). The switch shows its true state when the page redraws.
  - ⬜ **L3 – someone who helps with pastoral care but serves on no roster cannot switch the emails off themselves.** Every email says to
    tell the church office.
  - ⬜ **L4 – an email Gmail fails to send is noted as failed and never tried again** – a "concern is waiting" email included. By design
    (never twice comes first); the person still has it in Messages. A Church health line for failures would close it (see "Church health
    lines for the care robot" below).
  - ⬜ **L5 – the care robot's log says "2 old notes deleted" every day**, whether or not there was anything to delete. Only the owner reads it.
  - ⬜ **L6 – `docs/POPIA.md`: while pastoral care reminders are on, everyone's own app makes a copy of their own address** (as roster
    reminders do) – one line of wording beside "a Pastor's app keeps the copies".
  - ⬜ **L7 – a helper named today for tomorrow, after the day's reminders have gone (after 07:00), gets no "You are helping tomorrow"
    email**: today's pass is over, and tomorrow the line is dropped as late (V1). They are told in Messages the moment they are named.
  - ⬜ **L8 – not checked, worth a look: a need keeps the Care Group it was made under (`gid`).** If the person's group changes, or consent
    comes later, the new group's leader's phone may not hold the older needs – on the screen or for the timetable. Seen while reading
    (`claude/visits-robot-second-read-fable.md`), not proved; older than pull request #594.
  - ⬜ **L9 – the public log's counts can tell an insider what kind of flag came in.** In a church that is set up, a concern goes to the
    pastors and a concern about a minister to the concern contacts, so "N emails sent (N about something waiting); 1 flags open" differs
    by kind when those lists differ in size. Someone inside the church who reads the Actions log, knows the lists, and got no email
    themselves could work out that a concern about a minister was raised, and in which hour. No name is shown. Older than this round and
    not what V6 was about. To decide before other churches switch reminders on: should the hourly log (and `robotStatus/care`) stop
    counting flags and flag emails? (Opus, small.)
  - ⬜ **L10 – Record a visit now waits for the visit's follow-on save with no time limit** (`Store.careFollowed`). If the connection drops
    in the moment between the visit and that save, the dialog stays open until the connection is back instead of closing after 5 seconds.
    The visit itself is already saved. (Opus, small: a time limit.)
  - ⬜ **Pastoral care settings say "Saved." again** (Sonnet): `Store.setSettings` returns nothing, so `.then` after it in
    `js/visits/settings.js` (`put`) and `js/visits/team.js` stops with an error after the setting is saved. Make it return a promise.
  - ⬜ **Church health lines for the care robot** (Sonnet): `robotStatus/care` holds counts (`sentMail`, `failed`, `noCopy`, `flags`,
    `mailWaiting`, `state`); Church health shows none of them yet. One line for "could not be sent" and one for "address missing".
  - ⬜ **Later:** care reminders by SMS (with the roster's monthly limit); the app telling people at once (push notifications); a link
    between the fuel fund and Petty cash; counselling case notes (a separate, more protected system).
- ⬜ **Security rules: room to grow**: the room each part may use, in compiled bytes, is in `docs/architecture/handover/rules-room-plan.md`
  sections 5 and 6 (they replace the old allowances in bytes of text).

## Phase 3 – Rostering and services (built; follow-ups below)
Accept/decline by email, swap requests, automatic reminders before a turn, sign-up sheets, run sheets / order of service, matrix across several services, Leave Manager switch-over (import sheet data).
- ⬜ Church: Rosters → Services – check each service's look, mood and positions (Teens/Children/Creche are 8am only, as in Elvanto); rename "Operational" to Service Leading if it was added before 0.29.0 (rename it with Rename… on Rosters → Departments)
- ⬜ Decide: rename "Extra Slot" (e.g. Special Items, or Communion on its own and Features for Interview, Missions, Doctrine)
- ⬜ Later: rename a special service
- ⬜ Church: Rosters → Services – choose the departments and positions for each special service (they start empty, except Memorial Teas)
- ⬜ Later: a "See everything" map of services → departments → positions for the curious
- ⬜ **Service outline (order of service)** for each Sunday service, and with it **the Bible passage being preached** – shown
  to the people serving and on Home. For the Scripture text itself, consider the YouVersion Platform API (check its terms and
  which translations it allows; otherwise show the reference with a link)

### Rostering – making it the best (noted 2 Dec 2026; plan agreed 7 Dec 2026) ⬜
**The agreed plan is `docs/ROSTERING-PLAN.md`; the build is split into handover files in `docs/architecture/handover/`**
(`rostering-phase1-opus.md` first, then `rostering-phase1-sonnet.md` and `rostering-phase1-me-serve-sonnet.md`). Phase 1 is one release.
**Built (0.138.2 rules and data, Opus; 0.139.0 screens, Sonnet):** draft months, team leaders, the decline sheet and the late-changes bar – see the changelog.
Fable's review (8 Dec 2026) found six problems; they are fixed, read again by Fable and live (0.142.1). The two screens in `docs/architecture/handover/rostering-fixes-sonnet.md` are built (0.142.2). Still to do: with the owner's yes, auto-fill treating a trainee as a full volunteer (it still does; not changed); the leader's roster, green-light and decline screens want a try with real leaders on a phone.
- ⬜ Before release: show Me and Serve to three volunteers ("How would you say you can't come?", "How would you offer to help with tea?")
- ⬜ **Service dates:** changing a time or venue sends nobody a message (the window says so). Decide whether to add "Let the people serving know" there too
  (needs a new kind of roster message: Opus, rules).
- ⬜ Then Phase 2 (availability, calendar link, swaps) and Phase 3 (trainee sign-off, leader tag and group, reminders, health counts)
The detailed items below stay as the long list; tick them off as each phase lands.

**Found 7 Dec 2026 while reviewing 0.139.1's late changes (`Store.rosterLate`):**
- ⬜ A second Roster coordinator who publishes a month again (after it was put back to draft) asks everyone a second time, even people who said yes: `publishgo`
  leaves out only people whose message this coordinator can see (`toldAlready`). Administrators and Pastors see them all, so it is right for them.
- ⬜ **Send updates** clears its list and says "told" before the database has answered; if the message is refused, it is forgotten (an error shows). Clear each one once saved.
- ⬜ **Before a second church can be saved on a device** (task 011; from the Architect's read of PR 621, 21 Dec 2026 – none of it can happen while nothing in the app
  saves a church): (1) the fingerprint and face lock (`church_hub_biolock`) is one for the device, so signing out of one church takes it off for the other –
  its own step, with the Architect's read (sign-in); (2) the sign-in email link drops `?c=` and `church_hub_signin_email` is one name for the device;
  (3) the shared or public computer tick wipes only the church it was ticked on – the other church's kept names and copy go only when that church is next opened and signed out;
  (4) names from before 0.160.15 that are waiting for their own church (`church_hub_keys_owner`) are never cleared if that church is never opened again –
  clear them at a sign-out, or after some weeks; (5) on a full device the owner of those names can't be written down, so it is decided at a later opening –
  decide it before `Church.save` can run; (6) two tabs each keep their own copy of the waiting list and the last to save wins (older than this change;
  `Church.joinWaiting` keeps one entry per record the same way).

**Found 8 Dec 2026 while building who may set service dates:**
- ⬜ **One "Church secretary" setting** (Opus, rules): today the secretary is whoever is a Roster coordinator or is listed under Settings -> Church Services ->
  "Who hears about roster replies" (`settings.rosterExtra`), and some jobs are chosen by name elsewhere (Petty cash Keepers, Event organisers, Community board
  and Marketplace Keepers). Appointing a new secretary means changing each place by hand, and forgetting one leaves the old secretary with the rights (or
  the new one without them). Add one place where an Administrator picks the secretary's name; the rights (`rosters.dates`, hearing about replies, and the
  named jobs the church chooses to tie to it) move with the name. Needs `Access`, `firestore.rules`, `plan()`, `tests/fake-firebase.js` and both rules tests
  changed together; Settings screens and the words are Sonnet's.
- ⬜ "Let the people serving know" (`dayNote`) is refused for a church secretary who is the **fourth person on one shared sign-in** (GitHub's real rules test, 8 Dec 2026:
  Firestore's 1000 steps). Service dates work for her. Make the roster message check cheaper (Opus, rules), then put her back in the test (`desk` in `tests/rules-rostering.mjs`).
  Step figures for the closest ordinary reply (the fourth person on one shared sign-in replying to a non-minister, default settings; 10 Dec 2026, limit 1,000, about +/-8): about 937 steps, 944 with the sender matched by her known-as name, 968 on a hand-made shared number-and-PIN sign-in and 976 with both. The fix is the same: stop looking up all four people every time. Rebuild the measuring tool (a padding function of known cost put in front of the check, calibrated on a collection of its own) as a kept tool, not another throwaway branch.
- ⬜ **A PIN sign-in is for one person** (Architect, 10 Dec 2026, `claude/message-librarians-step-count-fable.md`). (1) The Email box on a person's record should refuse an address ending in `@pin.church-hub.invalid` (Sonnet: `js/people/edit.js`, with a browser check). (2) With the step-limit item above: the rules refuse a `roles` record at such an address with anyone in `also` (Opus, tests against the emulator and the copy; a change to the access-list rules, so it needs the Architect's read).

From Claude's and Gemini's comparisons with Planning Center, ChurchSuite and Elvanto (Gemini's list was checked against the code;
what Church & Trellis already does is left out). Suggested order: 1 reminders + calendar link, 2 Draft → Publish, 3 repeating and
part-day away dates, 4 Serve page and onboarding, 5 team leaders, 6 Who's serving today.

**Team-based rostering, alongside the office (decided 2 Dec 2026).** Auto-fill is already fair (longest since last served first,
frequency respected, a reason for each suggestion); this adds a second way of working, not a replacement.
- ⬜ Each team (department) chooses who rosters it: the office, its team leader(s), or both
- ⬜ A **Team leader** job, given per team, appointed by Administrators, Pastors **and Roster coordinators**. Team leaders roster
  their own team's positions, run auto-fill for their team, handle its declines and swaps, and **may publish their own team's roster**
- ⬜ Team leaders **may see other teams' rosters** (names, positions and dates only, as every volunteer may)
- ⬜ Team leaders are **tagged on their profile** (as Council members are) and form a **group of their own** in the church, kept
  up to date automatically from the appointments, so Messages can go to "all team leaders" like any other group
- ⬜ The office keeps the whole picture: a person put on two teams at the same service (or a conflicting pair of positions) is flagged
  to the office and to both team leaders (designed with conflicts, 17 Dec 2026: `roster-conflicts-design.md` section 7.5)
- ⬜ A planning rhythm with deadlines (e.g. teams finish by the 15th, the office checks on the 20th), with gentle reminders
- Who sees what changes: rules and `js/access.js` to the Opus tier (docs/architecture/MODELS.md); screens to Sonnet

**Signing up to serve**
- ⬜ A **Serve** page: a card per position (what it involves, how often, which service, who leads it, training needed) using the
  position tooltips
- ⬜ Positions marked **open** (offer and you're on the team, e.g. welcomers, tea) or **needs approval** (children's ministry with
  a safeguarding check, sound, worship leading)
- ⬜ **Trainees**: rostered alongside an experienced person, not counted towards the number needed, until signed off; a short
  onboarding checklist (training, safeguarding check from Phase 2's background checks)
- ⬜ Teams short of people shown ("Sound needs 3 more to be healthy") and an invitation to Church Partners who aren't serving yet
- ⬜ Volunteers set their own limits: no more than N times a month across all teams, and serve with (or apart from) household
  members (the together/apart groups, set from Me)

**Away dates**
- ⬜ Repeating away dates (every 3rd Sunday, every December, not 8am in winter) and part-day away (one service, not the other)
- ⬜ "Away for my household too" tick box
- ⬜ An event sign-up (camp, retreat) counts as away for that day
- ⬜ "Ask who's away" gets a reply-by date, one automatic reminder, and "18 of 24 have answered" for the coordinator

**Building the roster**
- ⬜ **Draft → Publish**: nobody is told until a month or term is published; then one message each with all their turns
- ⬜ Pin people first (worship leaders, preachers), then auto-fill works around them
- ⬜ Tapping an empty slot shows a coloured list: green ready, amber possible with a catch (serving elsewhere that day, served last
  week), red blocked – with the reason
- ⬜ "Ask the whole team – first to say yes gets it" for gaps
- ⬜ **Conflicts between positions, and doubling up** (the owner's answers and the Architect's design, 17 Dec 2026:
  `docs/architecture/handover/roster-conflicts-design.md`): every position can be doubled up unless two are set as a conflict;
  Suggest never breaks a conflict for a volunteer (a roster maker may, after Okay); employed staff and volunteers listed as happy
  to cover only as a last resort; one service a day for volunteers unless they say yes to more; "staff" means employed staff;
  overcommitted warnings to department leaders, Roster coordinators and Administrators. Steps T8a (Opus, with an Architect's
  read) to T8e, after the Teams screens. This replaces "position clashes" above. **T8a (the engine, the Store, the one rule) built
  in 0.159.5**, the fixes from the Architect's read (T8a-2: the employed mark on the card, `Store.setServeDouble`, no Undo for taking
  yourself off, the check before publishing lists only conflicts) in 0.159.6, the second read's fix in 0.159.7. **T8c (the screens and the switch) built
  in 0.160.0** (`docs/architecture/handover/roster-conflicts-words.md`); the one word for conflict made the same on every line in 0.160.1 (words only); still to do: a fluent speaker to check the isiZulu, isiXhosa and Sesotho lines (T8d, `docs/architecture/handover/roster-conflicts-fluent-review.md`); T8e help answers and the website sentence built in 0.160.2 and the slides in 0.160.3 (**T8c, T8d and T8e are all merged**). Still to do: the brochures (the other-churches roster panel is full, so a conflicts sentence needs another panel or a shorter item, and Browser B must be run before it is added); a fluent speaker to check the isiZulu, isiXhosa and Sesotho lines; the Architect's own G1 cases added to `tests/app/conflicts.js`

- 🟡 **Rostering made easier** (14 Dec 2026; steps in the project document `claude/rostering-easier-prompts.md`, the Architect's read of today's code in `claude/rostering-easier-1-read-fable.md`). **Step 3 (quick wins) built, 0.160.6; Step 3b (rostering bug fixes) built, 0.160.5**: Edit volunteering no longer gives every position the same services, the month bar never offers a published month, drafts leave Home's To do and the Rosters tile, and **I can't make it** never lists the people who are free. Waiting for the owner: decision E (the button on a role anyone can join: **Join** or **Offer to join**; it still says **Offer to join**). Still to do, in this order (one at a time, they all edit `js/mod-rosters.js`): Step 2 (per-service "how often" design, then Steps 4 to 6); Steps 8, 10, 7, 9, 11 to 13 as in the read. Worth a look: a person who first chose **Just tell my leader** cannot later ask the whole team from Me → Serving (the "take my place" link went with the names). **Step B1a (the engine for "how often" at each service) built, 0.160.17**; **Step B1b (the data, the rules, serving less at once, and clearing draft places that no longer match) built, 0.161.0**, read and merged; **Step B1c (the roster opens itself, a leader opens early, six months and a year, Pastors and drafts for a new church, and no service more often without a yes) built, 0.162.0**, waiting for the Architect's read (Step B3); then Steps T and 6, side by side. Seen while building B1c, for the Architect: the rule `opensOwn` counts months on the database's own clock (UTC), so for the first two hours of a month in South Africa a hand-made request could still open that month (the app itself never does). Seen while building B1a, for a later step: while "more than one service a day" is switched off for the church, auto-fill can put one person on two services on the same day (as it always could); and auto-fill is slow for a very large church (over a minute for 500 volunteers over a quarter, before this step too).

**Reminders and confirmations**
- ⬜ Automatic reminders before a turn (e.g. 3 days and the morning before), only to those still waiting at the first, and to all at
  the last, with preparation notes (call time, rehearsal, dress, order of service). The GitHub robot can send these (no Blaze plan)
- ⬜ One-tap Yes/No from email or WhatsApp for people who don't open the app (single-use, expiring links – Opus tier)
- ⬜ A personal calendar link (Google/Apple) carrying a person's turns; prepared by the robot, not read live, to spare the daily reads
- ⬜ Unanswered 5 days out: the coordinator (or team leader) is told and a free replacement is suggested
- ⬜ **Roster reminders: before SMS is switched on** (same read): R4 a team leader's list doesn't know who agreed or who stopped, and a leader may record a new agreement after the person stopped it themselves (Opus; the screen Sonnet); R5 under-18s can agree to SMS for themselves (the owner decides first)
- ⬜ **Roster reminders: later** (same read, R6–R14): days away saved before 0.145.2 aren't copied for the robot; a leader sending **Remind them** and the email/number yes-or-no in a leader's list (`reminders-leader-opus.md`; the owner says yes to the second first); a copy of an address no device rewrites; "Tomorrow" in a day-before note written on the day; the Settings example and two sentences; fewer database reads by the robot; the robot's clock for churches outside South Africa's time zone (before any such church uses reminders); `docs/ROSTER-REMINDERS.md` (the "switch reminders on" step and the trial-run lines are done in 0.148.3; still: "published turns" in Step 5, the 4-days-before sentence (R11) and "another time zone"). The owner: `docs/ROSTER-REMINDERS.md` (Gmail app password, BulkSMS token, secrets, the index, a test run, then – after 0.148.3 is merged and the rules published – **Prepare existing rosters** once more and **Switch reminders on**, Steps 7 and 8). Later, if wanted: the robot messaging team leaders on the prompt date (needs a rule like `robotNote`). From the Architect's read of the fixes (project document `claude/reminders-step8-fixes-read-fable.md`, "Can wait"): **L1** a broken Gmail password shows nowhere in the app – a Church health line for "reminders are waiting: the robot can't sign in" (Sonnet); **L2** before SMS goes, with R4: an unexpected error in the middle of a run (not a database answer) ends it at once and SMS already claimed are never sent or noted – catch it, stop claiming, still send, note and count, and work out each person's words before their claim (Opus); **L3** rule steps: add a path for the dearest roster-reminder case (a chain asking the person, with an SMS copy) when R4 is done (Opus); **L4** someone who comes back (Undo the death record) may get no copy again on a device that remembers writing the same one – with R8 (Opus); **L5** Settings → Reminders redraws when the database confirms a save and wipes what was typed in the SMS box meanwhile (Sonnet); **L6** while Gmail is failing, the robot still opens every person's copy each run – skip it, with R12 (Opus); **L7** the log says "(HTTP 1)" when the connection dropped with no number (light model)
- ⬜ **The owner decides: choosing "Deceased" or "Former member" in the Category box** (Architect's F1, 11 Dec 2026): someone changed that way through **Edit details → Category**, **Change selected… → Category** or the Elvanto import keeps their sign-in, their teams and their place on rosters, because nothing that **Record a death** or **Mark as left** does happens (reminders already stop for them since 0.148.3). Should those two categories do what the buttons do, or not be offered in that box at all? People work, not reminders
- ⬜ **Check after the reminder timing change (0.147.0)**: someone who never answers can get up to 4 messages for one service (7, 4, 2 and 1 days before) – look at it on the phone trial (step 10) and switch kinds off if it feels like too much; the isiZulu, isiXhosa and Sesotho words for the day-before message and the "switched off" note need a fluent speaker
- ⬜ **Sesotho for the reminder robot's emails and SMS**: the six lines in `docs/architecture/handover/reminders-words.md` (light model)
- ⬜ **WhatsApp reminders with one-tap Yes/No** (decided 2 Dec 2026): most South Africans read WhatsApp, not email – the
  roster ask, the reminder before a turn and the "first to say yes" call sent on WhatsApp, with Yes/No buttons that answer
  without signing in. Needs the WhatsApp Business Platform (a verified business number; a cost per conversation – check
  current prices and who pays: the church or Church & Trellis), consent to be contacted on WhatsApp, and an opt-out.
  Sent by the robot or a small server step; single-use links (Opus tier). Would put Church & Trellis ahead of the others
- ⬜ **Push notifications early** (decided 2 Dec 2026): bring Phase 5's phone notifications forward, ahead of the other rostering
  items, so roster asks and reminders arrive even with the app closed (see Phase 5 for how)
- ⬜ Swapping Sundays ("you take my 8th, I'll take your 22nd"). (The "Ask someone to take my place" link on Me → Serving was removed in 0.160.5: **I can't make it** no longer lists who is free, so a swap needs its own design.)

**On the day and afterwards**
- ⬜ **Who's serving today** for the service leader and staff: who's on, who said no, what's empty, one tap to ask emergency
  volunteers (call/WhatsApp buttons for staff and the service leader only – volunteers still see names only)
- ⬜ A thank-you after serving, and now and then "You've served 12 Sundays this year"
- ⬜ Volunteer health in Church health tests: serving too often, not served in 6 months, teams resting on one person, trainees
  never signed off, positions declined often (call time or description may need fixing)
- ⬜ Late declines (within a day) noted quietly for coordinators and pastors only, as a possible sign of overload
- Left out on purpose: reading volunteers' own calendars for clashes (intrusive, data-hungry); a "fifth Sunday only" frequency

- ⬜ **Serving together and Keep apart, who sees what** (23 Dec 2026; `docs/architecture/handover/serving-together-privacy-design.md`):
  step S1 (hidden on the screens) is built. Still to do: S2 data and rules (until then the group still reaches the two people's
  phones and they can change it), S3 the Architect's read, S4 the screens.

### Service and worship planning – being the best (noted 2 Dec 2026) ⬜
Builds on the Service outline above and on the roster. Aim: better than Planning Center Services (with Music Stand), Elvanto
and ChurchSuite Planning, while staying light on data and free of add-on costs. Suggested order: 1 the outline and green light,
2 Bible readers, 3 song library and ChordPro, 4 music to musicians and the tablet view, 5 lyrics to Google Slides, 6 CCLI,
7 MultiTracks/Ableton and the rest.

- ⬜ Before designing the song library, the Architect weighs whether music/CCLI should be an optional module with its own free Firebase project (more rules room), against the sign-in and setup costs. See the project note `claude/plugins-and-separate-databases-note.md`.
  - For later, only if Firebase capacity becomes a problem – other places a separate project could work:
    - Library: loosely tied to the rest. The chunked catalogue is already fixing its reads, so split it off only if that isn't enough
    - Usage and audit logs: write-heavy and read only by Administrators; possible, but low priority
    - Finances (budget vs actual): a separate project would also keep the money data apart, but Council-only access depends on roles, so the same sign-in cost applies
    - Community board and Marketplace: small and loosely tied; a project of their own is probably not worth it
    - Not worth splitting: rostering, pastoral care and visits, messages, people and leave
  - A plugin need not mean a separate database. Bible Gateway links, Operation World, Google Slides lyrics, BulkSMS and the MultiTracks and CCLI exports could each be an optional module the Administrator switches on, with no extra Firebase project – this fits the "switch modules on or off" idea and costs nothing in setup
  - The office project (`church-trellis-office`) is already a separate project, run by Church & Trellis rather than by each church. It suits small shared things such as prayer cards, but not heavy per-church data, because every church's reads would pile onto one free allowance

**The service outline (run sheet) and the green light**
- ⬜ Items in order (welcome, song, reading, sermon, prayers, notices, communion…) with times, length, who leads each, and notes
  that only some positions see (e.g. a note for Sound only); a running clock shows the expected finish
- ⬜ **Templates** per service (8am, 10am, 5pm) and a **Communion Sunday** version that is picked automatically on the Sundays the
  church celebrates communion (1st Sunday 10am, 2nd Sunday 8am and 5pm at Christ Church), so nobody rebuilds it each week
- ⬜ Plan by **sermon series**: the series, the passage and the theme filled in weeks ahead, so the worship leader can choose songs
  to fit; optionally the church's lectionary readings filled in automatically
- ⬜ **Draft → Ready (the green light)**: the person in charge of a service or team (the roster head – team leader, worship leader or
  Roster coordinator, as the church chooses) taps **"Send to the team"**. Only then do the chosen positions get the outline, each
  seeing the parts that matter to them (Sound gets the full run sheet; a welcomer gets the times; the reader gets the reading)
- ⬜ After the green light, **only the changes are sent** ("Song 3 is now in G", "Reading moved to after the sermon"), clearly marked,
  never the whole thing again; nothing is sent for small fixes the owner chooses to keep quiet
- ⬜ The outline appears in each person's roster turn and in the reminders (Rostering above), and as a short "This Sunday" card on
  Home for the congregation (no private notes)
- ⬜ A **printable order of service** (bulletin) for the congregation and a run sheet for the platform, in the service's colours
- ⬜ **Live mode** during the service for the service leader, Sound and the tech desk: the current item highlighted, "running 4 minutes
  over" shown kindly, one tap to move on; everyone's tablet follows along
- ⬜ Afterwards: actual times and a short debrief note ("the mic for the reading cut out"), kept with the service for next time
- ⬜ History: which songs, readings and preachers on which Sunday – searchable ("When did we last preach on Ruth?")

**Bible readers**
- ⬜ The reader gets their passage **as soon as the outline is green-lit** (and at least a week ahead), in the church's chosen translation,
  with the reference, roughly how long it takes to read aloud, and where it falls in the service
- ⬜ Help to practise: hard names with a simple pronunciation guide, and a link to hear it read (a Bible app's audio, where allowed)
- ⬜ A "**I've practised it**" tick, seen by the service leader; a gentle reminder two days before if not ticked
- ⬜ **Each church chooses its Bible** (noted 2 Dec 2026): in Settings, the church picks the language and version it reads from on
  Sunday (e.g. NIV, ESV, Afrikaans 1983, isiZulu), and may choose a different one per service (an Afrikaans service, a youth service).
  Readers, the service outline, the slides and the reading plans all use it. Individuals may still choose their own for private
  reading plans
- ⬜ **The easy first step, no permission needed: a Bible Gateway link.** The reader's message carries a link that opens the exact
  passage in the church's chosen version on biblegateway.com (the link names the passage and the version). Free, no key, works in any
  version Bible Gateway carries; check which of our five languages it has, and use another site's link for any it lacks
- ⬜ **Showing the text inside the app** needs a Bible API and the translation's licence. Options to check (Opus tier, with the owner):
  - **Bible Gateway API**: it exists, but each request needs an access token from Bible Gateway, and there is no open sign-up – ask
    Bible Gateway whether they would give Church & Trellis access and on what terms
  - **YouVersion Platform**: free for ministries, many translations including the NIV, but not for commercial use – ask whether a
    church paying a "coffee a month" counts as commercial
  - **API.Bible** (American Bible Society): free for open-licence Bibles; copyrighted ones under a Standard licence or the
    publisher's own; usage must be reported (FUMS)
  - **Bible Brain** (Faith Comes By Hearing): text and **audio** in very many languages, but its licence (read 2 Dec 2026, last changed
    April 2021) has warning signs: users must get the content completely free (ask whether a church paying a coffee counts); no
    offline copies or keeping it; no server passing it on (so not through the robot); personal use on one device only (not slides,
    projection or the printed order of service); the key must not be shared (hard in a public, browser-based app); FCBH may collect
    users' information (POPIA, and our no-third-parties promise); we must enforce their statement of faith; unlimited indemnity
    from us, their liability capped at US$1,000; US law; they may withdraw it at any time. Only with FCBH's written agreement
  - Public-domain and open-licence Bibles may always be shown; until a licence is in place, the reference and the link are enough
- ⬜ Whatever the source, fetch the reading once (the robot or the reader's own app) and keep it, rather than on every opening, to
  spare data and the API's limits – **only where its licence allows keeping copies** (Bible Brain's does not); always show the
  copyright line the publisher asks for
- ⬜ **Future possibility: "Hear it read"** (noted 2 Dec 2026), done the Operation World way – a button on the reader's message that
  **opens the passage in the publisher's own free audio** rather than playing it inside Church & Trellis: Bible.is (Faith Comes By
  Hearing, audio in nearly 2,000 languages) for most churches; Crossway's free ESV Audio Player for churches that read the ESV (any
  verses, audio straight from ESV.org); Bible Gateway's audio for a whole chapter. A link needs no API, key or agreement, stores
  nothing, sends nothing through Church & Trellis, and costs only a link if they change it. As with Operation World, email Faith
  Comes By Hearing to tell them and ask that they're happy with it. Playing their audio inside the app (Bible Brain API) only with
  their written agreement – see the warning signs above
- ⬜ The same "send what you need" idea for the **intercessor** (prayer points, notices, people on the care list who have agreed to be
  prayed for) and the **preacher** (slides deadline, length)

**Song library and ChordPro**
- ⬜ A song library: title, writers, CCLI number, copyright line, keys, BPM, time signature, sequence (verse, chorus, bridge…),
  arrangements, a reference recording link (YouTube/Spotify), themes and Bible references, and **"public domain"** for old hymns
  (no CCLI needed)
- ⬜ **ChordPro** chord charts, shown cleanly on any screen, with **transposition** to any key, capo help (play in G shapes, sounds in A),
  and Nashville numbers or chords only / lyrics only views
- ⬜ A **key per singer** ("Thandi sings it in A"), suggested when that singer leads the song
- ⬜ **The church's own PDF chord sheets** uploaded per song and arrangement, kept as the church made them (no transposing of PDFs –
  say so plainly), beside the ChordPro version if there is one
- ⬜ Song statistics: sung 9 times this year, not sung for 6 months, new songs being learnt (so the church isn't taught too many at once)
- ⬜ Import: from SongSelect (if the church has it – an outside cost), from ChordPro/OpenSong/OpenLP files, and from the old system
- ⬜ Songs in **more than one language** side by side (e.g. English and isiZulu verses), for charts and for the slides

**Music to the musicians, and playing from a tablet**
- ⬜ When the outline is green-lit, each musician gets the set list with **their own part**: chord charts in the planned key for guitar
  and keys, lead sheets or PDFs for others, lyrics only for vocalists, the reference recording, and rehearsal time and place
- ⬜ A **music-stand view** for tablets and phones: the set in order, swipe or tap to turn pages, half-page turns, dark stage mode,
  big text, and a **Bluetooth foot pedal** (pedals act as keyboard keys, so this works in the web app)
- ⬜ **Notes on the music** (highlight, draw, type) kept per musician, and the worship leader's notes shown to the whole band
- ⬜ **Band follow-along**: when the leader turns the page, everyone's tablet turns too (needs a live connection – design it so it
  doesn't use up the free plan's 50,000 reads a day; perhaps a short-lived room only during rehearsal and the service)
- ⬜ **Offline and light on data**: the week's music downloaded once, preferably on Wi-Fi, and playable with no signal on Sunday;
  only changed charts fetched again
- ⬜ **Decided (2 Dec 2026): music PDFs stay on the church's own Google Drive** (shared with the robot), not in Firestore, to spare
  the reads and space; the app links to them and keeps the week's copies on the device. How it connects to Drive: Opus tier

**Lyrics into Google Slides (and other projection software)**
- ⬜ When the outline is ready, the GitHub robot (as for the presentation, `docs/SLIDES-AUTOPUBLISH.md`) builds a **Google Slides deck
  for the service** in the church's Google account: lyrics split into slides by the song's sequence, readings, liturgy, notices and
  the CCLI copyright line on each song, in the church's own template (font, background, logo)
- ⬜ Rebuilt automatically when the outline changes; one deck per service; the tech team gets the link
- ⬜ Two-language slides when the church chooses (e.g. English and isiZulu on the same slide)
- ⬜ Also offer an export for **free projection software** churches already use (OpenLP, FreeShow) and a plain file for ProPresenter,
  so a church isn't forced onto Google Slides
- ⬜ Liturgy texts (creeds, confession, prayers) kept once and reused; check the prayer book's copyright before putting its texts in

**CCLI reporting**
- ⬜ Each church enters its CCLI licence number (and Streaming licence number, if it live-streams) in Settings
- ⬜ Every song used is counted automatically from the services, with the kinds CCLI asks for (projected, printed, recorded, streamed)
- ⬜ A **CCLI report** for any dates, ready to submit, and later **automatic reporting** to CCLI if CCLI allows us access (Planning
  Center sends reports weekly; Elvanto only prepares them) – ask CCLI about their partner programme and whether it covers Africa
- ⬜ Public-domain songs left out of the report; a warning when a song has no CCLI number
- Note: SongSelect and the CCLI licences are the church's own outside costs, not Church & Trellis's (as said on the website)

**MultiTracks, Ableton and the band's computer**
- ⬜ Per song: BPM, time signature, sequence and key already in the library, plus a link to the song on MultiTracks.com or Loop
  Community when the church uses them
- ⬜ A **set-list export** the music director can load into their playback setup (song, key, BPM, sequence, in order), and a
  printable click/cue sheet
- ⬜ Ask MultiTracks (Playback) whether they offer a partner connection like the one they have with Planning Center; until then the
  export and links are the honest offer
- ⬜ Ableton: no direct plug-in planned; the set-list export (and the tempo list) is what the music director needs. Revisit if
  churches ask
- Left out on purpose: running backing tracks or clicks inside Church & Trellis (needs a computer app, not a church management app)

**Other things that make it better**
- ⬜ **Rehearsals** on the roster: rehearsal time and place for the band, who's coming, and the set list attached
- ⬜ **Sound and tech**: an input list and stage plan per service, and "needs" per item (lapel mic for the reader, video clip, screen
  off during prayer)
- ⬜ Song and service **suggestions**: songs that fit this Sunday's passage or theme, songs not sung for a while, a balanced set
  (one new, others well known)
- ⬜ **Children's and youth** services on the same planner, with their own templates
- ⬜ **Special services** (Christmas, Easter, weddings, funerals, Memorial Teas) with their own templates, and a wedding or funeral
  outline that can be shared with the family
- ⬜ All of it in the five languages from the start (`docs/RELEASE.md`), with "What's new", the help, the website and the brochures updated
- Who sees what changes (outline parts per position, the green light, private notes) and file storage: Opus tier
  (docs/architecture/MODELS.md); screens, the music-stand view and styling: Sonnet

**Questions for the owner before building**
1. Who gives the green light at Christ Church: the worship leader, the team leader, the Roster coordinator, a pastor – or any of them?
2. Which positions should get the outline, and should each see only their own part or the whole run sheet?
3. Which Bible language and version does each service read from (and is it the same for all three services)?
4. Does the church have SongSelect, and a CCLI Streaming licence for the live-streamed services?
5. Where should the Google Slides decks live (the church's Google account?), and is there a slide template to copy?

## Phase 4 – Groups, attendance and check-in
Groups and attendance, kids check-in on a tablet with medical alerts and leader ratios, headcounts, volunteer check-in.
- ⬜ **Volunteer groups** (noted 5 Dec 2026): decide how volunteers are grouped, so an Administrator can contact or send material to everyone in a set – all volunteers together, by department, or by position (for example reader, usher, sound). Open: who may send to each group; whether a person can be in more than one group (a department and a position, say); whether a group follows the roster automatically or is set by hand. Ties to group email (Phase 5).
- ⬜ **Should an adopted serving team appear under Groups?** (noted 5 Dec 2026): not decided. It would let the team be messaged or emailed as a group. Check how Groups and serving teams are stored today before deciding.
- ⬜ Life groups / Bible studies / small groups beside care groups, each kind switched on or off – full plan in `docs/GROUPS-PLAN.md`:
  Steps 1 (0.40.0), 2 (meeting day, time and host) and 3 (Find a group and Ask to join: rules and data 0.157.1, screens 0.158.0) are built;
  still to do: 4. a map of where groups meet (a home's address is never shown – the owner decided on 16 Dec 2026 – so the map needs the same
  question answered when it is designed); 5. a to-do so every Church Partner is in a group
- ⬜ Midweek Groups online (built in 0.99.0): a phone notification when the links arrive or the day comes (with push notifications,
  Phase 5); the Wednesday Bible study to start using it instead of WhatsApp (Settings → Apps → Midweek Groups on, the group and
  its leader added, then Post this week's links)
- ⬜ Church: Settings → Apps – switch on **Life groups**, then add the groups and their leaders (leaders can rename them)
- ⬜ At sign-out, show "Not allowed to collect" and the allowed collectors

## Phase 5 – Communication and calendar
First step done (0.12.0): email prompts for birthdays, anniversaries and welcomes, opened in the church’s email program. Next: sending them automatically (formatted, with the church logo) through Afrihost or Gmail behind the scenes; then email (consent-aware, with opt-out, never to people who have died or left), SMS via a South African provider, app notifications, church calendar and website embeds.
Messages inside the app done (0.21.0, Messages page). Next for messages:
- ⬜ The number of unread messages on the Church & Trellis icon on the phone's home screen (comes with push notifications below:
  Android shows it from waiting notifications; iPhone home-screen apps once notifications are allowed)
- ⬜ Phone notifications ("push") – **brought forward for rosters (2 Dec 2026)** – when a message arrives, even with Church & Trellis closed: Firebase Cloud Messaging in the
  Android app and the home-screen app (iPhone: iOS 16.4 or later, added to the home screen), sent by a small server step
  (a Firebase Cloud Function on the Blaze plan, or the GitHub robot with a service-account secret). Ask permission
  kindly after sign-in; a switch on Me to turn them off.
- ⬜ Email (and later SMS) for people who can't sign in yet or haven't opened a message after a day – consent-aware
- ⬜ A care group (or other group) talking together, as on WhatsApp – private replies to the sender are done (0.72.0)
- ⬜ Let Administrators publish documents from the Archive to the membership application for the Rector too (they can already write, link or attach what it takes to become a Church Partner)
- ⬜ Decide how long messages are kept (e.g. 2 years) and add them to Privacy → Retention
- ⬜ Weekly notices: the Office writes the week's notices once, and they go out each week only to people who have chosen to
  receive them (a switch on Me, like an opt-in, and changeable at any time) – in the app's Messages, and later by email for
  those who prefer it (consent-aware, with an easy opt-out, never to people who have died or left). Attendees as well as Church
  Partners can sign up; a past-notices list so anyone can read last week's again
- ⬜ **Weekly notices from a template** (noted 5 Dec 2026): an Administrator creates each week's notices from a saved template, so the layout and standing text are not rebuilt each week – only the week's items change. Check first how notices are created today.
- ⬜ **Group email with attachments** (asked 4 Dec 2026; not possible yet): email a newsletter or other PDF to a whole group – all official members, Church Partners, a care group, a team – in one go. Today the app can only open one email at a time in the church's email program (`js/emails.js`), and the email robot sends only the fixed event reminders with no attachments (`robot/event-mail.js`). To build: choose the group and preview who will get it; attach a PDF from the Archive or the Library; send only to people who agreed to email, with an easy opt-out and never to people who have died or left (POPIA, `docs/POPIA.md`); log who sent what to whom as counts; one email per person, not a shared list; respect Gmail's daily limit (about 500, `docs/EVENT-EMAILS.md`) and check its attachment size limit; in each person's language where it is translated.
- ⬜ **Events – the rest** (plan: `docs/COMMUNITY-PLAN.md` part 1; Events, sign-up and reminders 3 days and 1 day before were
  built in 0.102.0): a picture or poster on each event; places with a waiting list that moves people up; the organiser's own
  questions (dietary/medical as a ready-made choice with a POPIA note); an event naming its own organisers; repeating and
  several-day events; an optional cost with *Paid*; door check-in and walk-ins; later a sign-up link for guests. Steps 1.2–1.5
- ⬜ Church: to send event reminders by email too, set up the email robot (`docs/EVENT-EMAILS.md`, about 15 minutes)
- ⬜ Event reminders as phone notifications (with push notifications), so they arrive even when the app isn't opened

## Phase 6 – Member app and extras
Church Center-style member app (first part done: Me + Android app, Oct 2026), direct imports from other church management systems (groups, departments), NFC tags, AI help, leadership insights.
- ⬜ **Passkey sign-in on a new device** (follows the fingerprint and face lock, 0.154.0): signing in for the first time, or on a new phone, with a fingerprint, face or screen lock instead of an email link, a Google account or a code. Needs a server to check the passkey, so Cloud Functions and the paid Firebase (Blaze) plan; revisit when the church moves off the free plan. Sign-in is on `docs/architecture/RISKS.md`'s list, so it needs an Architect's read first.
- ⬜ **The lock in an App Store app** (only if one is ever made): it would need the same again with iOS's own lock; the page part (`js/biolock.js`) already has the one place that would change (`BioLock.device`). The lock itself is tried and working on an Android phone and an iPad (`docs/CHANGELOG.md`).
- 🟡 Church: set up AI for Ask in your own words (`docs/AI-SEARCH-SETUP.md`) – App Check key added (0.45.1); still to do: privacy notice, App Check enforced for AI Logic, switch it on in Settings → Apps and try a question
- 🟡 **Help: ask a question** – built in 0.111.0 (`docs/CHANGELOG.md`); church to do: switch on AI (`docs/AI-SEARCH-SETUP.md`) for written answers (without it, Help shows the matching help pages), add the AI sentence to the privacy notice, and try some real questions. Follow-ups:
  - ⬜ A monthly limit per church (today: 12 questions to the AI per ten minutes from one device; the free Gemini allowance does the rest)
  - ⬜ A thumbs up/down under each answer, and a list for Administrators of questions that found no answer, so they know which help pages to write (needs a decision on keeping questions: POPIA – today nothing is kept)
  - ⬜ Help pages in the member's own language (today the AI translates the answer; the pages themselves are English)
  - ⬜ A "Help" button on each page that opens Help already asking about that page
  - ⬜ Keep the rest of the help open in a small window while following a chip (noted 4 Dec 2026): when someone is in Help and clicks a chip that takes them to a page of the app, the rest of the help opens in a little window, so they can read what it says while they do the task on that page. Open: how it looks and behaves on a phone.
  - ✅ Check PR 321 (help and chips) – answered 10 Dec 2026: merged as pull request 321 (0.145.7); the Show me tour and Do this now links are in `docs/CHANGELOG.md`, the tappable names are main's own (`Hub.nameChip`).
  - ⬜ Help follow-ups from the 10 Dec 2026 skim of pull request 321 (none urgent):
    - Drop the clause "screen names inside an answer can be tapped too" from the What's new line (`js/tips.js`, `js/i18n/tips.js`, `js/lang/st.js`): main announced it on 28 Nov 2026, so it reads as new.
    - Give that What's new line `app: 'help'` and `btn: ['Help']`, like the other Help news lines, so "Help" is tappable.
    - `docs/help/README.md` still says the `Go:` line feeds the "Open …" button; the link is now called **Do this now**.
    - Correct the changelog's "in the person's own language" for Show me: the buttons are translated, but each step's sentence comes from the English help page (see the Phase 6 item on help pages in the member's own language).
    - Show me waits half a second before pointing at the screen (`js/mod-help.js`, `show`); better to wait until the screen is drawn. It fails gently today ("Look for …").
    - `index.html` loads `js/version.js` three times in a row (already on main); find out which tool writes it (`tools/stamp-files.js`?) and tidy it.
- 🟡 **Leadership, Archive and Library** (built in 0.51, off until switched on in Settings → Apps). Church to do: switch them on,
  set up the Council under Leadership, name the librarians, and – if GitHub doesn't publish the database rules by itself yet –
  re-publish them (FIREBASE-SETUP.md step 7), or the three pages stay empty. Archives are now a Library tab; only
  Administrators and Council members can open and manage Archive records. Android: a new build of the app is needed to
  download Archive files inside the app. Follow-ups:
  - ⬜ Leadership (0.54 follow-ups): also send the term-of-office notice as an email to the Administrators and the Rector;
    "ex officio" as a third kind of member (beside co-opted); a group's Chair or Secretary manages its members
  - ⬜ Archive: let a group's Secretary file its own minutes; a retention review (how long
    each category is kept, with a reminder)
  - ⬜ Archive folders (0.92 follow-ups): let Council members make sub-folders too (now Administrators only, as folders
    live in settings); a financial-year option for date-sorted folders (e.g. March–February); drag a document onto a folder
  - ⬜ Archive: make folders easier to manage (asked 3 Dec 2026) – adding folders and sub-folders obvious from the Archive
    page itself, and moving records between folders without opening each one to change its Folder (a "Move to…" action,
    several records at once)
  - ⬜ Archive: fix the delete confirmation (noted 5 Dec 2026): deleting a record shows an unusual confirmation. Use the usual pattern elsewhere in the app – a clear question naming the record, with a plain "Delete" and "Cancel". Check first what the Archive delete screen shows now and whether other delete confirmations already follow the usual pattern.
  - ⬜ Archive: remove an attachment and, where the item still needs the file, replace it with a link to the file so it is kept in one place (noted 5 Dec 2026). Open: who may remove attachments, whether removals are logged, and how an item with only a link is shown.
  - ⬜ Library: send the three-week reminder by BulkSMS from Church & Trellis itself
  - ⬜ Library: messages to the librarians from under-18s (0.146.1) – for the church to decide: should a librarian's **reply** to a child also go to the group that saw the child's message? Today it goes to the child alone, as any reply, so the safeguard works one way: the responsible adult sees what the child wrote but not the answer, and a private thread between a volunteer and a child can carry on from there (not a new kind of exposure – children can already message ministers and group leaders privately). **The Architect advises yes** (`claude/message-librarians-second-read-fable.md`, finding 3); it needs its own small design (a reply has one recipient today), Opus to build it and its own read of the rules. Also: should someone still marked as a child after their 18th birthday be listed for Administrators (Church health), since they are treated as under 18 until their record changes?
  - ⬜ Library: the extra adult on an under-18's message may be someone who never sees it (the Architect's second read, finding 4; not blocking). The rules take Settings → Designated jobs as they stand: if the only children's minister has left the church, has no sign-in or never opens the app, the child's message still "goes to the librarians and the children's minister" and the secretary and Rector are not tried, so in effect the librarians have it alone. A Church health line, and a mark on Settings → Access and roles → Designated jobs, when a holder of the children's ministers or church secretary job has left, is not on the app, or all three groups (children's ministers, church secretary, Rector) are empty. Sonnet (screens and `js/health.js`), no rule change.
  - ⬜ Library: message the librarians – built in 0.146.0 (option B). Left: the owner to confirm that attendees may write to the librarians even when Settings → Attendees doesn't let them write (today: yes); a Sonnet to polish the button and its window; the 19 further languages (`docs/architecture/handover/message-librarians-words.md`); whether a message to the librarians should fall back to the Office when no librarians are chosen (today the button is hidden).
  - ⬜ Library: books saved whole (found 9 Dec 2026, the design's F1): every librarian save rewrites the whole book record, so a member's request to borrow can be undone by a save from a phone that had not heard of it, and lending is two separate saves. A small job for Opus: save only what changed, and lend in one write. **Designed 9 Dec 2026 together with the next line** (`docs/architecture/handover/library-reads-design.md`, sections 4.2, 4.3 and 5). **Job 1 built (0.144.7):** saves send only the boxes that changed, never `out`; lending, returns, lost, requests, rejecting and deleting a loan are one write each. **Sonnet's screens built (0.145.1).** Left: job 2's lock in the rules (about a week after the release, once the librarians have reopened the app).
  - ⬜ Library: erasing a person leaves their name on returned loans for up to a year, and "everything held about them" leaves loans out (found 9 Dec 2026, the design's F2).
  - ⬜ **Library: opening it costs one read per book, per person (701 today) – before the whole congregation uses the app** (the design's F3; `RISKS.md` R5): keep the catalogue in a few bigger records so it costs under 10. Architect to design, then Opus. **Designed 9 Dec 2026:** `docs/architecture/handover/library-reads-design.md` – the books stay the real record, a 4-page copy is read instead (8 reads, not about 716), and what is on loan is kept in one small record. The owner answered its four questions on 9 Dec 2026 (its section 17). Opus job 1 built (0.144.7: the two rules additions, the data layer, the move by itself on an Administrator's phone, the catalogue check; `Store` functions listed for Sonnet in the pull request). **Sonnet's lines (section 14) built in 0.145.1** (Check the catalogue, Use the old way of loading, the donor's name for everyone, the Speed details line, words, What's new, help, POPIA). Next: Opus job 2 (the lock, and reopening for 1 read) about a week later.
  - ⬜ Library: show the donor's name to everyone who opens the book (owner's decision, 9 Dec 2026; today only librarians' screens show the "From" box). "Donated by …" on the item's window where it is marked Donated, a hint under the box that it is shown and may be left empty, and a note to librarians to look through the names already there. Sonnet, with the reads design's other lines (`docs/architecture/handover/library-reads-design.md`, section 14). To confirm with the owner: whether shop names on bought items show too.
  - ⬜ Library: the policy (up to 900 KB with a PDF) is downloaded again on every visit (found 9 Dec 2026, the reads design's F6). Remember its version on the phone, as the reads design does for covers. A small job for Opus.
  - ⬜ Library: hide "Archives" from the Library menu when Archives are restricted for someone (noted 5 Dec 2026). Check first how the Library menu decides what to show and how the Archive restriction is set.
  - ⬜ Library: a once-off AI précis of **every** book, offered as something to read when someone taps the book's title (shown only if they choose to read it, not pushed at them). Today's **Write missing summaries** (More) already writes them in a batch the librarian starts, marked "not yet checked"; to decide: run it once over the whole library by itself, tidy the wording so it reads as a précis (a few sentences, no spoilers), say plainly that it is AI-written until a librarian has checked it, and never write it twice for the same book.
  - ⬜ Library (0.52 follow-ups): fluent speakers to check the new Library words in the 19 further languages (drafted by AI);
    a text message (BulkSMS) to a borrower whose item is overdue, using the loan's mobile number; read the ISBN with the camera.
  - ⬜ Library (0.53 follow-ups): fluent speakers to check the 0.53 Library words (import, reports, lost) in the 19 further
    languages (drafted by AI); importing from an Excel file directly (today: save it as CSV first).
  - ⬜ Library (0.61): fluent speakers to check the new cover-search, librarian-management and review-reminder wording in
    the 19 further languages (drafted by AI).
  - ⬜ Library (0.67): fluent speakers to check the new borrower-date label in the 19 further languages.
  - ⬜ Library: the church's own loan period
  - ⬜ Church Words (Terminology) for "Council", "Leadership" and "Library", and demo data for the three pages
  - ⬜ Fluent speakers to check the new wording in every language (drafted by Claude), including the 0.54 words (terms of
    office, library reminders, formatting buttons)
  - ⬜ Formatting (0.54): use it for other documents shown in the app – the privacy notice, help pages, the church's own notices
- ⬜ **Community board and Marketplace – what's next** (built in 0.97.0; plan: `docs/COMMUNITY-PLAN.md`): attendees may **see** the board, not post – a tick in Settings → Attendees, off until ticked (built 0.156.6 and 0.157.0); decide whether Thank-you notes need a keeper, and whether
  30 days is right; *Check after posting* for people whose notices are always approved; *To lend* in the Marketplace; keepers
  told of each new item in Messages too (today: Home's to-do list and a badge); fluent speakers to check the new words
- ⬜ **Finances – budget and "are we on track?"** (plan: `docs/FINANCE-PLAN.md`): the Treasurer imports the year's budget from
  the spreadsheet and the monthly management reports (about 10 a year, month and year to date; matching remembered; the PDF
  filed in the Archive); the Rector, pastors and Council see a traffic light (on track / watch / concern), income, expenses,
  shortfall, a year-end projection, a chart against budget, and **things to look at** – overspends, underspends, income
  falling, anomalies – with the Treasurer's notes; one-page print for the Council pack; later an optional AI summary. Staff
  pay can show as one total. Decided (19 Nov 2026): the Treasurer is the *Treasurer* role on the Council in Leadership; **only
  the Council** sees Finances to begin with (a setting to widen later); financial year a setting – May–April at Christ Church
  Howick. Steps 5.1–5.5
- ⬜ **Petty cash – what is left** (built and finished up to 0.134.0: `docs/PETTY-CASH-PLAN.md`; history in `docs/CHANGELOG.md`):
  - ⬜ **A second person on a shared sign-in can't record a spend** (Sonnet, medium; no rule change; the Architect's read of rules-room step 1a): the rules act as the sign-in's main person only (`docs/PETTY-CASH-PLAN.md`, "Shared sign-ins"), but `js/mod-petty.js` sends `by` = the person chosen after signing in, so a tin user who is not the main person is refused. Either record as the main person, or say kindly on the Petty cash page that it works for the sign-in's main person.
  - the **Finance line** (petty cash in budget vs actual) – waits for the Finances part above; `Petty.spentBetween` is ready
  - **keeping records five years and no longer:** nothing yet removes petty cash records (or the names kept with them, `pettyNames`)
    once they are past `settings.pettyKeepYears` – a Privacy → Retention step for petty cash; the Treasurer or auditor to confirm 5 years
  - the church to **re-publish the database rules** after 0.134.0 if rules aren't published by GitHub yet (`docs/RULES-AUTOPUBLISH.md`)
  - the church to read the new Help answer "Will I be told when my spend is approved?" and the reports' notes, and say if anything reads wrong
- ⬜ Decide (Community and Finances): do Thank-you notes need approval? Is
  30 days right? (Attendees see the board but do not post: decided 16 Dec 2026.) The overspend thresholds; should staff pay show as one total even to the Council?
- ⬜ Keep `docs/help/` up to date: when a screen or button changes, change its answer in the same pull request – Help now reads these pages
  and answers from them Church to read through the help pages and correct anything that doesn't match how they work.

## Phase 7 – Church & Trellis for every church ⬜
**Decided (11 Nov 2026):** every church keeps its own database in its **own Google account**, and Church & Trellis creates it
for them in about a minute – nobody hosts other churches' information, and nothing depends on the owner's personal accounts.
The plan is `docs/architecture/DECISION.md` and `TARGET.md`; the work is in `docs/architecture/tasks/` (order and what can run
side by side: `tasks/README.md`). Christ Church Howick keeps its own project (`church-hub-7ec02`) and needs no move.

**What a church does (the target)**
1. Goes to **churchandtrellis.com** → "Set up Church & Trellis for my church" → church name and country.
2. Signs in with the church's own Google account and clicks **Allow**; a short list ticks itself off (about a minute).
3. Lands on the existing setup screen as the first Administrator (services, leave rules, terminology, language).
4. Brings people in (an export from the old church management system, a spreadsheet, or by hand) and shares the church's own link or QR code with members;
   members without email get a sign-in code, then use their cellphone number and PIN.
5. Pays a coffee a month (or ten a year) – or takes a payment holiday, or prays for another church instead.

**Done so far:** sign-in codes and PINs for the one-church setup (0.86–0.87, tasks 015–016); **choosing the church** – the
"Which church?" step and each church's own link `?c=<projectId>` (0.96, task 010); the Subscription page (0.98, see below);
the setup tool for doing it by hand (`site/setup.html`); the domain **churchandtrellis.com** (registered through Cloudflare, 19 Nov 2026).

**Next, in this order**
- ⬜ **Security-rule review – what is left** (fixes made in 0.134.2; `docs/architecture/handover/rules-review-fable-findings.md`):
  - ⬜ Owner: re-publish the database rules (`firestore.rules`) and the office rules (`office/firestore.rules`, by hand).
  - ⬜ O1, the robot's part (with 062/063): verify each registration against the church's own public card (`reg` in `public/hub`)
    before counting it or giving a licence; the rules already let a church take over an unverified registration after 7 days.
  - ⬜ App Check for the database: give the Elvanto and email robots an App Check debug token (GitHub secret), then
    `appCheckFirestore: true`, watch a week, then Enforce (`docs/FIREBASE-SETUP.md` "App Check").
  - ⬜ G4: make `_at` required on the 19 lists once older records are stamped and two weeks have passed.
  - ⬜ Fable: a second look at G1, S1 and O1 when credits allow (cheap: the findings file and those rules only).
- ⬜ **Architect (Fable): final read of the security-rule changes** of "Download only what changed" (032), petty cash
  (stages 1–3 and the finish), the office's rules (060) and sign-in codes with PINs (0.86–0.87) – the prompt to paste is in `docs/architecture/handover/rules-review-fable.md`; Fable writes
  `rules-review-fable-findings.md`, then the Senior (Opus) makes any fixes.
- 🟡 **Urgent – the free database allowance (brought forward, 1 Dec 2026).** Church & Trellis used 3.4 million reads a day against
  the free 50,000, so the robot and the app fail late each day. Done (0.127.1): the audit log and the books are fetched only when
  opened; Speed check counts what each device downloads; plain-English quota message in the data layer and the robot; the robot's
  daily Elvanto read moved to 10:37. Next: **031** the screens and words (Sonnet, `docs/architecture/handover/reads-quota-sonnet.md`);
  **032 download only what changed** built (0.128.2) – the owner re-publishes the database rules, then Administrators' apps add a
  change time to older records (a few thousand a day); check About → Speed check ("Lists that download only what changed") and the
  Firebase Usage tab. The consent summary (decision A) was dropped: members change their own consents, which a summary kept by
  Administrators would miss; 032 makes the consents cheap to reopen instead.
- ⬜ **001, the rest** – the Church & Trellis Google account exists (20 Nov 2026); still to do: move the presentation and other
  Church & Trellis items from the personal Gmail to it.
- ⬜ **002** – a trial page proving the automatic steps work from a browser.
- ⬜ **The data-layer chain, one after another** (each from the merged one before; Senior): 013 per-church device keys →
  012 rules versions → 011 the public card → 061 licence check (031 and 032 were brought forward – see the first item).
  030 (measure reads per start) can run any time.
- ⬜ **014** landing screen; **020/021** the setup helper (engine, then screen with Google sign-in); **022** "Update the database
  rules" button; **023** AI setup.
- ⬜ **040** the app now lives at **app.churchandtrellis.com** (26 Nov 2026); still to do: a new Android build (its address changed), the presentation's QR codes and the website's own address once the root domain opens the public page; `docs/NEW-ADDRESS.md`
- ⬜ Send Church & Trellis's sign-in emails from **noreply@churchandtrellis.com** instead of noreply@church-hub-7ec02.firebaseapp.com (decided 26 Nov 2026, for later): in Firebase, Authentication → Templates → set a custom sender domain (and the DNS records Firebase gives, added in Cloudflare); also add a DMARC record for churchandtrellis.com. Claude to write the owner's guide when it is time.
  **041** the Android app for any church.
- ⬜ **The office** (062 register a church, 063 office robot – licences, 067 payments in the robot; 064 the owner's office page is built, 0.125.5):
  the short customer list – each church's name, country and the Google account that set it up, nothing about its people.
  Built (0.125.3): the office's rules and their tests (060) and the robot's dashboard counts (063, first part). Still to do:
  - ⬜ Owner: finish `docs/OFFICE-SETUP.md` – the project, database, Google sign-in and `js/office-config.js` are done (0.125.4); still to do:
    publish `office/firestore.rules` (step 6), add yourself to `owners` (7), the robot's key as GitHub secret `OFFICE_KEY` (8), restrict the web key (9), run the robot once (10).
  - ⬜ Architect (Fable): read `office/firestore.rules` before the first real church registers (MODELS.md).
  - ⬜ 062: the app sends its counts to the office `reports/{projectId}` (the fields in `docs/CREATOR-DASHBOARD.md`) at most once a day,
    signed in as the account that registered the church; only that account sends (decided 30 Nov 2026: other Administrators of the church do not; revisit if the registering person leaves).
  - ⬜ 063, rest: check registrations against the public card (needs 011) and issue trial and grant licences (needs 061); then run every 15 minutes.
    **Its prayer-circle part must still run only once a day** then: it reads every `approved`, `cards` and `turns` record on each run, so at
    96 runs a day 100 churches would use more than half the office's free daily reads.
- ⬜ Licence follow-ups: have a lawyer (ideally South African) check the wording and the copyright holder (the owner personally or Stone Table Tech Solutions); check that the libraries Church & Trellis uses allow this licence; register the Church & Trellis name and logo as a trademark; ask the lawyer about code written with AI tools.
  Owner, after merging 0.125.5: open `app.churchandtrellis.com/office.html`, sign in with the Church & Trellis Google account and check the page (it is nearly empty until churches report, task 062). "Give a free year" only records the grant; licences come with 061 and 063 (rest).
- ⬜ **050** – guides, brochure, a short terms page and this phase brought up to date once the helper works.
- ⬜ Countries we don't serve: no setup from countries where a church member list could put people in danger (for example
  China, North Korea, Iran, Eritrea, Afghanistan). Explain kindly why, rather than a bare refusal. Church & Trellis is not
  end-to-end encrypted: Google, and anyone able to compel it, could read the data.
- ⬜ **Promises in writing** (decided 18 Nov 2026): no church's data is shared with third parties (other companies or
  organisations); anyone can ask for their data to be deleted. Put both on the website, in the privacy notice and the
  terms page (050). Today an Administrator can already export or delete a person (Privacy → Requests); still to add: a
  "Delete my information" request on Me that reaches the Information Officer.

**Sign-in codes and setup tool – still to do**
- ⬜ Church: switch on **Anonymous** sign-in in Firebase (Authentication → Sign-in method → Add new provider → Anonymous), check
  **Email/Password** (the first switch) is on, so sign-in codes and PINs work, and re-publish the database rules (or let the
  workflow do it) after 0.87 – sign-in codes and PINs
- ⬜ Sign-in codes (task 016): print slips for many people at once (People → Change selected…), a Settings switch;
  have the Architect (Fable) read the rules diff of 0.87 (MODELS.md asks for this for sign-in rules); a Settings choice for
  churches in areas hostile to the gospel to give only church numbers (not cellphone numbers)
- ⬜ Setup tool follow-ups (`site/setup.html`, built 17 Nov 2026): choosing the church (010) is built – when 020/021 (automatic
  setup) are built, replace the tool's "The church's website" chapter and the GitHub steps with the church's own link and the
  automatic setup (the Coming item "Set up in about a minute" moves to the list); refuse the countries above with the kind
  explanation; try it end to end once with a throw-away Google account and fix any wording Google has moved. Idea: a
  "Finish setting up" card on Administrators' Home that sees for itself what is done (care groups made, services added…).

**Public website** (`site/index.html`, first version 16 Nov 2026)
- ⬜ Move it to **churchandtrellis.com** (task 040): the domain opens the general public page; each church reaches the app through
  its own link and the one-time "Which church?" step. Then add a contact address and "Set up for my church" (once 021 works).
- ⬜ Rework the "prayer circle" wording – not yet satisfactory.
- ⬜ Coffee prices copy `js/coffee.js` (16 Nov 2026): refresh both together (`docs/PRICES.md`).
- ⬜ Keep it in step with the app: when a feature changes, change the website too.

**The subscription** – a coffee a month (or ten a year) at a suggested local price, per church, with gifts, paying for another
church, payment holidays whenever needed (monthly churches, no questions asked; annual payers switch to monthly) and praying
instead; built as the Subscription page (0.95–0.98; `docs/architecture/TARGET.md` 10.5, `docs/PRICES.md`). Nothing is ever
locked or deleted for being late. Still to do:
- ⬜ Open PayFast: the owner follows `docs/PAYFAST-SETUP.md` (PayFast account, the Cloudflare payment doorway, a sandbox test), then
  Claude sets `PAY_URL` in `js/coffee.js` and `PAY` in `site/index.html` to https://churchandtrellis.com/pay (one line each).
- ⬜ Match PayFast payments to churches' references (custom_str1; the office robot, task 063/067) – today the return from PayFast is
  taken on trust. Later, PayFast's payment notifications (ITN) to the doorway could confirm each payment.
- ⬜ Pray for the nations (built, 0.121.0): ask Operation World (info@operationworld.org) whether the web widget may be shown inside an app, whether it is free for a paid product, and whether it shows the daily country.
- ⬜ Bible reading (M'Cheyne's plan built, 0.126.0): keep each person's ticks with their other devices (handover `docs/architecture/handover/reading-sync-opus.md`, Opus); other reading options alongside M'Cheyne's, with a plan chooser (asked again 2 Dec 2026); optional sharing of progress with a group; letting people apply to join a group such as the church's prayer group, where local prayers are posted.
- ⬜ Share prayer cards between churches through the office. Built and merged on 22 Dec 2026 (pull request 628 rules, robot and
  data; 629 screens; 630 tidy; 631 Pastors may send), **switched off** (`Coffee.CIRCLE_LIVE`). Design:
  `docs/architecture/handover/prayer-cards-office-design.md`. Left, in this order:
  1. History of past cards (data, then screens).
  2. The June and December reminder (data, then screens).
  3. Sharing answers with other churches (design first).
  4. The switch, with Help, a What's new line and the setup tool (step `prayer-cards-go-live`). Before it: the office's rules
     published again (`docs/OFFICE-SETUP.md` step 6) and a fluent speaker's check (`prayer-cards-office-fluent-review.md`).
     A wrong registration is put right by hand in the Firebase console; the robot does not verify registrations yet.
- ⬜ Refresh coffee prices twice a year, and the "start hidden" countries each January (`docs/PRICES.md`).
- ⬜ Ask an accountant: is subscription money taxable income for the owner (it is, unless a registered NPO/PBO receives it)?

**Decisions waiting**
- ⬜ Who receives the subscription money: personally, a company, or an NPO/PBO (task 059).
- ⬜ Which countries are on the "don't serve" list.

## One app, one feel ⬜ – later, after roster testing
**Decided (24 Nov 2026):** don't rewrite from scratch or change language; review and unify instead. The reasons, the plan
and the brief to paste into a Fable session are in `docs/architecture/COHESION-PLAN.md`.
- ⬜ **Architect (Fable):** review every page for where it disagrees with the others, write `docs/DESIGN-SYSTEM.md` (the standard
  building blocks and how the page themes apply), say which code is tangled, and write the tasks. No code changes.
- ⬜ **Implementer (Opus):** move the app onto the design system one page at a time, tests green after each pull request.
- ⬜ Rebuild only the parts the review finds genuinely tangled (perhaps `js/store.js` or `js/app.js`).

## Gaps against other church management systems ⬜ – for future development
**Noted 2 Dec 2026** from an AI comparison (Grok) with leading systems, leaving out attendance/check-in and giving. Its claims
about those systems have not been checked. Listed from most to least significant for most churches. Items already planned
elsewhere in this file are named by phase rather than repeated.

1. **Service and worship planning**: now planned in full in Phase 3, "Service and worship planning – being the best"
   (noted 2 Dec 2026).
2. **Communications** (bulk email, SMS and push are in Phase 5): newsletters, advanced segmentation, integrations such as Mailchimp.
3. **Events, calendar and bookings** (extends Events – the rest, Phase 5): ticketing and online payment for events; several
   calendar views; fuller iCal / Google Calendar links; room and resource booking with clash detection and approval.
4. **Groups** (find a group, meeting details, map and membership to-do are in Phase 4): richer tools for leaders; group chat (Phase 5).
5. **People and follow-up** (smart lists, follow-ups, forms and background checks are in Phase 2): flexible custom fields;
   newcomer and other pathways; a forms builder; engagement tracking; fuller multi-campus support.
6. **Members' experience**: sermons and media; richer events; more of a "one app for everything" feel (see One app, one feel).
7. **Reporting and integrations**: a custom report builder; a public API and more third-party integrations.
8. **Maturity**: finish offline saving and translations; better edge-case handling and operational tools; support for churches
   and a user community.

## Offline help ⬜ – later
**Noted 29 Nov 2026.** Help that works with no internet: downloaded once, then kept up to date with small updates, so people never download a large amount of data at one time. Fits the data-saving promise and the offline work in the first section.
- ⬜ A built-in starter copy of the help ships inside the app, so help works from day one; stored on the phone and opened instantly offline.
- ⬜ Each help article has a version number. The app checks a small "what's changed" list now and then and downloads only the articles that changed, never the whole set again. Check at most about once a week, preferably on Wi-Fi (a setting to allow mobile data).
- ⬜ Plain text with a few compressed images. No videos bundled; link to them and mark them "needs internet". A linked page that needs internet shows the friendly "You're offline" message with Retry, not a raw browser error.
- ⬜ Decide where the help text lives (`docs/help/` as the source, built into small files for the app), how often to check by default, and whether help can be searched offline.

## Working method
One phase per fresh chat in the Claude Project "Church & Trellis", with the repository attached (Jules and Antigravity work here too – see AGENTS.md).
Update this file at the end of each session: finished work moves to `docs/CHANGELOG.md`.
- **Undo and Version history, next steps** (0.119.0): add the Version history button to the household page, Care and Midweek Groups, services and Leadership (only a person's page has it); perhaps a church-wide "Recent changes" page for Administrators. Extra languages for the new lines come with the release translation (`docs/RELEASE.md`).
