/* Church & Trellis – Bible reading plans: the rules (no screens). Tested by tests/reading.test.js. The screens are js/mod-reading.js.
 *
 * Church & Trellis shows only WHERE to read each day (a plan is a list of passages) and lets people tick off what they have read in
 * their own Bible – it never shows Bible text, so no Bible licence is needed and nothing is sent to anyone.
 *
 * A person's progress is one small record (state), kept on their own device for now (js/mod-reading.js; keeping it with their other
 * devices is docs/architecture/handover/reading-sync-opus.md):
 *   { plan: 'mcheyne', start: 'YYYY-MM-DD', done: { '<day>': <which of the day's readings are ticked, as a number: 1 = first, 2 = second,
 *     4 = third, 8 = fourth; all four = 15> } }
 * Day 1 is the start date the person chose, then one day each day. A day missed stays open to catch up on later; nothing counts
 * against anyone (no streaks).
 *
 * To add a plan: add it to PLANS (its days as lines of readings separated by |, in js/reading-<name>.js) and its words. */
(function (global) {
  'use strict';
  var TX = function (s) { return s; };   // a text kept in a list, translated where it is shown
  var Mcheyne = (typeof require !== 'undefined' && typeof module !== 'undefined') ? require('./reading-mcheyne.js') : global.ReadingMcheyne;

  /** The plans on offer. groups: how a day's readings are shared out (how many in each group, and its name). */
  var PLANS = [
    { id: 'mcheyne', name: TX('M’Cheyne’s plan'),
      lead: TX('Through the Old Testament once, and the New Testament and Psalms twice, in a year – four readings a day.'),
      days: Mcheyne.days.length, data: Mcheyne.days,
      groups: [{ name: TX('For the family'), n: 2 }, { name: TX('On your own'), n: 2 }] }
  ];
  function plan(id) { return PLANS.filter(function (p) { return p.id === id; })[0] || null; }

  /* ---------- dates (plain YYYY-MM-DD, no time zones) ---------- */
  var ISO = /^\d{4}-\d{2}-\d{2}$/;
  function dayMs(iso) { return Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)); }
  function validDate(iso) { return ISO.test(String(iso || '')) && new Date(dayMs(iso)).toISOString().slice(0, 10) === iso; }
  function addDays(iso, n) { return new Date(dayMs(iso) + n * 864e5).toISOString().slice(0, 10); }
  function between(a, b) { return Math.round((dayMs(b) - dayMs(a)) / 864e5); }

  /* ---------- a day's readings ---------- */
  /** The readings of day n (1-based) as groups: [{ name, refs: [{ i: 0–3, ref }] }]; null when the day isn't in the plan. */
  function readings(planId, n) {
    var p = plan(planId); if (!p || n < 1 || n > p.days) return null;
    var refs = p.data[n - 1].split('|'), at = 0;
    return p.groups.map(function (g) {
      var out = { name: g.name, refs: [] };
      for (var k = 0; k < g.n; k++, at++) out.refs.push({ i: at, ref: refs[at] });
      return out;
    });
  }
  function perDay(planId) { var p = plan(planId); return p ? p.data[0].split('|').length : 0; }
  function fullMask(planId) { return (1 << perDay(planId)) - 1; }

  /* ---------- a person's record ---------- */
  /** A new record: the plan, starting on this day. */
  function begin(planId, start) { return plan(planId) && validDate(start) ? { plan: planId, start: start, done: {} } : null; }
  /** Read a saved record back (anything wrong or missing gives null; odd entries are dropped, never trusted). */
  function parse(text) {
    var r; try { r = JSON.parse(text); } catch (e) { return null; }
    if (!r || typeof r !== 'object' || !plan(r.plan) || !validDate(r.start)) return null;
    var p = plan(r.plan), full = fullMask(r.plan), done = {};
    Object.keys(r.done && typeof r.done === 'object' ? r.done : {}).forEach(function (k) {
      var n = +k, m = +r.done[k];
      if (n >= 1 && n <= p.days && String(n) === k && m > 0 && m <= full && m === Math.floor(m)) done[k] = m;
    });
    return { plan: r.plan, start: r.start, done: done };
  }
  function serialize(state) { return JSON.stringify({ plan: state.plan, start: state.start, done: state.done }); }
  function copy(state) { return { plan: state.plan, start: state.start, done: Object.assign({}, state.done) }; }

  /** Day number for a date: 1 on the start date; below 1 before the start, above the plan's length after it ends. */
  function dayOn(state, iso) { return between(state.start, iso) + 1; }
  function isDone(state, n) { return (state.done[n] || 0) === fullMask(state.plan); }
  /** A copy of the record with one reading ticked or unticked. */
  function toggle(state, n, i) {
    var s = copy(state), p = plan(s.plan); if (!p || n < 1 || n > p.days || i < 0 || i >= perDay(s.plan)) return s;
    var m = (s.done[n] || 0) ^ (1 << i);
    if (m) s.done[n] = m; else delete s.done[n];
    return s;
  }
  /** A copy with all of a day's readings ticked (or, when they all are already, none). */
  function toggleDay(state, n) {
    var s = copy(state), p = plan(s.plan); if (!p || n < 1 || n > p.days) return s;
    if (isDone(s, n)) delete s.done[n]; else s.done[n] = fullMask(s.plan);
    return s;
  }
  function ticked(state, n, i) { return !!((state.done[n] || 0) & (1 << i)); }

  /**
   * How the plan is going on a day. today: the day number now (clamped to the plan); done: whole days finished; part: days with
   * some readings ticked; missed: earlier days not finished (numbers, oldest first); behind: how many; finished: every day done;
   * notStarted: the start date hasn't come; ended: past the last day of the plan; pct: 0–100 of days finished.
   */
  function progress(state, iso) {
    var p = plan(state.plan), raw = dayOn(state, iso), last = p.days;
    var today = Math.min(Math.max(raw, 1), last), done = 0, part = 0, missed = [];
    for (var n = 1; n <= last; n++) {
      if (isDone(state, n)) done++; else if (state.done[n]) part++;
      if (n < today + (raw > last ? 1 : 0) && !isDone(state, n)) missed.push(n);
    }
    return { day: raw, today: today, total: last, done: done, part: part, missed: missed, behind: missed.length, pct: Math.round(done * 100 / last),
      finished: done === last, notStarted: raw < 1, ended: raw > last, onTrack: raw >= 1 && !missed.length };
  }
  /** The state of one day for the year grid: 'done', 'part', 'missed' (earlier and not finished), 'today', or 'ahead'. */
  function dayState(state, n, iso) {
    if (isDone(state, n)) return 'done';
    var raw = dayOn(state, iso);
    if (n < raw) return state.done[n] ? 'part-missed' : 'missed';
    if (n === raw) return state.done[n] ? 'part' : 'today';
    return 'ahead';
  }
  /** The date a day of the plan falls on. */
  function dateOf(state, n) { return addDays(state.start, n - 1); }
  /** The last days up to today, newest last: [{ n, iso, status }] – for the little week on the page. */
  function week(state, iso, count) {
    var out = [], raw = dayOn(state, iso), p = plan(state.plan);
    for (var k = (count || 7) - 1; k >= 0; k--) {
      var n = raw - k; if (n < 1 || n > p.days) continue;
      out.push({ n: n, iso: dateOf(state, n), status: dayState(state, n, iso) });
    }
    return out;
  }

  var Reading = { PLANS: PLANS, plan: plan, readings: readings, perDay: perDay, fullMask: fullMask, begin: begin, parse: parse, serialize: serialize,
    dayOn: dayOn, isDone: isDone, ticked: ticked, toggle: toggle, toggleDay: toggleDay, progress: progress, dayState: dayState, dateOf: dateOf,
    week: week, validDate: validDate, addDays: addDays, between: between };
  if (typeof module !== 'undefined' && module.exports) module.exports = Reading; else global.Reading = Reading;
})(typeof window !== 'undefined' ? window : this);
