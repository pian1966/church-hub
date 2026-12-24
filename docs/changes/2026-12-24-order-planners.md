- ✅ **Service planners, and "I've practised it"** (24 Dec 2026, branch and thread `order-planners`, Opus 5.6, effort high; step 20.3): an Administrator
  chooses service planners (Service plan → Set up), such as worship leaders. They put a plan together just as the church office does and never
  send it, and can't change a date, a time or a cancellation: the database refuses it too. Someone who said yes to reading ticks **I've practised it**
  beside their own reading, and the planners see ✓; a changed passage, or someone else taking the place, has no tick. Also, from the
  Architect's read of 20.2: someone serving can't print a draft, emptying a sent plan asks first, the church's own Bible link must be https, and
  the button says **Use as our usual plan**. Database rules: two additions, 45,365 tokens to 45,421 (true size before: 237,377 bytes). Not yet in a
  department whose leaders make its roster: that needs one word in `firestore.rules` (`okLeaderTurn`) and one in `js/store.js` (`whoSet`).

Roadmap:
- done: ⬜ A "**I've practised it**" tick, seen by the service leader
- add under Phase 3 – Rosters: ⬜ Service plan: "I've practised it" also in departments whose leaders make the roster (the word `practised` in `okLeaderTurn`, its copy in `tests/fake-firebase.js` and `whoSet`)
- add under Service and worship planning: ⬜ A gentle reminder two days before if the reading isn't ticked (20.4)
