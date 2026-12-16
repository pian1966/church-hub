# Handover: Find a Midweek Group – the screens (for Sonnet)

From the rules and data step (0.157.1, branch `find-midweek-group-opus-55`, thread `find-group-opus-55`). The owner's decisions of
16 Dec 2026 are in `docs/GROUPS-PLAN.md` ("Decided (16 Dec 2026)"); the design is the project document
`claude/find-midweek-group-design-fable.md`, section 7 (where sections differ, section 7 wins). Privacy: `docs/POPIA.md`
"Finding a Midweek Group and asking to join".

**Nothing in this step is on screen.** The screens are yours. Who may do what is decided by `Access` and the rules, never in a screen.

## What `Store` gives the screens

| Call | What it does |
|---|---|
| `Store.need('lifeList')` | Fetch the list when the Midweek Groups page opens (one read the first time in a visit). Call it from the page's render and draw again when it resolves; `Store.needed('lifeList')` says whether it has arrived. Not at every start. |
| `Store.lifeList()` | `{ groupId: { name, day, time, freq, where, leaders } }` – the listed groups. `day` is 0–6 (Sunday = 0) or `''`; `freq` is `weekly`, `fortnightly`, `monthly` or `''`; `where` is `{ home: true, town }`, `{ place, address }` or `null`; `leaders` is text ("Lee Leader, Amy Co"). An empty object when nothing is listed or the list hasn't arrived. |
| `Store.lifeAsk(groupId, note, words)` | Ask to join (the person using the app). `note`: up to 300 characters. `words`: `{ title, body }` for the note to the Office, **already translated** – e.g. `T('Asking to join a group')` and `T('{name} asked to join {group}', …)`. Resolves with the request's id; **rejects with a kind English sentence** for someone under 18, a group not in the list, or a request already waiting – show it with `T()` (add those three sentences to the words). An answered request is replaced. |
| `Store.lifeAskWithdraw(groupId)` | Withdraw one's own request. |
| `Store.lifeAsks()` | Every request this phone holds (the rules decide which: one's own; a leader's groups'; all of them for Administrators, Pastors and the church secretary), each `{ id, groupId, personId, name, note, status: 'asked' \| 'added' \| 'notnow', reply, by, createdAt, updatedAt, canAnswer }`. `name` is **the church's own name** for the person (their record, or every adult's name on a leader's phone; 0.157.2), the name their app sent only when this phone holds neither – show it as it is. `canAnswer` comes from `Access.answersAsks`. |
| `Store.lifeAnswer(id, 'added' \| 'notnow', reply)` | Answer. `added` puts the person in the group under the church's name for them and marks the request **in one write**; `notnow` sends `reply` (a kind sentence, up to 300 characters) back. **Rejects with a kind English sentence**, writing nothing – show it with `T()` and add each to the words: "Only the group’s leaders, an Administrator or a Pastor can answer this.", "This request is no longer there.", "Choose Add to the group or Not now.", and from 0.157.2 "Please ask the church office to add this person." (a leader's phone doesn't find them among the adults' names, or the phone knows they are under 18) and "The church’s list of names hasn’t arrived yet. Please try again in a moment." (a leader's phone, names not here yet). |
| `Store.syncLifeList()` | Not for screens: Administrators' and Pastors' apps call it themselves when a Midweek Group changes and once a session. |

The group's own switch is `listed: true` on the Midweek Group (`careGroups`, type `life`): save it as the "when and where" window saves
the rest (`S.put('lifeGroups', x, …)`). Its leaders, Administrators and Pastors may change it; leave it off until switched on.

## What `Access` gives the screens

- `Access.answersAsks({ kind, ids }, group)` – may they answer requests to join this group? (the group's leaders, Administrators, Pastors)
- `Access.seesAsks({ kind, ids }, settings, groups)` – do they see requests at all (To do on Home, a badge)? (Administrators, Pastors,
  the church secretary, and anyone who leads a Midweek Group)
- `Access.mayAskToJoin(person, today)` – offer Ask to join? (not under 18; `today` = `new Date().toISOString().slice(0, 10)`)

`kind` is `Access.kindOf(role, attendee)`; `ids` are the person ids on the sign-in (a sign-in may be shared).

## `Msg`

`Msg.officeNotice('lifeAsk', from, title, body)` – `Store.lifeAsk` sends it; a screen never does. In Messages, show a message with
`about === 'lifeAsk'` the way `partnerApp` is shown (`js/mod-messages.js`), with its own title.

## What the design asks the screens to show (section 7)

- **Midweek Groups → Find a group** (under "Open to everyone"): a card per listed group – name, "Tuesday · 19:00 · Every week", where
  ("At a home in Hilton" for `{ home: true, town }`; "At a home" when the town is empty; the place and address otherwise), "Led by …",
  a tag "You're in this group" on their own groups (from their own Midweek Groups), and one button: **Ask to join** with room for a short
  note. After asking: "Asked on {date}" with **Withdraw**. Nothing listed: "No groups are looking for new people just now. Please ask
  the church office."
- **Under-18s:** no Ask to join (`Access.mayAskToJoin`); a line to ask a parent or the office instead.
- **The group's "when and where" window:** a switch **Show in Find a group**, off until switched on.
- **Requests:** a line under To do on Home and a badge for whoever `Access.seesAsks`; **Add to the group** / **Not now** (with a kind
  sentence) only where `canAnswer`. The church secretary sees them but has no buttons.
- **The answer** on the asker's Me page.
- Someone in no Midweek Group: a small card on Me and on Groups → My groups, **Find a Midweek Group**.
- The church's own word for the groups throughout.

## What the screens must not do

- Never work out who may answer or see requests – ask `Access` (or `canAnswer`).
- Never write `settings/lifeList`, `lifeAsks` or the Office note directly, or build a list from `careGroups` for members (they can't read
  other groups); use `Store`.
- Never show a home's street, a member's name or the host's name in Find a group (the list does not hold them).
- Never send the Office note from a screen – `Store.lifeAsk` sends it once.
- Words: every new line in the five languages and Sesotho (`js/i18n/life.js`, `js/lang/st.js`), a help answer
  (`docs/help/midweek-groups.md`: it says Find a group is "planned but not built yet" – change it), What's new, the setup tool and the
  brochures as `CLAUDE.md` says.

## Since 0.157.2 (step 3d, find-group-fixes)

- Deleting a Midweek Group deletes its requests, and a deletion request deletes the person's: a screen does nothing for either.
- In the demo, `Store.lifeList()` is worked out from the groups, so Find a group has a list before anyone saves a group.

## Not done here (for you or later)

- The list's delay: a leader's switch reaches the list the next time an Administrator or a Pastor has the app open (decided; say so in
  the switch's "i").
- The map (step 4 of the groups plan) is not part of this.
