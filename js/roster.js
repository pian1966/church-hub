/*
 * Church & Trellis – rostering engine (shared by the app, the future server, and the tests).
 *
 * What makes it different from "random" rostering:
 *  - Together groups: a family or friends who want to serve at the SAME service.
 *      strength "must"   → the whole group is rostered together, or none of them.
 *      strength "prefer" → try to place them together; if that's impossible, place people on their own.
 *  - Apart groups: people who must NOT serve at the same service (e.g. parents of a baby).
 *  - Nobody is rostered while away: approved leave (from the Leave app) and blockout dates.
 *  - Fair turns: people who haven't served for longest go first; each person's preferred frequency is respected, counted for each
 *    commitment on its own: a position, or one service in it with its own "how often" (commitOf).
 *  - Deterministic and explainable: no randomness; every assignment carries a plain-English reason.
 *
 * Data (all plain objects, ISO dates 'yyyy-mm-dd'):
 *   people:       [{ id, firstName, lastName, active }]
 *   positions:    [{ id, teamId, name, needed, neededBy, times }] needed = people per service; neededBy = { '17:00': 1 } a different number at one regular service;
 *                                                                  times = the services it runs at
 *                                                                  (e.g. ['08:00']; empty or missing = every service)
 *   skills:       [{ personId, positionId, frequency, times }]     new frequency: 'weekly' | 'monthly' | 'quarterly' (12 weeks apart at least)
 *                                                                  | 'emergency' (backup only) | 'break' (taking a break: stays on the team, never asked);
 *                                                                  legacy 'fortnightly' and 'occasional' remain readable;
 *                                                                  times = the services they serve at (empty or missing = any);
 *                                                                  at = { '17:00': 'weekly' } a service with its own "how often";
 *                                                                  pause = { '10:00': '2027-03-31' } a break: a service, or '*' for the whole
 *                                                                  position; its last day, or '' for no end (per-service-frequency-design.md)
 *   services:     [{ id, date, time, name, slot }]                 slot = the regular service (time + venue); missing = time
 *   allPositions: [positions]                                    optional: every position, when positions holds only those to fill (a leader's own
 *                                                                  department) – a conflict with a position elsewhere is still seen
 *   specialSlots: ['good-friday', …]                               slots that are special services: only positions naming them run there
 *   noCommunion:  [serviceId, …]                                    services without Holy Communion: positions with communion: true don't run
 *   assignments:  [{ id, serviceId, positionId, personId, status, source, state, teamId, periodId }]  status: pending | accepted | declined;
 *                                                                  state: draft (hidden from volunteers) | published; none = published
 *   groups:       [{ id, name, kind: 'together'|'apart', strength: 'must'|'prefer', memberIds: [] }]
 *   away:         [{ personId, from, to, reason }]                 blockouts + approved leave; a blockout may also be for one service
 *                                                                  (slot) or repeat (every, nth, weekday, until): "days away" below
 *   slotName:     function (slot)                                  optional: a regular service's name in words ("8am"), for "Away at 8am"
 */
