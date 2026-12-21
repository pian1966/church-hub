# The Leave Manager check – setting it up

While the church keeps leave in both Leave Manager (the old Google Sheet) and Church & Trellis, a robot compares the two once a day
(06:41) and tells the Rector and the Administrators when a booking is in one and not the other: an email and a note in **Messages**
with how many, and **Leave → Leave Manager check** to see which. It only reads – it never changes the Sheet or anyone's leave.
How it decides is in `js/leave-check.js`; who sees what is in `docs/POPIA.md` ("The Leave Manager check").

## What you need to do (once)
1. **A Google Cloud service account** (the robot's Google identity). It can be in the same Google Cloud project as the slides robot
   (`docs/SLIDES-AUTOPUBLISH.md`) or a new one. Download its key as a .json file.
2. **Switch on the Google Sheets API** in that Google Cloud project: Google Cloud console → **APIs & Services** → **Library** → search
   *Google Sheets API* → **Enable**. (The slides robot uses the Drive API, so this one may not be on yet.)
3. **Share the Leave Manager Sheet with the robot as a Viewer** – never Editor. Open the .json key, copy the address after
   `"client_email"` (it ends in `.iam.gserviceaccount.com`), and in the Sheet click **Share**, paste it, choose **Viewer**, untick
   *Notify people*, **Share**.
4. **Two secrets on GitHub** (church-hub → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**):
   - `LEAVE_SHEET_ROBOT_KEY` – the whole .json key, pasted as it is;
   - `LEAVE_SHEET_ID` – the long part of the Sheet's link between `/d/` and `/edit`.
   The robot reuses `ROBOT_EMAIL`, `ROBOT_PASSWORD`, `GMAIL_USER` and `GMAIL_APP_PASSWORD`, which the other robots already have.
5. **Once the pull request is merged and the rules are published** (`docs/RULES-AUTOPUBLISH.md`, or by hand: `docs/FIREBASE-SETUP.md`
   step 7), an **Administrator opens Church & Trellis once**. Their app quietly writes the list the robot needs (each staff member's
   email, and the Administrators' and the Rector's email). Check that the Administrators and the Rector have an email address in People.
6. **Try it**: church-hub → **Actions** → **Leave Manager check** → **Run workflow**. The log says how many bookings don't match – counts
   only, never names or dates.

## If staff are listed as "couldn't be matched"
The robot matches a Leave Manager staff number to a person by email: the Staff tab's **Email** against the email on their record in
People. Make the two the same and the next day's check includes them.

## What it doesn't do (yet)
It doesn't flag different dates, a different status or different balances for a booking that is in both. It doesn't look at leave that
has finished, or at cancelled or declined requests, or at a waiting request until it is more than 3 days old.

## Switching it off
At switch-over, with Leave Manager: `docs/ELVANTO-ROBOT.md` step 6.
