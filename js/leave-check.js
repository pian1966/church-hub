/*
 * Church & Trellis – the Leave Manager check (robot/leave-check.js; docs/LEAVE-CHECK.md). While the church runs Leave Manager (the old
 * Google Sheet) and Church & Trellis's own Leave side by side, a robot compares the two once a day and tells the Rector and the
 * Administrators when a booking is in one and not the other. Pure: nothing here reads or writes anything. Tested: tests/leave-check.test.js.
 *
 * What counts (decided with the owner, 21 Dec 2026; project document claude/leave-discrepancy-plan.md): only "in one system but not the
 * other". Different dates, a different status or different balances for a booking found in both are left for later.
 *   - A booking is worth telling about when it is Approved, or Pending for more than PENDING_DAYS days (staff may not enter a waiting
 *     request in both places on the day they ask), and it has not finished yet (a past one would nag about history every day).
 *     Cancelled and Declined are never told about.
 *   - It is found in the other system when that system has a booking (Approved or Pending – a cancelled or declined one counts as not
 *     booked) with the same id (imported bookings keep their Leave Manager id), or for the same person and the same kind of leave
 *     whose dates overlap by at least one day (not necessarily the same start and end).
 *   - Who is who: a Leave Manager staff number is matched to a Church & Trellis person by email only – the Staff tab's email against the
 *     address on the person's record (leaveCheck/card, kept by Administrators' apps). A staff member matched on one side only (no email,
 *     a different email, or two people with the same email) can't be checked: their bookings are counted as "couldn't match", and the
 *     screen lists who, so the email can be put right. They are never shown as "in one system only", which would be a false alarm.
 *
 * Church & Trellis's side (Architect's read, 21 Dec 2026): the robot can't read leave requests at all. The apps of the people who may
 * see everyone's leave (Administrators and the Rector) keep a list of the open bookings for it, leaveCheck/open: { list: ['id|personId|
 * kind|start|end|status|asked'], updatedAt, _at } (openList, readOpen) – never a reason, a note or a name. It is as fresh as the last time
 * one of them had the app open, so the robot judges by the list's day (_at): a Leave Manager booking asked on that day or later isn't
 * judged yet (Church & Trellis may have it since), and a list more than FRESH_DAYS days old isn't compared at all: the robot waits, and
 * emails the same people that it is waiting on the first such day and every 7th day after (waitMail).
 * Ids, people and kinds of leave are compared in their coded form (code) on both sides, so a code with a space still matches.
 *
 * The result the robot writes (leaveCheck/result; firestore.rules "Leave Manager check" checks its shape) holds codes, ids and dates only –
 * never a name, an email, a reason or a note: { day, ctDay (the list's day), at, n, lmOnly: ['id|personId|type|start|end|status'],
 * ctOnly: [request ids], lmStaffOut: [Leave Manager staff numbers], ctStaffOut: [person ids] }.
 */
