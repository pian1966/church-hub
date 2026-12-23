- ✅ **The Library checks note is checked in fewer steps** (23 Dec 2026, branch and thread `library-checks-note-steps`, Opus 5.6, effort high): one change in
  `firestore.rules`, inside `match /libraryChecks/{id}`: each list is filled up to ten with empty lines, so that no line needs its own "is it there?"
  first. The note may hold exactly what it could, and nobody's rights change.
