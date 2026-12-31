# Roster reminders by email and SMS – setting it up

Church & Trellis reminds people who are on the roster, counting back from the day of each service – so Good Friday, Christmas Day
and a midweek service work just like a Sunday:

| When | Who | How |
|---|---|---|
| **7 days before**, 10:00 – a nudge | people who haven't answered yet (only if they were asked before then) | Messages, email or SMS |
| **4 days before**, 10:00 (a Wednesday for a Sunday) | everyone serving | Messages, email or SMS |
| **2 days before**, 10:00 (a Friday for a Sunday) | people who haven't said yes | Messages, email or SMS |
| **The day before**, 16:00 – "Tomorrow, Sun 14 Dec, you are serving at 10:00 as Reader." | everyone serving | Messages only |

Each of the four can be switched off on its own, and the days and times changed (**Settings → Reminders**).
Someone serving twice on one day (8:00 and 10:00) gets one message listing both. If someone serving switches email or SMS
reminders off on their Me page, the roster team gets a note in Messages so they can phone them.

- **In Messages – always, nothing to set up.** Each person's own Church & Trellis puts the reminder in their Messages.
- **By email** – from the church's Gmail, in each person's own language. While someone still has to answer, the email has **Answer now** and a link that opens
  **Me → Serving**, where their request is on top; someone who has said yes to everything in it gets **See my schedule** instead. They answer inside
  Church & Trellis, signed in: no answer is taken from the link, and it holds nothing about them, so an email passed on gives nothing away.
- **By SMS** – only for someone who has **no email address** on People and has **agreed to SMS**, through the church's BulkSMS account,
  and never more than the monthly limit in Settings (100 until you change it).

- **On the phone** – for someone who switched notifications on, once the church has set them up (`docs/PUSH-SETUP.md`): the phone says that a reminder about serving is
  waiting, at the reminder's time. The email or SMS follows three hours later (the church can choose 1 to 12), and only if they still haven't answered. The day-before
  reminder comes to the phone too, never by email or SMS.

A small robot on GitHub sends the emails and SMS every hour. GitHub's own timer starts an "every hour" job only a few times a day: the small free timer of
`docs/PUSH-SETUP.md`, Part 3, starts it on time (worth doing even without phone notifications). It also moves on "Ask the next free person"
when somebody doesn't answer in time. This page sets it up. It takes about 30 minutes, once.

Until it is set up, nothing breaks: the reminders in Messages still go, and the robot's log just says what is waiting.
Nothing goes by email or SMS until the roster team switches reminders on (**Settings → Reminders**; an Administrator switches SMS on there and sets the monthly limit).

## What you need
- The **robot's Church & Trellis sign-in**. If the Elvanto robot (`docs/ELVANTO-ROBOT.md`) or event emails (`docs/EVENT-EMAILS.md`)
  are set up, you have it already. If not, follow Step 1 of `docs/EVENT-EMAILS.md` first.
- The church's **Gmail** account, with **2-Step Verification** switched on.
- The church's **BulkSMS.com** account (only if you want SMS).

## Step 1 – Make an app password for the church's Gmail (skip if event emails already work)
If you already set up event emails, the robot uses the same Gmail details: go to Step 2.

An app password lets the robot send email without knowing the real Gmail password, and you can take it away at any time.
1. Sign in to the church's Gmail. Switch on **2-Step Verification** first, if it isn't on yet:
   **https://myaccount.google.com/signinoptions/two-step-verification**. Google won't make app passwords until it is on.