var LeaveCheck = (function () {
  'use strict';
  var PENDING_DAYS = 3, FRESH_DAYS = 3, MAX = 200, MAX_STAFF = 100, OPEN_MAX = 300;
  var OPEN = ['Approved', 'Pending'];

  function day(x) { var s = String(x == null ? '' : x).trim().slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : ''; }
  function addDays(iso, n) { var d = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10) + n)); return d.toISOString().slice(0, 10); }
  function norm(e) { return String(e || '').trim().toLowerCase(); }
  /** Only letters, digits, '_' and '-' (what the rules let through in the result); anything else becomes '-'. */
  function code(x, max) { return String(x == null ? '' : x).replace(/[^A-Za-z0-9_-]/g, '-').slice(0, max || 60); }
  function open(r) { return !!r && OPEN.indexOf(r.status) >= 0; }
  /** The church's day (South Africa, UTC+2) at a moment in milliseconds, as the robot counts it: yyyy-mm-dd. */
  function churchDay(ms) { return new Date(ms + 2 * 36e5).toISOString().slice(0, 10); }
  function overlaps(a, b) { return a.start <= b.end && b.start <= a.end; }

  /** Is this booking worth telling about if the other system doesn't have it? today: yyyy-mm-dd. */
  function flaggable(r, today) {
    if (!open(r) || !r.start || !r.end || r.end < today) return false;
    // "more than PENDING_DAYS days": asked 3 days ago waits; asked 4 days ago counts
    if (r.status === 'Pending') { var s = day(r.submitted); if (s && s >= addDays(today, -PENDING_DAYS)) return false; }
    return true;
  }

  /** A booking as the check uses it (and nothing more): { id, staffId, type, start, end, status, submitted }. end defaults to start.
   *  The id, the person and the kind of leave in their coded form (code), as they are stored, so both sides compare alike. */
  function slim(r) {
    var start = day(r && r.start), end = day(r && r.end) || start, c = function (x, max) { return x ? code(x, max) : ''; };
    return { id: c(r && r.id), staffId: c(r && r.staffId), type: c(r && r.type, 20), start: start, end: end, status: String((r && r.status) || ''), submitted: day(r && r.submitted) };
  }

  /**
   * Church & Trellis's open bookings for the robot (leaveCheck/open): requests that are Approved or Pending and end today or later,
   * each as 'id|personId|kind|start|end|status|asked' (asked: yyyy-mm-dd or empty) – never a reason, a note or a name. Soonest-ending
   * first, at most OPEN_MAX, and always in the same order, so the list only changes when bookings do. requests: as the app holds them.
   */
  function openList(requests, today) {
    var rows = [];
    (requests || []).forEach(function (r) {
      if (!r || r.synthetic || !open(r)) return;
      var b = slim(r);
      if (!b.id || !b.staffId || !b.type || !b.start || b.end < today) return;
      rows.push(b);
    });
    rows.sort(function (a, b) { return a.end < b.end ? -1 : a.end > b.end ? 1 : a.start < b.start ? -1 : a.start > b.start ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0; });
    return rows.slice(0, OPEN_MAX).map(function (b) { return [b.id, b.staffId, b.type, b.start, b.end, b.status, b.submitted].join('|'); });
  }
  /** The list read back: [{ id, staffId, type, start, end, status, submitted }] (anything that isn't an entry is left out). */
  function readOpen(list) {
    return (Array.isArray(list) ? list : []).map(function (s) {
      var p = String(s).split('|');
      return p.length === 7 && OPEN.indexOf(p[5]) >= 0 ? { id: p[0], staffId: p[1], type: p[2], start: day(p[3]), end: day(p[4]), status: p[5], submitted: day(p[6]) } : null;
    }).filter(Boolean);
  }

  /**
   * Compare. o = {
   *   lm:      Leave Manager's bookings ({ id, staffId: its staff number, type, start, end, status, submitted }),
   *   lmStaff: Leave Manager's staff ({ id: its staff number, email }),
   *   ct:      Church & Trellis's bookings ({ id, staffId: the person's id, type, start, end, status, submitted }),
   *   card:    Church & Trellis's staff ({ id: the person's id, email }),
   *   today:   yyyy-mm-dd,
   *   since:   the day Church & Trellis's list was made (optional): a Leave Manager booking asked on that day or later isn't judged
   *            this time – Church & Trellis may have it since – and is only counted in tooNew }.
   * Returns { lmOnly: [booking with staffId = the person], ctOnly: [booking], lmStaffOut: [staff numbers], ctStaffOut: [person ids],
   *           unmatched: how many bookings belong to staff who couldn't be matched, tooNew: Leave Manager bookings not judged yet
   *           (never in n), n: everything to tell about }. Ids, people and kinds of leave are compared in their coded form.
   */
  function compare(o) {
    var today = o.today, since = day(o.since), byEmail = {}, twice = {};
    (o.card || []).forEach(function (s) {
      var e = norm(s && s.email), id = s && s.id ? code(s.id) : ''; if (!e || !id) return;
      if (byEmail[e] && byEmail[e] !== id) twice[e] = 1; else byEmail[e] = id;
    });
    var lmToPerson = {}, matched = {};
    (o.lmStaff || []).forEach(function (s) {
      var e = norm(s && s.email); if (!s || !s.id || !e || twice[e] || !byEmail[e]) return;
      lmToPerson[code(s.id)] = byEmail[e]; matched[byEmail[e]] = 1;
    });
    var lm = (o.lm || []).map(slim), ct = (o.ct || []).map(slim);
    var lmOpen = lm.filter(open), ctOpen = ct.filter(open);
    // Leave Manager's bookings with the person's id in place of the staff number ('' when it couldn't be matched)
    lmOpen.forEach(function (r) { r.lmStaff = r.staffId; r.staffId = lmToPerson[r.staffId] || ''; });
    var ctIds = {}, lmIds = {};
    ctOpen.forEach(function (r) { ctIds[r.id] = 1; });
    lmOpen.forEach(function (r) { lmIds[r.id] = 1; });
    var same = function (a, list) { return list.some(function (b) { return b.staffId === a.staffId && b.type === a.type && overlaps(a, b); }); };
    var out = { lmOnly: [], ctOnly: [], lmStaffOut: [], ctStaffOut: [], unmatched: 0, tooNew: 0, n: 0 };
    var addOut = function (list, id) { if (list.indexOf(id) < 0) list.push(id); };
    lmOpen.forEach(function (r) {
      if (!flaggable(r, today)) return;
      if (since && r.submitted && r.submitted >= since) { out.tooNew++; return; }   // asked since Church & Trellis's list was made
      if (!r.staffId) { out.unmatched++; addOut(out.lmStaffOut, r.lmStaff || '?'); return; }
      if (ctIds[r.id] || same(r, ctOpen)) return;
      out.lmOnly.push(r);
    });
    ctOpen.forEach(function (r) {
      if (!flaggable(r, today)) return;
      if (!matched[r.staffId]) { out.unmatched++; addOut(out.ctStaffOut, r.staffId); return; }
      if (lmIds[r.id] || same(r, lmOpen.filter(function (x) { return x.staffId; }))) return;
      out.ctOnly.push(r);
    });
    var byStart = function (a, b) { return a.start < b.start ? -1 : a.start > b.start ? 1 : a.id < b.id ? -1 : 1; };
    out.lmOnly.sort(byStart); out.ctOnly.sort(byStart);
    out.n = out.lmOnly.length + out.ctOnly.length + out.unmatched;
    return out;
  }

  /** What the robot stores (leaveCheck/result): codes, ids and dates only, each list capped. ctDay: the day of Church & Trellis's list. */
  function record(cmp, today, atIso, ctDay) {
    return {
      day: today, ctDay: day(ctDay) || today, at: String(atIso || ''), n: Math.max(0, cmp.n | 0),
      lmOnly: cmp.lmOnly.slice(0, MAX).map(function (r) { return [code(r.id), code(r.staffId), code(r.type, 20), r.start, r.end, r.status].join('|'); }),
      ctOnly: cmp.ctOnly.slice(0, MAX).map(function (r) { return code(r.id); }),
      lmStaffOut: cmp.lmStaffOut.slice(0, MAX_STAFF).map(function (x) { return code(x); }),
      ctStaffOut: cmp.ctStaffOut.slice(0, MAX_STAFF).map(function (x) { return code(x); })
    };
  }
  /** The stored result, read back for the screen: lmOnly as { id, staffId, type, start, end, status }. */
  function read(res) {
    var r = res || {};
    return {
      day: day(r.day), ctDay: day(r.ctDay), at: String(r.at || ''), n: +r.n || 0,
      lmOnly: (r.lmOnly || []).map(function (s) { var p = String(s).split('|'); return { id: p[0] || '', staffId: p[1] || '', type: p[2] || '', start: p[3] || '', end: p[4] || '', status: p[5] || '' }; }),
      ctOnly: (r.ctOnly || []).map(String), lmStaffOut: (r.lmStaffOut || []).map(String), ctStaffOut: (r.ctStaffOut || []).map(String)
    };
  }
  /** Is the stored result recent enough to tell anyone about (the robot ran in the last FRESH_DAYS days)? */
  function fresh(res, today) { var d = day(res && res.day); return !!d && d >= addDays(today, -FRESH_DAYS) && d <= today; }
  /** How many bookings to tell about now (0 when there is no recent result). */
  function count(res, today) { return fresh(res, today) ? (+res.n || 0) : 0; }
  /** Has the robot stopped? A result that is FRESH_DAYS or more days old (Administrators get a To do line). */
  function stale(res, today) { var d = day(res && res.day); return !!d && d <= addDays(today, -FRESH_DAYS); }
  /** Is Church & Trellis's list too old to compare against (more than FRESH_DAYS days, by its day)? Also when it has no day. */
  function openStale(ctDay, today) { var d = day(ctDay); return !d || d < addDays(today, -FRESH_DAYS); }

  /** How many days old Church & Trellis's list is, by its day (0 = today; -1 when it has no day, or one still to come). */
  function openAge(ctDay, today) { var d = day(ctDay); return d && d <= today ? Math.round((Date.parse(today) - Date.parse(d)) / 864e5) : -1; }
  /** Is the robot's email that it is waiting due today? On the first day the list is too old to compare (FRESH_DAYS + 1 days) and every
   *  7th day after that (11, 18 …). Never while the list is fresh enough, or has no day. */
  function waitMail(ctDay, today) { var n = openAge(ctDay, today) - FRESH_DAYS - 1; return n >= 0 && n % 7 === 0; }

  /**
   * What Administrators' apps keep for the robot (leaveCheck/card): { staff: [{ id, email }] – everyone with staff details and an email,
   * to match Leave Manager's Staff tab; tell: [{ id, email }] – every Administrator and the Rector who has an email and hasn't left or
   * died }. people: People as an Administrator's app holds them; rectorId: settings.seniorPastorId. Sorted, so it only changes when they do.
   */
  function card(people, rectorId) {
    var gone = function (p) { return !p || p.active === false || !!p.binnedAt || !!p.mergedInto || p.category === 'Deceased' || p.category === 'Former member'; };
    var byId = function (a, b) { return a.id < b.id ? -1 : a.id > b.id ? 1 : 0; };
    var staff = [], tell = [];
    (people || []).forEach(function (p) {
      var e = norm(p && p.email); if (!p || !p.id || !e) return;
      if (p.staff && !p.binnedAt && !p.mergedInto) staff.push({ id: p.id, email: e });
      if (!gone(p) && (p.appRole === 'admin' || (rectorId && p.id === rectorId))) tell.push({ id: p.id, email: e });
    });
    return { staff: staff.sort(byId), tell: tell.sort(byId) };
  }

  return { PENDING_DAYS: PENDING_DAYS, FRESH_DAYS: FRESH_DAYS, MAX: MAX, OPEN_MAX: OPEN_MAX, OPEN: OPEN, flaggable: flaggable, slim: slim, compare: compare, record: record, read: read,
    fresh: fresh, count: count, stale: stale, openStale: openStale, openAge: openAge, waitMail: waitMail, openList: openList, readOpen: readOpen, churchDay: churchDay, card: card, code: code, addDays: addDays };
})();
if (typeof module !== 'undefined') module.exports = LeaveCheck;
