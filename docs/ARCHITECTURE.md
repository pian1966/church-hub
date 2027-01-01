# Church & Trellis – architecture

Church & Trellis helps churches move from Elvanto, learning from tools such as Planning Center and ChurchSuite.
It is built in phases; each phase is usable on its own. **Read this file first in every new working session.**

## Principles
1. **Clean and self-explanatory.** Every screen says what it is for in one line; every action is a plain-English button. No jargon.
   Each page has **one main button**; occasional tasks go in a single, clearly labelled **More ▾** menu (`Hub.menu`), and rare
   row actions in a row's **⋯** menu – never deeper than that. See "Screen layout" in `CLAUDE.md`.
2. **Apps as cards.** Each area (People, Rosters, Leave, Privacy…) is a *module* that registers itself and appears as a card on Home. Modules can be switched on or off in Settings. New features = new modules, without touching the others.
3. **POPIA by design.** Privacy rules are part of the data model, not an add-on (see `POPIA.md`).
4. **Explainable rostering.** No random rostering. Families and friends who want to serve together are kept together; people who must not serve at the same time are kept apart; every suggestion says why.
5. **Phone first, works on a computer.** One web app, installable on phones; the Android app is the installed website (`android/`, `docs/ANDROID.md`).

## Layers
```
index.html                the single page app (no build step)
css/hub.css               design tokens + components
js/church.js              Church: which church this page talks to (?c=<projectId>, remembered on the device; TARGET.md section 2)
js/firebase-config.js     the church's Firebase project (empty = demo mode)
js/store.js               data layer: Store.get/put/remove/audit – demo (this browser) or live (Firestore)
js/roster.js              RosterCore: the rostering engine (pure functions, unit-tested)
js/leave-core.js          LeaveCore: Leave Manager's leave rules (copy of leave-manager/assets/core.js – keep in step until Leave Manager is retired)
js/leave-import.js        LeaveImport: reads a Leave Manager sheet (Excel or CSV tabs) and plans the import (pure, tested)
js/xlsx-lite.js           XlsxLite: small built-in .xlsx reader (zip + XML; no outside library)
js/elvanto-import.js      ElvantoImport: reads an Elvanto People export and plans the import (pure, tested)
js/elvanto-sync.js        ElvantoSync: when a leave change needs an Elvanto "Unavailable Volunteers" update (pure, tested)
js/households.js          Households: households, parents/guardians, couples and late-spouse suggestions (pure, tested)
js/people-search.js       PeopleSearch: Advanced search filters and logic (pure, tested)
js/duplicates.js          Duplicates: finding and merging people entered twice (pure, tested)
js/serving.js             Serving: the church's regular services (settings.serviceSlots; 8am, 10am, 5pm until changed), departments and positions as in Elvanto
js/i18n.js                I18n: the language engine and the list of more languages (tested)
js/i18n/<area>.js         the words in English, Afrikaans, isiZulu, isiXhosa – one file per part of the app (common.js for shared words)
js/lang/<code>.js         one file per further language (22, by continent), loaded only when someone chooses it (tested)
js/countries.js           Countries: 46 countries – regions (province/state/county…), postcode wording, dialling code, law (tested)
js/privacy-law.js         PrivacyLaw: the law the Privacy pages follow, from the church's country (POPIA, GDPR, UK GDPR…; tested)
js/wording.js             Wording: the church's own words (sets by denomination + renamed words), applied to the screens (tested)
js/care.js                Care: care groups – who is in which group, carers, and the card the group sees (tested)
js/messages.js            Msg: messages inside the app – who each audience is, who may send to whom, unread (tested)
js/leaders.js             Leaders: leadership groups (Council, elders, leaders) – roles, titles, portfolios, served before (tested)
js/archive.js             Archive: church records – folders (Year → Month by date), checking a date, who sees a record, files cut into parts (tested)
js/library.js             Library: the church's books – copies in and out, lending, returning, overdue (tested)
js/sample.js              made-up church for demo mode and tests
robot/robot.js            the Elvanto robot (GitHub Actions, every 15 min): does the waiting Elvanto updates (docs/ELVANTO-ROBOT.md)
js/app.js                 shell: sign-in, roles, router, Home, module registry, UI helpers (search matching, photos and
                          "Choose the face", the turning cross for long jobs, downloads)
js/mod-*.js               one file per module: me, people, rosters, leave, care, messages, privacy, import, settings, words (Translations)
js/people/*.js            the People module in parts: core, directory, profile, edit, households, search, contact-note… (mod-people.js puts them together)
android/                  the Android app: the installed website, a Trusted Web Activity (docs/ANDROID.md)
manifest.webmanifest      home-screen icon and name (iPhone "Add to Home Screen", Android browsers)
sw.js                     service worker: keeps Church & Trellis's files on the device so it opens without the internet (see Offline)
firestore.rules           database security rules: who may read/write what (POPIA)
tests/*.test.js           one per pure rules file above (roster, leave-import, elvanto-import, elvanto-sync, households,
                          people-search, duplicates, i18n, countries, privacy-law, wording, serving, care, messages) and the robot
                          (robot.test.js); made-up data in tests/fixtures
tests/rules.test.mjs      security rules (Firestore emulator)
tests/app.test.js         the app in a browser as every role, demo and live (live uses tests/fake-firebase.js); its parts are in tests/app/*.js
.github/workflows/tests.yml  runs all of these on GitHub for every pull request and on main after each merge (skipped when only site/, docs/ or *.md change)
```

### Data layer contract
Reads are synchronous from an in-memory copy (`Store.list('people')`); writes (`Store.put`, `Store.remove`) update the copy immediately and persist in the background.
Modules never know which mode they are in (apart from `Store.isLive()` for sign-in wording).

**Demo mode** (no Firebase settings, or `?demo` in the address): made-up people from `sample.js`, saved in this browser.

**Live mode**: Firebase Authentication (Google or email link) and Firestore in Johannesburg. Setup: the setup tool (`site/setup.html`, section "Setup tool") or `docs/FIREBASE-SETUP.md`.
- *Access list* `roles/{email}` = `{ role, personId }`. Only Administrators write it, from People → Edit details → App access
  (`No access` deletes it). The first Administrator is added by hand in the console, then Church & Trellis asks them to set up the church.
