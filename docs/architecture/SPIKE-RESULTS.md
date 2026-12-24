# What the trial showed (task 002)

Not run yet. The owner makes the client id (`docs/HUB-IDENTITY.md`), then runs the trial page (`tools/trial/`, opened at
https://app.churchandtrellis.com/tools/trial/) once on each kind of account and pastes the copied results to Claude, who fills in this page.
No tokens, email addresses, project numbers or client secrets here: the repository is public.

**Stop and escalate** (do not start task 020) if step 1, 3, 4, 5 or 9 did not work.

## Client id

Not made yet. (Ends in `.apps.googleusercontent.com`; not a secret.)

## Results

Outcome: **worked** / **worked with a guided click** / **did not work** / **not tried**. For a question or a check: the answer.

| | Step or question | Account that never used Google Cloud | Account that has | The exact error | What the helper should do |
| --- | --- | --- | --- | --- | --- |
| 1 | Create the project | | | | |
| 2 | Switch Google's services on | | | | |
| 3 | Add Firebase | | | | |
| 4 | Create the database | | | | |
| 5 | Publish the database rules | | | | |
| 6 | Register the website | | | | |
| 7 | Switch on sign-in (Google, email link, Email/Password, Anonymous) | | | | |
| 8 | Lock the key to the website | | | | |
| 9 | First Administrator and the public card | | | | |
| 10 | Finish (the trial reads both back; it does not open the app) | | | | |
| a | Can the public card be read with no key? With the key? | | | | |
| b | Can sign-in be switched on without opening the console? What does `initializeAuth` say without billing? | | | | |
| c | Does Google sign-in accept the shared client id (empty and made-up client secret)? | | | | |
| d | Six sign-in emails in a day: what does the sixth say? Does the church's own mailbox lift the limit? | | | | |
| e | Can AI be switched on without the console, and does it answer? | | | | |
| f | A first-time account: what does step 1 say before Google Cloud's terms are accepted? | | | | |
| g | How long does Run all take? | | | | |
| h | Does a Google Workspace account with default settings manage step 1? | | | | |
| check 1 | Today's real `firestore.rules`: does Google take it, and how big is it compiled? | | | | |
| check 2 | Signing in with a PIN and with a code (Email/Password and Anonymous) | | | | |
| check 3 | Run from the app's own address | | | | |

## How the trial differs from the plan

- Every request is counted by Google against the project the client id belongs to, `church-trellis-setup`, so its services must be on there
  too (`docs/HUB-IDENTITY.md`, step 3). The real helper (task 020) will need the same.
- Question a needs a rule for `public/hub`, which today's rules don't have (task 011). The page puts up a small set of rules for a minute,
  reads the card, and puts the real ones back.
- Question c signs in through the web address Firebase's own `signInWithCredential` uses.
- Question e: Google's documentation says Firebase AI Logic no longer needs a Gemini key (since mid-2026), so the page makes none.
- Question h needs a third run, with a Google Workspace account.

## What it means for the plan

To be written when the results are in (step 19.4).
