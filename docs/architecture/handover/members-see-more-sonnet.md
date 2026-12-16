# Handover: the screens after "members-see-more" (for Sonnet)

Written 16 Dec 2026 by the Opus step `members-see-more` (0.156.5). Design and the owner's answers: the project document
`claude/members-see-notice-board-fable.md` (sections 3, 5 and 7). The prompt for the screens is
`claude/members-see-more-screens-sonnet-prompt.md`; run it once this step is merged and the Architect has read it.

**Do not change `js/store.js`, `js/access.js`, `js/archive.js`, `firestore.rules` or who may see what.** This hand-over is for screens and words.

## A. The Community board for attendees

**What `Access` and `Hub` now give**
- `Access.ATTENDEE_ROWS` has a fifth row, id `board` ("See the Community board"). Settings → Attendees draws its rows from this list, so the
  tick already appears there; it is **off until ticked** (`Access.ATTENDEE_CAN` is still `['names', 'write']`).
- `Hub.can('board.view')` is true for an attendee **only** when `settings.attendeeCan` holds `board` (`Access.allows` reads a rule's `tick`).
  `Hub.can('board.post')` and `Hub.can('board.keep')` are unchanged: false for every attendee. The Marketplace (`market.view`, `market.post`) is unchanged.
- `Access.summary('attendee', settings)` adds "The notices on the Community board (read only)" when the board is on **and** the tick is on.

**What `Store` gives**
- An attendee with the tick (and the board on) now has `Store.list('board')` filled with notices whose status is `live` or `done`
  (listened to at sign-in like a Church Partner's, but never `waiting`, `change`, `declined`, and never "their own"). `Store.list('market')` stays empty for them.

**What the screens must do (not yet done)**
1. **Settings → Attendees**: when someone ticks "See the Community board", warn them in plain words that notices already on the board will
   then be readable by attendees (the owner asked for this); keep the tick off by default.
2. **The board page** (`js/mod-board.js`) already hides **Pin a notice** and, in `js/community-ui.js` `otherButtons`, the "write to them" and
   "Report to the keepers" actions for anyone without `board.post`. Check the whole page at phone width for an attendee: no "My notices" tab,
   no Waiting tab, the empty board shows no button, a notice opened from Home has nothing to write or report.
3. **Home / Me cards** (`BoardUI.card`) show the latest 3 notices to anyone with `board.view`, so attendees get them too – check they look right.
4. The menu entry for **Community board** now appears for attendees with the tick (`perm: 'board.view'`), and the Marketplace never does.

**What the screens must not do**
- Never show an attendee a way to pin, change, report, renew, mark sorted or take down a notice, or any Marketplace item or photo.
- Never work out "is this attendee allowed?" in a screen: ask `Hub.can('board.view')` / `Hub.can('board.post')`.

## C. The Archives: "The whole church"

**What `Archive` gives**
- `Archive.ACCESS` has a fifth choice, `['church', 'The whole church']`; the old `all` is now worded **"Every Council member"** (its meaning is unchanged).
- `Archive.sees(record, who)` answers yes for a `church` record for **anyone**, before it asks whether they are an Administrator or on the Council.
- `Archive.clean()` never keeps a leadership group or a "shown to" person on a `church` record (the database rules refuse that).
- `js/mod-archive.js` offers "The whole church" in **Who can see it** (a record's dialog and a folder's dialog) to Administrators only
  (`accessChoices`), and does not write the audit log for opening or previewing a `church` record (everyone reads them).

**What `Store` gives**
- `Store.put('archive', …)` kindly refuses (`tell`) a `church` record from anyone but an Administrator, and a change to a record that already is one.
- Whole-church records are **not** fetched at every start. `Store.need('archive')` asks for them once (a listener on `where access == 'church'`) and
  keeps them up to date for the visit; `Store.needed('archive')` says when they have arrived. Administrators already hold every record, so for them it
  does nothing. `js/mod-archive.js` `page()` calls `S.need('archive')` for anyone who is not an Administrator.
  **Cost in reads:** one query – one read for each whole-church document, or one read if there are none – the first time the Archives page opens in a
  visit, then one read for each later change. Nothing at sign-in.
- `Store.list('archive')` / `Store.get('archive', id)` (through `archiveSees`) now include whole-church records for anyone once they have arrived.

**What the screens must do (not yet done)**
1. Let **everyone who signs in** open the Archives page (today `canAccess()` in `js/mod-archive.js` limits it to Administrators and Council members) and show
   them **only** whole-church records – an attendee or a Church Partner who is not on the Council sees no other folder, count or search hit. Show a loading
   state until `Store.needed('archive')`.
2. For someone who is not an Administrator or Council member, hide Add a record, Edit, Delete, the folder tools, "Who can see it" and every other write button;
   a Council member also cannot change or delete a whole-church record (the rules refuse it), so hide those on a `church` record for them too.
3. Decide, with the owner, **where** non-Council people open the Archives from (the part is `inLibrary: true` today) – it was not part of this step.
4. Words for any new line go in `js/i18n/archive.js` and `js/lang/st.js` as usual.

**What the screens must not do**
- Never show a non-Administrator "The whole church" as a choice, and never filter whole-church records on the phone as if that were the security: the rules decide.
- Never fetch the whole `archive` collection for a non-Administrator.
