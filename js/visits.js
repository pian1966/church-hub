/*
 * Church & Trellis – pastoral care and visits: the rules in one place (docs/PASTORAL-VISITS-PLAN.md; the data layer handover
 * docs/architecture/handover/visits-opus.md section 4). Pure: nothing here reads or writes the database. The screens, js/store.js, the
 * rules tests and the reminder robot all use it; nobody works any of this out again elsewhere. firestore.rules "Pastoral care and visits"
 * enforces the same answers about who sees what (tests/rules-visits.mjs checks, for every read it tries, that canSeeEntry, canSeeVisit and
 * canReadNote give the rules' answer).
 *
 * Two kinds of level, kept apart: the CARE LEVEL of an entry (1 Urgent, 2 Seriously ill, 3 Recovering, 4 Long-term housebound; 0 for
 * someone bereaved or listed for another reason) and the PRIVACY of a note (1 Team, 2 Leader and pastors, 3 Pastors only).
 * Dates are 'yyyy-mm-dd' text, compared as text; today is the church's own day (the caller says which).
 *
 * who (the person asking): { ids: their person ids (a shared sign-in has several), pastor: bool, staff: bool, council: bool,
 *   settings: settings/church, careLeads: settings/careLeads ids, groups: { gid: { leaderIds, memberIds, type } }, ministers: [ids] }
 */
