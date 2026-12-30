- ✅ **Security rules: four people on one sign-in can do what the rules mean them to do** (30 Dec 2026, branch and thread `signin-four-lookups`, Opus 5.6, effort high):
  Firestore lets one request look up 10 other records, and finding out whether anyone on a sign-in is a Church Partner took two look-ups for each person. With no Church
  Partner among the first three, the next record was one too many and the request was refused: four attendees could not see the names Settings lets attendees see, and
  a fourth person who was the only Church Partner could not sign up for an event for Church Partners, or do anything as an organiser. It takes one look-up a person now.
  An organiser changing their own event sign-up once the ordinary way is closed (the event cancelled or deleted, more guests than it allows) took 904 to 940 of the
  1,000 steps, or ran out of them; it is well under our line of 900 now and watched (`tools/rule-steps.mjs`, OW). Who may do what is as the rules always said:
  `tests/rules-four.mjs` asks it on the real rules and on the copy. What `docs/ARCHITECTURE.md` says about errors in "a || b" is corrected.
