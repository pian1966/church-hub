# The Leave Manager check – setting it up

While the church keeps leave in both Leave Manager (the old Google Sheet) and Church & Trellis, a robot compares the two once a day
(06:41) and tells the Rector and the Administrators when a booking is in one and not the other: an email and a note in **Messages**
with how many, and **Leave → Leave Manager check** to see which. It only reads – it never changes the Sheet or anyone's leave.
How it decides is in `js/leave-check.js`; who sees what is in `docs/POPIA.md` ("The Leave Manager check").

## What you need to do (once)
1. **A Google Cloud service account made for this robot alone** (its Google identity) – a new one, **not the slides robot's**
   (`docs/SLIDES-AUTOPUBLISH.md`), and shared with **nothing but the Leave Manager Sheet**. Google can't limit a key to some columns,
   so whatever the account is shared with, the key could read whole. It may sit in the same Google Cloud project as the slides robot.
   Google Cloud console → **IAM & Admin** → **Service accounts** → **Create service account** (a name such as *leave-check-robot*, no
   roles) → open it → **Keys** → **Add key** → **Create new key** → **JSON**. Keep the downloaded file safe and don't share it.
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
   step 7), an **Administrator opens Church & Trellis once**. Their app quietly writes the two records the robot needs: each staff
   member's email with the Administrators' and the Rector's email, and the list of open bookings. Check that the Administrators and the
   Rector have an email address in People.
6. **Try it**: church-hub → **Actions** → **Leave Manager check** → **Run workflow**. The log says how many bookings don't match – counts
   only, never names or dates.

## How fresh Church & Trellis's side is
The robot can't read leave requests in Church & Trellis (they can hold reasons, some about health). Instead the apps of the people who
see everyone's leave – **Administrators and the Rector** – keep a list of the open bookings for it (ids, kind of leave, dates, status;
never a reason, a note or a name). They bring it up to date whenever they have Church & Trellis open on their screen: when it opens, when they come back to a tab they left, when leave is saved
on that phone and when leave changes from elsewhere – and once on each day that they open it. So Church & Trellis's side is **as fresh as
the last time an Administrator or the Rector had the app open**. The robot allows for that:
- a booking made in Leave Manager on the list's day or later isn't judged that day (Church & Trellis may have it since) – it is
  counted in the log only;
- if the list is **more than 3 days old**, the robot waits: it doesn't compare, nothing is written, and the log says so. It emails the
  Administrators and the Rector that it is waiting – on the first day, then weekly – saying only for how many days. Opening
  Church & Trellis as an Administrator or the Rector puts it right: the check starts again by itself the next morning.
- the list is only ever made from what the database has confirmed, never from the copy kept on a phone that was offline for a while.
- **Leave → Leave Manager check** says on what day Church & Trellis's bookings were taken.

## If the check stops
If the robot hasn't run for 3 days, Administrators get a **To do** line on Home: *The Leave Manager check hasn't run since …*. Look at
church-hub → **Actions** → **Leave Manager check**: the last run's log says what went wrong (a secret missing, the Sheet not shared, or
Church & Trellis's list too old).

The likeliest reason is that no Administrator or the Rector has opened Church & Trellis for more than 3 days. Then the robot is only
waiting: it emails the Administrators and the Rector (the first day, then weekly), and once one of them opens Church & Trellis it starts
again by itself the next morning. Nothing needs to be done on GitHub.

## If staff are listed as "couldn't be matched"
The robot matches a Leave Manager staff number to a person by email: the Staff tab's **Email** against the email on their record in
People. Make the two the same and the next day's check includes them.

## What it doesn't do (yet)
It doesn't flag different dates, a different status or different balances for a booking that is in both. It doesn't look at leave that
has finished, or at cancelled or declined requests, or at a waiting request until it is more than 3 days old.

## Switching it off
At switch-over, with Leave Manager: `docs/ELVANTO-ROBOT.md` step 6.
