/* Church & Trellis – Conflicts: the screens (step T8c; docs/architecture/handover/roster-conflicts-design.md sections 7 and 8, what they may
 * call: roster-conflicts-screens-sonnet.md). On screens the word is always conflict.
 *   Rosters → Departments: a position's Conflicts with window, the Conflicts panel (each pair once, Add a conflict; on Rosters → Set up) and, for Administrators,
 *     the switch of section 8 and the Happy to cover list;
 *   Me → Serving: By service, the "more than one service a day" switch (or the staff line), and Take me off happy to cover;
 *   Making the roster: the Okay window (a conflict, or a second service that day), the lines after Suggest, the mark on the grid;
 *   Being told: the To do line and the worked-out note about people who may be overcommitted.
 * Only through the data layer and Hub.can: Store.setConflict / setServeMany / setServeDouble / setSettings / staffIds / rosterExtras,
 * RosterCore.conflict / candidates / overcommitted / check, Hub.can('rosters.conflicts' | 'rosters.cover' | 'rosters.okay', …).
 * Who may do what is never worked out here. The actions are added to the Rosters part (rosters:cf…), which Me and Serve already call. */
(function () {
  'use strict';
  var H = Hub, esc = H.esc, S = Store, R = RosterCore, T = I18n.t, TN = I18n.tn;

  var dataFn = null, help = {};   // set by Rosters: what the roster engine needs (the office's data, or a leader's), and a few of its own helpers
  function data(deptId) { try { return dataFn ? dataFn(deptId) : null; } catch (e) { return null; } }

  /* ---------- small helpers ---------- */
  function pos(id) { return S.get('positions', id); }
  function dept(id) { return S.get('teams', id); }
  function personOf(id) { return S.get('people', id) || S.get('pickNames', id); }
  function nameOf(id) { var p = personOf(id); return p ? (H.name(p) || p.name || '') : ''; }
  function slotName(s) { return Serving.slotLabel(Serving.slotOf(s), S.settings()); }
  function cap(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }
  function refused(e) {
    var m = (e && e.message) || ''; if (m === 'view only') return;   // the app has already said why (offline, or viewing as another role)
    H.toast(m && !(e && e.code) ? T(m) : T('That didn’t work – please try again'), true);
  }
  function orderedDepts() { return Serving.orderTeams(S.list('teams')); }
  /** "Tea duty and Drums" – two names, or "A + B + C" for more. */
  function together(names) {
    names = names.filter(Boolean);
    return names.length === 2 ? T('{position} and {other}', { position: names[0], other: names[1] }) : names.join(' + ');
  }
  function posNames(ids) { return ids.map(function (id) { return (pos(id) || {}).name || ''; }); }

  /* ---------- 7.1 a position's window: Conflicts with ---------- */
  function posWin(pid) {
    var p = pos(pid); if (!p) return H.closeModal();
    var all = S.list('positions'), body = '';
    orderedDepts().forEach(function (t) {
      var ps = all.filter(function (q) { return q.teamId === t.id && q.id !== p.id; });
      if (!ps.length) return;
      body += '<p class="tm-q"><b>' + esc(t.name) + '</b></p><div class="pchips">' + ps.map(function (q) {
        var on = R.conflict(all, p.id, q.id);
        return '<button type="button" class="pchip' + (on ? ' on' : '') + '" aria-pressed="' + on + '" data-act="rosters:cftoggle" data-a="' + esc(p.id) + '" data-b="' + esc(q.id) + '">' + esc(q.name) + '</button>';
      }).join('') + '</div>';
    });
    var dn = (dept(p.teamId) || {}).name || '';
    H.modal(H.dialogHead(T('Conflicts with'), p.name + (dn ? ' · ' + dn : '')) + '<div class="dlg-body cf-win">' +
      '<p class="hint" style="margin-top:0">' + esc(T('Tap each position that one person can’t do at the same service as {position}. Tap again to clear it. It is saved as you go.', { position: p.name })) + '</p>' +
      (body || '<p class="empty">' + T('There are no other positions yet.') + '</p>') + '</div>' +
      '<div class="dlg-foot"><button class="btn main" data-act="hub:close">' + T('Done') + '</button></div>', T('Conflicts with'));
  }
  /** The pairs that conflict, each once: [[position, position]]. */
  function pairs() {
    var ps = S.list('positions'), out = [];
    ps.forEach(function (a, i) { ps.slice(i + 1).forEach(function (b) { if (R.conflict(ps, a.id, b.id)) out.push([a, b]); }); });
    return out;
  }

  /* ---------- 7.1 the Conflicts panel (Rosters → Set up), and 8 the switch ---------- */
  function panel() {
    if (!H.can('rosters.conflicts')) return '';
    var list = pairs(), html = '<section class="panel cf-panel" id="cf-panel"><h2>' + T('Conflicts') + '</h2>' +
      '<p class="hint" style="margin-top:0">' + T('Two positions one person can’t do at the same service, such as Tea duty and Drums. Suggest never breaks a conflict for a volunteer.') + '</p>';
    if (H.can('rosters.cover')) html += adminBlock();
    html += list.length ? '<div class="list">' + list.map(function (x) {
      var label = together([x[0].name, x[1].name]), dn = [x[0], x[1]].map(function (p) { return (dept(p.teamId) || {}).name || ''; });
      return '<div class="item cf-pair"><span class="grow"><b>' + esc(label) + '</b><small>' + esc(dn[0] === dn[1] ? dn[0] : dn.join(' · ')) + '</small></span>' +
        H.menu('⋯', ['<button data-act="rosters:cfremove" data-a="' + esc(x[0].id) + '" data-b="' + esc(x[1].id) + '">' + T('Remove this conflict') + '</button>'], 'row-menu', T('More for {pair}', { pair: label })) + '</div>';
    }).join('') + '</div>' : '<p class="empty">' + T('No conflicts yet. Add one when two positions can’t be done by the same person at the same service.') + '</p>';
    return html + '<div class="btns" style="margin-top:12px"><button class="btn soft" data-act="rosters:cfadd">' + H.icon(H.ICON.plus, 18) + T('Add a conflict') + '</button></div></section>';
  }
  /** For Administrators: the switch of section 8, and the Happy to cover list. */
  function adminBlock() {
    var on = S.rosterExtras().rosterDouble, staff = S.staffIds(), people = S.list('people');
    var listed = people.filter(function (p) { return p.serveDouble === true && p.active !== false; });
    var serving = {}; S.list('skills').forEach(function (k) { serving[k.personId] = true; });
    var pool = people.filter(function (p) { return p.active !== false && !p.binnedAt && !p.mergedInto && serving[p.id] && p.serveDouble !== true && staff.indexOf(p.id) < 0; })
      .sort(function (a, b) { return nameOf(a.id) < nameOf(b.id) ? -1 : 1; });
    return '<div class="cf-admin"><div class="set-rows"><label class="set-row"><span class="set-l"><b>' + T('Let Suggest give one person more than one position at a service') + '</b><small>' +
      T('It will never break a conflict for a volunteer, and it keeps volunteers to one service a day unless they said yes to more.') + '</small></span>' +
      '<span class="set-c sw"><input type="checkbox" role="switch" id="cf-switch" data-act="rosters:cfswitch"' + (on ? ' checked' : '') + ' aria-label="' + esc(T('Let Suggest give one person more than one position at a service')) + '"></span></label></div>' +
      '<h3 class="cf-h">' + T('Happy to cover') + '</h3><p class="hint" style="margin-top:0">' + T('Volunteers you trust to cover two positions that conflict when nobody else can. Suggest asks them last.') + '</p>' +
      (listed.length ? '<div class="pchips cf-cover">' + listed.map(function (p) {
        return '<button type="button" class="pchip on" data-act="rosters:cfunlist" data-id="' + esc(p.id) + '" aria-label="' + esc(T('Take {name} off Happy to cover', { name: nameOf(p.id) })) + '" title="' + esc(T('Tap to take them off')) + '">' + esc(nameOf(p.id)) + ' ✕</button>';
      }).join('') + '</div>' : '<p class="muted small">' + T('Nobody is listed yet.') + '</p>') +
      (pool.length ? '<div class="cf-add"><label class="field"><span class="sr">' + T('Add someone who is happy to cover') + '</span><select class="findable" id="cf-who"><option value="">' + T('Add someone who is happy to cover') + '</option>' +
        pool.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(nameOf(p.id)) + '</option>'; }).join('') + '</select></label><button class="btn small" data-act="rosters:cflist">' + T('Add') + '</button></div>' : '') +
      '<p class="hint">' + T('They are told on their Me page and can take themselves off.') + '</p></div>';
  }
  function addDialog() {
    var all = S.list('positions'), opts = '';
    orderedDepts().forEach(function (t) {
      var ps = all.filter(function (p) { return p.teamId === t.id; });
      if (ps.length) opts += '<optgroup label="' + esc(t.name) + '">' + ps.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>'; }).join('') + '</optgroup>';
    });
    H.modal(H.dialogHead(T('Add a conflict'), T('Two positions one person can’t do at the same service')) + '<div class="dlg-body">' +
      '<label class="field req">' + T('Position') + '<select id="cf-a" data-plain><option value="">' + T('Choose a position') + '</option>' + opts + '</select></label>' +
      '<label class="field req">' + T('Conflicts with') + '<select id="cf-b" data-plain><option value="">' + T('Choose a position') + '</option>' + opts + '</select></label>' +
      '<p id="cf-err" class="note bad" hidden></p></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="rosters:cfaddgo">' + T('Add conflict') + '</button></div>', T('Add a conflict'));
  }

  /* ---------- 7.2 Me → Serving ---------- */
  /** By service, then `between` (what Me puts there: reminders, family), then the "more than one service a day" switch (a line for staff
   *  instead; only for someone who serves at two or more services, and only while the church's switch is on: off, Suggest does not keep to one
   *  service a day, so nothing may promise it) and happy to cover with Take me off. Just `between` when the person serves nowhere. */
  function meBlocks(between) {
    var u = H.user(), mid = between || ''; if (!u) return mid;
    var per = S.get('people', u.id) || {}, st = S.settings(), sk = S.find('skills', function (k) { return k.personId === u.id && pos(k.positionId); });
    if (!sk.length) return mid;
    var by = {};
    sk.forEach(function (k) { var p = pos(k.positionId); Serving.skillSlots(k, p, st).forEach(function (x) { (by[x.id] = by[x.id] || []).push(p); }); });
    var rows = Serving.allSlots(st).filter(function (x) { return by[x.id]; }).map(function (x) {
      return '<div class="item cf-svc"><span class="grow"><span class="svc-chips"><span class="svc-chip" style="' + RosterServices.themeStyle(Serving.themeOf(x)) + '">' + esc(Serving.slotLabel(x.id, st)) + '</span></span>' +
        '<small class="cf-svc-pos">' + by[x.id].map(function (p) { return '<button type="button" class="link" data-act="me:change" data-p="' + esc(p.id) + '">' + esc(p.name) + '</button>'; }).join(', ') + '</small></span></div>';
    }).join('');
    var html = (rows ? '<section class="block cf-by"><h2>' + T('By service') + '</h2><div class="list">' + rows + '</div></section>' : '') + mid;
    if (Object.keys(by).length > 1 && S.rosterExtras().rosterDouble === true) {
      var staff = S.staffIds().indexOf(u.id) >= 0, many = per.serveMany === true;
      html += staff ? '<section class="panel cf-me"><p style="margin:0">' + T('As staff you may be scheduled at each service you chose.') + '</p></section>'
        : '<section class="panel cf-me"><div class="set-rows" style="margin:0"><label class="set-row"><span class="set-l"><b>' + T('I’m happy to serve at more than one service on the same day') + '</b><small>' +
          (many ? T('On: you may be scheduled at more than one service on the same day.') : T('Off: you are only ever scheduled at one service a day.')) + '</small></span>' +
          '<span class="set-c sw"><input type="checkbox" role="switch" id="cf-many" data-act="rosters:cfmany"' + (many ? ' checked' : '') + ' aria-label="' + esc(T('I’m happy to serve at more than one service on the same day')) + '"></span></label></div></section>';
    }
    if (per.serveDouble === true) html += '<section class="panel cf-me"><p style="margin-top:0">' + T('The church office listed you as happy to cover two positions that conflict, when nobody else can.') + '</p>' +
      '<button class="btn small" data-act="rosters:cftakeoff">' + T('Take me off') + '</button></section>';
    return html;
  }

  /* ---------- 7.4 making the roster ---------- */
  /** "Serves at 5pm only" / "Serves at 8am or 10am only": the services this person chose for a position (times: as on their record). */
  function servedAt(positionId, times) {
    var mine = Serving.skillSlots({ times: times }, pos(positionId), S.settings()).map(function (x) { return x.id; });
    var w = (mine.length ? mine : times || []).map(function (id) { return Serving.slotLabel(id, S.settings()); });
    return w.length < 2 ? w.join('') : T('{list} or {last}', { list: w.slice(0, -1).join(', '), last: w[w.length - 1] });
  }
  function onlyLine(positionId, times) { return T('Serves at {services} only', { services: servedAt(positionId, times) }); }

  /** Why this person needs an Okay: { kind, text, too, more } from the engine's own answer for the place. emergency: they only help then. */
  function okayAbout(ed, sv, pid, who, name, emergency) {
    var c = R.candidates(ed, sv, pid, { emergency: !!emergency }).filter(function (x) { return x.personId === who; })[0] || {};
    if (!c.ask) return null;
    var byId = {}; (ed.allPositions || ed.positions).forEach(function (p) { byId[p.id] = p; });
    var live = function (a) { return a.personId === who && a.status !== 'declined'; };
    var words = function (kind) {
      if (kind === 'conflict') {
      var held = (ed.assignments || []).filter(function (a) { return a.serviceId === sv.id && live(a) && R.conflict(byId, a.positionId, pid); })[0];
      var both = together([(byId[pid] || {}).name, held ? (byId[held.positionId] || {}).name : '']);
      return T('{positions} conflict. Put {name} on both at {service}?', { positions: both, name: name, service: slotName(sv) });
      }
      var other = (ed.assignments || []).filter(function (a) { var s = (ed.services || []).filter(function (x) { return x.id === a.serviceId; })[0]; return live(a) && a.serviceId !== sv.id && s && s.date === sv.date; })[0];
    var os = other && (ed.services || []).filter(function (x) { return x.id === other.serviceId; })[0];
      return T('{name} is already scheduled at {service} that day and hasn’t said yes to more than one service. Put them on at {now} as well?', { name: name, service: os ? slotName(os) : '', now: slotName(sv) });
    };
    if (c.ask !== 'service') return { kind: c.ask, text: words(c.ask), too: '', more: [] };
    // a service they didn't choose: one Okay, and whatever else there is to say is said in it too
    var also = c.too ? words(c.too) : c.tooWhy ? T('{name}: {what}', { name: name, what: c.tooWhy }) : '';
    var drafts = help.draftWhere ? help.draftWhere((c.elsewhere || []).filter(function (e) { return e.draft; }), sv.id) : '';
    return { kind: 'service', too: c.too || '', more: [also, drafts ? T('{name}: {what}', { name: name, what: drafts }) : ''].filter(Boolean),
      text: T('{name} serves at {position} at {services} only. Ask for {service} this once?', { name: name, position: (byId[pid] || {}).name || '', services: servedAt(pid, c.only), service: slotName(sv) }) };
  }
  function okayDialog(el) {
    var d = el.dataset, po = pos(d.p), sv = S.get('services', d.s); if (!po || !sv) return;
    if (!H.can('rosters.okay', po.teamId)) { H.toast(T('Only the church office or this department’s leaders can do that.'), true); return; }
    var ed = data(po.teamId); if (!ed) return;
    var about = okayAbout(ed, sv, d.p, d.person, d.n || nameOf(d.person), d.emergency); if (!about) { H.toast(T('That didn’t work – please try again'), true); return; }
    var attrs = d.lead ? 'data-act="rosters:lpickgo" data-id="' + esc(d.lead) + '"' + (d.trainee ? ' data-trainee="1"' : '')
      : 'data-act="rosters:pick"' + (d.r ? ' data-r="' + esc(d.r) + '"' : '') + (d.emergency ? ' data-emergency="1"' : '') + (about.kind === 'service' ? ' data-okay="service"' : '');
    var title = about.kind === 'conflict' ? T('These positions conflict') : about.kind === 'day' ? T('More than one service that day') : T('Not one of their services');
    var hints = about.kind === 'service' ? [T('You can do this. Their volunteering record stays as it is.')].concat(about.too === 'conflict' ? [T('You can do this, but the roster will mark them.')] : [])
      : [about.kind === 'conflict' ? T('You can do this, but the roster will mark them.') : T('You can do this. They can say yes to it themselves on their Me page.')];
    H.modal(H.dialogHead(title, po.name + ' · ' + H.fmt(sv.date, true)) + '<div class="dlg-body">' + [about.text].concat(about.more).map(function (x) { return '<p class="cf-ask">' + esc(x) + '</p>'; }).join('') +
      hints.map(function (x) { return '<p class="hint">' + x + '</p>'; }).join('') + '</div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" ' + attrs + ' data-s="' + esc(d.s) + '" data-p="' + esc(d.p) + '" data-person="' + esc(d.person) + '">' + T('Okay') + '</button></div>', title);
  }
  /** After Suggest: every double-up it made, and each last resort in words. res: autoFill's answer; name(id): how to name a person where this is shown. */
  function suggestLines(res, name) {
    var out = [];
    ((res && res.doubles) || []).forEach(function (x) {
      var sv = S.get('services', x.serviceId), nm = (name ? name(x.personId) : nameOf(x.personId)) || T('Someone'), ps = together(posNames(x.positions || []));
      var where = sv ? T('{name} is on {positions} at {service} on {date}.', { name: nm, positions: ps, service: slotName(sv), date: H.fmt(sv.date) }) : '';
      out.push(where + (x.conflict ? ' ' + T('They conflict; nobody else was free.') : ''));
    });
    return out.filter(Boolean);
  }
  /** The check before publishing: people at more than one service on a day without their yes, as lines for the window. */
  function dayLines(problems) {
    return (problems || []).filter(function (x) { return x.kind === 'day'; }).map(function (x) {
      var s = S.get('services', x.serviceId); return esc(nameOf(x.personId)) + (s ? ' · ' + esc(H.fmt(s.date)) : '');
    });
  }

  /* ---------- 7.5 being told ---------- */
  /** The first coming month with people who may be overcommitted, for the church office (everyone) or a department's leaders (people serving in
   *  their departments): { ym, month, n, deptId } or null. Somebody counts in a month only when the reason lies in it (and is still to come). */
  function overFor() {
    var office = H.can('rosters.conflicts'), today = H.today(), res = {};
    var sets = [];
    if (office) sets.push({ d: data(''), dept: '' });
    else if (H.can('rosters.lead')) S.list('teams').filter(function (t) { return H.can('rosters.lead', t.id); }).forEach(function (t) { sets.push({ d: data(t.id), dept: t.id }); });
    if (!sets.length) return null;
    if (!office && help.back && !sets.every(function (x) { return help.back(x.dept); })) return null;   // a leader's phone is still fetching the past months: said when it is sure
    sets.forEach(function (x) {
      var d = x.d; if (!d) return;
      var over = R.overcommittedWhen(d), svc = {}, posOf = {};
      (d.services || []).forEach(function (s) { svc[s.id] = s; }); (d.positions || []).forEach(function (p) { posOf[p.id] = p; });
      (d.assignments || []).forEach(function (a) {
        var s = svc[a.serviceId];
        if (a.status === 'declined' || !over[a.personId] || !s || s.date < today) return;
        if (x.dept && (a.teamId || (posOf[a.positionId] || {}).teamId || '') !== x.dept) return;
        var ym = R.monthOf(s.date);
        if (!over[a.personId].some(function (w) { return w.date >= today && R.monthOf(w.date) === ym; })) return;
        var m = (res[ym] = res[ym] || { ids: {}, dept: x.dept });
        m.ids[a.personId] = true;
      });
    });
    var first = Object.keys(res).sort()[0]; if (!first) return null;
    return { ym: first, month: help.monthName ? help.monthName(first) : first, n: Object.keys(res[first].ids).length, deptId: res[first].dept };
  }
  function todo() {
    var o = overFor(); if (!o) return null;
    return { text: TN('{n} person may be overcommitted on the {month} roster', '{n} people may be overcommitted on the {month} roster', o.n, { n: o.n, month: o.month }),
      href: o.deptId ? '#/rosters/team/' + encodeURIComponent(o.deptId) : '#/rosters' };
  }
  /** The note in Messages (worked out by js/notes.js): its words are already in it; this is the way to the roster. */
  function overNote(m) {
    var o = overFor(), href = o && o.deptId ? '#/rosters/team/' + encodeURIComponent(o.deptId) : '#/rosters';
    return '<p class="msg-body">' + esc(m.body || '') + '</p><p style="margin:8px 0 0"><a class="btn small" href="' + href + '">' + T('Open the roster') + '</a></p>';
  }
  // js/notes.js asks for the part of its data that only the screens can work out (what the Rosters part holds), instead of Store.noteData
  if (typeof Notes !== 'undefined' && Notes.provide) Notes.provide('over', function () {
    var u = H.user(), o = u && overFor(); return o ? { me: u.id, ym: o.ym, month: o.month, n: o.n, T: T, TN: TN } : null;
  });

  /* ---------- the actions (added to the Rosters part) ---------- */
  var actions = {
    cfpos: function (el) { posWin(el.dataset.p); },
    cftoggle: function (el) {
      var a = el.dataset.a, b = el.dataset.b, on = !R.conflict(S.list('positions'), a, b);
      Promise.resolve(S.setConflict(a, b, on)).then(function () { H.render(); posWin(a); }, function (e) { refused(e); posWin(a); });
    },
    cfadd: function () { addDialog(); },
    cfaddgo: function () {
      var a = document.getElementById('cf-a').value, b = document.getElementById('cf-b').value, err = document.getElementById('cf-err');
      var say = function (t) { err.textContent = t; err.hidden = false; };
      if (!a || !b) return say(T('Please choose both positions.'));
      if (a === b) return say(T('Choose two different positions.'));
      if (R.conflict(S.list('positions'), a, b)) return say(T('Those two already conflict.'));
      Promise.resolve(S.setConflict(a, b, true)).then(function () {
        H.closeModal(); H.render(); H.toast(T('{pair} now conflict', { pair: together(posNames([a, b])) }));
      }, function (e) { H.closeModal(); refused(e); });
    },
    cfremove: function (el) {
      var a = el.dataset.a, b = el.dataset.b;
      Promise.resolve(S.setConflict(a, b, false)).then(function () { H.render(); H.toast(T('Conflict removed')); }, refused);
    },
    cfswitch: function (el) {
      var on = !!el.checked;
      if (!H.can('rosters.cover')) { H.render(); return; }
      S.setSettings({ rosterDouble: on }, on ? 'Switched on: Suggest may give one person more than one position at a service' : 'Switched off: Suggest gives each person one position at a service');
      H.render(); H.toast(on ? T('Suggest may now give one person more than one position at a service') : T('Suggest gives each person one position at a service again'));
    },
    cflist: function () {
      var sel = document.getElementById('cf-who'), id = sel && sel.value; if (!id) return H.toast(T('Choose who to add first'), true);
      Promise.resolve(S.setServeDouble(id, true)).then(function () { H.render(); H.toast(T('{name} is happy to cover', { name: nameOf(id) })); }, refused);
    },
    cfunlist: function (el) {
      var id = el.dataset.id;
      Promise.resolve(S.setServeDouble(id, false)).then(function () { H.render(); H.toast(T('{name} is off the list', { name: nameOf(id) })); }, refused);
    },
    cfmany: function (el) {
      var on = !!el.checked;
      Promise.resolve(S.setServeMany(on)).then(function () { H.render(); H.toast(T('Saved')); }, function (e) { H.render(); refused(e); });
    },
    cftakeoff: function () {
      H.modal(H.dialogHead(T('Take yourself off?')) + '<div class="dlg-body"><p>' + T('Take yourself off? Only the church office can put you back on.') + '</p></div>' +
        '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="rosters:cftakeoffgo">' + T('Take me off') + '</button></div>', T('Take yourself off?'));
    },
    cftakeoffgo: function () {
      var u = H.user(); if (!u) return H.closeModal();
      Promise.resolve(S.setServeDouble(u.id, false)).then(function () {
        H.closeModal(); H.render(); H.toast(T('You are off the list. Ask the church office if you change your mind.'));
      }, function (e) { H.closeModal(); refused(e); });
    },
    cfokay: function (el) { okayDialog(el); }
  };

  window.ConflictsUI = {
    actions: actions, posWin: posWin, panel: panel, meBlocks: meBlocks, suggestLines: suggestLines, dayLines: dayLines, okayAbout: okayAbout, onlyLine: onlyLine,
    todo: todo, overFor: overFor, overNote: overNote, pairs: pairs,
    setData: function (fn) { dataFn = fn; }, setHelpers: function (h) { help = h || {}; }
  };
})();
