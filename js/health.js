/* Church & Trellis – Church health: the checks an Administrator can look over every week, fortnight or month (pure rules, no screens;
 * tested in tests/health.test.js). The card on Home is js/health-ui.js.
 *
 * Each check gives only a COUNT and where to go to put it right – never a name – so the card, and anything that later
 * reports it (a robot's log is public), cannot give away who it is about. `first` is the person to open when the count is
 * for people (an Administrator is looking at it, and may open anyone anyway).
 *
 * run(data) → [{ id, cadence: 'weekly' | 'fortnightly' | 'monthly', count, first, href }], in the order they are shown.
 *   data = { today: 'YYYY-MM-DD', people, services, assignments, positions, skills, careGroups, retentionMonths, addressMismatches (a number), location,
 *            petty (the counts from Petty.health, only when Petty cash is on and every entry is here; no petty lines without it) }
 *
 *   rosterGone   (weekly)      turns in the next 3 weeks held by someone who has left, has died or is no longer on the records
 *   location     (weekly)      the church has not given where it is (Settings → General), or has kept it from other churches for 90 days
 *                              without saying it is still needed (`d.location`: 'missing' | 'review' | '', worked out by js/church-place.js)
 *   addresses    (weekly)      married couples and partners whose home addresses differ (counted by js/households.js)
 *   marriage     (fortnightly) records that don't add up: Widowed but a living spouse is linked; a wedding anniversary but not married;
 *                              a spouse link that goes one way only
 *   unreachable  (fortnightly) active adults with no email address and no mobile number
 *   noLeader     (fortnightly) Care Groups and Midweek Groups with no leader
 *   lateDeclines (fortnightly) turns in the last 8 weeks that someone said they couldn't make on the day of the service or the day before
 *                              (from `declinedAt`; a count, never a name – never a scorecard for a volunteer)
 *   thinTeams    (monthly)     roles with turns in the next 4 weeks that have fewer regular volunteers (not on a break or an emergency
 *                              helper at every service they do there, not a trainee) than twice the number they need
 *   trainees     (monthly)     people still being trained in a role (`skills.trainee`), waiting to be signed off
 *   retention    (monthly)     people who left longer ago than the retention period and are waiting under Privacy → Retention
 *   careMail…    (weekly)      pastoral care reminders by email: could not be sent, and a reminder address missing or out of date (careMail,
 *                              from the care robot's counts; not part of run)
 *   petty…       with d.petty: weekly – waiting over a week (transfers are already inside Petty's waitingLong), money owed over a week,
 *                              slips to add, a tin's total not matching its entries; every 2 weeks – possible split spends, lost slips,
 *                              own approvals, tins allowing own approval, count differences waiting; monthly – months to close or
 *                              confirm, approved count differences. Possible splits, lost slips, own approvals and approved count
 *                              differences count only the current financial year (Petty.health), so they clear when a new year starts.
 */
