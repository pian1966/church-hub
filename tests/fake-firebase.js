/*
 * A stand-in for the Firebase library, used only by tests/app.test.js to run Church & Trellis's live mode in a browser
 * without the internet. It keeps documents in memory and refuses every read and write that firestore.rules refuses,
 * using a copy of those rules written in JavaScript (POLICY below). Keep POLICY in step with firestore.rules;
 * the real rules are tested separately by tests/rules.test.mjs against Google's emulator.
 */
(function () {
  'use strict';
  var docs = {}, listeners = [], authCbs = [], currentUser = null;
  var F = window.__fake = { docs: docs, denied: [], sentLinks: [], credentials: [], linkSignIns: [], nextUser: null, pending: 0, kept: 0, wiped: 0, sources: [], serverGets: {}, writes: [],
    cache: null, clock: 0, freezeCache: function () { F.cache = JSON.parse(JSON.stringify(docs)); },
    seed: function (all) { Object.keys(all).forEach(function (k) { if (all[k] === null) delete docs[k]; else docs[k] = JSON.parse(JSON.stringify(all[k])); }); },   // null: no such record
    setUser: function (u) { currentUser = u; } };

  /* ---------- the rules, in JavaScript ---------- */
  var ANY = ['admin', 'pastor', 'rosters', 'kids', 'member'], STAFF = ['admin', 'pastor', 'rosters', 'kids'];
  var PIN_RE = /^c?[0-9]+-[0-9]+@pin\.church-hub\.invalid$/;
  function ctx() {
    // A number-and-PIN sign-in: its made-up address (not verified) has its own roles document like any email
    var code = !!(currentUser && PIN_RE.test(String(currentUser.email || '')));
    var email = currentUser ? String(currentUser.email).toLowerCase() : '', r = email ? docs['roles/' + email] : null;
    // A sign-in shared by several people (one email address): every role they have, and every one of them
    var ids = (r && r.personId ? [r.personId] : []).concat((r && r.also) || []);
    return { signedIn: !!(currentUser && (code || currentUser.emailVerified)), code: code, uid: currentUser ? currentUser.uid : '', email: email, role: r ? r.role : '', roles: r ? r.roles || [r.role] : [], me: r && r.personId ? r.personId : '', ids: ids,
      robot: !!(currentUser && !code && r && r.role === 'robot' && r.uid && r.uid === currentUser.uid), langs: (r && r.langs) || [], can: (r && r.can) || [],
      standIn: !!(r && (r.standInFrom || 0) <= Date.now() && Date.now() <= (r.standInTo || 0)) };
  }
  var PIN = '@pin.church-hub.invalid';
  /** A PIN account's own access entry, made with a code (firestore.rules pinClaim). */
  function pinClaim(c, id, a, after) {
    var inv = docs['invites/' + a.invite], invAfter = after['invites/' + a.invite], pl = after['pinLogins/' + a.login] || {};
    return c.code && id === c.email && onlyKeys(a, ['role', 'roles', 'personId', 'also', 'people', 'invite', 'name', 'linkedAt', 'login', 'pinV', 'uid'])
      && a.role === 'member' && JSON.stringify(a.roles) === '["member"]' && JSON.stringify(a.also) === '[]' && JSON.stringify(a.people) === '{}' && a.uid === c.uid
      && id === a.login + '-' + a.pinV + PIN && !!inv && inv.personId === a.personId && !inv.usedBy && Date.now() < inv.expires
      && !!invAfter && invAfter.usedBy === c.uid && pl.v === a.pinV;
  }
  function is(c, list) { return c.signedIn && !!c.role && c.roles.some(function (x) { return list.indexOf(x) >= 0; }); }
  /** What Pastors can do: Administrators always; Pastors with the tick on their access-list entry. */
  function may(c, x) { return is(c, ['admin']) || (is(c, ['pastor']) && c.can.indexOf(x) >= 0); }
  function rosterer(c) { return is(c, ['admin', 'rosters']) || may(c, 'rosters'); }
  /** A send of someone on this sign-in who is of the church office (firestore.rules mailOut hers), and what the robot may note on a send. */
  function mailHers(c, d) { return rosterer(c) && !!d && isMe(c, d.by); }
  var MAIL_ROBOT = ['sent', 'fail', 'days', 'status', 'cur', '_at'];
  /* Drafts and team leaders (firestore.rules, "rosters": the same names there) */
  function rosterSwitch(x) { return (docs['rosterConfig/main'] || {})[x] === true; }
  function draftsOn() { return rosterSwitch('draftsOn'); }
  function allLeaders() { var by = (docs['rosterConfig/leaders'] || {}).by || {}; return Object.keys(by).map(function (k) { return by[k]; }).join(' ').split(' '); }
  function anyTeamLeader(c) { return is(c, ANY) && meIn(c, allLeaders()); }
  function ledAfter(after, id) { return (((after || {})['rosterConfig/leaders'] || {}).by || {})[id] || ''; }
  function sameLeaders(line, ids) { return ids.length ? JSON.stringify(line.split(' ')) === JSON.stringify(ids) : line === ''; }
  /** rosterConfig/leaders: one team's line (lastTeam), as that team's own leaders are after the write (firestore.rules okLeaders). */
  function okLeaders(d, was, after) {
    var t = d.lastTeam, map = !!d.by && typeof d.by === 'object' && !Array.isArray(d.by), team = (after || {})['teams/' + t];
    return onlyKeys(d, ['by', 'lastTeam']) && typeof t === 'string' && !!t && map && Object.keys(d.by).map(function (k) { return d.by[k]; }).join(' ').length <= 20000
      && onlyChanges(was || {}, d.by, [t]) && sameLeaders(d.by[t] === undefined ? '' : d.by[t], (team && team.leaderIds) || []);
  }
  function leadsTeam(c, id) { return is(c, ANY) && meIn(c, docs['teams/' + id].leaderIds || []); }   // a missing team fails
  function rostersTeam(c, id) { return leadsTeam(c, id) && (docs['teams/' + id].rosteredBy || 'office') === 'leaders'; }
  function periodState(ym) { return docs['rosterPeriods/' + ym] ? docs['rosterPeriods/' + ym].state : ''; }   // for a leader's changes: a month with no record isn't open
  function okPeriod(ym, d) {
    return /^20[0-9][0-9]-(0[1-9]|1[0-2])$/.test(ym) && onlyKeys(d, ['state', 'teams', 'lastTeam', 'publishedAt', 'publishedBy', 'createdAt', 'updatedAt'])
      && ['draft', 'ready', 'published'].indexOf(d.state) >= 0 && typeof (d.teams || {}) === 'object' && !Array.isArray(d.teams) && (d.state === 'published' || draftsOn());
  }
  function marksOwnTeam(c, b, a) {
    return onlyChanges(b, a, ['teams', 'lastTeam', 'updatedAt']) && ['draft', 'ready'].indexOf(b.state) >= 0 && typeof a.lastTeam === 'string' && !!a.lastTeam
      && onlyChanges(b.teams || {}, a.teams, [a.lastTeam]) && ['draft', 'ready'].indexOf(a.teams[a.lastTeam]) >= 0 && rostersTeam(c, a.lastTeam);
  }
  /** A team's leaders open a later month early, as a draft that names only their own team (firestore.rules rosterPeriods opensOwn). */
  function opensOwn(c, ym, d) {
    return d.state === 'draft' && typeof d.lastTeam === 'string' && !!d.lastTeam && isMap(d.teams) && onlyKeys(d.teams, [d.lastTeam]) && d.teams[d.lastTeam] === 'draft'
      && !!docs['teams/' + d.lastTeam] && rostersTeam(c, d.lastTeam) && ym > new Date().toISOString().slice(0, 7);
  }
  var DECLINE = ['leader', 'next', 'team'];   // teams/{id}.onDecline (firestore.rules okTeam)
  /* A team's leaders ask their own team about days away (firestore.rules awayAsks: leadsAsk, okTeamAsk; messages awayNote) */
  function leadsAsk(c, d) { return !!d && typeof d.teamId === 'string' && !!d.teamId && !!docs['teams/' + d.teamId] && rostersTeam(c, d.teamId); }
  function okTeamAsk(c, d) {
    var date = function (x) { return typeof x === 'string' && /^20[0-9][0-9]-[0-1][0-9]-[0-3][0-9]$/.test(x); }, pool = (docs['teamPools/' + d.teamId] || {}).ids || [];
    return leadsAsk(c, d) && onlyKeys(d, ['from', 'to', 'people', 'free', 'away', 'fromId', 'fromName', 'teamId', 'createdAt', 'updatedAt'])
      && date(d.from) && date(d.to) && d.from <= d.to && sameList(d.free, []) && sameList(d.away, [])
      && isMe(c, d.fromId) && (d.fromName === undefined || (typeof d.fromName === 'string' && d.fromName.length <= 120))
      && Array.isArray(d.people) && d.people.length > 0 && d.people.length <= 300 && d.people.every(function (x) { return pool.indexOf(x) >= 0; });
  }
  function awayNote(c, a, after) {
    var q = (after || {})['awayAsks/' + a.turns[0]] || docs['awayAsks/' + a.turns[0]];
    return a.turns.length === 1 && leadsAsk(c, q) && a.to.every(function (x) { return (q.people || []).indexOf(x) >= 0; });
  }
  /* Roster reminders (firestore.rules "Roster reminders"; js/remind.js) */
  function isTs(v) { return !!v && v.__serverTs === true; }
  function tsMs(v) { return !v ? 0 : v.__serverTs ? nowMs() : (v.seconds || 0) * 1000; }
  function dayMs(date) { var d = String(date).split('-').map(Number); return Date.UTC(d[0], d[1] - 1, d[2]); }
  function okReminders(d) {
    var or = function (x, v) { return x === undefined ? v : x; }, clock = function (x) { return typeof x === 'string' && /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(x); };
    var wd = function (x) { return Number.isInteger(x) && x >= 0 && x <= 6; }, n = or(d.nudgeDays, 7), lim = or(d.smsLimit, 100);
    return typeof or(d.remindOn, false) === 'boolean' && wd(or(d.firstDay, 3)) && clock(or(d.firstAt, '10:00')) && wd(or(d.lastDay, 5)) && clock(or(d.lastAt, '10:00'))
      && Number.isInteger(n) && n >= 1 && n <= 28 && clock(or(d.quietFrom, '20:00')) && clock(or(d.quietTo, '07:00'))
      && typeof or(d.smsOn, false) === 'boolean' && Number.isInteger(lim) && lim >= 0 && lim <= 5000 && okKinds(d, or, clock);
  }
  // Each kind's switch, days before the service and time (firestore.rules okKinds; js/remind.js settings)
  function okKinds(d, or, clock) {
    var before = function (x, most) { return Number.isInteger(x) && x >= 1 && x <= most; };
    return ['nudgeOn', 'firstOn', 'lastOn', 'dayBeforeOn'].every(function (k) { return typeof or(d[k], true) === 'boolean'; })
      && before(or(d.nudgeBefore, 7), 28) && before(or(d.firstBefore, 4), 7) && before(or(d.lastBefore, 2), 7) && clock(or(d.nudgeAt, '10:00')) && clock(or(d.dayBeforeAt, '16:00'));
  }
  // Someone switched reminders off (firestore.rules offNote): their own published, undeclined turn; the roster team only; the change on the
  // database already (push: the serving notifications off, or no device left); the id ro_<email|sms|push>_<person>_<today, UTC>
  function offNote(mid, m) {
    var w = mid.split('_')[1], t = docs['assignments/' + m.turns[0]], rp = docs[(w === 'push' ? 'pushTo/' : 'remindPrefs/') + m.fromId], team = (docs['settings/church'] || {}).rosterTeam || [];
    var today = new Date(nowMs()).toISOString().slice(0, 10);
    return ['email', 'sms', 'push'].indexOf(w) >= 0 && mid === 'ro_' + w + '_' + m.fromId + '_' + today && !!t && t.personId === m.fromId && shownTurn(t) && t.status !== 'declined'
      && m.to.every(function (x) { return team.indexOf(x) >= 0; }) && m.to.indexOf(m.fromId) < 0 && !!rp && (w === 'push' ? rp.r === false || rp.subs.length === 0 : w === 'email' ? rp.email === false : rp.sms === false);
  }
  /** A person's own devices and switches (firestore.rules pushTo okPush). */
  function okPush(d, was) {
    var all = Array.isArray(d.subs) ? d.subs.join(',') : null, bool = function (x) { return x === undefined || typeof x === 'boolean'; };
    return onlyKeys(d, ['subs', 'r', 'm', 'c', 'seen', 'updatedAt', '_at']) && (d.updatedAt === undefined || (typeof d.updatedAt === 'string' && d.updatedAt.length <= 40))
      && all !== null && d.subs.length <= 5 && all.length <= 4000 && /^(https:\/\/[A-Za-z0-9:\/._~%?&=+-]+([|][A-Za-z0-9_-]+){2}[|](android|ios|desk)[|][0-9]{4}-[0-9]{2},?){0,5}$/.test(all)
      && bool(d.r) && bool(d.m) && bool(d.c) && (d._at === undefined || isTs(d._at)) && (d.seen === undefined || isTs(d.seen) || JSON.stringify(d.seen) === JSON.stringify(was.seen));
  }
  function robotNote(id, m) {
    var tn = m.turns, s = Array.isArray(tn) && docs['serveSwaps/' + tn[0]], hear;
    if (!s || !onlyKeys(m, ['kind', 'roster', 'turns', 'fromId', 'fromName', 'to', 'title', 'audience', 'body', 'deliveredBy', 'readBy', 'createdAt', 'updatedAt', '_at'])) return false;
    if (m.kind !== 'roster' || m.fromId !== 'robot' || (m.fromName || '') !== '' || (m.title || '') !== '' || (m.audience || '') !== '' || (m.body || '') !== ''
      || !sameList(m.deliveredBy, []) || !sameList(m.readBy, []) || tn.length !== 1 || s.mode !== 'next' || !Array.isArray(m.to)) return false;
    var when = function (x) { return /^[0-9T:.Z+-]{0,40}$/.test(x === undefined ? '' : String(x)) && (x === undefined || typeof x === 'string'); };
    if (!when(m.createdAt) || !when(m.updatedAt)) return false;   // dates only, no words
    if (m.roster === 'cover') return s.status === 'asked' && sameList(m.to, [s.toId]) && id === 'chain_' + tn[0] + '_' + (s.asked || []).length;
    hear = hearsTurn(tn[0]);
    return m.roster === 'needed' && s.status === 'needed' && m.to.length > 0 && m.to.every(function (x) { return hear.indexOf(x) >= 0; }) && id === 'needed_' + tn[0];
  }
  var SMS_KEYS = ['sms', 'smsAt', 'smsBy', 'smsHow', 'smsTeam', 'smsPos', 'smsOffAt', 'smsOffBy'];
  function remindOffice(c) { return is(c, ['admin', 'pastor', 'rosters']); }
  function changed(b, a) { var out = []; Object.keys(b || {}).concat(Object.keys(a || {})).forEach(function (k) { if (out.indexOf(k) < 0 && JSON.stringify((b || {})[k]) !== JSON.stringify((a || {})[k])) out.push(k); }); return out; }
  function okPrefs(d, was) {
    var str = function (x) { return x === undefined || typeof x === 'string'; };
    return onlyKeys(d, ['email', 'sms', 'smsAt', 'smsBy', 'smsHow', 'smsTeam', 'smsPos', 'smsOffAt', 'smsOffBy', 'away', 'createdAt', 'updatedAt', '_at'])
      && (d.email === undefined || typeof d.email === 'boolean') && (d.sms === undefined || typeof d.sms === 'boolean') && ['', 'me', 'leader', 'office'].indexOf(d.smsHow || '') >= 0
      && str(d.smsBy) && str(d.smsTeam) && str(d.smsPos) && str(d.smsOffBy) && Array.isArray(d.away || []) && (d.away || []).length <= 40
      && (d.away || []).every(function (x) { return typeof x === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}~[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(x); });   // dates only
  }
  function smsOnNow(c, d, was, how, pid) {
    return d.sms === true && was.sms !== true && isTs(d.smsAt) && isMe(c, d.smsBy || '') && (how !== 'me' || d.smsBy === pid) && d.smsHow === how && (how === 'leader' || (!(d.smsTeam || '') && !(d.smsPos || '')))
      && JSON.stringify(d.smsOffAt) === JSON.stringify(was.smsOffAt) && (d.smsOffBy || '') === (was.smsOffBy || '');
  }
  function smsOffNow(c, d, was) {
    return (d.sms || false) === false && was.sms === true && isTs(d.smsOffAt) && isMe(c, d.smsOffBy || '')
      && !changed(was, d).some(function (k) { return ['smsAt', 'smsBy', 'smsHow', 'smsTeam', 'smsPos'].indexOf(k) >= 0; });
  }
  function smsSame(d, was) { return !changed(was, d).some(function (k) { return SMS_KEYS.indexOf(k) >= 0; }); }
  function smsLeader(c, pid, d) {
    var pos = d.smsPos || '', po = docs['positions/' + pos];
    return is(c, ANY) && !!pos && !!(d.smsTeam || '') && !!po && po.teamId === d.smsTeam && !!docs['teams/' + d.smsTeam] && leadsTeam(c, d.smsTeam) && !!docs['skills/' + pid + '_' + pos];
  }
  function okChoice(c, pid, d, was) {
    return okPrefs(d, was) && ((mine(c, pid) && (smsSame(d, was) || smsOnNow(c, d, was, 'me', pid) || smsOffNow(c, d, was)))
      || (remindOffice(c) && (smsSame(d, was) || smsOnNow(c, d, was, 'office') || smsOffNow(c, d, was)))
      || (changed(was, d).every(function (k) { return SMS_KEYS.concat(['updatedAt', '_at']).indexOf(k) >= 0; }) && (smsOnNow(c, d, was, 'leader') || smsOffNow(c, d, was)) && smsLeader(c, pid, d)));
  }
  /** remindTo: exactly what js/remind.js copyFor makes from People (p) and the choices (k); never for someone who has left or died
   *  (as the rule: active false, or the category Deceased or Former member) */
  function okCopy(d, p, k) {
    if (!p || p.active === false || p.category === 'Deceased' || p.category === 'Former member') return false; k = k || {};
    return onlyKeys(d, ['email', 'mobile', 'name', 'lang', 'forTurn', 'forAt', 'createdAt', 'updatedAt', '_at']) && typeof d.email === 'string' && typeof d.mobile === 'string' && !!(d.email || d.mobile)
      && (d.email === '' || (d.email === (p.email || '') && k.email !== false))
      && (d.mobile === '' || (d.mobile === (p.mobile || '') && !(p.email || '') && k.sms === true))
      && (d.name === undefined || (typeof d.name === 'string' && (d.name === '' || d.name === (p.preferredName || '') || d.name === (p.firstName || ''))))
      && (d.lang === undefined || (typeof d.lang === 'string' && /^[A-Za-z-]{0,10}$/.test(d.lang)));
  }
  function aboutTurn(pid, tid) {
    var t = docs['assignments/' + tid], sv = t && docs['services/' + t.serviceId], w = docs['serveSwaps/' + tid];
    if (!t || !sv) return false;
    var ms = dayMs(sv.date), now = nowMs();
    return shownTurn(t) && !sv.cancelled && ms + 864e5 > now && ((t.personId === pid && t.status !== 'declined' && (ms <= now + 691200000 || t.status === 'pending'))
      || (!!w && w.mode === 'next' && w.status === 'asked' && w.toId === pid));
  }
  function thisMonth() { return new Date(nowMs()).toISOString().slice(0, 7); }
  function okNote(tid, d, was, after) {
    var t = docs['assignments/' + tid], sv = t && docs['services/' + t.serviceId];
    var grows = function (k) { var l = d[k] || [], o = was[k] || []; return Array.isArray(l) && l.length <= 30 && l.every(function (x, i) { return l.indexOf(x) === i; }) && o.every(function (x) { return l.indexOf(x) >= 0; }); };
    if (!t || !sv || !onlyKeys(d, ['personId', 'teamId', 'date', 'mail', 'sms', 'fail', 'v', '_at']) || !grows('mail') || !grows('sms') || !grows('fail')) return false;
    var all = (d.mail || []).concat(d.sms || []).concat(d.fail || []);
    if ((d.mail || []).some(function (x) { return (d.sms || []).indexOf(x) >= 0; })) return false;   // one reminder, one way
    if (!all.every(function (x) { return typeof x === 'string'; }) || all.join(',').length > 2000 || !/^[A-Za-z0-9:_,-]*$/.test(all.join(','))) return false;   // no words
    var k = (d.sms || []).length - (was.sms || []).length, u = 'smsUse/' + thisMonth();
    return (d.v || 0) === (was.v || 0) + 1 && shownTurn(t) && (d.personId || '') === t.personId && (d.teamId || '') === (t.teamId || '') && (d.date || '') === sv.date
      && (k === 0 || (!!after[u] && (after[u].sent || 0) === ((docs[u] || {}).sent || 0) + k));
  }
  /* "Ask the next free person" (firestore.rules serveSwaps: startsChain, movesChain; js/roster.js chainStart, chainNext).
   * Where this copy has was null (a create), the rules pass {} and fresh true - the console refuses a bare null; the same decision. */
  function nowMs() { return Date.now() + (F.clock || 0); }
  function okUntil(ms) { return Number.isInteger(ms) && ms > nowMs() && ms <= nowMs() + 86700000; }
  function chainAsking(d) { return d.mode === 'next' && d.status === 'asked'; }
  function late(d) { return nowMs() > (d.untilMs || 0); }
  function sameList(x, y) { return JSON.stringify(x || []) === JSON.stringify(y || []); }
  /** Who is listed as free for a turn: its own list while it still carries one, else its stand-in record (firestore.rules free). */
  function free(id, turn) { return (turn.cover || []).length ? turn.cover : (docs['standIns/' + id] || {}).ids || []; }
  function startsChain(c, id, d, was, turn) {
    var ch = d.chain, bf = d.before || [], tid = turn && turn.teamId;
    var earlier = was ? [].concat(was.before || [], was.asked || [], was.toIds || [], [was.fromId, was.toId || '']).filter(Boolean) : [];
    return d.status === 'asked' && !!d.fromId && isMe(c, d.fromId) && !!turn && turn.personId === d.fromId && shownTurn(turn)
      && onlyKeys(d, ['mode', 'fromId', 'fromName', 'toId', 'toName', 'toIds', 'nos', 'chain', 'names', 'asked', 'before', 'untilMs', 'teamId', 'serviceId', 'positionId', 'status', 'turn', 'createdAt', 'updatedAt'])
      && ['fromName', 'toName'].every(function (k) { return d[k] === undefined || (typeof d[k] === 'string' && d[k].length <= 120); })
      && typeof tid === 'string' && !!tid && d.teamId === tid && (docs['teams/' + tid].onDecline || 'leader') === 'next'
      && Array.isArray(ch) && ch.length > 0 && ch.length <= 8 && ch.every(function (x) { return free(id, turn).indexOf(x) >= 0; }) && ch.indexOf(d.fromId) < 0
      && Array.isArray(bf) && bf.length <= 60 && !ch.some(function (x) { return bf.indexOf(x) >= 0; })
      && sameList(d.asked, [ch[0]]) && d.toId === ch[0] && sameList(d.toIds, []) && sameList(d.nos, []) && okUntil(d.untilMs)
      && (!was || (earlier.every(function (x) { return bf.indexOf(x) >= 0; })
        && ((was.fromId === d.fromId && (was.mode !== 'next' ? ['asked', 'declined'].indexOf(was.status) >= 0 : was.status === 'stopped')) || (was.status === 'taken' && was.toId === d.fromId))));
  }
  function movesChain(was, now) {
    var n = (was.asked || []).length;
    if (n >= 3 || n >= was.chain.length) return now.status === 'needed' && now.toId === '' && (now.toName || '') === '' && onlyChanges(was, now, ['status', 'toId', 'toName', 'updatedAt']);
    return now.status === 'asked' && now.toId === was.chain[n] && sameList(now.asked, was.asked.concat([was.chain[n]])) && okUntil(now.untilMs)
      && typeof (now.toName || '') === 'string' && (now.toName || '').length <= 120 && onlyChanges(was, now, ['toId', 'toName', 'asked', 'untilMs', 'updatedAt']);
  }
  function movedChain(c, s) { return meIn(c, s.asked || []) || isMe(c, s.fromId) || rosterer(c) || (!!s.teamId && leadsTeam(c, s.teamId)); }
  function okTeam(id, d, was, after) {
    var l = d.leaderIds || [];
    return ['office', 'leaders'].indexOf(d.rosteredBy || 'office') >= 0 && Array.isArray(l) && l.length <= 20 && DECLINE.indexOf(d.onDecline || 'leader') >= 0 && (JSON.stringify(l) === JSON.stringify(was || []) || sameLeaders(ledAfter(after, id), l));
  }
  function shownTurn(d) { return (d.state === undefined ? 'published' : d.state) === 'published'; }
  function okTurnState(d) { return draftsOn() ? ['draft', 'published'].indexOf(d.state) >= 0 : shownTurn(d); }
  function hasTeam(d) { return typeof d.teamId === 'string' && !!d.teamId && typeof d.periodId === 'string' && !!d.periodId; }
  function leaderTurn(c, d) {
    return rostersTeam(c, d.teamId) && docs['positions/' + d.positionId].teamId === d.teamId && docs['services/' + d.serviceId].date.slice(0, 7) === d.periodId
      && (periodState(d.periodId) === 'published' ? d.state === 'published' && rosterSwitch('allowLeaderPostPublishEdits')
        : ['draft', 'ready'].indexOf(periodState(d.periodId)) >= 0 && d.state === 'draft' && d.status === 'pending');
  }
  function okLeaderTurn(c, d) {
    return onlyKeys(d, ['serviceId', 'positionId', 'personId', 'status', 'source', 'reason', 'cover', 'coverNames', 'state', 'periodId', 'teamId', 'declinedAt', 'trainee', 'askedAt', 'updatedBy', 'lineupId', 'practised', 'swapped', 'createdAt', 'updatedAt'])
      && (d.lineupId === undefined || (typeof d.lineupId === 'string' && d.lineupId.length <= 40))
      && isMe(c, d.updatedBy) && (d.askedAt === undefined || Number.isInteger(d.askedAt))
      && typeof d.personId === 'string' && !!d.personId && ['pending', 'accepted', 'declined'].indexOf(d.status) >= 0 && (d.reason === undefined || (typeof d.reason === 'string' && d.reason.length <= 300));
  }
  /* Two people swap (firestore.rules trades, handsOver, and the last line of takesOver): x is the asker's turn, s the ask, s.swap the other turn.
   * This copy can't show one thing: in the rules' "a || b", an a that stops with an error spoils a b that is true (tests/rules-rostering.mjs, two people on one sign-in) */
  function trades(x, s, after) {
    var who = function (all, id) { return ((all || {})['assignments/' + id] || {}).personId; };
    var to = (s.toIds || [])[0];
    return s.status === 'asked' && !!s.nos && !s.nos.length && nowMs() < s.untilMs && !!to && who(docs, x) === s.fromId && who(docs, s.swap) === to && who(after, x) === to && who(after, s.swap) === s.fromId
      && ((after || {})['serveSwaps/' + x] || {}).status === 'taken';
  }
  function handsOver(id, b, a, after) {
    var s = docs['serveSwaps/' + a.swapped];
    return onlyChanges(b, a, ['personId', 'status', 'swapped', 'updatedAt']) && shownTurn(b) && b.status !== 'declined' && a.status === 'accepted' && !!s && s.swap === id && trades(a.swapped, s, after);
  }
  /* Serving together (firestore.rules groups: asks, leaves) */
  function textOf(v, n, need) { return v === undefined ? !need : typeof v === 'string' && v.length <= n && (!need || v.length > 0); }
  function asksTogether(c, d) { return mine(c, d.byId) && d.memberIds.indexOf(d.byId) >= 0 && Array.isArray(d.memberIds) && d.memberIds.length <= 12 && textOf(d.byName, 80); }
  function leavesGroup(c, b, a) {
    var was = b.memberIds, now = a.memberIds, gone = was.filter(function (x) { return now.indexOf(x) < 0; });
    return is(c, ANY) && onlyChanges(b, a, ['memberIds', 'updatedAt', '_at']) && now.every(function (x) { return was.indexOf(x) >= 0; }) && now.length === was.length - 1 && gone.length === 1 && meIn(c, gone);
  }
  /* Teams (groups with kind lineup; firestore.rules groups okLineup) */
  function isLineup(d) { return !!d && d.kind === 'lineup'; }
  function okLineup(d) {
    var str = function (x, n) { return typeof x === 'string' && x.length > 0 && x.length <= n; };
    return onlyKeys(d, ['kind', 'name', 'teamId', 'memberIds', 'seats', 'times', 'every', 'weeks', 'ifAway', 'leaderId', 'rest', 'order', 'note', 'createdAt', 'updatedAt'])
      && str(d.teamId, 40) && str(d.name, 60) && Array.isArray(d.memberIds) && d.memberIds.length <= 12 && Array.isArray(d.seats) && d.seats.length <= 16
      && Array.isArray(d.times || []) && (d.times || []).length <= 12 && ['weekly', 'fortnightly', 'monthly', 'quarterly'].indexOf(d.every || 'fortnightly') >= 0
      && typeof (d.weeks || '') === 'string' && /^[1-5]{0,5}$/.test(d.weeks || '') && ['standin', 'short', 'standdown'].indexOf(d.ifAway || 'standin') >= 0
      && (!d.leaderId || d.memberIds.indexOf(d.leaderId) >= 0) && typeof (d.rest || false) === 'boolean' && typeof (d.note || '') === 'string' && (d.note || '').length <= 300;
  }
  /* How someone serves in a position (firestore.rules ranks, okHow, eases): written again here on purpose, not shared with js/serving.js */
  var RANKS = { '': 2, weekly: 1, fortnightly: 2, monthly: 3, occasional: 4, quarterly: 5, emergency: 6, 'break': 7 };
  function word(f) { return typeof f === 'string' && RANKS.hasOwnProperty(f); }
  function isMap(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  function okHow(d) {
    var t = d.times === undefined ? [] : d.times, a = d.at === undefined ? {} : d.at, r = d.pause === undefined ? {} : d.pause;
    if (!Array.isArray(t) || !isMap(a) || !isMap(r)) return false;
    var ends = Object.keys(r).map(function (k) { return r[k]; });
    return word(d.frequency === undefined ? '' : d.frequency) && t.length <= 12 && Object.keys(a).length <= 6 && Object.keys(a).every(function (k) { return word(a[k]) && a[k] !== ''; })
      && ends.length <= 7 && ends.every(function (x) { return typeof x === 'string'; }) && /^([0-9]{4}-[0-9]{2}-[0-9]{2}|,){0,13}$/.test(ends.join(',')) && t.concat(Object.keys(a), Object.keys(r)).join('').length <= 800;
  }
  function eases(now, was) {
    var a = now.at || {}, b = was.at || {}, t = was.times || [], n = now.times || [], f = function (d) { return RANKS[d.frequency === undefined ? '' : d.frequency]; };
    return f(now) >= f(was) && (!t.length || (n.length > 0 && n.every(function (x) { return t.indexOf(x) >= 0; })))
      && Object.keys(a).every(function (k) { return k in b && RANKS[a[k]] >= RANKS[b[k]]; })   // an unknown word: undefined, so never
      && Object.keys(b).every(function (k) { return k in a || (n.length > 0 && n.indexOf(k) < 0) || f(now) >= RANKS[b[k]]; });   // a line gone, the service still served: the others' word is no more often
  }
  /** A person's own record: how often, which services and breaks, and only less where someone looks first. */
  function ownChange(b, a) {
    return onlyChanges(b, a, ['frequency', 'times', 'at', 'pause', 'updatedAt']) && okHow(a) && ((docs['positions/' + b.positionId] || {}).signup === 'open' || eases(a, b));
  }
  function joinsTeam(c, id, d) {
    var pos = docs['positions/' + d.positionId];
    return onlyKeys(d, ['personId', 'positionId', 'frequency', 'times', 'at', 'pause', 'trainee', 'offerId', 'createdAt', 'updatedAt']) && typeof d.personId === 'string' && !!d.personId
      && id === d.personId + '_' + d.positionId
      && okHow(d) && typeof (d.trainee || false) === 'boolean'
      && ((isMe(c, d.personId) && pos.signup === 'open') || (leadsTeam(c, pos.teamId) && offered(d, pos.teamId)));
  }
  /** Their own offer to join this role, still waiting, as it was before the write (firestore.rules offered). */
  function offered(d, tid) {
    var o = docs['serveOffers/' + d.offerId];   // none: fails
    return o.status === 'waiting' && o.kind === 'join' && o.personId === d.personId && o.positionId === d.positionId && (o.teamId || '') === tid;
  }
  function hearsTurn(id) { var t = docs['assignments/' + id]; return ((docs['settings/church'] || {}).rosterTeam || []).concat((t.teamId && (docs['teams/' + t.teamId] || {}).leaderIds) || []); }
  function leaderNote(c, a, mid) {
    var k = a.roster, id = a.turns[0], one = a.to.length === 1, team = (docs['settings/church'] || {}).rosterTeam || [];
    if (k === 'off' && !docs['assignments/' + id]) { var g = docs['goneStaff/assignments~' + id]; return one && a.turns.length === 1 && !!g.teamId && g.personId === a.to[0] && rostersTeam(c, g.teamId) && rosterSwitch('allowLeaderPostPublishEdits'); }
    if (k === 'ask' || k === 'off') { var t = docs['assignments/' + id]; return one && a.turns.length === 1 && t.personId === a.to[0] && shownTurn(t) && !!t.teamId && rostersTeam(c, t.teamId) && rosterSwitch('allowLeaderPostPublishEdits') && docs['rosterPeriods/' + t.periodId].state === 'published'; }
    if (k === 'lead') return one && (rosterer(c) || anyTeamLeader(c)) && allLeaders().concat(team).indexOf(a.to[0]) >= 0;
    if (k === 'offer') { var o = docs['serveOffers/' + id]; return one && o.personId === a.to[0] && (rosterer(c) || (!!o.teamId && leadsTeam(c, o.teamId))); }
    if (k !== 'joined' && !(k === 'welcome' && mid === 'welcome_' + id)) return false;
    var s = docs['skills/' + id], tid = docs['positions/' + s.positionId].teamId;
    if (k === 'joined') return isMe(c, s.personId) && a.to.every(function (x) { return team.concat(docs['teams/' + tid].leaderIds || []).indexOf(x) >= 0; });
    return one && s.personId === a.to[0] && (rosterer(c) || leadsTeam(c, tid));
  }
  /** Service dates: Administrators, Roster coordinators, Pastors and the church secretary, never an attendee (firestore.rules services setsDates). */
  function setsDates(c) { return is(c, ['admin', 'rosters', 'pastor']) || secretary(c); }
  /** The secretary: chosen in Settings, and a Church Partner herself (checks only her own record: Firestore's steps). */
  function secretary(c) { var ex = (docs['settings/church'] || {}).rosterExtra || []; return is(c, ANY) && c.ids.some(function (id) { return id && ex.indexOf(id) >= 0 && partnerPerson(id); }); }
  /** "Let the people serving know" from a Pastor, the roster office or the church secretary (firestore.rules messages dayNote). */
  function dayNote(c, a) {
    var t = docs['assignments/' + a.turns[0]], s = t && docs['services/' + t.serviceId];
    return a.to.length === 1 && a.turns.length === 1 && !!s && t.personId === a.to[0] && shownTurn(t) && t.status !== 'declined' && (s.cancelled === true) === (a.roster === 'cancelled') && setsDates(c);
  }
  var SMALL = ['rosters', 'kids', 'member'];
  function smallRoles(d) { return SMALL.indexOf(d.role) >= 0 && (d.roles || [d.role]).every(function (x) { return SMALL.indexOf(x) >= 0; }); }
  function okRoles(d) { return (d.roles || []).every(function (x) { return ANY.indexOf(x) >= 0; }) && Array.isArray(d.also || []) && (d.also || []).length <= 3; }
  function isMe(c, pid) { return !!pid && c.ids.indexOf(pid) >= 0; }
  function meIn(c, list) { return c.ids.some(function (x) { return (list || []).indexOf(x) >= 0; }); }
  function mine(c, pid) { return is(c, ANY) && isMe(c, pid); }
  function onlyChanges(b, a, keys) {
    var all = {}; Object.keys(b || {}).concat(Object.keys(a || {})).forEach(function (k) { all[k] = 1; });
    return Object.keys(all).every(function (k) { return JSON.stringify((b || {})[k]) === JSON.stringify((a || {})[k]) || keys.indexOf(k) >= 0; });
  }
  function onlyKeys(a, keys) { return Object.keys(a || {}).every(function (k) { return keys.indexOf(k) >= 0; }); }
  var KIDS_CONSENTS = ['Children’s medical notes', 'Photos'];
  function inCare(c, gid) { return is(c, ANY) && meIn(c, docs['careGroups/' + gid].memberIds); }   // a missing group fails
  /** Settings -> Who can see what: Roster coordinators and Children's ministry may see every care group (settings seeCare). */
  function seesCare(c) { var on = (docs['settings/church'] || {}).seeCare || []; return ['rosters', 'kids'].some(function (r) { return is(c, [r]) && on.indexOf(r) >= 0; }); }
  function leadsCare(c, gid) { return is(c, ANY) && meIn(c, (docs['careGroups/' + gid].leaderIds || [])); }
  function checks(c, lang) { return is(c, ANY) && c.langs.indexOf(lang) >= 0; }   // checks translations in that language
  function child(id) { return docs['people/' + id].familyRole === 'child'; }   // a missing person fails, as get() does in the rules
  /** The Archive's readers and record managers: Administrators and Council members. */
  function keeper(c) { return is(c, ['admin']) || (is(c, ['pastor']) && isMe(c, (docs['settings/church'] || {}).seniorPastorId || '')); }
  /** What a record's own access lets a Council member do (firestore.rules recordAllows - never 'church', on purpose). */
  function recordAllows(c, d) {
    return (d.access === 'private' && keeper(c)) || (d.access === 'all' && is(c, ANY))
      || (d.access === 'office' && is(c, ['admin', 'pastor']))
      || (!!(d.bodyId || '') && is(c, ANY) && meIn(c, docs['leaderBodies/' + d.bodyId].memberIds || [])) || mine(c, d.shownTo || '');
  }
  /** Reading: Administrators, everyone for "The whole church", Council members within the record's own access (firestore.rules seesRecord). */
  function seesRecord(c, d) { return is(c, ['admin']) || (d.access === 'church' && is(c, ANY)) || (councilMember(c) && recordAllows(c, d)); }
  function councilMember(c) {
    return is(c, ANY) && c.ids.some(function (pid) { return !!docs['archivePreviewMembers/' + pid]; });
  }
  /** Church Partner access or an attendee (firestore.rules partnerHere / attendee / attendeeMay). */
  function partnerPerson(pid) { var p = docs['people/' + pid]; return !!p && ['Church Partner', 'Staff'].indexOf(p.category || '') >= 0; }
  function attendee(c) { return is(c, ANY) && !is(c, STAFF) && !c.ids.some(partnerPerson); }
  function attendeeMay(c, x) {
    var on = (docs['settings/church'] || {}).attendeeCan; on = Array.isArray(on) ? on : ['names', 'write'];
    return is(c, ANY) && (!attendee(c) || on.indexOf(x) >= 0);
  }
  function rector(c) { return is(c, ['pastor']) && isMe(c, (docs['settings/church'] || {}).seniorPastorId || ''); }
  /** Everyone's leave: Administrators and the Rector; managing it: Administrators and the Rector with the "leave" tick (firestore.rules leaveAll, leaveMay). */
  function leaveAll(c) { return is(c, ['admin']) || rector(c); }
  function leaveMay(c) { return is(c, ['admin']) || (rector(c) && c.can.indexOf('leave') >= 0); }
  // messages: the sender's own name – first or known-as name and surname (spaces and capitals aside)
  function squash(x) { return String(x).toLowerCase().replace(/ /g, ''); }
  function senderNamed(m) {
    var str = function (v) { return typeof v === 'string' ? v : ''; }, okS = function (v) { return v === undefined || (typeof v === 'string' && v.length <= 120); };
    if (!okS(m.fromName) || !okS(m.audience)) return false;
    var p = docs['people/' + m.fromId]; if (!p) return false;
    var n = squash(str(m.fromName));
    return n === squash(str(p.firstName) + str(p.lastName)) || n === squash(str(p.preferredName) + str(p.lastName));
  }
  function minister(pid) { var p = docs['people/' + pid]; return !!p && p.appRole === 'pastor'; }
  /** Under 18 (firestore.rules minor; js/access.js under18): a child in the household (people/{id}), or a birth date after today's date
   *  18 years ago (UTC) – the birth date from details/{id}, where the app keeps it; no details record: no birth date. */
  function minorRec(id) {
    if ((docs['people/' + id] || {}).familyRole === 'child') return true;
    var d = docs['details/' + id] || {}, b = typeof d.birthDate === 'string' ? d.birthDate : '', t = new Date(nowMs()).toISOString();
    return /^[0-9]{4}-[0-9]{2}-[0-9]{2}/.test(b) && b.slice(0, 10) > String(Number(t.slice(0, 4)) - 18) + t.slice(4, 10);
  }
  /** Who a message goes to when someone who may be under 18 (pid) is in it (firestore.rules sentWith): base, and for someone under 18 also the first
   *  group with anyone in it once mine is left out, named by label; nobody else, nobody twice. */
  function sentWith(a, mine, base, pid, label) {
    var st = docs['settings/church'] || {}, want = base, aud = '';
    if (minorRec(pid)) {
      var grps = [st.childMinisterIds || [], st.secretaryIds || [], st.seniorPastorId ? [st.seniorPastorId] : []].map(function (g) { return g.filter(function (x) { return mine.indexOf(x) < 0; }); });
      var gi = grps.map(function (g) { return g.length > 0; }).indexOf(true);
      if (gi < 0) return false;
      want = base.concat(grps[gi]); aud = ['children', 'secretary', 'rector'][gi];
    }
    return label === aud && a.to.every(function (x) { return want.indexOf(x) >= 0; }) && want.every(function (x) { return a.to.indexOf(x) >= 0; })
      && a.to.length === want.filter(function (x, i) { return want.indexOf(x) === i; }).length;
  }
  /** A department's leader to someone with a published place there (about turn; firestore.rules ledNote), an Administrator or a Pastor who leads too. */
  function ledNote(c, a) {
    var t = typeof a.aboutId === 'string' && a.aboutId ? docs['assignments/' + a.aboutId] : null;
    return !!t && shownTurn(t) && !!t.teamId && !!docs['teams/' + t.teamId] && leadsTeam(c, t.teamId) && !!docs['people/' + t.personId]
      && sentWith(a, c.ids.concat([t.personId]), [t.personId], t.personId, a.groupId === undefined ? '' : a.groupId);
  }
  /** A personal message that went to more than one person: a shared conversation (firestore.rules mayDirect and the delete line). */
  function shared(m) { return m.kind === 'direct' && (m.to || []).length > 1; }
  function mayDirect(c, a) {
    if (a.kind !== 'direct') return false;
    var was = a.replyTo ? docs['messages/' + a.replyTo] : null;
    if (was && shared(was) && ('about' in was || 'replyTo' in was) && was.fromId === a.to[0] && meIn(c, was.to))   // everyone in it, in that order, without the replier's own sign-in
      return JSON.stringify(a.to) === JSON.stringify([was.fromId].concat(was.to).filter(function (x) { return c.ids.indexOf(x) < 0; }));
    if (a.to.length !== 1 || isMe(c, a.to[0])) return false;
    if (a.replyTo) {
      var o = docs['messages/' + a.replyTo];
      return !!o && meIn(c, o.to || []) && o.fromId === a.to[0] && (attendeeMay(c, 'reply') || (attendeeMay(c, 'write') && minister(a.to[0])) || o.kind === 'library');   // a librarian answers
    }
    if (!attendeeMay(c, 'write')) return false;
    if (!a.groupId) return minister(a.to[0]);
    var g = docs['careGroups/' + a.groupId];
    return !!g && g.type === 'life' && meIn(c, g.memberIds || []) && (g.leaderIds || []).indexOf(a.to[0]) >= 0;
  }
  function lifeAnswers(c, d) { var g = docs['careGroups/' + d.groupId]; return is(c, ['admin', 'pastor']) || (is(c, ANY) && !!g && meIn(c, g.leaderIds || [])); }   // firestore.rules lifeAsks answers (no group: refused)
  function librarian(c) { return is(c, ['admin']) || (is(c, ANY) && meIn(c, (docs['settings/church'] || {}).librarianIds || [])); }
  /* The Library's reviews (firestore.rules bookReviews: the same names) */
  function isMap(v) { return !!v && typeof v === 'object' && !Array.isArray(v) && !v.__serverTs; }
  function seesNames(c) { var on = (docs['settings/church'] || {}).attendeeCan; return !attendee(c) || (Array.isArray(on) ? on : ['names', 'write']).indexOf('names') >= 0; }
  /** firestore.rules okStars: one item's score, the item named in `last` (personId~bookId), exactly s and c, two whole numbers; `last` at most 100 characters. */
  function okStars(b, a) {
    var bid = typeof a.last === 'string' ? a.last.split('~')[1] : undefined, x = bid !== undefined && isMap(a.b) ? a.b[bid] : null;
    return isMap(x) && onlyChanges((b || {}).b || {}, a.b, [bid]) && Object.keys(x).length === 2 && Number.isInteger(x.s) && Number.isInteger(x.c) && a.last.length <= 100;
  }
  function okWriter(pid, name) {
    var p = docs['people/' + pid], first = p.preferredName ? p.preferredName : (p.firstName || '');   // a missing person fails
    return p.familyRole !== 'child' && p.active !== false && name === (first + ' ' + (p.lastName || '')).trim();
  }
  function okReview(id, d) {
    return onlyKeys(d, ['bookId', 'personId', 'name', 'stars', 'text', 'agreed', 'notice', 'at', 'hidden', 'hiddenBy', 'hiddenAt', 'hiddenWhy', 'former'])
      && typeof d.bookId === 'string' && typeof d.personId === 'string' && id === d.personId + '~' + d.bookId
      && Number.isInteger(d.stars) && d.stars >= 1 && d.stars <= 5 && typeof d.text === 'string' && d.text.length >= 2 && d.text.length <= 1000
      && typeof d.name === 'string' && d.name.length <= 100 && (d.name.length > 0 || d.former === true)
      && d.agreed === true && Number.isInteger(d.notice) && typeof d.hidden === 'boolean';
  }
  function goneOrLeft(pid) { var p = docs['people/' + pid]; return !p || p.active === false; }
  function pendingLibraryLoan(d, c) {
    return !!d && d.status === 'pending' && d.back === '' && d.visitor === false && typeof d.personId === 'string' && isMe(c, d.personId) &&
      typeof d.name === 'string' && d.name.length > 0 && d.name.length <= 100 && typeof d.mobile === 'string' && d.mobile.length >= 7 && d.mobile.length <= 30 &&
      ['note', 'title'].every(function (k) { return d[k] === undefined || (typeof d[k] === 'string' && d[k].length <= 300); }) &&
      ['out', 'due'].every(function (k) { return d[k] === undefined || (typeof d[k] === 'string' && d[k].length <= 40); }) &&
      Object.keys(d).every(function (k) { return ['bookId', 'title', 'personId', 'name', 'mobile', 'visitor', 'out', 'due', 'back', 'note', 'status', 'requestedAt', 'createdAt', 'updatedAt'].indexOf(k) >= 0; });
  }
  /** Community board and Marketplace (firestore.rules communityPerson, keepsPart, okCommunity, changesItem). */
  function communityPerson(c) { return is(c, ANY) && !attendee(c); }
  function keepsPart(c, p) {
    var st = docs['settings/church'] || {}, chosen = st.keepers || {};
    return is(c, ANY) && (Object.prototype.hasOwnProperty.call(chosen, p) ? meIn(c, chosen[p] || []) : (is(c, ['admin', 'pastor']) || meIn(c, st.rosterExtra || []))) && !attendee(c);
  }
  var DAY31 = 31 * 86400000, CM_KEYS = ['kind', 'title', 'body', 'personId', 'name', 'status', 'endsAt', 'renews', 'note', 'by', 'decidedAt', 'doneAt', 'reports', 'createdAt', 'updatedAt'];
  function in31(ms) { return Number.isInteger(ms) && ms <= Date.now() + DAY31; }
  function okCommunity(p, d) {
    var str = function (v, n) { return v === undefined || (typeof v === 'string' && v.length <= n); };
    var base = typeof d.title === 'string' && d.title.length > 0 && d.title.length <= 80 && str(d.body, p === 'market' ? 1000 : 600) && typeof d.personId === 'string' && str(d.name, 60)
      && ['waiting', 'live', 'change', 'declined', 'done'].indexOf(d.status) >= 0 && Number.isInteger(d.endsAt) && Number.isInteger(d.renews || 0) && (d.renews || 0) <= 2
      && str(d.note, 300) && str(d.by, 60) && Array.isArray(d.reports || []) && (d.reports || []).length <= 50;
    if (!base) return false;
    if (p === 'board') return onlyKeys(d, CM_KEYS.concat(['phone'])) && ['need', 'offer', 'notice', 'thanks'].indexOf(d.kind) >= 0 && str(d.phone, 30);
    return onlyKeys(d, CM_KEYS.concat(['price', 'offer', 'condition', 'category', 'area', 'photos', 'thumb'])) && ['sale', 'wanted', 'free'].indexOf(d.kind) >= 0
      && typeof (d.price || 0) === 'number' && (d.price || 0) >= 0 && str(d.condition, 20) && str(d.category, 20) && str(d.area, 60)
      && Number.isInteger(d.photos || 0) && (d.photos || 0) <= 3 && str(d.thumb, 60000);
  }
  /** The board tick in Settings -> Attendees (firestore.rules attendeeCan('board')): off until ticked. */
  function boardTick() { var on = (docs['settings/church'] || {}).attendeeCan; return (Array.isArray(on) ? on : ['names', 'write']).indexOf('board') >= 0; }
  function seesItem(c, p, d) { return (p === 'board' && ['live', 'done'].indexOf(d.status) >= 0 && is(c, ANY) && boardTick()) || communityPerson(c) && (['live', 'done'].indexOf(d.status) >= 0 || isMe(c, d.personId) || keepsPart(c, p)); }
  function communityPolicy(p) {
    return { read: function (c, id, d) { return !!d && seesItem(c, p, d); },
      write: function (c, op, id, b, a) {
        if (op === 'delete') return (is(c, ANY) && isMe(c, b.personId)) || keepsPart(c, p);
        if (op === 'create') return communityPerson(c) && isMe(c, a.personId) && okCommunity(p, a) && a.status === 'waiting' && in31(a.endsAt) && !a.note && !(a.renews || 0) && !(a.reports || []).length;
        if (!okCommunity(p, a)) return false;
        if ('_at' in b) { b = Object.assign({}, b); delete b._at; }   // firestore.rules changesItem: an old _at may go with any change (okCommunity takes no new one)
        var poster = is(c, ANY) && isMe(c, b.personId) && a.personId === b.personId && (
          (a.status === 'waiting' && in31(a.endsAt) && (a.renews || 0) === (b.renews || 0) && !(a.reports || []).length && !a.by && !a.decidedAt)
          || (b.status === 'live' && a.status === 'done' && onlyChanges(b, a, ['status', 'doneAt', 'updatedAt']))
          || (b.status === 'live' && onlyChanges(b, a, ['endsAt', 'renews', 'updatedAt']) && (a.renews || 0) === (b.renews || 0) + 1 && in31(a.endsAt))
          || (p === 'market' && b.status === 'live' && onlyChanges(b, a, ['price', 'updatedAt']) && (a.price || 0) < (b.price || 0)));
        var before = b.reports || [], after = a.reports || [];
        return (onlyChanges(b, a, ['reports', 'updatedAt']) && b.status === 'live' && Array.isArray(before) && before.every(function (x) { return after.indexOf(x) >= 0; })
            && after.filter(function (x) { return before.indexOf(x) < 0; }).every(function (x) { return c.ids.indexOf(x) >= 0; }) && communityPerson(c))   // a report first, as firestore.rules
          || poster || (onlyChanges(b, a, ['status', 'note', 'by', 'decidedAt', 'endsAt', 'reports', 'updatedAt']) && ['live', 'change', 'declined'].indexOf(a.status) >= 0 && in31(a.endsAt) && keepsPart(c, p));
      } };
  }
  /** A private message about a notice or listing (firestore.rules aboutItem). */
  function aboutItem(c, a) {
    var p = a.about || '', x = (p === 'board' || p === 'market') ? docs[p + '/' + (a.aboutId || '')] : null;
    return a.kind === 'direct' && a.to.length === 1 && !a.replyTo && !!x && !isMe(c, a.to[0]) && x.personId === a.to[0] && ((x.status === 'live' && communityPerson(c)) || keepsPart(c, p));
  }
  /** Midweek Groups online: this week's links (firestore.rules postsLife, okStudy, mayPostStudy). */
  function postsLife(c, g) { return is(c, ANY) && !!g && g.type === 'life' && (meIn(c, g.leaderIds || []) || (meIn(c, g.memberIds || []) && (g.roles || {})[c.me] === 'coleader')); }
  function okLink(u) { return u === undefined || (typeof u === 'string' && u.length <= 500 && (u === '' || /^https?:\/\/[^ ]+$/.test(u))); }
  function okStudy(d) {
    return onlyKeys(d, ['groupId', 'groupName', 'date', 'time', 'meet', 'notes', 'topic', 'open', 'showFrom', 'to', 'fromId', 'fromName', 'createdAt', 'updatedAt'])
      && typeof d.groupId === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(d.date || '') && /^[0-2][0-9]:[0-5][0-9]$/.test(d.time || '')
      && okLink(d.meet) && okLink(d.notes) && (d.meet || '') + (d.notes || '') !== '' && (d.topic === undefined || (typeof d.topic === 'string' && d.topic.length <= 120))
      && (d.open === undefined || typeof d.open === 'boolean') && (d.showFrom === undefined || Number.isInteger(d.showFrom)) && Array.isArray(d.to) && d.to.length <= 3000;
  }
  function mayPostStudy(c, d) { var g = docs['careGroups/' + d.groupId]; return !!g && (is(c, ['admin', 'pastor']) || postsLife(c, g)) && d.to.every(function (x) { return (g.memberIds || []).indexOf(x) >= 0; }); }
  /** Events (firestore.rules organises, okEvent, seesEvent, okSignup, mayJoin). */
  function organises(c) {
    var st = docs['settings/church'] || {}, chosen = st.organisers || {};
    return is(c, ANY) && (Object.prototype.hasOwnProperty.call(chosen, 'events') ? meIn(c, chosen.events || []) : (is(c, ['admin', 'pastor']) || meIn(c, st.rosterExtra || []))) && !attendee(c);
  }
  function okEvent(d) {
    var str = function (v, n) { return v === undefined || (typeof v === 'string' && v.length <= n); }, day = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/, clock = /^[0-2][0-9]:[0-5][0-9]$/;
    return onlyKeys(d, ['title', 'about', 'date', 'time', 'end', 'place', 'address', 'who', 'signup', 'closes', 'guests', 'email', 'status', 'byId', 'byName', 'createdAt', 'updatedAt'])
      && typeof d.title === 'string' && d.title.length > 0 && d.title.length <= 80 && str(d.about, 1500) && day.test(d.date || '') && clock.test(d.time || '')
      && (!d.end || clock.test(d.end)) && str(d.place, 80) && str(d.address, 160) && ['all', 'partners'].indexOf(d.who) >= 0 && typeof d.signup === 'boolean'
      && (!d.closes || day.test(d.closes)) && Number.isInteger(d.guests || 0) && (d.guests || 0) >= 0 && (d.guests || 0) <= 10
      && (d.email === undefined || typeof d.email === 'boolean') && ['live', 'cancelled'].indexOf(d.status) >= 0 && str(d.byName, 100);
  }
  function seesEvent(c, d) { return is(c, ANY) && !!d && ((d.who || 'all') === 'all' || !attendee(c)); }
  function okSignup(id, d) {
    return onlyKeys(d, ['eventId', 'by', 'people', 'names', 'guests', 'email', 'lang', 'mailed', 'addedBy', 'createdAt', 'updatedAt']) && typeof d.eventId === 'string' && typeof d.by === 'string'
      && id === d.eventId + '_' + d.by && Array.isArray(d.people) && d.people.length > 0 && d.people.length <= 12 && Array.isArray(d.names || []) && (d.names || []).length <= 12
      && Number.isInteger(d.guests || 0) && (d.guests || 0) >= 0 && (d.guests || 0) <= 10 && typeof (d.email || '') === 'string' && (d.email || '').length <= 200
      && Array.isArray(d.mailed || []) && (d.mailed || []).length <= 2 && typeof (d.addedBy || '') === 'string';
  }
  function mayJoin(c, d) {
    var e = docs['events/' + d.eventId];
    return !!e && e.signup === true && e.status === 'live' && (d.guests || 0) <= (e.guests || 0) && (!d.email || e.email === true) && seesEvent(c, e);
  }
  function staffer(c) { return is(c, ['admin', 'pastor', 'rosters', 'kids']); }
  function mayAdd(c, d) {
    var e = docs['events/' + d.eventId];
    return staffer(c) && !!d.addedBy && isMe(c, d.addedBy) && !d.email && !(d.mailed || []).length && !!e && e.signup === true && e.status === 'live' && (d.guests || 0) <= (e.guests || 0);
  }
  /** Petty cash (firestore.rules "Petty cash"; the sums are js/petty.js, loaded in the page). */
  // Petty cash acts as the signed-in person's main record only (firestore.rules passes me() along, to stay within 1000 steps)
  function pme(c, pid) { return !!pid && pid === c.me; }
  function pin(c, list) { return !!c.me && (list || []).indexOf(c.me) >= 0; }
  function pettyKeeper(c) {
    var st = docs['settings/church'] || {}, chosen = st.keepers || {};
    return is(c, ANY) && ('petty' in chosen ? pin(c, chosen.petty || []) : pin(c, st.rosterExtra || []));
  }
  function pettyBoss(c) { return is(c, ['admin']) || pettyKeeper(c); }
  function pettySeesAll(c) { return pettyBoss(c) || councilMember(c); }
  function pettyLevel() { var v = (docs['settings/church'] || {}).pettyLevel; return v === undefined ? 50000 : v; }
  function pettySelfOk(t) { return typeof t.selfApprove === 'boolean' ? t.selfApprove : (docs['settings/church'] || {}).pettySelfApprove === true; }
  /** Who is told why someone can't serve (firestore.rules hearersOk): a Pastor with "settings" adds one person to rosterExtra, nobody on their own
   *  sign-in and no Pastor; anyone else new in rosterTeam is an Administrator or Roster coordinator by their record, two at most. No record: refused. */
  function hearersOk(c, b, a) {
    var list = function (d, k) { return d[k] === undefined ? [] : d[k]; }, lists = [list(a, 'rosterExtra'), list(b, 'rosterExtra'), list(a, 'rosterTeam'), list(b, 'rosterTeam')];
    if (!lists.every(Array.isArray)) return false;
    var less = function (x, y) { return x.filter(function (id) { return y.indexOf(id) < 0; }); }, x = less(lists[0], lists[1]), y = less(less(lists[2], lists[3]), lists[0]);
    var hears = function (roles, yes) { return function (id) { var p = docs['people/' + id]; return !isMe(c, id) && !!p && (roles.indexOf(p.appRole === undefined ? '' : p.appRole) >= 0) === yes; }; };
    return x.length < 2 && y.length < 3 && x.every(hears(['pastor'], false)) && y.every(hears(['admin', 'rosters'], true));
  }
  function pettySettingsSame(b, a) {
    return JSON.stringify(a.pettyLevel) === JSON.stringify(b.pettyLevel) && JSON.stringify(a.pettySelfApprove) === JSON.stringify(b.pettySelfApprove)
      && JSON.stringify((a.keepers || {}).petty) === JSON.stringify((b.keepers || {}).petty);
  }
  var cents = function (v) { return Number.isInteger(v) && v >= 0 && v <= 100000000; };
  function okTin(d) {
    return onlyKeys(d, ['name', 'kind', 'users', 'float', 'low', 'selfApprove', 'colour', 'active', 'cash', 'steps', 'lastEntry', 'closedTo', 'by', 'createdAt', 'updatedAt'])
      && (d.closedTo === undefined || typeof d.closedTo === 'string')
      && typeof d.name === 'string' && d.name.length > 0 && d.name.length <= 60 && ['shared', 'personal'].indexOf(d.kind) >= 0
      && Array.isArray(d.users) && d.users.length <= 50 && (d.kind === 'shared' || d.users.length === 1) && Number.isInteger(d.float) && d.float >= 0
      && (d.low === undefined || (Number.isInteger(d.low) && d.low >= 0)) && (d.selfApprove === undefined || typeof d.selfApprove === 'boolean')
      && typeof d.active === 'boolean' && Number.isInteger(d.cash) && Number.isInteger(d.steps);
  }
  function okEntry(d) {
    var s = function (v, n) { return v === undefined || (typeof v === 'string' && v.length <= n); };
    return onlyKeys(d, ['tin', 'type', 'kind', 'taken', 'amount', 'what', 'category', 'date', 'by', 'status', 'keeperOk', 'secondOk', 'slipAt', 'slipLost',
        'note', 'backNote', 'voidBy', 'voidReason', 'paidBy', 'belowZero', 'step', 'month', 'decidedAt', 'createdAt', 'updatedAt', 'toTin', 'toStep'])
      && typeof d.tin === 'string' && Petty.TYPES.indexOf(d.type) >= 0 && Petty.STATUSES.indexOf(d.status) >= 0
      && (d.type === 'transfer' ? typeof d.toTin === 'string' && d.toTin !== d.tin && Number.isInteger(d.toStep) && d.kind === undefined && d.taken === undefined && d.slipAt === undefined
        : d.toTin === undefined && d.toStep === undefined)
      && (d.type === 'topup' || d.type === 'transfer' || (d.type === 'adjust' ? ['short', 'over'] : ['cash', 'paid']).indexOf(d.kind) >= 0) && cents(d.amount) && (d.taken === undefined || cents(d.taken))
      && (d.kind !== 'cash' || d.status === 'draft' || d.amount <= (d.taken || 0))
      && s(d.what, 200) && s(d.category, 40) && /^\d{4}-\d{2}-\d{2}$/.test(d.date) && typeof d.by === 'string' && Number.isInteger(d.step)
      && s(d.keeperOk, 1000) && s(d.secondOk, 1000) && s(d.slipAt, 40) && s(d.note, 300) && s(d.backNote, 300) && s(d.voidReason, 300)
      && (d.slipLost === undefined || (onlyKeys(d.slipLost, ['by', 'reason', 'at']) && typeof d.slipLost.reason === 'string' && d.slipLost.reason.length > 0 && d.slipLost.reason.length <= 300));
  }
  // b null for a new entry here; the rules pass {} with fresh true (pettyCash, pettyTransferCash) - the console refuses a bare null
  function pettyCash(c, id, b, a, after) {   // the entry moves the tin's running total by exactly what it does (js/petty.js effect)
    var delta = Petty.effect(a) - Petty.effect(b), t0 = docs['pettyTins/' + a.tin], t1 = after['pettyTins/' + a.tin];
    if (!delta) return a.step === (b ? b.step : 0);
    return !!t0 && !!t1 && t1.steps === t0.steps + 1 && a.step === t1.steps && t1.lastEntry === id && t1.cash === t0.cash + delta && (t1.cash >= 0 || (a.belowZero === true && pettyBoss(c)));
  }
  // Transfers (stage 3, firestore.rules newPettyTransfer, pettyTransferOk, pettyTransferCash): recorded by a Keeper or Administrator,
  // approved by someone else; on approval both tins move, one step each, the tin it comes from never below zero.
  function pettyNewTransfer(c, d) {
    var to = docs['pettyTins/' + d.toTin];
    return d.type === 'transfer' && pettyBoss(c) && pme(c, d.by) && d.status === 'waiting' && d.amount > 0 && !d.keeperOk && !d.secondOk
      && NOT_YET.every(function (k) { return d[k] === undefined; }) && typeof d.note === 'string' && d.note.length > 0 && d.note.length <= 300
      && !!to && to.active === true && pettyOpen(to, d.date);
  }
  function pettyTransferOk(c, b, d) {
    return b.type === 'transfer' && b.status === 'waiting' && ['waiting', 'approved'].indexOf(d.status) >= 0 && (d.status === 'approved') === pettyDone(d) && !pme(c, b.by)
      && onlyChanges(b, d, ['keeperOk', 'secondOk', 'status', 'step', 'toStep', 'decidedAt', 'updatedAt'])
      && ((!b.keeperOk && pme(c, d.keeperOk) && (d.secondOk || '') === (b.secondOk || '') && !pme(c, d.secondOk || '') && pettyBoss(c))
        || (!b.secondOk && !!d.secondOk && (d.keeperOk || '') === (b.keeperOk || '') && maySecondOk(c, d)));
  }
  function pettyTransferCash(id, b, d, after) {
    if (!(b && b.status === 'waiting' && d.status === 'approved')) return d.step === (b ? b.step : 0) && d.toStep === (b ? b.toStep : 0);
    var moved = function (tin, step, delta) { var t0 = docs['pettyTins/' + tin], t1 = after['pettyTins/' + tin];
      return !!t0 && !!t1 && t1.steps === t0.steps + 1 && step === t1.steps && t1.lastEntry === id && t1.cash === t0.cash + delta; };
    return moved(d.tin, d.step, -d.amount) && moved(d.toTin, d.toStep, d.amount) && after['pettyTins/' + d.tin].cash >= 0;
  }
  function pettyDone(d) { return !!d.keeperOk && (d.amount <= pettyLevel() || !!d.secondOk); }
  var hasSlip = function (id, after) { return !!after['pettySlips/' + id]; };
  function mayKeeperOk(c, id, d, t, after) {
    return pme(c, d.keeperOk) && (!d.secondOk || !pme(c, d.secondOk))
      && (d.slipLost ? is(c, ['admin']) && !pme(c, d.by)
        : hasSlip(id, after) && ((!pme(c, d.by) && pettyBoss(c)) || (pme(c, d.by) && pettySelfOk(t) && d.amount <= pettyLevel())));
  }
  function maySecondOk(c, d) { return pme(c, d.secondOk) && !pme(c, d.by) && !pme(c, d.keeperOk || '') && d.amount > pettyLevel() && (is(c, ['admin']) || councilMember(c)); }
  var NOT_YET = ['slipLost', 'voidBy', 'voidReason', 'paidBy', 'belowZero'];
  function pettyNewSpend(c, id, d, after) {
    var t = docs['pettyTins/' + d.tin];
    return d.type === 'spend' && is(c, ANY) && pme(c, d.by) && pin(c, t.users || []) && t.active === true && !d.keeperOk && !d.secondOk
      && NOT_YET.every(function (k) { return d[k] === undefined; })
      && (d.status === 'draft' || (d.status === 'cash-out' && d.kind === 'cash' && d.taken > 0) || (d.status === 'waiting' && d.amount > 0 && hasSlip(id, after)));
  }
  function pettyNewTopUp(c, d) {
    return d.type === 'topup' && pettyBoss(c) && pme(c, d.by) && d.status === 'approved' && d.amount > 0 && d.keeperOk === d.by && !d.secondOk
      && ['kind', 'taken', 'slipLost', 'voidBy', 'voidReason', 'paidBy'].every(function (k) { return d[k] === undefined; }) && !!docs['pettyTins/' + d.tin];
  }
  // Month end (stage 2): nothing dated in or before a tin's closedTo month; adjustments come with the month's record
  function pettyOpen(t, date) { return !!t && date > (t.closedTo || '') + '-31'; }
  function pettyNewAdjust(c, id, d, after) {
    var mid = d.tin + '_' + (d.month || ''), m = after['pettyMonths/' + mid];
    return d.type === 'adjust' && pettyKeeper(c) && pme(c, d.by) && d.status === 'waiting' && d.amount > 0 && !d.keeperOk && !d.secondOk
      && NOT_YET.every(function (k) { return d[k] === undefined; }) && typeof d.note === 'string' && d.note.length > 0 && d.note.length <= 300
      && !docs['pettyMonths/' + mid] && !!m && m.adjust === id;
  }
  function pettyAdjustOk(c, b, d) {
    return b.type === 'adjust' && b.status === 'waiting' && d.status === 'approved' && pme(c, d.keeperOk) && !pme(c, b.by) && is(c, ['admin'])
      && onlyChanges(b, d, ['keeperOk', 'status', 'step', 'belowZero', 'decidedAt', 'updatedAt']);
  }
  function okMonth(id, d) {
    return onlyKeys(d, ['tin', 'month', 'expected', 'counted', 'difference', 'closedBy', 'closedAt', 'note', 'adjust', 'confirmedBy', 'createdAt', 'updatedAt'])
      && typeof d.tin === 'string' && /^\d{4}-\d{2}$/.test(d.month || '') && id === d.tin + '_' + d.month && Number.isInteger(d.expected)
      && Number.isInteger(d.counted) && d.counted >= 0 && d.difference === d.counted - d.expected && (d.note === undefined || (typeof d.note === 'string' && d.note.length <= 300));
  }
  function pettyCloseOk(c, d, after) {
    var t0 = docs['pettyTins/' + d.tin], t1 = after['pettyTins/' + d.tin];
    if (!t0 || !t1 || !pme(c, d.closedBy) || !pettyKeeper(c) || d.confirmedBy !== undefined || d.expected !== t0.cash || t1.closedTo !== d.month || !(d.month > (t0.closedTo || ''))) return false;
    if (!d.difference) return d.adjust === undefined;
    var a = after['pettyEntries/' + (d.adjust || '')];
    return !!(d.note || '').length && !!a && a.type === 'adjust' && a.tin === d.tin && a.month === d.month && a.status === 'waiting'
      && a.amount === Math.abs(d.difference) && a.kind === (d.difference < 0 ? 'short' : 'over') && a.date > d.month + '-31';
  }
  function pettyOwnerEdits(c, id, b, d, after) {
    return b.type === 'spend' && is(c, ANY) && pme(c, b.by) && ['draft', 'cash-out', 'sent-back'].indexOf(b.status) >= 0 && d.by === b.by && d.type === b.type && d.kind === b.kind
      && !d.keeperOk && !d.secondOk && JSON.stringify(d.slipLost) === JSON.stringify(b.slipLost) && ['voidBy', 'voidReason', 'paidBy', 'belowZero'].every(function (k) { return d[k] === undefined; })
      && (b.status === 'draft' || (d.taken || 0) === (b.taken || 0))
      && (d.status === b.status || d.status === 'waiting' || (b.status === 'draft' && d.status === 'cash-out'))
      && (d.status !== 'waiting' || (d.amount > 0 && hasSlip(id, after))) && (d.status !== 'cash-out' || (d.kind === 'cash' && d.taken > 0));
  }
  function pettyApproves(c, id, b, d, after) {
    var t = docs['pettyTins/' + b.tin];
    return b.type === 'spend' && b.status === 'waiting' && ['waiting', 'approved'].indexOf(d.status) >= 0 && (d.status === 'approved') === pettyDone(d)
      && onlyChanges(b, d, ['keeperOk', 'secondOk', 'status', 'decidedAt', 'updatedAt'])
      && ((!b.keeperOk && !!d.keeperOk && (d.secondOk || '') === (b.secondOk || '') && mayKeeperOk(c, id, d, t, after))
        || (!b.secondOk && !!d.secondOk && (d.keeperOk || '') === (b.keeperOk || '') && maySecondOk(c, d)));
  }
  function pettyLostSlip(c, b, d) {
    return is(c, ['admin']) && !pme(c, b.by) && b.type === 'spend' && ['draft', 'cash-out', 'sent-back', 'waiting'].indexOf(b.status) >= 0 && !b.slipLost
      && !!d.slipLost && pme(c, d.slipLost.by) && pme(c, d.keeperOk) && (d.secondOk || '') === (b.secondOk || '') && !pme(c, d.secondOk || '')
      && d.amount > 0 && ['waiting', 'approved'].indexOf(d.status) >= 0 && (d.status === 'approved') === pettyDone(d)
      && onlyChanges(b, d, ['slipLost', 'keeperOk', 'status', 'amount', 'taken', 'step', 'decidedAt', 'updatedAt']) && (b.status === 'draft' || (d.taken || 0) === (b.taken || 0));
  }
  function pettySendsBack(c, b, d) {
    return b.type === 'spend' && pettySeesAll(c) && b.status === 'waiting' && d.status === 'sent-back' && !d.keeperOk && !d.secondOk && !!d.backNote
      && onlyChanges(b, d, ['status', 'keeperOk', 'secondOk', 'backNote', 'decidedAt', 'updatedAt']);
  }
  function pettyReimburses(c, b, d) {
    return pettyBoss(c) && b.type === 'spend' && b.kind === 'paid' && b.status === 'approved' && d.status === 'reimbursed' && pme(c, d.paidBy)
      && onlyChanges(b, d, ['status', 'paidBy', 'belowZero', 'step', 'decidedAt', 'updatedAt']);
  }
  function pettyVoids(c, b, d) {
    return pettyBoss(c) && b.status !== 'voided' && d.status === 'voided' && pme(c, d.voidBy) && !!d.voidReason && (b.type === 'topup' || b.type === 'transfer' || !pme(c, b.by))
      && (b.type !== 'transfer' || b.status === 'waiting')
      && onlyChanges(b, d, ['status', 'voidBy', 'voidReason', 'step', 'decidedAt', 'updatedAt']);
  }
  /* "Download only what changed" (roadmap 032; firestore.rules okAt, stampOnly, gone): these lists' records may carry _at, which
   * must be the server's time; each list's own rule then sees the record without it. A deleted record leaves gone/{list}~{id}. */
  var GONE_LISTS = ['people', 'details', 'directory', 'names', 'pickNames', 'contacts', 'families', 'consents', 'skills',
    'assignments', 'guardians', 'officeNotes', 'teams', 'positions', 'services', 'groups', 'messages', 'blockouts', 'away'];
  var GONE_TIERS = { gone: ['teams', 'positions', 'services', 'away', 'groups', 'directory', 'names'],
    goneStaff: ['people', 'families', 'consents', 'skills', 'assignments', 'guardians', 'messages', 'blockouts', 'pickNames', 'contacts'],
    goneOffice: ['details', 'officeNotes'] };
  function goneNote(c, op, id, a, after, lists) {
    if (op === 'delete') return is(c, ['admin']);
    return is(c, ANY) && onlyKeys(a, ['c', 'id', '_at']) && !!(a._at && a._at.__serverTs) && lists.indexOf(a.c) >= 0
      && typeof a.id === 'string' && id === a.c + '~' + a.id && !!docs[a.c + '/' + a.id] && !(after || {})[a.c + '/' + a.id];
  }
  /** A leader's delete also says who was on the published turn (firestore.rules goneStaff takenOff). */
  function takenOff(c, op, id, a, after) {
    if (op === 'delete' || !is(c, ANY) || a.c !== 'assignments' || id !== 'assignments~' + a.id || (after || {})['assignments/' + a.id]) return false;
    var was = docs['assignments/' + a.id];
    return onlyKeys(a, ['c', 'id', '_at', 'personId', 'teamId', 'by']) && isMe(c, a.by) && !!(a._at && a._at.__serverTs) && shownTurn(was) && was.status !== 'declined' && !!a.personId && a.personId === was.personId && !!a.teamId && a.teamId === was.teamId;
  }
  function withoutAt(d) { if (!d || typeof d !== 'object') return d; var o = JSON.parse(JSON.stringify(d)); delete o._at; return o; }
  /* ---------- Pastoral care and visits (firestore.rules "Pastoral care and visits"; docs/PASTORAL-VISITS-PLAN.md) ---------- */
  function pcSt() { return docs['settings/church'] || {}; }
  function pcCoord(c) { return is(c, ANY) && meIn(c, pcSt().careCoordIds || []); }
  function pcTeam(c) { return is(c, ['pastor']) || pcCoord(c); }
  function pcEntry(pid) { var e = docs['care/' + pid]; if (!e) throw new Error('no entry'); return e; }   // a missing entry fails, as get() does
  function pcNamed(c, e) { return is(c, ANY) && meIn(c, (e || {}).visitors || []); }
  function pcLeads(c, g) { return typeof g === 'string' && g !== '' && leadsCare(c, g); }
  function pcLeader(c) { return is(c, ANY) && meIn(c, (docs['settings/careLeads'] || {}).ids || []); }
  function pcSec(c) { return meIn(c, pcSt().secretaryIds || []); }
  function pcIllList(c) { return docs['settings/careLeads'] !== undefined && (pcSec(c) || pcLeader(c)); }   // careIll: the list of secretaries joined with get(settings/careLeads)
  function pcMc(c) { return is(c, ANY) && meIn(c, pcSt().careConcernIds || []) && !is(c, ['pastor']); }
  function pcKeepMs() { var k = pcSt().visitsKeep; return 30 * (k === undefined ? 60 : k) * 864e5; }
  function pcStr(v, n) { return v === undefined || (typeof v === 'string' && v.length <= n); }
  var PC_ENTRY = ['open', 'level', 'why', 'since', 'levelOn', 'levelEnd', 'where', 'place', 'ward', 'gid', 'visitors', 'forGroup', 'forList', 'card',
    'consent', 'consentOn', 'consentBy', 'kin', 'pray', 'prayText', 'comm', 'two', 'ref', 'op', 'out', 'loss', 'lossWho', 'first', 'onTime', 'last', 'lastKind',
    'lastBy', 'lastMin', 'plan', 'due', 'dueKind', 'dueSet', 'minDue', 'done', 'closedAt', 'closedWhy', 'closedBy', 'times', 'hold', 'holdBy', 'log', 'createdAt', 'updatedAt', '_at'];
  var PC_TOUCH = ['first', 'onTime', 'last', 'lastKind', 'lastBy', 'lastMin', 'plan', 'due', 'dueKind', 'minDue', 'done', 'consent', 'consentOn',
    'consentBy', 'kin', 'pray', 'prayText', 'forGroup', 'forList', 'log', 'updatedAt', '_at'];
  function pcOkE(pid, d, w, after) {
    var sh = d.open === true && (d.consent === 'person' || d.consent === 'kin'), due = after['careDue/' + pid], log = d.log || [];
    return onlyKeys(d, PC_ENTRY) && typeof d.open === 'boolean' && Number.isInteger(d.level) && d.level >= 0 && d.level <= 4 && Array.isArray(d.visitors) && d.visitors.length <= 4
      && typeof d.gid === 'string' && ['none', 'person', 'kin', 'no'].indexOf(d.consent) >= 0 && pcStr(d.ward, 40) && pcStr(d.kin, 60) && pcStr(d.prayText, 300)
      && log.length <= 30 && /^[A-Za-z0-9 :>_|.-]*$/.test(log.join('|')) && d.forGroup === (sh ? d.gid : '') && d.forList === (sh && (d.level === 1 || d.level === 2))
      && pcOkI(pid, d, after) && (d.hold || false) === (w.hold || false)
      && (d.open ? !!due && (due.due || '') === (d.due || '')
        : d.level === 0 && d.visitors.length === 0 && ['recovered', 'moved', 'died', 'declined', 'other'].indexOf(d.closedWhy) >= 0 && (d.closedWhy !== 'declined' || d.consent === 'no') && !due
          && (w.open === false ? JSON.stringify(d.closedAt) === JSON.stringify(w.closedAt) && (d.closedWhy === 'declined') === (w.closedWhy === 'declined') : isTs(d.closedAt)));
  }
  // The Seriously ill list's small record (firestore.rules okI, D3): on the list, exactly these six from the entry (d.where and d.since
  // must be there, as the rules read them directly); off it, none
  function pcOkI(pid, d, after) {
    var r = after['careIll/' + pid];
    if (!d.forList) return !r;
    if (d.where === undefined || d.since === undefined) return false;
    var card = d.card === undefined ? {} : d.card, want = { name: card.name === undefined ? '' : card.name, level: d.level, where: d.where,
      place: d.place === undefined ? '' : d.place, since: d.since, last: d.last === undefined ? '' : d.last };
    return !!r && Object.keys(r).length === 6 && Object.keys(want).every(function (k) { return r[k] === want[k]; });
  }
  function pcOkG(pid, g) { var x = docs['careGroups/' + g]; return !!x && x.type !== 'life' && (x.memberIds || []).indexOf(pid) >= 0; }
  function pcDayMs(day) { return /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(day || '') ? dayMs(day) : NaN; }
  function pcOkV(d) {
    return onlyKeys(d, ['pid', 'hh', 'gid', 'day', 'time', 'ym', 'kind', 'where', 'place', 'lat', 'lng', 'by', 'createdBy', 'writerRole', 'createdAt', 'ill', 'two', 'hasNote', 'notePrivacy', 'paper', 'void', '_at'])
      && typeof d.gid === 'string' && Array.isArray(d.by) && d.by.length <= 6 && d.by.indexOf(d.createdBy) >= 0 && typeof d.ill === 'boolean' && typeof d.hasNote === 'boolean'
      && pcDayMs(d.day) < nowMs() + 2 * 864e5 && d.ym === d.day.slice(0, 7) && ['home', 'hospital', 'carehome', 'church', 'phone', 'other'].indexOf(d.where) >= 0
      && ['visit', 'hospital', 'prayer', 'communion', 'bereavement', 'newcomer', 'welfare', 'call', 'video'].indexOf(d.kind) >= 0
      && pcStr(d.time, 40) && pcStr(d.place, 40) && pcStr(d.two, 40) && pcStr(d.hh, 40);
  }
  // The group a visit is checked against: its own, or (with none) the caring group of the person's entry – a closed entry, or before consent
  function pcVisitGid(d) { var e = docs['care/' + d.pid]; return d.gid !== '' ? d.gid : e && e.gid ? e.gid : ''; }
  function pcWho(c, d) {
    var round = docs['careRounds/' + d.ym], e = docs['care/' + d.pid], gid = pcVisitGid(d), g = docs['careGroups/' + gid];
    return (d.kind === 'communion' && !d.hasNote && meIn(c, pcSt().communionIds || []) && !!round && Object.prototype.hasOwnProperty.call(round.rows || {}, d.pid))
      || is(c, STAFF) || pcCoord(c) || (!!e && pcNamed(c, e)) || (!!g && leadsCare(c, gid) && (g.memberIds || []).indexOf(d.pid) >= 0) || councilMember(c);
  }
  function pcNewVisit(c, d) {
    var e = docs['care/' + d.pid];   // undefined when there is no entry; the rules (okNew) use {} and hasEntry false - the same decision
    return pcOkV(d) && isMe(c, d.createdBy) && isTs(d.createdAt) && d.writerRole === (is(c, ['pastor']) ? 'pastor' : 'other') && d.void === undefined
      && (pcDayMs(d.day) > nowMs() - 60 * 864e5 || pcTeam(c))
      && (e && e.open === true ? d.gid === (e.forGroup || '') && (!d.ill || e.forList === true) : !d.ill && (d.gid === '' || pcOkG(d.pid, d.gid))) && pcWho(c, d);
  }
  function pcOkNote(id, d, after) {
    var v = after['visits/' + d.v];
    return !!v && onlyKeys(d, ['v', 'pid', 'gid', 'privacy', 'writerRole', 'createdBy', 'createdAt', 'text', 'hold', 'about', '_at'])
      && (id === d.v ? d.about === '' : ((id === d.v + '_c' && d.about === '') || (id === d.v + '_m' && d.about === 'minister')) && d.privacy === 3)
      && [1, 2, 3].indexOf(d.privacy) >= 0 && typeof d.text === 'string' && d.text.length > 0 && d.text.length <= 2000 && nowMs() < tsMs(v.createdAt) + 864e5
      && v.pid === d.pid && v.gid === d.gid && v.createdBy === d.createdBy && v.writerRole === d.writerRole;
  }
  function pcReadNote(c, d) {
    if (d.about === 'minister') return isMe(c, d.createdBy) || pcMc(c);   // tested first: no pastor's branch reaches it
    return is(c, ['pastor']) || isMe(c, d.createdBy) || (d.privacy === 1 && (pcCoord(c) || pcNamed(c, docs['care/' + d.pid])))
      || ((d.privacy === 1 || d.privacy === 2) && d.writerRole === 'other' && pcLeads(c, d.gid));
  }
  function pcNeedBy(c, d) { return pcTeam(c) || pcNamed(c, docs['care/' + d.pid]) || pcLeads(c, d.gid); }
  function pcOkN(d) {
    return onlyKeys(d, ['pid', 'gid', 'kind', 'who', 'by', 'text', 'to', 'done', 'doneBy', 'doneOn', 'fromVisit', 'createdBy', 'createdAt', '_at'])
      && ['meal', 'lift', 'errand', 'minister', 'communion', 'other'].indexOf(d.kind) >= 0 && typeof d.done === 'boolean' && pcStr(d.text, 120)
      && onlyKeys(d.to || {}, ['name', 'addr']) && d.gid === (pcEntry(d.pid).forGroup || '');
  }
  function pcToday() { return new Date(nowMs()).toISOString().slice(0, 10).replace(/-/g, ''); }
  function pcOkRef(c, id, d) {
    return isMe(c, d.from) && new RegExp('^' + d.from + '_' + pcToday() + '_[0-4]$').test(id) && isTs(d.at) && d.state === 'new'
      && onlyKeys(d, ['name', 'pid', 'where', 'since', 'knows', 'wantsVisit', 'pray', 'phone', 'urgent', 'from', 'at', 'state', '_at'])
      && typeof d.name === 'string' && d.name.length > 0 && d.name.length <= 80 && pcStr(d.where, 80) && pcStr(d.phone, 20) && pcStr(d.since, 10) && pcStr(d.pid, 40)
      && ['knows', 'wantsVisit', 'pray', 'urgent'].every(function (k) { return d[k] === undefined || typeof d[k] === 'boolean'; });
  }
  function pcFlagBy(c, k) { return k === 'minister' ? pcMc(c) : k === 'concern' ? is(c, ['pastor']) : pcTeam(c) || pcSec(c); }
  function pcReturnOpen(id) { var y = Number(id.slice(0, 4)), m = Number(id.slice(5, 7)); return nowMs() < Date.UTC(m === 12 ? y + 1 : y, m === 12 ? 0 : m, 11); }
  function pcOkT(c, id, d, w, v) {
    var grew = function (k, key) { var a = d[k] || {}, b = w[k] || {}; return changed(b, a).every(function (x) { return x === key; }) && a[key] === (b[key] || 0) + 1; };
    if (!v || !isMe(c, v.createdBy) || d.v === w.v || !v.hh) return false;
    if (id === 'last') return changed(w, d).every(function (k) { return ['v', 'h', '_at'].indexOf(k) >= 0; }) && changed(w.h || {}, d.h || {}).every(function (k) { return k === v.hh; })
      && (d.h || {})[v.hh] === v.day && v.day > ((w.h || {})[v.hh] || '');
    return id === v.ym && changed(w, d).every(function (k) { return ['v', 'n', 'by', '_at'].indexOf(k) >= 0; }) && grew('n', v.kind) && grew('by', v.createdBy);
  }
  /** Visits, notes, needs and referrals: what every list asks for (rules are not filters) – the fake checks each record it would return,
   *  and, where the rules could not prove a list from what it asks for, refuses it as Firestore does (pcAsks). */
  function pcAsks(f, field, op, test) { return f.some(function (x) { return x[0] === field && x[1] === op && test(x[2]); }); }
  var PC_POLICY = {
    care: { read: function (c, pid, d) { return pcTeam(c) || pcNamed(c, d) || pcLeads(c, (d || {}).forGroup); },
      list: function (c, f) { return pcTeam(c) || pcAsks(f, 'visitors', 'array-contains', function (v) { return isMe(c, v); }) || pcAsks(f, 'forGroup', '==', function (g) { return pcLeads(c, g); }); },
      write: function (c, op, pid, b, a, after) {
        if (op === 'delete') return !!b && b.hold !== true && !after['careIll/' + pid] && (may(c, 'privacy') || (pcTeam(c) && b.open === false && nowMs() > tsMs(b.closedAt) + (b.closedWhy === 'declined' ? 30 * 864e5 : pcKeepMs())));
        var w = b || {};
        if (pcTeam(c) && pcOkE(pid, a, w, after) && (a.gid === '' || a.gid === (w.gid || '') || pcOkG(pid, a.gid))) return true;
        if (op === 'update' && (pcNamed(c, b) || pcLeads(c, b.forGroup)) && onlyChanges(b, a, PC_TOUCH) && pcOkE(pid, a, b, after) && (a.consent === b.consent || isMe(c, a.consentBy || ''))) return true;
        return op === 'update' && is(c, ['pastor']) && onlyChanges(b, a, ['hold', 'holdBy', '_at']) && typeof a.hold === 'boolean' && pcOkI(pid, a, after);
      } },
    // The Seriously ill list's small record (D3): the team, the secretary, every Care Group leader; written or removed only beside its entry
    // stamped now (the entry's own check, pcOkI, then holds it), or deleted now (the entry's delete refuses to leave it)
    // – the secretary and the leaders through settings/careLeads, read with get(): with no such record the rule fails for them both
    careIll: { read: function (c) { return pcTeam(c) || pcIllList(c); }, list: function (c) { return pcTeam(c) || pcIllList(c); },
      write: function (c, op, pid, b, a, after) { var e = after['care/' + pid]; return e ? isTs(e._at) : !!docs['care/' + pid]; } },
    careDue: { read: function (c, id) { return c.robot || pcTeam(c) || (/^u_.+/.test(id) && mine(c, id.slice(2))); },
      write: function (c, op, id, b, a, after) {
        var own = /^u_.+/.test(id) && mine(c, id.slice(2));
        if (op === 'delete') return pcTeam(c) || own || may(c, 'privacy');
        var items = a.items || [], e = after['care/' + id];
        if (!onlyKeys(a, ['items', 'to', 'ini', 'due', '_at']) || !Array.isArray(items) || items.length > 60 || !items.every(function (x) { return typeof x === 'string'; })
          || items.join(',').length > 3000 || !/^[A-Za-z0-9:_,-]*$/.test(items.join(',')) || !Array.isArray(a.to) || a.to.length > 30 || !/^[A-Z]{0,4}$/.test(a.ini || '')) return false;
        if (/^u_/.test(id)) return own && JSON.stringify(a.to) === JSON.stringify([id.slice(2)]);   // a person's own: never the team's (firestore.rules okD)
        return pcTeam(c) || (id !== '_church' && !!e && (pcNamed(c, e) || pcLeads(c, e.forGroup || '')) && (e.due || '') === (a.due || ''));
      } },
    visits: { read: function (c, id, d) { return pcTeam(c) || (!!d && (isMe(c, d.createdBy) || meIn(c, d.by || []) || pcLeads(c, d.gid) || (d.ill === true && (pcSec(c) || pcLeader(c))) || pcNamed(c, pcEntry(d.pid)))); },
      list: function (c, f) { return pcTeam(c) || pcAsks(f, 'createdBy', '==', function (v) { return isMe(c, v); }) || pcAsks(f, 'by', 'array-contains', function (v) { return isMe(c, v); })
        || pcAsks(f, 'by', 'array-contains-any', function (v) { return v.some(function (x) { return isMe(c, x); }); }) || pcAsks(f, 'gid', '==', function (g) { return pcLeads(c, g); })
        || (pcAsks(f, 'ill', '==', function (v) { return v === true; }) && (pcSec(c) || pcLeader(c))) || pcAsks(f, 'pid', '==', function (p) { return pcNamed(c, docs['care/' + p]); }); },
      write: function (c, op, id, b, a) {
        if (op === 'create') return is(c, ANY) && pcNewVisit(c, a);
        if (op === 'delete') {
          var e = docs['care/' + b.pid];
          if (e) return e.hold !== true && (may(c, 'privacy') || (pcTeam(c) && e.open === false && nowMs() > tsMs(e.closedAt) + (e.closedWhy === 'declined' ? 30 * 864e5 : pcKeepMs())));
          return may(c, 'privacy') || (pcTeam(c) && nowMs() > tsMs(b.createdAt) + pcKeepMs());
        }
        if (isMe(c, b.createdBy) && nowMs() < tsMs(b.createdAt) + 864e5 && pcOkV(a) && !changed(b, a).some(function (k) { return ['pid', 'createdBy', 'createdAt', 'writerRole', 'gid', 'ill', 'void'].indexOf(k) >= 0; })
          && (a.day === b.day || pcDayMs(a.day) > nowMs() - 60 * 864e5 || pcTeam(c))) return true;
        if (!onlyChanges(b, a, ['void', '_at'])) return false;
        var x = a.void;
        if (x === undefined || x === null) return is(c, ['pastor']);   // only a pastor clears a void
        return b.void === undefined && onlyKeys(x, ['by', 'why', 'at']) && isMe(c, x.by) && isTs(x.at) && typeof x.why === 'string' && x.why.length >= 3 && x.why.length <= 300 && (isMe(c, b.createdBy) || pcTeam(c));
      } },
    visitNotes: { read: function (c, id, d) { return !!d && pcReadNote(c, d); },
      list: function (c, f) { return pcAsks(f, 'about', '==', function (v) { return v === ''; }) || (pcAsks(f, 'about', '==', function (v) { return v === 'minister'; }) && pcAsks(f, 'createdBy', '==', function (v) { return isMe(c, v); })); },   // a list always says which kind of note (firestore.rules can't prove one that doesn't)
      write: function (c, op, id, b, a, after) {
        if (op === 'create') return is(c, ANY) && isMe(c, a.createdBy) && isTs(a.createdAt) && !a.hold && pcOkNote(id, a, after);
        if (op === 'delete') return (b.about === 'minister' ? pcMc(c) : may(c, 'privacy') && b.hold !== true)
          || (pcTeam(c) && b.hold !== true && !after['visits/' + b.v] && (b.about !== 'minister' || nowMs() > tsMs(b.createdAt) + pcKeepMs()));
        if (isMe(c, b.createdBy) && nowMs() < tsMs(b.createdAt) + 864e5 && onlyChanges(b, a, ['text', 'privacy', '_at']) && pcOkNote(id, a, after)) return true;
        return onlyChanges(b, a, ['hold', '_at']) && typeof a.hold === 'boolean' && (b.about === 'minister' ? pcMc(c) : is(c, ['pastor']));
      } },
    careNeeds: { read: function (c, id, d) { return pcTeam(c) || (!!d && (isMe(c, d.who) || isMe(c, d.createdBy) || pcLeads(c, d.gid) || pcNamed(c, pcEntry(d.pid)))); },
      // A list the rules can prove from what it asks: the team; a leader by gid; a named visitor by pid (their own person's needs, as a
      // visitor's phone asks before rewriting the timetable – Store.careNeedsFor); one's own by who or createdBy
      list: function (c, f) {
        return pcTeam(c) || pcAsks(f, 'gid', '==', function (g) { return pcLeads(c, g); }) || pcAsks(f, 'pid', '==', function (p) { return !!docs['care/' + p] && pcNamed(c, pcEntry(p)); })
          || pcAsks(f, 'who', '==', function (v) { return isMe(c, v); }) || pcAsks(f, 'createdBy', '==', function (v) { return isMe(c, v); });
      },
      write: function (c, op, id, b, a) {
        if (op === 'delete') { var ne = docs['care/' + b.pid]; return may(c, 'privacy') || (pcTeam(c) && (!ne || ne.open === false)); }   // with the entry
        if (op === 'create') return isMe(c, a.createdBy) && pcOkN(a) && pcNeedBy(c, a);
        if (pcOkN(a) && pcNeedBy(c, b) && a.pid === b.pid && a.createdBy === b.createdBy) return true;
        return isMe(c, b.who) && onlyChanges(b, a, ['done', 'doneBy', 'doneOn', '_at']) && typeof a.done === 'boolean' && isMe(c, a.doneBy);
      } },
    careRefs: { read: function (c) { return pcTeam(c) || pcSec(c); },   // never the sender
      write: function (c, op, id, b, a) {
        if (op === 'create') return is(c, ANY) && pcOkRef(c, id, a);
        if (op === 'delete') return pcTeam(c) || may(c, 'privacy');
        return (pcTeam(c) || pcSec(c)) && onlyChanges(b, a, ['state', 'handledBy', 'handledAt', 'pid', '_at']) && ['new', 'contacted', 'added', 'closed'].indexOf(a.state) >= 0;
      } },
    careFlags: { read: function (c, id, d) { return c.robot || (!!d && (d.kind === 'minister' ? isMe(c, d.by) || pcMc(c) : is(c, ['pastor']) || (d.kind === 'ref' && pcFlagBy(c, 'ref')))); },
      write: function (c, op, id, b, a, after) {
        if (op === 'create') {
          var src = a.kind === 'ref' ? after['careRefs/' + id] : (a.kind === 'concern' || a.kind === 'minister') ? after['visitNotes/' + id + (a.kind === 'concern' ? '_c' : '_m')] : null;
          return is(c, ANY) && isTs(a.at) && isMe(c, a.by) && a.open === true && onlyKeys(a, ['kind', 'at', 'by', 'open', '_at']) && !!src && (a.kind === 'ref' ? src.from : src.createdBy) === a.by;
        }
        if (!pcFlagBy(c, b.kind)) return false;
        return op === 'delete' || (onlyChanges(b, a, ['doneAt', 'doneBy', 'open', '_at']) && isTs(a.doneAt) && isMe(c, a.doneBy) && a.open === false);
      } },
    careReturns: { read: function (c, id) { return mine(c, id.slice(8)) || pcTeam(c); }, list: function (c) { return pcTeam(c); },   // one's own: one at a time, by id
      write: function (c, op, id, b, a) {
        if (op === 'delete') return pcTeam(c) || may(c, 'privacy');
        return /^[0-9]{4}-[0-9]{2}_.+/.test(id) && mine(c, id.slice(8)) && pcReturnOpen(id) && onlyKeys(a, ['visits', 'calls', 'worse', 'off', 'worseText', 'unmet', 'me', 'meText', 'at', '_at'])
          && ['well', 'tired', 'break'].indexOf(a.me === undefined ? 'well' : a.me) >= 0 && pcStr(a.worseText, 300) && pcStr(a.unmet, 300) && pcStr(a.meText, 300);
      } },
    careTeam: { read: function (c, pid) { return mine(c, pid) || pcTeam(c); },
      write: function (c, op, pid, b, a) { return (op === 'delete' && may(c, 'privacy')) || (pcTeam(c) && (op === 'delete' || onlyKeys(a, ['since', 'trained', 'check', 'renew', 'state', '_at']))); } },
    careRounds: { read: function (c) { return pcTeam(c) || meIn(c, pcSt().communionIds || []); },
      write: function (c, op, id, b, a) {
        if (pcTeam(c)) return true;
        return op === 'update' && is(c, ANY) && meIn(c, pcSt().communionIds || []) && onlyChanges(b, a, ['done', '_at']) && onlyKeys(a.done || {}, Object.keys(b.rows || {}));
      } },
    careMonth: { read: function (c) { return pcTeam(c); }, write: function (c) { return pcTeam(c); } },
    careStats: { read: function (c) { return pcTeam(c) || councilMember(c); },
      write: function (c, op, id, b, a) {
        return pcTeam(c) && (op === 'delete' || (onlyKeys(a, ['ym', 'from', 'to', 'people', 'joined', 'left', 'visits', 'kinds', 'onTime', 'contacts', 'overdue', 'needs', 'needsMet', 'communions',
          'housebound', 'bereave', 'bereaveOn', 'help', 'load5', 'visitors', 'fuel', 'well', 'hard', 'ask', '_at']) && pcStr(a.well, 600) && pcStr(a.hard, 600) && pcStr(a.ask, 600)
          && ['visits', 'joined', 'left', 'onTime', 'contacts', 'overdue', 'needs', 'needsMet', 'communions', 'housebound', 'bereave', 'bereaveOn', 'help', 'load5', 'visitors', 'fuel']
            .every(function (k) { return a[k] === undefined || typeof a[k] === 'number'; })
          && Object.keys(a.people || {}).length <= 4 && Object.keys(a.kinds || {}).length <= 9));
      } },
    visitPlaces: { read: function (c) { return is(c, ANY) && !attendee(c); },
      write: function (c, op, id, b, a) { return (pcTeam(c) || is(c, ['admin'])) && (op === 'delete' || (onlyKeys(a, ['name', 'kind', 'area', 'lat', 'lng', '_at']) && typeof a.name === 'string' && a.name.length <= 80)); } },
    careSent: { read: function (c) { return c.robot; }, write: function (c) { return c.robot; } },
    careTally: { read: function (c) { return pcTeam(c); },
      write: function (c, op, id, b, a) { return op !== 'delete' && (pcTeam(c) || (is(c, ANY) && pcOkT(c, id, a, b || {}, docs['visits/' + a.v]))); } }   // never deleted (firestore.rules)
  };
  /** firestore.rules pcSet: the concern contacts only with careConcernOk (today as yyyymmdd, by the writer); records kept 6 to 60 months. */
  function pcSet(c, a, b) {
    var k = a.visitsKeep === undefined ? 60 : a.visitsKeep, ok = a.careConcernOk;
    return Number.isInteger(k) && k >= 6 && k <= 60 && (a.careCoordIds || []).length <= 2
      && ((JSON.stringify(a.careConcernIds || []) === JSON.stringify((b || {}).careConcernIds || []) && JSON.stringify(ok) === JSON.stringify((b || {}).careConcernOk))
        || ((a.careConcernIds || []).length <= 5 && !!ok && onlyKeys(ok, ['on', 'by']) && ok.on === Number(new Date(nowMs()).toISOString().slice(0, 10).replace(/-/g, '')) && isMe(c, ok.by)
          && !is(c, ['pastor'])));   // never by a pastor, an Administrator who is also one included (decided 11 Dec 2026)
  }
  /** firestore.rules pcNote: Pastoral care's reminders and notices – no words; a code, a record's id or a date, one person. */
  function pcNote(c, id, m) {
    var to0 = (m.to || [])[0], when = function (x) { return x === undefined || (typeof x === 'string' && /^[0-9T:.Z+-]{0,40}$/.test(x)); };
    var base = onlyKeys(m, ['kind', 'care', 'on', 'fromId', 'to', 'title', 'body', 'fromName', 'audience', 'deliveredBy', 'readBy', 'createdAt', 'updatedAt'])
      && m.kind === 'visits' && !m.title && !m.body && !m.fromName && !m.audience && !(m.deliveredBy || []).length && !(m.readBy || []).length
      && isMe(c, m.fromId) && Array.isArray(m.to) && m.to.length === 1 && typeof m.care === 'string' && when(m.createdAt) && when(m.updatedAt) && pcStr(m.on, 60);
    if (!base) return false;
    if (to0 === m.fromId && /^[a-z0-9]{1,8}$/.test(m.care) && new RegExp('^pc_' + m.care + '_[0-9]{8}_' + to0 + '$').test(id)) return true;
    var n = docs['careNeeds/' + m.on], r = docs['careRefs/' + m.on], v = docs['visits/' + m.on];
    return (m.care === 'help' && id === 'pc_help_' + m.on && !!n && to0 === n.who && (pcTeam(c) || isMe(c, n.createdBy) || pcNamed(c, pcEntry(n.pid)) || pcLeads(c, n.gid)))
      || (m.care === 'ack' && id === 'pc_ack_' + m.on && !!r && to0 === r.from && (pcTeam(c) || pcSec(c)))
      || (m.care === 'done' && id === 'pc_done_' + m.on && !!v && to0 === v.createdBy && is(c, ['pastor']))
      || (m.care === 'clist' && new RegExp('^pc_clist_(in|out|same)_[0-9]+_' + to0 + '$').test(id) && is(c, ['admin']));
  }
  /** The robot's pointer on remindTo (forTurn care_<careDue id>): the timetable names the person and the reminders are switched on. */
  function careAbout(pid, x) { return ((docs['careDue/' + x] || {}).to || []).indexOf(pid) >= 0 && pcSt().careRemindOn === true; }
  var POLICY = {
    // Three places by who may read the whole list (firestore.rules goneNote; rules review G1, G2), written only with a real delete
    gone: { read: function (c) { return is(c, ANY); }, write: function (c, op, id, b, a, after) { return goneNote(c, op, id, a, after, GONE_TIERS.gone); } },
    goneStaff: { read: function (c) { return is(c, STAFF); }, write: function (c, op, id, b, a, after) { return goneNote(c, op, id, a, after, GONE_TIERS.goneStaff) || takenOff(c, op, id, a, after); } },
    goneOffice: { read: function (c) { return is(c, ['admin', 'pastor']); }, write: function (c, op, id, b, a, after) { return goneNote(c, op, id, a, after, GONE_TIERS.goneOffice); } },
    events: { read: function (c, id, d) { return c.robot || seesEvent(c, d); },
      write: function (c, op, id, b, a) { return organises(c) && (op === 'delete' || okEvent(a)); } },
    eventSignups: { read: function (c, id, d) { return c.robot || (is(c, ANY) && !!d && (isMe(c, d.by) || meIn(c, d.people || []))) || organises(c) || staffer(c); },
      write: function (c, op, id, b, a) {
        if (op === 'delete') return (is(c, ANY) && isMe(c, b.by)) || organises(c) || (staffer(c) && !!b.addedBy && isMe(c, b.addedBy));
        if (op === 'create') return (is(c, ANY) && isMe(c, a.by) && okSignup(id, a) && !(a.mailed || []).length && mayJoin(c, a)) || (okSignup(id, a) && mayAdd(c, a));
        return (c.robot && onlyChanges(b, a, ['mailed', 'updatedAt']) && Array.isArray(a.mailed || []) && (a.mailed || []).length <= 2)
          || (is(c, ANY) && isMe(c, b.by) && okSignup(id, a) && a.by === b.by && JSON.stringify(a.mailed || []) === JSON.stringify(b.mailed || []) && mayJoin(c, a))
          || (organises(c) && okSignup(id, a))
          || (staffer(c) && !!b.addedBy && isMe(c, b.addedBy) && okSignup(id, a) && a.by === b.by && mayAdd(c, a));
      } },
    studies: { read: function (c, id, d) { return is(c, ['admin', 'pastor']) || (is(c, ANY) && !!d && (d.open === true || meIn(c, d.to || []))); },
      write: function (c, op, id, b, a) {
        if (op === 'delete') return is(c, ['admin', 'pastor']) || postsLife(c, docs['careGroups/' + b.groupId]);
        if (!is(c, ANY) || !okStudy(a) || !mayPostStudy(c, a)) return false;
        return op === 'create' ? isMe(c, a.fromId) : a.groupId === b.groupId;
      } },
    board: communityPolicy('board'), market: communityPolicy('market'),
    marketPhotos: { read: function (c, id) { return seesItem(c, 'market', docs['market/' + id]); },
      write: function (c, op, id, b, a, after) {
        if (op === 'delete') return keepsPart(c, 'market') || (is(c, ANY) && !!docs['market/' + id] && isMe(c, docs['market/' + id].personId));
        var l = (after && after['market/' + id]) || docs['market/' + id];
        return is(c, ANY) && !!l && isMe(c, l.personId) && l.status === 'waiting' && onlyKeys(a, ['data', 'updatedAt', 'createdAt']) && Array.isArray(a.data) && a.data.length <= 3;
      } },
    pettyTins: { read: function (c, id, d) { return pettySeesAll(c) || (is(c, ANY) && !!d && pin(c, d.users || [])); },
      write: function (c, op, id, b, a, after) {
        if (op === 'delete' || !okTin(a)) return false;
        if (op === 'create') return pettyBoss(c) && a.cash === 0 && a.steps === 0 && a.closedTo === undefined && (a.selfApprove === undefined || is(c, ['admin']) || rector(c));
        var mo = a.closedTo || '';   // closing a month: closedTo moves on only with that month's new record (firestore.rules pettyCloses)
        if (onlyChanges(b, a, ['closedTo', 'updatedAt']) && mo > (b.closedTo || '') && pettyKeeper(c) && !!after['pettyMonths/' + id + '_' + mo] && !docs['pettyMonths/' + id + '_' + mo]) return true;
        if (pettyBoss(c) && a.cash === b.cash && a.steps === b.steps && (a.lastEntry || '') === (b.lastEntry || '') && (a.closedTo || '') === (b.closedTo || '')
          && (JSON.stringify(a.selfApprove) === JSON.stringify(b.selfApprove) || is(c, ['admin']) || rector(c))) return true;
        if (rector(c) && onlyChanges(b, a, ['selfApprove', 'updatedAt'])) return true;
        var e = after['pettyEntries/' + (a.lastEntry || '')];   // the running total moves only with its entry (firestore.rules pettyCashMove)
        return is(c, ANY) && onlyChanges(b, a, ['cash', 'steps', 'lastEntry', 'updatedAt']) && a.steps === b.steps + 1 && !!e
          && ((e.tin === id && e.step === a.steps) || (e.type === 'transfer' && e.toTin === id && e.toStep === a.steps));
      } },
    pettyEntries: { read: function (c, id, d) { return pettySeesAll(c) || (is(c, ANY) && !!d && pme(c, d.by)); },
      write: function (c, op, id, b, a, after) {
        if (op === 'delete') return is(c, ANY) && pme(c, b.by) && b.status === 'draft';
        if (!okEntry(a) || (op === 'update' && (a.tin !== b.tin || a.type !== b.type || (a.toTin || '') !== (b.toTin || '')))) return false;
        var t = docs['pettyTins/' + a.tin];   // nothing dated in a closed month (a draft may be moved out of one)
        if (!pettyOpen(t, a.date) || (op === 'update' && b.status !== 'draft' && !pettyOpen(t, b.date))) return false;
        if (op === 'update' && b.type === 'transfer' && !pettyOpen(docs['pettyTins/' + b.toTin], b.date)) return false;   // both tins open
        if (a.type === 'transfer') {
          var okT = op === 'create' ? pettyNewTransfer(c, a) : pettyVoids(c, b, a) || pettyTransferOk(c, b, a);
          return okT && pettyTransferCash(id, op === 'create' ? null : b, a, after);
        }
        var ok = op === 'create' ? pettyNewSpend(c, id, a, after) || pettyNewTopUp(c, a) || pettyNewAdjust(c, id, a, after)
          : pettyOwnerEdits(c, id, b, a, after) || pettyApproves(c, id, b, a, after) || pettyLostSlip(c, b, a) || pettySendsBack(c, b, a)
            || pettyReimburses(c, b, a) || pettyVoids(c, b, a) || pettyAdjustOk(c, b, a);
        return ok && pettyCash(c, id, op === 'create' ? null : b, a, after);
      } },
    pettyMonths: { read: function (c) { return pettySeesAll(c); },
      write: function (c, op, id, b, a, after) {
        if (op === 'delete' || !okMonth(id, a)) return false;
        if (op === 'create') return pettyCloseOk(c, a, after);
        return b.confirmedBy === undefined && onlyChanges(b, a, ['confirmedBy', 'updatedAt']) && !!a.confirmedBy && onlyKeys(a.confirmedBy, ['by', 'at'])
          && pme(c, a.confirmedBy.by) && !pme(c, b.closedBy) && (is(c, ['admin']) || councilMember(c));
      } },
    pettySlips: { read: function (c, id) { var e = docs['pettyEntries/' + id]; return pettySeesAll(c) || (is(c, ANY) && !!e && pme(c, e.by)); },
      write: function (c, op, id, b, a, after) {
        var was = docs['pettyEntries/' + id], now = after['pettyEntries/' + id];
        if (op === 'delete') return is(c, ANY) && !!was && pme(c, was.by) && was.status === 'draft';
        return is(c, ANY) && !!now && pme(c, now.by) && ['draft', 'cash-out', 'sent-back', 'waiting'].indexOf(now.status) >= 0
          && (!was || ['draft', 'cash-out', 'sent-back'].indexOf(was.status) >= 0)
          && onlyKeys(a, ['data', 'at']) && typeof a.data === 'string' && a.data.length > 0 && a.data.length <= 400000;
      } },
    roles: { read: function (c, id) { return c.signedIn && (id === c.email || may(c, 'access')); },
      write: function (c, op, id, b, a, after) {
        if (op === 'create' && pinClaim(c, id, a, after)) return true;
        if (is(c, ['admin'])) return op === 'delete' || (ANY.concat(['robot']).indexOf(a.role) >= 0 && okRoles(a));
        if (op === 'update' && leaveMay(c) && onlyChanges(b, a, ['standInFrom', 'standInTo'])) return true;   // the stand-in approver's dates
        if (!may(c, 'access')) return false;
        if (op === 'delete') return smallRoles(b);
        var notLeader = function (pid) { var p = (after || docs)['people/' + pid]; return !p || ['admin', 'pastor'].indexOf(p.appRole || '') < 0; };   // firestore.rules linksOk
        return (op === 'create' || smallRoles(b)) && smallRoles(a) && okRoles(a) && onlyKeys(a, ['role', 'personId', 'name', 'roles', 'also', 'people'])
          && notLeader(a.personId || '') && (a.also || []).every(notLeader);
      } },
    settings: { read: function (c, id, d) { return (is(c, ['admin']) || ((is(c, ANY) || c.robot) && !(d && Object.prototype.hasOwnProperty.call(d, 'brochures')))); },
      write: function (c, op, id, b, a) {
        if (op !== 'delete' && id === 'lifeList' && is(c, ['admin', 'pastor']) && onlyKeys(a, ['groups', 'updatedAt']) && isMap(a.groups)) return true;   // Find a Midweek Group (firestore.rules, last in the block)
        if (op !== 'delete' && id === 'careLeads' && is(c, ['admin', 'pastor']) && onlyKeys(a, ['ids', 'updatedAt', '_at']) && Array.isArray(a.ids) && a.ids.length <= 200) return true;   // every Care Group leader (firestore.rules)
        if (op === 'create' && id === 'prayerCards' && may(c, 'settings') && onlyKeys(a, ['key', 'ownerId', 'cards', 'sent', 'updatedAt'])) return true;   // the prayer card's history, made by a Pastor (firestore.rules)
        return is(c, ['admin']) ? op === 'delete' || (!Object.prototype.hasOwnProperty.call(a || {}, 'brochures') && pcSet(c, a, b)) : (op === 'update' && may(c, 'settings') && JSON.stringify(a.pastorCan || []) === JSON.stringify(b.pastorCan || []) && JSON.stringify(a.seniorCan || []) === JSON.stringify(b.seniorCan || []) && (a.seniorPastorId || '') === (b.seniorPastorId || '') && JSON.stringify(a.brochures) === JSON.stringify(b.brochures) && pettySettingsSame(b, a) && hearersOk(c, b, a)
          && pcSet(c, a, b) && !changed(b, a).some(function (k) { return ['careCoordIds', 'careConcernIds', 'careConcernOk'].indexOf(k) >= 0; }))
        // Pastoral care: the coordinator and the Rector choose the visitors and communion assistants and switch the reminders; the Rector the coordinator
        || (op === 'update' && id === 'church' && (pcCoord(c) || rector(c) || is(c, ['pastor'])) && onlyChanges(b, a, rector(c) ? ['carers', 'communionIds', 'careRemindOn', 'careCoordIds', '_at'] : pcCoord(c) ? ['carers', 'communionIds', 'careRemindOn', '_at'] : ['carers', '_at'])
          && (a.careCoordIds || []).length <= 2 && onlyChanges(b.carers || {}, a.carers || {}, ['visits']) && (a.careRemindOn === undefined || typeof a.careRemindOn === 'boolean'))
        // the Senior Pastor may choose the librarians and record the review date, and change nothing else here
        || (op === 'update' && onlyChanges(b, a, ['librarianIds', 'librarianReviewedAt']) && is(c, ['pastor']) && isMe(c, (b || {}).seniorPastorId || '') && Array.isArray(a.librarianIds || []) && typeof a.librarianReviewedAt === 'string' && a.librarianReviewedAt.length >= 20 && a.librarianReviewedAt.length <= 40)
        // ... and what attendees may do (Settings -> Attendees)
        || (op === 'update' && onlyChanges(b, a, ['attendeeCan']) && is(c, ['pastor']) && isMe(c, (b || {}).seniorPastorId || '') && Array.isArray(a.attendeeCan) && a.attendeeCan.every(function (x) { return ['names', 'directory', 'write', 'reply', 'board'].indexOf(x) >= 0; }))
        // Petty cash: only Administrators and the Rector change the level, the own-spend switch and the Keepers
        || (op === 'update' && rector(c) && onlyChanges(b, a, ['pettyLevel', 'pettySelfApprove', 'keepers']) && onlyChanges(b.keepers || {}, a.keepers || {}, ['petty'])
          && (a.pettyLevel === undefined || (Number.isInteger(a.pettyLevel) && a.pettyLevel >= 0)) && (a.pettySelfApprove === undefined || typeof a.pettySelfApprove === 'boolean')); } },
    brochures: { read: function (c, id) { return (is(c, ['admin']) || rector(c)) && id === 'church'; }, write: function (c, op, id) { return is(c, ['admin']) && id === 'church'; } },
    elvantoSync: { read: function (c, id, d) { return may(c, 'import') || c.robot || (!!d && mine(c, d.personId)); },
      write: function (c, op, id, b, a) {
        if (may(c, 'import')) return true;
        if (op === 'delete') return false;
        if (op === 'create') return (mine(c, a.personId) || c.standIn) && a.status === 'Waiting' && onlyKeys(a, ['personId', 'name', 'start', 'end', 'want', 'have', 'haveNote', 'status', 'note', 'createdAt', 'updatedAt']);
        if ((mine(c, b.personId) || c.standIn) && a.personId === b.personId && a.status === 'Waiting' && onlyChanges(b, a, ['name', 'start', 'end', 'want', 'status', 'note', 'updatedAt'])) return true;
        return c.robot && onlyChanges(b, a, ['status', 'note', 'have', 'haveNote', 'doneAt']);
      } },
    robotStatus: { read: function (c, id) { return may(c, 'import') || (c.robot && id === 'reminders'); }, write: function (c) { return c.robot; } },
    // How Church & Trellis is used (firestore.rules okUse): your own record; Administrators and Pastors read everyone's
    appUse: { read: function (c, id) { return is(c, ['admin', 'pastor']) || (is(c, ANY) && isMe(c, id)); },
      write: function (c, op, id, b, a) {
        if (op === 'delete') return is(c, ['admin']);
        var keys = ['id', 'firstSeen', 'lastSeen', 'version', 'platform', 'days'], d = a || {};
        return is(c, ANY) && isMe(c, id) && onlyKeys(d, keys) && keys.every(function (k) { return k in d; }) && d.id === id
          && /^20\d\d-[01]\d-[0-3]\dT[0-9:.]{5,12}Z$/.test(d.lastSeen) && /^20\d\d-[01]\d-[0-3]\d$/.test(d.firstSeen)
          && /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(d.version) && ['android', 'app', 'browser'].indexOf(d.platform) >= 0
          && !!d.days && typeof d.days === 'object' && !Array.isArray(d.days) && Object.keys(d.days).length <= 35;
      } },
    // Version history (firestore.rules okHist): written by whoever made the change, for records they may change; Administrators and Pastors read
    history: { read: function (c) { return is(c, ['admin', 'pastor']); },
      write: function (c, op, id, b, a) {
        if (op === 'delete') return is(c, ['admin']);
        var d = a || {}, ROS = ['services', 'positions', 'teams'], STF = ['people', 'families', 'careGroups', 'groups', 'customGroups', 'leaderBodies', 'events', 'books', 'studies'];
        var priv = ['medical', 'photo', 'idNumber', 'pin', 'pinHash'], clean = function (v) { return v == null || (typeof v === 'object' && !Array.isArray(v) && !priv.some(function (k) { return k in v; })); };
        var ok = is(c, ANY) && onlyKeys(d, ['id', 'c', 'rid', 'at', 'by', 'byName', 'kind', 'before', 'after', 'fields'])
          && ['id', 'c', 'rid', 'at', 'by', 'kind', 'fields'].every(function (k) { return k in d; }) && d.id === id
          && (STF.indexOf(d.c) >= 0 || ROS.indexOf(d.c) >= 0) && typeof d.rid === 'string' && d.rid.length > 0 && d.rid.length <= 100
          && /^20\d\d-[01]\d-[0-3]\d [0-2]\d:[0-5]\d$/.test(d.at) && ['edit', 'add', 'remove', 'restore'].indexOf(d.kind) >= 0
          && Array.isArray(d.fields) && d.fields.length <= 200 && String(d.byName || '').length <= 120 && clean(d.before) && clean(d.after) && isMe(c, d.by)
          && (is(c, ['admin', 'pastor']) || (ROS.indexOf(d.c) >= 0 && rosterer(c)) || (d.c === 'people' && mine(c, d.rid) && d.kind === 'edit' && d.fields.every(function (f) { return ['firstName', 'lastName', 'preferredName', 'email', 'mobile', 'appFirstSeen', 'serveMany', 'serveDouble'].indexOf(f) >= 0; })));
        if (!ok) return false;
        return op === 'create' || (!!b && b.by === d.by && b.c === d.c && b.rid === d.rid);
      } },
    elvantoFound: { read: function (c) { return may(c, 'import'); }, write: function (c, op) { return op === 'delete' ? may(c, 'import') : c.robot; } },
    guardians: { read: function (c, id, d) { return is(c, ['admin', 'pastor', 'kids']) || (!!d && mine(c, d.adultId)); }, write: function (c) { return is(c, ['admin', 'pastor', 'kids']); } },
    noCollect: { read: function (c) { return is(c, ['admin', 'pastor', 'kids']); }, write: function (c) { return is(c, ['admin', 'pastor', 'kids']); } },
    people: { read: function (c, id) { return is(c, STAFF) || mine(c, id); },
      write: function (c, op, id, b, a) {
        // For good: an Administrator. A Pastor with the "people" tick: a record saved within the hour (Undo of someone just added). Nobody else marks a record as deleted (deletedAt)
        if (op === 'delete') return is(c, ['admin']) || (may(c, 'people') && !!(docs['people/' + id] || {})._at && tsMs(docs['people/' + id]._at) > nowMs() - 3600000);
        return is(c, ['admin']) || (is(c, ['pastor']) && (op === 'create' || (b.deletedAt || '') === (a.deletedAt || ''))) || (op === 'update' && mine(c, id) && onlyChanges(b, a, ['firstName', 'lastName', 'preferredName', 'email', 'mobile', 'photo', 'appFirstSeen', 'serveMany', 'serveDouble', 'updatedAt'])
          && (a.serveMany === undefined || typeof a.serveMany === 'boolean') && (a.serveDouble === undefined || a.serveDouble === false || a.serveDouble === ((b || {}).serveDouble === undefined ? false : b.serveDouble)))
          || (op === 'update' && is(c, ['kids']) && b.familyRole === 'child' && onlyChanges(b, a, ['photo', 'updatedAt']));
      } },
    details: { read: function (c, id, d) { return is(c, ['admin', 'pastor']) || mine(c, id) || (is(c, ['kids']) && !!d && d.familyRole === 'child'); },
      write: function (c) { return is(c, ['admin', 'pastor']); } },
    medical: { read: function (c) { return is(c, ['kids']); }, write: function (c, op) { return is(c, ['kids']) || (op === 'delete' && may(c, 'people')); } },
    notes: { read: function (c) { return is(c, ['pastor']); }, write: function (c, op) { return is(c, ['pastor']) || (op === 'delete' && may(c, 'people')); } },
    directory: { read: function (c) { return is(c, STAFF) || attendeeMay(c, 'directory'); },
      write: function (c, op, id, b, a) { return (is(c, ['admin', 'pastor']) || mine(c, id)) && (op === 'delete' || (onlyKeys(a, ['firstName', 'lastName', 'preferredName', 'mobile', 'email', 'shareAddress', 'shareSpouse', 'photo', 'care', 'birthDay', 'weddingDay'])
        && ['birthDay', 'weddingDay'].every(function (k) { return a[k] === undefined || (typeof a[k] === 'string' && /^[0-1][0-9]-[0-3][0-9]$/.test(a[k])); }))); } },
    names: { read: function (c) { return is(c, STAFF) || attendeeMay(c, 'names') || attendeeMay(c, 'directory'); },
      write: function (c, op, id, b, a) { return (is(c, ['admin', 'pastor']) || mine(c, id)) && (op === 'delete' || onlyKeys(a, ['firstName', 'lastName', 'preferredName'])); } },
    // Every adult's name, for Midweek Group leaders (firestore.rules leadsLife); lifeLeaders/all lists those leaders
    pickNames: { read: function (c) { return is(c, ['admin', 'pastor']) || (is(c, ANY) && meIn(c, (docs['lifeLeaders/all'] || {}).ids || [])); },
      write: function (c, op, id, b, a) { return is(c, ['admin', 'pastor']) && (op === 'delete' || onlyKeys(a, ['firstName', 'lastName', 'preferredName'])); } },
    lifeLeaders: { read: function (c) { return is(c, ['admin', 'pastor']); },
      write: function (c, op, id, b, a) { return is(c, ['admin', 'pastor']) && (op === 'delete' || (id === 'all' && onlyKeys(a, ['ids']) && Array.isArray(a.ids))); } },
    contacts: { read: function (c) { return is(c, STAFF); },
      write: function (c, op, id, b, a) { return (is(c, ['admin', 'pastor']) || mine(c, id)) && (op === 'delete' || onlyKeys(a, ['shareAddress', 'shareSpouse'])); } },
    photos: { read: function (c, id) { return child(id) ? is(c, ['admin', 'pastor', 'kids']) : is(c, STAFF) || mine(c, id) || (attendeeMay(c, 'directory') && docs['directory/' + id] !== undefined); },
      write: function (c, op, id, b, a) {
        var who = is(c, ['admin', 'pastor']) || (child(id) ? is(c, ['kids']) : mine(c, id));
        return who && (op === 'delete' || (onlyKeys(a, ['data', 'updatedAt']) && typeof a.data === 'string' && a.data.length < 200000));
      } },
    officeNotes: { read: function (c) { return is(c, ['admin', 'pastor']); }, write: function (c) { return is(c, ['admin', 'pastor']); } },
    idNumbers: { read: function (c, id) { return may(c, 'idnumbers') || mine(c, id); },
      write: function (c, op, id, b, a) {
        if (op === 'delete') return may(c, 'idnumbers') || may(c, 'people');
        var ok = onlyKeys(a, ['value', 'updatedAt']) && typeof a.value === 'string' && a.value.length <= 20;
        return ok && (may(c, 'idnumbers') || (op === 'create' && mine(c, id)));   // applying to become a Church Partner: their own, once
      } },
    families: { read: function (c) { return is(c, STAFF); }, write: function (c) { return is(c, ['admin', 'pastor']); } },
    // A Roster coordinator opens one Email line whose number they know (the look before sending), never a list of them; whoever holds a line's own
    // key marks it withdrawn, once, signed in or not (the link at the end of a group email)
    consents: { read: function (c, id, d) { return is(c, ['admin', 'pastor']) || (!!d && mine(c, d.personId)) || (is(c, ['kids']) && !!d && KIDS_CONSENTS.indexOf(d.purpose) >= 0) || (rosterer(c) && !!d && d.purpose === 'Email'); },
      list: function (c, f) { return is(c, ['admin', 'pastor']) || pcAsks(f, 'personId', '==', function (v) { return mine(c, v); }) || (is(c, ['kids']) && pcAsks(f, 'purpose', '==', function (v) { return KIDS_CONSENTS.indexOf(v) >= 0; })); },
      write: function (c, op, id, b, a) {
        if (op === 'delete') return may(c, 'people');
        if (is(c, ['admin', 'pastor'])) return true;
        if (op === 'create') return mine(c, a.personId) && a.method === 'Changed in the app';
        return (mine(c, b.personId) && onlyChanges(b, a, ['withdrawnAt', 'updatedAt'])) || (typeof b.k === 'string' && a.stopKey === b.k && b.k.length > 20 && (b.withdrawnAt === undefined || b.withdrawnAt === '')
          && onlyChanges(b, a, ['withdrawnAt', 'stopKey']) && /^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(a.withdrawnAt));
      } },
    services: { read: function (c) { return is(c, ANY) || c.robot; },
      write: function (c, op, id, b, a) {
        if (op === 'delete') return rosterer(c);
        return setsDates(c) || (op === 'update' && is(c, ANY) && meIn(c, ((docs['settings/church'] || {}).keepers || {}).order) && onlyChanges(b, a, ['order', 'orderLog', 'updatedAt', '_at']));   // service planners
      } },
    rosterConfig: { read: function (c, id) { return is(c, ANY) || (c.robot && id === 'main'); },   // the robot: the settings, never the leaders
      write: function (c, op, id, b, a, after) {
        if (op === 'delete') return false;
        if (id === 'leaders') return is(c, ['admin', 'pastor', 'rosters']) && okLeaders(a, (b || {}).by, after);
        var was = !!(b && b.draftsOn), now = a.draftsOn === undefined ? false : a.draftsOn;
        var day = function (x, d) { x = x === undefined ? d : x; return Number.isInteger(x) && x >= 1 && x <= 28; };   // when a roster is due (js/roster.js dueSettings)
        var or = function (x, d) { return x === undefined ? d : x; }, sms = function (d) { return JSON.stringify([or(d.smsOn, false), or(d.smsLimit, 100)]); };
        return id === 'main' && rosterer(c) && onlyKeys(a, ['allowLeaderPostPublishEdits', 'draftsOn', 'rosterEvery', 'dueDay', 'promptDays', 'remindOn', 'firstDay', 'firstAt', 'lastDay', 'lastAt',
            'nudgeDays', 'quietFrom', 'quietTo', 'smsOn', 'smsLimit', 'nudgeOn', 'nudgeBefore', 'nudgeAt', 'firstOn', 'firstBefore', 'lastOn', 'lastBefore',
            'dayBeforeOn', 'dayBeforeAt', 'swapOn', 'createdAt', 'updatedAt']) && typeof (a.allowLeaderPostPublishEdits || false) === 'boolean'
          && ['month', 'quarter', 'half', 'year'].indexOf(a.rosterEvery === undefined ? 'month' : a.rosterEvery) >= 0 && day(a.dueDay, 20) && day(a.promptDays, 10) && okReminders(a)
          && typeof now === 'boolean' && (now === was || (is(c, ['admin']) && now === true))
          && (sms(a) === sms(b || {}) || is(c, ['admin']));   // SMS cost money: Administrators only (firestore.rules okRosterMain)
      } },
    rosterPeriods: { read: function (c) { return is(c, ANY) || c.robot; },
      write: function (c, op, id, b, a) {
        if (op === 'delete') return false;
        return (rosterer(c) && okPeriod(id, a)) || (op === 'create' && is(c, ANY) && okPeriod(id, a) && opensOwn(c, id, a)) || (op === 'update' && is(c, ANY) && marksOwnTeam(c, b, a));
      } },
    teamPools: { read: function (c, id, d) { return rosterer(c) || rector(c) || (!!d && rostersTeam(c, id)); }, write: function (c) { return rosterer(c); } },
    teams: { read: function (c) { return is(c, ANY) || c.robot; },   // F.beforeLeadSince: the rules from before a Pastor could write since when someone leads
      write: function (c, op, id, b, a, after) {
        if (op === 'delete') return rosterer(c) && (!((b || {}).leaderIds || []).length || ledAfter(after, id) === '');
        if (op === 'update' && !rosterer(c) && onlyChanges(b, a, ['onDecline', 'lineupNames', 'lineupLeads', 'updatedAt']) && DECLINE.indexOf(a.onDecline || 'leader') >= 0 && rostersTeam(c, id)
          && isMap(a.lineupNames || {}) && Object.keys(a.lineupNames || {}).length <= 20) return true;   // the team's own leaders
        return (rosterer(c) || (op === 'update' && is(c, ['pastor']) && onlyChanges(b, a, ['leaderIds', 'rosteredBy', 'onDecline', 'updatedAt'].concat(F.beforeLeadSince ? [] : ['leadSince'])))) && okTeam(id, a, (b || {}).leaderIds, after);
      } },
    positions: { read: function (c) { return is(c, ANY) || c.robot; },
      write: function (c, op, id, b, a) {
        if (rosterer(c)) return op === 'delete' || (['open', 'approval'].indexOf(a.signup || 'approval') >= 0 && Array.isArray(a.requirements || []));
        return op === 'update' && is(c, ['pastor']) && onlyChanges(b, a, ['tooltip', 'updatedAt']);   // any Pastor: the tooltip only
      } },
    skills: { read: function (c, id, d) { return is(c, STAFF) || (!!d && mine(c, d.personId)); },
      write: function (c, op, id, b, a) {
        if (rosterer(c)) return true;
        if (op === 'create') return is(c, ANY) && joinsTeam(c, id, a);
        return mine(c, b.personId) && (op === 'delete' || ownChange(b, a));
      } },
    assignments: { read: function (c, id, d) {
        if (c.robot) return !!d && shownTurn(d);   // the reminder robot: published turns (firestore.rules)
        return is(c, STAFF) || anyTeamLeader(c) || (!!d && (!draftsOn() || shownTurn(d)) && (mine(c, d.personId)
          || ((attendeeMay(c, 'names') || attendeeMay(c, 'directory')) && (docs['settings/church'] || {}).crewView !== false)));
      },
      // A list is judged by what was asked for, not by what happens to be there: once drafts are on, everyone else must ask for published turns
      list: function (c, filters) { return (!c.robot && (is(c, STAFF) || anyTeamLeader(c))) || !draftsOn() || filters.some(function (f) { return f[0] === 'state' && f[1] === '==' && f[2] === 'published'; }); },
      write: function (c, op, id, b, a, after) {
        if (rosterer(c)) return op === 'delete' || okTurnState(a);
        if (!is(c, ANY)) return false;
        if (op === 'create') return okTurnState(a) && hasTeam(a) && a.status === 'pending' && okLeaderTurn(c, a) && leaderTurn(c, a);
        if (op === 'delete') return hasTeam(b) && leaderTurn(c, b);
        if (mine(c, b.personId) && shownTurn(b) && onlyChanges(b, a, ['status', 'declinedAt', 'practised', 'updatedAt']) && ['accepted', 'declined'].indexOf(a.status) >= 0
          && (a.declinedAt === undefined || (typeof a.declinedAt === 'string' && a.declinedAt.length <= 40))
          && (a.practised === undefined || (typeof a.practised === 'string' && a.practised.length <= 60))) return true;
        if (mine(c, b.personId) && handsOver(id, b, a, after)) return true;
        var sw = docs['serveSwaps/' + id];   // taking someone's place (firestore.rules takesOver)
        if (sw && ((sw.toIds || []).length ? meIn(c, sw.toIds) : isMe(c, sw.toId)) && isMe(c, a.personId) && (a.personId === sw.toId || (sw.toIds || []).indexOf(a.personId) >= 0)
          && ['asked', 'taken'].indexOf(sw.status) >= 0 && b.personId === sw.fromId && a.status === 'accepted' && shownTurn(b)
          && onlyChanges(b, a, ['personId', 'status', 'declinedAt', 'updatedAt', 'createdAt']) && (!('swap' in sw) || (b.status !== 'declined' && trades(id, sw, after)))) return true;
        return hasTeam(b) && okLeaderTurn(c, a) && ['serviceId', 'positionId', 'teamId', 'periodId', 'state', 'practised'].every(function (k) { return a[k] === b[k]; })
          && leaderTurn(c, b) && (a.status === 'pending' || (a.status === b.status && a.personId === b.personId));
      } },
    rosterPages: { read: function (c) { return is(c, STAFF) || (is(c, ANY) && (docs['settings/church'] || {}).crewView !== false && (attendeeMay(c, 'names') || attendeeMay(c, 'directory'))) || anyTeamLeader(c); },
      write: function (c, op, id, b, a, after) {
        if (op === 'delete') return false;
        if (rosterer(c) && /^(now|20[0-9][0-9]-(0[1-9]|1[0-2]))$/.test(id) && onlyKeys(a, ['v', 't', 'mark', 'months', 'full', 'off', '_at']) && (a.t === undefined || isMap(a.t)) && Object.keys(a.t || {}).length <= 1500
          && (a.mark === undefined || tsMs(a.mark) <= nowMs()) && isTs(a._at)) return true;
        if (op !== 'update' || !is(c, ANY) || !onlyChanges(b, a, ['t', '_at']) || !isTs(a._at) || !isMap(b.t) || !isMap(a.t)) return false;   // one line out, and only when that place is gone after this write
        var out = Object.keys(b.t).filter(function (k) { return !(k in a.t); });
        return out.length === 1 && onlyChanges(b.t, a.t, out) && !(after || {})['assignments/' + out[0]];
      } },
    declineNotes: { read: function (c, id, d) { return is(c, ['admin']) || (is(c, ANY) && !!d && (meIn(c, d.to) || isMe(c, d.fromId))); },
      write: function (c, op, id, b, a, after) {
        if (op === 'delete') return is(c, ['admin', 'pastor']) || (is(c, ANY) && (meIn(c, b.to) || isMe(c, b.fromId)));
        var m = after['messages/' + id];
        return op === 'create' && is(c, ANY) && onlyKeys(a, ['fromId', 'to', 'text', 'createdAt', 'updatedAt']) && isMe(c, a.fromId) && m.kind === 'roster' && m.roster === 'declined'
          && m.fromId === a.fromId && JSON.stringify(m.to) === JSON.stringify(a.to) && typeof a.text === 'string' && a.text.length > 0 && a.text.length <= 300 && typeof a.createdAt === 'string' && a.createdAt.length <= 40;
      } },
    serveSwaps: { read: function (c, id, d) {
        return rosterer(c) || rector(c) || (c.robot && !!d && d.mode === 'next')
          || (is(c, ANY) && !!d && (isMe(c, d.fromId) || isMe(c, d.toId) || meIn(c, d.toIds || []) || (!!d.teamId && leadsTeam(c, d.teamId))));
      },
      write: function (c, op, id, b, a, after) {
        if (rosterer(c)) return true;
        if (op === 'delete') return mine(c, b.fromId) && b.mode !== 'next';
        var turn = docs['assignments/' + id];
        // "Ask the next free person" (firestore.rules startsChain, movesChain, stopsChain)
        if (b && chainAsking(b) && op === 'update') {
          if (c.robot) return late(b) && movesChain(b, a);
          if (is(c, ANY) && ((b.toId && isMe(c, b.toId)) || (late(b) && (isMe(c, b.fromId) || (!!b.teamId && leadsTeam(c, b.teamId))))) && movesChain(b, a)) return true;
          var t = after['assignments/' + id] || {};
          if (is(c, ANY) && isMe(c, b.fromId) && a.status === 'stopped' && onlyChanges(b, a, ['status', 'updatedAt']) && t.personId === b.fromId && t.status !== 'declined') return true;
        }
        if (is(c, ANY) && a && a.mode === 'next' && startsChain(c, id, a, b, turn)) return true;
        if (mine(c, a.fromId) && a.status === 'asked' && onlyKeys(a, ['fromId', 'fromName', 'toId', 'toName', 'toIds', 'nos', 'serviceId', 'positionId', 'status', 'turn', 'swap', 'untilMs', 'createdAt', 'updatedAt'])
          && (!b || (b.mode !== 'next' && b.fromId === a.fromId && ['asked', 'declined'].indexOf(b.status) >= 0))
          && !!turn && turn.personId === a.fromId && shownTurn(turn) && !(a.nos || []).length
          && ('swap' in a ? a.toId === '' && (a.toIds || []).length === 1 && (docs['assignments/' + a.swap] || {}).personId === a.toIds[0] && docs['assignments/' + a.swap].positionId === turn.positionId   // to swap: who holds the other turn
            : (a.toIds || []).length ? a.toId === '' && a.toIds.every(function (x) { return free(id, turn).indexOf(x) >= 0; }) : free(id, turn).indexOf(a.toId) >= 0)
          && ['fromName', 'toName'].every(function (k) { return a[k] === undefined || (typeof a[k] === 'string' && a[k].length <= 120); })) return true;
        if (b && mine(c, b.toId) && b.status === 'asked' && !(b.toIds || []).length && onlyChanges(b, a, ['status', 'updatedAt']) && (a.status === 'taken' || (a.status === 'declined' && b.mode !== 'next'))) return true;
        if (!b || !is(c, ANY) || b.status !== 'asked' || !meIn(c, b.toIds || [])) return false;   // the whole team was asked (firestore.rules answersTeamAsk)
        return (onlyChanges(b, a, ['status', 'toId', 'toName', 'updatedAt']) && a.status === 'taken' && b.toIds.indexOf(a.toId) >= 0 && a.toId !== b.fromId && isMe(c, a.toId) && ((after || {})['assignments/' + id] || turn || {}).personId === a.toId && String(a.toName || '').length <= 120)
          || (onlyChanges(b, a, ['nos', 'updatedAt']) && Array.isArray(a.nos) && (b.nos || []).every(function (x) { return a.nos.indexOf(x) >= 0; })
            && a.nos.filter(function (x) { return (b.nos || []).indexOf(x) < 0; }).every(function (x) { return isMe(c, x); }));
      } },
    standIns: { read: function (c, id) { return rosterer(c) || (!!id && !!docs['assignments/' + id] && mine(c, docs['assignments/' + id].personId)); }, list: function (c) { return rosterer(c); },   // one at a time: whoever has that turn now
      write: function (c) { return rosterer(c); } },
    crews: { read: function (c, id, d) { return rosterer(c) || rector(c) || (is(c, ANY) && !!d && meIn(c, d.people || []) && (docs['settings/church'] || {}).crewView !== false); },
      write: function (c) { return rosterer(c); } },
    awayAsks: { read: function (c, id, d) { return rosterer(c) || rector(c) || (is(c, ANY) && !!d && (meIn(c, d.people || []) || leadsAsk(c, d))); },   // a team's leaders: their team's asks (firestore.rules)
      write: function (c, op, id, b, a) {
        if (rosterer(c)) return true;
        if (op === 'delete') return is(c, ANY) && leadsAsk(c, b);
        if (op === 'create') return is(c, ANY) && okTeamAsk(c, a);
        if (op !== 'update' || !is(c, ANY) || !meIn(c, b.people || []) || !onlyChanges(b, a, ['free', 'away', 'updatedAt'])) return false;
        return ['free', 'away'].every(function (k) {   // only themselves, and only if they were asked
          var was = b[k] || [], now = a[k] || [];
          return Array.isArray(now) && was.every(function (x) { return now.indexOf(x) >= 0; }) && now.filter(function (x) { return was.indexOf(x) < 0; }).every(function (x) { return isMe(c, x) && (b.people || []).indexOf(x) >= 0; });
        });
      } },
    // A team (kind lineup; firestore.rules groups): the roster team, or a leader of its department set to Department leaders with people on
    // its list; never a member; a serving group never becomes a team nor a team a serving group; only the roster team moves one
    groups: { read: function (c, id, d) { return is(c, STAFF) || (is(c, ANY) && !!d && (meIn(c, d.memberIds) || (isLineup(d) && rostersTeam(c, d.teamId)))); },
      // A list is judged by what was asked for: the staff anything; anyone else the groups they are in, or – a department's leader – its teams, kind and department both named
      list: function (c, f) { return is(c, STAFF) || pcAsks(f, 'memberIds', 'array-contains', function (v) { return isMe(c, v); }) || (pcAsks(f, 'kind', '==', function (v) { return v === 'lineup'; }) && pcAsks(f, 'teamId', '==', function (t) { return rostersTeam(c, t); })); },
      write: function (c, op, id, b, a) {
        var team = isLineup(op === 'create' ? a : b);
        if (op !== 'create' && op !== 'delete' && isLineup(a) !== team) return false;
        if (team && op !== 'delete') return okLineup(a) && (rosterer(c) || (is(c, ANY) && (op === 'create' || a.teamId === b.teamId) && rostersTeam(c, a.teamId)
          && (a.memberIds || []).every(function (m) { return ((docs['teamPools/' + a.teamId] || {}).ids || []).indexOf(m) >= 0; })));
        if (op === 'delete') return rosterer(c) || (is(c, ANY) && (team ? rostersTeam(c, b.teamId)
          : b.kind === 'together' && (isMe(c, b.byId) || (b.memberIds.length < 3 && meIn(c, b.memberIds)))));
        // Serving together: the church office; the person who asked (byId, who stays in it: asks); anyone in it takes only themselves out (leaves)
        return a.kind === 'together' && (rosterer(c) || ((op === 'create' || (a.byId || '') === (b.byId || '')) && asksTogether(c, a)) || (op !== 'create' && leavesGroup(c, b, a)));
      } },
    // Keep apart (firestore.rules apart): the church office only; a member may send a private request (otherId) and never read, change or remove it
    apart: { read: function (c) { return rosterer(c); }, list: function (c) { return rosterer(c); },
      write: function (c, op, id, b, a) {
        return rosterer(c) || (op === 'create' && mine(c, a.personId) && onlyKeys(a, ['personId', 'otherId', 'note', 'createdAt'])
          && textOf(a.otherId, 40, true) && textOf(a.note, 300) && textOf(a.createdAt, 40));
      } },
    customGroups: { read: function (c, id, d) { return is(c, ['admin']) || (is(c, ANY) && !!d && (d.visibility === 'church' || meIn(c, d.memberIds || []))); },
      write: function (c, op, id, b, a) {
        return is(c, ['admin']) && (op === 'delete' || (onlyKeys(a, ['name', 'description', 'memberIds', 'visibility', 'createdAt', 'updatedAt'])
          && typeof a.name === 'string' && a.name.trim().length > 0 && a.name.length <= 80
          && typeof a.description === 'string' && a.description.length <= 500 && Array.isArray(a.memberIds) && a.memberIds.length <= 5000
          && ['church', 'members'].indexOf(a.visibility) >= 0
          && (a.createdAt === undefined || typeof a.createdAt === 'string')
          && (a.updatedAt === undefined || typeof a.updatedAt === 'string')));
      } },
    serveOffers: { read: function (c, id, d) { return rosterer(c) || rector(c) || (!!d && (mine(c, d.personId) || (!!d.teamId && leadsTeam(c, d.teamId)) || (!!d.leadId && mine(c, d.leadId)))); },
      write: function (c, op, id, b, a) {
        if (rosterer(c)) return true;
        if (op === 'delete') return mine(c, b.personId) || (!!b.teamId && leadsTeam(c, b.teamId));
        if (op === 'update') return !!b.teamId && leadsTeam(c, b.teamId) && onlyChanges(b, a, ['status', 'reply', 'updatedAt']) && a.status === 'declined' && typeof (a.reply || '') === 'string' && (a.reply || '').length <= 500;
        return mine(c, a.personId) && a.status === 'waiting' && ['join', 'change', 'stop', 'team'].indexOf(a.kind) >= 0
          && onlyKeys(a, ['personId', 'positionId', 'teamId', 'kind', 'frequency', 'times', 'at', 'slot', 'note', 'status', 'lineupId', 'leadId', 'withIds', 'createdAt', 'updatedAt'])
          && okHow(a) && typeof (a.slot || '') === 'string' && (a.slot || '').length <= 40 && typeof (a.note || '') === 'string' && (a.note || '').length <= 300
          && (!a.teamId ? a.kind !== 'team' : ['join', 'team'].indexOf(a.kind) >= 0 && docs['positions/' + a.positionId].teamId === a.teamId)
          && (a.leadId || '') === (a.kind === 'team' && a.lineupId ? docs['groups/' + a.lineupId].leaderId || '' : '')   // a missing team fails
          && Array.isArray(a.withIds || []) && (a.withIds || []).length <= 11;
      } },
    detailChanges: { read: function (c, id, d) { return may(c, 'people') || (!!d && mine(c, d.personId)); },
      write: function (c, op, id, b, a) {
        if (op === 'create' && /^del_/.test(id) && id !== 'del_' + a.personId) return false;   // asking to be deleted: only about the person in its id
        if (may(c, 'people')) return true;
        if (op === 'delete') return mine(c, b.personId);
        return op === 'create' && mine(c, a.personId) && a.status === 'waiting'
          && onlyKeys(a, ['personId', 'maritalStatus', 'anniversary', 'spouse', 'children', 'note', 'status', 'createdAt', 'updatedAt']);
      } },
    // Asking to join a Midweek Group (firestore.rules lifeAsks): the asker, the group's leaders, Administrators, Pastors and the church secretary read;
    // the leaders, Administrators and Pastors answer; one request per person and group, only for a group in settings/lifeList
    lifeAsks: { read: function (c, id, d) { return !!d && (mine(c, d.personId) || lifeAnswers(c, d) || (is(c, ANY) && meIn(c, (docs['settings/church'] || {}).secretaryIds || []))); },
      write: function (c, op, id, b, a) {
        if (op === 'delete') return mine(c, b.personId) || lifeAnswers(c, b);
        var txt = function (v, n, need) { return v === undefined ? !need : typeof v === 'string' && v.length <= n && (!need || v.length > 0); };
        if (op === 'create') return mine(c, a.personId) && onlyKeys(a, ['groupId', 'personId', 'name', 'note', 'status', 'createdAt']) && id === a.groupId + '_' + a.personId
          && Object.prototype.hasOwnProperty.call(((docs['settings/lifeList'] || {}).groups) || {}, a.groupId) && txt(a.name, 100, true) && txt(a.note, 300) && a.status === 'asked';
        return lifeAnswers(c, b) && onlyChanges(b, a, ['status', 'reply', 'by', 'updatedAt']) && ['added', 'notnow'].indexOf(a.status) >= 0 && txt(a.reply, 300) && isMe(c, a.by);
      } },
    partnerApps: { read: function (c, id, d) { return is(c, ['admin', 'pastor']) || (!!d && mine(c, d.personId)); },
      write: function (c, op, id, b, a) {
        if (is(c, ['admin', 'pastor'])) return true;
        if (op === 'delete') return mine(c, b.personId);
        return mine(c, a.personId) && (op === 'create' || (mine(c, b.personId) && b.status === 'draft')) && ['draft', 'waiting'].indexOf(a.status) >= 0   // their own, only while it is a draft
          && onlyKeys(a, ['personId', 'spouse', 'anniversary', 'children', 'since', 'faith', 'story', 'otherChurch', 'otherWhich', 'classOk', 'study', 'questions', 'serve', 'declaration', 'loyalty', 'birthDate', 'directory', 'status', 'createdAt', 'updatedAt']);
      } },
    blockouts: { read: function (c, id, d) { return is(c, STAFF) || (!!d && mine(c, d.personId)); },
      write: function (c, op, id, b, a) { return rosterer(c) || mine(c, op === 'delete' ? b.personId : a.personId); } },
    away: { read: function (c, id, d) {   // the person, Administrators and the Rector, the people who make rosters, the stand-in approver
        return leaveAll(c) || rosterer(c) || is(c, ['kids']) || !!c.standIn || (!!d && mine(c, d.personId)) || c.robot; },   // the reminder robot: dates only
      write: function (c, op, id, b, a) { return leaveMay(c) || (op === 'delete' ? mine(c, b.personId) : (mine(c, a.personId) || c.standIn) && onlyKeys(a, ['personId', 'from', 'to'])); } },
    leave: { read: function (c) { return is(c, ANY); }, write: function (c) { return leaveMay(c); } },
    leaveRequests: { read: function (c, id, d) { return leaveAll(c) || c.standIn || (!!d && mine(c, d.staffId)); },
      write: function (c, op, id, b, a) {
        if (leaveMay(c)) return true;
        if (op === 'create') return mine(c, a.staffId) && (a.status === 'Pending' || (a.status === 'Approved' && ((docs['leave/config'] || {}).autoApprove || []).indexOf(a.type) >= 0));
        if (op === 'update' && c.standIn && !isMe(c, b.staffId) && b.status === 'Pending' && ['Approved', 'Declined'].indexOf(a.status) >= 0 && onlyChanges(b, a, ['status', 'decidedBy', 'decidedOn'])) return true;
        return op === 'update' && mine(c, b.staffId) && a.status === 'Cancelled' && onlyChanges(b, a, ['status', 'cancelledBy']);
      } },
    leaveAdjustments: { read: function (c, id, d) { return leaveAll(c) || (!!d && mine(c, d.staffId)); }, write: function (c) { return leaveMay(c); } },
    // The Leave Manager check (firestore.rules leaveCheck): Administrators keep the card, Administrators and the Rector the list of open
    // bookings (open, its _at the database's time), the robot writes the result; read by Administrators, the Rector and the robot – which
    // can't read leaveRequests at all.
    leaveCheck: { read: function (c) { return leaveAll(c) || !!c.robot; },
      write: function (c, op, id, b, a) {
        if (op === 'delete') return is(c, ['admin']);
        if (id === 'card') return is(c, ['admin']) && onlyKeys(a, ['staff', 'tell', 'updatedAt', '_at']) && Array.isArray(a.staff) && a.staff.length <= 300 && Array.isArray(a.tell) && a.tell.length <= 40;
        var D = '[0-9]{4}-[0-9]{2}-[0-9]{2}', E = new RegExp('^[A-Za-z0-9_-]{1,60}[|][A-Za-z0-9_-]{1,60}[|][A-Za-z0-9_-]{1,20}[|]' + D + '[|]' + D + '[|](Approved|Pending)[|](' + D + ')?$');
        if (id === 'open') return leaveAll(c) && onlyKeys(a, ['list', 'updatedAt', '_at']) && !!(a._at && a._at.__serverTs) && Array.isArray(a.list) && a.list.length <= 300
          && a.list.every(function (x) { return typeof x === 'string' && E.test(x); });
        return id === 'result' && !!c.robot;
      } },
    careGroups: { read: function (c, id, d) { return is(c, ['admin', 'pastor']) || seesCare(c) || (is(c, ANY) && !!d && meIn(c, (d.memberIds || []))); },
      write: function (c, op, id, b, a) {
        if (is(c, ['admin', 'pastor'])) return true;
        if (op !== 'update' || !is(c, ANY) || !meIn(c, (b.leaderIds || []))) return false;
        var life = b.type === 'life' && typeof a.name === 'string' && a.name.length > 0 && a.name.length <= 80;   // a life group's leaders may name it
        return onlyChanges(b, a, life ? ['name', 'memberIds', 'names', 'when', 'venue', 'roles', 'listed', 'updatedAt'] : ['memberIds', 'names', 'updatedAt']) && meIn(c, a.memberIds) && (b.leaderIds || []).every(function (l) { return a.memberIds.indexOf(l) >= 0; });
      } },
    'careGroups/share': { read: function (c, pid, d, gid) {
        var own = (docs['settings/church'] || {}).seeCareOwn !== false;
        return is(c, ['admin', 'pastor']) || (inCare(c, gid) && (own || mine(c, pid) || leadsCare(c, gid) || (docs['careGroups/' + gid].leaderIds || []).indexOf(pid) >= 0));
      },
      write: function (c, op, pid, b, a, gid) {
        if (op === 'delete') return is(c, ['admin', 'pastor']) || mine(c, pid) || leadsCare(c, gid);
        return (is(c, ['admin', 'pastor']) || (mine(c, pid) && inCare(c, gid))) && onlyKeys(a, ['firstName', 'lastName', 'preferredName', 'ok', 'mobile', 'email', 'address', 'birthday', 'quiet', 'photo', 'leader', 'updatedAt', 'createdAt'])
          && (a.photo === undefined || (typeof a.photo === 'string' && a.photo.length < 40000));
      } },
    messages: { read: function (c, id, d) { return is(c, ['admin', 'pastor']) || (is(c, ANY) && !!d && (meIn(c, (d.to || [])) || isMe(c, d.fromId))) || (c.robot && (!d ? /^(chain|needed)_.+/.test(id) : d.fromId === 'robot')); },
      write: function (c, op, id, b, a, after) {
        var mgr = is(c, ['admin', 'pastor']);
        if (c.robot) return op === 'create' && robotNote(id, a);   // firestore.rules robotNote
        if (op === 'create' && /^pc_[a-z0-9]+_.+/.test(id) && is(c, ANY) && pcNote(c, id, a)) return true;   // Pastoral care's notices (firestore.rules pcNote)
        if (op === 'create' && /^(chain|needed|rr|rl|ro|pc|petty)_/.test(id) && !(a.kind === 'roster' && a.roster === 'remindoff')) return false;   // ids kept for the robot, for the notes phones work out (rr, rl, petty) and "switched off" notes
        if (op === 'delete') return mgr || (is(c, ANY) && isMe(c, b.fromId) && b.roster !== 'welcome' && !shared(b));   // a welcome is sent once; a shared conversation stays
        if (op === 'update') {
          // The name off a deleted person's messages (firestore.rules, the last update of messages)
          if (is(c, ['admin']) && onlyChanges(b, a, ['fromName', 'title', '_at']) && a.fromName === 'Deleted person' && typeof b.fromName === 'string' && typeof b.title === 'string'
            && a.title === b.title.replace(new RegExp(b.fromName, 'g'), 'Deleted person') && (docs['people/' + b.fromId] || {}).category === 'Deleted') return true;
          if (!is(c, ANY) || !(meIn(c, (b.to || [])) || (b.kind === 'office' && mgr && !isMe(c, b.fromId))) || !onlyChanges(b, a, ['readBy', 'deliveredBy'])) return false;
          return ['readBy', 'deliveredBy'].every(function (field) {
            var was = b[field] || [], now = a[field] || [];
            return Array.isArray(now) && was.every(function (x) { return now.indexOf(x) >= 0; }) && now.filter(function (x) { return was.indexOf(x) < 0; }).every(function (x) { return isMe(c, x); });
          });
        }
        if (!is(c, ANY) || !isMe(c, a.fromId)) return false;
        if (!onlyKeys(a, ['kind', 'groupId', 'audience', 'some', 'replyTo', 'roster', 'turns', 'about', 'aboutId', 'showFrom', 'title', 'body', 'fromId', 'fromName', 'to', 'deliveredBy', 'readBy', 'createdAt', 'updatedAt'])) return false;
        if (a.showFrom !== undefined && !Number.isInteger(a.showFrom)) return false;
        if (!senderNamed(a)) return false;
        if (a.some !== undefined && typeof a.some !== 'boolean') return false;
        if (a.replyTo !== undefined && (typeof a.replyTo !== 'string' || a.replyTo.length > 100)) return false;
        if (a.kind !== 'roster' && (a.roster !== undefined || a.turns !== undefined)) return false;
        if (a.about !== undefined && a.about !== '' && !((a.about === 'board' || a.about === 'market' || a.about === 'turn') && a.kind === 'direct') && !(a.about === 'study' && a.kind === 'life') && !(a.about === 'event' && a.kind === 'event')) return false;
        if (a.turns !== undefined && (!Array.isArray(a.turns) || a.turns.length > 100)) return false;
        if (['office', 'care', 'life', 'group', 'leaders', 'staff', 'partners', 'people', 'direct', 'roster', 'event', 'library'].indexOf(a.kind) < 0 || typeof a.body !== 'string' || !a.body.length || a.body.length > 4000) return false;
        if (a.title !== undefined && (typeof a.title !== 'string' || a.title.length > 120)) return false;
        if (!Array.isArray(a.to) || (a.kind === 'office' ? a.to.length !== 0 : !a.to.length || a.to.length > 3000)
            || !Array.isArray(a.deliveredBy) || !a.deliveredBy.every(function (x) { return isMe(c, x); })
            || !Array.isArray(a.readBy) || !a.readBy.every(function (x) { return isMe(c, x); })) return false;
        if (a.kind === 'office') return attendeeMay(c, 'write');   // the Office's notices about applications and requests are worked out on their phones (js/notes.js)
        if (a.kind === 'roster') {   // ask / remind / off / cancelled / back: roster coordinators; declined: to the roster team only (settings.rosterTeam)
          if (!Array.isArray(a.turns) || !a.turns.length) return false;
          if (a.roster === 'cancelled' || a.roster === 'back') return dayNote(c, a) || rosterer(c);   // in this order, as in the rules (their steps)
          if (a.roster === 'ask' || a.roster === 'remind' || a.roster === 'off' || a.roster === 'awayask') { if (rosterer(c)) return true; return a.roster === 'awayask' ? awayNote(c, a, after) : (a.roster === 'ask' || a.roster === 'off') && leaderNote(c, a, id); }
          if (['lead', 'offer', 'welcome', 'joined'].indexOf(a.roster) >= 0) return leaderNote(c, a, id);
          if (a.roster === 'remindoff') return offNote(id, a);   // someone switched reminders off: to the roster team (firestore.rules offNote)
          if (a.roster === 'cover') { var sw = (after || {})['serveSwaps/' + a.turns[0]] || docs['serveSwaps/' + a.turns[0]]; return !!sw && ((a.to.length === 1 && ((isMe(c, sw.fromId) && a.to[0] === sw.toId) || (isMe(c, sw.toId) && a.to[0] === sw.fromId)))
            || (isMe(c, sw.fromId) && a.to.every(function (x) { return (sw.toIds || []).indexOf(x) >= 0; }))
            || (chainAsking(sw) && a.to.length === 1 && a.to[0] === sw.toId && movedChain(c, sw))); }
          if (a.roster === 'needed') {   // the chain stopped: the team's leaders and the roster team are told (firestore.rules neededNote)
            var nd = (after || {})['serveSwaps/' + a.turns[0]] || docs['serveSwaps/' + a.turns[0]], hear = hearsTurn(a.turns[0]);
            return a.turns.length === 1 && !!nd && nd.mode === 'next' && nd.status === 'needed' && movedChain(c, nd) && a.to.every(function (x) { return hear.indexOf(x) >= 0; });
          }
          if (a.roster !== 'declined' && a.roster !== 'covered') return false;
          var team = hearsTurn(a.turns[0]);   // the roster team and the leaders of that turn's team
          if ((a.roster !== 'declined' && a.roster !== 'covered') || !a.to.every(function (x) { return team.indexOf(x) >= 0; })) return false;
          if (a.roster === 'declined' && !shownTurn(docs['assignments/' + a.turns[0]])) return false;   // nobody is told they are on a draft
          if (rosterer(c)) return true;   // "can't make it" about your own turn; "taking their place" from whoever said yes
          var of = a.turns.length === 1 && docs[(a.roster === 'declined' ? 'assignments/' : 'serveSwaps/') + a.turns[0]];
          return !!of && isMe(c, a.roster === 'declined' ? of.personId : of.toId);
        }
        if (a.kind === 'event') {   // the organisers to everyone coming (firestore.rules eventNote); reminders are worked out on each phone
          if (typeof a.aboutId !== 'string' || !a.aboutId) return false;
          return a.about === 'event' && organises(c);
        }
        if (a.kind === 'library') {   // to exactly the librarians in the settings other than the sender's sign-in, nobody twice; nothing rides on it (firestore.rules libNote)
          var lib = ((docs['settings/church'] || {}).librarianIds || []).filter(function (x) { return !isMe(c, x); });
          return lib.length > 0 && ['roster', 'turns', 'aboutId', 'replyTo', 'showFrom', 'some'].every(function (k) { return a[k] === undefined; }) && (a.groupId || '') === ''
            && sentWith(a, c.ids, lib, a.fromId, a.audience || '');
        }
        if (a.about === 'board' || a.about === 'market') return aboutItem(c, a);   // checked on its own (firestore.rules maySendTo)
        if (a.about === 'study') { var sg = docs['careGroups/' + a.groupId]; return !!sg && typeof a.aboutId === 'string' && !!a.aboutId && (mgr || postsLife(c, sg)) && a.to.every(function (x) { return (sg.memberIds || []).indexOf(x) >= 0; }); }
        if (a.about === 'turn') return ledNote(c, a);   // before the shortcut for Administrators and Pastors: one who leads a department copies too
        if (mgr) return true;
        if (a.kind === 'direct') return mayDirect(c, a);
        if (a.kind === 'leaders') { var lb = docs['leaderBodies/' + a.groupId]; return !!lb && meIn(c, lb.memberIds || []) && a.to.every(function (x) { return (lb.memberIds || []).indexOf(x) >= 0; }); }
        var g = a.kind === 'care' || a.kind === 'life' ? docs['careGroups/' + a.groupId] : a.kind === 'group' ? docs['msgGroups/' + a.groupId] : null;
        if (!g || !meIn(c, (g.leaderIds || []))) return false;
        var ok = (g.memberIds || []).concat(a.kind === 'group' ? g.leaderIds || [] : []);
        return a.to.every(function (x) { return ok.indexOf(x) >= 0; });
      } },
    // Roster reminders (firestore.rules "Roster reminders"; js/remind.js; docs/POPIA.md "Roster reminders")
    remindPrefs: { read: function (c, pid, d) { return mine(c, pid) || remindOffice(c) || c.robot || (is(c, ANY) && !!d && !!d.smsTeam && !!docs['teams/' + d.smsTeam] && leadsTeam(c, d.smsTeam)); },
      write: function (c, op, pid, b, a) { return op === 'delete' ? may(c, 'people') : okChoice(c, pid, a, b || {}); } },   // the record of consent: only a deletion request removes it
    remindTo: { read: function (c, pid, d) {
        if (mine(c, pid)) return true;
        var k = docs['remindPrefs/' + pid];
        return c.robot && !!d && !!d.forTurn && nowMs() < tsMs(d.forAt) + 600000 && (/^care_.+/.test(d.forTurn) ? careAbout(pid, d.forTurn.slice(5)) : aboutTurn(pid, d.forTurn)) && okCopy(d, docs['people/' + pid], k);
      },
      list: function () { return false; },   // never a list: one at a time
      write: function (c, op, pid, b, a, after) {
        var writer = mine(c, pid) || is(c, ['admin', 'pastor', 'rosters']);
        if (op === 'delete') return writer || may(c, 'people');
        if (c.robot) return op === 'update' && onlyChanges(b, a, ['forTurn', 'forAt']) && isTs(a.forAt) && typeof a.forTurn === 'string' && (/^care_.+/.test(a.forTurn) ? careAbout(pid, a.forTurn.slice(5)) : aboutTurn(pid, a.forTurn));
        return writer && okCopy(a, docs['people/' + pid], (after || {})['remindPrefs/' + pid])
          && ((!(a.forTurn || '') && a.forAt === undefined) || ((a.forTurn || '') === ((b || {}).forTurn || '') && JSON.stringify(a.forAt) === JSON.stringify((b || {}).forAt)));   // the robot's pointer: kept or cleared
      } },
    turnReminders: { read: function (c, tid, d) { return c.robot || rosterer(c) || rector(c) || (!!d && mine(c, d.personId || '')) || (is(c, ANY) && !!d && !!d.teamId && !!docs['teams/' + d.teamId] && leadsTeam(c, d.teamId)); },
      write: function (c, op, tid, b, a, after) {
        if (op === 'delete') return may(c, 'people') || (c.robot && dayMs((b || {}).date || '2000-01-01') + 2592000000 < nowMs());
        return c.robot && okNote(tid, a, b || {}, after || {});
      } },
    smsUse: { read: function (c) { return is(c, ['admin', 'rosters']) || may(c, 'rosters') || rector(c) || c.robot; },
      write: function (c, op, ym, b, a) {
        if (op === 'delete') return is(c, ['admin']);
        var lim = (docs['rosterConfig/main'] || {}).smsLimit; lim = lim === undefined ? 100 : lim;
        return c.robot && ym === thisMonth() && rosterSwitch('smsOn') && onlyKeys(a, ['sent', '_at']) && Number.isInteger(a.sent) && a.sent > ((b || {}).sent || 0) && a.sent <= lim;
      } },
    // Phone notifications (firestore.rules pushTo, pushQueue; js/push.js; docs/POPIA.md "Phone notifications (push)")
    pushTo: { read: function (c, pid) { return mine(c, pid) || c.robot; },
      list: function (c, filters, lim) { return c.robot && lim > 0 && lim <= 30; },   // the robot, at most 30 at a time
      write: function (c, op, pid, b, a, after) {
        if (op === 'delete') { if (mine(c, pid) || may(c, 'people')) return true; var p = after['people/' + pid]; return is(c, ['admin', 'pastor']) && (p.active === false || ['Deceased', 'Former member'].indexOf(p.category) >= 0); }   // no such person: fails, as in Firestore
        if (c.robot) return op === 'update' && onlyChanges(b, a, ['subs']) && Array.isArray(a.subs) && sameList(a.subs, b.subs.filter(function (x) { return a.subs.indexOf(x) >= 0; }));   // only takes out
        return mine(c, pid) && okPush(a, b || {});
      } },
    pushQueue: { read: function (c) { return c.robot; },
      write: function (c, op, id, b, a, after) {
        if (op === 'delete') return c.robot;
        var m = (after || {})['messages/' + id];
        return op === 'create' && docs['messages/' + id] === undefined && is(c, ANY) && onlyKeys(a, ['to', 'due', 'at']) && isTs(a.at) && !!m && isMe(c, m.fromId) && Array.isArray(a.to) && sameList(a.to, m.to) && a.due === (m.showFrom || 0);
      } },
    pettyNames: { read: function (c, id) { return is(c, ANY) && (isMe(c, id) || pettySeesAll(c)); },   // firestore.rules pettyNames
      write: function (c, op, id, b, a) {
        if (op === 'delete') return is(c, ['admin']);
        return is(c, ANY) && (isMe(c, id) || pettyBoss(c)) && onlyKeys(a, ['name', 'createdAt', 'updatedAt']) && typeof a.name === 'string' && a.name.length > 0 && a.name.length <= 100;
      } },
    msgGroups: { read: function (c, id, d) { return is(c, ['admin', 'pastor']) || (is(c, ANY) && !!d && meIn(c, (d.memberIds || []))); },
      write: function (c) { return is(c, ['admin', 'pastor']); } },
    // Email to a group (firestore.rules mailOut, mailRoll; js/mailout.js)
    mailOut: { read: function (c, id, d) { return is(c, ['admin', 'pastor']) || c.robot || mailHers(c, d); },
      list: function (c, f) { return is(c, ['admin', 'pastor']) || c.robot || (rosterer(c) && pcAsks(f, 'by', '==', function (v) { return isMe(c, v); })); },
      write: function (c, op, id, b, a) {
        if (is(c, ['admin', 'pastor'])) return true;
        if (op === 'delete') return c.robot;
        if (op === 'create') return id === 'day' ? c.robot : mailHers(c, a) && a.rc === true && a.status === 'asked';
        return (c.robot && onlyChanges(b, a, MAIL_ROBOT)) || (mailHers(c, b) && onlyChanges(b, a, ['status', '_at']) && ['waiting', 'stopped'].indexOf(a.status) >= 0);
      } },
    'mailOut/to': { read: function (c) { return is(c, ['admin', 'pastor']) || c.robot; },
      write: function (c, op, n, b, a, id) {
        if (is(c, ['admin', 'pastor'])) return true;
        if (op === 'delete') return c.robot;
        if (op === 'update') return c.robot && onlyChanges(b, a, MAIL_ROBOT);
        var e = docs['mailRoll/all'].e; return mailHers(c, docs['mailOut/' + id]) && Array.isArray(a.e) && a.e.every(function (x) { return e.indexOf(x) >= 0; });   // no such list: refused
      } },
    'mailOut/file': { read: function (c) { return is(c, ['admin', 'pastor']) || c.robot; },
      write: function (c, op, n, b, a) { return is(c, ['admin', 'pastor']) || (op === 'delete' ? c.robot : op === 'create' ? rosterer(c) : c.robot && onlyChanges(b, a, MAIL_ROBOT)); } },
    mailRoll: { read: function (c) { return rosterer(c) || is(c, ['admin', 'pastor']); }, write: function (c) { return is(c, ['admin', 'pastor']); } },
    words: { read: function (c) { return is(c, ANY); },
      write: function (c, op, id, b, a) { return (may(c, 'words') || checks(c, id)) && (op === 'delete' || (onlyKeys(a, ['words', 'updatedAt', 'createdAt', 'by']) && !!a.words && typeof a.words === 'object' && !Array.isArray(a.words))); } },
    wordIdeas: { read: function (c, id, d) { return may(c, 'words') || (!!d && (mine(c, d.personId) || checks(c, d.lang))); },
      write: function (c, op, id, b, a) {
        if (op === 'create') return mine(c, a.personId) && a.status === 'waiting' && onlyKeys(a, ['lang', 'en', 'text', 'note', 'personId', 'name', 'status', 'createdAt', 'updatedAt'])
          && typeof a.lang === 'string' && typeof a.en === 'string' && typeof a.text === 'string' && a.text.length <= 3000 && (a.note === undefined || (typeof a.note === 'string' && a.note.length <= 500));
        if (op === 'delete') return may(c, 'words') || checks(c, b.lang) || mine(c, b.personId);
        return (may(c, 'words') || checks(c, b.lang)) && onlyChanges(b, a, ['status', 'reply', 'reviewedBy', 'reviewedAt', 'updatedAt']) && ['used', 'declined'].indexOf(a.status) >= 0;
      } },
    // Leadership groups: Administrators and Pastors manage; an open group is read by everyone, any other by its members
    leaderBodies: { read: function (c, id, d) { return is(c, ['admin', 'pastor']) || (is(c, ANY) && !!d && (d.open === true || meIn(c, d.memberIds || []))); },
      write: function (c, op, id, b, a) { return is(c, ['admin', 'pastor']) && (op === 'delete' || (typeof a.name === 'string' && a.name.length > 0 && a.name.length <= 80 && typeof a.open === 'boolean' && Array.isArray(a.memberIds))); } },
    // Archive access is limited to Administrators and Council members; Council keeps each record's access limit.
    archive: { read: function (c, id, d) { return !!d && seesRecord(c, d); },
      write: function (c, op, id, b, a) {
        if (!is(c, ['admin']) && !councilMember(c)) return false;
        // Council members only manage records they may see, and can't turn one into something they couldn't see
        if (!is(c, ['admin']) && ((b && !recordAllows(c, b)) || (op !== 'delete' && !recordAllows(c, a)))) return false;
        if (op === 'delete') return is(c, ['admin']) || !b.displayOnApplication;   // deleting follows editing
        return (typeof a.title === 'string' && a.title.length > 0 && a.title.length <= 150 && ['all', 'body', 'office', 'private', 'church'].indexOf(a.access) >= 0
          && (a.access === 'body') === !!(a.bodyId || '') && (!(a.shownTo || '') || (a.shownTo === (a.aboutId || '') && a.access !== 'church'))
          && typeof (a.displayOnApplication || false) === 'boolean'
          && (is(c, ['admin']) || (op === 'create' ? !a.displayOnApplication : !!a.displayOnApplication === !!(b.displayOnApplication || false))));
      } },
    'archive/parts': { read: function (c, n, d, id) { return seesRecord(c, docs['archive/' + id]); },   // a missing record fails
      write: function (c, op, n, b, a, id) {
        var rec = docs['archive/' + id], manages = is(c, ['admin']) || (councilMember(c) && (!rec || (recordAllows(c, rec) && !rec.displayOnApplication)));
        return manages && (op === 'delete' || (onlyKeys(a, ['data']) && typeof a.data === 'string' && a.data.length <= 950000));
      } },
    applicationDocuments: { read: function (c) { return is(c, ANY); },
      write: function (c, op, id, b, a) {
        return is(c, ['admin']) && (op === 'delete' || (onlyKeys(a, ['title', 'date', 'link', 'fileName', 'fileType', 'parts', 'fileVersion'])
          && typeof a.title === 'string' && !!a.title && a.title.length <= 150 && typeof a.date === 'string' && a.date.length <= 10
          && typeof a.link === 'string' && a.link.length <= 500 && typeof a.fileName === 'string' && a.fileName.length <= 150
          && typeof a.fileType === 'string' && a.fileType.length <= 150 && Number.isInteger(a.parts) && a.parts >= 0 && a.parts <= 24
          && typeof a.fileVersion === 'string' && a.fileVersion.length <= 80 && (a.parts === 0 ? !a.fileVersion : !!a.fileVersion)));
      } },
    'applicationDocuments/files/parts': { read: function (c, n, d, id, version) { return is(c, ANY) && !!docs['applicationDocuments/' + id] && docs['applicationDocuments/' + id].fileVersion === version; },
      write: function (c, op, n, b, a) { return is(c, ['admin']) && (op === 'delete' || (onlyKeys(a, ['data']) && typeof a.data === 'string' && a.data.length <= 950000)); } },
    archivePreviewMembers: { read: function (c, id) { return is(c, ['admin', 'pastor']) || isMe(c, id); },
      write: function (c, op, id, b, a) {
        if (!is(c, ['admin', 'pastor'])) return false;
        if (op === 'delete') return true;
        var body = docs['leaderBodies/' + (a.bodyId || '')];
        return onlyKeys(a, ['personId', 'bodyId']) && a.personId === id && !!body && /council/.test(String(body.name || '').toLowerCase()) && (body.memberIds || []).indexOf(id) >= 0;
      } },
    'archivePreviews/parts': { read: function (c, n, d, id) { return seesRecord(c, docs['archive/' + id]); },
      write: function (c, op, n, b, a, id) {
        var rec = docs['archive/' + id];
        if (op === 'delete') return is(c, ['admin']) || (councilMember(c) && (!rec || recordAllows(c, rec)));
        var valid = onlyKeys(a, ['data']) && typeof a.data === 'string' && a.data.length <= 950000, orig = docs['archive/' + id + '/parts/' + n];
        return valid && (is(c, ['admin']) || (councilMember(c) && (!rec || recordAllows(c, rec)))) && !!orig && orig.data === a.data;
      } },
    // The Library: everyone reads the books; librarians write; a loan is read by the librarians and its borrower
    books: { read: function (c) { return is(c, ANY); },
      write: function (c, op, id, b, a, after) {
        if (op === 'delete') return librarian(c);
        // The lock (firestore.rules outKept): a librarian's write sets or changes the number on loan only with the mirror, libraryStats/out,
        // written in this same write (its time is this write's) to the same number; it can still be the librarian's own request, below
        var num = function (o, k) { return o && o[k] !== undefined ? o[k] : 0; }, m = (after || {})['libraryStats/out'];
        var outKept = num(a, 'out') === num(b, 'out') || (!!m && !!m.at && m.at.__serverTs === true && isMap(m.o) && num(m.o, id) === num(a, 'out'));
        if (librarian(c) && typeof a.title === 'string' && a.title.length > 0 && a.title.length <= 150 && outKept) return true;
        if (!is(c, ANY) || op !== 'update' || !onlyChanges(b, a, ['out', 'lastClaimId'])) return false;
        var l = after && after['loans/' + a.lastClaimId];
        return !!l && !docs['loans/' + a.lastClaimId] && l.bookId === id && l.status === 'pending' && l.back === '' && isMe(c, l.personId) &&
          a.out === (+((b || {}).out) || 0) + 1 && a.out <= Math.max(1, +((b || {}).copies) || 1) &&
          !(b || {}).removed && !(b || {}).repairing;
      } },
    loans: { read: function (c, id, d) { return librarian(c) || (!!d && mine(c, d.personId || '')); },
      write: function (c, op, id, b, a, after) {
        if (!librarian(c)) {
          if (op !== 'create' || !pendingLibraryLoan(a, c)) return false;
          var book = after && after['books/' + a.bookId], before = docs['books/' + a.bookId];
          return !!book && !!before && book.lastClaimId === id && book.out === (+before.out || 0) + 1 &&
            book.out <= Math.max(1, +before.copies || 1) && !before.removed && !before.repairing;
        }
        if (op === 'delete') return true;
        var m = a.mobile === undefined ? '' : a.mobile, n = a.name === undefined ? '' : a.name;
        var ok = typeof a.bookId === 'string' && typeof a.personId === 'string' && typeof m === 'string' && m.length <= 30 &&
          (a.personId !== '' || (a.visitor === true && typeof n === 'string' && n.length > 0 && n.length <= 100));
        return ok && (op !== 'create' || m.length >= 7);
      } },
    libraryDuplicateIgnores: { read: function (c) { return librarian(c); },
      write: function (c, op, id, b, a) { return librarian(c) && (op === 'delete' || (onlyKeys(a, ['pair', 'createdAt', 'updatedAt']) && a.pair === id && id.length <= 200)); } },
    libraryChecks: { read: function (c) { return librarian(c); },
      write: function (c, op, id, b, a) {
        var line = function (l) { return Array.isArray(l) && l.length <= 10 && l.every(function (x) { return typeof x === 'string' && x.length <= 400; }); };
        var count = function (n) { return Number.isInteger(n) && n >= 0 && n <= 999; };
        return librarian(c) && id === 'summary' && (op === 'delete' || (onlyKeys(a, ['checkedAt', 'duplicateCount', 'authorCount', 'duplicates', 'authors', 'createdAt', 'updatedAt']) &&
          typeof a.checkedAt === 'string' && a.checkedAt.length >= 10 && a.checkedAt.length <= 40 && count(a.duplicateCount) && count(a.authorCount) && line(a.duplicates) && line(a.authors)));
      } },
    covers: { read: function (c) { return is(c, ANY); },
      write: function (c, op, id, b, a) { return librarian(c) && (op === 'delete' || (onlyKeys(a, ['data', 'updatedAt']) && typeof a.data === 'string' && a.data.length < 200000)); } },
    // The catalogue on a few pages (firestore.rules libraryCatalogue): everyone signed in reads; librarians write, always with the
    // server's time in _at; nobody deletes a page
    libraryCatalogue: { read: function (c) { return is(c, ANY); },
      write: function (c, op, id, b, a) {
        return op !== 'delete' && librarian(c) && /^p[0-9]{4}$/.test(id) && onlyKeys(a, ['v', 'b', 'off', '_at']) && a.v === 1
          && isMap(a.b) && Object.keys(a.b).length <= 250 && (a.off === undefined || typeof a.off === 'boolean') && !!a._at && a._at.__serverTs === true;
      } },
    // The songs on a few pages (firestore.rules songs): everyone signed in and the robot read; Administrators, Pastors, Roster coordinators and
    // the service planners keep them; nobody deletes a page
    songs: { read: function (c) { return is(c, ANY) || c.robot; },
      write: function (c, op, id, b, a) {
        return op !== 'delete' && (is(c, ['admin', 'pastor', 'rosters']) || (is(c, ANY) && meIn(c, ((docs['settings/church'] || {}).keepers || {}).order)))
          && /^p[0-9]{4}$/.test(id) && onlyKeys(a, ['v', 's', '_at']) && isMap(a.s) && Object.keys(a.s).length <= 60 && !!a._at && a._at.__serverTs === true;
      } },
    libraryPolicy: { read: function (c) { return is(c, ANY); },
      write: function (c, op, id, b, a) { return (librarian(c) || keeper(c)) && (op === 'delete' || (id === 'policy' && onlyKeys(a, ['text', 'name', 'type', 'data', 'updatedAt', 'by']) && typeof (a.text || '') === 'string' && (a.text || '').length <= 20000 && typeof (a.data || '') === 'string' && (a.data || '').length <= 900000)); } },
    // The Library's reviews and scores (firestore.rules bookReviews, libraryStats): who may post, change, hide, show, delete and read a
    // review. The score is kept right by the apps, not proved here: a write changes one item's score, to two whole numbers (okStars).
    bookReviews: {
      read: function (c, id, d) {
        if (d === undefined) return is(c, ANY) && isMe(c, String(id).split('~')[0]);   // "have I reviewed this yet?" before it exists
        return (is(c, ANY) && d.hidden === false && seesNames(c)) || mine(c, d.personId) || librarian(c) || may(c, 'people');
      },
      // a query must itself ask only for what the reader may see (hidden == false, or their own), as in Firestore
      list: function (c, filters) {
        var has = function (k, v) { return filters.some(function (f) { return f[0] === k && f[1] === '==' && (v === undefined || f[2] === v); }); };
        return librarian(c) || may(c, 'people') || (has('hidden', false) && is(c, ANY) && seesNames(c))
          || filters.some(function (f) { return f[0] === 'personId' && f[1] === '==' && mine(c, f[2]); });
      },
      write: function (c, op, id, b, a, after) {
        var ts = function (v) { return !!v && v.__serverTs === true; };
        if (op === 'create') return is(c, ANY) && isMe(c, a.personId) && okReview(id, a) && a.hidden === false
          && ['hiddenBy', 'hiddenAt', 'hiddenWhy', 'former'].every(function (k) { return !(k in a); }) && ts(a.at)
          && okWriter(a.personId, a.name) && !docs['books/' + a.bookId].removed;
        if (op === 'delete') return (mine(c, b.personId) && (b.hidden === false || !after['books/' + b.bookId])) || librarian(c) || (may(c, 'people') && goneOrLeft(b.personId));
        if (mine(c, b.personId) && okReview(id, a) && onlyChanges(b, a, ['stars', 'text', 'name', 'notice', 'at', 'former']) && !('former' in a)
          && ts(a.at) && okWriter(b.personId, a.name)) return true;
        if (librarian(c) && onlyChanges(b, a, ['hidden', 'hiddenBy', 'hiddenAt', 'hiddenWhy']) && typeof a.hidden === 'boolean'
          && (a.hidden ? isMe(c, a.hiddenBy || '') && ts(a.hiddenAt) && typeof (a.hiddenWhy || '') === 'string' && (a.hiddenWhy || '').length <= 200
            : ['hiddenBy', 'hiddenAt', 'hiddenWhy'].every(function (k) { return !(k in a); }))) return true;
        return may(c, 'people') && goneOrLeft(b.personId) && onlyChanges(b, a, ['name', 'former']) && a.name === '' && a.former === true;
      } },
    libraryStats: { read: function (c) { return is(c, ANY); },
      write: function (c, op, id, b, a, after) {
        if (op === 'delete') return false;
        // out: a mirror of books/{id}.out – a librarian keeps it; anyone else moves one item's number, to what the book says after
        // this write, only in the write that makes their own valid request (the book's rule checks the request)
        if (id === 'out') {
          var str40 = function (v) { return v === undefined || (typeof v === 'string' && v.length <= 40); };
          if (!onlyKeys(a, ['o', 'last', 'at', 'checked', 'full']) || !isMap(a.o) || typeof a.last !== 'string' || !(a.at && a.at.__serverTs) || !str40(a.checked) || !str40(a.full)) return false;
          if (librarian(c)) return true;
          if (!is(c, ANY) || !b || !onlyChanges(b, a, ['o', 'last', 'at']) || !onlyChanges(b.o || {}, a.o, [a.last])) return false;
          var bk0 = docs['books/' + a.last], bk1 = after['books/' + a.last], n = a.o[a.last];
          return !!bk0 && !!bk1 && (bk1.lastClaimId || '') !== (bk0.lastClaimId || '') && Number.isInteger(n) && n >= 1 && n === (bk1.out || 0);
        }
        if (id === 'borrows') return librarian(c) && onlyKeys(a, ['n', 'since', 'updatedAt']) && isMap(a.n || {})
          && typeof (a.since || '') === 'string' && (a.since || '').length <= 10 && typeof (a.updatedAt || '') === 'string' && (a.updatedAt || '').length <= 40;
        return id === 'ratings' && is(c, ANY) && onlyKeys(a, ['b', 'last', 'at']) && !!a.at && a.at.__serverTs === true && okStars(b, a);
      } },
    partnerInfo: { read: function (c) { return is(c, ANY); },
      write: function (c, op, id, b, a) { return (may(c, 'settings') || rector(c)) && (op === 'delete' || (id === 'requirements' && onlyKeys(a, ['text', 'link', 'name', 'type', 'data', 'updatedAt', 'by']) && typeof (a.text || '') === 'string' && (a.text || '').length <= 20000 && typeof (a.link || '') === 'string' && (a.link || '').length <= 500 && typeof (a.data || '') === 'string' && (a.data || '').length <= 900000)); } },
    // Sign-in codes and PINs (firestore.rules: invites, roles, pinLogins). Reading an invite needs only a sign-in (by its code;
    // the app never lists them); a pinLogins document is fetched by its number once the phone has signed in (anonymously; S1).
    invites: { read: function (c) { return !!currentUser; },
      write: function (c, op, id, b, a, after) {
        if (is(c, ['admin'])) return op === 'delete' || (op === 'create' && a.role === 'member' && !a.usedBy && typeof a.expires === 'number' && !!a.personId);
        return op === 'update' && c.code && !b.usedBy && Date.now() < b.expires && onlyChanges(b, a, ['usedBy', 'usedAt']) && a.usedBy === c.uid
          && (after['roles/' + c.email] || {}).invite === id;
      } },
    pinLogins: { read: function () { return !!currentUser; },
      write: function (c, op, id, b, a, after) {
        if (op === 'delete') return is(c, ['admin']);
        if (id === 'dial') return is(c, ['admin']) && onlyKeys(a, ['dial']) && typeof a.dial === 'string';
        var mine = after['roles/' + c.email] || {}, old = b ? docs['roles/' + id + '-' + b.v + PIN] : null;
        return c.code && onlyKeys(a, ['v', 'uid']) && a.uid === c.uid && typeof a.v === 'number' && c.email === id + '-' + a.v + PIN
          && !docs['roles/' + c.email] && mine.login === id && (!b || (a.v > b.v && (!old || old.personId === mine.personId)));
      } },
    dsr: 'privacy', breaches: 'privacy', emailPrompts: 'settings',
    audit: { read: function (c) { return may(c, 'privacy'); },
      write: function (c, op, id, b, a) {
        var sz = function (k, n) { return a[k] === undefined || (typeof a[k] === 'string' && a[k].length <= n); };
        return op === 'create' && is(c, ANY) && a.byEmail === c.email && a.ts && a.ts.__serverTs === true
          && onlyKeys(a, ['id', 'at', 'who', 'action', 'target', 'byEmail', 'ts']) && sz('action', 4000) && sz('who', 200) && sz('target', 500) && sz('at', 40) && sz('id', 100);
      } }
  };
  Object.keys(PC_POLICY).forEach(function (k) { POLICY[k] = PC_POLICY[k]; });
  function policy(coll) {
    var p = POLICY[coll];
    if (p === 'catalogue') return { read: function (c) { return is(c, ANY); }, write: function (c) { return rosterer(c); } };
    if (typeof p === 'string' && p !== 'catalogue') return { read: function (c) { return may(c, p); }, write: function (c) { return may(c, p); } };   // an ability (Administrators always)
    return p || { read: function () { return false; }, write: function () { return false; } };
  }
  // A rule that looks at a missing document fails (as in Firestore), hence the try/catch.
  // careGroups/{gid}/share/{pid} is checked by POLICY['careGroups/share'] with the group's id last
  // F.olderRules: the database still has the rules from before drafts (a new app arrives before its rules do)
  function canRead(path, data) {
    var s = path.split('/');
    if (F.olderRules && ['rosterConfig', 'rosterPeriods', 'teamPools', 'declineNotes', 'songs'].indexOf(s[0]) >= 0) return false;
    if ((F.beforeStandIns || F.olderRules) && s[0] === 'standIns') return false;   // F.beforeStandIns: the rules from before the lists of who could step in had a record of their own
    if (F.beforePush && (s[0] === 'pushTo' || s[0] === 'pushQueue')) return false;   // F.beforePush: the rules from before phone notifications – neither list is known
    if (F.beforePages && s[0] === 'rosterPages') return false;   // F.beforePages: the rules from before the roster pages
    try {
      if (s.length === 6 && s[0] === 'applicationDocuments' && s[2] === 'files' && s[4] === 'parts')
        return !!policy('applicationDocuments/files/parts').read(ctx(), s[5], data, s[1], s[3]);
      return s.length === 4 ? !!policy(s[0] + '/' + s[2]).read(ctx(), s[3], data, s[1]) : !!policy(s[0]).read(ctx(), s[1], data);
    } catch (e) { return false; }
  }
  function canWrite(op, path, before, after, afterDocs) {
    var s = path.split('/');
    if ((F.beforeStandIns || F.olderRules) && s[0] === 'standIns') return false;
    if (F.beforePush && (s[0] === 'pushTo' || s[0] === 'pushQueue')) return false;   // the rules from before phone notifications (see canRead)
    if (F.beforePages && s[0] === 'rosterPages') return false;
    if (F.beforeLeavers && op === 'delete' && s[0] === 'pushTo') { var who = ctx(); return mine(who, s[1]) || may(who, 'people'); }   // …and from before step push-leavers: a Pastor without "people" can't
    try {
      if (s.length === 6 && s[0] === 'applicationDocuments' && s[2] === 'files' && s[4] === 'parts')
        return !!policy('applicationDocuments/files/parts').write(ctx(), op, s[5], before, after, s[1], s[3]);
      var c = ctx();
      // onlyChanges() also needs okAt() (rules review G3): a changed _at is always the server's time
      if (op !== 'delete' && after && after._at !== undefined && !(after._at && after._at.__serverTs) && JSON.stringify(after._at) !== JSON.stringify(before && before._at)) return false;
      if (s.length === 2 && GONE_LISTS.indexOf(s[0]) >= 0 && op !== 'delete') {
        var at = after && after._at;
        if (at !== undefined && !(at && at.__serverTs)) return false;   // okAt(): only the server's time
        if (op === 'update' && at && JSON.stringify(withoutAt(after)) === JSON.stringify(withoutAt(before)) && is(c, ['admin'])) return true;   // stampOnly()
        before = withoutAt(before); after = withoutAt(after);
      }
      return s.length === 4 ? !!policy(s[0] + '/' + s[2]).write(c, op, s[3], before, after, s[1], afterDocs) :
        !!policy(s[0]).write(c, op, s[1], before, after, afterDocs);
    } catch (e) { return false; }
  }
  function lastId(path) { return path.split('/').pop(); }
  function parentOf(path) { return path.slice(0, path.lastIndexOf('/')); }
  // A deletion request's one write (Store.purge): an entry and its small Seriously ill record, both deleted – said in the refusal, so the
  // browser test can let that one through (refused for someone never on the care list, as the real rules refuse it) and nothing else
  function deletionRequest(ops) {
    var m = ops.length === 2 && !ops[0].data && !ops[1].data && /^care\/([^/]+)$/.exec(ops[0].path);
    return m && ops[1].path === 'careIll/' + m[1] ? ' (deletion request)' : '';
  }
  function denied(what) { F.denied.push(what); var e = new Error('Missing or insufficient permissions.'); e.code = 'permission-denied'; return e; }

  /* ---------- update(field, value, field, value…) with FieldPath, as the app writes one box inside a map (a page's b.<id>.<box>) ---------- */
  function FieldPath() { this.segs = Array.prototype.slice.call(arguments).map(String); }
  /** The fields of an update as [[segments, value]…]: from { field: value } (top level, as before) or from field, value pairs. */
  function updatePairs(args) {
    var a = Array.prototype.slice.call(args);
    // update({ 'n.visit': … }): a dotted name is a path into a map, as in Firestore
    if (a.length === 1 && a[0] && typeof a[0] === 'object' && !(a[0] instanceof FieldPath)) return Object.keys(a[0]).map(function (k) { return [k.split('.'), a[0][k]]; });
    var out = []; for (var i = 0; i + 1 < a.length; i += 2) out.push([a[i] instanceof FieldPath ? a[i].segs : String(a[i]).split('.'), a[i + 1]]);
    return out;
  }
  /** Lays an update's fields on a record (FieldValue.delete() takes a box away, increment() adds, arrayUnion() adds to a list). */
  function pairsOn(was, pairs) {
    pairs.forEach(function (pv) {
      var segs = pv[0], v = pv[1], o = was;
      for (var i = 0; i < segs.length - 1; i++) { if (!o[segs[i]] || typeof o[segs[i]] !== 'object' || Array.isArray(o[segs[i]])) o[segs[i]] = {}; o = o[segs[i]]; }
      var k = segs[segs.length - 1];
      if (v && v.__delete) delete o[k];
      else if (v && v.__inc !== undefined) o[k] = (typeof o[k] === 'number' ? o[k] : 0) + v.__inc;
      else if (v && v.__union) { var cur = Array.isArray(o[k]) ? o[k].slice() : []; v.__union.forEach(function (x) { if (cur.indexOf(x) < 0) cur.push(x); }); o[k] = cur; }
      else o[k] = v;
    });
    return was;
  }

  /* ---------- documents and queries ---------- */
  function serverTs(o) { Object.keys(o).forEach(function (k) { if (o[k] && o[k].__serverTs) o[k] = { seconds: (Date.now() + (F.clock || 0)) / 1000 }; }); return o; }
  function DocSnap(path) { var d = docs[path]; this.id = lastId(path); this.exists = d !== undefined; this.metadata = { hasPendingWrites: false, fromCache: !!(F.fromCache && F.fromCache.test(path)) }; this.data = function () { return d === undefined ? undefined : JSON.parse(JSON.stringify(d)); }; }
  function DocRef(path) { this.path = path; this.id = lastId(path); }
  DocRef.prototype.get = function (opts) {
    var p = this.path; F.sources.push((opts && opts.source) || 'default');
    var who = currentUser, cache = opts && opts.source === 'cache';
    if (!cache) F.serverGets[p] = (F.serverGets[p] || 0) + 1;   // what the database was asked for (a cover from the device's copy isn't)
    if (!cache && !F.net) { F.whileOff.push('get ' + p); return Promise.reject(Object.assign(new Error('Failed to get document because the client is offline.'), { code: 'unavailable' })); }
    if (cache && F.noCache && F.noCache.test(p)) { var miss = new Error('Failed to get document from cache.'); miss.code = 'unavailable'; return Promise.reject(miss); }
    if (!cache && F.failGet && F.failGet.test(p)) { var gone = new Error('Failed to get document because the client is offline.'); gone.code = 'unavailable'; return Promise.reject(gone); }   // a test: the database can't be reached
    var answer = function (res, rej) { var now = currentUser; currentUser = who; var ok = canRead(p, docs[p]); currentUser = now; ok ? res(new DocSnap(p)) : rej(denied('get ' + p)); };
    // A test can make some reads slow (F.slowGet, a RegExp of document names; F.letGet() answers them, from the database as it is then)
    if (!cache && F.slowGet && F.slowGet.test(p)) return new Promise(function (res, rej) { (F.slowGets = F.slowGets || []).push(function () { answer(res, rej); }); });
    return new Promise(function (res, rej) { setTimeout(function () { answer(res, rej); }, 0); });
  };
  F.letGet = function () { var l = F.slowGets || []; F.slowGets = []; F.slowGet = null; l.forEach(function (f) { f(); }); };
  DocRef.prototype.set = function (data, opts) { return apply([opts && opts.merge ? { path: this.path, merge: data } : { path: this.path, data: data }]); };
  /** set(…, { merge: true }): maps are merged box by box, everything else is replaced (as in Firestore). */
  function mergeIn(was, add) {
    Object.keys(add).forEach(function (k) {
      var v = add[k], map = v && typeof v === 'object' && !Array.isArray(v) && !v.__serverTs && !v.__delete && v.__inc === undefined;
      if (v && v.__delete) delete was[k];
      else if (v && v.__inc !== undefined) was[k] = (typeof was[k] === 'number' ? was[k] : 0) + v.__inc;   // FieldValue.increment: added by the database
      else was[k] = map ? mergeIn(was[k] && typeof was[k] === 'object' && !Array.isArray(was[k]) ? was[k] : {}, v) : v;
    });
    return was;
  }
  DocRef.prototype.delete = function () { return apply([{ path: this.path, data: null }]); };
  DocRef.prototype.update = function (data) { var p = this.path; if (docs[p] === undefined) return Promise.reject(denied('update ' + p + ' (no such document)')); return apply([{ path: p, data: Object.assign(JSON.parse(JSON.stringify(docs[p])), data) }]); };
  /** Firestore's update: merges the fields into a document that must exist (a missing one fails, as in Firestore). */
  DocRef.prototype.update = function () {
    if (docs[this.path] === undefined) { var e = new Error('No document to update'); e.code = 'not-found'; return Promise.reject(e); }
    return apply([{ path: this.path, pairs: updatePairs(arguments) }]);   // laid on the record as it is when it is saved, as in Firestore – not over a save still on its way (FieldValue operations used by Store)
  };
  DocRef.prototype.onSnapshot = function (cb, errCb) { if (typeof cb !== 'function') return listen({ doc: this.path, cb: errCb, err: arguments[2], meta: true }); return listen({ doc: this.path, cb: cb, err: errCb }); };   // { includeMetadataChanges: true } first: as for a list
  function Query(coll, filters, order, lim, after) { this.coll = coll; this.filters = filters || []; this.order = order; this.lim = lim; this.after = after; }
  Query.prototype.where = function (f, op, v) { return new Query(this.coll, this.filters.concat([[f, op, v]]), this.order, this.lim, this.after); };
  Query.prototype.orderBy = function (f, dir) { return new Query(this.coll, this.filters, [f, dir], this.lim, this.after); };
  Query.prototype.limit = function (n) { return new Query(this.coll, this.filters, this.order, n, this.after); };
  /** The next page: everything after this document (one from an earlier answer), in the query's order. */
  Query.prototype.startAfter = function (d) { return new Query(this.coll, this.filters, this.order, this.lim, d && d.id); };
  Query.prototype.doc = function (id) { return new DocRef(this.coll + '/' + id); };
  // { source: 'cache' }: the copy on the device – the database itself unless a test froze an older copy (F.freezeCache())
  Query.prototype.get = function (opts) {
    if (!(opts && opts.source === 'cache') && !F.net) { F.whileOff.push('get ' + this.coll); return Promise.reject(Object.assign(new Error('Failed to get documents because the client is offline.'), { code: 'unavailable' })); }
    if (!(opts && opts.source === 'cache') && F.failList && F.failList.test(this.coll)) { var gone = new Error('Failed to get documents because the client is offline.'); gone.code = 'unavailable'; return Promise.reject(gone); }   // a test: a list can't be had
    try { return Promise.resolve(run(this, opts && opts.source === 'cache' && F.cache ? F.cache : null)); } catch (e) { return Promise.reject(e); }
  };
  // With { includeMetadataChanges: true } first, as js/store.js follow asks: then an answer says fromCache while F.fromCache (a RegExp of lists)
  // matches – the device's own copy, not yet the database's – and F.confirm() lets the database confirm it, with nothing changed.
  Query.prototype.onSnapshot = function (cb, errCb) { if (typeof cb !== 'function') return listen({ query: this, cb: errCb, err: arguments[2], meta: true }); return listen({ query: this, cb: cb, err: errCb }); };
  F.confirm = function () { F.fromCache = null; listeners.forEach(function (l) { if (l.meta && !l.off && !l.dead) deliver(l, true); }); };
  function matches(q, d, k) {
    var num = function (x) { return x && typeof x === 'object' && 'seconds' in x ? x.seconds : x; };   // a timestamp compares by its time
    return q.filters.every(function (f) { var v = f[0] === '__name__' ? lastId(k) : typeof f[0] !== 'string' || f[0].indexOf('.') < 0 ? d[f[0]] : f[0].split('.').reduce(function (o, x) { return o === undefined || o === null ? undefined : o[x]; }, d);   // 'before.byId': a box inside a box
      return f[1] === '==' ? v === f[2] : f[1] === '<' ? v !== undefined && num(v) < num(f[2]) : f[1] === '<=' ? v !== undefined && num(v) <= num(f[2]) : f[1] === '>' ? v !== undefined && num(v) > num(f[2]) : f[1] === '>=' ? v !== undefined && num(v) >= num(f[2]) : f[1] === 'array-contains' ? Array.isArray(v) && v.indexOf(f[2]) >= 0 : f[1] === 'in' ? f[2].indexOf(v) >= 0 : f[1] === 'array-contains-any' ? Array.isArray(v) && v.some(function (x) { return f[2].indexOf(x) >= 0; }) : false; });
  }
  // F.unsent (a record's path): this device's own save of it hasn't been answered yet, as Firestore says of a record and of its list
  function run(q, from) {
    var docs = from || F.docs;
    var out = Object.keys(docs).filter(function (k) { return parentOf(k) === q.coll && matches(q, docs[k], k); });
    // Like Firestore, a query is refused if it could return anything the reader may not see.
    // F.noIndex: the index for "published, and changed since" (docs/FIREBASE-SETUP.md) was never made
    if (F.noIndex && !from && q.coll === 'assignments' && q.filters.some(function (f) { return f[0] === '_at'; }) && q.filters.some(function (f) { return f[0] === 'state'; })) throw Object.assign(new Error('The query requires an index.'), { code: 'failed-precondition' });
    var pol = POLICY[q.coll]; if (pol && pol.list && !pol.list(ctx(), q.filters, q.lim)) throw denied('list ' + q.coll + ' ' + JSON.stringify(q.filters));
    var bad = out.filter(function (k) { return !canRead(k, docs[k]); });
    if (bad.length) throw denied('list ' + q.coll + ' ' + JSON.stringify(q.filters) + ' (e.g. ' + bad[0] + ')');
    if (q.order) out.sort(function (a, b) { var x = (docs[a][q.order[0]] || {}).seconds || 0, y = (docs[b][q.order[0]] || {}).seconds || 0; return q.order[1] === 'desc' ? y - x : x - y; });
    if (q.after) { var at = out.map(lastId).indexOf(q.after); out = at >= 0 ? out.slice(at + 1) : out; }
    if (q.lim) out = out.slice(0, q.lim);
    return { docs: out.map(function (k) { return { id: lastId(k), data: (function (d) { return function () { return handed(d); }; })(docs[k]), metadata: { hasPendingWrites: F.unsent === k } }; }), metadata: { hasPendingWrites: out.indexOf(F.unsent) >= 0, fromCache: !from && !!(F.fromCache && F.fromCache.test(q.coll)) } };
  }
  /** A record as the database hands it back. F.sortKeys: every box inside it in the order of its name, not the order it was saved in – the
   *  app must never count on that order (tests/app/rostering.js, "the roster page stays still"). Lists keep their order. */
  function handed(d) {
    var c = JSON.parse(JSON.stringify(d)); if (!F.sortKeys) return c;
    var sorted = function (x) { if (Array.isArray(x)) return x.map(sorted); if (!x || typeof x !== 'object') return x; var o = {}; Object.keys(x).sort().forEach(function (k) { o[k] = sorted(x[k]); }); return o; };
    return sorted(c);
  }
  function deliver(l) {
    // A test can hold some answers back (F.hold, a RegExp of collection or document names; F.release() sends them): a phone whose list
    // has not arrived yet
    var name = l.doc || (l.query && l.query.coll) || '';
    if (F.hold && F.hold.test(name)) { l.held = true; return; }
    if (!F.net) { l.missed = true; return; }
    try {
      if (l.doc) { if (!canRead(l.doc, docs[l.doc])) throw denied('listen ' + l.doc); l.cb(new DocSnap(l.doc)); }
      else {
        // Like Firestore, an answer lists what changed since the last one (docChanges)
        var snap = run(l.query), was = l.last || {}, now = {}, changes = [];
        snap.docs.forEach(function (d) { var j = JSON.stringify(d.data()); now[d.id] = j; if (was[d.id] !== j) changes.push({ type: was[d.id] === undefined ? 'added' : 'modified', doc: d }); });
        Object.keys(was).forEach(function (id) { if (!(id in now)) changes.push({ type: 'removed', doc: { id: id } }); });
        l.last = now; snap.docChanges = function () { return changes; };
        l.cb(snap);
      }
    } catch (e) { if (e.code === 'permission-denied' || e.code === 'failed-precondition') { l.dead = true; if (l.err) l.err(e); } else throw e; }
  }
  /** What the app is listening to now: { list (or doc), since: only what changed after a time, part: with another condition, n: how many records
   *  the question holds – what Firebase charges again (at least one) when the device wakes after a long sleep }. Allows nothing: only looks. */
  F.listening = function () {
    return listeners.filter(function (l) { return !l.off && !l.dead; }).map(function (l) {
      if (l.doc) return { doc: l.doc, n: 1 };
      var f = l.query.filters; return { list: l.query.coll, since: f.some(function (x) { return x[0] === '_at'; }), part: f.some(function (x) { return x[0] !== '_at'; }), n: run(l.query).docs.length };
    });
  };
  F.redeliver = function () { listeners.forEach(function (l) { if (!l.off && !l.dead && !l.held) deliver(l); }); };   // records a test changed by hand reach the app
  F.release = function () { F.hold = null; listeners.forEach(function (l) { if (l.held && !l.off) { l.held = false; deliver(l); } }); };
  F.net = true; F.netLog = []; F.whileOff = []; F.asked = 0;   // asked: every question listened to, counted
  var waits = [];   // saves made while the connection is off
  function listen(l) { listeners.push(l); F.asked++; if (!F.net) F.whileOff.push('listen ' + (l.doc || l.query.coll)); setTimeout(function () { if (!l.off) deliver(l); }, F.olderRules && l.doc === 'rosterConfig/main' ? 400 : 0);   // …and that refusal comes last
    return function () { l.off = true; }; }
  function apply(ops) {
    if (!F.net) { F.whileOff.push('save ' + ops[0].path); return new Promise(function (res, rej) { waits.push(function () { apply(ops).then(res, rej); }); }); }
    F.pending++;
    var who = currentUser;   // checked as whoever sent it, even if someone else is signed in by the time it arrives (two people at once)
    return new Promise(function (res, rej) {
      setTimeout(function () {
        setTimeout(function () { F.pending--; }, 0);
        var now = currentUser, refused = null;
        if (F.failWrite && ops.some(function (o) { return F.failWrite.test(o.path); })) return rej(Object.assign(new Error('failed'), { code: 'aborted' }));   // a test: a write that fails
        // …or one that is not answered until the test says (F.slowWrite, a RegExp of records; F.letWrite()): the connection went just then
        if (F.slowWrite && ops.some(function (o) { return F.slowWrite.test(o.path); })) { F.slowWrites = (F.slowWrites || []).concat(function () { apply(ops).then(res, rej); }); return; }
        currentUser = who;
        try { refused = applyNow(ops); } finally { currentUser = now; }
        if (refused) return rej(refused);
        F.writes.push(ops.map(function (o) { return (o.data ? '' : 'delete ') + o.path; }));   // each write (a batch, a transaction) as the records it touched
        if (F.afterApply) F.afterApply(ops);   // a test may change the database behind the app's back (e.g. a page that doesn't read back right)
        // a test: the write reached the database, but its answer didn't come back (F.loseAnswer(ops): true for that write)
        if (F.loseAnswer && F.loseAnswer(ops)) rej(Object.assign(new Error('The connection went'), { code: 'unavailable' })); else res();
        listeners.forEach(function (l) { if (!l.off && !l.dead) deliver(l); });
      }, 0);
    });
  }
  F.letWrite = function () { var l = F.slowWrites || []; F.slowWrites = []; F.slowWrite = null; l.forEach(function (f) { f(); }); };
  /** Checks every write against the rules, then saves them all – or none (returns the refusal). */
  function applyNow(ops) {
    var keep = function (x) { return JSON.parse(JSON.stringify(x, function (k, v) { return v && v.__serverTs ? { __serverTs: true } : v; })); };
    var missing = ops.some(function (o) { return o.pairs && docs[o.path] === undefined; });
    ops.forEach(function (o) {   // merged with (or laid on) the record as it is when it is saved, not when the batch was put together
      if (o.merge) o.data = mergeIn(JSON.parse(JSON.stringify(docs[o.path] || {})), o.merge);
      else if (o.pairs) o.data = pairsOn(JSON.parse(JSON.stringify(docs[o.path] || {})), o.pairs);
    });
    var afterDocs = JSON.parse(JSON.stringify(docs));
    ops.forEach(function (o) { if (o.data) afterDocs[o.path] = keep(o.data); else delete afterDocs[o.path]; });
    for (var i = 0; i < ops.length; i++) {
      var o = ops[i], before = docs[o.path], after = o.data ? keep(o.data) : null;
      var op = !o.data ? 'delete' : before === undefined ? 'create' : 'update';
      if (op === 'delete' && before === undefined && canWrite('delete', o.path, {}, null, afterDocs)) continue;
      if (!canWrite(op, o.path, before, after, afterDocs)) return denied(op + ' ' + o.path + deletionRequest(ops));
    }
    // An update of a record that isn't there fails, and everything written with it (as in Firestore, once the rules have said yes)
    if (missing) return Object.assign(new Error('No document to update'), { code: 'not-found' });
    ops.forEach(function (o) { if (o.data) docs[o.path] = serverTs(keep(o.data)); else delete docs[o.path]; });
    return null;
  }

  /** A transaction needs the connection: without it Firestore refuses it at once, and nothing is written. */
  function needsLine() { if (typeof navigator !== 'undefined' && navigator.onLine === false) throw Object.assign(new Error('Failed to get document because the client is offline.'), { code: 'unavailable' }); }
  /* ---------- the firebase global (compat API, only what Church & Trellis uses) ---------- */
  var fs = { doc: function (p) { return new DocRef(p); }, collection: function (c) { return new Query(c); },
    runTransaction: function (fn) {
      var ops = [], tx = {
        get: function (ref) { return ref.get(); },
        set: function (ref, data, opts) { ops.push(opts && opts.merge ? { path: ref.path, merge: data } : { path: ref.path, data: data }); },
        delete: function (ref) { ops.push({ path: ref.path, data: null }); },
        update: function (ref) {
          var before = docs[ref.path], pairs = updatePairs(Array.prototype.slice.call(arguments, 1));
          if (!before) throw denied('transaction update ' + ref.path);
          ops.push({ path: ref.path, data: pairsOn(JSON.parse(JSON.stringify(before)), pairs) });
        }
      };
      return Promise.resolve().then(function () { needsLine(); return fn(tx); }).then(function (result) { needsLine(); return apply(ops).then(function () { return result; }); });
    },
    // …which is not while a test holds a save back (F.slowWrite)
    waitForPendingWrites: function () { return new Promise(function (r) { (function look() { if ((F.slowWrites || []).length || waits.length) setTimeout(look, 20); else r(); })(); }).then(function () { return new Promise(function (r) { setTimeout(r, 20); }); }); },
    // The connection switched off by the app itself (js/store.js: a tab nobody is looking at rests). Off: nothing reaches this page and nothing leaves
    // it – no answer to a listener, a question for the database itself fails, a save waits. On again: what waited goes, every listener is answered.
    // F.net: on or off; F.netLog: each time it was switched; F.whileOff: what this page asked for while it was off.
    disableNetwork: function () { if (F.net) F.netLog.push('off'); F.net = false; return Promise.resolve(); },
    enableNetwork: function () {
      if (F.net) return Promise.resolve();
      F.net = true; F.netLog.push('on'); waits.splice(0).forEach(function (f) { f(); });
      listeners.forEach(function (l) { if (l.missed && !l.off && !l.dead) { l.missed = false; deliver(l); } });
      return Promise.resolve();
    },
    // The copy kept on the device for offline use (js/store.js): counted, so the tests can see it is made and wiped
    enablePersistence: function () { F.kept++; return Promise.resolve(); },
    terminate: function () { return Promise.resolve(); },
    clearPersistence: function () { F.wiped++; return Promise.resolve(); },
    batch: function () { var ops = []; return { set: function (ref, data, opts) { if (opts && opts.merge) ops.push({ path: ref.path, merge: data }); else ops.push({ path: ref.path, data: data }); }, delete: function (ref) { ops.push({ path: ref.path, data: null }); },
      // an update is laid on the record as it is when the batch is saved (as in Firestore), not when it was added
      update: function (ref) { ops.push({ path: ref.path, pairs: updatePairs(Array.prototype.slice.call(arguments, 1)) }); },
      commit: function () {
        return apply(ops);   // an update is laid on the record as it is when the batch is applied (applyNow)
      } }; } };
  function notifyAuth() { authCbs.forEach(function (cb) { setTimeout(function () { cb(currentUser); }, 0); }); }
  var auth = {
    get currentUser() { if (currentUser && !currentUser.getIdToken) currentUser.getIdToken = function () { return Promise.resolve(''); }; return currentUser; },
    isSignInWithEmailLink: function (link) { return /[?&]mode=signIn(&|$)/.test(link || '') && /[?&]oobCode=/.test(link || ''); },
    signInWithCredential: function (cred) { F.credentials.push(cred && cred.idToken); currentUser = F.nextUser; notifyAuth(); return Promise.resolve({ user: currentUser }); },
    onAuthStateChanged: function (cb) { authCbs.push(cb); setTimeout(function () { cb(currentUser); }, 0); return function () {}; },
    signInWithPopup: function () { currentUser = F.nextUser; notifyAuth(); return Promise.resolve({ user: currentUser }); },
    signInWithRedirect: function () { return auth.signInWithPopup(); },
    sendSignInLinkToEmail: function (email) { F.sentLinks.push(email); return Promise.resolve(); },
    signInWithEmailLink: function (email, link) { F.linkSignIns.push([email, link]); if (F.nextUser) { currentUser = F.nextUser; notifyAuth(); } return Promise.resolve(); },
    signOut: function () { currentUser = null; notifyAuth(); return Promise.resolve(); },
    // A sign-in code: a new anonymous account (F.anonFail makes it fail, e.g. 'auth/admin-restricted-operation')
    signInAnonymously: function () {
      if (F.anonFail) { var e = new Error(F.anonFail); e.code = F.anonFail; return Promise.reject(e); }
      currentUser = account('anon-' + (++F.anonCount), null); notifyAuth();
      return Promise.resolve({ user: currentUser });
    },
    // A number and PIN: the made-up address and the PIN (F.accounts: address → { uid, password })
    signInWithEmailAndPassword: function (email, password) {
      var a = F.accounts[email];
      if (!a || a.password !== password) { var e = new Error('wrong'); e.code = 'auth/invalid-credential'; return Promise.reject(e); }
      currentUser = account(a.uid, email); notifyAuth();
      return Promise.resolve({ user: currentUser });
    }
  };
  /** An account: anonymous (no email) until a PIN is linked to it (same uid); it can be deleted. */
  function account(uid, email) {
    var u = { uid: uid, isAnonymous: !email, email: email, emailVerified: false };
    u.getIdToken = function () { return Promise.resolve(''); };
    u.linkWithCredential = function (cred) {
      if (F.accounts[cred.email]) { var e = new Error('in use'); e.code = 'auth/email-already-in-use'; return Promise.reject(e); }
      F.accounts[cred.email] = { uid: u.uid, password: cred.password }; u.email = cred.email; u.isAnonymous = false;
      return Promise.resolve({ user: u });
    };
    u.delete = function () {
      Object.keys(F.accounts).forEach(function (k) { if (F.accounts[k].uid === u.uid) delete F.accounts[k]; });
      if (currentUser === u) { currentUser = null; notifyAuth(); }
      return Promise.resolve();
    };
    return u;
  }
  F.anonCount = 0; F.accounts = {};
  function GoogleAuthProvider() {} GoogleAuthProvider.prototype.setCustomParameters = function () {};
  GoogleAuthProvider.credential = function (idToken) { return { providerId: 'google.com', idToken: idToken }; };
  var firestoreFn = function () { return fs; }; firestoreFn.Timestamp = { fromMillis: function (ms) { return { seconds: ms / 1000 }; } }; firestoreFn.FieldPath = FieldPath; FieldPath.documentId = function () { return '__name__'; }; firestoreFn.FieldValue = { serverTimestamp: function () { return { __serverTs: true }; }, increment: function (n) { return { __inc: n }; }, arrayUnion: function () { return { __union: Array.prototype.slice.call(arguments) }; }, delete: function () { return { __delete: true }; } };
  var authFn = function () { return auth; }; authFn.GoogleAuthProvider = GoogleAuthProvider;
  authFn.EmailAuthProvider = { credential: function (email, password) { return { providerId: 'password', email: email, password: password }; } };
  authFn.Auth = { Persistence: { LOCAL: 'local', SESSION: 'session', NONE: 'none' } };

  /* ---------- Church & Trellis's office (js/office.js): a second, named app with its own records and its own Google sign-in ----------
   * A copy of the parts of office/firestore.rules that the app uses (churches, reports, owners, cards, cardChecks, turns, thanks), in JavaScript; the real rules
   * are tested by tests/office-rules.test.mjs. Every call is counted in F.office.calls, so a test can see a member's phone never calls it.
   * Like Google's own, a sign-in to the office is kept on the device and is still there after the page is loaded again – unless it was only
   * for this browser tab (persistence 'session').
   * F.office.nextUser: who Google's window signs in ({ email, emailVerified, provider }); F.office.down: the office can't be reached. */
  var O = F.office = { docs: {}, calls: [], denied: [], user: null, nextUser: null, down: false, popups: 0, persistence: '', made: 0 };
  var OKEEP = '__fakeOfficeUser';
  function oKeep(u) { try { sessionStorage.removeItem(OKEEP); localStorage.removeItem(OKEEP); if (u) (O.persistence === 'session' ? sessionStorage : localStorage).setItem(OKEEP, JSON.stringify(u)); } catch (e) {} }
  try { O.user = JSON.parse(sessionStorage.getItem(OKEEP) || localStorage.getItem(OKEEP) || 'null'); } catch (e) {}
  function oGoogle() { return !!(O.user && O.user.emailVerified !== false && O.user.provider === 'google.com'); }
  function oMine(id) { var c = O.docs['churches/' + id]; return oGoogle() && !!c && c.ownerEmail === O.user.email; }
  function oStamp(v) { return !!v && v.__serverTs === true; }
  function oPublicCard(c) {
    var str = function (v, max) { return typeof v === 'string' && v.length <= max; }, pt = function (v) { return typeof v === 'string' && v.length >= 1 && v.length <= 160; };
    return !!c && onlyKeys(c, ['discreet', 'title', 'place', 'region', 'where', 'points', 'needsHelp']) && typeof c.discreet === 'boolean' && typeof c.needsHelp === 'boolean'
      && str(c.title, 120) && str(c.place, 120) && typeof c.region === 'string' && c.region.length >= 1 && c.region.length <= 40
      && Array.isArray(c.points) && c.points.length >= 1 && c.points.length <= 2 && c.points.every(pt)
      && (c.where == null || (onlyKeys(c.where, ['lat', 'lng']) && typeof c.where.lat === 'number' && typeof c.where.lng === 'number'))
      && (!c.discreet || (c.title === '' && c.place === '' && c.where == null));
  }
  function oCard(d) {
    return onlyKeys(d, ['card', 'photo', 'v', 'key', 'out', 'wait', 'sentAt']) && oPublicCard(d.card) && typeof d.photo === 'string' && d.photo.length <= 60000
      && (d.photo === '' || d.photo.indexOf('data:image/') === 0) && (!d.card.discreet || d.photo === '') && /^\d{4}-\d{2}-\d{2}$/.test(d.v)
      && /^[A-Za-z0-9_-]{32}$/.test(d.key) && typeof d.out === 'boolean' && d.wait === true && oStamp(d.sentAt);
  }
  /** An answer to prayer the church shares: always the whole record, waiting to be checked (office/firestore.rules okThanks). */
  function oThanks(id, d) {
    var keys = ['pid', 'v', 'i', 'state', 'point', 'thanks', 'on', 'wait', 'sentAt'], day = '\\d{4}-\\d{2}-\\d{2}';
    return onlyKeys(d, keys) && keys.every(function (k) { return k in d; }) && new RegExp('^' + day + '$').test(d.v) && (d.i === 0 || d.i === 1) && id === d.pid + '_' + d.v + '_' + d.i
      && (d.state === 'yes' || d.state === 'part') && typeof d.point === 'string' && d.point.length >= 1 && d.point.length <= 160 && typeof d.thanks === 'string' && d.thanks.length <= 160
      && typeof d.on === 'string' && new RegExp('^' + day + '(,' + day + '){0,11}$').test(d.on) && d.wait === true && oStamp(d.sentAt);
  }
  /** A church's counts (office/firestore.rules okReport): these boxes and no others. */
  function oReport(d) {
    var n = function (k, max) { return !(k in d) || (Number.isInteger(d[k]) && d[k] >= 0 && d[k] <= max); }, one = function (k, list) { return !(k in d) || list.indexOf(d[k]) >= 0; };
    var parts = function (k) { return !(k in d) || (Array.isArray(d[k]) && d[k].length <= 60 && d[k].join(',').length <= 2000 && d[k].every(function (x) { return typeof x === 'string' && /^[a-z][a-z0-9-]{0,30}$/.test(x); })); };
    return onlyKeys(d, ['city', 'setup_status', 'plan', 'billing', 'monthly_zar', 'members_total', 'members_on_app', 'days_since_active', 'version', 'prayer_card_current', 'holiday_months', 'modules_enabled', 'modules_used_7d', 'sentAt'])
      && oStamp(d.sentAt) && 'setup_status' in d && one('setup_status', ['live', 'setting_up', 'stalled']) && 'plan' in d && one('plan', ['paying', 'payment_holiday', 'praying', 'trial', 'none'])
      && (!('city' in d) || (typeof d.city === 'string' && d.city.length >= 1 && d.city.length <= 80)) && one('billing', [null, 'monthly', 'annual'])
      && (!('monthly_zar' in d) || (typeof d.monthly_zar === 'number' && d.monthly_zar >= 0 && d.monthly_zar <= 100000)) && n('members_total', 1000000) && n('members_on_app', 1000000)
      && (d.days_since_active === null || n('days_since_active', 100000)) && (!('version' in d) || /^\d{1,3}\.\d{1,4}\.\d{1,4}$/.test(d.version)) && one('prayer_card_current', ['yes', 'no'])
      && n('holiday_months', 1200) && parts('modules_enabled') && parts('modules_used_7d');
  }
  function oCan(op, p, d, was) {
    var b = p.split('/'), c = b[0], id = b[1];
    if (c === 'owners') return op === 'get' && oGoogle() && id === O.user.email;
    if (c === 'reports') return op === 'set' && oMine(id) && O.docs['churches/' + id].verified === true && oReport(d);
    if (c === 'thanks') return op === 'set' ? oMine(d.pid) && oThanks(id, d) && !!O.docs['cards/' + d.pid] : oMine(id.split('_')[0]);   // get and delete: the church's own, there or not
    if (c === 'turns') return op === 'get';
    if (c === 'churches') {
      if (op === 'get') return oGoogle() && (!was || was.ownerEmail === O.user.email || !!O.docs['owners/' + O.user.email]);
      return op === 'set' && !was && oGoogle() && !O.docs['owners/' + O.user.email] && /^[a-z][a-z0-9-]{4,29}$/.test(id) && onlyKeys(d, ['name', 'country', 'ownerEmail', 'contactEmail', 'createdAt', 'reg'])
        && d.ownerEmail === O.user.email && oStamp(d.createdAt) && /^[A-Za-z0-9_-]{20}$/.test(d.reg) && !!d.name && !!d.country && /^[^@ ]+@[^@ ]+[.][^@ ]+$/.test(d.contactEmail);
    }
    if (c === 'cards') return op === 'get' ? oMine(id) : oMine(id) && oCard(d) && (!was || d.key === was.key);
    if (c === 'cardChecks') return op === 'get' && oMine(id);
    return false;
  }
  function oSnap(p) { var d = O.docs[p]; return { id: lastId(p), exists: d !== undefined, data: function () { return d === undefined ? undefined : JSON.parse(JSON.stringify(d)); } }; }
  function oRefuse(what) { O.denied.push(what); var e = new Error('Missing or insufficient permissions (office): ' + what); e.code = 'permission-denied'; return Promise.reject(e); }
  function oDown() { var e = new Error('The office could not be reached'); e.code = 'unavailable'; return Promise.reject(e); }
  function oSave(p, d) { var o = JSON.parse(JSON.stringify(d)); Object.keys(o).forEach(function (k) { if (o[k] && o[k].__serverTs) o[k] = new Date(Date.now() + (F.clock || 0)).toISOString(); }); O.docs[p] = o; }
  function ODoc(p) { this.path = p; this.id = lastId(p); }
  ODoc.prototype.get = function () {
    var p = this.path; O.calls.push('get ' + p);
    if (O.down || (O.failGet && O.failGet.test(p))) return oDown();
    return oCan('get', p, null, O.docs[p]) ? new Promise(function (r) { setTimeout(function () { r(oSnap(p)); }, 0); }) : oRefuse('get ' + p);
  };
  ODoc.prototype.set = function (d) {
    var p = this.path; O.calls.push('set ' + p);
    if (O.down || (O.failSet && O.failSet.test(p))) return oDown();   // F.office.failSet (and failGet): a test makes these writes (reads) fail
    if (!oCan('set', p, d, O.docs[p])) return oRefuse('set ' + p);
    oSave(p, d); return Promise.resolve();
  };
  ODoc.prototype.update = function (d) {
    var p = this.path; O.calls.push('update ' + p);
    if (O.down) return oDown();
    if (O.docs[p] === undefined) { var e = new Error('No document to update'); e.code = 'not-found'; return Promise.reject(e); }
    var after = Object.assign(JSON.parse(JSON.stringify(O.docs[p])), d);
    if (!oCan('set', p, after, O.docs[p])) return oRefuse('update ' + p);
    oSave(p, after); return Promise.resolve();
  };
  ODoc.prototype.delete = function () {
    var p = this.path; O.calls.push('delete ' + p);
    if (O.down || (O.failSet && O.failSet.test(p))) return oDown();
    if (p.indexOf('thanks/') !== 0 || !oCan('delete', p, null, O.docs[p])) return oRefuse('delete ' + p);
    delete O.docs[p]; return Promise.resolve();
  };
  var officeFs = { doc: function (p) { return new ODoc(p); } };
  function oUser() { return O.user ? { email: O.user.email, emailVerified: O.user.emailVerified !== false, providerData: [{ providerId: O.user.provider || 'google.com' }] } : null; }
  var officeAuth = {
    get currentUser() { return oUser(); },
    onAuthStateChanged: function (cb) { setTimeout(function () { cb(oUser()); }, 0); return function () {}; },
    signInWithPopup: function () { O.popups++; O.calls.push('signIn'); O.user = O.nextUser; oKeep(O.user); return Promise.resolve({ user: oUser() }); },
    signOut: function () { O.user = null; oKeep(null); return Promise.resolve(); },
    setPersistence: function (x) { O.persistence = x; return Promise.resolve(); }
  };

  window.firebase = {
    apps: [],
    // A named app (the office) has its own sign-in and records; the church's own (default) app is the rest of this file
    initializeApp: function (c, name) {
      var a = { name: name || '[DEFAULT]', options: c };
      if (name === 'office') { O.made++; a.auth = function () { return officeAuth; }; a.firestore = function () { return officeFs; }; }
      else if (name) throw new Error('This stand-in knows only the church’s app and the office');
      this.apps.push(a); return a;
    },
    app: function (name) { var n = name || '[DEFAULT]', a = this.apps.filter(function (x) { return x.name === n; })[0]; if (!a) { var e = new Error('No Firebase App ' + n); e.code = 'app/no-app'; throw e; } return a; },
    auth: authFn, firestore: firestoreFn
  };
})();
