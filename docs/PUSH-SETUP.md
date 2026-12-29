# Phone notifications – setting them up

When a message or a reminder is waiting in Church & Trellis, a phone can say so, even while Church & Trellis is closed. It says one of three fixed
sentences, with the church's name: "A message is waiting for you.", "A reminder about serving is waiting for you." or "Something is waiting for you."
Never a name, a date or what it is about.

Small robots on GitHub send them:

| Robot | What it does | How often |
|---|---|---|
| **Phone notifications** | looks whether a message has just gone to people | every 10 minutes, 07:00 to 20:00 |
| **Roster reminders** (you may have it already) | reminders about serving: first the phone, then the email a few hours later, only if the person still hasn't answered | every hour |
| **Pastoral care reminders** (the second step of the same robot) | for people who help with pastoral care: the phone, always "Something is waiting for you.", and the email straight after it, as always | every hour |

This page is for the person who looks after the robots. It takes about 40 minutes, once. **Until it is done nothing breaks:** messages and emails go as they
always did, and the robots' logs say what is missing.

*Part 3, the timer, also makes the reminder emails come on time.*

## What you need
- The **robot's Church & Trellis sign-in** (`ROBOT_EMAIL` and `ROBOT_PASSWORD` on GitHub). If roster or event reminders by email work, you have it. If not, follow Step 1 of
  `docs/EVENT-EMAILS.md` first.
- The **latest security rules** (`docs/RULES-AUTOPUBLISH.md`: GitHub publishes them for you).
- You, as an **Administrator** of Church & Trellis, signed in to **GitHub**, and signed in to the **church's own Google account**.

## Part 1 – Make the church's key, and give it to GitHub
The key has two halves. The public half stays in Church & Trellis. The private half goes to GitHub, and nowhere else.

1. In Church & Trellis open **Settings → Reminders** and, under **Notifications on phones**, tap **Make the church’s key**. Church & Trellis shows the private half **once**: 43 letters and digits.
   Tap **Copy**. Don't send it to anyone, and don't paste it into a chat or a document.
2. Open **https://github.com/pian1966/church-hub/settings/secrets/actions** → **New repository secret**.
3. **Name:** `PUSH_KEY` – **Secret:** paste what you copied → **Add secret**.
   This one secret serves all the robots; there is nothing more to add for pastoral care.
4. Close the page in Church & Trellis. If you lost the private half before you pasted it, make a new key and paste that one.

**Make a new key only when you must** (for example, someone else has seen the private half). Every phone then has to register again; each does so by itself the next time
its owner opens Church & Trellis, and gets no notifications until then.

## Part 2 – Try it, then switch it on
1. Open **https://github.com/pian1966/church-hub/actions** → **Phone notifications** (left) → **Run workflow**. Leave the box as it is → **Run workflow**.
2. After a minute, click the run, then **nudge**, then the step **Nudge the people a message has just gone to**. All is well when it says **The key PUSH_KEY: it works.**
   - **… belongs to another key than the one in Settings**: a newer key was made after you pasted this one. Make a key once more and paste it (Part 1).
   - **… isn't a key**: something was left out when it was copied. Make a key once more and copy it with the button.
   - **… isn't there**: check the name, `PUSH_KEY`, letter for letter.
3. In Church & Trellis, **Settings → Reminders**, tap **Switch notifications on**.
4. On your own phone open **Me → Serving**, tap **More options**, and under **Notifications on this phone** tap **Switch on**. Your phone asks whether it may: **Allow**.
5. Close Church & Trellis on your phone. Ask someone to send you a message in Church & Trellis, then start **Phone notifications** once more by hand (step 1). Your phone should show
   the sentence within a minute. The log says `1 person nudged`.

## Part 3 – The timer: a small free script in the church's Google account
GitHub has a timer of its own, but it starts an "every hour" job only two to five times a day. This script asks GitHub to start the robots on time. It costs nothing, and it only
starts them: it knows nothing about the church's people. GitHub's own timer stays as a safety net.

**First, a key for the script (GitHub):**
1. Open **https://github.com/settings/personal-access-tokens/new** (signed in to GitHub as the owner of the repository).
2. **Token name:** `Church and Trellis timer`. **Expiration:** choose **Custom** and pick a day just under a year from now. Put that day in your calendar.
3. **Repository access:** **Only select repositories** → choose **church-hub**, and no other.
4. **Permissions** → add **Actions** and set it to **Read and write**. Add nothing else. (GitHub adds *Metadata: read-only* by itself; that is right.)
5. **Generate token**, and **copy** it. GitHub shows it once.

**Then the script (Google):**
1. Signed in to the church's own Google account, open **https://script.google.com** → **New project**. Click its name at the top and call it `Church and Trellis timer`.
2. Open **https://raw.githubusercontent.com/pian1966/church-hub/main/tools/robot-timer.gs**, select everything (**Ctrl+A**) and copy it (**Ctrl+C**). In the Google page, select what is in the
   editor and paste over it. Click the **Save** icon.
