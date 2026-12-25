- ✅ **Offline, two tabs open at once** (25 Dec 2026, branch and thread `offline-two-tabs`, Opus 5.6, effort high; step O1): the changes that wait on a device with no signal are now one list for
  every open tab. Before, each tab kept a list of its own and wrote it over the other's, so a change made in one tab could be lost when that tab was closed; and with the signal back every
  open tab sent every change. Now each tab reads the list on the device before it changes it and hears what the other tabs did, and only one tab sends each change. A tab that was closed while sending
  holds a change back for about a minute at most. What may wait, the words and the shared computer tick are as before. No rules or access change, no new reads.

Roadmap:
- done: (6) two tabs each keep their own copy of the waiting list and the last to save wins – only this sentence, the last one under "Before a second church can be saved on a device"; the rest of that line stays
- add under Found 8 Dec 2026 while building who may set service dates: ⬜ **The version "before" of a waiting change is sometimes missing** (`known()` in `js/store.js`; seen 25 Dec 2026, older than step O1): a petty cash spend or an event sign-up that was saved earlier, then changed offline after the page was opened again, waits as if it were new. A spend then "couldn't be sent"; a sign-up could overwrite someone else's change without asking. `known()` should also look in the lists `pettyEntries:mine`, `pettyEntries:all`, `eventSignups:…` and `leaveRequests:all`
