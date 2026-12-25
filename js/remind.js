/*
 * Church & Trellis – automatic roster reminders: what is due when, and by which way (catch-up plan step 5; the owner's answers of 9 Dec 2026).
 * Pure: nothing here reads or writes the database. Used by the app (each person's own Messages; the leader's "still to answer"),
 * by js/store.js (the robot's copy of an address, the dates away kept with the choices) and by the reminder robot (step 6,
 * robot/roster-reminders.js). firestore.rules says the same in its "Roster reminders" section; docs/POPIA.md "Roster reminders".
 *
 * The church's settings (rosterConfig/main, read by everyone already; js/store.js setReminders, setSmsLimit). Every reminder counts back
 * from the service's own day (decided 10 Dec 2026), so Good Friday, Christmas Day and a midweek service work like a Sunday:
 *   remindOn   – reminders go at all (false until the roster team switches them on in Settings → Reminders)
 *   nudgeOn, nudgeBefore, nudgeAt – "you haven't answered": 7 days before at 10:00, only to someone who hasn't answered and was asked
 *                before then (asked 3 days before the service: no nudge)
 *   firstOn, firstBefore, firstAt – the first reminder: 4 days before (a Wednesday for a Sunday) at 10:00, to everyone serving
 *   lastOn, lastBefore, lastAt    – the final reminder: 2 days before (a Friday for a Sunday) at 10:00, only to people who haven't said
 *                yes; then their leader is told
 *   dayBeforeOn, dayBeforeAt      – the day before at 16:00, to everyone serving, in Messages only (never email or SMS): what and when
 *   quietFrom, quietTo – nothing is sent between these (20:00 to 07:00); what falls inside waits for quietTo
 *   smsOn, smsLimit – SMS at all, and at most this many a month (100); Administrators only
 * Each of the four can be switched off on its own (…On false). The older keys firstDay, lastDay and nudgeDays (weekdays, days after
 * being asked) are ignored. Times 'HH:MM'. Every date and time is on the church's own clock (offsetMin: minutes ahead of UTC;
 * South Africa +120, the default – as RosterCore.serviceMs).
 *
 * Which reminder a scheduled position (a "turn" in the code) gets (kinds, in order): 'nudge', 'first', 'last', 'day'.
 *   - Only a published turn that its person hasn't declined, on a service that isn't cancelled and hasn't started.
 *   - Each service is worked out on its own, so a quarter's nudges come one week before each Sunday, never all on the day it was published.
 *   - A kind comes only after the one before it that is kept (a church that sets the final reminder before the first gets no final one).
 *   - Nobody is reminded of a turn on a day they are away. A reminder that falls while they are away waits until the first morning
 *     they are back (the day after, at firstAt), if that is still before the service. Quiet hours move a reminder to quietTo.
 *   - If several are due at once (the app wasn't opened, the robot missed a run), only the latest goes; one already sent, or a later
 *     one sent, means the earlier ones are past.
 *
 * Ways: Messages always (each person's own app writes it into their own inbox – one message per person, per kind, per service day, so
 * someone serving at 8:00 and 10:00 gets one listing both; fixed ids, so never twice); email when they have an address and haven't
 * switched email off; SMS only for someone with no email address who agreed to SMS, while the church has SMS on and is under its
 * monthly limit. The day-before message is in Messages only. The robot sends email and SMS (nudge, first, last), notes them on the turn
 * (turnReminders/{turnId}: lists mail, sms and fail of 'kind:personId') before sending, and never writes a reminder in Messages. One
 * write claims SMS for one person only (one SMS may cover several of their turns): each note is checked against the month's count on its own.
 *
 * Phone notifications (step push-data-opus, js/push.js; the robot sends them from step 5): someone with a device and the serving switch on gets a
 * nudge at the reminder's time, noted in the turn's mail list under a kind of its own (pnudge, pfirst, plast, pday, pask: 'pfirst:p51'), and
 * the email or SMS only when they still haven't answered some hours later (settings.push.wait, 3). Someone who has said yes gets nothing more. The
 * day before is a nudge only. A nudge that couldn't be delivered is noted in fail ('pfirst:p51:push'): then the email goes as if there were no
 * device. Without a device everything is exactly as above.
 *
 * Switching reminders off: someone with a coming scheduled position who switches email off, or withdraws their SMS agreement, on their own
 * Me page – the roster team gets one note in Messages (offNote: who, and which way; never a reason), once a day for each way, so they can phone.
 */
