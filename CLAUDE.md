# Working on Church & Trellis – the map

Plain HTML/CSS/JavaScript, no build step (`index.html`, or the GitHub Pages site). Talk to the church in plain English; the users are not technical.

**Don't read every doc at the start.** Use this page to find the file for the task, then read only the part that applies:
`docs/ARCHITECTURE.md` (find the section by its `##` heading) and, for anything touching personal information, the matching
section of `docs/POPIA.md`. `docs/ROADMAP.md` lists only work still to do; finished work goes to `docs/CHANGELOG.md`, which nobody needs to read.

## Which file does what
| Area | Code | Words (`T('…')`) | Tests |
|---|---|---|---|
| Shell: sign-in, roles, router, Home, UI helpers | `js/app.js` | `js/i18n/common.js` | `tests/app/admin.js`, `signin.js` |
| Actions under buttons or ☰, icons on buttons and tabs, tooltips, drag to reorder | `js/polish.js` | `js/i18n/common.js` | `tests/app/roles.js` |
| Data layer (demo or Firestore), who may ask for what (`plan()`) | `js/store.js`, `js/firebase-config.js` | – | `tests/rules.test.mjs`, `tests/fake-firebase.js` |
| Which church a page talks to (`?c=<projectId>`, remembered on the device; loads before `firebase-config.js`) | `js/church.js` | – | `tests/church.test.js`, `tests/app/signin.js` |
| Offline: files kept on the device, the data copy, the notice; everyday changes that wait and are sent box by box when back online (stage 1 of `docs/OFFLINE-SAVING-PLAN.md`; what may wait is `Offline.WAIT`), clashes, the shared or public computer tick box | `sw.js`, `js/offline.js` (rules), `js/store.js` (`wipe`, `blocked`, `queue`, `sendWaiting`), `js/app.js` (`workOffline`, `offlineBar`, `clashAsk`) | `js/i18n/common.js` | `tests/offline.test.js`, `tests/app/offline.js` |
| People: registers the page, to-do list, upgrades, events | `js/mod-people.js` (loads last) | `js/i18n/people.js` | `tests/app/people.js` |
| People: shared helpers (who sees what, consent, ages, couples) | `js/people/core.js` | `js/i18n/people.js` | |
| People: the list and Church at a glance | `js/people/directory.js` | `js/i18n/people.js` | |
| People: a person's page (photo, notes, ID, guardians, homes, serving) | `js/people/profile.js` | `js/i18n/profile.js` | `tests/app/people-details.js` |
| People: Add / Edit details, consent, a death, marking as left | `js/people/edit.js` | `js/i18n/edit.js` | `tests/app/people-details.js` |
| Inviting people to Church & Trellis (email, WhatsApp, sign-in codes), People → Invitations, the first sign-in (`appFirstSeen`); the welcome on the sign-in screen (`#/start`) and Home's Android app prompt are in `js/app.js` | `js/people/welcome.js` | `js/i18n/people.js` | `tests/app/welcome.js` |
| Households, couples, late spouses, duplicates | `js/people/households.js`, `js/households.js`, `js/duplicates.js` | `js/i18n/households.js` | `tests/households.test.js`, `duplicates.test.js` |
| Advanced search, Change selected… | `js/people/search.js`, `js/people-search.js` | `js/i18n/search.js` | `tests/people-search.test.js`, `tests/app/people.js` |
| Rosters, services (incl. Print or download the roster: Sundays across, positions down, PDF writer) | `js/mod-rosters.js`, `js/roster.js`, `js/roster-pdf.js`, `js/serving.js` | `js/i18n/rosters.js` | `tests/roster.test.js`, `roster-pdf.test.js`, `serving.test.js`, `tests/app/roles.js` |
| Draft rosters and team leaders (`docs/ROSTERING-PLAN.md`; rules and data built 0.138.2, screens next): who sees a draft is only ever `RosterCore.isVisibleTo`, what a leader may do only `Hub.can('rosters.…', teamId, 'yyyy-mm')` (`Access.TEAM_PERMS`) – never worked out in a screen. A rule change here changes `tests/rules-rostering.mjs`, which runs against the real rules and against the copy | `js/roster.js`, `js/access.js`, `js/store.js` (`backfillAssignmentState`, `setRosterMonth`, `publishRosterMonth`, `setTeamLeaders`, `acceptJoin`, `removeServices`…), `firestore.rules` | – | `tests/rules-rostering.mjs`, `rules-rostering.test.js`, `tests/app/rostering.js` |
| Roster reminders (catch-up plan step 5: rules and data; `docs/ROSTERING-PLAN.md` "Reminders"): what is due when (counted back from each service's own day: a nudge 7 days before, the first 4, the final 2, a Messages-only note the day before; each switchable; one message per person, kind and day; quiet hours, away), the roster team told when someone switches reminders off (`ro_` notes), each person's choices and SMS agreement (`remindPrefs`), the robot's copy of one address (`remindTo` – only what People says, opened one at a time), the notes of what was sent (`turnReminders`) and the month's SMS count (`smsUse`); Messages reminders written by each person's own app (`Store.remindTick`). The hourly reminder robot (step 6): moves overdue "Ask the next free person" chains on, emails and texts what is due, claims each before sending, counts only in its public log (set up: `docs/ROSTER-REMINDERS.md`). The screens (step 7) are next | `js/remind.js` (rules), `js/store.js` (`reminders`, `setReminders`, `setSms`, `setRemindPrefs`, `remindOffNotes`, `syncRemindCopy`, `remindTick`), `js/mod-messages.js` (`tomorrow`, `remindoff`), `js/mod-rosters.js` (the timer), `firestore.rules` "Roster reminders", `robot/roster-reminders.js`, `.github/workflows/roster-reminders.yml` | `js/i18n/rosters.js` (the emails and SMS, the day before), `js/i18n/common.js` | `tests/remind.test.js`, `tests/roster-reminders.test.js`, `tests/rules-rostering.mjs`, `tests/app/rostering.js` |
| Leave (Leave Manager built in) | `js/mod-leave.js`, `js/leave-core.js`, `js/leave-import.js` | `js/i18n/leave.js` | `tests/leave-import.test.js`, `tests/app/admin.js` |
| Me (members' own page) | `js/mod-me.js` | `js/i18n/me.js` | `tests/app/roles.js` |
| Groups: one menu entry with tabs for Care Groups, Midweek Groups and Leadership (`inGroups: true`), "My groups" | `js/mod-groups.js`, `js/app.js` (`listed`, `groupMods`) | `js/i18n/common.js` | `tests/app/life.js` |
| Care groups | `js/mod-care.js`, `js/care.js` | `js/i18n/care.js` | `tests/care.test.js`, `tests/app/care.js` |
| Pastoral care and visits (`docs/PASTORAL-VISITS-PLAN.md`; data layer built 0.146.9, screens next): the care list, visits and notes, needs, "Someone is unwell", the communion round, returns, reports, the concern contacts. Who sees what is only ever `Visits.*` and the rules – never worked out in a screen; not in version history. Rule steps: `tools/rule-steps.mjs` | `js/visits.js` (rules), `js/store.js` (`careSave`, `visitSave`, `careFollow`, `careOpen`, `careTick`, `careSweep`…), `js/access.js` (`careCoord`, `communion`, `careConcern`, `carers`, part `visits`), `firestore.rules` "Pastoral care and visits" | `js/i18n/settings.js` | `tests/visits.test.js`, `tests/rules-visits.mjs`, `tests/rules-visits.test.js`, `tests/app/visits.js` |
| Life groups (Bible studies, midweek groups; care-group records with `type: 'life'`) | `js/mod-life.js`, `js/care.js` | `js/i18n/life.js` | `tests/care.test.js`, `tests/app/life.js` |
| Midweek Groups online: this week's meeting and notes links (`studies`), the message (about `study`), the Home card on the day, Past studies | `js/studies.js` (rules), `js/mod-life.js`, `js/mod-messages.js` (`studyPart`) | `js/i18n/life.js` | `tests/studies.test.js`, `tests/app/life.js`, `tests/rules.test.mjs` |
| Leadership (the Council, elders, leaders: roles, titles, portfolios; `leaderBodies`) | `js/mod-leaders.js`, `js/leaders.js` | `js/i18n/leaders.js` | `tests/leaders.test.js`, `tests/app/records.js` |
| Archives (inside Library; minutes, plans, contracts, appraisals; role access; files in parts) | `js/mod-archive.js`, `js/mod-library.js`, `js/archive.js`, `js/store.js` (`extras`, `saveFile`) | `js/i18n/archive.js` | `tests/archive.test.js`, `tests/app/records.js` |
| Library (books, loans, librarians). The catalogue is also kept on a few pages (`libraryCatalogue`) and what is on loan in `libraryStats/out`, both kept in step by `Store` – screens save books only through `Store.put` / `Store.booksPatch` and lend, return, mark lost or delete a loan only through `Store.libraryLend` / `libraryReturn` / `libraryLost` / `libraryLoanPurge` (`docs/architecture/handover/library-reads-design.md`) | `js/mod-library.js`, `js/library.js`, `js/store.js` | `js/i18n/library.js` | `tests/library.test.js`, `tests/app/records.js`, `tests/app/library-pages.js`, `tests/rules-library.mjs` |
| Messages (inside the app; message groups; replies; what attendees may do – `Msg.attendeeCan`, `Hub.attendee()`; Petty cash's own messages: about `petty`, shown by `PettyUI.note`) | `js/mod-messages.js`, `js/messages.js` | `js/i18n/messages.js` | `tests/messages.test.js`, `tests/app/messages.js` |
| Privacy pages, law by country | `js/mod-privacy.js`, `js/privacy-law.js` | `js/i18n/privacy.js` | `tests/privacy-law.test.js` |
| Import (Elvanto, Leave Manager), Elvanto updates, robot | `js/mod-import.js`, `js/elvanto-import.js`, `js/elvanto-sync.js`, `robot/robot.js` | `js/i18n/import.js` | `tests/elvanto-*.test.js`, `robot.test.js`, `tests/app/imports.js`, `elvanto-leave.js` |
| Help: ask a question (typed or said), answered by AI only from `docs/help/`, or the matching pages without AI; browse by topic; the pages are read from the website | `js/mod-help.js`, `js/help.js` (rules), `css/help.css`; the answers are `docs/help/*.md` | `js/i18n/help.js` | `tests/help.test.js`, `tests/app/help.js` |
| About (version, check for updates, developer) | `js/mod-about.js`, `js/version.js` | `js/i18n/common.js` | `tests/app/roles.js` |
| Brochures (printable, three: for members, for other churches and for administrators; admins open them from About) | `brochure.html` | – (English) | `tests/versions.test.js`, `tests/app/roles.js` |
| Settings (incl. Attendees), countries, terminology, Translations | `js/mod-settings.js`, `js/countries.js`, `js/wording.js`, `js/mod-words.js` | `js/i18n/settings.js` | `tests/countries.test.js`, `wording.test.js`, `tests/app/languages.js` |
| Language engine, 22 more languages (Sesotho kept up to date; the other 21 before a release); Sesotho as written in Lesotho, made from `st.js` | `js/i18n.js`, `js/lang/<code>.js`, `js/sesotho.js` | – | `tests/i18n.test.js`, `sesotho.test.js` |
| Who can see what, in one place: roles, What Pastors can do, Attendees, Settings → Apps, each part's permissions and jobs (keepers) | `js/access.js` | (words of the parts that use it) | `tests/access.test.js` |
| Settings → Access and roles (one page: a card per kind of person from `Access.summary`, jobs, contact details, Care Groups, What Pastors can do, Attendees; `#/settings/attendees` and `/pastors` open it) | `js/mod-settings.js` (`renderAccessPage`), `js/access.js` | `js/i18n/settings.js` | `tests/access.test.js`, `tests/app/pastors.js`, `tests/app/roles.js` |
| Events: the Events page, organisers (`Access.JOBS.organisers`), signing up, reminders 3 days and 1 day before (in Messages by each person's own app; by email through the email robot, `docs/EVENT-EMAILS.md`), Home's "Coming up" | `js/mod-events.js`, `js/events.js` (rules), `css/events.css`, `robot/event-mail.js` | `js/i18n/events.js` | `tests/events.test.js`, `tests/event-mail.test.js`, `tests/app/events.js`, `tests/rules.test.mjs` |
| Names from a sheet, a photo or the microphone: Events → From a sheet, People → From a photo (Gemini reads the handwriting; matching on the phone, every name checked), someone new registered for an event, the microphone and "Sounds like" names in every find-someone box | `js/name-scan.js` (screens), `js/name-list.js` (rules), `js/voice.js`, `css/name-scan.css`; used by `js/mod-events.js`, `js/people/edit.js`, `js/people/directory.js`, `js/mod-care.js` (`CareUI.finder`), `js/app.js` (`findables`) | `js/i18n/common.js`, `events.js`, `people.js` | `tests/name-list.test.js`, `tests/app/names.js` |
| Community board, Marketplace: keepers approve every notice and listing; the corkboard and photo cards (`css/community.css`); the latest 3 notices on Home and Me (`BoardUI.card`) | `js/mod-board.js`, `js/mod-market.js`, `js/community-ui.js` (shared screens), `js/community.js` (rules) | `js/i18n/board.js`, `market.js` | `tests/community.test.js`, `tests/rules.test.mjs` |
| Security rules | `firestore.rules` | – | `tests/rules.test.mjs` |
| Subscription: a coffee a month, payment holidays, gifts, paying for another church; the prayer circle and prayer cards (`homeCard` on Home) | `js/mod-support.js`, `js/coffee.js`; paying: PayFast through `tools/payfast-door.mjs` (`docs/PAYFAST-SETUP.md`) – never put bank or account details in the repository | `js/i18n/support.js` | `tests/coffee.test.js` (the doorway too), `tests/app/support.js` |
| Home: What’s new and Did you know? (tips by access level; add news to `NEWS` with its date) | `js/tips.js`, `js/app.js` (`tipsCard`, `homeTags`) | `js/i18n/tips.js` | `tests/tips.test.js`, `tests/app/records.js` |
| Birthdays and wedding anniversaries: the card on your own Home and Me page on the day; 🎂 / 💍 beside a name where that date is shown – including the church directory, which carries the day and month (`birthDay`, `weddingDay`, never a year) for adults who agreed to Church directory; Birthdays and anniversaries this week on Home (Pastors and Administrators: everyone; carers and Midweek Group leaders: their groups' cards); Pastors' "May be a hard day" (audit-logged); no separate opt-out (removed 28 Nov 2026 – an old `noCelebrate` / `quiet` is ignored; the Church directory consent decides). Never for someone who has died, left, or is widowed, divorced or separated | `js/celebrate.js` (rules), `js/celebrate-ui.js` (screens), `css/celebrate.css`, `js/store.js` (`syncDirectory`) | `js/i18n/common.js` | `tests/celebrate.test.js`, `tests/app/celebrate.js`, `tests/rules.test.mjs` |
| Church health: the card on Administrators' Home – what is worth a look, marked Weekly / Every 2 weeks / Monthly (counts only, never names; each line opens the page to put it right; petty cash lines from `Petty.health` when it is on – lost slips, own approvals, possible splits and count differences for this financial year only) | `js/health.js` (rules), `js/health-ui.js` (the card; `homeCard` of People) | `js/i18n/health.js` | `tests/health.test.js`, `tests/app/health.js` |
| Usage: who is on the app, on right now, most used parts, versions, each person's level (Not on the app yet … Power user) – Administrators and Pastors only; each person's own app records `appUse/{personId}` (counts only, 35 days, POPIA "How Church & Trellis is used") | `js/usage.js` (rules), `js/usage-record.js` (the writer), `js/mod-usage.js`, `css/usage.css`, `js/store.js` (`usageAll`, `usageSave`) | `js/i18n/usage.js` | `tests/usage.test.js`, `tests/app/usage.js`, `tests/rules.test.mjs` |
| Undo and Version history: the Undo bar after a change (this device, last 20, 30 minutes); Version history on a person's page (Administrators and Pastors) – what changed, who, put back all or one field; versions in `history/{id}`, 90 days, never medical notes, photos, ID numbers or PINs (POPIA "Version history and Undo"). A new kind of record gets a history by adding it to `History.COVER` and to the lists in `firestore.rules` (okHist) | `js/history.js` (rules), `js/history-ui.js` (screens), `css/history.css`, `js/store.js` (`versioned`, `Live.saved`, `historySave`) | `js/i18n/history.js` | `tests/history.test.js`, `tests/app/history.js`, `tests/rules.test.mjs` |
| Owner's dashboard (Creator Dashboard): how many churches are live and paying, people on the app, income, growth, countries, versions, which parts of the app are used, churches needing attention – counts for a church as a whole, never about a person. A page outside the app, English only; today it shows made-up sample data until the office robot (tasks 060–067) sends real counts; the repository is public, so real figures never go in it | `office.html`, `office/office-rules.js` (the sums, pure), `office/office-page.js` (the screen; `OfficeData.load` is where real data will come from), `office/sample.js` | – (English) | `tests/office.test.js` |
| The office (Church & Trellis's own small Firebase project: the record of churches, their counts, licences, grants – never anything about a church's people), its rules and robot; the owner's clicks are `docs/OFFICE-SETUP.md`. Change the rules and their tests together; the owner re-publishes them by hand | `office/firestore.rules`, `office/firebase.json`, `js/office-config.js` (public settings), `robot/office.js`, `.github/workflows/office-robot.yml` | – | `tests/office-rules.test.mjs`, `tests/office-robot.test.js` |
| Petty cash (`docs/PETTY-CASH-PLAN.md`: stage 1 built, offline spends built; stage 2 month end built – the Month end tab, counting and closing, approving the adjustment, confirming, the month summary with Print and Download; stage 3 rules built – transfers between tins (`Petty.newTransfer`, `transferMove`; both tins move in one transaction) and the own-spend switch per tin (`Petty.setSelf`, `Store.pettyTinSwitch`); stage 3 screens built: Church health lines, the year's total on the month summary (`Petty.yearStart`, `settings.financeYearStart`), the low-tin To do; finished 0.134.0: Messages – `Petty.notices`, one person each, id made from what it is about so never twice, `firestore.rules` `pettyNote`, sent after the database has the change (`Store.onPettySaved`); names kept with the records, `pettyNames`): the Petty cash page, Record a spend, approvals, top-ups, tins, settings; tins (`pettyTins`), spends, top-ups and adjustments (`pettyEntries`), slip photos (`pettySlips`), month counts (`pettyMonths`, stage 2: Month end tab `#/petty/month`, summary `#/petty/summary/<tin>/<month>`); balances, who may approve, every change (`Petty.submit`, `approve`, `lostSlip`…), Church health counts; saving moves the tin's running total in the same write (`Store.pettySave`, a transaction; offline, a person's own spend waits whole and is sent with it) | `js/petty.js` (rules), `js/petty-report.js` (the Reports tab’s sums), `js/mod-petty.js` (screens), `css/petty.css`, `js/store.js` (`pettySave`, `pettyTinSave`, `pettySlip`, `pettyDeleteDraft`) | `js/i18n/petty.js` (screens, and the messages `js/petty.js` throws), `js/i18n/settings.js` (its name) | `tests/petty.test.js`, `tests/petty-report.test.js`, `tests/rules.test.mjs`, `tests/app/petty.js` |
| Demo data | `js/sample.js` | – | |
| Setup tool: sets up Church & Trellis at a new church from nothing (Google account, the church's copy on GitHub, Firebase, first sign-in, the settings before anyone joins) and keeps a come-back-later list of everything else a church can switch on, plus what's coming. English, one page outside the app | `site/setup.html` (the screens), `site/setup-kit.js` (the steps, the list, the rules) | – (English) | `tests/setup-kit.test.js`, `tests/versions.test.js` |
| Conference presentation (17 slides, speaker notes, three GIF clips; the last slide names the version it describes). The .pptx is the master copy; GitHub puts each new one into the Google Slides copy (`docs/SLIDES-AUTOPUBLISH.md`) | `docs/presentation/build.js`, `docs/presentation/capture.py`, `tools/publish-slides.mjs` | – (English) | |
| Public website for other churches (features, languages, the coffee price and prayer circle – prices copied from `js/coffee.js`; one file, English, not part of the app or its version) | `site/index.html` | – | |

The browser test is `node tests/app.test.js` (needs Playwright); it starts the browser and runs each part in `tests/app/` in turn.
GitHub runs every test, including the rules against the Firestore emulator, on every pull request and on main after each merge (`.github/workflows/tests.yml`; a branch is tested once its pull request is open) –
in parallel jobs (the browser test is cut into four parts, A–D, each running some of `tests/app/` through `PARTS=…`; a **new file in `tests/app/` must be added to one of the four lists in `tests.yml`** – the check fails until it is – and to the default list in `tests/app.test.js`; the last job, `test`, is the one "Protect main" waits for), except when a change only touches the public website (`site/index.html`) or the documentation (`docs/`, `*.md`): then the check skips the tests and turns green at once.

**Small changes – quick checks only.** For wording, translations, labels, help pages and docs, colours or spacing in
`css/hub.css`, and version numbers – no change to how anything works – don't run the browser test yourself: run the quick
ones (`for t in tests/*.test.js; do [ $t = tests/app.test.js ] || node $t > /dev/null || echo FAIL $t; done`, a few
seconds) and push. GitHub runs the full browser test on the pull request, and main can't be merged until it passes (the
"Protect main" ruleset requires it). If GitHub's test fails, fix it on the same branch. Anything else – new features,
changes to logic, `js/store.js`, `firestore.rules`, who sees what, the Android app – gets the full browser test before pushing.

## Planned work (`docs/architecture/`)
Before doing any task in `docs/architecture/tasks/`, read `docs/architecture/DECISION.md` and `TARGET.md`, then the task file.
Choosing an AI for a task: `docs/architecture/MODELS.md` (which tier does what). Each task names its tier in its **Model** line.
A session should say which tier it is running at, and stop and ask if the task's tier is stronger than the session's.

## Rules
- **App order** (left menu, Home, Settings → Apps) is `Access.MENU` in `js/access.js`: Me first, then by theme. Put a new app under the
  heading it belongs to, and confirm its place with the church before coding it.
- New features are modules (`js/mod-*.js`) registered with `Hub.register`; a big module can be split like People
  (`js/people/*.js` share helpers through `PeopleParts`; add a new file to `index.html` before `js/mod-people.js`).
  Data goes through `Store` only, never localStorage directly.
- Rules files (`roster`, `leave-import`, `elvanto-import`, `elvanto-sync`, `households`, `people-search`, `duplicates`, `countries`,
  `privacy-law`, `wording`, `serving`, `roster-pdf`, `remind`, `care`, `messages`, `access`, `badges`, `leaders`, `archive`, `library`, `community`, `studies`, `events`, `name-list`, `sesotho`, `tips`, `coffee`, `church`, `celebrate`, `health`, `usage`, `history`, `petty`, `petty-report`, `offline`, `visits`, `office/office-rules.js`, and `site/setup-kit.js`) stay pure and tested: run their `node tests/<name>.test.js` before committing.
  Test data is made up (`tests/fixtures`); never add a real export to the repository.
- Advanced search only offers fields a role may see – never medical/pastoral notes or collection restrictions.
- Member-facing text goes through `T('…')` with a line `[English, Afrikaans, isiZulu, isiXhosa]` in the `js/i18n/<area>.js` of the part
  that uses it (`common.js` if several parts use it), **and** in `js/lang/st.js` (Sesotho, kept up to date like the other four):
  it is large, so don't read it – find a neighbouring English line with grep and add yours next to it. `node tests/i18n.test.js`
  fails if any of these five misses a line. **Don't** add new lines to the other 21 `js/lang/<code>.js` files: until Church & Trellis
  is released to other churches they are translated in one go (`docs/RELEASE.md`); meanwhile they show English, the test
  counts them, and Home reminds Administrators every 3 days. Never copy the English in as a "translation".
- **Screen layout** (every page the same, so the app feels like one app): `page-head` (h1, one-line lead, then buttons on the
  right) → tabs as `<nav class="seg">` *under* the title → the content. **One main button** (`btn primary`); other page actions through
  `Hub.menu(T('More'), [buttons])` and a row's rare or destructive actions through `Hub.menu('⋯', [...], 'row-menu', label)`: up to three show as
  buttons with icons (icon buttons on a row), four or more go under ☰ – never write a "More ▾" of your own, and never a big red button on every row.
  Icons and tooltips come from `js/polish.js` (by the `data-act` name; add a rule or hint there). ☰ means "more actions"; the apps button is a grid. Don't show empty sections, empty filter tabs or two "nothing here" messages – show one
  friendly empty state with the main button. Fold search/sort/filters in a `<details>` until used. Sentence case for labels
  ("On loan", not "On Loan"). Required boxes get `class="field req"` (shading), not red asterisks. Check new screens at phone width (390px).
- Dropdowns: write a plain `<select>`; `findables()` in `js/app.js` turns every one into a box that opens the whole list and
  narrows it as you type (the select stays underneath and keeps the value, so `.value`, `change` and Playwright's `selectOption` work).
  `class="findable"` marks a list of names (its hint says so); `data-plain` leaves a select as it is. In tests, click `.find-in` to use the box.
- Say "household" on screens for a `families` record. Boxes that must be filled in get `class="field req"`; never write "(optional)".
- **Who can see what is kept in one place: `js/access.js`** (roles, What Pastors can do, Attendees, Settings → Apps, and each
  new part's permissions and jobs such as keepers). A new part adds an entry to its `PARTS` and asks `Hub.can('<part>.<what>')`
  – it never keeps its own access settings. A part not built yet can be marked `soon` there (a placeholder nobody sees).
- Changing who sees what means changing, together: `js/access.js`, `firestore.rules`, `plan()` in `js/store.js`, the POLICY copy in `tests/fake-firebase.js`,
  and `tests/rules.test.mjs` / `tests/app/*.js`. Once merged, `.github/workflows/publish-rules.yml` tests and publishes the rules (when the church has set up
  `docs/RULES-AUTOPUBLISH.md`); until then, tell the church to re-publish them (FIREBASE-SETUP.md step 7).
  Keep `firestore.rules` to plain keyboard characters (no curly quotes or dashes): the Firebase console rejects them. Put a helper function that one section uses
  inside that section's `match` block: Firebase refuses to publish a file with too many top-level functions, which no test on GitHub's emulator shows.
- `js/leave-core.js` is a copy of `assets/core.js` in the `leave-manager` repository (also used by its Apps Script). Change both together.
- The robot's log is public: never print names, dates or emails.
- Privacy (POPIA): every new piece of personal information needs a purpose, a consent or lawful basis, an access rule by role,
  and audit logging for sensitive views (read the matching section of `docs/POPIA.md`). Never commit real church data, names, keys
  or passwords – the repository is public.
- Every change that reaches the website raises the version in `js/version.js` (`node tools/stamp-files.js` then writes its date and time – South African time – itself; don't type them): the middle number for new
  features, the last for fixes. Then run `node tools/stamp-files.js`: it gives each file in `index.html` (and each language
  file) a fingerprint of its contents after `?v=`, so phones download only the files that changed; `node tests/versions.test.js`
  checks it. Don't type `?v=` numbers by hand. On a merge conflict in `js/file-versions.js`, take either side and run it again. On a conflict in `index.html`, **keep the lines
  from both sides** – never drop a `<script>` or `<link>` line, or that side's feature quietly vanishes from the app – then run it again
  (it fixes every `?v=`); `node tests/versions.test.js` fails if a file in `js/` or `css/` isn't loaded.
- Brochures: when a release adds a feature (middle number up), read `brochure.html` (three brochures: members, other churches, administrators) and add or change what members, other churches or administrators
  would notice – keep each panel within its A4 third – then set its `reviewed-for` to the new version (`node tests/versions.test.js` checks it).
  Never claim anything the app doesn't do, and no prices.
  **Panel fit is checked by the browser test** (`tests/app/admin.js`, Browser B on GitHub: "the brochure for other churches opens, fits"),
  which fails when any panel's text is taller than its A4 third. Before pushing a brochure change, run the Browser B parts locally
  (`CHROME=/path/to/chrome PARTS=people,admin,elvanto-leave,community,leave-more,ask node tests/app.test.js`) or keep each added sentence short
  (the "Sundays that run smoothly" panel of the other-churches brochure is already full: 0.124.0's roster sentence broke it).
- Presentation: keep it up to date. When a change alters anything the slides or their speaker notes say (or adds a feature
  worth showing), change `docs/presentation/build.js` and rebuild the .pptx in the same pull request (README there; new
  screenshots with `capture.py` when screens changed); when the middle number goes up, rebuild it anyway so its last slide
  names the new version. Never edit the Google Slides copy: it is replaced from the .pptx after each merge.
- **Setup tool** (`site/setup.html`, `site/setup-kit.js`): keep it in step with the app, in the same pull request.
  A new part of the app (a new `Hub.register` id) needs a `GROW` item (or a `STEPS` entry) with it in `mods`, or a `NOT_SETUP` line
  saying why – `node tests/setup-kit.test.js` fails until it has one. A feature an Administrator would switch on, fill in or set up
  gets a `GROW` item with `since` = its version (returning Administrators see it marked "New"); something on `COMING` that is now
  built moves to `GROW`; a change to `docs/FIREBASE-SETUP.md` (or to the shape of `js/firebase-config.js`) changes the matching
  step (or `configFile()`). When the middle number goes up, read `site/setup-kit.js` and set `reviewed-for` in `site/setup.html`
  (`node tests/versions.test.js` checks it). Plain, warm English for people who are not technical; never ask for passwords.
- What's new on Home: every release that changes what people see or can do – features and noticeable fixes – adds one plain
  sentence to the top of `NEWS` in `js/tips.js` (today's date; `who`/`not`/`app` so only the people it concerns see it), with its
  words in `js/i18n/tips.js` and `js/lang/st.js`. Add a Did you know? tip too when there's a new thing worth discovering. When the
  middle number goes up, set `NEWS_FOR` to it (`node tests/versions.test.js` checks it). When merging main into a branch, keep
  both sides' news lines.
  The church can reword the brochures (About → Brochures → Edit): their edits are tied to the original wording, so a line you
  change stops carrying their edit of it (Church & Trellis lists it for them) – change wording only where the feature changed.
- **Help answers** (`docs/help/*.md`): Help (`js/mod-help.js`) answers people's questions only from these pages, so they must stay true. When a change
  alters how something works, or what a button, tab or menu is called, change its answer in the same pull request (use the words on the screen,
  in `**bold**`; `For:` says who it is for; `Also asked:` lists other ways people say it; never describe what the app doesn't do). A new page must
  be added to `Help.PAGES` in `js/help.js` and to the table in `docs/help/README.md` (`node tests/help.test.js` checks it). Nothing a person types
  into Help is kept or logged (`docs/POPIA.md`, "Help").
- Other AI agents (Jules and Antigravity / Gemini) work here too, guided by `AGENTS.md`, which points to this file: keep the rules here.
  GitHub Copilot reads `.github/copilot-instructions.md` (also pointing here, with the rules it has missed): keep it in step.
  Work on your own branch from the latest `main`; on a conflict in `js/version.js`, take the higher version; in `index.html`, keep both sides' lines (see the version rule).
- At the end of a session: tick finished work off `docs/ROADMAP.md` by moving it to `docs/CHANGELOG.md`, and add new to-dos.
