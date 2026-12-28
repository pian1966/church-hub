# Slides for each service, made from the Service plan

When a plan is sent to the people serving, a small robot on GitHub puts it into **your church's own Google Slides file**: the welcome, the
songs with their words, the readings, the sermon. Each regular service (8am, 10am, 5pm…) has one file. Its link never changes, so whoever runs the
screen saves it once.

This page is for a church's Administrator. Allow about 30 minutes, once.

## Good to know first
- **The file is made again for each service.** Last Sunday's slides are gone once the next plan is in. To keep a Sunday, open the file and choose
  **File → Make a copy**.
- **A change by hand lasts until the plan next changes.** You may add a picture or correct a word in the file. When something in the plan changes
  that is on the slides (a song, a reading, a title, the time), all its slides are made again. Another key of a song, a note, who leads or how long
  an item takes changes nothing in the file.
- **It is not instant.** The robot is asked to look every 2 hours; GitHub really starts it 3 to 5 times a day. In a hurry? See *Make the slides now* below.
- **From an hour before the service starts until its planned end** (an hour at least) the robot leaves that file alone, so nothing changes under the hands
  of whoever runs the screen. It goes by South African time. **A change to the plan in that last hour must be made in Google Slides by hand.** A change
  shortly before that hour may also come too late, because the robot looks only a few times a day: open the file and check.
  - A service without a time: its file is left alone all of that day. Give the service a time.
  - Two services on one day that use the same file: it is left alone around both of them.
  - A service that is cancelled in the last hour: its file still waits until the service would have been over.
- **Song words need a licence.** Without a CCLI licence number under **Service plan → Set up**, only songs marked **Public domain** get their words;
  the others show their title. With a number, each song has its copyright and CCLI lines.
- Notes, names of who leads and items marked **Not for the congregation** are never on the slides. The robot's own words (a welcome with no title, a
  date) are in English.

You need: the reminder robot's sign-in to Church & Trellis (**step 1 of `docs/EVENT-EMAILS.md`**; if reminders already go out by email, you have it),
and the church's Google account.

## Step 1 – A Google Cloud project with Slides and Drive switched on
1. Open **https://console.cloud.google.com/projectcreate**, signed in with **the church's own Google account**. Accept the terms if asked.
2. Project name: `Service slides`. Click **Create** and wait a few seconds.
3. Open **https://console.cloud.google.com/apis/library/slides.googleapis.com**. Check that the project at the top says **Service slides**, and click **Enable**.
4. Open **https://console.cloud.google.com/apis/library/drive.googleapis.com**, check the project again, and click **Enable**.

## Step 2 – The robot and its key
1. Open **https://console.cloud.google.com/iam-admin/serviceaccounts** (project **Service slides**) and click **+ Create service account**.
2. Name: `Service slides robot`. Click **Create and continue**, give it no roles (**Continue**), then **Done**.
3. Copy the robot's email address from the list. It ends in `iam.gserviceaccount.com`. You need it in step 4.
4. Click the robot → **Keys** → **Add key** → **Create new key** → **JSON** → **Create**. A small `.json` file downloads. Treat it like a
   password: never email it or put it in a chat.

The robot can open only the files that are shared with it.

## Step 3 – Give GitHub the key
1. Open your church's copy of Church & Trellis on GitHub (for Christ Church Howick: **https://github.com/pian1966/church-hub**) →
   **Settings → Secrets and variables → Actions** → **New repository secret**.
2. Name: `SERVICE_SLIDES_KEY`. Secret: open the `.json` file in Notepad or TextEdit, select everything, copy it and paste it here. Click **Add secret**.
3. Delete the `.json` file from your computer, and empty the bin.

This key is not the one called `SLIDES_ROBOT_KEY`: that one is for Church & Trellis's own conference presentation.

## Step 4 – A Slides file for each regular service
For each service:
1. Open **https://slides.new**, signed in with the church's Google account. Give it a name, such as `Slides 10am`.
2. Choose a plain theme (**Slide → Change theme**). The slides use the theme's **Title slide** and **Title and body** layouts, so set the look there:
   **Slide → Edit theme**, then large letters (about 36 to 44) and a dark or plain background on both.