var Visits = (function () {
  'use strict';
  var DAY = 864e5;
  var KINDS = ['visit', 'hospital', 'prayer', 'communion', 'bereavement', 'newcomer', 'welfare', 'call', 'video'];
  var WHERE = ['home', 'hospital', 'carehome', 'church', 'phone', 'other'];
  var CLOSED_WHY = ['recovered', 'moved', 'died', 'declined', 'other'];
  var NEEDS = ['meal', 'lift', 'errand', 'minister', 'communion', 'other'];
  var PRIVACY = { 1: 'Team', 2: 'Leader and pastors', 3: 'Pastors only' };
  var LEVELS = { 1: 'Urgent', 2: 'Seriously ill', 3: 'Recovering', 4: 'Long-term housebound' };
  // The church's plan (section 2), as days: first contact (0 = the same day) and how; then how often and how; a minister every min days
  // (0: every visit; null: when asked). A church may change these (settings.careTimes, the same shape).
  var TIMES = {
    1: { first: 0, firstKind: 'visit', every: 2, kind: 'visit', min: 0 },
    2: { first: 1, firstKind: 'call', every: 7, kind: 'visit', min: 14 },
    3: { first: 2, firstKind: 'call', every: 7, kind: 'call', min: null },
    4: { first: 7, firstKind: 'visit', every: 30, kind: 'visit', min: 90 }
  };
  var LOAD = { max: 5, level2: 1 };
  // Reminder codes (careDue items 'code:yyyy-mm-dd:person'): neutral, so the robot can't tell an operation from a birthday
  var CODES = ['visit', 'late', 'late3', 'list', 'contact', 'round', 'pray', 'help', 'record', 'return', 'check', 'ccheck'];

  /* ---------- dates ---------- */
  function ms(day) { var d = String(day || '').split('-').map(Number); return Date.UTC(d[0], d[1] - 1, d[2]); }
  function day(t) { return new Date(t).toISOString().slice(0, 10); }
  function add(d, n) { return d ? day(ms(d) + n * DAY) : ''; }
  function ymd(d) { return String(d || '').replace(/-/g, ''); }
  function months(a, b) { var x = ms(a), y = ms(b); return (new Date(y).getUTCFullYear() - new Date(x).getUTCFullYear()) * 12 + new Date(y).getUTCMonth() - new Date(x).getUTCMonth(); }

  /* ---------- who sees what (the same answers as firestore.rules) ---------- */
  function st(w) { return (w && w.settings) || {}; }
  function inList(w, list) { return ((w && w.ids) || []).some(function (x) { return (list || []).indexOf(x) >= 0; }); }
  function coord(w) { return inList(w, st(w).careCoordIds); }
  function team(w) { return !!(w && w.pastor) || coord(w); }
  function named(w, e) { return !!e && inList(w, e.visitors); }
  function leads(w, gid) { var g = gid && w && w.groups ? w.groups[gid] : null; return !!g && g.type !== 'life' && inList(w, g.leaderIds); }
  function leader(w) { return inList(w, w && w.careLeads); }
  function secretary(w) { return inList(w, st(w).secretaryIds); }
  function concernContact(w) { return inList(w, st(w).careConcernIds) && !(w && w.pastor); }
  function communion(w) { return inList(w, st(w).communionIds); }
  /** forGroup and forList, as the rules check them: both wait for consent; closing empties both. */
  function share(e) {
    var sh = !!e && e.open === true && (e.consent === 'person' || e.consent === 'kin');
    return { forGroup: sh ? e.gid || '' : '', forList: sh && (e.level === 1 || e.level === 2) };
  }
  // The secretary and every Care Group leader read the Seriously ill list as its own small record (careIll, decision D3), never the entry
  function canSeeEntry(w, e) { return !!e && (team(w) || named(w, e) || leads(w, e.forGroup)); }
  function canSeeIll(w) { return team(w) || secretary(w) || leader(w); }
  /** The Seriously ill list's small record (careIll/{person}) for an entry on the list (share(e).forList), else null: exactly these six,
   *  as the rules compare them with the entry (firestore.rules okI) – the care level a number, the rest texts, '' when the entry has none. */
  function illRecord(e) {
    if (!e || !share(e).forList) return null;
    var s = function (x) { return typeof x === 'string' ? x : ''; };
    return { name: s((e.card || {}).name), level: e.level, where: s(e.where), place: s(e.place), since: s(e.since), last: s(e.last) };
  }
  function canSeeVisit(w, v, e) {
    return !!v && (team(w) || inList(w, [v.createdBy]) || inList(w, v.by) || leads(w, v.gid) || (v.ill === true && (secretary(w) || leader(w))) || named(w, e));
  }
  /** A note: a concern about a minister only to the concern contacts who are not pastors (and its writer); never a pastor. */
  function canReadNote(w, n, e) {
    if (!n) return false;
    if (n.about === 'minister') return inList(w, [n.createdBy]) || concernContact(w);
    return !!(w && w.pastor) || inList(w, [n.createdBy]) || (n.privacy === 1 && (coord(w) || named(w, e)))
      || ((n.privacy === 1 || n.privacy === 2) && n.writerRole === 'other' && leads(w, n.gid));
  }
  function canSeeNeed(w, need, e) { return !!need && (team(w) || inList(w, [need.who, need.createdBy]) || leads(w, need.gid) || named(w, e)); }
  /** May this person record a visit to pid? round: this month's careRounds record (a communion assistant's visit). */
  function mayRecord(w, pid, e, opts) {
    var o = opts || {}, g = o.gid !== undefined && o.gid !== '' ? o.gid : e && e.open === true && e.forGroup ? e.forGroup : e ? e.gid || '' : '';   // closed or before consent: the caring group
    if (o.kind === 'communion' && communion(w) && !!o.round && !!(o.round.rows || {})[pid]) return true;
    return !!(w && w.staff) || coord(w) || named(w, e) || (leads(w, g) && ((w.groups[g] || {}).memberIds || []).indexOf(pid) >= 0) || !!(w && w.council);
  }
  function mayTouch(w, e) { return !!e && e.open === true && (named(w, e) || leads(w, e.forGroup)); }
  function mayManage(w) { return team(w); }
  /** Settings → Pastoral care → Who does what: may this person choose who holds a job? job: 'coord' (the coordinator and deputy),
   *  'visitors', 'secretary'. The same answers as firestore.rules gives for settings/church (pcBy; an Administrator; a Pastor with the
   *  "settings" tick). me: { admin, pastor, rector, coord (or the deputy), settingsTick } – all false while viewing as someone else. */
  function mayChoose(job, me) {
    var m = me || {};
    if (job === 'coord') return !!(m.admin || m.rector);
    if (job === 'visitors') return !!(m.admin || m.pastor || m.coord);
    if (job === 'secretary') return !!(m.admin || (m.pastor && m.settingsTick));
    return false;
  }
  /** The caring group of a visit to someone: an open entry's forGroup (and ill from forList); a closed entry counts as none. try: the gids
   *  to try in turn when this phone holds no open entry – each Care Group the person is in, then '' (Store.visitSave stops at the first
   *  the rules accept). */
  function visitGroup(pid, e, groups) {
    if (e && e.open === true) return { gid: e.forGroup || '', ill: e.forList === true, try: [e.forGroup || ''] };
    var ids = Object.keys(groups || {}).filter(function (g) { return groups[g].type !== 'life' && (groups[g].memberIds || []).indexOf(pid) >= 0; });
    return { gid: ids.length === 1 ? ids[0] : '', ill: false, try: ids.concat(['']) };
  }
  /** Under 18 today (as js/access.js under18): a child, or a birth date less than 18 years ago. */
  function under18(person, today) {
    if (!person) return false;
    if (person.familyRole === 'child') return true;
    var b = String(person.birthDate || '').slice(0, 10), t = String(today || '').slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(b) && /^\d{4}-\d{2}-\d{2}$/.test(t) && b > String(Number(t.slice(0, 4)) - 18) + t.slice(4);
  }
  /** Closing as "declined" deletes the entry, its visits and notes 30 days on (sweep), and needs the consent recorded as "no" (the rules).
   *  Does whoever closes it (a pastor, the coordinator or the deputy) confirm first? 'member': an adult Church Partner still at the church.
   *  'check': staff, a child, or someone this phone cannot tell about (no record, or one from the directory or the names list with no real
   *  category): as secondAdult, better a question too many, since a phone on Basic access knows few categories. false: the entry is closed,
   *  or the person is known to have left, died, been merged or binned, or to be an Attender, Visiting Minister or Former member. A warning,
   *  never a refusal: a person's own "no" is always honoured (POPIA). Screens ask this, never work it out themselves. */
  function declineWarning(person, entry) {
    if (entry && entry.open === false) return false;
    if (!person) return 'check';
    var c = person.category || '';
    if (person.active === false || person.deceasedAt || c === 'Deceased' || person.mergedInto || person.binnedAt) return false;
    if (person.nameOnly || !c) return 'check';
    if (c !== 'Church Partner' && c !== 'Staff') return false;
    return c === 'Church Partner' && person.familyRole !== 'child' ? 'member' : 'check';
  }
  /** Should the visitor be reminded that a second adult is advised? The entry says so (two), the person is under 18, or this phone does
   *  not know the person at all (a member's phone holds no birth dates: better a reminder too many). */
  function secondAdult(e, person, today) {
    if (e && e.two === true) return true;
    if (!person) return true;
    return under18(person, today);
  }

  /** Reopening a closed entry (Store.careSave with open: true): a new time on the care list. What it starts again – { set: boxes,
   *  drop: boxes to delete }. The care level is the one asked for, else the one it ended at; the first contact is measured again (first,
   *  onTime) and the next date worked out afresh (dueSet, plan go); the closing (closedAt, closedWhy, closedBy) goes. Kept: the last visit,
   *  the dates that make follow-ups and those already made, consent (a "no" stays "no" until someone asks again), times, the log.
   *  null when the entry is not closed. */
  function reopen(was, today, level) {
    if (!was || was.open !== false) return null;
    var lv = typeof level === 'number' ? level : was.levelEnd || 0;
    return { set: { open: true, level: lv, since: today, levelOn: today, dueSet: false },
      drop: ['first', 'onTime', 'plan', 'closedAt', 'closedWhy', 'closedBy'].filter(function (k) { return was[k] !== undefined; }) };
  }
  /** What the screen says before reopening: 'died' or 'declined' (asked not to be listed) need a second look; otherwise ''. */
  function reopenWarning(was) { return was && was.open === false && (was.closedWhy === 'died' || was.closedWhy === 'declined') ? was.closedWhy : ''; }

  /* ---------- the care list ---------- */
  function times(settings, level) { var t = ((settings || {}).careTimes || {})[level]; return Object.assign({}, TIMES[level] || {}, t || {}); }
  /** When the next contact is due, and how: from the first contact's time until someone has been, then from the last contact. */
  function nextDue(e, settings) {
    if (!e || !e.open) return { due: '', kind: '' };
    if (e.dueSet && e.due) return { due: e.due, kind: e.dueKind || 'visit' };
    var t = times(settings, e.level);
    if (!e.level || t.every === undefined) return { due: e.due || '', kind: e.dueKind || '' };
    if (!e.first) return { due: add(e.levelOn || e.since, t.first), kind: t.firstKind };
    return { due: add(e.last || e.first, t.every), kind: t.kind };
  }
  /** When a minister should next go ('' when only when asked). */
  function minDue(e, settings) {
    if (!e || !e.open || !e.level) return '';
    var t = times(settings, e.level);
    if (t.min === null || t.min === undefined) return '';
    return t.min === 0 ? nextDue(e, settings).due : add(e.lastMin || e.levelOn || e.since, t.min);
  }
  /** Was the first contact within the care level's time? */
  function onTime(e, settings, firstDay) { var t = times(settings, e.level); return !!firstDay && t.first !== undefined && firstDay <= add(e.levelOn || e.since, t.first); }
  function overdue(e, today, days) { return !!e && e.open && !!e.due && add(e.due, days || 0) < today; }
  /** What a recorded visit changes on the entry (write 2): last, first, onTime, the minister's last visit, and the next due. */
  function afterVisit(e, v, settings, isMinister) {
    if (!e || !e.open) return null;
    var ch = { last: v.day > (e.last || '') ? v.day : e.last, lastKind: v.kind, lastBy: v.createdBy };
    if (!e.first || v.day < e.first) { ch.first = v.day; ch.onTime = onTime(e, settings, v.day); }
    if (isMinister && v.day > (e.lastMin || '')) ch.lastMin = v.day;
    var next = Object.assign({}, e, ch, { dueSet: false }), nd = nextDue(next, settings);
    ch.due = e.dueSet ? e.due : nd.due; ch.dueKind = e.dueSet ? e.dueKind : nd.kind; ch.minDue = minDue(next, settings);
    return ch;
  }
  /** Follow-ups from dates (section 8): an operation, a discharge, a death. [{ code, day, kind }], skipping those already done. */
  function followUps(e) {
    var out = [], done = (e && e.done) || [];
    var push = function (code, d, kind) { if (d && done.indexOf(code) < 0) out.push({ code: code, day: d, kind: kind }); };
    if (!e) return out;
    if (e.op) { push('op-1', add(e.op, -1), 'pray'); push('op+3', add(e.op, 3), 'call'); }
    if (e.out) { push('out+7', add(e.out, 7), 'contact'); [0, 1, 2].forEach(function (i) { push('meal' + (i + 1), add(e.out, i), 'meal'); }); }
    if (e.loss) {
      push('b7', add(e.loss, 7), 'contact');   // a week, then 1, 3 and 6 months, and the first anniversary
      [['b30', 1], ['b90', 3], ['b180', 6], ['b365', 12]].forEach(function (b) { push(b[0], addMonths(e.loss, b[1]), 'contact'); });
      var y = Number(e.loss.slice(0, 4)), xmas = y + '-12-25';
      if (xmas < add(e.loss, 14)) xmas = (y + 1) + '-12-25';   // the first Christmas at least 14 days after the loss
      push('xmas', xmas, 'contact');
    }
    return out.sort(function (a, b) { return a.day < b.day ? -1 : a.day > b.day ? 1 : 0; });
  }
  function addMonths(d, n) {
    var p = d.split('-').map(Number), m = p[1] - 1 + n, y = p[0] + Math.floor(m / 12); m = ((m % 12) + 12) % 12;
    var last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return y + '-' + String(m + 1).padStart(2, '0') + '-' + String(Math.min(p[2], last)).padStart(2, '0');
  }
  /** A visitor's load: { count, level2, warn: ['many', 'level2', 'level1'] } – the app warns, never blocks. */
  function load(visitor, entries, settings, isMinister) {
    var lim = Object.assign({}, LOAD, (settings || {}).careLoad || {}), mine = (entries || []).filter(function (e) { return e.open && (e.visitors || []).indexOf(visitor) >= 0; });
    var l2 = mine.filter(function (e) { return e.level === 2; }).length, l1 = mine.some(function (e) { return e.level === 1; }), warn = [];
    if (mine.length > lim.max) warn.push('many');
    if (l2 > lim.level2) warn.push('level2');
    if (l1 && !isMinister) warn.push('level1');
    return { count: mine.length, level2: l2, warn: warn };
  }
  /** One line of an entry's log: date, who, what – letters, digits and a few signs only (the rules check it). */
  function logLine(d, by, what) { return (String(d).slice(0, 10) + ' ' + by + ' ' + what).replace(/[^A-Za-z0-9 :>_.-]/g, '').slice(0, 80); }
  function logAdd(log, line) { return (log || []).concat([line]).slice(-30); }
  /** Initials used in every reminder (never more than 4 capital letters). */
  function initials(name) {
    var parts = String(name || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z ]/g, ' ').split(/\s+/).filter(Boolean);
    return parts.map(function (p) { return p[0]; }).join('').slice(0, 4);
  }
  /** Initials for a list of people seen together: two the same become JM1, JM2 (shown only; ini on a timetable stays letters). */
  function initialsFor(names) {
    var ini = (names || []).map(initials), count = {};
    ini.forEach(function (x) { count[x] = (count[x] || 0) + 1; });
    var seen = {};
    return ini.map(function (x) { if (count[x] < 2) return x; seen[x] = (seen[x] || 0) + 1; return x + seen[x]; });
  }

  /* ---------- reminders (section 9) ---------- */
  function item(code, d, person) { return code + ':' + d + ':' + person; }
  function parseItem(x) { var p = String(x).split(':'); return { code: p[0], day: p[1], person: p.slice(2).join(':') }; }
  function nextMonday(d) { var m = mondayOf(d); return m < d ? add(m, 7) : m; }
  function mondayOf(d) { var w = new Date(ms(d)).getUTCDay(); return add(d, w === 0 ? -6 : 1 - w); }
  /** The timetable of one open entry (careDue/{pid}): its due date and what follows from it, to whom. ctx: { coordIds, rector, leaderIds, needs } */
  function schedule(e, settings, ctx) {
    var c = ctx || {}, items = [], to = [];
    var put = function (code, d, who) { (who || []).forEach(function (p) { if (p && d) { items.push(item(code, d, p)); if (to.indexOf(p) < 0) to.push(p); } }); };
    if (!e || !e.open) return null;
    var vis = e.visitors || [], coordIds = c.coordIds || [], rector = c.rector ? [c.rector] : [], up = (c.leaderIds || []).length ? c.leaderIds : coordIds;
    if (e.due) {
      put('late', add(e.due, 1), vis.length ? vis : coordIds);
      put('late3', add(e.due, 3), up.concat(e.level === 1 || e.level === 2 ? coordIds.concat(rector) : []));
    }
    if (e.plan) put('record', add(e.plan, 2), vis);
    followUps(e).forEach(function (f) {
      if (f.kind === 'pray') put('pray', f.day, coordIds.concat(rector));
      else if (f.kind === 'contact' || f.kind === 'call') put('contact', add(f.day, f.code.charAt(0) === 'b' || f.code === 'xmas' ? -7 : 0), vis.concat(f.code.charAt(0) === 'b' || f.code === 'xmas' ? rector : []));
    });
    (c.needs || []).filter(function (n) { return !n.done && n.who && n.by; }).forEach(function (n) { put('help', add(n.by, -1), [n.who]); });
    return { items: dedupe(items).slice(0, 60), to: to.slice(0, 30), ini: initials((e.card || {}).name), due: e.due || '' };
  }
  function dedupe(a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }).sort(); }
  /** The church's timetable (careDue/_church): the Monday list of care levels 1 and 2, the communion round. to: who the robot may
   *  write to about a referral or a concern too (ids only, never whether a concern exists). */
  function churchSchedule(settings, today, ctx) {
    var s = settings || {}, c = ctx || {}, items = [], coordIds = s.careCoordIds || [], rector = s.seniorPastorId ? [s.seniorPastorId] : [];
    var put = function (code, d, who) { who.forEach(function (p) { if (p) items.push(item(code, d, p)); }); };
    put('list', nextMonday(today), coordIds.concat(rector));
    var wk = roundWeek(today.slice(0, 7)), nextWk = roundWeek(nextMonth(today.slice(0, 7))), round = wk > add(today, 6) ? wk : nextWk;
    put('round', add(round, -7), (c.ministerIds || []).concat(s.communionIds || []));
    var to = [];
    coordIds.concat(rector, c.pastorIds || [], s.careConcernIds || [], c.ministerIds || [], s.communionIds || [], s.secretaryIds || []).forEach(function (p) { if (p && to.indexOf(p) < 0) to.push(p); });
    return { items: dedupe(items), to: to.slice(0, 30), ini: '', due: '' };
  }
  function nextMonth(ym) { var y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7)); return m === 12 ? (y + 1) + '-01' : y + '-' + String(m + 1).padStart(2, '0'); }
  /** A person's own timetable (careDue/u_<id>): their week, the monthly return, their safeguarding check. */
  function ownSchedule(me, data, today) {
    var d = data || {}, items = [], tm = d.team;
    var put = function (code, x) { if (x) items.push(item(code, x, me)); };
    if (d.visitor) {
      put('visit', nextMonday(today));
      var ym = today.slice(0, 7), first = ym + '-01', fourth = ym + '-04', nx = nextMonth(ym);
      put('return', first >= today ? first : nx + '-01'); put('return', fourth >= today ? fourth : nx + '-04');
    }
    if (tm && tm.renew) put('check', add(tm.renew, -30));
    return { items: dedupe(items), to: [me], ini: '', due: '' };
  }
  /** The pc_ messages a person's own app writes to them today, from the timetables it can work out. [{ id, care }]
   *  One message per kind and day, whoever it is about (the screen lists every one, with initials). */
  function remindersFor(me, timetables, today) {
    var out = [], seen = {};
    (timetables || []).forEach(function (t) {
      ((t && t.items) || []).map(parseItem).forEach(function (x) {
        if (x.person !== me || x.day !== today || x.code === 'ccheck') return;
        var id = 'pc_' + x.code + '_' + ymd(today) + '_' + me;
        if (!seen[id]) { seen[id] = 1; out.push({ id: id, care: x.code }); }
      });
    });
    return out;
  }
  /** What the robot sends today: { person: [items] } – every item due on or before today (within 7 days) not yet sent. sent: item list. */
  function robotWork(timetables, sent, today) {
    var have = {}, out = {};
    (sent || []).forEach(function (x) { have[x] = 1; });
    (timetables || []).forEach(function (t) {
      ((t && t.items) || []).forEach(function (raw) {
        var x = parseItem(raw);
        if (have[raw] || x.code === 'ccheck' || x.day > today || x.day < add(today, -7) || ((t.to || []).indexOf(x.person) < 0)) return;
        (out[x.person] = out[x.person] || []).push(raw);
      });
    });
    return out;
  }
  /** The words of a reminder (English; screens and emails translate them with T): initials only, never a care level, place or reason. */
  var SENTENCES = {
    visit: 'Your visits this week: {list}', late: 'A visit is overdue: {list}', late3: 'Still overdue (3 days): {list}', list: 'Care levels 1 and 2 – this week’s list is ready',
    contact: 'A contact is due: {list}', round: 'The communion round is next week', pray: 'Please pray and make contact tomorrow: {list}', help: 'You are helping tomorrow: {list}',
    record: 'A visit record is missing: {list}', return: 'Your monthly return is due', check: 'Your safeguarding check is due for renewal next month',
    ccheck: 'Is the list of concern contacts still right?', ask: 'You have been asked to help: {list}', ack: 'Contact has been made with the person you told us about',
    done: 'Your concern has been dealt with', clist_in: 'You have been added to the concern contacts', clist_out: 'You are no longer one of the concern contacts',
    clist_same: 'The list of concern contacts has changed'
  };
  function sentence(code, inis) { return { text: SENTENCES[code] || '', list: (inis || []).join(', ') }; }

  /* ---------- the email robot (robot/care-reminders.js; docs/architecture/handover/visits-robot-opus.md) ---------- */
  /** The robot's note of one reminder (careSent/{month}.sent): <timetable>_<code>_<date>_<person>. The timetable is part of it, because
   *  two entries can give the same person the same code on the same day ("contact:2027-03-09:p5" twice, about two people). */
  function sentKey(tid, raw) { return String(tid) + '_' + String(raw).replace(/:/g, '_'); }
  /** What the robot emails today: { person: [{ t: timetable id, code, day, raw, key, ini }] }, oldest first. Only what is due today or
   *  in the last `back` days (2: one that never went – the robot was off, Gmail failed – goes a day or two late; older ones are dropped,
   *  never sent late) – except the two that say "tomorrow" (ON_DAY: help, pray), which go only on their own day: late, "tomorrow" would
   *  be today or yesterday, so a late one is dropped, never sent and never noted. Only to someone that timetable names (its to), never ccheck (Messages only), never a key in sentKeys, never a
   *  code it has no words for. timetables: each with its id ({ id, items, to, ini }). Unlike robotWork, it keeps which timetable each comes from, for the initials. */
  function robotDue(timetables, sentKeys, today, back) {
    var have = {}, out = {}, seen = {}, from = add(today, -(back === undefined ? 2 : back));
    (sentKeys || []).forEach(function (k) { have[k] = 1; });
    (timetables || []).forEach(function (t) {
      if (!t || !t.id) return;
      ((t.items) || []).forEach(function (raw) {
        var x = parseItem(raw), key = sentKey(t.id, raw);
        if (have[key] || x.code === 'ccheck' || !SENTENCES[x.code] || x.day > today || x.day < from || (ON_DAY[x.code] && x.day !== today) || (t.to || []).indexOf(x.person) < 0) return;
        if (seen[key]) return; seen[key] = 1;
        (out[x.person] = out[x.person] || []).push({ t: t.id, code: x.code, day: x.day, raw: raw, key: key, ini: own(t.id) ? '' : String(t.ini || '') });
      });
    });
    Object.keys(out).forEach(function (p) { out[p].sort(function (a, b) { return a.day < b.day ? -1 : a.day > b.day ? 1 : a.key < b.key ? -1 : 1; }); });
    return out;
  }
  /** The reminders whose words say "tomorrow": the robot sends them only on their own day, never late (robotDue). */
  var ON_DAY = { help: 1, pray: 1 };
  function own(tid) { return tid === '_church' || /^u_/.test(tid); }
  /** "Your visits this week" for one visitor: the entries whose next visit falls in the week starting monday and whose overdue line
   *  names them (late: the day after it is due, to its visitors) – [{ ini, day }] by day. Initials and days only. */
  function visitWeek(person, timetables, monday) {
    var out = [], end = add(monday, 6);
    (timetables || []).forEach(function (t) {
      if (!t || !t.id || own(t.id) || !t.ini || !t.due || t.due < monday || t.due > end) return;
      if ((t.items || []).some(function (raw) { var x = parseItem(raw); return x.code === 'late' && x.person === person && x.day === add(t.due, 1); })) out.push({ ini: t.ini, day: t.due });
    });
    return out.sort(function (a, b) { return a.day < b.day ? -1 : a.day > b.day ? 1 : a.ini < b.ini ? -1 : 1; });
  }
  /** Who the robot emails about a flag that is waiting (careFlags): a concern – every pastor (settings.ministers, kept by Administrators'
   *  apps); a concern about a minister – the concern contacts who are not pastors and not the Rector, and nobody at all while the list of
   *  pastors is missing (so a pastor on the concern list can never be emailed by mistake); a referral – the coordinator and deputy and the
   *  Rector. Ids only. */
  function flagTo(kind, settings) {
    var s = settings || {}, ids = function (l) { return (Array.isArray(l) ? l : []).map(function (m) { return m && typeof m === 'object' ? m.id : m; }).filter(Boolean); };
    var pastors = ids(s.ministers), rector = s.seniorPastorId || '', out = [];
    var keep = function (p) { if (p && out.indexOf(p) < 0) out.push(p); };
    if (kind === 'concern') pastors.forEach(keep);
    else if (kind === 'minister') { if (pastors.length) ids(s.careConcernIds).forEach(function (p) { if (pastors.indexOf(p) < 0 && p !== rector) keep(p); }); }
    else if (kind === 'ref') ids(s.careCoordIds).concat(rector ? [rector] : []).forEach(keep);
    return out;
  }

  /** The yearly check of the concern contacts: due 12 months after the list was last confirmed, then every 14 days until it is.
   *  ok: settings.careConcernOk ({ on: yyyymmdd as a number, by }); ids: the list. Returns '' or the yyyymmdd of this round (for the
   *  message id). */
  function concernCheckDue(ok, ids, nowMs) {
    if (!(ids || []).length) return '';                     // an empty list: Church health says so instead
    var on = ok && ok.on ? String(ok.on) : '', at = on.length === 8 ? ms(on.slice(0, 4) + '-' + on.slice(4, 6) + '-' + on.slice(6)) : 0, start = at + 365 * DAY;
    if (nowMs < start) return '';
    return ymd(day(start + Math.floor((nowMs - start) / (14 * DAY)) * 14 * DAY));
  }
  /** Who is told of a change to the concern contacts: [{ person, kind: 'in' | 'out' | 'same' }] – a person taken off is told once. */
  function concernNotices(before, after) {
    var b = before || [], a = after || [], out = [];
    a.forEach(function (p) { out.push({ person: p, kind: b.indexOf(p) >= 0 ? 'same' : 'in' }); });
    b.forEach(function (p) { if (a.indexOf(p) < 0) out.push({ person: p, kind: 'out' }); });
    return out;
  }

  /* ---------- counts and reports (section 7.4) ---------- */
  /** The seven measures of the monthly summary, with their targets. month: 'yyyy-mm'; today: the day it is made. */
  function measures(entries, needs, round, month, today, settings, isMinister) {
    var es = entries || [], end = month + '-31';
    var firsts = es.filter(function (e) { return (e.first || '').slice(0, 7) === month; });
    var due = (needs || []).filter(function (n) { return (n.by || '').slice(0, 7) === month; });
    var l4 = es.filter(function (e) { return e.open && e.level === 4; }), rows = (round && round.rows) || {};
    var vis = {}; es.forEach(function (e) { if (e.open) (e.visitors || []).forEach(function (v) { vis[v] = 1; }); });
    var heavy = Object.keys(vis).filter(function (v) { return load(v, es, settings, isMinister && isMinister(v)).count > Object.assign({}, LOAD, (settings || {}).careLoad || {}).max; });
    var bere = [], bereOn = 0;
    es.forEach(function (e) {
      if (!e.loss) return;
      followUps(Object.assign({}, e, { done: [] })).forEach(function (f) {
        if (f.kind !== 'contact' || f.day.slice(0, 7) !== month) return;
        bere.push(f); if ((e.done || []).indexOf(f.code) >= 0) bereOn++;
      });
    });
    var by = { 1: 0, 2: 0, 3: 0, 4: 0 }; es.forEach(function (e) { if (e.open && by[e.level] !== undefined) by[e.level]++; });
    var ratio = function (a, b) { return b ? a / b : 1; };
    return [
      { id: 'onTime', value: ratio(firsts.filter(function (e) { return e.onTime; }).length, firsts.length), of: firsts.length, target: 0.9, kind: 'share' },
      { id: 'overdue', value: es.filter(function (e) { return (e.level === 1 || e.level === 2) && overdue(e, today < end ? today : end, 7); }).length, target: 0, kind: 'count' },
      { id: 'needsMet', value: ratio(due.filter(function (n) { return n.done && (n.doneOn || n.by) <= n.by; }).length, due.length), of: due.length, target: 0.9, kind: 'share' },
      { id: 'people', value: by, kind: 'levels' },
      { id: 'communion', value: ratio(l4.filter(function (e) { return !!rows[e.id]; }).length, l4.length), of: l4.length, target: 1, kind: 'share' },
      { id: 'load5', value: heavy.length, target: 0, kind: 'count' },
      { id: 'bereave', value: ratio(bereOn, bere.length), of: bere.length, target: 1, kind: 'share' }
    ];
  }
  var STAT_KEYS = ['ym', 'from', 'to', 'people', 'joined', 'left', 'visits', 'kinds', 'onTime', 'contacts', 'overdue', 'needs', 'needsMet', 'communions',
    'housebound', 'bereave', 'bereaveOn', 'help', 'load5', 'visitors', 'fuel', 'well', 'hard', 'ask'];
  /** careStats for a month: numbers only (and the coordinator's three boxes) – what Council and the congregation may see. */
  function statsOf(month, m, tally, extra) {
    var get = function (id) { return (m.filter(function (x) { return x.id === id; })[0] || {}); };
    var n = (tally && tally.n) || {}, total = Object.keys(n).reduce(function (a, k) { return a + (n[k] || 0); }, 0), x = extra || {};
    var out = { ym: month, people: Object.assign({}, get('people').value || {}), visits: total, kinds: Object.assign({}, n),
      onTime: Math.round((get('onTime').value || 0) * 100), contacts: get('onTime').of || 0, overdue: get('overdue').value || 0,
      needs: get('needsMet').of || 0, needsMet: Math.round((get('needsMet').value || 0) * 100), communions: n.communion || 0,
      bereave: get('bereave').of || 0, bereaveOn: Math.round((get('bereave').value || 0) * 100), load5: get('load5').value || 0 };
    ['joined', 'left', 'help', 'housebound', 'visitors', 'fuel', 'well', 'hard', 'ask'].forEach(function (k) { if (x[k] !== undefined) out[k] = x[k]; });
    return out;
  }
  /** Totals over several months (Council every 6 months, the yearly report): numbers added up; never people by level for the yearly. */
  function totals(ms2, yearly) {
    var sum = { visits: 0, kinds: {}, joined: 0, left: 0, communions: 0, help: 0, fuel: 0, bereave: 0, months: (ms2 || []).length };
    (ms2 || []).forEach(function (s) {
      ['visits', 'joined', 'left', 'communions', 'help', 'fuel', 'bereave'].forEach(function (k) { sum[k] += s[k] || 0; });
      Object.keys(s.kinds || {}).forEach(function (k) { sum.kinds[k] = (sum.kinds[k] || 0) + s.kinds[k]; });
    });
    if (!yearly && ms2 && ms2.length) sum.people = ms2[ms2.length - 1].people || {};
    return sum;
  }
  function council(period, before) { return { now: totals(period), before: totals(before) }; }
  function yearly(months12) { return totals(months12, true); }
  /** The household a person's visits count under (careTally/last): a family record's id (familyId); a person with none is their own. The one
   *  place this is decided: js/store.js writes it and the overview and the map read it. householdId is a name older records may carry. */
  function household(p) { return p ? p.familyId || p.householdId || p.id || '' : ''; }
  /** Count again: a month's counts worked out from its visits, and what careTally/last needs putting right. visits: every visit of the
   *  month ym, mistakes too (they say which households to look at); last: careTally/last; people: the church's people. Changes nothing.
   *  { v: the newest visit's id ('' when there is none; the rules want a visit that exists), n: by kind, by: by who recorded it, visits: how
   *    many, set: { key: day }, drop: [key] – dates in careTally/last,
   *    look: [{ key, keys }] – households whose last visit was only a mistake in this month: their earlier visits must be looked up }
   *  A date from a later month is left alone, and so is a household with no visit in this month. */
  function recount(visits, ym, last, people) {
    var out = { v: '', n: {}, by: {}, visits: 0, set: {}, drop: [], look: [] }, h = (last && last.h) || {}, who = {}, keys = {}, best = {}, newest = -1;
    (people || []).forEach(function (p) { who[p.id] = p; });
    (visits || []).forEach(function (v) {
      if (!v || !v.day || v.day.slice(0, 7) !== ym) return;
      var at = tsMs(v.createdAt), p = who[v.pid], key = (p && household(p)) || v.hh || v.pid;
      if (at > newest || !out.v) { newest = at; out.v = v.id; }
      (keys[key] = keys[key] || {})[key] = 1; keys[key][v.pid] = 1; if (v.hh) keys[key][v.hh] = 1;
      if (v.void) return;
      out.visits++; out.n[v.kind] = (out.n[v.kind] || 0) + 1; out.by[v.createdBy] = (out.by[v.createdBy] || 0) + 1;
      if (!best[key] || v.day > best[key]) best[key] = v.day;
    });
    // Before 23 Dec 2026 a visit counted under the person, so a household's date may still be held under any of its people
    (people || []).forEach(function (p) { var k = keys[household(p)]; if (k) { k[p.id] = 1; if (p.householdId) k[p.householdId] = 1; } });
    Object.keys(keys).forEach(function (key) {
      var all = Object.keys(keys[key]), now = all.map(function (k) { return h[k] || ''; }).sort().pop();
      if (now.slice(0, 7) > ym) return;
      if (best[key]) { if (best[key] !== now) lastFix(out, h, key, all, best[key]); }
      else if (now.slice(0, 7) === ym) out.look.push({ key: key, keys: all });
    });
    return out;
  }
  /** Puts one household's last visit right in a recount: day ('' when it has no visit left), and no later date under an older key. */
  function lastFix(out, h, key, keys, day) {
    if (day && h[key] !== day) out.set[key] = day;
    keys.forEach(function (k) { if (h[k] && h[k] > day && !(k === key && day)) out.drop.push(k); });
    return out;
  }
  /** Households not visited in N months (from careTally/last: { h: { household: day } }). */
  function notVisited(last, households, n, today) {
    var h = (last && last.h) || {}, cut = addMonths(today, -n);
    return (households || []).filter(function (x) { return !h[x] || h[x] < cut; });
  }
  function coverage(last, households, n, today) { var all = (households || []).length; return all ? 1 - notVisited(last, households, n, today).length / all : 0; }
  /** The communion round's week: the Monday after the month's first Sunday. */
  function roundWeek(ym) { var d = ym + '-01', w = new Date(ms(d)).getUTCDay(), sun = add(d, (7 - w) % 7); return add(sun, 1); }
  /** The month's round: everyone open at care level 4 and anyone who asked (comm), with what an assistant needs to find them. */
  function roundFor(entries) {
    var rows = {};
    (entries || []).forEach(function (e) {
      if (!e.open || !(e.level === 4 || e.comm === true) || e.consent === 'none' || e.consent === 'no') return;
      var c = e.card || {}; rows[e.id] = { name: c.name || '', addr: c.addr || '', area: c.area || '', place: e.place || '' };
    });
    return rows;
  }
  /** A round nobody is on and nobody has ticked: the only kind that may be made again in its month (Store.roundMake). */
  function roundEmpty(r) { return !!r && !Object.keys(r.rows || {}).length && !Object.keys(r.done || {}).length; }
  /** A map pin for "area only": about a kilometre out, the same each time. */
  function fuzz(lat, lng) { return { lat: Math.round(lat * 100) / 100, lng: Math.round(lng * 100) / 100 }; }
  /** What is past its date (section 10). entries: every entry this phone knows (open ones too, so their visits are kept); visits: visits
   *  asked for by month; refs: referrals asked for by date. { care: [pid] – each goes with its visits, notes, needs and referrals (asked
   *  for by pid), the entry last; visits: [id] – a visit to someone with no entry, with its notes; refs: [id] – a referral about nobody on
   *  the list }. A held entry keeps everything; a refused consent goes after 30 days. keep: months (6–60). */
  function sweep(entries, visits, today, keep, refs) {
    var k = Math.min(60, Math.max(6, keep || 60)), byPid = {}, out = { care: [], visits: [], refs: [] };
    var past = function (from, days) { return !!from && add(String(from).slice(0, 10), days) < today; };
    (entries || []).forEach(function (e) {
      byPid[e.id] = e;
      if (!e.open && e.hold !== true && past(e.closedAt, e.closedWhy === 'declined' ? 30 : 30 * k)) out.care.push(e.id);
    });
    (visits || []).forEach(function (v) { if (!byPid[v.pid] && past(v.createdAt || v.day, 30 * k)) out.visits.push(v.id); });
    (refs || []).forEach(function (r) { if (!(r.pid && byPid[r.pid]) && past(r.at, 30 * k)) out.refs.push(r.id); });
    return out;
  }
  /** The dates and months before which things go (section 10): closed (an entry closed before it is past, 'yyyy-mm-dd'), ym (visits
   *  made in or before that month may be past), returnsYm (returns are kept 12 months), monthYm (careMonth and careRounds: visitsKeep). */
  function cutoffs(today, keep) {
    var k = Math.min(60, Math.max(6, keep || 60)), closed = add(today, -30 * k);
    return { closed: closed, ym: closed.slice(0, 7), returnsYm: addMonths(today, -12).slice(0, 7), monthYm: addMonths(today, -k).slice(0, 7) };
  }
  /** Church health lines (counts only, never names). */
  function healthLines(d, today) {
    var x = d || {}, es = x.entries || [], lines = [];
    var late = es.filter(function (e) { return (e.level === 1 || e.level === 2) && overdue(e, today, 3); }).length;
    if (late) lines.push({ id: 'careLate', n: late, every: 'week' });
    var vis = {}; es.forEach(function (e) { if (e.open) (e.visitors || []).forEach(function (v) { vis[v] = 1; }); });
    var heavy = Object.keys(vis).filter(function (v) { return load(v, es, x.settings).count > LOAD.max; }).length;
    if (heavy) lines.push({ id: 'careLoad', n: heavy, every: 'month' });
    var checks = (x.team || []).filter(function (t) { return t.renew && t.renew < today && t.state !== 'stepping'; }).length;
    if (checks) lines.push({ id: 'careCheck', n: checks, every: 'month' });
    if (today.slice(8, 10) > '05') {
      var ym = today.slice(0, 7), missing = (x.visitors || []).filter(function (v) { return !(x.returns || {})[ym + '_' + v]; }).length;
      if (missing) lines.push({ id: 'careReturn', n: missing, every: 'month' });
    }
    var leads = x.careLeads || [], real = x.leaderIds || [];
    var stale = leads.filter(function (p) { return real.indexOf(p) < 0; }).length + real.filter(function (p) { return leads.indexOf(p) < 0; }).length;
    if (stale) lines.push({ id: 'careLeads', n: stale, every: 'month' });
    var st2 = x.settings || {};
    if (!(st2.careConcernIds || []).length) lines.push({ id: 'careConcernEmpty', n: 1, every: 'month' });
    else if (concernCheckDue(st2.careConcernOk, st2.careConcernIds, ms(today))) lines.push({ id: 'careConcernCheck', n: 1, every: 'month' });
    return lines;
  }
  function tsMs(v) { return typeof v === 'number' ? v : v && typeof v.toMillis === 'function' ? v.toMillis() : v && v.seconds ? v.seconds * 1000 : 0; }

  return {
    KINDS: KINDS, WHERE: WHERE, CLOSED_WHY: CLOSED_WHY, NEEDS: NEEDS, PRIVACY: PRIVACY, LEVELS: LEVELS, TIMES: TIMES, LOAD: LOAD, CODES: CODES, STAT_KEYS: STAT_KEYS, SENTENCES: SENTENCES,
    add: add, addMonths: addMonths, mondayOf: mondayOf, nextMonday: nextMonday, tsMs: tsMs,
    coord: coord, team: team, named: named, leads: leads, leader: leader, secretary: secretary, concernContact: concernContact, communion: communion,
    share: share, canSeeEntry: canSeeEntry, canSeeIll: canSeeIll, illRecord: illRecord, canSeeVisit: canSeeVisit, canReadNote: canReadNote, canSeeNeed: canSeeNeed, mayRecord: mayRecord,
    mayTouch: mayTouch, mayManage: mayManage, mayChoose: mayChoose, visitGroup: visitGroup, secondAdult: secondAdult, under18: under18, declineWarning: declineWarning, reopen: reopen, reopenWarning: reopenWarning,
    times: times, nextDue: nextDue, minDue: minDue, onTime: onTime, overdue: overdue, afterVisit: afterVisit, followUps: followUps, load: load,
    logLine: logLine, logAdd: logAdd, initials: initials, initialsFor: initialsFor,
    item: item, parseItem: parseItem, schedule: schedule, churchSchedule: churchSchedule, ownSchedule: ownSchedule, remindersFor: remindersFor,
    robotWork: robotWork, sentence: sentence, sentKey: sentKey, robotDue: robotDue, visitWeek: visitWeek, flagTo: flagTo, concernCheckDue: concernCheckDue, concernNotices: concernNotices,
    measures: measures, statsOf: statsOf, council: council, yearly: yearly, household: household, recount: recount, lastFix: lastFix, notVisited: notVisited, coverage: coverage,
    roundWeek: roundWeek, roundFor: roundFor, roundEmpty: roundEmpty, fuzz: fuzz, sweep: sweep, cutoffs: cutoffs, healthLines: healthLines
  };
})();
if (typeof module !== 'undefined') module.exports = Visits;
