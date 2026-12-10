/*
 * Church & Trellis – automatic roster reminders: what is due when, and by which way (catch-up plan step 5; the owner's answers of 9 Dec 2026).
 * Pure: nothing here reads or writes the database. Used by the app (each person's own Messages; the leader's "still to answer"),
 * by js/store.js (the robot's copy of an address, the dates away kept with the choices) and by the reminder robot (step 6,
 * robot/roster-reminders.js). firestore.rules says the same in its "Roster reminders" section; docs/POPIA.md "Roster reminders".
 *
 * The church's settings (rosterConfig/main, read by everyone already; js/store.js setReminders, setSmsLimit):
 *   remindOn   – reminders go at all (false until the roster team switches them on in Settings → Reminders)
 *   firstDay, firstAt – the first reminder: Wednesday (3) 10:00, to everyone serving in the week after it
 *   lastDay, lastAt   – the last one: Friday (5) 10:00, only to people who haven't said yes; then their leader is told
 *   nudgeDays  – "you haven't answered": this many days after someone was asked (7), when that is before the first reminder
 *   quietFrom, quietTo – nothing is sent between these (20:00 to 07:00); what falls inside waits for quietTo
 *   smsOn, smsLimit – SMS at all, and at most this many a month (100); Administrators only
 * Days 0–6 are Sunday–Saturday; times 'HH:MM'. Every date and time is on the church's own clock (offsetMin: minutes ahead of UTC;
 * South Africa +120, the default – as RosterCore.serviceMs).
 *
 * Which reminder a turn gets (kinds, in order): 'nudge', 'first', 'last'.
 *   - Only a published turn that its person hasn't declined, on a service that isn't cancelled and hasn't started.
 *   - The first reminder is the latest firstDay at firstAt strictly before the service's day, so every service – a Sunday or any
 *     other day – gets one, 1 to 7 days before. The last is the latest lastDay before the service's day, only when that comes after
 *     the first (a Thursday service has none), and only while the person hasn't said yes.
 *   - A nudge 7 days after they were asked (askedAt – written when a turn is published to them; older turns: the month's publishedAt,
 *     then createdAt), only while they haven't answered and only when that comes before the first reminder.
 *   - Nobody is reminded of a turn on a day they are away. A reminder that falls while they are away waits until the first morning
 *     they are back (the day after, at firstAt), if that is still before the service. Quiet hours move a reminder to quietTo.
 *   - If several are due at once (the app wasn't opened, the robot missed a run), only the latest goes; one already sent, or a later
 *     one sent, means the earlier ones are past.
 *
 * Ways: Messages always (each person's own app writes it into their own inbox – fixed ids, so never twice); email when they have an
 * address and haven't switched email off; SMS only for someone with no email address who agreed to SMS, while the church has SMS on
 * and is under its monthly limit. The robot sends email and SMS, notes them on the turn (turnReminders/{turnId}: lists mail, sms
 * and fail of 'kind:personId') before sending, and never writes a reminder in Messages. One write claims SMS for one person only (one SMS
 * may cover several of their turns): each note is checked against the month's count on its own.
 */
