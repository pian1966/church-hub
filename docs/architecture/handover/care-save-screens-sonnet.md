# Handover: the screens after "care-save-look-first" (for Sonnet)

Written 15 Dec 2026 by Opus (step `care-save-look-first`, 0.154.5), after the Architect's read in the project document
`claude/care-save-unloaded-entry-fable.md`. The owner agreed to its three recommendations on 14 Dec 2026.
The prompt for this step is the project document `claude/care-save-screens-sonnet-prompt.md`. Run it once this step is merged and the Architect has read it.

**Do not change `js/store.js`, `firestore.rules` or who may see what.** This step is screens and words only.

## What the store does now (js/store.js)

### `Store.careSave(pid, changes, what, opts)`

When the phone holds no copy of the entry, it looks up that one entry in the database before it writes. That happens when the care list has not arrived yet, or when the entry is closed (a team phone holds only open entries). Then:

| The entry in the database | What happens | What the screen gets |
|---|---|---|
| open | only the boxes that change are saved (`update`) | resolves the entry, as before |
| closed, and `changes.open === true` (Reopen their care) | reopened, as before | resolves the entry |
| closed, anything else | **refused, nothing saved** | rejects with `e.code === 'closed'` and `e.closedWhy` (`recovered`, `moved`, `died`, `declined`, `other`) |
| none | a new entry (`set`), as before | resolves the entry |
| could not look (no connection, refused) | **refused, nothing saved** | rejects with `e.code === 'look-failed'` |

**`opts.add`** (new) says "this is an add". The three add buttons pass `{ add: true }` already. They are the Add dialog (`js/visits/list.js` `addGo`), Add to the care list from a referral (`refAddGo`) and Add from the paper list (`js/visits/team.js` `paperGo`).

When an add meets an **open** entry, the person's care is left alone: their care level, why, where, visitors and consent don't change. For a referral (`changes.ref`), only `ref` is written onto the entry, with a log line "referral linked". It resolves the entry with **`already: true`** (and the entry's own `level`, `visitors` and so on).

### `Store.careFind(pid)`

It resolves the entry or `null` (there is none). If it could not look, it now **rejects** with `e.code === 'look-failed'`. Before, it answered `null`, so the Add dialog went on as if the person were new.

### The smaller saves (nothing for the screens to do; listed so you know)

- **`careTeamSave(pid, changes)`** changes only the boxes named, and a box given as `''` is removed. Putting someone back on the team keeps their old dates. The Team tab's `saveDates` now sends only the change, and Undo sends those boxes back.
- **`roundMake(ym)`** never writes over a round that exists. It resolves `false` when there already is one: the phone's copy follows a moment later, and the ticks are kept. It rejects with `look-failed` if it could not look.
- **`needSave`** with an `id` saves only the boxes passed that change, so `fromVisit`, `to`, `doneBy` and `doneOn` are kept.
- **`placeSave`** with an `id` merges, so a place's area and map position are kept, and Undo after Remove still brings it back.
- **`careReturnSave(data, from)`** takes `from`, the form as it opened (`V.retFrom` in `js/visits/mine.js`). Only the boxes that differ from it are saved, so a return opened before last time's answers arrived can't wipe them. A first return is still saved whole.

## Screen changes already made (the minimum to keep things working)

- `js/visits/list.js` `pick`: if `careFind` rejects, the error toast shows, `V.add.failed` is set and **Add to the care list** stays switched off.
- The three add buttons pass `{ add: true }`.
- `js/visits/team.js` `saveDates`: the change and its Undo, as above.
- `js/visits/mine.js`: `V.retFrom` is kept when the return opens. A return box never saved starts empty.

Today `closed` and `look-failed` both reach `P.fail`, which shows the general "That did not work. Please try again." That is safe, but not helpful.

## What the screens should do now

1. **A referral, or a paper-list row, for someone whose care was closed** (`closed`): open **Reopen their care** for that person, with the warnings it already shows for someone who died or asked not to be listed (`Visits.reopenWarning`). Nothing should be saved until the pastor presses **Reopen their care**. Owner's decision, 14 Dec 2026. For a referral, mark it handled (`referHandle(id, 'added', pid)`) only after the reopen has saved. For the paper list, carry on with the other rows and say which ones need reopening.
2. **A referral for someone already on the care list** (`already: true`): say so in a toast (suggested: "{name} is already on the care list. The referral is linked to their entry."), then open their entry as today. Their care level stays as it is. Owner's decision, 14 Dec 2026. The paper list and the Add dialog: the same sentence, without the referral part.
3. **An open entry that someone else has just closed** (`closed` from a box in the entry, `js/visits/core.js` `change` and its Undo): say "Their care has just been closed by someone else." and close the entry window, rather than the general message.
4. **Could not look** (`look-failed`), wherever it shows (Add dialog, a box in an entry, the round, the monthly return): say "Church & Trellis could not check the care list just now. Please try again when you are back online." In the Add dialog, show it in the dialog and keep the button off.
5. The help page `docs/help/pastoral-care.md`: one line that adding someone already on the list, or whose care was closed, opens their entry or Reopen their care.

New words go in English, Afrikaans, isiZulu, isiXhosa and Sesotho (`js/lang/st.js`). Version: the last number up. Tests: `tests/app/visits-screens.js`. The data layer's own checks are in `tests/app/visits.js` under "Looking before writing", and the test database can hold lists back (`{ hold: '<regexp>' }` on `session`, then `__fake.release()`) and fail a look-up (`__fake.failGet = /^care\//`).
