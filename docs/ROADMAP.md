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
- ⬜ Decide: Play Store account, organisation or personal (docs/PLAY-STORE.md); then Claude adds the app bundle (.aab) to the Android build
- ⬜ Android app setup (docs/ANDROID.md): keep ChurchHub-ANDROID_KEYSTORE.txt safe and add it as the secret, build, optional Google sign-in (Web client ID), try it, send the link
- ⬜ Set up the robot (docs/ELVANTO-ROBOT.md steps 1–5), switch over with step 6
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

- ⬜ **Offline: a spend or a visit can still be sent twice in one rare case**: the tab sending it is frozen for two minutes or more with
  the write on its way, and a second tab takes over (or, without locks between tabs, both send in the same slow moment). Find out whether
  the database rules refuse the second one
- ⬜ **Offline: one tab on an old version, one on the new**: with no signal, the old tab writes its own waiting list over the shared one,
  until it is reloaded. A cure needs a mark on the device for "taken out on purpose"
- ⬜ **Offline: a full device and a sign-out in the other tab**: a change the device had no room for stays in its own tab, which may still
  try to send it (the database should refuse it). Needs a mark on the device for a sign-out, or the tab hearing the sign-out
- 🟡 **No more version clashes** (`claude/no-version-clashes-design.md`): built 23 Dec 2026 – the version and the fingerprints are made at
  publishing (`docs/PUBLISHING.md`), each pull request writes small files of its own, and a weekly release gathers them (`docs/RELEASING.md`).
  ⬜ Once open branches have been brought up to date: take "For the next few days" out of `CLAUDE.md`, `AGENTS.md` and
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
- ⬜ **Names from a photo – follow-ups** (0.106.0 built Events → From a sheet, People → From a photo and the microphone):
  record consent from a visitor card in the same step (Consent → Paper connect card); decide whether Roster coordinators and
  Children's ministry may add someone new to People when registering them for an event (the rules allow Administrators and
  Pastors only); try the same reading for attendance registers and Midweek Group sign-up sheets; share a photo straight from
  Google Photos to Church & Trellis (Share → Church & Trellis: a web share target, and an intent filter in the Android app).
