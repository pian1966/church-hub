# Email to a group – the robot that sends it

An Administrator or a Pastor writes an email to a group in Church & Trellis, or a Roster coordinator writes one to people who serve. A
small robot on GitHub then sends it from the church's Gmail, **one email to each person**, never a shared list. This page is for the
person who looks after that robot.

**It is on.** Administrators and Pastors write under **People → ☰ → Email a group**, Roster coordinators under **People → Email volunteers**. The yearly
renewal letter (**People → ☰ → Membership renewal**) and the weekly notices go the same way. When nothing waits, the robot runs, finds nothing and says so.

## Setting it up
**If event reminders or roster reminders already go out by email, there is nothing to set up.** This robot uses the same four secrets.

If not, follow **Steps 1 to 3 of `docs/EVENT-EMAILS.md`** (the robot's sign-in, an app password for the church's Gmail, the secrets on GitHub).

Then try it once:
1. Open **https://github.com/pian1966/church-hub/actions** → **Group email** (left) → **Run workflow** → **Run workflow**.
2. After a minute, a **green tick** means the robot could sign in to Church & Trellis. Click the run to see its line, for example
   `Group email: nothing waiting, 1 read.`

**One thing to check in Church & Trellis:** **Settings → Templates → Church email address** must hold the church office's address. Answers
to every group email go there, and so does the copy of each email a Roster coordinator sends. **Without it, a Roster coordinator's email
waits** until the address is filled in; emails of Administrators and Pastors go as usual.

## How it sends
- **When:** GitHub starts the robot a few times a day, usually within a few hours. **Run workflow** starts it at once.
- **At most 300 a day.** Gmail allows a church's account about 500 emails a day, and reminders need some of those. A bigger email goes over several
  days: 650 people take three.
- **About one email a second,** and no new batch after 20 minutes. What is left goes with the next run.
- **What the log says.** Anyone can read it, so it shows counts only: `Group email: 1 send, 300 sent, 2 failed, 47 waiting, 24 reads.`

## How people stop the emails
Every email ends with a link. It opens a small page with one button, **Stop these emails**. One tap stops them at once, without signing in.
**Nobody has to watch the inbox for this.**

If someone answers an email with "please stop" all the same, open that person in Church & Trellis and untick **Email**, the same day you read it.

## A copy of every email from a Roster coordinator
Before the first email of a Roster coordinator's goes out, the church office's address gets a copy: who sent it, to how many people, to which
group, the text and the attachment. (If a run breaks off at that very moment, the copy may come twice.)

If one looks wrong:
1. In Church & Trellis open **Email a group → Sent**, find it and tap **Stop sending**. What has not gone yet never goes.
2. Talk to the person. If needed, take away their Roster coordinator access on their page in People.

## When an email doesn't arrive
- **Gmail refused it at once** (a mistyped address, for example): the person's name is on the email's card under **Sent**.
- **It came back later:** a message about it lands in the church's Gmail. Open the person in Church & Trellis and tap **Email came back**. They get no more
  emails until their address is corrected.
- **"May not have received it":** the robot was interrupted while it was sending to up to 25 people. It never sends to them again by itself,
  so that nobody gets an email twice. You can send it to those people again from the card.
- **The whole email was stopped before it began:** its attachment did not arrive complete, or is over 3 MB. Write it again and attach the file again.

## The first time: send one to yourself
Do this once, before the first real email.
1. Send an email to one person: yourself, at a **Gmail** address of your own.
2. Look at it in Gmail. Is there an **Unsubscribe** button beside the sender's name? Gmail decides that by itself. If there is one, tap it and note where it leads:
   it should open the church's own page with **Stop these emails**.
3. Tap the link at the end of the email, then the button. Your record in Church & Trellis should now say that you don't get emails; tick **Email** again
   to undo it.
4. Tell Claude whether Gmail showed its own button, and where it led.

## When a run has a red cross
GitHub emails you. The run's last lines say why:
- **Gmail refused the robot's sign-in:** make a new app password (Step 2 of `docs/EVENT-EMAILS.md`) and put it in the secret `GMAIL_APP_PASSWORD`. Nothing
  was sent and nothing is lost.
- **Gmail takes no more email from this account for now:** the account reached Gmail's own limit. The robot stops for that day and carries on the next. People in
  the batch it was busy with are on the email's card as not sent.
- **Gmail turned away 5 emails in a row:** often Gmail does not want the attachment or the text; sometimes it is a fault at Gmail that passes. Those five
  people are on the email's card as not sent; everyone else still waits, and the next run goes on with them. Look at the email under **Sent**. If something in
  it is wrong, tap **Stop sending** before the next run and write it again.
- **An email was set aside:** Gmail had turned away five emails in a row, and at the next run it turned away the next five as well, for good each time. (When
  Gmail only says "try again later", the email is not set aside: it waits for the next run.) The robot stopped that email, and emails written later go on as
  usual. There is one red cross for it, not one at every run. Look at the email under **Sent**: often it is the attachment, or a link in the text. Write it
  again without what Gmail does not want.
- **Gmail refused the church office's copy:** that Roster coordinator's email waits. Check **Settings → Templates → Church email address**. If the address is
  right, Gmail may not take the attachment. Every run has a red cross until it is put right or the email is stopped.
- **Trouble with the database:** usually the day's free allowance is used up. The next run carries on.
- **The day's count can't be kept,** or **something in a send isn't in order:** show Claude the line.

## Good to know
- **A church with a website address of its own** adds a repository variable (Settings → Secrets and variables → Actions → **Variables**) `SITE_URL` with that
  address, for example `https://app.example.org/`. Otherwise the link that stops the emails opens on the shared address.
- **Another time zone:** a church outside South Africa changes `TZ` in `.github/workflows/group-email.yml`.
- **Privacy (POPIA):** the robot sees the addresses only of emails that are waiting, never the list of people, who agreed to what, or who may be emailed.
  Each batch of addresses is deleted as soon as it has been sent.
- **To stop all of it at once:** delete the secret `GMAIL_APP_PASSWORD`. That also stops the reminders by email.
