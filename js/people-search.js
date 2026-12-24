/*
 * Church & Trellis – advanced people search, modelled on Elvanto's (People → Advanced Search).
 * Pure functions, tested with node: tests/people-search.test.js.
 *
 *  - A search is a list of filters { field, op, value, value2, unit } and a match: 'all', 'any' or 'logic'
 *    (your own logic with the filters' numbers, e.g. "(1 AND 2) OR (3 AND NOT 4)").
 *  - The People module turns each person into a record { id, values: { fieldKey: value } } holding only the fields the
 *    signed-in role may see, and describes each field's type: text, choice, list (several values), number, date,
 *    anniv (birthday-style: day and month, every year) or yesno.
 *  - Dates are 'yyyy-mm-dd' (longer timestamps are cut to the day); anniv values may also be 'mm-dd' (no year known).
 */
var PeopleSearch = (function () {
  'use strict';
  /** Texts people see, in their language when the app has one (I18n); plain English in tests. TX marks a text kept as it
   *  is in a list and translated where it is shown. */
  function T(s, v) {
    if (typeof I18n !== 'undefined' && I18n.t) return I18n.t(s, v);
    return v ? s.replace(/\{(\w+)\}/g, function (m, k) { return k in v ? String(v[k]) : m; }) : s;
  }
  function TX(s) { return s; }
  /** Characters that never appear in names or contact details are removed without splitting the word ("dougl;as" →
   *  "douglas"). Kept: letters, digits, spaces, apostrophes (straight and curly, as phones type: O’Neill), hyphens,
   *  @ . + for emails and phone numbers, and quotes for exact phrases. */
  function clean(s) { return String(s || '').replace(/[^\p{L}\p{M}\p{N}\s'’‘\-@.+"“”„]/gu, ''); }
  /** The words someone typed, e.g. "andr pi" → ['andr', 'pi']. Words in quotes stay together as one exact phrase:
   *  '"amber glen" pike' → ['amber glen', 'pike'] (straight or curly quotes, as phones type them). */
  function words(q) {
    var out = [], re = /["“”„]([^"“”„]*)["“”„]?|(\S+)/g, m, str = clean(q).trim();
    while ((m = re.exec(str))) { var w = (m[1] !== undefined ? m[1] : m[2]).replace(/\s+/g, ' ').trim(); if (w) out.push(w); }
    return out;
  }
  /** Short forms and full names, both ways, from the duplicate finder's list (Duplicates.SHORT): douglas ↔ doug, bill ↔ william. */
  var ALTS = null;
  function alts(w) {
    if (!ALTS) {
      ALTS = {};
      var D = (typeof window !== 'undefined' && window.Duplicates) || null;
      if (!D && typeof require !== 'undefined') { try { D = require('./duplicates.js'); } catch (e) { D = null; } }
      ((D && D.SHORT) || []).forEach(function (line) {
        var ws = line.split(' ');
        ws.forEach(function (k) { ALTS[k] = ALTS[k] || []; ws.forEach(function (o) { if (o !== k && ALTS[k].indexOf(o) < 0) ALTS[k].push(o); }); });
      });
    }
    return ALTS[String(w || '').toLowerCase()] || [];
  }
  /** Is a whole word in the text? ("rob" is in "rob pike" but not in "amy robinson") */
  function wholeWord(t, a) {
    var i = t.indexOf(a), letter = /[\p{L}\p{M}]/u;
    while (i >= 0) {
      if (!letter.test(t.charAt(i - 1) || ' ') && !letter.test(t.charAt(i + a.length) || ' ')) return true;
      i = t.indexOf(a, i + 1);
    }
    return false;
  }
  /** One word typed, found in a (lower-case) text: anywhere as typed ("andr" in Andrew), or another form of the name as a
   *  whole word ("bill" finds William; "robert" finds Rob, but not Robinson). */
  function found(t, w) { return t.indexOf(w) >= 0 || alts(w).some(function (a) { return wholeWord(t, a); }); }
  var OPS = {
    text: [['eq', TX('Equals')], ['ne', TX('Does not equal')], ['has', TX('Contains')], ['nhas', TX('Does not contain')], ['starts', TX('Starts with')], ['empty', TX('Is empty')], ['nempty', TX('Is not empty')]],
    choice: [['eq', TX('Is')], ['ne', TX('Is not')], ['empty', TX('Is empty')], ['nempty', TX('Is not empty')]],
    list: [['inc', TX('Includes')], ['ninc', TX('Does not include')], ['empty', TX('Is empty')], ['nempty', TX('Is not empty')]],
    number: [['eq', TX('Equals')], ['ne', TX('Does not equal')], ['gt', TX('Is more than')], ['lt', TX('Is less than')], ['between', TX('Is between')], ['empty', TX('Is empty')], ['nempty', TX('Is not empty')]],
    date: [['eq', TX('Equals')], ['ne', TX('Does not equal')], ['after', TX('Is after')], ['before', TX('Is before')], ['last', TX('Is in the last')], ['nlast', TX('Is not in the last')],
      ['between', TX('Is between')], ['next', TX('Is in the next')], ['nnext', TX('Is not in the next')], ['empty', TX('Is empty')], ['nempty', TX('Is not empty')]],
    anniv: [['next', TX('Is in the next')], ['last', TX('Was in the last')], ['month', TX('Is in the month')], ['eq', TX('Is on')], ['empty', TX('Is empty')], ['nempty', TX('Is not empty')]],
    yesno: [['yes', TX('Is yes')], ['no', TX('Is no')]]
  };
  var UNITS = [['days', TX('days')], ['weeks', TX('weeks')], ['months', TX('months')], ['years', TX('years')]];
  var MONTHS = [TX('January'), TX('February'), TX('March'), TX('April'), TX('May'), TX('June'), TX('July'), TX('August'), TX('September'), TX('October'), TX('November'), TX('December')];
  var NO_VALUE = { empty: 1, nempty: 1, yes: 1, no: 1 };

  function opsFor(type) { return OPS[type] || OPS.text; }
  function opLabel(type, op) { var o = opsFor(type).filter(function (x) { return x[0] === op; })[0]; return o ? T(o[1]) : op; }
  /** What kind of value box an operator needs: 'none', 'one', 'two' (between), 'span' (number + unit), 'month'. */
  function valueKind(type, op) {
    if (NO_VALUE[op]) return 'none';
    if (op === 'between') return 'two';
    if (op === 'last' || op === 'nlast' || op === 'next' || op === 'nnext') return 'span';
    if (op === 'month') return 'month';
    return 'one';
  }

  /* ---------- dates (all local, no time zones) ---------- */
  function parse(s) { var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s || ''); return m ? new Date(+m[1], m[2] - 1, +m[3]) : null; }
  function iso(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function day(s) { return String(s || '').slice(0, 10); }
  function shift(d, n, unit, sign) {
    var r = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    n = n * sign;
    if (unit === 'weeks') r.setDate(r.getDate() + 7 * n);
    else if (unit === 'months') r.setMonth(r.getMonth() + n);
    else if (unit === 'years') r.setFullYear(r.getFullYear() + n);
    else r.setDate(r.getDate() + n);
    return r;
  }
  function daysBetween(a, b) { return Math.round((b - a) / 86400000); }
  /** mm-dd of a birthday-style value ('yyyy-mm-dd' or 'mm-dd'), or ''. */
  function md(v) { v = String(v || ''); var m = /^(?:\d{4}-)?(\d\d)-(\d\d)$/.exec(v.slice(0, 10)) || /^\d{4}-(\d\d)-(\d\d)/.exec(v); return m ? m[1] + '-' + m[2] : ''; }
  /** The date of this mm-dd in a given year (29 Feb becomes 1 Mar in other years). */
  function onYear(mmdd, y) { var d = new Date(y, +mmdd.slice(0, 2) - 1, +mmdd.slice(3)); return d; }
  function daysUntil(mmdd, t) { var d = onYear(mmdd, t.getFullYear()); if (d < t) d = onYear(mmdd, t.getFullYear() + 1); return daysBetween(t, d); }
  function daysSince(mmdd, t) { var d = onYear(mmdd, t.getFullYear()); if (d > t) d = onYear(mmdd, t.getFullYear() - 1); return daysBetween(d, t); }

  function empty(v) { return v == null || v === '' || (Array.isArray(v) && !v.length); }
  function low(v) { return String(v == null ? '' : v).trim().toLowerCase(); }

  /** Does one record value match one filter? */
  function test(type, f, v, today) {
    var t = parse(today) || new Date();
    if (f.op === 'empty') return empty(v);
    if (f.op === 'nempty') return !empty(v);
    if (type === 'yesno') return f.op === 'yes' ? !!v : !v;
    var want = low(f.value);
    if (f.op === 'eq' || f.op === 'ne' || f.op === 'starts') want = want.replace(/^["\u201c\u201d\u201e]+|["\u201c\u201d\u201e]+$/g, '').trim();   // quotes typed round a value: the value itself
    if (type === 'list') {
      var has = (v || []).some(function (x) { return low(x) === want; });
      return f.op === 'inc' ? has : !has;
    }
    if (type === 'text' || type === 'choice') {
      var s = low(Array.isArray(v) ? v.join(', ') : v).replace(/\s+/g, ' ');
      if (f.op === 'eq') return s === want;
      if (f.op === 'ne') return s !== want;
      if (f.op === 'has') return words(want).every(function (w) { return found(s, w); });   // "andr pi" finds Andrew Pike; "bill" finds William
      if (f.op === 'nhas') return !words(want).every(function (w) { return found(s, w); });
      if (f.op === 'starts') return s.indexOf(want) === 0;
      return false;
    }
    if (type === 'number') {
      var n = empty(v) ? NaN : Number(v), a = Number(f.value), b = Number(f.value2);
      if (f.op === 'ne') return isNaN(n) || n !== a;
      if (isNaN(n)) return false;
      if (f.op === 'eq') return n === a;
      if (f.op === 'gt') return n > a;
      if (f.op === 'lt') return n < a;
      if (f.op === 'between') return n >= Math.min(a, b) && n <= Math.max(a, b);
      return false;
    }
    if (type === 'anniv') {
      var m = md(v);
      if (!m) return false;
      if (f.op === 'month') return +m.slice(0, 2) === Number(f.value);
      if (f.op === 'eq') return m === md(f.value);
      var span = daysBetween(t, shift(t, Number(f.value), f.unit, 1));
      if (f.op === 'next') return daysUntil(m, t) <= span;
      if (f.op === 'last') return daysSince(m, t) <= span;
      return false;
    }
    // date
    var d = day(v), x = day(f.value), y = day(f.value2);
    if (f.op === 'ne') return d !== x;
    if (f.op === 'nlast' || f.op === 'nnext') { if (!d) return true; }
    else if (!d) return false;
    if (f.op === 'eq') return d === x;
    if (f.op === 'after') return d > x;
    if (f.op === 'before') return d < x;
    if (f.op === 'between') { var lo = x < y ? x : y, hi = x < y ? y : x; return d >= lo && d <= hi; }
    var ti = iso(t);
    if (f.op === 'last' || f.op === 'nlast') { var from = iso(shift(t, Number(f.value), f.unit, -1)); var inLast = d >= from && d <= ti; return f.op === 'last' ? inLast : !inLast; }
    if (f.op === 'next' || f.op === 'nnext') { var to = iso(shift(t, Number(f.value), f.unit, 1)); var inNext = d >= ti && d <= to; return f.op === 'next' ? inNext : !inNext; }
    return false;
  }

  /* ---------- your own logic: numbers, AND, OR, NOT and brackets ---------- */
  function tokens(s) {
    var out = [], re = /\s*(\d+|\(|\)|and\b|or\b|not\b|&&|\|\||!|&|\||\S+)/gi, m;
    while ((m = re.exec(s)) && m[0].trim()) {
      var w = m[1].toLowerCase();
      out.push(w === '&&' || w === '&' ? 'and' : w === '||' || w === '|' ? 'or' : w === '!' ? 'not' : w);
    }
    return out;
  }
  /**
   * Turn logic like "1 AND (2 OR 3)" into a tree, checking it against the number of filters.
   * Returns { tree } or { error } in plain English. AND is worked out before OR, as in arithmetic.
   */
  function parseLogic(s, count) {
    var tk = tokens(String(s || '')), i = 0, used = {};
    if (!tk.length) return { error: T('Type your own logic, for example 1 AND (2 OR 3).') };
    function fail(msg) { throw new Error(msg); }
    function factor() {
      var t = tk[i];
      if (t === undefined) fail(T('The logic stops too early – something is missing at the end.'));
      if (t === 'not') { i++; return { not: factor() }; }
      if (t === '(') {
        i++; var e = expr();
        if (tk[i] !== ')') fail(T('A bracket “(” isn’t closed – add a “)”.'));
        i++; return e;
      }
      if (/^\d+$/.test(t)) {
        var n = +t; if (n < 1 || n > count) fail(T('There is no filter {n} – the filters are numbered 1 to {count}.', { n: n, count: count }));
        i++; used[n] = 1; return { n: n };
      }
      if (t === ')') fail(T('There is a “)” without a matching “(”.'));
      if (t === 'and' || t === 'or') fail(T('“{word}” needs a filter number before it.', { word: t.toUpperCase() }));
      fail(T('“{word}” isn’t understood – use filter numbers, AND, OR, NOT and brackets.', { word: t }));
    }
    function term() { var l = factor(); while (tk[i] === 'and') { i++; l = { and: [l, factor()] }; } return l; }
    function expr() { var l = term(); while (tk[i] === 'or') { i++; l = { or: [l, term()] }; } return l; }
    try {
      var tree = expr();
      if (i < tk.length && !/^(\d+|\(|\)|not)$/.test(tk[i])) fail(T('“{word}” isn’t understood – use filter numbers, AND, OR, NOT and brackets.', { word: tk[i] }));
      if (i < tk.length) fail(tk[i] === ')' ? T('There is a “)” without a matching “(”.') : T('Put AND or OR between filter {n} and “{word}”.', { n: tk[i - 1] || '', word: tk[i] }));
      var unused = []; for (var k = 1; k <= count; k++) if (!used[k]) unused.push(k);
      return { tree: tree, unused: unused };
    } catch (e) { return { error: e.message }; }
  }
  function evalTree(t, hits) {
    if (t.n) return hits[t.n - 1];
    if (t.not) return !evalTree(t.not, hits);
    if (t.and) return evalTree(t.and[0], hits) && evalTree(t.and[1], hits);
    return evalTree(t.or[0], hits) || evalTree(t.or[1], hits);
  }

  /** Is a filter filled in? Returns '' or what is missing, in plain English. */
  function incomplete(f, fields) {
    var def = fields[f.field];
    if (!def) return T('choose what to search on');
    if (!opsFor(def.type).some(function (o) { return o[0] === f.op; })) return T('choose how to compare');
    var k = valueKind(def.type, f.op), has = function (v) { return v != null && String(v).trim() !== ''; };
    if (k === 'one' && !has(f.value)) return T('fill in a value');
    if (k === 'two' && (!has(f.value) || !has(f.value2))) return T('fill in both values');
    if (k === 'span' && (!has(f.value) || isNaN(Number(f.value)) || Number(f.value) < 0)) return T('fill in how many {unit}', { unit: T(f.unit || 'days') });
    if (k === 'month' && !has(f.value)) return T('choose a month');
    if (def.type === 'number' && k !== 'none' && (isNaN(Number(f.value)) || (k === 'two' && isNaN(Number(f.value2))))) return T('use a number');
    return '';
  }

  /**
   * Run a search. search: { match: 'all'|'any'|'logic', logic, filters }. fields: { key: { type } }.
   * A record may give other ways to write a value in alts: { key: [...] } (e.g. what someone is known as).
   * Returns { ids } (matching record ids, in the records' order) or { error }.
   */
  function run(records, search, fields, today) {
    var fs = search.filters || [];
    for (var i = 0; i < fs.length; i++) { var miss = incomplete(fs[i], fields); if (miss) return { error: T('Filter {n}: {problem}.', { n: i + 1, problem: miss }) }; }
    var tree = null;
    if (search.match === 'logic') { var pl = parseLogic(search.logic, fs.length); if (pl.error) return { error: pl.error }; tree = pl.tree; }
    var ids = (records || []).filter(function (r) {
      if (!fs.length) return true;
      var hits = fs.map(function (f) {
        var t = fields[f.field].type, one = test(t, f, r.values[f.field], today), alts = (r.alts && r.alts[f.field]) || [];
        if (!alts.length || f.op === 'empty' || f.op === 'nempty') return one;
        // Other ways to write the same value (e.g. "known as"): any of them may match; "does not" means none of them does
        var each = alts.map(function (a) { return test(t, f, a, today); });
        return f.op === 'ne' || f.op === 'nhas' ? one && each.every(Boolean) : one || each.some(Boolean);
      });
      if (tree) return evalTree(tree, hits);
      return search.match === 'any' ? hits.some(Boolean) : hits.every(Boolean);
    }).map(function (r) { return r.id; });
    return { ids: ids };
  }

  /* ---------- saved searches (settings.smartLists): everyone who signs in can read them ---------- */
  var SAVED_MAX = 30, NAME_MAX = 60;
  /** Lists to choose from whose values are a person's or a family's name. */
  var NAMES_PEOPLE = { household: 1, guardians: 1 };
  /** Dates that are a person's own: one exact day of these could point to someone. */
  var OWN_DATES = { birthDate: 1, birthday: 1, wedding: 1, died: 1 };

  /** The search as it is kept: only the values its comparisons use, so nothing typed earlier is saved with it. */
  function tidy(search, fields) {
    var match = search.match === 'any' || search.match === 'logic' ? search.match : 'all';
    return { match: match, logic: match === 'logic' ? String(search.logic || '').trim() : '', filters: (search.filters || []).map(function (f) {
      var def = fields[f.field], k = def ? valueKind(def.type, f.op) : 'none', out = { field: f.field, op: f.op };
      if (k !== 'none') out.value = String(f.value);
      if (k === 'two') out.value2 = String(f.value2);
      if (k === 'span') out.unit = f.unit || 'days';
      return out;
    }) };
  }
  /** Can a saved search be run by someone who may search on `fields`? '' or why not, in plain English. */
  function cantRun(search, fields) {
    var fs = (search && search.filters) || [];
    for (var i = 0; i < fs.length; i++) if (!Object.prototype.hasOwnProperty.call(fields, fs[i].field) || incomplete(fs[i], fields)) return T('This search uses something you can’t search on.');
    if (search && search.match === 'logic') return parseLogic(search.logic, fs.length).error || '';
    return '';
  }
  /** May this filter's value be read by everyone? Only what is picked from a list, a number, or a date that points to nobody:
   *  never anything typed (names, phone numbers, addresses, notes), a person's or family's name, or one person's own exact day. */
  function openValue(f, def) {
    var k = valueKind(def.type, f.op);
    if (k === 'none') return true;
    if (def.type === 'choice' || def.type === 'list') return !NAMES_PEOPLE[f.field] && (def.options || []).map(String).indexOf(String(f.value)) >= 0;
    if (def.type === 'number') return !isNaN(Number(f.value)) && (k !== 'two' || !isNaN(Number(f.value2)));
    if (def.type !== 'date' && def.type !== 'anniv') return false;
    if (k === 'span') return !isNaN(Number(f.value)) && UNITS.some(function (u) { return u[0] === (f.unit || 'days'); });
    if (k === 'month') return /^([1-9]|1[0-2])$/.test(String(f.value));
    var isDate = function (v) { return /^\d{4}-\d\d-\d\d$/.test(String(v)); };   // never a word typed into a date box
    if (!isDate(f.value) || (k === 'two' && !isDate(f.value2))) return false;
    if (OWN_DATES[f.field] && (f.op === 'eq' || f.op === 'ne' || (k === 'two' && day(f.value) === day(f.value2)))) return false;
    return true;
  }
  /** May this search be saved beside the `others` already saved? '' or why not. */
  function cantSave(search, fields, others) {
    if ((others || []).length >= SAVED_MAX) return T('There are already {n} saved searches. Delete one first.', { n: SAVED_MAX });
    var why = cantRun(search, fields);
    if (why) return why;
    var typed = (search.filters || []).filter(function (f) { return !openValue(f, fields[f.field]); })[0];
    return typed ? T('Everyone who signs in can read a saved search, so it can’t keep what is in “{field}”.', { field: fields[typed.field].label }) : '';
  }
  /** A saved search's name: tidied and cut to length; '' or why it can't be used (`others`: the other saved searches). */
  function cleanName(name) { return String(name || '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim(); }
  function nameProblem(name, others) {
    if (!name) return T('Give the search a name.');
    return (others || []).some(function (x) { return low(x.name) === low(name); }) ? T('There is already a saved search with that name.') : '';
  }

  /** A filter in words, e.g. "Age is more than 18" or "Birthday is in the next 2 weeks". */
  function describe(f, def, show) {
    if (!def) return '';
    var k = valueKind(def.type, f.op), v = show ? show(f.value) : f.value, v2 = show ? show(f.value2) : f.value2;
    var tail = k === 'none' ? '' : k === 'two' ? ' ' + T('{a} and {b}', { a: v, b: v2 }) : k === 'span' ? ' ' + f.value + ' ' + T(f.unit || 'days') : k === 'month' ? ' ' + (MONTHS[Number(f.value) - 1] ? T(MONTHS[Number(f.value) - 1]) : '') : ' “' + v + '”';
    return def.label + ' ' + opLabel(def.type, f.op).toLowerCase() + tail;
  }

  /** Sort helper for result columns: empty values last; numbers and dates in order; text alphabetically. */
  function compare(a, b) {
    var ea = empty(a), eb = empty(b);
    if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1;
    if (Array.isArray(a)) a = a.join(', ');
    if (Array.isArray(b)) b = b.join(', ');
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    if (typeof a === 'boolean') return (a === b) ? 0 : a ? -1 : 1;
    return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
  }

  return { words: words, alts: alts, found: found, OPS: OPS, UNITS: UNITS, MONTHS: MONTHS, opsFor: opsFor, opLabel: opLabel, valueKind: valueKind, test: test, parseLogic: parseLogic,
    incomplete: incomplete, run: run, SAVED_MAX: SAVED_MAX, NAME_MAX: NAME_MAX, tidy: tidy, cantRun: cantRun, cantSave: cantSave, cleanName: cleanName, nameProblem: nameProblem, describe: describe, compare: compare, md: md };
})();
if (typeof module !== 'undefined') module.exports = PeopleSearch;
