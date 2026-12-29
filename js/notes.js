/*
 * Church & Trellis – notes a phone works out for itself (one shape for notes, step 2a; docs/architecture/handover/one-shape-notes-design.md).
 * Pure: nothing here reads or writes the database. Tested: tests/notes.test.js.
 *
 * A note is something the app writes for a part of the app ("you are serving soon", "your spend is approved"). Where the reader's own
 * phone already holds the record a note is about, the phone makes the note itself and Messages shows it like any other. Each note
 * here has exactly the shape and the id the stored note has had (so a stored copy and a worked-out one are shown once: the stored one
 * wins), plus local: true. The owner's answers of 17 Dec 2026:
 *   - own roster reminders (soon, please answer, tomorrow) and a leader's "still to answer" – Remind.toWrite / message, leaderNotices /
 *     notice, as if nothing were stored yet (so only the latest one due for each service day);
 *   - own event reminders, 3 days and 1 day before – Events.toRemind / reminder;
 *   - the two Office notices, for Administrators and Pastors only: one for each Church Partner application that is waiting and each
 *     request to join a Midweek Group that is waiting. The words are the app's own, made from the person's name in the reader's
 *     language – never a title or body anyone sent. Ids: on_partnerApp_<application> and on_lifeAsk_<request>_<when it was made>;
 *   - asking to join a team (or to form one; the owner's Q2): for the church office, the department's leaders and the team's own leader,
 *     from each waiting request (serveOffers kind 'team'). Id ta_<request>_<reader>. Never stored: the request is the record;
 *   - Petty cash: for each entry and wallet on the phone, the notes Petty.notices sends to this person, decided from how the entry
 *     stands now. A "waiting", "transfer" or "second approval" note shows until it is dealt with; "approved", "sent back" and "paid back"
 *     for 14 days after the decision; "wallet low" while the wallet is low, once (id petty_<wallet>_low_<person>, no step number).
 *   - scheduled positions that no longer match (step B1b): for the church office, one note for each person and position when someone stopped,
 *     dropped a service or took a break – how many draft places this device cleared (Store.clearDrafts keeps that count for 14 days) and how
 *     many published ones stay. "stopped" only with the person's own record of a stop, "was taken off" only with the office's own record of it
 *     (byOffice), else "no longer serves". Id um_<person>_<position>_<why>_<the last date>_<reader>; never stored. When the person themselves stopped (step 11b:
 *     Store's record of a stop) there is a line also with no places, for 30 days, and its id is the stop's own, so it stays one line, and stays
 *     deleted, however the counts change;
 *   - someone who was made a department leader: on their own phone only, once for each appointment, from leadSince on the department (written
 *     with the appointment, Store.setTeamLeaders); for 30 days, or until they lead it no more. Someone who led it before has no leadSince, so no
 *     note. Id nl_<department>_<when they were chosen>_<reader>; never stored;
 *   - the Leave Manager check (robot/leave-check.js; js/leave-check.js): for Administrators and the Rector, one note while the robot's
 *     last result (from the last 3 days) has bookings that don't match – a count only, never a name, a date or a kind of leave.
 *     Id lc_<the day it ran>_<reader>; never stored (the robot writes no message).
 *   - answers to prayer (prayer-cards-office-design.md 11): in June and December, for the one who wrote the church's prayer card (else the
 *     Senior Pastor, else the Administrators – Store.cardReviewAsked decides), one note until the church has looked back on its prayer
 *     points. Never a prayer point or a name in it. Id pc_review_<yyyymm>_<reader>; never stored. Held back by Coffee.REVIEW_LIVE;
 *   - serving together (serving-together-privacy-design.md 5): for a person named in a together group, who asked and that they can leave
 *     (id sw_<group>_<reader>); for the church office, someone named who can't be told in the app (swo_<group>_<person>_<reader>), and that
 *     a private request waits, naming nobody (ap_<reader>). None is made while TOGETHER_LIVE is false: step S4 switches it on with the
 *     screens, so no note points to a button that isn't there. Never stored;
 *   - two people who swapped dates (step 19): on the church office's phones only, as they alone hold the Keep apart groups – a red note when the
 *     swap put someone at a service with somebody they should be kept apart from. Worked out from the places themselves (swapped) and
 *     RosterCore.check, so also when the request was replaced or deleted; it goes by itself once one of them is moved. Id dsx_<the place>_<who took
 *     it>_<reader>; never stored. And for the person who asked, that the other one can't swap (nos on their own request: the database lets nobody
 *     answer no with a message there, and an app from before swapping could send a wrong one). Id dsn_<the place>_<who was asked>_<when they were
 *     asked>_<reader>, until they ask again or the date has passed; never stored, so it brings no notification on the phone;
 *   - a notice on the Community board or a listing in the Marketplace that has ended (js/community.js): for its poster only, for 14 days or
 *     until it is put up again or taken down. js/community-ui.js hands over the reader's own ones (provide), and nothing while the part is off.
 *     Id ce_<part>_<notice>_<when it ended>_<reader>, so ending a second time makes a new note. Never stored;
 *   - a service's plan (Service plan; js/order.js): for someone on the roster of that service, from 7 days before until it starts: that the plan is
 *     ready (id os_<service>), what was told since, one note for each time (os_<service>_<when>), and for a reader who has the button
 *     "I've practised it" and hasn't tapped it, 2 days before, one question (osr_<their scheduled position>). Nothing for a draft, a cancelled
 *     service or someone who said no. js/mod-messages.js hands over the data (provide), and nothing while the part is off. Never stored;
 * Nothing is worked out for a record the phone does not hold, so nobody sees a note about a record they may not see.
 * Read or not, and hidden, are kept on the device by Store (js/store.js workedOut); a worked-out note cannot be deleted.
 * POPIA: nothing new is kept anywhere – these notes are made from records the reader may already see.
 */