var Health = (function () {
  'use strict';
  var DAY = 864e5, AHEAD = 21;
  var WEDDING = /wedding|anniversary|married/i;
  var UNKNOWN = /^(unknown|n\/a|none|-)?$/i;

  function iso(ms) { return new Date(ms).toISOString().slice(0, 10); }
  function addDays(d, n) { return iso(Date.parse(d + 'T12:00:00Z') + n * DAY); }
  function isGone(p) { return !p || p.active === false || !!p.deceasedAt || p.category === 'Deceased' || p.category === 'Former member' || !!p.mergedInto; }
  function filled(v) { return !UNKNOWN.test(String(v == null ? '' : v).trim()); }
  function adult(p) { return p.familyRole !== 'child'; }
  function person(c) { return c && c.length ? c[0].id : ''; }

  /** Turns from today to 3 weeks ahead (not at a cancelled service, not already declined) held by someone who is gone. */
  function rosterGone(d) {
    var byId = {}; (d.people || []).forEach(function (p) { byId[p.id] = p; });
    var until = addDays(d.today, AHEAD), sv = {};
    (d.services || []).forEach(function (s) { if (s.date >= d.today && s.date <= until && !s.cancelled) sv[s.id] = 1; });
    return (d.assignments || []).filter(function (a) { return sv[a.serviceId] && a.status !== 'declined' && isGone(byId[a.personId]); });
  }

  function weddingDate(p) { return (p.keyDates || []).some(function (k) { return WEDDING.test(k.label || '') && k.date; }); }
  /** People whose marriage records disagree with each other. */
  function marriage(d) {
    var byId = {}; (d.people || []).forEach(function (p) { byId[p.id] = p; });
    return (d.people || []).filter(function (p) {
      if (isGone(p) || !adult(p)) return false;
      var sp = p.spouseId ? byId[p.spouseId] : null, live = sp && !isGone(sp);
      if (p.maritalStatus === 'Widowed' && live) return true;                                              // widowed, yet a living spouse is linked
      if (weddingDate(p) && /^(Single|Engaged|Divorced)$/.test(p.maritalStatus || '')) return true;        // an anniversary, but not married
      if (live && sp.spouseId !== p.id) return true;                                                       // the link goes one way only
      return false;
    });
  }

  /** Active adults the church has no way to reach. */
  function unreachable(d) {
    return (d.people || []).filter(function (p) {
      return !isGone(p) && adult(p) && /^(Church Partner|Attender|Staff|Visiting Minister)$/.test(p.category || '') && !filled(p.email) && !filled(p.mobile);
    });
  }

  /** Turns in the last 8 weeks given up on the day of the service or the day before (declinedAt: 'yyyy-mm-dd hh:mm', kept when someone said no). */
  function lateDeclines(d) {
    var from = addDays(d.today, -56), sv = {};
    (d.services || []).forEach(function (s) { if (s.date >= from && s.date <= d.today && !s.cancelled) sv[s.id] = s; });
    return (d.assignments || []).filter(function (a) {
      var s = sv[a.serviceId]; return s && a.status === 'declined' && a.declinedAt && String(a.declinedAt).slice(0, 10) >= addDays(s.date, -1);
    });
  }
  /** The roster engine, which reads what a person's record means (their "how often" at each service, breaks). */
  function roster() { return typeof RosterCore !== 'undefined' ? RosterCore : require('./roster.js'); }
  /** Roles with turns in the next 4 weeks and fewer than twice as many regular volunteers as they need. Someone is left out only when
   *  everything they do in the role is a break or emergency only. */
  function thinTeams(d) {
    var posById = {}; (d.positions || []).forEach(function (p) { posById[p.id] = p; });
    var byId = {}; (d.people || []).forEach(function (p) { byId[p.id] = p; });
    var until = addDays(d.today, 28), sv = {}, used = {}, regular = {};
    (d.services || []).forEach(function (s) { if (s.date >= d.today && s.date <= until && !s.cancelled) sv[s.id] = 1; });
    (d.assignments || []).forEach(function (a) { if (sv[a.serviceId]) used[a.positionId] = 1; });
    (d.skills || []).forEach(function (k) {
      var p = byId[k.personId]; if (!p || isGone(p) || k.trainee === true || roster().notRegular(k, posById[k.positionId], d.today)) return;
      regular[k.positionId] = (regular[k.positionId] || 0) + 1;
    });
    return (d.positions || []).filter(function (p) { return used[p.id] && (regular[p.id] || 0) < 2 * (p.needed || 1); });
  }
  /** People still being trained in a role, waiting to be signed off. */
  function trainees(d) { return (d.skills || []).filter(function (k) { return k.trainee === true; }); }

  function noLeader(d) { return (d.careGroups || []).filter(function (g) { return !(g.leaderIds || []).length; }); }

  /** People who left more than the church's retention period ago (Settings: 12, 24, … months; 24 if not chosen) and are not yet deleted –
   *  the ones to look at under Privacy → Retention. Someone who has died stays on the records, so they are not counted. */
  function retention(d) {
    var cutoff = addDays(d.today, -Math.round((+d.retentionMonths || 24) * 30.4));
    return (d.people || []).filter(function (p) {
      return p.active === false && p.firstName !== 'Deleted' && !p.binnedAt && !p.deceasedAt && p.category !== 'Deceased' && !p.mergedInto
        && String(p.archivedAt || p.updatedAt || p.createdAt || '9999').slice(0, 10) < cutoff;
    });
  }

  function run(d) {
    d = Object.assign({}, d || {}); if (!d.today) d.today = iso(Date.now());
    var out = [], put = function (id, cadence, list, href) {
      var n = typeof list === 'number' ? list : list.length;
      out.push({ id: id, cadence: cadence, count: n, first: typeof list === 'number' ? '' : person(list), href: href });
    };
    put('rosterGone', 'weekly', rosterGone(d), '#/rosters');
    put('addresses', 'weekly', +d.addressMismatches || 0, '#/people/families/spouse-addresses');
    put('location', 'weekly', d.location === 'missing' || d.location === 'review' ? 1 : 0, '#/settings/general'); out[out.length - 1].kind = d.location || '';
    if (d.careConcern) { put('careConcern', 'monthly', 1, '#/settings/visits'); out[out.length - 1].kind = d.careConcern; }
    // Pastoral care (Visits.healthLines: counts only): overdue visits, visitors over the limit, safeguarding checks, monthly returns, Care Group leaders' lists
    (d.careLines || []).forEach(function (l) { put(l.id, l.every === 'week' ? 'weekly' : 'monthly', +l.n || 0, '#/visits/overview'); });
    var petty = function (cadence, rows) { if (d.petty) rows.forEach(function (r) { put(r[0], cadence, +d.petty[r[1]] || 0, r[2]); }); };
    petty('weekly', [['pettyWaiting', 'waitingLong', '#/petty/waiting'], ['pettyOwed', 'owedLong', '#/petty/spends'],
      ['pettySlips', 'slipToAdd', '#/petty/spends'], ['pettyMismatch', 'mismatched', '#/petty']]);
    put('marriage', 'fortnightly', marriage(d), '#/people');
    put('unreachable', 'fortnightly', unreachable(d), '#/people');
    put('noLeader', 'fortnightly', noLeader(d), '#/groups');
    petty('fortnightly', [['pettySplits', 'splits', '#/petty/spends'], ['pettyLost', 'slipLost', '#/petty/spends'], ['pettyOwn', 'ownApprovals', '#/petty/spends'],
      ['pettySelfTins', 'selfOnTins', '#/petty'], ['pettyAdjustWaiting', 'adjustWaiting', '#/petty/waiting']]);
    put('lateDeclines', 'fortnightly', lateDeclines(d), '#/rosters');
    put('thinTeams', 'monthly', thinTeams(d), '#/rosters/teams');
    put('trainees', 'monthly', trainees(d), '#/rosters/teams');
    put('retention', 'monthly', retention(d), '#/privacy/retention');
    petty('monthly', [['pettyNotClosed', 'notClosed', '#/petty/month'], ['pettyNotConfirmed', 'notConfirmed', '#/petty/month'], ['pettyAdjusted', 'adjustments', '#/petty/month']]);
    return out;
  }

  /** What the pastoral care reminder robot counted at its last run (robotStatus/care: counts only): emails that failed, and people whose
   *  copy of an address is missing or out of date. Nothing until it has run once. */
  function careMail(rs) {
    if (!rs) return [];
    var n = function (x) { return typeof x === 'number' && x > 0 ? x : 0; };
    return [{ id: 'careMailFailed', cadence: 'weekly', count: n(rs.failed), first: '', href: '#/settings/reminders' }, { id: 'careMailAddress', cadence: 'weekly', count: n(rs.noCopy), first: '', href: '#/people' }];
  }

  /** Phone notifications, from the two robots' own records (robotStatus/push and robotStatus/reminders: counts only): nudges that failed and
   *  phones taken off in the last two days, and the message robot not seen for more than a day. Nothing until a record exists. */
  function push(msg, rem, now) {
    var at = function (s) { var t = Date.parse(s || ''); return isNaN(t) ? 0 : t; }, recent = function (s) { return now - at(s) < 2 * 864e5; };
    var n = function (x) { return typeof x === 'number' && x > 0 ? x : 0; };
    var m = msg && recent(msg.lastWork) ? msg : {}, r = rem && recent(rem.lastRun) ? rem : {};
    var line = function (id, count) { return { id: id, cadence: 'weekly', count: count, first: '', href: '#/settings/reminders' }; };
    return [line('pushFailed', n(m.nudgeFailed) + n(r.nudgeFailed)), line('pushGone', n(m.devicesOff) + n(r.devicesOff)),
      line('pushStopped', msg && at(msg.lastRun) && now - at(msg.lastRun) > 864e5 ? 1 : 0)];
  }

  /** The roster on small pages (Store.rosterPagesState): only the one thing somebody must do by hand, a missing database index. */
  function rosterPages(why) { return why === 'index' ? [{ id: 'rosterPages', cadence: 'weekly', count: 1, first: '', href: '#/rosters/setup/pages' }] : []; }

  var Health = { run: run, careMail: careMail, push: push, rosterPages: rosterPages, rosterGone: rosterGone, marriage: marriage, unreachable: unreachable, noLeader: noLeader, lateDeclines: lateDeclines, thinTeams: thinTeams, trainees: trainees, retention: retention, isGone: isGone };
  if (typeof module !== 'undefined' && module.exports) { module.exports = Health; }
  return Health;
})();
