/*
 * Church & Trellis – email to a group: who gets it, who is left out and why, the lists, the daily plan and the email itself
 * (docs: the design "Sending to groups", sections 4.1 to 4.6, 4.12 and 4.13). Pure: no page, no Store, no network, and nothing here sends anything.
 * The screens and the robot pass the lists in and do what these functions say. Tested with node: tests/mailout.test.js.
 *
 * d, the lists the caller passes (each may be missing):
 *   people, skills, positions, teams (departments), groups (teams within a department: kind 'lineup'), careGroups, lifeGroups (Midweek
 *   Groups), leaderBodies, msgGroups, customGroups, saved [{ id, name, ids }] (saved searches, already run), guardians,
 *   agreed(personId, purpose) → true when they agreed (the consent register), key(personId, purpose) → that agreement's stop key,
 *   'recordId.k', or '' while its line in the register has none, rosterIds: the Roster coordinators' person ids (askOk only),
 *   today 'yyyy-mm-dd'.
 *
 * mailOut/{id} (sending step 3): status, cur (the list being sent), sent (how many), fail (person ids; '?id' = may not have received it),
 *   days { 'yyyy-mm-dd': how many }. mailOut/day: status 'waiting' or '', days (all sends together).
 *   status: 'asked' (a Roster coordinator's, not worked out yet) → 'working' (an office app is working it out) → 'waiting' or 'refused'
 *   (it can't be sent, with why); 'waiting' → 'sending' → 'done'; 'stopped'. The robot has work only in 'waiting' and 'sending' (open).
 *
 * THE OWNER'S THREE ANSWERS (24 Dec 2026), each in one place:
 *   1. who may send: Administrators and Pastors to any group; Roster coordinators only to people who serve → maySend, mayChoose,
 *      VOLUNTEER_KINDS. A coordinator's app only names the group; an Administrator's or Pastor's app checks it (askOk) and works it out.
 *   2. nobody under 18 is ever emailed → MINORS_GET_EMAIL (the office may send to their parents instead: opts.parents in audience).
 *   3. people stop the emails with one tap on a link, without signing in, never by replying → js/stoplink.js, stopLink, W.stop. An email
 *      without its link is never sent (sendable, message).
 * POPIA: purpose = keeping in touch with people who asked for it; basis = consent, checked again for every send.
 */