var Notes = (function () {
  'use strict';
  var DAY = 864e5, SHOW_DAYS = 14, LEAD_DAYS = 30;
  function lib(name, file) { return typeof window !== 'undefined' && window[name] ? window[name] : typeof globalThis !== 'undefined' && globalThis[name] ? globalThis[name] : require(file); }
  function R() { return lib('Remind', './remind.js'); }
  function E() { return lib('Events', './events.js'); }
  function P() { return lib('Petty', './petty.js'); }
  function C() { return lib('Community', './community.js'); }
  function M() { return lib('Msg', './messages.js'); }
  function O() { return lib('Order', './order.js'); }
  function RC() { return lib('RosterCore', './roster.js'); }
  function fill(s, v) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return v && v[k] !== undefined ? v[k] : m; }); }
  function byId(list) { var m = {}; (list || []).forEach(function (x) { if (x && x.id) m[x.id] = x; }); return m; }
  /** A time as the app stores it: 'yyyy-mm-dd HH:MM' (UTC). */
  function stamp(ms) { return new Date(ms).toISOString().slice(0, 16).replace('T', ' '); }
  function local(m, ms) { m.local = true; m.createdAt = stamp(ms); m.updatedAt = m.createdAt; return m; }
  function digits(x) { return String(x || '').replace(/[^0-9]/g, ''); }

  /* ---------- own roster reminders and a leader's "still to answer" ---------- */
  /**
   * d = { me, ids (this sign-in's people), name (the reader's name), turns (published), services, periods, teams, positions, away
   * (their own dates away), cfg (rosterConfig/main), rosterTeam, offsetMin, dayWords: fn({ kind, date, turns }) → the day-before words }.
   */
  function roster(d, now) {
    var Rm = R(), out = [], svcs = byId(d.services), months = byId(d.periods), turns = byId(d.turns), s = Rm.settings(d.cfg);
    if (!d.me || !s.remindOn) return out;
    Rm.toWrite(d.me, { turns: d.turns, services: d.services, periods: d.periods, away: d.away, cfg: d.cfg, offsetMin: d.offsetMin }, now, []).forEach(function (x) {
      var at = now;
      x.turns.forEach(function (t) {
        var p = Rm.plan(t, { svc: svcs[t.serviceId], period: months[t.periodId], away: d.away, cfg: d.cfg, offsetMin: d.offsetMin }, now).filter(function (y) { return y.kind === x.kind; })[0];
        if (p && p.at < at) at = p.at;
      });
      out.push(local(Rm.message(x, d.me, d.name, x.kind === 'day' && d.dayWords ? d.dayWords(x) : ''), at));
    });
    Rm.leaderNotices(d.ids && d.ids.length ? d.ids : [d.me], { turns: d.turns, services: d.services, teams: d.teams, positions: d.positions, cfg: d.cfg, rosterTeam: d.rosterTeam, offsetMin: d.offsetMin }, now, []).forEach(function (n) {
      var at = now;
      n.turns.forEach(function (id) {
        var t = turns[id], svc = t && svcs[t.serviceId]; if (!svc) return;
        var m = Rm.moments(svc, s, d.offsetMin), when = Rm.outOfQuiet(m.last > m.first ? m.last : m.first, s, d.offsetMin);
        if (when < at) at = when;
      });
      out.push(local(Rm.notice(n, d.me, d.name), at));
    });
    return out;
  }

  /* ---------- own event reminders ---------- */
  /** d = { me, events, signups, T (the reader's words), fmtDate }. Its words are made as at the moment it became due (or when they
   *  signed up, if later), so they do not change while it is shown. */
  function events(d, now) {
    var Ev = E(), Rm = R(), out = [];
    if (!d.me) return out;
    Ev.toRemind(d.events, d.signups, d.me, [], now).forEach(function (x) {
      var e = x.event, su = Ev.mine(d.signups, e.id, d.me), at = Ev.startOf({ date: e.date, time: '00:00' }) - x.r * DAY, joined = Rm.msOf(su && su.createdAt);
      if (joined > at) at = joined;
      if (!(at <= now)) at = now;
      out.push(local(Ev.reminder(e, d.me, x.r, at, d.T || fill, d.fmtDate), at));
    });
    return out;
  }

  /* ---------- the two Office notices (Administrators and Pastors) ---------- */
  /** The id of an Office notice, made from the request it is about (so the asker's app writes it once, and a new request after an
   *  answered one gets its own). */
  function officeId(about, rec) { return 'on_' + about + '_' + rec.id + (about === 'lifeAsk' ? '_' + digits(rec.createdAt) : ''); }
  /** d = { me, manager (an Administrator or a Pastor), partnerApps, lifeAsks, groups (Midweek Groups), nameOf: fn(personId) → their
   *  name as this phone knows it, T }. */
  function office(d, now) {
    var Ms = M(), Rm = R(), T = d.T || fill, out = [], groups = byId(d.groups);
    if (!d.me || !d.manager) return out;
    var add = function (about, rec, name, title, body) {
      if (!rec || !rec.id || !rec.personId || rec.personId === d.me) return;
      var m = Ms.officeNotice(about, { id: rec.personId, firstName: name, lastName: '' }, title, body);
      if (m.error) return;
      m.id = officeId(about, rec);
      out.push(local(m, Rm.msOf(rec.createdAt) || now));
    };
    (d.partnerApps || []).filter(function (a) { return a && a.status === 'waiting'; }).forEach(function (a) {
      var name = (d.nameOf && d.nameOf(a.personId)) || T('Someone');
      add('partnerApp', a, name, T('Partnership application'), T('{name} has applied to become a Church Partner.', { name: name }));
    });
    (d.lifeAsks || []).filter(function (a) { return a && a.status === 'asked'; }).forEach(function (a) {
      var name = (d.nameOf && d.nameOf(a.personId)) || String(a.name || '') || T('Someone'), g = groups[a.groupId];
      add('lifeAsk', a, name, T('Asking to join a group'), T('{name} asked to join {group}', { name: name, group: g ? g.name || '' : '' }));
    });
    return out;
  }

  /* ---------- asking to join a team (teams-design.md 13.1) ---------- */
  /** The id of the note about a request to join a team, for one reader. */
  function teamAskId(offer, me) { return 'ta_' + offer.id + '_' + me; }
  /**
   * "{name} asks to join {team}" (or to form a new team), from each waiting request (serveOffers kind 'team') this phone holds, for the
   * church office, the department's leaders and the team's own leader – never for the asker. d = { me, ids (this sign-in's people),
   * office (the church office), teams (departments), offers, nameOf: fn(personId), T }.
   */
  function teamAsks(d, now) {
    var Rm = R(), T = d.T || fill, out = [], ids = d.ids && d.ids.length ? d.ids : [d.me], depts = byId(d.teams);
    if (!d.me) return out;
    (d.offers || []).filter(function (o) { return o && o.id && o.kind === 'team' && o.status === 'waiting' && ids.indexOf(o.personId) < 0; }).forEach(function (o) {
      var dept = depts[o.teamId] || {}, leads = (dept.leaderIds || []).some(function (x) { return ids.indexOf(x) >= 0; });
      if (!d.office && !leads && ids.indexOf(o.leadId) < 0) return;
      var name = (d.nameOf && d.nameOf(o.personId)) || T('Someone'), team = (dept.lineupNames || {})[o.lineupId] || '';
      out.push(local({ id: teamAskId(o, d.me), kind: 'direct', groupId: '', audience: '', about: 'teamAsk', aboutId: o.id, title: T('Asking to join a team'),
        body: o.lineupId ? T('{name} asks to join {team}', { name: name, team: team }) : T('{name} asks to form a new team in {department}', { name: name, department: dept.name || '' }),
        fromId: o.personId, fromName: name, to: [d.me], deliveredBy: [o.personId], readBy: [o.personId] }, Rm.msOf(o.createdAt) || now));
    });
    return out;
  }

  /* ---------- people who may be overcommitted (step T8c) ---------- */
  function overId(ym, me) { return 'oc_' + digits(ym) + '_' + me; }
  /**
   * For the church office and a department's leaders: one note for the first coming month with people who may be overcommitted
   * (a conflict, or more than one service on a day without their yes). d = { me, ym, month (as it is read), n, T, TN }. Counts only,
   * never names; the roster is where they are. Id oc_<month>_<reader>; never stored.
   */
  function over(d, now) {
    var Rm = R(), T = d.T || fill, TN = d.TN || function (one, many, n, v) { return fill(n === 1 ? one : many, v); };
    if (!d.me || !d.ym || !(d.n > 0)) return [];
    return [local({ id: overId(d.ym, d.me), kind: 'direct', groupId: '', audience: '', about: 'overcommitted', aboutId: d.ym, title: T('May be overcommitted'),
      body: TN('{n} person may be overcommitted on the {month} roster', '{n} people may be overcommitted on the {month} roster', d.n, { n: d.n, month: d.month || d.ym }),
      fromId: 'robot', fromName: '', to: [d.me], deliveredBy: ['robot'], readBy: ['robot'] }, now)];
  }
  /* ---------- the Leave Manager check ---------- */
  function leaveCheckId(dayIso, me) { return 'lc_' + digits(dayIso) + '_' + me; }
  /** d = { me, n (bookings that don't match), day (the day the robot ran), at (when, ISO), T, TN }. Counts only; Leave → Leave Manager check says which. */
  function leaveCheck(d, now) {
    var T = d.T || fill, TN = d.TN || function (one, many, n, v) { return fill(n === 1 ? one : many, v); };
    if (!d.me || !d.day || !(d.n > 0)) return [];
    return [local({ id: leaveCheckId(d.day, d.me), kind: 'direct', groupId: '', audience: '', about: 'leaveCheck', aboutId: d.day, title: T('Leave Manager check'),
      body: TN('{n} leave booking doesn’t match between Leave Manager and Church & Trellis', '{n} leave bookings don’t match between Leave Manager and Church & Trellis', d.n, { n: d.n }),
      fromId: 'robot', fromName: '', to: [d.me], deliveredBy: ['robot'], readBy: ['robot'] }, Date.parse(d.at || '') || now)];
  }
  /* ---------- a notice or a listing that has ended (Community board, Marketplace) ---------- */
  function endedId(part, x, me) { return 'ce_' + part + '_' + x.id + '_' + (+x.endsAt || 0) + '_' + me; }
  /** d = { me, board, market (the notices and listings on this phone; only the reader's own count), T, fmtDate: fn(ms) → a date in words }.
   *  One note each, dated when it ended, for 14 days (Community.TOLD). */
  function ended(d, now) {
    var Cm = C(), T = d.T || fill, day = d.fmtDate || function (ms) { return new Date(ms).toISOString().slice(0, 10); }; if (!d.me) return [];
    var make = function (part) {
      return Cm.endedLately(d[part], { id: d.me }, now).map(function (x) {
        var v = { title: x.title, date: day(Cm.goneAt(x)) };
        return local({ id: endedId(part, x, d.me), kind: 'direct', groupId: '', audience: '', about: part + 'Ended', aboutId: x.id, title: part === 'market' ? T('Your listing has ended') : T('Your notice has ended'),
          body: part === 'market' ? T('“{title}” is no longer in the Marketplace. You can put it up again under My listings. It will be deleted on {date}.', v) : T('“{title}” is no longer on the Community board. You can put it up again under My notices. It will be deleted on {date}.', v),
          fromId: 'robot', fromName: '', to: [d.me], deliveredBy: ['robot'], readBy: ['robot'] }, +x.endsAt);
      });
    };
    return make('board').concat(make('market'));
  }
  /* ---------- the plan of a service I am serving at (Service plan) ---------- */
  var PLAN_DAYS = 7, READ_DAYS = 2;
  function planId(serviceId, at) { return 'os_' + serviceId + (at ? '_' + at : ''); }
  function readingId(turnId) { return 'osr_' + turnId; }
  /**
   * d = { me, turns (scheduled positions), services, positions, teams, publish, leads (js/order.js mayTick), remind (are reminders on: without them
   * nobody is asked whether they practised), names: fn(service) → what Order.words asks for, T, fmtDate, offsetMin }.
   * What was told in one go (Tell the people serving) is one note, a line for each change; not to the person who told it.
   */
  function order(d, now) {
    var Od = O(), Rm = R(), Rc = RC(), T = d.T || fill, day = d.fmtDate || function (x) { return x; }, out = [], mine = {};
    if (!d.me) return out;
    (d.turns || []).forEach(function (a) { if (a && a.personId === d.me && a.status !== 'declined' && !Rc.isDraft(a)) (mine[a.serviceId] = mine[a.serviceId] || []).push(a); });
    (d.services || []).forEach(function (s) {
      if (!s || !Object.prototype.hasOwnProperty.call(mine, s.id) || Rc.isCancelled(s) || Od.state(s) !== 'ready') return;
      var start = Rm.startOf(s, d.offsetMin); if (!start || now >= start) return;
      var before = function (n) { return Rm.at(Rm.addDays(s.date, -n), '00:00', d.offsetMin); }, from = before(PLAN_DAYS), ask = before(READ_DAYS), sent = Rm.msOf(s.orderOk.at); if (now < from) return;
      var v = { day: day(s.date), time: s.time || '' }, items = Od.clean(s.order);
      var add = function (id, title, body, at) {
        out.push(local({ id: id, kind: 'direct', groupId: '', audience: '', about: 'order', aboutId: s.id, title: title, body: body,
          fromId: 'robot', fromName: '', to: [d.me], deliveredBy: ['robot'], readBy: ['robot'] }, Math.min(at, now)));
      };
      add(planId(s.id), T('Service plan'), T('The plan for {day} {time} is ready', v), Math.max(sent, from));
      var told = {}, names = d.names && d.names(s);
      (Array.isArray(s.orderLog) ? s.orderLog : []).forEach(function (c) {
        var at = c && Rm.msOf(c.at), words = at && c.by !== d.me ? Od.words(c, items, names) : ''; if (!words) return;
        (told[at] = told[at] || []).push(words);
      });
      Object.keys(told).forEach(function (at) { add(planId(s.id, at), T('The plan for {day} {time} has changed', v), told[at].join('\n'), Math.max(+at, from)); });
      if (d.remind === false || now < ask) return;
      mine[s.id].forEach(function (a) {
        var refs = items.filter(function (x) { return Od.mayTick(a, x, s, d) && !Od.practised(a, x); }).map(function (x) { return x.ref; });
        if (refs.length) add(readingId(a.id), T('Your reading on {day}', v), T('Have you practised {ref}?', { ref: refs.join(', ') }), Math.max(sent, ask));
      });
    });
    return out;
  }
  /* ---------- answers to prayer (June and December) ---------- */
  function cardReviewId(round, me) { return 'pc_review_' + digits(round) + '_' + me; }
  /** d = { me, round ('yyyy-mm', the round this person is asked about – Store.cardReviewAsked), T }. Dated the 1st of that month. */
  function cardReview(d, now) {
    var T = d.T || fill; if (!d.me || !/^\d{4}-\d{2}$/.test(d.round || '')) return [];
    return [local({ id: cardReviewId(d.round, d.me), kind: 'direct', groupId: '', audience: '', about: 'cardReview', aboutId: d.round, title: T('Answers to prayer'),
      body: T('Look back at your church’s prayer points from the last six months. Were any of them answered?'),
      fromId: 'robot', fromName: '', to: [d.me], deliveredBy: ['robot'], readBy: ['robot'] }, Math.min(Date.parse(d.round + '-01T00:00:00Z'), now))];
  }
  /* ---------- scheduled positions that no longer match (step B1b) ---------- */
  function unmatchedId(x, me) { if (x.stop) return 'um_' + x.personId + '_' + x.positionId + '_' + x.stop + '_' + me; return 'um_' + x.personId + '_' + x.positionId + '_' + x.why + '_' + (x.last ? digits(x.last) : 'c' + Math.floor((x.at || 0) / DAY)) + '_' + me; }
  /** "Thandi Mokoena stopped serving as Reader · 2 draft places cleared · 1 published place stays until they say they can't make it". */
  function unmatchedText(x, d) {
    var T = d.T || fill, TN = d.TN || function (one, many, n, v) { return fill(n === 1 ? one : many, v); };
    var v = { name: (d.nameOf && d.nameOf(x.personId)) || T('Someone'), position: (d.posName && d.posName(x.positionId)) || '', services: d.slotNames ? d.slotNames(x.slots || []).join(', ') : (x.slots || []).join(', ') };
    var parts = [x.why === 'stopped' ? (!x.stop ? T('{name} no longer serves as {position}', v) : x.byOffice ? T('{name} was taken off {position}', v) : T('{name} stopped serving as {position}', v)) : x.why === 'break' ? T('{name} is taking a break from {position}', v) : T('{name} no longer serves as {position} at {services}', v)];
    if (x.cleared) parts.push(TN('{n} draft place cleared', '{n} draft places cleared', x.cleared, { n: x.cleared }));
    if (x.stay) parts.push(TN('{n} published place stays until they say they can’t make it', '{n} published places stay until they say they can’t make it', x.stay, { n: x.stay }));
    if (x.look) parts.push(TN('{n} draft place to look at', '{n} draft places to look at', x.look, { n: x.look }));
    return parts.length > 1 || x.why !== 'stopped' ? parts.join(' · ') : parts[0] + '.';
  }
  /**
   * For the church office: one note for each person and position whose coming scheduled positions no longer match, because they stopped,
   * dropped a service or took a break. d = { me, items (Store.unmatched: { personId, positionId, why, slots, cleared, stay, look, at, last, stop, byOffice }),
   * nameOf, posName, slotNames: fn(ids) → words, T, TN }. Worked out on the phone, never stored; at most 30. A note goes when its places do.
   * Someone who stopped and has no places: about 'stopped', only that they did (Store.unmatched keeps it for 30 days).
   */
  function unmatched(d, now) {
    var T = d.T || fill; if (!d.me) return [];
    return (d.items || []).slice(0, 30).map(function (x) {
      var only = !!x.stop && !x.byOffice && !x.cleared && !x.stay && !x.look;
      return local({ id: unmatchedId(x, d.me), kind: 'direct', groupId: '', audience: '', about: only ? 'stopped' : 'unmatched', aboutId: x.personId + '_' + x.positionId, title: only ? T('Someone stopped serving') : T('Places that no longer match'),
        body: unmatchedText(x, d), fromId: 'robot', fromName: '', to: [d.me], deliveredBy: ['robot'], readBy: ['robot'] }, x.at || now);
    });
  }
  /* ---------- someone who was made a department leader ---------- */
  function newLeaderId(team, at, me) { return 'nl_' + team.id + '_' + digits(at) + '_' + me; }
  /** d = { me, teams (departments, with leadSince: { person id: when they were chosen }), T }. What a leader does is said from the department as it is now. */
  function newLeader(d, now) {
    var T = d.T || fill; if (!d.me) return [];
    return (d.teams || []).filter(function (t) {
      var at = t && (t.leaderIds || []).indexOf(d.me) >= 0 ? R().msOf((t.leadSince || {})[d.me]) : 0;
      return !!at && now - at < LEAD_DAYS * DAY;
    }).map(function (t) {
      var v = { department: t.name || '' }, at = t.leadSince[d.me];
      return local({ id: newLeaderId(t, at, d.me), kind: 'direct', groupId: '', audience: '', about: 'newLeader', aboutId: t.id, title: T('You are now a leader of {department}.', v),
        body: t.rosteredBy === 'leaders' ? T('You make the {department} roster and mark it ready; the church office publishes it.', v) : T('The church office makes the {department} roster; you see who is serving, and answer people who ask to join.', v),
        fromId: 'robot', fromName: '', to: [d.me], deliveredBy: ['robot'], readBy: ['robot'] }, Math.min(R().msOf(at), now));
    });
  }
  /* ---------- serving together, and private requests (serving-together-privacy-design.md 4.3, 5.1, 5.3) ---------- */
  /* The switch is Notes.TOGETHER_LIVE, at the end of this file: off until the screens with "Leave this group" and the private requests exist
   * (step S4 sets it to true). Read each time, so a test can switch it. */
  var ASK_DAYS = 30;
  function togetherId(g, me) { return 'sw_' + g.id + '_' + me; }
  function cantTellId(g, pid, me) { return 'swo_' + g.id + '_' + pid + '_' + me; }
  function apartAskId(me) { return 'ap_' + me; }
  /** When this group was asked for, in ms – 0 when it was more than 30 days ago, or it doesn't say who asked (a group from before that was kept). */
  function askedMs(g, now) {
    if (!g || g.kind !== 'together' || !g.byId || !/^\d{4}-\d\d-\d\d$/.test(g.askedAt || '')) return 0;
    var day = Date.parse(g.askedAt + 'T00:00:00Z'), made = R().msOf(g.createdAt);
    if (now - day > ASK_DAYS * DAY || day - now > DAY) return 0;
    return Math.min(made && String(g.createdAt).slice(0, 10) === g.askedAt ? made : day, now);
  }
  /** Did the church office set this group up for others? The asker isn't in it, and is the office (someone who asked and has left since is neither). */
  function setByOffice(g, d) { var o = d.officeIds || []; return (g.memberIds || []).indexOf(g.byId) < 0 && (!o.length || o.indexOf(g.byId) >= 0); }
  /**
   * For a person named in a together group asked for in the last 30 days, unless they asked: who asked, and that they can leave.
   * d = { me, office, officeIds (settings.rosterOffice), groups (together groups on this phone), waiting ([{ createdAt }]: private requests,
   * the church office only), personOf: fn(id) → their record on this phone, nameOf: fn(id), T }.
   */
  function together(d, now) {
    var T = d.T || fill, out = [], me = d.me; if (!Notes.TOGETHER_LIVE || !me) return out;
    (d.groups || []).forEach(function (g) {
      var at = askedMs(g, now), ids = (g && g.memberIds) || []; if (!at || ids.indexOf(me) < 0 || g.byId === me) return;
      var office = setByOffice(g, d); if (!office && ids.indexOf(g.byId) < 0) return;   // the person who asked has left the group
      var asker = g.byName || (d.nameOf && d.nameOf(g.byId)) || T('Someone'), how = T(g.strength === 'must' ? 'Always together' : 'Together when possible');
      var others = ids.filter(function (x) { return x !== me && (office || x !== g.byId); }).map(function (x) { return d.nameOf ? d.nameOf(x) : ''; }).filter(Boolean).join(', ');   // someone this phone has no name for is left out
      var end = T('If you would rather not, open Me → Serving and tap {button}.', { button: T('Leave this group') });
      out.push(local({ id: togetherId(g, me), kind: 'direct', groupId: '', audience: '', about: 'together', aboutId: g.id,
        title: office ? T('Serving together') : T('{asker} would like to serve with you', { asker: asker }),
        body: (office ? T('The church office has put you in a serving group with {names}.', { names: others || T('Someone') })
          : (others ? T('{asker} asked to serve at the same service as you and {others}: {how}.', { asker: asker, others: others, how: how }) : T('{asker} asked to serve at the same service as you: {how}.', { asker: asker, how: how }))
            + ' ' + T('The roster will keep you together from now on.')) + ' ' + end,
        fromId: office ? 'robot' : g.byId, fromName: office ? '' : asker, to: [me], deliveredBy: [office ? 'robot' : g.byId], readBy: [office ? 'robot' : g.byId] }, at));
    });
    return out;
  }
  /** Can this person be told in the app? Not a child, nor someone who has no sign-in yet (their record says so to the church office's phones). */
  function canTell(p) { return !!p && p.familyRole !== 'child' && p.active !== false && !!p.appRole && p.appRole !== 'none'; }
  /** For the church office: someone a volunteer asked to serve with, in the last 30 days, who can't be told in the app. */
  function cantTell(d, now) {
    var T = d.T || fill, out = []; if (!Notes.TOGETHER_LIVE || !d.me || !d.office) return out;
    (d.groups || []).forEach(function (g) {
      var at = askedMs(g, now), ids = (g && g.memberIds) || []; if (!at || ids.indexOf(g.byId) < 0 || (d.officeIds || []).indexOf(g.byId) >= 0) return;   // the office itself asked: it knows
      ids.forEach(function (pid) {
        if (pid === g.byId || canTell(d.personOf && d.personOf(pid))) return;
        out.push(local({ id: cantTellId(g, pid, d.me), kind: 'direct', groupId: '', audience: '', about: 'togetherTell', aboutId: g.id, title: T('Serving together'),
          body: T('{asker} asked to serve with {name}. {name} can’t be told in the app. Please check with them or their family.', { asker: g.byName || T('Someone'), name: (d.nameOf && d.nameOf(pid)) || T('Someone') }),
          fromId: 'robot', fromName: '', to: [d.me], deliveredBy: ['robot'], readBy: ['robot'] }, at));
      });
    });
    return out;
  }
  /** For the church office: a private request waits. One note however many wait; it names nobody. */
  function apartAsks(d, now) {
    var T = d.T || fill, w = d.waiting || []; if (!Notes.TOGETHER_LIVE || !d.me || !d.office || !w.length) return [];
    var at = w.reduce(function (a, x) { var ms = R().msOf(x.createdAt) || now; return ms > a ? ms : a; }, 0);
    return [local({ id: apartAskId(d.me), kind: 'direct', groupId: '', audience: '', about: 'apartAsk', aboutId: '', title: T('Private request'), body: T('A private request about serving is waiting.'),
      fromId: 'robot', fromName: '', to: [d.me], deliveredBy: ['robot'], readBy: ['robot'] }, Math.min(at, now))];
  }
  /* ---------- two people swapped dates (step 19; js/roster.js swapDates) ---------- */
  function swapApartId(turnId, who, me) { return 'dsx_' + turnId + '_' + who + '_' + me; }
  function swapNoId(turnId, who, at, me) { return 'dsn_' + turnId + '_' + who + '_' + digits(at) + '_' + me; }
  /**
   * For the person who asked to swap: the other one can't. d = { me, today, asks (serveSwaps), assignments, services, T, line: fn(place) → "Welcome ·
   * Sun 7 Feb, 10:00 · Morning service" }. While their own place is still theirs and to come, and until they ask again. Never a reason: nobody has one.
   */
  function swapNo(d, now) {
    var T = d.T || fill, turn = byId(d.assignments), svc = byId(d.services); if (!d.me) return [];
    return (d.asks || []).filter(function (q) {
      var a = q && turn[q.id], s = a && svc[a.serviceId], to = RC().swapTo(q);
      return !!q && !!q.swap && q.status === 'asked' && q.fromId === d.me && (q.nos || []).indexOf(to) >= 0 && !!a && a.personId === d.me && !!s && !s.cancelled && s.date >= d.today;
    }).map(function (q) {
      var name = { name: q.toName || T('Someone') };
      return local({ id: swapNoId(q.id, RC().swapTo(q), q.createdAt, d.me), kind: 'direct', groupId: '', audience: '', about: 'swapNo', aboutId: q.id, title: T('{name} can’t swap', name),
        body: T('{name} can’t swap dates with you. You still have:', name) + '\n\n' + (d.line ? d.line(turn[q.id]) : ''), fromId: 'robot', fromName: '', to: [d.me], deliveredBy: ['robot'], readBy: ['robot'] }, R().msOf(q.updatedAt) || now);
    });
  }
  /**
   * For the church office: a swap put someone at a service with somebody they should be kept apart from. Nobody could know at the moment of
   * the swap: only these phones hold the Keep apart groups. d = { me, today, asks (serveSwaps), assignments, services, positions, people, groups
   * (Keep apart groups), nameOf, T, fmtDate }. One note for each of the two places, while it is so and the service is still to come; level 'bad': shown in
   * red. aboutId: the place.
   * Two people swapped where a place says so (swapped: the place given for it), whatever has become of the request since: the one who has the place
   * now may have started another ask over it, or the one who asked may have deleted it. While the request is there it says who the two were, so a place
   * that has gone to someone else since is left out.
   */
  function swapApart(d, now) {
    var T = d.T || fill, out = [], turn = byId(d.assignments), svc = byId(d.services), ask = byId(d.asks), here = byId(d.people), pairs = {}, made = {}; if (!d.me) return out;
    var nameOf = function (id) { return (here[id] && (d.nameOf ? d.nameOf(id) : RC().fullName(here[id]))) || T('Someone'); };
    (d.assignments || []).forEach(function (y) {
      if (!y.swapped) return; var x = turn[y.swapped], q = ask[y.swapped];   // q, when it is not this swap's own: one made since by the person who took the place
      var who = q ? q.fromId : x ? x.personId : ''; if (who) pairs[y.swapped + '|' + y.id] = { x: y.swapped, y: y.id, to: who, from: y.personId, at: y.updatedAt };
    });
    (d.asks || []).forEach(function (q) {
      if (q && q.swap && q.status === 'taken') pairs[q.id + '|' + q.swap] = { x: q.id, y: q.swap, to: q.toId, from: q.fromId, toName: q.toName, fromName: q.fromName, at: q.updatedAt };
    });
    Object.keys(pairs).forEach(function (k) {
      var p = pairs[k];
      [[p.x, p.to], [p.y, p.from]].forEach(function (x) {
        var a = turn[x[0]], s = a && svc[a.serviceId], id = swapApartId(x[0], x[1], d.me); if (made[id] || !a || a.personId !== x[1] || a.status === 'declined' || !s || s.cancelled || s.date < d.today) return;
        var with1 = (d.groups || []).filter(function (g) { return g.kind === 'apart' && (g.memberIds || []).indexOf(x[1]) >= 0; }); if (!with1.length) return;
        var says = RC().check({ people: d.people, positions: d.positions, services: [s], assignments: d.assignments, groups: with1 }, [s.id]).filter(function (l) { return l.level === 'bad' && !l.personId; });
        if (!says.length) return;
        made[id] = 1;
        out.push(local({ id: id, kind: 'direct', groupId: '', audience: '', about: 'swapApart', aboutId: a.id, level: 'bad', title: T('Please check: two people to keep apart'),
          body: T('{name} and {other} have swapped dates. Please look at {date}:', { name: p.toName || nameOf(p.to), other: p.fromName || nameOf(p.from), date: d.fmtDate ? d.fmtDate(s.date) : s.date }) + '\n\n' + says.map(function (l) { return l.text; }).join('\n'),
          fromId: 'robot', fromName: '', to: [d.me], deliveredBy: ['robot'], readBy: ['robot'] }, R().msOf(p.at) || now));
      });
    });
    return out;
  }
  /**
   * What the reader's phone can add under the message that two people swapped: who may be overcommitted because of it. d: the engine's data as
   * that phone holds it; x and y: the two places as they are now. RosterCore.overcommitted decides; only what it did not say before the swap
   * counts. Returns [{ personId, why }], [] when nothing.
   */
  function swapOver(d, x, y) {
    if (!x || !y) return [];
    var was = Object.assign({}, d, { assignments: (d.assignments || []).map(function (a) { return a.id === x.id ? Object.assign({}, a, { personId: y.personId }) : a.id === y.id ? Object.assign({}, a, { personId: x.personId }) : a; }) });
    var now = RC().overcommitted(d), before = RC().overcommitted(was), here = byId(d.people), out = [];
    [x.personId, y.personId].forEach(function (id) {
      if (here[id]) (now[id] || []).filter(function (w) { return (before[id] || []).indexOf(w) < 0; }).forEach(function (w) { out.push({ personId: id, why: w }); });   // someone this phone knows nothing of is left out
    });
    return out;
  }
  /** Parts of the notes that only the screens can work out (what the Rosters part holds) are given here by name and called with noteData's answer. */
  var providers = {};
  function provide(name, fn) { providers[name] = fn; }

  /* ---------- Petty cash ---------- */
  function round(e) { return e && e.backNote ? digits(e.decidedAt) : ''; }
  function lowId(tinId, pid) { return 'petty_' + tinId + '_low_' + pid; }
  /**
   * d = { me, name (the reader's), entries, tins (those on the phone), settings, keepers, admins, council (person ids, as
   * js/mod-petty.js finds them), nameOf: fn(personId), T }. Returns { notes, lowSince: { tinId: the step after which its wallet went
   * low this time } } – Store uses lowSince to show a stored "wallet low" note in place of the worked-out one.
   */
  function petty(d, now) {
    var Pt = P(), Rm = R(), T = d.T || fill, me = d.me, out = [], since = {}, st = d.settings, tins = byId(d.tins);
    if (!me) return { notes: out, lowSince: since };
    var has = function (ids) { return (ids || []).indexOf(me) >= 0; };
    var but = function (ids, not) { return (ids || []).filter(function (x) { return x && not.indexOf(x) < 0; }); };
    var keepers = d.keepers || [], admins = d.admins || [], council = d.council || [];
    var fresh = function (e) { var ms = Rm.msOf(e.decidedAt); return !!ms && now - ms <= SHOW_DAYS * DAY; };
    var add = function (note, about, from, id, ms) {
      if (from && from === me) return;   // nobody is told about their own change
      var w = Pt.noteWords(note, about); if (!w) return;
      out.push(local({ id: id, kind: 'direct', groupId: '', audience: String(d.name || ''), about: 'petty', aboutId: about.id, petty: note,
        title: T(w.title).slice(0, 120), body: T('Open Petty cash to see it.'), fromId: from || '', fromName: from && d.nameOf ? String(d.nameOf(from) || '') : '',
        to: [me], deliveredBy: from ? [from] : [], readBy: from ? [from] : [] }, ms || now));
    };
    var made = function (e) { return Rm.msOf(e.updatedAt) || Rm.msOf(e.createdAt) || now; };
    (d.entries || []).forEach(function (e) {
      if (!e || !e.id) return;
      var tin = tins[e.tin] || null, over = Pt.level(st) < (e.amount || 0), id = function (note) { return Pt.noteId(e.id, note, me, round(e)); };
      if (e.status === 'waiting') {
        if (e.type === 'spend' && !e.keeperOk && !(Pt.selfOk(tin, st) && !over)) {
          var k = but(keepers, [e.by]);
          if (has(k.length ? k : but(admins, [e.by]))) add('waiting', e, e.by, id('waiting'), made(e));
        }
        if (e.type === 'transfer' && !e.keeperOk && has(but(keepers.concat(admins), [e.by]))) add('transfer', e, e.by, id('transfer'), made(e));
        if (e.keeperOk && !e.secondOk && e.type !== 'adjust' && over && has(but(admins.concat(council), [e.by, e.keeperOk]))) add('second', e, e.keeperOk, id('second'), made(e));
      }
      if (e.by !== me || !fresh(e)) return;
      if (e.status === 'approved' && e.type !== 'topup') add('approved', e, e.secondOk || e.keeperOk || '', id('approved'), Rm.msOf(e.decidedAt));
      if (e.status === 'sent-back') add('back', e, '', id('back'), Rm.msOf(e.decidedAt));
      if (e.status === 'reimbursed') add('paid', e, e.paidBy || '', id('paid'), Rm.msOf(e.decidedAt));
    });
    (d.tins || []).forEach(function (t) {
      if (!t || !t.id || !(typeof t.low === 'number' && t.low > 0) || !(typeof t.cash === 'number' && t.cash < t.low) || !has(keepers.concat(admins))) return;
      var up = 0;   // the last entry on the phone that put cash into this wallet: the low spell began after it
      (d.entries || []).forEach(function (e) {
        if (!e || e.status !== 'approved') return;
        var s = e.type === 'transfer' && e.toTin === t.id ? e.toStep : e.tin === t.id && (e.type === 'topup' || (e.type === 'adjust' && e.kind === 'over')) ? e.step : 0;
        if (typeof s === 'number' && s > up) up = s;
      });
      since[t.id] = up;
      add('low', Object.assign({}, t), '', lowId(t.id, me), Rm.msOf(t.updatedAt) || now);
    });
    return { notes: out, lowSince: since };
  }

  /* ---------- everything, and the one list ---------- */
  /** All the notes this phone works out for its person: { notes, lowSince }. d = { roster, events, office, teams, newLeader, unmatched, petty, together (serving together and
   *  private requests), swaps (two people swapped dates), swapNo (someone can't swap with the reader), cardReview (answers to prayer) } – each part's data
   *  as above, or missing when that part is off (or Messages is). */
  function work(d, now) {
    d = d || {}; var t = now === undefined ? Date.now() : now, out = [], low = {};
    var take = function (fn, part) { if (!part) return; try { var r = fn(part, t); out = out.concat(r.notes || r); if (r.lowSince) low = r.lowSince; } catch (e) { if (typeof console !== 'undefined') console.error('notes', e); } };
    take(roster, d.roster); take(events, d.events); take(office, d.office); take(teamAsks, d.teams); take(newLeader, d.newLeader); take(unmatched, d.unmatched); take(petty, d.petty); take(together, d.together); take(cantTell, d.together); take(apartAsks, d.together); take(swapApart, d.swaps); take(swapNo, d.swapNo); take(cardReview, d.cardReview);
    var ov = d.over !== undefined ? d.over : providers.over ? providers.over(d, t) : null; take(over, ov);
    var lc = d.leaveCheck !== undefined ? d.leaveCheck : providers.leaveCheck ? providers.leaveCheck(d, t) : null; take(leaveCheck, lc);
    var en = d.ended !== undefined ? d.ended : providers.ended ? providers.ended(d, t) : null; take(ended, en);
    var od = d.order !== undefined ? d.order : providers.order ? providers.order(d, t) : null; take(order, od);
    var seen = {}; out = out.filter(function (m) { if (seen[m.id]) return false; seen[m.id] = 1; return true; });
    return { notes: out, lowSince: low };
  }
  /** Does this stored note stand for that worked-out one, though their ids differ? An Office notice stored by an older phone (any id:
   *  the same kind, about and person, within an hour), or a "wallet low" note stored in this low spell (its step after lowSince). */
  function standsFor(s, w, lowSince) {
    if (!s || !w) return false;
    if (w.kind === 'office' && s.kind === 'office' && s.about === w.about && s.fromId === w.fromId) {
      var R0 = R(), a = R0.msOf(s.createdAt), b = R0.msOf(w.createdAt);
      return !!a && !!b && Math.abs(a - b) <= 36e5;
    }
    if (w.about === 'petty' && w.petty === 'low' && s.about === 'petty' && s.petty === 'low' && s.aboutId === w.aboutId && (s.to || []).indexOf(w.to[0]) >= 0) {
      var head = 'petty_' + s.aboutId + '_low', id = String(s.id || ''), step = id.indexOf(head) === 0 ? parseInt(id.slice(head.length), 10) : NaN;
      return isFinite(step) && step > ((lowSince || {})[s.aboutId] || 0);
    }
    return false;
  }
  /** The one list: the stored messages and the worked-out notes, a stored one winning when both have the same id (or stand for the
   *  same thing). worked: work()'s answer. */
  function merge(stored, worked) {
    var s = stored || [], w = (worked && worked.notes) || [], ids = {};
    s.forEach(function (m) { if (m && m.id) ids[m.id] = 1; });
    var extra = w.filter(function (x) {
      if (ids[x.id]) return false;
      return !s.some(function (m) { return standsFor(m, x, worked.lowSince); });
    });
    return extra.length ? s.concat(extra) : s;
  }

  return { TOGETHER_LIVE: true, swapApart: swapApart, swapApartId: swapApartId, swapNo: swapNo, swapNoId: swapNoId, swapOver: swapOver, together: together, togetherId: togetherId, cantTell: cantTell, cantTellId: cantTellId, apartAsks: apartAsks, apartAskId: apartAskId,
    SHOW_DAYS: SHOW_DAYS, LEAD_DAYS: LEAD_DAYS, newLeader: newLeader, newLeaderId: newLeaderId, roster: roster, events: events, office: office, officeId: officeId, teamAsks: teamAsks, teamAskId: teamAskId, over: over, overId: overId, unmatched: unmatched, unmatchedId: unmatchedId, unmatchedText: unmatchedText, leaveCheck: leaveCheck, leaveCheckId: leaveCheckId, ended: ended, endedId: endedId, order: order, planId: planId, readingId: readingId, cardReview: cardReview, cardReviewId: cardReviewId, provide: provide, petty: petty, lowId: lowId, work: work, merge: merge, standsFor: standsFor, stamp: stamp };
})();
if (typeof module !== 'undefined') module.exports = Notes;
