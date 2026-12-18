/* Church & Trellis – Teams: the screens (step T4; docs/architecture/handover/teams-design.md section 5, what they may call: teams-screens-sonnet.md).
 * A team is a group of people who serve together within a department. In code it is a lineup (a groups record with kind 'lineup'); on screens
 * it is only ever a team, and a department is never called a team.
 *   Rosters → Departments and My department: the Teams strip (a card for each team, New team), the New team window, changing a team;
 *   Me → Serving: a card for each team you are in; Serve: the line for a department with teams and Ask to join a team; a person's page.
 * Only through the data layer: Store.saveLineup / removeLineup / askLineup / answerLineupAsk, RosterCore.lineup…, Hub.can('rosters.lineups', id).
 * Who may do what is never worked out here. The actions are added to the Rosters part (rosters:tm…), which Me and Serve already call. */
(function () {
  'use strict';
  var H = Hub, esc = H.esc, S = Store, R = RosterCore, T = I18n.t, TN = I18n.tn;
  var TX = function (s) { return s; };   // a text kept in a list, translated where it is shown (the language test checks it)

  var EVERY = [['weekly', TX('Weekly')], ['fortnightly', TX('Every 2 weeks')], ['monthly', TX('Monthly')], ['quarterly', TX('Quarterly')]];
  var AWAY = [['standin', TX('Find a stand-in'), TX('Someone else in the same position fills the place.')],
    ['short', TX('Serve one short'), TX('The place stays empty and the rest of the team serves.')],
    ['standdown', TX('The team stands down'), TX('The next team is asked instead.')]];
  var ORD = [TX('1st'), TX('2nd'), TX('3rd'), TX('4th'), TX('5th')];

  var dataFn = null;   // set by Rosters: what the roster engine needs for a department (the office's data, or a leader's pool)
  function data(deptId) { try { return dataFn ? dataFn(deptId) : null; } catch (e) { return null; } }

  /* ---------- small helpers ---------- */
  function dept(id) { return S.get('teams', id); }
  function pos(id) { return S.get('positions', id); }
  function user() { return H.user(); }
  function myIds() { var u = user(); return S.myIds ? S.myIds() : u ? [u.id] : []; }
  function personName(id) { var p = S.get('people', id) || S.get('pickNames', id); return p ? (H.name(p) || p.name || '') : ''; }
  function shortOf(p) { var f = String(p.preferredName || p.firstName || '').trim(), l = String(p.lastName || '').trim(); return (f + (l ? ' ' + l.charAt(0) + '.' : '')).trim(); }
  function teamsOf(deptId) {
    return S.find('groups', function (g) { return g.kind === 'lineup' && g.teamId === deptId; })
      .sort(function (a, b) { return ((a.order || 0) - (b.order || 0)) || ((a.name || '') < (b.name || '') ? -1 : 1); });
  }
  function slots() { return Serving.allSlots(S.settings()); }
  function slotChip(id) {
    var x = slots().filter(function (s) { return s.id === id; })[0];
    return '<span class="svc-chip"' + (x ? ' style="' + RosterServices.themeStyle(Serving.themeOf(x)) + '"' : '') + '>' + esc(Serving.slotLabel(id, S.settings())) + '</span>';
  }
  /** The services a department runs at (where a team of its people could serve). */
  function deptSlots(deptId) {
    var ps = S.find('positions', function (p) { return p.teamId === deptId; });
    return slots().filter(function (x) { return ps.some(function (p) { return Serving.runsAtSlot(p, x); }); });
  }
  function ord(n) { return T(ORD[n - 1]); }
  function listOf(a) { return a.length < 2 ? a.join('') : a.length === 2 ? T('{a} and {b}', { a: a[0], b: a[1] }) : T('{list} and {last}', { list: a.slice(0, -1).join(', '), last: a[a.length - 1] }); }
  /** "Every 2 weeks", or "1st and 3rd Sunday" for a team with certain Sundays. */
  function rhythm(g) {
    if (g.weeks) return T('{which} Sunday', { which: listOf(String(g.weeks).split('').map(function (n) { return ord(+n); })) });
    var f = EVERY.filter(function (x) { return x[0] === g.every; })[0] || EVERY[1];
    return T(f[1]);
  }
  function seatName(g, id) { var s = (g.seats || []).filter(function (x) { return x.id === id; })[0]; return (s && s.n) || personName(id); }
  function peopleMap(d) { var m = {}; ((d && d.people) || S.list('people')).forEach(function (p) { m[p.id] = p; }); return m; }
  function nextFor(g, d) {
    if (!d || g.rest) return '';
    var today = H.today(), svcs = (d.services || []).filter(function (s) { return s.date >= today && !R.isCancelled(s); }).sort(Serving.byWhen).slice(0, 12);
    var onIt = (d.assignments || []).filter(function (a) { return a.lineupId === g.id && a.status !== 'declined'; }).map(function (a) { return a.serviceId; });
    var hit = svcs.filter(function (s) { return onIt.indexOf(s.id) >= 0; })[0];
    if (hit) return hit.date;
    for (var i = 0; i < svcs.length; i++) {
      var due = [];
      try { due = R.lineupDue(d, g.teamId, svcs[i]); } catch (e) { due = []; }
      if (due[0] && due[0].id === g.id) return svcs[i].date;
    }
    return '';
  }
  function issuesOf(g, d) { try { return d ? R.lineupIssues(d, g, { fmt: function (x) { return H.fmt(x, true); } }) : []; } catch (e) { return []; } }
  function errText(e) { return (e && e.message) || T('Couldn’t save it. Please try again.'); }

  /* ---------- Rosters → Departments and My department: the Teams strip ---------- */
  function asksFor(deptId, lineupId) {
    return S.find('serveOffers', function (o) { return o.kind === 'team' && o.status === 'waiting' && o.teamId === deptId && (lineupId === undefined || (o.lineupId || '') === lineupId); })
      .sort(function (a, b) { return (a.createdAt || '') < (b.createdAt || '') ? -1 : 1; });
  }
  function askLine(o) {
    var who = personName(o.personId) || T('Someone');
    return o.lineupId ? T('{name} asks to join', { name: who }) : T('{name} asks to form a new team', { name: who });
  }
  function askBlock(o, may) {
    var who = (o.withIds || []).map(personName).filter(Boolean);
    return '<div class="tm-ask" data-offer="' + esc(o.id) + '"><span class="grow"><b>' + esc(askLine(o)) + '</b>' + (who.length ? '<small>' + esc(T('with {names}', { names: who.join(', ') })) + '</small>' : '') +
      (o.note ? '<small>“' + esc(o.note) + '”</small>' : '') + '</span>' +
      (may ? '<span class="btns">' + (o.lineupId ? '<button class="btn small ok" data-act="rosters:tmadd" data-id="' + esc(o.id) + '">' + T('Add to the team') + '</button>' :
        '<button class="btn small ok" data-act="rosters:tmform" data-id="' + esc(o.id) + '">' + T('Set up the team') + '</button>') +
        '<button class="btn small" data-act="rosters:tmnotnow" data-id="' + esc(o.id) + '">' + T('Not now') + '</button></span>' : '') + '</div>';
  }
  function card(g, d, may) {
    var iss = issuesOf(g, d), lead = g.leaderId ? seatName(g, g.leaderId) : '', nxt = nextFor(g, d), asks = asksFor(g.teamId, g.id);
    var inner = '<span class="tm-top"><b class="tm-name">' + esc(g.name) + '</b><span class="svc-chips">' + (g.times || []).map(slotChip).join('') + '</span></span>' +
      '<span class="tm-rhythm">' + esc(rhythm(g)) + (g.rest ? ' · <span class="tag grey">' + esc(T('Taking a break')) + '</span>' : '') + '</span>' +
      '<span class="tm-people">' + (g.seats || []).map(function (s) {
        var po = pos(s.p);
        return '<span class="tm-p"><b>' + esc(s.n || personName(s.id)) + '</b>' + (po ? '<small>' + esc(po.name) + '</small>' : '') + '</span>';
      }).join('') + '</span>' +
      (lead || nxt ? '<span class="tm-foot">' + (lead ? '<span>' + esc(T('Team leader: {name}', { name: lead })) + '</span>' : '') + (nxt ? '<span>' + esc(T('Next: {date}', { date: H.fmt(nxt, true) })) + '</span>' : '') + '</span>' : '');
    var warn = iss.length ? '<p class="tm-warn">⚠ ' + esc(iss[0].text) + (iss.length > 1 ? ' <small>' + esc(TN('and {n} more', 'and {n} more', iss.length - 1)) + '</small>' : '') + '</p>' : '';
    return '<article class="tm-card' + (g.rest ? ' rest' : '') + '" data-team="' + esc(g.id) + '">' +
      (may ? '<button type="button" class="tm-main" data-act="rosters:tmopen" data-id="' + esc(g.id) + '" aria-label="' + esc(T('Change {team}', { team: g.name })) + '">' + inner + '</button>' : '<div class="tm-main">' + inner + '</div>') +
      warn + asks.map(function (o) { return askBlock(o, may); }).join('') + '</article>';
  }
  /** The strip for one department: '' when there is nothing to show (no empty section). opts.slot: only the teams that serve at that service. */
  function strip(dp, d, opts) {
    opts = opts || {};
    var may = H.can('rosters.lineups', dp.id), all = teamsOf(dp.id), list = opts.slot ? all.filter(function (g) { return (g.times || []).indexOf(opts.slot) >= 0; }) : all;
    var asks = asksFor(dp.id, '');
    if (!all.length && !may && !asks.length) return '';
    return '<div class="tm-strip" data-dept="' + esc(dp.id) + '"><p class="team-who-h"><b>' + T('Teams') + '</b></p>' +
      (all.length ? '' : '<p class="hint">' + T('People who always serve together, such as a band.') + '</p>') +
      (list.length ? '<div class="tm-cards">' + list.map(function (g) { return card(g, d, may); }).join('') + '</div>' : '') +
      (asks.length ? '<div class="tm-cards">' + asks.map(function (o) { return '<article class="tm-card tm-newask">' + askBlock(o, may) + '</article>'; }).join('') + '</div>' : '') +
      (may ? '<button class="btn small" data-act="rosters:tmnew" data-id="' + esc(dp.id) + '">' + H.icon(H.ICON.plus, 16) + T('New team') + '</button>' : '') + '</div>';
  }

  /* ---------- the New team window (and the same window for changing a team: it saves as you go) ---------- */
  var tw = null;   // { id ('' = new), dept, name, seats [{id, p, n}], times, every, weeks, pick (the five Sundays are showing), ifAway, leaderId, rest, ask (a request it came from) }
  function holders(dp, d) {
    var m = peopleMap(d), out = {};
    ((d && d.skills) || S.list('skills')).forEach(function (k) {
      if (!m[k.personId]) return;
      (out[k.positionId] = out[k.positionId] || {})[k.personId] = k;
    });
    return { people: m, by: out };
  }
  function seatOn(id, p) { return tw.seats.some(function (s) { return s.id === id && s.p === p; }); }
  function fields() {
    var o = { name: tw.name.trim(), teamId: tw.dept, seats: tw.seats.map(function (s) { return { id: s.id, p: s.p, n: s.n }; }), times: tw.times.slice(), every: tw.every, weeks: tw.weeks,
      ifAway: tw.ifAway, leaderId: tw.leaderId, rest: tw.rest === true };
    return o;
  }
  function loadWindow(g) {
    tw = { id: g.id, dept: g.teamId, name: g.name || '', seats: (g.seats || []).map(function (s) { return { id: s.id, p: s.p, n: s.n }; }), times: (g.times || []).slice(), every: g.every || 'fortnightly',
      weeks: g.weeks || '', pick: !!g.weeks, ifAway: g.ifAway || 'standin', leaderId: g.leaderId || '', rest: g.rest === true, ask: '' };
  }
  function suggestName(deptId) {
    var dp = dept(deptId) || {}, used = teamsOf(deptId).map(function (g) { return g.name; });
    for (var i = 0; i < 26; i++) { var n = T('{department} team {letter}', { department: dp.name || '', letter: String.fromCharCode(65 + i) }); if (used.indexOf(n) < 0) return n; }
    return T('{department} team', { department: dp.name || '' });
  }
  function newWindow(deptId, ask) {
    var dp = dept(deptId); if (!dp || !H.can('rosters.lineups', deptId)) return;
    var ss = deptSlots(deptId), d = data(deptId), h = holders(dp, d), seats = [];
    if (ask) {   // a request for a new team: the people tapped are already in their positions
      var inDept = function (id) {
        var ks = ((d && d.skills) || S.list('skills')).filter(function (k) { return k.personId === id && (pos(k.positionId) || {}).teamId === deptId; });
        return ks[0] ? ks[0].positionId : '';
      };
      [{ id: ask.personId, p: ask.positionId }].concat((ask.withIds || []).map(function (id) { return { id: id, p: inDept(id) }; })).forEach(function (x) {
        if (x.id && x.p && !seats.some(function (s) { return s.id === x.id && s.p === x.p; }) && h.people[x.id]) seats.push({ id: x.id, p: x.p, n: shortOf(h.people[x.id]) });
      });
    }
    tw = { id: '', dept: deptId, name: suggestName(deptId), seats: seats, times: ss.length === 1 ? [ss[0].id] : [], every: 'fortnightly', weeks: '', pick: false, ifAway: 'standin', leaderId: '', rest: false, ask: ask ? ask.id : '' };
    win();
  }
  function chip(on, act, attrs, label, sub) {
    return '<button type="button" class="pchip' + (on ? ' on' : '') + '" aria-pressed="' + on + '" data-act="rosters:' + act + '"' + attrs + '>' + label + (sub ? '<small class="tm-sub">' + esc(sub) + '</small>' : '') + '</button>';
  }
  function win() {
    if (!tw) return;
    var dp = dept(tw.dept) || {}, d = data(tw.dept), h = holders(dp, d), isNew = !tw.id, ss = deptSlots(tw.dept);
    var ps = S.find('positions', function (p) { return p.teamId === tw.dept; });
    var rows = ps.map(function (p) {
      var ids = Object.keys(h.by[p.id] || {}).sort(function (a, b) { var x = shortOf(h.people[a]), y = shortOf(h.people[b]); return x < y ? -1 : x > y ? 1 : 0; });
      return '<div class="tm-pos"><p class="tm-posn"><b>' + esc(p.name) + '</b></p>' + (ids.length ? '<div class="pchips">' + ids.map(function (id) {
        var k = h.by[p.id][id], note = k.frequency === 'break' ? T('Taking a break') : k.frequency === 'emergency' ? T('Emergency only') : k.trainee ? T('learning') : '';
        return chip(seatOn(id, p.id), 'tmseat', ' data-id="' + esc(id) + '" data-p="' + esc(p.id) + '"', esc(shortOf(h.people[id])), note);
      }).join('') + '</div>' : '<p class="hint">' + T('No one yet.') + '</p>') + '</div>';
    }).join('');
    var chosen = tw.seats.map(function (s) { return s.id; }).filter(function (x, i, a) { return a.indexOf(x) === i; });
    var ready = !!tw.name.trim() && tw.seats.length > 0 && tw.times.length > 0 && !(tw.pick && !tw.weeks);
    var every = EVERY.map(function (x) { return chip(!tw.pick && tw.every === x[0], 'tmevery', ' data-v="' + x[0] + '"', esc(T(x[1]))); }).join('') +
      chip(tw.pick, 'tmevery', ' data-v="certain"', esc(T('Certain Sundays')));
    var body = '<label class="field req">' + T('Name') + '<input id="tm-name" maxlength="60" value="' + esc(tw.name) + '"></label>' +
      '<p class="tm-q"><b>' + T('Who is in it?') + '</b></p>' + (rows || '<p class="hint">' + T('This department has no positions yet.') + '</p>') +
      '<p class="tm-q"><b>' + T('Which services?') + '</b></p><div class="pchips">' + ss.map(function (x) {
        return '<button type="button" class="pchip svc' + (tw.times.indexOf(x.id) >= 0 ? ' on' : '') + '" style="' + RosterServices.themeStyle(Serving.themeOf(x)) + '" aria-pressed="' + (tw.times.indexOf(x.id) >= 0) + '" data-act="rosters:tmtime" data-v="' + esc(x.id) + '">' + esc(Serving.slotLabel(x.id, S.settings())) + '</button>';
      }).join('') + '</div>' +
      '<p class="tm-q"><b>' + T('How often?') + '</b></p><div class="pchips">' + every + '</div>' +
      (tw.pick ? '<p class="hint" style="margin-bottom:0">' + T('Tap the Sundays the team serves.') + '</p><div class="pchips">' + [1, 2, 3, 4, 5].map(function (n) {
        return chip(tw.weeks.indexOf(String(n)) >= 0, 'tmweek', ' data-v="' + n + '"', esc(ord(n)));
      }).join('') + '</div>' : '') +
      '<p class="tm-q"><b>' + T('If someone is away') + '</b></p><div class="tm-opts">' + AWAY.map(function (x) {
        return '<button type="button" class="tm-opt' + (tw.ifAway === x[0] ? ' on' : '') + '" aria-pressed="' + (tw.ifAway === x[0]) + '" data-act="rosters:tmaway" data-v="' + x[0] + '"><b>' + esc(T(x[1])) + '</b><small>' + esc(T(x[2])) + '</small></button>';
      }).join('') + '</div>' +
      '<p class="tm-q"><b>' + T('Team leader') + '</b></p><div class="pchips">' + chosen.map(function (id) {
        return chip(tw.leaderId === id, 'tmlead', ' data-id="' + esc(id) + '"', esc((tw.seats.filter(function (s) { return s.id === id; })[0] || {}).n || personName(id)));
      }).join('') + chip(!tw.leaderId, 'tmlead', ' data-id=""', esc(T('Nobody'))) + '</div>';
    var shown = d ? tmIssues(d) : [];
    if (shown.length) body += '<p class="tm-warn">⚠ ' + esc(shown[0].text) + '</p>';
    var title = isNew ? T('New team') : tw.name || T('Change team');
    var menu = isNew ? '' : '<div class="tm-menu">' + H.menu(T('More'), ['<button data-act="rosters:tmrest">' + (tw.rest ? T('Serve again') : T('Take a break')) + '</button>',
      '<button class="menu-danger" data-act="rosters:tmdel" data-id="' + esc(tw.id) + '">' + T('Delete team') + '</button>'], 'keep') + '</div>';
    if (isNew) body += '<p class="hint tm-after">' + esc(ready ? T('{team} will be offered first when the roster is filled. Nobody is told until a roster is published.', { team: tw.name.trim() }) : T('Choose at least one person and one service.')) + '</p>';
    var foot = isNew ? '<div class="dlg-foot"><button class="btn" data-act="rosters:tmcancel">' + T('Cancel') + '</button><button class="btn primary" data-act="rosters:tmcreate"' + (ready ? '' : ' disabled') + '>' + T('Create team') + '</button></div>'
      : '<div class="dlg-foot"><button class="btn primary" data-act="rosters:tmdone">' + T('Done') + '</button></div>';
    H.modal(H.dialogHead(title, dp.name) + '<div class="dlg-body tm-win">' + menu + body + '</div>' + foot, title);
  }
  /** The amber lines for the team in the window, from what the data says as it is saved (not for a team not saved yet). */
  function tmIssues(d) {
    if (!tw || !tw.id) return [];
    var g = S.get('groups', tw.id); return g ? issuesOf(g, d) : [];
  }
  /** Save as you go: send the whole team as the window holds it; the later save wins. A failed save puts the window back as it was stored. */
  function persist() {
    if (!tw || !tw.id || (tw.pick && !tw.weeks)) return;
    var g = S.get('groups', tw.id); if (!g) return;
    S.saveLineup(Object.assign({}, g, fields())).then(function () { H.render(); win(); }, function (e) {
      H.toast(errText(e)); var now = S.get('groups', tw && tw.id); if (now) { loadWindow(now); win(); }
    });
  }
  function touched() { if (tw && tw.id) { win(); persist(); } else win(); }
  document.addEventListener('change', function (ev) {
    var el = ev.target; if (!tw || !el || el.id !== 'tm-name') return;
    var v = String(el.value || '').trim();
    if (!v) { el.value = tw.name; return; }
    tw.name = v.slice(0, 60); touched();
  });

  /* ---------- the message the person gets when their request is answered (the answer-to-an-offer message that exists today) ---------- */
  function tellAsker(o, title, body) {
    if (!H.isOn('messages') || !o || typeof Msg === 'undefined') return;
    var m = Msg.rosterNote('offer', [o.personId], [o.id], user(), title, body);
    if (!m.error) S.put('messages', m, 'Answered a request to join a team in Messages');
  }
  function roleOf(o) { var po = pos(o.positionId), dp = po && dept(po.teamId); return po ? po.name + ' · ' + ((dp && dp.name) || '') : ''; }

  /* ---------- Me → Serving: a card for each team I am in ---------- */
  function mine() { var ids = myIds(); return S.find('groups', function (g) { return g.kind === 'lineup' && (g.memberIds || []).some(function (m) { return ids.indexOf(m) >= 0; }); }); }
  /** "with Band A" for a scheduled position that is part of a team's turn ('' otherwise). */
  function withTeam(a) {
    if (!a || !a.lineupId) return '';
    var po = pos(a.positionId), dp = po && dept(po.teamId), name = dp && (dp.lineupNames || {})[a.lineupId];
    return name ? T('with {team}', { team: name }) : '';
  }
  function withLine(a) { var w = withTeam(a); return w ? '<small class="with-team">' + esc(w) + '</small>' : ''; }
  function askersOf(g) {   // requests that name me as this team's leader: I read them, I don't answer them
    var ids = myIds(); return g.leaderId && ids.indexOf(g.leaderId) >= 0 ? S.find('serveOffers', function (o) { return o.kind === 'team' && o.status === 'waiting' && o.lineupId === g.id; }) : [];
  }
  function whoToAsk(g) {
    var dp = dept(g.teamId) || {}, lead = g.leaderId && myIds().indexOf(g.leaderId) < 0 ? seatName(g, g.leaderId) : '';
    return lead ? T('To change your team, ask {name} or the church office.', { name: lead }) : T('To change your team, ask the church office.');
  }
  function meCards() {
    var ids = myIds(), list = mine(), waiting = S.find('serveOffers', function (o) { return o.kind === 'team' && o.status === 'waiting' && ids.indexOf(o.personId) >= 0; });
    if (!list.length && !waiting.length) return '';
    var today = H.today(), own = S.find('assignments', function (a) { return a.lineupId && ids.indexOf(a.personId) >= 0 && a.status !== 'declined'; });
    var html = list.map(function (g) {
      var dp = dept(g.teamId) || {}, me = (g.seats || []).filter(function (s) { return ids.indexOf(s.id) >= 0; }), others = (g.seats || []).filter(function (s) { return ids.indexOf(s.id) < 0; });
      var names = listOf(others.map(function (s) { var po = pos(s.p); return (s.n || personName(s.id)) + (po ? ' (' + po.name + ')' : ''); }));
      var lead = g.leaderId && ids.indexOf(g.leaderId) < 0 ? seatName(g, g.leaderId) : '';
      var nxt = own.filter(function (a) { var s = S.get('services', a.serviceId); return a.lineupId === g.id && s && s.date >= today; }).map(function (a) { return S.get('services', a.serviceId).date; }).sort()[0];
      var asks = askersOf(g);
      return '<section class="panel tm-me" data-team="' + esc(g.id) + '"><h3>' + esc(g.name) + ' <span class="muted small">· ' + esc(dp.name || '') + '</span>' + (g.rest ? ' <span class="tag grey">' + esc(T('Taking a break')) + '</span>' : '') + '</h3>' +
        (names ? '<p class="tm-with">' + esc(T('You serve with {names}.', { names: names })) + '</p>' : '') +
        '<p class="tm-mine">' + esc(T('Your position: {position}', { position: me.map(function (s) { return (pos(s.p) || {}).name || ''; }).filter(Boolean).join(', ') })) + ' <span class="svc-chips">' + (g.times || []).map(slotChip).join('') + '</span><span class="svc-note">' + esc(rhythm(g)) + '</span></p>' +
        (g.leaderId ? '<p class="tm-line">' + esc(ids.indexOf(g.leaderId) >= 0 ? T('You are the team leader.') : T('Team leader: {name}', { name: lead })) + '</p>' : '') +
        (nxt ? '<p class="tm-line">' + esc(T('Next: {date}', { date: H.fmt(nxt, true) })) + '</p>' : '') +
        asks.map(function (o) { return askBlock(o, false); }).join('') +
        (asks.length ? '<p class="hint">' + esc(T('Talk to the department’s leader or the church office: they answer.')) + '</p>' : '') +
        '<p class="hint" style="margin-bottom:0">' + esc(whoToAsk(g)) + '</p></section>';
    }).join('');
    html += waiting.map(function (o) {
      var dp = dept(o.teamId) || {}, nm = (dp.lineupNames || {})[o.lineupId];
      return '<div class="item tm-waiting"><span class="grow"><b>' + esc(nm ? T('You asked to join {team}.', { team: nm }) : T('You asked to form a new team in {department}.', { department: dp.name || '' })) + '</b>' +
        '<small><span class="tag warn">' + T('Waiting for an answer') + '</span></small></span><button class="btn small" data-act="me:withdraw" data-id="' + esc(o.id) + '">' + T('Take back') + '</button></div>';
    }).join('');
    return '<section class="block tm-mecards"><h2>' + T('My teams') + '</h2>' + html + '</section>';
  }

  /* ---------- Serve: the line for a department with teams, and Ask to join a team ---------- */
  function mayAsk(deptId) {
    var u = user(); if (!u || !H.can('serve.view')) return false;
    return S.find('skills', function (k) { return k.personId === u.id && (pos(k.positionId) || {}).teamId === deptId; }).length > 0;
  }
  function serveLine(dp) {
    var names = dp && dp.lineupNames ? Object.keys(dp.lineupNames).map(function (k) { return dp.lineupNames[k]; }).filter(Boolean) : [];
    if (!names.length) return '';
    return '<p class="serve-teams">' + esc(T('Some people here serve in teams ({teams}).', { teams: names.join(', ') })) +
      (mayAsk(dp.id) ? ' <button class="btn small" data-act="rosters:tmask" data-id="' + esc(dp.id) + '">' + T('Ask to join a team') + '</button>' : '') + '</p>';
  }
  var aw = null;   // { dept, positionId, team ('' = a new team), withIds, note }
  function askWindow() {
    if (!aw) return;
    var dp = dept(aw.dept) || {}, names = dp.lineupNames || {}, ids = Object.keys(names), u = user(), td = H.today();
    var ps = S.find('skills', function (k) { return k.personId === u.id && (pos(k.positionId) || {}).teamId === aw.dept; }).map(function (k) { return k.positionId; }).filter(function (x, i, a) { return a.indexOf(x) === i; });
    var crew = S.settings().crewView !== false, people = [];
    if (aw.team === '' && crew) {
      var seen = {};
      S.find('assignments', function (a) { var po = pos(a.positionId); return po && po.teamId === aw.dept && a.personId !== u.id && a.status !== 'declined' && !R.isDraft(a); }).forEach(function (a) {
        if (!seen[a.personId] && personName(a.personId)) { seen[a.personId] = 1; people.push(a.personId); }
      });
      people.sort(function (a, b) { var x = personName(a), y = personName(b); return x < y ? -1 : x > y ? 1 : 0; });
    }
    var leads = (dp.leaderIds || []).map(personName).filter(Boolean), teamLead = aw.team ? personName((dp.lineupLeads || {})[aw.team]) : '';
    var who = (teamLead ? [teamLead] : []).concat(leads).filter(function (x, i, a) { return a.indexOf(x) === i; });
    var noteBox = '<label class="field">' + T('Your note') + '<textarea id="ta-note" rows="2" maxlength="300">' + esc(aw.note || '') + '</textarea></label>';
    H.modal(H.dialogHead(T('Ask to join a team'), dp.name) + '<div class="dlg-body">' +
      (ps.length > 1 ? '<p class="tm-q"><b>' + T('Which position?') + '</b></p><div class="pchips">' + ps.map(function (p) { return chip(aw.positionId === p, 'taskpos', ' data-v="' + esc(p) + '"', esc((pos(p) || {}).name || '')); }).join('') + '</div>' : '') +
      '<p class="tm-q"><b>' + T('Which team?') + '</b></p><div class="pchips">' + ids.map(function (id) { return chip(aw.team === id, 'taskteam', ' data-v="' + esc(id) + '"', esc(names[id])); }).join('') +
      chip(aw.team === '', 'taskteam', ' data-v=""', esc(T('A new team'))) + '</div>' +
      (aw.team === '' && people.length ? '<p class="tm-q"><b>' + T('Who would you like to serve with?') + '</b></p><div class="pchips">' + people.map(function (id) {
        return chip(aw.withIds.indexOf(id) >= 0, 'taskwith', ' data-id="' + esc(id) + '"', esc(personName(id)));
      }).join('') + '</div>' + (aw.withIds.length >= 11 ? '<p class="hint">' + T('That is as many as a team can hold.') + '</p>' : '') : '') +
      (aw.team === '' && !people.length ? noteBox : '<details class="tm-note"' + (aw.note ? ' open' : '') + '><summary>' + T('Add a note') + '</summary>' + noteBox + '</details>') +
      '<p class="hint">' + esc(who.length ? T('{who} and the church office will see this. Nothing changes until one of them answers.', { who: listOf(who) }) : T('The church office will see this. Nothing changes until it answers.')) + '</p></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn primary" data-act="rosters:tmasksend">' + T('Ask') + '</button></div>', T('Ask to join a team'));
  }

  /* ---------- a person's page: the teams they are in, where serving groups are listed ---------- */
  function personTeams(p) {
    var list = S.find('groups', function (g) { return g.kind === 'lineup' && (g.memberIds || []).indexOf(p.id) >= 0; });
    return list.map(function (g) {
      var dp = dept(g.teamId) || {}, mine = (g.seats || []).filter(function (s) { return s.id === p.id; }).map(function (s) { return (pos(s.p) || {}).name || ''; }).filter(Boolean);
      return '<p class="hint">' + H.icon(H.ICON.link, 14) + ' ' + esc(T('In {team} ({department}), as {position}', { team: g.name, department: dp.name || '', position: mine.join(', ') })) + (g.rest ? ' · ' + esc(T('Taking a break')) : '') + '</p>';
    }).join('');
  }

  /* ---------- the actions (added to the Rosters part) ---------- */
  var actions = {
    tmnew: function (el) { newWindow(el.dataset.id); },
    tmopen: function (el) {
      var g = S.get('groups', el.dataset.id); if (!g || g.kind !== 'lineup' || !H.can('rosters.lineups', g.teamId)) return;
      loadWindow(g); win();
    },
    tmseat: function (el) {
      if (!tw) return; var id = el.dataset.id, p = el.dataset.p, on = seatOn(id, p);
      if (on && tw.id && tw.seats.length <= 1) return H.toast(T('A team needs at least one person.'));
      if (on) { tw.seats = tw.seats.filter(function (s) { return !(s.id === id && s.p === p); }); if (tw.leaderId === id && !tw.seats.some(function (s) { return s.id === id; })) tw.leaderId = ''; }
      else { var pe = holders(dept(tw.dept), data(tw.dept)).people[id]; tw.seats.push({ id: id, p: p, n: pe ? shortOf(pe) : personName(id) }); }
      touched();
    },
    tmtime: function (el) {
      if (!tw) return; var v = el.dataset.v, i = tw.times.indexOf(v);
      if (i >= 0 && tw.id && tw.times.length <= 1) return H.toast(T('A team needs at least one service.'));
      if (i >= 0) tw.times.splice(i, 1); else tw.times.push(v);
      touched();
    },
    tmevery: function (el) {
      if (!tw) return; var v = el.dataset.v;
      if (v === 'certain') { tw.pick = true; if (tw.id && !tw.weeks) { win(); return; } }
      else { tw.pick = false; tw.every = v; tw.weeks = ''; }
      touched();
    },
    tmweek: function (el) {
      if (!tw) return; var n = el.dataset.v, w = tw.weeks.split('').filter(Boolean);
      var i = w.indexOf(n); if (i >= 0) w.splice(i, 1); else w.push(n);
      tw.weeks = w.sort().join('');
      if (!tw.weeks && tw.id) { win(); return; }   // nothing chosen yet: nothing to save until a Sunday is tapped
      touched();
    },
    tmaway: function (el) { if (!tw) return; tw.ifAway = el.dataset.v; touched(); },
    tmlead: function (el) { if (!tw) return; tw.leaderId = el.dataset.id || ''; touched(); },
    tmrest: function () {
      if (!tw || !tw.id) return; tw.rest = !tw.rest; win(); persist();
      H.toast(tw.rest ? T('{team} is taking a break', { team: tw.name }) : T('{team} will serve again', { team: tw.name }));
    },
    tmcancel: function () { tw = null; H.closeModal(); },
    tmdone: function () { tw = null; H.closeModal(); H.render(); },
    tmcreate: function () {
      if (!tw || tw.id) return;
      var o = fields(); if (!o.name || !o.seats.length || !o.times.length) return;
      o.order = teamsOf(tw.dept).reduce(function (m, g) { return Math.max(m, (g.order || 0) + 1); }, 1);
      var ask = tw.ask ? S.get('serveOffers', tw.ask) : null;
      S.saveLineup(o).then(function (g) {
        if (ask) { tellAsker(ask, T('About your offer to serve'), T('Good news about {role}: you are now in {team}.', { role: roleOf(ask), team: g.name })); S.remove('serveOffers', ask.id, 'Set up a team from a request to form one'); }
        tw = null; H.closeModal(); H.render(); H.toast(T('{team} is set up', { team: g.name }));
      }, function (e) { H.toast(errText(e)); });
    },
    tmdel: function (el) {
      var g = S.get('groups', el.dataset.id); if (!g) return;
      var n = asksFor(g.teamId, g.id).length;
      H.modal(H.dialogHead(T('Delete {team}?', { team: g.name }), (dept(g.teamId) || {}).name) + '<div class="dlg-body"><p>' + T('The team is removed. Scheduled positions already on the roster stay.') + '</p>' +
        (n ? '<p>' + esc(TN('{n} request to join it is removed too.', '{n} requests to join it are removed too.', n)) + '</p>' : '') + '</div>' +
        '<div class="dlg-foot"><button class="btn" data-act="rosters:tmback" data-id="' + esc(g.id) + '">' + T('Cancel') + '</button><button class="btn primary danger" data-act="rosters:tmdelgo" data-id="' + esc(g.id) + '">' + T('Delete team') + '</button></div>', T('Delete team'));
    },
    tmback: function (el) { var g = S.get('groups', el.dataset.id); if (g) { loadWindow(g); win(); } else H.closeModal(); },
    tmdelgo: function (el) {
      var g = S.get('groups', el.dataset.id); if (!g) return H.closeModal();
      S.removeLineup(g.id).then(function () { tw = null; H.closeModal(); H.render(); H.toast(T('{team} is deleted', { team: g.name })); }, function (e) { H.toast(errText(e)); });
    },
    tmadd: function (el) {
      var o = S.get('serveOffers', el.dataset.id); if (!o) return;
      var dp = dept(o.teamId) || {}, nm = (dp.lineupNames || {})[o.lineupId] || '';
      // the message is written first: the rules read the request while it still exists (adding removes it in the same write)
      tellAsker(o, T('About your offer to serve'), T('Good news about {role}: you are now in {team}.', { role: roleOf(o), team: nm }));
      S.answerLineupAsk(o.id, 'add').then(function () {
        H.render(); H.toast(T('{name} is in {team}', { name: personName(o.personId) || T('Someone'), team: nm }));
      }, function (e) { H.toast(errText(e)); });
    },
    tmnotnow: function (el) {
      var o = S.get('serveOffers', el.dataset.id); if (!o) return;
      H.modal(H.dialogHead(T('Not now'), personName(o.personId)) + '<div class="dlg-body"><label class="field">' + T('A short reply for them (they will see it)') + '<textarea id="tm-reply" rows="2" maxlength="200"></textarea></label></div>' +
        '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn primary" data-act="rosters:tmnotnowsend" data-id="' + esc(o.id) + '">' + T('Send') + '</button></div>', T('Not now'));
    },
    tmnotnowsend: function (el) {
      var o = S.get('serveOffers', el.dataset.id); if (!o) return H.closeModal();
      var reply = ((document.getElementById('tm-reply') || {}).value || '').trim().slice(0, 200);
      S.answerLineupAsk(o.id, 'notnow', reply).then(function () {
        tellAsker(o, T('About your offer to serve'), T('Thank you for what you asked about {role}. The answer is: not now.', { role: roleOf(o) }) + (reply ? '\n\n' + reply : ''));
        H.closeModal(); H.render(); H.toast(T('Reply sent'));
      }, function (e) { H.toast(errText(e)); });
    },
    tmform: function (el) { var o = S.get('serveOffers', el.dataset.id); if (o) newWindow(o.teamId, o); },
    tmask: function (el) {
      var u = user(), dp = dept(el.dataset.id); if (!u || !dp || !mayAsk(dp.id)) return;
      var ps = S.find('skills', function (k) { return k.personId === u.id && (pos(k.positionId) || {}).teamId === dp.id; }).map(function (k) { return k.positionId; });
      var ids = Object.keys(dp.lineupNames || {});
      var me = myIds(), free = ids.filter(function (id) { var g = S.get('groups', id); return !g || !(g.memberIds || []).some(function (m) { return me.indexOf(m) >= 0; }); });   // a team I am not in comes first
      aw = { dept: dp.id, positionId: ps[0], team: free.length ? free[0] : '', withIds: [], note: '' }; askWindow();
    },
    taskpos: function (el) { if (aw) { aw.note = (document.getElementById('ta-note') || {}).value || aw.note; aw.positionId = el.dataset.v; askWindow(); } },
    taskteam: function (el) { if (aw) { aw.note = (document.getElementById('ta-note') || {}).value || aw.note; aw.team = el.dataset.v; aw.withIds = []; askWindow(); } },
    taskwith: function (el) {
      if (!aw) return; aw.note = (document.getElementById('ta-note') || {}).value || aw.note;
      var id = el.dataset.id, i = aw.withIds.indexOf(id);
      if (i >= 0) aw.withIds.splice(i, 1); else if (aw.withIds.length < 11) aw.withIds.push(id);
      askWindow();
    },
    tmasksend: function () {
      if (!aw) return H.closeModal();
      var note = ((document.getElementById('ta-note') || {}).value || aw.note || '').trim(), dp = dept(aw.dept) || {}, to = aw.team;
      S.askLineup(aw.positionId, aw.team, note, aw.team ? [] : aw.withIds).then(function () {
        aw = null; H.closeModal(); H.render();
        var lead = to ? personName((dp.lineupLeads || {})[to]) : '';
        H.toast(lead ? T('Sent to {name}', { name: lead }) : T('Sent – the church office will be in touch'));
      }, function (e) { H.toast(errText(e)); });
    }
  };

  /** The note in Messages "{name} asks to join {team}" (worked out by js/notes.js): the words, and the way to the team's card. */
  function askNote(m) {
    var o = S.get('serveOffers', m.aboutId), href = '';
    if (o) href = H.can('rosters.manage') || H.can('*') ? '#/rosters/teams' : H.can('rosters.lead', o.teamId) ? '#/rosters/team/' + encodeURIComponent(o.teamId) : '#/me/serve';
    return '<p class="msg-body">' + esc(m.body || '') + '</p>' + (href ? '<p style="margin:8px 0 0"><a class="btn small" href="' + href + '">' + T('Open the team’s card') + '</a></p>' : '');
  }

  window.TeamsUI = {
    askNote: askNote, actions: actions, strip: strip, meCards: meCards, withTeam: withTeam, withLine: withLine, serveLine: serveLine, personTeams: personTeams, rhythm: rhythm,
    setData: function (fn) { dataFn = fn; }, mine: mine
  };
})();
