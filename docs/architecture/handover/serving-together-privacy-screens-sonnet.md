# Serving together, Keep apart and private requests: what the screens may call (step S4)

Written with step S2 (`serving-together-privacy-data`, Claude Opus 5.6, 23 December 2026); `seesApartAsk` added by step S2b
(`private-request-shared-sign-in`). The design is
`serving-together-privacy-design.md`: section 7 has every screen in words. This page is the whole list of what a screen may use. If a screen
needs something that is not here, stop and say so: `js/store.js`, `js/notes.js` (except the switch) and `firestore.rules` are not Sonnet's.

"The church office" is `Store.rosterOffice()` (the signed-in person: true or false): Administrators, Roster coordinators, and a Pastor
with the roster tick. Every function below checks who is asking again; "View as" saves nothing.

## 1. Together groups

| Call | What it does and answers |
|---|---|
| `Store.list('groups')`, `Store.find`, `Store.get('groups', id)` | Together groups, teams (`kind: 'lineup'`) and, for the church office only, Keep apart groups (`kind: 'apart'`), one list. A volunteer's list never has a Keep apart group in it |
| `Store.put('groups', { kind: 'together', name, strength, memberIds, note })` | Saves at once, as today. A new one gets `byId`, `byName` and `askedAt` from the Store: never set them. A change keeps them, whatever is sent. Work on a copy: `Object.assign({}, Store.get('groups', id), { … })` |
| `Store.remove('groups', id)` | Deletes one |
| `Store.groupMay(id)` | `{ asker: { id, name, me } or null, askedAt: 'yyyy-mm-dd' or '', office, change, leave, remove, why }`. `asker` null: a group from before who asked was kept. `office`: the church office set it up for others ("Set up by the church office"). `change`: show **Edit**. `leave`: show **Leave this group** (when not `change`; the design gives the asker **Edit** and delete). `why`: a translated sentence saying why not |
| `Store.leaveGroup(id)` | A promise. Takes only the person using the app out; a group of two goes. `{ gone }`: true when the group itself went. Rejects offline, and with a sentence to show |

**A refusal.** `put` and `remove` of a serving group the person may not change show the reason themselves (the red toast) and then **throw**
(`e.told` is true), so the code after them does not run and no "Saved" is shown. So call them before closing the window. Ask
`groupMay` first and it never happens. The reasons: only the asker or the church office can change it; the asker stays in it (delete it
instead); you can only ask for a group you are in; at most 12 people.

## 2. Keep apart (the church office only)

`Store.put('groups', { kind: 'apart', name, memberIds, note })` and `Store.remove('groups', id)`, as today's window does. The log line is the
Store's own: what a screen passes is not used, so no name gets in. There is no Undo and no Version history. One made from a private request
has no name: `list` and `get` give it the first names ("Tim & Sam").

## 3. A private request

| Call | What it does and answers |
|---|---|
| `Store.askApart(otherId, note)` | A promise, `true` when sent. Rejects with `e.message` (translated, to show) and `e.code`: `self`, `nobody`, `office` (they would see it: the church office, or someone who shares a sign-in with them), `unsure` (this phone can't tell yet), `offline`, `view` ("View as"), `failed` |
| `Store.seesApartAsk(otherId, name)` | **Would this person see the request?** `{ sees, shares, code, why }`, at once (not a promise). Ask it as soon as someone is chosen, and again when Send is tapped. `name`: the name as your screen shows it (left out, the phone's own, or "This person"). `sees` false: go on. Otherwise show `why` as it is (a whole sentence, translated, with the name in it) and no Send button: `sees` true, `shares` false – "{name} is part of the church office and would see this request. Please speak to a pastor instead."; `sees` true, `shares` true – "{name} shares a sign-in with someone in the church office and could see this request. Please speak to a pastor instead."; `sees` null – this phone can't tell yet, try again later. Never treat null as "no". `askApart` refuses all three too |
| `Store.rosterOfficeIds()` | Not for this: it is only the church office itself (`settings.rosterOffice`), for "The church office has put you in a serving group". It leaves out who shares a sign-in with them (`settings.rosterOfficeShares`) |
| `Store.apartAsks()` | The church office: `[{ id, personId, otherId, note, createdAt }]`, oldest first. Everyone else: `[]` |
| `Store.answerApart(id, keep)` | The church office, a promise. `true`: makes the Keep apart group and deletes the request, in one write. `false`: only deletes it. `{ kept }`; `{ gone: true }` when someone else had answered it. Nothing is sent to anyone |

Shared sign-ins: a request is always from the person using the app (`Store.askApart` takes no asker).

## 4. The three notes, and the switch

All are worked out on the reader's phone and never stored. **They are off**: `TOGETHER_LIVE: false` at the end of `js/notes.js`. Set it to
`true` in the same pull request as the screens, when **Leave this group** and the **Private requests** card exist. `T('Leave this group')` is
the button's name and is put into the note: use exactly those words on the button.

| `about` | For | `aboutId` | Open |
|---|---|---|---|
| `together` | a person named in a group, for 30 days after it was asked for | the group's id | Me → Serving |
| `togetherTell` | the church office: someone named who can't be told in the app (no sign-in, or a child) | the group's id | the group on Serving together |
| `apartAsk` | the church office: a request waits. Names nobody; one however many wait | empty | the Private requests card |

`js/mod-messages.js` and Home need a button for each of the three `about` values. The office's To do line is
`Store.apartAsks().length > 0`: say that one is waiting, never about whom.

A person added to a group more than 30 days after it was asked for gets no note, as `askedAt` is not changed by a later change.

## 5. What a screen must never do

- Write `groups` or `apart` any other way, or call `Store.put` or `Store.remove` with `'apart'` (refused).
- Show, keep or log anything about a private request on the sender's phone: no list, no "you asked before", no draft in `Store.pref` or
  `localStorage`, no `Store.audit`, no message, nothing left in a box after the window closes. After sending, show the words of the design's section
  4.3 once.
- Tell the person named, or a department leader, anything; or show "kept apart" to anyone but the church office.
- Put the reason from a request into the Keep apart group, a message or the log.
- Say that a message was sent when someone leaves, or when a request is answered: none is.
