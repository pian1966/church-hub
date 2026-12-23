- ✅ **The Library checks note is checked in fewer steps** (23 Dec 2026, branch and thread `library-checks-note-steps`, Opus 5.6, effort high): one change in
  `firestore.rules`, inside `match /libraryChecks/{id}`: each list is filled up to ten with empty lines first, so that no line needs its own "is it
  there?" (`okTen`, `okCheckLines`). Saved by the fourth person on one sign-in with ten lines of each, the note takes 754 of Firestore's 1,000 steps; it
  took 910, over our own line of 900. The note may hold exactly what it could, and nobody's rights change: 23 new checks in `tests/rules-library.mjs`
  passed on the old wording first. Every other measured path is the same. 45,697 tokens to 45,733; true size (Rules lab) 243,511 bytes to 243,615.

Roadmap:
- done: ⬜ **The Library checks note at 910 steps** (under "The rules are at Firebase's ceiling"): made cheaper by `library-checks-note-steps`, 23 Dec
  2026. Saved by the fourth person on one sign-in with ten lines of each: 910 steps to 754 (measured once, not kept in the tool), every other path the
  same. 45,697 tokens to 45,733; true size (Rules lab) 243,511 bytes to 243,615, 3,385 left under 247,000. The closest watched path is still Y (880), then X (850)