- *A shared sign-in*: people who share one email address (often a couple, up to 4) share `roles/{email}`. It keeps the first
  person (strongest role) in `role`/`personId`, and adds `roles` (every role among them, which the rules check), `also` (the others'
  ids, at most 3; the rules' `isMe()`/`meIn()` accept any of them) and `people` ({ id: { role, name, can, langs } }). After signing
  in they choose who is using Church & Trellis (`stage: 'choosePerson'`, remembered on that device until sign-out) and can switch
  (Switch person); Church & Trellis then loads as that person with their own role. `syncRole` rebuilds the entry from every person record
  with that email and access, and only removes it when it was that person's. Only Administrators can share a Pastor's or
  Administrator's sign-in. Security: the inbox is the key, so whoever reads it can be any of them – the rules allow the union.
- *One person, several documents*, because security rules protect whole documents, not fields. `store.js` splits on save and
  joins on load, so modules still see one person object:

  | Document | Holds | Read by |
  | --- | --- | --- |
  | `people/{id}` | name, household, category, email, mobile, active, app role (display copy), `photo` (version of their photo, if any), date added | Admin, Pastor, Roster coordinator, Children's ministry; the person |
  | `details/{id}` | everything else about the person: birthday, gender, middle name, maiden name, spouse or partner chosen by hand (`spouseId`, both people), home address, marital status, late spouse, key dates (wedding, died, funeral), staff details, Church Partner dates, date of death, "unknown" email/mobile, Elvanto ID (+ copy of family role) | Admin, Pastor; Children's ministry for children; the person |
  | `medical/{id}` | children's allergies and medical notes | **Children's ministry only** |
  | `notes/{personId}` | pastoral notes (`entries` list) | **Pastors only** |
  | `officeNotes/{personId}` | church office notes (`entries` list; Elvanto's Notes come here) | Admin, Pastor |
  | `elvantoFound/unavailable` | what the robot read in Elvanto's Unavailable Volunteers: names and dates only | **Admin only** (the robot writes it) |
  | `idNumbers/{personId}` | ID number (`value`) – fetched one at a time on **Show**, or all at once for an advanced search on ID number (a filter only, never a column or download); every view and search audit-logged | **Admin only**; the person sees their own |
  | `photos/{id}` | the photo (`data`: a 320 × 320 JPEG), fetched only when shown | adults: staff, the person, members when the adult is in the directory; children: Admin, Pastor, Children's ministry |
  | `directory/{id}` | name, mobile and `photo` version of adults with *Church directory* consent | everyone signed in |
- *Leave*: `leave/config` (types, levels, rules, holidays, `autoApprove`), `leaveRequests/{id}`, `leaveAdjustments/{id}`.
  `away/{id}` holds approved leave as dates only, so rosters and "Who's away" work without showing anyone's leave type or reason.
- Everything else is one document per item (`families`, `consents`, `teams`, `positions`, `skills`, `services`,
  `assignments`, `groups`, `blockouts`, `dsr`, `breaches`, `audit`, `settings/church`).
- Each role only subscribes to what `firestore.rules` lets it read (`plan()` in `store.js`), so nothing is refused.
  **When changing who sees what, change `firestore.rules`, `plan()` in `store.js`, the POLICY copy in `tests/fake-firebase.js`
  and the tests together.**
- Saves are written in the background; if the database refuses one, the person sees a plain-English message.
  Without the internet Church & Trellis shows the copy kept on the device and is view-only (see Offline).
  Changes made by others appear automatically (unless the person is typing or has a dialog open).

### Collections
| Collection | Holds |
| --- | --- |
| `settings` | church name, modules on/off, Information Officer, retention period, privacy notice |
| `people` | name (and middle name, and maiden name for women who are or were married), contact, household(s), category (Church Partner, Attender, Visiting Minister, Staff, Former member, Deceased), gender, home address, marital status (adults), late spouse, Church Partner dates, staff details (leave category, start date, working days – staff keep their category, so a Church Partner can be staff), key dates, date of death, child medical notes (special personal information), Elvanto ID; the photo, ID number and office notes are kept apart (see above) |
| `families` | households: `name` + `custom`. Shown via `Hub.familyName()`: named after its active adults ("Tim & Clare Jacobs", "Thandi Mokoena & Sipho Dlamini") unless `custom` is true; no "head of household". A person's main household is `familyId`; extra households (children of separated parents) are `householdIds` |
| `guardians` | the adults responsible for a child, independent of households: { childId, adultId \| name + phone, relationship, canConsent, primary, mayCollect, confirmed } (`js/households.js`) |
| `noCollect` | people **not allowed to collect** a child (e.g. a court order): { childId, personId \| name, note } – restricted, every view logged |
| `consents` | per person and purpose: given/withdrawn, date, how, recorded by, guardian for children. Also what they'd **like to receive** (weekly notices by email or in the app, prayer needs and missionary updates by WhatsApp or email, "Who is Jesus" on WhatsApp) – a choice never ticked isn't recorded |
| `notes` | pastoral notes (restricted) |
| `teams`, `positions`, `skills` | departments, positions and who serves where, how often (`frequency`: `weekly`, `monthly`, `quarterly` (0.108.0: at least 12 weeks apart), emergency-only (backup) or `break` (taking a break: stays on the team, never rostered); older `fortnightly` and `occasional` records remain readable) and at which services (`times`, service ids such as ["08:00","10:00"] or "09:30@hilton-hall"; empty = every service). From 0.161.0 also `at`, a "how often" for one service, and `pause`, a break from one service or `'*'` for the position with its last day or `''` (read only through `RosterCore.freqAt`, `servesAt` and `commitOf`; every save goes through `Serving.tidy`, which also turns the old `break` into `pause`; no record is rewritten just to bring it up to date: `docs/architecture/handover/per-service-frequency-design.md`). **Who may write it:** the roster team anything; a person their own record – these boxes only, and where someone looks first only what serves no more than before (`Serving.eases`, the rule `eases`: one list of cases runs against both, `tests/fixtures/serving-less.js`) – and they may delete it (stop). Anything more is a `serveOffers` request about one service (`slot`; `'any'` = the shared "how often"), cut by `Serving.split`, answered by `Store.answerServing`. Screens call only the functions in `docs/architecture/handover/per-service-frequency-screens-sonnet.md`. **Places that no longer match:** the roster team's app clears drafts (`RosterCore.staleParts`, `Store.clearDrafts`: each person's record and each place checked with the database first, never from a list the database hasn't confirmed – `follow` in `js/store.js`) and tells the office on its own phones (`Notes.unmatched`). Away days are excluded from asks and rosters. The regular services are `settings.serviceSlots` – { id, label, day, time, venue } – set in Settings → Services and venues (8am, 10am and 5pm until changed); a roster `service` carries its `slot` and `venue`. A position's `times` are the services it runs at (Creche Duty only at 08:00; Memorial Teas: `memorial`). Rosters → Teams adds the church's 8 departments and 26 positions in one click (`js/serving.js`); a person's **Volunteering** (People) writes their `skills`. Each slot may also carry `theme` (Serving.THEMES: colour and picture), `moods` (words) and `special: true` (special services: Memorial, Christmas, Maundy Thursday, Tenebrae, Good Friday, Easter Sunday, Ascension and the church's own, with `feast` = its name in Serving.specials for the next date; only positions that name it run there, also in RosterCore via `specialSlots`; `removed: true` hides one), chosen under **Rosters → Services**, which also switches positions on and off per service (`Serving.toggleTimes`; `['none']` = no service). Me → Serving shows the services first, then their departments and positions (`Serving.structure`) |
| `services` | dates and times of services/events needing a roster. (0.112.0) A cancelled service carries `cancelled: true` and an optional `cancelReason` (≤ 40 characters): `RosterCore.isCancelled` / `setCancelled`. Its assignments are kept, so putting it back restores everyone; planning (`engineData`: fill the gaps, "Please check", gap counts, reminders, crews) leaves it out, and the roster page, printed roster and PDF keep a narrow column for it (`RosterCore.offText`). `known`: the time and venue the people serving last knew, after a change ("A new time or venue", under Messages) |
| `serveSwaps` | (0.108.0) someone who can't make a turn asks a team-mate to take their place – id = the turn's id: { fromId, fromName, toId, toName, serviceId, positionId, status asked\|taken\|declined, turn (a copy of the turn exactly as it is, so the person asked can take it over: a yes writes it back) }. Only people listed in the turn's `standIns` record may be asked; saying yes makes the turn theirs, accepted (firestore.rules `takesOver`). Messages `roster: 'cover'` between the two, `'covered'` to the roster team |
| `rosterConfig`, `rosterPeriods`, `teamPools`, `declineNotes` | (0.138.2) draft rosters and team leaders: `rosterConfig/main` { draftsOn, allowLeaderPostPublishEdits }; `rosterConfig/leaders` { by: { teamId: 'p1 p2' }, lastTeam } (saved with `teams.leaderIds`, one team at a time; the rules insist); `rosterPeriods/{yyyy-mm}` { state draft\|ready\|published, teams: { teamId: draft\|ready }, lastTeam, publishedAt, publishedBy } – none = published, but closed to team leaders; `teamPools/{teamId}` what a leader needs to roster their team; `declineNotes/{message id}` why someone can't make a turn. Turns carry state, teamId, periodId, declinedAt, updatedBy (who last set who serves). Deleting a service takes its turns first (`Store.removeServices`); yes to an offer is one write (`Store.acceptJoin`) |
| `standIns` | (step cover-lists, Dec 2026) who could step in for a turn, id = the turn's id: { ids (8 at most), names, date (the service's, for clearing), updatedAt }. Noted by the roster team's app when it asks or reminds someone (`R.coverFor` – same team, free that day, uses the app; `noteStandIns` in `js/mod-rosters.js`, `Store.standInSet`: written without reading first). **Fetched, never listened to**, and in no question of `plan()`: the person who has the turn now opens that one record when they tap I can't make it in a department that asks others (`onDecline` next or team; one that tells its leader never needs it; `Store.standIn`: a promise of { ids, names }, or null with no record, no signal, no answer in 6 seconds or in "View as"; then the leader is told). Only the roster team lists, writes and deletes them; leaders and the robot have no access. Until 29 Dec 2026 the list stood on the turn (`cover`, `coverNames`), which every volunteer's phone downloads: a turn that still carries one is judged by it (`free` in firestore.rules, first in `Store.standIn`), and it comes off when the office has a different list for that turn and nobody is being asked from it. A database with older rules refuses the record: the office's app then keeps the list on the turn for that session (`Store.standInsOld`). Records of dates more than 7 days ago are deleted once a session when the office opens Rosters (`standInTidy`, 200 at most); a deletion request takes the person off all of them (`standInsWithout`) |
| `crews` | (0.109.0) who is serving at each upcoming service, id = the service's id: { people (ids), list: [{ id, n (short name, e.g. "Thandi M."), p (positionId) }] } – those who said no left out (`R.crews`). Volunteers can't read each other's turns, so the roster team's app keeps these up to date a moment after anything changes on its device (`syncCrews` in `js/mod-rosters.js`, on `Store.onChange`). Read only by the people serving there, and only while `settings.crewView` isn't false (Settings → Church Services → Who's serving with you). Shown under each turn on Me → Serving, their own team first |
| `awayAsks` | (0.108.0) "Are you away?" before a term is planned (Rosters → More → Ask who's away…): { from, to, people (asked), free, away (who answered), fromId, fromName }; each person may only add their own id to free or away (adding days away answers it too). Message `roster: 'awayask'`, turns = [the ask's id]. Rosters shows how many answered, with Remind the others |
| `assignments` | person × position × service, status pending/accepted/declined, why. Staff read all; a member reads all too while they may see Church Partners' names (`attendeeMay('names')`) and the church hasn't switched off Settings → “Volunteers see who else is serving” (`crewView`), so any volunteer can print the whole roster – the names come from `names/`; a member may only accept or decline their own. Printing/downloading the roster: `RosterCore.printSheets` (a column for every Sunday of a service between its first and last planned one – a Sunday with no service is `held: false`), `js/mod-rosters.js` (`sheetPages` → `pageHtml` for paper, `RosterPDF.make` in `js/roster-pdf.js` for the file) |
| `rosterPages` | the **published** roster once more, on one small page a month (`rosterPages/{yyyy-mm}` = `{ v, t: { <turn id>: 'service\|position\|person\|t\|lineup' }, _at }`) and `rosterPages/now` (`mark`, `months`, `full`, `off`). A copy: `assignments/{id}` stays the real record. Read by whoever may read everyone's published turns; written by the church office. See “The roster on small pages” |
| `groups` | people who serve **together** (must/prefer; `byId`, `byName`, `askedAt`: who asked and when) and teams (`kind: 'lineup'`). Everyone may ask for "every group I am in" and the staff for all of them: never add a rule on `kind` for reading, Firestore would refuse the whole question |
| `apart` | (Dec 2026) the church office only: **Keep apart** groups { kind 'apart', name, memberIds, note } and members' **private requests** not to serve with someone { personId, otherId, note, createdAt } (told apart by `otherId`; a member may create one and nothing else). Handed to the office's screens and the engine as part of `Store.list('groups')` |
| `blockouts` | away dates people enter themselves: { personId, from, to, reason }, and only when needed slot (one service; none = the whole day), every ('month' with nth and weekday, or 'year'), until. A pattern's from and to are its first time: never compare them yourself, ask `RosterCore` (`awayOn`, `awayNext`, `awayTimes`; `js/roster.js` "days away") |
| `serveOffers` | a person's request to join a position, serve more/less often, or stop: { personId, positionId, kind join\|change\|stop, frequency, times (services chosen; empty = every service), note, status waiting\|declined, reply }. The person creates and withdraws their own; Administrators and Roster coordinators answer (Yes changes `skills` and deletes the offer; Not now sets `declined` + `reply`) |
| `leave` | Leave Manager data in LeaveCore format (types, categories, requests, holidays, terms, adjustments, rules) |
| `dsr` | POPIA data-subject requests (access, correction, deletion, objection) |
| `breaches` | security-compromise register (POPIA s22) |
| `audit` | who viewed or changed sensitive information, and when |
| `wordIdeas` | suggested better wording: { lang, en (the English text), text, note, personId, name, status waiting\|used\|declined, reply, reviewedBy, reviewedAt } |
| `messages` | a message to the Office, a group or chosen people: { kind office\|care\|group\|staff\|partners\|people, groupId, audience (its name, or the one chosen person's), some (only some of a group), title, body, fromId, fromName, to: [personIds worked out when sent; empty for Office], deliveredBy: [personIds], readBy: [personIds] } – see Messages below |
| `msgGroups` | message groups (e.g. Worship team leaders): { name, memberIds, leaderIds, names } – Administrators and Pastors manage them |
| `leaderBodies` | a leadership group (Council, elders…): { name, open, memberIds, names, seats: { personId: { role, title, portfolios, kind: elected\|coopted\|other, kindOther, from, to } }, past: [served before] } – see Leadership below |
| `customGroups` | Administrator-managed groups: { name, description, memberIds, visibility: church\|members }; the built-in Staff group is derived from staff status, not stored here |
| `archive` | a church record: { title, cat, date, note, access all\|body\|office\|private, bodyId, aboutId, aboutName, shownTo, displayOnApplication, link, file: { name, type, size, parts }, by }; its file is in `archive/{id}/parts/{n}` = { data: base64 } – see Archive below |
| `applicationDocuments` | a limited public copy of documents selected for the membership application form: { title, date, link, fileName, fileType, parts, fileVersion }; versioned file parts are separate from Archive files and notes |
| `books`, `loans` | the Library: a book { title, author, cat, subcat, summary, summaryAi, copies, acquired, how, from, shelf, isbn, note, out } and a loan { bookId, title, personId, name, out, due, back } – see Library below |
| `words` | approved wording, one document per language (`words/zu` = { words: { English: wording }, updatedAt, by }), used before the built-in translations |

### Roles (enforced in the screens and by the database security rules, `firestore.rules`)
| Role | Can |
| --- | --- |
| Administrator | everything, including Privacy, Import and Settings – **except reading pastoral and medical notes** (can delete them for a deletion request) |
| Pastor | people, families, birthdays, consent, pastoral notes |
| Roster coordinator | rosters, teams, away dates; people's names and contact details only |
| Children's ministry | children (incl. birthdays), guardians, medical notes, medical/photo consent |
| Member | own details (can correct name and contact), own consent, own serving and away dates, offers to serve, own leave (if staff); the church directory |
| No access | kept on the church records, can't sign in |

**Order in the rules** (measured on GitHub's emulator and on Firebase's live service, in the rules lab, 30 Dec 2026: the same answers; Firebase's own
pages don't say): in an `a || b || c` of `firestore.rules`, an alternative that
stops with an error (a record that isn't there, a field a record doesn't have) does **not** spoil one that is true, before it or after it; likewise `error && false` is
simply false. An error is still not an answer: on its own, or as the question of `? :`, it refuses. What does spoil the rest is **running out**: of the 1,000 steps (nothing more
is worked out), or of the 10 look-ups of other records allowed for one record or one query (a batch has 20, 10 for each record in it;
`exists()` and `get()` of one record count as two; the same `get()` again counts nothing): then every
alternative that still needs a look-up refuses. An error also costs steps, as the
rest of its `&&` is worked out before it gives up (an event that was deleted cost 179 steps more than a cancelled one). So put what is cheap and what usually decides first, and
what looks up people or can stop with an error last. Asking who somebody is again (`isRole`, `rosterer()`, `also()`) costs steps every time, so in a dear rule
ask it once and keep it (`let`), or ask it after the way most people come (in Messages: `dayNote` before `rosterer()`). `tests/fake-firebase.js` can't show any of this, only the real rules on GitHub (`tools/rule-steps.mjs`).

Leave approval follows Leave Manager: Administrators approve.

### View as another role (Administrators and the Senior Pastor)
The **Senior Pastor** (Rector; Settings → What Pastors can do) can also use it, with the same choices except Administrator:
Assistant Pastor, Roster coordinator, Children's ministry, a carer, a Member, an attendee, and a librarian once they are on the
librarian list, since the rules check their own sign-in (`viewHome()`/`viewChoices()` in `js/app.js`; `Store.preview` checks their sign-in is the
Senior Pastor's). Offers to serve are only loaded for all if they may answer them themselves (the rules check their own sign-in).
An Administrator can switch to **View as** Pastor, Roster coordinator, Children's ministry or Member (the eye next to their name,
or More on a phone) to see what that role sees. `Store.preview(role)` makes `role()` in `js/store.js` the viewed role, so `plan()`
loads only what that role would load – less than an Administrator, never more: pastoral notes (Pastors) and medical notes
(Children's ministry) are left out, because the rules don't let an Administrator read them. The screens follow it through
`myRole()` in `js/app.js`. Nothing is saved while viewing (`put`, `remove`, `setSettings`, `saveLeave`, photos, ID numbers are
refused with a message); audit entries are still written, marked "(viewing as …)", and starting and stopping is logged.
**Carer**: the Administrator chooses a care group and sees it on the Me page as its carer does (`Store.preview('member', groupId)` loads that group and its cards). It is not remembered: refreshing or signing in again returns to Administrator. No rules change: the database still sees the
Administrator's own sign-in.

## Newer parts, in brief
The layers list above is not complete: the full file-by-file map (code, words, tests) is the table in `CLAUDE.md`.

| Part | Code | More |
| --- | --- | --- |
| Petty cash: tins, spends with slip photos, approvals, top-ups, transfers, month end, reports, messages. Records in `pettyTins`, `pettyEntries`, `pettySlips`, `pettyMonths` | `js/petty.js`, `js/petty-report.js`, `js/mod-petty.js` | `PETTY-CASH-PLAN.md` |
| Events: sign-up and reminders | `js/events.js`, `js/mod-events.js` | `EVENT-EMAILS.md` |
| Bible reading plans (references and ticks only, kept on the person's device) | `js/reading.js`, `js/mod-reading.js` | `POPIA.md` "Bible reading" |
| Pray for the nations (Operation World's widget, loaded only when asked for) | `js/mod-prayer.js` | `POPIA.md` "Pray for the nations" |
| Birthdays and anniversaries (shown under the Church directory consent) | `js/celebrate.js`, `js/celebrate-ui.js` | `POPIA.md` |
| Church health tests on Administrators' Home | `js/health.js`, `js/health-ui.js` | |
| Usage, for Administrators and Pastors (`appUse`) | `js/usage.js`, `js/mod-usage.js`; Database use: `js/allowance.js`, `js/usage-database.js` | `POPIA.md` |
| Undo and Version history (`history`) | `js/history.js`, `js/history-ui.js` | `POPIA.md` |
| Help, answered from `docs/help/` | `js/help.js`, `js/mod-help.js` | `help/README.md` |
| Owner's dashboard and the office | `office.html`, `office/` | `CREATOR-DASHBOARD.md`, `OFFICE-SETUP.md` |

## Me (members' own page) and the Android app
`js/mod-me.js` – **Me**, for everyone: *My details* (contact details they may change, what the office keeps, consent,
language, sign out), *Days away* (their blockouts and approved leave; warns about roster turns on those days) and
*Serving* – the one place for a person's own serving (0.107.12): Coming up (turns to accept), Where I serve (each position with its service chips, `Serving.skillSlots`, and how often, `Serving.shortly`), When I can serve (days away, serving together) and Where would you like to help? (offers). Rosters → My serving was removed: `#/rosters/mine` opens Me → Serving, and for members Rosters has no menu entry (`offMenu` in the module, read by `listed()` in `js/app.js`). It reuses the People and Rosters actions (`people:edit`,
`people:consent`, `rosters:addaway`, `rosters:delaway`, `rosters:reply`), so the rules stay in one place. On phones the
tab bar shows Me first for members (staff get their working areas first).
**Offers to serve** go to `serveOffers` (see Collections); roster coordinators answer them at the top of Rosters → Teams,
with a Home to-do. A declined offer shows the reply under the position until the person taps OK.
**Changes to family details** (`js/people/changes.js`, collection `detailChanges`): from Me → My details a person asks for
a new marital status, wedding anniversary, spouse or partner (a name) and children (one per line). Only Administrators
see them (People → Changes, Home to-do). Yes saves the marital status and anniversary; if a spouse or children were named
the request stays as `checked` until the Administrator has added them to the household and taps Done (deleted). Don't
change sets `declined` + `reply`, shown on Me until the person taps OK. One request per person at a time.
**Leave** is hidden from Church Partners (Member access) unless they are staff who take leave; staff with Member access
keep My leave and Who's away. (Approved leave still reaches every signed-in person as dates only, for rosters – see
`away` in firestore.rules.)
**Android app** (`android/`, built by `.github/workflows/build-android.yml`, setup in `docs/ANDROID.md`): a Trusted Web
Activity – the phone's browser shows `https://app.churchandtrellis.com` full screen, so it is the website in every way (one
sign-in and one set of storage with that browser; no bridge; its only code of its own, `OldAppCleanup.java`, deletes what the
older app left on the phone), and it can be given the website's
notifications (`DelegationService`). The website vouches for it in `.well-known/assetlinks.json`.
**The older app** (a WebView, up to Dec 2026) is still on phones that have not updated. It adds `window.ChurchHubApp`, so the
website keeps that side: `version()`; `saveFile` / `saveFileBase64` for downloads; `listen` for the microphone;
`googleSignIn` (Android's account picker gives an ID token for `signInWithCredential`, needs `googleWebClientId` in
`firebase-config.js`); `unlockAvailable` / `unlock` (below); `window.churchHubBack()` lets its back button close a dialog first.

## Who can see what – one place (`js/access.js`; tested by `tests/access.test.js`)
Every list that says who may see or do what is kept in `js/access.js` (`Access`), and the rest of the app reads it:
the kinds of access (`ROLES`, `RESTRICTED`; `Hub.ROLES` is the same object), What Pastors can do (`ABILITIES`, shown as
`Hub.PASTOR_CAN`; `pastorTicks` picks the Senior Pastor's or the other Pastors' ticks for `Hub.can` and for `Store`'s
`roles/{email}.can`), what attendees may do (`ATTENDEE_ROWS`, `attendeeCan`; `Msg.attendeeCan` is the same function), the
kinds of access Settings → Who can see what chooses for (`TIERS`, `seesCare`) and Settings → Apps (`APPS`, `apps()`).
`firestore.rules` and `tests/fake-firebase.js` can't load it: `tests/access.test.js` checks that their lists of roles,
abilities and attendee choices still match.

**New parts plug in here** (`PARTS`): each names its permissions `<part>.<what>` and who has each – kinds of person
(`admin`, `pastor`, `rosters`, `kids`, `partner` = Church Partner access, `attendee`), a Pastor's tick (`ability`), or a
**job** in that part (`JOBS`, e.g. `keepers`: chosen people, kept in `settings.keepers.<part>`; until chosen, the
Administrators, the Pastors and `settings.rosterExtra` – decided 19 Nov 2026). `Hub.can('board.keep')` then answers by
itself; no part keeps its own access settings. A part marked `soon` is a placeholder: its module, permissions, closed
`firestore.rules` section and words are ready, but `Hub` never opens it and Settings → Apps doesn't offer it. Take `soon`
off when it is built (and write its rules to match `PARTS`), as the Community board and the Marketplace were in 0.97.0.

## Community board and Marketplace (0.97.0)
Two parts (`board`, `market`), one way of being looked after: `js/community.js` (pure, tested: making, editing, keepers'
decisions, what each person sees, renewing, reports, tidying, messages) and `js/community-ui.js` (the screens both share:
Waiting for approval, decision dialogs, Keepers…, writing to the poster, report, renew, take down, photo shrinking).
`js/mod-board.js` is the corkboard; `js/mod-market.js` the photo grid; `css/community.css` their look.
Data: `board/{id}`, `market/{id}` (status waiting → live / change / declined; done = sorted or sold; `endsAt` in ms) and
`marketPhotos/{id}` = `{ data: [up to 3 small JPEGs] }`, fetched only when a listing opens (`Store.listingPhotos`); the grid
uses the listing's own tiny `thumb`. Store asks for them in `extras()` once switched on: keepers everything, everyone else
`status == live`, `status == done` and their own. Messages to a poster are `kind: 'direct'` with `about` / `aboutId`
(`firestore.rules` aboutItem). The latest 3 notices: Home (`homeCard`) and Me (`BoardUI.card`). POPIA: `docs/POPIA.md`.
An ended one (`Community.ended`: live, `endsAt` past) shows only to its poster, under My notices / My listings; `CommunityUI` tells them for
14 days (To do, and the worked-out note `Notes.ended`, handed over with `Notes.provide`) and puts it up again: `Community.renew` while a
renewal is left, else `Community.askAgain` (waiting, unchanged).
**Settings → Access and roles** (0.100.0) is drawn from this file: `Access.overviewKinds` and `Access.summary(kind, settings, share)` give one card per kind of person with what they see and can do in plain words, worked out from the same settings the rules read; then the jobs in one part (carers, Midweek Group leaders, keepers, librarians, `rosterExtra`, the Council), the contact-details and Care Groups grids, What Pastors can do and Attendees – each once. The old addresses `#/settings/attendees` and `#/settings/pastors` open it at that panel; the Senior Pastor without the Settings tick sees the cards and Attendees. The settings keys did not change (`seeOthers`, `seeCare`, `seeCareOwn`, `careOnPeople`, `pastorCan`, `seniorCan`, `seniorPastorId`, `attendeeCan`), so nobody gained or lost access and nothing needed moving across.

## Contact details by role (Settings → Access and roles)
The page had three panels (0.44; since 0.100 part of *Access and roles*, where the cards replace the first): *What each kind of access can do* (with who has it), *Other people's contact details* (a grid:
rows = mobile, email, address, spouse; columns = Basic access, Roster coordinator, Children's ministry) and *Care groups* (a grid of
what each may see). The last two save together by themselves (`data-autoscope`). Each choice has an "i" tip (`Hub.tip`).
**Care group on a person's page** (`settings.careOnPeople`, Basic access): the "Care group member · …" tag on people's pages and in
the directory, decided separately from the Care groups page (`seeCare` has 'member'); not set yet = follows `seeCare` as before.
Either one makes `syncDirectory` put the groups (names only) on `directory/{id}.care` (`careForMembers` in `js/store.js`).

`settings.seeOthers` = { member: [...], rosters: [...], kids: [...] } with any of mobile, email, address, spouse (name only when
empty, the default). `Store` syncDirectory writes `directory/{id}` (name, photo + the member list) and `contacts/{id}`
(address, spouse – if Roster coordinators or Children's ministry may see them) for adults with the "Church directory"
consent; Settings → Save rewrites everyone (`Store.resyncDirectory()`). Screens use `PeopleParts.mayShare(p, field)` and
`contactHtml(p, field)`: links for staff and leaders, `textPicture()` (a canvas image) for Church Partners.
The same table has a **Care groups** tick for Roster coordinators and Children's ministry (`settings.seeCare`, see Care groups).

## About (`js/mod-about.js`, `js/version.js`)
For everyone, and can't be switched off. Shows the version and its date from `js/version.js`, the older Android app's version
(`ChurchHubApp.version()`), the church, the developer, and links to the privacy notice, the changelog and the code.
Check for updates (also run once when the page opens) fetches `js/version.js?t=…` from the website without the browser's
copy and compares the numbers; a newer one offers Update now (reload). In the older Android app it also reads the newest app
from GitHub's `android` release ("Church & Trellis for Android 1.0.16") and offers the download. The version line also shows
the build id (the commit the site was made from) on a published site.

**The bar at the top** ("Version … is ready", `checkUpdate` and `updateBar` in `js/app.js`) reads the same file: once a day on a device, when
the app opens, and in a tab left open, when someone comes back to it after 30 minutes or more (hidden, or the window left), at most once an
hour for that tab (`watchReturn`; kept in memory only). × closes it for that version in that tab. It never loads the page again by itself:
**Update now** does, for that tab only, and the browser first asks about leaving while someone is signed in. No database reads.

## Publishing the website (`.github/workflows/publish.yml`, `tools/publish-site.js`; tested by `tests/versions.test.js`)
The owner's guide is `docs/PUBLISHING.md`. The repository holds no fingerprints and only the release number, so pull requests don't
clash over them; opened from the repository (developers, tests) the app runs as it is, with no build step. After every merge to main,
**Publish the app** copies the repository (without `.git`, `.github`, `node_modules` and any other name that starts with a dot, except `.well-known` for the Android app's link file) and makes in the copy:
- **the version**: the repository's first two numbers when they are higher than the live site's (a new release, third number 0),
  otherwise the live version with its third number plus one – so it is always higher than what phones have, also when an older commit
  is published again. No live site yet (three times "not found"): the repository's version. The live site can't be read: it stops.
  If the page is the same as the live one apart from `js/version.js` (a documents-only merge), the live version, date and time stay;
- **the fingerprints**: `?v=` after every script, style and the icon in `index.html` (the first 10 characters of the file's SHA-256),
  and the language files' in `js/file-versions.js`.
It then checks its own work (`--check`) and hands the folder to GitHub Pages; if anything is wrong nothing is published. A site still
published from a branch works too: `sw.js` asks the server each time for a script or style without a fingerprint.

## Households and responsible adults
Modelled on Planning Center (a child can live in several households) and ChurchSuite (responsible adults are separate from
households). Pure rules in `js/households.js`, tested in `tests/households.test.js`.
- **Household** = where someone lives (`families`). A child can be in more than one (`householdIds`); People → profile →
  "Also lives in another household". Search on People finds people by household name too ("search by family").
- **Parents, guardians and collection** (on a child's profile; Administrators, Pastors and Children's ministry): each link has
  a relationship (Mother, Father, Parent, Step-parent, Legal guardian, Foster carer, Grandparent, Other relative, Trusted
  collector) and three ticks: *can give consent* (POPIA s35: a parent or legal guardian), *primary contact*, *may collect*.
  A collector who isn't in Church & Trellis is a name + phone. Consent for a child can only be recorded from an adult who can consent.
  Adults see a "Responsible for" list; members can read only their own links.
- **Not allowed to collect**: listed on the child's profile with a red bar; viewing it is audit-logged. Adding someone clears
  their "may collect".
- Links made automatically (on upgrade, from households, or from Elvanto's Primary/Spouse) start **unconfirmed**; Home shows a
  to-do until a person checks them, and for children with nobody who can give consent.
- **Upgrades**: modules may have `upgrade()`, run for Administrators after sign-in, once per `settings.dataVersion`:
  2 renamed the categories Member → Partner and Visitor → Visiting Minister and linked existing children to their household
  adults (unconfirmed); 3 renamed Partner → **Church Partner** (not to be confused with a partner in a couple) and moved
  dates of death typed in front of names ("2024-08-22-Mike") into the date died; 4 moved ID numbers typed into names into
  `idNumbers`. The *Member* access level (role) keeps its name.

## Languages
English, Afrikaans, isiZulu and isiXhosa for the screens members use (sign-in, Home, menus, the directory and my details,
consent, My serving, serving together, away dates, my leave). Code wraps English text in `T('…')` / `TN(one, many, n)`;
`js/i18n/<area>.js` holds one line per text with all four languages (one file per part of the app; `js/i18n.js` is the engine), plus month and day names for dates. `tests/i18n.test.js`
finds every `T('…')` in the code and fails if a language is missing or a {part} is lost. The choice is kept per device
(`Store.pref('lang')`), so it also works on the sign-in screen. Administrator-only screens stay English for now, as do the
church's own words (categories, teams, services, kinds of leave, privacy notice) and the shared leave rules' messages.
The isiZulu and isiXhosa were drafted by AI and need checking by fluent speakers.

## Couples (spouses and partners)
Who is married to whom is usually not typed in (Administrators and Pastors can choose it by hand – Edit details → Spouse or
partner, `spouseId` on both people, taken first and certain wherever each lives): `Households.couples()` (`js/households.js`, tested) works it out from each household's
living adults – a shared marital status (Married = spouses, Partner = partners; one may still be unrecorded), the same anniversary,
surname, and age (a big age gap means parent and grown-up child). Households → "Couples to confirm" (Administrators and Pastors,
as marital status is private) confirms a couple with one tap, which also records a missing marital status and copies a spouse's
wedding anniversary (never for partners); each change is audited. Confirmed couples are kept on the household
(`families.couples`: ["id1|id2"]), and "Not a couple" likewise (`families.notCouples`).

## Duplicates
`js/duplicates.js` (pure, `tests/duplicates.test.js`) scores two records: first name (exact, "known as", short forms such as
Doug/Douglas, typing slips, initials), surname (exact, slips, part of a double-barrelled name), swapped names, email (Gmail dots
and +labels ignored), mobile (+27 = 0), birthday and Elvanto ID. Contact details only count with a matching first name, because
households share them; different birthdays, different Elvanto IDs, or an adult and a child mean different people.
70+ = probably the same person, 45+ = possibly. People → Find duplicates is for Administrators and Pastors (both may change
people). The Add / Edit window warns as each letter is typed (`Duplicates.live`): from two letters of each name it lists
similar names (an unfinished name matches the start of a longer one, or a long form of a short name: "Timoth" → Tim), names
that sound alike (Stephen/Steven, Pillay/Pillai) and "vd Merwe" = "van der Merwe"; an email or mobile already on someone
else's record is shown right under that box whatever the names (only when typed or changed there, and only for those who may
see everyone) – and so is one that *starts* like what has been typed so far: a mobile from 7 digits ("+27 82…" read as "082…"
in the church's own country), an email from 6 characters (or 2 and an "@"), and a street address from a house number and 3
letters (Rd/Road, St/Street… the same; people in the household chosen for this person left out). **Sensitivity** (`settings.dupSensitivity` 1–5, default 3; slider on Find duplicates, Administrators change it)
moves the "possibly" and "similar" lines and, at 4–5, starts after one letter of the surname; 70+ and the rule that a different
first name never counts stay the same at every level. A match of 70+ can't be saved unless they tick "I've checked: this is a
different person". That, and "Not the same person", is kept on both people (`notSame: [ids]`, in their private details).
**Same person: fix…** keeps one record (`Duplicates.mergeFields`: gaps filled, nothing overwritten, differences listed), moves
consents, parent/guardian links, not-allowed-to-collect entries and (for Pastors) pastoral notes, and for Administrators also
serving positions, roster turns, away dates, serving offers, together/apart groups and leave. The other record is retired
(`active: false`, `mergedInto`), kept for the records and left out of lists and searches. A Pastor is asked to get an
Administrator when the other record has rosters, leave or sign-in access, which only Administrators may change.

## Wording: household (not "family")
The screens say **household** for a `families` record (who lives together – Elvanto's "family"); "family" is used only in
its everyday sense (serve with family, care for the family of someone who died). The collection and code keep the name `families`.

## Advanced search (People → Advanced search)
Like Elvanto's: filters (field, how to compare, value; + and −), Match *all* / *any* / *your own logic* ("(1 AND 2) OR NOT 3",
AND before OR), columns to show (Name first, reorder, add), results sortable by column, Download (CSV). Pure rules in
`js/people-search.js` (`tests/people-search.test.js`): text, choice, list, number, date (in the last/next N days–years,
between…), birthday-style dates (next N days, in a month) and yes/no. The People module offers only fields the role may see:
names, contact, household, category and date added for everyone with people access; serving (positions, teams, last/next
serving) with rosters access; birthdays and age for Administrators, Pastors and Children's ministry; marital status, consent,
status, staff for Administrators and Pastors; parents/guardians for Children's ministry; app access for Administrators.
Medical and pastoral notes and collection restrictions are never searchable. People who left or died are only included when
searching on Status, Date of death or Year of death. Downloads are audit-logged. Searches aren't saved yet (Phase 2: smart lists).
Members have no advanced search. "Church at a glance" (Administrators) is closed until opened.
Each filter has *Type to find a field…*, which narrows the field list as you type and picks the first match; text fields start
on "contains". Church office notes are searchable (Administrators and Pastors).
**Searching** (People, Households, and "Contains"): every word typed must appear, in any order – "andr pi" finds Andrew Pike
(`Hub.matches`). Lists sort by first name, known as or surname (remembered per device).
**Change selected…** (Administrators): tick people in the results, then one change for all of them – marital status, category,
gender, Church Partner dates, or filling gaps (email or mobile → Unknown, household → a new one each). Children are left out of
marital status, people who died out of category; each person changed is audit-logged, and **Undo** puts everyone back
(and removes households it made). Long jobs show the turning cross (`Hub.busy`) until everything is saved.

**Ask in your own words** (top of Advanced search; `js/ask.js`, `tests/ask.test.js`, `tests/app/ask.js`): a question in plain
English, typed or spoken, is turned into the filters below (people – the same search, so the same role limits, ID-number look-up
and audit) or into a list of services from the roster (date range, which services or time of day, gaps, a position nobody fills,
a person serving – also at a morning and an evening service, or twice, on the same day). No outside service: a set of rules, so it
shows **Understood as …** and any words it didn't understand rather than guessing; fields the role may not use are named and left
out. The church's own words (Church Words, e.g. Parishioners) and its service names (10am, Memorial) are understood. "or" between
two of the same kind becomes your own logic ("(1 OR 2) AND 3"). Dates without a year are this year, or next year when long gone
or when the range runs past December. Each question is audit-logged. **Microphone**: the browser's speech-to-text (Chrome, Edge,
Safari) or, in the older Android app, Android's own speech window (`ChurchHubApp.listen(lang)` → `window.churchHubHeard(text)`);
hidden where neither exists (e.g. Firefox). The words heard are only put in the box; nothing is recorded or kept.
- **Change selected…** takes several changes at once (Add another change), each with its own value; one save per person,
  one Undo for all. **App access** is one of them: people without an email address, children, people who have died and
  your own access are left out (Store writes the access list, as for one person).

## Partnership applications and name badges (`js/people/apply.js`; tests: `tests/app/partners.js`, `tests/rules.test.mjs`)
- **What it takes to become a Church Partner** (`partnerInfo/requirements` = `{ text, link, name, type, data }`, fetched only
  when shown, like the library policy): written with simple formatting (`js/richtext.js`), a link (e.g. a Google Doc) and/or
  an attached file (at most 600 KB). Edited under Settings → Membership application by Administrators, Pastors with the
  "settings" tick and the Senior Pastor (Rector); shown on Me to everyone who may apply, under "Do you think of … as your
  home church?", above the Apply button.
- **Apply** (Me → Become a Church Partner, `#/people/apply`): adults who aren't Church Partners (nor have died). The church's
  form: about you (details from their record; ID number → `idNumbers`, given once by themselves), spouse, anniversary, children,
  since when; faith (yes/no and how they came to faith); other church; membership class, Bible study, questions, serving; the
  declaration and Contact details (directory). Saved in `partnerApps`: as `draft` while they fill it in (`saveDraft` in
  `js/people/apply.js`: when a box or the page is left, one save every 4 seconds at most; nothing offline, but what was typed stays on the page
  and is saved when back online; only ever for the person who typed it, also on a shared sign-in; never the ID number or the ticks), and as
  `waiting` once sent. The person may change it only while it is a draft (`firestore.rules` partnerApps `own()`). `createdAt` is the day a
  draft was started, and **from sending on the day it was sent**, so everything that counts days counts from there. `PeopleParts.myDraft()`
  is their draft (Me, and a line under To do; People is then switched on for that line on Home for an attendee who may not open it, without a
  menu entry). The office's list shows a draft as one line (`draftLine`), never its answers. A waiting
  application offers no Withdraw: the person asks the church office, which answers it with **Not now**.
- **A draft that is never sent** (membership 5; `draftsSweep` in `js/people/apply.js`, a moment after signing in): 60 days after the last change an
  office phone puts `remind` (`{ changed, until, sent }`) on the draft and sends one ordinary message (id `draft_<application>_<last change>`); `sent` is
  set once the message is saved. After 90 days, and 25 after `sent`, the draft is deleted, by the person's app or an office one.
  **Also by email** (membership 6; `draftSent`, `emailDraft`): the phone whose mark `sent` the database accepted (one phone, once for each reminder) then calls `Store.mailQueue` with the same words for that
  one person, so there is at most one email; who may get it is only ever `MailOut`'s answer. It first waits (`Store.whenSure`, a minute at most) for its own lists, as the Store refuses an email before that. Refused or failed: no email,
  and nothing else changes. Closed after the mark and before the email: no email either, never two.
  The person's next save takes `remind` off by itself (their app writes the whole record, and the rules allow them no such field), so the days start again.
  Opening the form after the reminder does the same with nothing typed (`carryOn`: one save, on the person's own form only, never offline or in "View as").
  It first asks the database (`Store.draftEnd.look`, one read, only for a marked draft) and saves only while the very same mark is there: a phone may still show an older copy, and the person may have carried on elsewhere since.
  It asks for one read per draft that is due, once at each opening of the app. `Store.draftEnd` (live only, not in the demo): `look(id)` → `{ data: { status, remind }, changed,
  now, stamp }` or null (the database's own times, in ms), `mark(id, stamp, remind)` → the new stamp or `''`, `drop(id, stamp, line, target)` → true or false (the audit log's line goes in the same request: both or neither); the last two only
  if the record was not written since that look. The Firebase library gives none of these times, so `draftAsk` in
  `js/store.js` sends plain requests to the database, as the signed-in person; the rules decide as always (`tests/rules.test.mjs`).
- **Review** (People → Partnership applications, `#/people/applications/<id>`, and a Home to-do): Administrators and Pastors.
  **Accept** (date approved, approved by, note) → category Church Partner, `partnerSince`, Contact details consent
  (`PeopleParts.partnerAgrees`). **Not now** sends a short reply. **Print** gives a clean copy (`#print-only`, the rest hidden).
- **Told, and the certificate** (membership step 2; `js/people/apply.js` "telling the Council"): a moment after signing in and after any
  change, an Administrator's or Pastor's app looks for applications sent in the last 7 days without `toldAt`. It saves `toldAt` first, waits
  1.5 seconds and sends only when its own mark still stands (two phones at once: the last one written stands); the message's id
  (`told_<application>`) lets the database refuse a second one. It is an ordinary message (kind `people`) to the members of every leadership
  group with "council" in its name and to `settings.secretaryIds`, without Administrators, Pastors and the applicant. **Accept** marks
  the application `certDue` and sends `yes_<application>` to the person and `cert_<application>` to the Council; **Certificate given** saves
  `certOn` and `certBy`. Until then there is a Home to-do (`PeopleParts.certsDue`), and the Council's own record carries `certs`
  (`[{ personId, name, on }]`, `syncCerts`), which Leadership shows to its members, Administrators and Pastors, as Council members can't
  read applications. The list is put right by the same quiet look (e.g. after a deletion request), and
  a change of the list alone has no Undo (`History.mayUndo`). **Accept** does nothing while offline, so no message can wait and go out later. Only `certDue` applications count.
- **The declaration** is the church's (Administrators, at the foot of the list): general wording or REACH South Africa's, or
  their own; `{church}` becomes the church's name. Settings: `partnerApp.declaration`.
- **Documents to read**: an Administrator can mark an Archive document for the membership application. Store copies only
  its title, date, link and optional file into `applicationDocuments`; signed-in applicants can read this limited copy and
  its current file version, but cannot read the Archive record or its private notes. Replacing or unpublishing a file
  makes its old version inaccessible. `firestore.rules` and `tests/fake-firebase.js` enforce the same boundary.
- **Name badges** (People → Name badges, a Home to-do): "Make a name badge" when adding someone, or the button on their page
  (`badgeWanted`, `badgePrinted` on their details). Printing uses the church's **Badge layout** (`js/badges.js`, pure and tested
  by `tests/badges.test.js`; Administrators set it at People → Name badges → Badge layout, kept in `settings.badgeLayout`).
  The default is the church's Google Doc – A4, 2 × 5 badges of 73.3 × 41 mm, 32 mm from the top and 20 mm from the left, 3 pt
  lines; or Avery label sheets (L7160, L7163, L7165, L7173) or their own measurements: labels across and down, width,
  height, top and left margins, gaps between columns and rows (0 = no gap: neighbours share one line), A4 or US Letter,
  thick / thin / no lines. Each badge is placed in millimetres (`.lab`, `@page badges` / `badgesLetter`); names are sized to
  fit (35 pt / 25 pt on a 41 mm badge, smaller for long names or small labels) in Open Sans. With no thick lines (label
  paper) printing first asks which label to start at, for a partly used sheet. Print a test page numbers every label.
  Mark as printed takes them off the list. From **Advanced search**, Administrators and Pastors print badges for the people
  ticked (or everyone found), sorted by first name, on the same sheets (long names get a smaller size so they fit).
- **Inviting people to apply**: from a person's page (Invite to become a Church Partner) or Advanced search (Invite … to apply).
  The dialog leaves out Church Partners, children and people no longer at the church, names those without an email address,
  and can give Basic access to those who can't sign in yet (Administrators, and Pastors who may give access). The email goes
  through the church's email choice (Gmail or the computer's mail app, `Emails.makeSendUrl`); several people go in Bcc, with the
  office address as To. Each invited person gets `partnerInvited` (the date) on their details, shown on their page.
  The link is the site address + `#/people/apply`; `app.js` remembers it through signing in (pref `afterSignIn`, for a day).
  The Partnership applications page has the QR code (`js/qr.js`, our own encoder – byte mode, level M, versions 1–10, checked
  against segno in `tests/qr.test.js`), Copy the link, an A4 poster and a paper form with the same questions.
- **Ticking people on the People list** (Administrators and the Senior Pastor; `canPick()` in `js/people/directory.js`):
  every row has a tick box (the rest of the row still opens the person), with one to tick everyone shown. Ticks
  (`state.pick`) stay through searches and filters; once someone is ticked a bar offers Add to name badges, Invite to
  apply and (Administrators, as in Advanced search) Change selected…, which uses `bulkDialog(ids)` – the audit log says
  whether a change came from the People list or Advanced search.
- **Adding to name badges** from the People list or Advanced search (`addBadges`) puts people on the Name badges list
  (`badgeWanted`), like "Make a name badge" on their page; the badges are printed together from People → Name badges.
- **On the form, from the church** (Administrators, on Partnership applications): links to documents to read first
  (`partnerApp.links` – the church's and the denomination's constitutions, statements of faith; https only) and an
  optional declaration of loyalty (`partnerApp.loyalty`), which applicants must tick; both are on the paper form too.
- **Birthday and "coming since"**: if the person has no birthday on record the form asks for it; a South African ID
  number fills it in (`Countries.birthFromId`: YYMMDD and the check digit). Under 18 can't send. The application keeps
  `birthDate` and `since`; on Accept they are copied to the person's details (`birthDate` if empty, `attendingSince`),
  which can also be edited (Edit details → Coming to the church since) and searched.

## When someone dies
Administrators and Pastors use **Record a death** on the person's profile (date, optional funeral date, optional pastoral note,
and "change spouse to Widowed" for a married spouse in the same family). The person stays on the records as category *Deceased*
(`deceasedAt`, key dates "Died" / "Funeral"), leaves the directory, and is skipped by the roster engine (not active).
Administrators then finish it (automatically if they recorded it, otherwise from their to-do list): off future rosters, teams,
serving groups and away dates; future leave cancelled; sign-in removed; their parent/guardian links and collection restrictions removed. Past serving and leave stay. Pastors get
"Care for the family of …" on their to-do list for 8 weeks. "Recorded by mistake?" undoes it (teams and rosters must be re-added).
The date of death and funeral can be corrected later in Edit details. Home only asks to finish a death when something is
left to undo, so people who died before they came into Church & Trellis (e.g. from Elvanto) aren't a to-do; People → **Deceased**
lists everyone who has died. **Late spouse**: recording a death remembers it on the widowed spouse (`lateSpouseId`), whose
page then says "Was married to …" (and the reverse). Administrators can set it in Edit details (someone who died, a name, or
nobody) and get suggestions under People → **Late spouses** (`Households.lateSpouseSuggestions`: same household, wedding
date, email, phone, surname and age; "Not a couple" is remembered as `notLateSpouse`).
Later phases must leave deceased people out of messages, birthday reminders and anniversaries.

## Elvanto's unavailable dates → Church & Trellis (until switch-over)
`MODE=read` of the robot (nightly 03:07, `.github/workflows/elvanto-robot.yml`; only if `settings.elvanto.read`) reads the whole
Unavailable Volunteers list (all pages) – each row's name and dates, never the reason – with `readRows`/`datesIn` in
`robot/robot.js` (tested), and writes `elvantoFound/unavailable` = { readAt, entries: [{ name, from, to, fromLeave }], rows,
unread, pages } (robot writes only those fields; Administrators read/delete). Import → *Unavailable dates*
matches names with `ElvantoImport.matchFound` (tested: known-as names, "Surname, First", several/no match → choose) and adds
`blockouts` with `source: 'elvanto'`; entries made for leave (note "Church & Trellis …"/"Leave Manager …") count as already there.

## Offline (view only, except everyday changes that wait – 0.127.0)
- **Files** (`sw.js`): every file Church & Trellis uses (its own, the Firebase library, the font) is fetched fresh when online and a
  copy kept; offline – or after 7 seconds on a weak signal – the copy is used. One copy per file (without `?v=`). On the published site each file's `?v=` is a fingerprint of its contents (see "Publishing the website"), so a release downloads only the files that changed; a script or style without one is asked of the server each time. `keepFiles()`
  in `js/app.js` tells it what the page loaded, and every help page (`docs/help/*.md`, about 55 KB once), so the first visit is already kept and Help answers offline (matching pages as they are; the AI needs the internet). Not intercepted: the database, sign-in, and
  anything fetched with `cache: 'no-store'` (About → Check for updates).
- **Data** (live mode, `js/store.js`): Firestore's offline copy (`enablePersistence`, shared between tabs). Offline, the
  sign-in comes from Firebase Auth's own storage and the access list from the copy, so Church & Trellis loads as usual. Wiped
  (`wipe()`: terminate, `clearPersistence`, open again) at sign-out, when the access list says they have no access, and when
  another email address's copy is still there (`church_hub_offline_owner:<projectId>`).
- **One church's names** (0.160.15; Gemini review 2026-12-19, item 1): everything `js/store.js` keeps on the device for one church
  carries its project id – `here(base)`, which asks `Church.key` (`js/church.js`, the list is `Church.PER_CHURCH`) – so two churches
  signed in on one browser with the same email never share waiting changes, sync cursors or the rest, and sign-out and the wipes clear
  only this church's names. The demo keeps the old names. Kept for the whole device on purpose:
  `church_hub_shared_computer`, `Store.pref` (display choices) and the once-a-day update check. Names from before (no church in them)
  belong to the church the device was on when this version first opened (`church_hub_keys_owner`, or `@built-in`), and are moved
  only on that church's page, before anything reads them (`Church.moveOldKeys`; waiting changes are joined by record: one entry for each record, and when the same record is in both
  lists the new list's entry is kept – `Church.joinWaiting`).
- **Before a second church can be saved on a device** (step 19.1, Dec 2026, `js/church.js`; nothing in the app saves a church yet, and a device that only uses
  the built-in church never reaches any of this): `Church.save` saves nothing and returns false while old names are there (`Church.hasOldNames`) and
  `church_hub_keys_owner` could not be written (a full device); it also writes the built-in church's own id in place of `@built-in`, because a saved church's page
  no longer sees the built-in connection. **Old names whose church is never opened again** are removed after more than 56 days (`Church.clearWaited`, run by `church.js` at each
  opening; the count is `church_hub_old_seen`). They can hold changes that were never sent, so the count can only be too long: it runs only on the page of a saved
  church that is certainly not their own; one gap between two openings counts for 7 days at most (a wrong clock adds a week, not 56 days; a device opened
  monthly takes about nine months); a clock that goes back a day or more, a change in the old waiting list or a page that may be their own church's starts it again.
  `js/store.js` calls (step 19.3) `Church.clearOld(storage, keepWaiting)` at a sign-out: every old name goes, except, on someone's own phone, changes that
  were never sent (they stay for their church, or the 56 days). `Church.save` returns false, and puts back what was there, when the device had no room for the church.
- **The sign-in email link carries the church** (step 19.3): when the page's church was chosen by its link or is remembered on the device, the link in the email ends in
  `?c=<projectId>` and the address keeps it (`OWN_LINK`); the built-in church's link and address are plain. The email being checked is kept with its church
  (`church_hub_signin_email:<projectId>`), so another church's page never uses it; one kept under the old name is moved like the other old names, and still read by the
  built-in church's page. A link that names a church the page doesn't talk to is not tried.
- **The shared or public computer tick is for every church on the device** (step 19.3; `othersOut` in `js/store.js`, "signing the other churches out" in `js/church.js`).
  No fingerprint or face lock applies on a shared computer, so a church still signed in would stand open. The tick removes the other churches' names (`Church.wipeOthers`,
  changes that wait included), old names, and what Firebase keeps for them in the browser – sign-in and offline copy (`Church.dropCopies`: the library has no call for this, so it uses
  the library's own names, tried with 13.1.0; **try it again when `VERSION` in `js/store.js` changes**). It also writes `church_hub_leave`, the churches with nothing left to sign out of: the page of
  any other church signs out and wipes before it shows anything (`leaveAsked` in `boot`), at once if it is open in another tab. A device that only ever used the built-in church never
  gets that note. Saved connections (`church_hub_church:`, not personal) stay.
- **Hidden offline** (`js/app.js`): `ONLINE_ONLY` (Usage, Import, Subscription) leaves the menu, Home and All apps while offline (`opens()`), and the router sends a typed address home; "View as" (`viewAsOffered`), About → Updates, Archive previews and the Library's View / Info button are not drawn offline; the microphone and the AI already were.
- **Changes that wait** (0.127.0, `docs/OFFLINE-SAVING-PLAN.md`): `blocked(c, obj)` lets a change through offline when
  `Offline.mayWait(c, obj, me, before, gone)`: away dates, messages, event sign-ups, one's own details, one's own spend, a visit; of the roster only a person's own answer
  (`myAnswer`), of leave only their own request (`myLeave`). `before` is the record as the database had it, looked for in every part of its list
  (`knownAny`). `saveLeave` looks at what really changed: a request that isn't the person's own, an adjustment or a setting refuses the whole save, puts the
  screens' copy back and (for a request) throws the usual words, which Leave's buttons show. A refused save of a scheduled position is put back too (`putBack`).
  Messages the app writes beside a refused change ("you're no longer needed") don't wait either (`WITH_CHANGE`).
  **The net under it** (step O2): offline, `write()`, `del()` and `patch()` take only what `Offline.rides(collection, id, me)` names – the kinds that wait, and
  what follows from them (`names`, `pickNames`, `away`) – and refuse anything else, said once; nothing is left to Firestore's own queue except the audit log, "read" marks
  and version history. `Offline.NEVER` lists what may never be let through (tested). New code that writes with a batch or `doc().set` of its own must ask `blocked()` with nothing in it.
  `write()` / `del()` put what rides on the device's list (`queue`, kept in `localStorage` per church and sign-in, `church_hub_waiting:<projectId>:<email>`)
  with the record as last seen (`known`) instead of handing it to Firestore; `rebuild()` lays the list over `raw` (`overlaid`) so the
  screens show it. Back online (`online` event, or loading with a list), `sendWaiting()` fetches each record fresh and merges box by
  box (`Offline.merge`); a box both changed differently is a clash, settled in the app's "Someone else changed this too" window
  (`Store.onClash`; closing it keeps theirs); a refusal stays on the list ("couldn't be sent", `Store.dropWaiting`). Signing out
  clears the list (the app warns). **Shared or public computer** (`Store.setSharedComputer`, the tick box at sign-in, remembered on
  the device): no `enablePersistence`, sign-in kept for the browser session only, no list – view-only offline, as before.
- **Several tabs, one list** (step O1, 25 Dec 2026): every open tab of a sign-in shares the list, and the list on the device is the only true
  one; a tab's `outbox` is a copy for the screens. Every change is one small operation from `js/offline.js` (`add`, `replace`, `takeOut`, `mark`,
  `claim`, `release`) made through `outChange()` in `js/store.js`, which reads the list afresh, applies it and writes it back with nothing awaited
  in between: never write the list, or set `outbox`, anywhere else. A tab hears of another's change by the browser's `storage` event
  (`outHear`): new changes are laid over its screens, changes that have left are let go of. **Only one tab sends an entry**: the one whose claim
  it carries (`tab`, `until`: a minute, renewed every 20 seconds while sending; checked again after 50 to 150 ms, as two tabs can claim at the same
  moment). An entry another tab holds is skipped, and looked at again when the claim would have run out, so a closed tab holds nothing back for
  much more than a minute. **The browser's own lock** (step O2, `outLock`, `navigator.locks`, one name for each entry): the claim alone is seen too late on a slow
  device, and both tabs then sent. An entry is claimed and sent under its lock, which only one tab can have; a tab that doesn't get it leaves the entry and looks again after two
  seconds. The lock is kept 1.5 seconds longer, so that the next tab sees the shorter list; let go of before a clash is asked; and taken over when the entry has had
  no live claim for a minute though the lock is still held (a frozen tab), so such a tab holds a change back for about two minutes at most. No such lock in
  the browser, or no answer in 3 seconds: the claim alone. A record changed again while it is being sent stays on the list, starting from what was sent. A clash is asked in the
  tab that holds the claim, which lets go when it has been hidden for a minute. **An entry sent already is
  never sent again** (`outGhost`): a tab that hasn't seen the shorter list yet can write its older one back, with or without the claim of the tab that sent it. Every change a
  person makes gets an `id` (`Offline.idOf`); the tab that sent it notes that id and tells the other tabs by a road that doesn't go through the list (`BroadcastChannel`, `outTold`; only ids and
  a short hash of the list's name, `Offline.brief`, never an address or what a change says), well before
  it lets the lock go, and every tab takes such an entry out. The same change made again has another id, so it is sent. A browser with no `BroadcastChannel`: the tab that sent it takes the
  entry out as soon as it sees it, and looks once more after a moment. A device that is full: the change stays in that tab only,
  while it is open (`outLoose`), and the person is told.
  A message takes its queue note (`pushQueue`) with it in the one write of the tab that sends it (`setDoc`), so a message sent once has one note, and one
  refused or thrown away has none. A notification switch or device waits as the change itself (an entry with `push`, no `mine`: `pushQueue()`, `pushSend()`).
- **"Can you take my place?" with no signal** (`serveSwaps` never waits): what can't be done to the request takes its message with it (`askStays`), so nobody gets a message with nothing to
  answer; a person who says "I can't make it" is told last that nobody has been asked. A yes, or "I can come after all", waits as the person's own answer; once it is sent, the tab that sent
  it closes the request too (`askFollows`), so nobody else is asked.
- **View-only** otherwise: `Store.offline()` (live mode and `navigator.onLine === false`); `blocked()` refuses every other save as it does
  for "View as", and says so at once and again at the end of the tap (`noSignal`), so that a screen's own "Added" is never the last word about something that wasn't saved;
  a page that saves as you go has a small note of its own, so Leave's settings ask `S.offline()` first (`noSignal` in `js/mod-leave.js`). Audit entries and "read" marks are still queued and sent later.
  `js/app.js` shows the notice (`.offline-bar`) and redraws when the connection changes.
- **A correction noted, not waiting** (step O3b, Dec 2026; `js/people/contact-note.js`): with no signal, the action `people:edit` on someone who is not on this sign-in opens a small window
  for an Administrator or a Pastor (`Store.contactNoteMay`). The note `{ id, at, boxes, was }` holds only the changed boxes of `Offline.NOTE_BOXES` and never a name. It is **never on the waiting
  list** and has nothing to do with it: a name of its own in `localStorage` (`church_hub_contact:<projectId>:<email>:<person>`), read afresh each time and never kept in memory. The rules are pure
  (`Offline.noteOf`, `noteOld`, `noteState`, `notePlan`, `noteLays`, `noteOnto`, `noteSpot`); the Store has `contactNotes`, `contactNoteKeep`, `contactNoteDrop`, `contactNoteTold` (removed for age, 30 days), `contactNoteCount`
  (the sign-out questions: a count only) and `contactNoteSave`. That one runs only on the person's tap: it reads the card and the private part from the server (`Live.personNow`, 2 reads), does
  nothing for a record that is gone, merged or of someone who has died, refuses while this device's copy is behind (the ordinary save writes whole records from it) or a list the directory is made from has not been answered by the database again (`Live.dirStands`), asks about a box
  changed meanwhile, and then calls the ordinary `put('people', …)` (a mobile number laid on also takes `mobileUnknown` off). The note goes once the database has the save (`Live.personKept`). Wiped by `contactNoteWipe` in `reset`, `outClear`, `wipe`, `setShared` and `purge`.
- The demo works offline as it always did (saved in the browser).
- Tests: `tests/app/offline.js` (the other parts block the service worker).


## Fingerprint and face unlock (0.154.0; in the older Android app 0.154.4; `js/biolock.js`, `js/app.js` "bio…", `css/biolock.css`)
- **What:** an optional lock on one phone or computer for someone already signed in. No server, no change to `firestore.rules`, `robot/` or Firebase. It is not a sign-in: a passkey sign-in on a new device needs a server check (Cloud Functions, the paid plan) and is on `docs/ROADMAP.md`.
- **How:** the browser's WebAuthn. `BioLock.device.available()` (`isUserVerifyingPlatformAuthenticatorAvailable`) decides whether to offer it at all; `create()` makes a platform credential (`userVerification: 'required'`, `residentKey: 'discouraged'`, no attestation, the page's own host as relying party – an IP address leaves it out – a random challenge made in the browser and a random user handle that is not the person's id; its name is `BioLock.LOCK_NAME`, "Church & Trellis lock", nothing about the person); `verify()` calls `get()` with that credential id in `allowCredentials` (`transports: ['internal']`, so no "use another phone" QR code) and accepts only an answer whose authenticator data has the user-verified flag. **Where the phone keeps its key:** Android Chrome keeps a `discouraged` credential on that phone; on iPhone, iPad and Mac the built-in authenticator is Apple's Passwords (iCloud Keychain), which Apple syncs across the person's own Apple devices – so "stays on this phone" is not said, the words say what is true (`docs/POPIA.md`). When the record is removed, `BioLock.device.signalGone(id)` tells the browser the key is no longer used (`signalUnknownCredential`, Chrome 132+, Safari 26+; never throws, never waits). There is no server to check the signature, so it is a gate on the app, not a proof: the honest limit (a lock, not a vault) is on the help page.
- **In the older Android app** (the new one is the browser, so it uses WebAuthn as above; the older one is a WebView, which has no WebAuthn, so the same lock asks Android instead): `window.ChurchHubApp.unlockAvailable()` (true on Android 10 and newer with a fingerprint, face or screen lock set up) and `ChurchHubApp.unlock(token, title, subtitle)` (`MainActivity.Bridge`) open Android's own `BiometricPrompt` (`AppLock.java`: Android 11 and newer `setAllowedAuthenticators(BIOMETRIC_WEAK | DEVICE_CREDENTIAL)`, Android 10 `setDeviceCredentialAllowed(true)`, so a fingerprint or face with the screen lock as the way in; one class of its own so older phones never load it). It answers later through `window.churchHubUnlocked(token, result)` – `ok`, `cancel`, `none` or `error` (`BioLock.appFailure` turns each into an error `BioLock.failure` already understands, so the words are the browser's). `BioLock.device` chooses (`viaApp()` = both functions exist): `create()` / `verify()` ask the app and `create()` resolves `BioLock.APP_ID` (`'android-app'`) where a browser resolves a credential id; there is **no key** in the app, and the app keeps nothing. An app from before this has neither function, so `env().webview` stays true and Me shows its one line; an Android 9 or older phone (or none set up) answers `unlockAvailable() === false` and Me shows nothing. The page's words (`T('Church & Trellis is locked')`, `T('Keep it private on this phone')`) are passed as the window's title, so Android's window speaks the church's language. `MainActivity` also calls `window.churchHubAway()` before `onPause` and `window.churchHubReturn()` in `onResume` (`bioAway` / `bioBack`, both safe to call twice) so the cover does not depend on the page being told it was hidden. Needs the ordinary `USE_BIOMETRIC` permission. A question the app never answers times out after two minutes (`device.askApp`). Its Java is no longer in the repository; `tests/biolock.test.js` checks that the page's side is still there.
- **On the device (`localStorage`, `church_hub_biolock:<projectId>`, one for each church: `Church.key`; the demo: `church_hub_biolock`):** `{ v, id, on, last, away }`, and `church_hub_biolock_asked` = `no` after "No thanks" (one answer for the device). A record from before 24 Dec 2026 (`church_hub_biolock`, one for the device) counts as the lock of the church that owns the device's other old names (`Church.ownsOldKeys`, as in `js/store.js`); `BioLock.write` puts it under that church's own name at its next unlock, never before one, and from then on keeps the old name in step with the same record: a page of the older version, still open in another tab, reads only the old name and would lose its lock without it. The old name goes when that church's lock goes, on whichever page (`place`: the owner's, or the same lock as this church's own record); another church's page never touches it, and a lock first switched on after 24 Dec 2026 never gets one. On a full device the record stays in use under the old name; when it isn't known whose it is (or `js/church.js` is a copy from before 19 Dec 2026, which can't say), every church's page asks for it, any sign-out removes it, and it isn't moved. `BioLock.forget(localStorage, why)` removes this church's record (`'shared'`: every church's): `Store.wipe()` (every sign-out and a changed owner), `Store.setShared(true)` (the shared-or-public-computer tick; it also clears the "no"), `Store.purge()` of the signed-in person or someone on their sign-in, `signoutyes`, and "off" on Me. Never written on a shared or public computer (`BioLock.turnOn`, `say`). `Store.pref` is not used, because prefs survive sign-out.
- **When it locks (`BioLock.shouldLock`, `shouldLockIdle`):** a cold start (`bioStart`, the first time the person is `ready` in a page's life); **the moment the page goes to the background** (`visibilitychange` to hidden, `pagehide`: `bioAway` puts the layer up without asking the phone, so nothing of the church's page shows in the "recent apps" picture), and when it comes back (`bioBack`) either the cover goes silently (inside the time away: now, 1, 5, 15 minutes) or the phone is asked; and **a computer left in view**: no touch, key, mouse move or scroll for the chosen time, never less than 5 minutes (`BioLock.idleMs`; one `setTimeout` re-armed to the time left, `bioIdleArm`; the first touch after a sleep also checks, `bioTouched`; nothing is written anywhere). Not while the phone's own prompt has the page hidden (`bioBusy`), not signed out, in the demo or on a shared computer. **"View as" is locked like anything else** (an Administrator viewing as a member is looking at the church's real records).
- **The lock is a layer (`#biolock`, z-index 3000, above everything else in `css/` and `js/` – the highest is 2001; `tests/biolock.test.js` checks it), not a page, and it closes nothing:** `#app` and `#modal` are made `inert`, and `body.bio-locked > :not(#biolock)` (with its descendants) is `visibility: hidden !important` – and `display: none` in print – so a window or a note that opens by itself while locked (the "Someone else changed this too" question when the phone is back online) cannot be seen or pressed. Escape, the browser's Back (`guardBack`'s `popstate`) and `churchHubBack` change nothing underneath while locked. A window that was open (and what was typed in it) is still there after unlocking, and so is a box on the page itself: unlocking does not redraw the page (`bioStale`: only when the device's answer came while it was locked). "Use another way to sign in" draws the usual sign-out question **on the lock itself** (`bioAskOut`; Cancel keeps it locked) and signing out removes the lock and the record.
- **Where it shows:** Me → My details, `Hub.bioCard()` (nothing where the device can't do it, one line only in an older Android app from before the lock – `window.ChurchHubApp` without `unlock` – and hidden on a shared computer, in the demo and in "View as" – the card and the offer, not the lock); Home, one card until "Switch it on" or "No thanks" (`bioOffer`).
- **Tests:** `tests/biolock.test.js` (the rules, and that the page still has its side of the older app's bridge); `tests/app/biolock.js` (Chrome's virtual authenticator over the DevTools protocol, and a stand-in for the Android app's bridge: `session(… { app: { lock: true } })` in `tests/app.test.js`).

## Counting database use (29 Dec 2026; `js/allowance.js`, `js/store.js` "counting what the church's free allowance is used for", Usage → Database use)
- **Why:** Google has no way for an app to ask how much of the free allowance (50,000 reads, 20,000 saves and 20,000 deletions a day, 5 emailed sign-in links) is gone.
  So every open app counts for itself, and the Usage page adds it up. It is an estimate; Google's own count is in the Firebase console, under Usage.
- **One place:** `openDb` puts `Allowance.meter` round `fs.doc`, `collection`, `batch` and `runTransaction`, so whatever is asked or saved is counted, also by code written later. It works on the
  side: it never changes an answer or a promise, and a mistake in it is only a line in the console. `took` and `counted` remain for About → Speed check (which lists were downloaded).
- **What counts as a read** (Google's pricing page): every record in an answer from the database; at least one for each question; the whole answer again for a listener that was cut off for more
  than 30 minutes (`GAP_MS`); and the rules' look-ups, `Allowance.LOOKUPS` = 1.15 for a question, a changed answer and a save (measured at 1 to 1.3). The device's own copy is free. A save or deletion counts
  when the database has taken it, so one that waited for the signal counts once. A question refused because the allowance ran out isn't counted, nor what the screen had from the copy for it meanwhile; the time is noted.
- **Several tabs** of one browser share one connection and each question is asked once. Each tab notes its open questions in `church_hub_asking` (short numbers, no names); the tab that has been open
  longest counts a question they share (`usePays`). Not on a shared computer, where every tab has its own connection.
- **Where it waits and goes:** `church_hub_reads_day` in `localStorage`, per person (memory only on a shared computer), and from there with the person's usage record at its next write
  (`js/usage-record.js`): `appUse/{person}.days[day].q`, with `r w d l a b f h o x` explained at the top of `js/allowance.js`. Whole numbers are sent, the rest waits. One tab at a time sends (a claim of 30 seconds), and what it sent
  is taken off only once it is saved. So the time the allowance ran out, which can't be saved at that moment, goes with the first save that works. `noteWipe` clears all of it (sign-out, a wipe, a purge, the shared-computer tick).
- **The day** runs from midnight to midnight in California (`Allowance.day`, from the time zone, so 10:00 in South Africa in their winter and 09:00 in their summer).
- **Known gaps:** what Firebase's library does by itself isn't seen (looking a record up once more after a save; passing the lead between tabs; sending a save that was still in its own queue when the page closed);
  a record that leaves an answer because it changed costs a read, which can't be told from a deletion (free); if the allowance runs out within two minutes of an opening, that opening's read for each question not answered yet is taken off again;
  counts since the last write are lost when somebody signs out; an older version of the app on another of the person's devices takes `q` off the record when it writes; a sign-in link asked for on one device and opened on another is counted only when somebody signs in on the first.
- **Why everything was downloaded again** (30 Dec 2026; `fullStart`, `fullLook` in `js/store.js`): an opening in which at least half of the big lists and at least 50 records came whole from the database counts as one full download, in `days[day].q.y`, with the first reason that fits:
  `v` View as, `c` a shared computer, `a` another account on this device, `s` signed in again, `r` a changed role or Pastor's tick, `d` 14 days, `w` the copy looked wrong, `n` a new device or cleared browser (`Allowance.FULLS`). `look()` adds them up for today, the last 7 days and each person (`fulls`); no
  screen shows it yet. To tell `s` from `a`, signing out leaves `church_hub_left` on the device: a word and two characters worked out from the address (`twoOf`; never on a shared computer), gone once used. One that was refused because the allowance ran out isn't counted.
- **What the page costs:** one read for each usage record, plus the look-up. It is fetched again after 5 minutes on Usage and 30 on a person's page (every minute before), or by Refresh; the tab itself reads nothing more.
- `firestore.rules` didn't change: `okUse` checks the record's shape and the 35 days, not what is in a day.

## Download only what changed (roadmap 032 – 0.128.2)
- **Why:** the free Spark plan allows 50,000 records read a day. Firestore resumes a live list cheaply only within about 30 minutes;
  after that every list is sent (and charged) in full again. Measured on each device under About → Speed check.
- **The change time:** every record of the big lists (`GONE_LISTS` in `js/store.js`: people, details, directory, names, pickNames,
  contacts, families, consents, skills, assignments, guardians, officeNotes, teams, positions, services, groups, messages, blockouts,
  away) carries `_at`, the server's time of its last change (`stamped()`; `firestore.rules okAt()` accepts only `request.time`).
  The screens never see it (`plain()`, `fromSnap()`). Deleting such a record also writes `gone/{list}~{id}` = `{ c, id, _at }` in
  the same batch (`delDoc()`; the rules accept it only once the record no longer exists). A team leader's delete of a published turn adds
  `personId` and `teamId` (`takenOff()`), which the rules check when the leader's "no longer needed" message follows (`leaderTold`). Administrators' apps give older records
  their `_at` (`stampOld`, at most 2,500 a day) and clear `gone/` after 90 days (`goneTidy`).
- **Opening:** a whole list (`plan()` marks it `whole`) that this device loaded before – same sign-in, person, role and Pastor
  ticks, within 14 days (the owner, 23 Dec 2026; it was 3), not "View as", not a shared computer, online – comes from Firestore's own copy on the device
  (`get({ source: 'cache' })`), then listens only to `where('_at', '>', newest seen − 15 seconds)`; what was deleted meanwhile is asked for once (`goneSince`), and then listened to.
  What this device knows per list (newest `_at`, up to when deletions are known, how many records, when it was last loaded whole, deleted
  ids) is kept in `localStorage` (`church_hub_sync:<projectId>:<email>:<person>:<role>:<ticks>`), one for each person on a shared sign-in,
  and wiped with the offline copy (`syncForget`, sign-out). Anything odd → the whole list as before (`startFull`): too few or too many
  records (a list of up to 50 must have every one), records without `_at`, an error, every 14 days.
- **What the device remembers changes only on the database's own answer** (`fromCopy`, `follow`'s `sure`), never on one from the device's
  copy, and nothing is saved while the day's allowance is used up (`quotaLoad`) or when the browser keeps no copy (`noCopy`). So a device
  opened on a used-up day, or that loses its connection half-way through a full load, still knows at the next opening what it knew before,
  and asks only for what changed since then (before 23 Dec 2026 it forgot everything, and the next opening was a full download).
- **Pages left open** (24 Dec 2026, `reads-open-pages`). Firebase charges everything a device listens to again when it has been away for more
  than 30 minutes, so a page that listens to whole lists downloads them all again each time the computer sleeps and wakes. A page that opened
  with a full download therefore goes over to the same question once the database itself has answered and every record of the list has a
  change time (`startFull` → `goOver` → `listenSince`), once for each list. The whole list is let go only when the database has answered the
  new question, so no change can fall in between, the screens are not drawn again for it, and `fromServer` (`rosterSure`, `monthsSure`) never
  wavers. What stays whole: "View as", a shared computer, a list with nothing in it or with a record without `_at`, a list whose place of deletion notes this
  page isn't told of, one whose new question fails, and the scheduled positions asked for later in `extras()` (everyone's published ones for a member, a department leader's).
- **A tab nobody is looking at rests** (28 Dec 2026, `tabs-rest`; `js/store.js` "a tab nobody is looking at rests"). Firebase's library lets
  one tab of a browser lead and ask for all of them. Chrome slows hidden tabs down, so with several open and none on screen the lead passed
  from tab to tab all day, and each time every list of every tab was asked for again: about 60 look-ups in the rules, and every list that had not changed for half an
  hour charged once more. Three tabs used most of 500,000 reads a day.
  - *Only beside another tab:* a tab rests only while another Church & Trellis tab of the same church is open in this browser (`tabOthers`). On its own it has
    no lead to pass on, and resting would cost about 60 look-ups at each return: it stays connected, and looks again every 2 minutes while hidden. Each tab holds
    a Web Lock of its own name (`tabHold`) that nobody waits for, so it doesn't keep a tab from being frozen. A browser without them: it rests as if there were others.
    A tab that still runs an older version holds no lock and isn't counted.
  - *Resting:* hidden for 2 minutes (`REST_AFTER`), and everything on its way saved (`waitForPendingWrites`; the app's own use of the database quiet for 10
    seconds, so an upload in several steps is finished first), a tab lets go of every listener (`letAllGo`) and then of the connection (`disableNetwork`).
    Without internet nothing is waited for; the connection is then left on, so that what waits goes as soon as it can.
  - *Coming back* (`wake`: the page is shown, the window gets the focus): connected at once, and the same questions once more. Firebase sends what changed. The
    page keeps showing what it had: this device's own copy isn't drawn again, and an answer that holds just the same draws nothing (`listen`, `sameAnswer`).
  - *Why not only the connection:* with `disableNetwork` alone the library (13.1.0, tried) doesn't tell a tab that wasn't leading that its answers have
    become old, and gives a tab opened meanwhile this device's old copy as the database's own answer (`fromCache: false`). `rosterSure`,
    `dirSure` and `whenSure` would then judge by lists that are hours old. Letting go of the listeners cures both; switching the connection off
    makes a hidden tab that leads hand over to the one on screen within 4 seconds.
  - *The library's leftover notes* (`marksTidy`): for the other tabs the library notes in `localStorage` which questions the database has answered
    (`firestore_targets_…`). A tab that isn't in the lead and is the last to let go of a question leaves its note behind (13.1.0). Two tabs that came back
    one after the other then took this device's old copy for the database's answer, for every list. So the notes of questions that no tab has open
    (`firestore_clients_…`) are removed when a tab has let go, when it comes back and at an opening, before anything is asked. **An update of the Firebase library
    must repeat the trial:** two tabs that opened together rest together; the leader comes back, the other 2 seconds later, with a database that takes 4 seconds to
    answer: the second must never be sure of old lists (4 of 5 tries failed without this, 0 of 10 with it).
  - *Nothing is judged by old lists:* `stale()` (`Store.resting()`) is true from the moment it rests until every list, and every place of deletion notes, has been
    answered by the database again. Until then `rosterSure`, `monthsSure`, `mailSure`, `dirSure` and `isSure` say no, `syncSave` writes no marks (another tab may have
    written newer ones), and what the app does by itself waits: `Store.awake(fn)` runs it now, or once when the tab has caught up. Changes that wait are sent then too. **A new timer that reads the
    lists or saves by them goes through `Store.awake`.**
  - *It is not being offline:* `offline()`, `blocked()` and the waiting list ask the browser, never this. Any use of the database by a resting tab
    connects it first (`used`, laid over `doc`, `collection`, `batch` and `runTransaction` in `openDb`), and it rests again when it is quiet.
  - *Listeners only through `listen`* (or `follow`, which uses it): one started with `onSnapshot` directly would never rest.
  - *Never on a shared computer*, or where the browser keeps no copy: there every tab has a connection of its own, so there is no lead to pass on, and coming back would download
    every list in full.
  Tests: `tests/app/offline.js` (`rests`). The stand-in can't show the passing of the lead: that was tried with the real library.
- **The church directory and the names on members' phones** (24 Dec 2026, `reads-members-directory`). People with Basic access are asked for these
  two only once their own record and the settings are known (`extras()`), and so are everyone's days away for the Rector and, for a Midweek
  Group's leader, every adult's name (`LATER` in `js/store.js`). They are opened, followed and let go like the whole lists above (`startLater`),
  each with its own remembered record (`directory`, `names`, `away:all`, `pickNames:lead`), and only when the person may read the place of their
  deletion notes: a group's leader who isn't staff may not read `goneStaff`, so their `pickNames:lead` stays whole. Their notes are asked
  for at the start, with everyone else's (`openGone`, `openSmall`). What is stricter for them, because an entry goes when somebody withdraws
  consent:
  - opened from the copy only when the database itself has said what was deleted, and the place is listened to; otherwise the whole list;
  - when the whole list is asked for (every 14 days, or a copy that looks wrong), the copy's own answer is not shown while the database can be
    reached (`holdCopy`): it waits for the database's answer, its refusal, or the connection going;
  - refused, or not given any more (Settings → Attendees): the list leaves the page and the device's memory of it goes (`laterDrop`).
- **A person's own "no" to the directory** is taken out also on a phone that doesn't hold these lists (`outUnseen`): an attendee isn't given the
  directory, so their app used to find nothing to delete, and the entry stayed. It goes with its deletion note, or it would stay in other copies.
- **At an opening a phone never makes its owner's directory entry, it only brings one up to date** (`ownDirectory`, found by the Architect's
  read of `reads-members-directory`): only when the entry is in the directory as this phone holds it. A phone that isn't given the directory
  (an attendee) leaves its owner's entry to an Administrator's or a Pastor's app (`resyncDirectory`, at its next opening).
- **What the app does to the directory by itself at an opening waits for the database** (24 Dec 2026, `directory-check-waits`). The deletion
  notes come first and what changed a moment later, so in between a device knows that somebody's entry is gone and still holds their "yes" – and
  on a slow connection the office's check, 1.5 seconds after opening, put them back (or took out somebody who had just agreed). Now nothing
  that runs by itself at an opening saves or deletes an entry in `directory`, `names`, `pickNames` or `contacts` until every list
  `syncDirectory` works from stands as the database itself has it (`dirSure`; `answered`, kept by `follow` for the lists in `DIRS`): for the
  office people, details, families, consents, Care Groups, the settings and the four lists themselves; for a person's own phone their record,
  details, consents, Care Groups, the settings, and whichever of those lists it is given. "Stands" means the latest answer is not the
  device's copy and holds no save of this device still on its way, also when it only says that nothing changed – so the settings, the Care
  Groups and a person's own records are followed with metadata too (nothing more is read, and the screens get the same answers as before). A
  list opened with only what changed also needs its deletions from the database itself (`knows`), and those since this opening asked for
  them: its place's own listener must have answered (`liveGone`). The places answer one after another, so with everyone's notes in and the
  staff's not yet, somebody deleted for good on another device in those seconds had no entry on this phone and still a record and a "yes"
  – and was put back for good, as the check only goes through the people there are (the Architect's read of this step).
  - `dirSoon` asks for the check (from `whenLoaded` and, at an opening, `syncLifeLeaders`), `dirLook` runs it once. No answer within a minute,
    the connection gone or the allowance used up: not in this opening.
  - What `js/app.js` does the moment the app is ready (`byItself`: noting the day of a first sign-in, upgrades) saves the
    person's record as before; the directory entries that follow from it wait in the same way.
  - What people do themselves (`syncDirectory` from a save, Settings → Who can see what) never waits, also offline.
- **Emptying the Bin and a person's own cards in their groups wait in the same way** (25 Dec 2026, `bin-cards-wait`; found by the Architect's read
  of `directory-check-waits`). Both ran at an opening from the device's own copy: somebody restored from the Bin on another device was deleted
  for good by an Administrator's phone that had last looked before that, and details a person had just said no to on one device were put back on
  the card their Care Group or Midweek Group sees by another.
  - What a screen may ask: `Store.isSure(lists)` – does each of these lists stand as the database itself has it in this opening, with nothing of
    this device's still to be sent, and is that what the screens see (`stands`, the same meaning as in `dirSure`) – and `Store.whenSure(lists, ms)`,
    a promise of that: true as soon as it is so; false after a minute, when the connection goes, on a day the allowance is used up, in "View as"
    and after signing out. Once the connection has gone, `false` for the rest of that opening, also when it is back (`sureOver`): Firestore may take a moment
    to notice, and until then its last answers still look current. `false` always means: not in this opening, never "do it from the copy". The names are the screens' own (`details`,
    `consents`, `careShare`…); `sureKeys` finds this person's part of each. Another thing the app does by itself at an opening should ask this too.
  - The cards of a group (`shares`), and for Administrators the scheduled positions and everyone's leave, are followed with metadata for it, as
    the settings are (`tracked`). Nothing more is read and the screens get the same answers as before.
  - **The Bin** (`js/people/bin.js` `emptyOld`; only an Administrator's app: upgrades run only there (`runUpgrades` in `js/app.js`), and only there are the rosters and
    everyone's leave followed for it (`tracked`); the Rector's phone holds everyone's leave as well, another Pastor's as a rule only their own): waits for people, details (where the Bin's own boxes are, and whether they are staff), scheduled
    positions, leave requests and adjustments, households and Care Groups (saved again without the person). Then one person after another: the
    person's details are read from the database itself (`Store.detailsNow`, one read for each person deleted) and only somebody who by that is
    still more than 30 days in the Bin, and by the lists is still not active, is deleted. Whoever can't be asked for or deleted is left for the
    next opening and never holds up the others. The directory entries that follow are saved with it when the directory's lists stand too,
    otherwise they wait for them (`Store.byApp`). **Delete forever** by hand never waits; only an Administrator's app offers it. Both ways run `erase` in
    `js/mod-privacy.js`, which removes the record itself, for someone without history, only when the database has answered everything (its mark `erasure`: `docs/POPIA.md` "Not finished"; run again by itself 5 times at most, `erasure.tries`);
    who keeps an anonymous record is one test for both ways (`hasHistory`: staff details, scheduled positions, `Store.leave()`), from what that phone holds. (On a phone that isn't given everyone's
    leave it always says yes; that phone deletes nobody.)
  - **The cards** (`syncAtOpening` in `js/mod-care.js` and `js/mod-life.js`): the settings, the person's own record, details and consents, their
    groups and those groups' cards; asked once more when their photo has come. A save by the person or the office (`sync`) never waits.
- **Photos** are asked for once for each version, as book covers are: the device notes which version of whose photo it holds
  (`church_hub_photos:<projectId>:<email>:<person>:<role>:<ticks>`; ids and versions only, wiped with the copy, never on a shared computer), and only for a
  photo the database itself gave. The copy is used only when the record that gives this person the right to the photo carries that version
  (`photoVersion`: for the staff the person's record, for others the directory entry or their own); otherwise the database is asked, and decides.
- **Deletions while the page is open** (`listenGone`): each of the three places this person may read, when they have a whole list of its, is
  listened to from the look taken at the opening, less a minute; a note takes its record out of its list at once (`letGo`), unless it was saved
  again since or this device's own save of it is on its way. A list goes over only once its place's listener has answered. If that listener
  is refused or cut off, deletions are noticed at the next opening, as before.
- **A save of this device's own that the database refuses** puts an older record back as it was (`held` in `listenSince`): it leaves the question
  "changed since", and would otherwise look deleted.
- **How far back each question reaches:** 15 seconds for changed records (`EARLIER`), a minute for deletion notes (`GONE_EARLIER`). `_at` is the
  database's time for the request, and the record is visible when it has been saved, a moment later; 15 seconds covers that, and the full
  download every 14 days is the net. Until 24 Dec 2026 both were a minute, so that many records of one list saved together were read again by every
  device at every opening until that list had a later change; now only those of the last 15 seconds before the newest are. Notes keep their minute: a
  missed change comes right with the record's next change, but a deleted record never changes again, and the notes of one minute are few.
- **What this costs:** at a full download one read for each whole list (its new question: the newest record), one for each place listened to,
  and one for the newest note of each place not already asked (so that its older notes needn't be); at an opening with "only what changed" one
  for each place listened to. In both, what falls within the overlap is read once more. After that one read for each deletion.
- **Deletions** are asked for from up to where they are known (`goneFrom`), not from the newest change: that says nothing about them.
- **Deletion notes are read once** (24 Dec 2026, `reads-gone-notes`; before, a list nobody had touched for weeks made every opening read
  every note since then again). Each list remembers up to when its deletions are known (`gone`), and each of the three places is asked only
  from the oldest `gone` of its own lists, less a minute. After the database has answered, `gone` moves on to `goneUpTo`: the newest change or
  note, in any list, that this device had seen before it asked (and the newest public note: the public place is asked first, alone) – or to
  the newest note in the answer of the list's own place, if that is later. Never to another place's note: the places are answered one after
  another, and a record of this place may have been deleted in between (the Architect's read, 24 Dec 2026). It is always a time from the
  database, never the device's clock, and never a change that came after the answer about deletions. It is kept for each list, so one that
  got no answer of its own from the database (refused, cut off, only the copy) holds its place back. While the page is open the mark moves on
  with each note its own place's listener brings (`moveMark`), for a list the database itself has answered (`knows`); never with another place's
  note, nor with a change in a list. A list downloaded whole needs no older notes: its place's newest note is asked for before the list is.
  All of this rests on two things: the rules make every `_at`, of a record and of a note, the database's own time (`okAt`, `goneNote`), and a
  write is visible within the time that each question overlaps (`GONE_EARLIER` here, `EARLIER` for "only what changed" itself).
- **A record deleted on this device** leaves a list opened from "only what changed" at once, and comes back only if the database refuses
  (`takeOut`; used by every delete of a `GONE_LISTS` record). Firestore doesn't tell such a list that an old record has gone.
- **Rules first:** the app only stamps once it can read `gone/` (the newer rules are published); before that it behaves as before.
  Tests: `tests/app/changes.js`, `tests/rules.test.mjs` ("Download only what changed"), `tests/fake-firebase.js` (`GONE_LISTS`).
## The roster on small pages (`rosterPages`; `js/roster.js` "the roster on small pages", `js/store.js` "the published roster on small pages"; tested by `tests/app/roster-pages.js`)
- **Why:** a member's phone downloaded every published turn ever made, one read each, at every opening after half an hour away. The design, with the figures: `docs/architecture/handover/roster-pages-design.md`.
- **The turns stay the real record.** A page is a copy of the published ones nobody said no to, a line each (`RosterCore.pageLine`, the only place a line is made): record numbers only – no name, answer, reason or contact detail.
  The month is that of the service's own date (`pagesWant`); `pagesDiff` says which lines differ.
- **A member or leader reads** the pages from this month on (a leader: last month) and `now` in one question, and what changed since: `state == 'published' && _at > now.mark` (this needs the index
  `assignments`: `state`, `_at`; `docs/FIREBASE-SETUP.md`). `rosterNow` lays them over each other: pages, then what was fetched whole, then what changed since, then a leader's own lists, then **the person's own list, which always wins** –
  a line of a page that names the reader is never used. So a yes, no, swap or change needs no page write. A turn that is **deleted** can't be heard that way: its line leaves the page in the same write (`delDoc`), by whoever deletes it;
  if the page refuses, the turn is deleted without it. When the office deletes a **service**, the lines of all its turns go in one write, after the turns and before the service (`pageWithout`), so that Undo never brings it back with
  people who are no longer on it. A line can stay for a while when the phone that deletes doesn't know the page (an older copy of the app, a leader's phone that went back to the whole list, an office phone in its
  first half-minute), or when the page refuses: an office phone's next look takes it off.
- **A turn from a page is marked `brief`** and has no `status`: never show an answer for it. `Store.put` and `remove` refuse one. Whoever needs more asks first, and waits: `Store.swapReady` (Swap: who said no at that service, and the past 12 months),
  `rosterAt` (one service's turns whole), `rosterMonths` / `rosterHas` (the pages of earlier months, for printing), `rosterBack` / `rosterBackHas` (the past 12 months, or back to the day a leader's oldest team was made, 24 at most), `rosterMonthOf` (a leader's department in an earlier month).
- **A department's leader** also keeps, whole: their own departments' turns from this month on, every draft, and the coming turns somebody said no to. Compared with the whole list, Fill the gaps, Who could serve, overcommitted and whose turn it is give the same.
- **The whole list as before** (`rosterToWhole`) whenever the pages can't be trusted: no `now`, `off`, a month in `months` whose page is missing, the pages or the short question refused, no index, or drafts not switched on. The roster on the screen stays until the list is there.
- **The church office's app keeps them right** (`pagesCheckNow`; Administrators, Roster coordinators, Pastors with the roster tick; never in View as, offline or while something waits to be sent): 20 seconds after changes go quiet, half a minute after opening
  (once an hour on a device), and every page every 30 days or by `Store.rosterPagesCheck(true)`. It compares line by line, asks the database about a line that differs with no change since `mark` to explain it before touching it, writes only lines that differ, and only if nobody
  wrote the pages meanwhile (a transaction on `now`). `mark` moves only to the newest change this phone has heard, 20 quiet seconds later. Nothing is written until a line differs or 15 changes have gathered.
- **The first time** it makes every page, reads them back, compares, and only then writes `now`; until then nobody uses them. **Publishing** a month writes its page straight after, and leaves `mark` alone. `Store.rosterPagesOff(true)` (Administrators) sends everyone back to the
  whole list; switching on again checks every page first. `Store.rosterPagesState()` says how it stands.
- **While it is still coming** (`Store.rosterHere`) Serving today says nothing rather than a wrong number; the moment the roster is whole the screen is drawn once more, at once (`rosterDraw`).
- Never listen to a page with `onSnapshot` directly (only `listen` / `follow`), or it isn't rested and cut off with the others.

## Phone apps and prompts
`phoneApp()` in `js/app.js` = the Android app or a home-screen app (`navigator.standalone` / display-mode standalone): starts
on Me and signs in by pasting the email link. `prompts()` adds to Home and My details: *Add a photo of yourself* (phone apps,
adults without a photo; Not now → `Store.pref('selfieLater')`, 30 days) and, in an iPhone browser, how to add Church & Trellis to
the home screen (60 days).

## Phone notifications on the device (`js/push-device.js`, `sw.js`; tested by `tests/app/push.js`)
The data and who may read it: `js/push.js`, `js/store.js` "phone notifications", `docs/POPIA.md` "Phone notifications (push)". What the screens may call: `docs/architecture/handover/push-device-opus.md`. No screen offers it yet.
- **The signal** is one letter: `m` a message, `r` a reminder about serving, anything else (pastoral care too) the plain sentence. `sw.js` shows something for every signal, whatever goes wrong: an iPhone
  takes the permission away from an app that stays silent. One of each kind waits on the screen at most (`tag`).
- **What `sw.js` knows** comes from one small record in IndexedDB (`church-hub-push`), because a service worker can read neither `Store` nor `localStorage`: the shape is at the top of `js/push-device.js`. The page
  writes it after each redraw or change, only when something is different; `sw.js` only adds one to the number. It is there only while notifications are on here and never holds a person, a message or an address.
- **The number on the icon** is the signed-in person's unread Messages, the same as on the menu. The app closed: one more for each signal. In front: the app keeps it. Open behind other windows: `sw.js` counts one
  and tells the page (`nudged`), which puts the true number back. Android shows a dot of its own, not a number.
- **A tap** brings the open window forward and tells it to go to Messages (`open`), or opens a new one there. The demo, a brochure and the manual are not the app.
- **Kept fresh**, at most one look a day and without the database unless there is something to save: a new month, another address, a new church key (subscribed again), permission taken away in the phone's settings
  (taken off the record). A device is for one church: switched on for a second church, it is taken off at the first when that one is next opened.
- The browser's subscription ends wherever `Store.onPushForget` says so.

## Approved leave in Elvanto (Unavailable Volunteers)
As in Leave Manager: `Store.saveLeave` tells `onLeaveChange` listeners which requests changed; the Leave module asks
`ElvantoSync.job()` whether Elvanto needs updating and writes `elvantoSync/{requestId}` = { personId, name, start, end,
want: Unavailable|Removed, have, haveNote, status: Waiting|Done|Failed|Check, note } – only when switched on
(`settings.elvanto.on`, Leave → Elvanto). Imports are `quiet` (Leave Manager already put its leave in Elvanto); such leave,
if changed later, is found in Elvanto by its note "Leave Manager ‹id›". The robot (`robot/robot.js`, `.github/workflows/elvanto-robot.yml`)
signs in to Church & Trellis as its own user – `roles/{email}` = { role: 'robot', uid } – which the rules let read only church settings
and the Elvanto list, and report results (status, note, have, doneAt) and `robotStatus/elvanto`. Its Elvanto steps are Leave
Manager's robot's. Results and problems show under Leave → Elvanto and on Home (failed, check by hand, waiting > 2 hours).

## Leave Manager inside the Hub
Staff are people with a `staff` object (`category`, `start`, `workDays` – empty means "same as the category"), set by Administrators
in Edit details. Leave → Settings (Administrators) edits `leave/config`: the same settings, school terms, categories (levels with
working days and allowances), leave types and holidays as Leave Manager's sheet tabs (`church: true` marks a church closure).
The Leave module uses `LeaveCore` (the same rules file as Leave Manager), so balances, pro-rata, carry-over, public holidays
and Sunday-holiday handling behave identically. Approved leave automatically makes a person unavailable for rosters.
**Import → Leave Manager** (Administrators) moves the Leave Manager Google Sheet into Firebase: the Administrator downloads
the sheet as Excel (or its tabs as CSV) and chooses the file; it is read in the browser (never uploaded anywhere else).
Tabs are recognised by their headings; the Staff tab's PINs are dropped on reading; History isn't needed. Staff are matched to
people by email, then name (the Administrator can change each match, add someone as a new person without app access, or leave
them out). Requests keep their Leave Manager IDs and adjustments get stable IDs, so running it again updates instead of
doubling – run it once to trial and again at switch-over. The preview shows each person's balances, which match Leave Manager's
(tested for every staff member, year and leave type). After switch-over Leave Manager is retired and Firebase is the only home for leave.
**The Leave Manager check** (0.160.9; `robot/leave-check.js`, `js/leave-check.js`, `.github/workflows/leave-check.yml`, `docs/LEAVE-CHECK.md`) runs
once a day while both are in use. From the Sheet it reads the Requests and Staff heading rows, then only the nine columns it needs
(Requests: ID, Submitted, Staff ID, Type, Start, End, Status; Staff: ID, Email) – a Google service account of its own with the read-only
`spreadsheets.readonly` scope, shared as a Viewer with that Sheet alone (the `tools/publish-slides.mjs` sign-in). The robot **can't read
`leaveRequests`** (Architect's read, 21 Dec 2026): it reads `leaveCheck/open`, Church & Trellis's open bookings as
`id|personId|kind|start|end|status|asked` (`LeaveCheck.openList`; Approved or Pending, ending today or later, at most 300, soonest-ending
first), kept by Administrators' and the Rector's apps (`Store` `syncLeaveOpen`: after everyone's leave loads or changes, when the list
differs, and once a church day; its `_at` is the database's time; since 0.162.3 only while everyone's leave stands as the database itself
has confirmed it – `follow`, `fromServer` – never from the device's kept copy, and not again after a `permission-denied` until the app is
next opened). A Leave Manager booking asked on the list's day or later isn't judged
that run, and a list more than 3 days old isn't compared at all: the robot then waits, and emails the same people so, with only the number
of days, on the first such day and every 7th after (`LeaveCheck.waitMail`). It flags only bookings in one system and not the other – open
(Approved, or Pending more than 3 days), not finished, same person, same kind of leave, overlapping dates or the same id, compared in
their coded form (`LeaveCheck.code`). People are matched by email using `leaveCheck/card` (staff and who to tell – Administrators and the
Rector – kept by Administrators' apps, `Store` `syncLeaveCard`); staff who can't be matched are counted apart. The result
(`leaveCheck/result`: codes, ids and dates only, with `ctDay`, the list's day; the rules check each entry's shape) is read by
Administrators and the Rector at **Leave → Leave Manager check** (`#/leave/check`, a tab while a result exists), and each of their phones
works out a counts-only note in Messages (`Notes.leaveCheck`); the robot emails them a count. Administrators get a To do line when the
result is 3 or more days old. **Retire it at switch-over** with Leave Manager, deleting its three records (`docs/ELVANTO-ROBOT.md` step 6).

## Elvanto import
Phase 1: Elvanto's People export (CSV) → column mapping → category mapping → preview → import people and families.
- Only these columns are read: Member ID (Elvanto's person reference – include it), Date Added (becomes `createdAt`), names
  and Middle Name, Maiden Name, Email Address, Cellphone/Landline, Date of Birth (also "MM-DD" without a year), Gender, Family Relationship,
  Primary & Spouse Full Names (family key when there is no Family ID), Marital Status, Anniversary, People Category,
  Membership Date and Membership last renewed on (Church Partner dates; a year on its own is kept), Archived, Deceased, Date
  Deceased, Photo (downloaded from Elvanto's own https address and made small, for people without a photo), ID Number
  (→ `idNumbers`; a lost leading 0 put back), Notes (→ church office notes), Checklist of what to receive (→ consents),
  Department Positions ("10:00 Reading" → `skills` with times; departments added if missing) and the home address
  (provinces tidied). Groups, giving, security codes and Elvanto's email/SMS preferences (ticked by default, so not consent)
  are never read. Dates or ID numbers typed into names are moved out.
- Matching: Elvanto ID → same email AND same first name (families share emails) → same full name for someone not yet linked to
  Elvanto. No person is matched twice in one import, so two rows always stay two people. Re-importing updates, never doubles.
- Children: under 18 by birthday; without a birthday, a relationship of Child/Son/Daughter. Birthdays without a year are kept as
  `birthDay` ("MM-DD"). Elvanto categories are mapped by the Administrator (non-members default to the Attender category).
- "Remove everyone brought in from Elvanto" (Import page; Administrators only, in the rules too) clears a bad import, keeping people with app access, staff details or the current user.
Later: direct import through the Elvanto API (server side, with the church's API key), including groups and departments.

## Hosting (target)
- Code: GitHub (`church-hub` repository); website: GitHub Pages.
- Data: Google Firebase (Firestore + Authentication), project owned by the church, data stored in Johannesburg (Firestore region `africa-south1`).
- Never put real church data in GitHub or in a Claude Project.

## Going international (countries, church wording, privacy law, languages)
- **Countries** (`js/countries.js`): Settings → Church → Country (`settings.country`, a code such as `ZA`; South Africa until
  chosen). Each address has its own country (stored by its English name, as Elvanto exports it); the form swaps the province
  list, its label (Province, State, County, Canton…) and the postcode label (ZIP code, Eircode, CEP…) as the country changes.
  Countries without a fixed list get a box to type in. Phone numbers are compared by their last 9 digits, so any country's
  "+44 7700…" and "07700…" match (duplicates).
- **Terminology (Church Words)** (`js/wording.js`): Settings → Terminology (Church Words): a set (General, Anglican, Catholic, Methodist,
  Presbyterian/Reformed, Baptist, Pentecostal, Lutheran) and any word renamed (`settings.wording = { set, custom }`).
  `app.js` changes the words in what is shown (text nodes and titles/placeholders, after every render, in dialogs and
  messages) – in English only; stored values never change (`Church Partner` in the database shows as "Parishioner").
  The Administrator title has ready choices (Administrator, Church Administrator, Operations Manager, Secretary) and
  custom wording. Ministry-role suggestions are selected by church tradition and saved separately as `settings.ministerRoles`.
  Text inside `data-own-words` (people's notes, the wording panel itself) is left alone.
- **Privacy law** (`js/privacy-law.js`): from the church's country – POPIA (ZA), GDPR (EU/EEA, with each country's
  authority; Germany notes church data protection law), UK GDPR (ICO), FADP (CH), PIPEDA (CA), Privacy Act (AU, NZ),
  LGPD (BR), and Kenya, Nigeria, Zimbabwe, Botswana, Rwanda, Malawi, Ethiopia, Mexico, Chile; general wording elsewhere.
  The Privacy pages, the officer's title, the regulator, breach advice and days to answer a request follow it. Checked
  October 2026 – not legal advice.
- **Languages**: `js/i18n/*.js` keep the four built-in languages; `I18n.MORE` lists 18 more (Sesotho, Setswana, Sepedi,
  Xitsonga, siSwati, Tshivenḓa, isiNdebele, chiShona, Kiswahili, Amharic, Yorùbá, French, Portuguese, Spanish, German, Dutch,
  Italian, Polish), each in `js/lang/<code>.js` (`I18n.add(code, { mon, dow, words })`), fetched when chosen; the screen is
  redrawn when it arrives (`I18n.onLoad`). The picker groups them by continent. A line missing in a file shows in English;
  `tests/i18n.test.js` checks every file keeps the `{parts}`. All were drafted by Claude (AI): the Me page says so and asks
  people to tell the church office if something reads oddly. When adding a member-facing text, add it to the right `js/i18n/<area>.js`
  and to every `js/lang` file – `tests/i18n.test.js` fails if any of the 22 languages is missing a line.
  A text kept in a list and translated where it is shown (field names, kinds of request, reasons from the rules files) is
  written `TX('…')` (does nothing but mark it), so the test checks it too; values stored in the database stay English.
  The pure rules files (`roster.js`, `people-search.js`, `duplicates.js`, `households.js`) use `I18n.t` when it is there
  and plain English in their tests.
- **Better wording from the church** (`js/mod-words.js`, the Translations card): anyone signed in who uses another language
  sees "Help improve the … wording on this page" at the foot of every page. It opens the texts that page showed
  (`I18n.page()` / `I18n.seen()`, collected by the router) or all of them, with a search; a suggestion must keep the
  English text's {parts} and bold marks (`I18n.check`). Suggestions go to `wordIdeas`. Each language can have **checkers**:
  an Administrator chooses them (Translations → Who checks), which puts `reviewLangs` on the person and `langs` on their
  access-list entry (`roles/{email}`), so the rules let them read that language's suggestions and write `words/{lang}`.
  Administrators can check every language. "Use this" (or "Change it first") writes the wording into `words/{lang}`;
  `I18n.override()` uses it before the built-in line, so it shows for everyone at once. "Go back to the original" removes it.
  "Download the changed wording" gives a JSON file to fold into `js/i18n/*.js` / `js/lang` later. Approved wording only shows
  after signing in (the sign-in screen uses the built-in files).
- The word for a **service** (`service`: Service / Meeting / Gathering, Settings → Terminology) changes "Church Services"
  in Settings, "a service" on the rosters, and the rest of the screens.
- **Settings → Membership application** shows the same declaration, documents-to-read and loyalty panels as People →
  Partnership applications (`PeopleParts.formSettings`).

## Groups (one menu entry; `js/mod-groups.js`)
Care Groups, Midweek Groups, the built-in Staff Group and Leadership register with `inGroups: true`: `Hub.listed()` leaves them out of the menu, Home and
All apps, and the `groups` module (shown when `Hub.groupMods()` has any) stands for them. Their pages keep their addresses
(`#/care`, `#/life`, `#/staffgroup`, `#/leaders`); `draw()` in `js/app.js` puts the Groups tabs (`tabs()`) above them, in the
order My Groups, Care Groups, Midweek Groups, Staff Group, Leadership, and lights Groups in the
menu. `#/groups` is "My groups": `CareUI.mePanel`, `LifeUI.mePanel` and `LeadersUI.mePanel`. Each kind keeps its own on/off
switch, roles and rules. The menu entry's name is the Terminology word `groups` (`Wording.TERMS`, marked `'menu'` so the
screen-wide word changer leaves "Groups" elsewhere alone).

## Administrator-managed groups (`js/custom-groups.js`, `js/mod-custom-groups.js`)
Administrators can create and manage groups with a name, optional description, member IDs and church-visible or
members-only visibility. These records contain no contact details. The built-in Staff group is computed from active
people marked as staff (including the older Staff category); it is not a second editable copy of their membership.

## Care groups (Care groups page; `js/care.js`, `js/mod-care.js`)
- `careGroups/{id}` = { name, leaderIds (carers), memberIds, names: { personId: name } }. A person may be in several groups (a carer in one, a member in another), with a card in each. Locally a card is `careShare` id `group:person`.
  Administrators and Pastors create, rename and delete groups and put people in them (Care groups page, or Edit details →
  "Care group member" + which group + Carer). A group's carers may add people from the church directory and take members
  out (only `memberIds`/`names` change; they stay in it; they can't change the carers or the name).
- What the group sees: each member's card `careGroups/{id}/share/{personId}` – name always; with the "Care group" consent
  also a small photo (96 px), mobile, email, address and birthday (day and month). The card is written by the person
  themselves (after signing in, and when they change their details or consent) or by an Administrator/Pastor; carers may
  delete a card when they take someone out. Members load their group (`where memberIds array-contains me`), then its cards
  (`Store` follows `careGroups/{id}/share` once the group is known). Rules: `firestore.rules` (careGroups, share).
- Shown: members – "My care group" on their Me page; staff – a "Care group member / Carer · group" tag on profiles.
- **Find a care group or a person** (every Care groups page): typing part of a group's name, its areas or a person's name (any
  way they're known) shows only the matching groups; for a person, their fold opens and their line is marked (`applySearch`,
  no redraw while typing).
- **Settings → Who can see what → Care groups** (`settings.seeCare`, e.g. `['rosters']`): Roster coordinators and/or
  Children's ministry may see every group, its carers and members (names only, a read-only Care groups page; `can('care.view')`).
  Not the members' cards. `Store` adds a listener on all of `careGroups` once the settings have loaded (`careAll()`, merged
  with their own groups as `careGroupsAll`). Rules: `seesCare()` reads `settings/church` (only these two roles can be allowed).
- **Church Partners (Basic access)**, same table:
  - Care groups is in their menu when either box is ticked (`can('care.view')`): their own group(s), then all groups if allowed.
  - *Their own group: see all its members* (`settings.seeCareOwn`, on unless switched off). Off: a member who isn't a carer of
    the group sees only its carers and themselves on the Me page; `Store.shares()` then follows only those cards, one document
    each (rules: `careOwn()`, `careCarer()`). Carers always see everyone. The group record's names are hidden on screen only.
  - *All groups: see who is in each group* (`seeCare` includes `member`): `directory/{id}.care` =
    [{ id, name, carer }] (names only), written by `syncDirectory` (Administrators and Pastors when a group changes or Settings
    are saved; each person for themselves at sign-in; Administrators and Pastors re-check everyone's entry 1.5 s after opening Church & Trellis – only differences are written). A read-only Care groups page built from the directory, and the tag on
    the People list. People not in the directory aren't shown.
  Church wording renames them (Home group, Cell group, Class and Class leader, Small Christian Community…).
- Suggest groups by where people live (`Care.suggest`, tested): for every Church Partner (adult, active) in no group yet –
  first the group of the people they live with (same household); otherwise the whole address (or a household member's): the
  places a group is named after ("Amber Glen Tuesday morning" -> Amber Glen; days, times and "ladies" etc. are ignored) or its typed
  `areas` (Rename dialog), found in the street or second address line (an estate or suburb) beat one found only in the town, and a
  longer place beats a shorter one ("Howick West" over "Howick"); then members living in the same street or estate, then the same
  town. Only the town known ("Howick") while groups meet in several parts of it -> "which part?" (not clear). Clear = one group stands out; the rest are listed as
  "Not clear" (no address, no group nearby, several groups, household split) with the nearest groups starred. Nothing is
  saved until the Administrator or Pastor ticks and confirms.

## Pastoral care and visits (data layer 0.146.9; `js/visits.js`, `js/store.js`, `firestore.rules` "Pastoral care and visits"; screens to come)
The design is `docs/PASTORAL-VISITS-PLAN.md`; the handovers are `docs/architecture/handover/visits-*.md`.
- **One place for the decisions:** `js/visits.js` (pure, `tests/visits.test.js`): who sees what (`canSeeEntry`, `canReadNote`, `mayRecord`…,
  the same answers as the rules), the care list's dates (`nextDue`, `minDue`, `afterVisit`, `followUps`), a visitor's `load`, the reminder
  timetables (`schedule`, `churchSchedule`, `ownSchedule`), `remindersFor`, `robotWork`, `sentence`, the concern contacts' yearly check
  (`concernCheckDue`, `concernNotices`), the seven measures and the totals (`measures`, `statsOf`, `council`, `yearly`), the communion round
  (`roundWeek`, `roundFor`), `sweep` (what is past its date) and Church health lines. Screens never work any of this out again.
- Saving a setting: `Store.setSettings` shows the change at once and returns a promise – kept when the database has it, refused (with
  `told: true`: the store has said why) when it has not, after putting back what the database has. A screen that says "Saved" waits for it;
  one that ignores it is safe. The monthly summary asks `Store.careMonthCounts(ym)` for the month's counts and the people whose care ended in
  it, always from the database itself; code `counts-failed` means nothing is prepared.
- **Saving** (`Store.*`): `careSave` / `careClose` / `careHold` (the team); `visitSave` – write 1 (visit, note, Concern or concern about a
  minister, flag), then `careFollow` – write 2 (the entry and its timetable `careDue`, together) and write 3 (`careTally`), each safe to
  repeat; offline, write 1 waits whole (`Live.careQueue`) and writes 2 and 3 are done when it is sent. `needSave` / `needDone`, `referSend` /
  `referHandle`, `flagDone`, `visitVoid` / `visitUnvoid`, `careReturnSave`, `careTeamSave`, `roundMake` / `roundTick`, `careMonthSave`,
  `careCouncilSave` (the Council report's boxes), `careRecount` / `careRecountSave` / `careRecountUndo` (Count again: a month's counts from its visits),
  `placeSave`, `careConcernSave` / `careConcernOk`, `careLeadsSync` (every Care Group leader into `settings/careLeads`). Writes change only the
  boxes that change (a time read back from the database is plain numbers on the phone). `careOps` applies them (live: one batch).
- **Loading** (`extras()`): only once Pastoral care is switched on (`settings.modules.visits`), and only for the people with a care job: the
  team (pastors, coordinator) the open entries, open needs, referrals, flags and visitors' dates; a named visitor their people; a Care Group
  leader their group and the Seriously ill list; the secretary that list and referrals; communion assistants the month's round; concern
  contacts the flags about a minister. A person's visits and notes are fetched when opened (`Store.careOpen`, the latest 3 months), each list
  asked for as the rules can prove it.
- **Reminders:** with the roster timer, `Store.careTick` writes this person's own `careDue/u_<id>` (and, for the team, `careDue/_church`) when it
  changed, and today's `pc_<code>_<yyyymmdd>_<person>` messages (no words; Messages shows them with initials – the screens step). The robot
  is a later step (`visits-robot-opus.md`). `Store.careSweep` (a pastor's or the coordinator's app, once a day) deletes what is past its date.
- **Not in version history** (POPIA): each entry keeps its own `log` instead.
- **Rule steps:** `tools/rule-steps.mjs` measures the closest paths on GitHub after the rules tests (limit 1,000; it fails above 900, and if the
  care line makes an ordinary Messages reply dearer by more than 5).

## Midweek groups (shown as "Midweek groups" – code and data still say life; the Midweek groups page; `js/mod-life.js`) – plan and next steps in `docs/GROUPS-PLAN.md`
- Bible studies, life groups and midweek meetings. A life group is a `careGroups/{id}` record with `type: 'life'`; `Store`
  hands the two kinds out separately (`list('careGroups')` / `list('lifeGroups')`, cards `careShare` / `lifeShare`) and
  writes both to `careGroups`, so the care-group code never sees life groups. Same rules, cards and loading as care groups.
- Differences from care groups: each group's **leaders may rename it** (`Care.leaderMayChange`, rules: the life clause on
  `careGroups` – name 1 to 80 characters, still not the type or the leaders); a member's card follows the **"Church directory"
  consent** (Contact details, agreed on becoming a Church Partner), not "Care group"; no areas or Suggest by area yet.
- Administrators and Pastors: add, rename, delete, put people in and make leaders (star, per group). Leaders (Life groups
  page and Me): rename, add people from the church directory, take members out, message the group (`kind: 'life'`).
  Members: their life groups on the Life groups page and their Me page. Tag on a person's page for staff and themselves
  (a chip opening the Midweek groups page; plain inside the People list, whose rows are links: `catTags(p, true)`).
- Unlike care groups, **children** can be in a midweek group (a youth group): Administrators and Pastors can add them (members
  don't see children, so leaders can't). A child's card follows the same consent, so normally only their name shows.
- Groups fold like care groups (`CareUI.fold` with the words "leader"/"leaders").
- **Online: this week's links** (0.99.0; rules `js/studies.js`, tested by `tests/studies.test.js`; plan `docs/COMMUNITY-PLAN.md` part 4).
  `studies/{id}` = { groupId, groupName, date, time, meet, notes, topic, open, showFrom, to, fromId, fromName }. A group's leaders and
  co-leaders (and Administrators and Pastors) post the meeting link and the notes link (http(s) only; known sites show their name,
  others their address with "check this link"); the meeting link is remembered from last time. Posting also sends a message
  (`kind: 'life'`, `about: 'study'`, `aboutId`) whose inbox card shows Join the meeting / Open the notes from the study itself, so a
  changed link shows there too. **Send on the day**: the study and the message carry `showFrom` (ms) and `Msg.inbox`/`unread` hide
  the message until then (no server needed; a phone notification comes with push notifications, Phase 5). On the day a Home card
  (`homeCard`) shows the study, becoming Join now 15 minutes before. `open: true` (a live-streamed study): anyone signed in reads it
  – Home that day and "Open to everyone" on the Midweek Groups page. Past studies are folded on the group's panel; a study is deleted
  a year after it (when the next one is posted) and with its group. Loaded in `extras()` once Midweek Groups are on: Administrators
  and Pastors all, everyone else `to array-contains me` and `open == true` (rules: `postsLife`, `okStudy`, `studyNote`).
- **Adding people** (`CareUI.finder`, used by every "type part of their name" box): what was typed and its matches stay after
  someone is picked (`typed`, cleared when the box is emptied or the page changes; `{ keep: false }` for one-off picks like
  lending a book), and the box gets the focus back (`CareUI.again`), so several people are added from the same list.
- **Switching on and off** (Settings → Apps): Life groups are `optIn` – off until switched on (`Hub.isOn('life')`). Care groups
  can now be switched off too: the page, Me panel, tags, Edit details box and message audiences all go; nothing is deleted.
- **When and where, and who does what** (Administrators, Pastors and the group's leaders: the pin button on a group):
  `when = { day 0-6, time, freq: weekly | fortnightly | monthly }`, `venue = { atHost: true }` or `{ place, address }`
  (with a map link), `roles = { personId: 'coleader' | 'host' }` – the leaders stay `leaderIds`. Shown on the group's
  panel and to its members; the host's home address comes from People for Administrators and Pastors, and from the
  host's own card (only if they are in the church directory) for the group. The rules let leaders change `when`,
  `venue` and `roles` too.
- **From a person's page** (Administrators and Pastors): **Groups** ticks the Care Groups (adults) and Midweek Groups
  they are in, with Carer / Group leader – the same as adding them from a group's page.

## Messages (Messages page; `js/messages.js`, `js/mod-messages.js`)
- Audiences (`Msg.audiences`, tested): anyone signed in may write to the **Office**; those messages have `kind: 'office'`
  and an empty `to` list, so no staff or recipient list is disclosed. Administrators and Pastors receive them through their
  existing full message query and can reply directly to the sender. They may also write to **Chosen people** (ticked one by one on a checklist of
  adults still in the church; "Send a message" on a person's page opens it with them ticked, `#/messages/send/people/<id>`), **Staff** (people with staff details), **Church Partners**
  (active adults), every care group and every message group; carers – their own care group; message-group leaders – their
  own group; anyone on a leadership group – that group (`kind: 'leaders'`, `groupId` = the `leaderBodies` id, `to` its
  `memberIds`). Members only read. Writing to a group, "Only some of them" shows its people ticked; unticking narrows `to`
  (`some: true`) – the rules already only let carers and leaders reach people in their own group. The people a message goes to (`to`) are worked out when it is sent, so someone added to a
  group later doesn't see older messages, and the rules can check each reader.
- Roster messages (`kind: 'roster'`, `Msg.rosterNote`, sent by `js/mod-rosters.js`, never on the Write page): `roster: 'ask'`
  when someone is put on the roster (Fill the gaps → Keep, or added by hand), `'remind'` from Rosters → More → Remind those who
  haven't replied (the services on screen; `RosterCore.byPerson` groups the turns, one message per person), and `'declined'`
  when a volunteer says they can't make it – to `settings.rosterTeam` (`Store.rosterTeam()`: Administrators, Roster
  coordinators and `settings.rosterExtra`, chosen under Settings → Church Services; kept by Administrators like
  `settings.ministers`, `Store.setRosterExtra`). Only an Administrator adds a Pastor to either list: the screen's `mayHear`
  (`js/mod-settings.js`) and the rules' `hearersOk` (`match /settings`). `turns` holds the assignment ids: the inbox shows them in the reader's
  language with Accept / Can't make it (the volunteer) or their status and Open the roster (the team). Rules: ask/remind by
  `rosterer()`, declined only to the people in `rosterTeam`. People who can't sign in are counted, not messaged. (0.112.0) `'cancelled'` / `'back'`: the planner ticks "Let the people serving know" when cancelling a service or putting it back – one message per person (`turns` = their turns at that service), by `rosterer()` too; the heading and the warm words are made in the reader's language from the service (`RosterHelpers.cancelNote`).
  **A new time or venue** (1 Jan 2027, step `service-change-tell`): after Save in Rosters → Dates a window (`placeDialog`, `js/mod-rosters.js`) names who would be told and shows the exact words; nothing is sent by
  itself. The message is the note `'back'` too (the service is on, and you are on it), so who may send it and to whom is the rules' `dayNote` as before; it carries the change in `aboutId` (`Msg.changeNote`,
  `changeOf`: `change:` and the new time and venue, then the old ones), from which the reader's phone makes the words, with the answer buttons under them. The church office's has the service's id first in `turns`, so
  that an app from before this shows the message's own words; from a Pastor or the church secretary (one scheduled position only, `dayNote`) such an app says that the service is back on, until it is updated. What the people
  serving last knew is on the service, `known` = `{ time, venue, at, told }` (`RosterCore.setPlace`, `untold`, `toldPlace`), so a second change before anyone was told still says the time they know; whoever was put on or
  answered since then gets only the new time. Once they were told there is no Undo of the time (`History.mayUndo`).
- Loading (`plan()` in `js/store.js`): Administrators and Pastors load all `messages` and `msgGroups`; everyone else the
  messages where `to` contains them, the ones they sent (`fromId`), and the message groups they are in.
- Reading: when a recipient's device receives a message, it adds them to `deliveredBy`; opening it (while the app is on
  screen) adds them to `readBy` with `arrayUnion` (`Store.markDelivered`, `Store.markRead`). The rules allow only a recipient
  to add their own status; Office staff can add theirs for Office messages. Unread messages give a count on the Messages
  menu entry and phone tab (a module's `badge()` in `js/app.js`) and a Home to-do. Not while an Administrator uses "View as".
- Writing (Messages → Write, or `#/messages/send/<kind>/<groupId>` – carers get a button on their Me page): the Office is
  offered to everyone except attendees the church lets only receive; a confirmation
  with how many it goes to; Administrators and Pastors also see how many of them can't sign in yet. Rules: `firestore.rules`
  (messages, msgGroups) check the sender, that a carer or leader writes only to people in their group, and the sizes.
- Sent → "Read by n of m" opens to the names of who has and hasn't opened a group message (`Msg.readers`). The sender sees
  four states (`Msg.status`): sent (not yet on everyone's device), delivered (on everyone's), some (on everyone's and read by
  some) and read (by everyone). "What the signs mean" (folded, on Sent) explains them and lets each person choose how they
  are drawn – ticks (WhatsApp), envelopes (post), circles that fill up (DingTalk) or words (LINE, QQ) – kept on the device
  (`Store.pref('msgMarks')`); until chosen, `Msg.markStyle` follows the church's country (China circles, Japan/Korea/Taiwan/
  Thailand words, elsewhere ticks).
- Replies (`Msg.mayReply`, `Msg.reply`, tested): **Reply** on a message in the inbox opens a small window; the reply is a
  `kind: 'direct'` message to the original's sender only (`to: [fromId]`, `replyTo: <message id>`, subject "Re: …"), and
  shows "Replying to: …" above it. The rules check that the original came to the replier and that `to` is its sender. Office
  staff reply to Office messages the same way (it replaced "Send a message" to the person).
- Direct messages without `replyTo`: to a **minister** (a Pastor – `settings.ministers`, `[{ id, name }]`, kept by
  Administrators' devices because others can't read who is a Pastor; the rules check `people/{id}.appRole`) or to a leader
  of a **Midweek Group the writer is in** (`groupId` = that group). Offered under Write ("Ministers", "Midweek Group leaders")
  to everyone except Administrators and Pastors, who choose people instead.
- **Church Partner access and attendees** (`Hub.attendee()`, `Hub.attendeeCan(x)`, `Msg.partnerLevel`): Basic access is
  split automatically by the person's category – Church Partners (and category Staff) get Church Partner access (as Basic
  access was before: the directory, replies); everyone else on Basic access is an **attendee**. Attendees get only what
  Settings → Attendees allows (`settings.attendeeCan`, default `['names', 'write']`): `names` – Church Partners' names on
  People (`names/{id}`: first, last and known-as name of Church Partners and staff in the directory, written with each
  directory entry by `syncDirectory`; separately, `pickNames/{id}` holds every adult's name for Midweek Group leaders adding
  people – read by Administrators, Pastors and those in `lifeLeaders/all`, both kept by `syncDirectory`/`syncLifeLeaders`); `directory` – the church directory as Church Partners see it; `write` – the Office,
  ministers and their Midweek Group leaders (and a reply to a minister); `reply` – reply to any message. Without `names` or
  `directory` the People page is hidden (the application form still opens). Administrators and the Senior Pastor (Rector)
  change it; the Rector opens Settings with only Attendees and Membership application. The rules (`attendee()`,
  `attendeeMay(x)`) look at the category on `people/{id}` of the sign-in's people, so nothing needs syncing. Loading:
  Basic access asks for `directory` / `names` only once its own record and the settings are known (`extras()` in
  `js/store.js`), so an attendee never asks for what they may not read. "View as" → Attendee shows it.
- Not yet: phone notifications when the app is closed, email/SMS fallback, a care group talking together (see ROADMAP Phase 5).

## Group email (`js/mailout.js`, `js/store.js` "email to a group", `robot/mail-out.js`; POPIA "Group email")
Who gets an email, who is left out and what the robot does next is only ever `MailOut`'s answer. The Store works from its own lists, never from what a screen passes; the
rules hold what matters most; the robot sends. The page that uses it is `js/people/mail.js`; the yearly membership renewal sends its letter the same way (`js/people/renewal.js`). Records:

| Record | Holds | Who |
|---|---|---|
| `mailOut/{id}` | One send: `kind` ('group', 'weekly'), `subject`, `text`, `lang` (the sender's language, for the last lines and the stop page), `group` { kind, id, name }, `by`, `byName`, `rc` (true on a Roster coordinator's, on no other), `n` (people who get it), `of` (people in the group), `file` { name, type, size in its own bytes, parts } or null, `status`, `why`, `createdAt` (ISO, UTC), the robot's `sent` (emails), `fail`, `days`, `cur`, and the office's `tidied`, `fileGone` | Made by an app; Administrators and Pastors all; a Roster coordinator their own |
| `mailOut/{id}/to/{n}` | 25 people at most, `MailOut.listDoc`: { list, e } | Administrators, Pastors, the robot. A Roster coordinator only makes one, with addresses that are in `mailRoll/all` |
| `mailOut/{id}/file/{n}` | { data }: base64 cut as `Archive.split` does | The same |
| `mailOut/day` | { days: { date: emails } } | Made and kept by the robot; never shown as a send, never tidied away |
| `mailRoll/all` | `MailOut.roll`: { k: { person: 'line.key' }, e: [addresses], at, by } | Kept by Administrators' and Pastors' apps; read by Roster coordinators' |
| `consents/{id}` | gains `k` (its stop key), `stopKey` (set by the stop page), `stopSeen` | |

**Screens** (`js/people/mail.js`, `css/mail.css`; `#/people/mail` and `#/people/mail/sent`): shown only while `Store.mailQueue` exists (it does since 29 Dec 2026; taking that one name out of `js/store.js` hides them all again) – the menu entry on People, the button in
Advanced search, **Email came back** on a person's page (`details/{id}.emailBounced`), the To do lines and the page itself. They work out nothing about who gets an email: that is
`Store.mailWho`, and they save only through `mailQueue`, `mailOwn` and `mailStop`. `H.busy` does not give back what the work gives: the file's own `busy` does.

**Status**: `asked` (the app is still putting it together; the robot leaves it) → `waiting` → `sending` → `done`; or `stopped`. The Store writes the send, then the file, then the lists,
then `waiting` – in a transaction, and only if it still is `asked`. `cur` is '' in a new send and never written by an app again.

**A list is changed only where it still is** (`Live.mail.change`, a transaction): the robot deletes a list as it sends it, and one that came back would be sent twice.

**Keys** are given in a transaction that reads the line first (`Live.mail.keys`): never written over, because an email with the old one may have gone, and never by saving the whole line, which
could undo a withdrawal that has just arrived.

**`mailRoll/all`** is kept a few seconds after people, details or consents change, only while the database itself has confirmed all three lists (`Live.mailSure`), and only at a church where
someone has Roster coordinator access (when the last one's access goes, the list is deleted). At most 400 keys at one opening.

**Taking people out** (`mailDrop`): a person who died, left, was merged or deleted goes out of every email that waits, and out of the lists kept of one that was set aside (`'!away'`). Someone who withdrew goes out
of the entries that rest on that line (the entry's key names it): withdrawing the weekly notices leaves them in an email that rests on Email.

**The person's current answer** is their latest line that isn't withdrawn, as on their page; but a line no newer than one they stopped by the link never counts (`mailData`): two records that were
merged can leave someone with two.

**Reads** (records charged; a church of 500, 350 of whom agreed):

| When | Reads |
|---|---|
| Every opening by an Administrator or a Pastor, at a church with a Roster coordinator | 1 (`mailRoll/all`); none elsewhere |
| The first days there, once | about 2,100 with four office phones: one for each new key (350, 400 at most at one opening), and each office phone downloads those 350 lines again as they changed (each member's phone its own) |
| The Email page opens | one for each send of the last 90 days (at least 1); a Roster coordinator only their own, and 1 for the list |
| An Administrator or a Pastor sends | 1, and one for each person who had no key yet |
| A Roster coordinator sends to 60 | 62: the list, one line for each person, and 1 |
| Someone dies, leaves or withdraws | 2 when nothing waits (1 with the Email page open), however many people; otherwise also the sends, their lists, and each list that changes |
| Stopping a send; tidying one that is finished | 1 and its lists |

## Leadership (Leadership page; `js/leaders.js`, `js/mod-leaders.js`)
Off until switched on (Settings → Apps; `optIn`). A leadership group is one `leaderBodies` document (like a care group):
`memberIds` + `names`, and for each member a seat – `role` (Chair, Secretary…), `title` (Churchwarden, Elder…),
`portfolios` (a list), membership type (`elected`, `coopted` or `other`; older blank values mean elected), an `other` description
when needed, and `from`/`to` dates, all the church's own words. Ending someone's time moves their seat to `past`
("Served before"); "added by mistake" removes it without a trace. `open: true` = everyone signed in reads the group;
otherwise only its members. Administrators and Pastors manage (rules: `manager()`). Everyone else loads two queries
(`open == true`, and `memberIds` contains me – `plan()`); only names and roles are kept, never contact details.
The Archive reads `memberIds` to decide who sees a group's records, so a group with records can't be deleted.
- Each seat may have several `roles` (`role` = the first, for older readers), a membership type and its description when set to
  "Other", and – for terms of office –
  `term` (1, 2…) and `termFrom` (when the current term started; the first starts at `from`). A group's `termYears`,
  `maxTerms` and `breakYears` set the rules (`maxTerms: 0` = unlimited); `to` is worked out from `termYears` when not typed.
  `Leaders.term()` gives which term, how far through (the bar), whether it ends within 120 days (`NOTICE_DAYS`), and
  whether they may stand again; `Leaders.ending()` feeds a To do for Administrators and the Senior Pastor (Rector) and a
  notice on the page; `Leaders.renew()` starts the next term; `Leaders.resting()` warns when someone is added again during
  their break. All tested (`tests/leaders.test.js`).
- Groups fold like care groups (`CareUI.fold`): office-bearers (anyone with a role) first, then the other members.
  `LeadersUI.tag(p)` puts a chip per group on a person's page and the Me page (opening Leadership).

## Archive (Library → Archives; `js/archive.js`, `js/mod-archive.js`, `js/mod-library.js`)
Off until Library is switched on. Archives is a tab inside Library, with a lock indicator and a restricted notice for
people who are not Administrators or Council members. A record has a category (`settings.archiveCats`, or
`Archive.CATS`: Council meetings, Architectural plans, Staff contracts, Annual appraisals, Other), a date, and a file or
a link.
- **Folders** (0.92): each category is a folder; `parent` puts one inside another ('' = the top; `Archive.cats()` moves a
  folder whose parent is missing or would make a loop to the top). A folder with `byDate` (the starting Council meetings
  has it) shows Year → Month folders built from each record's `date` – they are not stored, so nobody makes them and they
  can't be renamed; move a record by changing its date or folder. A record's `cat` is the folder it is in, at any depth.
  Administrators make, change and delete (empty) folders on the page (More → New folder / Change this folder); a folder's
  "who can see it" is the starting choice for new records only. No change to the rules: folders live in settings.
- **Before saving** the record dialog shows what Church & Trellis is about to do (where it will be filed, who can see it, the
  file) and `Archive.checkDate()` asks about a date that looks wrong: in the future, before 1800, not the month or year
  the title or file name speaks of (`Archive.named()`, month names in English, Afrikaans, isiZulu, isiXhosa, Sesotho), not
  the date the month's other documents share, or a title already in that month. The summary can be switched off on a
  device (`Store.pref('archiveAsk')`, More → Show a summary before saving); the date questions always show.
- **Who may access it** is first limited to Administrators and Council members. Within that gate, each record's
  `access` choice, copied from its category when added, provides an additional limit: `all` all authorized readers ·
  `body` the members of one leadership group (`bodyId`) · `office` Administrators and Pastors · `private` the
  Administrators and Senior Pastor (who also needs Council membership). A record about a person (`aboutId`) may also be shown to them (`shownTo` = their
  id), but this never bypasses the Administrator/Council gate. Administrators manage every record; Council members manage
  (change, delete, attach files to) only records they may see, and can't change a record into one they couldn't see.
  Only Administrators change the shared archive categories. Council membership for the rules is `archivePreviewMembers/{person}`
  = { personId, bodyId }, accepted only when that person really is in that leadership group and its name contains "council". `Archive.sees()` (screens, demo), `seesRecord()` in
  `firestore.rules` and the copy in `tests/fake-firebase.js` enforce these rules. `Archive.clean()` keeps `bodyId` only
  with `access: 'body'` and `shownTo` only equal to `aboutId` (the rules insist on both).
- **Loading** can't be planned at sign-in, because it depends on settings (is Library on?) and Council membership.
  `extras()` in `js/store.js` listens for Archive records only for Administrators and Council members; unauthorized
  roles do not subscribe to Archive queries. The list/get/file APIs filter or reject unauthorized requests as well as
  Firestore rules enforcing the same gate.
- **Files** are kept in Firestore, not Firebase Storage (nothing extra for a church to set up): the file as base64, cut
  into parts of 900 000 letters (`archive/{id}/parts/{n}`; a document holds 1 MB), at most 15 MB (`Archive.MAX`); bigger
  files are linked. Parts are written before the record and fetched on Download (`Store.saveFile` / `loadFile`), following
  the record's read rule. A separate copy (`archivePreviews/{id}/parts/{n}`) is available only to Administrators and
  Council members, and only for records they may already see; its rules protect direct requests. Existing files are
  copied into this area the first time an authorized user previews them; the rules accept only an exact copy of the record's own file part (so a file is saved before its preview). Council membership is kept in step with
  Leadership by `Store`. The demo keeps files in memory only. Downloads use the browser, or
  `ChurchHubApp.saveFileBase64(name, type, base64)` in the Android app (older apps: "please update").
- **Google Docs previews**: links to supported Google Docs, Sheets, Slides and Drive files open in an in-app preview
  using the provider's `/preview` URL; sharing restrictions may prevent embedding, so the panel also offers an external link.
- **Membership application**: Administrators may tick "Display on Membership Application Form". This publishes only the
  limited `applicationDocuments` copy described above, not the Archive's access settings, notes or original file path.
- **Storage note**: Administrators and Council members can open the informational note from the Archives header. Its
  placeholder wording is in `js/i18n/archive.js` and the language packs, ready to be replaced with the church's actual
  shelf/cabinet and cloud-folder details.
- Opening a record that isn't for everyone (download, preview or link) is written in the audit log. Council minutes: the
  Archive lists this year's months with nothing filed, counted from the first minutes ever filed (`Archive.missingMonths`).
Not built yet: letting a group's secretary file its own minutes; a retention review.

## Library (Library page; `js/library.js`, `js/mod-library.js`)
**The number on loan is locked (30 Dec 2026, `library-final-lock`; `library-reads-design.md`, job 2):** how many copies of an item are out is kept on the
book (`out`) and in the mirror `libraryStats/out`. The rules refuse a librarian's write that sets or changes `out` unless the mirror is written to the same
number in the same write (`outKept` in `match /books`), so a phone that has not heard of a member's request can't save an old number over it. In the app
`mirrorMove` goes beside every change of `out`, pages on or off; a librarian's change makes the mirror where there is none. Anything new
that changes `out` must do both in one transaction. A member's request is checked by its own rule (`validLibraryClaim`) and doesn't pass the lock.
**0.145.1 (the screens for the catalogue pages and the donor's name; design `docs/architecture/handover/library-reads-design.md` section 14):** **Check the catalogue** under Librarian tools (shown once the pages are on; a dialog first, because it reads every item) calls `Store.libraryCatalogueCheck(true)`; Administrators' **Use the old way of loading** / **Use the catalogue pages again** under More call `Store.libraryPagesOff()` / `libraryPagesBuild()` (`pagesDialog`, `pagesgo` in `js/mod-library.js`). `Store.onLibraryPages` tells an Administrator, with a toast, that the move happened or that nothing changed. The item's window (`bookInfoDialog`) shows "Donated by {name}" to everyone where `how` is Donated and `from` is filled in (a shop's name is not shown there); the librarians' form shows a note under **From** while the item is marked Donated. About → Speed details has a Library line (items on pages). No change to `firestore.rules`, `js/store.js` or the rules tests.
**0.143.0 (the screens; `js/library-reviews-ui.js` = `ReviewsUI`, `css/library-reviews.css`, wired in by `js/mod-library.js`):** each list row shows its stars, the count and "Borrowed n times" (`ReviewsUI.line`); **Sort by** gains Most borrowed and Highest rated (`Library.rateScore`; numbers sort high first). The item's page (`ReviewsUI.box`) shows the average, the reviews (`Store.reviewsFor`, fetched with `get()` when the page opens), **Write a review** / **Change my review** for adults on the active list (`Store.reviewAllowed`; a child or someone not allowed sees no button), and for librarians Hidden, Hide, Show again, Delete and **Borrowing history** (`Library.history`). The form has five large star buttons (never radio buttons), a comment box with a character count, the fixed notice with the church's name, "Posting as {name}" on a shared sign-in and **Post with my name**; a writer whose review is hidden sees the fixed hidden message and no Delete. A review with `former` shows "A former member". Librarians get a **Reviews** tab (newest first, a Hidden filter, Load more, a dot when something is newer than `Store.pref('reviewsSeen')`), and the Same book dialog warns how many reviews of the other item will no longer show. Demo data has made-up reviews and counts (`js/sample-books.js`). The screens call only the `Store` functions listed in `docs/architecture/handover/library-ratings-sonnet.md`. Words: `js/i18n/library.js`, `js/lang/st.js`; the other 21 languages wait in `docs/architecture/handover/library-ratings-words.md`.
**0.142.5 (data and rules; design: `docs/architecture/handover/library-ratings-design.md`):** **reviews**
(`bookReviews/{personId}~{bookId}` = { bookId, personId, name, stars 1–5, text 2–1,000, agreed, notice, at (server time), hidden,
hiddenBy / hiddenAt / hiddenWhy while hidden, former once the writer has left – name '' }), one per person per item, by an adult on
the active list under the name on their own record (`Library.reviewName`, `mayReview`). **Scores** live beside the books, never on
them (a book save rewrites the whole record, older apps and Undo would wipe them): `libraryStats/ratings` = { b: { bookId: { s, c } },
last, at } and `libraryStats/borrows` = { n: { bookId: n }, since } – two records, loaded only with the books (`lazyRefs('books')`).
A review and its score change in one transaction with `increment` (`Live.reviewSave`, `reviewDelete`, `reviewHide`).
The rules don't prove the sum (since `library-stars-simpler`, 24 Dec 2026; the owner's decision, to make room): a write may change one
item's score, the item named in `last`, to two whole numbers (`okStars`), and the apps keep it right. The phone that opens an item's
reviews adds them up when all of them came (fewer than 50) and, if the score differs, sets it (`Live.scoreFix`: 1 read and 1 write, only
then; `last` is `fix~` and the item's id; not while the record changed in the last 2 minutes or since this phone looked, nor in "View as",
offline or with the day's reads used up). The full catalogue check recounts every item (`scoresRecount`: one read for each review that
isn't hidden, every 30 days or when a librarian asks; the audit line counts them). Whatever the record holds, the screens show 1 to 5
stars and a whole count (`Library.rating`, `rateScore`). A hidden review's stars don't count. Who may do what (rules, tested
in `tests/rules-library.mjs` on the emulator and against `tests/fake-firebase.js`): everyone signed in reads reviews that aren't
hidden (a query must say `hidden == false`; attendees only with the names switch on); the writer posts, edits and deletes their own
(a hidden one stays hidden, and while it is hidden its writer can change it but not delete it – a librarian can, a deletion request
under Privacy removes it, and it is deleted by itself after 90 days; 0.142.7); librarians hide, show again and delete (audit log by title); whoever may edit people takes the name off
a leaver's review (`Store.reviewsUnname`, from marking as left, a death and the Bin) and deletes the reviews of someone who asked to
be deleted (`Store.reviewsForget`, Privacy's own delete only); an item deleted for good takes its reviews (`reviewsDropBook`) without a
score move. **Times borrowed**: `increment(1)` when a librarian lends (`Store.borrowCount` from `doLend`) or approves a request (inside
`Live.verifyLibraryLoan`'s transaction; never for a request or a rejection); `Store.borrowsCheck` on a librarian's Library page raises
any count below the loans still on record (`Library.borrowFix`: fills the counts on the first day, repairs a missed one, never lowers);
combining two records keeps the rated one and adds the counts (`Library.merge`'s `counts`). Reviews are fetched with `get()` (counted
in the Speed check), never listened to: none when nobody has rated an item (except for librarians), at most 50, kept for the visit.
Borrowing history (`Library.history`) is built from the loans librarians already hold. Opening the Library costs 2 reads more; Home none.
**0.67:** Librarians and Administrators can filter and sort each catalogue status by title, author, subject, borrower and date borrowed. Borrower and loan-date details remain hidden from other members.
**0.66:** Librarians and Administrators can filter checked-out items by borrower, using the name already stored on each active loan.
**0.53:** items are never deleted except "added by mistake": taking one out sets `removed` (date), `why` (`Library.REASONS`:
Lost, Damaged, Given away, Other) and `whyNote`; `Library.inLibrary` hides them from the list, `restore` puts one back. A loan
marked lost (`Library.lose`) is closed with `back` = that day and `lost: true`, keeps its mobile number, and takes one copy
off the item (the last copy: the item is taken out as Lost). `Library.report(books, loans, from, to)` gives lent / returned /
lost / acquired / removed for the librarians (Reports, CSV via `Library.csv`, which defuses spreadsheet formulas).
`Library.importPlan` reads a CSV (`parseCSV`, `,` or `;`), finds the columns by their headings (`COLUMNS`) and skips rows
without a title and items already there (`sameItem`: same ISBN, else same title + author). The policy's words are shown as a
page by `Library.policyHtml` (escapes everything, then headings, lists, **bold**, paragraphs). No rules change.
**0.61:** Librarian assignments are unlimited. An Administrator or Senior Pastor can appoint and remove librarians; every
appointment, removal, or Administrator confirmation stores `librarianReviewedAt`. Administrators see a Home reminder and a
prompt on opening Library when that review is at least 180 days old. Librarians and Administrators can search for Google
Books covers for selected books, all books, or books missing covers; the ISBN is tried first, then title and author. Results
are previewed and saved individually or together. Lookups run one at a time; missing matches are skipped and a rate limit
stops further requests without losing completed results. The API receives only bibliographic search terms, not borrower
records. Only librarians may run or save lookups (`covers/{id}` remains readable to signed-in users).
**0.65:** Members request available items with a pending loan and one-copy reservation committed atomically. Firestore
transactions prevent two members claiming the same last copy; only the borrower and librarians may read the request.
Librarians approve or reject it; rejection closes the loan and releases the reservation. Pending totals use the existing
Library badge and Home to-do system. `libraryDuplicateIgnores/{pair}` stores librarian-only dismissals. Duplicate
suggestions compare normalized titles and authors; standardizing updates title, author, type, subject and ISBN across both
records without merging copies or loan history. Tapping a title (Book / Media Information) sends only title, author and ISBN to Google Books and offers
direct search links. Covers dropped or selected by a librarian are reduced to JPEG before saving.
**0.59:** Administrators and librarians can permanently purge individual loan activity records or a removed book (including
its linked loan records), after confirmation; purging an active loan updates the book's count of copies out. Each purge is
logged in the immutable audit log.
**0.58:** the Library catalogue has tabs for all, on-loan, available, lost, being-repaired and permanently removed items.
Librarians can mark an item as being repaired (all copies of that catalogue entry are unavailable until returned to the
shelf). Reports use clickable activity tabs, with search, print and spreadsheet download; opening the print view is logged.
**0.57:** Everyone can filter the catalogue by media type, title, author and subject, and sort by each field. Returning a
loan can save an optional condition note (`returnNote`), shown to librarians in the returned-loan list and reports.
Off until switched on. Everyone signed in reads `books` – books, DVDs, CDs, audiobooks, magazines, games (`kind`,
`Library.KINDS`; 'Book' when not set), each with an optional cover picture in `covers/{id}` (a JPEG of at most 360 pixels,
taken with the phone's camera or chosen; the item's `cover` is its version; fetched only when it comes into view, like
people's photos). **Librarians** – Administrators and everyone in `settings.librarianIds` (chosen on the Library page by an
Administrator or the Senior Pastor; the Senior Pastor's save writes only librarian settings –
`Store.setLibrarians`, and the rules let them change nothing else; rules: `librarian()`) – add items and write `loans`.
Every new loan has a mobile number (`Library.borrower`: from the person's record, or typed if it has none; rules insist on
it); someone not on the church's list can borrow with a name and a mobile number (`personId: ''`, `visitor: true`). The number
is cleared when the item comes back. **The library's policy** (`libraryPolicy/policy` = { text, name, type, data }: words pasted
in and/or one file of at most 600 KB, e.g. a PDF) is read by everyone signed in and written by the librarians and the Senior
Pastor; it is fetched once when the Library page opens. A loan is read by the
librarians and its borrower only, so a book carries its own count of copies out (`out`, kept in step by `Library.lend` /
`giveBack`) for everyone else to see "Available" or "On loan". Lending defaults to three weeks (`LOAN_DAYS`); overdue loans
show on Home (the librarians: how many; the borrower: their own). Returned loans are removed after a year (`KEEP_DAYS`,
when a librarian opens the page). **Friendly reminders**: three weeks after it was borrowed (`REMIND_DAYS`) and a week after
each reminder (`Library.remindDue`), the borrower gets a To do and a note under Library Items I've Borrowed, and the librarians a "Reminder due"
tag with *Send a reminder* – the text names the item and the days held, sent by WhatsApp (`wa.me`, with the church country's
dialling code: `Library.intl`), SMS or in the app only; the loan keeps the date (`reminded`). The policy box has formatting
buttons (`RichText.tools`: bold, italic, heading, lists) for the marks `Library.policyHtml` shows; Archive notes use
`js/richtext.js` itself (`#` headings, `-` and `1.` lists, `**bold**`, `*italic*`, `__underline__`, links; all else made safe). `LibraryUI.chip()` shows "n library items
borrowed" on the Me page; `LibraryUI.roleChip()` shows Librarian there when the role applies.

## Services that need a roster
- Settings lists every upcoming service with a bin to remove it (and its roster); "Stop holding a regular service…"
  removes a regular one's upcoming services from a date (confirmed in a dialog).
- **Special services** (`Serving.specials(year)`): suggestions grouped by season with the churches that usually keep them,
  and dates worked out from Easter (`Serving.easter`): Ash Wednesday, Palm Sunday, Maundy Thursday, Tenebrae, Good Friday,
  Easter Vigil, Ascension Day, Pentecost, Trinity Sunday, Corpus Christi; plus Advent Sunday, Christmas Eve and Day,
  Watchnight, Covenant service, Epiphany, Remembrance Sunday, Reformation Sunday, All Saints', Christ the King, and occasions
  (baptisms, confirmations, weddings, funerals…). A special service is a `services` record with `special: true`; "Teams
  like" picks which regular service's positions it uses (its `slot`).
- **Holy Communion** (`Serving.hasCommunion`): a regular slot's `communion` is the weeks of the month it has communion –
  `'every'`, `[]` (never), or a list of 1–5 and `'last'` (Christ Church Howick's defaults, `DEFAULT_COMMUNION`: 10am on the
  1st Sunday, 8am and 5pm on the 2nd; a new service: every week), chosen under Rosters → Services. A dated `services` record
  may carry `communion: true/false` for one day (the chip under its date in the roster). Positions with `communion: true`
  (or, until ticked either way, a name containing communion, eucharist, chalice…; `Serving.isCommunion`) are not rostered at a
  service without communion: RosterCore gets `noCommunion` (service ids) and resolved `communion` flags from `engineData()`.
  Special services (Good Friday…) are left to the positions switched on for them.


## What Pastors can do (Settings)
`settings.pastorCan` lists the Administrator abilities Pastors have: settings, access, people, idnumbers, leave, rosters,
privacy, import, words (`Access.ABILITIES` in `js/access.js`, shown as `Hub.PASTOR_CAN`, names them and the permissions each adds, e.g. leave → `leave.manage`).
When an Administrator saves it, `Store.syncPastors()` copies the list onto every Pastor's access-list entry
(`roles/{email}.can`), and `syncRole` keeps it there when someone becomes a Pastor. The rules check that copy:
`may('leave')` is true for Administrators and for Pastors with the tick. A Pastor with "settings" can change every setting
except `pastorCan`; with "access" they give and take away only Basic access, Roster coordinator and Children's ministry,
never Administrator or Pastor, and never abilities. Medical notes stay with Children's ministry whatever is ticked.
`plan()` in `js/store.js`, the POLICY in `tests/fake-firebase.js` and `tests/rules.test.mjs` follow the same ticks.

`settings.ministerRoles` saves the suggested ministry titles for the selected tradition (for example Rector and Curate in
Anglican churches, Parish Priest in Catholic churches, and Pastor or Elder in other traditions). These are role labels only;
they do not grant app access or alter each person's permissions.

**Senior Pastor (Rector) and Assistant Pastors.** An Administrator may choose one Pastor as Senior Pastor
(`settings.seniorPastorId`), who then gets their own ticks (`settings.seniorCan`); `pastorCan` becomes the other Pastors'
ticks, and those Pastors are shown as Assistant Pastors (`Hub.personRole`). `pastorCan(pid)` in `js/store.js` picks the
right list for each Pastor's `roles/{email}.can`, so `may('…')` in the rules needs no change; a Pastor with "settings"
can't change `seniorPastorId` or `seniorCan` either. All Pastors keep the Pastor role (pastoral notes, everyone's details).
The words come from Terminology (`senior`, `assistant` in `js/wording.js`: Anglican Rector / Assistant Minister,
Catholic Parish Priest / Assistant Priest; otherwise "Senior" / "Assistant" + the church's word for Pastor).

## Ask in your own words, with AI (`js/ask-ai.js`; setup `docs/AI-SEARCH-SETUP.md`)
- Off unless `settings.ai.on` and `appCheckKey` is in `js/firebase-config.js` (`Store.aiReady()`: live, online, not "View as").
- `AskAI.request(question, fields, ctx)` builds a Gemini `generateContent` body: rules, a JSON schema, and a description of
  the search – field keys, English labels, types, ops (`PeopleSearch.OPS`) and choices only for choice fields and safe lists
  (positions, teams, service times, consents, care/midweek group names, country). Never households, people or records.
- `Store.ai(body)` (live: `aiAsk` in `js/store.js`) loads the App Check compat library on first use, activates reCAPTCHA
  Enterprise (or v3) with `appCheckKey`, and POSTs to `firebasevertexai.googleapis.com/v1beta/projects/{id}/models/{model}:generateContent`
  with the web API key, the App Check token and the user's ID token – as the Firebase AI Logic SDK does (the compat SDK has no AI
  module). 15-second limit. Model: `settings.ai.model`, default `AskAI.MODEL`.
- `AskAI.check(answer, fields, ctx)` keeps only fields this person has, ops of that field's type, choices spelt as in its
  options, real dates and numbers, and logic that fits; everything else goes to `refused` / `unknown`. People named in
  service questions are matched on the device. The result has the same shape as `Ask.parse`, so `people/search.js` uses it the
  same way (`useAnswer`); if the call fails, `Ask.parse` is used and the screen says so.

## Names from a sheet, a photo or the microphone (0.106.0; `js/name-list.js` rules, `js/name-scan.js` screens, `js/voice.js`)
- `NameList.request(image, ctx)` builds a Gemini `generateContent` body: the reading rules, a JSON schema
  (`names: [{ written, first, last, title, family, guests, mobile, email, crossed, unsure }]`) and the photo as `inlineData`.
  Nothing from the church is sent. `ctx.contacts` (People → From a photo) also asks for mobile and email. `Store.ai(body, ms)`
  sends it (60 seconds for a photo). `NameList.rows` tidies the answer (crossed-out names dropped); `fromText` does the same for
  typed or said names ("John & Mary Smith", "Mr & Mrs Naidoo +2", "The Smiths", "Smith, John", a mobile or email on the line).
- `NameList.match(rows, people)` (on the phone): first name, the name they go by, surname, maiden name; slips of the pen
  (Levenshtein), short forms (Tom/Thomas, Dave/David) and names that sound alike (`sound()`: silent h's, c/k, v/w, a leading
  n/m before a consonant – Nkosi/Kosi). `sure` only when one person fits well and clearly better than anyone else and the
  handwriting wasn't marked hard to read; otherwise `maybe` (choices) or `none`. A household ("The Smiths") matches only one
  household with exactly that surname. `NameList.group` makes one sign-up per household (the first adult leads; guests added up,
  at most the event's limit).
- `NameScan.open(opts)`: take or choose a photo (or type / say the names) → reading (the photo with a scanning beam) → a row per
  name with pills: the match(es), Someone else… (a findable list), New visitor / Add as new (Administrators and Pastors), Leave out.
  Events (`mode: 'event'`, `guests` = the event's limit): each chosen or new person gets a guests counter (− n +, filled in from
  "+2" on the sheet, at most the limit); found people are added with `Events.add` (marked `addedBy`), new people first go into People.
  Choose a photo is a plain `<input type="file" accept="image/*">`: Android's chooser (and the Android app's, `MainActivity`
  `onShowFileChooser`) includes Google Photos. Google's Photos Picker API is not used: its photos can't be downloaded by a web
  page (no CORS on `baseUrl`) and Church & Trellis has no server; iPhones get a hint to save the photo to the device first.
  People (`mode: 'people'`): names already in People are left out by default; new ones are added (`NameScan.addPerson`: an
  Attender in a new household, `appRole` = `Store.defaultRole()`, `emailUnknown` / `mobileUnknown` when not written, *First visit*).
- Events → Add people: the finder's `none` option offers "Add “…” as someone new" (also "Not in People yet? Add them"), which
  checks for a likely match first, adds them to People and opens the household step.
- `Voice.button(target, opts)`: a microphone using the browser's `SpeechRecognition` (English of the church's country, up to 5
  alternatives) or the Android app's `ChurchHubApp.listen` (answers through `window.churchHubHeard`, which Voice borrows and gives
  back). What was heard goes into the box with an `input` event (`mode: 'append'` adds a line; `'name'` fills first and surname)
  and the alternatives in `data-spoken`. `CareUI.finder` (every "find someone" box), `findables()` lists of names
  (`class="findable"`), People's search and Add person show it; each adds "Sounds like" names (`NameList.rank`) after the exact
  matches. Enter never adds a sounds-like guess.

## Explanations ("i" tips) and the consent names
`Hub.tip(text)` draws a small "i"; its text floats above the page on hover, keyboard focus or a tap (`tipShow` in `js/app.js`).
Consents use their own names everywhere – "Church directory" is no longer shown as "Contact details" (which was also the name of
a person's own phone and email on the Me page) – and each has an explanation (`PURPOSE_TIP` in `js/people/core.js`), on the consent
form, a person's page and Me.

## Edit details: boxes that don't apply
`offBox()` in `js/people/edit.js` greys out a box (disabled, with the reason) when it doesn't apply: the wedding anniversary for
Single, Engaged, Partner and Divorced; the late spouse for Single and Engaged. A greyed-out box isn't saved, so what was there stays.
The wedding anniversary sits right under marital status.

## Brochures and the brochure editor (About → Brochures; `brochure.html`, `js/brochure-kit.js`, `js/mod-about.js`)
- About links to `#/about/brochure/members|churches|tech` (Administrators; the third, "For administrators", is for administrators and the technically curious – how it is built and what it takes to run; its editor keys start with `t`). The page shows `brochure.html?for=…&embed=1` in a frame
  (same site), with Church & Trellis's own buttons: **Edit the wording / Done editing**, **Print or save as PDF** (the frame prints),
  a language picker, colour (Church & Trellis orange, the church's colour from Settings → Appearance, or any colour) and font (a short
  list of Google Fonts).
- The church's changes are stored separately in `brochures/church`, not in the settings document. `Store.plan()` loads it only
  for an Administrator, `Store.isAdmin()` excludes "View as", and `Store.setBrochures()` checks the role before saving. The Rector
  (Senior Pastor, `Store.isRector()`, not "View as") may read it too – asked for in `extras()` once the settings say who the Senior
  Pastor is – so About shows them the brochures to open and print, without Edit, colour or font. Firestore rules allow
  Administrators to read and write this document, and the Rector (`rector()`) to read it. Older `settings/church.brochures` data is moved to the private
  document by an Administrator's first load; while it remains there, non-Administrators (including the robot) cannot read settings.
- `BrochureKit.tidy` keeps `design { accent, font }` and, per brochure,
  `texts { key: { o: Church & Trellis's original text, h: their wording } }` and `hidden { key: original text }`. Keys are places
  (`m0:11` = members, sheet 0, 12th text; `m0:b3` = a block). Optional `translations[language]` holds the same text and hidden
  maps for a selected language. Missing translated wording falls back to the English/default brochure; changing one language
  does not alter another. An edit is only used while the original there is unchanged, so when Church & Trellis's wording changes in a
  release the old edit is listed ("Forget them") instead of landing on the wrong line.
- Editing: each heading and paragraph is contenteditable (plain paste; Enter in a heading does nothing), blocks get Hide/Show;
  saves by itself (600 ms after typing, and on leaving a text). Typed wording goes through `BrochureKit.clean` (bold, italic,
  line breaks and the church's name/address spans only). Colours come from one colour (`BrochureKit.colours`: ink dark enough
  for white writing; dark writing on a light cover). A panel that no longer fits its A4 third is marked and warned about.
- The page isn't redrawn while open (`data-keep` stops remote-change redraws), so typing isn't lost.

## Home: What's new and Did you know? (`js/tips.js`, `js/app.js` `newsCard`, `tipLine`)
- `Tips.TIPS` (id, audience, `not`, `app`, link, text): English marked `TX`, translated where shown (`js/i18n/tips.js`, `js/lang/st.js`).
- What's new: one file per line, `news/<date>-<thread>.json` (date, audience, `not`, `app`, `btn`, text in five languages), so pull
  requests don't add to a list they share. `tools/publish-site.js` (`newsList`, `newsJs`) writes `js/news.js` (`var ChurchHubNews`) into
  the published site from the last 15 days: the list, the Afrikaans, isiZulu and isiXhosa through `I18n.rows`, the Sesotho through
  `I18n.addWords` (kept until `js/lang/st.js` arrives; Sesotho (Lesotho) is converted from both). The repository's `js/news.js` is
  empty; the browser test's server makes the list in memory. `Tips.news` reads it when asked (it loads after `js/tips.js`). News shows
  for `NEWS_DAYS` (14) days, newest first, at most two; within one day, in the order of the file names.
- When nothing but documents has changed, publishing keeps the live version's list, so a line growing old offers nobody an update.
- Audience tags (`homeTags()`): `everyone`, the role (`myRole()`, so "View as" shows that role's tips), `staffwork` (sees People),
  `librarian` (`Library.isLibrarian`, not while viewing as someone else), `carer` (leads a Care Group, or "View as" a carer), `senior`.
  A tip with `app` is only offered when that part is switched on and opens for the person (`opens()`).
- One tip per sign-in (`runUpgrades` resets it): the next one not yet seen on this device (`Store.pref('tipsSeen')`), starting again after
  the last. Home shows its start on one line; a tap opens all of it, with Another tip and All tips. The ✕ hides it until the next sign-in, and Got it hides What's new. No personal information; nothing is saved in the database.
- **The order of Home** (`renderHome`): the greeting, Getting started while it shows, the person's own birthday card, To do, then what asks the person for something (the photo and app prompts, the ask about
  notifications, cards with `homeOrder` under 50), Coming up (50), What's new, the other cards (70 when a module gives none), the tip, Apps. To do lists the person's own things first, a serving request before
  anything else (`todoList`; `mine: true` on a line), then `priority`, then the rest: 4 lines, and Show more in place. Church health tests are on Home only when there is something to look at, and always under People → Church at a glance.
- Adding a feature: add a news file and, where it helps, a tip – with all five languages (`CLAUDE.md`, "Rules").


## Subscription and the prayer circle (`js/coffee.js`, `js/mod-support.js`)
Administrators (and Pastors with "settings") open **Subscription**: choose a coffee and currency, monthly (one coffee) or
yearly (ten), a gift, and who it's for (our church or another church). **Pay** opens the payment doorway (`Coffee.payLink` →
`Coffee.PAY_URL`, `tools/payfast-door.mjs`, a Cloudflare Worker at churchandtrellis.com/pay; `docs/PAYFAST-SETUP.md`), which
changes the church's money into rand, signs the payment with PayFast's secret passphrase and sends the church on to PayFast
(card, Instant EFT, SnapScan). Only the amount, the currency, the kind (month/year/gift), another church's id and the church's
reference (`Coffee.reference`, "CH-XXXXXX") go – no names. While `PAY_URL` is empty, Pay says "opens very soon". The payment on
its way is kept on the device (`Store.pref('payPending')`); PayFast sends the church back to `#/support/thanks` (recorded once) or
`#/support/notpaid`; a payment that never came back is asked about ("Did it go through?"). No bank or account details are
anywhere in the app or repository. One payment at a time – no debit orders – so payment holidays need nothing at PayFast.
**Payment holidays** (decided 19 Nov 2026): a church that gives monthly may skip the coffee that is due next (from 31 days before
its due date, `Coffee.holidayAllowed`), free, no questions asked, as often as it needs (`Coffee.takeHoliday`: the due date
moves a month). A yearly church switches to monthly first (`Coffee.switchToMonthly`: what it paid stays paid). Churches that
can't pay promise to pray for another church each month. Kept in `settings.support` = `{ cup, plan, startedAt, switchedAt,
paidUntil, payments[], holidays[], pledge, prayOn, cardsOff }` (the newest 24 payments and holidays) and `settings.prayerCard` =
`{ photo, photoOk, place, points[2], discreet, needsHelp, updated }` – both in the church's own settings, so the Firestore rules
didn't change. `Coffee.status()` decides the reminder (7 days before for monthly, 30 for yearly; due; late after 30 days);
modules can put a card on everyone's Home with `homeCard` (`js/app.js` `homeCards`): the due reminder (Administrators) and
"This week we pray for" (everyone) and, for Administrators, the monthly prayer-card reminder.

**The prayer circle (decided 19 Nov 2026): every church takes part.** It is meant to make Church & Trellis more than
administration: it makes sure every church is prayed for.
- *A new card every week.* `Coffee.cardForWeek(selfId, date, churches)` picks the card for the week (Monday to Sunday,
  `Coffee.weekKey`): the same for everyone at that church all week, so it can be prayed for together on Sunday. Each church
  goes through all the other churches' cards in its own shuffled order (seeded by its id and the round), so no card comes back
  until it has seen every other one, never its own, never the same card two weeks running, and different churches see different
  cards in the same week. Nothing has to be stored: every phone works out the same answer. When a church joins or leaves, the
  round is reshuffled, so a card may come back a little early once (the office can keep a true history later).
- *On unless a paying church turns it off.* Only Administrators can (Subscription → Churches, `support.cardsOff`),
  because it is the church leadership's decision. A church on the free "pray instead" plan can't (`Coffee.mayHideCards`) until it pays.
- *Every church has a card and looks at it once a month* (`Coffee.cardCheck`: missing / due / ok; `prayerCard.updated` is the
  day it was saved or checked). Until then Home and the Pray page ask its Administrators: "Make our prayer card", or "Update
  the prayer card" / "Keep it as it is" (which only sets `updated`).
- *Answers to prayer, in June and December* (23 Dec 2026; page `#/support/answers` in `js/mod-support.js`, switched on by `Coffee.REVIEW_LIVE`).
  `Coffee.reviewDue` says what is asked, `Store.cardReview` / `cardReviewSave` read and keep the answers with the card they belong to
  (`settings/prayerCards.cards[day].review`), `Store.cardReviewAsked` says who is asked. The history isn't on any phone, so `Store.reviewLook` reads it:
  one read a day at most, only on phones of people who may change the card, none once the round is done.
- *Sharing an answer with the churches that prayed for it* (Dec 2026, step `prayer-cards-thanks-data`; the data only, no screens yet; off until
  `Coffee.THANKS_LIVE` and `Coffee.CIRCLE_LIVE` are both true). The tick is `review.points[i].share`; the registered account's `Store.thanksSend` puts it in the
  office as `thanks/{projectId}_{card day}_{i}`; the owner checks it; on the first run of a week the office robot gives it to the churches whose
  weekly record (`rounds/{projectId}.log`: which card, of which date, hidden or not) shows they were given that request (`office/circle-rules.js` `thanks`), inside
  `turns/{key}.thanks`; an Administrator's daily `Store.circleFetch` copies it to `settings/circleThanks` (stamp: `settings/church.thanksAt`), and every phone reads
  that with `Store.thanksNow`. Four Mondays, then gone. Taking down never waits for a Monday. No rule of the churches' own changed.
  Design: `docs/architecture/handover/prayer-cards-thanks-design.md`; what the screens may call: `prayer-cards-thanks-screens-sonnet.md`.
- "We've prayed for them" is kept on the phone for the week (`pref prayedFor` = the week's Monday).

Until the office exists the circle is the demo's made-up churches (`SampleChurches` in `js/sample.js`); live churches keep
their card in their own settings and see an explanation instead of another church's card.

## Setup tool (`site/setup.html`, `site/setup-kit.js`; tested by `tests/setup-kit.test.js`)
- One page outside the app (English, like the brochures and the website), at `/church-hub/site/setup.html`. It sets up Church & Trellis
  at a new church as it works today: one church, one Firebase project, and – until one address serves every church
  (`docs/architecture/`, tasks 010 and 020–021) – the church's own copy (fork) of this repository on GitHub Pages.
- `setup-kit.js` is pure and holds the content: `CHAPTERS` and `STEPS` (each `{ id, chapter, title, mins, why, body(c), fields?, ready? }`,
  bodies built from `Kit.ctx(church)` so every instruction shows that church's names, addresses and project id), `GROW` (everything
  a church can switch on afterwards, grouped, each with `mods` = the `Hub.register` ids it covers and `since` = the version it
  arrived in; `every` makes a repeating job such as "Get the latest Church & Trellis"), `NOT_SETUP` (parts with nothing to set up) and
  `COMING`. It also reads Firebase's pasted settings (`parseConfig`), writes the church's `js/firebase-config.js` (`configFile`,
  same keys as the repository's file) and picks the Firestore location from the country (`place`, TARGET.md section 5).
- `setup.html` draws it: welcome, a church's overview (progress ring, Next up, chapters, the Grow list with Still to do / Done /
  Not for us, Coming), and one step at a time with the steps beside it. It fetches `../firestore.rules` (no-store) for **Copy the
  rules**, and loads `../js/version.js`, `../js/countries.js` and `../js/qr.js`.
- Progress stays in the browser's localStorage (`church_hub_setup`; this page is not the app, so `Store` doesn't apply), for any
  number of churches; **More → Save progress to a file** / **Open a progress file** move it. Nothing is sent anywhere; it never
  asks for passwords. A church's `seen` (major.minor) decides which Grow items are marked **New**.
- Kept up to date by: `tests/setup-kit.test.js` (every `Hub.register` id covered; the settings file matches `js/firebase-config.js`),
  `tests/versions.test.js` (`reviewed-for` in `setup.html` follows the middle version number, raised by the weekly release) and the rule in `CLAUDE.md`.

## Sign-in codes and PINs (members with no email; `js/store.js` Live: `claimCode`, `confirmCode`, `signInPin`, `codeGive`; `firestore.rules` invites, roles (`pinClaim`), pinLogins)
- Built from `docs/architecture/TARGET.md` section 9 for the one-church setup (tasks 015–016, without the rules-version gate
  of task 012, which isn't built yet), then changed so the code is a one-time invitation and the member signs in with a number
  and PIN from then on (not tied to one phone). Needs **Anonymous** and **Email/Password** switched on in Firebase
  (FIREBASE-SETUP.md steps 3–4); until then the screens say codes or PINs aren't switched on.
- Administrator: a person's page → App access → **Give a sign-in code** (adults with Member access only) → `invites/{8 characters
  from 23456789ABCDEFGHJKMNPQRSTUVWXYZ}` = `{ personId, name, role: 'member', expires: ms, by, createdAt, mobile?, dial? }`; the
  person's unused older codes **and their PIN sign-in** (their `roles/{PIN address}` entries) are deleted (a new code is for a forgotten PIN or a new
  number); `pinLogins/dial = { dial }` (the church's calling code, for numbers typed as 082…). The window shows the QR
  (`js/qr.js`) of `…/?j=CODE`, the code as ABCD-EFGH, Send by WhatsApp and Print (one slip); it can't be shown again once
  closed. **Cellphone sign-in** lists the person's PIN entries (`roles` where `personId` is theirs and the id is a PIN address; the number partly hidden, or the church number); **Switch off**
  deletes one. `syncRole`: losing access (No access, left, died) deletes the person's PIN entries and unused invites (`codesDrop`).
- Member, once: **I have a sign-in code** (or the `?j=` link, taken out of the address at once) → `auth.signInAnonymously()` →
  get `invites/{code}` → "Is this you?" → **Choose your PIN**: their cellphone number (filled in from `mobile`) or **I don't
  have my own number** (a church number: "c" + 6 random digits, not starting with 0, not in `pinLogins` yet) and a 6-digit PIN
  twice (111111, 123456 and the like refused) → `user.linkWithCredential(EmailAuthProvider.credential(<login>-<v>@pin.church-hub.invalid, PIN))`
  (the same uid; `v` = `pinLogins/{login}.v` + 1, or the next one if that address is taken) → token refreshed → one batch:
  `roles/{<login>-<v>@pin.church-hub.invalid}` (`role/roles: member`, `personId`, `also: []`, `people: {}`, `invite`, `name`, `linkedAt`, `login`, `pinV`, `uid`)
  + `pinLogins/{login} = { v, uid }` + the invite's `usedBy/usedAt`. A church number is then shown to write down. If the
  write fails, the account with the address is deleted and the phone signs in anonymously again, so the code can be retried.
- Member, from then on: **Sign in with my number** → number (`pinLogin()`: +27…, 0027…, 082… with `pinLogins/dial`, or a
  6-digit church number) and PIN → get `pinLogins/{login}` (readable signed out) → `signInWithEmailAndPassword`.
- Session: an account whose email matches the PIN pattern reads `roles/{its address}` like anyone else (`startCodeSession`
  skips the verified-email check); `session.email` is that address (the audit log's `byEmail`, the offline-copy owner),
  `session.login` the number (for the sign-out wording). No entry → signed out ("This sign-in has been switched off").
  Signing out changes nothing.
- Rules: `pinUser()` (the token's email matches `^c?[0-9]+-[0-9]+@pin[.]church-hub[.]invalid$`) counts as signed in although
  the address isn't verified; `roleRef()` is unchanged (`roles/{email}`), so every other rule works as before and people with
  an email cost no extra steps (Firestore's 1000-step limit). `pinClaim()` lets a PIN account create only its own entry,
  Member only, in the write that spends the code; `pinLogins/{login}` may be written only by the account whose address is
  `<login>-<v>@…`, in that same write; a number already in use moves on only for the same person or once the old entry is
  gone. A bare anonymous account can read an invite by its code and `pinLogins`, nothing else.
- Not built yet (task 016): printing slips for many people at once from People → Change selected…; a Settings switch.