var RosterCore = (function () {
  'use strict';

  var FREQ_DAYS = { weekly: 7, fortnightly: 14, monthly: 28, occasional: 56, quarterly: 84, emergency: 56 };
  /** Texts people see, in their language when the app has one (I18n); plain English in tests. */
  function T(s, v) {
    if (typeof I18n !== 'undefined' && I18n.t) return I18n.t(s, v);
    return v ? s.replace(/\{(\w+)\}/g, function (m, k) { return k in v ? String(v[k]) : m; }) : s;
  }

  function parse(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2], 12); }
  function daysBetween(a, b) { return Math.round((parse(b) - parse(a)) / 86400000); }
  function byId(list) { var m = {}; (list || []).forEach(function (x) { m[x.id] = x; }); return m; }
  function fullName(p) { return p ? (p.firstName + ' ' + p.lastName).trim() : ''; }

  /** Does this position run at this service? Positions without times run at every service. */
  function slotOf(svc) { return svc.slot || svc.time; }   // which regular service (time and venue) this is
  /** How many people a position needs at this service: its own number for that regular service (neededBy), else the same for every service. */
  function neededFor(pos, svc) {
    var by = pos.neededBy, k = svc && slotOf(svc), n = by && k ? by[k] : null;
    return typeof n === 'number' && n >= 1 ? n : (pos.needed || 1);
  }
  function runsAt(pos, svc, special, noCommunion) {
    var k = slotOf(svc), t = pos.times || [];
    if (pos.communion === true && noCommunion && noCommunion.indexOf(svc.id) >= 0) return false;   // a communion role, no communion that day
    if (k && special && special.indexOf(k) >= 0) return t.indexOf(k) >= 0;   // a special service: only positions chosen for it
    return !(t.length && k && t.indexOf(k) < 0);
  }

  /* ---------- days away: whole days, one service only, and days that repeat (step away-patterns-data; for a screen:
   * docs/architecture/handover/away-patterns-screens-sonnet.md) ----------
   * An entry is a blockout: { personId, from, to, reason } and, only when it has them:
   *   slot     one service (its slot id: slotOf); none = the whole day;
   *   every    'month', with nth (1 to 5, or 'last') and weekday (0 = Sunday): "the 3rd Sunday"; or 'year': the days from..to, every year;
   *   until    the last day a pattern applies; none = until it is removed.
   * A pattern's own from and to are its first time (awayTidy), so an older copy of the app sees one plain entry; it never applies before
   * them. An entry with none of these is read exactly as it always was, and so is one whose every isn't understood here.
   * Nothing else works out what an entry means: every screen and js/store.js ask these. */
  function lastOfMonth(y, m) { return new Date(y, m, 0, 12).getDate(); }   // m: 1 to 12
  function ymd(y, m, d) { return y + '-' + ('0' + m).slice(-2) + '-' + ('0' + d).slice(-2); }
  /** 'month', 'year', or '' for a plain entry. */
  function awayRepeats(a) {
    if (!a) return '';
    if (a.every === 'month') return (a.nth === 'last' || [1, 2, 3, 4, 5].indexOf(a.nth) >= 0) && [0, 1, 2, 3, 4, 5, 6].indexOf(a.weekday) >= 0 ? 'month' : '';
    return a.every === 'year' ? 'year' : '';
  }
  /** The nth (or last) of a weekday in a month, or '' when the month has none (a 5th Sunday). */
  function nthDay(y, m, nth, dow) {
    var last = lastOfMonth(y, m), d = nth === 'last' ? last - (new Date(y, m - 1, last, 12).getDay() - dow + 7) % 7 : 1 + (dow - new Date(y, m - 1, 1, 12).getDay() + 7) % 7 + (nth - 1) * 7;
    return d <= last ? ymd(y, m, d) : '';
  }
  /** A yearly pattern's days in the year it starts in, y: { from, to }, or null when there are none (29 February on its own). 29 February in
   *  a year without one: a stretch starts on 1 March, or ends on 28 February. Whole months to the end of February take the 29th too. */
  function inYear(a, y) {
    var y0 = +a.from.slice(0, 4), to = a.to || a.from, y1 = y + (+to.slice(0, 4) - y0), f = a.from.slice(4), t = to.slice(4);
    if (f === '-02-29' && lastOfMonth(y, 2) < 29) f = '-03-01';
    if (t === '-02-29' || (t === '-02-28' && a.from.slice(8) === '01' && lastOfMonth(+to.slice(0, 4), 2) === 28)) t = '-02-' + lastOfMonth(y1, 2);
    return y + f <= y1 + t ? { from: y + f, to: y1 + t } : null;
  }
  /** The days an entry is about that touch the days from..to: [{ from, to }], in order. Each time is given whole, also when it began before
   *  from or goes on after to (but never past until). A plain entry: its own dates, or []. Says nothing about slot. */
  function awayTimes(a, from, to) {
    var out = [], kind = awayRepeats(a), y;
    var add = function (x) {
      if (!x || !x.from || x.from < a.from || (kind && a.until && x.from > a.until)) return;
      var end = kind && a.until && x.to > a.until ? a.until : x.to;
      if (x.from <= to && end >= from) out.push({ from: x.from, to: end });
    };
    if (!a || !a.from) return out;
    if (!kind) { add({ from: a.from, to: a.to || a.from }); return out; }
    if (kind === 'year') { for (y = Math.max(+a.from.slice(0, 4), +from.slice(0, 4) - 1); y <= +to.slice(0, 4); y++) add(inYear(a, y)); return out; }
    for (var ym = (a.from > from ? a.from : from).slice(0, 7); ym <= to.slice(0, 7); ym = ymAdd(ym, 1)) { var d = nthDay(+ym.slice(0, 4), +ym.slice(5), a.nth, a.weekday); add(d && { from: d, to: d }); }
    return out;
  }
  /** Does an entry touch any of the days from..to at all (one service only counts too)? */
  function awayTouches(a, from, to) { return awayTimes(a, from, to).length > 0; }
  /** Is this entry about this service on this day? slot: the service's (slotOf). Without one it asks about the whole day: an entry for one
   *  service only doesn't count then. */
  function awayOn(a, date, slot) { return !!a && (!a.slot || a.slot === slot) && awayTouches(a, date, date); }
  /** The time an entry is on now, or the next one: { from, to }; null when it is over. */
  function awayNext(a, today) {
    if (!a || !a.from) return null;
    return awayTimes(a, today, awayRepeats(a) ? a.until || (Math.max(+today.slice(0, 4), +a.from.slice(0, 4)) + 9) + '-12-31' : '9999-12-31')[0] || null;   // 9 years: 29 February on its own
  }
  /** Is someone away the whole of every day from..to by this one entry already (so a new one would say nothing more)? */
  function awayCovers(a, from, to) { return !!a && !a.slot && awayTimes(a, from, to).some(function (x) { return x.from <= from && x.to >= to; }); }
  /** Whole days only, as plain dates, for the reminders (js/remind.js, which knows nothing of patterns): a plain entry as it is, a pattern as
   *  its times that touch from..to, and one service only left out – a reminder for the other service is right. */
  function awayWhole(list, from, to) {
    return (list || []).reduce(function (out, a) { return !a || a.slot ? out : out.concat(awayRepeats(a) ? awayTimes(a, from, to) : [{ from: a.from, to: a.to || a.from }]); }, []);
  }
  /** The boxes a plain entry doesn't have, only those there are ({} for a plain one): for a list that is made again from the entries. */
  function awayMore(a) {
    var o = {}, kind = awayRepeats(a); if (!a) return o;
    if (a.slot) o.slot = a.slot;
    if (kind) { o.every = a.every; if (kind === 'month') { o.nth = a.nth; o.weekday = a.weekday; } if (a.until) o.until = a.until; }
    return o;
  }
  /**
   * An entry as it is saved, or null when it makes no sense (js/store.js put refuses it then). A plain one comes back as it is. One with
   * slot, every or until: boxes that don't belong are left out, and a pattern's from and to become its first time – for 'month' the first
   * such day on or after from; for 'year' from and to are that first time already (less than a year long).
   */
  function awayTidy(a) {
    if (!a || !['slot', 'every', 'nth', 'weekday', 'until'].some(function (k) { return k in a; })) return a || null;
    var o = Object.assign({}, a), day = function (x) { return /^\d{4}-\d{2}-\d{2}$/.test(x || '') && addDays(x, 0) === x; };
    if (!o.slot) delete o.slot;
    if (!o.until) delete o.until;
    if (!o.every) { delete o.every; delete o.until; }
    if (o.every !== 'month') { delete o.nth; delete o.weekday; } else { if (o.nth !== 'last') o.nth = +o.nth; o.weekday = o.weekday === '' || o.weekday == null ? -1 : +o.weekday; o.to = o.from; }
    o.to = o.to || o.from;
    if (!day(o.from) || !day(o.to) || o.to < o.from || (o.every && !awayRepeats(o)) || ('until' in o && !day(o.until))) return null;
    if (o.every === 'year' && o.to >= (+o.from.slice(0, 4) + 1) + o.from.slice(4)) return null;
    if (o.every) {
      var first = awayNext(Object.assign({}, o, { until: '' }), o.from);
      if (!first || (o.until && first.from > o.until)) return null;
      o.from = first.from; o.to = first.to;
    }
    return o;
  }
  /** An entry in plain words: "Not at 8am, June to August, every year", "The 3rd Sunday of every month, until 30 Jun 2028", or a plain entry's
   *  dates. o: { slotName: fn(slot) → "8am", fmt: fn(date) → the date in words }. Never the reason. */
  function awayText(a, o) {
    if (!a) return '';
    var fmt = (o || {}).fmt || function (d) { return d; }, name = (o || {}).slotName || function (s) { return s; }, kind = awayRepeats(a), to = a.to || a.from, when;
    var month = function (d) { return [T('January'), T('February'), T('March'), T('April'), T('May'), T('June'), T('July'), T('August'), T('September'), T('October'), T('November'), T('December')][+d.slice(5, 7) - 1]; };
    var dayOf = function (d) { return +d.slice(8) + ' ' + month(d); }, span = function (x, y) { return x === y ? x : T('{from} to {to}', { from: x, to: y }); };
    if (kind === 'month') {
      var v = { day: [T('Sunday'), T('Monday'), T('Tuesday'), T('Wednesday'), T('Thursday'), T('Friday'), T('Saturday')][a.weekday] };
      when = a.nth === 1 ? T('the 1st {day} of every month', v) : a.nth === 2 ? T('the 2nd {day} of every month', v) : a.nth === 3 ? T('the 3rd {day} of every month', v) : a.nth === 4 ? T('the 4th {day} of every month', v)
        : a.nth === 5 ? T('the 5th {day} of every month that has one', v) : T('the last {day} of every month', v);
    } else if (kind === 'year') {
      var whole = a.from.slice(8) === '01' && +to.slice(8) === lastOfMonth(+to.slice(0, 4), +to.slice(5, 7));
      when = T('{when}, every year', { when: !whole ? span(dayOf(a.from), dayOf(to)) : a.from.slice(0, 7) === to.slice(0, 7) ? T('all of {month}', { month: month(to) }) : span(month(a.from), month(to)) });
    } else when = span(fmt(a.from), fmt(to));
    if (kind && a.until) when = T('{when}, until {date}', { when: when, date: fmt(a.until) });
    return a.slot ? T('Not at {time}, {when}', { time: name(a.slot), when: when }) : when.charAt(0).toUpperCase() + when.slice(1);
  }
  /**
   * Is this person away (leave or blockout) at this service? date: its day, slot: its regular service (slotOf(svc)); without a slot, only
   * whole days away count. The one question everything that plans a roster asks. Returns the reason, or ''; with no reason to give (a
   * department's leader never has one) "Away", or "Away at 8am" when it is that service only.
   */
  function awayReason(data, personId, date, slot) {
    var hits = (data.away || []).filter(function (a) { return a.personId === personId && awayOn(a, date, slot); }), hit = hits.filter(function (a) { return !a.slot; })[0] || hits[0];
    if (!hit) return '';
    if (!hit.slot || (hit.reason && hit.reason !== 'Away')) return hit.reason || 'Away';
    var svc = (data.services || []).filter(function (s) { return slotOf(s) === hit.slot; })[0];
    return T('Away at {time}', { time: typeof data.slotName === 'function' ? data.slotName(hit.slot) : (svc && svc.time) || hit.slot });
  }

  /** Groups a person belongs to, by kind. */
  function groupsOf(data, personId, kind) {
    return (data.groups || []).filter(function (g) { return g.kind === kind && g.memberIds.indexOf(personId) >= 0; });
  }

  /**
   * One skill for each person and role. There is only ever one now (its id is person_role), but an older church may hold two with
   * random ids: the first counts, and the person is a trainee if any of them says so.
   */
  function oneEach(skills) {
    var at = {}, out = [];
    (skills || []).forEach(function (k) {
      var key = k.personId + '|' + k.positionId, i = at[key];
      if (i === undefined) { at[key] = out.length; out.push(k); }
      else if (k.trainee === true && out[i].trainee !== true) out[i] = Object.assign({}, out[i], { trainee: true });
    });
    return out;
  }

  /**
   * Suggest people for every open slot in the given services.
   * Returns { assignments: [new assignment objects], gaps: [{serviceId, positionId, missing, why}], notes: [] }.
   * Existing assignments (any status) are respected; declined people are not asked again for that service.
   */
  /* ---------- conflicts, employed staff, happy to cover, several services a day (docs/architecture/handover/roster-conflicts-design.md) ----------
   * positions[].clash: the ids of positions one person can't do at the same service as this one. A pair counts when either names the
   * other (the screens save both). data.staffIds: employed staff (Store.staffIds: set up in Leave, leave tracked). people[].serveDouble:
   * happy to cover (an Administrator lists them; treated like staff for conflicts only). people[].serveMany: their own yes to more than one
   * service a day. data.rosterDouble: the church's switch – only then does autoFill follow these rules (section 8); off, it gives exactly
   * the answers it always gave. The picker, the check before publishing and the overcommitted flag follow them either way. */
  /** Do these two positions conflict? positions: the list or a map by id. Never a position with itself. */
  function conflict(positions, a, b) {
    if (!a || !b || a === b) return false;
    var m = Array.isArray(positions) ? byId(positions) : positions || {}, x = m[a], y = m[b];
    return !!((x && (x.clash || []).indexOf(b) >= 0) || (y && (y.clash || []).indexOf(a) >= 0));
  }
  /** { staff, cover, many } for one person: employed staff (data.staffIds), happy to cover (serveDouble), several services a day (serveMany). */
  function flexOf(data, personId) {
    var p = byId((data && data.people) || [])[personId] || {};
    return { staff: ((data && data.staffIds) || []).indexOf(personId) >= 0, cover: p.serveDouble === true, many: p.serveMany === true };
  }
  /** The yes-or-no mark on a person's card (people/{id}.employed, present only when true): set up in Leave (staff) with a Leave category
   *  that tracks leave – nothing else about Leave. Worked out only on a phone that holds the staff details (an Administrator's or a
   *  Pastor's). tracksLeave: LeaveCore.tracksLeave (asked, never copied). true / false, or null when it can't be worked out (no rule). */
  function employed(p, tracksLeave) {
    if (!p) return false;
    if (typeof tracksLeave !== 'function') return null;
    return !!p.staff && !!tracksLeave({ level: p.staff.category });
  }
  /** Employed staff, for data.staffIds: active, not binned or merged and not marked as having died, and – fromMark false – set up in Leave
   *  with leave tracked (employed() above, from the staff details: Administrators' and Pastors' phones) or – fromMark true – carrying the
   *  mark on their card (every other phone: Roster coordinators, Children's ministry, a department's leader). Store.staffIds chooses. */
  function staffIds(people, tracksLeave, fromMark) {
    return (people || []).filter(function (p) {
      return !!p && p.active !== false && !p.binnedAt && !p.mergedInto && p.category !== 'Deceased' && p.category !== 'Deleted'
        && (fromMark ? p.employed === true : employed(p, tracksLeave) === true);
    }).map(function (p) { return p.id; }).sort();
  }
  /** "Tea duty conflicts with Drums": why a person can't take this position beside the one they hold. */
  function conflictText(posById, positionId, other) {
    return T('{position} conflicts with {other}', { position: (posById[positionId] || {}).name || '', other: (posById[other] || {}).name || '' });
  }

  /* ---------- a person's own choice, read in one place (docs/architecture/handover/per-service-frequency-design.md 2.1 and 4.1) ----------
   * Nothing else in the app works out what a record means: every reader asks these. slot: a regular service's id (or a special one's);
   * '' = a service date with no regular service behind it. day: 'yyyy-mm-dd', the day asked about – a break with an end date is over the
   * day after it. Without a day, a break that has an end date still counts as a break. */
  function has(map, key) { return !!map && Object.prototype.hasOwnProperty.call(map, key); }
  /** Has this service its own "how often" on the record? */
  function ownLine(skill, slot) { return !!skill && !!slot && has(skill.at, slot) && !!skill.at[slot]; }
  /** Is this person taking a break from this position, at this service, on this day? The old frequency 'break' is the whole position, no end. */
  function pausedAt(skill, slot, day) {
    if (!skill) return false;
    if (skill.frequency === 'break') return true;
    return ['*', slot].some(function (k) { return !!k && has(skill.pause, k) && (!skill.pause[k] || !day || day <= skill.pause[k]); });
  }
  /** A person's own "how often" for one position at one regular service on one day: 'break', else that service's own line, else the word
   *  for all their other services together; one of Serving.FREQUENCIES (or an older value), or '' with no record or no word. */
  function freqAt(skill, slot, day) {
    if (!skill) return '';
    if (pausedAt(skill, slot, day)) return 'break';
    return ownLine(skill, slot) ? skill.at[slot] : skill.frequency || '';
  }
  /** Does this person serve at that regular service at all? Their record's times; none = every service. */
  function servesAt(skill, slot) { var t = (skill && skill.times) || []; return !!skill && (!t.length || !slot || t.indexOf(slot) >= 0); }
  /** The commitment a place at this service counts towards: 'person|position|service' for a service with its own "how often", else
   *  'person|position|~', the one shared by all the others ("at whichever service suits"). '' with no record. */
  function commitOf(skill, slot) { return skill ? skill.personId + '|' + skill.positionId + '|' + (ownLine(skill, slot) ? slot : '~') : ''; }
  /** "How often" at each service this person serves at in a position, one word for each (freqAt). pos: the position, for a record that names
   *  no services; when the position names none either ("every service"), the services the record has a line for, and '' for the others. */
  function freqsOf(skill, pos, day) {
    if (!skill) return [];
    var runs = (pos && pos.times) || [], t = (skill.times || []).slice();
    if (t.length && runs.length) { var both = t.filter(function (x) { return runs.indexOf(x) >= 0; }); if (both.length) t = both; }
    if (!t.length) t = runs.length ? runs : Object.keys(Object.assign({}, skill.at, skill.pause)).filter(function (x) { return x !== '*'; }).concat(['']);
    return t.map(function (x) { return freqAt(skill, x, day); });
  }
  /** Is everything they do in this position on a break that day? */
  function onBreak(skill, pos, day) { return !!skill && freqsOf(skill, pos, day).every(function (f) { return f === 'break'; }); }
  /** Is there nothing in this position they are regularly asked for that day – every service a break, or emergency only? */
  function notRegular(skill, pos, day) { return !!skill && freqsOf(skill, pos, day).every(function (f) { return f === 'break' || f === 'emergency'; }); }

  /**
   * The engine's rules in one place, so autoFill, a team's seats and the one tap that puts a team on a date give the same answers.
   * all: the assignments so far (autoFill adds to it as it goes).
   */
  function kit(data, opts, all) {
    opts = opts || {};
    var k = { people: byId(data.people), positions: data.positions || [], all: all || (data.assignments || []).slice(), skills: oneEach(data.skills) };
    var people = k.people, positions = k.positions, skills = k.skills, live = k.live = function (a) { return a.status !== 'declined'; };
    var serviceOf = k.serviceOf = function (id) { return (data.services || []).filter(function (s) { return s.id === id; })[0]; };
    var filled = k.filled = function (serviceId, positionId) { return k.all.filter(function (a) { return a.serviceId === serviceId && a.positionId === positionId && live(a) && !a.trainee; }).length; };   // a trainee never fills a place
    var servingAt = k.servingAt = function (serviceId, personId) { return k.all.some(function (a) { return a.serviceId === serviceId && a.personId === personId && live(a); }); };
    var declined = function (serviceId, personId) { return k.all.some(function (a) { return a.serviceId === serviceId && a.personId === personId && a.status === 'declined'; }); };
    var skillFor = k.skillFor = function (personId, positionId) { return skills.filter(function (x) { return x.personId === personId && x.positionId === positionId; })[0]; };
    /* Fairness and "too soon" are counted within one commitment (per-service-frequency-design.md 4.2): the person's places in this position at
     * the services that share this one's "how often". What they do in another position doesn't hold them back here. A place on a cancelled
     * service never counts as served. each: run fn(service) for every place of theirs that counts (inside: this commitment; else the others). */
    var eachPlace = function (personId, positionId, slot, inside, fn) {
      var sk = skillFor(personId, positionId), mine = commitOf(sk, slot);
      k.all.forEach(function (a) {
        if (a.personId !== personId || !live(a) || (inside && a.positionId !== positionId)) return;
        var s = serviceOf(a.serviceId); if (!s || isCancelled(s)) return;
        if ((a.positionId === positionId && commitOf(sk, slotOf(s)) === mine) === inside) fn(s);
      });
    };
    /** The day of their last place in this commitment before beforeDate, or ''. */
    var lastIn = k.lastIn = function (personId, positionId, slot, beforeDate) {
      var last = '';
      eachPlace(personId, positionId, slot, true, function (s) { if (s.date < beforeDate && s.date > last) last = s.date; });
      return last;
    };
    /** How many places they have in this commitment within so many days of this one. */
    var turnsIn = function (personId, positionId, slot, date, days) {
      var n = 0;
      eachPlace(personId, positionId, slot, true, function (s) { var d = daysBetween(s.date, date); if (d > -days && d < days) n++; });
      return n;
    };
    /** How many places they have outside this commitment (other positions, other services with their own line) in the last 8 weeks. */
    var elsewhereIn = function (personId, positionId, slot, date) {
      var n = 0;
      eachPlace(personId, positionId, slot, false, function (s) { var d = daysBetween(s.date, date); if (d >= 0 && d < 56) n++; });
      return n;
    };

    /* Conflicts and several services a day (roster-conflicts-design.md 4.1), used only when the church has switched them on (dbl). */
    var dbl = k.dbl = data.rosterDouble === true, posMap = byId(data.allPositions || positions);   // allPositions: every position, when only some are to be filled (a leader's own)
    var flex = k.flex = function (personId) { return flexOf(data, personId); };
    /** The first position this person holds at this service that conflicts with this one ('' = none). */
    var conflictAt = k.conflictAt = function (svc, personId, positionId) {
      var hit = k.all.filter(function (a) { return a.serviceId === svc.id && a.personId === personId && live(a) && conflict(posMap, a.positionId, positionId); })[0];
      return hit ? hit.positionId : '';
    };
    /** Has this person a place at another service on the same day? */
    var otherThatDay = k.otherThatDay = function (svc, personId) {
      return k.all.some(function (a) { if (a.personId !== personId || a.serviceId === svc.id || !live(a)) return false; var s = serviceOf(a.serviceId); return !!s && s.date === svc.date; });
    };
    /** Has this person any place that day already (this service or another)? Suggest tries people with none first. */
    k.placedThatDay = function (svc, personId) { return servingAt(svc.id, personId) || otherThatDay(svc, personId); };

    /** Can this person take this position at this service? '' = yes, otherwise why not. team: a seat in a team – the team's rhythm
     *  decides, so "served too recently" and "only in emergencies" don't apply (teams-design.md 3.3 and 4.1). last: Suggest's last-resort
     *  pass – staff and people happy to cover may then take a position that conflicts with one they hold (roster-conflicts-design.md 2). */
    k.blocker = function (svc, personId, positionId, team, last) {
      var p = people[personId], sk = skillFor(personId, positionId), slot = slotOf(svc);
      if (!p || p.active === false) return T('not active');
      if (!sk) return T('not in this position');
      var f = freqAt(sk, slot, svc.date);
      if (f === 'break') return T('taking a break');
      if (!team && f === 'emergency' && !opts.emergency) return T('only available in emergencies');
      if (!servesAt(sk, slot)) return T('serves at other services');
      var away = awayReason(data, personId, svc.date, slot); if (away) return away;
      if (dbl) {
        if (k.all.some(function (a) { return a.serviceId === svc.id && a.personId === personId && a.positionId === positionId && live(a); })) return T('already in this position at this service');
        var fx = flex(personId), cf = conflictAt(svc, personId, positionId);
        // a volunteer never; staff and people happy to cover only in the last-resort pass (and in a team's seat, as the team was set up)
        if (cf && !((last || team) && (fx.staff || fx.cover))) return conflictText(posMap, positionId, cf);
        if (!fx.staff && !fx.many && otherThatDay(svc, personId)) return T('already scheduled at another service that day');
      } else if (servingAt(svc.id, personId)) return T('already serving at this service');
      if (declined(svc.id, personId)) return T('said no to this service');
      var apart = groupsOf(data, personId, 'apart').some(function (g) {
        return g.memberIds.some(function (o) { return o !== personId && servingAt(svc.id, o); });
      });
      if (apart) return T('kept apart from someone already serving');
      if (team) return '';
      var gap = FREQ_DAYS[f] || 14, before = lastIn(personId, positionId, slot, svc.date);
      if (before && daysBetween(before, svc.date) < (f === 'quarterly' ? gap : Math.min(gap, 7))) return T('served too recently');   // once a quarter: at least 12 weeks apart
      return '';
    };
    var blocker = k.blocker;

    /** Lower is better: people who've waited longest and served least come first. */
    var score = k.score = function (svc, personId, positionId) {
      var slot = slotOf(svc), want = FREQ_DAYS[freqAt(skillFor(personId, positionId), slot, svc.date)] || 14;
      var last = lastIn(personId, positionId, slot, svc.date), since = last ? daysBetween(last, svc.date) : 999;
      var s = 0;
      if (since < want) s += 50 + (want - since);          // sooner than they asked to serve
      s -= Math.min(since, 120) / 7;                        // waited longer → earlier
      s += turnsIn(personId, positionId, slot, svc.date, 56) * 3;             // spread turns over 8 weeks
      return s;
    };
    /** Who goes first for this position at this service: the lower score; on equal scores whoever has fewer places elsewhere in the last 8
     *  weeks (so someone in many positions never beats someone in one), then by name. Places in this commitment are in the score already,
     *  so between people with one position each it is only ever the name, as it always was. */
    k.order = function (svc, positionId) {
      var slot = slotOf(svc);
      return function (a, b) {
        return (score(svc, a, positionId) - score(svc, b, positionId))
          || (elsewhereIn(a, positionId, slot, svc.date) - elsewhereIn(b, positionId, slot, svc.date)) || (fullName(people[a]) < fullName(people[b]) ? -1 : 1);
      };
    };

    /** For a together-group, find one open slot at this service for every member (other than `first`). claimed: places already
     *  promised at this service ({ positionId: n }); there: people about to serve there anyway (a team being placed). */
    k.placeGroup = function (svc, group, first, firstPos, claimed, there) {
      var plan = [{ personId: first, positionId: firstPos }];
      var taken = Object.assign({}, claimed || {}); taken[firstPos] = (taken[firstPos] || 0) + 1;
      var others = group.memberIds.filter(function (m) { return m !== first; });
      for (var i = 0; i < others.length; i++) {
        var m = others[i], best = null;
        if (servingAt(svc.id, m) || (there || []).indexOf(m) >= 0) continue;   // already there: counts as together
        positions.forEach(function (pos) {
          if (!runsAt(pos, svc, data.specialSlots, data.noCommunion)) return;
          var open = neededFor(pos, svc) - filled(svc.id, pos.id) - (taken[pos.id] || 0);
          if (open <= 0 || blocker(svc, m, pos.id)) return;
          var sc = score(svc, m, pos.id);
          if (!best || sc < best.sc) best = { positionId: pos.id, sc: sc };
        });
        if (!best) return { ok: false, who: m };
        plan.push({ personId: m, positionId: best.positionId });
        taken[best.positionId] = (taken[best.positionId] || 0) + 1;
      }
      return { ok: true, plan: plan };
    };

    /** Why they were chosen, in words: how long since they last served in this commitment (or, when never in it, anywhere). */
    k.reasonFor = function (svc, pid, positionId) {
      var slot = slotOf(svc), last = lastIn(pid, positionId, slot, svc.date);
      if (!last) eachPlace(pid, positionId, slot, false, function (s) { if (s.date < svc.date && s.date > last) last = s.date; });
      return last ? T('Fair scheduling: last served {n} week(s) before', { n: Math.round(daysBetween(last, svc.date) / 7) }) : T('Fair scheduling: hasn’t served yet');
    };

    /** Each seat of a team at one service, with its state (teams-design.md 3.3): ok, cant (why), taken (no room), off (the position
     *  doesn't run there) or learner. An ok seat may carry family: the rest of its "together" group, placed with it. */
    k.lineupSeats = function (lineup, svc) {
      var posById = byId(positions), claimed = {}, okIds = [], out = [];
      (lineup.seats || []).forEach(function (st) {
        var pos = posById[st.p], sk = skillFor(st.id, st.p), o = { id: st.id, p: st.p, n: st.n || '', state: 'ok', why: '' };
        if (!pos || !runsAt(pos, svc, data.specialSlots, data.noCommunion)) o.state = 'off';
        else if (sk && sk.trainee === true) o.state = 'learner';
        else if (k.all.some(function (a) { return a.serviceId === svc.id && a.personId === st.id && a.positionId === st.p && live(a) && !a.trainee; })) o.here = true;   // already there, in this position
        else {
          var b = blocker(svc, st.id, st.p, true);
          if (!b && groupsOf(data, st.id, 'apart').some(function (g) { return g.memberIds.some(function (m) { return m !== st.id && okIds.indexOf(m) >= 0; }); })) b = T('kept apart from someone already serving');
          var fam = !b && groupsOf(data, st.id, 'together')[0];
          if (fam) {
            var mates = (lineup.seats || []).map(function (x) { return x.id; });
            var pg = k.placeGroup(svc, fam, st.id, st.p, claimed, mates);
            if (pg.ok) o.family = { group: fam, plan: pg.plan.slice(1) };
            else if (fam.strength === 'must') b = T('their “must serve together” group can’t all serve');
          }
          if (b) { o.state = 'cant'; o.why = b; delete o.family; }
          else if (neededFor(pos, svc) - filled(svc.id, st.p) - (claimed[st.p] || 0) <= 0) { o.state = 'taken'; o.why = T('no room: the position already has the people it needs'); delete o.family; }
          else {
            claimed[st.p] = (claimed[st.p] || 0) + 1; okIds.push(st.id);
            if (o.family) o.family.plan.forEach(function (x) { claimed[x.positionId] = (claimed[x.positionId] || 0) + 1; okIds.push(x.personId); });
          }
        }
        out.push(o);
      });
      return out;
    };

    /** What placing a team at one service would add (nothing is changed): teams-design.md 3.3 and 3.8. o.byHand: a person asked for it –
     *  no "half the team" rule. Returns { placed, add: [scheduled positions, no ids], out: [{ id, p, why }], open: [{ p, id, n }] (left for a
     *  stand-in), held: [{ p, id, n }] (left empty on purpose), why, standDown, seats }. */
    k.placeLineup = function (lineup, svc, o) {
      o = o || {};
      if (isCancelled(svc)) return { placed: false, add: [], out: [], open: [], held: [], why: T('Cancelled'), standDown: false, seats: [] };   // nobody is ever put on a cancelled service
      var name = lineup.name || '', seats = k.lineupSeats(lineup, svc), counted = seats.filter(function (s) { return s.state !== 'off' && s.state !== 'learner'; });
      var res = { placed: false, add: [], out: [], open: [], held: [], why: '', standDown: false, seats: seats };
      seats.forEach(function (s) { if (s.state === 'cant' || s.state === 'taken') res.out.push({ id: s.id, p: s.p, why: s.why }); });
      if (!counted.length) { res.why = T('None of {team}’s positions are needed at this service', { team: name }); return res; }
      var bad = counted.filter(function (s) { return s.state !== 'ok'; }), cant = bad.filter(function (s) { return s.state === 'cant'; });
      var names = function (l) { return l.map(function (s) { return s.n || fullName(people[s.id]); }).filter(function (x, i, a) { return x && a.indexOf(x) === i; }).join(', '); };
      if (bad.length && !o.byHand && bad.length * 2 >= counted.length) { res.standDown = true; res.why = T('{team} stands down: half or more of the team can’t serve', { team: name }); return res; }
      var mode = IF_AWAY.indexOf(lineup.ifAway) >= 0 ? lineup.ifAway : 'standin';
      if (cant.length && mode === 'standdown') { res.standDown = true; res.why = T('{team} stands down: {names} can’t serve', { team: name, names: names(cant) }); return res; }
      res.placed = true;
      var claim = {}, posById = byId(positions);
      seats.forEach(function (s) {
        if (s.state !== 'ok') return;
        if (!s.here) {
          claim[s.p] = (claim[s.p] || 0) + 1;
          res.add.push({ serviceId: svc.id, positionId: s.p, personId: s.id, status: 'pending', reason: T('Team: {name}', { name: name }), lineupId: lineup.id });
        }
        if (s.family) s.family.plan.forEach(function (x) {
          claim[x.positionId] = (claim[x.positionId] || 0) + 1;
          res.add.push({ serviceId: svc.id, positionId: x.positionId, personId: x.personId, status: 'pending', reason: T('Serving together: {name}', { name: s.family.group.name }) });
        });
      });
      cant.forEach(function (s) {   // a place still open after the team: a stand-in (or left empty, when the team serves one short)
        var pos = posById[s.p];
        if (neededFor(pos, svc) - filled(svc.id, s.p) - (claim[s.p] || 0) <= 0) return;
        claim[s.p] = (claim[s.p] || 0) + 1;
        (mode === 'short' ? res.held : res.open).push({ p: s.p, id: s.id, n: s.n || fullName(people[s.id]) });
      });
      if (o.byHand) seats.forEach(function (s) {   // by hand, a learner in the team comes too: beside an experienced person, never filling the place
        if (s.state !== 'learner' || blocker(svc, s.id, s.p, true)) return;
        var guide = k.all.concat(res.add).filter(function (a) { return a.serviceId === svc.id && a.positionId === s.p && live(a) && !a.trainee; })[0];
        if (!guide || k.all.concat(res.add).some(function (a) { return a.serviceId === svc.id && a.positionId === s.p && live(a) && a.trainee; })) return;
        res.add.push({ serviceId: svc.id, positionId: s.p, personId: s.id, status: 'pending', trainee: true, reason: T('Learning: an extra beside {name}', { name: fullName(people[guide.personId]) }), lineupId: lineup.id });
      });
      if (cant.length) res.why = mode === 'short' ? T('{team} serves one short: {name} is away', { team: name, name: names(cant) }) : T('Standing in with {team} for {name}', { team: name, name: names(cant) });
      return res;
    };
    return k;
  }

  /**
   * Suggest people for every open slot in the given services.
   * Returns { assignments: [new assignment objects], gaps: [{serviceId, positionId, missing, why}], lineups: [{ serviceId, lineupId, placed, out, why }] }.
   * Existing assignments (any status) are respected; declined people are not asked again for that service. A cancelled service is never
   * filled, whoever asks (per-service-frequency-design.md 4.4).
   * Teams (groups with kind 'lineup') are placed first, as whole teams; then every open place one person at a time; then learners
   * (teams-design.md 3.2). With no teams it is exactly the roster it always was.
   */
  function autoFill(data, serviceIds, opts) {
    opts = opts || {};
    var k = kit(data, opts), people = k.people, positions = k.positions, all = k.all, skills = k.skills;
    var services = (data.services || []).filter(function (s) { return serviceIds.indexOf(s.id) >= 0 && !isCancelled(s); })
      .sort(function (a, b) { return (a.date + a.time) < (b.date + b.time) ? -1 : 1; });
    var added = [], gaps = [], seq = 0, teamsDone = [], hold = {}, stand = {};
    var live = k.live, filled = k.filled, servingAt = k.servingAt, blocker = function (svc, pid, pos) { return k.blocker(svc, pid, pos); }, skillFor = k.skillFor, reasonFor = k.reasonFor;

    function add(svc, personId, positionId, reason, trainee, lineupId) {
      var emergency = !trainee && !lineupId && opts.emergency && freqAt(skillFor(personId, positionId), slotOf(svc), svc.date) === 'emergency';
      var a = { id: 'auto-' + svc.id + '-' + (++seq), serviceId: svc.id, positionId: positionId, personId: personId, status: 'pending',
        source: emergency ? 'emergency' : 'auto', reason: emergency ? T('Emergency volunteer') : reason };
      if (trainee) a.trainee = true;
      if (lineupId) a.lineupId = lineupId;
      all.push(a); added.push(a);
    }

    /* First, whole teams (teams-design.md 3.2): for each service, each department in roster order, the teams that are due. */
    var lineups = (data.groups || []).filter(function (g) { return g.kind === 'lineup' && !g.rest; });
    if (lineups.length) {
      var depts = [];
      positions.forEach(function (p) { if (p.teamId && depts.indexOf(p.teamId) < 0 && lineups.some(function (l) { return l.teamId === p.teamId; })) depts.push(p.teamId); });
      services.forEach(function (svc) {
        depts.forEach(function (dept) {
          var view = Object.assign({}, data, { assignments: all }), due = lineupDue(view, dept, svc), placed = false;
          var tryOne = function (l, extra) {
            var plan = k.placeLineup(l, svc, {});
            if (placed && plan.seats.some(function (s) { return s.state === 'taken'; })) { teamsDone.push({ serviceId: svc.id, lineupId: l.id, placed: false, out: [], why: T('No room beside {team}', { team: placed.name || '' }) }); return; }
            if (placed && !plan.placed) return;
            if (plan.placed) {
              plan.add.forEach(function (a) { add(svc, a.personId, a.positionId, a.reason, a.trainee, a.lineupId); });
              plan.held.forEach(function (h) { var key = svc.id + '|' + h.p; (hold[key] = hold[key] || []).push(T('{team} serves one short: {name} is away', { team: l.name || '', name: h.n })); });
              plan.open.forEach(function (h) { var key = svc.id + '|' + h.p; (stand[key] = stand[key] || []).push({ lineupId: l.id, team: l.name || '', name: h.n }); });
              if (!placed) placed = l;
            }
            teamsDone.push({ serviceId: svc.id, lineupId: l.id, placed: plan.placed, out: plan.out, why: plan.why, standIn: !!extra });
          };
          due.forEach(function (l) { tryOne(l); });
          if (!placed && due.length) {   // every team that was due stood down: the next team in the rotation steps in (it hasn't used its own turn)
            var next = lineupDue(Object.assign({}, data, { assignments: all }), dept, svc, { all: true }).filter(function (l) { return due.indexOf(l) < 0; });
            for (var i = 0; i < next.length && !placed; i++) tryOne(next[i], true);
          }
        });
      });
    }

    services.forEach(function (svc) {
      positions.forEach(function (pos) {
        if (!runsAt(pos, svc, data.specialSlots, data.noCommunion)) return;   // e.g. Creche Duty only at the 8:00 service
        var key = svc.id + '|' + pos.id, held = (hold[key] || []).length, guard = 0, order = k.order(svc, pos.id);
        while (filled(svc.id, pos.id) < neededFor(pos, svc) - held && guard++ < 50) {
          var cands = skills.filter(function (sk) { return sk.positionId === pos.id && sk.trainee !== true; })   // a trainee never fills a needed place
            .map(function (sk) { return sk.personId; })
            .filter(function (pid) { return !blocker(svc, pid, pos.id); })
            .sort(function (a, b) {
              // switched on: people with no place that day first, then those who would double up or serve at a second service (section 4.1)
              return (k.dbl ? (k.placedThatDay(svc, a) ? 1 : 0) - (k.placedThatDay(svc, b) ? 1 : 0) : 0)
                || order(a, b);
            });
          var done = false, alone = [], si = (stand[key] || [])[0];
          for (var i = 0; i < cands.length && !done; i++) {
            var pid = cands[i], tg = groupsOf(data, pid, 'together');
            if (!tg.length) {
              if (si) { stand[key].shift(); add(svc, pid, pos.id, T('Standing in with {team} for {name}', { team: si.team, name: si.name }), false, si.lineupId); }
              else add(svc, pid, pos.id, reasonFor(svc, pid, pos.id));
              done = true; break;
            }
            var g = tg[0], placed = k.placeGroup(svc, g, pid, pos.id);
            if (placed.ok) {
              placed.plan.forEach(function (x) { add(svc, x.personId, x.positionId, T('Serving together: {name}', { name: g.name })); });
              done = true;
            } else if (g.strength !== 'must') alone.push({ pid: pid, g: g });
            // "Prefer together" that can't be placed together now: only serve alone if no one else can (tried below).
            // "Must together" that can't all serve: skip this person.
          }
          if (!done && alone.length) {
            add(svc, alone[0].pid, pos.id, reasonFor(svc, alone[0].pid, pos.id) + ' ' + T('(couldn’t place “{name}” together this time)', { name: alone[0].g.name }));
            done = true;
          }
          if (!done) {
            var why = skills.filter(function (sk) { return sk.positionId === pos.id; }).map(function (sk) {
              var b = sk.trainee === true ? T('still learning, so can’t fill a place alone') : blocker(svc, sk.personId, pos.id);
              return fullName(people[sk.personId]) + ': ' + (b || T('their “must serve together” group can’t all serve'));
            });
            gaps.push({ serviceId: svc.id, positionId: pos.id, missing: neededFor(pos, svc) - filled(svc.id, pos.id), why: (hold[key] || []).concat(why) });
            held = -1;   // this place's gap is listed, held places included
            break;
          }
        }
        if (held > 0) gaps.push({ serviceId: svc.id, positionId: pos.id, missing: neededFor(pos, svc) - filled(svc.id, pos.id), why: hold[key].slice(), held: true });
      });
    });

    /* Second pass, only once every needed place has had its chance with fully trained people: someone still learning may be an extra beside an
       experienced person at the same service and role (already there, or placed above) – never alone, and never counted towards the number needed.
       A learner with a seat in a team that is on that service goes first. */
    services.forEach(function (svc) {
      positions.forEach(function (pos) {
        if (!runsAt(pos, svc, data.specialSlots, data.noCommunion)) return;
        var guide = all.filter(function (a) { return a.serviceId === svc.id && a.positionId === pos.id && live(a) && !a.trainee; })[0];
        if (!guide) return;
        if (all.some(function (a) { return a.serviceId === svc.id && a.positionId === pos.id && live(a) && a.trainee; })) return;   // one learner beside them is enough
        var teamOf = function (pid) {
          return lineups.filter(function (l) {
            return (l.seats || []).some(function (s) { return s.id === pid && s.p === pos.id; }) && all.some(function (a) { return a.serviceId === svc.id && a.lineupId === l.id && live(a); });
          })[0];
        };
        var order = k.order(svc, pos.id), learners = skills.filter(function (sk) { return sk.positionId === pos.id && sk.trainee === true; }).map(function (sk) { return sk.personId; })
          .filter(function (pid) {
            if (blocker(svc, pid, pos.id)) return false;
            return groupsOf(data, pid, 'together').every(function (g) { return g.memberIds.every(function (m) { return m === pid || servingAt(svc.id, m); }); });   // never split from a "together" group
          })
          .sort(function (a, b) { return (lineups.length ? (teamOf(b) ? 1 : 0) - (teamOf(a) ? 1 : 0) : 0) || order(a, b); });
        if (learners.length) { var tl = lineups.length && teamOf(learners[0]); add(svc, learners[0], pos.id, T('Learning: an extra beside {name}', { name: fullName(people[guide.personId]) }), true, tl ? tl.id : ''); }
      });
    });

    /* Switched on (roster-conflicts-design.md 2 and 4.1): once every place and the learners have had their chance, the last resort – a
       place still empty goes to employed staff or someone happy to cover whose only obstacle is a conflict with a position they hold at
       that service. Never someone in a "must serve together" group (they'd be placed alone). What is still empty stays a gap. */
    var doubles = [];
    if (k.dbl) {
      var posById = byId(data.allPositions || positions);
      gaps.forEach(function (g) {
        if (g.held === true) return;
        var svc = k.serviceOf(g.serviceId), pos = posById[g.positionId], held = (hold[svc.id + '|' + pos.id] || []).length, guard = 0;
        while (filled(svc.id, pos.id) < neededFor(pos, svc) - held && guard++ < 50) {
          var pick = skills.filter(function (sk) { return sk.positionId === pos.id && sk.trainee !== true; }).map(function (sk) { return sk.personId; })
            .filter(function (pid) {
              var f = k.flex(pid);
              return (f.staff || f.cover) && !!k.conflictAt(svc, pid, pos.id) && !k.blocker(svc, pid, pos.id, false, true)
                && !groupsOf(data, pid, 'together').some(function (x) { return x.strength === 'must'; });
            })
            .sort(k.order(svc, pos.id))[0];
          if (!pick) break;
          add(svc, pick, pos.id, T('Nobody else was free. Also on {other} at this service.', { other: (posById[k.conflictAt(svc, pick, pos.id)] || {}).name || '' }));
        }
        g.missing = neededFor(pos, svc) - filled(svc.id, pos.id);
      });
      gaps = gaps.filter(function (g) { return g.missing > 0; });
      // every double-up it made: one line per person and service, with every position they hold there and whether two conflict
      var seenD = {};
      added.forEach(function (a) {
        var key = a.serviceId + '|' + a.personId; if (seenD[key]) return;
        var ps = all.filter(function (x) { return x.serviceId === a.serviceId && x.personId === a.personId && live(x); }).map(function (x) { return x.positionId; })
          .filter(function (x, i, l) { return l.indexOf(x) === i; });
        if (ps.length < 2) return;
        seenD[key] = 1;
        doubles.push({ serviceId: a.serviceId, personId: a.personId, positions: ps, conflict: ps.some(function (x, i) { return ps.slice(i + 1).some(function (y) { return conflict(posById, x, y); }); }) });
      });
    }
    return { assignments: added, gaps: gaps, lineups: teamsDone, doubles: doubles };
  }

  /* ---------- teams: people who serve together within a department (docs/architecture/handover/teams-design.md) ----------
   * In the code a team is a lineup: a groups record with kind 'lineup' – { name, teamId (its department), memberIds, seats: [{ id, p, n }],
   * times, every (weekly | fortnightly | monthly | quarterly) or weeks ('13' = the 1st and 3rd time its weekday falls in the month),
   * ifAway (standin | short | standdown), leaderId, rest, order, createdAt }. A scheduled position that is part of a team's turn carries
   * lineupId. Whose turn it is never depends on who actually served (the owner, 17 Dec 2026): each regular service is the turn of the
   * team that was due on it – served, stood down, swapped by hand or cancelled. Nothing about turns is written down. */
  var LINEUP_EVERY = ['weekly', 'fortnightly', 'monthly', 'quarterly'], IF_AWAY = ['standin', 'short', 'standdown'];
  /** Which one of its weekday in the month a date is: 1 to 5 (the 1st Sunday, the 2nd…). */
  function lineupWeek(date) { return Math.floor((+String(date).slice(8, 10) - 1) / 7) + 1; }
  function onWeek(l, date) { return !!l.weeks && String(l.weeks).indexOf(String(lineupWeek(date))) >= 0; }
  /** How many days a team's rhythm means: its "how often", or the shortest gap between its certain Sundays. */
  function lineupDays(l) {
    if (!l.weeks) return FREQ_DAYS[l.every] || 14;
    var w = String(l.weeks).split('').map(Number).filter(function (n, i, a) { return n >= 1 && n <= 5 && a.indexOf(n) === i; }).sort();
    if (!w.length) return 28;
    var g = Math.max(1, w[0] + 4 - w[w.length - 1]);
    for (var i = 1; i < w.length; i++) g = Math.min(g, w[i] - w[i - 1]);
    return 7 * g;
  }
  function byOrder(a, b) { return ((a.order || 0) - (b.order || 0)) || ((a.name || '') < (b.name || '') ? -1 : (a.name || '') > (b.name || '') ? 1 : 0) || (a.id < b.id ? -1 : 1); }
  /** The most overdue first: a team that has never served before all others, then days waited against its rhythm. On an equal wait (or
   *  neither has served yet) the team with the longer rhythm goes first, so a monthly team after a weekly one serves every 4th Sunday, not
   *  every 5th (teams-design.md 3.4); then order, then name. */
  function byOverdue(list, last, date) {
    return list.slice().sort(function (a, b) {
      var x = last[a.id], y = last[b.id];
      if (!x !== !y) return x ? 1 : -1;
      var r = x ? daysBetween(y, date) / lineupDays(b) - daysBetween(x, date) / lineupDays(a) : 0;
      if (Math.abs(r) > 1e-9) return r;
      return (lineupDays(b) - lineupDays(a)) || byOrder(a, b);
    });
  }
  /** A department's teams, resting ones left out, in their order. */
  function lineupsOf(data, departmentId) {
    return (data.groups || []).filter(function (g) { return g.kind === 'lineup' && g.teamId === departmentId && !g.rest; }).sort(byOrder);
  }
  /**
   * The department's teams' turns, worked out in date order over its regular services before beforeDate (cancelled ones too), from what
   * is on the roster – nothing is written. Returns { last: { lineupId: date of its last turn }, turns: { date: [lineupIds] }, on: { date:
   * { lineupId: 1 } }, days: [dates] }. A team with certain Sundays owns those dates. Every other date belongs to the most overdue team
   * that goes by "how often", and to every other due one that would fit beside the teams that already have the date (as auto-fill places a
   * second team: each of its seats has room when theirs are counted against what the position needs), and to any other due one that is
   * on it. So a tea team and a welcome team that serve together both skip a cancelled Sunday and still serve together after it (Q11).
   * Where the history begins (no team has had a turn yet), the team actually on the date owns it. A team takes part only from the day it
   * was made (createdAt).
   */
  function rota(data, departmentId, beforeDate) {
    var special = data.specialSlots || [], ls = lineupsOf(data, departmentId), out = { last: {}, turns: {}, on: {}, days: [] };
    if (!ls.length) return out;
    var posById = byId(data.positions), learner = {};
    (data.skills || []).forEach(function (k) { if (k.trainee === true) learner[k.personId + '|' + k.positionId] = 1; });
    /* Would this team fit beside these teams at the date's services (slots): every seat that counts has room in its position? */
    var fits = function (l, beside, slots) {
      return slots.every(function (k) {
        var used = {}, svc = { slot: k }, at = function (t) { return (t.times || []).indexOf(k) >= 0; };
        if (!at(l)) return true;
        return beside.concat([l]).filter(at).every(function (t) {
          return (t.seats || []).every(function (st) {
            var pos = posById[st.p]; if (!pos || learner[st.id + '|' + st.p] || !runsAt(pos, svc, special, null)) return true;
            used[st.p] = (used[st.p] || 0) + 1;
            return t !== l || used[st.p] <= neededFor(pos, svc);
          });
        });
      });
    };
    var slots = {}, days = {}, svcDate = {};
    ls.forEach(function (l) { (l.times || []).forEach(function (t) { slots[t] = 1; }); });
    (data.services || []).concat(data.cancelled || []).forEach(function (s) {   // cancelled: services the screens keep out of the plan (still a turn)
      var k = slotOf(s); if (!s.date || s.date >= beforeDate || !slots[k] || special.indexOf(k) >= 0) return;
      (days[s.date] = days[s.date] || []).push(k); svcDate[s.id] = s.date;
    });
    (data.assignments || []).forEach(function (a) { var d = svcDate[a.serviceId]; if (d && a.lineupId && a.status !== 'declined') (out.on[d] = out.on[d] || {})[a.lineupId] = 1; });
    var started = false;
    out.days = Object.keys(days).sort();
    out.days.forEach(function (d) {
      var here = ls.filter(function (l) { return (l.times || []).some(function (t) { return days[d].indexOf(t) >= 0; }) && (!l.createdAt || String(l.createdAt).slice(0, 10) <= d); });
      var turn = here.filter(function (l) { return onWeek(l, d); }).map(function (l) { return l.id; });
      var turnsBy = here.filter(function (l) { return !l.weeks; }), actual = out.on[d] || {};
      if (!started) {
        turnsBy.forEach(function (l) { if (actual[l.id]) { turn.push(l.id); started = true; } });
      } else {
        var due = byOverdue(turnsBy.filter(function (l) { return !out.last[l.id] || daysBetween(out.last[l.id], d) >= lineupDays(l); }), out.last, d);
        if (!turn.length && due.length) turn.push(due[0].id);
        due.forEach(function (l) {
          if (turn.indexOf(l.id) >= 0) return;
          if (actual[l.id] || fits(l, here.filter(function (x) { return turn.indexOf(x.id) >= 0; }), days[d])) turn.push(l.id);
        });
      }
      turn.forEach(function (id) { out.last[id] = d; });
      if (turn.length) out.turns[d] = turn;
    });
    return out;
  }
  /** The date of this team's last turn before beforeDate (worked out, as rota), or ''. */
  function lineupLast(data, lineup, beforeDate) { return (lineup && rota(data, lineup.teamId, beforeDate).last[lineup.id]) || ''; }
  /**
   * The teams that may serve at this service, in the order to try them: first the teams whose certain Sundays name this date, then the
   * teams that go by "how often" and are due, the most overdue first. Never a resting team, one not serving at this service, one with
   * no position that runs here, or one already on it. A special service: the teams whose times name it, in their order.
   * opts.all: also the teams that go by "how often" and are not due yet (after the due ones) – the next in the rotation, to step in
   * when the team that was due stands down. A team with certain Sundays is never offered on another date.
   */
  function lineupDue(data, departmentId, svc, opts) {
    var special = data.specialSlots || [], k = slotOf(svc), posById = byId(data.positions), on = {};
    (data.assignments || []).forEach(function (a) { if (a.serviceId === svc.id && a.lineupId && a.status !== 'declined') on[a.lineupId] = 1; });
    var ls = lineupsOf(data, departmentId).filter(function (l) {
      return (l.times || []).indexOf(k) >= 0 && !on[l.id] && (l.seats || []).some(function (s) { return posById[s.p] && runsAt(posById[s.p], svc, special, data.noCommunion); });
    });
    if (special.indexOf(k) >= 0) return ls;
    var r = rota(data, departmentId, svc.date), d = svc.date, due = function (l) { return !r.last[l.id] || daysBetween(r.last[l.id], d) >= lineupDays(l); };
    var named = ls.filter(function (l) { return onWeek(l, d); });
    var by = byOverdue(ls.filter(function (l) { return !l.weeks && due(l); }), r.last, d);
    var later = opts && opts.all ? byOverdue(ls.filter(function (l) { return !l.weeks && !due(l); }), r.last, d) : [];
    return named.concat(by, later);
  }
  /** Each seat of a team at one service, with its state: [{ id, p, n, state: ok | cant | taken | off | learner, why }]. */
  function lineupSeats(data, lineup, svc) { return kit(data).lineupSeats(lineup, svc).map(function (s) { var o = Object.assign({}, s); delete o.family; return o; }); }
  /**
   * Placing a team at one service, for auto-fill and for the one tap (opts.byHand: no "half the team" rule, as a person asked for it):
   * { placed, add: [scheduled positions to add, with lineupId; no ids], out: [{ id, p, why }], open: [{ p, id, n }] (for a stand-in),
   * held: [{ p, id, n }] (left empty: the team serves one short), why, standDown }. Nothing is changed.
   */
  function placeLineup(data, lineup, svc, opts) { var r = kit(data, opts).placeLineup(lineup, svc, opts); delete r.seats; return r; }
  /** The team without this person (out of memberIds and seats; no longer its leader), or null when nobody is left. */
  function lineupWithout(lineup, personId) {
    if (!lineup) return null;
    var x = Object.assign({}, lineup);
    x.memberIds = (lineup.memberIds || []).filter(function (m) { return m !== personId; });
    x.seats = (lineup.seats || []).filter(function (s) { return s.id !== personId; });
    if (x.leaderId === personId) x.leaderId = '';
    return x.memberIds.length ? x : null;
  }
  /**
   * What a team's card should flag (teams-design.md 2.6, 3.5, 4.1; the owner's answers of 17 Dec 2026): [{ kind, personId, text, … }]
   *   gone    someone no longer in their position (or the position was deleted)   rest     someone taking a break
   *   times   someone who serves at other services                                both     someone in another team at the same service
   *   often   asked more often than they chose (all their teams together)         backup   someone who chose Emergency only
   *   alone   one person left                                                     twice    on two Sundays running after standing in ({ date, after, for })
   * opts.fmt: how a date is written (default yyyy-mm-dd). opts.today: so a break that has ended isn't flagged (without it, it still is).
   */
  function lineupIssues(data, lineup, opts) {
    var day = (opts && opts.today) || '', fmt = (opts && opts.fmt) || function (d) { return d; }, out = [], skills = oneEach(data.skills), posById = byId(data.positions), people = byId(data.people);
    var skillFor = function (pid, pos) { return skills.filter(function (x) { return x.personId === pid && x.positionId === pos; })[0]; };
    var others = (data.groups || []).filter(function (g) { return g.kind === 'lineup' && !g.rest && g.id !== lineup.id; });
    var nm = function (s) { return s.n || fullName(people[s.id]); }, seen = {};
    var flag = function (kind, s, text) { var key = kind + '|' + s.id + '|' + s.p; if (seen[key]) return; seen[key] = 1; out.push({ kind: kind, personId: s.id, positionId: s.p, text: text }); };
    (lineup.seats || []).forEach(function (s) {
      var pos = posById[s.p], sk = skillFor(s.id, s.p), pname = (pos || {}).name || '';
      if (!pos || !sk) return flag('gone', s, T('{name} is no longer in {position}', { name: nm(s), position: pname }));
      if (sk.trainee === true) return;
      var slots = lineup.times || [];
      if (slots.some(function (t) { return freqAt(sk, t, day) === 'break'; })) return flag('rest', s, T('{name} is taking a break from {position}', { name: nm(s), position: pname }));
      if (slots.some(function (t) { return !servesAt(sk, t); })) flag('times', s, T('{name} serves at other services', { name: nm(s) }));
      var also = others.filter(function (g) { return (g.memberIds || []).indexOf(s.id) >= 0 && (g.times || []).some(function (t) { return slots.indexOf(t) >= 0; }); })[0];
      if (also) flag('both', s, T('{name} is also in {team} at the same service', { name: nm(s), team: also.name || '' }));
      var at = slots.length ? slots : [''];   // "how often" at each service the team serves at
      if (at.some(function (t) { return freqAt(sk, t, day) === 'emergency'; })) return flag('backup', s, T('{name} chose Emergency only for {position}', { name: nm(s), position: pname }));
      var seated = [lineup].concat(others).filter(function (g) { return (g.seats || []).some(function (x) { return x.id === s.id && x.p === s.p; }); });
      if (at.some(function (t) {   // every team whose turns count towards the same commitment, together
        var own = FREQ_DAYS[freqAt(sk, t, day)], mine = commitOf(sk, t);
        var rate = seated.filter(function (g) { return g === lineup || !(g.times || []).length || g.times.some(function (x) { return commitOf(sk, x) === mine; }); })
          .reduce(function (n, g) { return n + 7 / lineupDays(g); }, 0);
        return own && rate > 7 / own + 1e-9;
      })) flag('often', s, T('{name} is asked more often than they chose for {position}', { name: nm(s), position: pname }));
    });
    /* roster-conflicts-design.md 4.3: two of one person's seats that conflict (the New team window asks for an Okay), and – once the church
     * has switched conflicts on – a team at two services or more with a volunteer who hasn't said yes to more than one service a day. */
    (lineup.seats || []).forEach(function (s, i) {
      var other = (lineup.seats || []).slice(i + 1).filter(function (x) { return x.id === s.id && conflict(posById, s.p, x.p); })[0];
      if (other) out.push({ kind: 'conflict', personId: s.id, positionId: s.p, other: other.p, text: T('{name}: {position} conflicts with {other}', { name: nm(s), position: (posById[s.p] || {}).name || '', other: (posById[other.p] || {}).name || '' }) });
    });
    if (data.rosterDouble === true && (lineup.times || []).length > 1) (lineup.seats || []).forEach(function (s) {
      var f = flexOf(data, s.id), sk = skillFor(s.id, s.p);
      if (f.staff || f.many || !sk || sk.trainee === true || seen['day|' + s.id]) return;
      seen['day|' + s.id] = 1;
      out.push({ kind: 'day', personId: s.id, text: T('{name} hasn’t said they are happy to serve at more than one service a day', { name: nm(s) }) });
    });
    if ((lineup.memberIds || []).length === 1) out.push({ kind: 'alone', text: T('Only one person is left in {team}', { team: lineup.name || '' }) });
    var r = rota(data, lineup.teamId, '9999-12-31'), ls = byId(lineupsOf(data, lineup.teamId));
    for (var i = 1; i < r.days.length; i++) {
      var a = r.days[i - 1], b = r.days[i], onA = (r.on[a] || {})[lineup.id], onB = (r.on[b] || {})[lineup.id];
      if (!onA || !onB || daysBetween(a, b) > 7 || (r.turns[a] || []).indexOf(lineup.id) >= 0 || (r.turns[b] || []).indexOf(lineup.id) < 0) continue;
      var owner = (r.turns[a] || []).map(function (id) { return ls[id]; }).filter(Boolean)[0];
      out.push({ kind: 'twice', date: b, after: a, for: owner ? owner.id : '', text: T('{team} serves two Sundays running: it stood in for {other} on {date}', { team: lineup.name || '', other: owner ? owner.name || '' : '', date: fmt(a) }) });
    }
    return out;
  }

  /**
   * People who may be overcommitted, counted over every assignment given (suggestions included), so an auto-fill
   * shows who it would overload before anyone is asked (roster-conflicts-design.md 4.1). Three things count: on two positions at one
   * service that conflict (unless both are their own seats in one team, set up with an Okay); at more than one service on a day without
   * having said yes to that (serveMany); or at the same job again sooner than the frequency they asked for (weekly 7 days, fortnightly
   * 14, monthly 28, quarterly 84 – two services on one day count once), counted for each commitment on its own (commitOf); never during a
   * break or for emergency only. Doubling up without a conflict is not overcommitted. Employed
   * staff (data.staffIds) are never flagged; everyone else is a volunteer here, whatever their access in the app – people happy to cover
   * too. Returns { personId: [plain-English reasons] }; everyone else is left out.
   */
  function overcommitted(data) {
    var when = overcommittedWhen(data, true), out = {};
    Object.keys(when).forEach(function (pid) { out[pid] = when[pid].map(function (x) { return x.why; }).filter(function (w, i, l) { return l.indexOf(w) === i; }); });
    return out;
  }
  /** The same, with the day each reason lies on: { personId: [{ why, date }] }. Coming back too soon lies on the later of the two days, and is given every
   *  time it happens (firstOnly: once for each commitment, as overcommitted() says it). For "in which month": not every month they serve in. */
  function overcommittedWhen(data, firstOnly) {
    var svc = byId(data.services), pos = byId(data.positions), skillOf = {}, out = {}, lineup = {};
    (data.groups || []).forEach(function (g) { if (g.kind === 'lineup') lineup[g.id] = g; });
    var seatOf = function (a) { var l = a.lineupId && lineup[a.lineupId]; return !!l && (l.seats || []).some(function (s) { return s.id === a.personId && s.p === a.positionId; }); };
    (data.skills || []).forEach(function (k) { skillOf[k.personId + '|' + k.positionId] = k; });
    function add(pid, why, date) { (out[pid] = out[pid] || []).push({ why: why, date: date }); }
    var staff = data.staffIds || [];
    var live = (data.assignments || []).filter(function (a) { return a.status !== 'declined' && a.personId && svc[a.serviceId] && staff.indexOf(a.personId) < 0; });
    // two positions at one service that conflict
    var at = {}, days = {};
    live.forEach(function (a) {
      (at[a.personId + '|' + a.serviceId] = at[a.personId + '|' + a.serviceId] || []).push(a);
      var d = a.personId + '|' + svc[a.serviceId].date; (days[d] = days[d] || { pid: a.personId, s: {} }).s[a.serviceId] = 1;
    });
    Object.keys(at).forEach(function (key) {
      var l = at[key];
      for (var i = 0; i < l.length; i++) for (var j = i + 1; j < l.length; j++) {
        var x = l[i], y = l[j];
        if (!conflict(pos, x.positionId, y.positionId) || (x.lineupId && x.lineupId === y.lineupId && seatOf(x) && seatOf(y))) continue;
        add(x.personId, T('On {position} and {other} at one service, and they conflict', { position: (pos[x.positionId] || {}).name || '', other: (pos[y.positionId] || {}).name || '' }), svc[x.serviceId].date);
      }
    });
    // at more than one service on a day, without having said yes to that
    var many = {}; (data.people || []).forEach(function (p) { if (p && p.serveMany === true) many[p.id] = 1; });
    Object.keys(days).forEach(function (key) { var d = days[key]; if (Object.keys(d.s).length > 1 && !many[d.pid]) add(d.pid, T('At more than one service on one day, and hasn’t said yes to that'), key.slice(d.pid.length + 1)); });
    // the same job again sooner than they asked for, within one commitment
    var turnsAt = {};
    live.forEach(function (a) {
      var k = skillOf[a.personId + '|' + a.positionId];
      var s = svc[a.serviceId], freq = freqAt(k, slotOf(s), s.date);
      if (!k || freq === 'break' || freq === 'emergency' || isCancelled(s)) return;
      var key = commitOf(k, slotOf(s));
      var l = a.lineupId && lineup[a.lineupId], gap = FREQ_DAYS[freq] || 14;
      if (l) gap = Math.min(gap, lineupDays(l));   // a team's turn: the more frequent of their own choice and the team's rhythm (teams-design.md 4.1)
      (turnsAt[key] = turnsAt[key] || []).push({ pid: a.personId, pos: a.positionId, date: s.date, gap: gap });
    });
    Object.keys(turnsAt).forEach(function (key) {
      var list = turnsAt[key].sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : 0; })
        .filter(function (x, i, l) { return !i || l[i - 1].date !== x.date; });   // two services on one day count once for "how often"
      for (var i = 1; i < list.length; i++) {
        var gap = list[i].gap, days = daysBetween(list[i - 1].date, list[i].date);
        if (days < gap) {
          add(list[i].pid, T('Only {n} days after they last served at {position} – they asked for one every {m} days', { n: days, position: (pos[list[i].pos] || {}).name || '', m: gap }), list[i].date);
          if (firstOnly) break;
        }
      }
    });
    return out;
  }

  /**
   * Coming scheduled positions whose person no longer serves there (per-service-frequency-design.md 4.6): they stopped (no record), dropped
   * that service, or are on a break that day. Serving less often is not a reason. data: skills, services, assignments; today: 'yyyy-mm-dd'.
   * Returns [{ id, personId, positionId, serviceId, date, draft, source, why: 'stopped' | 'service' | 'break' }] in date order, leaving out
   * anyone who said no and cancelled services. Nothing is changed: a draft may be cleared, a published one stays until the person says they
   * can't make it. source: 'manual' was put there by hand, perhaps on purpose, at a service the person never chose.
   */
  function stale(data, today) {
    var svc = byId(data.services), rec = {};
    oneEach(data.skills).forEach(function (k) { rec[k.personId + '|' + k.positionId] = k; });
    return (data.assignments || []).map(function (a) {
      var s = svc[a.serviceId]; if (!s || !a.personId || a.status === 'declined' || s.date < today || isCancelled(s)) return null;
      var k = rec[a.personId + '|' + a.positionId], why = !k ? 'stopped' : !servesAt(k, slotOf(s)) ? 'service' : freqAt(k, slotOf(s), s.date) === 'break' ? 'break' : '';
      return why ? { id: a.id, personId: a.personId, positionId: a.positionId, serviceId: a.serviceId, date: s.date, draft: isDraft(a), source: a.source || '', why: why } : null;
    }).filter(Boolean).sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : x.id < y.id ? -1 : 1; });
  }

  /**
   * What happens to each of them (step B1b): { clear, stay, look }, each a list as stale() gives it, today: 'yyyy-mm-dd'.
   *   clear: draft places the church office's app takes off by itself – only ones nobody has answered: the person stopped; or auto-fill put them
   *          there (source 'auto' or 'emergency') at a service they dropped or are on a break from;
   *   stay:  published places – the person's, until they say they can't make it;
   *   look:  other draft places, for the office to look at.
   * A place put there by hand (or from before the app noted who put it there) counts only when the person stopped, or their record changed
   * after the place was made: the picker lets the office choose someone for a service they never offered, on purpose.
   */
  function staleParts(data, today) {
    var out = { clear: [], stay: [], look: [] }, turn = byId(data.assignments), rec = {};
    oneEach(data.skills).forEach(function (k) { rec[k.personId + '|' + k.positionId] = k; });
    stale(data, today).forEach(function (x) {
      var a = turn[x.id], k = rec[x.personId + '|' + x.positionId], byApp = x.source === 'auto' || x.source === 'emergency';
      if (x.draft && a.status === 'pending' && (x.why === 'stopped' || byApp)) return out.clear.push(x);
      if (x.why === 'stopped' || byApp || (a.createdAt && k.updatedAt && String(k.updatedAt) > String(a.createdAt))) (x.draft ? out.look : out.stay).push(x);
    });
    return out;
  }

  /** Checks an existing roster for problems people should know about. Conflicts and a second service on one day (roster-conflicts-design.md
   *  4.1) are amber lines ('warn', kind 'conflict' or 'day'), whoever holds them (staff are never asked about a second service); they
   *  never stop publishing. */
  function check(data, serviceIds) {
    var out = [], people = byId(data.people), pos = byId(data.positions), svcById = byId(data.services), dayDone = {};
    (data.services || []).filter(function (s) { return serviceIds.indexOf(s.id) >= 0; }).forEach(function (svc) {
      var here = (data.assignments || []).filter(function (a) { return a.serviceId === svc.id && a.status !== 'declined'; });
      here.forEach(function (a) {
        var away = awayReason(data, a.personId, svc.date, slotOf(svc));
        if (away) out.push({ serviceId: svc.id, personId: a.personId, level: 'bad', text: T('{name} is away ({why}) but rostered for {position}.', { name: fullName(people[a.personId]), why: away, position: (pos[a.positionId] || {}).name }) });
      });
      here.forEach(function (a, i) {   // two positions that conflict, held by one person at this service
        here.slice(i + 1).forEach(function (b) {
          if (b.personId !== a.personId || !conflict(pos, a.positionId, b.positionId)) return;
          out.push({ serviceId: svc.id, personId: a.personId, level: 'warn', kind: 'conflict', text: T('{name} is on {position} and {other} at this service, which conflict.', { name: fullName(people[a.personId]), position: (pos[a.positionId] || {}).name || '', other: (pos[b.positionId] || {}).name || '' }) });
        });
      });
      here.forEach(function (a) {   // at another service that day too, without having said yes to that (once per person and day)
        var key = a.personId + '|' + svc.date, f = flexOf(data, a.personId);
        if (dayDone[key] || f.staff || f.many) return;
        var other = (data.assignments || []).some(function (b) { var s = svcById[b.serviceId]; return b.personId === a.personId && b.serviceId !== svc.id && b.status !== 'declined' && !!s && s.date === svc.date && !isCancelled(s); });
        if (!other) return;
        dayDone[key] = 1;
        out.push({ serviceId: svc.id, personId: a.personId, level: 'warn', kind: 'day', text: T('{name} is at more than one service on {date} and hasn’t said yes to that.', { name: fullName(people[a.personId]), date: svc.date }) });
      });
      (data.groups || []).forEach(function (g) {
        var inHere = g.memberIds.filter(function (m) { return here.some(function (a) { return a.personId === m; }); });
        if (g.kind === 'apart' && inHere.length > 1) out.push({ serviceId: svc.id, level: 'bad', text: T('{group}: {names} are both serving, but should be kept apart.', { group: g.name, names: inHere.map(function (m) { return fullName(people[m]); }).join(' & ') }) });
        if (g.kind === 'together' && inHere.length && inHere.length < g.memberIds.length)
          out.push({ serviceId: svc.id, level: g.strength === 'must' ? 'bad' : 'warn', text: T('{group}: only {names} rostered – they asked to serve together.', { group: g.name, names: inHere.map(function (m) { return fullName(people[m]); }).join(', ') }) });
        if (g.kind === 'lineup' && here.some(function (a) { return a.lineupId === g.id; })) (g.seats || []).forEach(function (st) {   // a team on this service without one of its people
          var p = pos[st.p];
          if (!p || !runsAt(p, svc, data.specialSlots, data.noCommunion) || here.some(function (a) { return a.personId === st.id && a.positionId === st.p; })) return;
          if (here.filter(function (a) { return a.positionId === st.p && !a.trainee; }).length >= neededFor(p, svc)) return;   // the place is filled (a stand-in, or someone else)
          if ((data.skills || []).some(function (x) { return x.personId === st.id && x.positionId === st.p && x.trainee === true; })) return;
          out.push({ serviceId: svc.id, personId: st.id, lineupId: g.id, level: 'warn', text: T('{team}: {name} isn’t with them on {date}', { team: g.name || '', name: st.n || fullName(people[st.id]), date: svc.date }) });
        });
      });
    });
    return out;
  }

  /**
   * Turns grouped by person, for the messages that tell people they're on the roster (js/messages.js, kind 'roster'):
   * [{ personId, ids: [assignment ids] }], people in the order they first appear, turns in date order.
   * opts.waiting: only turns still waiting for a reply (pending) at services from opts.today on (for "Remind them");
   * opts.serviceIds: only these services.
   */
  function byPerson(assignments, services, opts) {
    opts = opts || {};
    var svc = byId(services), out = [], at = {};
    (assignments || []).filter(function (a) {
      var s = svc[a.serviceId]; if (!s || !a.personId) return false;
      if (opts.serviceIds && opts.serviceIds.indexOf(a.serviceId) < 0) return false;
      if (opts.waiting && (a.status !== 'pending' || (opts.today && s.date < opts.today))) return false;
      return true;
    }).sort(function (a, b) { var x = svc[a.serviceId], y = svc[b.serviceId]; return (x.date + x.time) < (y.date + y.time) ? -1 : (x.date + x.time) > (y.date + y.time) ? 1 : 0; })
      .forEach(function (a) {
        if (!at[a.personId]) { at[a.personId] = { personId: a.personId, ids: [] }; out.push(at[a.personId]); }
        at[a.personId].ids.push(a.id);
      });
    return out;
  }

  /* ---------- printing or downloading the roster: positions down the side, every Sunday across the top ---------- */
  function iso(y, m, d) { var x = new Date(y, m, d, 12); return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2); }
  function addDays(date, n) { var d = parse(date); return iso(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function weekday(date) { return parse(date).getDay(); }
  /**
   * The terms offered when printing: [{ n, year, from, to }] – this term and the next, as the four quarters of the year
   * (Jan–Mar, Apr–Jun, Jul–Sep, Oct–Dec, close to the school terms); the dates can be changed before printing.
   */
  function terms(today) {
    var y = +today.slice(0, 4), q = Math.floor((+today.slice(5, 7) - 1) / 3), out = [];
    for (var k = 0; k < 2; k++) {
      var qq = q + k, yy = y + Math.floor(qq / 4); qq = qq % 4;
      out.push({ n: qq + 1, year: yy, from: iso(yy, qq * 3, 1), to: iso(yy, qq * 3 + 3, 0) });
    }
    return out;
  }
  /** How long a stretch to print, in weeks: 1 month, 6 weeks, 2 months, a quarter, 6 months, a year. */
  var RANGES = [4, 6, 8, 13, 26, 52];
  /** The last day of a stretch of `weeks` weeks that starts on `from`. */
  function rangeEnd(from, weeks) { return addDays(from, weeks * 7 - 1); }
  /** Which sheet a service is printed on: its regular service (8:00, 10:00…), or 'special' for all special services together. */
  function sheetOf(svc, special) { var k = slotOf(svc); return special && special.indexOf(k) >= 0 ? 'special' : k; }
  function byWhen(a, b) { var x = a.date + a.time, y = b.date + b.time; return x < y ? -1 : x > y ? 1 : 0; }
  /** The sheets that can be printed between two dates: [{ key, services: n }], in the order of their first service. */
  function printChoices(data, from, to) {
    var out = [], at = {};
    (data.services || []).filter(function (s) { return s.date >= from && s.date <= to; })
      .sort(byWhen)
      .forEach(function (s) { var k = sheetOf(s, data.specialSlots); if (!at[k]) { at[k] = { key: k, services: 0, first: s }; out.push(at[k]); } at[k].services++; });
    return out.sort(function (a, b) { return a.key === 'special' ? 1 : b.key === 'special' ? -1 : (a.first.time < b.first.time ? -1 : a.first.time > b.first.time ? 1 : 0); })
      .map(function (x) { return { key: x.key, services: x.services, name: x.key === 'special' ? '' : x.first.name }; });
  }
  /**
   * The roster as sheets to print or download: one per regular service (all the 8 o'clock services on one sheet…).
   * Every Sunday of that service between its first and last planned one is a column – a Sunday on which the service is not
   * held stays as a column (held: false, service: null) so the page says so, rather than the date quietly disappearing.
   * (Sundays after the last planned service are not columns: they are not planned yet, not cancelled.)
   * A position is printed only where someone is on it: positions that service doesn't have (Creche at 5pm, communion roles
   * without communion) and positions nobody is on are left out completely – unless opts.gaps, which keeps the positions
   * that service needs even when they are still empty, to fill in by hand. People who said no are not printed.
   * A draft is left out, as if the turn weren't there (a printed draft would be a published one) – unless opts.drafts: then every
   * sheet says draft: true, and each draft name says so in words, which a black-and-white printer keeps.
   * opts: { from, to, sheets: [keys from printChoices], gaps, drafts, name: function (person) }.
   * A service marked cancelled (isCancelled) is a column too – held: false, cancelled: true, reason – and its people are not printed.
   * Returns [{ key, draft, columns: [{ date, service, held, cancelled, reason }], teams: [{ teamId, name, rows: [{ position, cells: [{ names: [], na, off }] }], lineups }] }];
   * lineups: the department's teams on each date, one list of names per column ([] for every column when none is on).
   * na = the position isn't needed at that service; off = the service isn't held that day. Sheets with nothing on them are left out.
   */
  function printSheets(data, opts) {
    opts = opts || {};
    var people = byId(data.people), teamsById = byId(data.teams), byGroup = byId(data.groups), nm = opts.name || fullName, want = opts.sheets;
    var turns = (data.assignments || []).filter(function (a) { return a.status !== 'declined' && (opts.drafts === true || !isDraft(a)); });
    var every = (data.services || []).slice().sort(byWhen);
    var keys = printChoices(data, opts.from, opts.to).map(function (c) { return c.key; }).filter(function (k) { return !want || want.indexOf(k) >= 0; });
    return keys.map(function (key) {
      var ofKey = every.filter(function (s) { return sheetOf(s, data.specialSlots) === key; });
      var cols = ofKey.filter(function (s) { return s.date >= opts.from && s.date <= opts.to; }).map(function (s) {
        return isCancelled(s) ? { date: s.date, service: s, held: false, cancelled: true, reason: String(s.cancelReason || '').trim() } : { date: s.date, service: s, held: true };
      });
      if (key !== 'special') {
        var days = {}, day = 0, most = 0, first = ofKey[0].date, last = ofKey[ofKey.length - 1].date;
        ofKey.forEach(function (s) { var w = weekday(s.date); days[w] = (days[w] || 0) + 1; if (days[w] > most) { most = days[w]; day = w; } });   // the day it is usually held (Sunday)
        var d = opts.from; while (weekday(d) !== day) d = addDays(d, 1);
        for (; d <= opts.to; d = addDays(d, 7)) {
          if (d < first || d > last || cols.some(function (c) { return c.date === d; })) continue;
          cols.push({ date: d, service: null, held: false });
        }
        cols.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
      }
      var teams = [], byTeam = {};
      (data.positions || []).forEach(function (pos) {
        var any = false, needed = false;
        var cells = cols.map(function (c) {
          if (!c.held) {   // not held: a Sunday with no service, or a service that was cancelled (its people stay on the roster, so the row stays)
            if (c.cancelled && turns.some(function (a) { return a.serviceId === c.service.id && a.positionId === pos.id; })) any = true;
            return { names: [], na: false, off: true };
          }
          var s = c.service;
          var names = turns.filter(function (a) { return a.serviceId === s.id && a.positionId === pos.id; }).map(function (a) {
            var n = people[a.personId] ? nm(people[a.personId]) : '';
            return n && isDraft(a) ? T('{name} (draft)', { name: n }) : n;
          }).filter(Boolean);
          var runs = runsAt(pos, s, data.specialSlots, data.noCommunion);
          if (names.length) any = true; if (runs) needed = true;
          return { names: names, na: !runs && !names.length, off: false };
        });
        if (!any && !(opts.gaps && needed)) return;
        if (!byTeam[pos.teamId]) { byTeam[pos.teamId] = { teamId: pos.teamId, name: (teamsById[pos.teamId] || {}).name || '', rows: [] }; teams.push(byTeam[pos.teamId]); }
        byTeam[pos.teamId].rows.push({ position: pos, cells: cells });
      });
      teams.forEach(function (t) {   // the teams on each date (one entry per column), by the names the department keeps (lineupNames)
        var names = (teamsById[t.teamId] || {}).lineupNames || {}, any = false;
        t.lineups = cols.map(function (c) {
          if (!c.held) return [];
          var ids = [];
          turns.forEach(function (a) { if (a.serviceId === c.service.id && a.lineupId && ids.indexOf(a.lineupId) < 0 && (byGroup[a.lineupId] || {}).teamId === t.teamId) ids.push(a.lineupId); });
          var l = ids.map(function (id) { return names[id] || (byGroup[id] || {}).name || ''; }).filter(Boolean);
          if (l.length) any = true;
          return l;
        });
        if (!any) t.lineups = [];
      });
      return { key: key, draft: opts.drafts === true, columns: cols, teams: teams };
    }).filter(function (sh) { return sh.teams.length; });
  }
  /** How many draft turns this person holds between two dates (not those who said no): whether printing offers "Include drafts". */
  function draftsBetween(data, from, to) {
    var svc = byId(data.services);
    return (data.assignments || []).filter(function (a) { var s = svc[a.serviceId]; return isDraft(a) && a.status !== 'declined' && !!s && s.date >= from && s.date <= to; }).length;
  }
  /** Has this service been cancelled? Its people stay on the roster (hidden), so putting the service back brings them back. */
  function isCancelled(s) { return !!(s && s.cancelled); }
  /** A copy of a service marked cancelled (with the reason people will see) or put back. Nothing else about it changes. */
  function setCancelled(svc, on, reason) {
    var x = Object.assign({}, svc); delete x.cancelled; delete x.cancelReason;
    if (on) { x.cancelled = true; var why = String(reason || '').trim().slice(0, 40); if (why) x.cancelReason = why; }
    return x;
  }
  /* A service's own time or venue changed, and the people serving (step service-change-tell). What they last knew stays on the service as
   * `known` = { time, venue, at, told } until they are told, so a second change still says the time they know. at: when they stopped knowing what is
   * true ('yyyy-mm-dd hh:mm', as updatedAt); told: true – they know the time and venue the service has now; time '' – only some could be told, so what they know can't be known. */
  function sameSpot(a, b) { return a.time === b.time && (a.venue || '') === (b.venue || ''); }
  /** A copy of a service with this time and venue. serving: is anyone on it who has been told so? (Nobody, or only a draft: there is nothing to keep.) */
  function setPlace(svc, time, venue, at, serving) {
    var x = Object.assign({}, svc, { time: time, venue: venue }), k = svc.known;
    delete x.known;
    if (!serving || sameSpot(x, svc)) { if (serving && k) x.known = k; return x; }
    var was = k && !(k.told && sameSpot(k, svc)) ? { time: k.time, venue: k.venue || '', at: k.at } : { time: svc.time, venue: svc.venue || '', at: at };
    if (!sameSpot(was, x)) x.known = was;
    return x;
  }
  /** What the people serving last knew, when that is no longer true: { time, venue, at }; null when there is nothing to tell. */
  function untold(s) {
    var k = s && s.known; if (!k || sameSpot(k, s)) return null;
    return { time: k.time, venue: k.venue || '', at: k.at };
  }
  /** A copy of a service whose people were told its time and venue: all of them, or only some. */
  function toldPlace(s, all) { return Object.assign({}, s, { known: all ? { time: s.time, venue: s.venue || '', at: s.known && s.known.at, told: true } : { time: '', venue: '', at: s.known && s.known.at } }); }
  /** Do they know its time and venue because they were told? */
  function toldOfPlace(s) { return !!(s && s.known && s.known.told && sameSpot(s.known, s)); }
  /** The services a cancel (or put back) applies to: just this one, or – wholeDay – every service that day that isn't already in that state. */
  function cancelTargets(services, id, wholeDay, putBack) {
    var s = (services || []).filter(function (x) { return x.id === id; })[0]; if (!s) return [];
    if (!wholeDay) return [s];
    return services.filter(function (x) { return x.date === s.date && (x.id === id || isCancelled(x) === !!putBack); });
  }
  /**
   * What the narrow grey column of a day with no service says (written along the column): { note, short }.
   * A cancelled service with a reason says why; short is for a table too low to hold the whole sentence.
   */
  function offText(col) {
    var reason = col && col.cancelled ? String(col.reason || '').trim() : '';
    return { note: reason ? T('Cancelled: {reason}', { reason: reason }) : T('The service is not taking place this Sunday'), short: col && col.cancelled ? T('Cancelled') : T('No service') };
  }
  /** The note to write along a column that is `heightMm` tall and has room for `maxLines` lines of `pt`-size bold text: the whole note when it fits, else the short one. */
  function fitNote(t, heightMm, maxLines, pt) {
    var charMm = (pt || 7.5) * 0.3528 * 0.56, room = Math.max(1, heightMm - 4);
    return Math.ceil(t.note.length * charMm / room) <= (maxLines || 2) ? t.note : t.short;
  }
  /** Splits a sheet's columns into pages that fit across the paper: [[first, last+1], …] of about equal size. */
  function pages(n, most) {
    most = most || 13; if (n <= most) return [[0, n]];
    var k = Math.ceil(n / most), size = Math.ceil(n / k), out = [];
    for (var i = 0; i < n; i += size) out.push([i, Math.min(n, i + size)]);
    return out;
  }
  /** How many Sundays fit across one page: landscape 13, portrait 7. */
  function perPage(orientation) { return orientation === 'portrait' ? 7 : 13; }


  /**
   * Who could take someone's place on a turn they can't make (the "Ask the next free person" chain): people on the same team
   * who serve at that service, are free that day (not away, not already serving or said no there, not kept apart from someone
   * serving), aren't taking a break and aren't still training – regular volunteers first, then backups. Returns person ids (not the
   * turn's own person). The "Ask the next free person" chain asks them in this order (chainStart).
   */
  function coverFor(data, a) {
    var svc = (data.services || []).filter(function (s) { return s.id === a.serviceId; })[0]; if (!svc) return [];
    var people = byId(data.people), all = data.assignments || [], posById = byId(data.positions), svcById = byId(data.services);
    var at = function (pid) { return all.some(function (x) { return x.serviceId === svc.id && x.personId === pid && x.id !== a.id; }); };
    if (data.rosterDouble === true) at = function (pid) {   // switched on (roster-conflicts-design.md 4.1): doubling up without a conflict is fine
      var f = flexOf(data, pid);
      return all.some(function (x) {
        if (x.personId !== pid || x.id === a.id) return false;
        if (x.serviceId === svc.id) return x.status === 'declined' || x.positionId === a.positionId || conflict(posById, x.positionId, a.positionId);   // never a conflicting place, even for staff
        var s = svcById[x.serviceId];
        return x.status !== 'declined' && !f.staff && !f.many && !!s && s.date === svc.date;   // a second service only with their own yes (staff may)
      });
    };
    var serving = function (pid) { return all.some(function (x) { return x.serviceId === svc.id && x.personId === pid && x.status !== 'declined'; }); };
    var out = (data.skills || []).filter(function (k) {
      var p = people[k.personId];
      if (k.positionId !== a.positionId || k.personId === a.personId || !p || p.active === false || freqAt(k, slotOf(svc), svc.date) === 'break' || k.trainee) return false;
      if (!servesAt(k, slotOf(svc))) return false;
      if (awayReason(data, k.personId, svc.date, slotOf(svc)) || at(k.personId)) return false;
      return !groupsOf(data, k.personId, 'apart').some(function (g) { return g.memberIds.some(function (o) { return o !== k.personId && o !== a.personId && serving(o); }); });
    });
    var backup = function (k) { return freqAt(k, slotOf(svc), svc.date) === 'emergency' ? 1 : 0; };   // at this service
    out.sort(function (x, y) { return backup(x) - backup(y); });
    return out.map(function (k) { return k.personId; }).filter(function (id, i, l) { return l.indexOf(id) === i; });
  }

  /* ---------- "Ask the next free person" (teams/{id}.onDecline = 'next'; decided 9 Dec 2026) ----------
   * What a team does when someone can't make a turn: 'leader' (tell my leader – the default, also when it isn't set), 'next' (ask the
   * people free for it one at a time) or 'team' (ask the whole team; the first yes takes it). In the 'next' chain the ask (serveSwaps, id =
   * the turn's id, mode 'next') keeps the frozen list of who may be asked (chain = the first 3 on the list of who could step in, Store.standIn, in its order;
   * names = their names in the same order, unless the turn itself still carries the list), who has been asked so far
   * (asked, in order – always the start of chain) and who was involved in earlier asks for this turn (before: never asked again). Each person
   * has until untilMs to answer: 24 hours, or 6 hours when the turn is within 3 days. A no, or no answer in time, asks the next; after 3
   * people (or when the list runs out) the ask stops as 'needed' and the leader and the roster team are told. firestore.rules says the same.
   * Who moves it on when nobody answers: the hourly robot (step 6 of the catch-up plan); until then also the app of the person who can't
   * come, the team's leaders or the roster team when one of them is open (chainDue). */
  var DECLINE_MODES = ['leader', 'next', 'team'], CHAIN_TRIES = 3, CHAIN_HOURS = 24, CHAIN_SOON_HOURS = 6, CHAIN_SOON_DAYS = 3, HOUR = 3600000;
  /** The team's choice: 'leader', 'next' or 'team' ('leader' when it isn't set or isn't one of the three). */
  function onDecline(team) { var m = team && team.onDecline; return DECLINE_MODES.indexOf(m) >= 0 ? m : 'leader'; }
  /** When a service starts, in milliseconds. Its date and time are the church's own clock: offsetMin is the church's time zone
   *  (minutes ahead of UTC; South Africa +120, the default). A service with no time counts from 00:00. */
  function serviceMs(svc, offsetMin) {
    if (!svc || !/^\d{4}-\d{2}-\d{2}$/.test(svc.date || '')) return 0;
    var d = svc.date.split('-').map(Number), t = /^(\d{1,2}):(\d{2})/.exec(svc.time || '') || [0, 0, 0];
    return Date.UTC(d[0], d[1] - 1, d[2], +t[1], +t[2]) - (offsetMin === undefined ? 120 : offsetMin) * 60000;
  }
  /** By when the person asked must answer: 24 hours from now, or 6 hours when the turn is within 3 days – never after it starts. */
  function chainUntil(nowMs, turnMs) {
    var soon = turnMs && turnMs - nowMs <= CHAIN_SOON_DAYS * 24 * HOUR, until = nowMs + (soon ? CHAIN_SOON_HOURS : CHAIN_HOURS) * HOUR;
    return turnMs && turnMs > nowMs ? Math.min(until, turnMs) : until;
  }
  /** Everyone an earlier ask for this turn involved (prev: the serveSwaps record already there, if any): never asked again. */
  function chainBefore(prev) {
    if (!prev) return [];
    return [].concat(prev.before || [], prev.asked || [], prev.toIds || [], [prev.toId, prev.fromId]).filter(function (x, i, l) { return x && l.indexOf(x) === i; });
  }
  /**
   * Start the chain for a turn its person can't make (a = the turn; prev = an earlier ask for it, if any; list = who could step in, { ids, names },
   * from Store.standIn: then at most 3 go in the chain, as nobody after them is ever asked. Without it, the list the turn itself still carries).
   * Returns the new serveSwaps fields – { mode, status 'asked', fromId, toId (the first asked), chain, asked, before, untilMs, teamId,
   * serviceId, positionId }, and names (theirs, in chain's order) when the turn carries no list itself – or null when there is nobody to ask (then the leader is simply told).
   */
  function chainStart(a, nowMs, turnMs, prev, list) {
    if (!a || !a.personId || turnMs && turnMs <= nowMs) return null;
    var before = chainBefore(prev), from = list ? { cover: list.ids, coverNames: list.names } : a;
    var chain = (from.cover || []).filter(function (id, i, l) { return id && id !== a.personId && before.indexOf(id) < 0 && l.indexOf(id) === i; });
    if (list) chain = chain.slice(0, CHAIN_TRIES);
    if (!chain.length) return null;
    var out = { mode: 'next', status: 'asked', fromId: a.personId, toId: chain[0], toName: coverName(from, chain[0]), toIds: [], nos: [], chain: chain, asked: [chain[0]], before: before,
      untilMs: chainUntil(nowMs, turnMs), teamId: a.teamId || '', serviceId: a.serviceId, positionId: a.positionId };
    if (list && !(a.cover || []).length) out.names = chain.map(function (id) { return coverName(from, id); });   // the copy of the turn in the ask has no names: they go beside chain
    return out;
  }
  /** How many people the chain asks at most: 3, or fewer when fewer are free. */
  function chainTries(sw) { return Math.min(CHAIN_TRIES, ((sw && sw.chain) || []).length); }
  /** Is it time to move this chain on without an answer (nobody answered in time)? */
  function chainDue(sw, nowMs) { return !!sw && sw.mode === 'next' && sw.status === 'asked' && typeof sw.untilMs === 'number' && nowMs > sw.untilMs; }
  /**
   * The person asked said no, or didn't answer in time: the changes that ask the next person ({ toId, toName, asked, untilMs }),
   * or, after 3 (or when the list runs out), { status 'needed', toId '', toName '' } – the leader and the roster team are then told.
   * Null when this isn't a chain that is still asking.
   */
  function chainNext(sw, nowMs, turnMs) {
    if (!sw || sw.mode !== 'next' || sw.status !== 'asked') return null;
    var asked = sw.asked || [], n = asked.length;
    if (n >= chainTries(sw) || (turnMs && turnMs <= nowMs)) return { status: 'needed', toId: '', toName: '' };
    var next = sw.chain[n];
    return { toId: next, toName: askedName(sw, next), asked: asked.concat([next]), untilMs: chainUntil(nowMs, turnMs) };
  }
  /** The name of someone in the chain, as the ask itself has it: beside chain (names), or in its copy of a turn that carried its own list. Or ''. */
  function askedName(sw, id) { var i = ((sw && sw.chain) || []).indexOf(id), n = i >= 0 ? ((sw.names || [])[i]) : ''; return n ? String(n).slice(0, 120) : coverName(sw && sw.turn, id); }
  /** A name the turn's cover list carries (coverNames, kept by the roster team's app), or ''. */
  function coverName(a, id) { var i = ((a && a.cover) || []).indexOf(id); return i >= 0 ? String(((a.coverNames || [])[i]) || '').slice(0, 120) : ''; }

  /* ---------- two people swap their dates (step 19; the screens: docs/architecture/handover/swap-dates-screens-sonnet.md) ----------
   * Someone who has a date they can't do gives it to another person in the same position, and takes theirs. The ask is the serveSwaps record of
   * the asker's own place (its id), with swap – the id of the place wanted for it – and untilMs, when it lapses. It is written as an ask to everyone with
   * one person in it (toIds, toId empty until they say yes): an app from before swapping takes it for an ordinary ask, and the database then refuses a member's
   * yes whole. A no is that person in nos, and final.
   * Each phone checks its own person and nobody else (the owner, 28 Dec 2026): what the asker's phone offers is worked out from what that phone
   * holds about them and from the published roster, and the person asked is checked on their own phone. So nothing here ever says that someone
   * else is away, and the list of who could step in (cover) is never read. firestore.rules (asksCover, trades) checks who holds each place. */
  var SWAP_DAYS = 3;
  /** When an ask to swap lapses: 3 days from now, or when the earlier of the two services starts, if that is sooner. */
  function swapUntil(nowMs, oneMs, otherMs) {
    return Math.min.apply(null, [nowMs + SWAP_DAYS * 24 * HOUR].concat([oneMs, otherMs].filter(function (x) { return x > 0; })));
  }
  /** Could this place change hands at all? Published, somebody's, not declined, not a learner's extra place, not part of a team's date, at a
   *  service still to come that is not cancelled. svc: that service. */
  function swappable(a, svc, nowMs) {
    return !!a && !!svc && !!a.personId && !isDraft(a) && a.status !== 'declined' && a.trainee !== true && !a.lineupId && !isCancelled(svc) && serviceMs(svc) > nowMs;
  }
  /**
   * A person's own half: could they take this place, giving away their own (givesId)? place: { id, serviceId, positionId, personId (who has it) }.
   * data: what this person's phone holds; whatever it holds about anybody else is not looked at. Asks coverFor. Returns { ok, why }; why is one
   * word for their own eyes only, and '' when they can:
   *   'away', 'learning' (still learning the position), 'break', 'service' (they don't serve at that service), 'position' (no longer in that position),
   *   'serving' (at that service already), 'day' (at another service that day, and no yes to several), 'no' (they said no to something at it),
   *   'gone' (that service is not there, or cancelled).
   */
  function swapHalf(data, place, personId, givesId) {
    var d = data || {}, off = {}, mine = function (x) { return x.personId === personId; };
    var svc = place && byId(d.services)[place.serviceId]; if (!svc || isCancelled(svc)) return { ok: false, why: 'gone' };
    (d.services || []).forEach(function (s) { if (isCancelled(s)) off[s.id] = 1; });
    var own = { people: (d.people || []).filter(function (p) { return p.id === personId; }), skills: oneEach((d.skills || []).filter(mine)), away: (d.away || []).filter(mine), groups: [],
      positions: d.positions || [], services: (d.services || []).filter(function (s) { return !off[s.id]; }), staffIds: (d.staffIds || []).filter(function (x) { return x === personId; }), rosterDouble: d.rosterDouble,
      assignments: (d.assignments || []).filter(function (a) { return mine(a) && a.id !== givesId && a.id !== place.id && !isDraft(a) && !off[a.serviceId]; }) };
    if (coverFor(own, place).indexOf(personId) >= 0) return { ok: true, why: '' };
    var k = own.skills.filter(function (x) { return x.positionId === place.positionId; })[0], p = own.people[0], slot = slotOf(svc);
    var here = own.assignments.filter(function (a) { return a.serviceId === svc.id; });
    return { ok: false, why: !k || !p || p.active === false ? 'position' : k.trainee ? 'learning' : !servesAt(k, slot) ? 'service' : freqAt(k, slot, svc.date) === 'break' ? 'break'
      : awayReason(own, personId, svc.date, slot) ? 'away' : here.some(function (a) { return a.status !== 'declined'; }) || place.personId === personId ? 'serving' : here.length ? 'no' : 'day' };
  }
  /** Who is asked to swap (the one person in toIds), or ''. */
  function swapTo(sw) { return ((sw || {}).toIds || [])[0] || ''; }
  /** Does an ask to swap still stand: it waits, nobody said no, it has not lapsed, and both places are still with the same two people and may still
   *  change hands (swappable: published, not declined, no learner's extra place, no part of a team's date, the service neither started nor cancelled)? data: { assignments, services, whole }; whole false: this phone does not hold everyone's places
   *  (attendees, or the church doesn't show who is serving), so a place it doesn't hold is left to the database's rule. */
  function swapStands(sw, data, nowMs) {
    var d = data || {}, svc = byId(d.services), turn = byId(d.assignments);
    if (!sw || !sw.swap || sw.status !== 'asked' || (sw.nos || []).length || !swapTo(sw) || !(nowMs < sw.untilMs)) return false;
    return [[sw.id, sw.fromId], [sw.swap, swapTo(sw)]].every(function (x) {
      var a = turn[x[0]]; if (!a) return d.whole === false;
      return a.personId === x[1] && swappable(a, svc[a.serviceId], nowMs);
    });
  }
  /** May this person ask about their place now? prev: the serveSwaps record already there. Not while another ask is waiting, nor over one that is
   *  not theirs to replace (someone else's, or a chain): the database would refuse it. One that lapsed, no longer stands or was answered no may go. */
  function swapFree(prev, personId, data, nowMs) {
    if (!prev) return true;
    if (prev.mode === 'next' || prev.fromId !== personId) return false;
    return prev.status === 'declined' || (prev.status === 'asked' && !!prev.swap && !swapStands(prev, data, nowMs));
  }
  /**
   * The dates someone could swap one of their places for: [{ id (the other place), personId (who has it), serviceId, positionId, date }] in date
   * order; [] when there is nothing to offer. Never a reason for one that is missing. turnId: their own place. data: what this phone holds –
   * people, skills, away (days away and leave), services, positions, assignments, staffIds, rosterDouble – and swaps (the serveSwaps it holds).
   * About the other person only what the published roster shows counts: nothing else of theirs at the asker's service, and a place at the same
   * regular service, or one that shows they serve at the asker's.
   */
  function swapDates(data, turnId, personId, nowMs) {
    var d = data || {}, svc = byId(d.services), shown = (d.assignments || []).filter(function (a) { return !isDraft(a); }), x = byId(shown)[turnId];
    if (!x || x.personId !== personId || !swappable(x, svc[x.serviceId], nowMs) || !swapFree(byId(d.swaps)[turnId], personId, d, nowMs)) return [];
    var slot = slotOf(svc[x.serviceId]), there = {}, seen = {};
    shown.forEach(function (a) {
      var s = svc[a.serviceId]; if (!s) return;
      if (a.serviceId === x.serviceId) there[a.personId] = 1;   // on it, or said no to something at it
      if (slotOf(s) === slot && a.status !== 'declined') seen[a.personId] = 1;
    });
    return shown.filter(function (y) {
      var s = svc[y.serviceId];
      return y.positionId === x.positionId && y.personId !== personId && y.serviceId !== x.serviceId && swappable(y, s, nowMs) && !there[y.personId]
        && (slotOf(s) === slot || !!seen[y.personId]) && swapHalf(d, y, personId, turnId).ok;
    }).map(function (y) { return { id: y.id, personId: y.personId, serviceId: y.serviceId, positionId: y.positionId, date: svc[y.serviceId].date }; })
      .sort(function (a, b) { return byWhen(svc[a.serviceId], svc[b.serviceId]) || (a.id < b.id ? -1 : 1); });
  }

  /* ---------- When a roster is due, and asking a team for their days away first (catch-up plan step 3; the owner's answers of 9 Dec 2026) ----------
   * One church-wide rhythm in rosterConfig/main (firestore.rules okRosterMain says the same): rosterEvery 'month' (the default), 'quarter',
   * 'half' (six months) or 'year',
   * dueDay (the day of the month before the roster starts that it is due; 20) and promptDays (how many days before that the person who makes
   * the roster is reminded to ask for days away; 10). A longer roster is a block of whole months counted from January (ROSTER_MONTHS: a quarter is
   * Jan–Mar, Apr–Jun, Jul–Sep or Oct–Dec, as terms() offers; six months Jan–Jun or Jul–Dec), opened and published together; each month keeps its own rosterPeriods record.
   * Dates are days on the church's own clock (churchDay), as yyyy-mm-dd. Nothing here reads the database. */
  var DUE = { every: 'month', day: 20, before: 10 }, DUE_MAX = 28;
  /** How many months a roster covers, for each word rosterEvery may be. */
  var ROSTER_MONTHS = { month: 1, quarter: 3, half: 6, year: 12 };
  function rosterLength(every) { return Object.prototype.hasOwnProperty.call(ROSTER_MONTHS, every) ? ROSTER_MONTHS[every] : 0; }
  /** The church's rhythm from rosterConfig/main, with the defaults filled in: { every, day, before }. */
  function dueSettings(cfg) {
    var c = cfg || {}, n = function (x, d) { return typeof x === 'number' && x % 1 === 0 && x >= 1 && x <= DUE_MAX ? x : d; };
    return { every: rosterLength(c.rosterEvery) ? c.rosterEvery : DUE.every, day: n(c.dueDay, DUE.day), before: n(c.promptDays, DUE.before) };
  }
  /** Today on the church's clock (offsetMin: minutes ahead of UTC; South Africa +120, the default – as serviceMs). */
  function churchDay(nowMs, offsetMin) { return new Date(nowMs + (offsetMin === undefined ? 120 : offsetMin) * 60000).toISOString().slice(0, 10); }
  function ymAdd(ym, n) { var y = +ym.slice(0, 4), m = +ym.slice(5, 7) - 1 + n; return (y + Math.floor(m / 12)) + '-' + ('0' + ((m % 12 + 12) % 12 + 1)).slice(-2); }
  /** The months one roster covers, for the month ym: ['2027-02'], the whole quarter ['2027-01', '2027-02', '2027-03'], six months or the year. */
  function rosterMonths(cfg, ym) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(ym || '')) return [];
    var n = rosterLength(dueSettings(cfg).every), first = ymAdd(ym, -((+ym.slice(5, 7) - 1) % n)), out = [];
    for (var i = 0; i < n; i++) out.push(ymAdd(first, i));
    return out;
  }
  /**
   * The roster that month ym is part of: { months, from (its first day), to (its last day), due (the dueDay of the month before it starts),
   * prompt (promptDays before due) }.
   */
  function dueFor(cfg, ym) {
    var s = dueSettings(cfg), months = rosterMonths(cfg, ym); if (!months.length) return null;
    var first = months[0], last = months[months.length - 1], before = ymAdd(first, -1);
    var due = before + '-' + ('0' + s.day).slice(-2);
    return { months: months, from: first + '-01', to: iso(+last.slice(0, 4), +last.slice(5, 7), 0), due: due, prompt: addDays(due, -s.before) };
  }
  /** The next roster that is due on or after today (yyyy-mm-dd): dueFor of the first one whose due date hasn't passed. */
  function nextDue(cfg, today) {
    for (var k = 0, ym = String(today).slice(0, 7); k < 16; k++, ym = ymAdd(ym, 1)) { var d = dueFor(cfg, ym); if (d && d.months[0] === ym && d.due >= today) return d; }
    return null;
  }
  /**
   * Is it time to ask for days away? The roster whose prompt date has come and which hasn't started yet (the soonest, if two overlap),
   * with late: true once its due date has passed; or null.
   */
  function askTime(cfg, today) {
    for (var k = 0, ym = String(today).slice(0, 7); k < 16; k++, ym = ymAdd(ym, 1)) {
      var d = dueFor(cfg, ym); if (!d || d.months[0] !== ym) continue;
      if (d.prompt > today) return null;
      if (d.from > today) return Object.assign(d, { late: today > d.due });
    }
    return null;
  }
  /** The next roster: the first one that begins after the month today is in, whether or not its reminder date has come (a department's leader
   *  may open one of its months early: Store.openEarly). dueFor of it. */
  function nextRoster(cfg, today) {
    for (var k = 1, ym = String(today).slice(0, 7); k <= 12; k++) { var d = dueFor(cfg, ymAdd(ym, k)); if (d && d.months[0] > ym) return d; }
    return null;
  }
  /**
   * The months of a roster that may still be opened as a draft: those with no record at all and no scheduled position in them. A month with no
   * record reads as published (periodState), so one that already holds scheduled positions is out, or was made another way: it is left to the
   * church office. data: { periods, assignments, services }.
   */
  function openable(months, data) {
    var d = data || {}, has = {}, date = {};
    (d.periods || []).forEach(function (p) { has[p.id] = true; });
    (d.services || []).forEach(function (s) { date[s.id] = s.date; });
    (d.assignments || []).forEach(function (a) { has[monthOf(date[a.serviceId]) || a.periodId || ''] = true; });
    return (months || []).filter(function (m) { return !has[m]; });
  }
  /**
   * Is this roster out – every one of its months published? true, false, or null when this phone can't tell. A month with no record that holds
   * scheduled positions is out (openable). data: { periods, assignments, services, held }; held: false when the phone does not hold every
   * scheduled position and month (Store: a leader's come a moment after the rest) – then a month with no record is never judged.
   */
  function rosterOut(months, data) {
    var d = data || {}, state = {}, list = months || []; if (!list.length) return false;
    (d.periods || []).forEach(function (p) { state[p.id] = periodState([p], p.id); });
    if (list.some(function (m) { return state[m] && state[m] !== 'published'; })) return false;
    var none = list.filter(function (m) { return !state[m]; });
    return !none.length ? true : d.held === false ? null : !openable(none, d).length;
  }
  /** Who is asked to find out a team's days away: 'leaders' when the team's own leaders make its roster (and it has one), else 'office'. */
  function asksAway(team) { return team && team.rosteredBy === 'leaders' && (team.leaderIds || []).length ? 'leaders' : 'office'; }
  /** Does this "Are you away soon?" ask (awayAsks) cover that roster for that team ('' = the teams the office rosters)? */
  function askCovers(q, teamId, due) { return !!q && !!due && (q.teamId || '') === (teamId || '') && q.from <= due.from && q.to >= due.to; }
  /**
   * The prompts this person sees now: [{ teamId ('' for the office's), due (askTime), ask (the awayAsks record that covers it, or null) }].
   * viewer: { ids (their person ids – several on a shared sign-in), office (Administrator, Roster coordinator, Pastor with the rosters tick) }.
   * A team's leaders for a team they roster; the office once, for every team it rosters. Nothing when it isn't time, when that roster is out
   * already, or while this phone can't tell (rosterOut; data: { teams, awayAsks } and what rosterOut takes).
   */
  function awayPrompts(data, viewer, cfg, today) {
    var v = viewer || {}, due = askTime(cfg, today), out = []; if (!due || rosterOut(due.months, data) !== false) return out;
    var asks = data.awayAsks || [], teams = data.teams || [], one = function (teamId) {
      var q = asks.filter(function (x) { return askCovers(x, teamId, due); }).sort(function (a, b) { return (a.createdAt || '') < (b.createdAt || '') ? 1 : -1; })[0];
      out.push({ teamId: teamId, due: due, ask: q || null });
    };
    teams.filter(function (t) { return asksAway(t) === 'leaders' && (t.leaderIds || []).some(function (x) { return (v.ids || []).indexOf(x) >= 0; }); })
      .sort(function (a, b) { return a.id < b.id ? -1 : 1; }).forEach(function (t) { one(t.id); });
    if (v.office && teams.some(function (t) { return asksAway(t) === 'office'; })) one('');
    return out;
  }
  /** Who a team's leader asks: everyone in the team's pool (teamPools) who isn't taking a break from everything they do there, except the
   *  leader themselves. day: the last day asked about (a break that ends before it doesn't leave someone out); without it, any break counts.
   *  positions: the department's positions, for someone whose record names no services. */
  function askFromPool(pool, meIds, day, positions) {
    var me = meIds || [], posById = byId(positions);
    return ((pool && pool.skills) || []).filter(function (k) { return !onBreak(k, posById[k.positionId], day); }).map(function (k) { return k.personId; })
      .filter(function (id, i, l) { return id && me.indexOf(id) < 0 && l.indexOf(id) === i; }).sort();
  }
  /** Who the office asks: everyone active on a team the office rosters (asksAway), not taking a break from everything they do in a position
   *  there, except the person asking. day: as askFromPool. */
  function askForOffice(data, meIds, day) {
    var me = meIds || [], posById = byId(data.positions), teams = byId(data.teams), people = byId(data.people), office = {};
    (data.positions || []).forEach(function (p) { if (p.teamId && teams[p.teamId] && asksAway(teams[p.teamId]) === 'office') office[p.id] = 1; });
    return oneEach(data.skills).filter(function (k) { var p = people[k.personId]; return office[k.positionId] && !onBreak(k, posById[k.positionId], day) && p && p.active !== false; })
      .map(function (k) { return k.personId; }).filter(function (id, i, l) { return me.indexOf(id) < 0 && l.indexOf(id) === i; }).sort();
  }
  /** How an ask is going: { asked, answered, free, away, waiting: [ids not answered yet] } – counts and ids only, never dates. */
  function askCount(q) {
    var ppl = (q && q.people) || [], free = (q && q.free) || [], away = (q && q.away) || [];
    var waiting = ppl.filter(function (id) { return free.indexOf(id) < 0 && away.indexOf(id) < 0; });
    return { asked: ppl.length, answered: ppl.length - waiting.length, free: ppl.filter(function (id) { return free.indexOf(id) >= 0 && away.indexOf(id) < 0; }).length,
      away: ppl.filter(function (id) { return away.indexOf(id) >= 0; }).length, waiting: waiting };
  }


  /**
   * Who is serving at each service, for the volunteers there (Me → Serving, "Who's serving with you"): names and positions only.
   * Returns { serviceId: { people: [personIds], list: [{ id, n (short name), p (positionId), t (learning) }] } }, leaving out anyone who said no
   * and every draft turn (volunteers read these records, and they never see drafts).
   * shortName(person) → e.g. "Thandi M." (the app decides how names are shown).
   */
  function crews(data, serviceIds, shortName) {
    var people = byId(data.people), out = {};
    (data.assignments || []).forEach(function (a) {
      if (a.status === 'declined' || a.state === 'draft' || serviceIds.indexOf(a.serviceId) < 0) return;
      var p = people[a.personId]; if (!p) return;
      var c = out[a.serviceId] = out[a.serviceId] || { people: [], list: [] };
      if (c.people.indexOf(a.personId) < 0) c.people.push(a.personId);
      var item = { id: a.personId, n: shortName ? shortName(p) : fullName(p), p: a.positionId };
      if (a.trainee) item.t = true;
      if (a.lineupId) item.l = a.lineupId;   // part of a team's turn: "Who's serving with you" can group the team
      c.list.push(item);
    });
    Object.keys(out).forEach(function (k) { out[k].people.sort(); out[k].list.sort(function (x, y) { return x.p < y.p ? -1 : x.p > y.p ? 1 : x.n < y.n ? -1 : x.n > y.n ? 1 : 0; }); });
    return out;
  }

  /* ---------- the roster on small pages (docs/ARCHITECTURE.md "The roster on small pages") ----------
   * rosterPages/{yyyy-mm} = { v: 1, t: { id of the scheduled position: line }, _at }: a copy of the published roster for phones to read instead of every
   * scheduled position. A line is 'service|position|person|t|team': record numbers only ('t': learning; empty parts at the end are left off). Never a
   * name, an answer, a reason or that somebody said no: such a place has no line. assignments/{id} stays the real record. These are the only ways a line
   * is made and read. */
  /** The line of one scheduled position, or '' when it may not be on a page: only one that says it is published (one with no state doesn't), with a
   *  person, who hasn't said no. */
  function pageLine(a) {
    if (!a || a.state !== 'published' || !a.personId || a.status === 'declined' || !a.serviceId || !a.positionId) return '';
    var l = [a.serviceId, a.positionId, a.personId, a.trainee === true ? 't' : '', a.lineupId || ''];
    return l.some(function (x) { return typeof x !== 'string' || x.indexOf('|') >= 0; }) ? '' : l.join('|').replace(/\|+$/, '');
  }
  /** A scheduled position as a page tells of it: marked brief, and with no status, because the page doesn't know the answer. positions: the church's
   *  (a list, or by id), for its department. null: not a line. */
  function pageTurn(id, line, ym, positions) {
    var p = typeof line === 'string' ? line.split('|') : []; if (!id || !p[0] || !p[1] || !p[2]) return null;
    var pos = (Array.isArray(positions) ? byId(positions) : positions || {})[p[1]] || {};
    var a = { id: id, serviceId: p[0], positionId: p[1], personId: p[2], teamId: pos.teamId || '', periodId: ym, state: 'published', brief: true };
    if (p[3] === 't') a.trainee = true; if (p[4]) a.lineupId = p[4];
    return a;
  }
  /** What the pages should say: { 'yyyy-mm': { id: line } }. The month is that of the service's own date; without its service there is no line. */
  function pagesWant(assignments, services) {
    var svc = byId(services), out = {};
    (assignments || []).forEach(function (a) {
      var l = pageLine(a), s = l && svc[a.serviceId], ym = s ? monthOf(s.date) : ''; if (!/^\d{4}-\d{2}$/.test(ym)) return;
      (out[ym] = out[ym] || {})[a.id] = l;
    });
    return out;
  }
  /** Line by line, what is different: want as pagesWant gives it, have the pages as they are ({ 'yyyy-mm': { t } }). [{ ym, id, line: what it should be
   *  ('' = comes off), was: what it is ('' = not there) }], in order of month and id. */
  function pagesDiff(want, have) {
    var out = [], w = want || {}, h = have || {}, months = {};
    Object.keys(w).concat(Object.keys(h)).forEach(function (ym) { if (/^\d{4}-\d{2}$/.test(ym)) months[ym] = 1; });
    Object.keys(months).sort().forEach(function (ym) {
      var a = w[ym] || {}, b = (h[ym] || {}).t || {}, ids = {};
      Object.keys(a).concat(Object.keys(b)).forEach(function (id) { ids[id] = 1; });
      Object.keys(ids).sort().forEach(function (id) { var x = a[id] || '', y = b[id] || ''; if (x !== y) out.push({ ym: ym, id: id, line: x, was: y }); });
    });
    return out;
  }

  /* ---------- drafts and team leaders (docs/ROSTERING-PLAN.md; firestore.rules says the same) ----------
   * The screens ask these functions – they never work out for themselves who sees a draft or who may change a month. */
  /** The month (yyyy-mm) a date is in: the id of its rosterPeriods record. */
  function monthOf(date) { return String(date || '').slice(0, 7); }
  /** A month's state: 'draft', 'ready' or 'published'. A month with no record is published (every roster from before drafts). */
  function periodState(periods, ym) {
    var p = (periods || []).filter(function (x) { return x.id === ym; })[0];
    return p && (p.state === 'draft' || p.state === 'ready') ? p.state : 'published';
  }
  /** Is this turn still a draft? A turn with no state is published. */
  function isDraft(a) { return !!a && a.state === 'draft'; }
  /**
   * What "Prepare existing rosters" fills in on one turn, and nothing else: state 'published' when it has none (a turn from before
   * drafts); and, for a turn on a service from today on, its month (periodId, from the service's date) and its team (teamId, the role's
   * team) when it lacks them – the reminder robot asks for published turns by month, so a turn without one is never found. {} when
   * nothing is missing (so running it again changes nothing). svc, pos: the turn's service and role, when known; today: 'yyyy-mm-dd'.
   */
  function prepareFields(a, svc, pos, today) {
    var t = a || {}, f = {};
    if (!t.state) f.state = 'published';
    if (svc && svc.date && svc.date >= (today || '')) {
      if (!t.periodId) f.periodId = monthOf(svc.date);
      if (!t.teamId && pos && pos.teamId) f.teamId = pos.teamId;
    }
    return f;
  }
  /**
   * What "Prepare existing rosters" costs, from the turns the Administrator's device already holds: { todo: turns it changes (each is
   * written once), writes, reads (every turn, twice – see backfillTurns in js/store.js), fits: inside the free plan's day }.
   * more: { services, positions, today } – with them, turns on services from today on that lack their month or team count too.
   */
  var FREE_DAY = { reads: 50000, writes: 20000 };
  function prepareSize(assignments, more) {
    var m = more || {}, sv = {}, po = {}; (m.services || []).forEach(function (s) { sv[s.id] = s; }); (m.positions || []).forEach(function (p) { po[p.id] = p; });
    var all = assignments || [], reads = all.length * 2;
    var todo = all.filter(function (a) { return Object.keys(prepareFields(a, sv[a.serviceId], po[a.positionId], m.today || '')).length > 0; }).length;
    return { todo: todo, writes: todo, reads: reads, fits: todo <= FREE_DAY.writes && reads <= FREE_DAY.reads };
  }
  /**
   * May this person see this turn? viewer: { staff (Administrator, Pastor, Roster coordinator, Children's ministry), leader (leads any
   * team), ids: [their person id, and the others on a shared sign-in], names (may see who serves where: Settings, crewView) }.
   * Staff and team leaders see drafts; everyone else only published turns – their own too. The turn's own state decides, as in
   * firestore.rules: a turn published earlier stays visible when its month (period) is opened again as a draft.
   */
  function isVisibleTo(assignment, period, viewer) {
    var v = viewer || {};
    if (!assignment) return false;
    if (v.staff || v.leader) return true;
    return !isDraft(assignment) && ((v.ids || []).indexOf(assignment.personId) >= 0 || !!v.names);
  }
  /**
   * May a team's leaders change its roster in this month? Only a team set to "Team leaders" (rosteredBy 'leaders'); while the month
   * is a draft or ready; once published only if the church allows it (config.allowLeaderPostPublishEdits). period: the rosterPeriods
   * record. A month without one is closed to leaders: the roster team hasn't opened it (decided 8 Dec 2026). turn: one turn already
   * on the roster – in an open month only a draft nobody has answered, in a published month only a published one (firestore.rules
   * leaderTurn gives the same answers). Who the leaders are is js/access.js (leadsTeam).
   */
  function canLeaderEdit(team, config, period, turn) {
    if (!team || team.rosteredBy !== 'leaders' || !period) return false;
    var open = period.state === 'draft' || period.state === 'ready';
    if (turn && (!turn.teamId || !turn.periodId || turn.state !== (open ? 'draft' : 'published') || (open && turn.status !== 'pending'))) return false;
    return open || (period.state === 'published' && (config || {}).allowLeaderPostPublishEdits === true);
  }
  /** The people who hear that someone can't make a turn: the roster team and the leaders of that turn's team, each once. */
  function hearsDecline(assignment, teams, rosterTeam) {
    var t = assignment && assignment.teamId ? byId(teams)[assignment.teamId] : null;
    return (rosterTeam || []).concat((t && t.leaderIds) || []).filter(function (x, i, l) { return x && l.indexOf(x) === i; });
  }
  /**
   * What a leader needs to make their own team's roster (teamPools/{teamId}, kept by the roster team's app), and no more:
   *   people [{ id, n: short name }], ids [the same people's ids], skills [{ personId, positionId, frequency, times, trainee, at, pause }] for this team's roles
   *   (at and pause only when there are any: a break is only ever its last day, never a reason),
   *   away [{ personId, from, to }] from today on, as dates only: the days people blocked out themselves and (data.leave) approved
   *   staff leave, put together so the two can't be told apart – never a reason or the kind of leave – (a day away for one service, or one
   *   that repeats, keeps those boxes: awayMore) and groups [{ id, kind, strength, how, name, memberIds }], only when two or more of the team are in one: together groups
   *   only, never a Keep apart group (the church office only).
   * Each person may carry three marks (roster-conflicts-design.md 3), only when true: s employed staff (data.staffIds – "staff: yes", nothing
   * about leave), d happy to cover (serveDouble), m several services a day (serveMany). A person with none is { id, n } as before, so a list
   * nobody's marks touch is never rewritten (poolSig).
   */
  function teamPool(data, teamId, today, shortName) {
    var mine = {}, on = {}, people = byId(data.people);
    (data.positions || []).forEach(function (p) { if (p.teamId === teamId) mine[p.id] = 1; });
    var skills = oneEach(data.skills).filter(function (k) { var p = people[k.personId]; return mine[k.positionId] && p && p.active !== false; }).map(function (k) {
      on[k.personId] = 1;
      var o = { personId: k.personId, positionId: k.positionId, frequency: k.frequency || '', times: (k.times || []).slice() };
      if (k.trainee === true) o.trainee = true;
      ['at', 'pause'].forEach(function (box) {   // always in the same order, so the same choice is the same list (poolSig)
        var keys = Object.keys(k[box] || {}).sort(); if (!keys.length) return;
        o[box] = {}; keys.forEach(function (x) { o[box][x] = k[box][x]; });
      });
      return o;
    }).sort(function (a, b) { var x = a.positionId + '|' + a.personId, y = b.positionId + '|' + b.personId; return x < y ? -1 : x > y ? 1 : 0; });
    return {
      people: Object.keys(on).sort().map(function (id) {
        var o = { id: id, n: shortName ? shortName(people[id]) : fullName(people[id]) }, f = flexOf(data, id);
        if (f.staff) o.s = true;
        if (f.cover) o.d = true;
        if (f.many) o.m = true;
        return o;
      }),
      ids: Object.keys(on).sort(),   // the same people as a plain list: firestore.rules lets a leader ask only these about days away (awayAsks)
      skills: skills,
      away: (data.blockouts || []).concat(data.leave || []).filter(function (b) { return on[b.personId] && awayNext(b, today); }).map(function (b) { return Object.assign({ personId: b.personId, from: b.from, to: b.to || b.from }, awayMore(b)); })
        .map(function (a) { return { a: a, k: a.personId + a.from + a.to + JSON.stringify(awayMore(a)) }; })
        .sort(function (x, y) { return x.k < y.k ? -1 : x.k > y.k ? 1 : 0; })
        .filter(function (x, i, l) { return !i || l[i - 1].k !== x.k; }).map(function (x) { return x.a; }),
      groups: (data.groups || []).filter(function (g) { return g.kind === 'together'; }).map(function (g) {   // never a Keep apart group: the church office only (its check before publishing finds a clash); a leader reads their department's teams directly
        var o = { id: g.id, kind: g.kind, strength: g.strength || 'prefer', name: g.name || '', memberIds: (g.memberIds || []).filter(function (m) { return on[m]; }) };
        if (g.how) o.how = g.how;
        return o;
      }).filter(function (g) { return g.memberIds.length > 1; }).sort(function (a, b) { return a.id < b.id ? -1 : 1; })
    };
  }
  /** A pool as autoFill, check, overcommitted and coverFor expect their data; rest: { positions, services, assignments, specialSlots, noCommunion,
   *  groups (only its teams are kept: a leader reads their department's teams directly), cancelled }. */
  function fromPool(pool, rest) {
    var p = pool || {};
    return Object.assign({}, rest, {
      people: (p.people || []).map(function (x) {   // the marks back as the engine reads them (s → staffIds, d → serveDouble, m → serveMany)
        var o = { id: x.id, firstName: x.n, lastName: '', active: true };
        if (x.d === true) o.serveDouble = true;
        if (x.m === true) o.serveMany = true;
        return o;
      }),
      staffIds: (p.people || []).filter(function (x) { return x.s === true; }).map(function (x) { return x.id; }),
      skills: p.skills || [], groups: (p.groups || []).concat(((rest || {}).groups || []).filter(function (g) { return g.kind === 'lineup'; })),
      away: (p.away || []).map(function (a) { return Object.assign({ personId: a.personId, from: a.from, to: a.to, reason: 'Away' }, awayMore(a)); })
    });
  }

  /** The database hands a record back with the boxes inside it in an order of its own. So what is stored and what it should be are compared with
   *  every box put in the order of its name: by order alone a record would look changed every time, and be saved again and again. Lists keep
   *  their order, which means something. */
  function still(x) {
    if (Array.isArray(x)) return '[' + x.map(still).join(',') + ']';
    if (x && typeof x === 'object') return '{' + Object.keys(x).sort().filter(function (k) { return x[k] !== undefined; }).map(function (k) { return JSON.stringify(k) + ':' + still(x[k]); }).join(',') + '}';
    return JSON.stringify(x === undefined ? null : x);
  }
  /** What a department's list says, to compare it with what it should say: rewritten only when this changes (the marks included). */
  function poolSig(x) { var p = x || {}; return still([p.people || [], p.ids || [], p.skills || [], p.away || [], p.groups || []]); }
  /** The same for "who's serving with you" at one service (crews). */
  function crewSig(x) { var c = x || {}; return still([c.people || [], c.list || []]); }

  /* ---------- who could fill a place, and the check before a month is published (screens: js/mod-rosters.js) ---------- */
  var LEVELS = { green: 0, amber: 1, red: 2 };
  /**
   * The draft turns that other teams hold for one person on one day, at any service: [{ teamId, turnId, serviceId }]. A draft carries no answer
   * yet, so this is only ever "is on a draft for…", never "is serving". Turns of the team the place is for are left out (they are its own
   * leader's doing), and so are turns someone said no to. Hiding a draft on a screen never changes this: it reads every turn it is given.
   * data: positions, services, assignments; teamId: the team the person is about to be rostered for; opts.exceptService: leave that service out.
   */
  function draftsThatDay(data, personId, date, teamId, opts) {
    var posById = byId(data.positions), svcById = byId(data.services), skip = (opts || {}).exceptService;
    return (data.assignments || []).filter(function (a) {
      var sv = svcById[a.serviceId];
      return a.personId === personId && isDraft(a) && a.status !== 'declined' && !!sv && sv.date === date && a.serviceId !== skip &&
        (a.teamId || (posById[a.positionId] || {}).teamId || '') !== (teamId || '');
    }).map(function (a) { return { teamId: a.teamId || (posById[a.positionId] || {}).teamId || '', turnId: a.id, serviceId: a.serviceId }; });
  }
  /**
   * The people who could fill one place at one service, each with a colour – the same rules as autoFill, check and overcommitted, so the
   * list never says something the roster would later complain about:
   *   green  free;
   *   amber  possible, with a catch: already on another team's turn at that service, or on another team's draft at any service that
   *          same day (elsewhere says which team, which turn and which service, and whether it is a draft, so the screen can say who is
   *          rostering them – the office's Add someone window reads the same list), or it would put them over what they asked for (overcommitted);
   *   red    can't: not available, away (leaders only ever see "Away"), said no, kept apart from someone serving, taking a break…
   * A red line with ask ('conflict' or 'day') stays on offer behind an Okay (rosters.okay). Someone whose record doesn't include this
   * service is not in the list at all (the owner, 2 Jan 2027): they haven't volunteered for it, so nobody may pick them for it.
   * data: what the engine takes (people, positions, skills, services, assignments of every team – drafts too –, groups, away, specialSlots)
   * and optionally teams. opts.emergency: also offers people who only help in emergencies.
   * Returns [{ personId, level, why, elsewhere: [{ teamId, turnId, serviceId, draft }], trainee }], green first, then amber, then red, each by name.
   * A trainee is listed like anyone else (trainee: true): the screen adds them as an extra, who never fills the place.
   */
  function candidates(data, svc, positionId, opts) {
    opts = opts || {};
    var people = byId(data.people), posById = byId(data.positions), svcById = byId(data.services), all = data.assignments || [], out = [];
    var teamOf = function (a) { return a.teamId || (posById[a.positionId] || {}).teamId || ''; }, myTeam = (posById[positionId] || {}).teamId || '';
    var live = function (a) { return a.status !== 'declined'; };
    var here = all.filter(function (a) { return a.serviceId === svc.id; });
    var before = overcommitted(data);
    var lineupIdsFor = function (pid) {   // the teams they have a seat in for this position ("In Band A")
      return (data.groups || []).filter(function (g) { return g.kind === 'lineup' && (g.seats || []).some(function (s) { return s.id === pid && s.p === positionId; }); }).map(function (g) { return g.id; });
    };
    oneEach(data.skills).filter(function (k) { return k.positionId === positionId; }).forEach(function (k) {
      var p = people[k.personId]; if (!p || p.active === false || !servesAt(k, slotOf(svc))) return;
      var pid = k.personId, c = { personId: pid, level: 'green', why: '', elsewhere: [], trainee: k.trainee === true, lineups: lineupIdsFor(pid) };
      var red = function (why) { c.level = 'red'; c.why = why; };
      var freq = freqAt(k, slotOf(svc), svc.date), away = awayReason(data, pid, svc.date, slotOf(svc));
      if (freq === 'break') red(T('taking a break'));
      else if (freq === 'emergency' && !opts.emergency) red(T('only available in emergencies'));
      else if (away) red(away);
      else if (here.some(function (a) { return a.personId === pid && a.status === 'declined'; })) red(T('said no to this service'));
      else if (groupsOf(data, pid, 'apart').some(function (g) { return g.memberIds.some(function (o) { return o !== pid && here.some(function (a) { return a.personId === o && live(a); }); }); })) red(T('kept apart from someone already serving'));
      else {
        var mine = here.filter(function (a) { return a.personId === pid && live(a); }), fx = flexOf(data, pid);
        var clash = mine.filter(function (a) { return conflict(posById, a.positionId, positionId); })[0];
        // a second service that day without their yes: only once the church has switched the new rules on (until then it is the amber
        // warning it always was, with overcommitted()'s reason – so nobody is blocked before the Okay exists on the screens)
        var dayElse = data.rosterDouble === true && !fx.staff && !fx.many && all.some(function (a) { var s = svcById[a.serviceId]; return a.personId === pid && live(a) && a.serviceId !== svc.id && !!s && s.date === svc.date; });
        // roster-conflicts-design.md 4.1 and 7.4: a conflict, or a second service they haven't said yes to, is red but stays on offer –
        // ask: the screen asks for an Okay first (an Administrator or a roster maker may then put them on, also themselves)
        if (mine.some(function (a) { return a.positionId === positionId; })) red(T('already in this position at this service'));
        else if (clash) { red(conflictText(posById, positionId, clash.positionId)); c.ask = 'conflict'; }
        else if (dayElse) { red(T('already scheduled at another service that day')); c.ask = 'day'; }
        else {
          // already on another position at this service (doubling up: possible), or on another team's draft at another service the same
          // day: possible, but say who
          c.elsewhere = mine.map(function (a) { return { teamId: teamOf(a), turnId: a.id, serviceId: a.serviceId, draft: isDraft(a) }; })
            .concat(draftsThatDay(data, pid, svc.date, myTeam, { exceptService: svc.id }).map(function (e) { return Object.assign(e, { draft: true }); }));
          if (c.elsewhere.length) c.level = 'amber';
          // a real (published) place there: say which; a draft is only ever "is on a draft for…" (the screen says it from elsewhere)
          if (mine.some(function (a) { return !isDraft(a); })) c.why = T('Also on {position} at this service', { position: mine.map(function (a) { return (posById[a.positionId] || {}).name || ''; }).filter(function (x, i, l) { return x && l.indexOf(x) === i; }).join(', ') });
          if (!mine.length) {
            var after = overcommitted(Object.assign({}, data, { assignments: all.concat([{ id: '~', serviceId: svc.id, positionId: positionId, personId: pid, status: 'pending' }]) }))[pid] || [];
            var worse = after.filter(function (why) { return (before[pid] || []).indexOf(why) < 0; })[0];
            if (worse) { c.level = 'amber'; c.why = worse; }
          }
        }
      }
      out.push(c);
    });
    var nm = function (c) { return fullName(people[c.personId]); };
    return out.sort(function (a, b) { return (LEVELS[a.level] - LEVELS[b.level]) || (nm(a) < nm(b) ? -1 : nm(a) > nm(b) ? 1 : 0); });
  }
  /** Each team that its leaders roster, and whether it has marked its part of the month ready: [{ teamId, state: 'draft' | 'ready' }]. */
  function teamStates(period, teams) {
    return (teams || []).filter(function (t) { return t.rosteredBy === 'leaders' && (t.leaderIds || []).length; })
      .map(function (t) { return { teamId: t.id, state: ((period || {}).teams || {})[t.id] === 'ready' ? 'ready' : 'draft' }; });
  }
  /**
   * The check before a month is published, across every team (drafts count – they are about to become real):
   *   waiting  teams their leaders roster that haven't marked their part ready;
   *   twice    a person holding two positions at one service that conflict (conflict(), over data.allPositions || data.positions), in any
   *            departments, the same one too: one line for each person and service [{ personId, serviceId, teamIds, positions: [a, b] }].
   *            Doubling up without a conflict is allowed (roster-conflicts-design.md) and isn't listed;
   *   empty    places still empty [{ serviceId, positionId, missing }] (a trainee never fills one).
   * ok = nothing to look at. data as for autoFill, plus teams; periods: the rosterPeriods records.
   */
  function greenLight(data, periods, ym) {
    var period = (periods || []).filter(function (x) { return x.id === ym; })[0] || null, posById = byId(data.positions), all = data.assignments || [];
    var everyPos = byId(data.allPositions || data.positions);
    var svcs = (data.services || []).filter(function (s) { return monthOf(s.date) === ym && !isCancelled(s); }).sort(byWhen);
    var waiting = teamStates(period, data.teams).filter(function (x) { return x.state !== 'ready'; }).map(function (x) { return x.teamId; });
    var twice = [], empty = [];
    svcs.forEach(function (s) {
      var live = all.filter(function (a) { return a.serviceId === s.id && a.status !== 'declined'; }), by = {};
      live.forEach(function (a) { var held = (by[a.personId] = by[a.personId] || {}); if (!held[a.positionId]) held[a.positionId] = a.teamId || (everyPos[a.positionId] || {}).teamId || ''; });
      Object.keys(by).forEach(function (pid) {
        var ids = Object.keys(by[pid]).sort(), pair = null;
        ids.forEach(function (a, i) { ids.slice(i + 1).forEach(function (b) { if (!pair && conflict(everyPos, a, b)) pair = [a, b]; }); });
        if (!pair) return;
        var teamIds = pair.map(function (id) { return by[pid][id]; }).filter(function (t, i, l) { return l.indexOf(t) === i; });
        twice.push({ personId: pid, serviceId: s.id, teamIds: teamIds, positions: pair });
      });
      (data.positions || []).forEach(function (pos) {
        if (!runsAt(pos, s, data.specialSlots, data.noCommunion)) return;
        var n = live.filter(function (a) { return a.positionId === pos.id && !a.trainee; }).length, need = neededFor(pos, s);
        if (n < need) empty.push({ serviceId: s.id, positionId: pos.id, missing: need - n });
      });
    });
    return { month: ym, state: periodState(periods, ym), waiting: waiting, twice: twice, empty: empty, ok: !waiting.length && !twice.length && !empty.length };
  }

  return { pageLine: pageLine, pageTurn: pageTurn, pagesWant: pagesWant, pagesDiff: pagesDiff, SWAP_DAYS: SWAP_DAYS, swapUntil: swapUntil, swapTo: swapTo, swapDates: swapDates, swapHalf: swapHalf, swapStands: swapStands, swapFree: swapFree, draftsBetween: draftsBetween, prepareSize: prepareSize, prepareFields: prepareFields, FREE_DAY: FREE_DAY, oneEach: oneEach, candidates: candidates, draftsThatDay: draftsThatDay, teamStates: teamStates, greenLight: greenLight,
    monthOf: monthOf, periodState: periodState, isDraft: isDraft, isVisibleTo: isVisibleTo, canLeaderEdit: canLeaderEdit, hearsDecline: hearsDecline, teamPool: teamPool, fromPool: fromPool, poolSig: poolSig, crewSig: crewSig, conflict: conflict, flexOf: flexOf, staffIds: staffIds, employed: employed,
    isCancelled: isCancelled, setPlace: setPlace, untold: untold, toldPlace: toldPlace, toldOfPlace: toldOfPlace, setCancelled: setCancelled, cancelTargets: cancelTargets, offText: offText, fitNote: fitNote, crews: crews, overcommitted: overcommitted, overcommittedWhen: overcommittedWhen, coverFor: coverFor, DECLINE_MODES: DECLINE_MODES, CHAIN_TRIES: CHAIN_TRIES, onDecline: onDecline, serviceMs: serviceMs, chainUntil: chainUntil, chainBefore: chainBefore, chainStart: chainStart, askedName: askedName, chainTries: chainTries, chainDue: chainDue, chainNext: chainNext, runsAt: runsAt, neededFor: neededFor, autoFill: autoFill, check: check, awayReason: awayReason, awayRepeats: awayRepeats, awayTimes: awayTimes, awayTouches: awayTouches, awayOn: awayOn, awayNext: awayNext, awayCovers: awayCovers, awayWhole: awayWhole, awayMore: awayMore, awayTidy: awayTidy, awayText: awayText, slotOf: slotOf, groupsOf: groupsOf, fullName: fullName, byPerson: byPerson, FREQ_DAYS: FREQ_DAYS,
    DUE: DUE, dueSettings: dueSettings, churchDay: churchDay, rosterMonths: rosterMonths, ymAdd: ymAdd, dueFor: dueFor, nextDue: nextDue, askTime: askTime, nextRoster: nextRoster, openable: openable, rosterOut: rosterOut, ROSTER_MONTHS: ROSTER_MONTHS, rosterLength: rosterLength, asksAway: asksAway, askCovers: askCovers,
    awayPrompts: awayPrompts, askFromPool: askFromPool, askForOffice: askForOffice, askCount: askCount,
    freqAt: freqAt, servesAt: servesAt, commitOf: commitOf, freqsOf: freqsOf, onBreak: onBreak, notRegular: notRegular, stale: stale, staleParts: staleParts, LINEUP_EVERY: LINEUP_EVERY, IF_AWAY: IF_AWAY, lineupWeek: lineupWeek, lineupDays: lineupDays, lineupsOf: lineupsOf, lineupLast: lineupLast,
    lineupDue: lineupDue, lineupSeats: lineupSeats, placeLineup: placeLineup, lineupWithout: lineupWithout, lineupIssues: lineupIssues,
    terms: terms, RANGES: RANGES, rangeEnd: rangeEnd, addDays: addDays, printChoices: printChoices, printSheets: printSheets, pages: pages, perPage: perPage };
})();
if (typeof module !== 'undefined') module.exports = RosterCore;
