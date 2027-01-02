/* Church & Trellis – "What's new" and "Did you know?" on Home: a sentence on the latest changes, and one tip about a part of
 * Church & Trellis, chosen for the person who signed in. Each tip says who it is for (`who`: any of the tags below), who it is
 * not for (`not`), and which part of Church & Trellis must be switched on and open to them (`app`), so nobody is told about
 * something they can't use: a member hears that there is a library and that their Me page shows what they borrowed; a
 * librarian hears how to lend, repair or take out an item.
 * Tags (worked out in js/app.js, homeTags): everyone; the role (admin, pastor, rosters, kids, member); librarian; carer
 * (leads a Care Group); lifelead (leads a Midweek Group); deptlead (leads a department whose leaders make its roster); senior (the Senior Pastor); oldapp (in an Android app from before a feature the page now has,
 * so it needs updating: today the lock, 0.154.4); staffwork (sees the People list: Administrators, Pastors, Roster
 * coordinators, Children's ministry).
 * Tips are English, marked with TX and translated where they are shown (js/i18n/tips.js, js/lang/st.js).
 * What's new is not listed here: each line is a small file of its own, news/<date>-<thread>.json, with its words in five
 * languages (CLAUDE.md). When the site is published they become js/news.js (var ChurchHubNews), which is empty in the
 * repository. Shown on Home for NEWS_DAYS days.
 * Rules only, no screens: tested by tests/tips.test.js. */
