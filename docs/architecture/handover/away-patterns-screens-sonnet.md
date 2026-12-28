# Days away that repeat, and for one service only: what the screens may call

Written by step 14 (`away-patterns-data`, Opus 5.6, 25 Dec 2026). The data, the engine and the Store are built. What is left for the screens:
the window **Add days away** (more choices under **More options**), the "Still right?" question once a year, the help and manual pages, and What's new.
**The screens change no file named in "Not yours" below.** If a screen seems to need one of them, stop and say exactly what and where.

## What an entry holds

The same `blockouts` record as always: `personId`, `from`, `to`, `reason`. Only when it needs them, also:

| Box | Means | Values |
|---|---|---|
| `slot` | This service only. Missing: the whole day | A regular or special service's id, as in `Serving.slots(settings)` and `Serving.slotOf(service)` |
| `every` | It repeats. Missing: once | `'month'` (with `nth` and `weekday`), or `'year'` (the days `from` to `to`, every year) |
| `nth` | Which one in the month | A number 1 to 5, or `'last'` |
| `weekday` | Which day of the week | A number, 0 (Sunday) to 6 (Saturday) |
| `until` | The last day a pattern applies. Missing: until it is removed | `yyyy-mm-dd` |

One entry is for one service. Away at 8am **and** 5pm but not at 10am: two entries. `slot` goes with any of them, also a single date.

## Saving and taking off

| Call | Gives back | Notes |
|---|---|---|
| `RosterCore.awayTidy(entry)` | The entry as it will be saved, or `null` when it makes no sense | Ask this **first**, and show the person a plain message on `null` (an `until` before the first time, a last day before the first, a yearly stretch of a year or longer, a day that doesn't exist). Empty boxes and boxes that don't belong are left out; `'3'` from a `<select>` becomes `3`. It also gives the line to show under the choices: `RosterCore.awayText(RosterCore.awayTidy(entry), …)` |
| `Store.put('blockouts', entry)` | The entry, with its `id` | As today, also offline. It runs `awayTidy` itself; an entry that makes no sense is not saved (it says "That didn't work" and the entry has no `id`) |
| `Store.remove('blockouts', id, 'Removed away dates')` | – | As today. It takes the whole pattern away; one time of a pattern can't be taken off by itself |

What to give for `from` and `to`:
- **Every month:** `from` = today (or the first day it should count from), no `to`. Saving makes both the first such day on or after `from`.
- **Every year:** both are the first time: "June to August" chosen in December 2026 is `2027-06-01` to `2027-08-31`; chosen in July 2026 it is
  `2026-06-01` to `2026-08-31`, as it is on now. "15 December to 10 January" ends in the next year. "All of February" is the 1st to the last day of February.
- **A pattern never applies before its first time.**

"Still right?" once a year: `entry.updatedAt` says when it was last saved; saving it again unchanged (`Store.put`) renews that.

## Reading (`RosterCore`, pure; dates are `yyyy-mm-dd`)

| Call | Gives back |
|---|---|
| `awayText(entry, { slotName, fmt })` | The entry in words, in the person's language: "Not at 8am, June to August, every year"; "The 3rd Sunday of every month, until 30 Jun 2028". `slotName`: a function from a slot id to "8am" (`Serving.slotLabel(id, Store.settings())`); `fmt`: a function from a date to words (`Hub.fmt`). Never the reason. Not escaped: use `Hub.esc` |
| `awayRepeats(entry)` | `'month'`, `'year'`, or `''` for an entry that happens once |
| `awayNext(entry, today)` | `{ from, to }`: the time it is on now, or the next one; `null` when it is over. Use this to leave out what is over and to sort – **never** `entry.to >= today`: a pattern's `to` is its first time, long ago |
| `awayTimes(entry, from, to)` | `[{ from, to }]`: every time that touches those days, each given whole. Says nothing about `slot` |
| `awayTouches(entry, from, to)` | `true` when it touches any of those days (one service only counts too) |
| `awayOn(entry, date, slot)` | `true` when it is about that service on that day (`Serving.slotOf(service)`). Without `slot`: only when it is the whole day |
| `awayCovers(entry, from, to)` | `true` when someone is already away the whole of each of those days by this one entry (one service only never covers a day) |
| `awayReason(data, personId, date, slot)` | The reason, or `''` when they aren't away: **the one question for a roster.** Always pass the service's slot. With no reason to give (a department's leader never has one): "Away", or "Away at 8am". `data` = `engineData()` or `leaderData()` as they are |

Already done, so nothing to add: Fill the gaps, the picker, the check before publishing, the cover list, the leader's page, the number on **Days away**, "haven't given
days away", Me → Days away's warning, "Away in the next 8 weeks" in Search, and the lists on **Rosters → Days away**, **Me → Days away** and **Me → Serving**, which
already say a pattern in words (`RosterHelpers.awayWords(entry)`; `''` for plain dates). The demo has one of each: Anja (3rd Sunday), Nomvula (December), Ruth (not at 10am in winter).

## Who sees what

Nothing changed. The person and the roster team see the entry and its reason. A department's leader has it in the department's list (`teamPools`) as dates, pattern
and service, never with a reason, and sees "Away" or "Away at 8am".

## Reminders

The robot's copy (`remindPrefs.away`) keeps its shape: plain dates. Whole days of the next 16 weeks for a pattern, worked out when the entry is saved, and again when the
person's own app opens and a new time has come into those weeks (one write for each new time, no reads). An entry for one service only is left out: they still get a reminder
for the other service, and also for that one if they are on its roster. At most 40 stretches fit; only someone with three or more separate weekdays every week would pass that, and
then the nearest 40 are kept (about 13 weeks).

## Not yours

`js/roster.js`, `js/store.js`, `js/remind.js`, `js/access.js`, `firestore.rules`, `robot/`.

## Words

Eleven lines in `js/i18n/rosters.js` ("Days away that repeat, or for one service only") and `js/lang/st.js` are drafts: the isiZulu, isiXhosa and Sesotho need a fluent speaker.
