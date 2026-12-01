# Cutting Firestore reads – the part for Opus

**Model: Senior (Opus).** This changes how `js/store.js` loads data, so by `docs/architecture/MODELS.md` rule 1 a lighter model must not do it.
Sonnet does the screen parts: `docs/architecture/handover/reads-quota-sonnet.md`. Written 1 Dec 2026; first part built the same day (0.127.1).

## Why this is urgent

- The church-hub Firebase project (church-hub-7ec02) is on the free **Spark** plan: **50,000 reads a day**, 20,000 writes. The church's rule is to stay on Spark and never add a bank card.
- Firebase Usage tab, 30 Nov – 1 Dec 2026: **3.4 million reads in 24 hours** (7.6 million at the peak this past week) against **252 writes**. Query Insights shows "no data".
- The daily limit resets at midnight Pacific = about **10:00 South African time** (09:00 while California is on summer time).
- Since about 24 Nov nearly every run of the Elvanto robot failed with `HTTP 429 Quota exceeded` at its first step, so the nightly read of Elvanto's unavailable dates has not reached Church & Trellis, and the app is probably failing for people late each day.
- Speed check for an Administrator/Pastor sign-in listed: consents 1644 · people 1231 · audit 1000 · books 701 · families 287 · skills 264 · guardians 194 · officeNotes 76 (about 5,400 records). About nine full sign-ins use the whole free day.

## What to build (in this order) – the owner's list

1. Audit log: fetch only when the Privacy page opens, with `get()`, 100–200 entries, plus "Load more". Check every reader first.
2. Books: load only when Library opens. Same for any other list only one screen uses (`plan()`, `extras()`).
3. Consents: work out what needs all of them; query only the purposes needed, or keep a summary on the person's record. Do not change who may see what. If the rules or data shape change, give the owner both standing links.
4. Don't re-download without need: check every `subscribe()` call and whether a new release reloads open copies.
5. Roadmap 032 "download only what changed": plan it; ask the owner before building if it touches the rules or data shape.
6. Speed check: records downloaded this session, in total and per list.
7. Roadmap 031: a plain-English message for `resource-exhausted` / 429, in the app and in the robot's log.

Targets (suggested): an Administrator's cold sign-in under about 1,500 records, a quiet reopen a few hundred; five staff × four sign-ins a day well under 50,000.

Rules: repository is public (no real data); gentle on data and offline; nobody loses access; check the latest main before pushing;
keep Home's "What's new" up to date with the owner confirming public wording; five languages; the demo never reads the database.

---

## What was found (1 Dec 2026)

**The 3.4 million is mostly not sign-ins.** Every sign-in or reload writes at least two records (the "Signed in" audit line and the
usage record), and there were only 252 writes that day – so at most about 120 loads, roughly 650,000–1,000,000 reads. The rest is
reads *without* writes, which is what Firestore does when a device comes back after **more than about 30 minutes away**
(phone screen off, laptop asleep, a background tab Chrome froze, Wi-Fi to mobile data): every live list is sent – and charged –
again in full. With about 50 lists for an Administrator, several devices and tabs left open overnight, that adds up quickly.
The new Speed check line "Re-downloads after a long break" counts exactly this on each device, so the owner can confirm it.

**Speed check undercounted.** Its "Records" line shows the lists after they are put together, so an Administrator's
`details` (1,231, merged into people), `directory`, `names`, `pickNames` and `contacts` were invisible. A real cold sign-in
for an Administrator is probably **8,000–10,000** records, not 5,400. The new lines show every list as downloaded.

**Other findings**
- The Elvanto robot itself is cheap (about 3 reads a run, ~300 a day). Its daily read ran at 03:07 – the worst time, after
  the night's use and before the reset. Moved to **10:37** (just after the reset).
- A new release does **not** reload open copies by itself (`sw.js` takes over quietly; nothing listens for `controllerchange`),
  so "Update when you're ready" isn't needed for that.
- The **Android app reloads the page** whenever it was in the background more than 10 minutes (`MainActivity.onResume`,
  `REFRESH_AFTER_MS`). Within 30 minutes Firestore resumes cheaply from the offline copy, so this costs little by itself;
  after 30 minutes the full download happens with or without the reload. Left as it is; it matters again once 032 is built.
- `subscribe()` is called at sign-in, choosing a person on a shared sign-in, "View as" (both ways) and first setup.
  With the offline copy, switching back within 30 minutes resumes cheaply; on a shared or public computer (no copy) each
  switch is a full download. Coming back online doesn't call `subscribe()` (listeners resume by themselves).