(function (global) {
  'use strict';
  var TX = function (x) { return x; };
  var NEWS_DAYS = 14;

  var TIPS = [
    { id: 'conflicts', btn: ['Rosters', 'Departments and positions', 'Conflicts'], who: ['admin', 'rosters'], app: 'rosters', href: '#/rosters/teams', text: TX('Two positions that one person can’t do at the same service, such as Tea duty and Drums? Tap ☰ beside either under Rosters → Departments and positions, then Conflicts with…. The roster then asks you for an Okay before it puts one person on both.') },
    { id: 'team-ask', btn: ['Serve'], who: ['everyone'], app: 'serve', href: '#/serve', text: TX('Serve in a band or a crew? On Serve, Ask to join a team puts you in the team you choose, or asks for a new one with people you would like to serve with. Nothing changes until the church office or the team’s leader answers.') },
    { id: 'team-turns', btn: ['Rosters', 'Departments and positions', 'Group volunteers into a team', 'New team'], who: ['admin', 'rosters'], app: 'rosters', href: '#/rosters/teams', text: TX('Two bands in one department? Make each one a team (Rosters → Departments and positions, then Group volunteers into a team or New team). They take turns by themselves, and one tap under a date puts a team on a Sunday.') },
    { id: 'bio-lock', btn: ['Me'], who: ['everyone'], app: 'me', href: '#/me', text: TX('Worried about someone picking up your phone? Under Me, Keep it private on this phone asks for your fingerprint or face when you open Church & Trellis.') },
    { id: 'pastoral-overview', btn: ['Pastoral care'], who: ['admin', 'pastor'], app: 'visits', href: '#/visits/map', text: TX("Wondering who has not been visited in a while? Under Pastoral care \u2192 Map, the Gaps button shines a light on those households, and Reports prepares the monthly summary and the Council report.") },
    { id: 'pastoral-mine', btn: ['Pastoral care'], who: ['admin', 'pastor'], app: 'visits', href: '#/visits', text: TX("Looking after people? Under Pastoral care → My people you can tap I visited and plan your next visit; the coordinator sees who has no visitor yet under Team.") },
    { id: 'pastoral-unwell', btn: ['Pastoral care'], who: ['admin', 'pastor'], app: 'visits', href: '#/visits', text: TX('Someone unwell? Members can tell the church from Home with Someone is unwell – it appears under Pastoral care → Referrals, and you can add them to the care list there.') },
    { id: 'swap', btn: ['Me', 'Serving', 'Swap'], who: ['everyone'], app: 'me', href: '#/me/serve', text: TX('Can’t make your date? On Me → Serving, Swap asks someone in the same position to trade dates with you. It happens when they say yes.') },
    { id: 'to-calendar', btn: ['Me', 'Serving', 'Add to my calendar'], who: ['everyone'], app: 'me', href: '#/me/serve', text: TX('Add to my calendar, under your schedule on Me → Serving, puts your serving dates in your phone’s calendar.') },
    { id: 'remind-me', btn: ['Me', 'Serving'], who: ['everyone'], app: 'me', href: '#/me/serve', text: TX('Serving soon? Under Me → Serving, How should we remind you? lets you choose email or SMS for your reminders – Messages are always on.') },
    { id: 'remind-sms', btn: ['Reminders'], who: ['admin', 'rosters'], app: 'settings', href: '#/settings/reminders', text: TX('Someone with no email address can get roster reminders by SMS: they agree on their Me page, or you or their department leader record it for them. Administrators set the monthly limit under Settings → Reminders.') },
    // Everyone
    { id: 'serve-join', btn: ['Serve'], who: ['everyone'], app: 'serve', href: '#/serve', text: TX('Would you like to help? Open Serve to see each role and who leads it – you can learn alongside someone.') },
    { id: 'roster-draft', btn: ['Check and publish'], who: ['admin', 'rosters'], app: 'rosters', href: '#/rosters', text: TX('Making next month’s roster? Start it as a draft: nobody is asked until you tap Check and publish.') },
    { id: 'petty-cash', btn: ['Petty cash'], who: ['admin', 'pastor', 'rosters', 'kids'], app: 'petty', href: '#/petty', text: TX('Took cash for a spend? Record it at once as “I have the cash – slip to follow”, then add the photo of the slip when you have it.') },
    { id: 'help-ask', btn: ['Help'], who: ['everyone'], app: 'help', href: '#/help', text: TX('Not sure how to do something? Open Help, type or say your question, and get an answer written for you.') },
    { id: 'events-cal', btn: ['Add to my calendar'], who: ['everyone'], app: 'events', href: '#/events', text: TX('Signed up for an event? Open it and tap Add to my calendar – your phone reminds you too.') },
    { id: 'find-group', btn: ['Midweek Groups', 'Find a group', 'Ask to join'], who: ['everyone'], app: 'life', href: '#/life', text: TX('Not in a Midweek Group yet? Open Midweek Groups and look at Find a group: the groups that are looking for new people are there, each with Ask to join.') },
    { id: 'study-past', btn: ['Past studies'], who: ['everyone'], app: 'life', href: '#/life', text: TX('Missed a Midweek Group? Its page keeps Past studies, with the notes for each week.') },
    { id: 'board-help', who: ['everyone'], app: 'board', href: '#/board', text: TX('Tap a note on the Community board to see all of it and write privately to the person who pinned it.') },
    { id: 'market-photos', who: ['everyone'], app: 'market', href: '#/market', text: TX('Listing something on the Marketplace? Add up to three photos – Church & Trellis makes them small, so they cost little data.') },
    { id: 'prayer-card', btn: ['Subscription', 'Our prayer card'], who: ['admin'], app: 'support', href: '#/support/card', text: TX('Give your church a prayer card under Subscription → Our prayer card: a photo and two things to pray for, so churches in the prayer circle can pray for you.') },
    { id: 'roster-team', btn: ['Settings', 'Church Services'], who: ['admin'], app: 'rosters', href: '#/settings/services', text: TX('Administrators and Roster coordinators hear when someone can’t make a scheduled position. To include someone else, such as the church secretary, add them under Settings → Church Services.') },
    { id: 'me-details', who: ['everyone'], app: 'me', href: '#/me', text: TX('Your Me page has your own details, and you can update your contact details there yourself.') },
    { id: 'me-away', who: ['everyone'], app: 'me', href: '#/me', text: TX('Going away? Add your days away on your Me page, so nobody puts you on a roster while you’re gone.') },
    { id: 'me-serve', btn: ['Me', 'Serving'], who: ['everyone'], app: 'me', href: '#/me', text: TX('When you’re put on a roster, you can accept or decline the request under Me → Serving.') },
    { id: 'me-offer', btn: ['Me', 'Serving'], who: ['everyone'], app: 'me', href: '#/me', text: TX('Would you like to help? Under Me → Serving you can offer to serve in a department.') },
    { id: 'me-lang', who: ['everyone'], app: 'me', href: '#/me', text: TX('Church & Trellis speaks your language. Choose English, Afrikaans, isiZulu, isiXhosa, Sesotho or another language on your Me page.') },
    { id: 'lib-there', btn: ['Library'], who: ['everyone'], not: ['librarian'], app: 'library', href: '#/library/all', text: TX('The church has a library. Open Library to see what is there – what you have borrowed shows on your Me page.') },
    { id: 'lib-stars', btn: ['Write a review'], who: ['everyone'], app: 'library', href: '#/library/all', text: TX('Tap a book’s title in the Library to see its rating and reviews, and tap Write a review to add yours.') },
    { id: 'lib-reviews', btn: ['Reviews', 'Hide'], who: ['librarian'], app: 'library', href: '#/library/reviews', text: TX('A review that is unkind or unhelpful? On the Library’s Reviews tab, hide it – its rating stops counting – or delete it.') },
    { id: 'lib-ask', btn: ['Request to borrow'], who: ['everyone'], not: ['librarian'], app: 'library', href: '#/library/all', text: TX('Seen a book you’d like to read? Tap Request to borrow in the Library, and a librarian will get it ready for you.') },
    { id: 'msg-office', who: ['everyone'], app: 'messages', href: '#/messages', text: TX('Messages from the church arrive under Messages. You can write to the church office there too.') },
    { id: 'groups-mine', btn: ['Groups', 'My groups'], who: ['everyone'], app: 'groups', href: '#/groups', text: TX('Groups → My groups shows the groups you belong to.') },
    { id: 'offline', who: ['everyone'], text: TX('No internet? Church & Trellis still shows what you last saw, view only, until you’re back online.') },
    { id: 'say-name', who: ['admin', 'pastor', 'rosters', 'kids'], href: '#/people', text: TX('Looking for someone? Tap the microphone and say their name – even if it’s heard a little wrong, names that sound like it come up.') },
    // Librarians
    { id: 'lib-lend', btn: ['Lend', 'Returned'], who: ['librarian'], app: 'library', href: '#/library/all', text: TX('As a librarian, you lend an item with its Lend button, and tap Returned when it comes back.') },
    { id: 'lib-repair', btn: ['☰', 'Mark as damaged'], who: ['librarian'], app: 'library', href: '#/library/all', text: TX('Something damaged? In the item’s ☰ menu, choose Mark as damaged – nobody can borrow it until it is repaired or put back.') },
    { id: 'lib-out', btn: ['☰', 'Withdraw from circulation', 'Take out of the library'], who: ['librarian'], app: 'library', href: '#/library/all', text: TX('Lost, or no longer needed? In the item’s ☰ menu choose Withdraw from circulation or Take out of the library – it can be put back later.') },
    { id: 'lib-remind', who: ['librarian'], app: 'library', href: '#/library/all', text: TX('Three weeks after a loan Church & Trellis reminds the borrower. You can also send the reminder by WhatsApp or SMS.') },
    { id: 'lib-requests', who: ['librarian'], app: 'library', href: '#/library/all', text: TX('Members can ask to borrow an item. Their requests wait at the top of the Library for you to say yes or no.') },
    { id: 'lib-reports', btn: ['Library', 'Librarian tools', 'Reports'], who: ['librarian'], app: 'library', href: '#/library/all', text: TX('Library → ☰ → Reports shows what was lent, returned, lost and added in any period.') },
    // Care Group carers
    { id: 'carer-msg', who: ['carer'], app: 'messages', href: '#/messages', text: TX('As a carer, you can send a message to everyone in your Care Group from Messages.') },
    // Roster coordinators
    { id: 'ros-cancel', btn: ['Rosters', 'Cancel this service…'], who: ['rosters', 'admin'], app: 'rosters', href: '#/rosters', text: TX("Service cancelled? Don’t delete it: tap ⊘ under its date on Rosters and choose Cancel this service… – the roster keeps a narrow column for it, and you can tell everyone on it kindly.") },
    { id: 'ros-fill', btn: ['Rosters'], who: ['rosters', 'admin'], app: 'rosters', href: '#/rosters', text: TX('On Rosters, one tap fills the whole month while it is a draft, keeping everyone’s days away and leave in mind. You check the names first.') },
    { id: 'ros-rename', btn: ['Rosters', 'Departments and positions'], who: ['rosters', 'admin'], app: 'rosters', href: '#/rosters/teams', text: TX('To rename a department or a position, tap ☰ beside it on Rosters → Departments and positions, then Rename…. It keeps its people and settings.') },
    { id: 'ros-offers', btn: ['Rosters', 'Departments and positions'], who: ['rosters', 'admin'], app: 'rosters', href: '#/rosters', text: TX('Offers to serve from members wait for you at the top of Rosters → Departments and positions.') },
    // Children's ministry
    { id: 'kids-medical', who: ['kids'], app: 'people', text: TX('Children’s medical notes are seen only by Children’s ministry – not even Administrators see them.') },
    // Pastors
    { id: 'pastor-notes', who: ['pastor'], app: 'people', text: TX('Pastoral notes on a person’s page are seen only by Pastors.') },
    { id: 'senior-viewas', btn: ['View as…'], who: ['senior'], text: TX('As Senior Pastor you can use View as… to see Church & Trellis the way another role sees it.') },
    // Staff who see the People list
    { id: 'people-search', btn: ['Advanced search'], who: ['staffwork'], app: 'people', href: '#/people', text: TX('Advanced search on People finds people by almost anything – their age, a birthday coming up, the service they serve at.') },
    // Everyone who signs in: documents the church shares
    { id: 'archive-shared', who: ['everyone'], app: 'library', href: '#/library/archives', text: TX('Documents the church shares with everyone are under Library → Archives, open to anyone who signs in.') },
    // Administrators and Council members (who open the Archives)
    { id: 'archive-search', who: ['archivist'], app: 'library', href: '#/library/archives', text: TX('Searching the Archives looks through every folder at once, and shows where each document is filed.') },
    // Administrators
    { id: 'admin-viewas', btn: ['View as…'], who: ['admin'], text: TX('Use View as… in the menu to see exactly what a Pastor, a Roster coordinator or a member sees.') },
    { id: 'admin-apps', btn: ['Settings', 'Apps'], who: ['admin'], app: 'settings', href: '#/settings', text: TX('Settings → Apps switches parts of Church & Trellis on and off, such as the Library or Midweek Groups.') },
    { id: 'admin-change', btn: ['Advanced search'], who: ['admin'], app: 'people', href: '#/people', text: TX('In Advanced search you can tick people in the results and change one thing for all of them at once.') },
    { id: 'admin-history', btn: ['Version history'], who: ['admin', 'pastor'], app: 'people', href: '#/people', text: TX('Changed something by mistake? Open the person’s page, tap Version history and put back an earlier version – or just the one detail.') },
    { id: 'admin-dupes', btn: ['Find duplicates'], who: ['admin', 'pastor'], app: 'people', href: '#/people', text: TX('Find duplicates (on People) helps you join two records of the same person into one.') },
    { id: 'admin-see', btn: ['Settings', 'Who can see what'], who: ['admin'], app: 'settings', href: '#/settings', text: TX('Settings → Who can see what decides which contact details each role may see.') }
  ];

  /** ctx: { tags: ['everyone', 'member', …], on: function (appId) → may this person open that part? } */
  function fits(item, ctx) {
    var tags = (ctx && ctx.tags) || [];
    var has = function (t) { return tags.indexOf(t) >= 0; };
    if (!(item.who || []).some(has)) return false;
    if ((item.not || []).some(has)) return false;
    return !item.app || !ctx.on || !!ctx.on(item.app);
  }
  /** The tips for this person, in the order above. */
  function forPerson(ctx, list) { return (list || TIPS).filter(function (t) { return fits(t, ctx); }); }
  /** js/news.js, read when asked: it loads after this file. */
  function published() { return typeof ChurchHubNews !== 'undefined' ? ChurchHubNews : []; }
  /** The news for this person from the last NEWS_DAYS days (today: 'YYYY-MM-DD'), newest first, at most `max` (2). */
  function news(ctx, today, max, list) {
    var from = addDays(today, -NEWS_DAYS);
    return (list || published()).filter(function (n) { return n.date <= today && n.date > from && fits(n, ctx); })
      .sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; }).slice(0, max || 2);
  }
  /** The next tip to show and the updated list of tips already seen (ids). After the last one it starts again. */
  function next(tips, seen) {
    seen = (seen || []).filter(function (id) { return tips.some(function (t) { return t.id === id; }); });
    if (!tips.length) return { tip: null, seen: seen };
    var fresh = tips.filter(function (t) { return seen.indexOf(t.id) < 0; });
    if (!fresh.length) { seen = []; fresh = tips; }
    return { tip: fresh[0], seen: seen.concat(fresh[0].id) };
  }
  function addDays(iso, n) { var d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }

  var Tips = { TIPS: TIPS, NEWS_DAYS: NEWS_DAYS, fits: fits, forPerson: forPerson, news: news, next: next };
  if (typeof module !== 'undefined' && module.exports) module.exports = Tips; else global.Tips = Tips;
})(typeof window !== 'undefined' ? window : this);