var Remind = (function () {
  'use strict';
  var DAY = 864e5, MIN = 6e4;
  var DEFAULTS = { remindOn: false, firstDay: 3, firstAt: '10:00', lastDay: 5, lastAt: '10:00', nudgeDays: 7, quietFrom: '20:00', quietTo: '07:00', smsOn: false, smsLimit: 100 };
  var KINDS = ['nudge', 'first', 'last'];
  var SMS_MAX = 5000, NUDGE_MAX = 28, AWAY_MAX = 40, NOTE_MAX = 30;
  var TIME = /^([01][0-9]|2[0-3]):[0-5][0-9]$/, DATE = /^\d{4}-\d{2}-\d{2}$/;

  function int(x, lo, hi, d) { return typeof x === 'number' && x % 1 === 0 && x >= lo && x <= hi ? x : d; }
  /** The church's settings with the defaults filled in (firestore.rules okRosterMain accepts only these shapes). */
  function settings(cfg) {
    var c = cfg || {}, t = function (x, d) { return typeof x === 'string' && TIME.test(x) ? x : d; };
    return { remindOn: c.remindOn === true, firstDay: int(c.firstDay, 0, 6, DEFAULTS.firstDay), firstAt: t(c.firstAt, DEFAULTS.firstAt),
      lastDay: int(c.lastDay, 0, 6, DEFAULTS.lastDay), lastAt: t(c.lastAt, DEFAULTS.lastAt), nudgeDays: int(c.nudgeDays, 1, NUDGE_MAX, DEFAULTS.nudgeDays),
      quietFrom: t(c.quietFrom, DEFAULTS.quietFrom), quietTo: t(c.quietTo, DEFAULTS.quietTo),
      smsOn: c.smsOn === true, smsLimit: int(c.smsLimit, 0, SMS_MAX, DEFAULTS.smsLimit) };
  }
  /** Is this a change the rules accept? { ok, why } – for the settings screen (step 7) before it saves. */
  function checkSettings(o) {
    var c = o || {}, bad = function (why) { return { ok: false, why: why }; };
    if (c.remindOn !== undefined && typeof c.remindOn !== 'boolean') return bad('remindOn');
    if (['firstDay', 'lastDay'].some(function (k) { return c[k] !== undefined && int(c[k], 0, 6, null) === null; })) return bad('day');
    if (['firstAt', 'lastAt', 'quietFrom', 'quietTo'].some(function (k) { return c[k] !== undefined && !(typeof c[k] === 'string' && TIME.test(c[k])); })) return bad('time');
    if (c.nudgeDays !== undefined && int(c.nudgeDays, 1, NUDGE_MAX, null) === null) return bad('nudgeDays');
    if (c.smsOn !== undefined && typeof c.smsOn !== 'boolean') return bad('smsOn');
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
  /** The latest day of the week dayNo strictly before date (1 to 7 days before). */
  function dayBefore(date, dayNo) { for (var n = 1; n <= 7; n++) { var d = addDays(date, -n); if (dow(d) === dayNo) return d; } return addDays(date, -7); }
  /** When the first and last reminders for this service are due, before away and quiet hours: { first, last } (last 0 when none). */
  function moments(svc, cfg, o) {
    var s = settings(cfg);
    if (!svc || !DATE.test(svc.date || '')) return { first: 0, last: 0 };
    var first = at(dayBefore(svc.date, s.firstDay), s.firstAt, o), last = at(dayBefore(svc.date, s.lastDay), s.lastAt, o);
    return { first: first, last: last > first ? last : 0 };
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
   * The reminders this turn's person gets, with when each is due: [{ kind, at }] in order (nudge, first, last). ctx = { svc, period,
   * away: the person's dates away, cfg: rosterConfig/main, offsetMin }. Empty when the turn is declined, a draft, cancelled, past, or
   * on a day they are away. Whether the person has said yes is read from the turn as it is now.
   */
  function plan(turn, ctx, now) {
    var c = ctx || {}, s = settings(c.cfg), o = c.offsetMin, svc = c.svc;
    if (!live(turn, svc, now === undefined ? 0 : now, o) || awayOn(c.away, svc.date)) return [];
    var start = startOf(svc, o), m = moments(svc, s, o), pending = turn.status !== 'accepted', out = [];
    var first = shift(m.first, s, c.away, o), asked = askedMs(turn, c.period);
    if (pending && asked) { var n = shift(asked + s.nudgeDays * DAY, s, c.away, o); if (n < first && n < start) out.push({ kind: 'nudge', at: n }); }
    if (first < start) out.push({ kind: 'first', at: first });
    if (pending && m.last) { var l = shift(m.last, s, c.away, o); if (l < start && l > first) out.push({ kind: 'last', at: l }); }
    return out;
  }
  /**
   * The one reminder to send now for this turn, or '': the latest whose time has come, unless it – or one after it – was already
   * sent (done: the kinds already sent to this person, by the way being asked about). Never once the service has started.
   */
  function due(turn, ctx, now, done) {
    var p = plan(turn, ctx, now).filter(function (x) { return x.at <= now; });
    if (!p.length) return '';
    var last = p[p.length - 1].kind, sent = done || [];
    var later = KINDS.slice(KINDS.indexOf(last));
    return later.some(function (k) { return sent.indexOf(k) >= 0; }) ? '' : last;
  }

  /* ---------- Messages: each person's own app writes their reminders into their own inbox ---------- */
  /** The fixed id of a reminder in Messages (so it is written once, whichever device gets there first). */
  function messageId(kind, turnId, pid) { return 'rr_' + kind + '_' + turnId + '_' + pid; }
  /** The kinds already in this person's Messages for this turn (have: message ids on the device). */
  function messaged(have, turnId, pid) { var got = {}; (have || []).forEach(function (id) { got[id] = 1; }); return KINDS.filter(function (k) { return got[messageId(k, turnId, pid)]; }); }
  /**
   * The reminders this person's app should write now: [{ turn, kind }]. data = { turns: their own turns (published), services,
   * periods, away: their dates away, cfg, offsetMin }; have: message ids already on the device. Nothing while reminders are off.
   */
  function toWrite(pid, data, now, have) {
    var d = data || {}, s = settings(d.cfg); if (!s.remindOn || !pid) return [];
    var svcs = byId(d.services), months = byId(d.periods);
    return (d.turns || []).filter(function (t) { return t && t.personId === pid; }).map(function (t) {
      var svc = svcs[t.serviceId], k = due(t, { svc: svc, period: months[t.periodId], away: d.away, cfg: d.cfg, offsetMin: d.offsetMin }, now, messaged(have, t.id, pid));
      return k ? { turn: t, kind: k } : null;
    }).filter(Boolean);
  }
  /** The reminder itself: from the person to their own inbox (firestore.rules allows a roster reminder only to oneself). The words
   *  are written by the app in the reader's language from roster and turns (js/mod-messages.js); body is a plain fallback. */
  function message(turn, kind, pid, fromName, body) {
    return { id: messageId(kind, turn.id, pid), kind: 'roster', roster: kind === 'first' ? 'soon' : 'answer', turns: [turn.id], fromId: pid,
      fromName: String(fromName || '').slice(0, 120), to: [pid], title: '', audience: '', body: String(body || '-').slice(0, 4000), readBy: [], deliveredBy: [] };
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
   * ids: this sign-in's person ids; have: message ids already on the device. A turn counts once its last reminder (or its first, when it
   * has no last) has gone and it is still unanswered, until its service starts.
   */
  function leaderNotices(ids, data, now, have) {
    var d = data || {}, s = settings(d.cfg); if (!s.remindOn || !(ids || []).length) return [];
    var svcs = byId(d.services), teams = byId(d.teams), pos = byId(d.positions), got = {}, weeks = {};
    (have || []).forEach(function (id) { got[id] = 1; });
    (d.turns || []).forEach(function (t) {
      var svc = svcs[t.serviceId]; if (!t || t.status !== 'pending' || !live(t, svc, now, d.offsetMin)) return;
      var tid = t.teamId || (pos[t.positionId] || {}).teamId || '', who = toldAbout(teams[tid], d.rosterTeam);
      if (!ids.some(function (x) { return who.indexOf(x) >= 0; })) return;
      var m = moments(svc, s, d.offsetMin), when = outOfQuiet(m.last || m.first, s, d.offsetMin);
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
  /** The kinds already sent to this person about this turn by email or SMS (either counts: one reminder, one way). */
  function sentBy(note, pid) {
    var n = note || {}, out = [];
    (n.mail || []).concat(n.sms || []).forEach(function (x) { var p = String(x).split(':'); if (p[1] === pid && KINDS.indexOf(p[0]) >= 0 && out.indexOf(p[0]) < 0) out.push(p[0]); });
    return out;
  }
  /** May email or SMS go to this person at all, from their choices (remindPrefs)? (Their address is only known once the copy is opened.) */
  function anyWay(prefs, cfg) { var p = prefs || {}, s = settings(cfg); return p.email !== false || (p.sms === true && s.smsOn); }
  /**
   * The robot's work now: [{ turnId, personId, kind }] – a reminder whose time has come, for someone who may get email or SMS, not
   * yet sent either way. data = { turns, services, periods, prefs: { personId: remindPrefs }, away: { personId: [ranges] }, notes:
   * { turnId: turnReminders }, cfg, offsetMin }. Nothing while reminders are off, or inside quiet hours.
   */
  function robotWork(data, now) {
    var d = data || {}, s = settings(d.cfg); if (!s.remindOn || quiet(now, s, d.offsetMin)) return [];
    var svcs = byId(d.services), months = byId(d.periods), prefs = d.prefs || {}, away = d.away || {}, notes = d.notes || {};
    return (d.turns || []).map(function (t) {
      if (!t || !anyWay(prefs[t.personId], d.cfg)) return null;
      var pp = prefs[t.personId] || {}, ranges = (away[t.personId] || []).concat(awayRanges(pp.away));
      var k = due(t, { svc: svcs[t.serviceId], period: months[t.periodId], away: ranges, cfg: d.cfg, offsetMin: d.offsetMin }, now, sentBy(notes[t.id], t.personId));
      return k ? { turnId: t.id, personId: t.personId, kind: k } : null;
    }).filter(Boolean);
  }
  /**
   * "Can you take their place?" by email or SMS too, for the person a replacement chain is asking now (serveSwaps mode next):
   * [{ turnId, personId, kind: 'ask' }] not yet noted. data = { swaps, prefs, notes, cfg, offsetMin }.
   */
  function askWork(data, now) {
    var d = data || {}, s = settings(d.cfg); if (!s.remindOn || quiet(now, s, d.offsetMin)) return [];
    var prefs = d.prefs || {}, notes = d.notes || {};
    return (d.swaps || []).filter(function (w) { return w && w.mode === 'next' && w.status === 'asked' && w.toId && typeof w.untilMs === 'number' && now < w.untilMs; }).map(function (w) {
      var n = notes[w.id] || {}, item = noteItem('ask', w.toId);
      if (!anyWay(prefs[w.toId], d.cfg) || (n.mail || []).concat(n.sms || []).indexOf(item) >= 0) return null;
      return { turnId: w.id, personId: w.toId, kind: 'ask' };
    }).filter(Boolean);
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
   * switched email off; the mobile on People only when there is no email and they agreed to SMS.
   */
  function copyFor(person, prefs, lang) {
    var p = person || {}, c = prefs || {}, email = c.email === false ? '' : p.email || '';
    var mobile = !p.email && c.sms === true ? p.mobile || '' : '';
    if (!email && !mobile) return null;
    return { email: email, mobile: mobile, name: p.preferredName || p.firstName || '', lang: String(lang || '').slice(0, 10) };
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

  function byId(list) { var m = {}; (list || []).forEach(function (x) { if (x && x.id) m[x.id] = x; }); return m; }

  return {
    DEFAULTS: DEFAULTS, KINDS: KINDS, SMS_MAX: SMS_MAX, NUDGE_MAX: NUDGE_MAX, AWAY_MAX: AWAY_MAX, NOTE_MAX: NOTE_MAX,
    settings: settings, checkSettings: checkSettings, at: at, local: local, addDays: addDays, quiet: quiet, outOfQuiet: outOfQuiet, msOf: msOf, smsMonth: smsMonth,
    startOf: startOf, moments: moments, askedMs: askedMs, awayOn: awayOn, plan: plan, due: due,
    messageId: messageId, messaged: messaged, toWrite: toWrite, message: message,
    toldAbout: toldAbout, leaderNotices: leaderNotices, noticeId: noticeId, notice: notice,
    noteItem: noteItem, sentBy: sentBy, anyWay: anyWay, robotWork: robotWork, askWork: askWork, pickWay: pickWay, smsLeft: smsLeft,
    copyFor: copyFor, sameCopy: sameCopy, awayDates: awayDates, awayRanges: awayRanges, sameAway: sameAway
  };
})();
if (typeof module !== 'undefined') module.exports = Remind;
