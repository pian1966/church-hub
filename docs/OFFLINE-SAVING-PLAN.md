# Plan: Saving changes offline (sent when back online)

Asked for by the Rector on 1 Dec 2026, for petty cash and for the rest of the app. Until now Church & Trellis has been
**view-only without signal** (`docs/ARCHITECTURE.md`, "Offline"): the copy kept on the device is shown, and every save is refused,
so that a change waiting on a phone can't arrive hours later and quietly overwrite someone else's newer change. This plan keeps that
promise while letting people carry on working.

## Decided (1 Dec 2026)
1. **Clashes: merge box by box, ask only on a true clash.** Only the boxes (fields) a person changed are sent. When someone else
   changed *other* boxes of the same record meanwhile, both changes survive. When both changed *the same* box, the person whose
   change arrives later is shown both versions and chooses which to keep.
2. **In stages, everyday things first.**
   - **Stage 1** (this release): saying yes or no to a roster turn, away dates (blockouts), messages and their replies, leave
     requests, event sign-ups, a person's own details (Me), and – once its screens exist – petty cash spends.
   - **Stage 2**: staff editing people, households, rosters, services, groups.
   - **Stage 3**: everything else that can safely wait (the rest stays online-only: anything with money totals checked in one go,
     sign-in codes, access, imports, the Archive's files).
3. **A "shared or public computer" choice at sign-in.** A tick box: *This is a shared or public computer – don't keep a copy on it.*
   On such a computer nothing about the church is kept on the device after signing out, and it can't save offline (it stays
   view-only without signal, as today). On by default for nobody; the choice is remembered on that device only.

**Looked at again (25 Dec 2026, step O2; design: "Offline editing: stage 2 looked at again").** Point 2 above stands as it was decided on 1 Dec, but is no
longer the plan:
- **Stage 2 is not built as written.** Since 1 Dec most of those records set other things in motion the moment they are saved (the access list, the
  directory, reminders, teams, version history). It became this smaller step: *only what was decided waits*. More waited than was ever decided, because the
  roster and leave were let through as a whole.
- **The church's answers:** changing the roster needs a signal; approving or declining leave needs a signal.
- **Stage 3 is dropped.** What needs a signal today goes on needing one.
- **What waits:** a person's own answer to a schedule, "I can't make it" with its message and reason, yes to taking someone's place, "I've practised it";
  away dates; messages; one's own leave (asking, changing, cancelling); event sign-ups; one's own details (for an Administrator, or a Pastor who gives access,
  not their own name or email address: those are in the access list too); one's own petty cash spend; a pastoral visit with its note; one's own notification switches.
- **What never waits** (`Offline.NEVER` in `js/offline.js`; a test fails if one of these is let through): songs and their words; a Service plan, its Send and
  Tell; services; petty cash approvals, pay-backs, top-ups, transfers and month end; consents; "Delete my information" requests and what the office does with
  them; marking someone as left or died; merging duplicates; email to a group, and stopping one; access and roles, sign-in codes, Settings, imports; serving
  requests and their answers; publishing or opening a roster, any change of it by the office or a leader, teams, conflicts, Keep apart and private requests;
  leave approvals, adjustments and settings; Library loans and returns; Archive files; membership applications; prayer cards and anything else sent to the
  Church & Trellis office; pastoral and medical notes typed on a person's page.
- **The safety net:** every write made with no signal is asked `Offline.rides`. A kind that isn't named there is refused, and said once; it is never left to
  Firebase's own queue, which would send it later over whatever is there by then.

**Staff corrections of someone else's contact details do not wait; they are noted** (the owner's answer B, 28 Dec 2026, "one tap later"; step O3b). With no signal, **Edit details** on
someone else's page opens a small window for an Administrator or a Pastor: known as, mobile and four address boxes. What is typed is a note on that device and nothing else: never on the list
of waiting changes, and never saved by itself. Back online Home and the person's page ask, and one tap on **Save** looks the person up afresh (2 reads) and runs the ordinary save. A box someone changed
meanwhile is shown with both values; a record that is gone, joined with another or of someone who has died is never written to. Kept for 30 days at most, and wiped wherever the waiting list is.

## How it works
- **Waiting to send** (`js/offline.js`, pure and tested; `js/store.js`): while offline, a save that may wait is not handed to the
  database. It goes on the device's list of changes waiting to send, with what the record looked like *before* the change (the
  version last seen from the database) and the person's new version. The screens show the change at once, as if saved.
- The list is kept on the device (with the rest of the offline copy) for the person who signed in, so it survives closing the app
  or the phone restarting. It is cleared when they sign out (after a warning if anything is still waiting) and never kept on a
  shared or public computer.
- **Back online:** each waiting change, oldest first: the record is fetched fresh from the database and compared box by box
  (`Offline.merge(before, mine, now)`):
  - a box only I changed → mine is sent;
  - a box only someone else changed → theirs stays;
  - a box we both changed to the same thing → nothing to do;
  - a box we both changed differently → a **clash**: the person is asked ("Keep mine" / "Keep theirs", shown side by side).
  Then only the merged boxes are written. A new record (a message, a sign-up, a leave request) can't clash: it is simply sent.
- **Several tabs:** one list for all of them; each change is sent by one tab, under the browser's own lock (`docs/ARCHITECTURE.md`, "Several tabs, one list").
- **Refused:** if the database's rules refuse a waiting change (e.g. someone's access changed meanwhile), it is not lost silently:
  it stays on a short "Couldn't send" list with the reason, to copy or throw away.
- **Telling people:** the offline bar says which things they can still change ("You're offline – your changes are kept and sent when
  you're back online"), shows "3 changes waiting to send", and after sending: "All your changes have been sent".
  A part that can't save offline still says so when someone tries.
- **How long:** changes wait as long as needed. After 7 days Home gently reminds the person to connect.
- **Petty cash** saves with a transaction (the tin's running total must add up). Offline, a spend waits as a whole and is saved with
  `Store.pettySave` once back online – the total is worked out then, from the database as it is. (PR 407 is merged; this comes with petty cash's screens.)

## Privacy (POPIA "Data on devices")
The waiting changes are church records on the device, like the offline copy itself: the same rules apply (wiped at sign-out and
before someone else signs in; never on a shared or public computer). Nothing new is collected.

## Built so far
- Stage 1 – see `docs/CHANGELOG.md` (0.127.0).
- Step O1 (two tabs, one list) and step O2 (only what was decided waits) – Dec 2026.
- Step O3b (a correction noted, saved with one tap) – Dec 2026.