3. Leave the file otherwise empty. **The robot refuses a file that already has slides of its own**, even one slide with something on it (words, a picture,
   speaker notes), so that a wrong link can never empty somebody's presentation. The empty slide Google starts a new file with is fine.
4. **Share** → paste the robot's email address → **Editor** → untick **Notify people** → **Share**.
   **Share it with the robot by its address only, and leave General access on "Restricted".** Never choose "Anyone with the link": the link is kept in
   Church & Trellis, where everyone who signs in could then open the slides, and change them if the link allows it.
5. Share it in the same way, each by their own email address, with the people who run the screen.
6. Copy the file's whole address from the top of the browser.

## Step 5 – Put the links into Church & Trellis
1. Open **Service plan → Set up**. (No **Service plan** in the menu? Switch it on in **Settings → Apps**.)
2. Under **Slides**, paste each file's address beside its service, and tap **Save the links**.
3. On the same page, check the **CCLI licence number**.

## Step 6 – Try it
1. Send a plan for a service in the coming week: **Send to the people serving**.
2. On GitHub, open **Actions → Service slides → Run workflow → Run workflow**.
3. After a minute there is a green tick, and the run's log says something like `3 files linked; 1 made again with 24 slides`.
4. Open the file. **Open the slides** on that service's plan in Church & Trellis opens it too.

## Make the slides now
**Actions → Service slides → Run workflow** starts the robot at once. From an hour before a service until it is over it leaves that service's file alone
here too, also with the box ticked. **Tick the box when you corrected a song's words in Songs:** the robot looks at the plan, not at
each song, so it doesn't notice such a correction by itself. With the box ticked, every file with a plan for the coming week is made again, and changes by hand in it go.

## If something goes wrong
- **Red cross: the robot could not start its work**, so no file was looked at, and GitHub usually emails whoever looks after the repository. It is one of
  these: the key isn't the whole file, Google refuses the key, Church & Trellis refuses the robot's sign-in, or Church & Trellis's database didn't answer.
- **Green tick with a yellow warning:** something is wrong with a link or a file. GitHub sends no email for it. One file with a problem never stops the others.
- **Green tick, no warning:** all is well, or the robot isn't set up yet (or no service has a link any more). Then the log says so in one plain line.

| What the log says | What to do |
| --- | --- |
| `SERVICE_SLIDES_KEY is missing` | Step 3: the name must be exactly that. |
| `the robot has no Church & Trellis sign-in` | Add the secrets `ROBOT_EMAIL` and `ROBOT_PASSWORD` (step 1 of `docs/EVENT-EMAILS.md`). |
| `not the whole .json key file` (red) | Paste all of the file again, from the first `{` to the last `}`. |
| `could not sign in to Google` (red) | Make a new key (step 2) and replace the secret. |
| `could not sign in to Church & Trellis` (red) | Check the secrets `ROBOT_EMAIL` and `ROBOT_PASSWORD`. |
| `HTTP` and a number, or `no answer`, and nothing else (red) | Church & Trellis's database didn't answer. Wait for the next run; if it goes on, check that the robot's account is still allowed in. |
| `no regular service has a link` | Step 5. |
| `not links to a Google Slides file` | Copy the address from the top of the browser while the file is open, not from **Publish to web**. |
| `that the robot can’t open` | Share the file with the robot (step 4), check the link, and check that Google Drive is switched on (step 1). |
| `that the robot may only look at` | In **Share**, change the robot to **Editor**. |
| `already had slides of their own` | Give the robot a new, empty presentation. |
| `whose theme has no title layout…` | Choose one of Google's own themes. |
| `left alone just before or during a service` | Nothing is wrong: make a late change in the file by hand. |
| `could not be made (HTTP 403)` | Google Slides isn't switched on for the robot (step 1, point 3). Another number: wait for the next run. |

**Anyone can read the log**, so it holds counts only: never a title, a name, a date or a link.

To stop: take the links away under **Set up**. The files stay as they are.