2. Open **https://myaccount.google.com/apppasswords**.
3. **App name:** type `Church and Trellis reminders` → **Create**.
4. Google shows a code of 16 letters in four groups. **Copy it** – you only see it once. (Spaces don't matter.)

**If Google says app passwords aren't available** even with 2-Step Verification on, the account is probably in Google's
**Advanced Protection**, signs in with security keys only, or is a work account whose administrator has switched them off.
What you can do instead:
- make a new, ordinary Gmail account just for church messages (for example `yourchurch.reminders@gmail.com`), switch on
  2-Step Verification there, and make the app password in that account; or
- ask whoever runs the church's Google account to allow app passwords; or
- leave email out for now. Messages in the app still go, and SMS still goes to people with no email address.

## Step 2 – Make a BulkSMS API token (skip if you don't want SMS)
The robot uses an **API token**, never your BulkSMS password. You can delete the token at any time to stop SMS.
1. Sign in at **https://www.bulksms.com/login.htm**.
2. Go to **Settings → Developers** and click **Create Token**. (On some screens it is **Settings → Advanced → API Tokens → Create Token**.)
3. **Name:** `Church and Trellis reminders` → **Create**.
4. BulkSMS shows a **Token ID** and a **Token Secret**. **Copy both** – the secret is shown only once.
5. Check the church's **sender name** in BulkSMS (the name people see instead of a number), if you have one.

## Step 3 – Give the robot the details (GitHub)
1. Open **https://github.com/pian1966/church-hub/settings/secrets/actions** (signed in to GitHub).
2. For each line below, click **New repository secret**, type the **Name**, paste the **Secret**, and click **Add secret**:

| Name | Secret |
|---|---|
| `GMAIL_USER` | the church's Gmail address (already there if event emails work) |
| `GMAIL_APP_PASSWORD` | the 16-letter code from Step 1 (already there if event emails work) |
| `BULKSMS_TOKEN_ID` | the Token ID from Step 2 |
| `BULKSMS_TOKEN_SECRET` | the Token Secret from Step 2 |
| `SMS_SENDER` | *(only if you have one)* the church's sender name on BulkSMS, up to 11 letters |

`ROBOT_EMAIL` and `ROBOT_PASSWORD` should already be there from the robot's sign-in.

## Step 4 – Check the security rules are up to date
The robot needs the latest rules. If GitHub publishes the rules for you (`docs/RULES-AUTOPUBLISH.md`), this
has happened already. Otherwise copy the rules again as in `docs/FIREBASE-SETUP.md` step 7:
- the rules file: **https://raw.githubusercontent.com/pian1966/church-hub/main/firestore.rules**
- paste them here and click **Publish**: **https://console.firebase.google.com/project/church-hub-7ec02/firestore/databases/-default-/security/rules**

## Step 5 – Make one index (the robot's second way of finding the schedule)
The robot asks for the published scheduled positions of the coming services only. If the database ever refuses that question, the robot asks for
everything published from this month on instead, and that needs an **index**: without it, it would have to read every scheduled position ever
published, which would slowly use up the free plan's 50,000 reads a day. It still works then, and its log says "the index for published turns
isn't made yet". Make the index once, so the second way is ready. If you made it before, leave it as it is.
1. Open **https://console.firebase.google.com/project/church-hub-7ec02/firestore/databases/-default-/indexes**.
2. On the **Composite** tab, click **Create index** (or **Add index**).
3. **Collection ID:** `assignments`.
4. **Fields:** first `state` – **Ascending**; then click **Add field**: `periodId` – **Ascending**.
5. **Query scope:** **Collection** → **Create**. It takes a few minutes to build. When it shows **Enabled**, it's ready.

### The index the app uses
There is a second index on `assignments`: the app itself uses that one, so that phones fetch only what changed. Keep both. To make it:
1. In Firebase, open **Firestore** → **Indexes** → **Composite** → **Create index**.
2. **Collection ID:** `assignments`.
3. **Fields:** first `state` – **Ascending**; then **Add field**: `_at` (with the line in front) – **Ascending**.
4. **Query scope:** **Collection** → **Create**. It's ready when it shows **Enabled**.

Then open **Rosters → Set up → How phones load the roster** and tap **Check the roster pages**.

## Step 6 – Try it
1. Open **https://github.com/pian1966/church-hub/actions** → **Roster reminders** (left) → **Run workflow** → **Run workflow**.
2. After a minute a **green tick** means it worked. Click the run, then **remind**, then the step **Move on unanswered asks and send the
   reminders that are due**. You'll see lines like:
   `Roster reminders (reminders are off): 0 by email, 0 by SMS, 0 failed; ...` and `Chains: 0 moved on, ...`.
   "Reminders are off" is right until the roster team switches them on. The log never shows names, numbers or addresses (this page is public).
3. A run you start by hand also **tests the Gmail password and the BulkSMS token**, even while reminders are off. Nothing is sent.
   - All is well when it says **Gmail sign-in: it works.** and **BulkSMS token: it works.**
   - **Gmail refused the robot's sign-in** (the run shows a **red cross**): the app password is wrong or was removed. Make a new one
     (Step 1), and in Step 3 click the pencil beside `GMAIL_APP_PASSWORD` and paste it. Check that `GMAIL_USER` is the same Gmail
     account the app password was made in. Then run it again.
   - **BulkSMS refused the API token** (a **red cross** too): the token is wrong or was deleted. Make a new one (Step 2) and paste
     both parts again in Step 3 (`BULKSMS_TOKEN_ID` and `BULKSMS_TOKEN_SECRET`). Then run it again.
   - **Gmail didn't answer**: wait a few minutes and run it again.
   - **BulkSMS didn't answer**: BulkSMS was busy. Wait a few minutes and run it again.
   - Once reminders are on, a wrong password or token works the same way: nothing goes that way, nothing is lost (those reminders
     wait and go once it is put right), and the run shows a red cross so GitHub emails you.
4. If it says email or SMS **isn't set up**, check the secret names in Step 3 – they must be spelt exactly as above.
5. If it says the **index isn't made yet**, check Step 5 (or wait a few minutes for it to finish building). If it says the robot **can't
   read its own note yet**, the latest rules aren't published: do Step 4. The reminders still go as they should; the robot only reads more.
6. Once reminders are switched on, the next reminders that are due show as counts in the same place, and on Administrators' **Church health**.

## Step 7 – Prepare the rosters once more (an Administrator)
Scheduled positions made before about 8 December 2026 need their month written on them, or the robot won't find them once the index
(Step 5) is made. Doing this once more puts it right. It only fills in what is missing, nobody is told anything, and it is safe to do again.
1. Open Church & Trellis as an Administrator and go to **Rosters**.
2. Tap the **Set up** tab.
3. Under **Prepare existing rosters**, click **Prepare existing rosters**, then **Run it again**.
4. It says how many scheduled positions it prepared. If it says 0, everything was already up to date.

## Step 8 – Switch reminders on
1. In Church & Trellis go to **Settings → Reminders** and click **Switch reminders on**. (Do it early in a week, not on a Sunday.)
2. Do this signed in as an Administrator or a Roster coordinator, and not on a computer where you ticked **shared or public computer**.
   **Keep Church & Trellis open for a few minutes:** your app makes the robot's copies of people's email addresses straight away.
3. **What happens next:** at the robot's next run (between 07:00 and 20:00), every reminder already due
   for the coming days goes at once. On a Monday, for example, everyone who hasn't answered for the coming Sunday gets
   "you haven't answered yet".
4. **The same day, look at two things:** the robot's log (Step 6 shows where: it counts what went by email and SMS, and what failed),
   and **Church health** on an Administrator's Home page.
5. **SMS is separate.** Switching reminders on sends no SMS. Later, an Administrator switches SMS on in **Settings → Reminders** and sets
   the monthly limit; then people with no email address agree to SMS on their Me page, or through the church office.

## Good to know
- **Each reminder goes once.** The robot notes each reminder on the scheduled position **before** sending it, so a second run can't send it again.
  If a run is missed, only the latest reminder goes, and never an earlier one after it (nobody gets the 4-days-before one on the day before).
- **Every service on its own:** a roster made for a whole quarter doesn't send everyone a nudge on the day it is published – each
  service's nudge comes a week before that service.
- **How often it reads the roster:** the robot runs every hour, but reads the roster only when a reminder can have become due: after each
  reminder time (10:00), when quiet hours end (07:00), when a month is published, when the settings change, when you start a run by hand,
  and at least once a day. In between, a run costs about 5 database reads. If a run didn't finish or Gmail didn't answer, the next run
  reads the roster again.
- **What that costs – someone added late.** Someone put on a roster that is **already published**, after that day's reminder time, gets a
  reminder that is already due at the **next reminder time or within 24 hours**, not within the hour. The same goes for someone whose email
  address, choices or days away change after that day's reminder time. Their reminder in Messages doesn't wait for the robot.
  When a service starts before the robot's next reading, the robot looks at that service every hour until it starts, so a late change
  still gets its reminder. In a church of 500 that costs about 260 reads a day. The one gap: a **new service** added to the calendar for
  the same day, or for early the next morning, is found only at the next reading.
- **With phone notifications** the robot looks a little more often, but only at what it needs: at 16:00 at tomorrow's services (the day-before reminder), and when the
  three hours are over at the scheduled positions of those services that nobody has answered. In a made-up church of 500 that is about 20 reads a day more.
  Two small limits: an email that waits for an answer goes at the first run after the wait, so up to an hour later; and someone whose days away ended yesterday
  evening gets no day-before notification for a service today (it is in Messages).
- **Quiet hours:** nothing is sent between 20:00 and 07:00; what falls inside waits until 07:00.
- **Who gets what:** nobody is reminded about a request they declined, a cancelled service, or a day they are away. A reminder never
  gives a reason for declining, and never says anything about anyone else.
- **One email or SMS per person each hour**, however many scheduled positions it covers. The day-before message is never sent by email
  or SMS (it is in Messages only), so SMS costs stay the same.
- **Cost:** at the monthly SMS limit the robot stops SMS for the month (email and Messages carry on). Each reminder SMS is one
  message of 160 plain letters.
- **Gmail's limit** is about 500 emails a day – plenty for a church.
- **Privacy (POPIA):** the robot never sees the list of people. It opens one person's email address or number at a time, only for a
  scheduled position of theirs that is coming up, and only while it still matches People and their choices (`docs/POPIA.md`, "Roster reminders").
  To stop email, delete the `GMAIL_APP_PASSWORD` secret (or remove the app password in Google); to stop SMS, delete the BulkSMS token.
- **Another time zone:** the robot works on South African time. A church elsewhere changes `TZ` in
  `.github/workflows/roster-reminders.yml`; a church outside South Africa also adds a repository variable
  (Settings → Secrets and variables → Actions → **Variables**) `SMS_COUNTRY_CODE` (for example `44`) so numbers like `07…` are read correctly.

---

# Pastoral care reminders by email

Church & Trellis also emails pastoral care reminders, through the **same robot** (a second step of the same hourly job, the same sign-in
and the same Gmail). **There is nothing new to set up:** no secret, no index. If Steps 1, 3 and 4 above are done, only the switch is left.
Reminders in **Messages** need none of this: each person's own app writes them (`docs/PASTORAL-VISITS-PLAN.md`, section 9).

## What each person receives, and when
Every email uses **initials only** (for example "A visit is overdue: SP"), never a name, an address, a hospital or ward, a care level or why
someone is cared for. One email per person, about their own reminders only, in their own language, from the church's name. **Never to a
group, and never to the prayer team** (a person tells them, from the care list).

| When | Who | What the email says |
|---|---|---|
| **At once, any hour** (quiet hours don't hold these back) | every pastor | "A concern is waiting for you in Church & Trellis." |
| **At once, any hour** – a concern about a minister | the concern contacts who are **not** pastors – never a pastor, even one on that list | the same words |
| **At once, any hour** – someone told the church about a person | the coordinator, the deputy and the Rector | "Someone has asked the church to make contact with a person. Please open Church & Trellis." |
| **Monday** | each visitor | "Your visits this week: AK (Tue)" |
| **Monday** | the coordinator and the Rector | "This week's list is ready." |
| **The day after a visit was due** | the visitor | "A visit is overdue: SP" |
| **3 days after** | the caring group's leaders (or the coordinator), and at care levels 1 and 2 the coordinator and the Rector too | "Still overdue (3 days): SP" |
| **2 days after a planned visit**, if nothing is recorded | the visitor | "A visit record is missing: SP" |
| **A week before** a bereavement contact | the named visitor and the Rector | "A contact is due: SP" |
| **The day before** an operation | the coordinator and the Rector | "Please pray and make contact tomorrow: SP" |
| **The day before** a need someone offered to help with | the helper | "You are helping tomorrow: SP" |
| **The week before** the communion round | ministers and communion assistants | "The communion round is next week" |
| **The 1st and the 4th** of each month | each visitor | "Your monthly return is due" |
| **A month before** their safeguarding check runs out | the visitor | "Your safeguarding check is due for renewal next month" |

The day's reminders go **once a day**, at the robot's first run after **07:00** and outside the church's quiet hours (Settings →
Reminders). One that could not go (the robot was off, Gmail failed) goes a day or two late – except the two that say *tomorrow*, which are never sent late; anything older is dropped, never sent late.
"Is the list of concern contacts still right?" stays in Messages only.

**Phone notifications** (`docs/PUSH-SETUP.md`): once the church has switched them on, someone who gets one of these emails and has a phone switched on for pastoral care is
also nudged, just before the email: "Something is waiting for you.", never more. One for each person in a run. The email always goes too. In quiet hours a concern or a referral is
emailed at once, and the phone waits until they end.

## What the robot reads
Only the church's settings, the reminder timetables (codes, dates, ids and initials – no names or reasons), the list of flags still waiting
(a kind and a time), its own notes of what went, and **one person's email address at a time** – only for a timetable that names that
person, for 10 minutes, and never for someone who has left or died. With phone notifications on, also the devices of that one person, and the
church's quiet hours. It **never** reads the care list, visits, notes, needs, referrals,
returns, People or anyone's messages: the database rules refuse each of them.

## Switch it on
1. Steps 1, 3 and 4 above must be done (the robot's sign-in, the church's Gmail and the latest rules). If roster reminders by email work,
   they are.
2. In Church & Trellis go to **Settings → Reminders** and, under **Pastoral care reminders**, click **Switch reminders on**. An
   Administrator, the pastoral care coordinator or the Rector can do it.
3. **Then a Pastor opens Church & Trellis for a few minutes** (not on a computer where **shared or public computer** was ticked). A
   Pastor's app makes the robot's copies of the email addresses of everyone the reminders name. Everyone else's own app also makes their
   own copy whenever they open Church & Trellis.
4. **Check the same day:** Actions → **Roster reminders** → the latest run → the step **Send the pastoral care reminders that are due**.
   It shows counts only, for example `Pastoral care reminders (reminders are on): 4 emails sent (1 about something waiting), 0 failed; …`.

## How to stop it
- **For everyone:** Settings → Reminders → Pastoral care reminders → **Switch reminders off**. Nothing more is emailed; Messages carry on.
- **For one person:** each email says "If you no longer want these emails, please tell the church office." Someone who also serves on a
  roster can switch **By email** off on their **Me** page (it covers both kinds); otherwise the church office takes them off the pastoral
  care team or removes the email address on People. Someone marked as left, or whose death is recorded, gets nothing from that moment.
- **Gmail:** deleting `GMAIL_APP_PASSWORD` stops all reminder emails, roster and pastoral care alike.

## Good to know
- **Each reminder goes once.** The robot notes it before sending, in a write that fails if another run has changed the note since, so
  nothing can go twice.
- **No SMS** for pastoral care in this build.