var Remind = (function () {
  'use strict';
  var DAY = 864e5, MIN = 6e4;
  var DEFAULTS = { remindOn: false, nudgeOn: true, nudgeBefore: 7, nudgeAt: '10:00', firstOn: true, firstBefore: 4, firstAt: '10:00', lastOn: true, lastBefore: 2, lastAt: '10:00',
    dayBeforeOn: true, dayBeforeAt: '16:00', quietFrom: '20:00', quietTo: '07:00', smsOn: false, smsLimit: 100 };
  var KINDS = ['nudge', 'first', 'last', 'day'], MAIL_KINDS = ['nudge', 'first', 'last'];
  /** Each kind's settings: its switch, how many days before the service (day: always 1), and its time. */
  var KEYS = { nudge: ['nudgeOn', 'nudgeBefore', 'nudgeAt'], first: ['firstOn', 'firstBefore', 'firstAt'], last: ['lastOn', 'lastBefore', 'lastAt'], day: ['dayBeforeOn', '', 'dayBeforeAt'] };
  /** A nudge's entry in the mail list: its own kind, so it never clashes with the email's entry for the same reminder. */
  var PUSH_KINDS = { nudge: 'pnudge', first: 'pfirst', last: 'plast', day: 'pday', ask: 'pask' }, PUSH_WAIT = 3;
  /** The most days before a service each may be: the robot may open someone's address only within 8 days of a turn they said yes to. */
  var BEFORE_MAX = { nudgeBefore: 28, firstBefore: 7, lastBefore: 7 };
  var SMS_MAX = 5000, NUDGE_MAX = 28, AWAY_MAX = 40, NOTE_MAX = 30;
  var TIME = /^([01][0-9]|2[0-3]):[0-5][0-9]$/, DATE = /^\d{4}-\d{2}-\d{2}$/;
  var SWITCHES = ['remindOn', 'nudgeOn', 'firstOn', 'lastOn', 'dayBeforeOn', 'smsOn'], TIMES = ['nudgeAt', 'firstAt', 'lastAt', 'dayBeforeAt', 'quietFrom', 'quietTo'];

  function int(x, lo, hi, d) { return typeof x === 'number' && x % 1 === 0 && x >= lo && x <= hi ? x : d; }
  /** The church's settings with the defaults filled in (firestore.rules okRosterMain accepts only these shapes). */
  function settings(cfg) {
    var c = cfg || {}, out = {};
    out.remindOn = c.remindOn === true; out.smsOn = c.smsOn === true;
    ['nudgeOn', 'firstOn', 'lastOn', 'dayBeforeOn'].forEach(function (k) { out[k] = c[k] !== false; });
    Object.keys(BEFORE_MAX).forEach(function (k) { out[k] = int(c[k], 1, BEFORE_MAX[k], DEFAULTS[k]); });
    TIMES.forEach(function (k) { out[k] = typeof c[k] === 'string' && TIME.test(c[k]) ? c[k] : DEFAULTS[k]; });
    out.smsLimit = int(c.smsLimit, 0, SMS_MAX, DEFAULTS.smsLimit);
    return out;
  }
  /** Is this a change the rules accept? { ok, why } – for the settings screen (step 7) before it saves. */
  function checkSettings(o) {
    var c = o || {}, bad = function (why) { return { ok: false, why: why }; };
    if (SWITCHES.some(function (k) { return c[k] !== undefined && typeof c[k] !== 'boolean'; })) return bad('switch');
    if (Object.keys(BEFORE_MAX).some(function (k) { return c[k] !== undefined && int(c[k], 1, BEFORE_MAX[k], null) === null; })) return bad('days');
    if (TIMES.some(function (k) { return c[k] !== undefined && !(typeof c[k] === 'string' && TIME.test(c[k])); })) return bad('time');
    if (c.smsLimit !== undefined && int(c.smsLimit, 0, SMS_MAX, null) === null) return bad('smsLimit');
    return { ok: true, why: '' };
  }

/* ---------- the church's clock ---------- */
  function off(o) { return o === undefined ? 120 : o; }
  function minutes(hhmm) { var m = TIME.exec(hhmm || ''); return m ? +hhmm.slice(0, 2) * 60 + +hhmm.slice(3, 5) : 0; }
  /** A day and a time on the church's clock, as milliseconds. */
  function at(date, hhmm, o) { var d = date.split('-').map(Number); return Date.UTC(d[0], d[1] - 1, d[2]) + minutes(hhmm) * MIN - off(o) * MIN; }
  /** { date: 'yyyy-mm-dd', min: minutes after midnight } on the church's clock. */
  function local(ms, o) { var x = new Date(ms + off(o) * MIN), iso = x.toISOString(); return { date: iso.slice(0, 10), min: x.getUTCHours() * 60 + x.getUTCMinutes() }; }
  function addDays(date, n) { var d = date.split('-').map(Number); return new Date(Date.UTC(d[0], d[1] - 1, d[2]) + n * DAY).toISOString().slice(0, 10); }
  function dow(date) { var d = date.split('-').map(Number); return new Date(Date.UTC(d[0], d[1] - 1, d[2])).getUTCDay(); }
  /** Inside quiet hours (which may run past midnight)? */
  function quiet(ms, s, o) {
    var f = minutes(s.quietFrom), t = minutes(s.quietTo), m = local(ms, o).min;
    if (f === t) return false;
    return f < t ? m >= f && m < t : m >= f || m < t;
  }
  /** Moved out of quiet hours: to the next quietTo. */
  function outOfQuiet(ms, s, o) {
    if (!quiet(ms, s, o)) return ms;
    var l = local(ms, o), day = l.min >= minutes(s.quietTo) ? addDays(l.date, 1) : l.date;
    return at(day, s.quietTo, o);
  }
  /** Milliseconds from a stored time: a number, an ISO string, or the app's 'yyyy-mm-dd HH:MM' (UTC). 0 when there is none. */
  function msOf(x) {
    if (typeof x === 'number' && isFinite(x)) return x;
    if (x && typeof x.toMillis === 'function') return x.toMillis();
    if (x && typeof x.seconds === 'number') return x.seconds * 1000;
    if (typeof x !== 'string' || !x) return 0;
    var s = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(x) ? x.replace(' ', 'T') + 'Z' : x, n = Date.parse(s);
    return isFinite(n) ? n : 0;
  }
  /** The month an SMS is counted in (smsUse/{yyyy-mm}): the server's (UTC) month, as firestore.rules works it out. */
  function smsMonth(ms) { return new Date(ms).toISOString().slice(0, 7); }

  /* ---------- one turn ---------- */
  /** When a service starts (as RosterCore.serviceMs, without needing it). */
  function startOf(svc, o) {
    if (!svc || !DATE.test(svc.date || '')) return 0;
    var t = /^(\d{1,2}):(\d{2})/.exec(svc.time || '');
    return at(svc.date, t ? (t[1].length === 1 ? '0' : '') + t[1] + ':' + t[2] : '00:00', o);
  }
  /**
   * When each kind is due for this service, before away and quiet hours, counted back from the service's own day:
   * { nudge, first, last, day } in milliseconds (all 0 when the service has no date). A kind switched off is still worked out here.
   */
  function moments(svc, cfg, o) {
    var s = settings(cfg), out = {};
    KINDS.forEach(function (k) {
      var key = KEYS[k];
      out[k] = svc && DATE.test(svc.date || '') ? at(addDays(svc.date, -(key[1] ? s[key[1]] : 1)), s[key[2]], o) : 0;
    });
    return out;
  }
  /** When this person was asked about this turn (ms; 0 when nobody knows). */
  function askedMs(turn, period) { return msOf(turn && turn.askedAt) || msOf(period && period.publishedAt) || msOf(turn && turn.createdAt); }
  /** Dates away as [{ from, to }] (approved leave, blockouts, the dates kept with the reminder choices), any order. */
  function awayOn(ranges, date) { return (ranges || []).some(function (r) { return r && r.from && r.from <= date && (r.to || r.from) >= date; }); }
  /** A reminder moment, moved past days away (to the morning after, at firstAt) and out of quiet hours. */
  function shift(ms, s, ranges, o) {
    for (var i = 0; i < 60; i++) {
      var day = local(ms, o).date, hit = (ranges || []).filter(function (r) { return r && r.from && r.from <= day && (r.to || r.from) >= day; });
      if (hit.length) { var end = hit.map(function (r) { return r.to || r.from; }).sort().pop(); ms = at(addDays(end, 1), s.firstAt, o); continue; }
      var q = outOfQuiet(ms, s, o); if (q === ms) return ms; ms = q;
    }
    return ms;
  }
  /** Is this turn one anybody is reminded about at all? */
  function live(turn, svc, now, o) {
    return !!turn && !!turn.personId && (turn.state === undefined || turn.state === 'published') && turn.status !== 'declined'
      && !!svc && !svc.cancelled && now < startOf(svc, o);
  }
  /**
   * The reminders this turn's person gets, with when each is due: [{ kind, at }] in order (nudge, first, last, day). ctx = { svc, period,
   * away: the person's dates away, cfg: rosterConfig/main, offsetMin }. Empty when the turn is declined, a draft, cancelled, past, or
   * on a day they are away. Whether the person has answered or said yes is read from the turn as it is now.
   */
  function plan(turn, ctx, now) {
    var c = ctx || {}, s = settings(c.cfg), o = c.offsetMin, svc = c.svc;
    if (!live(turn, svc, now === undefined ? 0 : now, o) || awayOn(c.away, svc.date)) return [];
    var start = startOf(svc, o), m = moments(svc, s, o), pending = turn.status !== 'accepted', asked = askedMs(turn, c.period), out = [], prev = 0;
    // the nudge: not answered (declined turns never get here), and asked before the nudge's time – asked later, or nobody knows when: none
    var want = { nudge: s.nudgeOn && pending && !!asked && asked < m.nudge, first: s.firstOn, last: s.lastOn && pending, day: s.dayBeforeOn };
    KINDS.forEach(function (k) {
      if (!want[k]) return;
      var x = shift(m[k], s, c.away, o);
      if (x < start && x > prev) { out.push({ kind: k, at: x }); prev = x; }
    });
    return out;
  }
  /**
   * The one reminder to send now for this turn, or '': the latest whose time has come, unless it – or one after it – was already
   * sent (done: the kinds already sent to this person, by the way being asked about). Never once the service has started.
   * kinds: only these (the robot: MAIL_KINDS – the day-before message is in Messages only).
   */
  function due(turn, ctx, now, done, kinds) {
    var only = kinds || KINDS;
    var p = plan(turn, ctx, now).filter(function (x) { return x.at <= now && only.indexOf(x.kind) >= 0; });
    if (!p.length) return '';
    var last = p[p.length - 1].kind, sent = done || [];
    var later = only.slice(only.indexOf(last));
    return later.some(function (k) { return sent.indexOf(k) >= 0; }) ? '' : last;
  }

  /* ---------- Messages: each person's own app writes their reminders into their own inbox ---------- */
  /** The fixed id of a reminder in Messages: one per person, per kind, per service day (so it is written once, whichever device gets
   *  there first, and someone serving twice that day gets one). Before 0.147.0 the middle part was the turn's id: messaged knows both. */
  function messageId(kind, date, pid) { return 'rr_' + kind + '_' + date + '_' + pid; }
  /** The kinds already in this person's Messages for this turn (have: message ids on the device; date: its service's day). */
  function messaged(have, turnId, pid, date) {
    var got = {}; (have || []).forEach(function (id) { got[id] = 1; });
    return KINDS.filter(function (k) { return got[messageId(k, turnId, pid)] || (date && got[messageId(k, date, pid)]); });
  }
  /**
   * The reminders this person's app should write now: [{ kind, date, turns }] – one for each kind and service day, listing every
   * turn of theirs that day it is due for. data = { turns: their own turns (published), services, periods, away: their dates away,
   * cfg, offsetMin }; have: message ids already on the device. Nothing while reminders are off.
   */
  function toWrite(pid, data, now, have) {
    var d = data || {}, s = settings(d.cfg); if (!s.remindOn || !pid) return [];
    var svcs = byId(d.services), months = byId(d.periods), groups = {};
    (d.turns || []).filter(function (t) { return t && t.personId === pid; }).forEach(function (t) {
      var svc = svcs[t.serviceId]; if (!svc) return;
      var k = due(t, { svc: svc, period: months[t.periodId], away: d.away, cfg: d.cfg, offsetMin: d.offsetMin }, now, messaged(have, t.id, pid, svc.date));
      if (!k) return;
      var key = svc.date + ' ' + k;
      (groups[key] = groups[key] || { kind: k, date: svc.date, turns: [] }).turns.push(t);
    });
    return Object.keys(groups).sort().map(function (key) {
      var g = groups[key];
      g.turns.sort(function (a, b) { var x = (svcs[a.serviceId].time || '') + a.id, y = (svcs[b.serviceId].time || '') + b.id; return x < y ? -1 : x > y ? 1 : 0; });
      return g;
    });
  }
  /** The reminder itself: from the person to their own inbox (firestore.rules allows a roster reminder only to oneself). x = one of
   *  toWrite's { kind, date, turns }. roster: 'soon' (first), 'answer' (nudge, last), 'tomorrow' (the day before). The words of soon
   *  and answer are written by the app in the reader's language from the turns (js/mod-messages.js); body is a plain fallback – for
   *  the day-before message it is the message itself (dayText), in the person's language. */
  function message(x, pid, fromName, body) {
    return { id: messageId(x.kind, x.date, pid), kind: 'roster', roster: x.kind === 'first' ? 'soon' : x.kind === 'day' ? 'tomorrow' : 'answer',
      turns: (x.turns || []).map(function (t) { return t.id; }).slice(0, 100), fromId: pid, fromName: String(fromName || '').slice(0, 120), to: [pid],
      title: '', audience: '', body: String(body || '-').slice(0, 4000), readBy: [], deliveredBy: [] };
  }
  /**
   * The words of the day-before message: "Tomorrow, Sun 14 Dec, you are serving at 10:00 as Reader." – or, serving more than once
   * that day, "Tomorrow, Sun 14 Dec, you are serving:" and a line for each ("08:00 – Reader"). items: [{ time, role }] in order (the
   * position's name as the roster has it); day: the day as the app shows it; T: the app's words (I18n.t), in the person's language.
   */
  function dayText(day, items, T) {
    var t = T || function (x, v) { return String(x).replace(/\{(\w+)\}/g, function (m, k) { return v && v[k] !== undefined ? v[k] : m; }); };
    var list = (items || []).filter(Boolean);
    if (list.length === 1) return t('Tomorrow, {day}, you are serving at {time} as {role}.', { day: day, time: list[0].time || '', role: list[0].role || '' });
    return t('Tomorrow, {day}, you are serving:', { day: day }) + '\n' + list.map(function (x) { return (x.time ? x.time + ' – ' : '') + (x.role || ''); }).join('\n');
  }

  /* ---------- the leader is told: after the last reminder, who still hasn't said yes ---------- */
  /** Who hears that a turn is still unanswered: the team's own leaders when they roster it, otherwise the roster team. */
  function toldAbout(team, rosterTeam) {
    var t = team || {};
    return t.rosteredBy === 'leaders' && (t.leaderIds || []).length ? (t.leaderIds || []).slice() : (rosterTeam || []).slice();
  }
  /**
   * What this person should be told now, as one message each week: [{ id, week, turns }]. data = { turns (published, any person),
   * services, teams, positions, periods, away: { personId: [ranges] } (optional), cfg, rosterTeam: settings.rosterTeam, offsetMin };
   * ids: this sign-in's person ids; have: message ids already on the device. A turn counts from the final reminder's time (lastBefore
   * days before, at lastAt – even when the church has switched that reminder off; the first's, if a church set the final one before it)
   * while it is still unanswered, until its service starts. week: the day of the first reminder (a Sunday's Wednesday), as before.
   */
  function leaderNotices(ids, data, now, have) {
    var d = data || {}, s = settings(d.cfg); if (!s.remindOn || !(ids || []).length) return [];
    var svcs = byId(d.services), teams = byId(d.teams), pos = byId(d.positions), got = {}, weeks = {};
    (have || []).forEach(function (id) { got[id] = 1; });
    (d.turns || []).forEach(function (t) {
      var svc = svcs[t.serviceId]; if (!t || t.status !== 'pending' || !live(t, svc, now, d.offsetMin)) return;
      var tid = t.teamId || (pos[t.positionId] || {}).teamId || '', who = toldAbout(teams[tid], d.rosterTeam);
      if (!ids.some(function (x) { return who.indexOf(x) >= 0; })) return;
      var m = moments(svc, s, d.offsetMin), when = outOfQuiet(m.last > m.first ? m.last : m.first, s, d.offsetMin);
      if (now < when) return;
      var week = local(m.first, d.offsetMin).date;
      (weeks[week] = weeks[week] || []).push(t.id);
    });
    return Object.keys(weeks).sort().map(function (w) { return { id: noticeId(w, ids[0]), week: w, turns: weeks[w].sort() }; }).filter(function (n) { return !got[n.id]; });
  }
  function noticeId(week, pid) { return 'rl_' + week + '_' + pid; }
  function notice(n, pid, fromName) {
    return { id: n.id, kind: 'roster', roster: 'unanswered', turns: n.turns.slice(0, 100), fromId: pid, fromName: String(fromName || '').slice(0, 120), to: [pid],
      title: '', audience: '', body: '-', readBy: [], deliveredBy: [] };
  }

  /* ---------- email and SMS: what the robot does (step 6) ---------- */
  /** An entry in a turn's note: which reminder went to whom ('first:p51'), or a request to cover ('ask:p54'). */
  function noteItem(kind, pid) { return kind + ':' + pid; }
  /** The kinds already sent to this person about this turn: by email or SMS (either counts: one reminder, one way) under their own names, and by
   *  phone notification as pnudge, pfirst, plast, pday – which never count as the email. */
  function sentBy(note, pid) {
    var n = note || {}, out = [], known = KINDS.concat(KINDS.map(function (k) { return PUSH_KINDS[k]; }));
    (n.mail || []).concat(n.sms || []).forEach(function (x) { var p = String(x).split(':'); if (p[1] === pid && known.indexOf(p[0]) >= 0 && out.indexOf(p[0]) < 0) out.push(p[0]); });
    return out;
  }
  /** The reminders a nudge was tried for, and those it reached the phone's service for (no 'pfirst:p51:push' in fail): { tried, got }, plain kinds. */
  function nudged(note, pid) {
    var sent = sentBy(note, pid), fail = (note || {}).fail || [], tried = KINDS.filter(function (k) { return sent.indexOf(PUSH_KINDS[k]) >= 0; });
    return { tried: tried, got: tried.filter(function (k) { return fail.indexOf(noteItem(PUSH_KINDS[k], pid) + ':push') < 0; }) };
  }
  /** When the email may follow a nudge: the wait after the reminder's time – after the nudge itself when that went much later (the robot had missed
   *  its runs). note: with the database's own time of its last change (_updateTime), as the robot's records carry it. */
  function emailAfter(at, note, wait) {
    var went = msOf((note || {})._updateTime);
    return (went - at > LATE ? went : at) + waitMs(wait);
  }
  function waitMs(wait) { return (typeof wait === 'number' ? wait : PUSH_WAIT) * 60 * MIN; }
  /** May email or SMS go to this person at all, from their choices (remindPrefs)? (Their address is only known once the copy is opened.) */
  function anyWay(prefs, cfg) { var p = prefs || {}, s = settings(cfg); return p.email !== false || (p.sms === true && s.smsOn); }
  /**
   * The robot's work now: [{ turnId, personId, kind }] – a reminder whose time has come, for someone who may get email or SMS, not
   * yet sent either way. data = { turns, services, periods, prefs: { personId: remindPrefs }, away: { personId: [ranges] }, notes:
   * { turnId: turnReminders }, cfg, offsetMin }. Nothing while reminders are off, or inside quiet hours. Only nudge, first and last: the
   * day-before message is in Messages only. Two turns of one person the same day come as two items: the robot sends them in one email or SMS.
   * Phone notifications: data.push = { on: { personId: true } – a device, and the serving switch on – , wait: hours }. Then an item may
   * carry push: true: a nudge, to be claimed as PUSH_KINDS[kind] (also for the day before); one for each turn at a time, the nudge
   * before the email. Without data.push, and for everyone not in it, nothing is different.
   */
  function robotWork(data, now) {
    var d = data || {}, s = settings(d.cfg); if (!s.remindOn || quiet(now, s, d.offsetMin)) return [];
    var svcs = byId(d.services), months = byId(d.periods), prefs = d.prefs || {}, away = d.away || {}, notes = d.notes || {}, push = d.push || {}, phones = push.on || {};
    return (d.turns || []).map(function (t) {
      if (!t) return null;
      var pid = t.personId, phone = phones[pid] === true, mayMail = anyWay(prefs[pid], d.cfg); if (!phone && !mayMail) return null;
      var pp = prefs[pid] || {}, ranges = (away[pid] || []).concat(awayRanges(pp.away)), note = notes[t.id], sent = sentBy(note, pid), n = nudged(note, pid);
      var ctx = { svc: svcs[t.serviceId], period: months[t.periodId], away: ranges, cfg: d.cfg, offsetMin: d.offsetMin };
      var p = phone ? due(t, ctx, now, sent.concat(n.tried)) : '';
      if (p) return { turnId: t.id, personId: pid, kind: p, push: true };
      var k = mayMail ? due(t, ctx, now, sent, MAIL_KINDS) : ''; if (!k) return null;
      // A nudge for this reminder, or a later one, reached their phone: the email only if they still haven't answered when the wait is over
      if (n.got.some(function (x) { return KINDS.indexOf(x) >= KINDS.indexOf(k); })) {
        var at0 = plan(t, ctx, now).filter(function (x) { return x.kind === k; })[0].at;
        if (t.status === 'accepted' || now < emailAfter(at0, note, push.wait)) return null;
      }
      return { turnId: t.id, personId: pid, kind: k };
    }).filter(Boolean);
  }
  /**
   * "Can you take their place?" by email or SMS too, for the person a replacement chain is asking now (serveSwaps mode next):
   * [{ turnId, personId, kind: 'ask' }] not yet noted. data = { swaps, prefs, notes, cfg, offsetMin }. With data.push (as robotWork): push: true
   * is the nudge (pask), and the email follows after the wait, but never later than half-way to when their time to answer runs out.
   */
  function askWork(data, now) {
    var d = data || {}, s = settings(d.cfg); if (!s.remindOn || quiet(now, s, d.offsetMin)) return [];
    var prefs = d.prefs || {}, notes = d.notes || {}, push = d.push || {}, phones = push.on || {};
    return (d.swaps || []).filter(function (w) { return w && w.mode === 'next' && w.status === 'asked' && w.toId && typeof w.untilMs === 'number' && now < w.untilMs; }).map(function (w) {
      var n = notes[w.id] || {}, item = noteItem('ask', w.toId);
      if ((n.mail || []).concat(n.sms || []).indexOf(item) >= 0) return null;
      var nudge = noteItem(PUSH_KINDS.ask, w.toId), tried = (n.mail || []).indexOf(nudge) >= 0;
      if (phones[w.toId] === true && !tried) return { turnId: w.id, personId: w.toId, kind: 'ask', push: true };
      if (!anyWay(prefs[w.toId], d.cfg)) return null;
      if (tried && (n.fail || []).indexOf(nudge + ':push') < 0) {
        var went = msOf(n._updateTime);
        if (went && now < Math.min(went + waitMs(push.wait), went + (w.untilMs - went) / 2)) return null;
      }
      return { turnId: w.id, personId: w.toId, kind: 'ask' };
    }).filter(Boolean);
  }
  /* ---------- the robot reads only when something can have become due (step robot-fewer-reads, 23 Dec 2026) ---------- */
  /** Longer than an hourly run is ever late (GitHub starts them a little late), so a reading planned this long before a service still counts. */
  var LATE = 90 * MIN;
  /** Every day's reading moments in (from, to]: each reminder time that is on, the morning after a day away (firstAt) and the end of quiet
   *  hours, each moved out of quiet hours. In order. wait (hours; only once the robot sends phone notifications): the day before's time too, and
   *  each time again when the wait is over, for the email that follows a nudge. */
  function readings(cfg, from, to, o, wait) {
    var s = settings(cfg), times = [s.firstAt], out = [];
    if (s.nudgeOn) times.push(s.nudgeAt);
    if (s.lastOn) times.push(s.lastAt);
    if (s.quietFrom !== s.quietTo) times.push(s.quietTo);
    if (wait !== undefined && s.dayBeforeOn) times.push(s.dayBeforeAt);
    var add = function (x) { if (x > from && x <= to && out.indexOf(x) < 0) out.push(x); };
    for (var day = addDays(local(from, o).date, -1), end = local(to, o).date; day <= end; day = addDays(day, 1)) {
      times.forEach(function (t) { var x = outOfQuiet(at(day, t, o), s, o); add(x); if (wait !== undefined) add(outOfQuiet(x + waitMs(wait), s, o)); });
    }
    return out.sort(function (a, b) { return a - b; });
  }
  /**
   * Must the robot read everything now, because a reminder can have become due since its last full reading? Why, or '' for no:
   * 'hand' (a run started by hand), 'first' (never read fully, or the last one didn't finish), 'settings' (the settings, or the ways that are set
   * up, changed), 'day' (24 hours ago or more), 'time' (one of readings() has passed since), 'month' (a month from this one on was published
   * since), 'again' (after 'first', 'settings' or 'month' some copies of an address weren't there yet: two more hourly tries). Always '' while
   * reminders are off or in quiet hours: nothing could be sent.
   * x = { cfg, last: the last full reading (ms), key and lastKey: the settings now and then, as text, months: rosterPeriods published lately, seen:
   *   those the last full reading knew (publishedId), again: tries left, byHand, offsetMin, wait: as readings }.
   */
  function fullDue(x, now) {
    var d = x || {}, s = settings(d.cfg), last = typeof d.last === 'number' ? d.last : 0, seen = d.seen || [];
    if (!s.remindOn || quiet(now, s, d.offsetMin)) return '';
    if (d.byHand) return 'hand';
    if (!(last > 0) || last > now) return 'first';
    if ((d.key || '') !== (d.lastKey || '')) return 'settings';
    if (now - last >= DAY) return 'day';
    if (readings(s, last, now, d.offsetMin, d.wait).length) return 'time';
    var month = local(now, d.offsetMin).date.slice(0, 7);
    if ((d.months || []).some(function (m) { return m && m.state === 'published' && m.id >= month && seen.indexOf(publishedId(m)) < 0; })) return 'month';
    return d.again > 0 ? 'again' : '';
  }
  /** One publishing of a month: published again, it is another one. */
  function publishedId(m) { return m.id + ' ' + (m.publishedAt || ''); }
  /**
   * The last chance: a service that starts before the next planned reading can be relied on (LATE after it). Someone put on it now would
   * otherwise get no reminder at all, so until it starts every run reads the services up to this day ('yyyy-mm-dd'; '' when there is none).
   * starts: when the coming services start (ms), as the last full reading found them.
   */
  function nearDay(x, now) {
    var d = x || {}, s = settings(d.cfg); if (!s.remindOn || quiet(now, s, d.offsetMin)) return '';
    var next = readings(s, now, now + 2 * DAY, d.offsetMin, d.wait)[0];
    var hit = (d.starts || []).filter(function (t) { return typeof t === 'number' && t > now && t <= next + LATE; });
    return hit.length ? local(Math.max.apply(null, hit), d.offsetMin).date : '';
  }
  /** The furthest day a full reading asks services for: the most days before a service any reminder by email or SMS goes, plus one. */
  function lastDay(cfg, now, o) {
    var s = settings(cfg), n = 1;
    MAIL_KINDS.forEach(function (k) { if (s[KEYS[k][0]]) n = Math.max(n, s[KEYS[k][1]]); });
    return addDays(local(now, o).date, n + 1);
  }
  /**
   * The kinds that could be due for this turn by now, before days away, choices and what was sent are known: none means it needn't be
   * looked at. Days away and quiet hours only ever move a reminder later, so nothing robotWork finds is missing here. kinds: MAIL_KINDS, or KINDS
   * once the robot sends phone notifications (the day before is a nudge only).
   */
  function mayBeDue(turn, svc, cfg, now, o, kinds) {
    if (!live(turn, svc, now, o)) return [];
    var s = settings(cfg), m = moments(svc, s, o);
    return (kinds || MAIL_KINDS).filter(function (k) { return s[KEYS[k][0]] && (k === 'first' || k === 'day' || turn.status !== 'accepted') && m[k] <= now; });
  }
  /** Has the last of these kinds, or a later one, been sent already (sent: sentBy)? Then nothing is due, whatever the days away. */
  function settled(kinds, sent) {
    var from = Math.max.apply(null, kinds.map(function (k) { return KINDS.indexOf(k); }));
    return (sent || []).some(function (k) { return KINDS.indexOf(k) >= from; });
  }
  /** Which way, once the robot has opened the copy (remindTo): 'mail', 'sms' or ''. smsLeft: how many more this month. */
  function pickWay(copy, prefs, cfg, smsLeft) {
    var c = copy || {}, p = prefs || {}, s = settings(cfg);
    if (c.email && p.email !== false) return 'mail';
    if (!c.email && c.mobile && p.sms === true && s.smsOn && smsLeft > 0) return 'sms';
    return '';
  }
  /** How many SMS are left this month (smsUse/{month}.sent). */
  function smsLeft(cfg, used) { return Math.max(0, settings(cfg).smsLimit - (typeof used === 'number' ? used : 0)); }

  /* ---------- the robot's copy of an address (remindTo/{personId}) and the dates away kept with the choices ---------- */
  /**
   * What remindTo/{personId} should hold, from their People record and their choices: { email, mobile, name, lang }, or null when no
   * email or SMS can go (then the copy is deleted). firestore.rules (okCopy) accepts exactly this: the email on People unless they
   * switched email off; the mobile on People only when there is no email and they agreed to SMS; nothing at all for someone who has
   * left or died (gone).
   */
  function copyFor(person, prefs, lang) {
    var p = person || {}, c = prefs || {};
    if (gone(p)) return null;
    var email = c.email === false ? '' : p.email || '';
    var mobile = !p.email && c.sms === true ? p.mobile || '' : '';
    if (!email && !mobile) return null;
    return { email: email, mobile: mobile, name: p.preferredName || p.firstName || '', lang: String(lang || '').slice(0, 10) };
  }
  /**
   * Has this person left or died, for reminders? active false ("Mark as left" and "Record a death" set it), or the category is
   * Deceased or Former member (the Category box, Change selected… and the Elvanto import can set it without touching active), or a
   * date of death is filled in. firestore.rules (okCopy) refuses on exactly the same active and category; it can't see the date of
   * death (kept in details/{id}), but every screen that fills one in also sets the category to Deceased.
   */
  function gone(person) {
    var p = person || {};
    return p.active === false || p.category === 'Deceased' || p.category === 'Former member' || !!p.deceasedAt;
  }
  /** Is the copy on the database (was) still right? (fields only: name, email, mobile, lang) */
  function sameCopy(was, now) {
    if (!was && !now) return true; if (!was || !now) return false;
    return ['email', 'mobile', 'name', 'lang'].every(function (k) { return (was[k] || '') === (now[k] || ''); });
  }
  /** Their dates away from today on, as dates only (never a reason), joined where they touch, at most 40, each as text
   *  'yyyy-mm-dd~yyyy-mm-dd' – the form remindPrefs.away keeps (firestore.rules checks it is dates and nothing else). */
  function awayDates(ranges, today) { return awayJoined(ranges, today).map(function (x) { return x.from + '~' + x.to; }); }
  /** remindPrefs.away back to [{ from, to }] (anything that isn't a pair of dates is left out). */
  function awayRanges(list) {
    return (list || []).map(function (x) { var p = String(x || '').split('~'); return DATE.test(p[0] || '') && DATE.test(p[1] || '') ? { from: p[0], to: p[1] } : null; }).filter(Boolean);
  }
  function awayJoined(ranges, today) {
    var r = (ranges || []).filter(function (x) { return x && DATE.test(x.from || '') && (x.to || x.from) >= today; })
      .map(function (x) { return { from: x.from, to: DATE.test(x.to || '') ? x.to : x.from }; })
      .sort(function (a, b) { return a.from < b.from ? -1 : a.from > b.from ? 1 : 0; }), out = [];
    r.forEach(function (x) {
      var l = out[out.length - 1];
      if (l && x.from <= addDays(l.to, 1)) { if (x.to > l.to) l.to = x.to; } else out.push({ from: x.from, to: x.to });
    });
    return out.slice(0, AWAY_MAX);
  }
  function sameAway(a, b) { return JSON.stringify(a || []) === JSON.stringify(b || []); }

  /* ---------- the roster team is told when someone switches reminders off (decided 10 Dec 2026) ---------- */
  /** The ways a change to someone's choices switches off: ['email'] when email goes off, ['sms'] when an SMS agreement is withdrawn. */
  function switchedOff(was, change) {
    var w = was || {}, c = change || {}, out = [];
    if (c.email === false && w.email !== false) out.push('email');
    if (c.sms === false && w.sms === true) out.push('sms');
    return out;
  }
  /** Their scheduled positions still to come, published, not declined, on a service that isn't cancelled: the turn ids, soonest first. */
  function comingTurns(pid, turns, services, now, o) {
    var svcs = byId(services), t = now === undefined ? Date.now() : now;
    return (turns || []).filter(function (x) { return x && x.personId === pid && live(x, svcs[x.serviceId], t, o); })
      .sort(function (a, b) { return startOf(svcs[a.serviceId], o) - startOf(svcs[b.serviceId], o) || (a.id < b.id ? -1 : 1); }).map(function (x) { return x.id; });
  }
  /** The note's id: what it is about – the way, the person and the day (the server's, UTC) – so it can never be written twice that day,
   *  and nobody else can take it first (firestore.rules offNote checks every part). */
  function offNoteId(way, pid, ms) { return 'ro_' + way + '_' + pid + '_' + new Date(ms === undefined ? Date.now() : ms).toISOString().slice(0, 10); }
  /**
   * The note itself, from the person to the roster team (to: settings.rosterTeam, without themselves), about their coming scheduled
   * positions (turns, soonest first). roster 'remindoff'; which way is in the id. No reason, ever: body is a plain fallback the person's
   * app writes in their own language; the app shows it to the reader in theirs (js/mod-messages.js). null when nobody is to be told.
   */
  function offNote(way, pid, fromName, turnIds, rosterTeam, ms, body) {
    var to = (rosterTeam || []).filter(function (x, i, l) { return x && x !== pid && l.indexOf(x) === i; });
    if (['email', 'sms', 'push'].indexOf(way) < 0 || !pid || !to.length || !(turnIds || []).length) return null;
    return { id: offNoteId(way, pid, ms), kind: 'roster', roster: 'remindoff', turns: turnIds.slice(0, 100), fromId: pid, fromName: String(fromName || '').slice(0, 120),
      to: to, title: '', audience: '', body: String(body || '-').slice(0, 4000), readBy: [], deliveredBy: [] };
  }

  function byId(list) { var m = {}; (list || []).forEach(function (x) { if (x && x.id) m[x.id] = x; }); return m; }

  return {
    DEFAULTS: DEFAULTS, KINDS: KINDS, MAIL_KINDS: MAIL_KINDS, BEFORE_MAX: BEFORE_MAX, SMS_MAX: SMS_MAX, NUDGE_MAX: NUDGE_MAX, AWAY_MAX: AWAY_MAX, NOTE_MAX: NOTE_MAX,
    settings: settings, checkSettings: checkSettings, at: at, local: local, addDays: addDays, quiet: quiet, outOfQuiet: outOfQuiet, msOf: msOf, smsMonth: smsMonth,
    startOf: startOf, moments: moments, askedMs: askedMs, awayOn: awayOn, plan: plan, due: due,
    messageId: messageId, messaged: messaged, toWrite: toWrite, message: message, dayText: dayText,
    switchedOff: switchedOff, comingTurns: comingTurns, offNoteId: offNoteId, offNote: offNote,
    toldAbout: toldAbout, leaderNotices: leaderNotices, noticeId: noticeId, notice: notice,
    PUSH_KINDS: PUSH_KINDS, noteItem: noteItem, sentBy: sentBy, nudged: nudged, anyWay: anyWay, robotWork: robotWork, askWork: askWork,
    readings: readings, fullDue: fullDue, publishedId: publishedId, nearDay: nearDay, lastDay: lastDay, mayBeDue: mayBeDue, settled: settled, pickWay: pickWay, smsLeft: smsLeft,
    copyFor: copyFor, gone: gone, sameCopy: sameCopy, awayDates: awayDates, awayRanges: awayRanges, sameAway: sameAway
  };
})();
if (typeof module !== 'undefined') module.exports = Remind;
