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
  function issuesOf(g, d) { try { return d ? R.lineupIssues(d, g, { today: H.today(), fmt: function (x) { return H.fmt(x, true); } }) : []; } catch (e) { return []; } }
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
      (lead || nxt ? '<span class="tm-foot">' + (lead ? '<span>' + esc(T('Band leader: {name}', { name: lead })) + '</span>' : '') + (nxt ? '<span>' + esc(T('Next: {date}', { date: H.fmt(nxt, true) })) + '</span>' : '') + '</span>' : '');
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
    if (!all.length && !asks.length) return '';   // no team yet: only the quiet link at the department's foot (groupLink)
    return '<div class="tm-strip" data-dept="' + esc(dp.id) + '"><p class="team-who-h"><b>' + T('Teams') + '</b></p>' +
      (list.length ? '<div class="tm-cards">' + list.map(function (g) { return card(g, d, may); }).join('') + '</div>' : '') +
      (asks.length ? '<div class="tm-cards">' + asks.map(function (o) { return '<article class="tm-card tm-newask">' + askBlock(o, may) + '</article>'; }).join('') + '</div>' : '') +
      (may ? '<button class="btn small" data-act="rosters:tmnew" data-id="' + esc(dp.id) + '">' + H.icon(H.ICON.plus, 16) + T('New team') + '</button>' : '') + '</div>';
  }

  /** "Group volunteers into a team", at the foot of a department with no team – only once it has people in positions, for whoever may set one up. */
  function groupLink(dp, d) {
    if (!H.can('rosters.lineups', dp.id) || teamsOf(dp.id).length || asksFor(dp.id, '').length) return '';
    var h = holders(dp, d), any = S.find('positions', function (p) { return p.teamId === dp.id; }).some(function (p) { return Object.keys(h.by[p.id] || {}).length; });
    return any ? '<p class="tm-group-link"><button type="button" class="btn quiet small" data-act="rosters:tmnew" data-id="' + esc(dp.id) + '">' + T('Group volunteers into a team') + '</button></p>' : '';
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
        var k = h.by[p.id][id], backup = tw.times.length ? tw.times.every(function (t) { return R.freqAt(k, t, H.today()) === 'emergency'; }) : k.frequency === 'emergency';
        var note = R.onBreak(k, p, H.today()) ? T('Taking a break') : backup ? T('Emergency only') : k.trainee ? T('learning') : '';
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
      '<details class="tm-more"' + (tw.more ? ' open' : '') + '><summary>' + T('More options') + '</summary>' +
      '<p class="tm-q"><b>' + T('If someone is away') + '</b></p><div class="tm-opts">' + AWAY.map(function (x) {
        return '<button type="button" class="tm-opt' + (tw.ifAway === x[0] ? ' on' : '') + '" aria-pressed="' + (tw.ifAway === x[0]) + '" data-act="rosters:tmaway" data-v="' + x[0] + '"><b>' + esc(T(x[1])) + '</b><small>' + esc(T(x[2])) + '</small></button>';
      }).join('') + '</div>' +
      '<p class="tm-q"><b>' + T('Band leader') + '</b></p><div class="pchips">' + chosen.map(function (id) {
        return chip(tw.leaderId === id, 'tmlead', ' data-id="' + esc(id) + '"', esc((tw.seats.filter(function (s) { return s.id === id; })[0] || {}).n || personName(id)));
      }).join('') + chip(!tw.leaderId, 'tmlead', ' data-id=""', esc(T('Nobody'))) + '</div>' + '<p class="hint">' + esc(T('A band leader has no extra rights. Department leaders make the roster.')) + '</p></details>';
    var shown = d ? tmIssues(d) : [];
    if (shown.length) body += '<p class="tm-warn">⚠ ' + esc(shown[0].text) + '</p>';
    var title = isNew ? T('New team') : tw.name || T('Change team');
    var menu = isNew ? '' : '<div class="tm-menu">' + H.menu(T('More'), ['<button data-act="rosters:tmrest">' + (tw.rest ? T('Serve again') : T('Take a break')) + '</button>',
      '<button class="menu-danger" data-act="rosters:tmdel" data-id="' + esc(tw.id) + '">' + T('Delete team') + '</button>'], 'keep') + '</div>';
    if (isNew) body += '<p class="hint tm-after">' + esc(ready ? T('{team} will be offered first when the roster is filled. Nobody is told until a roster is published.', { team: tw.name.trim() }) : T('Choose at least one person and one service.')) + '</p>';
    var foot = isNew ? '<div class="dlg-foot"><button class="btn" data-act="rosters:tmcancel">' + T('Cancel') + '</button><button class="btn main" data-act="rosters:tmcreate"' + (ready ? '' : ' disabled') + '>' + T('Create team') + '</button></div>'
      : '<div class="dlg-foot"><button class="btn main" data-act="rosters:tmdone">' + T('Done') + '</button></div>';
    H.modal(H.dialogHead(title, dp.name) + '<div class="dlg-body tm-win">' + menu + body + '</div>' + foot, title);
  }
  if (typeof document !== 'undefined') document.addEventListener('toggle', function (ev) {   // More options stays open when the window redraws
    var d = ev.target; if (tw && d && d.matches && d.matches('#modal details.tm-more')) tw.more = d.open;
  }, true);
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
        (g.leaderId ? '<p class="tm-line">' + esc(ids.indexOf(g.leaderId) >= 0 ? T('You are the band leader.') : T('Band leader: {name}', { name: lead })) + '</p>' : '') +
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
      (aw.team === '' && crew && aw.missing ? '<p class="note info" id="ta-missing">' + T('This month isn’t on your phone. Connect to the internet and try again.') + '</p>' : '') +
      (aw.team === '' && people.length ? '<p class="tm-q"><b>' + T('Who would you like to serve with?') + '</b></p><div class="pchips">' + people.map(function (id) {
        return chip(aw.withIds.indexOf(id) >= 0, 'taskwith', ' data-id="' + esc(id) + '"', esc(personName(id)));
      }).join('') + '</div>' + (aw.withIds.length >= 11 ? '<p class="hint">' + T('That is as many as a team can hold.') + '</p>' : '') : '') +
      (aw.team === '' && !people.length ? noteBox : '<details class="tm-note"' + (aw.note ? ' open' : '') + '><summary>' + T('Add a note') + '</summary>' + noteBox + '</details>') +
      '<p class="hint">' + esc(who.length ? T('{who} and the church office will see this. Nothing changes until one of them answers.', { who: listOf(who) }) : T('The church office will see this. Nothing changes until it answers.')) + '</p></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="rosters:tmasksend">' + T('Ask') + '</button></div>', T('Ask to join a team'));
  }

  /* ---------- a person's page: the teams they are in, where serving groups are listed ---------- */
  function personTeams(p) {
    var list = S.find('groups', function (g) { return g.kind === 'lineup' && (g.memberIds || []).indexOf(p.id) >= 0; });
    return list.map(function (g) {
      var dp = dept(g.teamId) || {}, mine = (g.seats || []).filter(function (s) { return s.id === p.id; }).map(function (s) { return (pos(s.p) || {}).name || ''; }).filter(Boolean);
      var words = esc(T('In {team} ({department}), as {position}', { team: g.name, department: dp.name || '', position: '\u0001' })).replace('\u0001', function () { return '<b>' + esc(mine.join(', ')) + '</b>'; });
      return '<p class="hint">' + H.icon(H.ICON.link, 14) + ' ' + words + (g.rest ? ' · ' + esc(T('Taking a break')) : '') + '</p>';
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
        '<div class="dlg-foot"><button class="btn" data-act="rosters:tmback" data-id="' + esc(g.id) + '">' + T('Cancel') + '</button><button class="btn danger" data-act="rosters:tmdelgo" data-id="' + esc(g.id) + '">' + T('Delete team') + '</button></div>', T('Delete team'));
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
        '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="rosters:tmnotnowsend" data-id="' + esc(o.id) + '">' + T('Send') + '</button></div>', T('Not now'));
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
      aw = { dept: dp.id, positionId: ps[0], team: free.length ? free[0] : '', withIds: [], note: '' };
      // Who served here in the past 12 months, for "Who would you like to serve with?": a phone on the roster pages fetches those months now
      if (!S.rosterOnPages() || S.rosterBackHas()) return askWindow();
      var mine = aw; el.disabled = true; if (!S.offline()) H.toast(T('Fetching earlier months …'));
      S.rosterBack().then(function (ok) { el.disabled = false; if (aw !== mine) return; aw.missing = !ok && S.offline(); askWindow(); });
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

  /* ---------- T5: a team on a date, in one tap (docs/architecture/handover/teams-design.md 3.8, 5.5 and 5.6) ----------
   * The roster (Rosters), My department and the leader's page show a department's teams as small chips under each service date. One tap
   * puts the whole team on that date (Store.putLineupOn); a team that is on can be taken off (Store.takeLineupOff); another team's chip
   * swaps. People are told, or the change waits under Send updates, exactly as for one person: Rosters hands over what it already does
   * for one person (setHelpers: tell, untell, toldText, held, lateMode). Who may is only ever Hub.can; what happens is the data layer's. */
  var help = {};
  function monthOfSvc(sv) { return R.monthOf(sv.date); }
  function mayPut(deptId, sv) { return H.can('*') || H.can('rosters.manage') || H.can('rosters.leaderEdit', deptId, monthOfSvc(sv)); }
  function teamName(deptId, id) { var dp = dept(deptId), g = S.get('groups', id); return ((dp && dp.lineupNames) || {})[id] || (g && g.name) || ''; }
  /** A team's name from its id, wherever it is (the department's lineupNames: everyone holds them). */
  function teamNameAny(id) {
    var g = S.get('groups', id); if (g && g.teamId) return teamName(g.teamId, id);
    var hit = S.list('teams').filter(function (dp) { return dp.lineupNames && dp.lineupNames[id]; })[0];
    return hit ? hit.lineupNames[id] : '';
  }
  function daysApart(a, b) { return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000); }
  /** The ids of this department's teams that are on at a service (a declined place doesn't count). */
  function onAt(deptId, sid) {
    var out = [];
    S.find('assignments', function (a) { return a.serviceId === sid && a.lineupId && a.status !== 'declined'; }).forEach(function (a) {
      var po = pos(a.positionId); if (po && po.teamId === deptId && out.indexOf(a.lineupId) < 0) out.push(a.lineupId);
    });
    return out;
  }
  /** Is there anything to show in a department's Teams row on these services? (No row, no empty section, when not.) */
  function hasChips(deptId, svcs) {
    var gs = teamsOf(deptId).filter(function (g) { return !g.rest; });
    return (svcs || []).some(function (sv) { return !R.isCancelled(sv) && (onAt(deptId, sv.id).length || gs.some(function (g) { return (g.times || []).indexOf(Serving.slotOf(sv)) >= 0; })); });
  }
  /** One department's teams on one service date, as chips: filled in when on, a quiet dot on the one due next. d: the engine's data.
   *  Someone who may not put a team on sees only the names of the teams that are on. */
  function dateChips(deptId, sv, d, o) {
    if (!sv || R.isCancelled(sv)) return '';
    o = o || {};
    var may = o.may !== undefined ? o.may : mayPut(deptId, sv), past = sv.date < H.today(), onIds = onAt(deptId, sv.id), ids = onIds.slice(), nextId = '', when = H.fmt(sv.date, true);
    if (may && !past && d) {
      var rest = [], due = [];
      try { rest = R.lineupDue(d, deptId, sv, { all: true }); due = R.lineupDue(d, deptId, sv); } catch (e) { rest = []; due = []; }
      rest.forEach(function (g) { if (ids.indexOf(g.id) < 0 && !g.rest) ids.push(g.id); });
      nextId = !onIds.length && due[0] ? due[0].id : '';
    }
    var order = teamsOf(deptId).map(function (g) { return g.id; });
    ids.sort(function (a, b) { return order.indexOf(a) - order.indexOf(b); });
    var twice = [];
    onIds.forEach(function (id) {
      var g = S.get('groups', id); if (!g || !d) return;
      issuesOf(g, d).forEach(function (x) { if (x.kind === 'twice' && x.date === sv.date) twice.push(x.text); });
    });
    var chips = ids.map(function (id) {
      var nm = teamName(deptId, id); if (!nm) return '';
      var on = onIds.indexOf(id) >= 0, next = id === nextId;
      if (!may) return on ? '<span class="tm-chip on">' + esc(nm) + '</span>' : '';
      var label = on ? T('{team} is on {date}. Tap to take it off.', { team: nm, date: when }) : next ? T('Put {team} on {date} (it is due next)', { team: nm, date: when }) : T('Put {team} on {date}', { team: nm, date: when });
      return '<button type="button" class="tm-chip' + (on ? ' on' : '') + (next ? ' next' : '') + '" data-act="rosters:tmput" data-t="' + esc(id) + '" data-s="' + esc(sv.id) + '" aria-pressed="' + on + '" aria-label="' + esc(label) + '" title="' + esc(label) + '">' + esc(nm) + (next ? '<i class="tm-dot" aria-hidden="true">•</i>' : '') + '</button>';
    }).join('');
    return chips ? '<div class="tm-chips">' + chips + '</div>' + twice.map(function (t) { return '<small class="tm-twice">⚠ ' + esc(t) + '</small>'; }).join('') : '';
  }

  /* the bar with Undo (the same look as the Undo bar after a change; this one is for a whole team) */
  var bar = null, barKeep = null, undoFn = null;
  function barEl() {
    if (bar && document.body.contains(bar)) return bar;
    bar = document.createElement('div'); bar.id = 'tm-bar'; bar.className = 'undo-bar tm-bar'; bar.setAttribute('role', 'status'); bar.hidden = true;
    document.body.appendChild(bar); return bar;
  }
  function barHide() { if (barKeep) barKeep.stop(); undoFn = null; if (bar) bar.hidden = true; }
  function barSay(text, warn, undo, bad) {
    var b = barEl(); barKeep = barKeep || HistoryUI.keeper(barEl, barHide); undoFn = undo || null;   // out of sight while a window is open
    b.innerHTML = '<span class="tm-bar-t' + (bad ? ' bad' : '') + '">' + esc(text) + (warn ? '<small class="tm-bar-w">⚠ ' + esc(warn) + '</small>' : '') + '</span>' +
      (undo ? '<button type="button" class="btn small" data-act="rosters:tmundo">' + T('Undo') + '</button>' : '') + '<button type="button" class="icon-btn ghost" data-act="rosters:tmbarx" aria-label="' + esc(T('Close')) + '">' + H.icon(H.ICON.x, 16) + '</button>';
    barKeep.show(14000);
  }

  function offText(res) {
    var t = res.queued ? TN('{n} change waiting – use Send updates to tell them', '{n} changes waiting – use Send updates to tell them', res.queued) : '';
    if (res.told) t += (t ? ' · ' : '') + TN('{n} person told they’re no longer needed', '{n} people told they’re no longer needed', res.told);
    return t;
  }
  /** Who will be told about taking a team off, in words (as a single scheduled position: a draft tells nobody, a published month waits under Send updates). */
  function whoLine(turns) {
    if (!turns.length || !help.held) return '';
    if (turns.every(help.held)) return T('Nobody is told until this month’s roster is published');
    if (turns.every(help.lateMode)) return T('The change waits under Send updates, so nobody is told yet.');
    return T('Anyone who was told is told they are no longer needed.');
  }
  function turnsOf(g, sv) { return S.find('assignments', function (a) { return a.serviceId === sv.id && a.lineupId === g.id; }); }
  /** Take a team off a service: anyone who was told is handled as for one person, then the data layer takes its places off. Resolves who was told. */
  function takeOff(g, sv) {
    var res = { told: 0, queued: 0 };
    turnsOf(g, sv).forEach(function (a) { var r = help.untell ? help.untell(a) : ''; if (r === 'told') res.told++; else if (r === 'queued') res.queued++; });
    return S.takeLineupOff(g.id, sv.id).then(function () { return res; });
  }
  /** Put a team on a service by hand and tell people as for one person. Resolves { added, plan, told }. */
  function putOn(g, sv) {
    var d = data(g.teamId) || undefined;
    return S.putLineupOn(g.id, sv.id, d).then(function (r) {
      r.told = r.added.length && help.tell ? help.tell(r.added, 'ask') : null;
      return r;
    });
  }
  function sooner(g, sv) {
    var d = data(g.teamId), last = '';
    try { last = d ? R.lineupLast(d, g, sv.date) : ''; } catch (e) { last = ''; }
    return last && daysApart(last, sv.date) < R.lineupDays(g) ? last : '';
  }
  function outLines(g, plan) {
    return ((plan && plan.out) || []).map(function (x) { return T('{name} can’t serve ({why}), so {position} is open.', { name: seatName(g, x.id), why: x.why, position: (pos(x.p) || {}).name || '' }); });
  }
  function putSaid(g, sv, r, early, undo) {
    var bits = [T('{team} is on {date}.', { team: g.name, date: H.fmt(sv.date, true) })].concat(outLines(g, r.plan));
    var told = r.told && help.toldText ? help.toldText(r.told) : ''; if (told) bits.push(told);
    barSay(bits.join(' '), early ? T('{team} had its last turn on {date}, sooner than its rhythm allows.', { team: g.name, date: H.fmt(early, true) }) : '', undo);
  }
  function failed(e) { barSay(errText(e), '', null, true); }
  function putOne(g, sv) {
    var early = sooner(g, sv);
    putOn(g, sv).then(function (r) {
      H.render();
      if (!r.added.length) { barSay([r.plan.why || T('Nobody from {team} could be put on {date}.', { team: g.name, date: H.fmt(sv.date, true) })].concat(outLines(g, r.plan)).join(' '), '', null, true); return; }
      putSaid(g, sv, r, early, function () {
        return takeOff(g, sv).then(function (res) { H.render(); barSay(T('{team} is off {date}.', { team: g.name, date: H.fmt(sv.date, true) }) + (offText(res) ? ' ' + offText(res) : '')); });
      });
    }, function (e) { H.render(); failed(e); });
  }
  function swapOne(g, other, sv) {
    var early = sooner(g, sv), name = H.fmt(sv.date, true);
    takeOff(other, sv).then(function (res) {
      var back = function (e) {   // the new team couldn't be put on: the first one goes back
        return putOn(other, sv).then(function () { throw e; }, function () { throw e; });
      };
      return putOn(g, sv).then(function (r) {
        if (!r.added.length) return back(new Error(r.plan.why || T('Nobody from {team} could be put on {date}.', { team: g.name, date: name })));
        return r;
      }, back);
    }).then(function (r) {
      H.render();
      putSaid(g, sv, r, early, function () {
        return takeOff(g, sv).then(function () { return putOn(other, sv); }).then(function () { H.render(); barSay(T('{team} is on {date}.', { team: other.name, date: name })); }, failed);
      });
    }, function (e) { H.render(); failed(e); });
  }
  function offWindow(g, sv) {
    var title = T('Take {team} off {date}', { team: g.name, date: H.fmt(sv.date, true) }), who = whoLine(turnsOf(g, sv));
    H.modal(H.dialogHead(title, (dept(g.teamId) || {}).name || '') + '<div class="dlg-body"><p>' + esc(T('Its scheduled positions on {date} are taken off. Nobody else on the roster changes.', { date: H.fmt(sv.date, true) })) + '</p>' +
      (who ? '<p class="hint">' + esc(who) + '</p>' : '') + '</div><div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="rosters:tmoffgo" data-t="' + esc(g.id) + '" data-s="' + esc(sv.id) + '">' + esc(title) + '</button></div>', title);
  }
  function swapWindow(g, other, sv) {
    var title = T('Put {team} on instead of {other}?', { team: g.name, other: other.name }), who = whoLine(turnsOf(other, sv));
    H.modal(H.dialogHead(title, H.fmt(sv.date, true)) + '<div class="dlg-body"><p>' + esc(T('{other} is taken off {date}, and {team} is put on.', { other: other.name, team: g.name, date: H.fmt(sv.date, true) })) + '</p>' +
      (who ? '<p class="hint">' + esc(who) + '</p>' : '') + '</div><div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="rosters:tmswapgo" data-t="' + esc(g.id) + '" data-o="' + esc(other.id) + '" data-s="' + esc(sv.id) + '">' + T('Swap') + '</button></div>', title);
  }
  Object.assign(actions, {
    tmput: function (el) {
      var g = S.get('groups', el.dataset.t), sv = S.get('services', el.dataset.s);
      if (!g || g.kind !== 'lineup' || !sv || !mayPut(g.teamId, sv)) return;
      var on = onAt(g.teamId, sv.id);
      if (on.indexOf(g.id) >= 0) return offWindow(g, sv);
      if (on.length) return swapWindow(g, S.get('groups', on[0]) || { id: on[0], teamId: g.teamId, name: teamName(g.teamId, on[0]) }, sv);
      putOne(g, sv);
    },
    tmoffgo: function (el) {
      var g = S.get('groups', el.dataset.t), sv = S.get('services', el.dataset.s); if (!g || !sv || !mayPut(g.teamId, sv)) return H.closeModal();
      takeOff(g, sv).then(function (res) {
        H.closeModal(); H.render();
        barSay(T('{team} is off {date}.', { team: g.name, date: H.fmt(sv.date, true) }) + (offText(res) ? ' ' + offText(res) : ''), '', function () {
          return putOn(g, sv).then(function (r) { H.render(); if (r.added.length) putSaid(g, sv, r, '', null); }, failed);
        });
      }, function (e) { H.closeModal(); failed(e); });
    },
    tmswapgo: function (el) {
      var g = S.get('groups', el.dataset.t), other = S.get('groups', el.dataset.o), sv = S.get('services', el.dataset.s);
      if (!g || !other || !sv || !mayPut(g.teamId, sv)) return H.closeModal();
      H.closeModal(); swapOne(g, other, sv);
    },
    tmundo: function () { var f = undoFn; barHide(); if (f) Promise.resolve(f()).then(null, failed); },
    tmbarx: function () { barHide(); }
  });

  /** Under the summary after Suggest: a team that stood down, serves one short or has no room gets one plain line, and a team with
   *  certain Sundays says which. (The reasons are the engine's own words; each suggestion carries "Team: …" or "Standing in with …".) */
  function suggestLines(res) {
    var out = [], seen = {}, add = function (s) { if (s && !seen[s]) { seen[s] = 1; out.push(s); } };
    ((res && res.lineups) || []).forEach(function (e) {
      var sv = S.get('services', e.serviceId), g = S.get('groups', e.lineupId), when = sv ? H.fmt(sv.date, true) + ': ' : '';
      if (!e.placed && e.why) add(when + e.why);
      if (e.placed && g && g.weeks) add(T('{team} serves the {which} Sunday', { team: g.name, which: listOf(String(g.weeks).split('').map(function (n) { return ord(+n); })) }));
    });
    ((res && res.gaps) || []).forEach(function (x) {
      var sv = S.get('services', x.serviceId); if (x.held && x.why && x.why[0]) add((sv ? H.fmt(sv.date, true) + ': ' : '') + x.why[0]);
    });
    return out;
  }
  /** A line from RosterCore.check about a team: its date (yyyy-mm-dd) in the way the app shows dates. */
  function checkText(p) {
    var sv = p && p.serviceId && S.get('services', p.serviceId);
    return sv && p.text ? String(p.text).replace(sv.date, H.fmt(sv.date, true)) : (p && p.text) || '';
  }
  /** "In Band A": the teams a person has a seat in for a position (RosterCore.candidates carries their ids). '' for none. */
  function inTeams(ids) {
    var names = (ids || []).map(teamNameAny).filter(Boolean);
    return names.length ? T('In {team}', { team: names.join(', ') }) : '';
  }
  /** The name of the team a "Who's serving with you" person is serving with (crews carry l), '' for none. */
  function crewTeam(x) { return x && x.l ? teamNameAny(x.l) : ''; }
  /** The day-before note when one of the turns is a team's: the same words as the data layer's, with "with {team}" after each role. '' when none is. */
  function dayNote(m) {
    if (typeof Remind === 'undefined') return '';
    var turns = (m.turns || []).map(function (id) { return S.get('assignments', id); }).filter(Boolean);
    if (!turns.some(function (a) { return a.lineupId; })) return '';
    var first = S.get('services', turns[0].serviceId); if (!first) return '';
    var d = first.date.split('-').map(Number), day = new Date(Date.UTC(d[0], d[1] - 1, d[2])), label = I18n.dow()[day.getUTCDay()] + ' ' + d[2] + ' ' + I18n.mon()[d[1] - 1];
    var items = turns.map(function (a) {
      var sv = S.get('services', a.serviceId) || {}, po = pos(a.positionId) || {}, w = withTeam(a);
      return { time: sv.time || '', role: (po.name || (dept(po.teamId) || {}).name || '') + (w ? ' ' + w : '') };
    });
    return '<p class="msg-body">' + esc(Remind.dayText(label, items, T)).replace(/\n/g, '<br>') + '</p>';
  }


  /** The note in Messages "{name} asks to join {team}" (worked out by js/notes.js): the words, and the way to the team's card. */
  function askNote(m) {
    var o = S.get('serveOffers', m.aboutId), href = '';
    if (o) href = H.can('rosters.manage') || H.can('*') ? '#/rosters/teams' : H.can('rosters.lead', o.teamId) ? '#/rosters/team/' + encodeURIComponent(o.teamId) : '#/me/serve';
    return '<p class="msg-body">' + esc(m.body || '') + '</p>' + (href ? '<p style="margin:8px 0 0"><a class="btn small" href="' + href + '">' + T('Open the team’s card') + '</a></p>' : '');
  }

  window.TeamsUI = { groupLink: groupLink,
    askNote: askNote, actions: actions, strip: strip, meCards: meCards, withTeam: withTeam, withLine: withLine, serveLine: serveLine, personTeams: personTeams, rhythm: rhythm,
    dateChips: dateChips, hasChips: hasChips, suggestLines: suggestLines, checkText: checkText, inTeams: inTeams, crewTeam: crewTeam, dayNote: dayNote,
    setHelpers: function (h) { help = h || {}; },
    setData: function (fn) { dataFn = fn; }, mine: mine
  };
})();