var MailOut = (function () {
  'use strict';
  var node = typeof module !== 'undefined';
  var A = typeof Access !== 'undefined' ? Access : node ? require('./access.js') : null;
  var M = typeof Msg !== 'undefined' ? Msg : node ? require('./messages.js') : null;
  var R = typeof RosterCore !== 'undefined' ? RosterCore : node ? require('./roster.js') : null;
  var Rm = typeof Remind !== 'undefined' ? Remind : node ? require('./remind.js') : null;
  var HH = typeof Households !== 'undefined' ? Households : node ? require('./households.js') : null;
  var RT = typeof RichText !== 'undefined' ? RichText : node ? require('./richtext.js') : null;
  var SL = typeof StopLink !== 'undefined' ? StopLink : node ? require('./stoplink.js') : null;

  var PURPOSES = ['Email', 'Weekly Church Notices (via Email)'];   // the names in the consent register (js/people/core.js)
  var LIST = 25, CAP = 300, CAP_MIN = 50, CAP_MAX = 450;           // people in a list; emails a day (Gmail allows about 500 in all)
  var MINORS_GET_EMAIL = false;                                    // answer 2
  var VOLUNTEER_KINDS = ['serving', 'department', 'position', 'team'];   // answer 1: all a Roster coordinator may email
  var SUBJECT_MAX = 200, TEXT_MAX = 20000, FILE_MAX = 3 * 1024 * 1024;   // letters, letters, bytes
  /** The words, in five languages in js/i18n/mail.js and js/lang/st.js (tests/mailout.test.js checks each line is there). */
  var W = {
    everyone: 'Everyone who comes (adults)',
    serving: 'Everyone who serves',
    why: 'You get this email because you agreed to get emails from {church}.',
    whyWeekly: 'You get this email because you chose to get the weekly notices of {church} by email.',
    from: 'Sent by {church}. Write to the church office: {email}',
    fromOnly: 'Sent by {church}.',
    stop: 'To stop these emails, open this link and tap the button:',
    link: 'Stop these emails',
    shared: 'It stops them for everyone who uses this email address.',
    app: 'If you use Church & Trellis, you can also open Me and tap Change my choices.',
    days: 'If an email was already on its way, one more may still reach you in the next two days.',
    friend: 'friend'
  };

  /** Answer 1: who may email a group at all. who = { manager: an Administrator or a Pastor, rosters: a Roster coordinator }. */
  function maySend(who) { return !!who && (who.manager === true || who.rosters === true); }
  /** May they email this group ({ kind, id })? A manager any group; a Roster coordinator only people who serve. */
  function mayChoose(who, group) {
    return maySend(who) && !!group && (who.manager === true || VOLUNTEER_KINDS.indexOf(group.kind) >= 0);
  }

  function uniq(ids) { var seen = {}; return (ids || []).filter(function (x) { if (!x || seen['$' + x]) return false; seen['$' + x] = 1; return true; }); }
  function byId(list) { var m = {}; (list || []).forEach(function (x) { if (x && x.id) m[x.id] = x; }); return m; }
  function find(list, id) { return (list || []).filter(function (x) { return x.id === id; })[0] || null; }
  function first(p) { return String(p.preferredName || p.firstName || '').replace(/\s+/g, ' ').trim(); }
  function low(s) { return String(s || '').trim().toLowerCase(); }

  /** Died, left, in the Bin, merged into another record, deleted, or not known here at all. */
  function gone(p) {
    return !p || Rm.gone(p) || !!p.binnedAt || !!p.mergedInto || !!p.deletedAt || p.category === 'Deleted' || p.firstName === 'Deleted';
  }
  /** Is it shaped like one email address? Also keeps out anything that could add a line or a second address to an email's headers. */
  function address(s) {
    s = String(s || '').trim();
    return s.length <= 254 && /^[^\s@<>()[\]\\,;:"\u0000-\u001f\u007f]+@([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/i.test(s) && !/^\.|\.\.|\.@/.test(s);
  }

  /* ---------- the groups ---------- */
  /**
   * What can be chosen: [{ kind, id, name, under, own }]. kind: 'partners', 'everyone', 'staff', 'serving' (id ''), 'department', 'position',
   * 'team', 'care', 'life', 'leaders', 'group', 'custom', 'saved'. under: the department of a position or a team. own: true when the name
   * is the church's own and is shown as it is; otherwise the screen translates it. who (as in maySend): only what that person may choose;
   * left out: everything.
   */
  function groups(d, who) {
    d = d || {};
    var out = [{ kind: 'partners', id: '', name: 'Church Partners' }, { kind: 'everyone', id: '', name: W.everyone },
      { kind: 'staff', id: '', name: 'Staff' }, { kind: 'serving', id: '', name: W.serving }];
    var name = function (a, b) { return String(a.name || '').localeCompare(String(b.name || '')); };
    var add = function (kind, list, under) { (list || []).slice().sort(name).forEach(function (x) { out.push({ kind: kind, id: x.id, name: x.name || '', under: under || '', own: true }); }); };
    var depts = (d.teams || []).slice().sort(name);
    add('department', depts);
    depts.forEach(function (t) { add('position', (d.positions || []).filter(function (p) { return p.teamId === t.id; }), t.name); });
    depts.forEach(function (t) { add('team', R.lineupsOf({ groups: d.groups }, t.id), t.name); });
    add('care', d.careGroups); add('life', d.lifeGroups); add('leaders', d.leaderBodies); add('group', d.msgGroups); add('custom', d.customGroups); add('saved', d.saved);
    return who === undefined ? out : out.filter(function (g) { return mayChoose(who, g); });
  }
  /** Everyone's places in the serving records, once each, read through RosterCore only: a position that still exists, whatever "how often"
   *  says, so someone taking a break is in. Someone who stopped has no record any more, so they are out by themselves. */
  function serving(d) {
    var pos = byId(d.positions);
    return R.oneEach(d.skills).filter(function (k) { return !!pos[k.positionId] && R.servesAt(k, ''); })
      .map(function (k) { return { id: k.personId, p: k.positionId, t: pos[k.positionId].teamId || '' }; });
  }
  function ids(list) { return uniq(list.map(function (x) { return x.id; })); }
  /** The people in a group (person ids, each once), worked out now. Who of them gets the email is only ever decided by audience(). */
  function members(group, d) {
    var g = group || {}, k = g.kind, s, x; d = d || {};
    if (k === 'everyone') return ids((d.people || []).filter(function (p) { return !gone(p) && !A.under18(p, d.today); }));
    if (k === 'partners' || k === 'staff' || k === 'care' || k === 'life' || k === 'leaders' || k === 'group') return uniq(M.recipients(k, g.id, d));   // the same people as in Messages
    if (k === 'custom') { x = find(d.customGroups, g.id); return uniq(x && x.memberIds); }
    if (k === 'saved') { x = find(d.saved, g.id); return uniq(x && x.ids); }
    if (k === 'serving') return ids(serving(d));
    if (k === 'department') return ids(serving(d).filter(function (r) { return r.t === g.id; }));
    if (k === 'position') return ids(serving(d).filter(function (r) { return r.p === g.id; }));
    if (k === 'team') {
      x = (d.groups || []).filter(function (l) { return l.id === g.id && l.kind === 'lineup'; })[0]; if (!x) return [];
      s = {}; serving(d).forEach(function (r) { s[r.id + '|' + r.p] = 1; });
      return ids((x.seats || []).filter(function (st) { return s[st.id + '|' + st.p]; }));   // a seat whose person stopped is empty
    }
    return [];
  }

  /**
   * For an Administrator's or Pastor's app: may a send that a Roster coordinator asked for go? { ok, why }, why the first that is true:
   *   'group' not a group of people who serve (or the weekly notices, which are not hers to send), 'gone' the group is no longer there,
   *   'who' its sender (send.by) is not a Roster coordinator now (d.rosterIds), 'text' no subject, or a subject or a text that is too long,
   *   'file' an attachment over 3 MB, or one that doesn't say how big it is (send.file.size, in bytes).
   * Nothing in the request is believed but the group's kind and id: call it with this app's own, fully loaded lists.
   */
  function askOk(send, d) {
    var s = send || {}, g = s.group || {}, sub = typeof s.subject === 'string' ? s.subject.trim() : '', text = s.text === undefined || s.text === null ? '' : s.text;
    var no = function (w) { return { ok: false, why: w }; }; d = d || {};
    if (VOLUNTEER_KINDS.indexOf(g.kind) < 0 || s.kind === 'weekly') return no('group');
    if (!groups(d).some(function (x) { return x.kind === g.kind && (g.kind === 'serving' || x.id === g.id); })) return no('gone');
    if (!s.by || (d.rosterIds || []).indexOf(s.by) < 0) return no('who');
    if (!sub || sub.length > SUBJECT_MAX || typeof text !== 'string' || text.length > TEXT_MAX) return no('text');
    if (s.file && !(typeof s.file.size === 'number' && s.file.size >= 0 && s.file.size <= FILE_MAX)) return no('file');
    return { ok: true, why: '' };
  }

  /* ---------- who gets it ---------- */
  /** Why this person gets no email: 'gone', 'minor', 'consent', 'address', 'bounced', or '' when they do. The first that is true. */
  function why(p, d, purpose) {
    if (gone(p)) return 'gone';
    if (!MINORS_GET_EMAIL && A.under18(p, d.today)) return 'minor';
    if (typeof d.agreed !== 'function' || d.agreed(p.id, purpose) !== true) return 'consent';
    if (!address(p.email)) return 'address';
    if (p.emailBounced && low(p.emailBounced) === low(p.email)) return 'bounced';   // only while it is still their address
    return '';
  }
  /** The first names of people who share an address, each name once: "Jack & Ann". */
  function names(list, people) { return uniq(list.map(function (id) { return people[id] ? first(people[id]) : ''; })).join(' & '); }
  /**
   * Who gets the email and who doesn't: { to: [{ i, e, n, k, also }], out: { consent, address, gone, minor, bounced }, shared: { i: [ids] } }.
   * to: one entry for each address – i the person, e the address, n the first name; two people with one address are one entry with both
   * first names ("Jack & Ann"), and also (only there when the address is shared) and shared say who the others are (they do get it, so they
   * are never in out). k: the stop key of i's agreement, then of each of also, joined by '~' in that order; a key that isn't there yet leaves
   * its place empty, and the entry is not sendable until needKeys has been dealt with. out: ids, each under one reason.
   * opts.purpose: PURPOSES[0] (any group) or PURPOSES[1] (the weekly notices). opts.parents: each person under 18 is replaced by the parents
   * or guardians who may give consent for them (canConsent; not a trusted collector) and who pass every test themselves; a child none of
   * whose parents can get it stays under 'minor'. Nobody writes to the parents of a child who died or left. opts.who (as in maySend): for
   * anyone but a manager opts.parents is ignored, because parents are not people who serve.
   */
  function audience(list, d, opts) {
    d = d || {}; opts = opts || {};
    var purpose = opts.purpose === PURPOSES[1] ? PURPOSES[1] : PURPOSES[0], people = byId(d.people), seen = {}, at = {};
    var parents = !!opts.parents && (opts.who === undefined || (!!opts.who && opts.who.manager === true));
    var keyOf = function (id) { var k = typeof d.key === 'function' ? d.key(id, purpose) : ''; return SL.key(k) ? k : ''; };
    var r = { to: [], out: { consent: [], address: [], gone: [], minor: [], bounced: [] }, shared: {} };
    function put(p) {
      if (seen['$' + p.id]) return; seen['$' + p.id] = 1;
      var mail = '$' + low(p.email), was = at[mail];
      if (!was) { was = at[mail] = { i: p.id, e: String(p.email).trim(), n: first(p), k: keyOf(p.id) }; r.to.push(was); return; }
      (was.also = was.also || []).push(p.id); was.k += '~' + keyOf(p.id);
      was.n = names([was.i].concat(was.also), people); r.shared[was.i] = was.also.slice();
    }
    uniq(list).forEach(function (id) {
      var p = people[id], no = why(p, d, purpose);
      if (!no) return put(p);
      if (no === 'minor' && parents) {
        var ps = uniq(HH.consentAdults(id, d.guardians).map(function (l) { return l.adultId; })).filter(function (a) { return !why(people[a], d, purpose); });
        if (ps.length) return ps.forEach(function (a) { put(people[a]); });
      }
      r.out[no].push(id);
    });
    return r;
  }
  /** The people who would get it (the same arguments as audience) whose line in the register has no stop key yet: ids, each once. The Store
   *  gives each a key first, and only then makes the lists. */
  function needKeys(list, d, opts) {
    var out = [];
    audience(list, d, opts).to.forEach(function (x) { var ks = x.k.split('~'); [x.i].concat(x.also || []).forEach(function (id, n) { if (!ks[n]) out.push(id); }); });
    return uniq(out);
  }
  /**
   * A waiting list (entries as audience makes them) with one person taken out: they died, left or stopped the emails. A shared entry stays
   * for the others: the next one becomes i, and also, k and n (their first names, from d.people) are made right; the last one's entry has no
   * also. An entry with nobody left goes. The list that was passed is not changed; an entry they are not in is the same one.
   */
  function without(list, personId, d) {
    var people = byId((d || {}).people), out = [];
    (list || []).forEach(function (x) {
      var who = [x.i].concat(x.also || []), ks = String(x.k || '').split('~');
      if (who.indexOf(personId) < 0) return out.push(x);
      ks = who.map(function (id, n) { return ks[n] || ''; }).filter(function (k, n) { return who[n] !== personId; });
      who = who.filter(function (id) { return id !== personId; });
      if (!who.length) return;
      var y = Object.assign({}, x, { i: who[0], n: names(who, people), k: ks.join('~') });
      if (who.length > 1) y.also = who.slice(1); else delete y.also;
      out.push(y);
    });
    return out;
  }

  /* ---------- the lists and the daily plan ---------- */
  /** The people in lists of 25, as they are kept under a send (to/0, to/1, …). */
  function lists(to) { var out = []; for (var i = 0; i < (to || []).length; i += LIST) out.push(to.slice(i, i + LIST)); return out; }
  /** How many emails a day the church allows: settings.mailDaily, held between 50 and 450; 300 when it isn't set. */
  function cap(settings) {
    var v = (settings || {}).mailDaily, n = v === null || v === '' || typeof v === 'boolean' ? NaN : Math.floor(Number(v));
    return isFinite(n) ? Math.min(CAP_MAX, Math.max(CAP_MIN, n)) : CAP;
  }
  /**
   * When n emails go, at most most (cap) a day: { today, tomorrow, after, days } – after: later than tomorrow; days: how many days, today
   * among them. sentToday: already gone today. ahead: emails of earlier sends still waiting, which go first. A list is never cut in two
   * (nextList), so a day may end up to 24 short of the limit.
   */
  function plan(n, most, sentToday, ahead) {
    var sizes = function (x) { var o = []; for (x = Math.max(0, Math.floor(x || 0)); x > 0; x -= LIST) o.push(Math.min(LIST, x)); return o; };
    var before = sizes(ahead), q = before.concat(sizes(n)), i = 0, per = [], room = Math.max(0, most - (sentToday || 0));
    most = Math.max(LIST, most);
    while (i < q.length) {
      var mine = 0;
      while (i < q.length && q[i] <= room) { room -= q[i]; if (i >= before.length) mine += q[i]; i++; }
      per.push(mine); room = most;
    }
    if (!(n > 0)) per = [];
    return { today: per[0] || 0, tomorrow: per[1] || 0, after: per.slice(2).reduce(function (a, b) { return a + b; }, 0), days: per.length };
  }

  /* ---------- for the robot: it only does what these say ---------- */
  /** Is anything waiting? day: the record mailOut/day (one read). */
  function waiting(day) { return !!day && day.status === 'waiting'; }
  /** How many may still go today. today: 'yyyy-mm-dd', the church's day. */
  function leftToday(day, settings, today) { return Math.max(0, cap(settings) - (((day || {}).days || {})[today] || 0)); }
  /** The sends that still have work, oldest first: never one that is asked, working or refused (the office's app has those). */
  function open(sends) {
    return (sends || []).filter(function (s) { return s.status === 'waiting' || s.status === 'sending'; })
      .sort(function (a, b) { var x = String(a.createdAt || ''), y = String(b.createdAt || ''); return x < y ? -1 : x > y ? 1 : String(a.id) < String(b.id) ? -1 : 1; });
  }
  /**
   * What to do next with one send: { act, list }. have: its lists that still exist, [{ id, n (how many people) }]. left: leftToday.
   *   'broken'   this list was being sent when an earlier run broke off: never send it; write broken() and delete it
   *   'send'     write started(list), send it, then write sentList() and delete it
   *   'tomorrow' the next list doesn't fit in what is left today
   *   'done'     no lists left: write finished() and delete the attachment
   *   'nothing'  stopped or already done
   */
  function nextList(send, have, left) {
    if (!open([send || {}]).length) return { act: 'nothing', list: '' };
    var l = (have || []).map(function (x) { return { id: String(x.id), n: x.n > 0 ? x.n : LIST }; }).sort(function (a, b) { return Number(a.id) - Number(b.id); });
    if (!l.length) return { act: 'done', list: '' };
    var cur = send.cur === undefined || send.cur === null ? '' : String(send.cur);
    if (cur && l.some(function (x) { return x.id === cur; })) return { act: 'broken', list: cur };
    return l[0].n > left ? { act: 'tomorrow', list: '' } : { act: 'send', list: l[0].id };
  }
  function plus(days, today, n) { var o = Object.assign({}, days || {}); if (n > 0) o[today] = (o[today] || 0) + n; return o; }
  /** To write before the first email of a list goes. */
  function started(list) { return { status: 'sending', cur: String(list) }; }
  /** To write for a list that was broken off: its people "may not have received it" ('?id'). people: the list, [{ i }]. */
  function broken(send, people) {
    return { fail: uniq(((send || {}).fail || []).concat((people || []).map(function (x) { return '?' + x.i; }))), cur: '' };
  }
  /** To write once a list has been sent, in one go with deleting it (so a list is never both counted and still there). failed: the ids Gmail
   *  refused, and those not tried because Gmail refused everything. */
  function sentList(send, people, failed, today) {
    var s = send || {}, bad = uniq(failed), ok = (people || []).filter(function (x) { return bad.indexOf(x.i) < 0; }).length;
    return { sent: (s.sent || 0) + ok, fail: uniq((s.fail || []).concat(bad)), days: plus(s.days, today, ok), cur: '' };
  }
  /** Is a send done? (No list of it is left.) */
  function isDone(send, have) { return nextList(send, have, 0).act === 'done'; }
  function finished() { return { status: 'done', cur: '' }; }
  /** The record mailOut/day after a run: n more emails today, and whether anything still waits. Keeps the last 14 days it was used. A list
   *  that was broken off counts in n too: its emails may have gone, and Gmail counted them. */
  function dayAfter(day, today, n, more) {
    var all = plus((day || {}).days, today, n), keep = {};
    Object.keys(all).sort().slice(-14).forEach(function (k) { keep[k] = all[k]; });
    return { status: more ? 'waiting' : '', days: keep };
  }

  /* ---------- the email ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function fill(s, v) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return Object.prototype.hasOwnProperty.call(v || {}, k) ? String(v[k]) : m; }); }
  function named(s, n) { return String(s == null ? '' : s).split('{firstName}').join(n); }
  /** The text without its formatting marks, for a mail program that shows no formatting. Links stay exactly as they are. */
  function plain(s) {
    return String(s || '').replace(/\r\n?/g, '\n').split(/(https?:\/\/[^\s<*]+)/).map(function (x, i) {
      return i % 2 ? x : x.replace(/(^|\n)[ \t]*#{1,3}[ \t]+/g, '$1').replace(/\*\*(?=\S)([^*]*?\S)\*\*/g, '$1').replace(/__(?=\S)([^_]*?\S)__/g, '$1')
        .replace(/(^|[^*\w])\*(?=\S)([^*\n]*?\S)\*(?![*\w])/g, '$1$2');
    }).join('').trim();
  }
  /** May this entry be sent? Only when everyone in it has their stop key: every email must carry its link. */
  function sendable(entry) {
    var x = entry || {}, ks = typeof x.k === 'string' ? x.k.split('~') : [];
    return ks.length === 1 + (x.also || []).length && ks.every(function (k) { return !!SL.key(k); });
  }
  /** The link that stops these emails for everyone in this entry; '' when there can't be one. send: kind ('weekly': the weekly notices only)
   *  and lang, the sender's language (English without one). church: { site: the app's address, id: its project id, only when the app's links
   *  name the church }. */
  function stopLink(entry, send, church) {
    var s = send || {}, c = church || {};
    return sendable(entry) ? SL.make(c.site, s.kind === 'weekly' ? 'w' : 'e', entry.k.split('~'), s.lang, c.id) : '';
  }
  /** The last lines of every email (POPIA: who sent it, how to reach them, how to stop it), in parts, each a list of lines. The link is a
   *  line of its own. words: T in the sender's language (or none: English). Never the group's name. */
  function lastLines(send, words, church, entry) {
    var T = words || fill, c = church || {}, mail = String(c.email || '').trim(), stop = [T(W.stop), stopLink(entry, send, church)];
    var v = { church: String(c.name || 'Church & Trellis').replace(/\s+/g, ' ').trim(), email: mail };
    if (((entry || {}).also || []).length) stop.push(T(W.shared));
    return [[T(address(mail) ? W.from : W.fromOnly, v), T((send || {}).kind === 'weekly' ? W.whyWeekly : W.why, v)], stop, [T(W.app), T(W.days)]];
  }
  /**
   * One person's email: { to, subject, text, html, headers }; null when it can't carry its link (the entry is not sendable, or the church has
   * no site address), and then nothing is sent. send: { subject, text (js/richtext.js marks, {firstName}), kind: 'weekly' for the weekly
   * notices, lang: the sender's language }. person: an entry of audience().to. words(text, vars): the translator for that language; the last
   * lines come in it and in English. church: { name, email (settings.emailOffice, where replies go), site, id } (stopLink).
   * headers: List-Unsubscribe, the link and nothing else (one click in Gmail itself needs a server: the design, 4.13), and Reply-To when the
   * church has a usable address in its settings.
   */
  function message(send, person, words, church) {
    var s = send || {}, p = person || {}, T = words || fill, n = String(p.n || '').replace(/[\s\u0000-\u001f]+/g, ' ').trim() || T(W.friend);
    var link = stopLink(p, s, church); if (!link) return null;
    var theirs = lastLines(s, words, church, p), en = lastLines(s, null, church, p), foot = JSON.stringify(theirs) === JSON.stringify(en) ? [en] : [theirs, en];
    var reply = String((church || {}).email || '').trim(), headers = { 'List-Unsubscribe': '<' + link + '>' };
    if (address(reply)) headers['Reply-To'] = reply;
    var html = function (parts, label) {
      return parts.map(function (f) { return '<p>' + f.map(function (l) { return l === link ? '<a href="' + esc(link) + '">' + esc(label) + '</a>' : esc(l); }).join('<br>') + '</p>'; }).join('');
    };
    return {
      to: String(p.e || ''),
      subject: named(s.subject, n).replace(/[\s\u0000-\u001f]+/g, ' ').trim(),
      text: named(plain(s.text), n) + '\n\n--\n' + foot.map(function (f) { return f.map(function (x) { return x.join('\n'); }).join('\n\n'); }).join('\n\n--\n') + '\n',
      // the name goes in after the formatting, made safe, so nothing in a name can become a link or a tag
      html: '<div style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5">' + named(RT.html(s.text), esc(n)) +
        '<hr style="border:0;border-top:1px solid #ccc;margin:24px 0 12px"><div style="font-size:13px;color:#555">' +
        foot.map(function (f) { return html(f, f === en ? W.link : T(W.link)); }).join('<hr style="border:0;border-top:1px solid #ddd;margin:12px 0">') + '</div></div>',
      headers: headers
    };
  }

  /** The people a message in Messages went to who haven't opened it (ids; never its sender). */
  function notOpened(m) { return m ? M.readers(m).unread : []; }

  return { PURPOSES: PURPOSES, LIST: LIST, WORDS: W, VOLUNTEER_KINDS: VOLUNTEER_KINDS, FILE_MAX: FILE_MAX, maySend: maySend, mayChoose: mayChoose, askOk: askOk, address: address,
    groups: groups, members: members, audience: audience, needKeys: needKeys, without: without, sendable: sendable, stopLink: stopLink, lastLines: lastLines,
    lists: lists, cap: cap, plan: plan, waiting: waiting, leftToday: leftToday, open: open, nextList: nextList, started: started, broken: broken, sentList: sentList,
    isDone: isDone, finished: finished, dayAfter: dayAfter, message: message, notOpened: notOpened };
})();
if (typeof module !== 'undefined') module.exports = MailOut;
