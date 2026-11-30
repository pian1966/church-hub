# Bible reading: keeping a person's ticks with their other devices – the part for Opus

**Model: Senior (Opus).** Sonnet built the Bible reading screens and rules (0.126.0, 1 Dec 2026). Keeping a person's progress
with their other phones and computers means a new collection, `firestore.rules`, `plan()` in `js/store.js` and the test copies, so by
`docs/architecture/MODELS.md` rule 1 a lighter model must not do the rest. Nothing is broken without it: today a person's ticks live
on the device they used (`Store.pref`, key `reading_<personId>`), so on a second phone they start again.

## Already built (Sonnet)
- `js/reading.js` – the rules (tested in `tests/reading.test.js`). A person's record is `{ plan: 'mcheyne', start: 'YYYY-MM-DD',
  done: { '<day>': <bitmask 1–15> } }`; `Reading.parse` already throws away anything odd, and `Reading.serialize` writes it back.
  It is at most about 365 small entries – a few KB.
- `js/mod-reading.js` – the screens read and write it only through two small functions, `load()` and `save()` (top of the file),
  using `Store.pref`. Moving it to the database means changing those two functions and nothing else in the screens.

## What is wanted
1. A collection, e.g. `readingPlans/{personId}`, holding that one record per person, **readable and writable only by that person**
   (the signed-in person whose `personId` it is). **Not** by Administrators, Pastors, leaders or the office: reading habits are
   private (POPIA `docs/POPIA.md`, "Bible reading"). No audit log, no history (`History.COVER` must not include it), no export to leaders.
2. `Store` gets `readingGet(personId)` / `readingSave(personId, record)` (live: Firestore; demo: in memory), with the device copy kept
   as a fallback so it still works offline (the page is view-only offline for church data, but ticking should keep working: save to the
   device first, send to the database when online – if that is too much, say so and keep it simple).
3. On first load after this, a record that exists only on the device is sent up, so nobody loses their ticks; when both exist, the one
   with more days ticked wins (merge the bitmasks with OR – ticks are never taken away by another device).
4. `firestore.rules` (plain keyboard characters only), `plan()` in `js/store.js`, the POLICY copy in `tests/fake-firebase.js`,
   `tests/rules.test.mjs` (own record yes; someone else's, an Administrator, a Pastor: no), `js/access.js` if a permission is needed.
5. Update `docs/POPIA.md` ("Bible reading": where it is kept now), `docs/help/bible-reading.md` (the last answer says ticks don't move
   to other devices – make it true again), and `docs/ROADMAP.md`.

## Not decided yet (ask the Rector before building)
- Sharing progress with a group (e.g. "share my progress with my Midweek Group" as a switch the person turns on, default off).
- More plans (chronological, through-the-Bible-in-a-year, Psalms and Proverbs). Add them to `PLANS` in `js/reading.js`; the screens
  already offer `R.PLANS[0]` only, so a plan chooser would be new.
