# Church & Trellis and POPIA

How Church & Trellis supports the **Protection of Personal Information Act 4 of 2013 (POPIA)**.
This is a design checklist, not legal advice – the church's Information Officer should review it.

## Why it matters for a church
- A church membership list reveals **religious beliefs**, which is *special personal information* (s26).
  POPIA allows a religious body to process this for its own members and people connected to it (s28), but it must still be protected.
- **Children's** information (check-in, allergies, guardians) may only be processed with a parent's or guardian's consent or another ground in s35.
- **Health** information (allergies, medical notes) is also special personal information.

## Who is responsible
**Each church is the responsible party** for the personal information it keeps in Church & Trellis: it decides what is kept and why,
in its own database in its own Google account. Church & Trellis's provider (named in `LICENSE`) is not sent that information and has
no way into the database unless the church gives it one. The provider holds only the office record of each church that registers,
and is responsible for that ("The Church & Trellis office" below, which also covers a prayer card's photo). The terms a church can
read are `site/terms.html`. *Not legal advice.*

## The eight conditions and how the Hub meets them
| Condition (POPIA) | In Church & Trellis |
| --- | --- |
| **Accountability** (s8) | Settings → Privacy names the **Information Officer** (and deputy). Every change and every view of sensitive data is written to the **audit log**. |
| **Processing limitation** (s9–12) | Only fields the church needs. A **consent register** per person and purpose (church records, email, SMS, directory listing, photos, children's medical notes), with date, method and who recorded it. Children's consent is recorded against a guardian. |
| **Purpose specification** (s13–14) | Each consent names its purpose. **Retention review** lists people inactive for longer than the church's retention period so they can be archived or deleted. |
| **Further processing limitation** (s15) | Contact lists only include people who consented to that channel. |
| **Information quality** (s16) | People can see and update their own details; changes are logged. |
| **Openness** (s17–18) | A **privacy notice** (editable in Settings) is shown when someone is added and in the member app. |
| **Security safeguards** (s19–22) | Sign-in with Google or an email link (no passwords to leak); only email addresses on the church's **access list** get in. Role-based access (Administrator, Pastor, Roster coordinator, Children's ministry, Member) is enforced by the **database security rules** (`firestore.rules`), not just the screens, and tested automatically. **Children's medical notes: Children's ministry only. Pastoral notes: Pastors only** – not even Administrators can read them; they can only delete them when someone asks to be deleted. Every view of these notes, every change and every sign-in is in the **audit log**, which nobody can edit. An Administrator's **View as** (seeing the Hub as another role would) shows only what that role may see, never pastoral or medical notes, saves nothing, and is logged. The church directory holds only name and phone of adults who agreed. A **breach register** records security compromises and whether the Information Regulator and the people affected were notified (s22). Church data is stored in South Africa (Firestore, Johannesburg). |
| **Data subject participation** (s23–25) | A **requests register** for access, correction, deletion and objection, with due dates. One click **exports everything held about a person**; **delete** removes their details and keeps anonymous statistics and what the law requires (list by list: "A request to be deleted: what goes and what stays"). |

## Marital status and people who have died
- **Marital status** (adults) is ordinary personal information, kept for pastoral care. It is stored with birthdays in the
  private details (Administrators, Pastors and the person themselves), not in the directory.
- **After a death**: POPIA protects information about *living* people, but details of someone who died usually also say something
  about their living family, so Church & Trellis keeps the same protection. The person stays on the records (marked Deceased),
  leaves the directory, can't sign in and gets no messages. They appear under Privacy → Retention ("People who have left or
  died") so the church can decide when to delete their details.

## Gender, Church Partner dates, volunteering and what people would like to receive
- **Gender** (Female / Male / not recorded): ordinary personal information, kept with the private details (Administrators, Pastors, the person; Children's ministry for children). Read from Elvanto's Gender column.
- **Date accepted as Church Partner** and **Partnership last updated**: private details, Administrators and Pastors (and the person).
- **Volunteering** is kept as their serving (Rosters positions, with the services they serve at), so rostering uses it; Administrators and roster coordinators change it.
- **Would like to receive** (Weekly Church Notices by email or in Church & Trellis; prayer needs and missionary updates by WhatsApp or email; "Who is Jesus" on WhatsApp) is in the **consent register**, so it records when and how each choice was made and can be withdrawn (POPIA s11, s69 for electronic messages). A choice never ticked isn't recorded as a "no". Members change their own under **Change my choices**. There is one more choice (since email to groups was switched on, 29 Dec 2026): **Weekly Church Notices (in Church & Trellis)**, to get the weekly notices as a Message; only those who ticked it, and can sign in, get it.

## Home address, middle name and maiden name
- **Home address** (street, line 2, town, postcode, province, country), **middle name** and **maiden name** (a woman's surname before she married; the box appears for women who are or were married): private details – Administrators and Pastors, and the person themself (Children's ministry for children). Purpose: pastoral visits and keeping records correct. Brought across from Elvanto's Home Address columns (provinces tidied, e.g. KZN → KwaZulu-Natal); a province or country on its own isn't kept as an address. Elvanto's mailing address isn't used.
- From Elvanto the import also takes **Date Added** (when someone was first added – it replaces the import day), **Anniversary**, **Membership Date** and **Membership last renewed on** (the Church Partner dates; a renewal year on its own is kept as the year), **Checklist of what to receive** (into the consent register, "Carried over from Elvanto") and **Department Positions** (volunteering). Groups, giving, security codes and Elvanto's email/SMS preferences are not read: Elvanto ticks those preferences by default, so they aren't consent.

## Sign-in codes and PINs (members with no email)
- **What is kept:** `invites/{code}` (the person it is for, their first name and initial, their cellphone number to fill in,
  the church's calling code, expiry, who made it, and – once used – the account id), `roles/{<number>-<v>@pin.church-hub.invalid}` (Member access for that
  person, the number they sign in with, set-up date) and `pinLogins/{number}` (which account that number signs in with now:
  a version and the account id, no name). The PIN is kept only by Firebase Authentication as a password (never by Church & Trellis,
  never in the audit log). Codes are never written to the audit log, exports or searches; the audit log records "Gave a
  sign-in code to …", "Switched off the PIN sign-in of …", and the member's own actions under that made-up address.
- **Who:** only Administrators make codes, list them and see or switch off PIN sign-ins (`firestore.rules`). A code gives only
  **Member** access for one adult with Member access, works once, for 14 days; a new code, No access, Mark as left and a
  death switch off that person's PIN sign-in and remove unused codes. Signing out leaves the PIN sign-in working.
- **Number lookup:** anyone may ask whether a number has a Church & Trellis sign-in at this church (`pinLogins/{number}`, needed
  before signing in); it shows no name. A church in an area hostile to the gospel can give church numbers instead of using
  cellphone numbers.
- **What it does not protect against:** whoever holds an unused code becomes that member – as whoever reads an inbox is that
  email's owner. They see only what a Member sees (their own details, the directory as allowed, their rosters, groups and
  messages), never staff-only information. A 6-digit PIN can be guessed by someone who knows the number and keeps trying;
  Firebase slows repeated wrong tries. Cures: single use, 14 days, "Is this you?", easy PINs refused, Cellphone sign-in
  (Switch off) on the person's page and the audit
  log. Anyone can create an anonymous Firebase account in the church's project; without a spent code it can read nothing.

## ID numbers
- **Purpose (as the church gave it):** telling apart people with the same name; they were also collected during covid. POPIA s10 (minimality) and s14 (keep no longer than needed): the covid reason has ended, so the church should decide whether it still needs ID numbers at all – a date of birth usually tells people apart. Delete them if not.
- **Where:** `idNumbers/{person}`, apart from everything else; never loaded with the person, only when an Administrator taps **Show**, or presses Search in an advanced search with an *ID number* filter (all are fetched for that search, kept only in memory and never shown, put in a column or downloaded; at least 4 digits must be typed). Every view, search (with who was found) and change is in the audit log.
- **Who:** Administrators only. A person may see their own (not change it). Pastors, staff and members never see them.
- **From Elvanto:** the import reads "ID Number (Numeric)" (a lost leading 0 is put back; spreadsheet-mangled numbers are left out). ID numbers typed into names ("5710210087085 Thomson") are taken out of the name once, when an Administrator signs in.

## Church office notes
- Notes about a person for the church office (e.g. Elvanto's Notes column). Administrators and Pastors read and write them (`officeNotes/{person}`); members, roster coordinators and Children's ministry don't see them. Pastoral matters belong in pastoral notes (Pastors only). Adding and deleting is in the audit log. Deleting a person deletes their office notes and ID number.

## What the robot reads in Elvanto
- Nightly, only when switched on (Leave → Elvanto): Elvanto's Unavailable Volunteers list – **names and dates from today on,
  never the reason** (POPIA s10, minimality) – kept in `elvantoFound/unavailable`, which only Administrators can read or delete.
  An Administrator decides what becomes an away date (Import → Unavailable dates); that is audit-logged. The
  robot's public log has counts only.

## Photos of people
- **Purpose:** recognising people (welcome team, children's check-in, the members' directory). Lawful basis: the church records consent (the church chose not to ask a separate photo consent). The existing "Photos" consent is about photos taken at church events, not these.
- **Kept small and apart:** each photo is cut to a 320 × 320 picture (about 20–40 KB) and stored in its own place (`photos/{person}`), fetched only when it is shown.
- **Who sees them:** adults – staff, the person, and members when the adult agreed to be in the directory. Children – Administrators, Pastors and Children's ministry only (members, roster coordinators and the child's parents don't see them in the app).
- **From Elvanto:** the import downloads each person's picture from Elvanto's own address (only for people without a photo), makes it small and stores it the same way; the count is in the audit log.
- **Asking for one:** in the Android app and the iPhone home-screen app, adults without a photo are asked (once a month at most) to add one of themselves.
- **Who adds them:** Administrators and Pastors; Children's ministry for children; adults their own. Adding, changing and removing a photo is in the audit log. Deleting a person deletes their photo.

## Children: who gives consent and who may collect
- POPIA s35 needs consent for a child from a "competent person" – a parent or legal guardian. Church & Trellis records, per child,
  which adults **can give consent**; consent for a child can only be recorded from one of them. Step-parents, grandparents and
  collectors can't, unless they are legal guardians.
- **Not allowed to collect** entries (e.g. a court order) can reveal a family's private circumstances. Only Administrators,
  Pastors and Children's ministry can see them (database rules), and every view is in the audit log. Keep the note short and
  factual ("court order – call the mother"); never store the court papers.
- Members can see which children they are linked to, nothing about other adults' links.
- Links made automatically are marked unconfirmed until someone checks them with the family.

## Advanced search and downloads
Advanced search only offers the details a role may already see, and never medical notes, pastoral notes or collection
restrictions. Downloading results (CSV) is recorded in the audit log with how many people and which columns. Downloads
should stay on church computers and be deleted once used.
**Ask in your own words** uses the same search and limits, and each question is written in the audit log. The microphone uses
the phone's or browser's own speech-to-text (Google's or Apple's speech service turns the sound into words); Church & Trellis keeps no
recording, and the hint on the button says so. People who'd rather not can type instead.
**With AI** (only when an Administrator switches it on in Settings → Apps, after the setup in `docs/AI-SEARCH-SETUP.md`):
the question goes to Google's Gemini through the church's Firebase project (Firebase AI Logic, Gemini Developer API), with
today's date, the names of the search fields and their safe choices (categories, positions, teams, service times, care group
names). **No records are sent** – no names from the church, households, contact details or results; a person named in a
service question is matched on the device. The question may contain a name if someone types one, so the Information Officer
agrees first, the privacy notice says so, and staff are asked not to type private matters (on the free tier Google may use
requests to improve its products). Gemini's answer is checked on the device: only fields and values that person's role may
search on are used (`js/ask-ai.js`, tested). The audit log marks such searches “(AI)”. Requests need App Check (reCAPTCHA),
so only Church & Trellis can use the church's AI allowance. Switching it off stops all of it.

## Applying to become a Church Partner
Someone signed in (an adult who isn't a Church Partner yet) applies from their own page (Me → Become a Church Partner).
Kept in `partnerApps`: their answers (spouse's and children's names, since when they've come, other church membership, Bible
study, questions, how they'd like to serve), the declaration they agreed to, and **how they came to faith** – religious
information, special personal information under POPIA. Purpose: deciding on membership (the church's constitution asks for it).
Basis: the person's own application to a religious body, about its members (POPIA s 28), and their consent in sending it.
Only the person, Administrators and Pastors can read it (database rules); opening an application is audit-logged. The **ID
number** asked for (to confirm they are 18 or older) never goes into the application: it is saved in `idNumbers` (Administrators
only; the person may give their own once, never change one already kept). On **Accept** they become a Church Partner from the
date approved, and their Contact details consent (being in the church directory, which they ticked on the form) is recorded.
The application is included in "export everything held about a person" and deleted with the person (one that is not sent yet: see "The draft").

**The draft** (while they fill it in). Purpose: the person can take their time. The answers are saved as they go, in the same record, marked
`draft`; never the **ID number**, the declaration or the agreement to be in the directory, which are asked and kept only when it is sent. Only
the person can change it, and only while it is a draft; they can delete it themselves (Me → ☰ → **Delete my draft**), and it is deleted with
the person. **Administrators and Pastors see that it exists: the name and the date it was started. The answers are not shown to them until it
is sent**, it can't be opened, and it is in no to-do, message or count of theirs. The screens do this, not the database: their role may read
the whole list of applications, so a draft's answers do reach their devices with it, as those of a sent one do. One place still gives them: an office device whose app has not updated itself
yet, which lists a draft as "Not accepted for now" and can open it. An "export everything held about a person" that an Administrator makes for
somebody else leaves the answers out and says only that an application was started, on which date, and not sent. The person sees
their answers on the form itself; when somebody who has the Privacy tick exports their own record, everything is in it. One left behind after the person sent
an application or became a Church Partner is removed by their own app the next time they sign in.

**How long a draft is kept.** 60 days after the person last changed it an Administrator's or Pastor's app sends them one message; after 90 days
without a change, and at least 25 days after that message went out, it is deleted, by their own app or an office one. Opening the form after
that message counts as carrying on, also when nothing is typed (the owner, 28 Dec 2026): the days start again. The app asks the
database first whether the draft still has that message's mark, so that an older copy on one device is never saved over answers given on another. The days are counted by
the database's clock, never a phone's, and a change made at the last moment wins. The audit log keeps one line: the name, the date it was started and
that it was never sent, no answers; it is written in the same request as the deletion, so there is never one without the other. With Messages
switched off, or for somebody who can no longer sign in, nobody can be reminded, so nothing is deleted. Two more are never reminded, so their
draft stays until they delete it or are deleted themselves: somebody who has left the church, and an Administrator or Pastor with a draft of
their own while no other Administrator or Pastor opens the app. The form says until when the draft is kept.

**The same reminder by email** (29 Dec 2026; the owner's answer of 28 Dec 2026). When that message has gone, the same office app asks once for one email with the same words:
the date the form was started, the date it will be deleted and the link to the form; no name, and nothing from the form. Purpose: somebody who seldom opens the app hears of it before
their answers are deleted. Basis: their consent to **Email**, and everything under "Group email" holds for it too (who is left out, the link that stops the emails, the daily limit,
the robot). Somebody who gets no email gets the message only. An address that two people share is read by both: whoever reads that mailbox can see that a form was started. An email that
fails changes nothing about the message or the deletion, and is not tried again by itself. If the form is sent, changed or deleted in the few hours before the robot runs, the email may still arrive.
*What the office sees:* under **Email a group → Sent**, "Your application", the group "Partnership applications", 1 person, and the Administrator or Pastor whose app asked for it (they did
nothing themselves). No name, unless the email could not be sent: then the person's name is there, as for every email. The audit log has the subject, that group and "(1)", also without the name.
*What stays behind:* the address and first name are under the send only until the robot has sent it. The send itself (the words with the two dates, the group, the numbers, and the person's record
number only if the email failed) is kept for 90 days like every other, so it can outlive the draft. When the person is deleted they are taken out of an email that still waits;
what is left of the send does not say who it was for, apart from that record number, which then leads to no name. The audit line stays.

While it waits there is no
**Withdraw** button: the person asks the church office, which stops it with **Not now**. The application and its answers then stay
until the person taps **OK** on their Me page, or until their information is deleted; the church office has no button that deletes an
application.

**Who is told, and what.** Purpose: the Council decides on membership, and the certificate must reach the new Church Partner. Basis: the
person's application, which the church's constitution brings to the Council.
- **When it is sent:** the members of the Council (every leadership group with "council" in its name) and the church secretary get one
  message in Messages with the person's **name** and that they applied – never an answer from the form, and never the application itself.
- **When it is accepted:** the person gets a message, and the Council's members get one with the **name and the date accepted**.
- **Until the certificate is given**, the name and the date accepted are also in a short list on the Council's own record
  (`leaderBodies`, `certs`). The page shows it to the Council's members, Administrators and Pastors; the record itself can be read by whoever
  may see that group, so everyone signed in when the group is open. A person leaves the list when the certificate is given, when they
  are no longer a Church Partner here, or after a deletion request (an Administrator's or Pastor's app takes the name out). Earlier versions
  of the group's record, with the list, are kept 90 days for Administrators and Pastors ("Version history and Undo").
- **On the application:** the date the certificate was given and who recorded it.

## Membership renewal
Once a year the church asks its Church Partners to renew and to check their details. Purpose: keeping the membership roll true.
Basis: the person's membership of a religious body (POPIA s 28) and, for the renewal itself, their own statement.
- **The line in the consent register** (`consents`, purpose "Membership renewal"): the person, the date, who recorded it and how –
  "Changed in the app" (their own tap on **My details are right – renew**) or "Told the church office" (an Administrator or Pastor,
  for someone who said so). Only Administrators, Pastors and the person can read it. Recording it for someone else is
  audit-logged. It is part of "export everything held about a person" and is deleted with the person. It is not a consent the
  person can withdraw, and nothing depends on it: nothing happens by itself to someone who does not renew.
- **The date on the person's details** ("Partnership last updated"): copied from that line when an Administrator or Pastor opens
  the renewal page; one audit line with the number only.
- **The reminder** is one message to the Church Partners (no personal information in it); the year, date and sender are kept in
  the church's settings.
- **Printed letters** carry the person's name and address, for those who haven't renewed and don't use Church & Trellis. Printing
  them is audit-logged. Hand them over or post them, and destroy any left over.

## Name badges
For a newcomer who asks for one: the date asked for and the date printed, on the person's details (Administrators and Pastors).
Only their first name (or the name they're known by) and surname are printed. Purpose: welcoming people by name; basis: they asked.
Badges printed from Advanced search are for people the church office chose (newcomers at a welcome event, a group): still only
the names, printing is audit-logged, and the sheets should be destroyed once the badges are cut. The same goes for badges
for people ticked on the People list (Administrators and the Senior Pastor).

## Coming to the church since, and the birthday on the application
**Coming to the church since** (`attendingSince`, a month) is on the person's details: Administrators and Pastors (and the
person). Purpose: knowing how long someone has been part of the church (membership asks for six months' regular worship).
It comes from their application, or is typed in. The **birthday** on the application is asked only when none is on record,
to confirm they are 18 or older; in South Africa it is read from the ID number they type (nothing is sent anywhere). It is
copied to their details on Accept. The **declaration of loyalty**, when the church asks for one, is kept in the application
with the other declaration (the person's own statement, same access).

## Birthdays and wedding anniversaries (0.114–0.115; `js/celebrate.js`, `js/celebrate-ui.js`)
- **Purpose:** to celebrate people on their day and help pastors and carers remember them.
- **What others see:** the church directory (`directory/{id}`, everyone signed in who may read the directory) carries the **day and
  month** of the birthday (`birthDay`) and, for people recorded as married with no late spouse, of the wedding (`weddingDay`) – never a
  year, so no age can be worked out; `firestore.rules` (`dayOnly`) refuses anything else. **Basis:** the Church directory consent (the
  Rector's decision, Nov 2026). The separate opt-out ("Celebrate my birthday and anniversary", `noCelebrate` / `quiet`) was removed on
  28 Nov 2026 at the church's request: a person who does not want it changes their Church directory consent (Me → Consent). An old
  `noCelebrate` / `quiet` left on a record is ignored. Children, people who have died or left, and merged records are never in it.
- **Birthdays this week (Home):** Pastors and Administrators from the records they already read; carers and Midweek Group leaders only
  from their groups' cards (Care group consent). Names and the day only.
- **May be a hard day (Pastors only):** a widowed person on the anniversary of their spouse's death or of their wedding, from records
  Pastors already read; each showing is written in the audit log ("Viewed pastoral reminders"). Never a celebration.
- **Kept:** nothing new beyond the two day-and-month fields and the opt-out.

## Invitations to become a Church Partner
Administrators and Pastors can email an invitation to apply. Kept: the date invited (`partnerInvited`, on the person's details –
Administrators and Pastors; purpose: not inviting the same person twice; basis: the church's legitimate interest in its own
members). Several people are sent one email in Bcc, so nobody sees the others' addresses. Inviting can give someone Basic access
so they can sign in and apply; that is recorded in the audit log like any other change of access. Children, people who have left
and those who have died are never invited. The QR code, poster and paper form carry only the link – no personal information.

## Invitations to Church & Trellis
- **What:** the date someone was invited to start using Church & Trellis (`appInvited`, kept with their details) and the day
  they first signed in (`appFirstSeen`, on their record). How often they use it afterwards is under "How Church & Trellis is used" below.
- **Purpose and basis:** helping everyone at the church get access to their rosters, groups and messages – the church's
  legitimate interest in running its ministry, as for the rest of the church record.
- **Who sees it:** Administrators and Pastors (People → Invitations, the person's page, Advanced search). The person writes
  `appFirstSeen` on their own record when they first sign in; the rules let them change nothing else that way.
- **Sending:** the email goes from the church's own email (everyone in Bcc), or WhatsApp opens on the sender's phone for one
  person at a time – Church & Trellis sends nothing to WhatsApp itself. Giving Basic access is logged in the audit log.

## Teams: people who serve together (0.158.6; `js/roster.js` lineups, `firestore.rules` groups, `docs/architecture/handover/teams-design.md`)
- A **team** (a `groups` record with `kind: 'lineup'`) records that people serve together in a position each within one department (a band,
  a tea team), with its services, how often and its own leader. No new kind of personal information: who serves in which position is
  already in the volunteering and the roster, for the same purpose (making the roster) and on the same basis. It holds ids, short names
  ("Thandi M.") and positions only – never a contact detail or a reason for being away.
- Read by the staff, the team's own members (who see each other's short names on Me even where "Who's serving with you" is off – the
  owner's Q10) and the department's leaders while they roster it. Set up by the church office, or by those leaders with people already
  serving in the department. A team's **name** and its leader's **id** are also kept on its department (`lineupNames`, `lineupLeads`), which
  everyone who signs in reads: a label for the roster, and so someone can ask to join without reading the team.
- **Asking to join or form a team** is an offer to serve (`serveOffers` kind `team`, see below): read also by the team's own leader. A
  request to form a team lists the people tapped (`withIds`, ids only).
- Taken out of their teams when someone leaves, dies, is deleted or merged; listed in "export everything held about a person". Nothing about
  a team goes to the office project or any third party. Version history as for every serving group (Administrators and Pastors).

## Offers to serve
When someone offers to serve (the Serve page, or Me → Serving), Church & Trellis keeps which position, how often, at which services, their optional note and the
roster coordinator's reply. Purpose: planning rosters; basis: the person asked themselves. Only the person, Roster
coordinators, Administrators and – for an offer to join – the leaders of that team can see it (database rules). Yes moves it onto the team list and deletes the offer;
the person can withdraw it at any time; it is included in "export everything held about a person" and removed when
someone is deleted or dies. For a role open to everyone there is no offer: the person goes onto the team list at once, and the
team's leaders and the roster team get a message with their name. A role's "child-protection check first" is a note on the role
only – Church & Trellis keeps no check results.

## Taking someone's place, and "Are you away?" (0.108.0)
- **Who could take your place** (`standIns`, one for each turn): when the roster team asks someone to serve, or reminds them, Church & Trellis
  notes up to 8 people on the same team who are free that day and use the app – names and record numbers only – in a record of its own beside that
  turn. Purpose: so someone who can't make it can have a team-mate asked (as on the printed roster, which shows names). Only the person who has the
  turn now and the roster team can open it: no team leader, no other volunteer, not the robot. No phone downloads it with the roster; the person's
  phone asks for that one record at the moment they tap **I can't make it** (only in a department that asks others), and no screen shows the names. Nothing about why others are or aren't
  free is stored there. It is deleted once the date is more than 7 days ago (the next time the church office opens Rosters), and someone whose
  information is deleted comes off every one.
  *Until 29 Dec 2026 the note stood on the turn itself (`assignments.cover`, `coverNames`), which travels to the phone of everyone who sees the
  roster.* New notes never go there. One made before then stays on its turn until the church office's app has a new list for that turn, or
  the date has passed (the owner's choice: nothing is moved or cleared at once).
- **The ask** (`serveSwaps`, one per turn): who asked whom, for which turn, and the answer. Read by those two people and the roster
  team only. They may also ask everyone listed (`toIds`): those people see the ask, and the first to say yes gets the turn. The rules let someone ask only a person listed as free for that turn, and the person asked may only take the turn
  over (it becomes theirs, accepted) – nothing else about it.
- **Two people swapping dates** (`serveSwaps` with `swap` and `untilMs`, `assignments.swapped`; step 19): the ask names the one person asked (`toIds`) and also holds the id of the
  other scheduled position and when the ask lapses, and the position given for it keeps the id of the first – ids and a time, no new personal information. The
  copy of the turn in the ask leaves out who could take someone's place (`cover`, on an older turn). Each phone works out the dates from what it already holds: the
  person's own days away, choices and record, and the published roster. Nobody's phone learns that someone else is away or taking a break: a no is only
  that person's id in the ask (`nos`), the asker's own phone tells them "can't swap" with no reason (worked out there, never stored), and the reason a person can't is shown only on their own phone. A swap that puts two people together who are kept apart is
  told only on the church office's phones, worked out there and never stored.
- **"Are you away?"** (`awayAsks`): the dates being planned, who was asked (ids) and who answered "free" or added days away. Each
  person may only add their own answer; the roster team sees the lists. Days away themselves are kept as before (`blockouts`:
  dates and a reason only the roster team sees; also days that repeat, such as every 3rd Sunday, or one service only – the same information, for the same people).
- **Who's serving with you** (`crews`): for each upcoming service, the short names (first name and initial) and positions of the
  people serving there – nothing else. Read only by those serving at that service (and the roster team), like the printed roster
  on the noticeboard; the church can switch it off (Settings → Church Services). Kept up to date by the roster team's app.
- Lawful basis: the church's legitimate interest in organising volunteers who have offered to serve (as for the rest of rosters).
  Both are included in "export everything held about a person" and removed when someone's record is deleted.

## Contact details: what others can see
The consent "Church directory" is shown as **Contact details**: name, phone, email and home address may be seen by church
staff and leaders, and by members as far as the church allows. Settings → What others can see decides, per role (Church
Partners, Roster coordinators, Children's ministry), what besides the name is shown – name only by default. Attendees (Basic
access, not Church Partners) don't see the directory unless Settings → Attendees allows it; by default they see only the
names of Church Partners (`names/{id}`, name only – no photo or contact details), as Church Partners agreed to be in the
directory that everyone who signs in can see; the church can switch even that off. Administrators
and Pastors see everything; people who didn't agree show nothing beyond what a role already had. The database holds only
what each role may see: `directory/{id}` (everyone) carries only what Church Partners may see; `contacts/{id}` (staff and
leaders only) carries address and spouse. Church Partners see shared details as pictures, so they can't tap or copy them
(they can still read them, or photograph the screen). Care group sharing is separate (Care groups).

## Changes people ask for (family details)
Church Partners can ask, from Me → My details, for their marital status, wedding anniversary, spouse or partner and children
to be changed. Church & Trellis keeps what they typed (names and birthdays of their children, their spouse's name, a note) and the
office's reply. Purpose: keeping church records accurate; basis: the person asked themselves. Nothing on their record changes
until an Administrator checks it. Only the person and Administrators can see it (database rules); the person can withdraw
it at any time; it is included in "export everything held about a person", deleted once dealt with, and removed when
someone is deleted. A child named in a request is only added to Church & Trellis by an Administrator, with the usual consent
from a parent or guardian.

## The Android app
The app is the church's website shown by the phone's own browser, so it keeps what that browser keeps for the website and
nothing of its own, and shares the sign-in with it (signing out in one signs out both). Google sign-in is the website's. The app
is downloaded from GitHub (not the Play Store yet). Remind people to sign out (Me → My details) before giving a phone to someone
else. **After updating from the older app**, that app's saved sign-in, offline copy of church records, waiting changes, cached files and
photos are still in the app's private storage until the new app is first opened; it then deletes them (`OldAppCleanup.java`; tried
again at the next start if something could not be deleted). Backups and phone-to-phone copies made with the new app leave them
out. A backup the phone made earlier, with the old app, may stay in that person's Google account until Android replaces it; the
church cannot reach it.

## Leave reasons
The kind of leave and its reason (which can be about health) are shown only to the staff member and Administrators – on Leave and on Rosters → Away dates. Everyone's leave (who is on leave, when, and their balances) is seen only by Administrators and the Rector (Senior Pastor), and by the stand-in approver between their dates; only the Rector can be given the leave tick (decided 4 Dec 2026, 0.137.2). The people who make rosters (Roster coordinators, Pastors with the rosters tick, Children's ministry) receive approved leave only as dates away and see it only as "Away", so nobody is rostered while away. A leader who rosters their own serving team sees staff on that team as "Away" on those dates, and nothing else (7 Dec 2026). Other Pastors, the church's employees, members and attendees see only their own leave; the database never sends them anyone else's.

## Approved leave in Elvanto
When switched on, the name and dates of approved leave (never the kind of leave or the reason) go to Elvanto's Unavailable
Volunteers list, as Leave Manager did. The robot that does it runs on GitHub's computers (outside South Africa) for a few
minutes at a time and keeps nothing; its log never shows names or dates. Its Church & Trellis sign-in can only see that list.
The privacy notice should mention Elvanto and GitHub as operators.

## The Leave Manager check (while Leave Manager is still in use)
Purpose: making sure no staff leave is lost or doubled while the church keeps leave in both Leave Manager and Church & Trellis
(lawful basis: managing the church's employees). Once a day a robot runs on GitHub's computers, which are outside South Africa, and
keeps nothing there once it has finished.
- **From the Leave Manager Sheet** it asks Google for nine columns only: Requests – ID, Submitted, Staff ID, Type, Start, End, Status;
  Staff – ID, Email (it reads the two heading rows first, to find them). It never asks for names, reasons, managers' notes, who decided,
  categories or PINs. Its Google key is read-only, but Google can't limit a key to some columns: the key *could* read the whole Sheet,
  which is why it is kept as a GitHub secret, made for this robot alone and shared with nothing but this Sheet (`docs/LEAVE-CHECK.md`).
- **From Church & Trellis** the robot's sign-in (shared by all the church's robots) **can't read leave requests at all**. It reads a list
  of open bookings kept for it by the apps of the people who already see everyone's leave – Administrators and the Rector: each
  booking's id, person id, kind of leave, dates, status and the day it was asked, never a reason, a note or a name. It also reads a small
  record kept by Administrators' apps: staff members' person ids and emails, and the emails of the Administrators and the Rector to tell.
- **What it finds** (codes, ids and dates of bookings in one system only) is kept in the church's database and seen only by
  Administrators and the Rector; opening the page is noted in the audit log, as it can include sick leave. The email and the note in
  Messages say only how many – never a name, a date or the kind of leave; when the check is waiting, the email (to the same people) says
  only for how many days – and the public log shows counts only.
- Nothing is written back to either system. Everything (the robot, its rules and its three records) is removed at switch-over
  (`docs/ELVANTO-ROBOT.md` step 6).

## Moving data in from Elvanto and Leave Manager
The download from Elvanto or Leave Manager holds personal information (leave reasons can include health). It is read in the
Administrator's browser and saved straight into the church's database in Johannesburg – never sent to GitHub, Claude or anyone else.
Leave Manager PINs are dropped on reading. From an Elvanto export only the columns listed in ARCHITECTURE.md are read – ID numbers,
notes, giving and security codes are ignored – but it is safer to leave those columns out of the export altogether. Keep the download on the church computer and delete it once imported. Once Leave
Manager is retired, its Google Sheet should be archived (read-only) or deleted under the church's retention period.

## Care groups
- Purpose: care and fellowship in small groups. Basis: **consent** – the new "Care group" consent (People → Consent, or
  the person's own privacy choices). Without it, the group sees only their name.
- What the group sees: photo (small), mobile, email, home address and birthday (day and month, not the year) – a separate
  card per person in their group (`careGroups/{id}/share/{person}`), not their record. Only members of that group,
  Administrators and Pastors can read it (database rules, tested). Carers may add and remove members; every change is in
  the audit log. Leaving a group removes the person's card from it; after a death they are taken out.
- Roster coordinators and Children's ministry see **which group each person is in and who the carers are** (names only)
  only if an Administrator ticks it in Settings → Who can see what (`settings.seeCare`; off by default; the change is in the
  audit log). Purpose: arranging serving and children's work around the groups. They never see the cards (phone, address…),
  which stay with the group the person agreed to share with (database rules, tested).
- Church Partners: by default they see everyone in their own group (name always; the card only with consent). An Administrator
  can switch that off, so they see only their group's carers (enforced by the database rules for the cards). An Administrator can
  also let them see which group each person **in the church directory** is in (names only, on the directory entry) – as a list of
  all groups on the Care groups page, and/or as a tag on each person's page in People (`settings.careOnPeople`, a separate tick);
  people in the directory agreed to share their details with members (consent "Church directory"). The
  church's policy is that becoming a Church Partner includes this agreement: when someone is made a Church Partner (Edit details
  or Change selected…) Church & Trellis records it ("Agreed on becoming a Church Partner"), and Settings → Who can see what offers to
  record it for existing Church Partners who were never asked in Church & Trellis (anyone who said no is left alone). People can
  still say no later under Consent. Anyone not in the directory isn't shown.
- Suggesting groups by area (Care groups → Suggest groups by where people live): Administrators and Pastors only, who already
  see home addresses. It reads the suburb/town and postal code the church already holds, for the same purpose (care and
  fellowship); nothing is shown to the group or changed until they confirm, and opening the suggestions and every placement
  are in the audit log. A group's "areas" are place names, not personal information.

## Life groups (Bible studies, midweek groups)
- Purpose: fellowship and Bible study in small groups. Basis: **consent** – the "Church directory" consent (Contact details),
  which Church Partners give on becoming Partners (the church decided no extra consent is needed, Nov 2026). Without it,
  the group sees only the person's name.
- The same card as a care group (photo, mobile, email, address, birthday without the year), one per group, read only by
  that group's members, Administrators and Pastors (database rules, tested). Leaders add and remove members and rename
  the group; every change is in the audit log. Leaving a group removes the card; after a death they are taken out.
- Coming (`docs/GROUPS-PLAN.md`): a map of meeting places – the exact place, shown to everyone signed in (church's decision),
  with a tick that the host agreed.
When and where a Midweek Group meets is on the group (seen by its members): the day, time, and a venue – either "at the
host's home" or a place and its address. A host's home address is never copied onto the group: Administrators and Pastors
see it from People, and the members only from the host's own card, which carries it only if the host is in the church
directory. Co-leader and host are roles within the group, set by its leaders, Administrators and Pastors.
Adding people: every leader of a Midweek Group may add any adult to their group, attendees and people not in the church
directory too (the church's decision, Nov 2026). For that they see every adult's **name only** (`pickNames/{id}`: first,
last and known-as name – no photo, contact details, category or anything else), read only by Administrators, Pastors and
the people listed as leading a Midweek Group (`lifeLeaders/all`); both are kept by Administrators' and Pastors' Church & Trellis
(database rules, tested). Children, people who have left or died, and deleted records are not listed. Purpose: so a leader
can welcome someone into their group without asking the office. Once added, the person shares only what their own consent
allows, as above.
**This week's links** (0.99.0): a study holds the meeting link, the notes link, the topic, the date and time, who posted it and the
list of the group's members when it was posted (so the rules know who may read it) – nothing new about anyone. Purpose: the group
meeting; basis: the same as the group. Read by the group, Administrators and Pastors – or by anyone signed in when the leader
opens it to the whole church (then only the group's name, the time, the topic and the links show, never its members). Posting,
changing and deleting are in the audit log; a study is deleted a year after it took place. Church & Trellis stores the links only:
nobody connects a Google account, and what is in the meeting or the document stays with Google (or Zoom, YouTube…).

## Messages inside the app
- Purpose: keeping in touch with the people the church cares for (notices, care-group and team news). Basis: the church's
  legitimate interest – a message goes only to a group the person belongs to (their care group, a message group an
  Administrator or Pastor put them in, the staff, or the Church Partners), or to people an Administrator or Pastor chose one by
  one (they already see everyone's contact details). Anyone signed in may also send to the Office; only Administrators and
  Pastors read and reply to those messages. No new personal information is collected: a message holds the sender's name, the
  text, the people it went to (record numbers only), and who received or opened it.
- Who may read: the people it went to, its sender, Administrators and Pastors (database rules, tested). Members load only
  their own; the list of who opened it is shown only to the sender, Administrators and Pastors. People can't change a message
  they received, only mark it as delivered or opened. Office messages are shared with Administrators and Pastors, not with
  other members.
- Who may send: anyone signed in to the Office; Administrators and Pastors to any group or to people they tick; carers to their own care group; group leaders
  to their own group; anyone on a leadership group (e.g. the Council) to that group; a department's leader to someone with a place on the
  published roster in that department ("A department leader's message", below). Anyone may reply privately to the
  sender of a message they received, or write to a minister or the leader of a Midweek Group they are in – a reply holds
  nothing new beyond the text and which message it answers. Attendees (Basic access, not Church Partners) write to the
  Office, the ministers and their Midweek Group leaders, and reply, only as far as Settings → Attendees allows (by default
  they write to those three and reply only to a minister). Whatever it says, they can always write to the librarians (below),
  tell the roster team when they can't make a turn they are on, and apply to become a Church Partner.
- Messages to the librarians (kind `library`, 0.146.0): anyone signed in, attendees too whatever Settings → Attendees says, may
  write to the librarians from the Library page or Messages. It goes to exactly the people in `settings.librarianIds` other than
  the sender (read when it is sent; the rules refuse any other list), so nobody keeps a list by hand. Purpose: questions about
  the library; basis: the church's legitimate interest (they are its librarians). The sender's screens show no librarian's
  name, number or email and no "Read by" list (Office-style ticks); the message holds their record numbers only, which
  `settings.librarianIds` already holds for everyone signed in. Read by the librarians it went to, the sender, Administrators
  and Pastors; a librarian it reached replies privately to the sender alone. Someone who stops being a librarian keeps the
  messages they already received (as with any group), and gets no new ones.
- Messages to the librarians from someone under 18 (decided by the church, 10 Dec 2026; 0.146.1): it goes to the librarians and
  one more group, the first that has anyone in it once the child's own sign-in is left out – the children's ministers
  (`settings.childMinisterIds`), else the church secretary (`settings.secretaryIds`), else the Rector (`settings.seniorPastorId`).
  Adults' messages go to exactly the librarians, as before. Purpose: safeguarding – a librarian is a volunteer, and a child's
  private message to them is also seen by someone the church has made responsible for children. Basis: the church's legitimate
  interest in caring for children. The two lists are designated jobs (not access levels), chosen by name by an Administrator in
  Settings → Access and roles → Designated jobs (the church secretary also in Settings → Pastoral care → Who does what); they hold record numbers only, readable by everyone signed in (as the
  librarians'), and are never worked out from roles. "Under 18" means marked as a child in their household, or a birth date less
  than 18 years before today (the database's own date), so a 17-year-old not marked as a child is still covered; someone still
  marked as a child after turning 18 is treated as under 18 until their record is changed, as elsewhere in Church & Trellis.
  The birth date is not copied anywhere: when the message is sent, the rules read it from the sender's details record
  (`details/{id}`, where it is kept; one more record read, and none counts as no birth date) and "marked as a child" from their
  people record. If all three are empty, nothing is sent and the child is asked to speak to a parent or a leader. The message
  names the group it also went to (not the people; the rules check that it names the group actually used, and none for an
  adult), so everyone it reached sees who else has it. Anyone it reached may reply privately to the child,
  as a librarian may; a librarian's reply goes to the child alone (Administrators and Pastors can open every message).
  On a sign-in shared with a parent, the message goes as whichever person is chosen as the sender.
- **A department leader's message** (kind `direct`, about `turn`; decided by the church, 23, 25, 28 and 30 Dec 2026). On **Serving today** a leader writes, inside the app only, to someone
  with a published scheduled position in a department they lead, whoever rosters it (the rules check both: `ledNote`). They are shown no phone number, email or birth date. Purpose: arranging who serves; basis:
  the church's legitimate interest (the person serves in that department, and the leader already sees them on its roster).
  - **To an adult** it goes to that person alone, and they may answer privately, as with any message.
  - **To someone under 18** (as for the librarians, above) it also goes to someone responsible for children: the first of the children's ministers, the church secretary and the Rector that has anyone in it once the
    leader's own sign-in and the young person are left out. The database refuses it without them, with anybody else, or when nobody has been chosen (the leader is then sent to the church office). Purpose:
    safeguarding – what an adult and a child write to each other is also seen by someone the church has made responsible for children; basis: the church's legitimate interest in caring for children.
  - **Every answer goes to everyone in the conversation**, or is refused (`mayDirect`). A young person may always answer there, whatever Settings → Attendees says. Nobody can delete their own message there:
    only an Administrator or a Pastor can (and the two years still hold).
  - **Who newly learns what.** The leader is told who else gets the message, before it is sent, so they can work out that this one person is under 18 – never from a list, and nothing about age is kept on their phone: it
    asks the database by sending (a refused try sends nothing and is not logged). The one who gets the copy sees the message, the young person's name as the leader's phone shows it, and that they are under 18; that is new
    for a church secretary with ordinary access. Nobody is shown the birth date: the rules read it as the message is sent, as for the librarians.
  - **What the message holds:** the record number of the scheduled position and which of the three groups also got it, so that the database can check both; no reason and no age. The log has one line: that a leader wrote,
    never to whom or what.
  - What stays as it was: the set notes about the roster (below) still go to the one person, also under 18, and an answer to one of those is private.
- **A service cancelled, put back on, or with a new time or venue** (kind `roster`, notes `cancelled` and `back`; the new time or venue from 1 Jan 2027): whoever may set service dates can let the people serving there
  know, one message each. Nothing goes by itself: for a new time or venue they first see who would be told (names they already see on the roster) and the exact words. Only people with a published place who haven't said no;
  never about a draft. The message holds the record number of their scheduled position, the service, its date and the old and new time and venue – nothing about anyone else. The service itself keeps the time and
  venue the people serving were last told of (`known`; about the service, never who was told). Purpose and basis: as for the roster messages below.
- Roster messages (kind `roster`): a person put on the roster, or reminded to reply, gets a message about their own turns
  (record numbers of the turns, plus the service, position and date in the text) from a Roster coordinator or Administrator,
  who already see the roster. When they say they can't make it, a message goes to the roster team only
  (`settings.rosterTeam`: Administrators, Roster coordinators and the people an Administrator chose under Settings -> Church
  Services, such as the church secretary). Purpose: arranging who serves; basis: the church's legitimate interest (they
  serve on that team). `settings.rosterTeam` holds record numbers only, so volunteers can send to it without learning who
  has which access.
- Ministers' names (`settings.ministers`) are readable by everyone signed in so they can be written to: the names of the
  church's Pastors, which the church makes public anyway.
- Status: the sender sees a grey tick when saved, orange when delivered to a recipient's inbox, and green when opened.
  For ordinary group messages, the sender (and Administrators and Pastors) can also see who has opened it and who hasn't
  (Sent → Read by …). The names come from records the sender may already see, or the group's own list of names.
  Sending and deleting are in the audit log (to whom and how many – not what the message says). The Write page asks people
  not to put private or medical details in a message to a group.
- Notes worked out on the phone (0.158.5, one shape for notes step 2a; `js/notes.js`): some notes are no longer kept in the
  database at all, because the reader's own phone can make them from records it already loads – a person's own roster and event
  reminders, a team leader's "still to answer", Petty cash's notes, and, on Administrators' and Pastors' phones, the two Office
  notices (someone applied to become a Church Partner; someone asked to join a Midweek Group). An Office notice is made from the
  request (the application or `lifeAsks` record they already load) in the app's own words with the person's name – never a title
  or text anyone sent. Nothing new is collected or kept anywhere; what the phone keeps is which of these notes were read or
  "deleted" (hidden), as record numbers, for that sign-in only – never on a shared or public computer – and it is cleared at
  sign-out, when the device's copy is wiped, on a deletion request and when "shared or public computer" is ticked. From step 2b
  (0.159.4) none of these notes is written to the database any more, and the database refuses them; notes stored before stay until
  they are deleted, like any message.
- Places that no longer match (0.161.0; `Store.clearDrafts`, `Notes.unmatched`): when someone stops serving, drops a service or takes a break, the roster
  team's own phones say so ("… no longer serves as Reader at 5pm · 2 draft places cleared"), worked out from records they already read. Never why, and nothing is
  written for it. How many drafts a device cleared is kept on that device for 14 days: record numbers and counts, no names; wiped at sign-out like
  the rest. The clearing itself is one line in the audit log. A break's last day is seen by the roster team and the department's leaders: it is not a reason.
- Someone stopped serving (24 Dec 2026, step 11b; `Store.stopServing`, `STOP_ID`): so that the church office hears of it also when there were no places, the person's
  own app leaves one small record in the write that takes them off: `serveOffers/stopped…` = their record number, the position's and the time; never a reason, no name.
  Purpose: the office knows who to thank and which position needs someone. Read by the person, the roster team and the Rector, who all read such requests already (no
  rule changed); not by a department's leaders. The line itself is worked out on the roster team's phones. The record goes when the person serves there again, when their
  information is deleted, and after 30 days (14 until step 13f: the owner, 24 Dec 2026; the next time a phone of the church office opens the app after that). Two cases keep it a little longer (the Architect's read,
  24 Dec 2026): while a published place of theirs is still on the roster it stays until that place has gone, so the one line about them stays one line; and when it was a
  department's leader who said yes to their serving there again, the leader's phone may not delete it, so no line is shown for it and it goes after the 30 days, or
  sooner when the church office changes their serving there or they stop again. It is in the "everything held about them" download.
- Taken off a position by the church office (24 Dec 2026, step 13f; `Store.takeOff`, `byOffice`): so that the line about their coming places doesn't say they chose it, the
  office's app leaves the same small record with one mark more, `byOffice: true`, in the write that takes them off – only when they still have coming places, as otherwise
  there is no line. Never who did it, why, or a name. A person can't write the mark about themselves (database rules). Read by the same people, the person too, although no
  screen shows it to them; in the same download. It goes when they serve there again (at the latest when a phone of the church office next opens the app), when their
  information is deleted, and after 30 days, or later while a published place of theirs is still on the roster. With no record (an older version of the app) the line says
  only "no longer serves as".
- **How long:** two years after a message was sent, as it is for keeping in touch and is not a record; then it is deleted, from the database and from
  every phone. An Administrator's app does it, quietly, once a day when it is opened: at most 100 a day on a device, oldest first (`Store`
  `messagesTidy`, `Msg.old`), so after a long time without an Administrator it can take some days more. Never a Pastor's or a member's app, never in
  "View as", offline or from the device's own copy. Before two years Administrators, Pastors and the sender can delete a message by hand (the sender not in a shared conversation, "A department leader's message", and
  not a welcome).
  - A wrong clock never deletes a message early: "now" is never more than a day after the newest time the app has had from the database, and
    the database's own time of the last change to the message (sent, received, opened) must be more than 90 days ago. So a message somebody first
    opens in its last weeks stays up to 90 days longer. One whose date can't be read stays until someone deletes it by hand.
  - A reply is judged by its own date. Why someone can't make it (`declineNotes`) goes with its message, if it has not gone after 90 days already.
    The small note that tells the staff's other devices of a deletion (the message's id and the time, nothing else) goes after 90 days.
  - Not deleted by itself: a **welcome to a department**. It is sent once, and the message being there is what stops a second one. An Administrator or
    a Pastor can delete it by hand.
  - Petty cash: the financial record is the entry, kept at least five years ("Petty cash"); an old message about it is only the notice.
  - The note for phone notifications (`pushQueue`) goes long before: the robot deletes it once it has sent, or when it is a day old. A deletion makes
    no new one, so nobody is notified of it.
  - Audit log: one line for the day, only when some went, with how many – never a title, a name or an id.

## Leadership groups (the Council, elders, leaders)
- Purpose: church governance – the congregation knowing who its office-bearers are and what each looks after. Basis:
  legitimate interest (office-bearers serve publicly). Kept: name, role, title, portfolios and the dates served – no
  contact details (those stay under the directory's consent).
- Who sees: everyone signed in, or only the group's own members when an Administrator or Pastor makes it "members only";
  Administrators and Pastors manage (database rules, tested). "Served before" keeps past office-bearers as the church's
  record; an Administrator or Pastor can delete a line (e.g. on a deletion request). Changes are in the audit log.
- Terms of office (which term someone is in, when it started and ends) and the membership type (Elected Member,
  Co-opted Member or Other) are part of the office-bearer's public role and follow the same access. A description for
  "Other" is public too, so it must describe the role rather than private information. The notice four months before a term ends, with whether the person may stand
  again, is shown only to Administrators and the Senior Pastor (Rector).
  The maximum consecutive terms is a governance rule. Current term number and dates follow the same access as the public
  office; the reminder and re-election eligibility are limited to Administrators and the Rector.
## Administrator-managed groups
- Purpose: organising staff and other ministry/committee groups. Membership uses the existing people records and staff
  status; group records hold IDs, not copied names, contact details or private notes. The built-in Staff list is derived
  from active staff status so it cannot drift out of sync.
- Administrators manage custom groups. Church-visible groups can be read by signed-in users; members-only groups can
  be read by their members and Administrators. This is a legitimate-interest use for church organisation; it does not
  grant access to any additional personal details.
## Archive (minutes, plans, staff contracts, appraisals)
- Purpose: keeping the church's records – governance (minutes), property (plans) and employment (contracts, appraisals).
  Basis: legal obligation and legitimate interest for governance and property records; the employment contract and labour
  law for staff records. Staff records are personal information about an employee, and appraisals can be sensitive.
- Who sees: Administrators and Council members open the Archives; each record then adds its own restriction –
  every Council member (`all`), one leadership group, Administrators and Pastors, or (the default for staff
  contracts and appraisals) Administrators and the Senior Pastor. The staff member a record is about sees it only if
  the church ticks that; POPIA gives them the right to ask for a copy either way (Privacy → Requests). Administrators
  and Council members can add, change or delete records; only Administrators change the shared categories. Firestore
  rules enforce the role gate for records and files, and people load only the records they may see.
  **"The whole church"** (`access: church`, decided 16 Dec 2026): a fifth choice, for documents the church means everyone to read
  (the constitution, say). Everyone who signs in reads such a record, its file and its preview, attendees and Church Partners
  included – and only an Administrator may choose it, write it or delete it (a Council member reads it but cannot make, change,
  delete or attach a file to one). It never names a leadership group or one person it is "shown to". Nothing existing changes: the
  old choice "Everyone who signs in" (`all`) keeps meaning every Council member, and its wording now says so. Because a
  whole-church record is read by the whole congregation, opening or downloading one is not written to the audit log. Don't file
  anything personal in one – only what the church would put on its notice board.
- Security: files are kept in the church's own database (in South Africa), not in a public file store, and are fetched
  only when someone opens them. A separate, database-protected copy supports inline previews for Administrators and
  Council members who may already see that record; other download access is unchanged. Previewing, downloading or
  opening a link for a record that isn't for everyone is in the audit log, as is every record added, changed or deleted.
  A **link** to a file kept elsewhere (e.g. Google Drive) is only as private as that place – the church must set its
  sharing there.
- An Administrator may select an Archive document for the membership application. The form reads a separate,
  minimized copy containing only the title, date, link and optional file; it does not expose Archive notes or access
  settings. Signed-in applicants can read this copy, while Firestore denies direct reads of the source Archive record
  unless its normal role rules permit them. File parts are available only for the currently published version.
- Google Docs previews are embedded from the document's own sharing URL. The church must set its Google sharing
  permissions appropriately; users can also open the document in Google Docs.
- Retention: the church decides how long each kind of record is kept (minutes usually permanently; staff records for the
  period labour and tax law require after someone leaves) and deletes records when that time is up. To do: a retention
  review for the Archive (ROADMAP).
- Don't file pastoral or medical information here: pastoral notes have their own, stricter place.

## Library

- **Book summaries (AI):** a librarian may have Gemini write a short summary of an item (through the church's Firebase project, the same AI switch as above). Only the item's type, title, author, ISBN, category, subcategory and the publisher's description are sent – nothing about borrowers or donors, and not the note.
- Purpose: looking after the church's books, DVDs, CDs and other items. Basis: legitimate interest (someone who borrows the
  church's property is recorded until it is back); for a visitor who is not on the church's list, they give their name and
  number themselves in order to borrow. Kept: which item, who borrowed it, the dates lent, due and returned, a mobile
  number so the item can be traced while it is out, and any return note about its condition.
- The mobile number is kept on the loan only while the item is out: it is cleared when the item comes back (`Library.giveBack`).
  For someone on the church's list it is copied from their record; if their record has none, the librarian types one, and
  someone who may edit people (Administrators, Pastors) may also save it in that person's details (logged).
- An item marked **lost** keeps the borrower's mobile number on that loan, so the church can follow it up; the loan (with the
  number) is removed a year later like any other. Library reports, printing and CSV downloads are for librarians only and logged.
- Visitors who borrow are not added to the church's list: their name lives only on the loan, which is removed a year after
  the item came back. Lending to a visitor is written in the audit log (no name or number in the entry).
- Administrators and librarians may also permanently purge a loan or a removed item and its linked loan records when needed.
  The purge is recorded in the immutable audit log; the audit trail itself is not deleted.
- What someone reads can say something about them, so who borrowed what is seen only by the librarians (Administrators
  and people chosen by an Administrator or the Senior Pastor) and the borrower; everyone else sees only
  "On loan" (database rules, tested). Other loans are not written in the audit log. Choosing a librarian is logged.
- A member's request to borrow records the same item, borrower name and mobile number as a librarian-entered loan, for
  the same legitimate-interest purpose. It is visible only to that borrower and the librarians. A pending request reserves
  one copy until a librarian approves or rejects it; a rejected request is closed and its mobile number is cleared.
  The existing Home to-do and Library badge tell librarians that verification is needed without showing borrower details
  to other roles.
- Friendly reminders: three weeks after borrowing (`Library.REMIND_DAYS`) the borrower sees a reminder in the app; a
  librarian may also send it by WhatsApp or SMS to the loan's mobile number – the reason the number is kept. Only the date
  of the last reminder is stored on the loan (`reminded`), not the message, and sending it is in the audit log (the item's
  title, not the borrower's name or number).
- Cover pictures (`covers/{id}`) and the library's policy (`libraryPolicy/policy`) hold no personal information; everyone
  signed in may read them.
- Librarians and Administrators may look up book covers from Google Books by ISBN, title and author. Only those
  bibliographic search terms are sent to Google; borrower names, contact details and loan records are not. Each fetched
  picture is previewed before it is saved to the church's database. The Administrator is reminded every 180 days to confirm
  the librarian list is still current.

- **Reviews (stars with a comment; built 0.142.5 for the data and rules – the screens come next):** a review holds the writer's full
  name, their stars, their comment and when (`bookReviews/{personId}~{bookId}`), nothing else.
  - Purpose: helping one another choose what to read. Basis: consent – the person chooses to post, after a notice that says who will
    see their name (Post with my name); the review records that they agreed and which wording they saw (`agreed`, `notice`).
    Withdrawing is deleting the review, which they can do themselves at any time.
  - What someone reads can say something about them, and in a church a comment may show what they believe: here it is their own
    choice to make it known. Who borrowed what stays as private as before.
  - Who sees it: everyone signed in at that church (attendees only where the church lets them see names – Settings → Attendees);
    never the public website, another church, AI or the office. Hidden reviews: the librarians and the writer. The rules, not
    the screens, decide this (tested on the emulator). While a review is hidden its writer can change it but not delete it; a
    librarian can delete it, a deletion request under Privacy removes it, and it is deleted by itself after 90 days.
  - Children: no reviews from a child's record (rules), nor from anyone the app knows to be under 18 (their birth date).
  - How long: while the item is in the catalogue. When the writer is marked as left or has died (or is deleted from the Bin),
    the name is taken off and the stars and words stay as "A former member" – the notice tells them so before they post (the
    owner's decision, 9 Dec 2026). Removed when the writer deletes it, when they ask for their information to be deleted
    (Privacy → delete), when the item is deleted for good, by a librarian on request, and 90 days after being hidden.
  - After the name is off the review still carries the writer's person id (never shown) so that a later request to be deleted
    can find it, and the words themselves may still point to who wrote them: it is nameless, not anonymous.
  - Their rights: see it (on the item, and in "everything held about them"), correct it (edit), delete it (themselves, or on request).
  - Librarians hiding, showing again or deleting someone's review are in the audit log by the item's title, without names.
  - `libraryStats/ratings` names the review changed most recently (`last`: a person id and an item id, no words; only the item when
    a phone has put its stars right), and everyone
    signed in can read it, so it can show that a person's review of an item was just changed, hidden or deleted – though not what
    it said – until the next rating replaces it. Accepted.
- **Times borrowed** (`libraryStats/borrows`: a number per item) are not personal information. **Borrowing history** on an item
  shows librarians the names and dates of the loans still on record – nothing they cannot already see in Reports, and nothing
  kept longer than the year after an item comes back.
- **The catalogue on pages:** the catalogue is also kept as a few larger records (`libraryCatalogue`) and what is on loan as a number per item (`libraryStats/out`), so that opening the Library uses less data. They hold what the item records already hold, for the same people, and nothing about who borrowed what.
- **Donors' names:** an item's **From** box may hold a donor's name. Where the item is marked Donated, the item's window shows it to everyone who opens the item, as "Donated by …". Purpose: thanking the people who gave. Who can read the name in the database does not change. A donor who would rather not be named is left out by a librarian emptying the box; the box says so under it. A shop's name on a bought item is shown to librarians only. Librarians were asked to look through the names already there when this was switched on (What's new).

## Community board and Marketplace
- Purpose: people of the church helping one another – asking for and offering help, notices and thanks (board); buying,
  selling and giving away (Marketplace). Basis: consent – the poster chooses to share what they write.
- Who sees it: signed-in Church Partners and staff (never the website); a notice or listing waits for a keeper and is seen only by
  its poster and the keepers until approved (`firestore.rules` seesItem, keepsPart). **Attendees** read the Community board's live and
  sorted (done) notices only if the church ticks "See the Community board" in Settings → Attendees (decided 16 Dec 2026; off until
  ticked; the Rector or an Administrator ticks it, and the Settings screen warns them (added with the screens) that notices already on the board will then be readable by attendees).
  Reading only: an attendee never pins, changes, reports or takes down a notice, and never sees the Marketplace or its photos. Why:
  the board is meant to be a notice board for the whole congregation; the poster agreed to a notice being read by the church, and a
  notice that waits, needs a change or was declined is never shown. A notice holds a first name and what was written (and a phone number
  only if the poster added one), so the church should keep that in mind before ticking.
- Kept: the poster's first name, what they wrote, a phone number only if they add one (board only – the Marketplace has none),
  the area as a suburb (never an address), up to 3 small photos, who reported it, and the keeper's decision (first name, date,
  note). While a changed one waits for a keeper, what each changed box said before (at most 300 letters) is kept on it, for the keepers and its poster
  only; the keeper's decision removes it. Contact is a private message in Messages, never a public thread.
- How long: 30 days live (renewed twice at most); ended, sorted/sold or declined items are deleted 30 days later by the next
  poster or keeper who opens the page (`Community.tidy`). Keepers' decisions are in the audit log.

## Events
- Purpose: organising the church's events – who is coming, and reminding them (3 days and 1 day before). Basis: the person
  signs up themselves (consent); for a household member or guest they add, the church's legitimate interest in planning.
- Who sees it: events are for signed-in people only (never the website); events for Church Partners are not shown to attendees.
  A sign-up is seen by the person who made it, the people on it, and the organisers (`firestore.rules` organises; Administrators,
  Pastors and the church secretary until the church chooses) – and, since 0.104.0, anyone on the staff (Administrators, Pastors,
  Roster coordinators, Children's ministry: `firestore.rules` staff()), who may also add people – e.g. those who put their name
  down on a paper sign-up sheet (basis: the person asked to be signed up). Such a sign-up is in the person's own name (so they
  see it and can take themselves off), is marked with who added it (`addedBy`), never holds an email address, and only the
  staff member who added it (or an organiser) can change or remove it. Nobody else sees who is coming.
- The sign-up report (0.105.0; Events → More → Sign-up report): organisers and staff print it, save it as a PDF or download it,
  with each person's cellphone (and email if ticked) – only the contact details that viewer may already see (Settings → Access
  and roles), as pictures for Church Partners, who can't download them. Every print and download is in the audit log, and the
  page itself says to keep it safe and shred it after the event.
- Kept on a sign-up: who signed up, the names of those coming, how many guests, the language for emails, and an email address
  **only** if the person ticked *Email me reminders too* (consent, for that event only). The reminder in Messages is worked out on
  the person's own phone from the event and their sign-up, and is no longer kept in the database (0.158.5, one shape for notes
  step 2a; ones written by older copies stay until deleted). Read or not is kept on that phone (record numbers only).
- The email robot (`robot/event-mail.js`, GitHub Actions) reads events and sign-ups, sends the reminders through the church's
  Gmail and notes which went (`mailed`); it can change nothing else, and its public log has counts only.
- How long: sign-ups are deleted 30 days after the event, events a year after (`Events.staleSignup`, `staleEvent`, run when an
  organiser opens Events). Putting up, changing, cancelling and deleting events, and signing up, are in the audit log.
- **A whole paper sheet at once** (0.106.0, Events → From a sheet; `js/name-scan.js`, `js/name-list.js`): staff take a photo of the
  sign-up sheet, or type or say the names. A photo is made small on the phone and sent to Google's Gemini through the church's
  Firebase project (the AI switch in Settings → Apps, as for Ask in your own words) **only to read the handwriting**: no names or
  records from Church & Trellis go with it. Matching the names to people is done on the phone, and the staff member checks every
  name before anyone is added; nothing is added on the AI's word alone. Church & Trellis never saves the photo. The sheet holds
  only names people wrote down to be signed up (basis: they asked to be signed up). On Gemini's free tier Google may keep
  requests to improve its products, so the Information Officer agrees before AI is switched on and the privacy notice says that
  photos of sign-up sheets and visitor cards are read by Google's Gemini; a church that wants more should use a paid (billed)
  Gemini plan, where requests are not used that way. Without AI, names are typed or said instead.
- **Someone who isn't in People yet** (a visitor, a neighbour): Administrators and Pastors (who may add people to People –
  `firestore.rules` people create) add them as an Attender, in a household of their own, with no sign-in, then put them on the
  list. Only their name, and a mobile number or email address if given. Basis: they asked to come; the church's legitimate
  interest in knowing who is coming. The audit log notes "Added … (registering for an event)" or "(from a sign-up sheet …)".

## Visitors from a photo (People → From a photo, 0.106.0)
- Administrators and Pastors photograph visitor cards or a welcome sheet; Gemini reads the names and any mobile numbers and
  email addresses written with them (as for sign-up sheets above: nothing from the church is sent, the photo is never saved by
  Church & Trellis, the same free-tier caveat). Names already in People are found on the phone and left out; every new person is
  checked (and can be corrected) before they are added as an Attender with *First visit* today, no sign-in.
- Basis: the visitor wrote their details on the card to be contacted (the card should say so). Consent for the directory and
  other purposes is recorded separately afterwards (Consent → Paper connect card), as for anyone added by hand.

## Saying a name (the microphone, 0.106.0; `js/voice.js`)
- A microphone beside People's search and every "find someone" box. It uses the phone's or browser's own speech-to-text
  (Chrome: Google's speech service; Safari: Apple's; the Android app: the phone's), which turns the sound into words.
  Church & Trellis keeps no recording. What was heard is matched to names **on the phone** (`NameList.rank`); nothing else is sent.
  People who'd rather not can type.

## How Church & Trellis is used (the Usage page, 0.118.0; `js/usage.js`, `js/usage-record.js`, `js/mod-usage.js`)
- **What is kept, per person (`appUse/{personId}`):** when they last opened Church & Trellis, the day they first did, which version
  their phone or computer has, how they opened it (the Android app, the home screen or a browser), and for each of the **last 35 days**
  how many times they opened it and which parts (People, Rosters, Messages…) – counts only. **Never** what they typed, searched for,
  read or opened inside a part, who they messaged, where they were, or anything about their device beyond those three words.
- **Database use (since 29 Dec 2026, in the same record, for the same 35 days; `js/allowance.js`):** for each day how many records the person's app fetched, saved and deleted, how often it
  asked, how often it was opened or come back to, in which part of the day (eight parts of three hours, kept for two weeks), the app's version, when the free allowance ran out, and how many
  sign-in links were emailed. **Numbers only**: never which record, list or page, and never the email address a link went to. What is not saved yet waits on the person's own
  device (never on a shared or public computer) and is wiped at sign-out.
  Since 30 Dec 2026 also **how often everything was downloaded again, and why**, as numbers only, for one of eight reasons: viewing as someone else, a shared or public computer, another account on the device,
  signing in again, a changed role, 14 days since the last time, a copy on the device that looked wrong, a new device or cleared browser. Administrators and Pastors can see these for each person by name, to find out
  what uses up the free allowance; they do show who signed out, changed phones or used View as. To tell signing in again from another account, signing out leaves on the device a word and **two characters worked out from the
  email address**: they fit about one address in 1,300, so they name nobody, are never left on a shared or public computer, and go at the next sign-in.
- **Purpose and basis:** so the church can see who hasn't started using Church & Trellis and help or invite them, notice people
  who were using it and stopped (a possible pastoral need), know which parts are worth improving, and tell whether people need to
  update, and – for database use – so the church can see whether Google's free allowance is enough and what to do when it isn't. The church's legitimate interest in running its ministry and looking after its people, as for the rest of the church
  record. The Rector decided (25 Nov 2026) that there is no switch to opt out; it is explained in Help and should be in the privacy notice.
- **Who sees it:** Administrators and Pastors only, on the Usage page and – as a level from **Not on the app yet** to **Power user** –
  on a person's page. That level is worked out on their own device from the counts; it is not stored. Roster coordinators, Children's
  ministry and members cannot read anyone's record (the database rules); each person's own app may read and add to their own record only.
  The page shows names only in **On right now**, **How much people use it**, **Church Partners not on the app yet** and **See the names**
  (everyone on the app, by name, with no email or cell number – open the person's page for those), and in **Database use** → **Whose app reads the most**, which is about how the app is used on a device, not about the person; the counts for each part never say who.
  Looking at **See the names** is written to the audit log.
- **How long:** each record holds 35 days of counts; older days are dropped every time it is written. The record is deleted with the
  person (delete on request, or Privacy → Retention after they leave).
- **Gentle on data:** at most one small write every 4 minutes while the app is open and on screen, and none while it is put away,
  offline, in the demo, or while an Administrator is viewing as someone else. The Usage page fetches the records only when it is opened.
- **Not used for anything else:** nothing is sent to anyone automatically because of these numbers, and nothing goes to a third party.

## Petty cash (stage 1: rules and data, 0.126.1; offline spends 0.129.0; month end rules 0.129.1; transfers and the per-tin own-spend switch 0.131.0; messages and names 0.134.0; `js/petty.js`, `firestore.rules` "Petty cash", `docs/PETTY-CASH-PLAN.md`)
- **What is kept:** tins (`pettyTins`: a name, who may use it, the float and the cash in it) and entries (`pettyEntries`: each spend
  or top-up – amount, what it was for, category, date, who spent it, who approved it, who sent it back or voided it and why, a lost
  slip's reason); each spend's **slip photo** (`pettySlips`, a small picture apart from the entry); and, at month end, each month's
  **cash count** (`pettyMonths`: what was expected and counted, who closed it and who confirmed it, the reason for any difference) with
  its **adjustment** (a shortage or surplus, as an entry); and **transfers** between tins (stage 3: from which tin to which, the amount,
  why, who recorded and who approved it). No bank details, card numbers or account numbers are ever kept.
- **Transfers** hold nothing about a person beyond the ids of the Keeper or Administrator who recorded it and those who approved it;
  they are seen by Keepers, Administrators and the Council only (the people who use either tin see the tin's total, not the transfer).
  They are never kept on a phone to send later: they need a connection.
- **Offline:** a person's own spend made without a signal (with its slip photo) waits in their own browser's storage until it is sent,
  under their sign-in only; it is never kept on a shared or public computer and is wiped at sign-out.
- **Purpose and basis:** to account for the church's cash – what is in each tin, what went out, who took it and why. Keeping proper
  financial records is a legal obligation (tax and the church's own accounts), and staff use petty cash as part of their work: no
  consent is needed, but the privacy notice should mention it.
- **Who sees it (enforced by the database rules):** the petty cash Keepers (the church secretary to begin with), Administrators and
  Council members (the Treasurer is on the Council) see every tin, entry and slip – the Council read only, apart from the second
  approval of spends over the level. Everyone else who uses a tin sees that tin and **their own** entries and slips only, not other
  people's on a shared tin. Members and attendees see nothing. Month counts are seen only by Keepers, Administrators and the Council.
- **Slip photos** can show a name, a till's card slip or the last digits of a card. Staff are told (Help, and on the form) **never to
  photograph a full card number**, and to cover anything private on the slip. A slip can be changed only until it is sent for
  approval, so the photo approved is the one kept.
- **How long:** as long as the church keeps its financial records – **at least five years** by default (`settings.pettyKeepYears`; the
  Treasurer or auditor confirms). Entries are never deleted by anyone (a mistake is voided with a reason); only a person's own draft
  can be thrown away.
- **Names on the records (0.134.0, `pettyNames/{personId}`: a name only):** the entries carry only person ids, and a Council member who
  isn't on the staff can't read the people list – nor can anyone, once a person has left and been removed. So that the Keepers,
  Administrators and Council can always see who spent, approved, closed or confirmed (an auditor will ask), the name is kept with the
  petty cash records: each person writes their own when they use Petty cash, and a Keeper or Administrator writes the names of the
  people on the records whom they can see. Read only by the Keepers, Administrators and Council members (and each person their own);
  only an Administrator can remove one. **Purpose and basis:** the same financial record as the entries (a legal obligation: a record
  of cash paid out says to whom).
- **Second approvers (`settings.pettyApprovers`):** the person ids (no names or contact details) of the Administrators and Council
  members, kept in the church settings by the Administrators' app so a Keeper who isn't on the staff can ask them for a second
  approval. Every signed-in person can read the settings; who is an Administrator or on the Council isn't private within the church.
- **When someone asks to be deleted:** their petty cash entries stay, and so does their name kept with them (`pettyNames`), because
  the law requires the financial record (POPIA s14 and s15: kept for as long as another law requires – five years by default). Once
  the records they appear on are past that time, an Administrator removes the name (not automatic yet – on the roadmap).
- **Messages (0.134.0, `messages/{id}` with about `petty`):** Petty cash tells people what concerns them – the Keepers that a spend is
  waiting, a second approver that one is needed, the spender that it was approved, sent back or paid back, the Keepers and
  Administrators that a tin is low. Each message goes to **one** person who may already see that entry. The message itself holds only a title ("A petty cash spend is waiting for you") and which entry or tin it is about –
  no amount, no description, no names – because Administrators and Pastors can read every message and Pastors don't see petty
  cash. The amount, what it was for and who spent it are shown only when the reader, who may see that entry, opens Messages. Never
  the slip photo. **Purpose and basis:** the same as the entries. From 0.158.5 (one shape for notes, step 2a) the reader's own phone also
  works each of these notes out from the entry or tin it already holds – nothing new is kept, and nobody gets a note about an entry their
  phone may not load. From 0.159.4 (step 2b) they are no longer written or kept in the database (the database refuses them); notes
  stored before stay until deleted, like any message. Read or not, for a worked-out note, is kept on that phone only (record
  numbers), and cleared at sign-out.
- **Reports (0.133.0):** Keepers, Administrators and Council members – the same people who already see every entry – can print or
  download a report, which names who spent what. Each print and download goes to the audit log. A printed or downloaded copy is
  outside the app: keep it with the church's financial records.
- **Accountability:** each entry records who approved it (so the Council can see own-spend approvals and lost slips); changes to tins
  and to the petty cash settings go to the audit log, and so do closing and confirming a month, each transfer between tins (recorded,
  approved, voided) and each tin's own-spend choice. A closed month can't be changed. Petty cash is not in Version history: an entry
  can't be changed once sent and carries its own record of who did what.

## Version history and Undo (0.119.0; `js/history.js`, `js/history-ui.js`, `js/store.js`)
- **What is kept (`history/{id}`):** each time someone changes, adds or deletes a person, household, group, service, position, team,
  Leadership group, event, library book or Midweek study, an earlier version of that record: the record as it was and as it
  became, which fields changed, when, and who made the change. **Never** medical notes, the photo, the ID number or a PIN; pastoral
  and office notes are separate records and are not versioned.
- **Purpose and basis:** putting right mistakes (POPIA s16, quality of information) – the church's legitimate interest in keeping
  its records accurate.
- **Who sees it:** Administrators and Pastors only (Version history on a person's page). A version is written by the person who made
  the change, and only for records the rules let them change (roster coordinators: services, positions and teams; a member: their own
  record). Nobody else can read it.
- **How long:** 90 days, and at most the newest 50 versions of one record; an Administrator's app clears out older ones once a day.
  When someone's information is deleted, the versions of their own record go, and so do the versions of other records (groups, leadership groups, events,
  Midweek Group links, their own household) that carry their name; the deletion keeps no version of what it changes. Other versions stay, also those that hold only their
  record number ("Deleted person") and those of a change they made themselves, which say who made it, as the audit log does.
- **Undo** works only on the device that made the change (the last 20 changes, for 30 minutes) and keeps nothing extra. A Service plan has no Undo. Putting a
  version back, and every Undo, is written in the audit log.

## Asking to be deleted, from Me (`js/my-privacy.js`; `tests/app/privacy.js`)
- **What:** Me → My details → **My information** names the Information Officer (name, email and phone from Settings, shown to everyone who signs in) and lets an adult
  tap **Ask for my information to be deleted**. Purpose: to make the right in POPIA s24 easy to use; basis: the person asks.
- **A request by itself deletes nothing.** The window says so, that the church office will contact them, within how many days the law wants an answer, and what the church
  must keep (in short, the table below). An Administrator answers it and only an Administrator deletes.
- **What is kept:** a `detailChanges` record with the id `del_` + the person's record number: whose it is, a few words if they wrote any, Sent or Received (`waiting`,
  `checked`), and when. The id is the mark: it is never shown or counted among the changes to family details.
- **Who sees it:** the person, anyone on their own sign-in, and those who check changes (Administrators, and Pastors with the tick for changes) – database rules. No other member can see who
  asked. Someone on a shared sign-in can ask only for the people on it. On a child's own page there is no button: a line to speak to the church office with a parent or guardian.
- **Privacy → Requests → Asked in the app:** **Log this request** makes the usual entry in the requests register, received on the day they asked, due by the law's days, with
  their words as its note, and the person reads **Received**. A To do line counts those not yet logged.
- **Withdraw** removes the request at any time before the deletion. If it was already logged, the register says so and the button to delete is not offered there.
- **How long:** the request goes with the deletion, or when the logged request is marked as done; the register then keeps the date, the kind and that it was done. On a
  deletion their words are taken off the register too. Asking, withdrawing and logging are in the audit log.
- **Online only:** without a connection the button is off and says why. In "View as" nothing is sent.

## A request to be deleted: what goes and what stays (`js/mod-privacy.js` `erase`; `tests/app/privacy.js`)
- **Where:** Privacy → Requests → **Delete their information** (a logged request), Privacy → Retention, and People → Bin
  (**Delete forever**, and the Bin emptying itself after 30 days). **Only an Administrator** may start it, on every road (the owner, 24 and 25 Dec 2026): a Pastor with the Privacy tick still logs requests, exports and marks them
  as done, and reads that an Administrator deletes. A Pastor who may use the Bin moves people to it and restores
  them, and reads the same. Import's **Remove everyone brought in from Elvanto** is for Administrators only too (28 Dec 2026). The database says so as well
  (`firestore.rules` people): only an Administrator's app removes a person's record or marks it as deleted, except that a Pastor who may use the Bin can still remove
  a record that was last saved within the hour, which is what **Undo** of somebody they have just added needs (the hour counts from the last save, not from when the person was added). A deletion can't be undone: no Undo is offered (the deletion clears the whole Undo list of that
  device) and no earlier version of their own record is kept.
- **Run again:** should a part of it stop, the other parts still run, the window afterwards names what was left, and **Run the deletion again** is offered there and on the
  request while it is open. It finds everything by the person's record number, so it takes nothing of anyone else. A household that could not be deleted stays on their
  record until then.
- **From the Bin:** the same deletion. For someone who never served or took leave their record itself goes too, as the very last step: the database takes the name off their
  messages only while that record says it was deleted. Just before, the app looks once more whether they served or took leave after all, and waits for the rosters and both
  leave lists to answer; without an answer the record stays, marked as not finished. When something is left, the window opens as on the Privacy page; the Bin emptying itself shows nothing and tries again
  at an Administrator's next sign-in, 5 times at most (counted in the mark below); after that it is only listed.
- **Not finished:** until everything is done, the "Deleted person" record carries a mark (`erasure`: that something stopped or waits for somebody else, and whether it came
  from the Bin; nothing about the person). Privacy → Retention lists those records with **Run the deletion again**, also when there was no request,
  and a line under To do on Administrators' Home leads there. The mark goes when all is done.
- **Many messages:** when messages sent times people they went to is above 10,000, a line before the deletion says that many phones will download them again, so that it is
  best done in the evening. Counted on the Administrator's own device.
- **Basis:** a person may ask for their information to be deleted (POPIA s24; other countries' laws alike). What stays, stays because another law needs it,
  because it is about someone else, or without the name. **This table is made from a test** that puts one made-up person into every list the app
  keeps, deletes them, and looks for their record number, name, email, number and address: a change to one changes the other. *Without the name* means that only
  the record number is left, which reads "Deleted person" everywhere.
- **Before:** for someone on the staff the screen says that employment records must be kept for some years (check with whoever does the church's books), and how many
  library items are still out in their name. Warnings, never a block. **After:** it lists what is still to do by hand: their sign-in account, paper copies and downloads,
  what only a keeper or an event organiser may remove here, a job in Settings that needs someone new, that messages they sent stay as from "Deleted person", parts of the app that are switched
  off and so were not looked at, and an instruction about collecting a child that stays. It says that everything is deleted only when no part was refused.

| List | What happens | Why |
|---|---|---|
| Name, contact details, birthday, address, photo, ID number, medical notes, office notes, pastoral notes | Deleted. Their record becomes "Deleted person"; of the staff details only the category and start date stay | Nothing else is needed for the church's figures |
| Directory entry, names lists, app access (the access list, unused sign-in codes) | Deleted; an email address someone else also signs in with keeps working for them. A husband's or wife's own entry loses the name at once | |
| Consents, guardians and who may collect them, days away, how they serve, offers and requests, **the record that they stopped serving or were taken off a position**, reasons for not coming, requests to join a Midweek Group, applications, changes asked for, translation suggestions, reminder choices, app use, **the phones and computers they switched notifications on for** (and those three switches) | Deleted | |
| "Must not collect" on **someone else's child** that names them | **Stays, with the name** and the church's note, without their record number | It protects the child (the owner, 24 Dec 2026). Children's ministry removes it when it is no longer needed |
| Earlier versions of their record (Version history) | Deleted, and the deletion makes none | |
| Earlier versions of other records that carry their name (groups, leadership groups, serving groups, teams, events, Midweek Group links) and of the household that is deleted | Deleted; the deletion makes none. Versions without their name stay | A version can't be read or put back with their name in it |
| Messages they sent | Stay, as from "Deleted person"; a subject that holds their name has those words there instead. What the message says stays, until the message goes two years after it was sent ("Messages inside the app") | They went to other people too |
| Care Groups, Midweek Groups (with the card they shared there), leadership groups ("Served before" and the Council's list of certificates still to give too), message groups, church groups, serving groups, teams, Keep apart groups, private requests, department leaders (also since when they led) | They are taken out, with their name; the group goes on | The group belongs to the others |
| A household nobody else is or was in | Deleted | It carries their surname |
| Rosters: places from today on; what they were to lead in a coming service's plan | Deleted; the plan's item stays, with nobody named. "I've practised it" goes from past places too | |
| Songs: the key they sing a song in | Taken off every song | It is about nobody else |
| Rosters: past places and service plans, who served together, who could have taken a place | Past places stay without the name; they come off every list of who could take someone's place, or be asked next | Other people's rosters and the church's figures |
| Leave and leave adjustments; leave already sent to Elvanto | Stay without the name, with the dates, the kind and the reason as recorded | Employment records |
| Library loans | Stay without the name and number | The item's history, and what is still out |
| Library reviews | Deleted with their stars. From the Bin: they stay, without the name | They asked; from the Bin nobody asked |
| Community board notices and Marketplace listings (with photos) | Their own are deleted. A notice of someone else that they approved as a keeper keeps their first name until it goes | It is someone else's notice, and goes with it ("Community board and Marketplace") |
| Events: coming ones | Taken off every sign-up; others on the same sign-up stay on it | |
| Events: past sign-ups; events they put up; links they posted for a Midweek Group | Stay without the name and email address. Sign-ups go 30 days after the event, events and links after a year | The church's event |
| Petty cash entries, months and wallets, and the name kept with them | Stay as recorded | Financial records, five years by default ("Petty cash") |
| Pastoral care about them | The entry, its timetable and small list record are deleted; a pastor's app removes the visits, notes and needs. **What a pastor holds for safeguarding stays** until a pastor releases it | Protecting others ("Pastoral care and visits") |
| Visits they made to someone else | Stay without the name | The other person's care |
| Archive documents that are about them or name them | Stay | The church's own records: decided by hand |
| Emails to a group | Their address goes from every email that still waits, and from the list of who may be emailed. An email they sent themselves keeps their name, and one that could not reach them their record number, until it goes after 90 days | Who sent it; what the office must still put right ("Group email") |
| The audit log | Stays | The record of who did what; it can't be edited |
| The request itself | Stays without the name: the date, the kind, done | Proof that the church answered |
| Someone else's record that points to them (a child's consent they gave, a spouse) and jobs in Settings (librarian, keeper…) | Stays without the name | It is about someone else; an Administrator chooses who has the job next |

- **Who recorded something keeps their name there:** where the person, as staff, recorded a consent, decided leave or wrote a pastoral or office note about someone else,
  that record keeps their name as who did it, as the audit log does; it goes when that record goes.
- **The name on messages:** the database lets nobody change a message once sent, with one exception: an Administrator's app may put "Deleted person" where the sender's name
  stood (the name box, and the same words in the subject), and only when the sender's own record says it was deleted. It can't change what a message says, who sent it or who it
  went to. The app asks for the messages that person sent, never for everyone's.
- **Not removed yet, known and on the list:** (1) *what a message says* – words that name them, in their own or someone else's message, and a message only to them, which names
  them as the one it went to: an Administrator or Pastor can delete one; (2) *a change they made themselves* to another record: its version says who made it, for at most 90 days,
  to Administrators and Pastors only; (3) *the communion round's list* (name and address), *"Someone is unwell" reports* that
  name them, and, for a pastoral visitor, their own monthly returns (without the name); (4) a part of the app that is switched off (Community board, Marketplace, Events, Midweek Groups): its records
  aren't on the Administrator's device, so switch it on first, or switch it on and run the deletion again; the window names such parts.
- **Outside Church & Trellis's reach:** the sign-in account in Firebase (Authentication → Users: an email address and a Google name) – an Administrator deletes it there;
  paper copies and downloads; Elvanto, for a church that still uses it: the robot's nightly list of names comes from there, and an import would bring the person back.

## Help: ask a question (0.111.0; `js/help.js`, `js/mod-help.js`)
- **Purpose:** so anyone can get a plain answer about using Church & Trellis without phoning the office. For everyone who is signed in.
- **What is read:** the help pages in `docs/help/` – public text written for the church, no church data (the repository is public).
- **What goes to the AI (Google's Gemini, through the church's own Firebase project; the same AI switch as Ask in your own
  words – nothing is sent unless an Administrator switched it on):** the question as typed or said (at most 300 characters), the
  few help pages that match it, the person's kind of access (e.g. "Church Partner"), the church's own words for roles, and the
  language they use. **Never** anyone's records, names from the church, households, contact details or the person's own details.
  The question is written by the person: if they type a name or a private matter into it, that goes to Google too, so the
  screen says **please don't type private matters**. On the free Gemini tier Google may use what is sent to improve its products;
  the Information Officer should agree to this and the privacy notice should say it (see `docs/AI-SEARCH-SETUP.md`, step 1).
- **What is kept:** nothing. The question and the answer stay on the screen only: they are not saved, not logged, and not
  shared. (The robot's log and the audit log never see them.)
- **Accuracy:** the AI may only use the pages it is given, and Church & Trellis shows an AI answer only if it names help pages
  that were really sent; the pages are shown under the answer so the person can check. Wrong or missing answers are put right
  by changing the help pages (`docs/help/`).
- **Limits:** at most 12 questions to the AI in ten minutes from one device, so the free allowance lasts; after that, and when
  the AI can't be reached or is switched off, the matching help pages are shown as they are.

## Suggestions for better translations
- When someone suggests better wording (Translations), Church & Trellis keeps the suggestion with their name and person ID, so the
  checker can thank them or ask what they meant. Purpose: improving the app's wording; basis: the person sends it themselves.
- Who sees it: the person, the checkers of that language, and Administrators (database rules, tested). It holds no other
  personal information. The person can take back a suggestion that is still waiting; it is included in "export everything
  held about a person" and deleted when someone's information is deleted. Approved wording itself holds no names.

## Other countries
Church & Trellis's privacy pages follow the church's country (Settings → Country): POPIA in South Africa, the GDPR in Europe
(with each country's data protection authority), UK GDPR, and other countries' laws where listed (`js/privacy-law.js`).
This document describes POPIA; churches elsewhere should check the same points against their own law.

## Other POPIA points covered
- **Direct marketing by email/SMS (s69):** only to people with consent for that channel. Every group email says who sent it and how to reach them, and ends with a link that stops the emails in one tap, without signing in ("Group email" below); reminders by SMS: "Roster reminders" below.
- **Cross-border transfers (s72):** the church's data (Firestore) is stored in Johannesburg. **Sign-in accounts** (the email addresses of people given access, and their Google name) are kept by Firebase Authentication on Google's global servers – the privacy notice should say so. Any other overseas service (e.g. an SMS gateway) is also listed in the privacy notice.
- **Recording consent for many people at once** (Advanced search → Change selected…, Administrators only): only for answers
  the church really has (e.g. a stack of connect cards). Each person gets their own consent record – the answer, today's date,
  how it was given (required) and who recorded it – and the old answer is kept, marked as replaced; children are left out
  (their parent or guardian answers). Every record is in the audit log, and it can be undone straight away.
- **Download only what changed (from 0.128.2):** the big lists' records carry the server's time of their last change (`_at`), and a
  deleted record leaves `gone/{list}~{id}` with only the list's name, the record's id and the time – nothing about the person, so
  any signed-in person may read it (turns, people and the like: the staff only); cleared after 90 days. One exception (0.139.2): a turn a team leader takes
  someone off, see "Rostering" below. Each device notes per list the newest change time it has seen, how many
  records it had, when it last loaded the whole list and which ids were deleted (no content), next to the offline copy and wiped with it at
  sign-out; on a shared sign-in, one such note for each person who used it there. It also notes whose photo it holds and which version
  (ids and versions only), kept and wiped the same way, never on a shared or public computer. Who may see what is unchanged. Someone who
  withdraws from the church directory is not shown from another device's copy once that device has reached the database, and their photo is
  not taken from it either (`docs/ARCHITECTURE.md`, "Download only what changed").
- **Data on devices (offline copy, from 0.30.0):** so that Church & Trellis opens without the internet, it keeps a copy on the phone or
  computer of what the signed-in person may see (Firebase's offline copy in the browser's storage, `js/store.js`) – nothing more
  than they could see by opening Church & Trellis there while signed in. Safeguards: the copy is **wiped when they sign out**, when an
  Administrator takes their access away (the next time the device is online), and before anyone else signs in on that device;
  offline, only everyday changes may wait on the device (from 0.127.0, `docs/OFFLINE-SAVING-PLAN.md`: away dates, a person's own answer to a
  schedule or yes to taking someone's place, messages, their own leave requests, event sign-ups, their own details, their own petty cash spend, a pastoral visit,
  their notification switches). From 25 Dec 2026 nothing else can: changes of the roster, approving leave, leave settings, access, consents and the rest of
  the plan's "What never waits" are refused without a signal, and are not left in Firebase's own queue either (`Offline.rides`, `Offline.NEVER`). What waits is kept in the browser's storage for that sign-in only,
  sent box by box when back online (a box someone else changed meanwhile is never overwritten without the person choosing), checked
  by the same database rules, and wiped at sign-out. Roster changes made after publishing that nobody has been told about yet (from
  0.139.1: record ids only, no names) are kept the same way, until Send updates or Don’t tell them.
  **A correction noted with no signal** (Dec 2026, step O3b): where there is no signal an Administrator or a Pastor can note another person's new mobile number, address or the name
  they are known by. The note (the record's id, the changed boxes with what they said before, and the time; no name, never an email address) is kept on that staff member's own device
  until they tap Save or Throw away, for **30 days at most**. Purpose: keeping contact details right; nothing new is collected, and the record itself changes only by the ordinary save, with its
  audit line and version. It is seen only by the person who noted it, never kept or shown on a shared or public computer or in View as, and is wiped at sign-out, before anyone else signs in, by the
  shared-computer tick, when that person's information is deleted on the device, and at the next look at Home once they are no longer an Administrator or a Pastor. A **shared or public computer** ticked at sign-in keeps no copy at all. Phones' own screen lock and encryption protect it
  further. Remind people to sign out on shared computers (a copy left by another Church & Trellis tab still open is wiped at the next
  sign-in). Viewing sensitive information offline is still audit-logged: the entry is sent when the device is next online
  (it is lost if they sign out before that).
- **Information Officer registration:** the church registers its Information Officer with the Information Regulator (outside the app; recorded in Settings).

## What the church must do outside the app
1. Appoint and register the Information Officer.
2. Approve the privacy notice and consent wording.
3. Decide the retention period (e.g. 24 months of inactivity).
4. Train people with Pastor / Children's ministry access.
5. Sign an operator agreement with the hosting provider (s21): accept Google's data processing terms for the Firebase project (see `FIREBASE-SETUP.md`).
6. Decide who gets which access, and review the access list (People → App access) every few months.
- Add a sentence to the privacy notice (Privacy → Privacy notice) saying that Church & Trellis notes when each person opens it, which parts, and how much their app uses the database (numbers only), for Administrators and Pastors only, kept for 35 days (see "How Church & Trellis is used").

## Shared sign-in (one email address for a couple)
- Several people with one email address share one sign-in and choose who they are after signing in. Whoever reads that inbox
  can act as any of them, so the rules allow what any of them may do – no more than they could do before by signing in with
  the shared address. Church & Trellis says so on Edit details; staff roles (Administrator, Pastor) on a shared address are best
  avoided, and only an Administrator can set them up. Switching is written in the history log.

## Prayer cards (Subscription → Our prayer card)
Purpose: other churches pray for this church. It is about the church, never its people: a photo, a town and two prayer
points. A photo with recognisable people is only shown once an Administrator ticks that everyone in it agreed (`photoOk`).
Prayer points are checked as they're typed for phone numbers, email addresses, links and @names, with a reminder to pray
for things rather than people by name. Churches in countries where Christians face danger start hidden (no name, town,
country or photo). Kept in `settings.prayerCard` (readable by everyone signed in to the church, as all settings are);
changes are written to the audit log. Shared with other churches only through Church & Trellis's office, and only when an
Administrator taps Send (next section).
**Earlier cards (from 23 Dec 2026, for every church, whether or not the prayer circle is switched on):** each card the church makes is
kept in the church's own database (`settings/prayerCards`): its words (town or area, prayer points), whether it was hidden, whether the church asked for help with
paying, whether there was a photo – never the old photo itself – the day, and who saved it (left empty when that isn't known). Purpose:
so the church can look back, and give thanks, on what it asked others to pray for. Kept **for ever, by the owner's decision of 21 Dec
2026**; an Administrator can delete it. Only Administrators, and Pastors with the "settings" tick, add to it or are given it by the app;
like all settings, the record itself could be read by anyone signed in to the church. It goes to nobody outside the church.
**Answers to prayer (from 23 Dec 2026; page `#/support/answers`, switch `Coffee.REVIEW_LIVE`):** in June and December the church is
asked which of its own prayer points were answered. An answer is kept with the card it belongs to, in the same record and as long: for each
prayer point "yes", "partly", "still praying" or left blank, a thank-you line of at most 160 characters, the day, and who answered. Purpose: giving
thanks. It is about the church's prayer points, not a person; the page reminds people to pray for things, not people by name. **Who reads it:** the
app gives it only to Administrators and Pastors with the "settings" tick, but, like all settings, the record itself could be read by anyone
signed in to the church. Nothing is shared with other churches unless the church ticks it, which is not switched on yet ("Answers shared with the
churches that prayed", below). The reminder ("Answers to prayer") is worked out on the
phone of the one who wrote the card (else the Senior Pastor, else the Administrators), is never stored, and holds no prayer point and no name.
The audit log says only that the church looked back. The phone keeps which round it looked at, when, whether it is done and the record number
of who wrote the newest card – never a prayer point; never on a shared or public computer; wiped at sign-out with the other worked-out notes.

### The prayer circle through Church & Trellis's office (0.160.10, built but switched off until the owner says go – `Coffee.CIRCLE_LIVE`; `js/office.js`, `office/firestore.rules`, `office/circle-rules.js`, `robot/office.js`, `docs/architecture/handover/prayer-cards-office-design.md`)
- **What is shared:** the church's prayer card as other churches see it – a photo, the town or area, two prayer points, the wide
  region, a spot on the map to about 1 km if the church agreed, and whether it has asked for help with its subscription. Nothing
  about its people, except people who can be recognised in a photo and agreed to it (the existing tick, `photoOk`). A hidden church
  sends only its wide region and its prayer points – no name, town, country, photo or map spot – and other churches never receive
  its project id (cards carry a circle id the office makes instead).
- **Purpose:** churches praying for one another. **Basis:** the church's own choice – an Administrator, or a Pastor with the "settings" tick, taps Send after seeing
  exactly what goes. Nothing is ever sent without that tap, even for a church that already has a card.
- **Where:** in the office: the card waiting to be checked (`cards/`), the last card the owner checked and the church's circle id
  (`approved/`), what the church was told (`cardChecks/`), and which cards each church has been shown – ids and dates only
  (`rounds/`). In other churches' databases: this week's and next week's card for that church (`settings/circle`). In the church's
  own database: its history of cards (`settings/prayerCards` – the words, whether there was a photo, and who saved it; never old
  photos) and the copy of the cards it was given.
- **How long:** in the office, while the church is in the circle – the old card is replaced by each new one; the office keeps at most
  the current and the last checked photo. In the church's own database the history is kept **for ever, by the owner's decision of
  21 Dec 2026**; it belongs to the church, and an Administrator can delete it.
- **Access:** only the Google account that registered the church with the office may send or change its card, and only Church &
  Trellis's owner checks it (he looks at every card and every photo before it goes out, and sees which church sent it – the office
  already holds every registered church's name, country and address, which is why the owner's Google account must use two-step
  sign-in). While a church has a card in the office, no other account can take over its registration. Another church fetches only its own weekly record, by a 32-character key nobody can guess, and can list nothing. The
  history and the copy are readable by everyone signed in to the church (as all settings are) but shown only to Administrators and
  Pastors. Administrators, and Pastors with the "settings" tick, write the history (nobody else can send the card, take it out or put it
  back); only an Administrator's app writes the copy, and only an Administrator can delete either. All of them sign in to the office with
  the church's one registered Google account. Members' phones never talk to the office. Signing out of
  the church (or having access removed, or ticking the shared-computer box) signs that device out of the office too. The office robot's public log shows counts only.
- **Removing a card:** an Administrator, or a Pastor with the "settings" tick, turns on **Take our card out of the circle** → it stops going out within a day, without
  waiting for anyone. Going hidden or removing the photo also takes effect within a day. To have the card deleted from the office as
  well, the church writes to Church & Trellis; the owner deletes its `cards`, `approved` and `cardChecks` records. Copies in other
  churches' databases are replaced within the week.
- **Who is responsible:** Church & Trellis's owner for what is in the office; each church for its own history.

**Answers shared with the churches that prayed** (Dec 2026, built but switched off – `Coffee.THANKS_LIVE`, which also needs `Coffee.CIRCLE_LIVE`;
`docs/architecture/handover/prayer-cards-thanks-design.md`)
- **What is shared:** for an answer the church ticks – the prayer request as it stood on the card, whether it was answered or partly
  answered, a thank-you line of at most 160 characters, and the days of the cards the request was on (those stay in the office). With the
  church's name and town only for churches that had already seen them with that request; never for a hidden church. No photo, no map spot.
  Nothing about a person: the screen says not to name anyone or to share one person's health or troubles in a way that shows who they are,
  phone numbers, email addresses, links and @names are refused, and the owner reads every answer before it goes out.
- **Purpose:** giving thanks together with those who prayed. **Basis:** the church's own choice, answer by answer – someone who may change
  the card ticks it after seeing exactly what goes, and the church's registered account taps Send.
- **Where and how long:** in the office, `thanks/` – while it waits and for five weeks after it went out (200 days at most if it never went
  out), then deleted by the robot. In the robot's own record, `rounds/`: which card each church was shown each week (a circle id, the card's
  date, hidden or not) for 80 weeks, and which answers it was given for 30 weeks – ids and dates, no words. In the receiving churches'
  databases, `settings/circleThanks`: shown for four weeks, replaced by each new copy, never kept. In the church's own history: the answer, that it
  was shared, when, by whom it was sent and with how many churches – for ever, like the history itself; which of its cards went to the office,
  and which of those with its name (days only).
- **On the device** of the one who sends: where each answer stood when the office was asked that day (a fingerprint, never a word of it, and not
  the owner's reason) – never on a shared or public computer; wiped at sign-out with the other worked-out notes.
- **Access:** only the Google account that registered the church sends an answer or takes it back; only Church & Trellis's owner checks it, and
  he sees which church sent it. A receiving church gets answers only for requests it was given to pray for, inside its own weekly record
  (fetched by its 32-character key), and no id of the sending church. Like all settings, its copy can be read by everyone signed in to that
  church, which is meant. Members' phones never talk to the office. The robot's public log shows counts only, and the church's own audit log says
  only that answers were shared or taken back.
- **Taking it back:** untick the answer – it is gone from the office at once (on the registered account's device) and from other churches
  within a day or so. Going hidden, taking the card out of the circle or having it removed takes the church's answers down at the robot's
  next run, without waiting for anyone.
- **Who is responsible:** Church & Trellis's owner for what is in the office; each church for its own history.
- Health and other news about a person is special personal information. The rule "nobody who can be worked out" is what keeps an answer
  from being that. *Not legal advice – one more question for the lawyer who reads the terms page (RISKS.md R8).*

- South Africa's POPIA also protects information about organisations, so a church's card counts as information about the church.
  That is covered by the church's own consent and the removal route above. *Not legal advice – worth one question to the lawyer who
  reads the terms page (`docs/architecture/RISKS.md` R8).*

### Where the church is (Settings → General, `settings.location`, `js/church-place.js`)
Purpose: so churches that pray for each other know each other's place and area, including small rural churches with no street address. It is about the
church, not a person: a latitude and longitude of where the church meets (not anyone's home), the area OpenStreetMap names for it (no street), the day it was
checked, and – if the church chooses – that it is kept from other churches, since when and for which of two safety reasons. Third party: when the church saves
the spot, its numbers (and the device's internet address and browser) go to OpenStreetMap's public Nominatim service to find the area; nothing about anyone else
is sent, and nothing is sent if the church never saves one. Access: stored with the other church settings (readable by everyone signed in to the church,
changed by Administrators, and by Pastors who may change settings); changes are written to the audit log. The map shown in the app for the church to confirm the pin (`embedUrl`) is also an OpenStreetMap view: the device loads map tiles from OpenStreetMap, which sees the device's internet address and the spot, and nothing else about the church. Other churches are only ever shown the spot rounded
to two decimals (about 1 km) on the prayer card, never the exact numbers, and **never** when the church keeps its location – or its whole prayer card –
hidden. Keeping it hidden is a deliberate choice (a reason is asked for), reviewed every 90 days, and switching it off needs no questions. As with the prayer
card, sharing with other churches starts only once Church & Trellis's office exists.

## Service plan (Dec 2026; `js/order.js`, `js/mod-order.js`)
- **The note on an item** of a service's plan is free text for the people serving. Everyone serving at that service can read it, and so can those who plan.
  From everyone else it is hidden **by the screens only**, as are drafts and the items for the team: the database lets everyone signed in read
  a service. So nothing private belongs in a note; the box says so where it is typed, and so does Help.
- **The notes in Messages** about a plan (that it is ready, what changed, "Have you practised …?") are worked out on the phone of the person who serves, from the
  roster and the service it already holds (`Notes.order`). Nothing is written, and nobody else hears that a reader was asked. They never repeat a note on an item.
- **The key a singer sings a song in** (`songs/{page}`, a song's `keys`: a record number and a key such as "A"; `js/songs.js`). The only personal information in the song
  library. Purpose: the right key is offered when that person leads the song. Written by Administrators, Pastors, Roster coordinators and the service planners. The
  database lets everyone signed in read the songs; the screens (Service plan → Songs) show them only to the planners and to whoever holds a position in a department the church
  marks as music (Set up → Music departments), who see each singer’s name beside their key where their device may show that name. Kept until someone takes it off
  or the person is deleted (then it goes from every song: `Store.songKeysWithout`). No earlier versions are kept. **Export their data** on a person’s
  page lists each song that holds a key for them, by title and key. A device that opened the songs keeps them in its own copy of the
  database for use without a connection, and that copy goes at sign-out; on a shared or public computer nothing is kept.
- **The slides** (`robot/service-slides.js`, only when the church sets it up): the titles, song words and Bible references of a plan that was sent go into a Google Slides file in the
  church's own Google account, whose sharing the church decides. Never a note, who leads, or an item for the team; a name only if someone typed it into an item's title. The robot's public log holds counts only.

## Group email (Dec 2026; `js/mailout.js`, `js/store.js` "email to a group", `robot/mail-out.js`, `firestore.rules` mailOut, mailRoll and consents)
Email from the church to a group of its people. Switched on on 29 Dec 2026, after the link that stops the emails had been tried on the church's own database.

- **Purpose and basis.** Keeping in touch with people who asked for it. The basis is each person's own consent (s11(1)(a), s69): **Email**, or for the weekly
  notices the choice "Weekly Church Notices (via Email)". It is checked again for every send, never once and for all.
- **The weekly notices.** An email to those who chose "Weekly Church Notices (via Email)", with a stop link of its own that stops the weekly notices only; a Message to those who chose them in the app. The last 8 are kept in the church's settings (`settings.notices`) and shown under Library → Archives to everyone who signs in: they hold the church's own words only, so no personal information is to be typed into them that everyone may not read.
- **Follow up a message.** The sender of a group message may email it to those who have not opened it: worked out on their phone from the message's own "read by" list, and sent only to those who agreed to Email.
- **Who may send.** Administrators and Pastors to any group; Roster coordinators only to people who serve: everyone who serves, one department, one position or one team.
- **What a Roster coordinator's app is told, so that it can work out who gets the email.** "Administrators' and Pastors' apps keep one list (`mailRoll/all`) of the
  people who may be emailed: adults who agreed to Email, have not died or left, and have a working address. For each it holds the number of their line in the consent
  register, that line's stop key, and their email address. It says nothing about anyone who is not on it, and never why. Roster coordinators' apps read it; they
  already hold every person's name and email address. Members, Children's ministry and the robot cannot read it. It is made only at a church where someone has Roster
  coordinator access without being an Administrator or a Pastor. Just before sending, a Roster coordinator's app also opens the Email line of each person it is about to
  email, one at a time, to see that it has not been withdrawn; the database never gives it the list of lines, and no line for any other purpose." (The lawful ground is
  the same consent, used by someone who acts for the church and under its authority, s20; kept to the least that does the job, s10.)
- **What the database holds for a Roster coordinator's email.** Every address in it must be on that list, so it cannot reach anyone under 18, anyone who has not agreed, or
  anyone outside the church. It does not hold that each person serves: that is their app's work. It is noticed in other ways: the church office's address gets a copy of every such
  email before it goes, every Administrator and Pastor has it on their Sent list for 90 days, and it is in the audit log.
- **Never to anyone under 18.** An Administrator or a Pastor may choose to write to their parents or guardians instead: those who may give consent for the child, and who agreed to
  email themselves.
- **The link that stops the emails.** Every email ends with one; an email that cannot carry it is not sent. The link holds the number of one line of the consent register and a random
  key: no name and no address. The key is kept on that line, on the list above, and in a send while it waits. Who can read a key: Administrators and Pastors; a
  Roster coordinator's app, for people on the list; the robot, while a send waits. A key can do one thing: withdraw that one agreement, once. It gives nothing to read, changes nothing
  else and can never give consent; to get the emails again the person signs in, or tells the church office. The withdrawal is kept in the register with its date and the
  note that it was by the link in an email (`stopKey`), and is in the audit log as "by the link in an email" once an Administrator's or a Pastor's app has seen it (`stopSeen`).
- **When a withdrawal counts.** At once, for everything worked out afterwards. People whose consent is withdrawn, who died, left, were deleted or merged are also taken out of
  emails that still wait, as soon as an Administrator's or a Pastor's app knows. An email already on its way may still arrive within two days, and the email says so.
- **The stop page** keeps no record of who opened it.
- **Who handles the addresses on the way.** The church's own Google account (Gmail), and GitHub, where the robot runs. Addresses are under a send only while it waits: each list of 25 is
  deleted as it is sent, and the lists and the attachment of a send that is stopped are deleted (one that a Roster coordinator stopped: at the church office's next visit to the Email page). One exception: an email that Gmail would not accept is set aside, and its lists are
  kept so that the church office can send it again to the people who were left – until it is sent again, or for 30 days (removed the next time an Administrator or a
  Pastor opens the Email page; `MAIL_AWAY_KEEP` in `js/store.js`). People who withdraw, die, leave or are deleted meanwhile are taken out of those lists too. Its attachment is
  deleted at that first visit. The rest of a send (its subject, text, group and numbers, and the record numbers of people it could not reach) is kept 90 days. The robot's public log shows counts only.
- **Asked in any other way.** A request to stop that comes by a reply, or by a word to the office, is honoured the same day it is read: untick Email on the person's page.
- **An address that came back.** An Administrator or a Pastor may mark it on the person's page (**Email came back**): the address that failed is kept with the person's
  private details (`emailBounced`), so that no more is sent to it and the office is reminded to ask for a working one (s16: information kept correct). It counts only
  while it is still their address, is read by whoever reads those details, is in the audit log, and goes when the person's record does.
- **An Archive record sent as an attachment.** Only an Administrator or a Pastor can copy one they may already open; for a restricted record the copy is in the audit log.
- When a church's last Roster coordinator loses that access, the list is deleted by the app that takes it away.
- Not kept: versions of a send (Version history), or anything of it on a device after signing out.

## Rostering: drafts, decline reasons and leaders (0.138.2; `firestore.rules` "rosters", `js/roster.js`, `docs/ROSTERING-PLAN.md`)
- **Drafts** (`assignments.state`, `rosterPeriods`): a roster being worked on is hidden from volunteers until it is published – by the database rules,
  not only on screen. Purpose: nobody is told, or learns from someone else, about a turn that may still change. Read by the staff and the team leaders.
  Nothing can be a draft until an Administrator has prepared the existing rosters once (`rosterConfig/main` `draftsOn`), and that can't be undone.
- **Why someone can't make a turn** (`declineNotes`, at most 300 characters, only if they choose to write it): it can be about health or family, so it is
  **never kept on the turn** (every Church Partner can read who serves where) and **not in the message** ("… can't make it") either, because Pastors and
  Administrators can open every message. Read by the people that message went to – the roster team (Administrators, Roster coordinators, the church
  secretary) and the leaders of that team – the person themselves, and Administrators. Pastors see only counts, unless they are one of those people.
  A Pastor added by name under Settings → Church Services → Who hears about roster replies is one of them: only an Administrator can add a Pastor, and is warned
  first (28 Dec 2026; held by the screen and, for a Pastor who may change the church's settings, by the database too).
  Deleted with the message, when the person is deleted, and after 90 days (an Administrator's app clears them). The message itself is kept like any other.
- **When they said no** (`assignments.declinedAt`): the time only, so late ones can be counted. Shown as counts, never as a list about a person.
- **"I've practised it"** (`assignments.practised`, Service plan, 24 Dec 2026): the Bible passage a reader says they have practised and the end of their own record number (so
  the tick is never taken for someone else's once their place changes), put there by the reader, who can take it back. Purpose: the planners know the reading is ready. Shown only to
  the reader and the planners; kept on the scheduled position, so whoever may read that could fetch it, and it goes with it.
- **Team leaders** (`teams.leaderIds`, `rosterConfig/leaders`: record numbers) are chosen by Administrators, Pastors and Roster coordinators. A leader reads
  every team's turns, drafts too (person, role, date – so clashes show), and changes only their own team's, only while the church lets its leaders roster it.
  They never read people's records, contact details, pastoral notes, leave, or the reasons people are away. The list of leaders can only say what the teams
  themselves say, so nobody can be given sight of the drafts without showing as a team's leader (8 Dec 2026).
- **Since when someone leads** (`teams.leadSince`: a record number and a time; 24 Dec 2026, step 13f): written with the choice, only for a new leader. Purpose: their own
  phone can tell them once ("You are now a leader of …", worked out there, never written). It is on the department's record, which everyone who signs in may read, like who
  leads it; no screen shows it to anyone else. Not in Version history. It goes when they lead it no more, or at the next change of that department's
  leaders after 30 days, and at once when an Administrator deletes that person's information. Written and removed by whoever may choose leaders: Administrators, Roster coordinators and
  Pastors (since 1 Jan 2027 also a Pastor without the roster tick, who chose leaders before but could not write this).
- **What a leader can't do** (decided 8 Dec 2026): put someone on their team who hasn't offered (they ask the roster team, in a message with the name they type
  and a short note), write to them more than the one welcome, or answer a turn for them – someone put on a turn is always asked.
- **Who put someone on a turn** (`assignments.updatedBy`, a record number): the team leader or roster-team member who last set who serves on it. Purpose: a change
  can be traced to the person who made it. Read by whoever may read the turn; a person's own answer doesn't change it.
- **A leader's list** (`teamPools/{team}`, only for a team its leaders roster): the team's people (first name and initial), their roles and how often, the
  days they are away from today on (dates only – also which service, or how they repeat – no reason), and who serves together within the team (no notes; never a Keep apart
  group: "Serving together, Keep apart and private requests"). **Staff leave:** the days away include approved leave of staff on that team, so nobody is rostered while on
  leave (decided by the Rector, 7 Dec 2026). The leader sees only "Away", mixed with the days people block out themselves – never the kind of leave, the reason,
  balances or the leave record, and never staff on other teams.
- **Taken off a published turn by a team leader** (0.139.2; `goneStaff/assignments~{turn}`): the note that a turn was deleted also holds the person's, the team's and the leader's (`by`) record
  numbers, so the database can check that "no longer needed" goes only to the person who was on it. Written only with the delete itself, never for a draft or
  for someone who had said no; no reason, name or date of serving. Only the staff can read it (they read every turn); cleared after 90 days.
- **Offers to join** also go to that team's leaders, with the person's note, so they can say yes or not now.
- **"Ask the next free person"** (0.142.6; `serveSwaps` with `mode: 'next'`, `docs/ROSTERING-PLAN.md` "Replacements"): when a team chose it, someone who can't
  make a turn has the people free for it asked one at a time. The ask holds record numbers (who can't come, who may be asked – 3 people at most, as nobody after
  them is ever asked – who was asked, who was involved before), the names of those three, the turn, its team and the time by which to answer – **never the reason**. Purpose: fill a turn without the leader chasing people,
  and never ask anyone twice. Read by the person who can't come, the person asked now, that team's leaders and the roster team; the robot reads these asks
  only to move on one nobody answered in time, and prints counts only. Deleted only by the roster team (with the person, on erasure).
- **Conflicts between positions, employed staff, and two yes-or-no boxes** (roster-conflicts-data, Dec 2026; `docs/architecture/handover/roster-conflicts-design.md`):
  - *Which positions conflict* (`positions.clash`): about positions, never about a person. Read by everyone who reads positions.
  - *Employed staff* (`people.employed`, step T8a-2): a yes-or-no mark on the person's card, present only when yes. It says only that they are set up in
    Leave with leave tracked – **nothing about leave**: not the category, the start date, the work days, any request or balance. Purpose: making rosters
    (employed staff may be scheduled where a volunteer would not be, and are never flagged as overcommitted). It is worked out, never typed: Administrators'
    and Pastors' apps keep it in step with the staff details they already hold (in the same save, and once a session, quietly – no version history, no
    log line, since it repeats what Leave already says; that once-a-session check reads each card that looks wrong, and its staff details, from the
    database first and sends only the mark, so no other detail on the card is ever put back to an older copy). Read by the person, and by Administrators, Pastors, Roster coordinators and Children's ministry,
    who read people's cards today – the reason it is on the card: those last two don't read the staff details. Nobody can set or clear it on their own
    record (the database rules refuse it); it is copied nowhere else (not the directory, names, contacts or messages), and removed with the record.
    Lawful basis: the church's legitimate interest in organising its staff and volunteers.
  - *More than one service a day* (`people.serveMany`): the person's own yes or no to being scheduled at more than one service on the same day. Their own
    choice, on their own record; Administrators and Pastors may change it for them, as any detail.
  - *Happy to cover* (`people.serveDouble`): an Administrator lists a volunteer who is willing to cover two positions that conflict when nobody else can.
    Lawful basis: the church's legitimate interest in filling the roster; the person sees it on Me and can take themselves off (**Take me off** asks
    once). Nobody can list themselves (the database rules refuse it), so taking oneself off offers no Undo: only the church office can list them again.
  - Purpose of both boxes: making rosters. Not special personal information. Read by the person, and by Administrators, Pastors, Roster coordinators and
    Children's ministry (who read people's records today). Kept on the person's record, so Version history shows who changed them and when; removed with
    the record.
  - *A department's leader* sees only three marks beside a name on their own department's list (`teamPools`): staff, happy to cover, more than one service a
    day. Never anything about leave – not the kind, the dates beyond "Away", the category or the balance – and no other volunteer sees the marks.
- Lawful basis: the church's legitimate interest in organising volunteers who offered to serve.

## Serving together, Keep apart and private requests (Dec 2026; `apart`, `groups`, `js/store.js`, `js/notes.js`, `docs/architecture/handover/serving-together-privacy-design.md`)
"The church office" here is Administrators, Roster coordinators and a Pastor with the tick **Manage rosters, teams and services**.
- **Serving together** (`groups`, kind `together`): people who want to serve at the same service. Purpose: rostering family and friends
  together. Who asked for a group and on which day (`byId`, `byName`, `askedAt`) is kept so the people named can be told. Read by the people
  in the group and by the staff. Changed only by the person who asked and the church office; anyone in it can take themselves out at any
  time (nobody is sent a message). Groups from before December 2026 don't say who asked.
- **Keep apart** (`apart`): people who should not be rostered at the same service. Purpose: arranging that. Lawful basis: the church's
  legitimate interest in arranging services safely and considerately. Read and written **only by the church office**: never sent to the
  phones of the people in it, to department leaders, or into the department lists (`teamPools`); not in Version history; the audit log says
  that one was set up, changed or removed and names nobody. The church office finds a clash in **Please check** before publishing. The
  office keeps the name and the note free of anything sensitive. Until Dec 2026 these groups were kept with the others and reached the phones
  of the people in them: they move by themselves the first time someone in the church office opens the updated app, and an
  Administrator's app deletes their earlier versions. Older lines in the audit log ("Created serving group …") keep the group's name.
- **A private request** (`apart`, the record with `otherId`): a volunteer asks the church office not to be rostered with someone. Purpose:
  letting them ask without the other person knowing. Basis: the person's own request. It holds who asks, who is named, the time and, only if the
  person chooses to write one, a reason of at most 300 characters, which may be sensitive. Read only by the church office; never copied into
  a Keep apart group, a message, Version history or the audit log; deleted when the office answers. The sender can't read it back, so it does not
  show on a shared sign-in; it is sent only while online and never kept on the device. Someone who is part of the church office can't be named
  in one, as they would read it: the app says to speak to a pastor instead (`settings.rosterOffice`, record numbers only, kept by
  Administrators' apps, is how a volunteer's phone knows). Nor can someone who only shares a sign-in (one email address) with a person in the
  church office, as that sign-in could read it too: they are kept as record numbers in a list of their own (`settings.rosterOfficeShares`),
  and while a phone does not have both lists yet it sends no private request at all. The person named is not told by the app; they may ask the church what it holds about
  them in the ordinary way, and the Information Officer answers.
- **The church office's phones** hold this list for as long as they are signed in, like the other lists they read; it is cleared with everything
  else (sign-out, a wipe, a shared or public computer).
- **Deleting a person** (also a merge or a death) takes them out of every serving group and Keep apart group, takes their name off the groups they
  asked for, and deletes every private request they sent or are named in. The church office's app does this; when another app records it (a
  Pastor without that tick), the office's app does it the next time it opens.
- *Not on screens yet:* leaving a group, sending a private request and answering one (the next step builds them).

## Asking a team for days away before its roster is due (catch-up plan step 3, 9 Dec 2026; `awayAsks`, `rosterConfig/main`, `js/roster.js` dueFor, awayPrompts)
- **What is kept.** The church's rhythm (`rosterConfig/main`: monthly or quarterly, the due day, how many days before it the prompt comes) – about the church, not a
  person. Each ask (`awayAsks`): its dates (the first and last day of the roster it is for), the team it is for (none = the teams the office rosters), the record
  numbers of who was asked, who answered "no dates" (`free`) and who added days away (`away`), and who sent it (record number and name). **No dates away, no
  reasons and nothing about why** are in it: a person's own days away stay in `blockouts` as before, which a team leader never reads.
- **Purpose.** So the person who makes a roster knows, before it is due, who has said whether they are away, and can remind the rest – instead of chasing people one by one.
- **Lawful basis.** The church's legitimate interest in organising volunteers who offered to serve on that team; answering is the person's own choice (they can ignore it).
- **Who sees what.**
  - *The person asked*: the ask they are in, and their own answer. Only they can answer, only for themselves (or for someone on the same shared sign-in, as everywhere
    else in Church & Trellis), only if they were asked, and an answer can't be taken back or changed for anyone else.
  - *The team's leaders* (only while the team is set to "Team leaders"): their own team's asks – who was asked, how many have answered ("9 of 14 have answered") and
    which of the team have not, so they can remind them. **Never the dates or reasons anyone gave.** They can ask only people on their team's list, and can't
    answer, change or add to an ask; they may delete their own team's. A leader of a team the office rosters is not prompted and can't read its asks.
  - *The roster team* (Administrators, Roster coordinators, Pastors with the rosters tick): every ask, as before; they ask for the teams the office rosters. (In a new church that tick is on from the start, since 0.162.0; an Administrator can untick it. A church that already had Pastors gains nothing by itself. A Pastor with it sees staff on approved leave as dates only, never why, and never the reason someone can't make it.)
  - *Everyone else*: nothing.
- **The prompt** ("Ask your team for dates they are away", 10 days before the due date by default) is worked out on the person's own device from the rhythm, the
  asks, the months and the roster it already holds: nothing extra is read or stored for it. Never for a roster that is published.
- **Nothing logged** about a person: the audit log notes only that an ask was sent (how many people, the dates) and a change to the rhythm. Asks are deleted with the
  person on erasure (their record number is taken out of every ask), and the roster team or the team's leader can delete one.

## Roster reminders (catch-up plan step 5, 9 Dec 2026; `js/remind.js`, `firestore.rules` "Roster reminders", `docs/ROSTERING-PLAN.md` "Reminders")
- **Purpose.** To remind someone of a turn they were asked to serve, or agreed to serve, before the service – and, if they haven't answered, to ask them to –
  so nobody is chased by hand. Nothing else: no news, no other messages, and never anything about why someone else can't come.
- **Lawful basis.** *Messages in the app and email*: the church's legitimate interest in organising volunteers who offered to serve (the same basis as the
  roster itself); anyone can switch email off on their Me page, or ask the office to. *SMS*: the person's **consent**, because it goes to their phone number
  and the church pays for it – only for someone with **no email address**, and only after they agreed.
- **Someone under 18 who serves** may agree to SMS reminders for themselves, as the app does today: this is the church's own decision (1 January 2027), and before SMS is switched on the church should check it
  against section 35 of POPIA (children's information).
- **What is kept.**
  - *Their choices* (`remindPrefs/{person}`): email on or off; whether they agreed to SMS, **when** (the server's time), **who recorded it** (a record number)
    and **how** – on their own Me page (then the record names the person themselves, even on a shared sign-in), told a team leader (then also which
    team and role), or told the church office; and, if they withdrew it, when and by whom
    (the earlier agreement stays on the record, so the church can show what it had). Their days away from today on, **as dates only** (never a reason), so the
    robot doesn't remind them while away – kept as `yyyy-mm-dd~yyyy-mm-dd`, and the database rules refuse anything else. No address and no number is kept here.
  - *The robot's copy of one address* (`remindTo/{person}`): the email on People (unless they switched email off), or – only with no email and their agreement –
    the mobile on People; the name they go by and their language (a language code, letters only). The database rules accept only exactly what People says,
    so nobody can point a reminder at another address. Deleted when no email or SMS can go to them – and at once when they are marked as left or their death
    is recorded, after which the rules refuse to keep or open one for them (so no roster or pastoral care email or SMS reaches them or their family).
    "Left or died" means marked as left or dead (People `active` false), or the category changed to Deceased or Former member by any route (the Category box,
    Change selected…, the Elvanto import), or a date of death filled in (`Remind.gone`; the rules check the first two, and a date of death sets the category).
  - *Which reminders went* (`turnReminders/{turn}`): which kind (first, last, "you haven't answered", "can you take their place?") went to whom (record numbers)
    by email or by SMS, and any that failed. No address, number, wording or reason: the rules accept only short entries of letters, digits, `:`, `_` and `-`,
    and never the same reminder both ways.
  - *The link in a reminder email* opens Me → Serving and is the same for everyone in a church: the app's address, the church where the address needs it, and
    the page. Never a name, a record number or a key, and no answer is taken from it: the person answers in the app, signed in. An SMS has no link.
  - *The month's SMS count* (`smsUse/{month}`): a number, nothing about a person.
  - *When someone was asked* (`assignments.askedAt`): the time a turn was published to them, so the "you haven't answered" reminder (7 days before the
    service) goes only to someone who was asked before then.
    Someone put on a published roster and not told yet carries a time that never comes, until the database has their message; it also decides who is asked when a
    roster is published again.
- **Who sees what.**
  - *The person*: their own choices, their own copy, and the notes of reminders sent to them.
  - *Administrators, Pastors and Roster coordinators*: everyone's choices (they see People already), to record an agreement someone gave them and to keep the
    robot's copies right. **Not** the robot's copies: those hold nothing they can't already see on People, and nobody needs to open them.
  - *A team leader*: may record that someone serving on their own team agreed (or no longer agrees) to SMS. Once they have, they – and that team's other
    leaders – can read that person's whole choices record: the agreement, whether email is on or off, and their dates away (dates only, never a reason).
    **Never a number or an address** – the number always comes from People.
  - *The reminder robot* (the church's own robot account, `docs/ELVANTO-ROBOT.md`): the church's settings, everyone's choices, published turns (never drafts),
    service dates, teams and roles, dates away (dates only), the replacement asks, and its own notes. It opens **one person's copy at a time, never a list**,
    only after writing down which turn it is about, only while that turn is theirs, published, not declined and coming up (or a replacement chain is asking them
    to take it now), only within 10 minutes of writing that down, and only while the copy still matches People and their choices. It never reads People,
    contact details, why anyone is away, why anyone said no, or anyone's messages but its own. **Its log prints counts only** – never names, numbers, addresses
    or dates. The SMS account's key and the Gmail app password are GitHub secrets; they are never in the app or the repository.
  - *Everyone else*: nothing.
- **When the roster team is told.** If someone with a scheduled position still to come switches email reminders off, or withdraws their SMS agreement, on
  their own Me page, the roster team (`settings.rosterTeam`) gets one note in Messages from them: their name, which way (email or SMS) and their coming
  scheduled positions – **never a reason**, and nothing the roster team can't already see. Purpose: so someone can phone them instead (the same legitimate
  interest as the roster). The choice stays theirs. At most once a day for each way (its id is made from what it is about; the database rules check it).
- **What a reminder says.** The turn: the team or role, the day, the time and the church's name, and how to answer. The day-before message (in Messages only,
  never email or SMS) says what and when: "Tomorrow, Sun 14 Dec, you are serving at 10:00 as Reader."  **Never a reason for declining** (the
  reminder robot can't read one) and nothing about anyone else. Reminders in Messages (and a team leader's "still to answer") are worked out on each person's own phone from the scheduled
  positions it already holds, and are no longer kept in the database (0.158.5, one shape for notes step 2a; ones written by older copies stay until
  deleted). Read or not is kept on that phone only, for that sign-in (record numbers, never names; never on a shared or public computer), and is
  cleared at sign-out. The robot's own
  messages carry no words at all (no title, text or sender name; their dates are dates only), and the ids of these messages are kept for them: nobody can
  take one first with another message.
- **Who delivers it.** The church's own accounts: Google (the church's Gmail) receives the email address and the email, and BulkSMS receives the mobile
  number and the SMS, only to deliver that one reminder (`robot/roster-reminders.js`, set up in `docs/ROSTER-REMINDERS.md`). BulkSMS is reached with an API
  token the church can delete at any time, never the account's password.
- **Cost and abuse.** SMS go only while an Administrator has switched them on, and never past the church's monthly limit (100 until changed): the database
  rules refuse to count past it, and every SMS must be counted in the same write that notes it.
- **How long.** The notes of which reminders went are deleted 30 days after the service. Choices and the robot's copy are kept while the person serves, and
  deleted when they ask for their information to be deleted (Privacy → deletion request), with the notes about them. A withdrawn SMS agreement is kept with
  its dates as the record of consent until then: the person can switch SMS off at any time, but can't delete that record themselves – only an Administrator,
  for a deletion request. A new agreement after a withdrawal replaces the earlier agreement's date; the full history is in the audit log.
- **Logged.** A change to the church's reminder or SMS settings, and every change to someone's choices (email on or off, SMS agreed or withdrawn, and how), in
  the audit log – never an address or number.

## Phone notifications (push) (steps push-data-opus, push-device, push-robot and push-screens, 25–29 Dec 2026; nothing is offered or sent until a church switches it on and gives the robot its key; `js/push.js`, `firestore.rules` pushTo and pushQueue, `robot/push-send.js`, `robot/push-queue.js`)
- **Purpose.** To tell a person, on a phone or computer they chose, that a message or reminder is waiting, so they need not open the app to find out. Nothing else.
- **Lawful basis.** The person's **consent**, given on each device: they switch it on and the device itself asks. Withdrawn at any time on their Me page, in the
  device's settings, or by signing out.
- **What is kept.** For each person (`pushTo/{person}`): up to five devices, each as the notification address the browser gave, two keys for sealing, the kind of
  device and the month it was last confirmed; three switches (serving, messages, pastoral care), all on until switched off; and when their open app last had a
  message arrive (a time, at most every five minutes, only for someone with a device), so no notification is sent for what they have in front of them. For a message just sent
  (`pushQueue`): who it went to, as record numbers (none for a message to the church office, which names nobody), and from when it may be seen, until the robot has sent the notifications. No words anywhere: a device's entry may hold only
  address letters, and a queue note only what its message itself says of who and when. On a sign-in two people share, the device is kept for each of them. The device itself remembers its own address, so that it can be taken off at sign-out.
  While notifications are on, the device also keeps what it needs to show one while the app is closed (`js/push-device.js`, read by `sw.js`): the church's name, the three sentences in the
  person's language, the number of unread messages for the app's icon, the public half of the church's key and the month last confirmed. No name of a person, no message and no address. It goes when they are switched off there, at sign-out and with a wipe.
- **Who sees it.** Only the person (and whoever shares their sign-in) and the reminder robot. **Not** Administrators, Pastors or leaders. An Administrator, or a Pastor with
  the tick for people, may delete it without reading it; any other Pastor only when that person's own record says that they have left or died. So nobody can see that someone switched the pastoral care notifications off, from which it could be guessed who receives
  pastoral care. For the same reason an export made by the church office doesn't have it: the person sees their own on their Me page.
- **Who reads a message to the church office (`settings.officeReaders`).** Such a message names nobody, so the robot has to know whom to tell: the record numbers of exactly the
  Administrators and Pastors who can sign in, who alone (with its sender) can read it. No names, no contact details, and Roster coordinators are not in it. **Who can see it:** everyone signed in can read
  the church's settings, so somebody who looked into the app's data could work out who the Administrators and Pastors are. That is not private within the church (as for Petty cash's second approvers), and
  the owner agreed to it on 25 Dec 2026; no screen shows the list. Administrators' apps keep it in step when somebody becomes or stops being one, leaves or dies (when a Pastor records that, at the next opening by an
  Administrator; the person's devices are gone by then). It is kept **only while notifications are on** and is taken away when they are switched off.
- **What a notification says.** One of three fixed sentences already on the device, with the church's name: a message is waiting, a reminder about serving is waiting, or
  something is waiting (always this one for pastoral care). Never a name, initials, date, position, care level, place or reason.
- **Who delivers it.** The device's own notification service: Google (Android, Chrome), Apple (iPhone, Safari), Mozilla (Firefox) or Microsoft (Windows), on servers outside South
  Africa (s72). They receive a sealed signal of a few bytes for that device. They receive no name, address, number or words, and cannot read the signal: every signal has the same
  length and the same headers, whatever it is about. What they can see is that a device was sent something, when, and the public half of the church's key. The robot runs on
  GitHub's computers, opens the devices only of the people a reminder is due for or a message has just gone to (for a message to the church
  office: the Administrators and Pastors, who alone can read it; for pastoral care: one person at a time, after their email was noted as sent), and its public log holds counts only.
- **When the church office is told.** If someone with a scheduled position still to come switches the serving notifications off, or their last device goes (they take it off, or
  sign out on it), the office gets one note in Messages, as for email and SMS: that they stopped, and whether email still reaches them. Never a reason, and never anything
  about the other two switches. A phone that is lost or no longer accepts notifications is taken off without a note.
- **How long.** A device: until the person switches it off or signs out on it, the computer is marked as shared or public, the device stops accepting (the robot then
  removes it), or after 12 months without the device confirming. The switches stay with the record. All of it is deleted when they ask for their information to be deleted, when
  they are deleted for good from the Bin, and at once when an Administrator or any Pastor marks them as having left or records their death (step push-leavers; the owner's answer, 25 Dec 2026): their app
  deletes the record unread, and says nothing about it to anyone, so the Pastor doesn't learn whether there was a device. The phone of someone who shares their sign-in doesn't bring it back. A queue note: until the robot has sent
  the notifications, or a day at most once the robot runs (then it is deleted without sending).
- **Never** on a shared or public computer, in the demo, or while an Administrator views the app as someone else.
- **Logged.** Switching on or off, and that someone changed which notifications they get – **not which one** (see "Who sees it") – in the audit log. Never a device address.
- **For the privacy notice** (shown under it in the app once the church switches it on): "If you switch on notifications on a phone or computer, Church & Trellis keeps that device's notification address so
  it can tell you that something is waiting. The notification never says what it is about. It is carried by your device's own notification service (such as Google or Apple), which
  may be outside South Africa. You can switch it off at any time on your Me page."

## Pastoral care and visits (step 2: rules and data, 0.146.9, fixed 0.147.1; the Seriously ill list's small record 0.156.3; `js/visits.js`, `firestore.rules` "Pastoral care and visits", `docs/PASTORAL-VISITS-PLAN.md`)
The screens come in later steps; this section says what the data layer keeps and who may read it. It must stay true to the code.
- **Purpose:** pastoral care of the sick, the housebound and the bereaved: the care list (`care/{person}`), the facts of visits (`visits`), their
  notes (`visitNotes`), needs (`careNeeds`), "Someone is unwell" referrals (`careRefs`), the communion round (`careRounds`), each visitor's
  monthly return and safeguarding dates (`careReturns`, `careTeam`), and counts for reports (`careTally`, `careMonth`, `careStats`). The
  Seriously ill list's small record (`careIll`, 0.156.3): so that the church office and the Care Group leaders know who is seriously ill,
  and where, and can see that they are being visited; kept only while the person is on the list, with no history of it, never in Version
  history; nothing new is logged.
  When the monthly summary is prepared, the phone of a pastor or the coordinator asks for the entries whose care ended in that month (they
  may read them already), only to count them: nothing of them is shown or kept with the summary. Church health (Administrators) shows two
  counts from the reminder robot, never who.
- **Basis for health information: consent** (section 27), recorded on the entry: who agreed (the person, or next of kin when they cannot),
  when, and who asked. Until consent is recorded the entry is seen only by the pastors, the pastoral care coordinator and deputy, and the
  named visitor who goes to ask; the caring group's leaders, the secretary and every Care Group leader see nothing of it (the rules check
  `forGroup` and `forList`, which wait for consent); the small Seriously ill record exists only while `forList` is true. The caring group's
  leader may still record a visit to the person, without a group.
  If the person says no, the entry is closed and it, its visits, notes, needs and referrals are deleted 30 days later.
- **Minimum:** no diagnosis and no medication. The care level (1 Urgent to 4 Long-term housebound), where the person is and dates are the most
  the list holds; the entry's only free text is the ward (40 letters), the next of kin's name (60) and what the prayer team may be told
  (300). Other free text: a note (2,000), a need's description (120) and the reason a visit was voided (300). A visit's time, place, second
  adult and household are 40 letters at most each.
- **Who sees what** (enforced by the database rules and tested in `tests/rules-visits.mjs` against the real rules and their copy):
  pastors read everything except a concern about a minister; the coordinator and deputy read the whole care list and Team notes, never
  Leader-and-pastors or Pastors-only notes or Concerns; a named visitor reads their people's entries and Team notes about them; a Care Group
  leader reads their own group's people and Team and Leader-and-pastors notes by non-pastors about them, never a note written by a pastor.
  **A Care Group leader who is also a person's named visitor, or the coordinator, reads the pastors' Team notes in that second job**
  (decided 11 Dec 2026): "Team" includes the named visitors, and the screen where a pastor chooses a note's privacy says so.
  Every Care Group leader and the church secretary see the Seriously ill list (care levels 1 and 2, after consent) as a small record
  of its own for each person (`careIll`): the name, the care level (Urgent or Seriously ill), where they are (home, hospital, a
  care home, and a saved place), since when, and the date of the last visit. They cannot open the entry unless they are that
  person's Care Group leader or named visitor (changed at D3; before it they could open the whole entry). They still read the
  visits made to someone while on the list (when, where, what kind, who went), and no notes and no needs (the owner's decision,
  12 Dec 2026). The rules allow the small record to be written only in the same save as the entry and only with those six values
  taken from the entry, and remove it in the save in which the person leaves the list, their consent is withdrawn, their care ends
  or their entry is deleted. Communion
  assistants see only the month's round; Council members read totals only (`careStats`: every count a number, and the coordinator's three
  short boxes); Administrators read none of it unless they hold a care job, and may delete on a deletion request without reading. Anyone
  signed in may send "Someone is unwell" and reads nothing back, not even their own (at most 5 a day).
- **A concern about a minister** is read only by the concern contacts who are not pastors (both churchwardens, the Council chair unless the
  chair is a minister, the safeguarding officer) and the visitor who wrote it. No pastor can read it or see that it exists: opening it is
  not written to the audit log (its flag's "dealt with" time and person are its record). Only an Administrator who is not a pastor changes
  the concern contacts (decided 11 Dec 2026: a church whose only Administrator is a minister appoints a second Administrator to set this
  list); the list, its check date and a notice to everyone on the old and new lists are one write (a person taken off is told once).
  Pastors and Administrators are asked every year whether the list is still right.
- **Reminders:** Messages reminders are written by each person's own app to themselves and carry no words (a code, a date, a record's id);
  the screen makes the sentence with initials. Reminder timetables (`careDue`) hold codes, dates, person ids and initials only. The email
  robot (`robot/care-reminders.js`, 0.158.2) reads only those timetables, the flags (`careFlags`: a kind, a time, who raised it, whether it is
  still open) and its own notes (`careSent`: keys of what went, kept 2 months), and one person's address at a time (`remindTo`, only while that
  timetable names them and the church has switched care reminders on; never for someone who has left or died). It never reads the care list,
  visits, notes, needs, referrals, returns or People. Its emails carry initials and days of the week only – no name, place, care level or
  reason – go to one person each, never to a group or the prayer team, and a concern about a minister is never emailed to a pastor. While care
  reminders are on, a Pastor's app keeps the copies of the addresses of the people the timetables name (exactly what People says). Where phone
  notifications are on, the robot nudges the person's phone just before the email (step push-care): one sealed letter, shown as "Something is
  waiting for you"; it opens the devices (`pushTo`) of that one person only, and its log and `robotStatus/care` say only how many.
- **Version history keeps nothing of pastoral care** (it is read by Administrators and Pastors and would carry notes to people who may not
  read them). Each entry keeps its own short log of changes (date, who, what – letters and digits only). The Undo bar works on the device.
- **On the phone:** what someone may read is kept in their phone's offline copy, as every other record is. **A note opened on a phone stays
  in that phone's copy until they sign out** (decided 11 Dec 2026; the roadmap has "notes fetched without a copy on the phone"). Nothing is
  kept on a computer ticked "shared or public": a visit recorded offline there is refused, not stored; on one's own phone it waits, with its
  note, and is sent when back online.
- **Retention (decided 11 Dec 2026):** everything about a person's care – the entry, the facts of visits, their notes and flags, the needs and
  the referrals about them – is deleted `visitsKeep` months after their care ends (60 by default, the longest allowed; a church may choose
  6 to 60). A visit to someone never on the care list, with its notes, goes `visitsKeep` months after the visit; so does a referral about
  someone never put on the list. A refused consent: 30 days – closing as "declined" records the consent as "no" in the same write, and
  the rules accept "declined" only with the consent recorded as "no" (a slip cannot delete someone's care history); the person closing
  the entry (a pastor, the coordinator or the deputy) confirms it first for a current member, for staff, for a child, and whenever their
  phone cannot tell whether the person is a member (0.148.2); never asked for someone known to have left or died; a person's own "no" is
  always honoured (consent can be withdrawn at any time). Returns: 12 months. The monthly summary with names (`careMonth`) and the
  communion round (`careRounds`): `visitsKeep` months. A concern about a minister goes with its visit; its flag, once dealt with, is
  deleted by a concern contact's app after `visitsKeep` months. Totals (`careStats`: numbers, and the three short boxes and the fuel fund
  figure of each Council report, kept with it since 23 Dec 2026; the screen asks for no names and nothing about one person's health) and the running counts (`careTally`:
  visits by kind and by visitor, and each household's last visit date) are kept. **The church's reason:** so that the history of a person's
  care, and any safeguarding question, can be looked back on. Anything a pastor marks **Keep for safeguarding** stays until a pastor
  releases it. The rules allow deletion only after the date (nobody can change a closed entry's date or relabel it as refused) and never
  while held; the first pastor's or coordinator's app opened each day deletes what is past its date (`Store.careSweep`) and writes how
  many to the audit log.
- **Rights:** a person may ask through Privacy what is recorded about them and for it to be deleted, except what safeguarding requires; a
  pastor answers (a note may mention someone else). A deletion request removes their entry, its timetable and their visitor's dates, and their small Seriously ill record, in the same
  write as the entry; **a
  pastor must finish it**: a pastor's app removes their visits, their notes and needs. The rules refuse the deletion of an entry a pastor
  keeps for safeguarding, of its visits and of a note kept for safeguarding (the app then says what a pastor keeps stays until released);
  the app deletes a note only once its visit is gone, so a held entry's notes stay too. A concern about a minister is removed only by the
  concern contacts.
- **Logged** (the audit log, never the content, and never whose: Administrators read it): that a care record or a private note was opened,
  that an entry was added, changed (care level, visitors or consent), closed, kept for safeguarding or released, that a visit was voided or a
  void cleared, and by whom – with no person's or note's id and no care level (decided 11 Dec 2026: no separate care log). Changes to the
  concern contacts and their yearly check; every clean-up (counts). The detail stays in the entry's own log, which only people who see the
  entry can read.
- **Safeguarding:** the second-adult reminder (`Visits.secondAdult`): when the entry says a second adult is advised, when the person is
  under 18, or when the recording phone does not know the person (a member's phone holds no birth dates). Saving an entry for someone the
  saving phone knows is under 18 switches it on and never off, and a pastor's app switches it on for every open entry of an under-18 once
  a session. Each visitor's safeguarding check date and its reminder a month before; the Concern.
- **Reads:** only people with a care job download anything, and only what they may read (open entries, their people, their group; the
  secretary and every Care Group leader the small Seriously ill records, `careIll`, and the secretary the saved places; referrals still to
  be dealt with; flags still open); visits and notes are fetched one person at a time when opened. Members and attendees: nothing.

## Who is serving where (the printed or downloaded roster)
Purpose: so volunteers know who they serve with and can keep the roster. Basis: serving is the activity the person agreed to, and the roster is the
kind of list a church normally puts on a notice board. Who sees it: staff all of it; a Church Partner, and an attendee while Settings → Attendees lets
attendees see names, can read which person is on which position at which service (name, position, date – the printed roster shows nothing more). No
contact details, away dates, reasons or leave are in it: those stay with the person and the roster team. Someone who said no is not printed. **Drafts are not printed**
either, unless someone who may see them chooses "Include drafts" (off every time): then every page says DRAFT and each draft name is marked. Printing or
downloading is written to the audit log (dates only, and whether drafts were included).
**The same roster on small pages** (30 Dec 2026; `rosterPages`): so that phones fetch less, the published roster is also kept as one page a month, with record numbers only – which person, position and service, whether they are
learning, and the team they serve in. No name, contact detail, answer or reason, never a draft, and nobody who said no. Read by exactly the people who may read everyone's scheduled positions (nobody else when “Volunteers see who
else is serving” is off); written by the church office's app. A name still comes only from the names list, so somebody who withdraws “Church directory”, leaves or dies shows nowhere, whatever a page says. A position taken off leaves the
page in the same write (when the church office deletes a whole service: straight after, before the service itself goes). When a person is deleted their coming positions leave the pages; past ones stay as a number without a name, as the past positions themselves do.

**How often people serve** (2 Jan 2027; Rosters → Volunteers; `js/serve-load.js`): the church office sees, for a month or a quarter, on how many days each volunteer is scheduled, against how often they asked to serve, so that
nobody is worn out and nobody is overlooked. Basis: the church's care for the people who serve, with what it already holds. It is worked out on the office's own phone each time; nothing is kept, sent or exported. Only Administrators and whoever
makes the rosters have it. Why someone said no or is away is never shown; employed staff are left out.

## Pray for the nations (`js/mod-prayer.js`)
- **What:** a page that shows Operation World's own web widget (a country to pray for each day). Church & Trellis keeps and copies none of their words.
- **Third party:** the widget is loaded from `widget.operationworld.org`, so Operation World's website can see the internet address and browser of the device that opens it. Church & Trellis sends them nothing about the person (no name, email or church data).
- **Consent:** nothing loads until the person taps *Show today's prayer* (the page says plainly who shows it); the choice is kept only on their own device, and *Stop showing* undoes it. It never loads while offline.
- **Access:** off until an Administrator switches it on under Settings → Apps; then everyone who signs in may open it. No audit logging is needed: nothing about anyone is stored.

## The Church & Trellis office (the record of churches; `office/firestore.rules`, `robot/office.js`, `docs/OFFICE-SETUP.md`)
- **What:** Church & Trellis's own small Firebase project keeps, for each church that registers: its name, country, the Google
  address that set it up and a contact address (`churches/`), and **counts for the church as a whole** – how many people are on
  its records and on the app, its plan, app version, which parts of the app it uses (`reports/`, turned by the office robot into
  `counts/`, `monthly/`, `modules/`). Never a name, email address, date or anything else about any of the church's people –
  except a photo on a prayer card, when the church has ticked that everyone in it agreed (the prayer circle, above).
- **Registering and the daily counts from the app** (step `office-counts`, Dec 2026; `js/office-report.js`; switched on 29 Dec 2026 with
  the owner's yes: `OfficeReport.LIVE`). An Administrator opens Subscription → **Register your church**, sees exactly what is sent (the church's name
  and country, the Google address and a contact address) and types the church's **number of official members** – a number only, kept in the
  church's own settings with the day and who registered it (a person's id, not the Google address: everyone who signs in can read the
  settings). Once the owner has confirmed the church, a device signed in to the office as that Google account sends the counts, once a day at
  most: that number, how many people have signed in, whether the church is live or setting up, its plan and payment holiday, the price of its cup
  if in rand, whether its prayer card is up to date, the app's version and which parts are switched on. The page lists them. The town, and what
  people opened in the app, are not sent. Nothing is sent in View as, by another Google account, or while the switch is off; every
  way of signing out of the church signs the device out of the office too.
- **The prayer circle:** each church's prayer card as other churches see it, and which cards each church was shown (section
  "The prayer circle through Church & Trellis's office" above).
- **Purpose:** the yearly reminder and receipt, licences, and the owner's view of how Church & Trellis is doing (`docs/CREATOR-DASHBOARD.md`).
  The church is told in one sentence when it registers (`docs/architecture/TARGET.md` 10.1).
- **Confirmed by hand:** the owner confirms each church on his own page (`office.html`) after checking that the address belongs to it.
  Before that the office accepts no counts from it, the robot counts it nowhere, and the photo on its prayer card is not shown. The
  lists of the app's parts hold only short part names (small letters, digits and hyphens).
- **Who is responsible:** Church & Trellis's owner, for the two email addresses per church (RISKS.md R13). The owner's Google account
  must use two-step sign-in (OFFICE-SETUP.md step 1).
- **Access:** a church may add only its own entry, as the Google account that registers it, and later change only its name, country
  and contact address; it may read only its own entry. An owner's address cannot stand for a church. Only the addresses in the office's `owners/` list (added by hand in the Firebase
  console, never written in this public repository) can read every church, the counts and the grants, and confirm a church or remove a registration.
  Payments: the robot only.
  The robot's service-account key is a GitHub secret; its public log says only how much work was done (how many confirmed churches,
  records read and written, failures) – never a church's figures, name, project id, address or date, nor Google's error messages.
- **Deleting:** a church that leaves can ask for its entry to be removed: the owner does it on his page (**Remove this registration**:
  the entry, its counts, prayer card, approval, answer and grant in one go; a confirmed church is first set to not confirmed), and its
  dashboard row goes at the robot's next run. The robot's own note of which cards it was shown (`rounds/`, circle ids and dates only)
  stays until removed by hand. Deleting the office project removes everything in it.


## Fingerprint and face unlock (0.154.0, in the older Android app from 0.154.4; `js/biolock.js`, `docs/help/private-on-this-phone.md`)
- **Purpose:** to keep the church's information from whoever picks up a phone or computer on which someone is already signed in. It is an optional lock on the app, on one device, chosen by the person who uses it (**Me → Keep it private on this phone**). It is not a way to sign in, and it is not a vault: it does not protect against an expert with the device for a long time, and says so (help page, and the "i" beside the switch).
- **Fingerprint and face data is never seen by Church & Trellis.** Fingerprints and faces are special personal information. The device's own screen lock, fingerprint or face check does the checking (the browser's WebAuthn, a platform authenticator, user verification required) and only tells the app "the owner of this device said yes". The app never receives, reads, stores or sends a fingerprint, a face or a template of either. **In the older Android app** (the new one uses the browser's check, as above) the check is Android's own window (`android.hardware.biometrics.BiometricPrompt`, Android 10 and newer; a fingerprint or face, or the screen lock as the way in): the app is told only "ok", "cancel", "none" or "error". It asks for Android's ordinary `USE_BIOMETRIC` permission (granted on install; nobody is asked). The older Android app makes and keeps nothing for this: no key, no file, no preference – only the page's small record below.
- **Consent:** per device and by the person themselves: it is off until they switch it on (the card on Home asks once, gently, and "No thanks" is final), and they can switch it off at any time. Switching it on runs the device's own set-up prompt; nothing is kept if that fails. A person may be signed in on a phone the church doesn't own: nobody else (including an Administrator) can switch it on or off for them.
- **What is kept, on the device only (the browser's `localStorage`):** one small record for each church used on the device, named with that church's project id (public; nothing about the person) – the credential's id (random, made by the phone; the user handle is random too, and is never the person's id, name or email), that the lock is on, the time of the last unlock and the time-away choice – and, after "No thanks", a note that it was declined. For a lock switched on before 24 Dec 2026 the same record is also kept under the name it had then (no church in the name), until the lock is removed, so that a page of the older version that is still open keeps its lock. **Nothing is written to the database, to People, to the audit log, to the robot's log or to any message**, and Church & Trellis sends nothing about the lock to anyone (not to the church, GitHub or Google). It is not in any export.
- **The phone's own key (not Church & Trellis's) – in a browser and the new Android app; the older Android app has none:** switching the lock on in a browser makes a key in the phone's own password store, named "Church & Trellis lock" (`residentKey: 'discouraged'`, no fingerprint or face in it, no name, email or id of the person, and useless anywhere except for this lock). Where that store lives is the device's business, and is said plainly (the "i" beside the switch, the Home card and the help page): on **Android (Chrome)** it stays on that phone; on an **iPhone, iPad or Mac** it is Apple's **Passwords** (iCloud Keychain), which Apple keeps in step across the person's own Apple devices, so an entry for Church & Trellis may be seen there. **The church receives nothing** either way: only the person's device and, on Apple devices, Apple's own sync of the person's own passwords are involved, as for any passkey the person makes. When the lock is removed, the browser is told the key is no longer used where it can be (`PublicKeyCredential.signalUnknownCredential`: Chrome 132+, Safari 26+); an old entry can always be deleted from the phone's passwords.
- **Removed:** at sign-out, when the device's saved copy of the church's information is wiped, when the sign-in tick box **This is a shared or public computer – don’t keep a copy on it** is ticked, when the signed-in person's own information is purged, and when the person switches it off. Each of these removes the record of the church it was done in, under both its names where it has two, so signing out of one church never takes the lock off for another; the shared-computer tick removes every church's. On a shared or public computer it is never offered and nothing is kept. If several people share one sign-in, the lock belongs to the device, not to a person.
- **Access:** only the person at the device; no role sees or controls it. **Nobody is locked out of the church's records:** a lock that can't be opened (a cancelled prompt, a finger or face the phone doesn't know, too many tries, a fingerprint or screen lock that was removed or changed) always leaves **Use another way to sign in**, which signs out as normal.
- **Audit logging:** none, on purpose – the lock is not an access to anyone's information, and writing "unlocked" would record something about the person's device use for no purpose.

## Finding a Midweek Group and asking to join (0.157.1, rules and data; 0.157.2, nothing left behind; `settings/lifeList`, `lifeAsks`, `Care.findList`, `Store.lifeAsk`; decided 16 Dec 2026)
- **Purpose:** to help someone find a Midweek Group (Bible study, home group) to join, and to let them ask to join it.
- **What is shown (the list, `settings/lifeList`):** only groups that a leader, an Administrator or a Pastor has switched on (**listed**). For each: its name, day, time, how often, where it meets and its leaders' names. **No members, and never a home's street:** for a group that meets at the host's home the list holds only the **town**, taken from the host's own address by the apps of Administrators and Pastors (who already hold it); the host is not named. Somewhere else (a hall, a coffee shop): the place and address as typed. This sets aside, for this list, the 9 Nov 2026 decision to show the exact meeting place (`docs/GROUPS-PLAN.md`).
- **Who sees the list:** everyone who signs in, attendees too. It is fetched when the Midweek Groups page opens, not at every start.
- **A request to join (`lifeAsks/{group_person}`):** the person's name, the group, a short note they may write (up to 300 characters), and the answer (added, or "not now" with a kind sentence, and who answered). One request for each person and group, and only for a group in the list. **Under-18s are not offered Ask to join** (they ask a parent or the office).
- **Who sees a request:** the person who asked; that group's leaders; Administrators; Pastors; and the church secretary (who reads requests but does not answer them). Another group's leaders and other members do not. **Who answers:** that group's leaders, Administrators and Pastors.
- **The office is told:** a note in Messages (the Office: Administrators and Pastors), "{name} asked to join {group}", sent by the asking person's own app – even an attendee who may not otherwise write to the Office can send this one note.
- **Basis:** the person's own request (they ask, and may withdraw it at any time). Leaders' names in the list: the leaders' role in the church, as the 9 Nov 2026 plan decided.
- **Kept:** a request waits until it is answered or withdrawn; an answered request is removed **30 days after the answer** (by the apps of whoever may delete it). **Nothing is left behind:** when a Midweek Group is deleted its requests are deleted with it; when a person's information is deleted on request, their requests are deleted too; and the apps of Administrators and Pastors remove any request whose group no longer exists (checked with the database first). The audit log notes asking, adding and answering "not now" (no note text).
- **The name used:** a request shows, and "Add to the group" files the person under, the church's own name for them (their record, or every adult's name on a leader's phone), not the name their own app sent. A leader cannot add someone who is not among the adults' names, and nobody's app adds someone it knows is under 18: they are sent to the church office.

## Bible reading (`js/mod-reading.js`)
- **What:** a reading plan (M'Cheyne's to begin with) that says where to read each day, with a tick for each reading and a picture of how the year is going. No Bible text is shown or kept, so no Bible licence is needed.
- **Personal information:** a person's start date and which readings they have ticked. It shows something of a person's devotional life, so it is treated as private: only that person ever sees it.
- **Where it is kept:** on the person's own device only (`Store.pref`, one key per person), nothing is sent to the database or to anyone else, and it is not in any export a leader can open. *Stop this plan* forgets it. When it is later kept with the person's other devices (`docs/architecture/handover/reading-sync-opus.md`), only that person may read or write it – never Administrators, Pastors or group leaders.
- **Consent:** each person starts a plan themselves; nothing is recorded until they do. The church switches the part on under Settings → Apps.
- **Access:** everyone who signs in. No audit logging: nobody else can see it.
