/* Church & Trellis – the Church health card on Administrators' Home, and always in People → Church at a glance (rules: js/health.js; words: js/i18n/health.js; test: tests/app/health.js).
 * It shows what is worth a look – each check with something to look at, with how often it is worth looking (every week,
 * every 2 weeks, every month) – and how many others are all clear. It is worked out when Home is shown (kept until anything
 * changes), only on the Administrator's own device, and shows counts: names stay on the pages it links to. */
(function () {
  'use strict';
  var H = Hub, esc = H.esc, S = Store, T = I18n.t, TN = I18n.tn;
  var TINT = '#0F766E';
  var CADENCE = { weekly: 'Weekly', fortnightly: 'Every 2 weeks', monthly: 'Monthly' };
  var memo = { v: null, value: null };

  /** Petty cash counts – only when it is switched on, for someone who has every entry (the card is the Administrator's), and once
   *  the entries have arrived. A total can't be checked while offline or while a spend is still waiting to be sent. */
  function pettyCounts() {
    if (!H.isOn('petty') || !H.can('*') || S.preview()) return null;
    var tins = S.list('pettyTins'), es = S.list('pettyEntries');
    if (!es.length && tins.some(function (t) { return t.lastEntry; })) return null;
    var counts = Petty.health(tins, es, S.settings(), H.today(), S.list('pettyMonths'));
    if (S.offline() || tins.some(function (t) { return S.pettyPending(t.id); })) counts.mismatched = 0;
    return counts;
  }
  /** Pastoral care: no concern contacts chosen, or the list not confirmed for a year (Visits.healthLines – counts only). */
  function concernLine() {
    if (!H.isOn('visits') || !H.can('*') || S.preview() || !window.Visits) return '';
    var ls = Visits.healthLines({ settings: S.settings() }, H.today()).filter(function (l) { return l.id === 'careConcernEmpty' || l.id === 'careConcernCheck'; });
    return ls.length ? (ls[0].id === 'careConcernEmpty' ? 'empty' : 'check') : '';
  }
  /** Pastoral care counts from the entries this phone holds (an Administrator who is also a Pastor holds them; others see none). Counts only. */
  function careLines() {
    if (!H.isOn('visits') || !H.can('*') || S.preview() || !window.VisitsOverview || !S.list('care').length) return [];
    return VisitsOverview.healthLines().filter(function (l) { return l.id !== 'careConcernEmpty' && l.id !== 'careConcernCheck'; });
  }
  function results() {
    var v = S.version ? S.version() : '';
    if (memo.value && memo.v === v) return memo.value;
    var adr = 0; try { adr = window.PeopleParts ? PeopleParts.addressMismatches().length : 0; } catch (e) { adr = 0; }
    var value = Health.run({ today: H.today(), people: S.list('people'), services: S.list('services'), assignments: S.list('assignments'), positions: S.list('positions'), skills: S.list('skills'),
      careGroups: S.list('careGroups'), retentionMonths: (S.settings() || {}).retentionMonths, addressMismatches: adr,
      location: ChurchPlace.missing(S.settings()) ? 'missing' : ChurchPlace.reviewDue(S.settings(), H.today()) ? 'review' : '', petty: pettyCounts(), careConcern: concernLine(), careLines: careLines() });
    memo = { v: v, value: value }; return value;
  }
  /** Roster reminders (js/remind.js; the reminder robot writes robotStatus/reminders – counts only, nothing until it has run once): failed
   *  email or SMS, copies of an address missing or out of date, and fewer than 10 SMS left this month. Already loaded for Administrators. */
  function remindChecks() {
    var rs = S.get('robotStatus', 'reminders'); if (!rs || S.preview()) return [];
    var n = function (x) { return typeof x === 'number' && x > 0 ? x : 0; }, href = '#/settings/reminders';
    return [{ id: 'remindFailed', cadence: 'weekly', count: n(rs.failed), href: href }, { id: 'remindCopies', cadence: 'weekly', count: n(rs.noCopy), href: '#/people' },
      { id: 'remindSms', cadence: 'weekly', count: rs.smsOn === true && typeof rs.smsLeft === 'number' && rs.smsLeft < 10 ? 1 : 0, href: href, left: n(rs.smsLeft) }];
  }
  /** Pastoral care reminders by email: the same two counts from the care robot (robotStatus/care, already loaded for Administrators), only
   *  while Pastoral care and its reminders are on – counts, never who. */
  function careMailChecks() {
    if (!H.isOn('visits') || (S.settings() || {}).careRemindOn !== true || S.preview()) return [];
    return Health.careMail(S.get('robotStatus', 'care'));
  }
  /** Phone notifications (Health.push): only while the church has them on. */
  function pushChecks() {
    if (S.preview() || !S.pushSettings().on) return [];
    return Health.push(S.get('robotStatus', 'push'), S.get('robotStatus', 'reminders'), Date.now());
  }
  /** The roster on small pages: only while this device found the database index missing. */
  function pagesChecks() { return H.isOn('rosters') && !S.preview() && S.rosterPagesState ? Health.rosterPages(S.rosterPagesState().why) : []; }
  /** The words of one check that has something to look at. */
  function line(c) {
    var n = c.count, year = function (words) { return words + ' · ' + T('this financial year'); };   // counts kept to the financial year (Petty.health)
    return {
      rosterPages: function () { return T('The roster loads the slow way: a database index is missing'); },
      rosterGone: function () { return TN('{n} upcoming scheduled position is held by someone who is no longer at the church', '{n} upcoming scheduled positions are held by people who are no longer at the church', n); },
      addresses: function () { return TN('{n} couple with different home addresses', '{n} couples with different home addresses', n); },
      location: function () { return T(c.kind === 'review' ? 'Is your church’s location still hidden for a good reason? Look at it again (Settings → General)' : 'Your church has not given where it is yet (Settings → General)'); },
      careConcern: function () { return T(c.kind === 'empty' ? 'Pastoral care has no concern contacts yet (Settings → Pastoral care)' : 'Is the list of concern contacts in Pastoral care still right? Please confirm it (Settings → Pastoral care)'); },
      careLate: function () { return VisitsOverview.healthWords({ id: 'careLate', n: n }); }, careLoad: function () { return VisitsOverview.healthWords({ id: 'careLoad', n: n }); },
      careCheck: function () { return VisitsOverview.healthWords({ id: 'careCheck', n: n }); }, careReturn: function () { return VisitsOverview.healthWords({ id: 'careReturn', n: n }); },
      careLeads: function () { return VisitsOverview.healthWords({ id: 'careLeads', n: n }); },
      marriage: function () { return TN('{n} person has marriage records that don’t agree', '{n} people have marriage records that don’t agree', n); },
      unreachable: function () { return TN('{n} adult has no email address or mobile number', '{n} adults have no email address or mobile number', n); },
      noLeader: function () { return TN('{n} group has no leader', '{n} groups have no leader', n); },
      pettyWaiting: function () { return TN("{n} petty cash entry has waited more than a week for approval", "{n} petty cash entries have waited more than a week for approval", n); },
      pettyOwed: function () { return TN("{n} petty cash spend has waited more than a week to be paid back", "{n} petty cash spends have waited more than a week to be paid back", n); },
      pettySlips: function () { return TN("{n} petty cash spend still needs its slip", "{n} petty cash spends still need their slips", n); },
      pettyMismatch: function () { return TN("{n} petty cash wallet’s total doesn’t match its entries – please tell the developer", "{n} petty cash wallets’ totals don’t match their entries – please tell the developer", n); },
      pettySplits: function () { return year(TN("{n} group of petty cash spends may be one big spend split up", "{n} groups of petty cash spends may be big spends split up", n)); },
      pettyLost: function () { return year(TN("{n} petty cash spend is marked as slip lost", "{n} petty cash spends are marked as slip lost", n)); },
      pettyOwn: function () { return year(TN("{n} petty cash spend was approved by the person who spent it", "{n} petty cash spends were approved by the people who spent them", n)); },
      pettySelfTins: function () { return TN("{n} wallet allows own approval although the church’s setting is off (Petty cash → Petty cash settings)", "{n} wallets allow own approval although the church’s setting is off (Petty cash → Petty cash settings)", n); },
      pettyAdjustWaiting: function () { return TN("{n} cash count difference is waiting for approval", "{n} cash count differences are waiting for approval", n); },
      pettyNotClosed: function () { return TN("{n} petty cash wallet has a month still to close", "{n} petty cash wallets have a month still to close", n); },
      pettyNotConfirmed: function () { return TN("{n} closed petty cash month is waiting to be confirmed", "{n} closed petty cash months are waiting to be confirmed", n); },
      pettyAdjusted: function () { return year(TN("{n} cash count difference has been approved", "{n} cash count differences have been approved", n)); },
      remindFailed: function () { return TN('{n} reminder by email or SMS could not be sent at the last run', '{n} reminders by email or SMS could not be sent at the last run', n); },
      remindCopies: function () { return TN('{n} person’s reminder address is missing or out of date', '{n} people’s reminder addresses are missing or out of date', n); },
      remindSms: function () { return TN('Only {n} SMS reminder is left this month', 'Only {n} SMS reminders are left this month', c.left); },
      pushFailed: function () { return TN('{n} phone notification could not be delivered lately', '{n} phone notifications could not be delivered lately', n); },
      pushGone: function () { return TN('{n} phone was taken off because it no longer accepts notifications', '{n} phones were taken off because they no longer accept notifications', n); },
      pushStopped: function () { return T('The robot that sends phone notifications has not run for more than a day'); },
      careMailFailed: function () { return TN('{n} pastoral care reminder could not be sent at the last run', '{n} pastoral care reminders could not be sent at the last run', n); },
      careMailAddress: function () { return TN('{n} person who helps with pastoral care has a reminder address that is missing or out of date', '{n} people who help with pastoral care have a reminder address that is missing or out of date', n); },
      lateDeclines: function () { return TN('{n} scheduled position was given up on the day or the day before', '{n} scheduled positions were given up on the day or the day before', n); },
      thinTeams: function () { return TN('{n} role has few regular volunteers for what it needs', '{n} roles have few regular volunteers for what they need', n); },
      trainees: function () { return TN('{n} person is still learning a role and waiting to be signed off', '{n} people are still learning a role and waiting to be signed off', n); },
      retention: function () { return TN('{n} person who left is due for review under Privacy', '{n} people who left are due for review under Privacy', n); }
    }[c.id]();
  }
  function link(c) { return c.first && /^(marriage|unreachable)$/.test(c.id) ? '#/people/p/' + c.first : c.href; }

  /** Home: only when there is something to look at. all: also when everything is clear (People → Church at a glance, where the tests are always). */
  function card(all) {
    if (!H.can('*') || typeof Health === 'undefined') return '';
    var list = results().concat(remindChecks(), careMailChecks(), pushChecks(), pagesChecks()), look = list.filter(function (c) { return c.count > 0; }), clear = list.length - look.length;
    if (!look.length && !all) return '';
    return '<section class="panel health-card" id="health-card"><h2>' + T('Church health tests') + '</h2>' +
      (look.length ? '<ul class="todo">' + look.map(function (c) {
        return '<li><a href="' + esc(link(c)) + '"><span class="dot" style="--c:' + TINT + '"></span><span class="grow">' + esc(line(c)) + '</span><span class="tag" style="--c:' + TINT + '">' + esc(T(CADENCE[c.cadence])) + '</span></a></li>';
      }).join('') + '</ul>' + (clear ? '<p class="hint" style="margin:8px 0 0">' + esc(TN('{n} other check is all clear.', '{n} other checks are all clear.', clear)) + '</p>' : '')
        : '<p class="empty" style="margin:0">' + T('All clear – nothing to look at right now.') + '</p>') +
      '<p class="hint" style="margin:8px 0 0">' + T('Worth looking at every week, every 2 weeks or every month, as marked. Only Administrators see this.') + '</p></section>';
  }
  window.HealthUI = { card: card };
})();
