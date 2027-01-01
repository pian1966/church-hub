/*
 * Church & Trellis – getting started with rosters: the one list of steps, worked out from what the phone already holds (nothing
 * is read for it). Used by the card on Home (js/getting-started-card.js); tested by tests/getting-started.test.js.
 *
 * A step's state is 'done' only when the records say so, 'todo' when they say it isn't, and 'confirm' when the app can't tell:
 * never a tick for something it only hopes.
 *
 * data: { today: 'yyyy-mm-dd', draftsOn, admin, services, teams, positions, skills, people, assignments, rosterPeriods, awayAsks,
 *         blockOf (a month 'yyyy-mm' → the months of its roster: Store.rosterBlock; without it, that month alone),
 *         slots (the ids of the regular services in Settings → Church Services; without it, every one the services name) }
 * steps(data) → [{ id, n, state, optional, to, act }], and until on 'services' when the open roster's dates stop before its end
 *   n: 1 to 7; 0 for 'prepare', which is there only for an Administrator of a church that has scheduled positions and no drafts.
 *   to: the screen that does it ('rosters/dates' → #/rosters/dates), or ''; act: the button that does it (a data-act), or ''.
 *
 * Pure: no DOM, no Store, no words.
 */
var GettingStarted = (function () {
  'use strict';
  var TOTAL = 7;   // the numbered steps

  function list(x) { return x || []; }
  function byId(rows) { var m = {}; list(rows).forEach(function (r) { m[r.id] = r; }); return m; }
  /** Services from today on that are still being held, by id. */
  function coming(d) { return byId(list(d.services).filter(function (s) { return s.date >= d.today && !s.cancelled; })); }
  /** Positions that belong to a department that exists, by id. */
  function positions(d) {
    var teams = byId(d.teams);
    return byId(list(d.positions).filter(function (p) { return !!teams[p.teamId]; }));
  }
  /** A church with scheduled positions from before draft rosters: everything on it is already out, and nothing was "published". */
  function beforeDrafts(d) { return !d.draftsOn && list(d.assignments).length > 0; }
  /** Has a roster been published? A month published with Check and publish, or a scheduled position volunteers can see. */
  function released(d) {
    if (!d.draftsOn) return false;
    return list(d.rosterPeriods).some(function (p) { return p.state === 'published'; }) || list(d.assignments).some(function (a) { return a.state !== 'draft'; });
  }
  /** Is there still something to get started with? Not once a roster is published; and a church that already has rosters but no
   *  drafts only needs Prepare existing rosters, which is an Administrator's. */
  function show(d) { return !released(d) && !(beforeDrafts(d) && !d.admin); }

  var DAY = 864e5;
  function ms(iso) { return Date.parse(iso + 'T00:00:00Z'); }
  function day(t) { return new Date(t).toISOString().slice(0, 10); }
  /** The first week of from..to (a week ends on a Sunday) with no service at all, cancelled ones counting as dates: the date the services
   *  run to before it, or '' when every week has one. */
  function runsTo(services, today, from, to) {
    var dates = list(services).map(function (s) { return s.date; }).sort(), sunday = ms(from);
    while (new Date(sunday).getUTCDay() !== 0) sunday += DAY;
    for (; sunday <= ms(to); sunday += 7 * DAY) {
      var mon = day(sunday - 6 * DAY), sun = day(sunday);
      if (dates.some(function (x) { return x >= mon && x <= sun; })) continue;
      return dates.filter(function (x) { return x < mon; }).pop() || today;
    }
    return '';
  }
  /** The regular service that runs out first before `to`: { slot, until: its last date }, or null. Spoken for: one held in the last four
   *  weeks, still in Settings' list, and not stopped (Stop holding a regular service marks its last service `ended`). Each is weekly, so it
   *  has run out when its last date is before the last whole week of the roster. */
  function ranOut(d, to) {
    var last = {}, held = {}, since = day(ms(d.today) - 28 * DAY), end = ms(to);
    while (new Date(end).getUTCDay() !== 0) end -= DAY;
    var lastWeek = day(end - 6 * DAY);
    list(d.services).forEach(function (s) {
      var slot = s.slot || s.time;
      if (s.special || !slot || (d.slots && d.slots.indexOf(slot) < 0)) return;
      if (s.date >= since && s.date <= d.today) held[slot] = true;
      if (!last[slot] || s.date > last[slot].date) last[slot] = s;
    });
    return Object.keys(held).filter(function (k) { return !last[k].ended && last[k].date < lastWeek; })
      .sort(function (a, b) { return last[a].date < last[b].date ? -1 : last[a].date > last[b].date ? 1 : a < b ? -1 : 1; })
      .map(function (k) { return { slot: k, until: last[k].date }; })[0] || null;
  }
  /** The rosters that are open (a month from this one on is a draft or ready), soonest first: [{ from, to, until }] – from today or
   *  the roster's first day, to its last day; until: '' when it has dates to its end; slot: the one regular service that runs out, when it does
   *  so before all of them. */
  function openRosters(d) {
    if (!d.draftsOn) return [];
    var seen = {};
    return list(d.rosterPeriods).filter(function (p) { return (p.state === 'draft' || p.state === 'ready') && p.id >= d.today.slice(0, 7); })
      .map(function (p) { return p.id; }).sort().reduce(function (out, ym) {
        var block = list(d.blockOf && d.blockOf(ym)); if (!block.length) block = [ym];
        if (seen[block[0]]) return out;
        seen[block[0]] = true;
        var last = block[block.length - 1], first = block[0] + '-01', from = first > d.today ? first : d.today, to = day(Date.UTC(+last.slice(0, 4), +last.slice(5, 7), 0));
        var until = runsTo(d.services, d.today, from, to), one = ranOut(d, to);
        return out.concat(one && (!until || one.until < until) ? { from: from, to: to, until: one.until, slot: one.slot } : { from: from, to: to, until: until });
      }, []);
  }
  /** The first open roster whose dates stop before its end, or null. */
  function datesShort(d) { return openRosters(d).filter(function (r) { return !!r.until; })[0] || null; }

  function steps(d) {
    var out = released(d), soon = coming(d), pos = positions(d), people = byId(d.people), short = datesShort(d);
    function step(n, id, state, more) { return Object.assign({ id: id, n: n, state: state, optional: false, to: '', act: '' }, more); }
    function yes(x) { return x ? 'done' : 'todo'; }
    var all = [
      step(1, 'services', yes(Object.keys(soon).length && !short), Object.assign({ to: 'rosters/dates' }, short && Object.keys(soon).length ? Object.assign({ until: short.until }, short.slot ? { slot: short.slot } : {}) : {})),
      step(2, 'departments', yes(Object.keys(pos).length), { to: 'rosters/teams' }),
      step(3, 'people', yes(list(d.skills).some(function (k) { var p = people[k.personId]; return !!pos[k.positionId] && !!p && p.active !== false; })), { to: 'rosters/teams' }),
      // Leaving every roster to the office is a choice the app can't see being made
      step(4, 'who', list(d.teams).some(function (t) { return t.rosteredBy === 'leaders' && list(t.leaderIds).length; }) ? 'done' : 'confirm', { optional: true, to: 'rosters/setup' }),
      step(5, 'away', yes(list(d.awayAsks).some(function (q) { return q.to >= d.today; })), { optional: true, act: 'rosters:awayask' }),
      step(6, 'fill', yes(out || list(d.assignments).some(function (a) { return !!soon[a.serviceId] && a.status !== 'declined'; })), { to: 'rosters' }),
      step(7, 'publish', out ? 'done' : beforeDrafts(d) ? 'confirm' : 'todo', { to: 'rosters' })
    ];
    if (beforeDrafts(d) && d.admin) all.unshift(step(0, 'prepare', 'todo', { act: 'rosters:prepareask' }));
    return all;
  }
  /** The one step to show next: the first that isn't done, passing over the optional ones (they are in See all steps). */
  function next(rows) { return list(rows).filter(function (s) { return s.state === 'todo' && !s.optional; })[0] || null; }
  /** How many of the seven are done. */
  function done(rows) { return list(rows).filter(function (s) { return s.n > 0 && s.state === 'done'; }).length; }

  return { TOTAL: TOTAL, steps: steps, next: next, done: done, show: show, released: released, openRosters: openRosters, datesShort: datesShort };
})();
if (typeof module !== 'undefined') module.exports = GettingStarted;
