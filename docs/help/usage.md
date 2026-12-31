# Usage (for Administrators and Pastors)

**Usage** shows how many people are using Church & Trellis, who is on right now and what they use most. Only Administrators and
Pastors see it (**Usage** in the menu). It has two tabs: **People** and **Database use**.

## What does the Usage page show?
For: Administrators, Pastors
Also asked: How many people are on the app. Who is using the app. Who hasn't signed in yet. Statistics.

- **Who is on the app** – the adults at the church (children are not counted): how many **Church Partners** and **Everyone else** are
  on the app, **Invited, not on yet** or **Not invited yet**.
- **On right now** – the people who opened Church & Trellis in the last 5 minutes.
- **How often it is used** – today, this week and this month, and how many people opened it each day for two weeks.
- **Growth** – how many people have started using the app, week by week, for 12 weeks.
- **Most used parts** – how often each part was opened in the last 30 days and by how many different people.
- **Which version people have** – tap a version to see the people on it, with their sign-in email or cell number under the name and when they were last seen. The newest version is marked **Latest**. **Show everyone not on the latest version** gives one list, oldest version first, where you can tick people and choose **Send a message** to ask them to close and open the app again. People on the app who have not opened it since versions were recorded are listed as **Version not known yet** (they are not counted as old).
- **Busiest days** and **How people open it** (the Android app, added to the home screen, or a web browser).
- **How much people use it** – each adult at the church is placed on a five-step scale: **Not on the app yet**, **Just started**,
  **Getting going**, **Regular**, **Keen** and **Power user**, shown as five dots and a word. It comes from how many of the last 28 days
  the person opened the app and how many different parts they use (a part used by only one person doesn't make a Power user). Someone who was
  using the app but hasn't opened it for 3 weeks or more is marked **Slipping away** and listed under **Might need a nudge**. The same
  dots appear on a person's page, beside **Using Church & Trellis since**. Until Church & Trellis has recorded some usage, it shows only **On the app**.
- **Church Partners not on the app yet** – with a search box (type part of a name to find someone, even if they are not among the first few shown) and an **Invite them** button that opens **Invitations to Church & Trellis** (on **People**, under **☰**).

## Is the free database allowance enough for our church?
For: Administrators, Pastors
Also asked: Database use. How many reads do we use. The free allowance has run out. Firebase quota. Why does the app say the daily allowance is used up. Do we need to pay for Firebase. Who uses the most data.

Open **Usage** and tap **Database use**. Google lets a church fetch 50,000 records a day for free (these are called reads), and the page says first whether that is enough and what to do next. Below it:

- **Reads each day** – the last 14 days against the free limit. A day on which the allowance ran out has a cross. Tap a day to see **When the reads climbed**.
- **Whose app reads the most** and **Which version reads the most** – the last 7 days. A person's name there says how the app is used on their phone or computer, not that they did anything wrong. The most common cause is Church & Trellis open in several tabs on a computer: keep one open and close the others.
- At the top, one sentence says how many **full downloads** there were today, or in the last 7 days, and why. A full download fetches everything afresh and uses far more of the free allowance than an ordinary opening. Under **Whose app reads the most**, a name shows how many there were on that person's phone or computer, and why; Administrators and Pastors can see this. Most are after signing in again, so stay signed in, and keep two accounts in two separate browser profiles.
- **Saves, deletions and sign-in links** – each has a free limit of its own. Only 5 sign-in links a day can be emailed for free.

**See the numbers** shows a chart as a table. Google starts the allowance again at midnight in California, which is 10:00 in South Africa (09:00 from March to November).

These are estimates that the app makes itself. The robots, the Firebase console and people on an older version are not in them, and the page says how many people aren't counted yet. Google's own count is in the Firebase console, under Usage.
In the first three days the page says **Too early to say**.

## Who can see people's names on the Usage page?
For: Administrators, Pastors

Names appear only under **On right now**, **Which version people have** (when you tap a version), **How much people use it**, **Church Partners not on the app yet** and, under **Database use**, **Whose app reads the most**; the level on a person's page is shown only to Administrators and Pastors, never to the person themself. The counts for each part never say who used what.
Members, Roster coordinators and Children's ministry cannot open Usage.

## Why does Usage say "Nothing recorded yet"?
For: Administrators, Pastors

Who is on the app comes from the church's records, so it shows straight away. The rest (who is on now, the days, the versions and the
parts) builds up as people open Church & Trellis. In the demo, made-up usage is shown so you can see what the page looks like.
**Refresh** fetches the latest numbers.

## Does Church & Trellis keep track of when I use it?
For: Everyone
Also asked: Is the app watching me. Who can see when I was on. Privacy of my usage. Can the pastor see if I use the app.

Yes, a little, so the church can help people who haven't started and see which parts are worth improving. Church & Trellis notes
when you last opened it, which version you have, how you opened it (the Android app, from your home screen or in a web browser), and
for the last 35 days how many times you opened it and which parts – for example **Rosters** or **Messages** – and how many records your app
fetched and saved (numbers only, never which ones). It does **not** keep
what you type, search for or read, or who you message. Only Administrators and Pastors can see it, and older days are dropped after
35 days. It is deleted with the rest of your information if you ask the church to delete it.
