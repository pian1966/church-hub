/*
 * Church & Trellis – getting started with rosters: the one list of steps, worked out from what the phone already holds (nothing
 * is read for it). Used by the card on Home (js/getting-started-card.js); tested by tests/getting-started.test.js.
 *
 * A step's state is 'done' only when the records say so, 'todo' when they say it isn't, and 'confirm' when the app can't tell:
 * never a tick for something it only hopes.
 *
 * data: { today: 'yyyy-mm-dd', draftsOn, admin, services, teams, positions, skills, people, assignments, rosterPeriods, awayAsks }
 * steps(data) → [{ id, n, state, optional, to, act }]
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

  function steps(d) {
    var out = released(d), soon = coming(d), pos = positions(d), people = byId(d.people);
    function step(n, id, state, more) { return Object.assign({ id: id, n: n, state: state, optional: false, to: '', act: '' }, more); }
    function yes(x) { return x ? 'done' : 'todo'; }
    var all = [
      step(1, 'services', yes(Object.keys(soon).length), { to: 'rosters/dates' }),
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

  return { TOTAL: TOTAL, steps: steps, next: next, done: done, show: show, released: released };
})();
if (typeof module !== 'undefined') module.exports = GettingStarted;
