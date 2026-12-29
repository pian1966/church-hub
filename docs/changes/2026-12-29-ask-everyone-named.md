- ✅ **A request to everyone: only someone who was asked can be named as having taken the place** (29 Dec 2026, branch and thread `ask-everyone-named`,
  Opus 5.6, effort medium; Rostering step 19c): where two people share one sign-in, the one who asked everyone in the position could tap Yes on their own
  request: nothing moved, the church office read “… is taking …’s place” with the same name twice, and the date couldn't be asked about again. The database
  now refuses it (`firestore.rules` `answersAsk`), also for a request to swap dates on a phone with an older version, and the card is no longer shown to the
  person who asked (`js/mod-rosters.js` `swapFor`). Everyone who was asked answers as before. Nobody can see anything they could not see before.
  Added in the Architect's read (Fable 5.2, effort high): the person who asked can be on their own list (a scheduled position keeps its list of who could
  step in when it changes hands), so the database also refuses the asker by name (`now.toId != was.fromId`), on a sign-in of their own too.