- ⬜ Use saved searches for SMS too (searches are saved and used for group email)
- ⬜ Partnership applications: an email to Administrators and Pastors when one arrives, as well as the message in Messages (needs a Firebase function); apply without an account yet (email link first); print badges from the Android app
- ⬜ Ask in your own words: more kinds of questions (leave, care and midweek groups, messages), and save an asked question as a smart list
- ⬜ **Pastoral care and visits – one system** (design 10 Dec 2026: `docs/PASTORAL-VISITS-PLAN.md`; build order and prompts in the project
  document `claude/pastoral-visits-build-prompts.md`). The Care board, the Seriously ill list, Visit notes and Pastoral visits are one
  set of records: the **care list** (care levels 1 to 4, where the person is, named visitors, consent, next visit due), **visits** with a
  note the writer chooses who may read, **needs** with a person responsible and a done-by date, **"Someone is unwell"** from anyone signed
  in, dates that make follow-ups (an operation, a discharge, a death), the **communion round**, each visitor's **monthly return** and
  safeguarding dates, reminders in Messages and by email (initials only, no health details), and reports from totals. The church's paper
  pilot starts 1 March 2027.
  - ⬜ Pastoral care must be switched on at the church, and the paper pilot (starting 1 March 2027) run beside it
  - ⬜ **Rules room, small saving:** `list.hasAny(also())` in `meIn` would save about 250 to 300 bytes; use it only once Firebase's live
    service is shown to prove a list asked for with `array-contains` that way. True size on 30 Dec 2026: 241,180 bytes, 5,820 left
    under our stop sign of 247,000 (history of the rules-room steps: `docs/CHANGELOG.md` and
    `docs/architecture/handover/rules-room-plan.md`, whose sections 5 and 6 every later rules change reads first)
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
  - ⬜ **Someone who has died or left stays on the care list until their care is closed** (found by the D3 design, 12 Dec 2026; a later
    small step if the owner agrees: design section 11, question 3): nothing closes an entry by itself, and an Administrator who records
    a death cannot see the care list. The pastors' and the coordinator's Home could say how many people on the care list are marked as
    having died or left, and offer to close their care.
  - ⬜ **Notes fetched without a copy on the phone** (decision D4): a note someone opens stays in their phone's offline copy until they sign
    out, as every private record does today. Fetch notes so that no copy is kept (and say so in POPIA).
  - ⬜ **Yearly reminder for pastors about what is kept for safeguarding** (plan section 10; found 16 Dec 2026 while writing the Keep for safeguarding tooltip): the plan says the pastors are reminded once a year to look at what is held. Nothing sends it yet, so the screens do not promise it. Build it (a Church health line or a Messages note, counts only) and then add the sentence back to the tooltip and `docs/help/pastoral-care.md`.
  - ⬜ **Pastoral care: the Dates section and Record a visit's follow-up rows** (owner may ask for the same chips-and-calendar-button treatment as What they need; Record a visit's follow-up still uses the old `.v-need` row).
  - ⬜ **Pastoral care: should Add from the paper list be on the page too?** (asked in the pull request for `care-entry-screens`; it is still under ☰.)
  - ⬜ **Check whether Messages can show a late *tomorrow* reminder** (Sonnet): the email robot no longer sends "You are helping tomorrow"
    or "Please pray and make contact tomorrow" late (V1); Messages keep 7 days – can each person's own app (`Store.careTick`,
    `Visits.remindersFor`) still show one on a later day?
  - ⬜ **Pastoral care: a way in to the reports for Council members** (`visits-screens-opus.md` item 17; the rules already let them read the totals)
  - ⬜ **Pastoral care: Record a visit should offer the others in the household** (`visits-screens-opus.md` item 15b)
  - ⬜ **The two Church health lines about pastoral care reminders last only until the robot's next run** (Opus, small): `robotStatus/care`
    is written afresh every hour, so a reminder that failed at 07:00 is gone by 08:00. Keep the day's counts (roster reminders too)
  - ⬜ **Settings → Pastoral care shows a pastor settings the database does not let them change** (times, load, map, months): show
    those boxes to read only
  - ⬜ **L1 – the church's timetable names at most 30 people** (`churchSchedule`, `js/visits.js`): in a church with many communion
    assistants, those past the 30th get no "communion round" email, silently. The people told about concerns and referrals come first,
    so they are never cut.
  - ⬜ **L3 – someone who helps with pastoral care but serves on no roster cannot switch the emails off themselves.** Every email says to
    tell the church office.
  - ⬜ **L4 – an email Gmail fails to send is noted as failed and never tried again** – a "concern is waiting" email included. By design
    (never twice comes first); the person still has it in Messages.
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
  - ⬜ **Later:** care reminders by SMS (with the roster's monthly limit); a link between the fuel fund and Petty cash; counselling case
    notes (a separate, more protected system).
- ⬜ **Security rules: room to grow**: the room each part may use, in compiled bytes, is in `docs/architecture/handover/rules-room-plan.md`
  sections 5 and 6 (they replace the old allowances in bytes of text).
- ⬜ After a deletion: take the name off messages the person sent (one line in `firestore.rules`, one Store function), and off earlier
  versions of groups, the communion round and "Someone is unwell" reports (Store functions)

## Phase 3 – Rostering and services (built; follow-ups below)
Accept/decline by email, swap requests, automatic reminders before a turn, sign-up sheets, run sheets / order of service, matrix across several services, Leave Manager switch-over (import sheet data).
- ⬜ Church: Rosters → Services – check each service's look, mood and positions (Teens/Children/Creche are 8am only, as in Elvanto); rename "Operational" to Service Leading if it was added before 0.29.0 (rename it with Rename… on Rosters → Departments)
- ⬜ Decide: rename "Extra Slot" (e.g. Special Items, or Communion on its own and Features for Interview, Missions, Doctrine)
- ⬜ Later: rename a special service
- ⬜ Church: Rosters → Services – choose the departments and positions for each special service (they start empty, except Memorial Teas)
- ⬜ Later: a "See everything" map of services → departments → positions for the curious

### Rostering – making it the best (noted 2 Dec 2026; plan agreed 7 Dec 2026) ⬜
**The agreed plan is `docs/ROSTERING-PLAN.md`; the build is split into handover files in `docs/architecture/handover/`**
(`rostering-phase1-opus.md` first, then `rostering-phase1-sonnet.md` and `rostering-phase1-me-serve-sonnet.md`). Phase 1 is one release.
**Built (0.138.2 rules and data, Opus; 0.139.0 screens, Sonnet):** draft months, team leaders, the decline sheet and the late-changes bar – see the changelog.
Fable's review (8 Dec 2026) found six problems; they are fixed, read again by Fable and live. Still to do: with the owner's yes,
auto-fill treating a trainee as a full volunteer; the leader's roster and decline screens want a try with real leaders on a phone.
- ⬜ Before release: show Me and Serve to three volunteers ("How would you say you can't come?", "How would you offer to help with tea?")
- ⬜ **Service dates:** changing a time or venue sends nobody a message (the window says so). Decide whether to add "Let the people serving know" there too
  (needs a new kind of roster message: Opus, rules).
- ⬜ Then the rest of Phase 3 (trainee sign-off, a tag and group for leaders, health counts)
The detailed items below stay as the long list; tick them off as each phase lands.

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
- ⬜ **Rostering, left from the audit of 29 Dec 2026** (project document `claude/rostering-finish.md`): the list of who is free, and
  everyone's yes or no, travel to volunteers' phones with the roster; Home can still ask for days away for a published roster; "Take a
  break from … too?" offers a wider break than asked for; the Undo bar can cover a window's main button; small wording faults; a
  leader marks a six-month roster ready month by month; then a second walk-through
- ⬜ A leader chosen by a Pastor without the roster tick gets no welcome message (needs `leadSince` in one list in `firestore.rules`)
- ⬜ Take the old place of the stand-in lists out of the rules once the dates told before the `cover-lists` step have passed (`free()` in
  `match /serveSwaps`; `cover` and `coverNames` in `okLeaderTurn`): about 150 to 200 bytes back
- ⬜ Warn the person asked to swap, before the yes, that the new date may overcommit them (needs `swapSee` in `js/store.js`)
- ⬜ A Message button on Serving today for department leaders (needs a rules change: who a leader may write to)
- ⬜ A fluent isiZulu, isiXhosa and Sesotho speaker to read the words of Fill all of {month} and One week at a time
- ⬜ Make a roster, later: copy positions from another department; import departments; "trainees welcome" for each position; a
  general starter set

From Claude's and Gemini's comparisons with Planning Center, ChurchSuite and Elvanto (Gemini's list was checked against the code;
what Church & Trellis already does is left out). Suggested order: 1 reminders + calendar link, 2 Draft → Publish, 3 repeating and
part-day away dates, 4 Serve page and onboarding, 5 team leaders, 6 Who's serving today.

**Team-based rostering, alongside the office** – team leaders, draft months, conflicts and rotating teams are built. Still to do:
- ⬜ Team leaders **tagged on their profile** and kept as a **group of their own**, so Messages can go to "all team leaders"
- ⬜ A planning rhythm with deadlines (e.g. teams finish by the 15th, the office checks on the 20th), with gentle reminders

**Signing up to serve** (the Serve page, open and approval positions, and trainees are built)
- ⬜ A short onboarding checklist and sign-off for **trainees** (training, safeguarding check from Phase 2's background checks)
- ⬜ Teams short of people shown ("Sound needs 3 more to be healthy") and an invitation to Church Partners who aren't serving yet
- ⬜ Volunteers set a limit: no more than N times a month across all departments

**Away dates**
- ⬜ "Away for my household too" tick box
- ⬜ An event sign-up (camp, retreat) counts as away for that day
- ⬜ "Ask who's away" gets a reply-by date and one automatic reminder

**Building the roster**
- ⬜ Pin people first (worship leaders, preachers), then auto-fill works around them
- ⬜ "Ask the whole team – first to say yes gets it" for gaps on the office's roster
- ⬜ A fluent speaker to check the isiZulu, isiXhosa and Sesotho lines about conflicts (`roster-conflicts-fluent-review.md`); add a
  conflicts sentence to the brochures; add the Architect's G1 cases to `tests/app/conflicts.js`

**Reminders and confirmations**
- ⬜ One-tap Yes/No from email or WhatsApp for people who don't open the app (single-use, expiring links – Opus tier)
- ⬜ Unanswered 5 days out: suggest a free replacement (the leader is already told)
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

**On the day and afterwards**
- ⬜ **Serving today**: a way to ask emergency volunteers in one tap (the page itself is built)
- ⬜ A thank-you after serving, and now and then "You've served 12 Sundays this year"
- ⬜ Volunteer health in Church health tests: serving too often, not served in 6 months, teams resting on one person, trainees
  never signed off, positions declined often (call time or description may need fixing)
- ⬜ Late declines (within a day) noted quietly for coordinators and pastors only, as a possible sign of overload
- Left out on purpose: reading volunteers' own calendars for clashes (intrusive, data-hungry); a "fifth Sunday only" frequency

- ⬜ At the weekly release: a Did you know? tip about asking to serve with someone and asking privately not to, and a look at the
  brochures, setup tool and presentation for the Serving together screens

### Service and worship planning – being the best (noted 2 Dec 2026) ⬜
Service plan, songs, the music stand, service slides and the CCLI report are built (24–25 Dec 2026). What is left:

**Setting up and trying**
- ⬜ Service slides: the owner's set-up (`docs/SERVICE-SLIDES.md`), then a look at real slides in the church's theme (are 6 lines
  large enough to read?)
- ⬜ Try one real SongSelect download in Songs → Import songs

**The plan and readers**
- ⬜ A **Communion Sunday** version picked automatically on the church's communion Sundays
- ⬜ Plan by **sermon series** (series, passage and theme weeks ahead); optionally the lectionary readings filled in
- ⬜ **Live mode** during the service; actual times and a short debrief note afterwards; search past readings and preachers
- ⬜ For readers: how long the passage takes to read, a pronunciation guide and a link to hear it read
- ⬜ **Showing Bible text inside the app** needs a Bible API and the translation's licence (today: a link to a Bible website). Options to
  check (Opus, with the owner): Bible Gateway API (token needed, no open sign-up), YouVersion Platform (not for commercial use), API.Bible
  (free for open-licence Bibles), Bible Brain (text and audio; its licence has warning signs – only with written agreement)
- ⬜ **"Hear it read"**: a button that opens the passage in the publisher's own free audio (Bible.is, ESV.org, Bible Gateway)
- ⬜ The same "send what you need" idea for the **intercessor** and the **preacher**

**Songs and music**
- ⬜ Arrangements per song; import from OpenSong / OpenLP files and the old system; songs in **two languages** side by side
- ⬜ **Notes on the music** per musician, and the worship leader's notes shown to the band; **band follow-along** (must not use up the
  free database allowance); each musician's **own part** (lead sheets, rehearsal time and place)
- ⬜ Two-language slides; an export for OpenLP, FreeShow and ProPresenter; liturgy texts kept once and reused (check copyright)
- ⬜ **Automatic reporting** to CCLI if CCLI allows us access
- ⬜ Per song a MultiTracks / Loop Community link, a **set-list export** for playback software and a printable click/cue sheet

**Other things that make it better**
- ⬜ **Rehearsals** on the roster; **sound and tech** input list, stage plan and "needs" per item; song suggestions for the passage
- ⬜ Special services (weddings, funerals) with their own templates, and an outline that can be shared with the family

**Questions for the owner**
1. Does the church have SongSelect, and a CCLI Streaming licence for the live-streamed services?

## Phase 4 – Groups, attendance and check-in
Groups and attendance, kids check-in on a tablet with medical alerts and leader ratios, headcounts, volunteer check-in.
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
- 🟡 **Phone notifications** – built, set up and switched on (30 Dec 2026); a message arrived on an Android phone. Still to try: an
  iPhone from the Home Screen and a Windows computer; switching off and signing out; the serving and pastoral care nudges
- ⬜ Email (and later SMS) for people who can't sign in yet or haven't opened a message after a day – consent-aware
- ⬜ A care group (or other group) talking together, as on WhatsApp – private replies to the sender are done (0.72.0)
- ⬜ Let Administrators publish documents from the Archive to the membership application for the Rector too (they can already write, link or attach what it takes to become a Church Partner)
- ⬜ Weekly notices: **This week's notices** (People → Email a group) is built. Still to decide: a switch on Me so people choose to
  receive them, sending them in Messages too, and a past-notices list
- ⬜ **Events – the rest** (plan: `docs/COMMUNITY-PLAN.md` part 1; Events, sign-up and reminders 3 days and 1 day before were
  built in 0.102.0): a picture or poster on each event; places with a waiting list that moves people up; the organiser's own
  questions (dietary/medical as a ready-made choice with a POPIA note); an event naming its own organisers; repeating and
  several-day events; an optional cost with *Paid*; door check-in and walk-ins; later a sign-up link for guests. Steps 1.2–1.5
- ⬜ Church: to send event reminders by email too, set up the email robot (`docs/EVENT-EMAILS.md`, about 15 minutes)
- ⬜ Event reminders as phone notifications (with push notifications), so they arrive even when the app isn't opened

## Phase 6 – Member app and extras
Church Center-style member app (first part done: Me + Android app, Oct 2026), direct imports from other church management systems (groups, departments), NFC tags, AI help, leadership insights.
- ⬜ **Passkey sign-in on a new device** (follows the fingerprint and face lock, 0.154.0): signing in for the first time, or on a new phone, with a fingerprint, face or screen lock instead of an email link, a Google account or a code. Needs a server to check the passkey, so Cloud Functions and the paid Firebase (Blaze) plan; revisit when the church moves off the free plan. Sign-in is on `docs/architecture/RISKS.md`'s list, so it needs an Architect's read first.
- ⬜ **The lock in an App Store app** (only if one is ever made): it would need the same again with iOS's own lock; the page part
  (`js/biolock.js`) already has the one place that would change (`BioLock.device`).
- ⬜ Remove the older Android app's bridge from the website once no phone uses it
- 🟡 Church: set up AI for Ask in your own words (`docs/AI-SEARCH-SETUP.md`) – App Check key added (0.45.1); still to do: privacy notice, App Check enforced for AI Logic, switch it on in Settings → Apps and try a question
- 🟡 **Help: ask a question** – built in 0.111.0 (`docs/CHANGELOG.md`); church to do: switch on AI (`docs/AI-SEARCH-SETUP.md`) for written answers (without it, Help shows the matching help pages), add the AI sentence to the privacy notice, and try some real questions. Follow-ups:
  - ⬜ A monthly limit per church (today: 12 questions to the AI per ten minutes from one device; the free Gemini allowance does the rest)
  - ⬜ A thumbs up/down under each answer, and a list for Administrators of questions that found no answer, so they know which help pages to write (needs a decision on keeping questions: POPIA – today nothing is kept)
  - ⬜ Help pages in the member's own language (today the AI translates the answer; the pages themselves are English)
  - ⬜ A "Help" button on each page that opens Help already asking about that page
  - ⬜ Keep the rest of the help open in a small window while following a chip (noted 4 Dec 2026): when someone is in Help and clicks a chip that takes them to a page of the app, the rest of the help opens in a little window, so they can read what it says while they do the task on that page. Open: how it looks and behaves on a phone.
  - ⬜ Help follow-ups from the 10 Dec 2026 skim of pull request 321 (none urgent):
    - `docs/help/README.md` still says the `Go:` line feeds the "Open …" button; the link is now called **Do this now**.
    - Correct the changelog's "in the person's own language" for Show me: the buttons are translated, but each step's sentence comes from the English help page (see the Phase 6 item on help pages in the member's own language).
    - Show me waits half a second before pointing at the screen (`js/mod-help.js`, `show`); better to wait until the screen is drawn. It fails gently today ("Look for …").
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
  - ⬜ Archive: remove an attachment and, where the item still needs the file, replace it with a link to the file so it is kept in one place (noted 5 Dec 2026). Open: who may remove attachments, whether removals are logged, and how an item with only a link is shown.
  - ⬜ Library: send the three-week reminder by BulkSMS from Church & Trellis itself
  - ⬜ Library: messages to the librarians from under-18s (0.146.1) – for the church to decide: should a librarian's **reply** to a child also go to the group that saw the child's message? Today it goes to the child alone, as any reply, so the safeguard works one way: the responsible adult sees what the child wrote but not the answer, and a private thread between a volunteer and a child can carry on from there (not a new kind of exposure – children can already message ministers and group leaders privately). **The Architect advises yes** (`claude/message-librarians-second-read-fable.md`, finding 3); it needs its own small design (a reply has one recipient today), Opus to build it and its own read of the rules. Also: should someone still marked as a child after their 18th birthday be listed for Administrators (Church health), since they are treated as under 18 until their record changes?
  - ⬜ Library: the extra adult on an under-18's message may be someone who never sees it (the Architect's second read, finding 4; not blocking). The rules take Settings → Designated jobs as they stand: if the only children's minister has left the church, has no sign-in or never opens the app, the child's message still "goes to the librarians and the children's minister" and the secretary and Rector are not tried, so in effect the librarians have it alone. A Church health line, and a mark on Settings → Access and roles → Designated jobs, when a holder of the children's ministers or church secretary job has left, is not on the app, or all three groups (children's ministers, church secretary, Rector) are empty. Sonnet (screens and `js/health.js`), no rule change.
  - ⬜ Library: message the librarians – built in 0.146.0 (option B). Left: the owner to confirm that attendees may write to the librarians even when Settings → Attendees doesn't let them write (today: yes); a Sonnet to polish the button and its window; the 19 further languages (`docs/architecture/handover/message-librarians-words.md`); whether a message to the librarians should fall back to the Office when no librarians are chosen (today the button is hidden).
  - 🟡 Library: the final lock in the database rules (and reopening for 1 read) – built on branch `library-final-lock`, waiting for the
    Architect's read
  - ⬜ Library: erasing a person leaves their name on returned loans for up to a year, and "everything held about them" leaves loans out (found 9 Dec 2026, the design's F2).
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
  - ⬜ Church Words (Terminology) for "Council", "Leadership" and "Library", and demo data for the three pages
  - ⬜ Fluent speakers to check the new wording in every language (drafted by Claude), including the 0.54 words (terms of
    office, library reminders, formatting buttons)
  - ⬜ Formatting (0.54): use it for other documents shown in the app – the privacy notice, help pages, the church's own notices
  - ⬜ Library: switching on "View as" while the Library is open can leave it on "Fetching the books…" until another page is opened
  - ⬜ Library: when **Check the catalogue** only put star ratings right, its message still says the catalogue was already right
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
  - ⬜ O1, the robot's part (with 062/063): verify each registration against the church's own public card (`reg` in `public/hub`)
    before counting it or giving a licence; the rules already let a church take over an unverified registration after 7 days.
  - ⬜ App Check for the database: give the Elvanto and email robots an App Check debug token (GitHub secret), then
    `appCheckFirestore: true`, watch a week, then Enforce (`docs/FIREBASE-SETUP.md` "App Check").
  - ⬜ G4: make `_at` required on the 19 lists once older records are stamped and two weeks have passed.
  - ⬜ Fable: a second look at G1, S1 and O1 when credits allow (cheap: the findings file and those rules only).
- ⬜ **Architect (Fable): final read of the security-rule changes** of "Download only what changed" (032), petty cash
  (stages 1–3 and the finish), the office's rules (060) and sign-in codes with PINs (0.86–0.87) – the prompt to paste is in `docs/architecture/handover/rules-review-fable.md`; Fable writes
  `rules-review-fable-findings.md`, then the Senior (Opus) makes any fixes.
- 🟡 **The free database allowance.** "Download only what changed" is built and Usage → Database use shows what is used. It still ran out
  on 29 Dec 2026 at about 22:55. Decided 30 Dec: stay on the free plan, repair members' roster download first (the roster on small
  pages: `claude/roster-pages-design.md`, not built yet), note why each full download happens, and look again before about 80 members
  use the app on Sundays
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
  - ⬜ Owner: check the last steps of `docs/OFFICE-SETUP.md` (the office's rules were published 28 Dec 2026 and the Office robot runs):
    yourself in `owners` (7), the web key restricted (9)
  - ⬜ 063, rest: check registrations against the public card (needs 011) and issue trial and grant licences (needs 061); then run every 15 minutes.
    **Its prayer-circle part must still run only once a day** then: it reads every `approved`, `cards` and `turns` record on each run, so at
    96 runs a day 100 churches would use more than half the office's free daily reads.
- ⬜ Licence follow-ups: have a lawyer (ideally South African) check the wording and the copyright holder (the owner personally or Stone Table Tech Solutions); check that the libraries Church & Trellis uses allow this licence; register the Church & Trellis name and logo as a trademark; ask the lawyer about code written with AI tools.
  Owner, after merging 0.125.5: open `app.churchandtrellis.com/office.html`, sign in with the Church & Trellis Google account and check the page (it is nearly empty until churches report, task 062). "Give a free year" only records the grant; licences come with 061 and 063 (rest).
- ⬜ **050** – guides, brochure, a short terms page and this phase brought up to date once the helper works.
- ⬜ A lawyer checks the terms page (`site/terms.html`), then the "Draft" line comes off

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
- ⬜ The robot guides (roster reminders, event emails, AI search) and `RULES-AUTOPUBLISH.md` name Christ Church Howick's own project and
  copy: word them for any church
- ⬜ In a church's copy the "Sync Codebase to Google Doc" workflow fails after every update: let it run only in `pian1966/church-hub`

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
- ⬜ **Switch on prayer cards between churches, with shared answers to prayer** (`Coffee.CIRCLE_LIVE`, `Coffee.THANKS_LIVE`): built, and
  switched off. Before it: the office's rules published again and a fluent speaker's check (`prayer-cards-office-fluent-review.md`,
  `prayer-cards-thanks-go-live.md`). A wrong registration is put right by hand on the owner's page.
- ⬜ Refresh coffee prices twice a year, and the "start hidden" countries each January (`docs/PRICES.md`).
- ⬜ Ask an accountant: is subscription money taxable income for the owner (it is, unless a registered NPO/PBO receives it)?

**Decisions waiting**
- ⬜ Who receives the subscription money: personally, a company, or an NPO/PBO (task 059).

## One app, one feel ⬜ – later, after roster testing
**Decided (24 Nov 2026):** don't rewrite from scratch or change language; review and unify instead (`docs/architecture/COHESION-PLAN.md`).
- 🟡 Polish: the slim header, icons, Home, People, Library and roster changes were done on 29 Dec 2026. Still to do: the new look of
  Rosters and Me (after the rostering finish; project document `claude/ui-review-and-polish-plan-29-dec-2026.md`)
- ⬜ Three buttons are wider than a phone in some languages: on Usage (isiXhosa), and on a person's page "Use this address" (Afrikaans,
  Sesotho) and adding a parent or guardian (Sesotho)
- ⬜ Rebuild only the parts a review finds genuinely tangled (perhaps `js/store.js` or `js/app.js`)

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
