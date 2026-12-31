- ✅ **Report to the keepers works on a shared sign-in** (30 Dec 2026, branch and thread `report-steps`, Opus 5.6, effort high): Firestore stops a request after 1,000
  steps, and the security rules asked "is this a report?" last, after everything the poster and a keeper may do. Reporting a Marketplace listing took 988 steps for a
  Church Partner alone and ran out for four people, or for a couple whose first person is not a Church Partner: "Thank you" appeared, then a refusal, and the keepers
  never heard. The report is asked first now, and what changed is worked out once: a listing takes at most 689 steps and a notice 587, in the dearest shape found. Both
  are watched (`tools/rule-steps.mjs`, RM and RB), and so is a keeper who keeps a reported listing up (RK). Who may do what is as it was: `tests/rules-report.mjs` asks it
  on the real rules and on the copy. `docs/ARCHITECTURE.md` "Order in the rules" now says that Firebase's live service was measured too, and what the 10 look-ups are for.
