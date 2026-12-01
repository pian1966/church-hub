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
