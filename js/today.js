/*
 * Church & Trellis – Serving today (Rostering step 17): what the page for the day of a service holds – who is on, who said no and
 * which places are empty. The screen is js/today-ui.js.
 *
 * It works only from the lists a phone already holds, and writes nothing. Published rosters only: never a draft, never a month
 * that hasn't been published. Never a reason: nothing about why someone said no or is away is read or passed on.
 *
 * Who sees what is decided before this is called (js/today-ui.js asks Hub.can) and arrives as `view`:
 *   { all: true }               every department with its answers and empty places;
 *   { all: false, led: [ids] }  the departments they lead with answers and empty places; every other department as names only –
 *                               those entries carry a person's id and nothing else, so a screen can't show what it was never given.
 *
 * Pure: no DOM, no Store. Tested with node: tests/today.test.js.
 */
var Today = (function () {
  'use strict';
  var R = typeof RosterCore !== 'undefined' ? RosterCore : require('./roster.js');
  /** On a scheduled position whose person hasn't been asked yet (added to a published month, waiting for Send updates): js/mod-rosters.js. */
  var NOT_ASKED = 9999999999999;

  /** Is there a published roster for this month? A draft or ready month isn't. A month with no record counts as published (every roster
   *  from before drafts) once somebody is on it; with nobody on it at all, nothing has been rostered. */
  function monthOut(data, ym) {
    if (R.periodState(data.periods, ym) !== 'published') return 'draft';
    if ((data.periods || []).some(function (p) { return p.id === ym; })) return 'on';
    var on = {}; (data.services || []).forEach(function (s) { if (R.monthOf(s.date) === ym) on[s.id] = true; });
    return (data.assignments || []).some(function (a) { return on[a.serviceId] && !R.isDraft(a); }) ? 'on' : 'none';
  }

  function answer(a) { return a.status === 'declined' ? 'no' : a.status === 'accepted' ? 'yes' : a.askedAt === NOT_ASKED ? 'untold' : 'waiting'; }

  /** One position with its answers: the people, and one entry in `open` for each place still to be filled. A place someone said no to,
   *  and nobody has taken, carries that person's scheduled position (`declined`); the other open places are empty. */
  function full(p, svc, rows, runs) {
    var needed = runs ? R.neededFor(p, svc) : 0;
    var filled = rows.filter(function (a) { return a.status !== 'declined' && !a.trainee; }).length, free = Math.max(0, needed - filled);
    var people = [], open = [];
    rows.forEach(function (a) {
      var x = { aid: a.id, personId: a.personId, answer: answer(a) };
      if (a.trainee) x.learning = true;
      if (x.answer === 'no' && !a.trainee && open.length < free) open.push({ declined: x }); else people.push(x);
    });
    while (open.length < free) open.push({ declined: null });
    return { id: p.id, name: p.name, needed: needed, people: people, open: open };
  }

  /**
   * data: { services, teams (in the church's order), positions (communion: true marked), assignments, periods (rosterPeriods),
   * specialSlots: [ids], noCommunion: [service ids] }; day: 'yyyy-mm-dd'; view: see the top of this file.
   * → { day, services: [{ service, state: 'on'|'draft'|'none', departments: [{ id, name, answers, positions, need }], need }],
   *     need: places still to fill in the departments shown with answers, mine: how many of their positions run today,
   *     untold: [{ aid, teamId }] }
   * A cancelled service is left out. A service whose month isn't published has no departments.
   */
  function page(data, day, view) {
    var out = { day: day, services: [], need: 0, mine: 0, untold: [] };
    if (!view || !data) return out;
    var led = view.all ? [] : view.led || [], seen = function (id) { return view.all || led.indexOf(id) >= 0; };
    var teams = (data.teams || []).slice();
    if (!view.all) teams = teams.filter(function (t) { return seen(t.id); }).concat(teams.filter(function (t) { return !seen(t.id); }));   // their own first
    var todays = (data.services || []).filter(function (s) { return s.date === day && !R.isCancelled(s); })
      .sort(function (a, b) { var x = a.time || '', y = b.time || ''; return x < y ? -1 : x > y ? 1 : 0; });
    todays.forEach(function (svc) {
      var entry = { service: svc, state: monthOut(data, R.monthOf(svc.date)), departments: [], need: 0 };
      out.services.push(entry);
      if (entry.state !== 'on') return;
      var here = (data.assignments || []).filter(function (a) { return a.serviceId === svc.id && !R.isDraft(a); });
      teams.forEach(function (t) {
        var answers = seen(t.id), dept = { id: t.id, name: t.name, answers: answers, positions: [], need: 0 };
        (data.positions || []).forEach(function (p) {
          if (p.teamId !== t.id) return;
          var rows = here.filter(function (a) { return a.positionId === p.id; }), runs = R.runsAt(p, svc, data.specialSlots, data.noCommunion);
          if (!answers) {
            var names = rows.filter(function (a) { return a.status !== 'declined'; }).map(function (a) { return { personId: a.personId }; });
            if (names.length) dept.positions.push({ id: p.id, name: p.name, people: names });
            return;
          }
          if (!runs && !rows.length) return;
          var x = full(p, svc, rows, runs);
          dept.positions.push(x); dept.need += x.open.length; out.mine++;
          x.people.forEach(function (q) { if (q.answer === 'untold') out.untold.push({ aid: q.aid, teamId: t.id }); });
        });
        if (dept.positions.length) entry.departments.push(dept);
        entry.need += dept.need;
      });
      out.need += entry.need;
    });
    return out;
  }

  return { NOT_ASKED: NOT_ASKED, monthOut: monthOut, page: page };
})();
if (typeof module !== 'undefined') module.exports = Today;