3. Click the cog on the left (**Project Settings**). Scroll down to **Script properties** → **Add script property**. **Property:** `GITHUB_TOKEN` – **Value:** paste the key → **Save script
   properties**. The key goes here only, never into the script itself.
4. Click **Editor** (**< >**) on the left. In the list at the top choose **setUp**, and click **Run**.
5. Google asks for permission: **Review permissions** → choose the church's account. Google says that it hasn't checked this app: that is because it is your own. Click **Advanced** →
   **Go to Church and Trellis timer** → **Allow**. (It asks to connect to another website – GitHub –, to run by itself, and to send you an email when the key is about to end.)
6. Below the script it says **The timer is on.** If it says that GitHub said 401, 403 or 404, it also says what to put right.
7. Ten minutes later, look at **https://github.com/pian1966/church-hub/actions**: a new run of **Phone notifications** every ten minutes in the daytime, and of **Roster reminders** every hour.

**Don't share this script with anyone:** whoever can open it to change it can read the key. With the key somebody could start, stop or switch off the jobs on this repository's **Actions** page
(the robots, and for example publishing the app or the security rules once more, as they already are on GitHub) and delete their logs. They could not change the app, see a password or any other secret, or read
anything about people. If you think somebody else has the key, delete it at **https://github.com/settings/personal-access-tokens** and make a new one ("Once a year" below).

**To stop the timer:** open the script, choose **stop** in the list at the top, **Run**. Or delete the key on GitHub.

### Once a year: a new key for the timer
The script emails the church's Google account two weeks before the key ends, and once a day if GitHub refuses it.
1. Make a new key on GitHub, steps 1 to 5 above.
2. Open the script at **https://script.google.com** → the cog → **Script properties** → **Edit script properties** → put the new key in the place of the old one → **Save script properties**.
3. **Editor** → **setUp** → **Run**.

## Good to know
- **Nobody is told twice.** The robots never run two at a time. A reminder is noted on the scheduled position before it is sent; a message's note is deleted straight after sending. If a run breaks
  off exactly between the two, that one message may be announced a second time – never lost.
- **One notification at a time.** Ten messages waiting still make one notification in a run. Someone who had Church & Trellis open when the message came gets none.
- **Quiet hours** (Settings → Reminders) hold for notifications too: what falls inside waits until they end. A message more than a day old is no longer announced.
  A concern or a referral in pastoral care is still **emailed** at once, at any hour; only the phone waits for the end of quiet hours, and stays silent if it was dealt with by then.
- **A phone that no longer accepts notifications** (sold, reset, Church & Trellis removed) is taken off by the robot, and that reminder goes by email in the same run.
- **The church office is told** when someone with a scheduled position to come switches the ones about serving off, so that you can phone them.
- **What the logs say.** Anyone can read them, so they show counts only, for example `Phone notifications (done): 12 people nudged, 0 not reached, …`.
- **A red cross:** the wrong key, or the database refusing the robot. Not every run turns red (the message robot only the one of 10 o'clock), so you get a few emails a day at most, not seventy-eight.
- **Another time zone:** both robots work on South African time. A church elsewhere also changes `ZONE` at the top of the script.

### What it costs in database reads
The free plan allows 50,000 reads a day. Counted with a made-up church of 500 people, of whom 250 serve and 150 have a phone switched on:

| Robot | How often | Nothing to do | A church of 500 |
|---|---|---|---|
| Phone notifications | every 10 minutes, 78 times a day | 78 | about 200 (20 messages a day to 5 people each) |
| Roster reminders | every hour, 24 times a day | about 125 | about 770 (about 750 without notifications) |
| **Both together** | | **about 200** | **about 1,000 – 2% of the free plan** |

A message to 300 people, 120 of them with a phone, costs about 125 reads. The reminder robot would cost about 2,700 reads a day if it ran every 10 minutes as well (8,500 on a Saturday before an early service), and
hardly anyone would hear anything sooner: that is why the timer starts it once an hour.
Two smaller things come on top: Google may count one more read for each question a robot asks (it looks up the robot's own permission), about 360 a day for both; and the pastoral care reminders, a second step
of the hourly robot, read 1 record each time while they are off and about 3 while they are on.
With notifications on, those reminders read one record more for each person they email (whether they have a phone switched on), and one for the quiet hours in a run that emails a concern or a referral: about 10 to 40 a day in a
church of 500. With notifications off, or without `PUSH_KEY`, none.

## How to stop it
- **For everyone:** tap **Switch notifications off** in **Settings → Reminders**. Reminders go by email at their own time again. Or delete the secret `PUSH_KEY`: the same happens.
- **For one person:** they tap **Switch off** under **Notifications on this phone** (**Me → Serving**, **More options**), or switch it off in their phone's own settings.
