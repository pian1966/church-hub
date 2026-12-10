/* Church & Trellis – the Petty cash reports (docs/PETTY-CASH-PLAN.md, "Reports"): which dates, which tins, confirmed or not,
 * and the totals. Pure: it only reads tins, entries and month records; every sum is Petty's (js/petty.js).
 * The screen is js/mod-petty.js. Test: node tests/petty-report.test.js */
var PettyReport = (function () {
  'use strict';
  var P = typeof Petty !== 'undefined' ? Petty : require('./petty.js');
  var KINDS = ['year', 'quarter', 'month', 'dates'];
  var WHICH = ['both', 'confirmed', 'unconfirmed'];

  function two(n) { return (n < 10 ? '0' : '') + n; }
  /** The last day of a month 'YYYY-MM'. */
  function lastDay(m) { return m + '-' + two(new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate()); }
  /** The first day `n` months after (or before) a first-of-the-month date. */
  function plus(date, n) { var x = +date.slice(0, 4) * 12 + (+date.slice(5, 7) - 1) + n; return Math.floor(x / 12) + '-' + two(x % 12 + 1) + '-01'; }
  function dayBefore(date) { return lastDay(plus(date, -1).slice(0, 7)); }
  function earliest(entries, today) {
    return (entries || []).reduce(function (a, e) { return e.date && e.status !== 'draft' && e.date < a ? e.date : a; }, today);
  }
  /** The financial years there is something to report on, newest first: [{ from, to }]. */
  function years(entries, settings, today) {
    var out = [], first = P.yearStart(settings, earliest(entries, today));
    for (var y = P.yearStart(settings, today); y >= first && out.length < 30; y = plus(y, -12)) out.push({ from: y, to: dayBefore(plus(y, 12)) });
    return out;
  }
  /** The quarters of those years that have begun, newest first: [{ from, to, n: 1–4, year: the financial year's first day }]. */
  function quarters(entries, settings, today) {
    var out = [];
    years(entries, settings, today).forEach(function (y) {
      for (var n = 4; n >= 1; n--) {
        var from = plus(y.from, (n - 1) * 3);
        if (from <= today) out.push({ from: from, to: dayBefore(plus(from, 3)), n: n, year: y.from });
      }
    });
    return out;
  }
  /** The months since the first entry, newest first: ['YYYY-MM']. */
  function monthList(entries, today) {
    var out = [], first = P.monthOf(earliest(entries, today));
    for (var m = P.monthOf(today); m >= first && out.length < 120; m = P.monthBefore(m)) out.push(m);
    return out;
  }
  /** The dates a choice covers: { from, to }, or null while it isn't complete (or runs backwards).
   *  choice: { kind, year: a year's first day, quarter: a quarter's first day, month: 'YYYY-MM', from, to }. */
  function range(choice) {
    var c = choice || {}, d = /^\d{4}-\d{2}-\d{2}$/;
    if (c.kind === 'year') return d.test(c.year) ? { from: c.year, to: dayBefore(plus(c.year, 12)) } : null;
    if (c.kind === 'quarter') return d.test(c.quarter) ? { from: c.quarter, to: dayBefore(plus(c.quarter, 3)) } : null;
    if (c.kind === 'month') return /^\d{4}-\d{2}$/.test(c.month) ? { from: c.month + '-01', to: lastDay(c.month) } : null;
    return d.test(c.from) && d.test(c.to) && c.from <= c.to ? { from: c.from, to: c.to } : null;
  }
  /** Has a second person confirmed the month this entry is in? A transfer in a report on all tins needs both tins' months;
   *  in a report on one tin, that tin's. months: the pettyMonths records. */
  function confirmed(e, months, tinId) {
    var m = P.monthOf(e.date);
    var ids = e.type !== 'transfer' ? [e.tin] : tinId ? [tinId] : [e.tin, e.toTin];
    return ids.every(function (t) {
      return (months || []).some(function (r) { return r.tin === t && r.month === m && !!r.confirmedBy; });
    });
  }
  function net(entries, tinIds) {
    return tinIds.reduce(function (n, t) { return n + P.cashIn(entries, t); }, 0);
  }
  function totals(rows, tinId, from, to) {
    var es = rows.map(function (r) { return r.e; }), s = P.spentBetween(es, from, to), o = { spent: s.spent, topups: s.topups, adjusted: s.adjusted, byCategory: s.byCategory, movedIn: 0, movedOut: 0 };
    if (tinId) es.forEach(function (e) {
      if (e.type !== 'transfer') return;
      var x = P.effectOn(e, tinId); if (x > 0) o.movedIn += x; else o.movedOut -= x;
    });
    return o;
  }
  /**
   * The report. d: { tins, entries, months, tin: a tin's id or '' for all, from, to, which: 'both' | 'confirmed' | 'unconfirmed' }.
   * Gives { rows: [{ e, confirmed }] oldest first (no drafts, no voided ones), opening, closing (the real cash, whatever was
   * chosen), spent, topups, adjusted, movedIn, movedOut (one tin only), byCategory, byPerson: [{ id, spent }] biggest first,
   * unconfirmed: the same totals for the unconfirmed rows plus count, leftOut: { count, net } what the choice leaves out of
   * the period, notCounted: rows listed whose money has not moved yet, countsBefore / countsAfter: [{ month, change, status }] count
   * differences listed here that belong to a month before the period, and those for a month in it that are dated after it }.
   */
  function build(d) {
    var tinId = d.tin || '', which = WHICH.indexOf(d.which) >= 0 ? d.which : 'both';
    var ids = tinId ? [tinId] : (d.tins || []).map(function (t) { return t.id; });
    var mine = (d.entries || []).filter(function (e) {
      return e && e.date && e.status !== 'draft' && e.status !== 'voided' && (!tinId || e.tin === tinId || (e.type === 'transfer' && e.toTin === tinId));
    });
    var inPeriod = mine.filter(function (e) { return e.date >= d.from && e.date <= d.to; })
      .map(function (e) { return { e: e, confirmed: confirmed(e, d.months, tinId) }; });
    var rows = inPeriod.filter(function (r) { return which === 'both' || r.confirmed === (which === 'confirmed'); })
      .sort(function (a, b) { return a.e.date < b.e.date ? -1 : a.e.date > b.e.date ? 1 : (a.e.createdAt || '') < (b.e.createdAt || '') ? -1 : 1; });
    var left = inPeriod.filter(function (r) { return rows.indexOf(r) < 0; });
    var open = rows.filter(function (r) { return !r.confirmed; });
    var o = totals(rows, tinId, d.from, d.to);
    o.rows = rows;
    o.opening = net(mine.filter(function (e) { return e.date < d.from; }), ids);
    o.closing = net(mine.filter(function (e) { return e.date <= d.to; }), ids);
    var people = {};
    rows.forEach(function (r) { if (r.e.type === 'spend') (people[r.e.by] = people[r.e.by] || []).push(r.e); });
    o.byPerson = Object.keys(people).map(function (id) { return { id: id, spent: P.spentBetween(people[id], d.from, d.to).spent }; })
      .filter(function (x) { return x.spent; }).sort(function (a, b) { return b.spent - a.spent; });
    o.unconfirmed = totals(open, tinId, d.from, d.to);
    o.unconfirmed.count = open.length;
    o.leftOut = { count: left.length, net: net(left.map(function (r) { return r.e; }), ids) };
    o.notCounted = rows.filter(function (r) { return !P.effect(r.e); }).length;
    // A count difference (an adjustment) is dated the day its month was closed – often in the next month, sometimes in the next
    // financial year. So say which months they belong to: those listed here for a month before the period, and those for a month
    // in the period that are dated after it (they are not in these figures).
    var first = P.monthOf(d.from), last = P.monthOf(d.to);
    o.countsBefore = rows.filter(function (r) { return r.e.type === 'adjust' && r.e.month && r.e.month < first; })
      .map(function (r) { return { month: r.e.month, change: P.effect(r.e), status: r.e.status }; });
    o.countsAfter = mine.filter(function (e) { return e.type === 'adjust' && e.date > d.to && e.month && e.month >= first && e.month <= last; })
      .map(function (e) { return { month: e.month, change: P.effect(e), status: e.status }; });
    return o;
  }

  return { KINDS: KINDS, WHICH: WHICH, lastDay: lastDay, years: years, quarters: quarters, monthList: monthList, range: range, confirmed: confirmed, build: build };
})();
if (typeof module !== 'undefined') module.exports = PettyReport;