- Writes and reads have separate allowances: when reads run out, saving still works – but see "quota" below.

## What was built (0.127.1)

- **Audit log** (`js/store.js` `auditPage`, `auditFor`): no listener any more. Privacy → Audit log fetches the newest 150 with
  `get()`, "Load more" the next 150 (`startAfter`). Entries written on this device appear at once. A person's
  "everything held about them" download now asks for *all* their audit entries (`where('target', '==', …)`), not just those
  among the latest 1,000. Readers checked: `js/mod-privacy.js` (the page) and `js/people/profile.js` (the export) – nothing else.
- **Books on demand** (`need('books')`, `needed('books')`): `books` (and the librarians' `libraryDuplicateIgnores`) are
  fetched when the Library opens, then kept listening for the visit. Only `js/mod-library.js` uses them (search inside the
  Library, loans, reports, duplicates, covers); Home cards, birthdays, history and Archive don't. Loans stay at sign-in
  (the menu shows "n on loan"). Other one-screen lists in `plan()`/`extras()` are small (single documents or a few dozen)
  and were left as they are.
- **Consents: not changed** – see "Decisions for the owner" below.
- **Speed check** (About): records downloaded since the page opened, on this device since the allowance last started again
  (with the local time it starts again), per list, re-downloads after a long break, and every list's size now.
  It is an estimate made on the device (Firebase doesn't say what it charged): a list's first answer counts in full unless
  this device was listening less than 30 minutes earlier; after that only the records that changed; a heartbeat gap of
  over 30 minutes counts every list again.
- **Quota (031, the data part)**: `resource-exhausted` / 429 is recognised everywhere (`overQuota`). The person is told in
  plain words, once a minute at most (`QUOTA_MSG`, with the local reset time). Signing in when the allowance is used up opens
  from the device's own copy instead of failing, and is **view-only** until it starts again (some lists may be missing, so
  the automatic directory upkeep must not run – it could take people out of the directory). An Administrator is never shown
  "set up your church" because the settings couldn't be read. The robot says it plainly; its 15-minute check no longer fails
  (no failure email every 15 minutes); the daily read still shows as failed so it is noticed.

Targets: the audit log (1,000) and books (701) are off every Administrator sign-in, about 1,700 fewer records; the cold
sign-in is still several thousand. **The 1,500 target is not reachable for a cold Administrator sign-in at a 1,231-person
church** while the phone keeps every person's record (people and details alone are 2,462). What *is* reachable – and what
fixes the 3.4 million – is 032: a reopen after a break costing only what changed.

## Decisions for the owner (asked before building – these change the shape of the data)

**A. Consents (1,644 records).** An Administrator's People pages use all seven purposes (to-do list, Advanced search
"Consent given for", the directory, each person's page), so asking for fewer purposes saves nothing; loading them later is
unsafe (the directory upkeep would remove people while they are missing). The saving is a **consent summary on the
person's record** (`details/{id}.consent = { purpose: { given, date } }`, the latest answer for each purpose), kept in step by
every consent change; the full consent history is then fetched only on a person's page and in the Privacy pages. Who may see
what doesn't change (details are already Administrators and Pastors only). Needs a rules change (the new field) and a
one-time upgrade. Saves about 1,644 → 0 at sign-in.

**B. Download only what changed (032).** Plan in `docs/architecture/tasks/032-only-what-changed.md` ("Proposed design").
In short: every write stamps a server time (`_at`); each list remembers on the device when it last checked; a reopen asks only
`where('_at', '>', last)`; deletions leave a small "gone" record for 90 days; a role change or anything odd means one full load.
Needs a rules change (allowing `_at` everywhere and the "gone" records) and a one-time upgrade of existing records.
This is the change that brings a quiet reopen down to a few hundred records. 032's task file asks for the Architect (Fable)
to review the design before it is built.

Standing links for the rules (whenever they change):
- the rules file: https://raw.githubusercontent.com/pian1966/church-hub/main/firestore.rules
- the Firebase rules page: https://console.firebase.google.com/project/church-hub-7ec02/firestore/databases/-default-/security/rules

## When it is done

After the next reset (about 10:00): GitHub → **Actions → Elvanto robot → Run workflow → read**, then in Church & Trellis
**Import → Unavailable dates from Elvanto** to see which of Elvanto's unavailabilities (the 54 entries in
Unavailable-Volunteers_2026-11-30.xlsx) are still missing. Then watch Firebase → Usage over a full day, and About → Speed check
on each device ("Re-downloads after a long break").
