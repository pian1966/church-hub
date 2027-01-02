/* Church & Trellis – Rosters: matrix, auto-fill (together/apart, away, fair turns), teams, serving groups, away dates, my serving. */
(function () {
  'use strict';
  var H = Hub, esc = H.esc, S = Store, R = RosterCore, T = I18n.t, TN = I18n.tn;
  var state = { start: 0, moved: false, week: null, pin: '', dept: '', deptAt: '', preview: null, lpreview: null, lt: '', lm: '', others: false, gapsOpen: false, hidden: [], cols: 6, view: 'fit' };   // moved: the person has moved the grid (until then it starts on the roster being made); week: the last week kept with One week at a time; hidden: services (8am, 5pm…) hidden from the roster for now, with the eye; cols: how many side by side; dept: the department open on Set up, deptAt: the one its address asked for; view: 'fit' (as many as fit the screen), 'n' (cols), 'month' or 'quarter'
  var TX = function (s) { return s; };   // a text kept in a list, translated where it is shown (the language test checks it)

  /** A suggestion from R.autoFill as a turn to save: someone still learning stays marked as learning. */
  function keepTurn(a, source) {
    var t = { serviceId: a.serviceId, positionId: a.positionId, personId: a.personId, status: 'pending', source: source, reason: a.reason };
    if (a.trainee) t.trainee = true;
    if (a.lineupId) t.lineupId = a.lineupId;   // part of a team's turn: the rotation reads it
    return t;
  }
  function manager() { return H.can('rosters.manage') || H.can('*'); }
  /** Who may READ everyone's volunteering: the roster team, and the Rector (reading only - js/access.js seesVolunteers). */
  function volunteerViewer() { return H.can('rosters.volunteers'); }
  /** Who may write a position's tooltip: Administrators, the Rector and every Pastor (assistant ministers), as well as roster managers */
  function canTooltip() { var u = H.user(); return manager() || !!(u && u.appRole === 'pastor'); }
  var BELL = 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0';
  var CHAT = 'M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3z';
  var SHARE = 'M12 15V4M8 8l4-4 4 4M5 12v7h14v-7';
  var CAL_OFF = 'M8 3v4M16 3v4M3 9h18M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM10 13l4 4M14 13l-4 4';   // a calendar with a cross: days away

  /* ---------- drafts: nobody hears anything until the month is published (docs/ROSTERING-PLAN.md) ----------
   * Whether a turn may be seen or told about is only ever RosterCore (isDraft, periodState); whether someone may change it is only Hub.can. */
  function config() { return S.rosterConfig ? S.rosterConfig() : {}; }
  function draftsOn() { return config().draftsOn === true; }
  function periods() { return S.list('rosterPeriods') || []; }
  function monthOfTurn(a) { var s = a && S.get('services', a.serviceId); return s ? R.monthOf(s.date) : ''; }
  /** A turn nobody is told about yet: a draft, or in a month that is still a draft or ready. */
  function held(a) { return !!a && (R.isDraft(a) || R.periodState(periods(), monthOfTurn(a)) !== 'published'); }
  /** Once drafts are on and a month is published, each edit waits in the queue until Send updates (or Keep quiet). */
  function lateMode(a) { return draftsOn() && !held(a); }

  /* ---------- changes to a published month, waiting for Send updates or Don’t tell them ----------
   * Kept on this device (S.rosterLate), so a reload, a lost signal or coming back later doesn't forget them. Nothing here ever
   * sends: only the two buttons do. Each: { id: the turn's, kind: 'ask' | 'off', month, date, a: what is needed of the turn }. */
  function lateList() { return S.rosterLate(); }
  function lateTeam(a) { return a.teamId || (pos(a.positionId) || {}).teamId || ''; }
  /** The messages of these kinds this person already has about this turn. */
  function notesAbout(a, kinds) {
    return S.find('messages', function (m) { return m.kind === 'roster' && kinds.indexOf(m.roster) >= 0 && (m.turns || []).indexOf(a.id) >= 0 && (m.to || []).indexOf(a.personId) >= 0; });
  }
  /** Administrators and Pastors see every roster message; a Roster coordinator or a team leader only those they sent or were sent. */
  function seesAllNotes() { var u = H.user(); return H.can('*') || (!!u && u.appRole === 'pastor'); }
  function toldAlready(a) { return notesAbout(a, ['ask', 'remind']).length > 0; }
  /* Whether someone was asked is kept on the turn itself, as only an Administrator or a Pastor sees every message. askedAt is when they were asked;
   * publishing sets it (Store.publishRosterMonth). Someone put on a published roster and not told yet carries NOT_ASKED instead: a time that never
   * comes, so they are also never reminded that they "haven't answered" (js/remind.js plan). It goes once the database has accepted their message,
   * or once someone chooses Don’t tell them: no message now, but from then on reminded, and not asked again, as anyone who was asked. */
  var NOT_ASKED = 9999999999999;
  function markAsked(ids, yes) {
    ids.forEach(function (id) {
      var a = S.get('assignments', id); if (!a || R.isDraft(a) || (yes ? a.askedAt !== NOT_ASKED : a.askedAt === NOT_ASKED || a.status !== 'pending')) return;
      a = JSON.parse(JSON.stringify(a)); a.askedAt = yes ? Date.now() : NOT_ASKED; S.put('assignments', a);
    });
  }
  /** Who publishing still has to ask: a new place (a draft), or one added later whose person was never told. Read from the turn, so it is the same
   *  for every person and device; a place that was published before, answered or not, is not asked about again. */
  function needsAsking(a) { return (R.isDraft(a) || (a.status === 'pending' && a.askedAt === NOT_ASKED)) && !toldAlready(a); }
  /** Has the person of this 'ask' line been asked since it was put on the list (q.at), here or by someone else on another device? */
  function askedSince(q, a) { return toldAlready(a) || (!!q.at && a.askedAt !== NOT_ASKED && a.askedAt > q.at); }
  /** Is there still something to tell? Not once the day has passed, nor an 'ask' they were told about or answered, or whose turn or
   *  service is gone, nor an 'off' when they are back on the turn, already have that note, or were never sent anything about it (only
   *  Administrators and Pastors see every message, so only they can know that; someone who can't sign in stays listed, to be reached). */
  function lateDue(q) {
    if (q.date && q.date < H.today()) return false;
    var cur = S.get('assignments', q.id), same = !!cur && cur.personId === q.a.personId, s = S.get('services', q.a.serviceId);
    if (q.kind === 'ask') return same && cur.status === 'pending' && !!s && !R.isCancelled(s) && !askedSince(q, cur);
    if ((same && cur.status !== 'declined') || notesAbout(q.a, ['off']).length) return false;
    return !seesAllNotes() || !signsIn(q.a.personId) || toldAlready(q.a);
  }
  /** What the bar shows and Send updates sends: still due, in a month that is published, and this person's to change. */
  function lateShown() {
    if (!draftsOn() || !H.isOn('messages')) return [];
    return lateList().filter(function (q) {
      return lateDue(q) && R.periodState(periods(), q.month) === 'published' && (manager() || H.can('rosters.leaderEdit', lateTeam(q.a), q.month));
    });
  }
  function lateWaiting(a) { return lateList().some(function (q) { return q.kind === 'ask' && q.id === a.id && !askedSince(q, a); }); }
  function lateDrop(ids) {
    if (!ids.length) return;
    S.rosterLate(lateList().filter(function (q) { return ids.indexOf(q.id) < 0 && !(q.date && q.date < H.today()); }));
  }
  /** Returns true when there is now something waiting for this turn. */
  function lateAdd(kind, a) {
    if (!a.id) return false;   // it wasn't saved (view only)
    var list = lateList().filter(function (q) { return !(q.date && q.date < H.today()); }), was = list.filter(function (q) { return q.id === a.id; })[0];
    var rest = list.filter(function (q) { return q.id !== a.id; });
    if (was && was.kind === kind) return true;
    // Added and taken off before anyone heard: nothing to say
    if (was && was.kind === 'ask' && !askedSince(was, a)) { S.rosterLate(rest); return false; }
    var s = S.get('services', a.serviceId), keep = {};
    ['id', 'serviceId', 'positionId', 'personId', 'teamId', 'status', 'state'].forEach(function (k) { if (a[k] !== undefined) keep[k] = a[k]; });
    S.rosterLate(rest.concat([{ id: a.id, kind: kind, at: Date.now(), month: monthOfTurn(a), date: s ? s.date : '', a: keep }]));
    return true;
  }
  function lateName(q) {
    var p = person(q.a.personId); if (p) return H.name(p);
    var pl = S.get('teamPools', lateTeam(q.a)), x = pl && (pl.people || []).filter(function (y) { return y.id === q.a.personId; })[0];
    return x ? x.n : '';
  }
  /** Send updates, for one month: one message per person (a leader's are one per turn). Each line goes only once the database has accepted its
   *  message; a refused one stays, to try again. sending: whose updates are on their way, so a second tap sends nothing. */
  var sending = '';
  function lateSend(ym) {
    var me = H.user(); if (!me || sending === me.id) return;
    if (S.quotaView()) { H.toast(T(S.QUOTA_MSG, { time: S.quotaReset() })); return; }
    if (S.offline()) { H.closeModal(); H.toast(T('You’re offline, so nobody has been told yet. Your changes stay on the list until you’re back online.')); return; }
    var q = lateShown().filter(function (x) { return x.month === ym; }); if (!q.length) return;
    sending = me.id;
    var r = askAll(q.filter(function (x) { return x.kind === 'ask'; }).map(function (x) { return S.get('assignments', x.id); })), away = {}, jobs = [r.done];   // away: can't sign in, counted so they are reached another way
    q.filter(function (x) { return x.kind === 'off'; }).forEach(function (x) {
      if (!signsIn(x.a.personId) && !away[x.a.personId]) { away[x.a.personId] = 1; r.missed++; }
      var o = offPlan(x.a); if (!o || !o.note) { if (o) o.back(); lateDrop([x.id]); return; }
      jobs.push(deliver(o.note, OFF_SAID).then(function (ok) {
        if (!still(me)) return;
        if (ok) { o.back(); lateDrop([x.id]); }
        r.count(x.a.personId, ok);
      }));
    });
    H.closeModal(); H.render();
    Promise.all(jobs).then(function () {
      if (sending === me.id) sending = ''; if (!still(me)) return;
      H.render(); H.toast(toldText(r) || T('Nobody needed telling'), r.failed > 0);
    });
  }
  function still(me) { return (H.user() || {}).id === me.id; }   // not signed out, or someone else, while the database was answering

  /* ---------- telling people (Messages, js/messages.js kind 'roster') ---------- */
  /** One turn, as it is written in a message: "Reading · Sun 6 Dec, 10:00 · Morning service". */
  function turnText(a) {
    var s = S.get('services', a.serviceId), po = pos(a.positionId);
    var w = s && po ? TeamsUI.withTeam(a) : '';   // part of a team's turn: "… · with Band A"
    return s && po ? po.name + ' · ' + H.fmt(s.date, true) + ', ' + s.time + ' · ' + s.name + (w ? ' · ' + w : '') : '';
  }
  /** Who can open Church & Trellis to read it (the others are reached by email, WhatsApp or SMS as before). */
  function signsIn(pid) { return !knowsSignIns() || Msg.inApp([pid], S.list('people')).length > 0; }
  /** Only the staff have people's sign-in details. A team leader on Basic access can't know, so their messages are simply sent. */
  function knowsSignIns() { return H.can('*') || H.can('people.view') || H.can('people.basic'); }
  /** Send each person one message about their turns: note 'ask' (just put on the roster) or 'remind' (still waiting
   *  for their reply). A change to a published month waits for Send updates instead. Returns { sent, missed } – missed: people who can't sign in to Church & Trellis yet. */
  function tell(list, note) {
    var me = H.user(), out = { sent: 0, missed: 0, held: 0, queued: 0 };
    if (!me || !H.isOn('messages')) return out;
    list = (list || []).filter(function (a) {
      if (held(a)) { out.held++; return false; }   // a draft, or a month not published: nobody is told
      if (note === 'ask' && lateMode(a) && a.personId !== me.id) { if (lateAdd('ask', a)) { out.queued++; markAsked([a.id], false); } return false; }   // a published month: wait for Send updates
      return true;
    });
    out.missed = askNotes(list, note, function (m, ids) {
      S.put('messages', m, askSaid(note, ids)); out.sent++;
      markAsked(ids, true);
    }).length;
    return out;
  }
  function askSaid(note, ids) { return (note === 'remind' ? 'Reminded someone to reply about ' : 'Told someone about ') + ids.length + (ids.length === 1 ? ' serving turn' : ' serving turns'); }
  /** The messages about these turns, one at a time to send(message, turn ids, person). Returns the turns of people who can't sign in: [{ personId, ids }]. */
  function askNotes(list, note, send) {
    var me = H.user(), missed = [];
    var told = R.byPerson(list, S.list('services')).filter(function (x) {
      if (x.personId === me.id) return false;
      if (!signsIn(x.personId)) { missed.push(x); return false; }
      return true;
    });
    if (told.length && manager()) noteStandIns([].concat.apply([], told.map(function (x) { return x.ids; })));   // who could step in, before anyone reads the message
    told.forEach(function (x) {
      // A team leader's message is about one turn and one person (firestore.rules leaderNote); the roster team's is about all of a person's turns
      (manager() ? [x.ids] : x.ids.map(function (id) { return [id]; })).forEach(function (ids) {
        var lines = ids.map(function (id) { return turnText(S.get('assignments', id) || {}); }).filter(Boolean);
        var title = note === 'remind' ? T('Reminder: please reply about serving') : T('Can you serve?');
        var body = (note === 'remind' ? T('You haven’t answered yet. Please answer Yes or I can’t make it:') : T('Please answer Yes or I can’t make it for each one:')) + '\n\n' + lines.join('\n');
        var m = Msg.rosterNote(note, [x.personId], ids, me, title, body);
        if (!m.error) send(m, ids, x.personId);
      });
    });
    return missed;
  }
  /** Send one message and wait for the database's answer: true once it has it, false when it refused (or this device is offline). */
  function deliver(m, said) {
    m.id = 'me' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    return S.noteOnce(m, said).then(function (ok) { return ok === true; }, function () { return false; });
  }
  /** Ask the people of these turns now (Send updates, publishing). Each turn is on the waiting list until the database has accepted its message, so
   *  one that is refused, or a page closed too soon, forgets nobody. → { sent, failed: people, missed, count(person, ok), done: a promise }. */
  function askAll(list) {
    var me = H.user(), told = {}, not = {}, jobs = [], r = { sent: 0, failed: 0, missed: 0, held: 0, queued: 0, done: Promise.resolve() };
    r.count = function (pid, ok) { (ok ? told : not)[pid] = 1; r.sent = Object.keys(told).length; r.failed = Object.keys(not).length; };
    if (!me || !H.isOn('messages')) return r;
    list = list.filter(function (a) { return a && !held(a); });
    var missed = askNotes(list, 'ask', function (m, ids, pid) {
      ids.forEach(function (id) { lateAdd('ask', S.get('assignments', id)); });
      jobs.push(deliver(m, askSaid('ask', ids)).then(function (ok) {
        if (!still(me)) return;
        markAsked(ids, ok); if (ok) lateDrop(ids);
        r.count(pid, ok);
      }));
    });
    r.missed = missed.length;   // to be reached another way: dealt with here
    missed.forEach(function (x) { markAsked(x.ids, true); lateDrop(x.ids); });
    r.done = Promise.all(jobs);
    return r;
  }
  /** Someone is taken off a turn (a mistake, or changed for someone else). A "You're on the roster" message they haven't
   *  opened yet is taken back quietly (if it is about other turns too, this one just drops out of it); if they have read it,
   *  or it can't be taken back, they get a short note that they're no longer needed. Nothing is sent if they had said no.
   *  Someone who doesn't see every message (a Roster coordinator, a team leader) may not see the one another person sent: with no
   *  "You're on the roster" of their own to take back, they send the note.
   *  Call before the turn is removed. Returns 'back', 'told' or ''. */
  function untell(a) {
    var me = H.user(); if (!me || !H.isOn('messages') || !a || a.status === 'declined' || a.personId === me.id || held(a)) return '';   // a draft: nobody was told
    if (lateMode(a)) return lateAdd('off', a) ? 'queued' : '';
    var o = offPlan(a); if (!o) return '';
    o.back(); if (!o.note) return 'back';
    S.put('messages', o.note, OFF_SAID);
    return 'told';
  }
  var OFF_SAID = 'Told someone they are no longer needed for a serving turn';
  /** What taking someone off this turn asks for: null (nothing: they were never told), or { note: the message to send, or null, back(): takes
   *  back what they haven't opened }. */
  function offPlan(a) {
    var me = H.user(), take = []; if (a.status === 'declined' || a.personId === me.id) return null;
    var asks = S.find('messages', function (m) { return m.kind === 'roster' && (m.roster === 'ask' || m.roster === 'remind') && (m.turns || []).indexOf(a.id) >= 0 && (m.to || []).indexOf(a.personId) >= 0; });
    var mgr = seesAllNotes(), seen = !mgr && signsIn(a.personId) && !asks.some(function (m) { return m.roster === 'ask'; });
    if (!asks.length && !seen) return null;   // never told (they can't sign in to Church & Trellis, or the message was already deleted)
    asks.forEach(function (m) {
      if ((m.readBy || []).indexOf(a.personId) >= 0) { seen = true; return; }
      if ((m.turns || []).some(function (id) { return id !== a.id && S.get('assignments', id); })) return;   // still about other turns
      if ((m.fromId === me.id || mgr) && (m.to || []).length === 1) take.push(m.id);
      else seen = true;
    });
    var back = function () { take.forEach(function (id) { S.remove('messages', id, 'Took back a roster message (taken off the roster)'); }); };
    if (!seen) return { note: null, back: back };
    var m = Msg.rosterNote('off', [a.personId], [a.id], me, T('No longer needed'), T('Sorry – you’re no longer needed for this:') + '\n\n' + turnText(a));
    return m.error ? null : { note: m, back: back };
  }
  /** The end of a toast after someone was taken off: what happened to the message they had been sent. */
  function untoldText(r, p) {
    return r === 'told' ? ' · ' + T('{name} has been told they’re no longer needed', { name: H.name(p) }) : r === 'back' ? ' · ' + T('the message to {name} was taken back', { name: H.name(p) }) :
      r === 'queued' ? ' · ' + T('{name} hasn’t been told yet – use Send updates', { name: H.name(p) }) : '';
  }
  /** "3 people told in Messages" (and how many can't sign in yet). */
  function toldText(r) {
    var t = r.sent ? TN('{n} person told in Messages', '{n} people told in Messages', r.sent) : '';
    if (r.failed) t += (t ? ' · ' : '') + failedText(r.failed);
    if (r.missed) t += (t ? ' · ' : '') + TN('{n} can’t sign in to Church & Trellis yet – reach them by email, WhatsApp or SMS', '{n} can’t sign in to Church & Trellis yet – reach them by email, WhatsApp or SMS', r.missed);
    if (r.queued) t += (t ? ' · ' : '') + TN('{n} change waiting – use Send updates to tell them', '{n} changes waiting – use Send updates to tell them', r.queued);
    if (r.held && !r.sent) t += (t ? ' · ' : '') + T('Nobody is told until this month’s roster is published');
    return t;
  }
  function failedText(n) { return TN('{n} person could not be told. They stay on the list, so you can try again.', '{n} people could not be told. They stay on the list, so you can try again.', n); }
  /* ---------- after Fill the gaps: the headline, what keeping would do, and saying so ---------- */
  function filled(list) { return list.filter(function (a) { return !a.trainee; }).length; }   // a trainee never fills a place
  /** How many people keeping these suggestions would tell now: the same tests as tell(). */
  function askedNow(list) {
    var me = H.user(), ids = {};
    if (me && H.isOn('messages')) list.forEach(function (a) { if (a.personId !== me.id && !held(a) && !lateMode(a) && signsIn(a.personId)) ids[a.personId] = 1; });
    return Object.keys(ids).length;
  }
  /** The pop-up line after keeping. asked: askedNow() before tell(); r: what tell() answered. */
  function keptLine(n, asked, r) {
    var line = TN('{n} place filled', '{n} places filled', n), more = toldText({ missed: r.missed, queued: r.queued });
    if (asked) line += '. ' + TN('{n} person asked now', '{n} people asked now', asked);
    else if (r.held && !r.missed && !r.queued) return line + '. ' + (manager() ? T('Nobody is told until you publish.') : T('Nobody is told until the church office publishes.'));
    return line + (more ? ' · ' + more : '');
  }
  /** "7 places filled · 2 still empty" */
  function headline(list, empty, says) {
    return '<p class="ro-head"><b>' + (says || TN('{n} place filled', '{n} places filled', filled(list))) + (empty ? ' · ' + T('{n} still empty', { n: empty }) : '') + '</b></p>';
  }
  function missing(gaps) { return (gaps || []).reduce(function (n, g) { return n + g.missing; }, 0); }
  function moreDetails(inner) { return '<details class="ro-more"><summary>' + T('See details') + '</summary>' + inner + '</details>'; }
  function keepButtons(list, keep, discard, more) {
    return '<div class="btns">' + (more || '') + (list.length ? '<button class="btn soft small" data-act="rosters:' + keep + '">' + (askedNow(list) ? T('Keep these and ask people') : T('Keep these')) + '</button>' : '') +
      '<button class="btn small" data-act="rosters:' + discard + '">' + T('Discard') + '</button></div>';
  }
  /** Fill the gaps over these services. A suggestion taken out by hand (dropped) stays out when it is worked out again.
   *  about: which dates these are, { scope: 'months' (all of the roster being made), 'week' (one week of it) or 'view' (the services in
   *  view, on a published roster), months, week }. */
  function fill(ids, emergency, dropped, about) {
    var res = R.autoFill(engineData(), ids, emergency ? { emergency: true } : {}), gone = dropped || {};
    res.ids = ids; res.emergency = !!emergency; res.dropped = gone; res.about = about;
    res.assignments = res.assignments.filter(function (a) { return !gone[dropKey(a)]; });
    return res;
  }
  function dropKey(a) { return a.serviceId + '|' + a.positionId + '|' + a.personId; }
  /** Someone was added by hand or to a position while suggestions are showing: work them out again, so the empty places are true. */
  function refill() { var p = state.preview; if (p) state.preview = fill(p.ids, p.emergency, p.dropped, p.about); }

  /* ---------- what one tap fills: the whole roster being made, or one week of it (step 13a) ----------
   * Only months whose own record says draft or ready. A month with no record reads as published (RosterCore.periodState), and a name
   * added there would show to volunteers at once, so it is never among them, not even inside a quarter whose first month is open. */
  function making(ym) { return draftsOn() && R.periodState(periods(), ym) !== 'published'; }
  /** The first coming month still being made, or ''. */
  function firstOpen() { return draftsOn() ? upcoming().map(function (s) { return R.monthOf(s.date); }).filter(making)[0] || '' : ''; }
  /** The months one tap fills while the summary is about ym: [] when ym is published. Of a longer roster, the open months around ym, from
   *  the first to the last that still has a service to come. */
  function fillMonths(ym) {
    if (!making(ym)) return [];
    var all = openTogether(ym), a = all.indexOf(ym), b = a; if (a < 0) return [ym];
    while (a > 0 && making(all[a - 1])) a--;
    while (b < all.length - 1 && making(all[b + 1])) b++;
    var months = all.slice(a, b + 1), has = {}; upcoming().forEach(function (s) { has[R.monthOf(s.date)] = true; });
    var coming = months.filter(function (m) { return has[m]; });
    return coming.length ? months.slice(months.indexOf(coming[0]), months.indexOf(coming[coming.length - 1]) + 1) : [ym];
  }
  /** The coming services of these months that are not cancelled; week: only those of the week starting that Monday. */
  function fillServices(months, week) {
    return upcoming().filter(function (s) { return months.indexOf(R.monthOf(s.date)) >= 0 && (!week || mondayOf(s.date) === week); });
  }
  /** A week is Monday to Sunday, so Good Friday goes with Easter Sunday. */
  function mondayOf(date) { var d = LeaveCore.parse(date); return LeaveCore.iso(LeaveCore.addDays(d, -((d.getDay() + 6) % 7))); }
  /** The first week of these months, after the week given, that still has an empty place; '' when there is none. */
  function nextWeek(months, after) { return emptyPlaces(engineData(), months.filter(making)).weeks.filter(function (w) { return !after || w > after; })[0] || ''; }
  function weekName(months, week) { var s = fillServices(months, week)[0]; return T('the week of {date}', { date: H.fmt(s ? s.date : week) }); }
  /** "January", "January to March": a month's name without its year where the language writes the year last. */
  function plainMonths(months) {
    var bare = function (ym) { var n = monthName(ym), y = ' ' + ym.slice(0, 4); return n.slice(-5) === y ? n.slice(0, -5) : n; };
    return months.length > 1 ? T('{first} to {last}', { first: bare(months[0]), last: bare(months[months.length - 1]) }) : bare(months[0]);
  }
  /** Do any of these suggestions go on a published date? Asked each time the page is drawn, as someone else may publish meanwhile. */
  function goesLive(p) { return p.assignments.some(function (a) { return !held(a); }); }
  /** The published months among them, so that Keep these knows whether each one was there when the warning was last drawn. */
  function liveMonths(p) { return p.assignments.filter(function (a) { return !held(a); }).map(monthOfTurn).filter(function (m, i, all) { return all.indexOf(m) === i; }); }
  /** "23 places filled in January 2027", "… in the week of Sun 3 Jan", "… , Sun 27 Dec to Sun 3 Jan". */
  function filledIn(p) {
    var n = filled(p.assignments), about = p.about, days = p.ids.map(function (id) { return (S.get('services', id) || {}).date; }).filter(Boolean).sort();
    if (about.scope !== 'view') return esc(TN('{n} place filled in {dates}', '{n} places filled in {dates}', n, { dates: about.scope === 'week' ? weekName(about.months, about.week) : blockName(about.months) }));
    if (!days.length) return '';
    var a = H.fmt(days[0]), b = H.fmt(days[days.length - 1]);
    return esc(TN('{n} place filled, {dates}', '{n} places filled, {dates}', n, { dates: a === b ? a : T('{first} to {last}', { first: a, last: b }) }));
  }
  /** Work out the suggestions and show them. Those for the roster being made bring its dates into view, and stay while the person moves
   *  along to look at them; those for the services in view go when the view changes, as they always did. */
  function suggest(services, about) {
    var ids = services.map(function (s) { return s.id; });
    state.preview = fill(ids, false, null, about); state.week = null;
    if (about.scope !== 'view' && ids.length) {
      state.hidden = [];
      if (about.scope === 'week' || !inView().some(function (s) { return ids.indexOf(s.id) >= 0; })) { state.pin = about.months[0]; gridFrom(ids[0]); }
    }
    H.render(); suggestedToast();
  }
  function suggestedToast() {
    var n = state.preview.assignments.length;
    H.toast(n ? TN('{n} suggestion ready – check and keep it', '{n} suggestions ready – check and keep them', n) : T('Nothing more can be filled automatically'));
  }
  /** Another width of roster: the same dates, more or fewer of them. */
  function keepGrid() { if (state.preview && state.preview.about.scope === 'view') state.preview = null; state.pin = ''; }
  /** The person has moved the grid. */
  function movedGrid() { state.moved = true; if (state.preview && state.preview.about.scope === 'view') state.preview = null; }
  /** The grid from this service on. */
  function gridFrom(sid) {
    var all = S.list('services').slice().sort(Serving.byWhen).filter(function (s) { return state.hidden.indexOf(Serving.slotOf(s)) < 0; });
    var first = all.findIndex(function (s) { return s.date >= H.today(); }); if (first < 0) first = Math.max(0, all.length - 4);
    state.start = all.map(function (s) { return s.id; }).indexOf(sid) - first; movedGrid();
  }
  /** After Keep these on one week: the next week that still has an empty place. */
  function weekOffer() {
    var w = state.week, next = w && !state.preview ? nextWeek(w.months, w.week) : ''; if (!next) return '';
    return '<div class="note info ro-week"><p class="ro-head"><b>' + esc(T('Next: {week}', { week: weekName(w.months, next) })) + '</b></p><div class="btns"><button class="btn soft small" data-act="rosters:weekfill" data-w="' + next + '">' + T('Fill this week') + '</button>' +
      '<button class="btn small" data-act="rosters:weekstop">' + T('Not now') + '</button></div></div>';
  }

  /** Someone can't make a turn: the roster team hears about it in Messages (Administrators, Roster coordinators and the
   *  people chosen under Settings → Church Services) – and whom they asked to take their place, if they did. */
  function tellDeclined(a, asked, wholeTeam) {
    var me = H.user(); if (!me || !H.isOn('messages')) return;
    var line = turnText(a); if (!line) return;
    var nm = Msg.nameOf(person(a.personId) || me);
    // …and the leaders of that turn's team. The reason, if they give one, is never in the message or on the turn: S.saveDeclineNote(m, text)
    var m = Msg.rosterNote('declined', R.hearsDecline(a, S.list('teams'), S.rosterTeam()), [a.id], me, T('{name} can’t make it', { name: nm }), T('{name} can’t serve:', { name: nm }) + '\n\n' + line +
      (wholeTeam ? '\n\n' + T('They’ve asked everyone in this position to take their place.') : asked ? '\n\n' + T('They’ve asked {name} to take their place.', { name: asked }) : ''));
    return m.error ? null : S.put('messages', m, 'Told the roster team someone can’t make a serving turn');
  }

  /* ---------- taking someone's place (serveSwaps; id = the turn's id) ----------
   * When the roster team tells someone about a turn, Church & Trellis notes who could take their place (people on the
   * team who are free that day and use the app – R.coverFor). If they can't make it, they may ask one of them; that person
   * says yes (the turn becomes theirs, accepted) or no. The roster team is told either way.
   * The note is a record of its own (standIns/{the turn's id}: S.standInSet, S.standIn), never on the turn, which every volunteer's phone
   * downloads. A turn told before 29 Dec 2026 may still carry its list (cover, coverNames): that one counts until the office has another for it. */
  function stepList(a, ed) {
    var ids = R.coverFor(ed, a).filter(signsIn).slice(0, 8);
    return { id: a.id, ids: ids, names: ids.map(function (id) { return H.name(person(id)); }), date: (S.get('services', a.serviceId) || {}).date || '' };
  }
  function sameIds(x, a) { return JSON.stringify(x.ids) === JSON.stringify(a.cover || []); }
  function placeAsked(id) { var sw = swapOf(id); return !!sw && sw.status === 'asked'; }
  /** Note who could step in for these turns (their ids). Only on the church office's app. */
  function noteStandIns(ids) {
    var ed = engineData(), me = H.user();
    if (S.standInsOld()) { ids.forEach(function (id) { coverOnTurn(id, ed); }); return; }
    var list = ids.map(function (id) { var a = S.get('assignments', id); return a ? stepList(a, ed) : null; }).filter(function (x) {
      if (!x) return false;
      var a = S.get('assignments', x.id); if (!(a.cover || []).length) return true;
      return !sameIds(x, a) && !placeAsked(x.id);   // its own list: left alone while it is right, or while somebody is being asked from it
    });
    S.standInSet(list).then(function (done) {
      if (!still(me)) return;
      if (done === 'refused') { ed = engineData(); list.forEach(function (x) { coverOnTurn(x.id, ed); }); }
      else if (done === true) list.forEach(function (x) { coverOff(x.id); });
    });
  }
  /** The turn's own list goes, once its record is saved: one save, only of a turn that still has one, and never while somebody is being asked (a yes
   *  puts back the turn as it was copied into the ask). */
  function coverOff(id) {
    var a = S.get('assignments', id); if (!a || !(a.cover || []).length || placeAsked(id)) return;
    a = JSON.parse(JSON.stringify(a)); delete a.cover; delete a.coverNames;
    S.put('assignments', a);
  }
  /** As it was before 29 Dec 2026, on the turn itself: only while the church's database still has older rules, which don't know standIns. */
  function coverOnTurn(id, ed) {
    var a = S.get('assignments', id); if (!a) return;
    var x = stepList(a, ed); if (sameIds(x, a)) return;
    a = JSON.parse(JSON.stringify(a)); a.cover = x.ids; a.coverNames = x.names;
    S.put('assignments', a);
  }
  /* Who could step in, as this phone asked for it: at the moment someone says they can't make a turn, for that turn only (S.standIn), kept until they
   * have answered the window. then(list): { ids, names }, or null when there is none. btn waits meanwhile, and a second tap does nothing. */
  var stepIn = null, stepWait = '', stepShown = false;   // stepShown: the window that says it is loading has been opened for this one
  function whoCould(id, btn, then) {
    if (stepIn && stepIn.id === id) return then(stepIn.list);
    if (stepWait === id) return;
    stepWait = id; stepShown = false; if (btn) btn.disabled = true;
    S.standIn(id).then(function (list) {
      if (btn) btn.disabled = false;
      if (stepWait !== id) return;   // another turn was tapped meanwhile
      stepWait = ''; stepIn = { id: id, list: list }; then(list);
    });
  }
  function swapOf(id) { return S.get('serveSwaps', id); }
  /** Is this ask for me? One person asked (toId), or the whole team (toIds) and I haven't said no. An ask to swap dates (swap): only for the person using
   *  the app, not for someone else on the same sign-in, as only their own days away are known here (S.swapSee). An ask to everyone is never for the
   *  person who asked it, also when they share a sign-in with someone asked: that person sees it once the phone is switched to them. */
  function swapFor(x) {
    var u = H.user(); if (!u || !x) return false;
    if ((x.toIds || []).length && x.fromId === u.id) return false;
    var ids = S.myIds && !x.swap ? S.myIds() : [u.id];
    return ids.indexOf(x.toId) >= 0 || ((x.toIds || []).some(function (id) { return ids.indexOf(id) >= 0; }) && !(x.nos || []).some(function (id) { return ids.indexOf(id) >= 0; }));
  }
  function swapMine(x) { var ids = S.myIds ? S.myIds() : [(H.user() || {}).id]; return ids.indexOf(x.toId) >= 0; }
  /** The same window while the list is still on its way (a slow connection): a tap is never met with silence. Closed by the person: they changed
   *  their mind, and it doesn't come back by itself. */
  function waitDialog(a) {
    stepShown = true;
    H.modal(H.dialogHead(T('Can’t make it?'), turnText(a)) + '<div class="dlg-body cv-wait"><div class="quiet-load" role="status"><svg class="busy-cross" viewBox="0 0 48 48" aria-hidden="true"><rect x="22.6" y="3" width="2.8" height="42" rx="1.4"/><rect x="11" y="15.6" width="26" height="2.8" rx="1.4"/></svg>' +
      '<p>' + T('Loading…') + '</p></div></div><div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button></div>', T('Can’t make it?'));
  }
  /** Does this turn's team ask anybody else (the next free person, or everyone)? One that tells its leader never needs the list. Nor does a place where the
   *  database would refuse the request (SwapUI.ordinary: taken over from someone else, say): there the leader is told, and nobody is said to be asked. */
  function asksOthers(a) { return SwapUI.ordinary(a) && asks(a); }
  function asks(a) { return chainOn(a) || (!!a.teamId && R.onDecline(team(a.teamId)) === 'team'); }
  /** "I can't make it" in a team that tells its leader (or asks the whole team): no list of who is free, and one optional line. A team that tells its
   *  leader gets one sentence, the line and Send. A team that asks the whole team gets two choices: everyone in this position, or just the leader.
   *  The line goes only to the people who hear about it (S.saveDeclineNote), never onto the turn. */
  function coverDialog(a, wholeTeam, list) {
    var team = !!wholeTeam && others(a, list).length > 0;   // someone else to ask; with nobody free there is only the leader to tell
    var tm = a.teamId ? S.get('teams', a.teamId) : null;
    var lead = tm ? (tm.leaderIds || []).map(function (id) { var x = person(id); return x ? H.name(x) : ''; }).filter(Boolean).join(', ') : '';   // the leaders this phone can name
    H.modal(H.dialogHead(T('Can’t make it?'), turnText(a)) + '<div class="dlg-body">' +
      (team ? '<fieldset class="field cv-choices" style="border:0;padding:0;margin:0">' +
        '<label class="check"><input type="radio" name="cv-who" value="*" checked><span><b>' + T('Ask everyone in this position') + '</b><small>' + T('The first person to say yes takes your place.') + '</small></span></label>' +
        '<label class="check"><input type="radio" name="cv-who" value=""><span><b>' + (tm && !lead ? T('Just tell the church office') : T('Just tell my leader')) + '</b><small>' + T('They’ll find someone.') + '</small></span></label></fieldset>'
        : '<p>' + (!tm ? T('Your department leader and the church office will be told, and will find someone.')   // a turn with no team keeps the leader sentence
          : lead ? T('Your department leader, {name}, will be told and will find someone.', { name: lead }) : T('The church office will be told and will find someone.')) + '</p>') +
      '<label class="field">' + T('Anything to tell your leader? (only your leader and the church office see it)') + '<input type="text" id="cv-note" maxlength="300"></label>' +
      (team ? '<p class="hint">' + T('Your department leader and the church office are told, and can see who you asked.') + '</p>' : '') + '</div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="rosters:declinego" data-id="' + esc(a.id) + '">' + T('Send') + '</button></div>', T('Can’t make it?'));
  }
  /** "I can't make it" in a team that asks the next free person: one line to the leader if they like, then Send. Nothing to choose. */
  function nextDialog(a, list) {
    var prev = swapOf(a.id), free = !!R.chainStart(a, Date.now(), R.serviceMs(S.get('services', a.serviceId)), prev && prev.swap && SwapUI.askedWaits(a.id) ? undefined : prev, list);
    H.modal(H.dialogHead(T('Can’t make it?'), turnText(a)) + '<div class="dlg-body"><p>' + (free ? T('We’ll ask the next free person to take your place, one at a time.') : T('Nobody else is free that day, so your leader will find someone.')) + '</p>' +
      '<label class="field">' + T('Anything to tell your leader? (only your leader and the church office see it)') + '<input type="text" id="cv-note" maxlength="300"></label>' +
      '<p class="hint">' + T('Your department leader and the church office are told, and can see who you asked.') + '</p></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="rosters:asknext" data-id="' + esc(a.id) + '">' + T('Send') + '</button></div>', T('Can’t make it?'));
  }
  /** Who of a place's list of people who could step in can be asked: never the person who has it. A place keeps its list when it changes hands, so
   *  after a swap the list often holds the person who now has it. */
  function others(a, list) { return ((list && list.ids) || []).filter(function (x) { return x !== a.personId; }); }
  /** The whole team is asked (serveSwaps with toIds = everyone on the list, without the person asking): the first to say yes gets the turn.
   *  turn: the turn exactly as it is – a yes puts it back from this copy. */
  function askTeam(a, list) {
    var me = H.user(), turn = JSON.parse(JSON.stringify(a)); delete turn.id;
    var ids = others(a, list);
    S.put('serveSwaps', { id: a.id, fromId: a.personId, fromName: Msg.nameOf(person(a.personId) || me), toId: '', toName: '', toIds: ids, nos: [], serviceId: a.serviceId, positionId: a.positionId, status: 'asked', turn: turn },
      'Asked the whole team to take their place on a serving turn');
    var m = Msg.rosterNote('cover', ids, [a.id], me, T('Can you take my place?'), T('{name} can’t make it and asks if anyone could take their place:', { name: Msg.nameOf(person(a.personId) || me) }) + '\n\n' + turnText(a));
    if (!m.error && H.isOn('messages')) S.put('messages', m, 'Asked the whole team in Messages to take their place');
  }
  /** The person asked answers: yes – the turn becomes theirs (accepted); no – the one who asked can ask someone else. An ask to swap dates goes to the
   *  Store, whatever the person's role: both dates change hands in one write, or none does. Then the answer is a promise (swapSaid waits for it). */
  function answerSwap(id, yes) {
    var sw = swapOf(id), me = H.user(); if (!sw || sw.status !== 'asked') return;
    if (sw.swap) return yes ? S.swapYes(id) : S.swapNo(id);
    if ((sw.toIds || []).length) {   // the whole team was asked: yes – the turn first, then the ask (who took it); no – only add myself to those who can't
      if (!yes) { S.put('serveSwaps', Object.assign({}, sw, { nos: (sw.nos || []).concat([me.id]) }), 'Said no to taking someone’s place'); return; }
      S.put('assignments', Object.assign({}, sw.turn, { id: sw.id, personId: me.id, status: 'accepted' }), 'Took someone’s place on a serving turn');
      sw = S.put('serveSwaps', Object.assign({}, sw, { status: 'taken', toId: me.id, toName: Msg.nameOf(me) }), 'Said yes to taking someone’s place');
    } else {
      if (!yes && sw.mode === 'next') { chainMove(sw); return; }   // "Ask the next free person": a no asks the next one (or says a place is needed); the one who can't come isn't told each time
      if (yes) S.put('assignments', Object.assign({}, sw.turn, { id: sw.id, personId: sw.toId, status: 'accepted' }), 'Took someone’s place on a serving turn');
      S.put('serveSwaps', Object.assign({}, sw, { status: yes ? 'taken' : 'declined' }), yes ? 'Said yes to taking someone’s place' : 'Said no to taking someone’s place');
    }
    if (!H.isOn('messages')) return;
    var a = Object.assign({}, sw.turn, { id: sw.id }), line = turnText(a), nm = Msg.nameOf(person(sw.toId) || me);
    var m = Msg.rosterNote('cover', [sw.fromId], [sw.id], me, yes ? T('{name} will take your place', { name: nm }) : T('{name} can’t take your place', { name: nm }),
      (yes ? T('{name} will take your place:', { name: nm }) : T('{name} can’t take your place. You could ask someone else on Me → Serving:', { name: nm })) + '\n\n' + line);
    if (!m.error) S.put('messages', m, 'Answered someone who asked them to take their place');
    if (yes) { var t = Msg.rosterNote('covered', R.hearsDecline(a, S.list('teams'), S.rosterTeam()), [sw.id], me, T('{name} is taking {other}’s place', { name: nm, other: sw.fromName }), T('{name} is taking {other}’s place:', { name: nm, other: sw.fromName }) + '\n\n' + line);
      if (!t.error) S.put('messages', t, 'Told the roster team someone is taking another’s place'); }
  }
  /** What the person reads once they answered: an ask to swap says what the database made of it, in its own words when it was refused.
   *  btn waits meanwhile, so a second tap doesn't ask twice. */
  function swapSaid(btn, done, text) {
    if (!done || !done.then) { H.render(); H.toast(text); return; }
    btn.disabled = true;
    done.then(function () { H.render(); H.toast(text); }, function (e) { btn.disabled = false; H.render(); if (!e || e.message !== 'view only') H.toast((e && e.message) || T('That didn’t work – please try again'), true); });   // view only: the app has said why
  }
  /* ---------- "Ask the next free person" (teams/{id}.onDecline = 'next'): the screens. The rules and the clock are RosterCore.chainStart,
   * chainNext and chainDue (js/roster.js; firestore.rules says the same) – nothing here works out who may be asked or when. Each step is its own
   * save, never one batch: the turn first, then the ask, then its message (a roster message is near Firestore's limit of 1000 steps). ---------- */
  /** Does this turn's team ask the next free person (and can Messages carry the ask)? A turn with no team on it follows "tell my leader". */
  function chainOn(a) { var t = a && a.teamId ? team(a.teamId) : null; return !!t && R.onDecline(t) === 'next' && H.isOn('messages'); }
  /** The church's clock, as RosterCore.serviceMs reads it (South Africa, +2): "Tue 8 Dec, 14:30". */
  function untilText(ms) {
    var iso = new Date(ms + 120 * 60000).toISOString();
    return H.fmt(iso.slice(0, 10), true) + ', ' + iso.slice(11, 16);
  }
  /** A name for someone on the ask: the one the ask itself carries, so a leader needs nobody else's record. */
  function chainName(sw, id) {
    return R.askedName(sw, id) || (id === sw.toId && sw.toName) || H.name(person(id)) || T('Someone');
  }
  /** Who is asked, or took it. An older phone that said no leaves the next one's name empty: then as the ask has it. */
  function toWho(sw) { return sw.toName || chainName(sw, sw.toId); }
  /** The "Can you take …'s place?" message to the person now asked (sw: the ask as saved). From whoever moved the chain on. */
  function sendCover(sw, me) {
    if (!H.isOn('messages') || !sw.toId) return;
    var m = Msg.rosterNote('cover', [sw.toId], [sw.id], me, T('Can you take {name}’s place?', { name: sw.fromName }),
      T('{name} can’t make it. Could you take their place? Please answer by {time}:', { name: sw.fromName, time: untilText(sw.untilMs) }) + '\n\n' + turnText(sw));
    if (!m.error) S.put('messages', m, 'Asked the next free person in Messages to take someone’s place');
  }
  /** Someone can't make a turn (already saved as declined) and the team asks the next free person: the ask, then its message.
   *  Returns the ask, or null when nobody is free (the leader is then simply told). */
  function startChain(a, list) {
    var me = H.user(), fields = R.chainStart(a, Date.now(), R.serviceMs(S.get('services', a.serviceId)), swapOf(a.id), list); if (!fields || !me) return null;
    var turn = JSON.parse(JSON.stringify(a)); delete turn.id;
    var sw = S.put('serveSwaps', Object.assign({ id: a.id, fromName: Msg.nameOf(person(a.personId) || me), turn: turn }, fields), 'Asked the next free person to take someone’s place on a serving turn');
    sendCover(sw, me);
    return sw;
  }
  /** The person asked said no, or nobody answered in time: ask the next, or – after 3 people – say a place is needed. The ask first, then the message. */
  function chainMove(sw) {
    var me = H.user(), ch = R.chainNext(sw, Date.now(), R.serviceMs(S.get('services', sw.serviceId))); if (!ch || !me) return;
    var next = S.put('serveSwaps', Object.assign({}, sw, ch), ch.status === 'needed' ? 'Nobody could take a serving turn' : 'Asked the next free person to take someone’s place');
    if (ch.status !== 'needed') { sendCover(next, me); return; }
    if (!H.isOn('messages')) return;
    var m = Msg.rosterNote('needed', R.hearsDecline(sw.turn, S.list('teams'), S.rosterTeam()), [sw.id], me, T('A place is needed'), T('Nobody could take {name}’s place:', { name: sw.fromName }) + '\n\n' + turnText(sw));
    if (!m.error) S.put('messages', m, 'Told the roster team and the leaders that a place is needed');
  }
  /** They can come after all: the turn is theirs again (accepted), then the ask is stopped (kept, so a later ask never asks the same people). */
  function chainStop(id) {
    var sw = swapOf(id), a = S.get('assignments', id); if (!sw || sw.mode !== 'next' || sw.status !== 'asked' || !a) return false;
    if (a.status === 'declined') S.put('assignments', Object.assign({}, a, { status: 'accepted' }), 'Can come after all: serving turn accepted');
    S.put('serveSwaps', Object.assign({}, sw, { status: 'stopped' }), 'Stopped asking someone to take their place');
    return true;
  }
  /** Nobody answered in time: the app of the person who can't come, of a leader of that team or of the roster team moves it on, as a no does.
   *  (The hourly robot will too – step 6 of the catch-up plan – and the rules accept only one move after the time is up.) */
  function moveDue() {
    var u = H.user(); if (!u || !H.isOn('messages') || (S.preview && S.preview())) return;
    var ids = S.myIds ? S.myIds() : [u.id], now = Date.now(), t = H.today();
    S.list('serveSwaps').filter(function (sw) { return R.chainDue(sw, now); }).forEach(function (sw) {
      var sv = S.get('services', sw.serviceId), tm = sw.teamId ? team(sw.teamId) : null;
      if (!sv || sv.date < t) return;
      if (ids.indexOf(sw.fromId) >= 0 || manager() || (tm && window.Access && Access.leadsTeam(tm, ids))) chainMove(sw);
    });
  }
  var dueTimer = null;
  function dueNow() { try { moveDue(); } catch (e) { console.error(e); } }
  /** Look for overdue asks a moment from now (when data arrives, and whenever Rosters or a turn on Me is shown), so it never happens in the middle of drawing a page. */
  function scheduleDue() { clearTimeout(dueTimer); dueTimer = setTimeout(function () { S.awake(dueNow); }, 1500); }   // awake: never from the old lists of a tab nobody has looked at – once, when it is back
  if (S.onChange) S.onChange(scheduleDue);
  if (typeof setInterval === 'function') setInterval(function () { S.awake(dueNow); }, 300000);
  /** Who was asked, in order, who is being asked now and by when – for the leader and the office (the turn in Rosters). '' when it isn't a chain. */
  function chainView(sw) {
    if (!sw || sw.mode !== 'next') return '';
    var names = (sw.asked || []).map(function (id) { return chainName(sw, id); }), line = '';
    if (sw.status === 'asked') line = T('{name} has until {time} to answer', { name: chainName(sw, sw.toId), time: untilText(sw.untilMs) });
    else if (sw.status === 'needed') line = '<span class="tag warn">' + esc(T('A place is needed')) + '</span> ' + esc(T('Nobody could take {name}’s place', { name: sw.fromName || T('Someone') }));
    else if (sw.status === 'taken') line = T('{name} is taking {other}’s place', { name: toWho(sw), other: sw.fromName || T('Someone') });
    else line = T('Stopped: they can come after all');
    return '<div class="note info chain-view"><p style="margin:0 0 4px"><b>' + esc(T('Asked: {names}', { names: names.join(', ') })) + '</b></p><p style="margin:0">' + (sw.status === 'needed' ? line : esc(line)) + '</p></div>';
  }
  /** A card for a turn someone asked me to take (Me → Serving, and the message). */
  function swapCard(sw) {
    if (sw.swap) return SwapUI.card(sw.id);   // an ask to swap dates has its own words (js/swap-ui.js)
    var s = S.get('services', sw.serviceId), po = pos(sw.positionId); if (!s || !po) return '';
    var head = '<span class="grow"><b>' + esc(T('{name} asks if you can take their place', { name: sw.fromName || T('Someone') })) + '</b><small>' + esc(po.name + ' · ' + H.fmt(s.date, true) + ', ' + s.time + ' · ' + s.name) + '</small></span>';
    return '<div class="item svc-tint swap-card" style="' + svcStyle(s) + '">' + head + (sw.status === 'asked' && s.date >= H.today() ?
      '<span class="btns"><button class="btn small" data-act="rosters:takeno" data-id="' + esc(sw.id) + '">' + T('Sorry, I can’t') + '</button><button class="btn small ok" data-act="rosters:takeyes" data-id="' + esc(sw.id) + '">' + T('Yes, I’ll do it') + '</button></span>'
      : '<span class="tag ' + (sw.status === 'taken' && swapMine(sw) ? 'ok' : 'grey') + '">' + esc(sw.status === 'taken' ? (swapMine(sw) ? T('You’re serving') : T('Someone else took it')) : sw.status === 'declined' ? T('Said no') : sw.status === 'stopped' ? T('No longer needed') : T('Past')) + '</span>') + '</div>';
  }
  /** What happened to my own ask (under the turn on Me → Serving). */
  function swapLine(sw) {
    if (!sw) return '';
    if (sw.swap) return sw.status === 'taken' ? SwapUI.passedLine(sw) : '';
    if (sw.mode === 'next') {   // "Ask the next free person": the person who can't come sees how it is going
      if (sw.status === 'asked') return T('{name} has until {time} to answer', { name: chainName(sw, sw.toId), time: untilText(sw.untilMs) });
      if (sw.status === 'needed') return T('Nobody could take your place. Your leader and the church office have been told.');
      return sw.status === 'taken' ? T('{name} is taking your place.', { name: toWho(sw) }) : '';
    }
    if (sw.status === 'asked' && (sw.toIds || []).length) return T('You asked everyone in this position to take your place – waiting for someone to say yes.');
    if (sw.status === 'asked') return T('You asked {name} to take your place – waiting for their answer.', { name: toWho(sw) });
    if (sw.status === 'taken') return T('{name} is taking your place.', { name: toWho(sw) });
    return T('{name} can’t take your place.', { name: toWho(sw) });
  }

  /* ---------- Who's serving with you (crews; id = the service's id) ----------
   * Volunteers can't read each other's turns, so the roster team's app keeps, for each upcoming service, the names (short) and
   * positions of the people serving there – read only by them (firestore.rules crews). Off when the church switches it off
   * (Settings → Church Services: settings.crewView). Kept up to date a moment after anything changes on a planner's device. */
  function shortName(p) { var f = (p.preferredName || p.firstName || '').trim(), l = (p.lastName || '').trim(); return (f + (l ? ' ' + l.charAt(0) + '.' : '')).trim(); }
  function crewOn() { return (S.settings() || {}).crewView !== false; }
  var crewTimer = null;
  function syncCrews() {
    if (!manager() || (S.preview && S.preview()) || !H.user()) return;
    var t = H.today(), svcs = S.list('services').filter(function (x) { return x.date >= t; }), ids = svcs.filter(function (x) { return !R.isCancelled(x); }).map(function (x) { return x.id; });
    var want = crewOn() ? R.crews({ people: S.list('people'), assignments: S.list('assignments') }, ids, shortName) : {};
    svcs.forEach(function (x) {
      var have = S.get('crews', x.id), w = want[x.id];
      if (!w) { if (have) S.remove('crews', x.id); return; }
      if (!have || JSON.stringify([have.people, have.list]) !== JSON.stringify([w.people, w.list])) S.put('crews', { id: x.id, people: w.people, list: w.list });
    });
  }
  /** What each leader needs to make their own team's roster (teamPools; R.teamPool): only for teams set to "Department leaders". Kept up to
   *  date like the crews. Days away are dates only, and include approved leave of staff on that team (decided 7 Dec 2026): the leader sees
   *  "Away" on those days, never the kind of leave, the reason or anything else about it. */
  function syncPools() {
    if (!manager() || (S.preview && S.preview()) || !H.user()) return;
    var data = { people: S.list('people'), positions: S.list('positions'), skills: S.list('skills'), blockouts: S.list('blockouts'), groups: S.list('groups'),
      leave: awayList().filter(function (a) { return a.kind === 'leave'; }), staffIds: S.rosterExtras().staffIds };   // staffIds: the "s" mark (employed staff: yes – nothing about leave)
    var want = {}; S.list('teams').forEach(function (t) { if (t.rosteredBy === 'leaders' && (t.leaderIds || []).length) want[t.id] = R.teamPool(data, t.id, H.today(), shortName); });
    Object.keys(want).forEach(function (id) {
      var have = S.get('teamPools', id), w = want[id];   // ids: who a leader may ask about days away; people carry the marks s, d and m (R.teamPool)
      if (!have || R.poolSig(have) !== R.poolSig(w)) S.put('teamPools', Object.assign({ id: id }, w));
    });
    S.list('teamPools').slice().forEach(function (x) { if (!want[x.id]) S.remove('teamPools', x.id); });
  }
  /** What the church office's app does by itself (Store.openDue, startDrafts): the next roster opens as a draft once its reminder date has come;
   *  and in a church with no scheduled positions at all, drafts are on from the first time an Administrator opens Rosters. */
  function byItself() {
    if (!H.isOn('rosters') || !manager()) return;
    var again = function (did) { if (did && onPage() && !(document.getElementById('modal') || {}).firstChild) H.render(); };
    S.openDue().then(function (made) { again(made.length > 0); });
    if (onPage() && H.can('*')) S.startDrafts().then(again);
  }
  function onPage() { return /^#\/rosters(\/|\?|$)/.test(location.hash); }
  function crewNow() { if (!manager()) return; try { syncCrews(); syncPools(); S.clearDrafts(); byItself(); } catch (e) { console.error(e); } }
  if (S.onChange) S.onChange(function () { if (!manager()) return; clearTimeout(crewTimer); crewTimer = setTimeout(function () { S.awake(crewNow); }, 1200); });   // clearDrafts: draft places of someone who stopped, dropped that service or is on a break
  /** Under a turn on Me → Serving: who else is serving at that service – your own team first, then the others by team. */
  function crewCard(a) {
    var u = H.user(), c = S.get('crews', a.serviceId); if (!u || !c || !crewOn() || a.status === 'declined') return '';
    var list = (c.list || []).filter(function (x) { return x.id !== u.id; }); if (!list.length) return '';
    var my = (pos(a.positionId) || {}).teamId, order = teams().map(function (t) { return t.id; }), groups = {};
    list.forEach(function (x) { var tid = (pos(x.p) || {}).teamId || ''; (groups[tid] = groups[tid] || []).push(x); });
    var keys = Object.keys(groups).sort(function (x, y) { return (y === my) - (x === my) || order.indexOf(x) - order.indexOf(y); });
    return '<details class="crew"><summary>' + esc(TN('{n} other person serving with you', '{n} others serving with you', list.length)) + '</summary>' + keys.map(function (tid) {
      var tm = team(tid);
      var one = function (x) { return '<div class="crew-p"><span class="crew-n">' + esc(x.n) + '</span><small>' + esc((pos(x.p) || {}).name || '') + '</small></div>'; }, by = [], seen = {};
      groups[tid].forEach(function (x) { var k = TeamsUI.crewTeam(x); if (k && !seen[k]) { seen[k] = 1; by.push(k); } });
      return '<div class="crew-team"><p class="crew-h">' + esc(tm ? tm.name : T('Other')) + (tid === my ? ' · ' + esc(T('your department')) : '') + '</p>' +
        groups[tid].filter(function (x) { return !TeamsUI.crewTeam(x); }).map(one).join('') +
        by.map(function (k) { return '<p class="crew-lineup">' + esc(k) + '</p>' + groups[tid].filter(function (x) { return TeamsUI.crewTeam(x) === k; }).map(one).join(''); }).join('') + '</div>';
    }).join('') + '</details>';
  }

  /* ---------- "Are you away?" before planning a term (awayAsks) ----------
   * The roster team asks every volunteer (who uses the app) whether they'll be away; each answers "I'm free" or adds days
   * away. Rosters shows who has answered, with a reminder for the rest. */
  function askOpen(q) { return q && q.to >= H.today(); }
  function askDates(q) { return H.fmt(q.from) + ' – ' + H.fmt(q.to, true); }
  function answered(q, pid) { return (q.free || []).indexOf(pid) >= 0 || (q.away || []).indexOf(pid) >= 0; }
  function myAsks() { var u = H.user(); return u ? S.find('awayAsks', function (q) { return askOpen(q) && (q.people || []).indexOf(u.id) >= 0 && !answered(q, u.id); }) : []; }
  function askCard(q) {
    var u = H.user(); if (!q || !u) return '';
    var done = answered(q, u.id);
    return '<div class="note info away-ask"><b>' + esc(T('Planning the roster for {dates}', { dates: askDates(q) })) + '</b><br>' +
      (done ? esc((q.free || []).indexOf(u.id) >= 0 ? T('Thank you – you said you’re free.') : T('Thank you – your days away are noted.')) :
        esc(T('Are you away on any Sundays then? Please tell us before the roster is made.')) +
        '<span class="btns" style="margin-top:8px"><button class="btn small" data-act="rosters:addaway" data-from="' + esc(q.from) + '" data-to="' + esc(q.to) + '">' + H.icon(H.ICON.plus, 16) + T('Add days away') + '</button>' +
        '<button class="btn small ok" data-act="rosters:awayfree" data-id="' + esc(q.id) + '">' + T('I’m free – no days away') + '</button></span>') + '</div>';
  }
  /** Mark my answer on every open ask I haven't answered yet. */
  function markAsks(pid, key) {
    S.find('awayAsks', function (q) { return askOpen(q) && (q.people || []).indexOf(pid) >= 0 && !answered(q, pid); }).forEach(function (q) {
      q = JSON.parse(JSON.stringify(q)); q[key] = (q[key] || []).concat([pid]); S.put('awayAsks', q, key === 'free' ? 'Said they have no days away' : 'Added days away (asked before planning)');
    });
  }
  /** Who to ask: everyone on a team who isn't taking a break, is active and can sign in (not me). */
  function askWho() {
    var me = H.user(), ids = [];
    S.list('skills').forEach(function (k) { var p = person(k.personId); if (!R.onBreak(k, pos(k.positionId), H.today()) && p && p.active !== false && ids.indexOf(p.id) < 0 && (!me || p.id !== me.id)) ids.push(p.id); });
    return { use: ids.filter(signsIn), missed: ids.filter(function (id) { return !signsIn(id); }).length };
  }
  function askNote(q, ids, remind) {
    var me = H.user(); if (!H.isOn('messages') || !ids.length) return 0;
    var m = Msg.rosterNote('awayask', ids, [q.id], me, remind ? T('Reminder: are you away soon?') : T('Are you away soon?'),
      T('We’re planning the roster for {dates}. Are you away on any Sundays then? Open Me → Serving to add your days away, or tap “I’m free”.', { dates: askDates(q) }));
    if (m.error) return 0;
    S.put('messages', m, (remind ? 'Reminded ' : 'Asked ') + ids.length + ' volunteers about days away'); return ids.length;
  }
  /* ---------- "Ask your department for dates they are away" before a roster is due (catch-up plan step 4; the logic is RosterCore.awayPrompts / askCount
   * and Store.awayPrompts, awayAskWho, askAway – a screen only shows it, and never works out dates, who is prompted or who may ask).
   * Counts and names of who hasn't answered – never anyone's dates or reasons. ---------- */
  /** "February 2027"; for a longer roster "January to March 2027", "January to June 2027" (the year once, where the language writes it last). */
  function blockName(months) {
    var a = months[0], b = months[months.length - 1], first = monthName(a), year = ' ' + a.slice(0, 4); if (months.length < 2) return first;
    if (a.slice(0, 4) === b.slice(0, 4) && first.slice(-5) === year && monthName(b).slice(-5) === year) first = first.slice(0, -5);
    return T('{first} to {last}', { first: first, last: monthName(b) });
  }
  /** What this person is asked to do now: [{ teamId, due, ask }], only for the teams they may ask. */
  function prompts() { return (S.awayPrompts ? S.awayPrompts() : []).filter(function (p) { return H.can('rosters.askAway', p.teamId); }); }
  function promptFor(teamId) { return prompts().filter(function (p) { return p.teamId === teamId; })[0] || null; }
  /** Who would be asked, and how many of them can't sign in yet (as "Ask who's away" does). */
  function promptWho(teamId) {
    var p = promptFor(teamId), ids = S.awayAskWho(teamId, p ? p.due.to : '') || [];   // the last day asked about: a break that ends before it doesn't leave anyone out
    return { use: ids.filter(signsIn), missed: ids.filter(function (id) { return !signsIn(id); }).length };
  }
  /** Who hasn't replied, grouped by service → department → position → names (display only: it uses the lists this phone already holds,
   *  Serving.placePeople does the grouping). Services start open, departments closed; anyone with no service, department or position
   *  is in a last group "Not yet placed", never left out. Names are shown as the card always showed them. */
  function waitingList(ids) {
    var nm = function (id) { return H.name(person(id)); };
    var g = Serving.placePeople(ids, { skills: S.list('skills'), positions: S.list('positions'), teams: S.list('teams'), settings: S.settings(), nameOf: nm });
    var names = function (list) { return list.map(function (id) { return esc(nm(id)); }).join(', '); };
    var count = function (n) { return ' <span class="muted">· ' + n + '</span>'; };
    var html = g.groups.map(function (x) {
      if (!x.slot) return '<details class="away-svc" open><summary>' + esc(T('Not yet placed')) + count(x.ids.length) + '</summary><p class="small">' + names(x.ids) + '</p></details>';
      var all = [];
      x.departments.forEach(function (dp) { dp.positions.forEach(function (q) { q.ids.forEach(function (id) { if (all.indexOf(id) < 0) all.push(id); }); }); });
      return '<details class="away-svc" open><summary>' + esc(slotName(x.slot.id)) + count(all.length) + '</summary>' + x.departments.map(function (dp) {
        var n = []; dp.positions.forEach(function (q) { q.ids.forEach(function (id) { if (n.indexOf(id) < 0) n.push(id); }); });
        return '<details class="away-dept"><summary>' + esc(dp.team.name) + count(n.length) + '</summary>' + dp.positions.map(function (q) {
          return '<p class="small away-pos"><b>' + esc(q.position.name) + '</b>: ' + names(q.ids) + '</p>';
        }).join('') + '</details>';
      }).join('') + '</details>';
    }).join('');
    return '<div class="away-groups">' + html + (g.many ? '<p class="small muted">' + esc(T('Some people appear more than once because they serve in more than one place.')) + '</p>' : '') + '</div>';
  }
  /** The Home card: one for each roster the person is asked to find out about (a team leader's team; the office's teams). Nothing when it isn't time. */
  function awayCard() {
    return prompts().map(function (p) {
      var d = p.due, t = p.teamId ? team(p.teamId) : null, c = p.ask ? R.askCount(p.ask) : null, months = blockName(d.months), date = H.fmt(d.due, true);
      // Team names: the leader's own team; for the office, the teams it rosters (R.asksAway) – never guessed, so with none we say so in general words
      var teamNames = p.teamId ? (t && t.name ? [t.name] : []) : S.find('teams', function (x) { return R.asksAway(x) === 'office' && x.name; }).map(function (x) { return x.name; }).sort();
      var who = '<b>' + esc(T('Departments: {names}. Everyone who serves in them is asked for their dates away.', { names: teamNames.length ? teamNames.join(', ') : T('the departments the church office rosters') })) + '</b> · ';
      var line = d.late ? T('The roster for {months} was due on {date}. It’s not too late to ask.', { months: months, date: date }) : T('The roster for {months} is due on {date}. The church office needs replies by then.', { months: months, date: date });
      var body;
      if (!c) body = '<button class="btn soft" data-act="rosters:askteam" data-t="' + esc(p.teamId) + '">' + H.icon(CAL_OFF, 18) + T('Ask my department') + '</button>';
      else if (c.waiting.length) {
        var names = c.waiting.filter(function (id) { return person(id); });
        body = '<p class="away-count"><b>' + esc(T('{n} of {all} have replied', { n: c.answered, all: c.asked })) + '</b></p>' +
          '<button class="btn soft" data-act="rosters:awayremind" data-id="' + esc(p.ask.id) + '">' + H.icon(BELL, 16) + T('Remind those who haven’t replied') + '</button>' +
          (names.length ? '<details class="pos-names"><summary>' + esc(TN('{n} person hasn’t replied yet', '{n} people haven’t replied yet', c.waiting.length)) + '</summary>' + waitingList(names) + '</details>' : '');
      } else body = '<p class="away-count"><b>' + esc(T('Everyone has answered')) + '</b> · ' + esc(T('{n} of {all} have replied', { n: c.answered, all: c.asked })) + '</p>';
      return '<section class="panel away-panel away-home" data-t="' + esc(p.teamId) + '" style="margin-bottom:14px"><h2>' + H.icon(CAL_OFF, 18) + ' ' + esc(T('Ask volunteers when they’ll be away')) + '</h2>' +
        '<p class="muted">' + who + esc(line) + '</p>' + body + '</section>';
    }).join('');
  }
  /** The confirm window: who will be asked (and how many can't sign in yet), then Ask them. */
  function askTeamDialog(teamId) {
    var p = promptFor(teamId); if (!p || p.ask) return;
    var w = promptWho(teamId), t = teamId ? team(teamId) : null;
    H.modal(H.dialogHead(T('Ask your department for dates they are away'), (t ? t.name + ' · ' : '') + T('The roster for {months} is due on {date}.', { months: blockName(p.due.months), date: H.fmt(p.due.due, true) })) + '<div class="dlg-body">' +
      '<p>' + esc(T('They add their days away, or say they’re free. You will see how many have answered, never their dates.')) + '</p>' +
      (w.use.length ? '<p class="hint" id="at-n">' + esc(TN('{n} volunteer will be asked in Messages', '{n} volunteers will be asked in Messages', w.use.length)) + (w.missed ? ' · ' + esc(TN('{n} can’t sign in to Church & Trellis yet – reach them by email, WhatsApp or SMS', '{n} can’t sign in to Church & Trellis yet – reach them by email, WhatsApp or SMS', w.missed)) : '') + '</p>'
        : '<p class="note bad" id="at-none">' + esc(T('Nobody serving in a department can sign in to Church & Trellis yet.')) + '</p>') + '</div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button>' + (w.use.length ? '<button class="btn main" data-act="rosters:askteamgo" data-t="' + esc(teamId) + '">' + T('Ask them') + '</button>' : '') + '</div>', T('Ask your department for dates they are away'));
  }
  function person(id) { return S.get('people', id); }
  var byName = H.byName;
  /** A person's name, which opens their page when the viewer may see people (their page shows only what that person may see). */
  function nameLink(p) {
    if (!p) return '<b>' + esc(T('Someone')) + '</b>';
    var open = H.can('*') || H.can('people.view') || H.can('people.basic') || p.id === (H.user() || {}).id;
    return open ? '<a class="name-chip" href="#/people/p/' + esc(p.id) + '">' + esc(H.name(p)) + '</a>' : '<b>' + esc(H.name(p)) + '</b>';
  }
  function pos(id) { return S.get('positions', id); }
  function team(id) { return S.get('teams', id); }

  /** Away = blockout dates + approved leave from the Leave app. */
  function awayList() {
    var out = S.list('blockouts').map(function (b) { return Object.assign({ personId: b.personId, from: b.from, to: b.to || b.from, reason: b.reason || 'Away', id: b.id, kind: 'blockout' }, R.awayMore(b)); });   // awayMore: one service only, or a day that repeats
    var lv = S.leave();
    // Leave (decided 4 Dec 2026): someone else's leave is seen as leave only by Administrators and the Rector; the kind of leave
    // and its reason only by the person themselves and Administrators (reasons can be about health – POPIA). The people who
    // make rosters (Roster coordinators, Pastors with the rosters tick, Children's ministry) see only "Away", so nobody is
    // rostered while away; everyone else doesn't see others' leave at all. (Live, they don't even receive it: see
    // Store.rebuildLeave and firestore.rules away.)
    var me = H.user(), mine = function (r) { return !!me && r.staffId === me.id; }, full = function (r) { return H.can('*') || mine(r); };
    var seesLeave = H.can('*') || H.isRector(), seesAway = seesLeave || H.can('rosters.manage') || H.can('medical');
    if (lv) lv.requests.forEach(function (r) {
      if (r.status !== 'Approved' || !(mine(r) || seesAway)) return;
      if (!mine(r) && !seesLeave) { out.push({ personId: r.staffId, from: r.start, to: r.end, reason: 'Away', kind: 'leave', hideLeave: true }); return; }
      var t = full(r) && r.type ? (lv.types.filter(function (x) { return x.code === r.type; })[0] || { name: r.type }).name : '';
      var why = full(r) ? String(r.reason || '').trim() : '';
      out.push({ personId: r.staffId, from: r.start, to: r.end, reason: 'On leave' + (t || why ? ': ' + [t, why].filter(Boolean).join(' – ') : ''), kind: 'leave' });
    });
    return out;
  }
  /** The roster as the planning sees it: a cancelled service isn't on it (nobody is asked for it, it has no gaps), and its people are kept out of sight. */
  function engineData(extra) {
    var st = S.settings(), all = S.list('services'), svcs = all.filter(function (s) { return !R.isCancelled(s); }), off = {};
    all.forEach(function (s) { if (R.isCancelled(s)) off[s.id] = true; });
    return { people: S.list('people'), positions: orderedPositions().map(function (p) { return Object.assign({}, p, { communion: Serving.isCommunion(p) }); }), skills: S.list('skills'), services: svcs,
      assignments: S.list('assignments').filter(function (a) { return !off[a.serviceId]; }).concat(extra || []), groups: S.list('groups'), away: awayList(), slotName: slotName, specialSlots: specialIds(),
      noCommunion: svcs.filter(function (s) { return !Serving.hasCommunion(s, st); }).map(function (s) { return s.id; }),
      cancelled: all.filter(function (s) { return R.isCancelled(s); }),   // teams: a cancelled Sunday still counts as the turn of the team that was due (js/roster.js rota)
      staffIds: S.rosterExtras().staffIds, rosterDouble: S.rosterExtras().rosterDouble };   // employed staff and the church's switch (roster-conflicts-design.md)
  }
  function orderedPositions() {
    var t = teams().map(function (x) { return x.id; }), all = S.list('positions');
    return all.slice().sort(function (a, b) { return t.indexOf(a.teamId) - t.indexOf(b.teamId) || all.indexOf(a) - all.indexOf(b); });
  }
  /** The departments in the church's order (Teams → drag). */
  function teams() { return Serving.orderTeams(S.list('teams')); }
  /** How many services the roster shows side by side (three on a phone, two on a small one – swipe sideways for more; as many as fit the screen until someone chooses). */
  function cols() { return narrow() ? phoneCols() : state.view === 'fit' ? fitCols() : state.cols; }
  function phoneCols() { return window.innerWidth < 380 ? 2 : 3; }
  /** As many services as fit comfortably beside the Position column (about 200px each). */
  function fitCols() {
    var m = document.querySelector('main'), w = (m ? m.clientWidth : Math.min(window.innerWidth - 248, 1180)) - 64;
    return Math.max(1, Math.min(16, Math.floor((w - 180) / 200)));
  }
  /** A month or a quarter: how many months the roster shows (0 when it shows a number of services). */
  function months() { return narrow() ? 0 : state.view === 'month' ? 1 : state.view === 'quarter' ? 3 : 0; }
  function addMonths(d, k) { var x = new Date(+d.slice(0, 4), +d.slice(5, 7) - 1 + k, +d.slice(8, 10)); return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2); }
  /** A position only runs at some services (e.g. Creche Duty at 8:00): elsewhere its cell is shown as not needed. */
  /** A special service (Good Friday…) only has the positions chosen for it; a Sunday one every position unless narrowed down. */
  function specialIds() { return Serving.specialSlots(S.settings()).map(function (x) { return x.id; }); }
  function runsAt(p, s) { return R.runsAt(p, s, specialIds()) && !noCommunionFor(p, s); }
  /** How many people a position needs at one regular service (its own number there, else the same everywhere). */
  function neededSlot(p, slotId) { var n = p.neededBy && p.neededBy[slotId]; return typeof n === 'number' && n >= 1 ? n : (p.needed || 1); }
  /** The row label on the roster: "2 needed", or "1–2 needed" when the services shown need different numbers. */
  function neededLabel(p, svcs) {
    var ns = svcs.filter(function (s) { return runsAt(p, s); }).map(function (s) { return R.neededFor(p, s); });
    if (!ns.length) ns = [p.needed || 1];
    var lo = Math.min.apply(null, ns), hi = Math.max.apply(null, ns);
    return lo === hi ? T('{n} needed', { n: lo }) : T('{a}–{b} needed', { a: lo, b: hi });
  }
  /** A communion role (Communion – Providing, Servers…) at a service without Holy Communion: nobody is asked. */
  function noCommunionFor(p, s) { return Serving.isCommunion(p) && !Serving.hasCommunion(s, S.settings()); }
  var EYE = 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z';   // the eye
  var EYE_OFF = 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM4 4l16 16';   // the eye, crossed out
  /** A hidden service's name as the roster shows it ("5pm service"). */
  function hiddenName(v) { var s = S.find('services', function (x) { return Serving.slotOf(x) === v; })[0]; return s ? s.name : slotName(v); }
  /** "8am services" for all the 8am services. */
  function allOf(name) { return /service$/i.test(name) ? name + 's' : name; }
  function slotName(id) { return Serving.slotLabel(id, S.settings()); }
  function narrow() { return window.innerWidth < 700; }
  function upcoming() { var t = H.today(); return S.list('services').filter(function (s) { return s.date >= t && !R.isCancelled(s); }).sort(Serving.byWhen); }
  function inView() {
    var all = S.list('services').slice().sort(Serving.byWhen).filter(function (s) { return state.hidden.indexOf(Serving.slotOf(s)) < 0; });
    var first = all.findIndex(function (s) { return s.date >= H.today(); }); if (first < 0) first = Math.max(0, all.length - 4);
    // Nobody has moved the grid: it starts at the first service of the roster being made, so that it agrees with the summary above it
    if (!state.moved) { var open = firstOpen(), at = open ? all.findIndex(function (s) { return s.date >= H.today() && R.monthOf(s.date) === open; }) : -1; state.start = at >= 0 ? at - first : 0; }
    if (months()) {   // a month or a quarter from the first service in view (it may run off the screen: the slider moves across)
      var j = Math.max(0, Math.min(all.length - 1, first + state.start)); state.start = j - first;
      if (!all.length) return [];
      var end = addMonths(all[j].date, months());
      return all.slice(j).filter(function (s) { return s.date < end; });
    }
    var n = cols(), i = Math.max(0, Math.min(Math.max(0, all.length - n), first + state.start));
    state.start = i - first;   // at the end of the list: the last few services, not one column on its own
    return all.slice(i, i + n);
  }
  /** "Go to a date": the roster from the first service on or after that day (to fill in a Sunday further ahead). */
  function goTo(d) {
    var all = S.list('services').slice().sort(Serving.byWhen), t = H.today();
    var first = all.findIndex(function (s) { return s.date >= t; }); if (first < 0) first = Math.max(0, all.length - 4);
    var i = all.findIndex(function (s) { return s.date >= d; }); if (i < 0) i = all.length - 1;
    state.start = i - first; movedGrid(); state.pin = ''; H.render();
  }
  if (typeof document !== 'undefined') document.addEventListener('change', function (e) { if (e.target && e.target.id === 'ro-date' && e.target.value) goTo(e.target.value); });
  // The slider above the roster and the roster's own scroll bar move together.
  if (typeof document !== 'undefined') {
    document.addEventListener('input', function (e) {
      if (!e.target || e.target.id !== 'ro-slide') return;
      var w = document.getElementById('ro-wrap'); if (w) w.scrollLeft = (w.scrollWidth - w.clientWidth) * e.target.value / 100;
    });
    document.addEventListener('scroll', function (e) {
      if (!e.target || e.target.id !== 'ro-wrap') return;
      var w = e.target, r = document.getElementById('ro-slide'), room = w.scrollWidth - w.clientWidth;
      if (r && document.activeElement !== r) r.value = room > 0 ? Math.round(w.scrollLeft / room * 100) : 0;
    }, true);
    window.addEventListener('resize', fitSlider);
    // "Fits your screen": a wider or narrower window shows more or fewer services.
    var fitWas = 0;
    window.addEventListener('resize', function () {
      if (state.view !== 'fit' || !document.getElementById('ro-wrap')) return;
      var n = narrow() ? phoneCols() : fitCols(); if (n !== fitWas) { fitWas = n; H.render(); }
    });
  }
  /** The slider only shows when there is more roster than fits on the screen. */
  function fitSlider() {
    var w = document.getElementById('ro-wrap'), r = document.querySelector('.ro-slide');
    if (w && r) r.hidden = w.scrollWidth - w.clientWidth < 4;
  }

  function tabs(active) {
    // Rosters is the planners' workroom; everyone's own serving (their turns, positions, days away) is on Me → Serving
    // Someone who only sets service dates (a Pastor, the church secretary) gets the way back above the title (head), not the planners' tabs
    if (!manager()) return '';
    // Three tabs (Days away is reached from Roster; Services and Serving together from Set up) and Dates for those who set them. Each has a
    // tooltip saying what it holds (hover, or press and hold on a phone)
    var t = [['', T('Roster'), T('Who is serving at each service. Fill the places, check and publish.')],
      ['teams', narrow() ? T('Departments') : T('Departments and positions'), T('The departments, the positions, who can fill each one, and the teams.')],
      ['setup', T('Set up'), T('Services, how often rosters are made, who rosters each department, serving together and conflicts.')]]
      .concat(setsDates() ? [['dates', T('Dates'), T('The Sundays and special services coming up. Add, move or cancel them.')]] : []);
    return '<nav class="seg" aria-label="' + T('Rosters') + '" style="margin-bottom:var(--s4)">' + t.map(function (x) { return '<a href="#/rosters' + (x[0] ? '/' + x[0] : '') + '" title="' + esc(x[2]) + '" class="' + (x[0] === active ? 'on' : '') + '"' + (x[0] === active ? ' aria-current="page"' : '') + '>' + x[1] + '</a>'; }).join('') + '</nav>';
  }
  /** Above the title for everyone but the planners: back to their own serving, and to the service dates for those who set them. */
  function wayBack(active) { return '<div class="crumb-bar">' + H.back('#/me/serve', T('My serving')) + (active !== 'dates' && setsDates() ? '<a class="crumb" href="#/rosters/dates">' + T('Service dates') + '</a>' : '') + '</div>'; }
  /** way: what stands above the title; when left out, the planners get nothing (they have the tabs) and everyone else the way back. */
  function head(title, lead, btns, way) { return (way === undefined ? (manager() ? '' : wayBack()) : way) + '<div class="page-head"><div><h1>' + esc(title) + '</h1><p class="lead">' + lead + '</p></div>' + (btns ? '<div class="btns">' + btns + '</div>' : '') + '</div>'; }

  /* ---------- Holy Communion on a date (the chip under each service in the roster) ---------- */
  var CHALICE = 'M7 3h10l-1 7a4 4 0 0 1-8 0zM12 14v7M8 21h8';
  /** Communion at this service? Shown under its date; Roster coordinators tap it to change it for that day only. */
  function communionChip(s, st) {
    var on = Serving.hasCommunion(s, st), oneOff = typeof s.communion === 'boolean';
    var label = T(on ? 'Communion' : 'No communion') + (oneOff ? ' *' : '');
    var attrs = manager() ? ' data-act="rosters:communion" data-s="' + esc(s.id) + '" aria-label="' + esc(T('Holy Communion at this service: change it for this day')) + '"' : ' disabled';
    return '<button class="comm-chip' + (on ? ' on' : '') + '"' + attrs + (oneOff ? ' title="' + esc(T('Changed for this day only')) + '"' : '') + '>' + (on ? H.icon(CHALICE, 14) : '') + esc(label) + '</button>';
  }
  function communionDialog(id) {
    var s = S.get('services', id); if (!s) return;
    var st = S.settings(), usual = Serving.usualCommunion(s, st), cur = typeof s.communion === 'boolean' ? (s.communion ? 'yes' : 'no') : 'usual';
    var asked = S.find('assignments', function (a) { var p = pos(a.positionId); return a.serviceId === s.id && a.status !== 'declined' && Serving.isCommunion(p); }).length;
    var b = function (v, title, sub) {
      return '<button class="btn choice' + (cur === v ? ' on' : '') + '" aria-pressed="' + (cur === v) + '" data-act="rosters:communionset" data-s="' + esc(s.id) + '" data-v="' + v + '"><b>' + (v === 'yes' ? H.icon(CHALICE, 16) : '') + esc(title) + '</b><span class="small muted">' + esc(sub) + '</span></button>';
    };
    H.modal(H.dialogHead(T('Holy Communion'), H.fmt(s.date, true) + ' · ' + s.time + ' · ' + s.name) + '<div class="dlg-body"><div class="choices">' +
      b('usual', T('As usual'), T(usual ? 'Communion, as usual for this service' : 'No communion, as usual for this service')) +
      b('yes', T('Communion this time'), T('Ask for communion servers and providers for this day')) +
      b('no', T('No communion this time'), T('Nobody is asked for communion on this day')) + '</div>' +
      (asked ? '<p class="hint">' + esc(TN('{n} person is already on the roster for communion that day. They stay on it unless you take them off.', '{n} people are already on the roster for communion that day. They stay on it unless you take them off.', asked)) + '</p>' : '') +
      '<p class="hint">' + T('The usual pattern for each service is under Rosters → Set up → Services.') + '</p></div>', T('Holy Communion'));
  }
  function setCommunion(id, v) {
    var s = S.get('services', id); if (!s) return;
    s = Object.assign({}, s); if (v === 'usual') delete s.communion; else s.communion = v === 'yes';
    S.put('services', s, 'Holy Communion on ' + s.date + ' (' + s.time + '): ' + (v === 'usual' ? 'as usual' : v === 'yes' ? 'yes, this time' : 'no, this time'));
    H.closeModal(); H.render(); H.toast(T('Saved'));
  }

  /** A person's turns still to come in the role a skill is for. */
  function comingTurns(k) {
    return S.find('assignments', function (a) { var s = S.get('services', a.serviceId); return a.personId === k.personId && a.positionId === k.positionId && !!s && s.date >= H.today(); });
  }

  /* ---------- cancelling a service (the ⋯ under a service's date on the roster) ---------- */
  /** Who is on a service, still coming (said yes or not replied yet) and has been told they are on it (not a draft, nor waiting
   *  for Send updates), by person: { personId: [assignment ids] }. The church secretary on Basic access has only the names in the
   *  directory, so people whose name they can't see are told too. */
  function crewByPerson(s) {
    var by = {};
    S.find('assignments', function (a) { return a.serviceId === s.id && a.status !== 'declined' && (person(a.personId) || !knowsSignIns()) && !held(a) && !lateWaiting(a); }).forEach(function (a) { (by[a.personId] = by[a.personId] || []).push(a.id); });
    return by;
  }
  /** The warm message to someone on a service that was cancelled (note 'cancelled') or put back (note 'back'): { title, body }, in this device's language. */
  function cancelWords(s, note, who) {
    var d = H.fmt(s.date, true), name = who ? (who.preferredName || who.firstName || '') : '';
    if (note === 'back') return { title: T('Good news: the {service} on {date} is back on', { service: s.name, date: d }),
      body: T('Hi {name}, good news – the {service} on {date} is back on! You’re on the roster again for what you were asked to do. Thank you for serving! 🙏', { name: name, service: s.name, date: d }) };
    return { title: T('Your {service} on {date} is cancelled', { service: s.name, date: d }),
      body: T('Hi {name}, just a friendly note that the {service} on {date} won’t be taking place{why}. You’re off the hook that day, and we’re so grateful for the way you serve. If it’s put back on, we’ll let you know. See you soon! 🙏',
        { name: name, service: s.name, date: d, why: s.cancelReason ? ' (' + s.cancelReason + ')' : '' }) };
  }
  /** What a 'cancelled' or 'back' message says, from the service it is about, for the person reading it (Messages); null when that service is gone. */
  function cancelNote(m, who) {
    var a = (m.turns || []).map(function (id) { return S.get('assignments', id); }).filter(Boolean)[0], s = a && S.get('services', a.serviceId);
    if (Msg.isChange(m)) { var c = Msg.changeOf(m); return s && c ? placeWords(s, c) : null; }   // a new time or venue: also the note 'back', but not that it is back on
    return s ? cancelWords(s, m.roster, (who && S.get('people', who.id)) || who) : null;
  }
  /** Tell everyone on a service that it is cancelled (or back on). Returns { sent, missed } – missed: people who can't open Church & Trellis yet. */
  function tellService(s, note) {
    var me = H.user(), out = { sent: 0, missed: 0 }; if (!me || !H.isOn('messages')) return out;
    var by = crewByPerson(s);
    Object.keys(by).forEach(function (pid) {
      if (pid === me.id) return;
      if (!signsIn(pid)) { out.missed++; return; }
      var w = cancelWords(s, note, person(pid)), m = Msg.rosterNote(note, [pid], manager() ? by[pid] : by[pid].slice(0, 1), me,   // a Pastor or the secretary: one turn (firestore.rules dayNote)
        w.title, w.body);
      if (m.error) return;
      S.put('messages', m, note === 'back' ? 'Told someone their service is back on' : 'Told someone their service is cancelled'); out.sent++;
    });
    return out;
  }
  function cancelDialog(id) {
    var s = S.get('services', id); if (!s || !setsDates()) return;
    var back = R.isCancelled(s), mates = R.cancelTargets(S.list('services'), id, true, back).length - 1, by = crewByPerson(s), n = Object.keys(by).length, canTell = n && H.isOn('messages');
    H.modal(H.dialogHead(back ? T('Put this service back') : T('Cancel this service'), H.fmt(s.date, true) + ' · ' + s.time + ' · ' + s.name) + '<div class="dlg-body">' +
      (back ? '<p>' + T('The service goes back on the roster, and so does everyone who was on it.') + '</p>'
        : '<label class="field">' + T('Why? It is shown on the roster') + '<input id="cx-why" maxlength="40" placeholder="' + esc(T('e.g. Public holiday')) + '"></label>' +
          '<p class="hint">' + T('Everyone on the roster stays on it, out of sight, so you can put the service back at any time.') + '</p>') +
      (mates ? '<div class="field" role="radiogroup" aria-label="' + esc(T('Which services')) + '">' +
        '<label class="check"><input type="radio" name="cx-scope" value="one" checked><span>' + esc(T('Only the {service}', { service: s.name })) + '</span></label>' +
        '<label class="check"><input type="radio" name="cx-scope" value="day"><span>' + esc(T('All {n} services on {date}', { n: mates + 1, date: H.fmt(s.date) })) + '</span></label></div>' : '') +
      (canTell ? '<label class="check"><input type="checkbox" id="cx-tell"' + (back ? '' : ' checked') + '><span><b>' + T('Let the people serving know') + '</b><small class="muted" style="display:block;font-weight:400">' +
        esc(TN('{n} person is on the roster. They get a friendly message in Church & Trellis.', '{n} people are on the roster. They get a friendly message in Church & Trellis.', n)) + '</small></span></label>' : '') +
      // The church secretary on Basic access, with "Who's serving with you" off: they can't see who to tell, so say so
      (!canTell && H.isOn('messages') && !knowsSignIns() && S.settings().crewView === false ? '<p class="hint" id="cx-nobody">' + T('You can’t see who is serving, so no message goes from here. Please ask the church office to tell them.') + '</p>' : '') +
      '</div><div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Not now') + '</button><button class="btn main" data-act="rosters:cancelsave" data-s="' + esc(s.id) + '" data-back="' + (back ? 1 : 0) + '">' + (back ? T('Put it back') : T('Yes, cancel it')) + '</button></div>',
      back ? T('Put this service back') : T('Cancel this service'));
  }
  function cancelSave(el) {
    var s = S.get('services', el.dataset.s); if (!s || !setsDates()) return;
    var back = el.dataset.back === '1', why = (document.getElementById('cx-why') || {}).value || '', day = document.querySelector('input[name=cx-scope]:checked'), tellOn = document.getElementById('cx-tell');
    var targets = R.cancelTargets(S.list('services'), s.id, !!day && day.value === 'day', back), tellIt = !!tellOn && tellOn.checked, told = { sent: 0, missed: 0 };
    targets.forEach(function (t) {
      var x = S.put('services', R.setCancelled(t, !back, why), (back ? 'Put the ' : 'Cancelled the ') + t.name + ' service on ' + t.date + (back ? ' back' : why ? ': ' + why : ''));
      if (tellIt) { var r = tellService(x || R.setCancelled(t, !back, why), back ? 'back' : 'cancelled'); told.sent += r.sent; told.missed += r.missed; }
    });
    state.preview = null; H.closeModal(); H.render();
    H.toast((back ? TN('Service put back', '{n} services put back', targets.length) : TN('Service cancelled', '{n} services cancelled', targets.length)) +
      (told.sent ? ' · ' + TN('{n} person told', '{n} people told', told.sent) : '') + (told.missed ? ' · ' + TN('{n} can’t open Church & Trellis yet – tell them yourself', '{n} can’t open Church & Trellis yet – tell them yourself', told.missed) : ''));
    if (back) placeNext(targets.filter(R.untold).map(function (t) { return t.id; }));   // its time or venue changed while it was off, and nobody was told
  }

  /* ---------- Service dates (Rosters → Service dates): which services happen, and when. Who: only Hub.can('rosters.dates') ---------- */
  var DAYS = [TX('Sunday'), TX('Monday'), TX('Tuesday'), TX('Wednesday'), TX('Thursday'), TX('Friday'), TX('Saturday')];
  function setsDates() { return H.can('rosters.dates'); }
  function slotText(x) { return T(DAYS[x.day || 0]) + ' ' + x.label + (x.venue ? ' · ' + x.venue : ''); }
  function slotOptions(list) { return list.map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(slotText(x)) + '</option>'; }).join(''); }
  /** The name a weekly service is given when it is added, so a new venue can be carried into it. */
  function weeklyName(label, venue) { return label + (venue ? ' · ' + venue : '') + ' service'; }
  /** Only the roster team removes a service, with its turns (firestore.rules services). Pastors and the church secretary cancel it. */
  function mayRemove() { return manager(); }
  function dateRow(s, st) {
    var th = Serving.themeOfService(s, st), off = R.isCancelled(s), when = H.fmt(s.date, true);
    var acts = ['<button data-act="rosters:editdate" data-s="' + esc(s.id) + '">' + T('Change time or venue') + '</button>',
      '<button' + (off ? '' : ' class="svc-cancel"') + ' data-act="rosters:cancelsvc" data-s="' + esc(s.id) + '">' + (off ? H.icon(H.ICON.undo, 17) + T('Put this service back…') : T('Cancel this service…')) + '</button>'];
    if (mayRemove()) acts.push('<button class="menu-danger" data-act="rosters:delsvc" data-s="' + esc(s.id) + '">' + T('Remove this service (and its roster)') + '</button>');
    return '<div class="item svc-tint date-row' + (off ? ' cx' : '') + '" data-s="' + esc(s.id) + '" style="--svc-ink:' + th.ink + ';--svc-line:' + th.line + ';--svc-soft:' + th.soft + '"><span class="grow"><b>' + esc(when) +
      (s.special ? ' <span class="tag">' + T('Special') + '</span>' : '') + (off ? ' <span class="tag grey">' + T('Cancelled') + '</span>' : '') + '</b><small>' +
      esc(s.time + ' · ' + s.name + (s.venue && s.name.indexOf(s.venue) < 0 ? ' · ' + s.venue : '') + (off && s.cancelReason ? ' · ' + s.cancelReason : '')) + '</small></span>' +
      H.menu('⋯', acts, 'row-menu', T('More for the {service} on {date}', { service: s.name, date: when })) + '</div>';
  }
  function renderDates() {
    var st = S.settings(), sl = Serving.slots(st), svcs = S.list('services').filter(function (s) { return s.date >= H.today(); }).sort(Serving.byWhen), shown = state.allDates ? svcs : svcs.slice(0, 12);
    var html = head(T('Service dates'), T('The Sundays and special services coming up. Add one, change its time or venue, or cancel it.'),
      '<button class="btn main" data-act="rosters:adddates">' + H.icon(H.ICON.plus, 18) + T('Add services') + '</button>', manager() ? '' : wayBack('dates')) + tabs('dates');
    if (!svcs.length) return html + '<p class="empty">' + T('No services planned') + '</p>';
    html += '<section class="panel"><div class="list">' + shown.map(function (s) { return dateRow(s, st); }).join('') + '</div>' +
      (svcs.length > 12 ? '<p class="ro-all"><button type="button" class="btn quiet" data-act="rosters:alldates">' + (state.allDates ? T('Show fewer') : T('Show all {n}', { n: svcs.length })) + '</button></p>' : '') + '</section>';
    if (manager() && svcs.some(function (s) { return !s.special; })) html += '<details class="sub" id="sv-stopper"><summary>' + T('Stop holding a regular service…') + '</summary><p class="hint">' + T('Removes the upcoming ones (and their rosters) from a date. The regular times and venues are under Settings → Church Services.') + '</p>' +
      '<div class="two"><label class="field">' + T('Service') + '<select id="sv-stop">' + slotOptions(sl) + '</select></label>' +
      '<label class="field">' + T('From') + '<input type="date" id="sv-stop-from" value="' + H.today() + '"></label></div><button class="btn small" data-act="rosters:stopsvc">' + T('Remove these services') + '</button></details>';
    return html;
  }
  /** One window for both ways of adding: a regular service for some weeks, or a special one. */
  function addDatesDialog(kind) {
    var st = S.settings(), sl = Serving.slots(st), special = kind === 'special', specials = Serving.specials(+H.today().slice(0, 4)), groups = [];
    specials.forEach(function (x) { if (groups.indexOf(x.when) < 0) groups.push(x.when); });
    // For the next: 4, 8 or 13 weeks, or to the end of the roster being made (chosen when that is further than 8 weeks)
    var end = rosterEnd(), howFar = [['4', T('4 weeks')], ['8', T('8 weeks')], ['13', T('13 weeks')]], chosen = '8';
    if (end) { howFar.push(['end', T('To the end of {months}', { months: monthName(end.slice(0, 7)) })]); if (end > LeaveCore.iso(LeaveCore.addDays(LeaveCore.parse(H.today()), 56))) chosen = 'end'; }
    var tab = function (k, label) { return '<button type="button" class="' + (k === kind ? 'on' : '') + '" aria-pressed="' + (k === kind) + '" data-act="rosters:adddates" data-k="' + k + '">' + label + '</button>'; };
    var body = !special
      ? '<label class="field req">' + T('Service') + '<select id="sv-slot">' + slotOptions(sl) + '</select><small>' + T('New times or venues are added under Settings → Church Services.') + '</small></label>' +
        '<div class="field">' + T('For the next') + '<div class="pchips" id="sv-n" role="group" aria-label="' + esc(T('For the next')) + '">' + howFar.map(function (c) {
          return '<button type="button" class="pchip' + (c[0] === chosen ? ' on' : '') + '" aria-pressed="' + (c[0] === chosen) + '" data-act="rosters:svn" data-n="' + c[0] + '">' + esc(c[1]) + '</button>';
        }).join('') + '</div><small id="sv-will" aria-live="polite"></small></div>'
      : '<p class="hint" style="margin-top:0">' + T('E.g. Maundy Thursday, Good Friday or Christmas Day. Choose one of the suggestions (the date is filled in) or type your own.') + '</p>' +
        '<label class="field req">' + T('Name') + '<input id="sp-name" list="sp-list" autocomplete="off" placeholder="' + esc(T('e.g. Good Friday')) + '"><datalist id="sp-list">' + specials.map(function (x) { return '<option value="' + esc(x.name) + '">' + esc((x.date ? H.fmt(Serving.specialDate(x.name, H.today()), true) + ' · ' : '') + (x.used || x.when)) + '</option>'; }).join('') + '</datalist></label>' +
        '<div class="two"><label class="field req">' + T('Date') + '<input type="date" id="sp-date" min="' + H.today() + '"></label><label class="field req">' + T('Time') + '<input type="time" id="sp-time" value="' + esc((sl[0] || {}).time || '09:00') + '"></label></div>' +
        '<label class="field">' + T('Campus or venue') + '<input id="sp-venue" placeholder="' + esc(T('Leave empty for the church itself')) + '"></label>' +
        '<label class="field">' + T('Departments like') + '<select id="sp-like">' + slotOptions(sl) + Serving.specialSlots(st).map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(x.label) + '</option>'; }).join('') + '</select><small>' + T('Its positions are the ones chosen for this service under Rosters → Set up → Services.') + '</small></label>' +
        '<details class="sub"><summary>' + T('Ideas by kind of church') + '</summary><div class="hint">' + groups.map(function (g) {
          return '<p style="margin:8px 0 2px"><b>' + esc(g) + '</b></p><p style="margin:0">' + specials.filter(function (x) { return x.when === g; }).map(function (x) { return esc(x.name) + (x.used ? ' <span class="muted">(' + esc(x.used) + ')</span>' : ''); }).join(' · ') + '</p>';
        }).join('') + '</div></details>';
    H.modal(H.dialogHead(T('Add services')) + '<div class="dlg-body"><div class="seg" role="group" style="margin-bottom:14px">' + tab('weekly', T('Every week')) + tab('special', T('A special service')) + '</div>' + body + '</div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="rosters:' + (special ? 'addspecial' : 'addsvc') + '">' + (special ? T('Add special service') : T('Add these services')) + '</button></div>', T('Add services'));
    // The regular service that ran out, when only one did, is chosen already
    var slot = document.getElementById('sv-slot'), short = GettingStarted.datesShort(datesData());
    if (slot) { if (short && short.slot) slot.value = short.slot; slot.addEventListener('change', willAdd); willAdd(); }
    var sn = document.getElementById('sp-name'), sd = document.getElementById('sp-date');
    if (sn && sd) sn.addEventListener('input', function () {
      var d = Serving.specialDate(sn.value.trim(), H.today()); if (d) sd.value = d;   // a suggestion fills in its date
      var sp = Serving.findSpecial(sn.value, S.settings()), like = document.getElementById('sp-like'); if (sp && like) like.value = sp.id;   // and its positions (Good Friday → Good Friday)
    });
  }
  function editDateDialog(id) {
    var s = S.get('services', id); if (!s || !setsDates()) return;
    H.modal(H.dialogHead(T('Change time or venue'), H.fmt(s.date, true) + ' · ' + s.name) + '<div class="dlg-body">' +
      '<label class="field req">' + T('Time') + '<input type="time" id="ed-time" value="' + esc(s.time || '') + '"></label>' +
      '<label class="field">' + T('Campus or venue') + '<input id="ed-venue" value="' + esc(s.venue || '') + '" placeholder="' + esc(T('Leave empty for the church itself')) + '"></label>' +
      '<p class="hint">' + placeHint(s) + '</p></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="rosters:savedate" data-s="' + esc(s.id) + '">' + T('Save') + '</button></div>', T('Change time or venue'));
  }
  function clash(date, time, venue, but) { return S.find('services', function (s) { return s.id !== but && s.date === date && s.time === time && (s.venue || '') === venue; }).length > 0; }
  function saveDate(id) {
    var s = S.get('services', id); if (!s || !setsDates()) return;
    var time = document.getElementById('ed-time').value, venue = document.getElementById('ed-venue').value.trim();
    if (!time) { H.toast(T('Give the service a time'), true); return; }
    if (clash(s.date, time, venue, s.id)) { H.toast(T('There is already a service then'), true); return; }
    // slot stays as it was: an older service without one is known by its time, which is about to change
    var x = Object.assign(R.setPlace(s, time, venue, new Date().toISOString().slice(0, 16).replace('T', ' '), placeServing(s)), { slot: Serving.slotOf(s) });
    var sl = Serving.slots(S.settings()).filter(function (y) { return y.id === x.slot; })[0];
    if (sl && !s.special && s.name === weeklyName(sl.label, s.venue)) x.name = weeklyName(sl.label, venue);
    var changed = s.time !== time || (s.venue || '') !== venue;   // read before the save: s is the record itself
    S.put('services', x, 'Changed the ' + s.name + ' service on ' + s.date + ': ' + time + (venue ? ', ' + venue : ''));
    state.preview = null; H.closeModal(); H.render();
    if (!changed || !placeDialog(id, { saved: true })) H.toast(T('Saved'));
  }

  /* ---------- a new time or venue: "Let the people serving know" (step service-change-tell) ----------
   * After Save, a window says who would be told and the exact words; nothing is ever sent by itself. What the people serving last knew is on the service
   * (RosterCore.setPlace, untold). The message is the note 'back' carrying the change (Msg.changeNote): who may send it, and to whom, is exactly
   * as for a service that is back on (firestore.rules dayNote). */
  var place = null, placeQueue = [];   // the window's: { id, time, venue, groups: [{ c, to: [{ id, turns }] }] }; the services after it
  /** Can this phone know who is serving? (The church secretary on Basic access can't while "Who's serving with you" is off.) */
  function seesCrew() { return knowsSignIns() || S.settings().crewView !== false; }
  /** Who would be told: as for a cancelled service (crewByPerson), without oneself and without those put on since and not asked yet. */
  function placeCrew(s) {
    var me = H.user(), by = crewByPerson(s), out = {};
    Object.keys(by).forEach(function (pid) {
      var ids = by[pid].filter(function (id) { return (S.get('assignments', id) || {}).askedAt !== NOT_ASKED; });
      if (ids.length && !(me && me.id === pid)) out[pid] = ids;
    });
    return out;
  }
  function placeServing(s) { return seesCrew() ? Object.keys(placeCrew(s)).length > 0 : R.periodState(periods(), R.monthOf(s.date)) === 'published'; }
  function placeLive(s) { return !!s && !R.isCancelled(s) && R.serviceMs(s) > Date.now(); }
  function placeHint(s) {
    if (!placeLive(s) || !placeServing(s)) return T('Only this date changes.');
    if (!H.isOn('messages')) return T('Only this date changes. Nobody is sent a message, so please tell the people serving.');
    return seesCrew() ? T('Only this date changes. After you save, you can let the people serving know.')
      : T('Only this date changes.') + ' ' + T('You can’t see who is serving, so no message goes from here. Please ask the church office to tell them.');
  }
  /** The message, in this device's language. c: Msg.changeOf – with what they last knew, only what is different; without it, the time and the venue as they are. */
  function placeWords(s, c) {
    var v = { service: s.name, date: H.fmt(s.date, true) }, at = function (x) { return x || T('the church'); }, w = c.was, lines = [];
    if (!w) lines = [T('Time: {now}', { now: c.time }), T('Venue: {now}', { now: at(c.venue) })];
    else {
      if (w.time !== c.time) lines.push(T('Time: {now} (it was {was})', { now: c.time, was: w.time }));
      if (w.venue !== c.venue) lines.push(T('Venue: {now} (it was {was})', { now: at(c.venue), was: at(w.venue) }));
    }
    return { title: T('The {service} on {date} has changed', v), body: T('Hello! Something has changed for the {service} on {date}:', v) + '\n\n' + lines.join('\n') + '\n\n' +
      T('If you have already answered, your answer stays. If this doesn’t suit you, please tap “I can’t make it”. Thank you for serving! 🙏') };
  }
  /** One service's window after another (a whole day put back on). */
  function placeNext(ids) { if (ids) placeQueue = ids.slice(); var id = placeQueue.shift(); if (id) placeDialog(id); }
  /** True when the window comes (or is on its way). more: { k: what they last knew, only: the people whose message didn't go }, or { saved: true } straight after
   *  Save, which then says so itself when there turns out to be nobody to tell. Who said no is asked for first: a phone that reads the roster from its small
   *  pages doesn't hold that (Store.rosterAt; on the church office's own phones nothing is read). */
  function placeDialog(id, more) {
    var again = more && more.only ? more : null, me = H.user(), at = location.hash, seen = function () { return placeLive(S.get('services', id)) && (again || R.untold(S.get('services', id))) && H.isOn('messages') && seesCrew(); };
    if (!me || !seen() || (S.preview && S.preview()) || !placeServing(S.get('services', id))) { placeNext(); return false; }
    S.rosterAt(id).then(function (ok) {
      if (!still(me) || location.hash !== at || document.querySelector('#modal .dialog') || !seen()) return;
      if (!ok) { H.toast(T('Nobody was told, because we couldn’t see who is serving. Please tell them yourself.'), true); return; }
      var s = S.get('services', id), k = again ? again.k : R.untold(s), by = placeCrew(s), known = { c: { time: s.time, venue: s.venue || '', was: { time: k.time, venue: k.venue } }, to: [] }, bare = { c: { time: s.time, venue: s.venue || '', was: null }, to: [] }, out = [];
      Object.keys(by).filter(function (pid) { return !again || again.only.indexOf(pid) >= 0; }).forEach(function (pid) {
        if (!signsIn(pid)) { out.push(pid); return; }
        // Put on, or answered, since they last knew what is true: they may have seen a time in between
        var since = !k.time || by[pid].some(function (x) { var a = S.get('assignments', x) || {}; return String(a.updatedAt || '') > String(k.at || ''); });
        (since ? bare : known).to.push({ id: pid, turns: by[pid] });
      });
      place = { id: id, time: s.time, venue: s.venue || '', k: k, groups: [known, bare].filter(function (g) { return g.to.length; }) };
      if (!place.groups.length && !out.length) { if (more && more.saved) H.toast(T('Saved')); return placeNext(); }
      var send = place.groups.length > 0;
      H.modal(H.dialogHead(T('Let the people serving know'), H.fmt(s.date, true) + ' · ' + s.time + ' · ' + s.name) + '<div class="dlg-body">' +
        '<p' + (again ? ' class="pc-failed"' : '') + ' style="margin-top:0"><b>' + (again ? T('This message could not be sent. Try again, or tell them yourself.') : T(more && more.saved ? 'Saved. Nobody has been told yet.' : 'Nobody has been told about the new time or venue yet.')) + '</b></p>' +
        place.groups.map(function (g) {
          var w = placeWords(s, g.c);
          return '<p class="pc-who">' + esc(TN('{n} person gets this message in Church & Trellis: {names}', '{n} people get this message in Church & Trellis: {names}', g.to.length, { names: placeNames(g.to.map(function (x) { return x.id; })) })) + '</p>' +
            '<div class="note info"><b>' + esc(w.title) + '</b><p class="msg-body">' + esc(w.body) + '</p></div>';
        }).join('') +
        (out.length ? '<p class="note warn pc-out">' + esc(T('They can’t open Church & Trellis yet, so please tell them yourself: {names}', { names: placeNames(out) })) + '</p>' : '') + '</div>' +
        '<div class="dlg-foot">' + (send ? '<button class="btn" data-act="rosters:placequiet">' + T('Don’t tell them') + '</button><button class="btn main" data-act="rosters:placetell">' + T('Let the people serving know') + '</button>'
          : '<button class="btn main" data-act="rosters:placequiet">' + T('Close') + '</button>') + '</div>', T('Let the people serving know'));
    });
    return true;
  }
  function placeNames(ids) {
    var names = ids.map(function (id) { var p = person(id); return p ? H.name(p) : ''; }).filter(Boolean).sort(function (a, b) { return a.localeCompare(b); }), n = ids.length - names.length;
    return names.concat(n ? [TN('{n} person whose name you can’t see', '{n} people whose names you can’t see', n)] : []).join(', ');
  }
  function placeTell(el) {
    var me = H.user(), q = place, s = q && S.get('services', q.id); if (!me || !q || el.disabled) return;
    if (S.quotaView()) { H.toast(T(S.QUOTA_MSG, { time: S.quotaReset() })); return; }
    if (S.offline()) { H.toast(T('You’re offline, so nothing was sent. Keep this window open and send it once you’re back online.'), true); return; }
    place = null; el.disabled = true;
    if (!placeLive(s) || s.time !== q.time || (s.venue || '') !== q.venue) { H.closeModal(); H.toast(T('This service has just changed again. Nobody was told.'), true); placeDialog(q.id); return; }   // somebody else, meanwhile
    var told = 0, no = [], jobs = [];
    q.groups.forEach(function (g) {
      var w = placeWords(s, g.c);
      g.to.forEach(function (x) {
        // The church office names the service too; a Pastor or the secretary one scheduled position (firestore.rules dayNote)
        var m = Msg.changeNote([x.id], manager() ? [s.id].concat(x.turns) : x.turns.slice(0, 1), me, w.title, w.body, g.c);
        jobs.push((m.error ? Promise.resolve(false) : deliver(m, 'Told someone that the time or venue of their service has changed')).then(function (ok) { if (ok) told++; else no.push(x.id); }));
      });
    });
    H.closeModal();
    Promise.all(jobs).then(function () {
      if (!still(me)) return;
      var x = S.get('services', q.id);
      if (told && x && x.time === q.time && (x.venue || '') === q.venue) { S.put('services', R.toldPlace(x, !no.length)); if (window.HistoryUI) HistoryUI.look(); }   // no Undo any more
      H.render();
      if (told) H.toast(TN('{n} person told', '{n} people told', told));
      if (no.length) { if (!told) H.toast(T('Nobody was told'), true); placeDialog(q.id, { k: q.k, only: no }); } else placeNext();
    });
  }
  /** What the days away window says about the days, for oneself or (the church office) for someone else. */
  function awLead(other) {
    return other ? T('Tick the days they can’t serve. For a longer time away, such as a holiday, add the dates. They won’t be put on the roster on those days.')
      : T('Tick the days you can’t serve. For a longer time away, such as a holiday, add the dates. You won’t be put on the roster on those days.');
  }
  function awLegend(other) { return other ? T('Days they can’t serve') : T('Days you can’t serve'); }
  /** The open roster's dates (GettingStarted.openRosters): what Rosters, Make a roster and Add services go by. */
  function datesData() { return { today: H.today(), draftsOn: draftsOn(), services: S.list('services'), rosterPeriods: periods(), blockOf: S.rosterBlock, slots: Serving.slots(S.settings()).map(function (x) { return x.id; }) }; }
  /** The words for dates that stop before the roster does: naming the regular service, when only one has run out. */
  function shortWords(short) {
    var x = short.slot && Serving.slots(S.settings()).filter(function (y) { return y.id === short.slot; })[0];
    return x ? T('No {service} services after {date}', { service: slotText(x), date: H.fmt(short.until) }) : '';
  }
  /** The last day "To the end of …" reaches: of the open roster that still wants dates (else the last open one), or of the next roster
   *  when that is longer than a month; '' when there is neither. */
  function rosterEnd() {
    var d = datesData(), open = GettingStarted.openRosters(d), t = GettingStarted.datesShort(d) || open[open.length - 1];
    if (t) return t.to;
    var next = R.nextRoster(config(), H.today());
    return next && next.months.length > 1 ? next.to : '';
  }
  /** What "Add these services" would add, as the window stands: the service chosen and the dates on its day that don't have it yet. */
  function weeklyPlan() {
    var x = Serving.slots(S.settings()).filter(function (y) { return y.id === document.getElementById('sv-slot').value; })[0]; if (!x) return null;
    var on = document.querySelector('#sv-n .pchip.on'), n = on ? on.dataset.n : '8', end = n === 'end' ? rosterEnd() : '';
    var d = LeaveCore.parse(H.today()), dates = []; while (d.getDay() !== (x.day || 0)) d = LeaveCore.addDays(d, 1);
    for (var i = 0; ; i++) {
      var iso = LeaveCore.iso(LeaveCore.addDays(d, i * 7));
      if (n === 'end' ? iso > end : i >= +n) break;
      if (!S.find('services', function (s) { return s.date === iso && Serving.slotOf(s) === x.id; }).length) dates.push(iso);
    }
    return { slot: x, dates: dates };
  }
  /** The line under the chips. */
  function willAdd() {
    var p = weeklyPlan(), el = document.getElementById('sv-will'); if (!p || !el) return;
    var n = p.dates.length;
    el.textContent = !n ? T('Every date is already there.')
      : TN('Adds {n} {service} service, on {first}.', 'Adds {n} {service} services, from {first} to {last}.', n,
        { service: T(DAYS[p.slot.day || 0]) + ' ' + p.slot.label, first: H.fmt(p.dates[0], true), last: H.fmt(p.dates[n - 1], true) });
  }
  function addWeekly() {
    if (!setsDates()) return;
    var p = weeklyPlan(); if (!p) return;
    var x = p.slot, added = p.dates.length;
    p.dates.forEach(function (iso) { S.put('services', { date: iso, time: x.time, name: weeklyName(x.label, x.venue), slot: x.id, venue: x.venue || '' }); });
    S.audit('Added ' + added + ' services', 'services'); H.closeModal(); H.render(); H.toast(TN('{n} service added', '{n} services added', added));
  }
  function addSpecial() {
    if (!setsDates()) return;
    var g = function (id) { return document.getElementById(id).value.trim(); }, name = g('sp-name'), date = g('sp-date'), time = g('sp-time'), venue = g('sp-venue'), like = g('sp-like');
    if (!name || !date || !time) { H.toast(T('Give the service a name, a date and a time'), true); return; }
    if (date < H.today()) { H.toast(T('Choose a date from today on'), true); return; }
    if (clash(date, time, venue)) { H.toast(T('There is already a service then'), true); return; }
    S.put('services', { date: date, time: time, name: name, slot: like, venue: venue, special: true }, 'Added a special service: ' + name + ' on ' + date);
    H.closeModal(); H.render(); H.toast(T('{name} added – make its roster under Rosters', { name: name }));
  }
  /** Their turns go first, then the services (S.removeServices). */
  function removeServices(list) { return S.removeServices(list.map(function (sv) { return sv.id; })); }
  function stopFrom(id, from) { return S.find('services', function (s) { return !s.special && Serving.slotOf(s) === id && s.date >= from; }); }
  /** After Stop holding a regular service: its last service before then is marked, so that the app doesn't ask for more dates of it
   *  (GettingStarted ranOut). Dates added later are newer than the mark, so it is spoken for again. */
  function markEnded(id, from) {
    var last = S.find('services', function (s) { return !s.special && Serving.slotOf(s) === id && s.date < from; }).sort(Serving.byWhen).pop();
    if (last && !stopFrom(id, from).length) S.put('services', Object.assign({}, last, { ended: true }));
  }

  /* ---------- the month: Draft, Ready, Published (rosterPeriods) ---------- */
  function monthName(ym) {
    var d = new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1, 1);
    // A language the browser has no month names for (Sesotho, say) would show the English long name: use the app's own short names instead
    try { if (!Intl.DateTimeFormat.supportedLocalesOf([I18n.get()]).length) return I18n.mon()[d.getMonth()] + ' ' + d.getFullYear(); return d.toLocaleDateString(I18n.get(), { month: 'long', year: 'numeric' }); } catch (e) { return ym; }
  }
  /** Who may see which turns: staff and team leaders see drafts; everyone else only published turns (RosterCore.isVisibleTo). */
  function viewer() { return { staff: manager() || H.can('rosters.seeDrafts'), leader: H.can('rosters.lead'), ids: S.myIds ? S.myIds() : [], names: true }; }
  function seeable(a) { return R.isVisibleTo(a, null, viewer()); }
  function teamOfTurn(a) { return a.teamId || (pos(a.positionId) || {}).teamId || ''; }
  /**
   * Children's ministry (not the roster team) sees other teams' drafts only when they ask, to keep their pages tidy (decided 8 Dec 2026):
   * the switch is off every time Rosters opens (state.others, cleared in beforeRender), and a team they lead always shows its own.
   * This only changes what is drawn. Who is on a draft stays in S.list('assignments') for candidates, check and the warning, so hiding
   * a draft here never hides it from them.
   */
  function tidyKids() { var u = H.user(); return !!u && u.appRole === 'kids' && !manager(); }
  function hiddenDraft(a) { var tid = teamOfTurn(a); return tidyKids() && !state.others && R.isDraft(a) && !(tid && H.can('rosters.lead', tid)); }
  function shown(a) { return seeable(a) && !hiddenDraft(a); }
  /** In words: who already holds a person on a draft that day ("Music · 08:00 + Worship"); '' when nobody does. A draft has no answer yet: never "serving". */
  function draftTeams(list, sid) {
    return list.map(function (e) { var tm = team(e.teamId), other = e.serviceId !== sid ? S.get('services', e.serviceId) : null; return tm ? tm.name + (other ? ' · ' + other.time : '') : ''; })
      .filter(function (x, i, l) { return x && l.indexOf(x) === i; }).join(' + ');
  }
  function draftWhere(list, sid) { var t = draftTeams(list || [], sid); return t ? T('is on a draft for {teams}', { teams: t }) : ''; }
  /** The mark on an auto-fill suggestion whose person is already on another team's draft that day: { title, note } or null. */
  function suggestMark(data, a, teamId) {
    var sv = S.get('services', a.serviceId), w = sv ? draftWhere(R.draftsThatDay(data, a.personId, sv.date, teamId), a.serviceId) : '';
    return w ? { note: w } : null;
  }
  function periodOf(ym) { return periods().filter(function (x) { return x.id === ym; })[0] || null; }
  /** The month the steps are about: the first one in view that is still a draft or ready, else the last one in view (so "Start a draft" is for the month ahead). */
  function viewMonth(svcs) {
    var yms = svcs.map(function (x) { return R.monthOf(x.date); }).filter(function (x, i, l) { return l.indexOf(x) === i; });
    if (!yms.length) return R.monthOf(H.today());
    return yms.filter(function (x) { return R.periodState(periods(), x) !== 'published'; })[0] || yms[yms.length - 1];
  }
  /** The months of the roster ym belongs to: just ym when rosters are monthly, a calendar quarter's three, six months or the year (RosterCore.rosterMonths). */
  function blockOf(ym) { var m = S.rosterBlock ? S.rosterBlock(ym) : []; return m.length ? m : [ym]; }
  /** The months to open together: the whole roster's, unless one of them is already out (a church that has just moved from monthly to
   *  quarterly) – opening a published month again would turn it back into a draft, so only ym is opened then. */
  function openTogether(ym) { var b = blockOf(ym); return b.some(isOut) ? [ym] : b; }
  /** Is this month already out? Its record says so; or it has none, and published scheduled positions are in it (it reads as published, and the
   *  roster that opens itself leaves it alone: Store.openDue). */
  function isOut(ym) {
    var x = periodOf(ym); if (x) return x.state === 'published';
    if (!heldMonths) {   // the months with published places, worked out once each time the page is drawn (the summary asks about many)
      var date = {}, held = heldMonths = {}; S.list('services').forEach(function (s) { date[s.id] = s.date; });
      S.list('assignments').forEach(function (a) { if (!R.isDraft(a) && date[a.serviceId]) held[R.monthOf(date[a.serviceId])] = true; });
      setTimeout(function () { heldMonths = null; }, 0);
    }
    return heldMonths[ym] === true;
  }
  var heldMonths = null;
  /** Draft or Ready for the months that go together; resolves { months }. */
  function setBlock(ym, state) { return openTogether(ym).length > 1 ? S.setRosterBlock(ym, state) : Promise.resolve(S.setRosterMonth(ym, state)).then(function () { return { months: [ym] }; }); }
  /* ---------- the summary above the roster: which roster is open, its stage, the one next step, and only what needs doing ---------- */
  /** The month the summary is about. Until the grid is moved, and while it shows only dates before it: the first coming month still being made
   *  (draft or ready), so an open roster is never missed. Otherwise what is in view (viewMonth). state.pin: kept while a line's link moves the grid. */
  function openMonth(svcs) {
    if (state.pin) return state.pin;
    // A draft just started for a month with no services yet is being made too: the card is about it, not about the months already out
    var open = firstOpen() || (state.started && making(state.started) ? state.started : '');
    if (open && (!state.moved || svcs.length && svcs.every(function (s) { return R.monthOf(s.date) < open; }))) return open;
    return viewMonth(svcs);
  }
  /** The months the summary names: the whole roster's (one, three, six or twelve), or only ym where they are not all at the same stage. */
  function namedMonths(ym) {
    if (R.periodState(periods(), ym) !== 'published') return openTogether(ym);
    var block = blockOf(ym);
    return block.every(isOut) ? block : [ym];
  }
  /** The next roster that will open by itself (Store.openDue): { months, date }, or null. Its reminder date; or, where the roster before it has
   *  not started by then, the day that one starts (RosterCore.askTime answers for one roster at a time). */
  function nextOpening() {
    if (!draftsOn()) return null;
    var cfg = config(), today = H.today(), data = { periods: periods(), assignments: S.list('assignments'), services: S.list('services') };
    for (var k = 1; k <= 24; k++) {
      var ym = addMonths(today.slice(0, 7) + '-01', k).slice(0, 7), d = R.dueFor(cfg, ym);
      if (!d || d.months[0] !== ym) continue;   // each roster once, from its first month
      var months = R.openable(d.months, data); if (!months.length) continue;
      var on = openingDate(d.months);
      if (on) return { months: months, date: on };
    }
    return null;
  }
  /** The day the roster that starts with these months opens by itself (Store.openDue), or '' when that day has passed or drafts are off. */
  function openingDate(months) {
    var cfg = config(), today = H.today(), d = draftsOn() && R.dueFor(cfg, months[0]); if (!d) return '';
    var now = R.askTime(cfg, today), on = now && d.from > now.from && d.prompt < now.from ? now.from : d.prompt;
    return on > today ? on : '';
  }
  /** The little "i" of a line in the summary: { btn, box }. What it explains opens under the line, in the page, and stays open when the page is
   *  drawn again (state.why, forgotten when the page is left). k: which line. */
  function why(k, html) {
    var open = !!whyOpen[k];
    return { btn: '<button type="button" class="ro-i" data-act="rosters:why" data-k="' + k + '" aria-expanded="' + open + '" aria-controls="ro-why-' + k + '" aria-label="' + esc(T('More about this')) + '" title="' + esc(T('More about this')) + '">i</button>', box: whyBox(k, html) };
  }
  function whyBox(k, html) { return '<div class="ro-why" id="ro-why-' + k + '"' + (whyOpen[k] ? '' : ' hidden') + '>' + html + '</div>'; }
  var whyOpen = {};
  if (typeof window !== 'undefined') window.addEventListener('hashchange', function () { whyOpen = {}; });
  /** Which roster is open, its stage and the one next step – for those who may open and publish a month. Returns { head, line }: line is the way back
   *  to it while the grid shows dates before it. */
  function stageHead(ym, svcs) {
    if (!draftsOn() || !H.can('rosters.publish', '', ym)) return { head: '', line: '' };
    var st = R.periodState(periods(), ym), names = { draft: T('Draft'), ready: T('Ready'), published: T('Published') }, here = openTogether(ym), named = namedMonths(ym);
    // The main button never offers a month whose record says published (one tap would turn it back into a draft, with no question):
    // after a published roster it offers the first later month (or quarter) that has no record yet – never this month or the one shown
    // (a quarterly roster starts with the first quarter that begins after it and has no published month in it).
    // A coming month with no record at all reads as published, but nothing was ever published: it is offered as it is.
    var rec = periodOf(ym), now = R.monthOf(H.today()), base = ym > now ? ym : now, next = ym;
    if (st === 'published' && (rec || ym <= now)) {
      next = '';
      for (var k = 1; k <= 24; k++) {
        var c = addMonths(base + '-01', k).slice(0, 7), bl = openTogether(c);
        if (!periodOf(c) && bl.length === blockOf(c).length && bl[0] > base) { next = c; break; }
      }
      if (!next && !rec) next = ym;
    }
    var main = st === 'published' ? (next ? '<button class="btn soft small" data-act="rosters:startdraft" data-m="' + next + '">' + T('Start a draft for {month}', { month: blockName(openTogether(next)) }) + '</button>' : '')
      : st === 'draft' ? '<button class="btn soft small" data-act="rosters:monthready" data-m="' + ym + '">' + T('Mark {month} ready', { month: blockName(here) }) + '</button>'
      : '<button class="btn soft small" data-act="rosters:greenlight" data-m="' + ym + '">' + T('Check and publish') + '</button>';
    var note = st === 'draft' ? T('Draft – nobody else can see it yet.') : st === 'ready' ? T('Ready – nobody is told until you publish.')
      : rec ? T('Published – volunteers can see it and answer.') : T('Volunteers see names as soon as you add them.');
    // The grid is on weeks before this roster: say what those are, and give the way to the roster itself
    var seen = svcs.map(function (x) { return R.monthOf(x.date); }), elsewhere = st !== 'published' && seen.length && seen.every(function (m) { return here.indexOf(m) < 0 && R.periodState(periods(), m) === 'published'; });
    var opens = nextOpening(), go = fillMonths(ym)[0] || here[0];
    // What the stage means is behind the "i"; that names added now show at once is a warning, so it stays in sight
    var warn = st === 'published' && !rec, below = T('The dates below are already published.'), show = T('Show {month}', { month: monthName(go) });
    var says = (warn ? '' : '<p class="ro-note">' + esc(note) + '</p>') +
      (opens ? '<p class="ro-next">' + esc(T('The roster for {months} opens by itself on {date}.', { months: blockName(opens.months), date: H.fmt(opens.date, true) })) + '</p>' : '');
    var i = says ? why('stage', says) : { btn: '', box: '' };
    return { head: '<div class="ro-sum-head"><div class="ro-sum-title"><h2><b>' + esc(blockName(named)) + '</b> · <span class="ro-stage ' + st + '">' + esc(names[st]) + '</span></h2>' + i.btn + '</div>' + main + '</div>' + i.box +
      (warn ? '<p class="muted small ro-note">' + esc(note) + '</p>' : ''),
      line: elsewhere ? goLine('below', 'data-act="rosters:showmonth" data-m="' + go + '" title="' + esc(show) + '" aria-label="' + esc(below + ' ' + show) + '"', esc(below)) : '' };
  }
  /** A line of the summary that is itself the way to the place where it is dealt with. */
  function goLine(kind, attrs, text, tag) {
    tag = tag || 'button';
    return '<li class="ro-line" data-line="' + kind + '"><' + tag + (tag === 'button' ? ' type="button"' : '') + ' class="ro-go" ' + attrs + '><span>' + text + '</span><span aria-hidden="true">›</span></' + tag + '></li>';
  }
  /** Empty places in these months, from today: { n, first: { serviceId, positionId }, weeks: the Mondays of the weeks that have one } (RosterCore.greenLight, as the check before publishing). */
  function emptyPlaces(ed, months) {
    var n = 0, first = null, weeks = {}, data = Object.assign({}, ed, { teams: [] }), t = H.today();
    months.forEach(function (m) {
      R.greenLight(data, periods(), m).empty.forEach(function (x) { var s = S.get('services', x.serviceId); if (s && s.date >= t) { n += x.missing; first = first || x; weeks[mondayOf(s.date)] = true; } });
    });
    return { n: n, first: first, weeks: Object.keys(weeks).sort() };
  }
  /** Departments their leaders roster, over these months: [{ teamId, state: 'ready' only when ready in every one of them }]. */
  function departmentStates(months) {
    var by = {}, all = S.list('teams'), recs = months.map(periodOf).filter(Boolean);
    recs.forEach(function (p) { R.teamStates(p, all).forEach(function (x) { if (x.state !== 'ready' || !by[x.teamId]) by[x.teamId] = x.state; }); });
    return teams().filter(function (t) { return by[t.id]; }).map(function (t) { return { teamId: t.id, state: by[t.id] }; });
  }
  /** People with a request they haven't answered on a coming, published roster (never me, and never someone still waiting for Send updates). */
  function unanswered() {
    var waiting = {}, me = (H.user() || {}).id;
    lateList().forEach(function (q) { if (q.kind === 'ask') waiting[q.id] = q; });
    var list = S.find('assignments', function (a) { return a.status === 'pending' && !held(a) && !(waiting[a.id] && !askedSince(waiting[a.id], a)); });
    var svcs = S.list('services').filter(function (x) { return !R.isCancelled(x); });
    return R.byPerson(list, svcs, { waiting: true, today: H.today(), serviceIds: upcoming().map(function (x) { return x.id; }) }).filter(function (x) { return x.personId !== me; });
  }
  /* ---------- a reminder sent from this phone (step 23): Church & Trellis sends nothing, reads nothing and records nothing ----------
   * The church office: Send on WhatsApp, only where People would show this person that cellphone number (PeopleParts.mayShare), never to
   * a child (as invitations, js/people/welcome.js) and only a number that has its country code once fitted. A department's leader: Share,
   * through the phone's own share window, and never a number. */
  function reminderWords(ids) {
    var lines = ids.map(function (id) { return S.get('assignments', id); }).map(function (a) {
      var s = a && S.get('services', a.serviceId), po = a && pos(a.positionId);
      return s && po ? { s: s, line: '• ' + H.fmt(s.date, true) + ', ' + s.time + ' – ' + po.name } : null;
    }).filter(Boolean).sort(function (a, b) { return Serving.byWhen(a.s, b.s); }).map(function (x) { return x.line; });
    return T('{church}: this is a reminder. You haven’t answered yet about serving:', { church: (S.settings() || {}).churchName || T('Our church') }) + '\n\n' + lines.join('\n') +
      '\n\n' + T('Please answer here:') + '\n' + PeopleParts.appLink('me/serve');
  }
  function waButton(x, name) {
    var p = person(x.personId);
    if (!p || p.familyRole === 'child' || !PeopleParts.mayShare(p, 'mobile')) return '';
    var num = PeopleParts.waNumber(p);
    if (!/^[1-9]\d{8,14}$/.test(num)) return '';   // no number, or one with no country code: WhatsApp can't use it
    return '<a class="btn small ro-wa" href="https://wa.me/' + num + '?text=' + encodeURIComponent(reminderWords(x.ids)) + '" target="_blank" rel="noopener" aria-label="' +
      esc(T('Send on WhatsApp') + ': ' + name) + '">' + H.icon(CHAT, 16) + T('Send on WhatsApp') + '</a>';
  }
  /** The people who haven't answered, one row each, with the button this viewer may have and the one line under them all.
   *  teamId: a department leader's own list. */
  function remindRows(people, teamId) {
    var office = manager(), t = teamId && team(teamId), any = false;
    state.share = {};
    var rows = people.map(function (x) {
      var p = person(x.personId), name = (t ? poolName(t, x.personId) : p && H.name(p)) || T('Someone'), btn = '';
      if (office) btn = waButton(x, name);
      else {
        state.share[x.personId] = reminderWords(x.ids);
        btn = '<button type="button" class="btn small" data-act="rosters:washare" data-id="' + esc(x.personId) + '" aria-label="' + esc(T('Share') + ': ' + name) + '">' + H.icon(SHARE, 16) + T('Share') + '</button>';
      }
      any = any || !!btn;
      return { name: name, html: '<div class="item"><span class="grow"><b>' + esc(name) + '</b></span>' + btn + '</div>' };
    }).sort(function (a, b) { return a.name.localeCompare(b.name); });
    var said = office ? T('This opens WhatsApp on your phone. Church & Trellis does not send it.')
      : navigator.share ? T('This opens your phone’s share window. Church & Trellis does not send it.') : T('This copies the words for you to paste. Church & Trellis does not send it.');
    return '<div class="list ro-rem">' + rows.map(function (x) { return x.html; }).join('') + '</div>' + (any ? '<p class="hint">' + said + '</p>' : '');
  }
  /** A department leader's own people who haven't answered, with only that department's scheduled positions. */
  function leaderUnanswered(t) {
    return unanswered().map(function (x) {
      return { personId: x.personId, ids: x.ids.filter(function (id) { var a = S.get('assignments', id); return a && teamOfTurn(a) === t.id; }) };
    }).filter(function (x) { return x.ids.length; });
  }
  function leaderUnansweredLine(t) {
    var n = manager() ? 0 : leaderUnanswered(t).length;
    return n ? '<ul class="ro-lines"><li class="ro-line" data-line="unanswered"><span class="grow"><b>' + esc(TN('{n} person hasn’t answered', '{n} people haven’t answered', n)) + '</b></span><button class="btn small" data-act="rosters:lunanswered">' + H.icon(BELL, 16) + T('Remind them') + '</button></li></ul>' : '';
  }
  /** Share: the phone's own window, where the leader picks the person; where there is none, the words are copied. */
  function shareWords(text) {
    var ask = function () { window.prompt(T('Copy the words'), text); };
    var copy = function () {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { H.toast(T('Copied. Paste it into WhatsApp.')); }, ask);
      else ask();
    };
    if (!navigator.share) return copy();
    navigator.share({ text: text }).catch(function (e) { if (!e || e.name !== 'AbortError') copy(); });   // closing the window is not a failure
  }
  /** The office's lines about days away: who hasn't answered an ask; and, while a draft is open and nobody has been asked about its dates,
   *  who hasn't given any. Returns { html, offers: the summary shows Ask who's away (so ☰ doesn't). */
  function awayLines(ym) {
    var here = openTogether(ym), today = H.today(), from = here[0] + '-01', to = LeaveCore.iso(LeaveCore.addDays(LeaveCore.parse(addMonths(here[here.length - 1] + '-01', 1)), -1)), out = '', offers = false;
    if (from < today) from = today;
    var asks = S.find('awayAsks', function (x) { return askOpen(x) && !x.teamId; }).sort(function (a, b) { return (a.createdAt || '') < (b.createdAt || '') ? 1 : -1; }), q = asks[0];
    var line = function (kind, n, btn, says) {
      var i = says ? why(kind, says) : { btn: '', box: '' };
      return '<li class="ro-line" data-line="' + kind + '"><span class="grow"><b>' + esc(TN('{n} hasn’t given days away', '{n} haven’t given days away', n)) + '</b>' + i.btn + '</span>' + btn + i.box + '</li>';
    };
    if (q) {
      var ppl = q.people || [], free = (q.free || []).length, away = (q.away || []).length, left = ppl.filter(function (id) { return !answered(q, id); });
      if (left.length) out += line('asked', left.length, '<button class="btn soft small" data-act="rosters:awayremind" data-id="' + esc(q.id) + '">' + H.icon(BELL, 16) + T(left.length === ppl.length ? 'Remind them' : 'Remind the others') + '</button>',
        '<p>' + esc(T('Days away for {dates}', { dates: askDates(q) })) + ' · ' + esc(T('{n} of {all} answered', { n: ppl.length - left.length, all: ppl.length })) + ' · ' + esc(T('{free} free, {away} away', { free: free, away: away })) + '</p>' +
        '<p><b>' + esc(TN('{n} hasn’t answered yet', '{n} haven’t answered yet', left.length)) + ':</b> ' + left.map(function (id) { return esc(H.name(person(id))); }).sort().join(', ') + '</p>');
    }
    if (draftsOn() && R.periodState(periods(), ym) === 'draft' && from <= to && !asks.some(function (x) { return x.from <= to && x.to >= from; })) {
      var given = {};
      awayList().forEach(function (a) { if (R.awayTouches(a, from, to)) given[a.personId] = true; });
      var n = askWho().use.filter(function (id) { return !given[id]; }).length;
      if (n) { offers = true; out += line('away', n, '<button class="btn soft small" data-act="rosters:awayask" data-f="' + from + '" data-t="' + to + '">' + H.icon(CAL_OFF, 16) + T('Ask who’s away') + '</button>'); }
    }
    return { html: out, offers: offers };
  }
  /** Draft places that no longer match, as the office's phone already words them (Store.unmatchedNotes; js/notes.js): three, then the rest folded. */
  function staleLines() {
    var notes = S.unmatchedNotes().filter(function (m) { return m.about === 'unmatched'; }); if (!notes.length) return '';   // about places: someone who stopped and has none is in Home’s To do and Messages
    var left = staleTurns();
    var one = function (m) {
      var x = left.filter(function (y) { return y.personId + '_' + y.positionId === m.aboutId; })[0];
      return x ? goLine('stale', 'data-act="rosters:tochip" data-s="' + esc(x.serviceId) + '" data-id="' + esc(x.id) + '"', esc(m.body))
        : goLine('stale', 'href="#/rosters/teams"', esc(m.body), 'a');   // only draft places, already cleared: the positions are where to see who serves
    };
    return notes.slice(0, 3).map(one).join('') + (notes.length > 3 ? '<li class="ro-line"><details><summary>' + esc(T('and {n} more', { n: notes.length - 3 })) + '</summary><ul class="ro-lines">' + notes.slice(3).map(one).join('') + '</ul></details></li>' : '');
  }
  function staleTurns() { return R.stale({ skills: S.list('skills'), services: S.list('services'), assignments: S.list('assignments') }, H.today()); }
  /* ---------- days away on a day already on the published roster ----------
   * A published place stays until the person says I can't make it, so days away only take off nothing: they are told, and asked. */
  /** The published places still waiting or accepted, today on, that these people hold, soonest first. */
  function rosteredOn(pids) {
    var t = H.today(), at = function (a) { return S.get('services', a.serviceId); };
    return S.find('assignments', function (a) { var sv = at(a); return pids.indexOf(a.personId) >= 0 && !R.isDraft(a) && (a.status === 'pending' || a.status === 'accepted') && !!sv && sv.date >= t && !R.isCancelled(sv); })
      .sort(function (a, b) { return Serving.byWhen(at(a), at(b)); });
  }
  /** After Save in Add days away: "You are already on the roster on…". ids: the scheduled positions to list. */
  function onRosterDialog(ids) {
    var list = ids.map(function (id) { return S.get('assignments', id); }), days = [];
    list.forEach(function (a) { var d = S.get('services', a.serviceId).date; if (days.indexOf(d) < 0) days.push(d); });
    var title = TN('You are already on the roster on one of these days', 'You are already on the roster on {n} of these days', days.length);
    H.modal(H.dialogHead(title, T('Days away stop new requests. These ones stay until you answer.')) + '<div class="dlg-body"><div class="list aw-on">' + list.map(function (a) {
      var sv = S.get('services', a.serviceId);
      return '<div class="item"><span class="grow"><b>' + esc((pos(a.positionId) || {}).name || T('A role that has been removed')) + '</b><small>' + esc(H.fmt(sv.date, true) + ', ' + sv.time + ' · ' + sv.name) + '</small></span>' +
        '<button class="btn small" data-act="rosters:reply" data-id="' + esc(a.id) + '" data-s="declined" data-more="' + esc(ids.join()) + '">' + T('I can’t make it') + '</button></div>';
    }).join('') + '</div></div><div class="dlg-foot"><button class="btn main" data-act="hub:close">' + T('I’ll still come') + '</button></div>', title);
  }
  /** I can't make it was used in that window: show it again with what is still to answer, or close it. */
  function onRosterAgain() {
    var ids = state.awayMore; state.awayMore = null;
    if (!ids) return;
    var left = ids.filter(function (id) { var a = S.get('assignments', id); return a && (a.status === 'pending' || a.status === 'accepted'); });
    if (left.length) onRosterDialog(left); else H.closeModal();
  }
  /** Add days away: the tag "on the roster" on each day the chosen person already has a published place (only at the chosen service, if one is). */
  function markRostered() {
    var who = (document.getElementById('aw-p') || {}).value, mine = S.myIds ? S.myIds() : [(H.user() || {}).id], slot = awPick('slot');
    var days = rosteredOn(mine.indexOf(who) >= 0 ? mine : [who]).map(function (a) { return S.get('services', a.serviceId); })
      .filter(function (sv) { return !slot || Serving.slotOf(sv) === slot; }).map(function (sv) { return sv.date; });
    document.querySelectorAll('.aw-day').forEach(function (l) {
      var old = l.querySelector('.tag'); if (old) old.remove();
      if (days.indexOf(l.querySelector('.aw-d').value) < 0) return;
      var tag = document.createElement('span'); tag.className = 'tag warn'; tag.textContent = T('on the roster');
      l.lastElementChild.append(' ', tag);
    });
  }
  /* ---------- Add days away → More options: one service only, every month, every year (docs/architecture/handover/away-patterns-screens-sonnet.md).
   * The window holds the choices; what they mean, and the line that says them, come from the engine (R.awayTidy, R.awayText, R.awayNext). */
  /** The chosen chip of one row ('slot', 'every' or 'nth'), '' for none. */
  function awPick(row) { var b = document.querySelector('#aw-more .pchip.on[data-k="' + row + '"]'); return b ? b.dataset.v : ''; }
  function awChip(row, value, on, words) {
    return '<button type="button" class="pchip' + (on ? ' on' : '') + '" aria-pressed="' + on + '" data-act="rosters:awopt" data-k="' + row + '" data-v="' + esc(value) + '">' + esc(words) + '</button>';
  }
  function awChips(label, chips) { return '<p class="aw-h">' + esc(label) + '</p><div class="pchips" role="group" aria-label="' + esc(label) + '">' + chips + '</div>'; }
  /** The services this person serves at, in the church's order; none when there is only one to choose from. */
  function awSlots(who) {
    var st = S.settings(), on = {};
    S.find('skills', function (k) { return k.personId === who; }).forEach(function (k) { Serving.skillSlots(k, pos(k.positionId), st).forEach(function (x) { on[x.id] = true; }); });
    var ids = Serving.allSlots(st).map(function (x) { return x.id; }).filter(function (id) { return on[id]; });
    return ids.length > 1 ? ids : [];
  }
  /** Draw "Only one service" for the chosen person (again when the church office picks someone else). */
  function awSlotRow() {
    var box = document.getElementById('aw-svcs'); if (!box) return;
    var ids = awSlots(document.getElementById('aw-p').value), was = awPick('slot'), slot = ids.indexOf(was) >= 0 ? was : '';
    box.innerHTML = ids.length ? awChips(T('Only one service'), awChip('slot', '', !slot, T('The whole day')) + ids.map(function (id) { return awChip('slot', id, slot === id, slotName(id)); }).join('')) : '';
  }
  function awMore() {
    var days = [T('Sunday'), T('Monday'), T('Tuesday'), T('Wednesday'), T('Thursday'), T('Friday'), T('Saturday')];
    return '<details class="aw-more" id="aw-more"><summary>' + T('More options') + '</summary><div id="aw-svcs"></div>' +
      awChips(T('How often'), awChip('every', '', true, T('Just once')) + awChip('every', 'month', false, T('Every month')) + awChip('every', 'year', false, T('Every year'))) +
      '<div id="aw-month" hidden>' + awChips(T('Which one'), [['1', '1st'], ['2', '2nd'], ['3', '3rd'], ['4', '4th'], ['last', 'Last']].map(function (n) { return awChip('nth', n[0], false, T(n[1])); }).join('')) +
      '<label class="field aw-wd">' + T('Which day') + '<select id="aw-wd" data-plain>' + days.map(function (d, i) { return '<option value="' + i + '">' + esc(d) + '</option>'; }).join('') + '</select></label></div>' +
      '<div id="aw-year" class="two" hidden><label class="field">' + T('From') + '<input type="date" id="aw-yf"></label><label class="field">' + T('To') + '<input type="date" id="aw-yt"></label></div></details>';
  }
  /** Every month and every year have their own boxes, so the ticks and the longer times are put away while one of them is chosen. */
  function awShow() {
    var every = awPick('every');
    document.getElementById('aw-once').hidden = !!every;
    document.getElementById('aw-month').hidden = every !== 'month';
    document.getElementById('aw-year').hidden = every !== 'year';
    // Shaded as boxes to fill in only while they are asked for, so the plain window has nothing about them
    document.querySelectorAll('#aw-year .field').forEach(function (l) { l.classList.toggle('req', every === 'year'); });
  }
  /** What the window would save for who: { list: the entries as the Store will keep them (without the reason), err: why not, in words }. */
  function awEntries(who) {
    var every = awPick('every'), slot = awPick('slot'), today = H.today(), list = [], err = '';
    var make = function (o) { var e = Object.assign({ personId: who }, o); if (slot) e.slot = slot; return R.awayTidy(e); };
    if (every === 'month') {
      var nth = awPick('nth');
      if (!nth) err = T('Tap which one: 1st to last.');
      else list.push(make({ from: today, every: 'month', nth: nth, weekday: document.getElementById('aw-wd').value }));
    } else if (every === 'year') {
      var yf = document.getElementById('aw-yf').value, yt = document.getElementById('aw-yt').value;
      if (!yf || !yt || yt < yf) err = T('Each stretch needs a first day, and the last day can’t be before it.');
      else {
        var y = make({ from: yf, to: yt, every: 'year' });
        if (!y) err = T('A time away that comes every year must be shorter than a year.');
        else {
          // Dates that are over are meant for the next time they come round
          if (y.to < today) { var next = R.awayNext(y, today); if (next) y = make({ from: next.from, to: next.to, every: 'year' }); }
          list.push(y);
        }
      }
    } else {
      var bad = false, add = function (f, t) { list.push(make({ from: f, to: t })); };
      document.querySelectorAll('.aw-d:checked').forEach(function (b) { add(b.value, b.value); });
      document.querySelectorAll('.aw-range').forEach(function (r) {
        var f = r.querySelector('.aw-f').value, t = r.querySelector('.aw-t').value || f;
        if (!f && !r.querySelector('.aw-t').value) return;            // empty row: ignore
        if (!f || t < f) bad = true; else add(f, t);
      });
      if (bad || list.indexOf(null) >= 0) { err = T('Each stretch needs a first day, and the last day can’t be before it.'); list = []; }
      else if (!list.length) err = T('Tick at least one day, or add a stretch.');
    }
    return { list: err ? [] : list, err: err };
  }
  function awText(e) { return R.awayText(e, { slotName: slotName, fmt: function (d) { return H.fmt(d, true); } }); }
  /** The line in words under More options. Nothing for plain days away: the ticks and dates above already say them. */
  function awSay() {
    var box = document.getElementById('aw-say'); if (!box) return;
    var special = awPick('every') || awPick('slot'), r = special ? awEntries(document.getElementById('aw-p').value) : null;
    var words = !r ? '' : r.err || awText(r.list[0]) + (r.list.length > 1 ? ' · ' + TN('and {n} more', 'and {n} more', r.list.length - 1) : '');
    box.hidden = !words; if (box.textContent !== words) box.textContent = words;
    var bad = document.getElementById('aw-err'); if (bad) bad.hidden = true;
  }
  /** Is there already an entry that says this (so a second one would add nothing)? */
  function awHave(who, e) {
    return S.find('blockouts', function (b) {
      if (b.personId !== who) return false;
      if (R.awayCovers(b, e.from, e.to) && !R.awayRepeats(e)) return true;   // away the whole of those days already
      if ((b.slot || '') !== (e.slot || '') || R.awayRepeats(b) !== R.awayRepeats(e) || b.until) return false;
      if (R.awayRepeats(e) === 'month') return b.nth === e.nth && b.weekday === e.weekday && b.from <= e.from;
      if (R.awayRepeats(e) === 'year') return b.from <= e.from && b.from.slice(5) === e.from.slice(5) && b.to.slice(5) === e.to.slice(5);
      return !!b.slot && b.from <= e.from && (b.to || b.from) >= e.to;
    }).length > 0;
  }
  /** "Please check": away but rostered, two positions that conflict, kept apart, a team with someone missing (RosterCore.check). */
  function checkLine(problems) {
    if (!problems.length) return '';
    var one = function (p) {
      // "Away but rostered" (the only red line about one person) says which service: two on one day are two lines
      var sv = p.level === 'bad' && p.personId && S.get('services', p.serviceId), when = sv ? H.fmt(sv.date) + ', ' + sv.time + ': ' : '';
      return '<li><button type="button" class="ro-at" data-act="rosters:tochip" data-s="' + esc(p.serviceId || '') + '" data-person="' + esc(p.personId || '') + '">' + esc(when + TeamsUI.checkText(p)) + '</button></li>';
    };
    return '<li class="ro-line" data-line="check"><div class="note warn ro-check"><b>' + T('Please check') + '</b><ul>' + problems.slice(0, 4).map(one).join('') + '</ul>' +
      (problems.length > 4 ? '<details><summary>' + esc(T('and {n} more', { n: problems.length - 4 })) + '</summary><ul>' + problems.slice(4).map(one).join('') + '</ul></details>' : '') + '</div></li>';
  }
  /** The whole card. view: { svcs, ids (in view), ed (engineData), over (may be overcommitted) }. Returns { html, asks: it shows Ask who's away }. */
  function summary(view) {
    var ym = openMonth(view.svcs), here = openTogether(ym), t = H.today(), ed = view.ed;
    var stage = stageHead(ym, view.svcs), st = R.periodState(periods(), ym), lines = stage.line;
    // The roster's own coming services, and whatever else is in view (as "Please check" always covered)
    var ids = view.ids.concat(S.list('services').filter(function (x) { return x.date >= t && !R.isCancelled(x) && here.indexOf(R.monthOf(x.date)) >= 0 && view.ids.indexOf(x.id) < 0; }).map(function (x) { return x.id; }));
    // Weeks of the open roster with no service at all: they can't be filled until the dates are added
    var short = setsDates() && GettingStarted.datesShort(datesData());
    if (short) lines += '<li class="ro-line" data-line="nodates"><span class="grow"><b>' + esc(shortWords(short) || T('No services yet after {date}', { date: H.fmt(short.until) })) + '</b></span><button class="btn soft small" data-act="rosters:adddates">' + T('Add services') + '</button></li>';
    var gaps = emptyPlaces(ed, here);
    if (gaps.n) lines += goLine('empty', 'data-act="rosters:tochip" data-s="' + esc(gaps.first.serviceId) + '" data-p="' + esc(gaps.first.positionId) + '"', esc(TN('{n} position has nobody yet', '{n} positions have nobody yet', gaps.n)));
    var away = awayLines(ym); lines += away.html;
    var deps = draftsOn() && st !== 'published' ? departmentStates(here) : [];
    if (deps.length) {
      var still = deps.filter(function (x) { return x.state !== 'ready'; }).length;
      // One line; tapped, it opens to the departments, each the way to its own rows
      lines += '<li class="ro-line" data-line="depts"><button type="button" class="ro-go" data-act="rosters:why" data-k="depts" aria-expanded="' + !!whyOpen.depts + '" aria-controls="ro-why-depts"><span>' +
        esc(still ? TN('{n} department still in draft', '{n} departments still in draft', still) : T(gaps.n ? 'The departments that make their own roster are ready' : 'Every department is ready')) + '</span><span aria-hidden="true">›</span></button>' + whyBox('depts', '<div class="ro-month-teams">' + deps.map(function (x) { return '<button type="button" class="ro-tm ' + x.state + '" data-act="rosters:todept" data-id="' + esc(x.teamId) + '">' + esc((team(x.teamId) || {}).name || '') + ' · ' + esc(x.state === 'ready' ? T('Ready') : T('Draft')) + '</button>'; }).join('') + '</div>') + '</li>';
    }
    lines += staleLines();
    var late = lateBar(); if (late) lines += '<li class="ro-line" data-line="late">' + late + '</li>';
    var wait = unanswered();
    if (wait.length) lines += '<li class="ro-line" data-line="unanswered"><span class="grow"><b>' + esc(TN('{n} person hasn’t answered', '{n} people haven’t answered', wait.length)) + '</b></span><button class="btn soft small" data-act="rosters:remind">' + H.icon(BELL, 16) + T('Remind them') + '</button></li>';
    // A person counts only when the reason lies in the months this card names, not for another month's
    var flagged = null, over = 0, seen = {}, named = namedMonths(ym), with_ = ed.assignments.concat(state.preview ? state.preview.assignments : []);
    var when = R.overcommittedWhen(Object.assign({}, ed, { assignments: with_ }));
    with_.forEach(function (a) {
      if (a.status === 'declined' || !view.over[a.personId] || ids.indexOf(a.serviceId) < 0 || seen[a.personId]) return;
      if (!(when[a.personId] || []).some(function (w) { return w.date >= t && named.indexOf(R.monthOf(w.date)) >= 0; })) return;
      var s = S.get('services', a.serviceId); if (!s || s.date < t) return;
      seen[a.personId] = true; over++; flagged = flagged || a;
    });
    if (over) lines += goLine('over', 'data-act="rosters:tochip" data-s="' + esc(flagged.serviceId) + '" data-id="' + esc(flagged.id || '') + '"', esc(TN('{n} person may be overcommitted', '{n} people may be overcommitted', over)));
    lines += checkLine(R.check(ed, ids));
    if (!stage.head && !lines) return { html: '', asks: away.offers };
    return { html: '<section class="ro-month ro-sum" data-m="' + ym + '" aria-label="' + esc(blockName(namedMonths(ym))) + '">' + stage.head + (lines ? '<ul class="ro-lines">' + lines + '</ul>' : '') + '</section>', asks: away.offers };
  }
  /** The main button's words: what one tap fills. */
  function fillWord(months) { return !months.length ? T('Fill the gaps for me') : months.length > 1 ? T('Fill {months}', { months: plainMonths(months) }) : T('Fill all of {month}', { month: plainMonths(months) }); }
  /** Bring one scheduled position, empty place or department of the roster grid into view (moving the grid to its date if need be). */
  function showAt(sid, find) {
    var sv = sid && S.get('services', sid);
    if (sv && !inView().some(function (x) { return x.id === sid; })) {
      if (!state.pin) state.pin = openMonth(inView());   // the summary stays about the same roster
      state.hidden = state.hidden.filter(function (v) { return v !== Serving.slotOf(sv); });
      gridFrom(sid); H.render();
    }
    setTimeout(function () {
      unmark(); mark = { find: find }; showMark();
      markTimer = setTimeout(unmark, 2500);
    }, 30);
  }
  /* What showAt went to, while it is marked: { find, hands: the person has pressed, scrolled or typed since }. A redraw (a change
   * arriving, the app's own saves) builds the grid afresh and at its top left corner, so the rosters module's after() marks it and
   * brings it into view again. Once the person has taken over, the view is theirs: only the mark is put back. */
  var mark = null, markTimer = null;
  /* The roster stays where the person had it when it is drawn again (someone added or taken off, a change arriving): the grid scrolls by itself
   * inside the page, and a new one starts at its top left corner. Across is kept only while the first service is the same one. The page is
   * moved too, so that lines that come or go above the grid don't shift it, after a change made in a window over the grid (holdSteady) and
   * whenever the grid fills the screen; otherwise what the person opens above the grid may push it down, as on any page. */
  var kept = null, steadyTo = 0;
  function holdSteady() { steadyTo = Date.now() + 2000; }   // also for the redraw once it is saved
  function firstShown() { var th = document.querySelector('#ro-wrap thead th.svc-col'); return th ? th.dataset.s : ''; }
  function keepPlace() {
    var w = document.getElementById('ro-wrap'); kept = null;
    if (!w || !/^#\/rosters$/.test(location.hash)) return;
    var top = w.getBoundingClientRect().top;
    kept = { down: w.scrollTop, across: w.scrollLeft, first: firstShown(), top: top <= 120 || Date.now() < steadyTo ? top : null };
  }
  function putBack() {
    var k = kept, w = document.getElementById('ro-wrap'); kept = null; if (!k || !w) return;
    w.scrollTop = k.down; if (k.first === firstShown()) w.scrollLeft = k.across;
    if (k.top === null || (mark && !mark.hands)) return;   // showMark brings its place into view instead
    var level = function () { if (w.isConnected) window.scrollBy(0, w.getBoundingClientRect().top - k.top); };
    level(); requestAnimationFrame(level);   // again before it is shown: js/polish.js still folds buttons above the grid after this
  }
  function showMark() {
    var el = mark && mark.find(); if (!el) return;
    el.classList.add('ro-found');
    if (mark.hands) return;
    el.scrollIntoView({ block: 'center', inline: 'center' });
    if (el.focus) el.focus({ preventScroll: true });
  }
  function unmark() {
    clearTimeout(markTimer); mark = null;
    [].forEach.call(document.querySelectorAll('.ro-found'), function (x) { x.classList.remove('ro-found'); });
  }
  if (typeof document !== 'undefined') ['pointerdown', 'wheel', 'touchstart', 'keydown'].forEach(function (type) {
    document.addEventListener(type, function () { if (mark) mark.hands = true; }, { capture: true, passive: true });
  });
  /** The first of these in the roster grid, by what they carry in data- attributes. */
  function inGrid(sel, want) {
    return [].filter.call(document.querySelectorAll('.matrix ' + sel), function (x) { return Object.keys(want).every(function (k) { return x.dataset[k] === want[k]; }); })[0];
  }
  /** #/rosters/open/yyyy-mm: the roster from that month's first service, with the summary about it. */
  function showMonth(ym) {
    var sv = S.list('services').filter(function (x) { return R.monthOf(x.date) === ym && x.date >= H.today(); }).sort(Serving.byWhen)[0];
    state.pin = ym; state.hidden = [];
    if (sv) gridFrom(sv.id);
  }
  /** Who will hear what, one line for each change. One person at two services on a day: each line says the time. */
  function lateLines(q) {
    return q.map(function (x) {
      var po = pos(x.a.positionId), sv = S.get('services', x.a.serviceId);
      var twice = sv && q.some(function (y) { return y.date === x.date && y.a.personId === x.a.personId && y.a.serviceId !== x.a.serviceId; });
      return '<li>' + esc(lateName(x)) + ' – ' + (x.kind === 'off' ? T('no longer needed for') : T('asked to serve:')) + ' ' + esc((po ? po.name : '') + (x.date ? ' · ' + H.fmt(x.date) : '') + (twice ? ', ' + sv.time : '')) + '</li>';
    }).join('');
  }
  function lateCant(q) {
    var n = q.map(function (x) { return x.a.personId; }).filter(function (id, i, l) { return l.indexOf(id) === i && person(id) && !signsIn(id); }).length;
    return n ? '<p class="small">' + esc(TN('{n} can’t sign in to Church & Trellis yet – reach them by email, WhatsApp or SMS', '{n} can’t sign in to Church & Trellis yet – reach them by email, WhatsApp or SMS', n)) + '</p>' : '';
  }
  function peopleIn(q) { return q.map(function (x) { return x.a.personId; }).filter(function (id, i, l) { return l.indexOf(id) === i; }).length; }
  /** Don’t tell them says who will not be told before it does it – except for one or two small corrections, where nobody was newly
   *  asked and nobody who had said yes was taken off. Returns false when one tap is enough. */
  function quietAsk(ym) {
    var q = lateShown().filter(function (x) { return x.month === ym; });
    var asked = q.filter(function (x) { return x.kind === 'ask'; }), yes = q.filter(function (x) { return x.kind === 'off' && x.a.status === 'accepted'; });
    if (q.length <= 2 && !asked.length && !yes.length) return false;
    var said = [], off = asked.length < q.length, r = S.reminders(), rem = !!asked.length && r.remindOn && (r.nudgeOn || r.firstOn || r.lastOn);   // rem: those asked are still reminded to answer
    if (asked.length) said.push(TN('{n} person was asked to serve.', '{n} people were asked to serve.', peopleIn(asked)));
    if (yes.length) said.push(TN('{n} person was taken off after saying yes.', '{n} people were taken off after saying yes.', peopleIn(yes)));
    var title = TN('Don’t tell {n} person?', 'Don’t tell {n} people?', peopleIn(q));
    H.modal(H.dialogHead(title, monthName(ym)) + '<div class="dlg-body"><div class="gl-sec"><ul>' + lateLines(q) + '</ul></div>' + lateCant(q) +
      (said.length ? '<div class="note warn"><span>' + esc(said.concat(rem ? [] : T('They will not hear about it.')).join(' ')) + '</span></div>' : '') +
      '<p>' + esc(rem ? (off ? T('Your changes stay and show in the app. Nobody here gets a message now. Those asked to serve are still reminded to answer before the day.')
        : T('They stay on the roster and can see it in the app.') + ' ' + T('They get no message now. They are still reminded to answer before the day.'))
        : off ? T('Your changes stay and show in the app, but these people get no message.') : T('They stay on the roster and can see it in the app, but get no message.')) + '</p>' +
      '</div><div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn" data-act="rosters:quietgo" data-m="' + esc(ym) + '">' + T('Don’t tell them') +
      '</button><button class="btn main" data-act="rosters:sendupdates" data-m="' + esc(ym) + '">' + T('Send updates instead') + '</button></div>', title);
    fromTop();
    return true;
  }
  /** Forget what is waiting for this month, so that nobody is told now. The places of those not asked yet get the time of this choice (markAsked):
   *  they are reminded to answer as anyone who was asked, and publishing again doesn't ask them. That is a save, so it waits for a signal. */
  function quietDrop(ym) {
    var asks = lateShown().filter(function (q) { return q.month === ym && q.kind === 'ask'; }).map(function (q) { return q.id; });
    if (asks.length && S.quotaView()) { H.toast(T(S.QUOTA_MSG, { time: S.quotaReset() })); return; }
    if (asks.length && S.offline()) { H.closeModal(); H.toast(T('You’re offline, so nothing has changed yet. Your changes stay on the list until you’re back online.')); return; }
    markAsked(asks, true);
    lateDrop(lateList().filter(function (q) { return q.month === ym && (manager() || H.can('rosters.leaderEdit', lateTeam(q.a), ym)); }).map(function (q) { return q.id; }));
    H.closeModal(); H.render(); H.toast(T('Nobody was told'));
  }
  /** Changes made after publishing, a bar for each month that has some: how many, that nobody knows yet, and two choices. Who will be told is
   *  a list in the same place: open by itself for LATE_OPEN changes or fewer, behind Show list for more, so that the roster stays in sight. */
  var LATE_OPEN = 3, lateOpen = {};   // lateOpen: { month: true or false }, as tapped; forgotten when the page is left
  if (typeof window !== 'undefined') window.addEventListener('hashchange', function () { lateOpen = {}; });
  function lateBar() {
    var shown = lateShown(), off = sending && sending === (H.user() || {}).id ? ' disabled' : '', kept = S.rosterLateKept();   // off, on their way: wait for the answer
    return shown.map(function (q) { return q.month; }).filter(function (m, i, l) { return l.indexOf(m) === i; }).sort().map(function (ym) {
      var q = shown.filter(function (x) { return x.month === ym; }), open = ym in lateOpen ? lateOpen[ym] : q.length <= LATE_OPEN;
      return '<div class="note info ro-late" data-m="' + esc(ym) + '"><div class="ro-late-top"><b>' + esc(monthName(ym)) + ' · ' + TN('{n} change since publishing', '{n} changes since publishing', q.length) + '</b>' +
        '<button type="button" class="link" data-act="rosters:latelist" data-m="' + esc(ym) + '" data-open="' + (open ? '' : '1') + '" aria-expanded="' + open + '">' + T(open ? 'Hide list' : 'Show list') + '</button></div>' +
        (open ? '<p>' + T('Nobody has been told yet. These people will hear from you:') + '</p><ul>' + lateLines(q) + '</ul>' + (kept ? '<p class="small">' + T('These changes are waiting on this device.') + '</p>' : '') : '<p>' + T('Nobody has been told yet') + '.</p>') +
        lateCant(q) + (kept ? '' : '<p class="small">' + T('This is a shared or public computer, so choose before you close this page.') + '</p>') +
        '<div class="btns"><button class="btn soft small" data-act="rosters:sendupdates" data-m="' + esc(ym) + '"' + off + '>' + (off ? T('Sending…') : T('Send updates')) + '</button><button class="btn small" data-act="rosters:keepquiet" data-m="' + esc(ym) + '"' + off + '>' + T('Don’t tell them') + '</button></div></div>';
    }).join('');
  }

  /* ---------- How often rosters are made (Set up; the church office): the roster's length, the due day and the reminder days ---------- */
  var LENGTHS = [['month', TX('Every month')], ['quarter', TX('Every quarter')], ['half', TX('Every six months')], ['year', TX('Every year')]];
  /** "The roster for {months} is due on {date}. It opens by itself on {date}." – for the choices given (rosterConfig's own field names).
   *  Never promises an opening that can't happen: none while drafts are off, and a date already past is never shown as still coming. */
  function dueLine(cfg) {
    var nx = R.nextDue(cfg, H.today()); if (!nx) return '';
    var line = T('The roster for {months} is due on {date}.', { months: blockName(nx.months), date: H.fmt(nx.due, true) });
    if (!draftsOn()) return line;
    if (nx.prompt > H.today()) return line + ' ' + T('It opens by itself on {date}.', { date: H.fmt(nx.prompt, true) });
    return nx.months.every(periodOf) ? line + ' ' + T('It is already open.') : line;
  }
  function rhythmDialog() {
    if (!H.can('rosters.publish')) return;
    var c = config(), d = R.dueSettings(c);
    // The sentences with a number in the middle: the number box goes where {n} is, so every language can put it in the right place
    var num = function (id, val, text) { var a = text.split('\u0001'); return esc(a[0]) + '<input type="number" id="' + id + '" min="1" max="28" step="1" inputmode="numeric" value="' + val + '" style="width:4.5em">' + esc(a[1] || ''); };
    H.modal(H.dialogHead(T('How often rosters are made')) + '<div class="dlg-body"><div class="rs-due"><div class="pchips" id="rs-every" role="group" aria-label="' + esc(T('Rosters are made')) + '">' +
      LENGTHS.map(function (x) { var v = x[0]; return '<button type="button" class="pchip' + (d.every === v ? ' on' : '') + '" aria-pressed="' + (d.every === v) + '" data-act="rosters:dueevery" data-v="' + v + '">' + T(x[1]) + '</button>'; }).join('') + '</div>' +
      '<input type="hidden" id="rs-everyv" value="' + d.every + '"><p class="hint">' + esc(T('A quarter is three months in a row, starting in January, April, July or October. They are opened and published together.')) + '</p>' +
      '<p class="hint">' + esc(T('Six months start in January or July, a year in January. Publishing a long roster tells everyone about all of its dates at once.')) + '</p>' +
      '<p class="rs-num">' + num('rs-day', d.day, T('Due on day {n} of the month before', { n: '\u0001' })) + '</p>' +
      '<p class="rs-num">' + num('rs-before', d.before, T('Remind leaders {n} days before', { n: '\u0001' })) + '</p>' +
      '<p class="hint" id="rs-next" aria-live="polite">' + esc(dueLine(c)) + '</p>' +
      '<p id="rs-err" class="note bad" hidden></p></div></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="rosters:rhythmsave">' + T('Save') + '</button></div>', T('How often rosters are made'));
    ['rs-day', 'rs-before'].forEach(function (id) { document.getElementById(id).addEventListener('input', duePreview); });
  }
  /** What is in the window now, as rosterConfig says it; null while a number isn't 1 to 28. */
  function rhythmChosen() {
    var ev = document.getElementById('rs-everyv'), day = Number((document.getElementById('rs-day') || {}).value), before = Number((document.getElementById('rs-before') || {}).value), ok = function (x) { return x % 1 === 0 && x >= 1 && x <= 28; };
    return ev && ok(day) && ok(before) ? { rosterEvery: ev.value, dueDay: day, promptDays: before } : null;
  }
  function duePreview() { var c = rhythmChosen(), el = document.getElementById('rs-next'); if (c && el) el.textContent = dueLine(c); }

  /* ---------- Set up: one page of cards (#/rosters/setup): services, how often, who rosters, serving together, conflicts, preparing ---------- */
  /** Who has a Set up page: the roster team, and whoever else may see Departments and positions (the Rector, who may choose who rosters). */
  function canSetup() { return manager() || volunteerViewer(); }
  /** A card that opens a page or a window: its name, one line saying what it is for, and what it is set to now. */
  function setupLink(attrs, tag, title, line, value) {
    return '<' + tag + ' class="panel setup-link" ' + attrs + '><span class="grow"><b>' + title + '</b><small>' + line + '</small>' +
      (value ? '<span class="setup-val">' + value + '</span>' : '') + '</span><span class="setup-go" aria-hidden="true">›</span></' + tag + '>';
  }
  /** What is chosen for a department now, in one line: who rosters it, and what happens when someone can't make it ("Church office · tells the leader"). */
  function deptNow(t) {
    var by = !draftsOn() || t.rosteredBy !== 'leaders' ? T('Church office') : leaderNames(t) || T('Department leaders') + ' (' + T('nobody chosen yet') + ')';
    var when = R.onDecline(t);
    return by + ' · ' + (when === 'next' ? T('asks the next free person') : when === 'team' ? T('asks everyone in that position') : T('tells the leader'));
  }
  /** Who rosters each department: a row per department that opens to its choices, one at a time (state.dept), then the church's switches.
   *  '' when this person may change none of it. */
  function whoCard() {
    var rows = teams().map(function (t) {
      var body = teamWho(t) + teamWhen(t);
      return body ? '<details class="setup-dept" data-dept="' + esc(t.id) + '"' + (state.dept === t.id ? ' open' : '') + '><summary><span class="grow"><b>' + esc(t.name) + '</b><small>' + esc(deptNow(t)) + '</small></span><span class="setup-go" aria-hidden="true">›</span></summary>' +
        '<div class="setup-dept-b">' + body + '</div></details>' : '';
    }).join('');
    var rowsOn = (H.can('rosters.publish') ? '<label class="set-row"><span class="set-l"><b>' + T('Allow leaders to edit after publishing') + '</b><small>' +
      T('Leaders can still change their own department’s roster once a month is published. You choose when people are told, with Send updates.') + '</small></span>' +
      '<span class="set-c sw"><input type="checkbox" role="switch" id="rs-late" data-act="rosters:lateedits"' + (config().allowLeaderPostPublishEdits ? ' checked' : '') + ' aria-label="' + esc(T('Allow leaders to edit after publishing')) + '"></span></label>' : '') + SwapUI.switchRow();
    var late = rowsOn ? '<div class="set-rows">' + rowsOn + '</div>' : '';
    if (!rows && !late) return '';
    return '<section class="panel" id="setup-who"><h2>' + T('Who rosters each department') + '</h2><p class="hint">' + T('The church office, or the department’s own leaders, and what happens when someone can’t make it.') + '</p>' +
      (draftsOn() || !manager() || !S.list('assignments').length ? '' : '<p class="note info">' + T('The office makes every roster until an Administrator has tapped Prepare existing rosters.') + '</p>') +
      (teams().length ? rows : '<p class="empty">' + T('No departments yet. Add them under Departments and positions.') + ' <a href="#/rosters/teams">' + T('Departments and positions') + '</a></p>') + late + '</section>';
  }
  /** Prepare existing rosters: an Administrator, in a church that already has scheduled positions. */
  function prepareCard() {
    if (!H.can('*') || !S.list('assignments').length) return '';
    var on = draftsOn();
    // Once it is done: one quiet line, as it may be run again (the window says so)
    if (on) return '<p class="rs-prep done"><button type="button" class="btn quiet small" data-act="rosters:prepareask">' + T('Prepare existing rosters') + '</button><span class="muted small">' + T('Done') + '</span></p>';
    return '<section class="panel rs-prep"><h2>' + T('Prepare existing rosters') + '</h2><p class="hint">' + T('Run this once to turn on drafts. Every scheduled position already on the roster stays as it is, and nobody is told anything.') +
      '</p><button class="btn soft" data-act="rosters:prepareask">' + T('Prepare existing rosters') + '</button></section>';
  }
  /* ---------- How phones load the roster (Set up; Administrators): the roster on small pages (docs/ARCHITECTURE.md), looked at and switched off here ---------- */
  var INDEX_GUIDE = 'https://github.com/pian1966/church-hub/blob/main/docs/ROSTER-REMINDERS.md#the-index-the-app-uses';
  /** "today at 09:12" or "on 30 Dec at 09:12", for the time this device last looked. */
  function checkedWords(pages, iso) {
    var t = new Date(iso), two = function (n) { return ('0' + n).slice(-2); }, day = t.getFullYear() + '-' + two(t.getMonth() + 1) + '-' + two(t.getDate()), o = { pages: pages, date: H.fmt(day, true), time: two(t.getHours()) + ':' + two(t.getMinutes()) };
    return day === H.today() ? T('{pages}, last checked today at {time}', o) : T('{pages}, last checked on {date} at {time}', o);
  }
  function pagesCard(open) {
    if (!H.can('*') || S.preview()) return '';
    var st = S.rosterPagesState(), n = st.months.length, button = function (act, label, cls) { return '<button type="button" class="btn' + (cls || '') + '" data-act="rosters:' + act + '">' + label + '</button>'; };
    var line, extra = '', btns = button('pagescheck', T('Check the roster pages'));
    if (st.on) {
      var pages = TN('On {n} small page', 'On {n} small pages', n);
      line = st.checked ? checkedWords(pages, st.checked) : pages;
      btns += button('pagesoff', T('Use the old way of loading'));
    } else if (st.why === 'index') {
      line = T('One thing is missing: a database index');
      extra = '<p><a href="' + INDEX_GUIDE + '" target="_blank" rel="noopener">' + T('See the steps') + '</a></p>';
    } else if (st.why === 'off') {
      line = T('Switched off: phones load the roster the old way.');
      btns = button('pageson', T('Use the pages again'), ' soft');
    } else if (st.why === 'rules') line = T('The database rules are older than the app. Publish the newest rules first.');
    else if (st.why === 'drafts') { line = T('Not on yet: draft rosters have to be switched on first (Prepare existing rosters).'); btns = ''; }
    else line = T('Not made yet. The church office’s app makes the pages by itself while it is open.');
    return '<details class="panel" id="setup-pages"' + (open ? ' open' : '') + '><summary><b>' + T('How phones load the roster') + '</b></summary>' +
      '<p class="hint">' + T('Members’ phones read the published roster from a few small pages, so they use much less of the free allowance.') + '</p>' +
      '<p class="pg-state">' + esc(line) + '</p>' + extra + (btns ? '<div class="btns">' + btns + '</div>' : '') + '</details>';
  }
  if (typeof document !== 'undefined') document.addEventListener('toggle', function (e) {
    var d = e.target; if (!d || !d.classList) return;
    if (d.id === 'setup-pages') state.pagesOpen = d.open;
    // A department on Set up: one is open at a time, and it stays open when the page is drawn again
    if (d.classList.contains('setup-dept')) {
      if (d.open) { state.dept = d.dataset.dept; document.querySelectorAll('.setup-dept[open]').forEach(function (x) { if (x !== d) x.open = false; }); }
      else if (state.dept === d.dataset.dept && d.isConnected) state.dept = '';
    }
  }, true);
  /** Say how a look or a switch went, and draw the box again. */
  function pagesDone(el, p, done) {
    el.disabled = true;
    var failed = function () { el.disabled = false; H.toast(T('That didn’t work – please try again'), true); };
    p.then(function (r) {
      el.disabled = false;
      if (r.ok && !r.why) H.toast(done);
      else if (r.ok && r.why === 'off') H.toast(T('Switched off: phones load the roster the old way.'));
      else if (r.why === 'later') H.toast(T('Not just now – please try again in a minute'), true);
      else if (r.why === 'demo') H.toast(T('The demo has no database, so there are no pages.'));
      H.render();
    }, failed);
  }

  function renderSetup(deptId) {
    // From a department's card (#/rosters/setup/<department>): that one is open, until the person opens another
    var at = deptId && deptId !== 'pages' && state.deptAt !== deptId && !!team(deptId) ? deptId : '';
    if (at) { state.deptAt = at; state.dept = at; }
    if (!deptId) state.deptAt = '';
    var mgr = manager(), d = R.dueSettings(config()), every = LENGTHS.filter(function (x) { return x[0] === d.every; })[0];
    var html = head(T('Set up'), T('How rosters work at your church. Set these once and change them when you need to.'), '', mgr ? '' : H.back('#/rosters/teams', T('Departments and positions'))) + tabs('setup') + '<div class="setup">' +
      (mgr ? setupLink('href="#/rosters/services"', 'a', T('Services'), T('How each service looks, and which positions it needs.')) : '') +
      (H.can('rosters.publish') ? setupLink('type="button" data-act="rosters:rhythm"', 'button', T('How often rosters are made'), T('How long each roster is, when it is due, and when leaders are reminded.'), T(every[1])) : '') +
      whoCard() +
      (mgr ? setupLink('href="#/rosters/together"', 'a', T('Serving together'), T('Families and friends who serve at the same service, and people kept apart.')) : '') +
      ConflictsUI.panel() + prepareCard() + pagesCard(state.pagesOpen || deptId === 'pages') +
      (mgr && !GettingStarted.show(GettingStartedCard.data()) ? setupLink('href="#/rosters/make"', 'a', T('Make a roster'), T('The seven steps from an empty church to a published roster.')) : '') + '</div>';
    // From Church health: the box about the roster pages is opened and brought into view. From a department's card: its row, while it is the open one
    if (deptId === 'pages') setTimeout(function () { var box = document.getElementById('setup-pages'); if (box) box.scrollIntoView({ block: 'center' }); }, 0);
    else if (deptId && state.dept === deptId) setTimeout(function () { var row = [].filter.call(document.querySelectorAll('.setup-dept'), function (x) { return x.dataset.dept === deptId; })[0]; if (row) row.scrollIntoView({ block: 'center' }); }, 0);
    return html;
  }
  /** Before preparing: how many turns it changes (counted on this device, nothing is fetched), and what to know first. Too many for a
   *  day of the free plan: it says so, and there is no button. */
  function prepareDialog() {
    var n = R.prepareSize(S.list('assignments'), { services: S.list('services'), positions: S.list('positions'), today: R.churchDay(Date.now()) }), again = draftsOn(), older = window.UsageUI ? UsageUI.olderHeld() : null, num = function (x) { return x.toLocaleString(I18n.get()); };
    var line = function (icon, b, text) { return '<li><span class="prep-ic">' + (H.ICON[icon] ? H.icon(H.ICON[icon], 20) : Polish.svg(icon, 20)) + '</span><span><b>' + b + '</b><small>' + text + '</small></span></li>'; };
    H.modal(H.dialogHead(T('Prepare existing rosters'), again ? T('Done – drafts are on. You can run this again safely.') : T('This turns drafts on for the whole church.')) + '<div class="dlg-body">' +
      '<div class="prep-count">' + Polish.svg(n.todo ? 'cal' : 'check', 26) + '<span id="pp-n">' + (n.todo ? TN('About {n} scheduled position will be updated', 'About {n} scheduled positions will be updated', n.todo, { n: num(n.todo) }) : T('Every scheduled position is already up to date')) + '</span></div>' +
      (!n.fits ? '<p class="note bad" id="pp-big">' + T('That is more than the church’s free plan allows in one day, so it can’t start. Please ask the person who looks after Church & Trellis for help.') + '</p>' : '') +
      (again || !n.fits ? '' : '<ul class="prep-list">' +
        line('users', T('Wait until nearly everyone has the new version'), (older === null ? '' : '<span class="tag ' + (older ? 'warn' : 'ok') + '" id="pp-old">' + esc(older ? TN('{n} person is still on an older version', '{n} people are still on an older version', older) : T('Everyone is up to date')) + '</span> ') + '<a href="#/usage" data-act="hub:close">' + T('Check under Usage') + '</a>') +
        line('clock', T('Pick a quiet time, not a Sunday'), T('Every phone fetches the roster again the next time it opens.')) +
        line('info', T('Older phones show an empty Serving list'), T('It comes back as soon as they update. Their schedules are safe.')) +
        line('lock', T('This can’t be undone'), T('Nobody is sent a message, and every scheduled position stays as it is.')) + '</ul>') + '</div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + (n.fits ? T('Not now') : T('Close')) + '</button>' + (n.fits ? '<button class="btn main" data-act="rosters:prepare">' + (again ? T('Run it again') : T('Yes, prepare them')) + '</button>' : '') + '</div>', T('Prepare existing rosters'));
  }
  function refusedToast(e) {
    var m = (e && e.message) || ''; if (m === 'view only') return;   // the app has already said why (offline, or viewing as another role)
    H.toast(m && !(e && e.code) ? T(m) : T('That didn’t work – please try again'), true);
  }
  /* ---------- publishing: look first, say exactly who will be told, publish, then what comes next ---------- */
  /** What publishing these months means: their coming services (not cancelled), who is scheduled on them, and – by the same tests as
   *  tell() – who gets a message now (told) and who can't sign in yet (missed). The window, the publishing and the window afterwards
   *  all go by this, so their numbers agree. */
  function publishPlan(months) {
    var today = H.today(), services = S.list('services').filter(function (s) { return months.indexOf(R.monthOf(s.date)) >= 0 && s.date >= today && !R.isCancelled(s); }).sort(Serving.byWhen);
    var ids = services.map(function (s) { return s.id; });
    var live = S.list('assignments').filter(function (a) { return ids.indexOf(a.serviceId) >= 0 && a.status !== 'declined'; });
    var turns = live.filter(needsAsking), me = H.user(), told = [], missed = [];
    R.byPerson(turns, services).forEach(function (x) {
      if (me && x.personId === me.id) return;
      if (!signsIn(x.personId)) missed.push(x.personId); else if (H.isOn('messages')) told.push(x.personId);
    });
    return { months: months, services: services, ids: ids, live: live, turns: turns, told: told, missed: missed };
  }
  /** Who on this roster may be overcommitted (RosterCore.overcommitted, which leaves employed staff out): [{ id, why }]. Judged on this
   *  roster, what is still to come before it, and the last time each person served in each position – not on older history. */
  function publishOver(ed, plan) {
    if (!plan.services.length) return [];
    var date = {}, until = plan.services[plan.services.length - 1].date, today = H.today(), last = {}, ahead = [], one = {};
    ed.services.forEach(function (s) { date[s.id] = s.date; });
    ed.assignments.forEach(function (a) {
      var d = date[a.serviceId], k = a.personId + '|' + a.positionId; if (!d || d > until || a.status === 'declined') return;
      if (d >= today) ahead.push(a); else if (!last[k] || date[last[k].serviceId] < d) last[k] = a;
    });
    var before = Object.keys(last).map(function (k) { return last[k]; }).filter(function (a) { var k = a.personId + '|' + date[a.serviceId]; return one[k] ? false : (one[k] = true); });
    var over = R.overcommitted(Object.assign({}, ed, { assignments: before.concat(ahead) })), on = {};
    plan.live.forEach(function (a) { on[a.personId] = true; });
    return Object.keys(over).filter(function (id) { return on[id] && person(id); }).map(function (id) { return { id: id, why: over[id][0] }; });
  }
  /** What still wants a look: [[title, lines]], only the kinds that have any. None of them stops publishing. */
  function publishChecks(plan) {
    var ed = engineData(), data = Object.assign({}, ed, { teams: S.list('teams') }), gs = plan.months.map(function (m) { return R.greenLight(data, periods(), m); });
    var on = {}; plan.ids.forEach(function (id) { on[id] = true; });
    var waiting = [], twice = [], empty = [];
    gs.forEach(function (x) {   // a longer roster is checked month by month and shown as one list
      x.waiting.forEach(function (id) { if (waiting.indexOf(id) < 0) waiting.push(id); });
      twice = twice.concat(x.twice.filter(function (y) { return on[y.serviceId]; })); empty = empty.concat(x.empty.filter(function (y) { return on[y.serviceId]; }));
    });
    var nm = function (id) { return H.name(person(id)); }, pn = function (id) { return (S.get('positions', id) || {}).name || ''; };
    var when = function (sid) { var s = S.get('services', sid); return s ? H.fmt(s.date) + ', ' + s.time : ''; };
    var away = [], apart = [];
    plan.services.forEach(function (s) {
      var here = plan.live.filter(function (a) { return a.serviceId === s.id; });
      here.forEach(function (a) { if (R.awayReason(ed, a.personId, s.date, Serving.slotOf(s))) away.push(esc(nm(a.personId) + ' – ' + pn(a.positionId) + ' · ' + when(s.id))); });
      (ed.groups || []).forEach(function (g) {
        if (g.kind !== 'apart') return;
        var both = g.memberIds.filter(function (m) { return here.some(function (a) { return a.personId === m; }); });
        if (both.length > 1) apart.push(esc(both.map(nm).join(' & ') + ' · ' + when(s.id)));
      });
    });
    var found = R.check(data, plan.ids);   // teams on a date without one of their people; people at more than one service on a day without their yes
    return [
      [T('Departments that aren’t ready yet'), waiting.map(function (id) { return esc((team(id) || {}).name || ''); })],
      [T('People who are away but scheduled'), away],
      [T('People on two positions that conflict'), twice.map(function (x) { return esc(nm(x.personId) + ' – ' + pn(x.positions[0]) + ' + ' + pn(x.positions[1]) + ' · ' + when(x.serviceId)); })],
      [T('People at more than one service on a day'), ConflictsUI.dayLines(found)],
      [T('People kept apart who are serving together'), apart],
      [T('People who may be overcommitted'), publishOver(ed, plan).map(function (x) { return esc(nm(x.id) + ' – ' + x.why); })],
      [T('Teams with someone missing'), found.filter(function (x) { return x.lineupId; }).map(function (x) { return esc(TeamsUI.checkText(x)); })],
      [T('Places still empty'), empty.map(function (x) { return esc(pn(x.positionId) + ' · ' + when(x.serviceId)) + ' (' + TN('{n} more needed', '{n} more needed', x.missing) + ')'; })],
      [T('Volunteers who can’t sign in yet'), plan.missed.filter(person).map(function (id) { return esc(nm(id)); }).sort()]
    ].filter(function (x) { return x[1].length; });
  }
  /** What publishing will do, in plain sentences. */
  function publishFacts(plan) {
    var n = plan.told.length, r = S.reminders(), end = plan.services.length ? plan.services[plan.services.length - 1].date : '';
    var p = function (text, cls) { return '<p' + (cls ? ' class="' + cls + '"' : '') + '>' + esc(text) + '</p>'; };
    return '<div class="pub-facts">' +
      p(!H.isOn('messages') ? T('Messages are switched off (Settings → Apps), so nobody is told in the app.') : n ? TN('{n} person will be told in Messages now.', '{n} people will be told in Messages now.', n) : T('Nobody will be told in Messages now.'), 'pub-big') +
      (r.remindOn && (r.nudgeOn || r.firstOn || r.lastOn) ? p(r.smsOn && r.smsLimit ? T('Email and SMS reminders follow before each service.') : T('Email reminders follow before each service.')) : '') +
      (plan.missed.length ? p(TN('{n} person can’t sign in yet and must be reached another way.', '{n} people can’t sign in yet and must be reached another way.', plan.missed.length)) : '') +
      (plan.months.length >= 6 && n ? p(TN('This tells {n} person about every Sunday up to {date}.', 'This tells {n} people about every Sunday up to {date}.', n, { date: H.fmt(end, true) })) : '') +
      p(T('Changes after publishing are sent separately.')) + '</div>';
  }
  /** A long window is read from its top: the app puts the cursor on the first button, which here is at the foot. */
  function fromTop() { [].forEach.call(document.querySelectorAll('#modal .overlay, #modal .dialog'), function (x) { x.scrollTop = 0; }); }
  function greenLightDialog(ym) {
    var plan = publishPlan(openTogether(ym)), found = publishChecks(plan);
    // The first five lines of each list, then one line for the rest, so a long list never fills the window
    var list = function (title, items) { return '<div class="gl-sec"><b>' + esc(title) + '</b><ul>' + items.slice(0, 5).map(function (x) { return '<li>' + x + '</li>'; }).join('') + (items.length > 5 ? '<li class="muted">' + T('and {n} more', { n: items.length - 5 }) + '</li>' : '') + '</ul></div>'; };
    H.modal(H.dialogHead(T('Check and publish'), blockName(plan.months)) + '<div class="dlg-body">' + publishFacts(plan) +
      (found.length ? '<div class="note warn">' + T('Worth a look before you publish – you can still publish if you are happy.') + '</div>' + found.map(function (x) { return list(x[0], x[1]); }).join('') : '<p class="note ok">' + T('Everything looks good.') + '</p>') +
      '</div><div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Not yet') + '</button><button class="btn main" data-act="rosters:publishgo" data-m="' + ym + '">' + (found.length ? T('Publish anyway') : T('Publish roster')) + '</button></div>', blockName(plan.months));
    fromTop();
  }
  /** The roster after these months: the first later one that isn't out yet (null when there is none in two years). */
  function nextRosterAfter(months) {
    var last = months[months.length - 1], now = R.monthOf(H.today());
    for (var k = 1; k <= 24; k++) { var c = addMonths(last + '-01', k).slice(0, 7); if (c >= now && !isOut(c)) return openTogether(c); }
    return null;
  }
  /** After publishing: what was written, who is still to be reached, and the next useful steps. "Told" is a message written, not read. */
  function publishedDialog(months, sent, missed, failed) {
    var msgs = H.isOn('messages'), wait = msgs ? unanswered() : [], next = nextRosterAfter(months), rows = '';
    var row = function (kind, attrs, title, sub) { return goLine(kind, attrs, '<b>' + esc(title) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '')); };
    var say = function (kind, text) { return '<li class="ro-line" data-line="' + kind + '"><span class="grow">' + esc(text) + '</span></li>'; };
    if (wait.length) rows += row('remind', 'data-act="rosters:remind"', T('Remind them'), TN('{n} person hasn’t answered', '{n} people haven’t answered', wait.length));
    rows += row('cant', 'data-act="rosters:pubcant" data-m="' + months.join(',') + '"', T('See who can’t make it'));
    if (next) {
      var name = blockName(next), today = H.today(), from = next[0] + '-01', to = LeaveCore.iso(LeaveCore.addDays(LeaveCore.parse(addMonths(next[next.length - 1] + '-01', 1)), -1)), opens;
      if (from < today) from = today;
      if (msgs) rows += S.find('awayAsks', function (q) { return askOpen(q) && !q.teamId && q.from <= to && q.to >= from; }).length ? say('asked', T('Days away for {months} have already been asked for.', { months: name }))
        : row('away', 'data-act="rosters:awayask" data-f="' + from + '" data-t="' + to + '"', T('Ask who’s away for {months}', { months: name }));
      if (next.every(periodOf)) rows += row('open', 'data-act="rosters:pubopen" data-m="' + next[0] + '"', T('Open the roster for {months}', { months: name }));
      else if ((opens = openingDate(next))) rows += say('opens', T('The roster for {months} opens by itself on {date}.', { months: name, date: H.fmt(opens, true) }));
      else rows += row('start', 'data-act="rosters:pubstart" data-m="' + next[0] + '"', T('Start the next roster'), name);
    }
    var title = T('{month} is published', { month: blockName(months) });
    H.modal(H.dialogHead(title) + '<div class="dlg-body"><div class="pub-facts">' +
      '<p class="pub-big">' + esc(!msgs ? T('Messages are switched off (Settings → Apps), so nobody is told in the app.') : sent ? TN('{n} person told in Messages', '{n} people told in Messages', sent) : failed ? T('Nobody has been told yet') : T('Nobody needed telling')) + '</p>' +
      (failed ? '<p class="pub-missed">' + esc(failedText(failed)) + '</p>' : '') +
      (sent ? '<p class="muted small">' + esc(T('A message is waiting for them. That doesn’t mean they have read it.')) + '</p>' : '') +
      (missed.length ? '<p class="pub-missed">' + esc(TN('{n} person couldn’t be reached in the app. Reach them by email, WhatsApp or SMS.', '{n} people couldn’t be reached in the app. Reach them by email, WhatsApp or SMS.', missed.length)) + '</p>' +
        '<details class="pos-names"><summary>' + esc(T('Who are they?')) + '</summary><p class="small">' + missed.map(function (id) { return esc(person(id) ? H.name(person(id)) : T('Someone')); }).sort().join(', ') + '</p></details>' : '') +
      '</div><ul class="ro-lines pub-next">' + rows + '</ul></div>' +
      '<div class="dlg-foot"><button class="btn main" data-act="hub:close">' + T('Done') + '</button></div>', title);
    fromTop();
  }

  /* ---------- Make a roster (#/rosters/make; step 9): the seven steps of js/getting-started.js on one page. A checklist, not a wizard:
   * each step opens the screen or window that already does it, and no rule of the roster is worked out here. ---------- */
  var mk = { open: {}, pick: '' };   // which steps the person opened or closed (until they leave the page); the department being asked
  if (typeof document !== 'undefined') document.addEventListener('click', function (ev) {
    var s = ev.target.closest && ev.target.closest('details.mk-d > summary'); if (s) mk.open[s.parentNode.dataset.mk] = !s.parentNode.open;
  });
  /** Months that are being made (a draft, or ready) and have a service still to come, the first first. (A roster can open itself
   *  before its service dates are added: there is nothing to fill in it yet.) */
  function openDrafts() {
    var has = {}; upcoming().forEach(function (s) { has[R.monthOf(s.date)] = true; });
    return periods().filter(function (p) { return has[p.id] && (p.state === 'draft' || p.state === 'ready'); }).map(function (p) { return p.id; }).sort();
  }
  /** The rosters that could be started as a draft: the first two with a coming service, no record and nothing already out.
   *  Each is the months of one roster, from this month on. */
  function startChoices() {
    var now = R.monthOf(H.today()), out = [], seen = {};
    upcoming().forEach(function (s) {
      var ym = R.monthOf(s.date); if (out.length > 1 || seen[ym] || periodOf(ym) || isOut(ym)) return;
      var months = openTogether(ym).filter(function (m) { return m >= now; });
      months.forEach(function (m) { seen[m] = true; });
      out.push(months);
    });
    return out;
  }
  /** The roster days away are asked about (the one being made, or else the next to be due that isn't out): RosterCore.dueFor, from today on. */
  function askDue() {
    var ym = openDrafts()[0] || (startChoices()[0] || [])[0], d = ym ? R.dueFor(config(), ym) : R.nextDue(config(), H.today());
    if (!ym) for (var k = 0, data = { periods: periods(), assignments: S.list('assignments'), services: S.list('services') }; d && k < 24 && R.rosterOut(d.months, data); k++) d = R.dueFor(config(), R.ymAdd(d.months[d.months.length - 1], 1));
    return d && d.to >= H.today() ? Object.assign({}, d, { from: d.from < H.today() ? H.today() : d.from }) : null;
  }
  function deptPositions(t) { return S.find('positions', function (p) { return p.teamId === t.id; }); }
  function hasPositions() { return teams().some(function (t) { return deptPositions(t).length; }); }
  function officeDepts() { return teams().filter(function (t) { return R.asksAway(t) === 'office' && deptPositions(t).length; }); }
  /** Who would be asked: '' = the departments the office rosters (as Store.awayAskWho), else everyone in one department. */
  function mkWho(teamId, day) {
    // One department, whoever rosters it: the office's own list of who to ask, taken for that department only
    var ids = teamId ? R.askForOffice({ teams: [Object.assign({}, team(teamId), { rosteredBy: 'office' })], people: S.list('people'), positions: S.list('positions'), skills: S.list('skills') }, S.myIds(), day)
      : S.awayAskWho('', day);
    return { use: ids.filter(signsIn), missed: ids.filter(function (id) { return !signsIn(id); }) };
  }
  /** Open asks about any of these dates. */
  function mkAsks(due) { return S.find('awayAsks', function (q) { return askOpen(q) && q.from <= due.to && q.to >= due.from; }); }
  /** Those that have already reached this target: the office's own ask, or (one department) that department's leader's, or an ask of everyone. */
  function mkAsked(teamId, due, use) {
    return mkAsks(due).filter(function (q) {
      if (!teamId) return !q.teamId;
      return q.teamId === teamId || (!q.teamId && use.length > 0 && use.every(function (id) { return (q.people || []).indexOf(id) >= 0; }));
    });
  }
  function mkAskLine(q) {
    var c = R.askCount(q), name = q.fromName || T('The church office'), dept = q.teamId ? (team(q.teamId) || {}).name || '' : '';
    return '<li class="mk-row" data-ask="' + esc(q.id) + '"><span class="grow"><b>' + esc(dept ? T('{name} has asked {department}', { name: name, department: dept }) : T('{name} has asked about days away', { name: name })) + '</b>' +
      '<small>' + esc(askDates(q) + ' · ' + T('{n} of {all} answered', { n: c.answered, all: c.asked })) + '</small></span>' +
      (c.waiting.length ? '<button type="button" class="btn small" data-act="rosters:awayremind" data-id="' + esc(q.id) + '">' + T(c.answered ? 'Remind the others' : 'Remind them') + '</button>' : '') + '</li>';
  }
  /** Before sending: who will be asked, how it arrives, the date replies are needed by, and whether a leader has already asked. */
  function mkAskDialog(teamId, choose) {
    var due = askDue(); if (!due) return;
    var t = teamId ? team(teamId) : null, ready = !choose || !!t, w = ready ? mkWho(teamId, due.to) : { use: [], missed: [] };
    var asked = ready ? mkAsked(teamId, due, w.use) : [], months = blockName(due.months), date = H.fmt(due.due, true);
    var names = function (ids) { return ids.map(function (id) { return esc(H.name(person(id))); }).sort().join(', '); };
    var fact = function (k, title, body) { return '<div class="mk-fact" data-fact="' + k + '"><dt>' + esc(title) + '</dt><dd>' + body + '</dd></div>'; };
    var chips = !choose ? '' : '<div class="pchips" role="group" aria-label="' + esc(T('One department')) + '">' + teams().filter(function (x) { return deptPositions(x).length; }).map(function (x) {
      return '<button type="button" class="pchip' + (x.id === teamId ? ' on' : '') + '" aria-pressed="' + (x.id === teamId) + '" data-act="rosters:mkaskdept" data-t="' + esc(x.id) + '">' + esc(x.name) + '</button>';
    }).join('') + '</div>';
    var facts = '';
    if (ready) {
      var deptNames = (t ? [t] : officeDepts()).map(function (x) { return x.name; }).join(', ');
      // For every department: what the leaders of the others have asked already. For one: whether anything has reached it.
      var leaders = teamId ? asked : mkAsks(due).filter(function (q) { return !!q.teamId; });
      facts = '<dl class="mk-facts">' +
        fact('who', T('Who will be asked'), (w.use.length ? esc(TN('{n} volunteer serving in {departments}', '{n} volunteers serving in {departments}', w.use.length, { departments: deptNames })) +
          '<details class="pos-names"><summary>' + T('Who are they?') + '</summary><p class="small">' + names(w.use) + '</p></details>' : esc(T('Nobody serving there can sign in to Church & Trellis yet.'))) +
          (w.missed.length ? '<p class="small">' + esc(TN('{n} can’t sign in to Church & Trellis yet – reach them by email, WhatsApp or SMS', '{n} can’t sign in to Church & Trellis yet – reach them by email, WhatsApp or SMS', w.missed.length)) + ': ' + names(w.missed) + '</p>' : '')) +
        fact('how', T('How it arrives'), esc(T('A message in Messages in Church & Trellis. They add days away under Me → Serving, or tap “I’m free”.'))) +
        fact('by', T('Reply by'), esc(due.due < H.today() ? T('The roster for {months} was due on {date}. It’s not too late to ask.', { months: months, date: date })
          : T('The roster for {months} is due on {date}. The church office needs replies by then.', { months: months, date: date }))) +
        fact('asked', T('Has a leader already asked?'), leaders.length ? '<ul class="mk-rows">' + leaders.map(mkAskLine).join('') + '</ul>' : esc(T('No.'))) +
        '</dl>' + (!teamId && asked.length ? '<p class="note info">' + esc(T('The church office has already asked about these dates.')) + '</p><ul class="mk-rows">' + asked.map(mkAskLine).join('') + '</ul>' : '');
    } else facts = '<p class="hint">' + T('Choose a department.') + '</p>';
    var go = ready && w.use.length && !asked.length;
    H.modal(H.dialogHead(T('Ask who’s away'), months) + '<div class="dlg-body mk-ask">' + chips + facts + '</div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + (go ? T('Cancel') : T('Close')) + '</button>' + (go ? '<button class="btn main" data-act="rosters:mkaskgo" data-t="' + esc(teamId) + '">' + T('Ask them') + '</button>' : '') + '</div>', T('Ask who’s away'));
  }

  function mkLink(to, text, soft) { return '<a class="btn' + (soft ? ' soft' : '') + ' small" href="#/' + to + '">' + text + '</a>'; }
  function mkGo(html) { return '<div class="btns mk-go">' + html + '</div>'; }
  function mkP(text, cls) { return '<p' + (cls ? ' class="' + cls + '"' : '') + '>' + text + '</p>'; }
  /** What is inside each step, by its id in js/getting-started.js. */
  var MK_BODY = {
    prepare: function () {
      return mkGo('<button type="button" class="btn soft small" data-act="rosters:prepareask">' + T('Prepare existing rosters') + '</button>');
    },
    services: function (d) {
      var soon = upcoming(), s = soon[0], short = s && GettingStarted.datesShort(d);
      if (!s) return mkP(T('No service dates yet.')) + mkP(T('Each service has a name, a day, a time and a venue.'), 'hint') +
        mkGo('<button type="button" class="btn soft small" data-act="rosters:adddates">' + T('Add services') + '</button>' + mkLink('rosters/dates', T('Service dates')));
      return (short ? mkP(esc(shortWords(short) || T('Dates until {date} only', { date: H.fmt(short.until, true) }))) +
        mkGo('<button type="button" class="btn soft small" data-act="rosters:adddates">' + T('Add services') + '</button>') : '') +
        mkP(esc(TN('{n} service coming', '{n} services coming', soon.length))) +
        mkP(esc([H.fmt(s.date, true), s.time, s.name, s.venue && s.name.indexOf(s.venue) < 0 ? s.venue : ''].filter(Boolean).join(' · ')), 'muted small') + mkGo(mkLink('rosters/dates', T('Service dates')));
    },
    departments: function () {
      var tl = teams();
      if (!tl.length) return mkP(T('No departments yet.')) + starterList(starterSet()) + mkGo('<button type="button" class="btn soft small" data-act="rosters:setupdepts">' + T('Use the starter departments') + '</button>' +
        '<button type="button" class="btn small" data-act="rosters:newteam">' + T('Add the first department') + '</button>');
      return tl.map(function (t) {
        var ps = deptPositions(t);
        return '<div class="mk-dept" data-dept="' + esc(t.id) + '"><h3>' + esc(t.name) + '</h3>' + (ps.length ? '<ul class="mk-rows">' + ps.map(function (p) {
          var open = !Serving.needsCheck(p) && Serving.joinMode(p) === 'open';
          return '<li class="mk-row"><span class="grow"><button type="button" class="link mk-pos" data-act="rosters:posset" data-p="' + esc(p.id) + '">' + esc(p.name) + '</button></span><span class="tag grey">' + (open ? T('Anyone can join') : T('They ask first')) + '</span></li>';
        }).join('') + '</ul>' : '<button type="button" class="btn small" data-act="rosters:newpos" data-t="' + esc(t.id) + '">' + T('Add the first position') + '</button>') + '</div>';
      }).join('') + mkP(T('To change how people join, tap a position, then <b>How people join</b>. Until you change it, they ask first.'), 'hint') + mkGo(mkLink('rosters/teams', T('Departments and positions'), true));
    },
    people: function () {
      if (!hasPositions()) return mkP(T('Add departments and positions first.')) + mkGo(mkLink('rosters/teams', T('Departments and positions')));
      var skills = S.list('skills'), missed = {};
      var html = teams().map(function (t) {
        var ps = deptPositions(t); if (!ps.length) return '';
        return '<div class="mk-dept" data-dept="' + esc(t.id) + '"><h3>' + esc(t.name) + '</h3>' + ps.map(function (p) {
          var ks = skills.filter(function (k) { var pp = person(k.personId); return k.positionId === p.id && !!pp && pp.active !== false; }).sort(function (a, b) { return byName(person(a.personId), person(b.personId)); });
          return '<div class="mk-people" data-p="' + esc(p.id) + '"><div class="mk-row"><span class="grow"><b>' + esc(p.name) + '</b>' + (ks.length ? '' : '<small>' + T('No one yet.') + '</small>') + '</span>' +
            '<button type="button" class="btn small" data-act="rosters:addmember" data-p="' + esc(p.id) + '" aria-label="' + esc(T('Add to {position}', { position: p.name })) + '">' + H.icon(H.ICON.plus, 16) + T('Add') + '</button></div>' +
            (ks.length ? '<details class="pos-names" data-p="' + esc(p.id) + '"' + (openPos[p.id] ? ' open' : '') + '><summary>' + esc(TN('{n} volunteer', '{n} volunteers', ks.length)) + '</summary><ul class="mk-rows">' + ks.map(function (k) {
              var name = H.name(person(k.personId)), out = !signsIn(k.personId);
              if (out) missed[k.personId] = name;
              var chip = function (on, pressed, label) { return '<button type="button" class="pchip' + (pressed ? ' on' : '') + '" aria-pressed="' + pressed + '" data-act="rosters:mklearn" data-p="' + esc(p.id) + '" data-person="' + esc(k.personId) + '" data-on="' + on + '">' + label + '</button>'; };
              return '<li class="mk-row mk-person" data-person="' + esc(k.personId) + '"><span class="grow">' + esc(name) + (out ? '<small>' + T('Can’t sign in yet') + '</small>' : '') + '</span>' +
                '<span class="pchips" role="group" aria-label="' + esc(name + ' · ' + p.name) + '">' + chip('1', !!k.trainee, T('Still learning')) + chip('', !k.trainee, T('Signed off')) + '</span></li>';
            }).join('') + '</ul></details>' : '') + '</div>';
        }).join('') + '</div>';
      }).join('');
      var cant = Object.keys(missed).map(function (id) { return esc(missed[id]); }).sort();
      return html + mkP(T('Someone still learning never fills a place: they go as an extra, beside someone who is signed off.'), 'hint') +
        (cant.length ? '<div class="mk-cant">' + mkP(esc(TN('{n} can’t sign in to Church & Trellis yet – reach them by email, WhatsApp or SMS', '{n} can’t sign in to Church & Trellis yet – reach them by email, WhatsApp or SMS', cant.length))) +
          '<details class="pos-names"><summary>' + T('Who are they?') + '</summary><p class="small">' + cant.join(', ') + '</p></details></div>' : '') +
        mkGo(mkLink('rosters/teams', T('Departments and positions'), true));
    },
    who: function () {
      if (!teams().length) return mkP(T('Add departments and positions first.'));
      if (!draftsOn()) return mkP(T('While draft rosters are off, the church office makes every roster.')) + mkGo(mkLink('rosters/setup', T('Set up')));
      return teams().map(function (t) {
        return '<div class="mk-dept panel" data-dept="' + esc(t.id) + '"><h3>' + esc(t.name) + '</h3>' + teamWho(t) + '</div>';
      }).join('') + mkGo(mkLink('rosters/setup', T('Set up')));
    },
    away: function () {
      if (!H.isOn('messages')) return mkP(T('Messages are switched off (Settings → Apps), so nobody is told in the app.'));
      var due = askDue();
      if (!due || !askWho().use.length) return mkP(T('Add people who can sign in to a position first.'));
      var asks = mkAsks(due), office = officeDepts().length;
      return (asks.length ? '<ul class="mk-rows">' + asks.map(mkAskLine).join('') + '</ul>' : '') +
        '<div class="pchips mk-choices">' + (office ? '<button type="button" class="pchip" data-act="rosters:mkask">' + T('Every department the office rosters') + '</button>' : '') +
        '<button type="button" class="pchip" data-act="rosters:mkaskone">' + T('One department') + '</button><button type="button" class="pchip" data-act="rosters:mkskip">' + T('Skip for now') + '</button></div>' +
        (office ? '' : mkP(T('Every department is rostered by its leaders, who can ask their own people.'), 'hint'));
    },
    fill: function () {
      if (!upcoming().length) return mkP(T('Add your service dates first.')) + mkGo(mkLink('rosters/dates', T('Service dates')));
      if (!draftsOn()) {
        // A church that rostered before drafts carries on as it was; a new one waits for drafts, so no name shows before it is published
        return S.list('assignments').length ? mkP(T('Draft rosters aren’t on yet, so volunteers see names as soon as you add them.')) + mkGo(mkLink('rosters', T('Open the roster'), true))
          : mkP(T('Draft rosters aren’t on yet. An Administrator opening Rosters switches them on; then you can start a draft here.'));
      }
      var ym = openDrafts()[0];
      if (ym) {
        var month = blockName(openTogether(ym));
        return mkP(esc(R.periodState(periods(), ym) === 'ready' ? T('{month} is marked ready', { month: month }) : T('{month} is a draft. Volunteers don’t see it.', { month: month }))) +
          mkP(T('Add names to a month that is a draft. In other months volunteers see them at once.'), 'hint') + mkGo(mkLink('rosters/open/' + ym, T('Open the roster'), true));
      }
      var choices = startChoices();
      if (!choices.length) return mkP(T('The coming months are already published.')) + mkGo(mkLink('rosters', T('Open the roster')));
      return mkP(T('Start a draft first. In a month that is not a draft, volunteers see names as soon as you add them.')) + mkGo(choices.map(function (m, i) {
        return '<button type="button" class="btn small' + (i ? '' : ' soft') + '" data-act="rosters:mkstart" data-m="' + m[0] + '">' + esc(T('Start a draft for {month}', { month: blockName(m) })) + '</button>';
      }).join(''));
    },
    publish: function (d) {
      if (!draftsOn()) return S.list('assignments').length ? mkP(T('While draft rosters are off, volunteers see the roster as you make it.')) + mkGo(mkLink('rosters', T('Open the roster')))
        : mkP(T('Start a draft and fill it first.'));
      var ym = openDrafts()[0];
      if (ym && R.periodState(periods(), ym) === 'ready') return mkP(T('You see who will be told before anything is sent.')) +
        mkGo('<button type="button" class="btn soft small" data-act="rosters:greenlight" data-m="' + ym + '">' + T('Check and publish') + '</button>');
      if (ym) return mkP(T('When the names are in, mark it ready. Then check and publish.')) +
        mkGo('<button type="button" class="btn soft small" data-act="rosters:monthready" data-m="' + ym + '">' + esc(T('Mark {month} ready', { month: blockName(openTogether(ym)) })) + '</button>');
      if (GettingStarted.released(d)) return mkP(T('Published – volunteers can see it and answer.')) + mkGo(mkLink('rosters', T('Open the roster')));
      return mkP(T('Start a draft and fill it first.'));
    }
  };
  function renderMake() {
    var d = GettingStartedCard.data(), G = GettingStarted, rows = G.steps(d), next = G.next(rows), done = G.done(rows);
    var step = function (s) {
      var w = GettingStartedCard.words[s.id], isNext = !!next && next.id === s.id, open = mk.open[s.id] === undefined ? isNext : mk.open[s.id];
      var tags = (isNext ? '<span class="tag">' + T('Next step') + '</span>' : '') + (s.state === 'confirm' ? '<span class="tag warn">' + T('Confirm') + '</span>' : '') +
        (s.optional ? '<span class="tag grey">' + T('Optional') + '</span>' : '');
      return '<li class="panel mk-step gs-' + s.state + '" data-step="' + s.id + '"><details class="mk-d" data-mk="' + s.id + '"' + (open ? ' open' : '') + '><summary>' +
        '<span class="gs-mark" aria-hidden="true">' + (s.state === 'done' ? H.icon(H.ICON.check, 15) : '') + '</span><span class="gs-text"><b>' + esc(T(w[0])) + '</b>' +
        (s.state === 'done' ? '<span class="sr">' + T('Done') + '</span>' : '') + '<small>' + esc(T(w[1])) + '</small>' + (tags ? '<span class="gs-tags">' + tags + '</span>' : '') +
        '</span></summary><div class="mk-body">' + MK_BODY[s.id](d) + '</div></details></li>';
    };
    var who = [T('Administrator: everything.'), T('Roster coordinator: makes and publishes rosters.'),
      T('Pastor: the same as a roster coordinator while <b>Manage rosters, teams and services</b> is ticked for Pastors; never sees why someone can’t make it.'),
      T('Department leader: makes their own department’s roster as a draft and marks it ready; the church office publishes.'), T('Volunteer: joins, answers and gives days away.')];
    return head(T('Make a roster'), T('From an empty church to a published roster. Come back whenever you like: the ticks show where you are.')) + tabs('make') +
      '<div class="mk"><div class="gs-head"><span class="gs-count">' + T('{n} of 7 done', { n: done }) + '</span></div><div class="gs-bar" aria-hidden="true"><i style="width:' + Math.round(done / G.TOTAL * 100) + '%"></i></div>' +
      '<p class="mk-who"><b>' + T('Who does what') + '</b> · ' + who.join(' ') + '</p><ol class="mk-list">' + rows.map(step).join('') + '</ol></div>';
  }

  /** To the roster grid: drawn again when it is already the page, else gone to (after publishing from Make a roster). */
  function toRoster() { if (/^#\/rosters$/.test(location.hash)) H.render(); else H.go('rosters'); }

  /* ---------- matrix ---------- */
  /** Days away: the way to that page, with how many people are away on any of the dates shown. */
  function awayLink(svcs) {
    var held = svcs.filter(function (s) { return !R.isCancelled(s); }), who = {};
    awayList().forEach(function (a) { if (person(a.personId) && held.some(function (s) { return R.awayOn(a, s.date, Serving.slotOf(s)); })) who[a.personId] = true; });
    var n = Object.keys(who).length;
    return '<a class="ro-chip ro-away" href="#/rosters/away">' + H.icon(CAL_OFF, 16) + T('Days away') + (held.length ? '<span class="muted">· ' + TN('{n} person', '{n} people', n) + '</span>' : '') + '</a>';
  }
  function renderMatrix() {
    // No service dates, or no positions: an empty grid helps nobody, so the way to Make a roster instead
    if (!S.list('services').length || !hasPositions()) return head(T('Rosters'), T('Who is serving at each service. Families and friends who asked to serve together are kept together.')) + tabs('') +
      '<div class="empty mk-empty"><p>' + T('A roster needs service dates and positions first. Make a roster shows what to do, one step at a time.') + '</p><div class="btns"><a class="btn main" href="#/rosters/make">' + T('Make a roster') + '</a></div></div>';
    var svcs = inView(), ids = svcs.map(function (s) { return s.id; });
    var extra = state.preview ? state.preview.assignments : [];
    var all = S.list('assignments').filter(seeable).concat(extra), away = awayList();
    var ed = engineData(), st = S.settings();
    // who may be overcommitted, counting the suggestions too (so an auto-fill shows who it would overload); staff are never flagged
    var over = R.overcommitted(Object.assign({}, ed, { assignments: ed.assignments.concat(extra) }));
    // The title keeps only its actions: Fill the gaps (the main one), One week at a time, and behind ☰ Print and Ask who's away, each with a
    // line saying what it does. Moving between Sundays sits with the other view controls, under the tabs.
    var mi = function (act, icon, title, hint) { return '<button data-act="rosters:' + act + '">' + H.icon(icon, 18) + '<span class="mi"><b>' + title + '</b><small>' + hint + '</small></span></button>'; };
    var sum = summary({ svcs: svcs, ids: ids, ed: ed, over: over }), target = fillMonths(openMonth(svcs));   // what the main button fills: the roster the summary names
    var html = head(T('Rosters'), T('Who is serving at each service. Families and friends who asked to serve together are kept together.'),
      (state.preview ? '' : '<button class="btn main" data-act="rosters:autofill">' + H.icon(H.ICON.sparkle, 18) + esc(fillWord(target)) + '</button>' +
      (target.length ? '<button class="btn" data-act="rosters:weekfill">' + T('One week at a time') + '</button>' : '')) +
      H.menu(T('More'), [mi('print', PRINTER, T('Print'), T('Print or download the roster'))].concat(state.preview || sum.asks ? [] : [mi('awayask', CAL_OFF, T('Ask who’s away…'), T('Before you fill the roster'))]), 'keep')) + tabs('') +
      // Until the church's first roster is published, the steps are one tap away; after that they are under Set up
      (GettingStarted.show(GettingStartedCard.data()) ? '<p class="mk-link"><a href="#/rosters/make">' + T('Make a roster') + ' ›</a></p>' : '');
    var nav = '<div class="ro-nav" role="group" aria-label="' + esc(T('Go to a date')) + '">' +
      '<button type="button" class="ro-arrow" data-act="rosters:move" data-d="-' + Math.max(1, svcs.length) + '" aria-label="' + esc(T('Earlier services')) + '" title="' + esc(T('Earlier services')) + '">' + H.icon(H.ICON.back, 18) + '</button>' +
      '<label class="ro-date" title="' + esc(T('Go to a date')) + '"><input type="date" id="ro-date" value="' + esc(svcs.length ? svcs[0].date : H.today()) + '" aria-label="' + esc(T('Go to a date')) + '"></label>' +
      '<button type="button" class="ro-arrow next" data-act="rosters:move" data-d="' + Math.max(1, svcs.length) + '" aria-label="' + esc(T('Later services')) + '" title="' + esc(T('Later services')) + '">' + H.icon(H.ICON.back, 18) + '</button></div>';
    if (state.preview) {
      var sug = state.preview.assignments, flagged = {};
      sug.forEach(function (a) { if (over[a.personId]) flagged[a.personId] = true; });
      var nFlag = Object.keys(flagged).length, cfLines = ConflictsUI.suggestLines(state.preview), tmLines = TeamsUI.suggestLines(state.preview);
      var dropped = Object.keys(state.preview.dropped).length, about = state.preview.about, live = goesLive(state.preview);
      state.preview.warned = liveMonths(state.preview);   // the published months the person has been warned about: Keep these looks again
      var skip = about.scope === 'week' && !sug.length ? nextWeek(about.months, about.week) : '';   // nobody for this week: the way on to the next
      html += '<div class="note info ro-filled">' + (live ? '<p class="ro-live">' + T('This roster is already published. Volunteers will see the change at once.') + '</p>' : '') +
        headline(sug, missing(state.preview.gaps) + dropped, filledIn(state.preview)) + (sug.length && !live ? '<p class="ro-told">' + T('Nobody is told until you publish.') + '</p>' : '') +
        keepButtons(sug, 'keep', 'discard', skip ? '<button class="btn soft small" data-act="rosters:weekfill" data-w="' + skip + '">' + T('Go on to the next week') + '</button>' : '') +
        moreDetails('<p>' + TN('{n} suggestion', '{n} suggestions', sug.length) + ' ' + T('shown with a dashed border. Families and friends are kept together, people who are away are skipped, and scheduling is shared fairly.') +
        (state.preview.emergency ? ' ' + T('Emergency-only volunteers are included in these suggestions.') : '') +
        (nFlag ? ' <b class="over-note">' + TN('{n} person may be overcommitted – their name flashes', '{n} people may be overcommitted – their names flash', nFlag) + '</b>.' : '') + ' ' +
        T('Hover or tap a suggestion to see why.') + '</p>' +
        (cfLines.length ? '<ul class="tm-sum cf-sum">' + cfLines.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') +
        (tmLines.length ? '<ul class="tm-sum">' + tmLines.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '')) + '</div>';
    }
    html += weekOffer() + sum.html;
    if (state.hidden.length) html += '<div class="ro-hidden"><span class="muted small">' + T('Hidden for now:') + '</span>' + state.hidden.map(function (v) {
      return '<button type="button" class="btn small" data-act="rosters:showslot" data-v="' + esc(v) + '" title="' + esc(T('Show all {services} again', { services: allOf(hiddenName(v)) })) + '">' + H.icon(EYE_OFF, 16) + esc(allOf(hiddenName(v))) + '</button>';
    }).join('') + (state.hidden.length > 1 ? '<button type="button" class="btn small ghost" data-act="rosters:showslot" data-v="">' + T('Show all') + '</button>' : '') + '</div>';
    if (!svcs.length && state.hidden.length) return html + '<p class="empty">' + T('Every service is hidden. Tap one above to show it again.') + '</p><p>' + awayLink(svcs) + '</p>';
    html += '<div class="ro-bar">' + nav + awayLink(svcs);
    if (!narrow()) {
      var shown = svcs.length, fit = state.view === 'fit';
      var choice = function (v, label, on) { return '<button type="button" class="' + (on ? 'on' : '') + '" aria-pressed="' + on + '" data-act="rosters:view" data-v="' + v + '">' + H.icon(on ? 'M20 6 9 17l-5-5' : 'M4 5h16v14H4zM12 5v14', 16) + label + '</button>'; };
      html += H.menu(T('View'), ['<div class="ro-count" role="group" aria-label="' + esc(T('Services side by side')) + '"><span class="muted small">' + T('Side by side:') + '</span>' +
        '<span class="ro-step"><button type="button" data-act="rosters:step" data-d="-1" aria-label="' + esc(T('Fewer services')) + '"' + (shown <= 1 ? ' disabled' : '') + '>' + H.icon('M5 12h14', 16) + '</button>' +
        '<output id="ro-n" title="' + esc(TN('Show {n} service at a time', 'Show {n} services at a time', shown)) + '">' + TN('<b>{n}</b> service', '<b>{n}</b> services', shown) + '</output>' +
        '<button type="button" data-act="rosters:step" data-d="1" aria-label="' + esc(T('More services')) + '"' + (shown >= 16 && !months() ? ' disabled' : '') + '>' + H.icon(H.ICON.plus, 16) + '</button></span></div>',
        choice('fit', fit ? T('Fits your screen') : T('Fit my screen'), fit), choice('month', T('1 month'), state.view === 'month'), choice('quarter', T('1 quarter'), state.view === 'quarter')], 'keep ro-view');
    }
    html += '</div><div class="legend ro-legend"><span><i style="background:var(--ok-soft)"></i>' + T('Accepted') + '</span><span><i style="background:var(--warn-soft)"></i>' + T('Waiting for a reply') + '</span><span><i style="background:#E6EEF7;border:1px dashed #7FA3CF"></i>' + T('Suggestion') + '</span><span><i style="border:1px dashed #D9A39A;background:#fff"></i>' + T('Gap') + '</span><span><i style="background:#F2EEEA"></i>' + T('Said no') + '</span><span><span class="over-key">' + T('May be overcommitted') + '</span></span></div>';
    if (!narrow()) html += '<label class="ro-slide"><span class="sr">' + T('Slide across to see more services') + '</span><input type="range" id="ro-slide" min="0" max="100" value="0" data-plain aria-label="' + esc(T('Slide across to see more services')) + '"></label>';
    var posW = narrow() ? 110 : 180, colW = narrow() ? 140 : 180;   // the Position column and each service (a phone shows 2–3 and swipes sideways for the rest)
    var anyCx = svcs.some(function (s) { return R.isCancelled(s); });
    var newDay = {};   // the first column of each later date: a gap and a line run down it (css .day-start)
    svcs.forEach(function (s, i) { if (i && s.date !== svcs[i - 1].date) newDay[s.id] = true; });
    var gapCls = function (s) { return newDay[s.id] ? ' class="day-start"' : ''; };
    html += '<div class="matrix-wrap" id="ro-wrap"><table class="matrix"' + ' style="min-width:' + (posW + colW * svcs.filter(function (s) { return !R.isCancelled(s); }).length + 76 * svcs.filter(function (s) { return R.isCancelled(s); }).length) + 'px"' + '><thead><tr><th scope="col">' + T('Position') + (manager() ? '<span class="pos-note small muted">' + T('To add or change departments or positions, go to {link}.', { link: '<a href="#/rosters/teams">' + T('Departments and positions') + '</a>' }) + '</span>' : '') + '</th>' + svcs.map(function (s) {
      var eye = '<button type="button" class="icon-btn ghost svc-eye" data-act="rosters:hideslot" data-v="' + esc(Serving.slotOf(s)) + '" aria-label="' + esc(T('Hide all {services} for now', { services: allOf(s.name) })) + '" title="' + esc(T('Hide all {services} for now', { services: allOf(s.name) })) + '">' + H.icon(H.ICON.eye, 16) + '</button>';
      // Cancel is its own dark red button beside the eye (a calendar with a cross, so it can't be read as cancelling communion)
      if (manager() && !R.isCancelled(s)) eye += '<button type="button" class="icon-btn ghost svc-eye svc-cancel" data-act="rosters:cancelsvc" data-s="' + esc(s.id) + '" aria-label="' + esc(T('Cancel this service…')) + '" title="' + esc(T('Cancel this service…')) + '">' + H.icon(H.ICON.calx, 16) + '</button>';
      if (manager() && !R.isCancelled(s)) eye = '<span class="svc-acts">' + eye + '</span>';   // a row of their own, so the date keeps the column’s width
      var more = manager() && R.isCancelled(s) ? H.menu('⋯', ['<button data-act="rosters:cancelsvc" data-s="' + esc(s.id) + '">' + H.icon(H.ICON.undo, 17) + T('Put this service back…') + '</button>'], 'row-menu', T('More for the {service} on {date}', { service: s.name, date: H.fmt(s.date) })) : '';
      if (R.isCancelled(s)) return '<th scope="col" class="svc-col cx' + (newDay[s.id] ? ' day-start' : '') + '" data-s="' + esc(s.id) + '" style="' + svcStyle(s) + '" title="' + esc(s.time + ' · ' + s.name) + '">' + eye + esc(H.fmt(s.date)) + '<br><span class="muted small">' + esc(s.time) + '</span><span class="tag grey">' + T('Cancelled') + '</span>' + more + '</th>';
      return '<th scope="col" class="svc-col' + (newDay[s.id] ? ' day-start' : '') + '" data-s="' + esc(s.id) + '" style="' + svcStyle(s) + '">' + eye + esc(H.fmt(s.date)) + '<br><span class="muted small">' + esc(s.time + ' · ' + s.name) + '</span>' + communionChip(s, st) + more + '</th>';
    }).join('') + '</tr></thead><tbody>';
    var lastTeam = '', teamNo = -1;   // each team gets its own background band (tb-0 … tb-5, cycling), so one team's rows don't run into the next
    // A department or position that isn't at any of these services (e.g. Creche at 8:00, communion roles without communion)
    // is left out, so the roster shows only what is needed. Someone already rostered there keeps the row.
    var plist = orderedPositions().filter(function (p) {
      return svcs.some(function (s) { return runsAt(p, s); }) || all.some(function (a) { return a.positionId === p.id && ids.indexOf(a.serviceId) >= 0; });
    }), rowsN = 0, firstRow = true;
    var tmRow = {};   // a department with teams has one more row, Teams: its teams as chips under each date (js/teams-ui.js)
    plist.forEach(function (p, i) {
      var first = !i || p.teamId !== plist[i - 1].teamId;
      if (first && TeamsUI.hasChips(p.teamId, svcs)) tmRow[p.teamId] = true;
      rowsN += 1 + (first ? 1 + (tmRow[p.teamId] ? 1 : 0) : 0);
    });
    // A cancelled service is one narrow hatched column all the way down, with its note written up the side
    var cxCell = function (s) {
      if (!firstRow) return '';
      return '<td class="cx' + (newDay[s.id] ? ' day-start' : '') + '" rowspan="' + rowsN + '"><div class="vt">' + esc(R.offText({ cancelled: true, reason: s.cancelReason }).note) + '</div></td>';
    };
    plist.forEach(function (p) {
      if (p.teamId !== lastTeam) {
        lastTeam = p.teamId;
        teamNo++;
        html += '<tr class="team-row tb-' + (teamNo % 6) + '" data-team="' + esc(p.teamId || '') + '">' + (anyCx ? '<th scope="rowgroup">' + esc((team(p.teamId) || {}).name) + '</th>' + svcs.map(function (s) { return R.isCancelled(s) ? cxCell(s) : '<td class="tm' + (newDay[s.id] ? ' day-start' : '') + '"></td>'; }).join('')
          // a cell under each date, so the lines between dates run through this row too; the name lies over the empty cells beside it
          : '<th scope="rowgroup" class="team-head"><span class="team-name">' + esc((team(p.teamId) || {}).name) + '</span>&nbsp;</th>' + svcs.map(function (s) { return '<td class="tm' + (newDay[s.id] ? ' day-start' : '') + '"></td>'; }).join('')) + '</tr>';
        firstRow = false;
        if (tmRow[p.teamId]) html += '<tr class="tm-row tb-' + (teamNo % 6) + '"><th scope="row">' + T('Teams') + '</th>' + svcs.map(function (s) { return R.isCancelled(s) ? '' : '<td' + gapCls(s) + '>' + TeamsUI.dateChips(p.teamId, s, ed) + '</td>'; }).join('') + '</tr>';
      }
      html += '<tr class="tb-' + (teamNo % 6) + '"><th scope="row">' + esc(p.name) + (p.tooltip ? ' ' + H.tip(p.tooltip) : '') + '<small>' + neededLabel(p, svcs) + '</small></th>' + svcs.map(function (s) {
        if (R.isCancelled(s)) return cxCell(s);
        var here = all.filter(function (a) { return a.serviceId === s.id && a.positionId === p.id; });
        var live = here.filter(function (a) { return a.status !== 'declined' && !a.trainee; }).length;   // a trainee never fills a place
        var cells = here.map(function (a) {
          var who = person(a.personId), isAway = R.awayReason({ away: away, slotName: slotName }, a.personId, s.date, Serving.slotOf(s));
          var cls = (a.source === 'auto' || a.source === 'emergency') && extra.indexOf(a) >= 0 ? 'auto' : held(a) ? 'draft' : isAway && a.status !== 'declined' ? 'away' : a.status;   // a draft: a plain grey name, never "said yes" or "said no"
          var tg = R.groupsOf(ed, a.personId, 'together').length ? H.icon(H.ICON.link, 14) : '';
          var flag = over[a.personId] || [];   // may be overcommitted: the name is marked, and flashes while suggestions are shown
          var dm = cls === 'auto' ? suggestMark(ed, a, p.teamId) : null;   // a suggestion for someone already on another team's draft that day: the same amber mark as in a leader's list
          return '<button class="chip ' + cls + (flag.length ? ' over' + (state.preview ? ' flash' : '') : '') + (dm ? ' drafted' : '') + '" data-act="rosters:slot" data-id="' + esc(a.id) + '" title="' + esc((a.reason || (isAway ? isAway : T({ accepted: 'Accepted', pending: 'Waiting for a reply', declined: 'Said no' }[a.status] || a.status)) + (swapOf(a.id) && !swapOf(a.id).swap && a.status === 'declined' ? ' · ' + swapLine(swapOf(a.id)) : '')) + (flag.length ? ' · ⚠ ' + flag.join(' · ') : '') + (dm ? ' · ⚠ ' + dm.note : '')) + '">' + '<span class="nm">' + esc(H.name(who)) + '</span><span class="tg">' + tg + '</span>' + (dm ? '<small class="dnote">⚠ ' + esc(dm.note) + '</small>' : '') + '</button>';
        }).join('');
        if (!runsAt(p, s) && !here.length) return '<td class="na' + (newDay[s.id] ? ' day-start' : '') + '"><span class="muted small">' + esc(noCommunionFor(p, s) && R.runsAt(p, s, ed.specialSlots) ? T('No communion') : T('Not at {time}', { time: slotName(Serving.slotOf(s)) })) + '</span></td>';
        for (var i = live; i < R.neededFor(p, s) && runsAt(p, s); i++) cells += '<button class="chip gap" data-act="rosters:assign" data-s="' + s.id + '" data-p="' + p.id + '">+ ' + T('Add someone') + '</button>';
        return '<td' + gapCls(s) + '><div class="slot">' + cells + '</div></td>';
      }).join('') + '</tr>';
    });
    html += '</tbody></table></div>';
    setTimeout(fitSlider, 0);
    if (state.preview && state.preview.gaps.length) {
      html += '<section class="panel ro-gaps" style="margin-top:16px"><h2>' + T('Why some slots are still empty') + '</h2>' + state.preview.gaps.map(function (g) {
        var s = S.get('services', g.serviceId), at = ' data-s="' + esc(g.serviceId) + '" data-p="' + esc(g.positionId) + '"';
        return '<div class="ro-gap"><details><summary><b>' + esc((pos(g.positionId) || {}).name) + '</b>, ' + esc(H.fmt(s.date)) + ': ' + T('{n} more needed', { n: g.missing }) + '</summary><ul class="small muted">' + g.why.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul></details>' +
          '<div class="btns">' + (manager() ? '<button class="btn small" data-act="rosters:addmember"' + at + '>' + T('Add a person to this position') + '</button>' : '') +
          '<button class="btn small" data-act="rosters:assign"' + at + '>' + T('Ask someone directly') + '</button></div></div>';
      }).join('') + (state.preview.emergency ? '' : '<div class="btns ro-gap-foot"><button class="btn" data-act="rosters:emergencyfill">' + H.icon(H.ICON.sparkle, 16) + T('Also ask emergency-only volunteers') + '</button></div>') + '</section>';
    }
    return html;
  }

  /* ---------- printing or downloading the roster: positions down the side, every Sunday across the top (RosterCore.printSheets) ---------- */
  /** Everyone who opens Rosters: the whole roster for those who plan it, and the names Church Partners may see for volunteers. */
  function canPrint() { return true; }
  var PRINTER = 'M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v7H6z';
  function printData() { return Object.assign(engineData(), { teams: S.list('teams'), services: S.list('services'), assignments: S.list('assignments') }); }   // every service, cancelled ones too: they stay as a narrow column
  function sheetName(key) { return key === 'special' ? T('Special services') : slotName(key); }
  /** How long a stretch to print: the choices, in weeks. */
  var RANGE_NAME = { 4: '1 month', 6: '6 weeks', 8: '2 months', 13: 'A quarter', 26: '6 months', 52: 'A year' };
  /** The next Sunday (today when it is one): where a printed roster starts unless the date is changed. */
  function nextSunday() { var t = H.today(), d = new Date(+t.slice(0, 4), +t.slice(5, 7) - 1, +t.slice(8, 10), 12); return R.addDays(t, (7 - d.getDay()) % 7); }
  function printOpts() { var pr = state.print; return { from: pr.start, to: R.rangeEnd(pr.start, pr.weeks), sheets: pr.sheets, gaps: pr.gaps, drafts: pr.drafts === true && heldDrafts() > 0, name: H.name }; }
  /** The months the chosen dates touch. */
  function printMonths() { var o = printOpts(), l = [], ym = R.monthOf(o.from), end = R.monthOf(o.to); while (ym <= end && l.length < 60) { l.push(ym); ym = R.ymAdd(ym, 1); } return l; }
  /** Draft turns I hold between the chosen dates (volunteers hold none). */
  function heldDrafts() { var pr = state.print; return R.draftsBetween(printData(), pr.start, R.rangeEnd(pr.start, pr.weeks)); }
  function printDialog() {
    if (!state.print) state.print = { start: nextSunday(), weeks: 6, sheets: null, gaps: false, orientation: 'landscape' };   // the next 6 weeks, every service, A4 landscape
    var pr = state.print; pr.drafts = false;   // drafts are left out every time, until they are asked for
    H.modal(H.dialogHead(T('Print or download the roster'), T('On A4, as a PDF to download or on paper. The dates run across the top and the positions down the side.')) +
      '<div class="dlg-body"><div id="ro-pr"></div>' +
      '<label class="field" style="margin-top:6px">' + T('Starting on') + '<input type="date" id="ro-pstart" value="' + esc(pr.start) + '"></label>' +
      '<label class="check"><input type="checkbox" id="ro-pgaps"' + (pr.gaps ? ' checked' : '') + '><span>' + T('Also print positions that are still empty, to fill in by hand') +
      '<small class="muted" style="display:block;font-weight:400">' + T('Otherwise only positions with names on them are printed.') + '</small></span></label></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn" id="ro-pdl" data-act="rosters:printpdf">' + H.icon(H.ICON.download, 18) + T('Download PDF') + '</button>' +
      '<button class="btn main" id="ro-pgo" data-act="rosters:printgo">' + H.icon(PRINTER, 18) + T('Print') + '</button></div>', T('Print or download the roster'));
    printParts();
  }
  /** The parts of the window that change with the choices: how long, the page shape, which services, and how many pages. */
  function printParts() {
    var box = document.getElementById('ro-pr'), pr = state.print; if (!box || !pr) return;
    // A volunteer's phone holds the roster from this month on; the pages of earlier months are fetched when they are chosen (one read each)
    var months = printMonths(), here = S.rosterHas(months), ask = months.join();
    if (!here && pr.asking !== ask) {
      pr.asking = ask; pr.failed = '';
      S.rosterMonths(months).then(function (ok) { if (pr.asking !== ask) return; pr.asking = ''; pr.failed = ok ? '' : ask; if (state.print === pr) printParts(); });
    } else if (here) pr.failed = '';
    var o = printOpts(), choices = R.printChoices(printData(), o.from, o.to);
    var on = function (k) { return !pr.sheets || pr.sheets.indexOf(k) >= 0; };
    var n = here ? sheetPages().length : 0, dr = heldDrafts();
    var chip = function (sel, act, attrs, label, extra) {
      return '<button type="button" class="pchip' + (sel ? ' on' : '') + '" aria-pressed="' + sel + '" data-act="' + act + '" ' + attrs + '>' + (sel ? H.icon(H.ICON.check, 15) : '') + label + (extra ? ' <span class="muted small">' + extra + '</span>' : '') + '</button>';
    };
    var shape = function (v, label) { return chip(pr.orientation === v, 'rosters:printshape', 'data-v="' + v + '"', esc(label)); };
    box.innerHTML = '<p style="margin:0 0 6px"><b>' + T('How long') + '</b></p><div class="pchips">' + R.RANGES.map(function (w) {
      return chip(pr.weeks === w, 'rosters:printweeks', 'data-w="' + w + '"', esc(T(RANGE_NAME[w])), w === 6 ? '' : esc(TN('{n} week', '{n} weeks', w)));   // “6 weeks” already says it
    }).join('') + '</div>' +
      '<p style="margin:14px 0 6px"><b>' + T('Page shape') + '</b></p><div class="pchips">' + shape('portrait', T('Portrait')) + shape('landscape', T('Landscape')) + '</div>' +
      '<p style="margin:14px 0 6px"><b>' + T('Which services') + '</b></p>' +
      (choices.length ? '<div class="pchips">' + choices.map(function (c) {
        return chip(on(c.key), 'rosters:printsheet', 'data-k="' + esc(c.key) + '"', esc(sheetName(c.key)) + (c.name && c.key !== 'special' ? ' <span class="muted small">' + esc(c.name) + '</span>' : ''), '(' + c.services + ')');
      }).join('') + '</div>' : '<p class="muted">' + T('There are no services between these dates.') + '</p>') +
      (dr ? '<p style="margin:14px 0 6px"><b>' + T('Drafts') + '</b></p><div class="pchips" id="ro-pdr">' + chip(pr.drafts, 'rosters:printdrafts', '', esc(T('Include drafts')), '(' + dr + ')') + '</div>' +
        '<p class="hint" style="margin:6px 0 0">' + (pr.drafts ? T('Every page says DRAFT, and each name not yet published is marked. Please don’t pin it up.') : T('Names not yet published are left out.')) + '</p>' : '') +
      '<p class="hint" id="ro-pn" style="margin-top:10px">' + (!here ? esc(S.offline() ? T('This month isn’t on your phone. Connect to the internet and try again.') : pr.failed === ask ? T('That didn’t work – please try again') : T('Fetching {month} …', { month: monthName(months.filter(function (m) { return !S.rosterHas([m]); })[0]) })) : n ? esc(TN('{n} page', '{n} pages', n)) : esc(choices.length ? T('Nobody is on the roster for these services yet.') : '')) + '</p>';
    ['ro-pgo', 'ro-pdl'].forEach(function (id) { var b = document.getElementById(id); if (b) b.disabled = !n; });
  }
  if (typeof document !== 'undefined') document.addEventListener('change', function (e) {
    var id = e.target && e.target.id, pr = state.print; if (!pr) return;
    if (id === 'ro-pstart' && e.target.value) { pr.start = e.target.value; printParts(); }
    else if (id === 'ro-pgaps') { pr.gaps = e.target.checked; printParts(); }
  });
  /**
   * The pages, ready to draw (on paper or as a PDF): one model per page. Every Sunday of a service is a column; a Sunday with no
   * service stays a column, marked "No service" with a note. Colours are each service's own (Rosters → Services).
   */
  function sheetPages() {
    var pr = state.print, st = S.settings() || {}, land = pr.orientation !== 'portrait', o = printOpts(), out = [];
    var period = H.fmt(o.from, true) + ' – ' + H.fmt(o.to, true);
    R.printSheets(printData(), o).forEach(function (sh) {
      var firstHeld = sh.columns.filter(function (c) { return c.service; })[0], th = Serving.themeOfService(firstHeld.service, st), parts = R.pages(sh.columns.length, R.perPage(pr.orientation));
      parts.forEach(function (pg, pi) {
        var cols = sh.columns.slice(pg[0], pg[1]);
        var m = { landscape: land, draft: sh.draft ? T('DRAFT') : '', key: sh.key, ink: th.ink, line: th.line, soft: th.soft, church: st.churchName || '',
          heading: T('Roster') + ' · ' + sheetName(sh.key) + (sh.key !== 'special' && firstHeld.service.name ? ' – ' + firstHeld.service.name : ''),
          sub: period + (parts.length > 1 ? ' · ' + T('page {n} of {total}', { n: pi + 1, total: parts.length }) : ''),
          footR: T('Printed {date}', { date: H.fmt(H.today(), true) }) + ' · Church & Trellis', cols: [], rows: [] };
        cols.forEach(function (c) {
          if (!c.held) { var ot = R.offText(c); m.cols.push({ l1: H.fmt(c.date), l2: T('No service'), off: true, note: ot.note, short: ot.short }); return; }
          var cth = Serving.themeOfService(c.service, st), l2 = Serving.hasCommunion(c.service, st) ? T('Communion') : (sh.key === 'special' ? c.service.name : c.service.time !== firstHeld.service.time ? c.service.time : '');
          m.cols.push({ l1: H.fmt(c.date), l2: l2, ink: cth.ink, line: cth.line, soft: cth.soft });
        });
        sh.teams.forEach(function (tm) {
          var rows = tm.rows.filter(function (r) { return pr.gaps || r.cells.slice(pg[0], pg[1]).some(function (c) { return c.names.length; }); });
          if (!rows.length) return;
          m.rows.push({ team: tm.name });
          if (tm.lineups && tm.lineups.length) m.rows.push({ label: T('Team'), tm: true, cells: tm.lineups.slice(pg[0], pg[1]).map(function (names, j) { return { names: names, na: false, off: !cols[j].held }; }) });   // words, not colour: a black-and-white printer keeps it
          rows.forEach(function (r) { m.rows.push({ label: r.position.name, cells: r.cells.slice(pg[0], pg[1]) }); });
        });
        if (m.rows.length) out.push(m);
      });
    });
    return out;
  }
  /** A page as a table to print. A column with no service is one narrow grey block down the page, with its note written up the side. */
  function pageHtml(m) {
    var off = m.cols.map(function (c) { return c.off; }), n = m.rows.length,
      teamsN = m.rows.filter(function (r) { return r.team; }).length, lowMm = (n - teamsN) * 6.3 + teamsN * 5.3,   // about how tall the rows are together (millimetres): the note must fit along that
 at = '--svc-ink:' + m.ink + ';--svc-line:' + m.line + ';--svc-soft:' + m.soft;
    var head = m.cols.map(function (c) {
      return '<th scope="col"' + (c.off ? ' class="off"' : ' style="background:' + c.soft + ';color:' + c.ink + ';border-bottom:2pt solid ' + c.line + '"') + '>' + esc(c.l1) + (c.l2 ? '<small>' + esc(c.l2) + '</small>' : '') + '</th>';
    }).join('');
    var body = m.rows.map(function (r, i) {
      var block = function (j) { return off[j] ? (i === 0 ? '<td class="off" rowspan="' + n + '"><div class="vt" style="height:' + Math.round(lowMm) + 'mm">' + esc(R.fitNote({ note: m.cols[j].note, short: m.cols[j].short || m.cols[j].note }, lowMm, 2, 7)) + '</div></td>' : '') : null; };
      if (r.team) return '<tr class="ro-team"><th scope="rowgroup">' + esc(r.team) + '</th>' + m.cols.map(function (c, j) { var b = block(j); return b !== null ? b : '<td></td>'; }).join('') + '</tr>';
      return '<tr' + (r.tm ? ' class="ro-teamline"' : '') + '><th scope="row">' + esc(r.label) + '</th>' + r.cells.map(function (c, j) {
        var b = block(j); if (b !== null) return b;
        return c.na ? '<td class="na"></td>' : '<td>' + c.names.map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') + '</td>';
      }).join('') + '</tr>';
    }).join('');
    return '<section class="ro-sheet ' + (m.landscape ? 'landscape' : 'portrait') + '" style="' + at + '"><div class="ro-ph"><div><h1>' + (m.draft ? '<span class="ro-draft">' + esc(m.draft) + '</span> ' : '') + esc(m.heading) + '</h1><p>' + esc(m.sub) + '</p></div><div class="ro-church">' + esc(m.church) + '</div></div>' +
      '<table><colgroup><col class="ro-pc">' + m.cols.map(function (c) { return c.off ? '<col class="ro-off">' : '<col>'; }).join('') + '</colgroup><thead><tr><th scope="col"></th>' + head + '</tr></thead><tbody>' + body + '</tbody></table>' +
      '<div class="ro-pf"><span></span><span>' + esc(m.footR) + '</span></div></section>';
  }
  /** Put the pages into #print-only and print them (the browser's print window can also save a PDF). */
  function printRoster() {
    var pr = state.print; if (!pr) return;
    var pages = sheetPages(); if (!pages.length) return;
    var box = document.getElementById('print-only') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'print-only' }));
    H.closeModal();
    box.className = 'roster'; box.innerHTML = pages.map(pageHtml).join(''); document.documentElement.classList.add('printing');
    var done = function () { document.documentElement.classList.remove('printing'); box.innerHTML = ''; window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    try { S.audit('Printed the roster ' + printOpts().from + ' to ' + printOpts().to + (printOpts().drafts ? ' (with drafts)' : ''), 'assignments'); } catch (e) {}
    setTimeout(function () { try { window.print(); } catch (e) { done(); H.toast(T('Printing works best from a computer.'), true); } }, 50);
  }
  /** The same pages as a PDF file to keep or send. */
  function downloadRoster() {
    var pr = state.print; if (!pr) return;
    var pages = sheetPages(); if (!pages.length) return;
    var o = printOpts();
    H.download((o.drafts ? 'DRAFT roster ' : 'Roster ') + o.from + ' to ' + o.to + '.pdf', RosterPDF.make(pages), 'application/pdf');
    try { S.audit('Downloaded the roster ' + o.from + ' to ' + o.to + (o.drafts ? ' (with drafts)' : ''), 'assignments'); } catch (e) {}
    H.closeModal();
  }

  function chainAsking(id) { var sw = swapOf(id); return !!sw && sw.mode === 'next' && sw.status === 'asked'; }
  /** The buttons of a scheduled person's window: the answers side by side, then, below a line, what changes who is on. */
  function slotFoot(a, p) {
    var at = ' data-id="' + esc(a.id) + '"', answers = '';
    if (a.status !== 'declined') answers += '<button class="btn" data-act="rosters:status"' + at + ' data-s="declined">' + T('Can’t make it') + '</button>';
    if (chainAsking(a.id)) answers += '<button class="btn main" data-act="rosters:chainstop"' + at + '>' + T('They can come after all') + '</button>';
    else if (a.status !== 'accepted') answers += '<button class="btn main" data-act="rosters:status"' + at + ' data-s="accepted">' + Polish.svg('check') + T('Accepted') + '</button>';
    return '<div class="dlg-foot slot-foot"><div class="slot-answers">' + answers + '</div><div class="slot-rows">' +
      '<button class="btn slot-row" data-act="rosters:change"' + at + '>' + Polish.svg('pen', 18) + '<span>' + T('Change person') + '</span></button>' +
      '<button class="btn slot-row slot-remove" data-act="rosters:remove"' + at + '>' + Polish.svg('trash', 18) + '<span>' + T('Remove person') + '<small>' + esc(T('{name} stays a volunteer', { name: p.preferredName || p.firstName })) + '</small></span></button></div></div>';
  }
  function slotDialog(a) {
    var p = person(a.personId), s = S.get('services', a.serviceId), po = pos(a.positionId);
    var isPreview = state.preview && state.preview.assignments.indexOf(a) >= 0;
    var groups = S.find('groups', function (g) { return (g.kind === 'together' || (g.kind === 'apart' && manager())) && g.memberIds.indexOf(a.personId) >= 0; });   // a team (kind lineup) is neither; Keep apart: the church office only
    H.modal(H.dialogHead(H.name(p), po.name + ' · ' + H.fmt(s.date, true) + ' ' + s.time) + '<div class="dlg-body">' +
      (a.reason ? '<p class="note info">' + esc(a.reason) + '</p>' : '') +
      groups.map(function (g) { return '<p class="hint">' + esc(T(g.kind === 'together' ? 'Serves together with {names}.' : 'Kept apart from {names}.', { names: g.memberIds.filter(function (m) { return m !== p.id; }).map(function (m) { return H.name(person(m)); }).join(', ') })) + '</p>'; }).join('') +
      (isPreview ? '' : chainView(swapOf(a.id))) +
      (isPreview ? '<p class="muted">' + T('This is a suggestion. Keep the suggestions to ask them.') + '</p>' : '<p>' + T('Status') + ': <b>' + esc(T({ accepted: 'Accepted', pending: 'Waiting for a reply', declined: 'Said no' }[a.status] || '')) + '</b></p>') + '</div>' +
      (isPreview ? '<div class="dlg-foot"><button class="btn" data-act="rosters:dropsug" data-id="' + esc(a.id) + '">' + T('Remove suggestion') + '</button></div>' : slotFoot(a, p)), T('Roster slot'));
  }

  /** Nobody to pick for a place: said by the position and the time. but: the one person who did volunteer is the one being changed. */
  function noVolunteers(po, when, but) {
    var w = { position: po.name, time: when };
    return but ? T('Nobody else has volunteered for {position} at {time}', w) : T('Nobody has volunteered for {position} at {time}', w);
  }
  /** Choose who serves. replacing: the turn being changed to someone else ("Change person"); its person isn't offered. */
  function assignDialog(serviceId, positionId, emergency, replacing) {
    var s = S.get('services', serviceId), po = pos(positionId), d = engineData(), old = replacing && S.get('assignments', replacing);
    var rAttr = old ? ' data-r="' + esc(old.id) + '"' : '';
    var cl = {}; R.candidates(d, s, positionId, { emergency: !!emergency }).forEach(function (c) { cl[c.personId] = c; });   // the same list a leader sees: who else holds them
    var when = Serving.timeLabel(s.time), slot = Serving.slotOf(s), hasEmergency = false;
    var cands = S.find('skills', function (k) { return k.positionId === positionId && !!cl[k.personId]; }).map(function (k) {   // cl: only those who volunteered for this service
      var p = person(k.personId), why = R.awayReason(d, k.personId, s.date, Serving.slotOf(s)), often = R.freqAt(k, Serving.slotOf(s), s.date);   // how often at this service (a break too)
      var only = why ? onlyAt(d, k.personId, s) : ''; if (only && /^Away:/.test(why)) why = atService(only, why);
      if (!why && often === 'break') why = T('Taking a break');
      if (!why && often === 'emergency' && !emergency) why = T('Only available in emergencies');
      var held = d.assignments.filter(function (a) { return a.serviceId === serviceId && a.personId === k.personId && a.status !== 'declined'; });
      // Another team's draft at this service is a warning, as in a leader's list (RosterCore.candidates); a real turn, or one in this team, still blocks
      // Roster conflicts (T8c): another position at this service is allowed by hand (it only shows amber); the same position is not; a conflict, or a
      // second service that day they haven't said yes to, needs an Okay (the engine's `ask`, never worked out here)
      var cc = cl[k.personId] || {}, ask = '';
      if (!why && held.length && !held.every(function (a) { return R.isDraft(a) && teamOfTurn(a) !== po.teamId; })) {
        if (held.some(function (a) { return a.positionId === positionId; })) why = T('Already serving that day');
      }
      if (!why && cc.ask) ask = cc.ask;
      if (!why && d.assignments.some(function (a) { return a.serviceId === serviceId && a.personId === k.personId && a.status === 'declined'; })) why = T('Said no for that day');
      var apart = R.groupsOf(d, k.personId, 'apart').filter(function (g) { return g.memberIds.some(function (m) { return m !== k.personId && d.assignments.some(function (a) { return a.serviceId === serviceId && a.personId === m && a.status !== 'declined'; }); }); })[0];
      if (!why && apart) why = T('Kept apart from someone already serving');
      var tg = R.groupsOf(d, k.personId, 'together')[0];
      var warn = why ? '' : draftWhere(((cl[k.personId] || {}).elsewhere || []).filter(function (e) { return e.draft; }), serviceId);
      var also = !why && !ask && cc.level === 'amber' && cc.why && (cc.elsewhere || []).some(function (e) { return !e.draft; }) ? cc.why : '';
      if (often === 'emergency' && !(old && k.personId === old.personId)) hasEmergency = true;
      return { p: p, why: why, ask: ask, also: also, why2: ask || cc.level === 'amber' && cc.why ? cc.why : '', tg: tg, emergency: often === 'emergency', warn: warn, inTeam: TeamsUI.inTeams((cl[k.personId] || {}).lineups) };
    }).filter(function (c) { return c.p && c.p.active !== false && !(old && c.p.id === old.personId); });
    var rank = function (c) { return c.why ? 1 : 0; };   // "Not available" last
    cands.sort(function (a, b) { return rank(a) - rank(b) || H.name(a.p).localeCompare(H.name(b.p)); });
    H.modal(H.dialogHead(old ? T('Change person') : T('Add someone'), po.name + ' · ' + H.fmt(s.date, true) + ', ' + s.time) + '<div class="dlg-body">' +
      (old ? '<p class="hint">' + T('Instead of {name}. They’ll be told, and the new person is asked.', { name: esc(H.name(person(old.personId))) }) + '</p>' : '') +
      (emergency ? '<p class="hint">' + T('Emergency-only volunteers are included. Use this only to cover an emergency.') + '</p>' : '') +
      (cands.length ? '<div class="list add-list">' + cands.map(function (c) {
        var line = c.why || c.why2 && c.ask ? c.why || c.why2 : [c.also, c.inTeam, c.warn, c.emergency ? T('Backup only') : c.tg ? T(c.tg.strength === 'must' ? 'Serves together with {names} (always) – they’ll be asked too' : 'Serves together with {names} (when possible)', { names: c.tg.memberIds.filter(function (m) { return m !== c.p.id; }).map(function (m) { return H.name(person(m)); }).join(', ') }) : ''].filter(Boolean).join(' · ');
        return '<button class="item" data-act="' + (c.ask ? 'rosters:cfokay' : 'rosters:pick') + '" data-s="' + serviceId + '" data-p="' + positionId + '" data-person="' + c.p.id + '"' + (c.ask ? ' data-n="' + esc(H.name(c.p)) + '"' : '') + rAttr + (emergency && c.emergency ? ' data-emergency="1"' : '') + (c.why ? ' disabled style="opacity:.55;cursor:not-allowed"' : '') + '>' + H.avatar(c.p, 32) +
          '<span class="grow"><b>' + esc(H.name(c.p)) + '</b>' + (line ? '<small>' + esc(line) + '</small>' : '') + '</span>' +
          (c.why ? '<span class="tag grey">' + T('Not available') + '</span>' : c.ask ? '<span class="tag bad">' + T('Needs an Okay') + '</span>' : c.also ? '<span class="tag warn">' + T('Check first') + '</span>' : c.warn ? '<span class="tag warn">' + T('Draft') + '</span>' : '<span class="tag ok">' + T('Available') + '</span>') + '</button>';
      }).join('') + '</div>' : '<p class="empty">' + esc(noVolunteers(po, when, !!old && R.servesAt(S.find('skills', function (k) { return k.positionId === positionId && k.personId === old.personId; })[0], slot))) + '</p>') + '</div>' +
      '<div class="dlg-foot"><a class="btn" href="#/rosters/teams" data-act="hub:close">' + H.icon('M5 12h14M13 6l6 6-6 6', 16) + T('Departments and positions') + '</a>' +
      (emergency ? '<button class="btn" data-act="rosters:regularassign" data-s="' + serviceId + '" data-p="' + positionId + '"' + rAttr + '>' + T('Show regular volunteers') + '</button>' :
        hasEmergency ? '<button class="btn" data-act="rosters:emergencyassign" data-s="' + serviceId + '" data-p="' + positionId + '"' + rAttr + '>' + T('Show emergency helpers') + '</button>' : '') +
      '<button class="btn" data-act="hub:close">' + T('Close') + '</button></div>', old ? T('Change person') : T('Add someone'));
  }

  /* ---------- services: look, mood, departments and positions (Rosters → Services) ---------- */
  function canLook() { return H.can('settings.manage'); }   // the look and mood are church settings (Administrators, Pastors with that tick)
  function slotById(id) { return Serving.savedSlots(S.settings()).filter(function (x) { return x.id === id; })[0]; }
  /** The colours of a service's theme, for style="…" on a card or page. */
  function themeStyle(th) { return '--svc-ink:' + th.ink + ';--svc-line:' + th.line + ';--svc-soft:' + th.soft; }
  /** The colours of the service a date belongs to (8am sunrise, 10am morning…), for its column, card or row. */
  function svcStyle(s) { return themeStyle(Serving.themeOfService(s, S.settings())); }
  function slotWhen(x) {
    if (!x.special) return x.time + (x.venue ? ' · ' + x.venue : '');
    if (x.id === 'memorial') return T('Held now and then (memorials and funerals)');
    var d = x.feast ? Serving.specialDate(x.feast, H.today()) : '';
    return d ? T('Next: {date}', { date: H.fmt(d, true) }) : T('Special service');
  }
  function moodChips(x, n) {
    var m = Serving.moodsOf(x), more = n && m.length > n ? m.length - n : 0;
    return m.length ? '<span class="moods">' + m.slice(0, n || m.length).map(function (w) { return '<span class="mood">' + esc(T(w)) + '</span>'; }).join('') + (more ? '<span class="mood">+' + more + '</span>' : '') + '</span>' : '';
  }
  /** A service as a card (Rosters → Services and Me → Serving): its picture, name, time and mood. */
  function serviceCard(x, attrs, on, foot) {
    var th = Serving.themeOf(x);
    return '<' + (attrs.indexOf('href=') >= 0 ? 'a' : 'button') + ' class="svc-card' + (on ? ' on' : '') + '" style="' + themeStyle(th) + '" ' + attrs + (attrs.indexOf('href=') < 0 ? ' aria-pressed="' + !!on + '"' : '') + '>' +
      '<span class="svc-top"><span class="svc-ico">' + H.icon(th.icon, 22) + '</span><span class="grow"><b>' + esc(x.label) + '</b><small>' + esc(slotWhen(x)) + '</small></span></span>' +
      moodChips(x, 3) + (foot ? '<small class="svc-foot">' + foot + '</small>' : '') + '</' + (attrs.indexOf('href=') >= 0 ? 'a' : 'button') + '>';
  }
  function renderServices() {
    var all = Serving.allSlots(S.settings()), gone = Serving.savedSlots(S.settings()).filter(function (x) { return x.removed; });
    var html = head(T('Services'), T('How each service looks and feels, and which departments and positions it needs. Volunteers choose from this when they offer to help.')) + tabs('setup');
    function cards(list) {
      return '<div class="svc-grid">' + list.map(function (x) {
        var n = Serving.structure(x, S.list('teams'), S.list('positions')).reduce(function (a, d) { return a + d.positions.length; }, 0);
        return serviceCard(x, 'href="#/rosters/services/' + encodeURIComponent(x.id) + '"', false, esc(n ? TN('{n} position', '{n} positions', n) : T('Choose its positions')) + ' ›');
      }).join('') + '</div>';
    }
    html += '<section class="block"><h2>' + T('Sunday services') + '</h2>' + cards(all.filter(function (x) { return !x.special; })) +
      '<p class="hint" style="margin-top:10px">' + T('Add another time, or another campus or venue, under Settings → Church Services.') + '</p></section>';
    html += '<section class="block"><h2>' + T('Special services') + '</h2><p class="hint" style="margin-top:0">' + T('Each special service only has the departments and positions you switch on for it.') + '</p>' +
      cards(all.filter(function (x) { return x.special; }));
    if (canLook()) {
      var have = all.map(function (x) { return (x.feast || x.label).toLowerCase(); });
      html += '<div class="row" style="margin-top:12px;gap:8px;align-items:flex-end;max-width:520px"><label class="field grow" style="margin:0">' + T('Add a special service') +
        '<input id="sv-special" list="sv-special-list" maxlength="40" autocomplete="off" placeholder="' + esc(T('e.g. Palm Sunday')) + '"><datalist id="sv-special-list">' +
        Serving.specials(+H.today().slice(0, 4)).filter(function (x) { return have.indexOf(x.name.toLowerCase()) < 0; }).map(function (x) { return '<option value="' + esc(x.name) + '">'; }).join('') + '</datalist></label>' +
        '<button class="btn" data-act="rosters:svcadd">' + H.icon(H.ICON.plus, 16) + T('Add') + '</button></div>';
      if (gone.length) html += '<div class="btns" style="margin-top:10px">' + gone.map(function (x) { return '<button type="button" class="btn quiet small" data-act="rosters:svcback" data-s="' + esc(x.id) + '">' + esc(T('Bring back {name}', { name: x.label })) + '</button>'; }).join('') + '</div>';
    }
    return html + '</section>';
  }
  function renderService(id) {
    var x = slotById(id); if (!x || x.removed) return renderServices();
    var th = Serving.themeOf(x), moods = Serving.moodsOf(x), look = canLook();
    var html = '<div class="svc-page" style="' + themeStyle(th) + '">' + H.back('#/rosters/services', T('Services')) +
      '<div class="svc-hero"><span class="svc-ico big">' + H.icon(th.icon, 30) + '</span><div><h1>' + esc(x.label) + '</h1><p class="lead" style="margin:0">' + esc(slotWhen(x)) + ' · ' + esc(T(th.name)) + '</p></div></div>';
    // Look
    html += '<section class="panel"><h2>' + T('Look') + '</h2><p class="hint" style="margin-top:0">' + T('Volunteers see this colour and picture, so each service is easy to tell apart.') + '</p><div class="theme-grid">' +
      Serving.THEMES.map(function (t) {
        return '<button class="theme-pick' + (t.id === th.id ? ' on' : '') + '" style="' + themeStyle(t) + '" aria-pressed="' + (t.id === th.id) + '"' + (look ? ' data-act="rosters:svctheme" data-s="' + esc(x.id) + '" data-t="' + t.id + '"' : ' disabled') + '>' +
          '<span class="svc-ico">' + H.icon(t.icon, 20) + '</span>' + esc(T(t.name)) + '</button>';
      }).join('') + '</div></section>';
    // Mood
    var words = Serving.MOODS.concat(moods.filter(function (m) { return Serving.MOODS.indexOf(m) < 0; }));
    html += '<section class="panel"><h2>' + T('Mood') + '</h2><p class="hint" style="margin-top:0">' + T('Tap the words that describe this service. Volunteers see them too.') + '</p><div class="pchips">' +
      words.map(function (w) {
        var on = moods.indexOf(w) >= 0;
        return '<button class="pchip' + (on ? ' on' : '') + '" aria-pressed="' + on + '"' + (look ? ' data-act="rosters:svcmood" data-s="' + esc(x.id) + '" data-m="' + esc(w) + '"' : ' disabled') + '>' + (on ? H.icon(H.ICON.check, 15) : '') + esc(T(w)) + '</button>';
      }).join('') + '</div>' +
      (look ? '<div class="row" style="margin-top:12px;gap:8px;align-items:flex-end"><label class="field grow" style="margin:0"><span class="sr">' + T('Add your own') + '</span><input id="sv-mood" maxlength="30" placeholder="' + esc(T('e.g. Bilingual')) + '"></label><button class="btn" data-act="rosters:svcmoodadd" data-s="' + esc(x.id) + '">' + H.icon(H.ICON.plus, 16) + T('Add your own') + '</button></div>'
        : '<p class="hint">' + T('Only Administrators can change the look and mood.') + '</p>') + '</section>';
    // Holy Communion: which weeks of the month (regular services; a special service has it when its communion positions are on)
    if (!x.special) html += communionPanel(x, look);
    // Departments and positions
    var tl = teams();
    html += '<section class="panel"><h2>' + T('Departments and positions') + '</h2><p class="hint" style="margin-top:0">' + T('Tap a position to switch it on or off at this service. Its volunteers stay as they are.') + '</p>' +
      (tl.length ? '<div class="dept-grid">' + tl.map(function (t) {
        var ps = S.find('positions', function (p) { return p.teamId === t.id; }); if (!ps.length) return '';
        var onN = ps.filter(function (p) { return Serving.runsAtSlot(p, x); }).length;
        return '<div class="dept' + (onN ? '' : ' off') + '"><div class="row"><b class="grow">' + esc(t.name) + '</b>' +
          '<button type="button" class="btn quiet small" data-act="rosters:svcdept" data-s="' + esc(x.id) + '" data-t="' + esc(t.id) + '" data-on="' + (onN < ps.length ? 1 : 0) + '">' + (onN < ps.length ? T('Switch all on') : T('Switch all off')) + '</button></div><div class="pchips">' +
          ps.map(function (p) {
            var on = Serving.runsAtSlot(p, x);
            return '<button class="pchip' + (on ? ' on' : '') + '" aria-pressed="' + on + '" data-act="rosters:svcpos" data-s="' + esc(x.id) + '" data-p="' + esc(p.id) + '">' + (on ? H.icon(H.ICON.check, 15) : '') + esc(p.name) +
              (Serving.isCommunion(p) ? '<span class="comm-mark" title="' + esc(T('Only when there is communion')) + '">' + H.icon(CHALICE, 13) + '</span>' : '') + '</button>';
          }).join('') + '</div></div>';
      }).join('') + '</div>' : '<p class="empty">' + T('No departments yet. Add them under Departments and positions.') + ' <a href="#/rosters/teams">' + T('Departments and positions') + '</a></p>') + '</section>';
    if (x.special && look) html += '<p style="margin-top:16px"><button class="btn" data-act="rosters:svcremove" data-s="' + esc(x.id) + '">' + H.icon(H.ICON.trash, 16) + T('Remove this service') + '</button></p>';
    return html + '</div>';
  }
  var commOpen = false;   // keep "Communion positions" open while tapping them
  var WEEKS = [['every', TX('Every week')], [1, TX('1st')], [2, TX('2nd')], [3, TX('3rd')], [4, TX('4th')], [5, TX('5th')], ['last', TX('Last')], ['never', TX('Never')]];
  function communionPanel(x, look) {
    var w = Serving.communionWeeks(x), next = Serving.nextCommunions(x, H.today(), 4);
    var on = function (k) { return k === 'every' ? w === 'every' : k === 'never' ? w !== 'every' && !w.length : w !== 'every' && w.indexOf(k) >= 0; };
    var roles = S.list('positions').filter(Serving.isCommunion);
    return '<section class="panel comm-panel"><h2>' + H.icon(CHALICE, 20) + T('Holy Communion') + '</h2><p class="hint" style="margin-top:0">' +
      T('Which weeks of the month is communion celebrated at this service? Communion servers and providers are only asked for then.') + '</p><div class="pchips">' +
      WEEKS.map(function (k) {
        var o = on(k[0]);
        return '<button class="pchip' + (o ? ' on' : '') + '" aria-pressed="' + o + '"' + (look ? ' data-act="rosters:svccomm" data-s="' + esc(x.id) + '" data-w="' + k[0] + '"' : ' disabled') + '>' + (o ? H.icon(H.ICON.check, 15) : '') + esc(T(k[1])) + '</button>';
      }).join('') + '</div>' +
      '<p class="comm-next">' + (next.length ? T('Next: {dates}', { dates: next.map(function (d) { return H.fmt(d, true); }).join(' · ') }) : T('No communion at this service')) + '</p>' +
      '<p class="hint">' + T('For a one-off change, such as Christmas or a fifth Sunday, tap “Communion” under that date in the roster.') + '</p>' +
      '<details class="comm-roles"' + (commOpen ? ' open' : '') + '><summary>' + T('Communion positions') + ': ' + esc(roles.length ? roles.map(function (p) { return p.name; }).join(', ') : T('none yet')) + '</summary>' +
      '<p class="hint">' + T('Tap the positions that are only needed when there is communion.') + '</p><div class="pchips">' +
      S.list('positions').map(function (p) {
        var c = Serving.isCommunion(p);
        return '<button class="pchip' + (c ? ' on' : '') + '" aria-pressed="' + c + '"' + (manager() ? ' data-act="rosters:poscomm" data-p="' + esc(p.id) + '" data-s="' + esc(x.id) + '"' : ' disabled') + '>' + (c ? H.icon(CHALICE, 14) : '') + esc(p.name) + '</button>';
      }).join('') + '</div></details></section>';
  }
  function saveSlot(id, patch, what) { S.setSettings({ serviceSlots: Serving.updateSlot(S.settings(), id, patch) }, what); H.render(); }
  function setTimes(p, times, x) { p = JSON.parse(JSON.stringify(p)); p.times = times; S.put('positions', p, 'Positions at the ' + x.label + ' service: ' + p.name + (Serving.runsAtSlot(p, x) ? ' on' : ' off')); }
  var serviceActions = {
    svctheme: function (el) { var x = slotById(el.dataset.s); saveSlot(x.id, { theme: el.dataset.t }, 'Look of the ' + x.label + ' service: ' + el.dataset.t); },
    svcmood: function (el) {
      var x = slotById(el.dataset.s), m = Serving.moodsOf(x), w = el.dataset.m;
      saveSlot(x.id, { moods: m.indexOf(w) >= 0 ? m.filter(function (y) { return y !== w; }) : m.concat([w]) }, 'Mood of the ' + x.label + ' service');
    },
    svcmoodadd: function (el) {
      var x = slotById(el.dataset.s), m = Serving.moodsOf(x), w = document.getElementById('sv-mood').value.trim().slice(0, 30);
      if (!w) { H.toast(T('Type a word first'), true); return; }
      if (m.some(function (y) { return y.toLowerCase() === w.toLowerCase(); })) { H.toast(T('That one is already there'), true); return; }
      saveSlot(x.id, { moods: m.concat([w]) }, 'Mood of the ' + x.label + ' service');
    },
    svccomm: function (el) {
      var x = slotById(el.dataset.s), w = el.dataset.w, c = Serving.toggleCommunionWeek(x, /^\d$/.test(w) ? +w : w);
      saveSlot(x.id, { communion: c }, 'Holy Communion at the ' + x.label + ' service: ' + (c === 'every' ? 'every week' : c.length ? 'weeks ' + c.join(', ') : 'never'));
    },
    poscomm: function (el) {
      var p = JSON.parse(JSON.stringify(pos(el.dataset.p))); p.communion = !Serving.isCommunion(p); commOpen = true;
      S.put('positions', p, (p.communion ? 'Only rostered when there is communion: ' : 'Rostered whether or not there is communion: ') + p.name); H.render();
    },
    svcpos: function (el) { var x = slotById(el.dataset.s), p = pos(el.dataset.p); setTimes(p, Serving.toggleTimes(p, x.id, S.settings()), x); H.render(); },
    svcdept: function (el) {
      var x = slotById(el.dataset.s), want = el.dataset.on === '1';
      S.find('positions', function (p) { return p.teamId === el.dataset.t; }).forEach(function (p) {
        if (Serving.runsAtSlot(p, x) !== want) setTimes(p, Serving.toggleTimes(p, x.id, S.settings()), x);
      });
      H.render();
    },
    svcremove: function (el) { var x = slotById(el.dataset.s); if (x && x.special && !x.removed && canLook()) slotRemoveDialog(x); },
    svcremovego: function (el) {
      var x = slotById(el.dataset.s); H.closeModal(); if (!x || !x.special || x.removed || !canLook()) return;
      S.setSettings({ serviceSlots: Serving.removeSlot(S.settings(), x.id) }, 'Removed the special service ' + x.label); H.go('rosters/services');
    },
    svcadd: function () {
      var n = document.getElementById('sv-special').value.trim().slice(0, 40);
      if (!n) { H.toast(T('Type the name of the service first'), true); return; }
      if (Serving.findSpecial(n, S.settings())) { H.toast(T('That one is already there'), true); return; }
      var list = Serving.addSpecialSlot(S.settings(), n), x = Serving.findSpecial(n, { serviceSlots: list });
      S.setSettings({ serviceSlots: list }, 'Added the special service ' + n);
      H.go('rosters/services/' + encodeURIComponent(x.id)); H.toast(T('Added – now choose its departments and positions'));
    },
    svcback: function (el) { var x = slotById(el.dataset.s); saveSlot(x.id, { removed: false }, 'Brought back the ' + x.label + ' service'); H.toast(T('Saved')); }
  };
  window.RosterServices = { serviceCard: serviceCard, themeStyle: themeStyle, svcStyle: svcStyle };

  /* ---------- teams ---------- */
  /** Join a team to another (e.g. a second Music department): its positions, people and turns move across. */
  function mergeDialog(t) {
    if (!t) return;
    var others = teams().filter(function (x) { return x.id !== t.id; });
    var same = others.filter(function (x) { return x.name.trim().toLowerCase() === t.name.trim().toLowerCase(); })[0];
    H.modal(H.dialogHead(T('Join with another department'), t.name) + '<div class="dlg-body">' +
      '<label class="field"><span>' + esc(T('Join {team} to', { team: t.name })) + '</span><select id="tm-to" data-plain>' + others.map(function (x) { return '<option value="' + esc(x.id) + '"' + (same && same.id === x.id ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select></label>' +
      '<p class="hint">' + esc(T('Its positions, the people on them and their place on the roster move across. A position with the same name is joined to the one already there, so nobody is listed twice. Then {team} is removed.', { team: t.name })) + '</p></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="rosters:teammergego" data-id="' + esc(t.id) + '">' + T('Join them') + '</button></div>', T('Join with another department'));
  }
  var openPos = {};   // which positions' lists of names are open on Teams (they stay open when the page redraws)
  var openNeed = {};   // and, in Position settings, "A different number at one service"
  if (typeof document !== 'undefined') document.addEventListener('toggle', function (ev) {
    var d = ev.target; if (!d || !d.matches || !d.dataset.p) return;
    var list = d.matches('details.pos-names') ? openPos : d.matches('details.ps-per') ? openNeed : null;
    if (list) { if (d.open) list[d.dataset.p] = true; else delete list[d.dataset.p]; }
  }, true);
  /** The welcome with three things to do, from the leader or coordinator to someone new on a team (firestore.rules skillNote). Once for
   *  each person and role: its id says which. Resolves true when it was sent, false when they already had it. */
  function sendWelcome(skillId, positionId, toId) {
    var no = Promise.resolve(false), po = pos(positionId); if (!po || !H.isOn('messages')) return no;
    var tm = team(po.teamId) || {}, role = po.name + ' · ' + (tm.name || '');
    var led = (tm.leaderIds || []).map(function (id) { return H.name(person(id)); }).filter(Boolean).join(', ');
    var body = T('Welcome to {role}! Three things to do:', { role: role }) + '\n\n' + Serving.WELCOME.map(function (x, i) { return (i + 1) + '. ' + T(x); }).join('\n') + (led ? '\n\n' + T('Led by {name}', { name: led }) : '');
    var m = Msg.rosterNote('welcome', [toId], [skillId], H.user(), T('Welcome to the department'), body);
    if (m.error) return no;
    m.id = 'welcome_' + skillId;
    return S.noteOnce(m, 'Sent a welcome to someone new on a team');
  }
  /** Rename a department or a position (only those who can add one): a small window, never the browser's own box. The rules are
   *  Serving.rename; a refused name says why beside the box and saves nothing. Everything else points at the id, so nothing else changes. */
  function renameDialog(kind, rec, name, err) {
    var isPos = kind === 'position', ttl = isPos ? T('Rename position') : T('Rename department');
    H.modal(H.dialogHead(ttl, rec.name) + '<div class="dlg-body">' +
      '<label class="field req" id="rn-f"><span>' + esc(isPos ? T('New name of the position') : T('New name of the department')) + '</span><input id="rn-name" maxlength="' + Serving.NAME_MAX + '" value="' + esc(name == null ? rec.name : name) + '" autocomplete="off"' + (err ? ' aria-invalid="true"' : '') + '>' +
      '<small class="field-err" id="rn-err" role="alert"' + (err ? '' : ' hidden') + '><span class="fe-t">' + esc(err ? T(err) : '') + '</span></small></label>' +
      '<p class="hint">' + esc(T('Everything that uses {old} will show {new}. Messages already sent keep the old name.', { old: rec.name, new: '\u0001' })).replace('\u0001', '<b id="rn-new">' + esc(name == null ? rec.name : (String(name).trim() || '…')) + '</b>') + '</p></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="rosters:renamego" data-kind="' + esc(kind) + '" data-id="' + esc(rec.id) + '">' + T('Rename') + '</button></div>', ttl);
    var b = document.getElementById('rn-name');
    if (b) {
      b.focus(); b.select();
      b.addEventListener('input', function () {   // the line follows what is typed, and a refusal goes away once the name changes
        var n = document.getElementById('rn-new'), e = document.getElementById('rn-err');
        if (n) n.textContent = b.value.trim() || '…';
        if (e) e.hidden = true; b.removeAttribute('aria-invalid');
      });
      b.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); var go = document.querySelector('[data-act="rosters:renamego"]'); if (go) go.click(); } });
    }
  }
  /** The refusal beside the New position box (a comma in the name); it goes away once the name is changed. */
  function newPosError(msg) {
    var b = document.getElementById('np-name'), lab = b && b.closest('.field'); if (!lab) return;
    var old = lab.querySelector('.field-err'); if (old) old.remove();
    var note = document.createElement('small'); note.className = 'field-err'; note.setAttribute('role', 'alert');
    var t = document.createElement('span'); t.className = 'fe-t'; t.textContent = msg; note.appendChild(t); lab.appendChild(note);
    b.setAttribute('aria-invalid', 'true'); b.focus();
    b.addEventListener('input', function () { note.remove(); b.removeAttribute('aria-invalid'); }, { once: true });
  }
  /* ---------- Position settings: everything about one position, in one window (tap its name or ☰ on Departments and positions) ---------- */
  function canPosition() { return manager() || canTooltip() || H.can('rosters.conflicts'); }
  /** − and + for how many a position needs, at every service (slot '') or at one. */
  function needStep(p, slot, n, label) {
    var sd = slot ? ' data-s="' + esc(slot) + '"' : '', btn = function (d, sign, off, aria) {
      return '<button type="button" data-act="rosters:needed" data-p="' + esc(p.id) + '"' + sd + ' data-d="' + d + '"' + (off ? ' disabled' : '') + ' aria-label="' + esc(aria) + '">' + sign + '</button>';
    };
    return '<div class="ps-line"><span class="need-step">' + btn(-1, '−', n <= 1, T('One fewer for {position}', { position: p.name })) + btn(1, '+', n >= 20, T('One more for {position}', { position: p.name })) + '</span><span>' + esc(label) + '</span></div>';
  }
  function needPart(p) {
    var on = Serving.positionSlots(p, S.settings()), usual = p.needed || 1, chosen = state.teamSlot;
    var own = on.some(function (y) { return neededSlot(p, y.id) !== usual; });
    var per = on.length > 1 ? '<details class="ps-per" data-p="' + esc(p.id) + '"' + (openNeed[p.id] || own || chosen ? ' open' : '') + '><summary>' + T('A different number at one service') + '</summary>' +
      on.map(function (y) { var n = neededSlot(p, y.id); return needStep(p, y.id, n, T('{n} needed at the {service} service', { n: n, service: y.label })); }).join('') + '</details>' : '';
    return '<div class="ps-part"><span class="fl">' + T('How many are needed?') + '</span>' + needStep(p, '', usual, T('{n} needed at each service', { n: usual })) + per +
      neededAt(p) + '<p class="hint">' + T('Choose the services under Set up → Services.') + '</p></div>';
  }
  /** How people join a role from the Serve page: at once, or by asking first; and the check that comes first. Saved as each chip is tapped. */
  function joinPart(p) {
    var check = Serving.needsCheck(p), open = !check && Serving.joinMode(p) === 'open';
    var chip = function (v, on, label, off) { return '<button type="button" class="pchip' + (on ? ' on' : '') + '" aria-pressed="' + on + '" data-act="rosters:joinset" data-p="' + esc(p.id) + '" data-v="' + v + '"' + (off ? ' disabled' : '') + '>' + label + '</button>'; };
    return '<div class="ps-part"><span class="fl">' + T('How people join') + '</span><div class="pchips" role="group" aria-label="' + esc(T('How people join')) + '">' +
      chip('open', open, T('Anyone can join'), check) + chip('approval', !open, T('They ask first')) + '</div>' +
      '<p class="hint">' + (check ? T('People always have to ask for this role.') : open ? T('They join at once, and the leader is told.') : T('The department leader or the church office says yes or not now.')) + '</p>' +
      '<p class="hint">' + T('People already waiting stay waiting.') + '</p>' +
      '<div class="pchips"><button type="button" class="pchip' + (check ? ' on' : '') + '" aria-pressed="' + check + '" data-act="rosters:joincheck" data-p="' + esc(p.id) + '">' + T('Needs a child-protection check first') + '</button></div></div>';
  }
  /** What it involves: the words volunteers read on Serve (the record still calls it the tooltip). Saved as you type. */
  function involvesPart(p) {
    return '<div class="ps-part"><label class="field">' + T('What it involves') + '<textarea id="pi-text" data-p="' + esc(p.id) + '" rows="3" maxlength="300">' + esc(p.tooltip || '') + '</textarea></label>' +
      '<p class="hint">' + T('Volunteers read this on Serve, and when someone points at this position on the roster.') + '</p>' +
      '<button type="button" data-autosave data-act="rosters:involves" tabindex="-1" hidden>' + T('Save') + '</button></div>';
  }
  /** Save what is typed in What it involves, if it changed. */
  function saveInvolves() {
    var box = document.getElementById('pi-text'), p = box && pos(box.dataset.p); if (!p || !canTooltip()) return false;
    var t = box.value.trim(); if (t === (p.tooltip || '')) return false;
    p = JSON.parse(JSON.stringify(p)); p.tooltip = t;
    S.put('positions', p, p.name + ': ' + (t ? 'what it involves set' : 'what it involves removed'));
    return true;
  }
  /** In Delete position: where the volunteers may go first. '' when there is nobody to move or nowhere to move them. */
  function moveChoice(p, n) {
    if (!n) return '';
    var opts = teams().map(function (t) {
      return S.find('positions', function (q) { return q.teamId === t.id && q.id !== p.id; }).map(function (q) { return '<option value="' + esc(q.id) + '">' + esc(q.name + ' · ' + t.name) + '</option>'; }).join('');
    }).join('');
    return opts ? '<label class="field"><span>' + T('Move the volunteers to') + '</span><select id="pd-to"><option value="">' + T('Don’t move them') + '</option>' + opts + '</select></label>' +
      '<p class="hint">' + T('Choose a position and they are moved there before this one is deleted, with the same services and how often. Anyone already on it keeps what they have there.') + '</p>' : '';
  }
  /** Put everyone on one position onto another, and into the same places in its teams. The old records go with the position.
   *  Returns how many were added there (someone already on it keeps their own record). */
  function moveVolunteers(from, to) {
    var n = 0;
    S.find('skills', function (k) { return k.positionId === from.id; }).forEach(function (k) {
      if (S.find('skills', function (x) { return x.positionId === to.id && x.personId === k.personId; }).length) return;
      var over = Object.assign({}, k, { positionId: to.id }); delete over.id;
      S.put('skills', over, 'Moved from the position ' + from.name + ' to ' + to.name); n++;
    });
    if (from.teamId === to.teamId) S.find('groups', function (g) { return g.kind === 'lineup' && (g.seats || []).some(function (y) { return y.p === from.id; }); }).forEach(function (g) {
      var seen = {};
      S.put('groups', Object.assign({}, g, { seats: g.seats.map(function (y) { return y.p === from.id ? Object.assign({}, y, { p: to.id }) : y; })
        .filter(function (y) { var key = y.id + '|' + y.p; if (seen[key]) return false; seen[key] = 1; return true; }) }));
    });
    return n;
  }
  function positionWindow(id) {
    var p = pos(id); if (!p || !canPosition()) return;
    var more = [
      H.can('rosters.conflicts') ? '<button type="button" class="btn small" data-act="rosters:cfpos" data-p="' + esc(p.id) + '">' + T('Conflicts with…') + '</button>' : '',
      manager() ? '<button type="button" class="btn small" data-act="rosters:rename" data-kind="position" data-id="' + esc(p.id) + '">' + T('Rename…') + '</button>' : '',
      manager() ? '<button type="button" class="btn small menu-danger" data-act="rosters:posdel" data-p="' + esc(p.id) + '">' + T('Delete this position…') + '</button>' : ''].join('');
    var title = T('Position settings');
    H.modal(H.dialogHead(title, p.name + ' · ' + ((team(p.teamId) || {}).name || '')) + '<div class="dlg-body pos-set" data-autoscope>' +
      (manager() ? needPart(p) + joinPart(p) : '') + (canTooltip() ? involvesPart(p) : '') + (more ? '<div class="ps-more">' + more + '</div>' : '') + '</div>' +
      '<div class="dlg-foot"><button class="btn main" data-act="rosters:posdone" data-p="' + esc(p.id) + '">' + T('Done') + '</button></div>', title);
  }
  /** A change in Position settings: what is typed is saved first, then the change, then the window and the page are drawn again. */
  function posChange(el, change) {
    if (!manager()) return;
    saveInvolves(); H.autoForget();
    var p = pos(el.dataset.p); if (!p) return;
    p = JSON.parse(JSON.stringify(p));
    var said = change(p); if (said === false) return;
    S.put('positions', p, said); H.render(); positionWindow(p.id);
    var q = '#modal [data-act="' + el.dataset.act + '"][data-p="' + p.id + '"]' + ['s', 'd', 'v'].map(function (k) { return el.dataset[k] == null ? (k === 's' && el.dataset.d ? ':not([data-s])' : '') : '[data-' + k + '="' + el.dataset[k] + '"]'; }).join('');
    var b = document.querySelector(q); if (b && !b.disabled) b.focus();
  }

  /* ---------- Add: tick several people, say how often and at which services, once ---------- */
  var adding = null;   // { p: the position, on: { person id: true }, st: the chooser (js/serve-choice.js) }
  function addCount() { return Object.keys(adding.on).filter(function (id) { return adding.on[id]; }).length; }
  function addState() {
    var go = document.querySelector('#modal [data-act="rosters:savemember"]'), err = document.getElementById('am-err'); if (!adding || !go) return;
    var n = addCount(), why = ServeChoice.problem(adding.st);
    go.textContent = n ? TN('Add {n} volunteer', 'Add {n} volunteers', n) : T('Add volunteers');
    go.disabled = !n || !!why;
    if (err) err.textContent = why;
  }
  /** only: a service chosen on People and positions – the chooser then starts with just that one ticked. */
  function addDialog(po, only) {
    var have = {}; S.find('skills', function (k) { return k.positionId === po.id; }).forEach(function (k) { have[k.personId] = k; });
    var active = S.find('people', function (p) { return p.active !== false; }).sort(function (a, b) { return H.name(a).localeCompare(H.name(b)); });
    var people = active.filter(function (p) { return !have[p.id]; });
    var already = active.filter(function (p) { return have[p.id]; });   // shown only when a search finds them, so that nobody looks missing
    adding = { p: po.id, on: {}, st: ServeChoice.start({ pos: po, only: only }) };
    adding.st.other = true;   // the church office choosing for others: "Any of their services"
    var title = T('Add to {position}', { position: po.name }), mic = window.Voice ? Voice.button('#am-find') : '';
    var who = function (p) { return esc(H.name(p)) + (p.familyRole === 'child' ? ' ' + esc(T('(child/teen)')) : ''); };
    var chips = people.map(function (p) {
      return '<button type="button" class="pchip am-who" aria-pressed="false" data-act="rosters:ampick" data-id="' + esc(p.id) + '">' + who(p) + '</button>';
    }).join('') + already.map(function (p) {
      return '<span class="am-has" data-id="' + esc(p.id) + '" hidden><b>' + who(p) + '</b><small>' + esc(T('Already on {position}', { position: po.name })) + ' · ' + serveChips(have[p.id], po) + '</small></span>';
    }).join('');
    H.modal(H.dialogHead(title, (team(po.teamId) || {}).name) + '<div class="dlg-body am-win">' + (people.length ? '' : '<p class="empty am-all">' + T('Everyone is on this position already.') + '</p>') + (active.length
      ? '<div class="am-findrow"><label class="search">' + H.icon(H.ICON.search, 18) + '<input id="am-find" type="search" autocomplete="off" aria-label="' + esc(T('Find a name')) + '" placeholder="' + esc(T('Find a name')) + '"></label>' + mic + '</div>' +
        '<div class="pchips am-list" role="group" aria-label="' + esc(T('Who would you like to add?')) + '">' + chips + '</div><p class="hint am-none" hidden>' + T('No one matches') + '</p>' +
        (people.length ? '<div id="am-how">' + ServeChoice.html(adding.st, 'rosters') + '</div><p class="note warn" id="am-err" role="alert"></p>' : '')
      : '') + '</div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button>' +
      (people.length ? '<button class="btn main" data-act="rosters:savemember" data-p="' + esc(po.id) + '" disabled>' + T('Add volunteers') + '</button>' : '') + '</div>', T('Add someone to this position'));
    addState();
    var box = document.getElementById('am-find'); if (!box) return;
    box.addEventListener('input', function () {
      var q = box.value.trim(), shown = 0, hit = {};
      active.forEach(function (p) { if ((!q && !have[p.id]) || (q && H.matches(H.name(p) + ' ' + (p.firstName || '') + ' ' + (p.preferredName || '') + ' ' + (p.lastName || ''), q))) hit[p.id] = true; });
      // Nothing matches as written: names that sound like it (said aloud, or spelt by ear)
      if (q.length >= 3 && !Object.keys(hit).length && window.NameList) NameList.rank(q, active).slice(0, 8).forEach(function (h) { hit[h.id] = true; });
      [].forEach.call(document.querySelectorAll('#modal .am-who, #modal .am-has'), function (b) { b.hidden = !hit[b.dataset.id]; if (!b.hidden) shown++; });
      var none = document.querySelector('#modal .am-none'); if (none) none.hidden = shown > 0 || !q;
      var all = document.querySelector('#modal .am-all'); if (all) all.hidden = !!q;   // never two "nothing here" lines
    });
  }

  /* ---------- departments: add one, and its settings ---------- */
  function newDeptDialog(value, err) {
    var title = T('New department');
    H.modal(H.dialogHead(title) + '<div class="dlg-body"><label class="field req"><span>' + T('Name of the new department (e.g. Music)') + '</span><input id="nd-name" maxlength="' + Serving.NAME_MAX + '" autocomplete="off" value="' + esc(value || '') + '"' + (err ? ' aria-invalid="true"' : '') + '>' +
      (err ? '<small class="field-err" role="alert"><span class="fe-t">' + esc(T(err)) + '</span></small>' : '') + '</label></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="rosters:newteamgo">' + T('Add') + '</button></div>', title);
    var b = document.getElementById('nd-name');
    if (b) { b.focus(); b.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); var go = document.querySelector('[data-act="rosters:newteamgo"]'); if (go) go.click(); } }); }
  }
  /** Who may let a department's leaders make its roster: the same test as Set up → Who rosters each department. */
  function mayHandOver(t) { return draftsOn() && H.can('rosters.appoint', t.id); }
  function deptSettings(t) {
    var more = [], ps = S.find('positions', function (p) { return p.teamId === t.id; });
    if (manager()) {
      more.push('<button type="button" class="btn small" data-act="rosters:rename" data-kind="department" data-id="' + esc(t.id) + '">' + T('Rename…') + '</button>');
      if (teams().length > 1) more.push('<button type="button" class="btn small" data-act="rosters:teammerge" data-id="' + esc(t.id) + '">' + T('Join with another department…') + '</button>');
      if (!ps.length) more.push('<button type="button" class="btn small menu-danger" data-act="rosters:teamdel" data-id="' + esc(t.id) + '">' + T('Delete department') + '</button>');
    }
    if (!more.length && !mayHandOver(t)) return;
    var title = T('Department settings');
    H.modal(H.dialogHead(title, t.name) + '<div class="dlg-body pos-set">' +
      (mayHandOver(t) ? '<div class="ps-part"><span class="fl">' + T('Who rosters it') + '</span><p class="hint">' + esc(rosteredLine(t)) + '</p>' +
        '<button type="button" class="btn small" data-act="rosters:leaderadd" data-id="' + esc(t.id) + '" data-hand="1">' + esc(T('Let a leader roster {department}', { department: t.name })) + '</button></div>' : '') +
      (more.length ? '<div class="ps-more">' + more.join('') + '</div>' : '') + (manager() && ps.length ? '<p class="hint">' + T('A department can be deleted once it has no positions.') + '</p>' : '') + '</div>' +
      '<div class="dlg-foot"><button class="btn main" data-act="rosters:deptdone">' + T('Done') + '</button></div>', title);
  }
  /** "Rostered by the office", or by its leaders, by name. */
  function rosteredLine(t) {
    if (!draftsOn() || R.asksAway(t) !== 'leaders') return T('Rostered by the office');
    return T('Rostered by {names}', { names: (t.leaderIds || []).map(person).filter(Boolean).sort(byName).map(function (p) { return H.name(p); }).join(', ') });
  }

  /** A service as a small chip in its own colours ("8am", "10am", "5pm"). */
  function svcChip(x) { return '<span class="svc-chip" style="' + themeStyle(Serving.themeOf(x)) + '">' + esc(slotName(x.id)) + '</span>'; }
  /** Where a position is needed, spelt out every time: a chip per service (never a blank that secretly means "all"). */
  function neededAt(p, only) {
    var on = only ? [only] : Serving.positionSlots(p, S.settings());   // one service chosen on the page: that one's chip alone
    if (!on.length) return '<span class="svc-chips"><span class="tag grey">' + T('Not used at any service') + '</span></span>';
    return '<span class="svc-chips" aria-label="' + esc(T('Needed at: {services}', { services: on.map(function (x) { return slotName(x.id); }).join(', ') })) + '">' + on.map(svcChip).join('') +
      (Serving.isCommunion(p) ? '<span class="svc-note">' + H.icon(CHALICE, 13) + T('Communion services only') + '</span>' : '') + '</span>';
  }
  /** A person's place in a position, said short: "Monthly", "10am monthly · 5pm weekly", "On a break until Wed 31 Mar". */
  function serveShort(k, p, name) {
    var st = S.settings(), nm = name || slotName, c = Serving.choice(k, p, st, H.today()), all = Serving.positionSlots(p, st).length;
    var names = function (ids) { var w = ids.map(nm); return w.length < 2 ? w.join('') : T('{list} or {last}', { list: w.slice(0, -1).join(', '), last: w[w.length - 1] }); };
    var bits = c.commits.map(function (m) {
      var how = T(Serving.freqShort(m.frequency));   // a position at two services or more always says which, also when it is all of them
      return all < 2 || !m.slots.length ? how : T('{services} {how}', { services: names(m.slots), how: how.toLowerCase() });
    });
    c.breaks.forEach(function (b) {
      var what = b.until ? T('On a break until {date}', { date: H.fmt(b.until) }) : T('On a break');
      bits.push(b.slot === '*' ? what : T('{service}: {what}', { service: nm(b.slot), what: what.toLowerCase() }));
    });
    return bits.join(' · ');
  }
  /** A service's time inside a line of words: a chip in its colour; plain words for a service that is no longer there. */
  function timeChip(id) {
    var x = Serving.allSlots(S.settings()).filter(function (y) { return y.id === id; })[0];
    return x ? svcChip(x) : esc(slotName(id));
  }
  /** serveShort as HTML, for a person's page and People and positions: the same words in the same order, each time a chip. */
  function serveChips(k, p) {
    var chips = [], text = serveShort(k, p, function (id) { return '\u0001' + (chips.push(timeChip(id)) - 1) + '\u0002'; });
    return '<span class="svc-words">' + esc(text).replace(/\u0001(\d+)\u0002/g, function (m, i) { return chips[i]; }) + '</span>';
  }
  /** "8 people · 3 any week · 1 once a month · 4 backup" – who can fill it, counted by how often. */
  function fillLine(c) {
    var bits = [];
    if (c.weekly) bits.push(T('{n} any week', { n: c.weekly }));
    if (c.monthly) bits.push(T('{n} once a month', { n: c.monthly }));
    if (c.backup) bits.push(T('{n} backup', { n: c.backup }));
    if (c.resting) bits.push(T('{n} taking a break', { n: c.resting }));
    return TN('{n} volunteer', '{n} volunteers', c.all) + (bits.length > 1 || c.backup || c.resting ? ' · ' + bits.join(' · ') : '');
  }
  /** Rosters → Teams: a team dragged (or moved with the arrow keys) to a new place. */
  Polish.sortable({ handle: '.team-h .drag-grip', item: '.team-panel', done: function (shown, id) {
    if (!manager()) return;
    Serving.arrangeTeams(S.list('teams'), shown).forEach(function (c) { var x = team(c.id); if (x && x.order !== c.order) S.put('teams', Object.assign({}, x, { order: c.order })); });
    S.audit('Moved the department ' + (team(id) || {}).name, 'teams');
    H.render();
  } });
  /** A position dragged (or moved with the arrow keys) to a new place inside its department. */
  Polish.sortable({ handle: '.pos-grip', item: '.pos-row', done: function (shown, id) {
    var moved = pos(id); if (!manager() || !moved) return;
    Serving.arrangePositions(S.find('positions', function (p) { return p.teamId === moved.teamId; }), shown).forEach(function (c) {
      var p = pos(c.id); if (p && p.order !== c.order) S.put('positions', Object.assign({}, p, { order: c.order }));
    });
    S.audit('Moved the position ' + moved.name, 'positions/' + id);
    H.render();
  } });
  /* ---------- Use the starter departments: the short set (js/serving.js) ---------- */
  function starterSet() { return Serving.starter(S.list('teams'), S.list('positions')); }
  function starterCounts(add) { return { d: TN('{n} department', '{n} departments', add.teams.length), p: TN('{n} position', '{n} positions', add.positions.length) }; }
  /** What the button will add, by name, under the department each position goes into. */
  function starterList(add) {
    if (!add.positions.length) return '';
    var byTeam = {}, order = [];
    add.positions.forEach(function (p) { if (!byTeam[p.teamId]) { byTeam[p.teamId] = []; order.push(p.teamId); } byTeam[p.teamId].push(p.name); });
    return '<p>' + T(add.teams.length ? 'Adds {d} and {p} as a starter set:' : 'Adds {p} as a starter set:', starterCounts(add)) + '</p><ul class="starter-list">' + order.map(function (id) {
      var t = add.teams.filter(function (x) { return x.id === id; })[0] || team(id);
      return '<li><b>' + esc(t.name) + ':</b> ' + esc(byTeam[id].join(', ')) + '</li>';
    }).join('') + '</ul>';
  }
  function renderTeams() {
    var st = S.settings(), all = Serving.allSlots(st), slot = all.filter(function (x) { return x.id === state.teamSlot; })[0] || null;
    if (!slot) state.teamSlot = '';
    var tl = teams();
    var html = head(T('Departments and positions'), T('Each position, the services it’s needed at, and who can fill it.'),
      manager() && tl.length ? '<button class="btn main" data-act="rosters:newteam">' + H.icon(H.ICON.plus, 18) + T('New department') + '</button>' : '') + tabs('teams') +
      (manager() && tl.length ? H.cardRow('sl-link', '#/rosters/load', 'M4 21h16M7 21v-7M12 21V5M17 21v-11', T('How often people serve'), T('Who may be doing too much')) : '');
    html += renderOffers();
    if (!tl.length) return html + '<div class="empty"><p>' + T('No departments yet.') + '</p>' + (manager() ? starterList(starterSet()) + '<div class="btns"><button class="btn main" data-act="rosters:setupdepts">' + T('Use the starter departments') + '</button><button class="btn" data-act="rosters:newteam">' + T('Add the first department') + '</button></div>' : '') + '</div>';
    var add = starterSet();
    if (add.positions.length && (H.can('*') || H.can('rosters.manage'))) html += '<div class="note info" style="margin-bottom:16px"><b>' + T('Set up the church’s departments.') + '</b> ' +
      starterList(add) + T('Nothing here is changed or removed.') + ' <button class="btn soft small" data-act="rosters:setupdepts">' + T('Add them') + '</button></div>';
    // Which service? All of them, or one at a time – so it is always clear which service a team is for
    var used = all.filter(function (x) { return S.list('positions').some(function (p) { return Serving.runsAtSlot(p, x); }); });
    var regular = used.filter(function (x) { return !x.special; }), specials = used.filter(function (x) { return x.special; });
    var chip = function (x) {
      var on = !!slot && slot.id === x.id;
      return '<button type="button" class="ro-chip svc' + (on ? ' on' : '') + '" style="' + themeStyle(Serving.themeOf(x)) + '" aria-pressed="' + on + '" data-act="rosters:teamslot" data-s="' + esc(x.id) + '">' + esc(slotName(x.id)) + '</button>';
    };
    // The service chips, "Showing … only" and the drag hint stay in sight while the page scrolls
    var stick = '';
    if (used.length > 1) stick += '<div class="ro-view team-filter" role="group" aria-label="' + esc(T('Show departments and volunteers for')) + '"><span class="muted small">' + T('Show departments and volunteers for') + '</span>' +
      '<button type="button" class="ro-chip' + (slot ? '' : ' on') + '" aria-pressed="' + !slot + '" data-act="rosters:teamslot" data-s="">' + T('Every service') + '</button>' +
      regular.map(chip).join('') + (slot && slot.special ? chip(slot) : '') +
      specials.filter(function (x) { return !slot || x.id !== slot.id; }).map(chip).join('') + '</div>' +
      (slot ? '<p class="svc-only" role="status">' + esc(T('Showing {service} only', { service: slotName(slot.id) })) + '</p>' : '');
    var movable = manager() && (tl.length > 1 || S.list('positions').length > 1);
    if (movable) stick += '<p class="hint sort-hint">' + Polish.svg('grip', 14) + T('Drag a department or a position by its dots to change the order. It is the order on the roster too.') + '</p>';
    if (stick) html += '<div class="team-stick">' + stick + '</div>';
    var skills = S.list('skills'), tdata = manager() ? engineData() : null;
    var shown = tl.map(function (t) { return { t: t, ps: S.find('positions', function (p) { return p.teamId === t.id && (!slot || Serving.runsAtSlot(p, slot)); }) }; }).filter(function (x) { return !slot || x.ps.length; });
    if (slot && !shown.length) html += '<p class="empty">' + T('No positions are needed at the {service} service yet. Choose them under Set up → Services.', { service: slot.label }) + '</p>';
    html += '<div class="grid2">' + shown.map(function (x) {
      var t = x.t, ps = x.ps;
      var grip = manager() && tl.length > 1 ? '<button type="button" class="icon-btn ghost drag-grip" data-id="' + esc(t.id) + '" aria-label="' + esc(T('Move {team}', { team: t.name })) + '" title="' + esc(T('Drag to move, or use the arrow keys')) + '">' + Polish.svg('grip', 18) + '</button>' : '';
      var tools = manager() || mayHandOver(t) ? '<button type="button" class="icon-btn ghost team-more" data-act="rosters:deptset" data-id="' + esc(t.id) + '" aria-label="' + esc(T('Department settings: {team}', { team: t.name })) + '" title="' + esc(T('Department settings')) + '">' + H.icon(H.ICON.menu, 18) + '</button>' : '';
      return '<section class="panel team-panel" data-sort="' + esc(t.id) + '"><h2 class="team-h">' + grip + '<span class="grow">' + esc(t.name) + '</span>' + tools + '</h2>' + whoLine(t) + TeamsUI.strip(t, tdata, { slot: slot ? slot.id : '' }) + ps.map(function (p) {
        var ks = skills.filter(function (k) { return k.positionId === p.id && (!slot || Serving.servesAt(k, p, slot)); }).sort(function (a, b) { return byName(person(a.personId), person(b.personId)); });
        // The row: its name (which opens Position settings), where it is needed, who can fill it, and Add
        var set = canPosition();
        var name = set ? '<button type="button" class="pos-name" data-act="rosters:posset" data-p="' + esc(p.id) + '">' + esc(p.name) + '</button>' : '<b>' + esc(p.name) + '</b>';
        var move = manager() && ps.length > 1 ? '<button type="button" class="icon-btn ghost drag-grip pos-grip" aria-label="' + esc(T('Move {team}', { team: p.name })) + '" title="' + esc(T('Drag to move, or use the arrow keys')) + '">' + Polish.svg('grip', 16) + '</button>' : '';
        return '<div class="pos-row" data-p="' + esc(p.id) + '" data-sort="' + esc(p.id) + '"><div class="row pos-head">' + move + '<span class="grow">' + name + neededAt(p, slot) + '</span>' +
          (manager() ? '<button class="btn small" data-act="rosters:addmember" data-p="' + p.id + '"' + (slot ? ' data-only="' + esc(slot.id) + '"' : '') + '>' + H.icon(H.ICON.plus, 16) + T('Add') + '</button>' : '') +
          (set ? '<button type="button" class="icon-btn ghost pos-more" data-act="rosters:posset" data-p="' + esc(p.id) + '" aria-label="' + esc(T('Position settings: {position}', { position: p.name })) + '" title="' + esc(T('Position settings')) + '">' + H.icon(H.ICON.menu, 18) + '</button>' : '') + '</div>' +
          (ks.length ? '<details class="pos-names" data-p="' + esc(p.id) + '"' + (openPos[p.id] ? ' open' : '') + '><summary>' + esc(fillLine(Serving.fillCount(ks, p, slot || null, H.today()))) + '</summary><div class="list" style="margin-top:8px">' + ks.map(function (k) {
            var pp = person(k.personId);
            return '<div class="item">' + H.avatar(pp, 30) + '<span class="grow">' + nameLink(pp) + (k.trainee ? ' <span class="tag grey">' + T('Still learning') + '</span>' : '') + '<small>' + serveChips(k, p) + '</small></span>' +
              (manager() ? '<button class="icon-btn ghost" data-act="rosters:unskill" data-id="' + k.id + '" aria-label="' + esc(T('Remove {name} from {position}', { name: H.name(pp), position: p.name })) + '">' + H.icon(H.ICON.x, 18) + '</button>' : '') + '</div>';
          }).join('') + '</div></details>' : '<p class="hint">' + (slot ? T('No one at this service yet.') : T('No one yet.')) + '</p>') + '</div>';
      }).join('') + (slot || !manager() ? '' : '<button class="btn small" data-act="rosters:newpos" data-t="' + t.id + '">' + H.icon(H.ICON.plus, 16) + (ps.length ? T('Add a position') : T('Add the first position')) + '</button>') +
        (slot ? '' : TeamsUI.groupLink(t, tdata)) + '</section>';
    }).join('') + '</div>';
    return html;
  }
  /** On a department's card: who rosters it (the office, unless its own leaders do); it links to Set up for those who may change that. */
  function whoLine(t) {
    var line = rosteredLine(t), can = canSetup() && (H.can('rosters.appoint', t.id) || H.can('rosters.onDecline', t.id));
    return '<p class="who-line">' + (can ? '<a href="#/rosters/setup/' + encodeURIComponent(t.id) + '">' + esc(line) + '</a>' : '<span class="muted">' + esc(line) + '</span>') + '</p>';
  }

  /* ---------- When someone can't make it (teams/{id}.onDecline; RosterCore.onDecline): who may change it is Hub.can('rosters.onDecline', teamId) ---------- */
  function teamWhen(t) {
    if (!H.can('rosters.onDecline', t.id)) return '';
    var now = R.onDecline(t), chip = function (v, label) { return '<button type="button" class="pchip' + (now === v ? ' on' : '') + '" aria-pressed="' + (now === v) + '" data-act="rosters:teamwhen" data-id="' + esc(t.id) + '" data-v="' + v + '">' + label + '</button>'; };
    return '<div class="team-who team-when"><p class="team-who-h">' + T('When someone can’t make it') + '</p><div class="pchips" role="group" aria-label="' + esc(T('When someone can’t make it')) + '">' + chip('leader', T('Tell my leader')) + chip('next', T('Ask the next free person')) + chip('team', T('Ask everyone in this position')) + '</div></div>';
  }
  /** What a choice of When someone can't make it does, in one line. */
  function whenSays(v) {
    return v === 'next' ? T('The people who can do that position and are free that day are asked one at a time.') + (H.isOn('messages') ? '' : ' ' + T('This works only when Messages is switched on.'))
      : v === 'team' ? T('Everyone who can do that position is asked at once, and the first to say yes takes the place.') : T('The person who can’t come tells their leader, and nobody else is asked.');
  }
  /** The same three chips on a leader's page, with a line saying what the chosen one does. '' for whoever may not change it. */
  function whenPanel(t) {
    var chips = teamWhen(t); if (!chips) return '';
    return '<section class="panel ro-when">' + chips + '<p class="hint" id="ro-when-says" aria-live="polite">' + esc(whenSays(R.onDecline(t))) + '</p></section>';
  }
  /* ---------- Ask first: a window saying what changes, for whom, what stays and whether anyone is told; nothing changes until its button ---------- */
  /** lines: plain sentences ('' is left out). verb: names the action. data: the button's data-… values. */
  function sureWindow(title, lines, verb, act, data) {
    var attrs = Object.keys(data).map(function (k) { return ' data-' + k + '="' + esc(data[k]) + '"'; }).join('');
    H.modal(H.dialogHead(title) + '<div class="dlg-body sure">' + lines.filter(Boolean).map(function (x) { return '<p>' + esc(x) + '</p>'; }).join('') + '</div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="' + act + '"' + attrs + '>' + esc(verb) + '</button></div>', title);
  }
  function whenDialog(t, v) {
    sureWindow(T('Change what happens when someone in {department} can’t make it?', { department: t.name }),
      [whenSays(v), T('This applies from the next “I can’t make it”. Asks already running carry on.'), T('Nobody is sent a message.')],
      T('Change it'), 'rosters:teamwhengo', { id: t.id, v: v });
  }
  function leaderNames(t) { return (t.leaderIds || []).map(person).filter(Boolean).sort(byName).map(function (p) { return H.name(p); }).join(', '); }
  /** Office or Department leaders: who makes the roster from now on. */
  function rosteredDialog(t, v) {
    var names = leaderNames(t), stay = T('Drafts already made stay. Nobody is sent a message.'), d = { department: t.name, names: names }, go = { id: t.id, v: v };
    if (v === 'office') return sureWindow(T('Let the church office roster {department}?', d), [T('The church office will make {department}’s roster.', d),
      names ? T('{names} can no longer change it. Nobody is removed as a leader.', d) : '', stay], T('Let the office roster'), 'rosters:teambygo', go);
    sureWindow(T('Let department leaders roster {department}?', d), [names ? T('{names} will make {department}’s roster. The church office still publishes, and can still change it.', d)
      : T('No leader is chosen yet, so the church office still makes this roster until one is.'), stay], names ? T('Let leaders roster') : T('Choose Department leaders'), 'rosters:teambygo', go);
  }
  /** Removing a leader: what that person loses. A leader of any department, and the staff, see drafts (firestore.rules assignments). */
  function leaderDropDialog(t, who) {
    var p = person(who), theirs = t.rosteredBy === 'leaders', staff = window.Access && Access.STAFF_ROLES.indexOf(p.appRole) >= 0;
    var others = teams().filter(function (x) { return x.id !== t.id && (x.leaderIds || []).indexOf(who) >= 0; }).map(function (x) { return x.name; });
    var last = !(t.leaderIds || []).some(function (id) { return id !== who && person(id); }), lines;
    var keeps = others.length ? T('They still lead {departments}, so they can still see drafts.', { departments: others.join(', ') }) : staff ? T('Their other access stays, so they can still see drafts.') : '';
    if (theirs) lines = keeps ? [T('They can no longer make this department’s roster.'), keeps] : [T('They lose this department’s roster and other departments’ drafts at once.')];
    else lines = keeps ? [T('The church office already makes this roster.'), keeps] : [T('The church office already makes this roster. They stop seeing drafts at once.')];
    if (theirs && last) lines.push(T('They are its only leader, so the church office makes this roster until another leader is chosen.'));
    lines.push(T('Scheduled positions already on the roster stay. Nobody is sent a message.'));
    sureWindow(T('Remove {name} as a leader of {department}?', { name: H.name(p), department: t.name }), lines, T('Remove as leader'), 'rosters:leaderdropgo', { id: t.id, person: who });
  }
  /** Removing a special service: what it touches, counted from what this device already holds. */
  function slotRemoveDialog(x) {
    var positions = S.list('positions'), depts = Serving.structure(x, teams(), positions), n = depts.reduce(function (a, d) { return a + d.positions.length; }, 0);
    var dates = {}; upcoming().forEach(function (s) { if (Serving.slotOf(s) === x.id) dates[s.id] = 1; });   // coming, not cancelled
    var turns = S.find('assignments', function (a) { return dates[a.serviceId] && a.status !== 'declined'; }).length, coming = Object.keys(dates).length > 0;
    var comesBack = Serving.removeSlot(S.settings(), x.id).some(function (y) { return y.id === x.id; });   // the usual special services can be brought back
    sureWindow(T('Remove the {service} service?', { service: x.label }), [
      n ? TN('{n} position is switched on for it ({departments}).', '{n} positions are switched on for it ({departments}).', n, { n: n, departments: depts.map(function (d) { return d.team.name; }).join(', ') }) : T('No positions are switched on for it.'),
      turns ? TN('{n} scheduled position is on its coming dates.', '{n} scheduled positions are on its coming dates.', turns, { n: turns }) : T('Nobody is scheduled on a coming date of it.'),
      T('It comes off the list of services. Positions and their volunteers stay.'),
      coming ? T('Dates already under Service dates stay, with everyone scheduled on them.') : '',
      coming && positions.some(function (p) { return !(p.times || []).length; }) ? T('Positions that serve at every Sunday service will then show on those dates too.') : '',
      comesBack ? T('You can bring it back later under Services.') : T('There is no Undo. To have it again, add it with the same name.'),
      T('Nobody is sent a message.')], T('Remove service'), 'rosters:svcremovego', { s: x.id });
  }
  /* ---------- Who rosters this team? (Office by default, or the team's leaders) ---------- */
  function teamWho(t) {
    if (!draftsOn() || !H.can('rosters.appoint', t.id)) return '';
    var by = t.rosteredBy === 'leaders' ? 'leaders' : 'office', ids = t.leaderIds || [];
    var chip = function (v, label) { return '<button type="button" class="pchip' + (by === v ? ' on' : '') + '" aria-pressed="' + (by === v) + '" data-act="rosters:teamby" data-id="' + esc(t.id) + '" data-v="' + v + '">' + label + '</button>'; };
    return '<div class="team-who"><div class="pchips" role="group" aria-label="' + esc(T('Who rosters this department?')) + '">' + chip('office', T('Office')) + chip('leaders', T('Department leaders')) + '</div>' +
      (ids.length ? '<div class="chip-row">' + ids.map(person).filter(Boolean).sort(byName).map(function (pp) {
        return '<span class="name-chip leader">' + esc(H.name(pp)) + '<button type="button" class="icon-btn ghost" data-act="rosters:leaderdrop" data-id="' + esc(t.id) + '" data-person="' + esc(pp.id) + '" aria-label="' + esc(T('Remove {name} as a leader', { name: H.name(pp) })) + '">' + H.icon(H.ICON.x, 14) + '</button></span>';
      }).join('') + '</div>' : '<p class="hint">' + T('No leaders chosen yet.') + '</p>') +
      '<button class="btn small" data-act="rosters:leaderadd" data-id="' + esc(t.id) + '">' + H.icon(H.ICON.plus, 16) + (by === 'leaders' ? T('Add a leader') : esc(T('Let a leader roster {department}', { department: t.name }))) + '</button>' +
      (by === 'leaders' && !ids.length ? '<p class="hint">' + T('Until a leader is chosen, the office still makes this roster.') + '</p>' : '') + '</div>';
  }
  /** Choose the person; the next window asks once before anything changes. hand: asked for as "Let a leader roster …". */
  function leaderDialog(t, hand) {
    var over = hand || t.rosteredBy !== 'leaders';
    var ppl = S.list('people').filter(function (x) { return x.active !== false && (over || (t.leaderIds || []).indexOf(x.id) < 0) && signsIn(x.id); }).sort(byName);
    var title = over ? T('Let a leader roster {department}', { department: t.name }) : T('Add a leader');
    H.modal(H.dialogHead(title, t.name) + '<div class="dlg-body"><label class="field req findable">' + T('Who will lead this department?') +
      '<select id="ld-who" class="findable"><option value="">' + T('Choose a person…') + '</option>' + ppl.map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(H.name(x)) + '</option>'; }).join('') + '</select></label>' +
      '<p class="hint">' + T('They need to be able to sign in to Church & Trellis.') + '</p></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="rosters:leaderaddgo" data-id="' + esc(t.id) + '">' + T('Next') + '</button></div>', title);
  }
  function handOverConfirm(t, who) {
    var name = H.name(person(who)), title = T('Let {name} roster {department}?', { name: name, department: t.name });
    H.modal(H.dialogHead(title) + '<div class="dlg-body"><p style="margin:0">' + esc(T('{name} will make this department’s roster and will see other departments’ drafts (names and dates only). The church office still publishes.', { name: name })) + '</p></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="rosters:leadergo" data-id="' + esc(t.id) + '" data-person="' + esc(who) + '">' + T('Let {name} roster', { name: name }) + '</button></div>', title);
  }

  /* ---------- A team leader's own roster (Rosters → My team; docs/ROSTERING-PLAN.md) ----------
   * Only their own team's roles. What they may do is only ever Hub.can('rosters.…', teamId, 'yyyy-mm'); who they can pick from comes from
   * the team's pool (teamPools: short names, the team's skills, days away as "Away" – never why), so staff leave shows only as Away. */
  function leaderTeams() { return teams().filter(function (t) { return H.can('rosters.lead', t.id); }); }
  function leaderTeam() { var l = leaderTeams(); return l.filter(function (t) { return t.id === state.lt; })[0] || l[0] || null; }
  function leaderMonth(t) {
    if (state.lm) return state.lm;
    // Not moved yet: the first month they can work on – a draft or ready one, else one they may start early – else this month
    var thisMonth = R.monthOf(H.today()), open = periods().filter(function (p) { return p.id >= thisMonth && (p.state === 'draft' || p.state === 'ready'); }).map(function (p) { return p.id; }).sort()[0];
    return open || leaderEarly(t) || thisMonth;
  }
  /** The first month of the next roster this leader may start early for the department; '' when none (the church office has no such button). */
  function leaderEarly(t) {
    var due = !manager() && t && R.nextRoster(config(), R.churchDay(Date.now()));
    return ((due && due.months) || []).filter(function (ym) { return !periodOf(ym) && H.can('rosters.openEarly', t.id, ym) && S.mayOpenEarly(ym, t.id); })[0] || '';
  }
  /** The engine's data for one leader: full = everything they may see (for who is free and who is serving elsewhere); own = their team's roles only. */
  function leaderData(t) {
    var base = manager() ? engineData() : (function () {
      var st = S.settings(), all = S.list('services'), svcs = all.filter(function (x) { return !R.isCancelled(x); }), off = {};
      all.forEach(function (x) { if (R.isCancelled(x)) off[x.id] = true; });
      return R.fromPool(S.get('teamPools', t.id), { positions: orderedPositions().map(function (p) { return Object.assign({}, p, { communion: Serving.isCommunion(p) }); }), services: svcs,
        assignments: S.list('assignments').filter(function (a) { return !off[a.serviceId]; }), specialSlots: specialIds(), noCommunion: svcs.filter(function (x) { return !Serving.hasCommunion(x, st); }).map(function (x) { return x.id; }),
        groups: S.list('groups'), slotName: slotName, cancelled: all.filter(function (x) { return R.isCancelled(x); }), rosterDouble: S.rosterExtras().rosterDouble });   // the teams of their department, which they read directly; staff and the two marks come from the list
    })();
    return { full: base, own: Object.assign({}, base, { positions: base.positions.filter(function (p) { return p.teamId === t.id; }), allPositions: base.positions }) };   // allPositions: a conflict with a position elsewhere still counts
  }
  /** For a leader who isn't staff: whose turn it is and who may be overcommitted are worked out from the past too: 12 months of it, or back to the day the
   *  department's oldest team was made (24 at most). True when that is here; otherwise it is fetched, once, and the page is drawn again. */
  function backMonths(t) {
    var first = S.list('groups').filter(function (g) { return g.kind === 'lineup' && t && g.teamId === t.id && g.createdAt; }).map(function (g) { return R.monthOf(g.createdAt); }).sort()[0], ym = R.monthOf(H.today()), n = 12;
    while (first && n < 24 && R.ymAdd(ym, -n) > first) n++;
    return n;
  }
  var backAsked = {};
  function backHere(t) {
    if (manager() || !S.rosterOnPages()) return true;
    var n = backMonths(t); if (S.rosterBackHas(n)) return true;
    if (Date.now() - (backAsked[n] || 0) > 60000) { backAsked[n] = Date.now(); S.rosterBack(n).then(function (ok) { if (ok) H.render(); }); }
    return false;
  }
  /** Do this once the past is here (at once when it is). */
  function withBack(t, el, then) {
    if (backHere(t)) return then();
    if (el) el.disabled = true;
    S.rosterBack(backMonths(t)).then(function (ok) { if (el) el.disabled = false; if (ok) then(); else H.toast(T('That didn’t work – please try again'), true); });
  }
  function poolName(t, id) {
    var pl = S.get('teamPools', t.id), x = pl && (pl.people || []).filter(function (q) { return q.id === id; })[0];
    return x ? x.n : H.name(person(id));
  }
  /** Draft places of this department that no longer match (someone stopped, dropped that service or is on a break): RosterCore.staleParts.
   *  A leader judges it from the department's own list, so not before that list has arrived. */
  function leaderStale(t, d) {
    if (!manager() && !S.get('teamPools', t.id)) return [];
    var parts = R.staleParts(d.full, H.today());
    return parts.clear.concat(parts.look).filter(function (x) { return x.draft && (pos(x.positionId) || {}).teamId === t.id; });
  }
  /** One line for each person and position, in the words the church office reads (js/notes.js unmatchedText). */
  function leaderStaleLines(t, list) {
    if (!list.length || typeof Notes === 'undefined') return '';
    var by = {};
    list.forEach(function (x) {
      var g = by[x.personId + '|' + x.positionId] = by[x.personId + '|' + x.positionId] || { personId: x.personId, positionId: x.positionId, why: x.why, slots: [], look: 0, id: x.id }, sv = S.get('services', x.serviceId) || {}, slot = sv.slot || sv.time;
      g.look++; if (slot && g.slots.indexOf(slot) < 0) g.slots.push(slot);
    });
    var words = { T: T, TN: TN, nameOf: function (id) { return poolName(t, id); }, posName: function (id) { return (pos(id) || {}).name || ''; }, slotNames: function (ids) { return ids.map(slotName); } };
    return '<ul class="ro-lines">' + Object.keys(by).map(function (k) { return goLine('stale', 'data-act="rosters:lstale" data-id="' + esc(by[k].id) + '"', esc(Notes.unmatchedText(by[k], words))); }).join('') + '</ul>';
  }
  /** The places on this month's dates whose person is away that day: [{ id (the scheduled position), personId, date }]. From the dates this phone
   *  holds – the department's list for a leader, which never says why. */
  function leaderAway(d, mine, svcs) {
    var svc = {}; svcs.forEach(function (s) { svc[s.id] = s; });
    return mine.filter(function (a) { var s = svc[a.serviceId]; return a.status !== 'declined' && s && R.awayReason(d.full, a.personId, s.date, Serving.slotOf(s)); })
      .map(function (a) { return { id: a.id, personId: a.personId, date: svc[a.serviceId].date, slot: onlyAt(d.full, a.personId, svc[a.serviceId]) }; }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  }
  /** One line for each person and day, above the dates; tapping it goes to the place. */
  function leaderAwayLines(t, list) {
    var seen = {}, lines = list.filter(function (x) { var k = x.personId + '|' + x.date + '|' + x.slot; return !seen[k] && (seen[k] = true); });
    return lines.length ? '<ul class="ro-lines">' + lines.map(function (x) { return goLine('away', 'data-act="rosters:lstale" data-id="' + esc(x.id) + '"', esc(x.slot ? (poolName(t, x.personId) || T('Someone')) + ': ' + T('Away at {time}', { time: slotName(x.slot) }) + ', ' + H.fmt(x.date, true)
      : T('{name} is away on {date}', { name: poolName(t, x.personId) || T('Someone'), date: H.fmt(x.date, true) }))); }).join('') + '</ul>' : '';
  }
  /** Who is rostering a person at a service in another team, in words ("Music is rostering them"). */
  function whoElse(c) {
    return (c.elsewhere || []).map(function (e) { var tm = team(e.teamId); return tm ? tm.name : ''; }).filter(function (x, i, l) { return x && l.indexOf(x) === i; });
  }
  /** What "ready" is for, in one tap, on the page of month ym: { months (still to be marked), name ('' for one month: the words stay "my
   *  department") }. The months of its roster that are being made (each with its own record), next to each other and not over, as the church office's
   *  own button takes the whole roster. The name runs from the first still to be marked to the last; any between them is marked already. */
  function leaderReadyMonths(t, ym) {
    var now = R.monthOf(H.today()), block = blockOf(ym), at = block.indexOf(ym), a = at, b = at;
    var open = function (m) { var p = m && m >= now && periodOf(m); return !!p && p.state !== 'published' && H.can('rosters.leaderReady', t.id, m); };
    if (ym >= now) { while (open(block[a - 1])) a--; while (open(block[b + 1])) b++; }
    var todo = block.slice(a, b + 1).filter(function (m) { return ((periodOf(m) || {}).teams || {})[t.id] !== 'ready'; });
    return { months: todo, name: todo.length > 1 ? blockName([todo[0], todo[todo.length - 1]]) : '' };
  }
  function renderTeamRoster() {
    var t = leaderTeam();
    if (!t) return head(T('My department'), T('You don’t lead a department yet.'), '') + '<p class="empty">' + T('When you are chosen as a department’s leader, its roster is here.') + '</p>';
    backHere(t);
    var all = S.list('services').filter(function (x) { return !R.isCancelled(x); }).sort(Serving.byWhen), ym = leaderMonth(t);
    var svcs = all.filter(function (x) { return R.monthOf(x.date) === ym && x.date >= H.today(); });
    var st = R.periodState(periods(), ym), can = H.can('rosters.leaderEdit', t.id, ym), ready = H.can('rosters.leaderReady', t.id, ym);
    var period = periodOf(ym), closed = !period && !manager(), early = closed && H.can('rosters.openEarly', t.id, ym) && S.mayOpenEarly(ym, t.id), mineReady = ((period || {}).teams || {})[t.id] === 'ready';
    var out = closed && (ym <= H.today().slice(0, 7) || isOut(ym)), canMark = ready && st !== 'published' && !mineReady;   // out: no record, but volunteers already see it
    var mark = canMark ? leaderReadyMonths(t, ym) : null;
    var offers = manager() ? '' : renderOffers(t.id);
    var d = leaderData(t), mine = S.list('assignments').filter(function (a) { return seeable(a) && a.teamId === t.id || seeable(a) && (pos(a.positionId) || {}).teamId === t.id; });
    var preview = state.lpreview || [], plist = d.own.positions.filter(function (p) { return p.teamId === t.id; });
    var stale = leaderStale(t, d), isStale = {}, theirs = t.rosteredBy === 'leaders';
    stale.forEach(function (x) { isStale[x.id] = true; });
    var away = leaderAway(d, mine, svcs), isAway = {};
    away.forEach(function (x) { isAway[x.id] = x; });
    var many = leaderTeams().length > 1;
    var html = head(t.name, T('Who is serving in {team} each Sunday. You can only change your own department.', { team: t.name }),
      (can && !state.lpreview ? '<button class="btn main" data-act="rosters:lfill">' + H.icon(H.ICON.sparkle, 18) + T('Fill the gaps for me') + '</button>' : '') +
      (!manager() && H.isOn('messages') && S.rosterTeam().length ? '<button class="btn" data-act="rosters:askjoin" data-id="' + esc(t.id) + '">' + T('Ask for someone to join') + '</button>' : ''), wayBack());
    if (many) html += '<div class="pchips" role="group" aria-label="' + esc(T('Your departments')) + '">' + leaderTeams().map(function (x) { return '<button type="button" class="pchip' + (x.id === t.id ? ' on' : '') + '" data-act="rosters:lteam" data-id="' + esc(x.id) + '">' + esc(x.name) + '</button>'; }).join('') + '</div>';
    // Whose job is what, until they have marked a month ready once
    if (theirs && !periods().some(function (p) { return leaderTeams().some(function (x) { return (p.teams || {})[x.id] === 'ready'; }); }))
      html += '<p class="small" id="lm-first">' + esc(T('You make the {department} roster. You mark it ready; the church office publishes.', { department: t.name })) + '</p>';
    html += '<div class="ro-month" data-m="' + ym + '"><div class="ro-month-top"><button type="button" class="ro-arrow" data-act="rosters:lmonth" data-d="-1" aria-label="' + esc(T('Earlier month')) + '">' + H.icon(H.ICON.back, 18) + '</button><b>' + esc(monthName(ym)) + '</b>' +
      '<button type="button" class="ro-arrow next" data-act="rosters:lmonth" data-d="1" aria-label="' + esc(T('Later month')) + '">' + H.icon(H.ICON.back, 18) + '</button>' +
      '<span class="tag ' + (closed && !out ? 'grey' : st === 'published' ? 'ok' : 'warn') + '">' + esc(closed && !out ? T('Not open yet') : st === 'published' ? T('Published') : st === 'ready' ? T('Ready') : T('Draft')) + '</span>' +
      (canMark ? '<button class="btn soft small"' + (mark.name ? ' style="white-space:normal;text-align:left;max-width:100%"' : '') + ' data-act="rosters:lready" data-m="' + mark.months.join(',') + '" data-id="' + esc(t.id) + '">' + esc(mark.name ? T('Mark {month} ready', { month: mark.name }) : T('Mark my department ready')) + '</button>' : '') +
      (ready && mineReady && st !== 'published' ? '<button class="btn small" data-act="rosters:lunready" data-m="' + ym + '" data-id="' + esc(t.id) + '">' + T('Not ready after all') + '</button>' : '') + '</div>' +
      (theirs && !closed && st !== 'published' ? '<p class="ro-mine"><span class="tag ' + (mineReady ? 'ok' : 'warn') + '">' + esc(mineReady ? T('Marked ready') : T('Not marked ready yet')) + '</span></p>' : '') +
      (theirs ? '<p class="small ro-job">' + esc(T('You mark your department ready. The church office publishes.')) + '</p>' : '') +
      (canMark && st === 'ready' ? '<p class="small ro-job" id="lm-office-ready">' + esc(T('The church office has marked this roster ready. Mark your department ready when you are finished.')) + '</p>' : '') +
      (st !== 'published' ? '<p class="muted small">' + (mineReady ? T('Your department is marked ready. The office will publish the month when every department is ready.') : T('Nobody sees this yet, and nobody is asked until the office publishes the month.')) + '</p>'
        : early ? '<div class="btns" style="margin-top:10px"><button class="btn soft small" style="white-space:normal;text-align:left;max-width:100%" data-act="rosters:openearly" data-m="' + ym + '" data-id="' + esc(t.id) + '">' + esc(T('Start {month} early for {department}', { month: monthName(ym), department: t.name })) + '</button></div>' +
          '<p class="muted small" id="lm-early">' + T('Nobody sees it until the church office publishes.') + '</p>'
        : closed ? '<p class="muted small" id="lm-closed">' + (out ? T('This month’s roster is already out. Ask the church office if something needs to change.')
          : T('The church office hasn’t opened {month} yet, so it can’t be changed here. Ask them if something needs to change.', { month: monthName(ym) })) + '</p>'
        : can ? '' : '<p class="muted small" id="lm-out">' + T('This month’s roster is already out. Ask the church office if something needs to change.') + '</p>') + leaderStaleLines(t, stale) + leaderAwayLines(t, away) + leaderUnansweredLine(t) + '</div>';
    // What Fill the gaps for me suggests: directly under the month, where Keep these is seen
    if (state.lpreview) {
      var lname = function (id) { return poolName(t, id); }, lres = { doubles: state.ldoubles, lineups: state.llineups, gaps: state.lgaps };
      var lcf = ConflictsUI.suggestLines(lres, lname), ltm = TeamsUI.suggestLines(lres);
      html += '<div class="note info ro-filled">' + headline(preview, missing(state.lgaps)) + keepButtons(preview, 'lkeep', 'ldiscard') +
        moreDetails('<p>' + TN('{n} suggestion', '{n} suggestions', preview.length) + ' ' + T('shown with a dashed border. Check them, then keep or discard.') + '</p>' +
        (lcf.length ? '<ul class="tm-sum cf-sum">' + lcf.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') +
        (ltm.length ? '<ul class="tm-sum">' + ltm.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '')) + '</div>';
    }
    html += offers + whenPanel(t);
    html += TeamsUI.strip(t, d.full);   // the department's teams, with New team where they may
    html += otherDraftsChip(svcs, t);
    html += lateBar();
    var smsBox = smsPanel(t);
    if (!svcs.length) return html + '<p class="empty">' + T('No services in this month yet.') + '</p>' + TeamsUI.groupLink(t, d.full) + smsBox;
    html += svcs.map(function (sv) {
      var rows = plist.filter(function (p) { return runsAt(p, sv); }).map(function (p) {
        var here = mine.filter(function (a) { return a.serviceId === sv.id && a.positionId === p.id; }), extra = preview.filter(function (a) { return a.serviceId === sv.id && a.positionId === p.id; });
        var live = here.filter(function (a) { return a.status !== 'declined' && !a.trainee; }).length + extra.filter(function (a) { return !a.trainee; }).length, cells = here.map(function (a) {
          var cls = (held(a) ? 'draft' : a.status) + (isStale[a.id] ? ' stale' : '') + (isAway[a.id] ? ' drafted' : '');
          return '<button class="chip ' + cls + '" data-act="rosters:lslot" data-id="' + esc(a.id) + '">' + (isStale[a.id] ? '<span aria-hidden="true">⚠ </span><span class="sr">' + esc(T('No longer matches')) + ' </span>' : '') + esc(poolName(t, a.personId) || T('Someone')) + (a.trainee ? ' · ' + esc(T('learning')) : '') + (isAway[a.id] ? '<small class="dnote"><span aria-hidden="true">⚠ </span>' + esc(isAway[a.id].slot ? T('Away at {time}', { time: slotName(isAway[a.id].slot) }) : T('Away')) + '</small>' : '') + '</button>';
        }).join('') + extra.map(function (a) { var dm = suggestMark(d.full, a, t.id); return '<span class="chip auto' + (dm ? ' drafted' : '') + '"' + (dm ? ' title="' + esc('⚠ ' + dm.note) + '"' : '') + '>' + esc(poolName(t, a.personId)) + (a.trainee ? ' · ' + esc(T('learning')) : '') + (dm ? '<small class="dnote">⚠ ' + esc(dm.note) + '</small>' : '') + '</span>'; }).join('');
        for (var i = live; can && i < R.neededFor(p, sv); i++) cells += '<button class="chip gap" data-act="rosters:lassign" data-s="' + esc(sv.id) + '" data-p="' + esc(p.id) + '">+ ' + T('Add someone') + '</button>';
        return '<div class="lrow"><span class="lpos">' + esc(p.name) + '</span><span class="slot">' + (cells || '<span class="muted small">–</span>') + '</span></div>';
      }).join('');
      var others = S.list('assignments').filter(function (a) { return a.serviceId === sv.id && shown(a) && a.teamId && a.teamId !== t.id && R.isDraft(a); });
      var oth = others.length ? '<details class="lother"><summary>' + esc(TN('{n} scheduled position in other departments (draft)', '{n} scheduled positions in other departments (draft)', others.length)) + '</summary><div class="chip-row">' + others.map(function (a) {
        return '<span class="chip draft">' + esc(poolName(t, a.personId)) + ' · ' + esc((team(a.teamId) || {}).name || '') + '</span>';
      }).join('') + '</div></details>' : '';
      return '<section class="panel lsvc" data-s="' + esc(sv.id) + '" style="' + svcStyle(sv) + '"><h2 class="team-h"><span class="grow">' + esc(H.fmt(sv.date, true)) + ' · ' + esc(sv.time) + '</span><small class="muted">' + esc(sv.name) + '</small></h2>' + TeamsUI.dateChips(t.id, sv, d.full, { may: can }) + (rows || '<p class="hint">' + T('Nothing needed here.') + '</p>') + oth + '</section>';
    }).join('');
    return html + TeamsUI.groupLink(t, d.full) + smsBox;
  }
  /** Roster reminders by SMS (catch-up plan step 7): the team's leader records that someone on the team, with no email address, agreed to
   *  reminders by SMS – or no longer wants them. Never a number: only whether one is on their record. Folded until opened. */
  function smsSet(el, on) {
    S.setRemindPrefs(el.dataset.id, { sms: on }, { teamId: el.dataset.t, positionId: el.dataset.p }).then(function () { H.render(); H.toast(T('Saved')); }, function (e) { H.toast(e && e.message || T('Couldn’t save it. Please try again.')); });
  }
  function smsPanel(t) {
    if (!t || !H.can('rosters.recordSms', t.id)) return '';
    // who is on the team: a leader's app has the team's pool (names and roles only – no email address or number); the office has the skills
    var pool = S.get('teamPools', t.id), seen = {}, list = [];
    (pool ? pool.skills || [] : S.list('skills').filter(function (k) { var po = pos(k.positionId); return po && po.teamId === t.id; })).forEach(function (k) {
      var p = S.get('people', k.personId); if (seen[k.personId] || (p && (p.active === false || p.email))) return;
      var q = pool && (pool.people || []).filter(function (y) { return y.id === k.personId; })[0];
      seen[k.personId] = 1; list.push({ id: k.personId, name: q ? q.n : H.name(p), pos: k.positionId, noMobile: !!p && 'mobile' in p && !p.mobile });   // a leader isn't given the number, so can't tell
    });
    list.sort(function (a, b) { return a.name.localeCompare(b.name); });
    var rows = list.map(function (x) {
      var on = S.remindPrefs(x.id).sms === true;
      return '<div class="item"><span class="grow"><b>' + esc(x.name) + '</b>' + (x.noMobile ? '<small>' + esc(T('Ask the office to add their cellphone number')) + '</small>' : on ? '<small>' + esc(T('Agreed to SMS reminders')) + '</small>' : '') + '</span>' +
        (x.noMobile ? '' : '<button class="btn small" data-act="rosters:' + (on ? 'smsstop' : 'smsagree') + '" data-id="' + esc(x.id) + '" data-t="' + esc(t.id) + '" data-p="' + esc(x.pos) + '">' + (on ? T('They no longer want SMS reminders') : T('They agreed to SMS reminders')) + '</button>') + '</div>';
    });
    if (!rows.length) return '';
    return '<details class="panel sms-rec" id="sms-rec"><summary><b>' + T('SMS reminders for people without email') + '</b></summary><p class="hint">' +
      T('Reminders by SMS are only for people with no email address who agreed to them. Tell us here when someone in your department has.') + '</p><div class="list">' + rows.join('') + '</div></details>';
  }
  /** Children's ministry: the switch for other teams' drafts. Only when there is something to show; off every time the page opens. */
  function otherDraftsChip(svcs, t) {
    if (!tidyKids()) return '';
    var ids = svcs.map(function (x) { return x.id; });
    var n = S.list('assignments').filter(function (a) { return ids.indexOf(a.serviceId) >= 0 && seeable(a) && R.isDraft(a) && teamOfTurn(a) !== t.id && !(teamOfTurn(a) && H.can('rosters.lead', teamOfTurn(a))); }).length;
    if (!n && !state.others) return '';
    var tip = state.others ? T('Tap to hide other departments’ drafts again.') : T('Other departments’ drafts are hidden to keep this page tidy. Tap to show them.');
    return '<div class="pchips" role="group" aria-label="' + esc(T('Show other departments’ drafts')) + '"><button type="button" class="pchip' + (state.others ? ' on' : '') + '" id="ro-others" data-act="rosters:otherdrafts" aria-pressed="' + !!state.others +
      '" title="' + esc(tip) + '"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + (state.others ? EYE : EYE_OFF) + '"/></svg>' + T('Show other departments’ drafts') + '</button></div>' +
      '<p class="muted small" id="ro-others-tip" style="margin:-6px 0 12px">' + esc(tip) + '</p>';   // phones never show a tooltip, so the sentence is printed too
  }
  /** Who could fill a place: green (free), amber (possible – someone else is rostering them), red (can't, and why). */
  function leaderCandDialog(t, sid, pid) {
    var sv = S.get('services', sid), po = pos(pid); if (!sv || !po) return;
    var d = leaderData(t), cands = R.candidates(d.full, sv, pid, {});
    var label = { green: T('Free'), amber: T('Possible'), red: T('Can’t') };
    var rank = function (c) { return c.level === 'green' ? 0 : c.level === 'amber' ? 1 : c.ask ? 2 : 3; };   // an Okay away comes before a plain no
    var row = function (c) {
      var nm = esc(poolName(t, c.personId)), who = whoElse(c), msgBtn = '', drafts = (c.elsewhere || []).filter(function (e) { return e.draft; }), real = (c.elsewhere || []).filter(function (e) { return !e.draft; });
      if (c.level === 'amber' && c.elsewhere && c.elsewhere.length) {
        var tm = team(c.elsewhere[0].teamId), to = ((tm && tm.leaderIds) || []).filter(function (x) { return x !== (H.user() || {}).id; })[0] || (S.rosterTeam() || []).filter(function (x) { return x !== (H.user() || {}).id; })[0];
        if (to) msgBtn = '<button class="btn small" data-act="rosters:lmsg" data-s="' + esc(sid) + '" data-to="' + esc(to) + '" data-person="' + esc(c.personId) + '" data-id="' + esc(t.id) + '">' + T('Message') + '</button>';
      }
      var add = c.level !== 'red' ? '<button class="btn small' + (c.level === 'green' ? ' soft' : '') + '" data-act="rosters:lpickgo" data-s="' + esc(sid) + '" data-p="' + esc(pid) + '" data-person="' + esc(c.personId) + '" data-id="' + esc(t.id) + '"' + (c.trainee ? ' data-trainee="1"' : '') + '>' + (c.trainee ? T('Add to learn') : T('Add')) + '</button>'
        : c.ask && H.can('rosters.okay', t.id) ? '<button class="btn small" data-act="rosters:cfokay" data-s="' + esc(sid) + '" data-p="' + esc(pid) + '" data-person="' + esc(c.personId) + '" data-lead="' + esc(t.id) + '" data-n="' + esc(poolName(t, c.personId)) + '"' + (c.trainee ? ' data-trainee="1"' : '') + '>' + T('Add with an Okay…') + '</button>' : '';
      // a real turn: "Hospitality is rostering them"; a draft (no answer yet): "is on a draft for Music" – never "serving"
      var rostering = real.length ? T('{team} is rostering them', { team: whoElse({ elsewhere: real }).join(' + ') }) : '';
      var why = c.level === 'amber' ? [rostering, draftWhere(drafts, sid), c.why].filter(Boolean).join(' · ') : c.why || '';
      return '<div class="item cand ' + c.level + '"><i class="dot ' + c.level + '" aria-hidden="true"></i><span class="grow"><b>' + nm + '</b>' + (c.trainee ? ' <span class="tag grey">' + esc(T('learning')) + '</span>' : '') + '<small>' + esc(label[c.level]) + (why ? ' · ' + esc(why) : '') + (TeamsUI.inTeams(c.lineups) ? ' · ' + esc(TeamsUI.inTeams(c.lineups)) : '') + '</small></span>' + (drafts.length ? '<span class="tag warn">' + esc(T('Draft')) + '</span>' : '') + msgBtn + add + '</div>';
    };
    H.modal(H.dialogHead(T('Who could serve?'), po.name + ' · ' + H.fmt(sv.date, true) + ', ' + sv.time) + '<div class="dlg-body">' +
      (cands.length ? '<div class="list">' + cands.slice().sort(function (a, b) { return rank(a) - rank(b); }).map(row).join('') + '</div>' : '<p class="empty">' + esc(noVolunteers(po, Serving.timeLabel(sv.time))) + '</p>') + '</div>', T('Who could serve?'));
  }

  /* ---------- offers to serve (from Me → Serving) ---------- */
  function waitingOffers() { return S.find('serveOffers', function (o) { return o.status === 'waiting' && o.kind !== 'team'; }).sort(function (a, b) { return (a.createdAt || '') < (b.createdAt || '') ? -1 : 1; }); }
  function freqText(f) { return T(Serving.freqShort(f)); }
  function freqName(f) { return freqText(f).toLowerCase(); }
  /** A request to serve more often (or again) at one service of a position. */
  function oneService(o) { return o.kind === 'change' && !!o.slot && o.slot !== 'any' && !!pos(o.positionId); }
  var EVERY_WORDS = { weekly: TX('every week'), fortnightly: TX('every 2 weeks'), monthly: TX('once a month'), quarterly: TX('once a quarter'), emergency: TX('emergency only') };
  function everyWords(f) { return EVERY_WORDS[f] ? T(EVERY_WORDS[f]) : freqName(f); }
  /** "Reader · 5pm: every week (now once a month)". */
  function serviceAsk(o) {
    var po = pos(o.positionId), k = S.find('skills', function (x) { return x.personId === o.personId && x.positionId === o.positionId; })[0];
    var want = o.frequency === 'break' ? T('a break for now') : o.frequency ? everyWords(o.frequency) : T('there too, at whichever service suits');
    var serves = k && Serving.skillSlots(k, po, S.settings()).some(function (x) { return x.id === o.slot; }), now = serves ? R.freqAt(k, o.slot, H.today()) : '';
    return T('{position} · {service}: {what}', { position: po.name, service: slotName(o.slot), what: want }) + (now ? ' (' + T('now {how}', { how: now === 'break' ? T('on a break') : everyWords(now) }) + ')' : '');
  }
  /** The request with the person's name before it, for a window's heading and the log. */
  function offerWho(o) { return H.name(person(o.personId)) + (oneService(o) ? ' · ' : ' ') + offerText(o); }
  function offerText(o) {
    if (oneService(o)) return serviceAsk(o);
    var po = pos(o.positionId), where = po ? po.name + ' (' + ((team(po.teamId) || {}).name || '') + ')' : T('a position that has been removed');
    var k = S.find('skills', function (x) { return x.personId === o.personId && x.positionId === o.positionId; })[0];
    if (o.kind === 'stop') return T('would like to stop serving on {where}', { where: where });
    if (o.frequency === 'break') return T('would like a break from {where} for now (staying in the department)', { where: where });
    var at = function (t) { return t && t.length ? ' ' + T('at {times}', { times: t.map(slotName).join(', ') }) : ''; };
    if (o.kind === 'change') {   // all the services together ('any'), or an older app's whole answer (no slot)
      var is = k && k.at || k && k.pause ? Serving.shortly(k, po, S.settings(), H.today(), function (x) { return H.fmt(x, true); }) : k ? freqName(k.frequency) + at(k.times) : '';
      return T('would like to serve on {where}', { where: where }) + (o.frequency ? ' ' + freqName(o.frequency) : '') + at(o.slot ? [] : o.times) + (o.slot && !o.frequency ? ' ' + T('as well') : '') + (is ? ' (' + T('now {how}', { how: is }) + ')' : '');
    }
    return T('offers to help on {where}', { where: where }) + ', ' + freqName(o.frequency) + at(o.times);
  }
  /** Offers waiting for teams I lead (the church office sees them all under Teams). */
  function ledOffers(teamId) {
    var u = H.user();
    return waitingOffers().filter(function (o) { return o.teamId && o.personId !== u.id && (!teamId || o.teamId === teamId) && H.can('rosters.lead', o.teamId); });
  }
  /** A leader can't see people's skills; the team's own list says who is already in this role. */
  function onPool(o) {
    var pl = !manager() && o.teamId ? S.get('teamPools', o.teamId) : null;
    return !!pl && (pl.skills || []).some(function (k) { return k.personId === o.personId && k.positionId === o.positionId; });
  }
  /** A leader has someone in mind who hasn't offered: the roster team hears, speaks to them and adds them (decided 8 Dec 2026). */
  function askJoinDialog(t, positionId) {
    var ps = orderedPositions().filter(function (p) { return p.teamId === t.id; }); if (!ps.length) return;
    H.modal(H.dialogHead(T('Ask for someone to join'), t.name) + '<div class="dlg-body"><p class="note info" style="margin-top:0">' + T('The church office speaks to them first, and adds them if they say yes.') + '</p>' +
      '<label class="field req">' + T('Who do you have in mind?') + '<input id="aj-who" maxlength="80" autocomplete="off" placeholder="' + esc(T('Name and surname')) + '"></label>' +
      '<label class="field">' + T('For which role?') + '<select id="aj-p">' + ps.map(function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === positionId ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') + '</select></label>' +
      '<label class="field">' + T('A short note for the church office') + '<textarea id="aj-note" rows="2" maxlength="300"></textarea></label></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="rosters:askjoingo">' + T('Ask the church office') + '</button></div>', T('Ask for someone to join'));
    var b = document.getElementById('aj-who'); if (b) b.focus();
  }
  function renderOffers(teamId) {
    var list = teamId ? ledOffers(teamId) : waitingOffers();
    if (!list.length) return '';
    return '<section class="panel" style="margin-bottom:16px"><h2>' + T('Offers to serve') + ' <span class="tag warn">' + list.length + '</span></h2>' +
      '<p class="hint" style="margin-top:0">' + (manager() ? T('People asked from Serve or their own Me page. Yes makes the change straight away; Not now sends them a short reply.')
        : T('People asked from Serve or their own Me page. The church office answers them.')) + '</p><div class="list">' + list.map(function (o) {
        var p = person(o.personId);
        return '<div class="item offer-item">' + H.avatar(p, 32) + '<span class="grow"><b>' + esc(H.name(p) || T('Someone')) + '</b><small>' + esc(offerText(o)) + (o.note ? ' · “' + esc(o.note) + '”' : '') + ' · ' + esc(H.fmt((o.createdAt || '').slice(0, 10))) + '</small></span>' +
          (manager() || H.can('rosters.lead') ? '<span class="btns"><button class="btn small" data-act="rosters:offerno" data-id="' + esc(o.id) + '">' + T('Not now') + '</button><button class="btn small ok" data-act="rosters:offeryes" data-id="' + esc(o.id) + '">' + T('Yes') + '</button></span>' : '') + '</div>';
      }).join('') + '</div></section>';
  }

  /* ---------- serving together / apart ---------- */
  function renderTogether() {
    var gs = S.find('groups', function (g) { return g.kind === 'together' || g.kind === 'apart'; }), me = H.user();   // Serving together only: a team (kind lineup) is shown in its department
    // Keep apart is for the church office only: nobody else is shown the box, a row or Edit for one
    var mine = manager() ? gs : gs.filter(function (g) { return g.kind === 'together' && g.memberIds.indexOf(me.id) >= 0; });
    var html = head(T('Serving together'), manager() ? T('Families and friends who want to serve at the same service – and people who mustn’t serve at the same time.') : T('Families and friends who would like to serve at the same service.'),
      '<button class="btn main" data-act="rosters:group" data-kind="together">' + H.icon(H.ICON.link, 18) + (manager() ? T('Serve together') : T('Ask to serve with someone')) + '</button>' +
      (manager() ? '<button class="btn" data-act="rosters:group" data-kind="apart">' + H.icon(H.ICON.split, 18) + T('Keep apart') + '</button>' : '')) + tabs('setup');
    if (manager()) html += TogetherUI.officeCard();   // private requests waiting (js/together-ui.js)
    html += '<div' + (manager() ? ' class="grid2"' : '') + ' style="margin-bottom:16px"><div class="note info" style="margin:0"><b>' + H.icon(H.ICON.link, 16) + ' ' + T('Serve together') + '</b><br>' + T('“Always” = rostered together or not at all (e.g. a family sharing a car). “When possible” = together when it works, otherwise separately.') + '</div>' +
      (manager() ? '<div class="note warn" style="margin:0"><span><b>' + H.icon(H.ICON.split, 16) + ' ' + T('Keep apart') + '</b><br>' + T('Never rostered at the same service – e.g. parents taking turns with a baby.') + '</span></div>' : '') + '</div>';
    html += mine.length ? '<div class="list">' + mine.map(function (g) {
      return '<div class="item wrap-phone"><span class="ic" style="width:40px;height:40px;border-radius:12px;display:grid;place-items:center;background:' + (g.kind === 'together' ? '#E6EEF7;color:#1E4E8C' : '#FFF1CC;color:#7A5300') + '">' + H.icon(g.kind === 'together' ? H.ICON.link : H.ICON.split) + '</span>' +
        '<span class="grow"><b>' + esc(g.name) + '</b><span class="chip-row">' + g.memberIds.map(person).filter(Boolean).sort(byName).map(nameLink).join('') + '</span>' + (g.note ? '<small>' + esc(g.note) + '</small>' : '') + (g.kind === 'together' ? TogetherUI.askedLine(g, manager()) : '') + '</span>' +
        '<span class="tag ' + (g.kind === 'together' ? '' : 'warn') + '" style="--c:#2F6FB3">' + T(g.kind === 'apart' ? 'Keep apart' : g.strength === 'must' ? 'Always together' : 'Together when possible') + '</span>' +
        (manager() ? '<button class="btn small" data-act="rosters:group" data-id="' + g.id + '">' + T('Edit') + '</button>' : TogetherUI.groupButton(g)) + '</div>';
    }).join('') + '</div>' : '<p class="empty">' + T('You’re not in a serving group yet. Ask to serve with family or a friend, and the roster will keep you together.') + '</p>';
    return html + (manager() ? '' : TogetherUI.askLink());
  }

  /** Keep apart is opened, saved and deleted only by the church office. */
  function officeOnly(g, kind) { return !manager() && ((g && g.kind === 'apart') || kind === 'apart'); }

  function groupDialog(g, kind) {
    if (officeOnly(g, kind)) return;
    var isNew = !g; g = g || { name: '', kind: kind || 'together', strength: 'prefer', memberIds: manager() ? [] : [H.user().id], note: '' };
    var people = S.find('people', function (p) { return p.active !== false && p.familyRole !== 'child' || (p.familyRole === 'child' && S.find('skills', function (k) { return k.personId === p.id; }).length); })
      .filter(function (p) { return manager() || p.familyRole !== 'child' || g.memberIds.indexOf(p.id) >= 0; })   // a volunteer asks for adults
      .sort(function (a, b) { return H.name(a).localeCompare(H.name(b)); });
    var fams = S.list('families');
    H.modal(H.dialogHead(isNew ? (g.kind === 'apart' ? T('Keep people apart') : manager() ? T('Serve together') : T('Ask to serve with someone')) : T('Edit {name}', { name: g.name }), g.kind === 'apart' ? T('They will never be rostered at the same service.') : T('The roster will put them at the same service – not always in the same job.')) +
      '<div class="dlg-body"><input type="hidden" id="gr-id" value="' + esc(g.id || '') + '"><input type="hidden" id="gr-kind" value="' + g.kind + '">' +
      '<label class="field">' + T('Name') + '<input id="gr-name" value="' + esc(g.name) + '" placeholder="' + (g.kind === 'apart' ? T('e.g. Megan & David (baby at home)') : T('e.g. Naidoo family, or Sam & Kavi')) + '"></label>' +
      (g.kind === 'together' ? TogetherUI.strengthChoice(g) : '') +
      (manager() && fams.length ? '<label class="field">' + T('Quick add a household') + '<select class="findable" id="gr-fam"><option value="">' + T('Choose a household…') + '</option>' + fams.slice().sort(function (a, b) { return H.familyName(a).localeCompare(H.familyName(b)); }).map(function (f) { return '<option value="' + f.id + '">' + esc(H.familyName(f)) + '</option>'; }).join('') + '</select></label>' : '') +
      '<fieldset class="field" style="border:0;padding:0;margin:0"><legend style="margin-bottom:6px">' + T('Who') + '</legend><div style="max-height:240px;overflow:auto;border:1px solid var(--line);border-radius:12px;padding:4px 12px">' +
      people.map(function (p) { return '<label class="check"><input type="checkbox" class="gr-m" value="' + p.id + '"' + (g.memberIds.indexOf(p.id) >= 0 ? ' checked' : '') + '>' + esc(H.name(p)) + (p.familyRole === 'child' ? ' <span class="muted small">' + T('(teen)') + '</span>' : '') + '</label>'; }).join('') + '</div>' +
      (manager() ? '' : '<p class="hint">' + T('To serve with a child, ask the church office.') + '</p>') + '</fieldset>' +
      '<label class="field" style="margin-top:14px">' + T('Note') + '<input id="gr-note" value="' + esc(g.note || '') + '" placeholder="' + T('Why – helps whoever does the roster') + '"></label>' +
      (manager() ? '' : '<p class="hint tg-will" id="gr-will" role="status" hidden></p>') + '<p id="gr-err" class="note bad" hidden></p></div>' +
      '<div class="dlg-foot">' + (!isNew ? '<button class="btn" style="margin-right:auto" data-act="rosters:delgroup" data-id="' + g.id + '">' + T('Delete') + '</button>' : '') + '<button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="rosters:savegroup">' + T('Save') + '</button></div>', T('Serving together'));
    TogetherUI.wireWindow(isNew ? null : g);
    var famSel = document.getElementById('gr-fam');
    if (famSel) famSel.addEventListener('change', function () {
      var ids = S.find('people', function (p) { return p.familyId === famSel.value; }).map(function (p) { return p.id; });
      document.querySelectorAll('.gr-m').forEach(function (b) { if (ids.indexOf(b.value) >= 0) b.checked = true; });
      var nm = document.getElementById('gr-name'); if (!nm.value) nm.value = H.familyName(S.get('families', famSel.value));
    });
  }

  /* ---------- away dates ---------- */
  function renderAway() {
    var t = H.today(), me = H.user();
    var list = awayList().filter(function (a) { return (manager() || a.personId === me.id) && R.awayNext(a, t); }).sort(function (a, b) { return R.awayNext(a, t).from < R.awayNext(b, t).from ? -1 : 1; });
    return head(T('Days away'), T('Dates people can’t serve. Approved leave from the Leave app is included automatically.'), '<button class="btn main" data-act="rosters:addaway">' + H.icon(H.ICON.plus, 18) + T('Add days away') + '</button>') + tabs('') +
      (list.length ? '<div class="list">' + list.map(function (a) {
        var p = person(a.personId);
        var once = a.slot && !R.awayRepeats(a);   // one service only, and not a repeat: the dates, then "Away at 8am"
        return '<div class="item">' + H.avatar(p, 32) + '<span class="grow"><b>' + esc(H.name(p)) + '</b><small>' + esc((!once && awayWords(a) || H.fmt(a.from) + (a.to !== a.from ? ' – ' + H.fmt(a.to, true) : '')) + ' · ' + (once ? atService(a.slot, a.reason) : reasonText(a.reason))) + '</small></span>' +
          (a.kind === 'leave' ? (a.hideLeave ? '' : '<span class="tag" style="--c:#E8590C">' + T('From Leave') + '</span>') : (manager() || a.personId === me.id ? '<button class="icon-btn ghost" data-act="rosters:delaway" data-id="' + a.id + '" aria-label="' + T('Remove away dates') + '">' + H.icon(H.ICON.trash, 18) + '</button>' : '')) + '</div>';
      }).join('') + '</div>' : '<p class="empty">' + T('No one is away soon.') + '</p>');
  }
  /** An entry for one service only, or one that repeats, in words (R.awayText); '' for plain dates, which are shown as they always were. */
  function awayWords(a) { return a.slot || a.every ? R.awayText(a, { slotName: slotName, fmt: function (d) { return H.fmt(d, true); } }) : ''; }
  /** "Away at 8am", with what they typed after it: an entry for one service only. */
  function atService(slot, reason) { return T('Away at {time}', { time: slotName(slot) }) + String(reason || '').replace(/^Away( at [^:]*)?/, ''); }
  /** The one service someone is away from that day, '' when the whole day is (the engine, asked without a service, counts whole days only). */
  function onlyAt(d, pid, svc) { var slot = Serving.slotOf(svc); return R.awayReason(d, pid, svc.date, slot) && !R.awayReason(d, pid, svc.date) ? slot : ''; }
  /** "Away: holiday" → the word Away in the chosen language; what people typed stays as typed. */
  function reasonText(r) { var m = /^(Away|On leave)(.*)$/.exec(r || ''); return m ? T(m[1]) + m[2] : r; }

  /* ---------- my serving ---------- */
  function renderMine() {
    var me = H.user(), t = H.today();
    var mine = S.find('assignments', function (a) { var s = S.get('services', a.serviceId); return a.personId === me.id && s && s.date >= t; })
      .sort(function (a, b) { return Serving.byWhen(S.get('services', a.serviceId), S.get('services', b.serviceId)); });
    var sk = S.find('skills', function (k) { return k.personId === me.id; });
    // Pastors (and others who may see the whole roster but don't plan it) print it from here
    var html = head(T('My serving'), T('Your upcoming schedule. Please reply so the roster can be planned.'),
      canPrint() && !manager() ? '<button class="btn" data-act="rosters:print">' + H.icon(PRINTER, 18) + T('Print or download the roster') + '</button>' : '') + tabs('mine') + SwapUI.top();
    html += mine.length ? '<div class="list">' + mine.map(function (a) {
      var s = S.get('services', a.serviceId), po = pos(a.positionId);
      return '<div class="item svc-tint" data-turn="' + esc(a.id) + '" style="' + svcStyle(s) + '"><span class="grow"><b>' + esc(po.name + ' · ' + (team(po.teamId) || {}).name) + '</b><small>' + esc(H.fmt(s.date, true) + ', ' + s.time + ' · ' + s.name) + '</small></span>' +
        (R.isCancelled(s) ? '<span class="tag grey">' + T('Cancelled') + '</span>' : a.status === 'pending' ? '<button class="btn small" data-act="rosters:reply" data-id="' + a.id + '" data-s="declined">' + T('I can’t make it') + '</button>' + SwapUI.button(a, 'btn small') + '<button class="btn small ok" data-act="rosters:reply" data-id="' + a.id + '" data-s="accepted">' + T('Yes') + '</button>' :
          SwapUI.takeBack(a, 'btn small') + SwapUI.button(a, 'btn small') + '<span class="tag ' + (a.status === 'accepted' ? 'ok' : 'grey') + '">' + T(a.status === 'accepted' ? 'Accepted' : 'Said no') + '</span>') + '</div>';
    }).join('') + '</div>' : '<p class="empty">' + T('You’re not on the roster in the coming weeks.') + '</p>';
    html += '<div class="grid2" style="margin-top:16px"><section class="panel"><h2>' + T('My departments') + '</h2>' + (sk.length ? sk.map(function (k) { var po = pos(k.positionId); if (!po) return ''; return '<p style="margin:6px 0">' + esc(po.name + ' · ' + (team(po.teamId) || {}).name) + ' <span class="svc-chips">' + Serving.skillSlots(k, po, S.settings()).map(svcChip).join('') + '<span class="svc-note">' + esc(T(Serving.freqShort(k.frequency))) + '</span></span></p>'; }).join('') : '<p class="muted">' + T('Not in a department yet – speak to the church office.') + '</p>') + '</section>' +
      '<section class="panel"><h2>' + T('Serve with family or friends') + '</h2><p class="muted" style="margin-top:0">' + T('Tell us who you’d like to serve with, and the roster will keep you together.') + '</p><a class="btn" href="#/rosters/together">' + T('Serving together') + '</a> <a class="btn" href="#/rosters/away">' + T('My away dates') + '</a></section></div>';
    return html;
  }

  /* ---------- module ---------- */
  function nextGaps() {
    var s = upcoming()[0]; if (!s) return null;
    var n = 0; orderedPositions().forEach(function (p) { if (runsAt(p, s)) n += Math.max(0, R.neededFor(p, s) - S.find('assignments', function (a) { return a.serviceId === s.id && a.positionId === p.id && a.status !== 'declined' && !a.trainee; }).length); });
    return { s: s, n: n };
  }
  // Roster reminders (js/remind.js; Store.remindTick): this person's own reminders into their own Messages, the "still to answer" message
  // for a team's leaders, and the robot's copy of addresses kept in step. Nothing while reminders are off (Settings → Reminders).
  var remindIv = null;
  function remindTick() {
    if (!H.isOn('messages') || (S.offline && S.offline())) return;
    try { S.remindTick(I18n.get()); } catch (e) { console.error('reminders', e); }
    // Pastoral care (js/visits.js): this person's own care reminders and timetable; for the team, what is past its date (once a day)
    try { if (S.careTick) { S.careTick(I18n.get()); S.careSweep(); } } catch (e) { console.error('care reminders', e); }
  }
  var MOD; H.register(MOD = {
    id: 'rosters', name: 'Rosters', desc: 'Who serves when – families kept together', icon: H.ICON.rosters, tint: '#2F6FB3',
    signedIn: function () { setTimeout(remindTick, 4000); if (!remindIv) remindIv = setInterval(function () { S.awake(remindTick); }, 15 * 60000); },
    beforeRender: function () { keepPlace(); if (!/^#\/rosters\/make/.test(location.hash)) mk.open = {}; if (!/^#\/rosters\/setup/.test(location.hash)) state.dept = state.deptAt = ''; if (!onPage()) { state.others = false; state.week = null; state.started = ''; } else if (!draftsOn() && H.can('*')) setTimeout(byItself, 0); },   // Children's ministry: other teams' drafts are hidden again each time the page opens
    after: function () { putBack(); showMark(); },   // a redraw while something is still marked in the grid (showAt)
    offMenu: function () { return !manager() && H.isOn('me') && !H.can('rosters.lead') && !setsDates(); },   // members (and Pastors who only look) find their serving under Me
    stat: function (u) {
      if (manager()) { var g = nextGaps(); return g ? (g.n ? TN('{n} gap on {date}', '{n} gaps on {date}', g.n, { date: H.fmt(g.s.date) }) : T('All filled for {date}', { date: H.fmt(g.s.date) })) : T('No services planned'); }
      var p = S.find('assignments', function (a) { var sv = S.get('services', a.serviceId); return a.personId === u.id && a.status === 'pending' && !R.isDraft(a) && !R.isCancelled(sv); }).length;   // a draft can't be answered: nobody has been asked yet
      return p ? TN('{n} request to reply to', '{n} requests to reply to', p) : T('Your serving');
    },
    todos: function (u) {
      var out = [], mine = S.find('assignments', function (a) { var s = S.get('services', a.serviceId); return a.personId === u.id && a.status === 'pending' && !R.isDraft(a) && s && s.date >= H.today() && !R.isCancelled(s); });   // never a draft: it can't be answered yet
      if (mine.length) out.push({ text: TN('Reply to {n} serving request', 'Reply to {n} serving requests', mine.length), href: H.isOn('me') ? '#/me/serve' : '#/rosters/mine' });
      var asks = myAsks(); if (asks.length) out.push({ text: T('Are you away between {dates}? Tell the church office', { dates: askDates(asks[0]) }), href: H.isOn('me') ? '#/me/serve' : '#/rosters/away' });
      var cover = S.find('serveSwaps', function (x) { var sv = S.get('services', x.serviceId); return !x.swap && swapFor(x) && x.status === 'asked' && sv && sv.date >= H.today(); });
      if (cover.length) out.push({ text: TN('{n} person asks if you can take their place', '{n} people ask if you can take their place', cover.length), href: H.isOn('me') ? '#/me/serve' : '#/messages' });
      out = out.concat(SwapUI.todos());   // asked to swap dates; the church office: two people to keep apart (js/swap-ui.js)
      var w = manager() ? waitingOffers().length : H.can('rosters.lead') ? ledOffers().length : 0;
      if (w) out.push({ text: TN('{n} person has offered to serve – answer them', '{n} people have offered to serve – answer them', w), href: manager() ? '#/rosters/teams' : '#/rosters/team' });
      if (manager()) { var g = nextGaps(); if (g && g.n) out.push({ text: TN('Fill {n} gap on the roster for {date}', 'Fill {n} gaps on the roster for {date}', g.n, { date: H.fmt(g.s.date) }), href: '#/rosters' }); }
      var oc = ConflictsUI.todo(); if (oc) out.push(oc);   // people who may be overcommitted (office and department leaders; counts only)
      var tg = TogetherUI.todo(); if (tg) out.push(tg);   // a private request about serving waits (the church office only; names nobody)
      out.forEach(function (t) { if (t.href === '#/me/serve') t.tag = 'Me'; });   // named for the page it opens: a volunteer has no Rosters
      // A department's leader has marked it ready, in a month still a draft (the months and departments are on the roster team's phones already)
      if (manager() && draftsOn()) {
        var told = {}, thisMonth = R.monthOf(H.today());
        periods().filter(function (p) { return p.state === 'draft' && p.id >= thisMonth; }).sort(function (a, b) { return a.id < b.id ? -1 : 1; }).forEach(function (p) {
          R.teamStates(p, S.list('teams')).forEach(function (x) {
            if (x.state !== 'ready' || told[x.teamId]) return;
            told[x.teamId] = true;
            out.push({ text: T('{department} is ready to check', { department: (team(x.teamId) || {}).name || '' }), href: '#/rosters/open/' + p.id });
          });
        });
      }
      // Someone stopped, dropped a service or took a break: what was cleared and what stays (js/notes.js unmatched; the office only)
      if (manager()) S.unmatchedNotes().slice(0, 5).forEach(function (m) { out.push({ text: m.body, href: m.about === 'stopped' ? '#/rosters/teams' : '#/rosters' }); });
      return out;
    },
    homeCard: awayCard,
    render: function (p) {
      scheduleDue(); S.standInTidy();
      var v = p[0] || (manager() ? '' : H.can('rosters.lead') ? 'team' : setsDates() ? 'dates' : 'mine');
      if (v === 'dates' && setsDates()) return renderDates();
      if (v === 'team' && (manager() || H.can('rosters.lead'))) { if (p[1]) state.lt = decodeURIComponent(p[1]); return renderTeamRoster(); }
      if (v === 'teams' && volunteerViewer()) return renderTeams();
      if (v === 'setup' && canSetup()) return renderSetup(p[1] ? decodeURIComponent(p[1]) : '');
      if (v === 'services' && manager()) return p[1] ? renderService(decodeURIComponent(p[1])) : renderServices();
      if (v === 'together') return renderTogether();
      if (v === 'open' && manager()) { state.preview = null; showMonth(p[1] || ''); H.go('rosters'); return ''; }
      if (v === 'make' && manager()) return renderMake();
      // Everyone's own serving lives on Me → Serving (one place): the old addresses open it
      var meOn = H.isOn('me');
      if (v === 'away') { if (!manager() && meOn) { H.go('me/away'); return ''; } return renderAway(); }
      if ((v === 'mine' || !manager()) && meOn) { H.go('me/serve'); return ''; }
      if (v === 'mine' || !manager()) return renderMine();
      return renderMatrix();
    },
    actions: Object.assign({
      setupdepts: function () {
        var add = starterSet();
        if (!manager() || !add.positions.length) return;
        H.busy(T('Adding the departments…'), function () {
          var counts = starterCounts(add), line = T(add.teams.length ? '{d} and {p} added' : '{p} added', counts);
          // One Undo for the whole set. A position someone is on by then stays, with its department.
          HistoryUI.together(line, function () {
            add.teams.forEach(function (t) { S.put('teams', t); });
            add.positions.forEach(function (p) { S.put('positions', p); });
          }, function (e) {
            var mine = function (k) { return function (x) { return x[k] === e.rid; }; };
            if (e.c === 'positions') return ['skills', 'assignments', 'serveOffers'].some(function (c) { return S.find(c, mine('positionId')).length > 0; });
            var t = team(e.rid);
            return S.find('positions', mine('teamId')).length > 0 || !!(t && (t.leaderIds || []).length);
          });
          S.audit('Set up the church’s departments: ' + add.teams.length + ' departments and ' + add.positions.length + ' positions added', 'teams');
          H.render();
        });
      },
      move: function (el) { state.start += +el.dataset.d; movedGrid(); state.pin = ''; H.render(); },
      step: function (el) {
        state.cols = Math.max(1, Math.min(16, inView().length + +el.dataset.d)); state.view = 'n'; keepGrid(); H.render();
        setTimeout(function () { var m = document.querySelector('details.ro-view'); if (m) m.open = true; }, 0);   // − and + are tapped more than once
      },
      view: function (el) { state.view = el.dataset.v; keepGrid(); H.render(); },
      showmonth: function (el) { showMonth(el.dataset.m); H.render(); },
      /** A summary line: to its scheduled position (data-id, or data-person at data-s) or its empty place (data-s, data-p). */
      tochip: function (el) {
        var d = el.dataset, sid = d.s;
        showAt(sid, function () {
          if (d.p) return inGrid('.chip.gap', { s: sid, p: d.p });
          var a = d.id ? { id: d.id } : S.find('assignments', function (x) { return x.serviceId === sid && x.personId === d.person; })[0];
          var chip = a && inGrid('.chip[data-act="rosters:slot"]', { id: a.id });
          return chip || document.querySelector('.matrix thead th[data-s="' + sid + '"]') || document.getElementById('ro-wrap');
        });
      },
      todept: function (el) { var id = el.dataset.id; showAt('', function () { var row = inGrid('tr.team-row', { team: id }); return row && (row.querySelector('th') || row); }); },
      hideslot: function (el) { if (state.hidden.indexOf(el.dataset.v) < 0) state.hidden.push(el.dataset.v); H.render(); },
      showslot: function (el) { var v = el.dataset.v; state.hidden = v ? state.hidden.filter(function (x) { return x !== v; }) : []; H.render(); },
      teamslot: function (el) { state.teamSlot = el.dataset.s || ''; H.render(); },
      teamby: function (el) {
        var t = team(el.dataset.id), v = el.dataset.v === 'leaders' ? 'leaders' : 'office'; if (!t || !H.can('rosters.appoint', t.id)) return;
        if (v !== (t.rosteredBy === 'leaders' ? 'leaders' : 'office')) rosteredDialog(t, v);
      },
      teambygo: function (el) {
        var t = team(el.dataset.id); if (!t || !H.can('rosters.appoint', t.id)) return H.closeModal();
        S.setTeamLeaders(t.id, t.leaderIds || [], el.dataset.v); H.closeModal(); H.render();
      },
      leaderadd: function (el) { var t = team(el.dataset.id); if (t && H.can('rosters.appoint', t.id)) leaderDialog(t, !!el.dataset.hand); },
      leaderaddgo: function (el) {
        var t = team(el.dataset.id), who = (document.getElementById('ld-who') || {}).value; if (!t || !who) return;
        handOverConfirm(t, who);
      },
      /** One action, one save: the leader is added and Department leaders is set together (Store.setTeamLeaders writes both at once). */
      leadergo: function (el) {
        var t = team(el.dataset.id), who = el.dataset.person; if (!t || !who || !H.can('rosters.appoint', t.id)) return H.closeModal();
        var ids = (t.leaderIds || []).filter(function (x) { return x !== who; }).concat([who]);
        var ok = S.setTeamLeaders(t.id, ids, 'leaders');
        H.closeModal(); H.render();
        H.toast(ok ? T('{name} can now make the {department} roster', { name: H.name(person(who)), department: t.name }) : T('That didn’t work – please try again'), !ok);
      },
      leaderdrop: function (el) {
        var t = team(el.dataset.id); if (t && H.can('rosters.appoint', t.id) && person(el.dataset.person)) leaderDropDialog(t, el.dataset.person);
      },
      leaderdropgo: function (el) {
        var t = team(el.dataset.id); if (!t || !H.can('rosters.appoint', t.id)) return H.closeModal();
        S.setTeamLeaders(t.id, (t.leaderIds || []).filter(function (x) { return x !== el.dataset.person; })); H.closeModal(); H.render();
      },
      rhythm: function () { rhythmDialog(); },
      rhythmsave: function () {
        var err = document.getElementById('rs-err'), c = rhythmChosen();
        if (!c) { err.textContent = T('Choose a number from 1 to 28.'); err.hidden = false; return; }
        var now = R.dueSettings(config()), same = c.rosterEvery === now.every && c.dueDay === now.day && c.promptDays === now.before;
        Promise.resolve(same ? null : S.setRosterDue({ every: c.rosterEvery, day: c.dueDay, before: c.promptDays })).then(function () { H.closeModal(); H.render(); H.toast(T('Saved')); }, refusedToast);
      },
      lateedits: function (el) {
        Promise.resolve(S.setLeaderLateEdits(!!el.checked)).then(function () { H.render(); H.toast(T('Saved')); }, function (e) { H.render(); refusedToast(e); });
      },
      prepareask: function () { prepareDialog(); },
      prepare: function (el) {
        if (el) el.disabled = true;
        Promise.resolve(S.backfillAssignmentState()).then(function (r) { H.closeModal(); H.render(); H.toast(TN('{n} scheduled position prepared', '{n} scheduled positions prepared', (r && r.count) || 0)); }, refusedToast);
      },
      lteam: function (el) { state.lt = el.dataset.id; state.lpreview = null; H.render(); },
      lmonth: function (el) {
        var cur = leaderMonth(leaderTeam()), n = +el.dataset.d;
        state.lm = R.monthOf(addMonths(cur + '-01', n)); state.lpreview = null; H.render();
        if (S.rosterOnPages() && state.lm < R.monthOf(H.today())) S.rosterMonthOf((leaderTeam() || {}).id, state.lm).then(function (ok) { if (ok) H.render(); });   // an earlier month isn't on this phone whole
      },
      openearly: function (el) {
        var ym = el.dataset.m, t = team(el.dataset.id); if (!t) return; el.disabled = true;
        S.openEarly(ym, t.id).then(function () { state.lm = ym; H.render(); H.toast(T('{month} is open for {department}. Nobody sees it until the church office publishes.', { month: monthName(ym), department: t.name })); },
          function (e) { el.disabled = false; refusedToast(e); });
      },
      otherdrafts: function () { state.others = !state.others; H.render(); },
      lstale: function (el) {
        var chip = document.querySelector('.lsvc .chip[data-id="' + el.dataset.id + '"]'); if (!chip) return;
        chip.scrollIntoView({ block: 'center' }); chip.focus({ preventScroll: true });
      },
      lfill: function (el) { var t = leaderTeam(); if (t) withBack(t, el, function () {
        var all = S.list('services').filter(function (x) { return !R.isCancelled(x); }), ym = leaderMonth(t);
        var ids = all.filter(function (x) { return R.monthOf(x.date) === ym && x.date >= H.today(); }).map(function (x) { return x.id; });
        var res = R.autoFill(leaderData(t).own, ids, {});
        state.lm = ym; state.lpreview = res.assignments; state.ldoubles = res.doubles || []; state.llineups = res.lineups || []; state.lgaps = res.gaps || []; H.render();   // the page stays on this month while they look
        var bar = document.querySelector('main .ro-filled'); if (bar) bar.scrollIntoView({ block: 'center' });
        H.toast(res.assignments.length ? TN('{n} suggestion ready – check and keep it', '{n} suggestions ready – check and keep them', res.assignments.length) : T('Nothing more can be filled automatically'));
      }); },
      lkeep: function () {
        if (S.offline()) { H.toast(T('You’re offline – this can only be changed once you’re back online.'), true); return; }   // before anything: the suggestions stay on the page
        var kept = (state.lpreview || []).map(function (a) { return S.put('assignments', keepTurn(a, 'auto')); });
        S.audit('Kept ' + kept.length + ' roster suggestions for a team', 'assignments');
        state.lpreview = null; var asked = askedNow(kept), r = tell(kept, 'ask'); H.render();
        H.toast(keptLine(filled(kept), asked, r));
      },
      ldiscard: function () { state.lpreview = null; H.render(); },
      lassign: function (el) { var t = leaderTeam(); if (t) withBack(t, el, function () { leaderCandDialog(t, el.dataset.s, el.dataset.p); }); },
      lpickgo: function (el) {
        var t = team(el.dataset.id); if (!t) return;
        var turn = { serviceId: el.dataset.s, positionId: el.dataset.p, personId: el.dataset.person, status: 'pending', source: 'manual', reason: '' };
        if (el.dataset.trainee) turn.trainee = true;
        var added = S.put('assignments', turn, 'Added to roster');
        var told = toldText(tell([added], 'ask')); H.closeModal(); H.render();
        H.toast(T('Added {name}', { name: poolName(t, el.dataset.person) }) + (told ? ' · ' + told : ''));
      },
      lslot: function (el) {
        var a = S.get('assignments', el.dataset.id), t = leaderTeam(); if (!a || !t) return;
        var can = H.can('rosters.leaderEdit', t.id, monthOfTurn(a), a);
        H.modal(H.dialogHead(poolName(t, a.personId), turnText(a)) + '<div class="dlg-body"><p>' + (held(a) ? T('Draft – nobody has been asked yet.') : T({ accepted: 'Accepted', pending: 'Waiting for a reply', declined: 'Said no' }[a.status] || a.status)) + '</p>' + chainView(swapOf(a.id)) + '</div>' +
          '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Close') + '</button>' + (can ? '<button class="btn" data-act="rosters:lremove" data-id="' + esc(a.id) + '">' + T('Remove person') + '</button>' : '') + '</div>', T('Scheduled position'));
      },
      lremove: function (el) {
        var a = S.get('assignments', el.dataset.id); if (!a) return;
        var r = untell(a); S.remove('assignments', a.id, 'Removed from roster'); H.closeModal(); H.render();
        H.toast(T('Taken off the roster') + untoldText(r, person(a.personId)));
      },
      lmsg: function (el) {
        var me = H.user(), sv = S.get('services', el.dataset.s), t = team(el.dataset.id); if (!me || !sv || !H.isOn('messages')) return;
        var nm = poolName(t || { id: '' }, el.dataset.person);
        var m = Msg.rosterNote('lead', [el.dataset.to], [sv.id], me, T('Can we share {name}?', { name: nm }), T('{name} is on your roster for {date}. Could {team} have them too? Please reply here.', { name: nm, date: H.fmt(sv.date, true), team: t ? t.name : '' }));
        if (m.error) { H.toast(T('That didn’t work – please try again')); return; }
        S.put('messages', m, 'Asked another team’s leader about someone both rosters'); H.toast(T('Message sent'));
      },
      lready: function (el) {   // one month, or every month of the open roster that isn't marked yet: each keeps its own record, and one that fails never stops the others
        var t = el.dataset.id, months = el.dataset.m.split(','), failed = [], first = null; if (el.disabled) return; el.disabled = true;
        Promise.all(months.map(function (ym) { return S.markRosterTeam(ym, t, 'ready').catch(function (e) { failed.push(ym); first = first || e; }); })).then(function () {
          H.render();
          if (!failed.length) return H.toast(months.length > 1 ? T('{month} is marked ready', { month: blockName(months) }) : T('Your department is marked ready'));
          if (months.length < 2 || (first && first.message === 'view only')) return refusedToast(first);
          var names = { months: failed.sort().map(monthName).join(', ') };
          H.toast(failed.length < months.length ? T('Not marked ready: {months}. The other months are marked ready.', names) : T('Not marked ready: {months}. Please try again.', names), true);
        });
      },
      lunready: function (el) { var t = el.dataset.id, ym = el.dataset.m; S.markRosterTeam(ym, t, 'draft').then(function () { H.render(); }, refusedToast); },
      teammerge: function (el) { mergeDialog(team(el.dataset.id)); },
      teammergego: function (el) {
        var from = team(el.dataset.id), to = team(document.getElementById('tm-to').value); if (!from || !to || from.id === to.id) return;
        var m = Serving.mergeTeam(from.id, to.id, S.list('positions'), S.list('skills'), S.list('assignments'), S.list('groups'), S.list('teams'));
        H.busy(T('Joining the departments…'), function () {
          m.positions.forEach(function (p) { S.put('positions', p); });
          m.groups.forEach(function (g) { S.put('groups', g); });   // the department's teams move with it (teams-design.md 2.6)
          if (m.lineupNames) S.put('teams', Object.assign({}, to, { lineupNames: m.lineupNames, lineupLeads: m.lineupLeads }));
          // Coming turns say which team they are for: the one their role is in now
          S.find('assignments', function (a) { var sv = S.get('services', a.serviceId); return a.teamId === from.id && sv && sv.date >= H.today() && !m.assignments.some(function (x) { return x.id === a.id; }); }).forEach(function (a) { S.put('assignments', a); });
          m.skills.forEach(function (k) { S.put('skills', k); });
          m.assignments.forEach(function (a) { S.put('assignments', a); });
          m.removeSkills.forEach(function (id) { S.remove('skills', id); });
          m.removePositions.forEach(function (id) { S.remove('positions', id); });
          S.remove('teams', from.id, 'Joined the department ' + from.name + ' to ' + to.name);
          H.closeModal(); H.render(); H.toast(T('{from} is now part of {to}', { from: from.name, to: to.name }));
        });
      },
      teamdel: function (el) {
        var t = team(el.dataset.id); if (!t || S.find('positions', function (p) { return p.teamId === t.id; }).length) return;
        if (!H.confirmBtn(el, T('Tap again to delete'))) return;
        S.remove('teams', t.id, 'Deleted the department ' + t.name); H.closeModal(); H.render();
      },
      rename: function (el) {
        if (!manager()) return;
        var kind = el.dataset.kind === 'position' ? 'position' : 'department', rec = kind === 'position' ? pos(el.dataset.id) : team(el.dataset.id);
        if (rec) renameDialog(kind, rec);
      },
      renamego: function (el) {
        if (!manager()) return;
        var kind = el.dataset.kind === 'position' ? 'position' : 'department', rec = kind === 'position' ? pos(el.dataset.id) : team(el.dataset.id), box = document.getElementById('rn-name');
        if (!rec || !box) return;
        var r = Serving.rename(kind, rec, box.value, kind === 'position' ? S.list('positions') : S.list('teams'));
        if (r.error) { renameDialog(kind, rec, box.value, r.error); var b = document.getElementById('rn-name'); if (b) b.focus(); return; }   // nothing is saved
        S.put(kind === 'position' ? 'positions' : 'teams', r.record, 'Renamed the ' + kind + ' ' + rec.name + ' to ' + r.record.name);
        H.closeModal(); H.render(); H.toast(T('Renamed to {name}', { name: r.record.name }));
      },
      /** Fill all of {month}: the roster the summary names while it is being made; on a published one, the services in view. */
      autofill: function () {
        var months = fillMonths(openMonth(inView()));
        if (months.length) suggest(fillServices(months), { scope: 'months', months: months });
        else suggest(inView().filter(function (s) { return s.date >= H.today() && !R.isCancelled(s); }), { scope: 'view' });
      },
      /** One week at a time (data-w: that week, by its Monday); never outside the roster being made. */
      weekfill: function (el) {
        var w = el.dataset.w, on = w && (state.preview ? state.preview.about : state.week), months = (on && on.months || fillMonths(openMonth(inView()))).filter(making);
        w = w || nextWeek(months, '');   // from the button at the top: the first week with an empty place
        var list = w ? fillServices(months, w) : [];
        if (list.length) suggest(list, { scope: 'week', months: months, week: w });
        else { state.week = null; H.render(); if (months.length) H.toast(T('Every place in {months} is filled.', { months: blockName(months) })); }
      },
      weekstop: function () { state.week = null; H.render(); },
      /** The same dates as the suggestions on the screen, with emergency-only volunteers as well. */
      emergencyfill: function () {
        var p = state.preview; if (!p) return;
        state.preview = fill(p.ids, true, p.dropped, p.about);
        H.render(); suggestedToast();
      },
      startdraft: function (el) { var ym = el.dataset.m; state.started = ym; setBlock(ym, 'draft').then(function (r) { H.render(); H.toast(T('{month} is now a draft. Nobody is told until you publish.', { month: blockName(r.months) })); }, refusedToast); },
      monthready: function (el) { var ym = el.dataset.m; setBlock(ym, 'ready').then(function (r) { H.render(); H.toast(T('{month} is marked ready', { month: blockName(r.months) })); }, refusedToast); },
      greenlight: function (el) { greenLightDialog(el.dataset.m); },
      publishgo: function (el) {
        if (el.disabled) return; el.disabled = true;
        // The months the card and the window name – never another month of the same quarter that is at its own stage
        var months = openTogether(el.dataset.m), plan = publishPlan(months), ids = plan.turns.map(function (a) { return a.id; });
        months.reduce(function (p, m) { return p.then(function () { return S.publishRosterMonth(m); }); }, Promise.resolve()).then(function () {   // every month, then one message for each person (tell groups by person)
          var turns = ids.map(function (id) { return S.get('assignments', id); }).filter(function (a) { return a && !toldAlready(a); }), me = H.user(), r = askAll(turns), late = false;
          // The window waits for the database's answers, but not for ever: whoever has no answer by then stays on the list until it comes
          return Promise.race([r.done, new Promise(function (go) { setTimeout(function () { late = true; go(); }, 20000); })]).then(function () {
            if (!me || !still(me)) return;
            state.pin = ''; state.week = null; state.preview = null; if (document.getElementById('ro-wrap')) state.moved = true;   // the grid stays on what was just published
            H.render(); publishedDialog(months, r.sent, plan.missed, r.failed);
            if (late) r.done.then(function () { H.render(); });
          });
        }, function (e) {   // stopped half-way: places that did go out have asked nobody yet, and say so for whoever publishes next
          markAsked(ids, false);
          ids.forEach(function (id) { var a = S.get('assignments', id); if (a && a.status === 'pending' && !held(a) && H.isOn('messages')) lateAdd('ask', a); });
          el.disabled = false; refusedToast(e);
        });
      },
      /** After publishing: to the roster just published, at the first place someone has said no to (if anyone has). */
      pubcant: function (el) {
        var months = el.dataset.m.split(','), today = H.today();
        var no = S.find('assignments', function (a) { var s = a.status === 'declined' && S.get('services', a.serviceId); return !!s && s.date >= today && !R.isCancelled(s) && months.indexOf(R.monthOf(s.date)) >= 0; })
          .sort(function (a, b) { return Serving.byWhen(S.get('services', a.serviceId), S.get('services', b.serviceId)); });
        H.closeModal(); showMonth(months[0]); toRoster();
        if (no.length) showAt(no[0].serviceId, function () { return inGrid('.chip[data-act="rosters:slot"]', { id: no[0].id }); });
        else H.toast(T('Nobody has said they can’t make it yet. When someone does, it shows on the roster as Said no.'));
      },
      pubopen: function (el) { H.closeModal(); showMonth(el.dataset.m); toRoster(); },
      pubstart: function (el) {
        var ym = el.dataset.m; H.closeModal();
        setBlock(ym, 'draft').then(function (r) { showMonth(ym); toRoster(); H.toast(T('{month} is now a draft. Nobody is told until you publish.', { month: blockName(r.months) })); }, refusedToast);
      },
      /* ---- Make a roster ---- */
      mklearn: function (el) {
        if (!manager() || el.getAttribute('aria-pressed') === 'true') return;
        S.setLearning(el.dataset.person, el.dataset.p, el.dataset.on === '1').then(function () { H.render(); H.toast(T('Saved')); }, refusedToast);
      },
      mkask: function () { if (manager()) mkAskDialog(''); },
      mkaskone: function () { if (manager()) { mk.pick = ''; mkAskDialog(mk.pick, true); } },
      mkaskdept: function (el) { if (manager()) { mk.pick = el.dataset.t; mkAskDialog(mk.pick, true); } },
      mkaskgo: function (el) {
        var teamId = el.dataset.t || '', due = askDue(), me = H.user(); if (!manager() || !due || el.disabled) return;
        var w = mkWho(teamId, due.to);
        if (!w.use.length || mkAsked(teamId, due, w.use).length) { H.closeModal(); H.render(); return; }
        el.disabled = true;
        var q = S.askAway(teamId, due, w.use, Msg.nameOf(me));   // the ask is saved first, then the message
        if (!q) { H.closeModal(); H.toast(T('That didn’t work – please try again'), true); return; }
        var n = askNote(q, w.use);
        H.closeModal(); H.render(); H.toast(n ? TN('{n} person told in Messages', '{n} people told in Messages', n) : T('Messages are switched off (Settings → Apps)'));
      },
      mkskip: function () {
        mk.open.away = false; mk.open.fill = true; H.render();
        // (the app keeps folds open across a redraw, so these two are set on the page as well)
        var fold = function (id) { return document.querySelector('details.mk-d[data-mk="' + id + '"]'); }, away = fold('away'), fill = fold('fill');
        if (away) away.open = false;
        if (fill) { fill.open = true; fill.querySelector('summary').focus(); fill.scrollIntoView({ block: 'center' }); }
      },
      /** Start a draft for one roster's months, then to the Roster tab on it. */
      mkstart: function (el) {
        var months = startChoices().filter(function (m) { return m[0] === el.dataset.m; })[0]; if (!manager() || !months || el.disabled) return;
        el.disabled = true;
        (openTogether(months[0]).length === months.length ? setBlock(months[0], 'draft') : Promise.all(months.map(function (m) { return S.setRosterMonth(m, 'draft'); }))).then(function () {
          showMonth(months[0]); H.go('rosters'); H.toast(T('{month} is now a draft. Nobody is told until you publish.', { month: blockName(months) }));
        }, function (e) { el.disabled = false; refusedToast(e); });
      },
      sendupdates: function (el) { lateSend(el.dataset.m); },
      /** An "i", or a line that opens: what it explains, under the line. */
      why: function (el) {
        var k = el.dataset.k, box = document.getElementById('ro-why-' + k), open = !whyOpen[k]; if (!box) return;
        whyOpen[k] = open; box.hidden = !open; el.setAttribute('aria-expanded', String(open));
      },
      latelist: function (el) {
        var ym = el.dataset.m; lateOpen[ym] = !!el.dataset.open; H.render();
        var again = document.querySelector('[data-act="rosters:latelist"][data-m="' + ym + '"]'); if (again) again.focus({ preventScroll: true });
      },
      keepquiet: function (el) { if (!quietAsk(el.dataset.m)) quietDrop(el.dataset.m); },
      quietgo: function (el) { quietDrop(el.dataset.m); },
      /** Everything in the preview, also what is off the screen. A whole month is well over a hundred places: the app says it is saving and to
       *  keep the page open, as each place is a save of its own. The page isn't redrawn while a window is open or the cursor is in a box, so
       *  someone else may have published these dates unseen: then the first tap only shows the warning, also when only a further month
       *  of them was published since the last one. */
      keep: function () {
        var p = state.preview; if (!p || p.saving) return;   // saving: Enter pressed again while a whole month is being saved
        if (S.offline()) { H.toast(T('You’re offline – this can only be changed once you’re back online.'), true); return; }   // before anything: the suggestions stay on the page
        if (liveMonths(p).some(function (m) { return (p.warned || []).indexOf(m) < 0; })) { H.render(); H.toast(T('This roster is already published. Volunteers will see the change at once.')); return; }
        var save = function () {
          var kept = p.assignments.map(function (a) { return S.put('assignments', keepTurn(a, a.source || 'auto')); }), about = p.about, more = '';
          S.audit('Kept ' + p.assignments.length + (p.emergency ? ' emergency' : '') + ' roster suggestions', 'assignments');
          state.preview = null; var asked = askedNow(kept), r = tell(kept, 'ask');
          if (about.scope === 'week') {
            state.week = nextWeek(about.months, about.week) ? { months: about.months, week: about.week } : null;
            if (!state.week) more = ' ' + T('That was the last week to fill in {months}.', { months: blockName(about.months) });
          }
          H.render(); return keptLine(filled(kept), asked, r) + more;
        }, said = '';
        if (p.assignments.length > 30) { p.saving = true; H.busy(T('Saving…'), function () { said = save(); }).then(function () { H.toast(said); }, function () { p.saving = false; }); } else H.toast(save());
      },
      discard: function () { state.preview = null; H.render(); },
      print: function () { if (canPrint()) printDialog(); },
      printweeks: function (el) { var pr = state.print; if (!pr) return; pr.weeks = +el.dataset.w; printParts(); },
      printshape: function (el) { var pr = state.print; if (!pr) return; pr.orientation = el.dataset.v; printParts(); },
      printsheet: function (el) {
        var pr = state.print; if (!pr) return;
        var o = printOpts(), all = R.printChoices(printData(), o.from, o.to).map(function (c) { return c.key; }), k = el.dataset.k;
        var cur = pr.sheets ? pr.sheets.filter(function (x) { return all.indexOf(x) >= 0; }) : all.slice();
        cur = cur.indexOf(k) >= 0 ? cur.filter(function (x) { return x !== k; }) : cur.concat([k]);
        pr.sheets = cur.length === all.length ? null : cur;
        printParts();
      },
      printdrafts: function () { var pr = state.print; if (!pr) return; pr.drafts = !pr.drafts; printParts(); },
      pagescheck: function (el) { pagesDone(el, S.rosterPagesCheck(true), T('Checked: the roster pages are up to date.')); },
      pagesoff: function (el) { if (H.confirmBtn(el, T('Tap again to use the old way'))) pagesDone(el, S.rosterPagesOff(true), ''); },
      pageson: function (el) { pagesDone(el, S.rosterPagesOff(false), T('The roster pages are on again.')); },
      printpdf: function () { downloadRoster(); },
      printgo: function () { printRoster(); },
      slot: function (el) {
        var a = S.get('assignments', el.dataset.id) || (state.preview && state.preview.assignments.filter(function (x) { return x.id === el.dataset.id; })[0]);
        if (a) slotDialog(a);
      },
      dropsug: function (el) {
        state.preview.assignments = state.preview.assignments.filter(function (x) { if (x.id !== el.dataset.id) return true; state.preview.dropped[dropKey(x)] = true; return false; });
        H.closeModal(); H.render();
      },
      status: function (el) { var a = S.get('assignments', el.dataset.id); a.status = el.dataset.s; S.put('assignments', a, 'Roster status changed'); H.closeModal(); holdSteady(); H.render(); },
      remove: function (el) {
        if (!H.confirmBtn(el, T('Tap again to remove'))) return;
        var a = S.get('assignments', el.dataset.id), r = untell(a);
        S.remove('assignments', el.dataset.id, 'Removed from roster'); H.closeModal(); holdSteady(); H.render();
        if (a) H.toast(T('Taken off the roster') + untoldText(r, person(a.personId)));
      },
      change: function (el) { var a = S.get('assignments', el.dataset.id); if (a) assignDialog(a.serviceId, a.positionId, false, a.id); },
      assign: function (el) { assignDialog(el.dataset.s, el.dataset.p, false); },
      communion: function (el) { communionDialog(el.dataset.s); },
      cancelsvc: function (el) { cancelDialog(el.dataset.s); },
      cancelsave: cancelSave,
      adddates: function (el) { if (setsDates()) addDatesDialog(el.dataset.k || 'weekly'); },
      svn: function (el) {
        [].forEach.call(el.parentNode.children, function (b) { b.classList.toggle('on', b === el); b.setAttribute('aria-pressed', b === el); });
        willAdd();
      },
      addsvc: addWeekly,
      addspecial: addSpecial,
      editdate: function (el) { editDateDialog(el.dataset.s); },
      savedate: function (el) { saveDate(el.dataset.s); },
      placetell: placeTell,
      placequiet: function () { var none = place && place.groups.length; place = null; H.closeModal(); if (none) H.toast(T('Nobody was told')); placeNext(); },
      alldates: function () { state.allDates = !state.allDates; H.render(); },
      delsvc: function (el) {   // the same worded window as "Stop holding a regular service", for this one service
        var s = S.get('services', el.dataset.s); if (!s || !mayRemove()) return;
        var label = (s.special && s.name) || Serving.slotLabel(Serving.slotOf(s), S.settings()) || s.name || '';
        H.modal(H.dialogHead(TN('Remove {n} service?', 'Remove {n} services?', 1), T('{service} from {date}', { service: label, date: H.fmt(s.date, true) })) +
          '<div class="dlg-body"><p>' + T('Their rosters go too, and the people on them are no longer expected. This can’t be undone.') + '</p></div>' +
          '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn danger" data-act="rosters:delsvcgo" data-s="' + esc(s.id) + '">' + TN('Remove {n} service', 'Remove {n} services', 1) + '</button></div>', T('Remove services'));
      },
      delsvcgo: function (el) {
        var s = S.get('services', el.dataset.s); if (!s || !mayRemove()) return;
        H.closeModal(); state.preview = null; removeServices([s]).then(function () { H.render(); }, function (e) { H.render(); refusedToast(e); });
      },
      stopsvc: function () {
        if (!manager()) return;
        var id = document.getElementById('sv-stop').value, from = document.getElementById('sv-stop-from').value || H.today(), gone = stopFrom(id, from);
        if (!gone.length) { H.toast(T('There are none of those from that date'), true); return; }
        H.modal(H.dialogHead(TN('Remove {n} service?', 'Remove {n} services?', gone.length), T('{service} from {date}', { service: Serving.slotLabel(id, S.settings()), date: H.fmt(from, true) })) +
          '<div class="dlg-body"><p>' + T('Their rosters go too, and the people on them are no longer expected. This can’t be undone.') + '</p></div>' +
          '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn danger" data-act="rosters:stopsvcgo" data-id="' + esc(id) + '" data-from="' + esc(from) + '">' + TN('Remove {n} service', 'Remove {n} services', gone.length) + '</button></div>', T('Remove services'));
      },
      stopsvcgo: function (el) {
        if (!manager()) return;
        var id = el.dataset.id, from = el.dataset.from, gone = stopFrom(id, from);
        H.closeModal();
        removeServices(gone).then(function () {
          markEnded(id, from);
          S.audit('Stopped ' + Serving.slotLabel(id, S.settings()) + ' services from ' + from + ': removed ' + gone.length + ' (with their rosters)', 'services');
          H.render(); H.toast(TN('{n} service removed', '{n} services removed', gone.length));
        }, function (e) { H.render(); refusedToast(e); });
      },
      communionset: function (el) { setCommunion(el.dataset.s, el.dataset.v); },
      emergencyassign: function (el) { assignDialog(el.dataset.s, el.dataset.p, true, el.dataset.r); },
      regularassign: function (el) { assignDialog(el.dataset.s, el.dataset.p, false, el.dataset.r); },
      pick: function (el) {
        var sid = el.dataset.s, pid = el.dataset.p, who = el.dataset.person, d = engineData();
        var emergency = el.dataset.emergency === '1', old = el.dataset.r && S.get('assignments', el.dataset.r), untold = '';
        // an Okay for a service they didn't choose is the office's own choice: 'manual', so the clearing of draft places that no longer match leaves it
        var added = S.put('assignments', { serviceId: sid, positionId: pid, personId: who, status: 'pending', source: emergency ? 'emergency' : 'manual',
          reason: emergency ? T('Emergency volunteer') : '' }, emergency ? 'Added an emergency volunteer to roster' : 'Added to roster');
        tell([added], 'ask');
        if (old) { untold = untell(old); S.remove('assignments', old.id, 'Changed who serves on the roster'); }
        var tg = R.groupsOf(d, who, 'together').filter(function (g) { return g.strength === 'must'; })[0];
        H.closeModal(); refill(); holdSteady(); H.render();
        if (old) H.toast(T('Changed to {name} – waiting for their reply', { name: H.name(person(who)) }) + untoldText(untold, person(old.personId)));
        else H.toast(tg ? T('Added. {name} always serves with {names} – use “{button}” to place them too.', { button: fillWord(fillMonths(openMonth(inView()))), name: H.name(person(who)), names: tg.memberIds.filter(function (m) { return m !== who; }).map(function (m) { return H.name(person(m)); }).join(', ') }) : T('Added – waiting for their reply'));
      },
      reply: function (el) {
        var a = S.get('assignments', el.dataset.id); if (!a || a.status === el.dataset.s) return;
        var sv = S.get('services', a.serviceId);
        state.awayMore = el.dataset.more ? el.dataset.more.split(',') : null;   // asked from the "already on the roster" window
        // Can't make it, and others on the team are free that day: offer to ask one of them to take their place. Who they are is asked for now, and
        // only where the team asks others: a team that tells its leader has its window at once
        if (el.dataset.s === 'declined' && sv && sv.date >= H.today() && H.isOn('messages') && !manager()) {
          if (!asksOthers(a)) { coverDialog(a, false, null); return; }
          if (stepWait === a.id) { waitDialog(a); return; }   // tapped again: nothing more is asked for, but it shows that it is working
          var me = H.user(), at = location.hash, box = document.getElementById('modal'), was = box && box.firstChild, whose = a.personId, said = a.status;
          // Gone elsewhere, another window opened, this one closed, or the turn answered or changed meanwhile: the window would only be in the way
          var wanted = function () {
            var b = S.get('assignments', a.id), now = box && box.firstChild, wait = !!document.querySelector('#modal .cv-wait');
            return still(me) && location.hash === at && (stepShown ? wait : !now || now === was) && !!b && b.personId === whose && b.status === said;
          };
          stepIn = null;
          var slow = setTimeout(function () { if (stepWait === a.id && wanted()) waitDialog(a); }, 400);
          whoCould(a.id, el, function (list) {
            clearTimeout(slow);
            var b = S.get('assignments', a.id);
            if (!wanted()) { if (document.querySelector('#modal .cv-wait')) H.closeModal(); state.awayMore = null; return; }
            if (chainOn(b)) nextDialog(b, list); else coverDialog(b, b.teamId && R.onDecline(team(b.teamId)) === 'team', list);
          });
          return;
        }
        a.status = el.dataset.s; S.put('assignments', a, el.dataset.s === 'accepted' ? 'Accepted a serving turn' : 'Declined a serving turn');
        if (a.status === 'declined') tellDeclined(a);
        H.render(); H.toast(T(el.dataset.s === 'accepted' ? 'Thank you!' : 'Thanks for letting us know'));
        onRosterAgain();
      },
      declinego: function (el) {
        var c = document.querySelector('input[name=cv-who]:checked'), whole = !!c && c.value === '*', note = (document.getElementById('cv-note') || {}).value || '';
        var go = function (list) {
        var a = S.get('assignments', el.dataset.id); if (!a) return;
        whole = whole && others(a, list).length > 0;
        a = JSON.parse(JSON.stringify(a)); a.status = 'declined'; a = S.put('assignments', a, 'Declined a serving turn');
        var told = tellDeclined(a, '', whole && !S.offline());   // no signal: nobody is asked (Store askStays), so the leader isn't told so
        if (note.trim() && told && S.saveDeclineNote) S.saveDeclineNote(told, note);   // the reason is only for the people who hear about it
        if (whole) askTeam(a, list);
        H.closeModal(); H.render(); H.toast(whole ? T('Thanks – we’ve asked everyone in this position') : T('Thanks for letting us know'));
        onRosterAgain();
        };
        SwapUI.clearFirst(el.dataset.id, el, function () { if (whole) whoCould(el.dataset.id, el, go); else go(null); });
      },
      /** "Ask the next free person": the volunteer says they can't make it; their turn is saved as declined first, then the ask, then its message. */
      asknext: function (el) {
        var note = (document.getElementById('cv-note') || {}).value || '', me = H.user();
        var go = function (list) {
        var a = S.get('assignments', el.dataset.id); if (!a) return;
        a = JSON.parse(JSON.stringify(a)); a.status = 'declined'; a = S.put('assignments', a, 'Declined a serving turn');   // 1 – the turn
        var sw = chainOn(a) ? startChain(a, list) : null;                                                                          // 2 and 3 – the ask, then its message
        var told = tellDeclined(a, sw && !S.offline() ? sw.toName : '');                            // the leader and the office hear it (and who was asked)
        if (note.trim() && told && S.saveDeclineNote) S.saveDeclineNote(told, note);   // the reason is only for the people who hear about it
        H.closeModal(); H.render(); H.toast(sw ? T('Thanks – we’ve asked {name}', { name: sw.toName || T('the next person') }) : T('Thanks for letting us know'));
        onRosterAgain();
        };
        SwapUI.clearFirst(el.dataset.id, el, function () { if (chainOn(S.get('assignments', el.dataset.id))) whoCould(el.dataset.id, el, go); else go(null); });
      },
      chainstop: function (el) {
        var sw = swapOf(el.dataset.id), mine = S.myIds ? S.myIds() : [(H.user() || {}).id];
        if (!sw || !(manager() || mine.indexOf(sw.fromId) >= 0)) return;
        if (chainStop(el.dataset.id)) { H.closeModal(); H.render(); H.toast(T('Stopped asking – they’re serving again')); }
      },
      teamwhen: function (el) {
        var t = team(el.dataset.id); if (!t || !H.can('rosters.onDecline', t.id) || R.DECLINE_MODES.indexOf(el.dataset.v) < 0) return;
        if (el.dataset.v !== R.onDecline(t)) whenDialog(t, el.dataset.v);
      },
      teamwhengo: function (el) {
        var t = team(el.dataset.id); if (!t || !H.can('rosters.onDecline', t.id) || R.DECLINE_MODES.indexOf(el.dataset.v) < 0) return H.closeModal();
        S.put('teams', Object.assign({}, t, { onDecline: el.dataset.v }), 'Team ' + t.name + ': when someone can’t make it – ' + el.dataset.v);
        H.closeModal(); H.render();
      },
      takeyes: function (el) { var sw = swapOf(el.dataset.id), words = sw && sw.swap ? SwapUI.doneWords(el.dataset.id) : T('Thank you!'); swapSaid(el, answerSwap(el.dataset.id, true), words); },
      takeno: function (el) { swapSaid(el, answerSwap(el.dataset.id, false), T('Thanks for letting us know')); },
      awayask: function (el) {
        var w = askWho(), tt = R.terms(H.today()), t = tt[1] || tt[0];
        if (el && el.dataset && el.dataset.f) t = { from: el.dataset.f, to: el.dataset.t };
        H.modal(H.dialogHead(T('Ask who’s away'), T('Before you fill the roster: everyone serving in a department is asked to add their days away, or say they’re free.')) + '<div class="dlg-body">' +
          '<p style="margin:0 0 6px"><b>' + T('Which term') + '</b></p><div class="pchips">' + tt.map(function (x) {
            return '<button type="button" class="pchip" data-act="rosters:awayterm" data-f="' + x.from + '" data-t="' + x.to + '">' + esc(H.fmt(x.from) + ' – ' + H.fmt(x.to, true)) + '</button>';
          }).join('') + '</div><div class="two" style="margin-top:10px"><label class="field req">' + T('From') + '<input type="date" id="aa-f" value="' + t.from + '"></label><label class="field req">' + T('To') + '<input type="date" id="aa-t" value="' + t.to + '"></label></div>' +
          '<p class="hint">' + esc(TN('{n} volunteer will be asked in Messages', '{n} volunteers will be asked in Messages', w.use.length)) + (w.missed ? ' · ' + esc(TN('{n} can’t sign in to Church & Trellis yet – reach them by email, WhatsApp or SMS', '{n} can’t sign in to Church & Trellis yet – reach them by email, WhatsApp or SMS', w.missed)) : '') + '</p><p id="aa-err" class="note bad" hidden></p></div>' +
          '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="rosters:awaysend">' + T('Ask them') + '</button></div>', T('Ask who’s away'));
      },
      awayterm: function (el) { document.getElementById('aa-f').value = el.dataset.f; document.getElementById('aa-t').value = el.dataset.t; },
      awaysend: function () {
        var f = document.getElementById('aa-f').value, t = document.getElementById('aa-t').value, err = document.getElementById('aa-err'), w = askWho(), me = H.user();
        if (!f || !t || t < f) { err.textContent = T('Choose the first and last day.'); err.hidden = false; return; }
        if (!w.use.length) { err.textContent = T('Nobody serving in a department can sign in to Church & Trellis yet.'); err.hidden = false; return; }
        var q = S.put('awayAsks', { from: f, to: t, people: w.use, free: [], away: [], fromId: me.id, fromName: Msg.nameOf(me) }, 'Asked volunteers about days away ' + f + ' to ' + t);
        var n = askNote(q, w.use);
        H.closeModal(); H.render(); H.toast(n ? TN('{n} person told in Messages', '{n} people told in Messages', n) : T('Messages are switched off (Settings → Apps)'));
      },
      awayremind: function (el) {
        var q = S.get('awayAsks', el.dataset.id); if (!q) return;
        var n = askNote(q, (q.people || []).filter(function (id) { return !answered(q, id); }), true);
        H.toast(n ? TN('{n} person told in Messages', '{n} people told in Messages', n) : T('Messages are switched off (Settings → Apps)'));
      },
      askteam: function (el) { askTeamDialog(el.dataset.t || ''); },
      askteamgo: function (el) {
        var teamId = el.dataset.t || '', p = promptFor(teamId), w = promptWho(teamId), me = H.user();
        if (!p || p.ask || !w.use.length) { H.closeModal(); H.render(); return; }
        el.disabled = true;
        var q = S.askAway(teamId, p.due, w.use, Msg.nameOf(me));   // the ask is saved first, then the message
        if (!q) { H.closeModal(); H.toast(T('That didn’t work – please try again'), true); return; }
        var n = askNote(q, w.use);
        H.closeModal(); H.render(); H.toast(n ? TN('{n} person told in Messages', '{n} people told in Messages', n) : T('Messages are switched off (Settings → Apps)'));
      },
      dueevery: function (el) {
        document.querySelectorAll('#rs-every .pchip').forEach(function (b) { var on = b === el; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
        document.getElementById('rs-everyv').value = el.dataset.v;
        duePreview();
      },
      awayfree: function (el) { var u = H.user(); if (u) markAsks(u.id, 'free'); H.render(); H.toast(T('Thank you!')); },
      remindone: function (el) {   // from a "Still to answer" message: a message from the leader to that one person
        var a = S.get('assignments', el.dataset.id); if (!a || a.status !== 'pending' || lateWaiting(a)) return;
        var told = toldText(tell([a], 'remind')); H.render(); H.toast(told || T('Messages are switched off (Settings → Apps)'));
      },
      smsagree: function (el) { smsSet(el, true); },
      smsstop: function (el) { smsSet(el, false); },
      remind: function () {
        var people = unanswered();
        if (!people.length) { H.toast(T('Everyone on these services has replied')); return; }
        state.remind = people;
        H.modal(H.dialogHead(TN('Remind {n} person?', 'Remind {n} people?', people.length), T('They get a message in Messages about the requests they haven’t replied to yet.')) +
          '<div class="dlg-body">' + remindRows(people) + '</div>' +
          '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="rosters:remindnow">' + H.icon(BELL, 16) + T('Send reminders') + '</button></div>', T('Remind those who haven’t replied'));
      },
      lunanswered: function () {
        var t = leaderTeam(); if (!t) return;
        var people = leaderUnanswered(t); if (!people.length) { H.toast(T('Everyone on these services has replied')); return; }
        H.modal(H.dialogHead(T('Remind those who haven’t replied'), t.name) + '<div class="dlg-body">' + remindRows(people, t.id) + '</div>' +
          '<div class="dlg-foot"><button class="btn main" data-act="hub:close">' + T('Close') + '</button></div>', T('Remind those who haven’t replied'));
      },
      washare: function (el) { var text = (state.share || {})[el.dataset.id]; if (text) shareWords(text); },
      remindnow: function () {
        var people = state.remind || []; state.remind = null; H.closeModal();
        var list = []; people.forEach(function (x) { x.ids.forEach(function (id) { var a = S.get('assignments', id); if (a && a.status === 'pending' && !lateWaiting(a)) list.push(a); }); });
        var told = toldText(tell(list, 'remind')); H.render(); H.toast(told || T('Messages are switched off (Settings → Apps)'));
      },
      group: function (el) { groupDialog(el.dataset.id ? S.get('groups', el.dataset.id) : null, el.dataset.kind); },
      savegroup: function () {
        var id = document.getElementById('gr-id').value, kind = document.getElementById('gr-kind').value;
        if (officeOnly(id && S.get('groups', id), kind)) { H.closeModal(); return; }
        var ids = Array.prototype.map.call(document.querySelectorAll('.gr-m:checked'), function (b) { return b.value; });
        var before = id ? (S.get('groups', id).memberIds || []).slice() : [];
        if (!manager()) before.forEach(function (i) { if (!document.querySelector('.gr-m[value="' + i + '"]')) ids.push(i); });   // someone this phone can't list stays in the group
        var nm = document.getElementById('gr-name').value.trim(), err = document.getElementById('gr-err');
        if (ids.length < 2) { err.textContent = T('Choose at least two people.'); err.hidden = false; return; }
        if (!manager() && ids.indexOf(H.user().id) < 0) ids.push(H.user().id);
        var str = document.getElementById('gr-str');
        var g = id ? S.get('groups', id) : {};
        Object.assign(g, { name: nm || ids.map(function (i) { return (person(i) || {}).firstName; }).filter(Boolean).join(' & '), kind: kind, strength: kind === 'apart' ? 'must' : (str ? str.value : 'prefer'), memberIds: ids, note: document.getElementById('gr-note').value.trim() });
        S.put('groups', g, (id ? 'Updated' : 'Created') + ' serving group ' + g.name); H.closeModal(); H.render();
        if (manager()) H.toast(T('Saved – the roster will follow this from now on')); else TogetherUI.afterSave(before, g);
      },
      delgroup: function (el) { if (officeOnly(S.get('groups', el.dataset.id))) return; if (!H.confirmBtn(el, T('Tap again to delete'))) return; S.remove('groups', el.dataset.id, 'Deleted serving group'); H.closeModal(); H.render(); },
      addaway: function (el) {
        var me = H.user(), people = S.find('people', function (p) { return p.active !== false && p.familyRole !== 'child'; }).sort(function (a, b) { return H.name(a).localeCompare(H.name(b)); });
        // Upcoming service days in the next 3 months, one tick box per day (several services on one day = one box)
        var days = [], start = el && el.dataset && el.dataset.from || H.today(), end = el && el.dataset && el.dataset.to || LeaveCore.iso(LeaveCore.addDays(LeaveCore.parse(H.today()), 92));
        upcoming().forEach(function (sv) { if (sv.date >= start && sv.date <= end && days.indexOf(sv.date) < 0) days.push(sv.date); });
        var awHead = T('Add days away');
        H.modal(H.dialogHead(awHead, awLead(false)) + '<div class="dlg-body">' +
          (manager() ? '<label class="field req">' + T('Who') + '<select class="findable" id="aw-p">' + people.map(function (p) { return '<option value="' + p.id + '"' + (p.id === me.id ? ' selected' : '') + '>' + esc(H.name(p)) + '</option>'; }).join('') + '</select></label>' : '<input type="hidden" id="aw-p" value="' + me.id + '">') +
          '<div id="aw-once">' + (days.length ? '<fieldset class="field" style="border:0;padding:0;margin:0 0 12px"><legend style="margin-bottom:6px">' + awLegend(false) + '</legend><div class="aw-days">' +
            days.map(function (d) { return '<label class="check aw-day"><input type="checkbox" class="aw-d" value="' + d + '"><span>' + esc(H.fmt(d, LeaveCore.parse(d).getFullYear() !== new Date().getFullYear())) + '</span></label>'; }).join('') + '</div></fieldset>' : '') +
          '<p style="margin:4px 0 6px"><b>' + T('Longer time away') + '</b> <small class="muted">' + T('(e.g. a holiday)') + '</small></p><div id="aw-ranges"></div>' +
          '<button class="btn small" type="button" data-act="rosters:awayrange">' + H.icon(H.ICON.plus, 16) + T('Add dates') + '</button></div>' +
          awMore() + '<p id="aw-say" class="note info aw-say" aria-live="polite" hidden></p>' +
          '<label class="field" style="margin-top:12px">' + T('Reason') + '<input id="aw-r" placeholder="' + T('e.g. holiday') + '"><small>' + T('Only the church office sees it.') + '</small></label><p id="aw-err" class="note bad" hidden></p></div>' +
          '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="rosters:saveaway">' + T('Save') + '</button></div>', awHead);
        if (!days.length) MOD.actions.awayrange();
        awSlotRow();
        markRostered();
        var body = document.querySelector('#aw-once').parentNode; body.addEventListener('input', awSay); body.addEventListener('change', awSay);
        var whoBox = document.getElementById('aw-p'); if (whoBox.tagName === 'SELECT') whoBox.addEventListener('change', function () {
          var other = whoBox.value !== me.id, lead = document.querySelector('#modal .dlg-h p'), legend = document.querySelector('#aw-once legend');   // never “you” about someone else
          if (lead) lead.textContent = awLead(other);
          if (legend) legend.textContent = awLegend(other);
          awSlotRow(); markRostered(); awSay();
        });
      },
      awopt: function (el) {
        var k = el.dataset.k;
        el.parentNode.querySelectorAll('.pchip').forEach(function (b) { var on = b === el; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
        if (k === 'every') {
          // Dates already typed above come along to the yearly boxes
          var f = document.querySelector('.aw-f'), t = document.querySelector('.aw-t'), yf = document.getElementById('aw-yf');
          if (el.dataset.v === 'year' && !yf.value && f && f.value) { yf.value = f.value; document.getElementById('aw-yt').value = t.value || f.value; }
          awShow();
        }
        if (k === 'slot') markRostered();
        awSay();
      },
      awayrange: function () {
        var box = document.getElementById('aw-ranges'), row = document.createElement('div');
        row.className = 'two aw-range';
        row.innerHTML = '<label class="field">' + T('From') + '<input type="date" class="aw-f"></label><label class="field">' + T('To') + '<input type="date" class="aw-t"></label>';
        box.appendChild(row);
        var f = row.querySelector('.aw-f'), t = row.querySelector('.aw-t');
        f.addEventListener('change', function () { if (!t.value || t.value < f.value) t.value = f.value; });
        f.focus();
      },
      saveaway: function () {
        var err = document.getElementById('aw-err'), who = document.getElementById('aw-p').value, r = awEntries(who);
        if (r.err) { err.textContent = r.err; err.hidden = false; return; }
        var why = document.getElementById('aw-r').value.trim(), reason = 'Away' + (why ? ': ' + why : ''), out = r.list;
        var special = !!(awPick('every') || awPick('slot')), said = awText(out[0]) + (out.length > 1 ? ' · ' + TN('and {n} more', 'and {n} more', out.length - 1) : '');
        out.forEach(function (e) {
          if (awHave(who, e)) return;   // already covered
          S.put('blockouts', Object.assign({ reason: reason }, e));
        });
        S.audit('Added ' + out.length + ' away date' + (out.length === 1 ? '' : 's') + ' for ' + H.name(person(who)), 'blockouts');
        markAsks(who, 'away');   // answers "Are you away?" for that person
        var mine = S.myIds ? S.myIds() : [(H.user() || {}).id], self = mine.indexOf(who) >= 0;
        var held = self ? rosteredOn(mine).filter(function (a) { var sv = S.get('services', a.serviceId); return out.some(function (e) { return R.awayOn(e, sv.date, Serving.slotOf(sv)); }); }) : [];
        H.closeModal(); H.render();
        if (held.length) onRosterDialog(held.map(function (a) { return a.id; }));
        else if (special) H.toast(T('Saved: {what}', { what: said }));
        else if (self) H.toast(TN('{n} away date saved – you won’t be asked on those days', '{n} away dates saved – you won’t be asked on those days', out.length));
        else H.toast(TN('{n} away date saved – they won’t be asked on those days', '{n} away dates saved – they won’t be asked on those days', out.length));
      },
      delaway: function (el) { S.remove('blockouts', el.dataset.id, 'Removed away dates'); H.render(); },
      newteam: function () { if (manager()) newDeptDialog(); },
      newteamgo: function () {
        var box = document.getElementById('nd-name'); if (!box || !manager()) return;
        var r = Serving.rename('department', { id: '', name: '' }, box.value, S.list('teams'));
        if (r.error) { newDeptDialog(box.value, r.error); return; }   // nothing is saved
        S.put('teams', { name: r.record.name }, 'Created team ' + r.record.name); H.closeModal(); H.render();
      },
      deptset: function (el) { var t = team(el.dataset.id); if (t) deptSettings(t); },
      deptdone: function () { H.closeModal(); },
      posset: function (el) { positionWindow(el.dataset.p); },
      posdone: function (el) {
        saveInvolves(); H.autoForget(); H.closeModal(); H.render();
        var b = document.querySelector('main .pos-name[data-p="' + el.dataset.p + '"]'); if (b) b.focus();
      },
      involves: function () { if (saveInvolves()) { H.render(); H.toast(T('Saved')); } },
      joinset: function (el) {
        posChange(el, function (p) { if (Serving.needsCheck(p) && el.dataset.v === 'open') return false; p.signup = el.dataset.v === 'open' ? 'open' : 'approval'; return 'Changed how people join ' + p.name; });
      },
      joincheck: function (el) {
        posChange(el, function (p) { var check = !Serving.needsCheck(p); p.requirements = Serving.withCheck(p, check); p.signup = check || p.signup !== 'open' ? 'approval' : 'open'; return 'Changed how people join ' + p.name; });
      },
      /** How many people a position needs at each service (e.g. 2 on the sound desk): − and + in Position settings. */
      needed: function (el) {
        posChange(el, function (p) {
          var sl = el.dataset.s || '', cur = sl ? neededSlot(p, sl) : (p.needed || 1);
          var n = Math.max(1, Math.min(20, cur + (+el.dataset.d))); if (n === cur) return false;
          if (!sl) { p.needed = n; }
          else {   // one service's own number; the same as the usual number means no special number
            var by = p.neededBy || {}; if (n === (p.needed || 1)) delete by[sl]; else by[sl] = n;
            if (Object.keys(by).length) p.neededBy = by; else delete p.neededBy;
          }
          return p.name + ': ' + n + ' needed' + (sl ? ' at ' + sl : ' per service');
        });
      },
      newpos: function (el) {
        H.modal(H.dialogHead(T('New position')) + '<div class="dlg-body">' +
          '<label class="field req">' + T('Name of the position (e.g. Camera)') + '<input id="np-name" maxlength="60"></label>' +
          '<label class="field">' + T('How many people are needed per service?') + '<input id="np-n" type="number" min="1" max="20" value="1"></label>' +
          '<label class="field">' + T('What it involves') + '<textarea id="np-tip" rows="2" maxlength="300"></textarea></label></div>' +
          '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="rosters:newposgo" data-t="' + esc(el.dataset.t) + '">' + T('Add') + '</button></div>', T('New position'));
        var b = document.getElementById('np-name'); if (b) b.focus();
      },
      newposgo: function (el) {
        var n = (document.getElementById('np-name') || {}).value || '', k = Math.max(1, Math.min(20, parseInt((document.getElementById('np-n') || {}).value, 10) || 1)), t = ((document.getElementById('np-tip') || {}).value || '').trim();
        n = n.trim(); if (!n) { var b = document.getElementById('np-name'); if (b) b.focus(); return; }
        if (n.indexOf(',') >= 0) { newPosError(T('Use / or & instead of a comma.')); return; }   // Elvanto's position lists are split at commas
        S.put('positions', { teamId: el.dataset.t, name: n, needed: k, tooltip: t }, 'Added position ' + n); H.closeModal(); H.render();
      },
      /** Delete a position that was entered by mistake or is no longer used – after saying what goes with it. */
      posdel: function (el) {
        var p = pos(el.dataset.p); if (!p || !manager()) return;
        var ppl = S.find('skills', function (k) { return k.positionId === p.id; }).length,
            coming = S.find('assignments', function (a) { var sv = S.get('services', a.serviceId); return a.positionId === p.id && sv && sv.date >= H.today(); }).length,
            past = S.find('assignments', function (a) { return a.positionId === p.id; }).length - coming;
        H.modal(H.dialogHead(T('Delete {position}?', { position: p.name })) + '<div class="dlg-body">' +
          '<p>' + T('{position} will be taken off every roster and deleted. This can’t be undone.', { position: esc(p.name) }) + '</p><ul class="small muted">' +
          '<li>' + esc(TN('{n} volunteer is on this position – they stay in People.', '{n} volunteers are on this position – they stay in People.', ppl)) + '</li>' +
          '<li>' + esc(TN('{n} coming scheduled position on the roster will be removed.', '{n} coming scheduled positions on the roster will be removed.', coming)) + '</li>' +
          (past ? '<li>' + esc(TN('{n} past scheduled position will be removed from the history.', '{n} past scheduled positions will be removed from the history.', past)) + '</li>' : '') +
          '</ul>' + moveChoice(p, ppl) + '<p class="hint">' + T('If it is only not needed for a while, switch it off under Rosters → Set up → Services instead.') + '</p></div>' +
          '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn danger" data-act="rosters:posdelgo" data-p="' + esc(p.id) + '">' + T('Delete position') + '</button></div>', T('Delete position'));
      },
      posdelgo: function (el) {
        var p = pos(el.dataset.p); if (!p || !manager()) return;
        var sel = document.getElementById('pd-to'), to = sel && sel.value ? pos(sel.value) : null, moved = 0;
        if (sel && sel.value && (!to || to.id === p.id)) { H.toast(T('That didn’t work – please try again'), true); return; }
        if (to && S.offline()) { H.toast(T('You’re offline – this can only be changed once you’re back online.'), true); return; }
        if (to) moved = moveVolunteers(p, to);
        S.find('assignments', function (a) { return a.positionId === p.id; }).forEach(function (a) { S.remove('assignments', a.id); });
        S.find('skills', function (k) { return k.positionId === p.id; }).forEach(function (k) { S.remove('skills', k.id); });
        S.find('serveOffers', function (o) { return o.positionId === p.id; }).forEach(function (o) { S.remove('serveOffers', o.id); });
        S.remove('positions', p.id, 'Deleted the position ' + p.name);
        delete openPos[p.id];
        H.closeModal(); H.render();
        H.toast(moved ? TN('{n} volunteer moved to {to}. {position} deleted', '{n} volunteers moved to {to}. {position} deleted', moved, { n: moved, to: to.name, position: p.name }) : T('{position} deleted', { position: p.name }));
      },
      askjoin: function (el) { var t = team(el.dataset.id); if (t) askJoinDialog(t); },
      askjoingo: function () {
        var box = document.getElementById('aj-who'), nm = box.value.trim(), po = pos(document.getElementById('aj-p').value), note = document.getElementById('aj-note').value.trim(), me = H.user(), n = 0;
        if (!nm) { box.focus(); return; }
        if (!po || !me) return;
        var role = po.name + ' · ' + ((team(po.teamId) || {}).name || '');
        // A leader writes to one person at a time (firestore.rules leaderNote lead); turns = the role it is about
        S.rosterTeam().forEach(function (id) {
          var m = Msg.rosterNote('lead', [id], [po.id], me, T('Someone for a department'), T('{name} would like {who} to join {role}. Please speak to them first, and add them under Rosters → Departments and positions if they say yes.', { name: Msg.nameOf(me), who: nm, role: role }) + (note ? '\n\n' + note : ''));
          if (!m.error && S.put('messages', m).id) n++;
        });
        if (n) S.audit('Asked the roster team to add someone to a team', 'positions/' + po.id);
        H.closeModal(); H.toast(n ? T('The church office has been asked') : T('That didn’t work – please try again'), !n);
      },
      addmember: function (el) {
        if (!manager()) { var lt = team((pos(el.dataset.p) || {}).teamId); if (lt && H.can('rosters.lead', lt.id)) askJoinDialog(lt, el.dataset.p); return; }   // a leader adds only people who offered
        var po = pos(el.dataset.p); if (po) addDialog(po, el.dataset.only);
      },
      ampick: function (el) {
        if (!adding) return;
        var on = !adding.on[el.dataset.id]; adding.on[el.dataset.id] = on;
        el.classList.toggle('on', on); el.setAttribute('aria-pressed', on); addState();
      },
      choose: function (el) { if (!adding) return; ServeChoice.redraw(adding.st, el, document.getElementById('am-how'), 'rosters'); addState(); },
      savemember: function (el) {
        if (!manager() || !adding || el.disabled) { if (!manager()) H.closeModal(); return; }
        var ids = Object.keys(adding.on).filter(function (id) { return adding.on[id]; }); if (!ids.length || ServeChoice.problem(adding.st)) return;
        el.disabled = true;
        S.addServing(el.dataset.p, ids, ServeChoice.value(adding.st)).then(function (r) {
          adding = null; H.closeModal(); refill(); H.render(); H.toast(TN('{n} person added', '{n} people added', (r.added || []).length));
        }, function (e) { el.disabled = false; refusedToast(e); });
      },
      welcome: function (el) {
        if (S.offline()) { H.toast(T('You’re offline – Church & Trellis is view-only until you’re back online.'), true); return; }
        sendWelcome(el.dataset.id, el.dataset.p, el.dataset.to).then(function (sent) { H.render(); H.toast(sent ? T('Welcome sent') : T('They have already been welcomed')); });
      },
      offeryes: function (el) {
        var o = S.get('serveOffers', el.dataset.id); if (!o) return;
        var who = H.name(person(o.personId)), said = 'Said yes: ' + offerWho(o);
        var have = S.find('skills', function (k) { return k.personId === o.personId && k.positionId === o.positionId; });
        if (manager() && (o.kind === 'stop' || have.length)) {   // only what was asked changes, on the record as it is now; the request goes in the same write
          if (el.disabled) return; el.disabled = true;
          S.answerServing(o.id, said).then(function () { H.render(); H.toast(T(o.kind === 'stop' ? '{name} is off that position now' : o.kind === 'change' ? 'Changed for {name}' : '{name} has joined – they can now be rostered', { name: who })); }, function (e) { H.render(); refusedToast(e); });
          return;
        }
        if (pos(o.positionId) && !onPool(o)) {   // onto the team and off the list in one write, then the welcome
          if (el.disabled) return; el.disabled = true;
          S.acceptJoin(o.id, Serving.USUAL_FREQ, said).then(function (k) {
            sendWelcome(k.id, k.positionId, k.personId); H.render(); H.toast(T('{name} has joined – they can now be rostered', { name: who }));
          }, function (e) { H.render(); refusedToast(e); });
          return;
        }
        S.remove('serveOffers', o.id, said);
        H.render(); H.toast(T(o.kind === 'stop' ? '{name} is off that position now' : '{name} has joined – they can now be rostered', { name: who }));
      },
      offerno: function (el) {
        var o = S.get('serveOffers', el.dataset.id); if (!o) return;
        H.modal(H.dialogHead(T('Not now'), offerWho(o)) + '<div class="dlg-body"><label class="field">' + T('A short reply for them (they will see it)') + '<textarea id="of-reply" rows="2" maxlength="200" placeholder="' + esc(T('e.g. This position is full for now – we’ll ask you in the new year')) + '"></textarea></label></div>' +
          '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="rosters:offernosend" data-id="' + esc(o.id) + '">' + T('Send') + '</button></div>', T('Not now'));
      },
      offernosend: function (el) {
        var o = S.get('serveOffers', el.dataset.id); if (!o) return H.closeModal();
        o.status = 'declined'; o.reply = document.getElementById('of-reply').value.trim().slice(0, 200);
        S.put('serveOffers', o, 'Said not now: ' + offerWho(o));
        if (H.isOn('messages')) {
          var po = pos(o.positionId), role = po ? po.name + ' · ' + ((team(po.teamId) || {}).name || '') : '';
          var m = Msg.rosterNote('offer', [o.personId], [o.id], H.user(), T('About your offer to serve'), T('Thank you for what you asked about {role}. The answer is: not now.', { role: role }) + (o.reply ? '\n\n' + o.reply : ''));
          if (!m.error) S.put('messages', m, 'Answered an offer to serve in Messages');
        }
        H.closeModal(); H.render(); H.toast(T('Reply sent'));
      },
      /** Take someone off a role: ask first, saying what happens to their coming turns. */
      unskill: function (el) {
        var k = S.get('skills', el.dataset.id); if (!k || !manager()) return;
        var po = pos(k.positionId), name = H.name(person(k.personId)), turns = comingTurns(k);
        var later = turns.filter(function (a) { return !held(a); }).length, drafts = turns.length - later;
        H.modal(H.dialogHead(T('Take {name} off {position}?', { name: name, position: po ? po.name : '' })) + '<div class="dlg-body">' +
          (turns.length ? '' : '<p>' + T('They won’t be rostered for it any more.') + '</p>') +
          (drafts ? '<p>' + esc(TN('{n} scheduled position not yet published will be cleared.', '{n} scheduled positions not yet published will be cleared.', drafts)) + '</p>' : '') +
          (later ? '<p>' + esc(TN('{n} coming scheduled position on the roster will be removed.', '{n} coming scheduled positions on the roster will be removed.', later)) + '</p>' +
            '<p class="hint">' + (draftsOn() ? T('Nobody is told until you choose Send updates.') : T('If they have already been asked, they are told or the message is taken back.')) + '</p>' : '') + '</div>' +
          '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="rosters:unskillgo" data-id="' + esc(k.id) + '">' + T('Yes, take them off') + '</button></div>', T('Take off the position'));
      },
      unskillgo: function (el) {
        var k = S.get('skills', el.dataset.id); if (!k || !manager()) return H.closeModal();
        var said = '';
        comingTurns(k).forEach(function (a) { var r = untell(a); said = r || said; S.remove('assignments', a.id, 'Removed from roster'); });
        S.remove('skills', k.id, 'Removed from a team');
        H.closeModal(); H.render(); if (said) H.toast(T('Taken off the roster') + untoldText(said, person(k.personId)));
      }
    }, serviceActions, TeamsUI.actions, ConflictsUI.actions, TogetherUI.actions, SwapUI.actions)
  });
  if (window.TodayUI) TodayUI.join(MOD);
  if (window.ServeLoadUI) ServeLoadUI.join(MOD, { data: engineData, monthName: monthName, head: head, tabs: tabs });   // How often people serve (#/rosters/load)
  /** Service plan's "Add someone to the roster" (js/mod-order.js): this page's own "Add someone" window for that service and position, with all its
   *  checks and its own request to the person. may: who may change that roster today, the church office or the department's leader. */
  window.RosterDoor = {
    may: function (sid, pid) {
      var s = S.get('services', sid), po = pos(pid);
      if (!s || !po || !H.isOn('rosters') || S.preview() || R.isCancelled(s) || s.date < H.today()) return false;
      return manager() || H.can('rosters.leaderEdit', po.teamId, R.monthOf(s.date));
    },
    add: function (sid, pid) {
      if (!this.may(sid, pid)) return;
      if (manager()) { MOD.actions.assign({ dataset: { s: sid, p: pid } }); return; }
      MOD.actions.lteam({ dataset: { id: pos(pid).teamId } });   // which of their departments the picker is for
      MOD.actions.lassign({ dataset: { s: sid, p: pid } });
    }
  };   // Serving today (js/today-ui.js): its page, the link to it and its card on Home
  TeamsUI.setHelpers({ tell: tell, untell: untell, toldText: toldText, held: held, lateMode: lateMode });   // putting a team on a date tells people exactly as one person does
  ConflictsUI.setHelpers({ monthName: monthName, back: function (deptId) { var t = team(deptId); return !t || backHere(t); } });
  TogetherUI.setHelpers({ openGroup: function (id) { var g = S.get('groups', id); if (g) groupDialog(g, g.kind); } });   // from the church office's note in Messages
  ConflictsUI.setData(function (deptId) { var t = deptId && team(deptId); return manager() ? engineData() : t ? leaderData(t).full : null; });
  TeamsUI.setData(function (deptId) { var t = team(deptId); return manager() ? engineData() : t ? leaderData(t).full : null; });   // what a team's card and window need from the roster engine (js/teams-ui.js)
  /** To one scheduled position on the roster, on its date (the messages about a swap): the grid for the roster team, the department's page for its leader. */
  function openTurn(id) {
    var a = S.get('assignments', id), sv = a && S.get('services', a.serviceId); if (!sv) return;
    var mgr = manager(), path = mgr ? 'rosters' : 'rosters/team';
    if (mgr) { state.preview = null; state.week = null; }
    else { state.lt = teamOfTurn(a); state.lm = R.monthOf(sv.date); state.lpreview = null; }
    var show = function () {
      if (!mgr) { var el = [].filter.call(document.querySelectorAll('.lsvc'), function (x) { return x.dataset.s === sv.id; })[0]; if (el) el.scrollIntoView({ block: 'start' }); return; }
      showAt(sv.id, function () { return inGrid('.chip[data-act="rosters:slot"]', { id: a.id }) || document.querySelector('.matrix thead th[data-s="' + sv.id + '"]'); });
    };
    if (location.hash === '#/' + path) { H.render(); setTimeout(show, 30); return; }
    window.addEventListener('hashchange', function () { setTimeout(show, 30); }, { once: true });
    H.go(path);
  }
  SwapUI.setHelpers({ open: openTurn, cant: function (id) { MOD.actions.reply({ dataset: { id: id, s: 'declined' } }); } });

  window.RosterHelpers = { awayWords: awayWords, serveShort: serveShort, serveChips: serveChips, timeChip: timeChip, crewCard: crewCard, syncCrews: syncCrews, syncPools: syncPools, swapCard: swapCard, swapLine: swapLine, chainView: chainView, chainStop: chainStop, moveDue: moveDue, scheduleDue: scheduleDue, swapOf: swapOf, swapFor: swapFor, askCard: askCard, myAsks: myAsks, awayList: awayList, canPrint: function () { return canPrint() && !manager(); }, svcChip: svcChip, cancelNote: cancelNote, lateCount: function () { return lateShown().length; } };
})();
