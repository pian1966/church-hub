/* Church & Trellis – Pastoral care: the Care panel on a person's page, "Someone is unwell" (Home and Me), the concerns to read, and the
 * words of the pastoral care messages in Messages. Who may see what is only Visits.* and the database rules (js/visits.js). */
(function () {
  'use strict';
  var H = Hub, S = Store, T = I18n.t, TN = I18n.tn, esc = H.esc, P = VisitsParts, V = P.V;

  /* ---------- a person's Care panel: their time on the care list and their visits, fetched only when it is opened ---------- */
  function mayShow(pid) {
    if (!H.isOn('visits') || S.preview && S.preview()) return false;
    var w = S.careWho(), e = P.entry(pid);
    return Visits.team(w) || (!!e && Visits.canSeeEntry(w, e)) || Visits.mayRecord(w, pid, e) || !!illOf(pid);
  }
  /** The Seriously ill list's small record for this person, for the secretary and Care Group leaders who are not their carers (never the entry). */
  function illOf(pid) { return H.can('visits.ill') ? S.get('careIll', pid) : null; }
  function personPanel(p) {
    if (!p || !mayShow(p.id)) return '';
    var w = S.careWho(), e = P.entry(p.id), st = V.careOf[p.id], head = '<div class="row"><h2 class="grow v-h2">' + P.ico('heart', 20) + T('Care') + '</h2><span class="locked">' + H.icon(H.ICON.lock, 14) + T('Only those who care for them · views are logged') + '</span></div>';
    var il = !e && illOf(p.id);
    var sum = il ? '<p class="v-sum"><b>' + esc(P.levelWord(il.level)) + '</b> · ' + esc(P.whereWord(il.where || 'home')) + (il.since ? ' · ' + esc(T('Since {d}', { d: H.fmt(il.since, true) })) : '') + '</p><p class="v-sum">' + esc(il.last ? T('Last visited {d}', { d: H.fmt(il.last, true) }) : T('Not visited yet')) + '</p>'
      : e && e.open ? '<p class="v-sum"><b>' + esc(P.levelName(e.level)) + '</b>' + (e.level ? ' · ' + esc(P.levelWord(e.level)) : ' · ' + esc(P.whyWord(e.why))) + ' · ' + esc(P.whereWord(e.where || 'home')) + '</p><p class="v-sum">' + P.dueBit(e) + '</p>'
      : e ? '<p class="hint">' + esc(T('They were taken off the care list: {why}.', { why: P.closedWord(e.closedWhy) })) + '</p>' : '<p class="hint">' + T('They are not on the care list.') + '</p>';
    var btns = (Visits.mayRecord(w, p.id, e) ? '<button type="button" class="btn small primary" data-act="visits:record" data-id="' + esc(p.id) + '">' + P.ico('plus', 16) + T('Record a visit') + '</button>' : '') +
      (e && e.open && Visits.canSeeEntry(w, e) && Visits.team(w) ? '<button type="button" class="btn small" data-act="visits:entry" data-id="' + esc(p.id) + '">' + T('Their care list entry') + '</button>' : '') +
      (!(e && e.open) && Visits.team(w) && H.can('visits.list') ? (e ? '<button type="button" class="btn small" data-act="visits:reopen" data-id="' + esc(p.id) + '">' + P.ico('heart', 16) + T('Put back on the care list') + '</button>'
        : '<button type="button" class="btn small" data-act="visits:addthis" data-id="' + esc(p.id) + '">' + P.ico('plus', 16) + T('Add to the care list') + '</button>') : '') +
      (!st ? '<button type="button" class="btn small" data-act="visits:timeline" data-id="' + esc(p.id) + '">' + P.ico('clock', 16) + T('Show their visits') + '</button>' : '');
    return '<section class="panel v-care-panel" id="v-care-' + esc(p.id) + '">' + head + sum + '<div class="btns">' + btns + '</div>' + (st ? timeline(p.id, st) : '') + '</section>';
  }
  function timeline(pid, st) {
    if (st.loading) return '<p class="hint">' + T('Loading…') + '</p>';
    var w = S.careWho(), e = P.entry(pid), notes = {}; (st.notes || []).forEach(function (n) { notes[n.id] = n; });
    var vs = (st.visits || []).slice().sort(function (a, b) { return a.day < b.day ? 1 : a.day > b.day ? -1 : String(b.time || '') < String(a.time || '') ? -1 : 1; });
    if (!vs.length) return '<p class="hint">' + T('No visits to show.') + '</p>' + more(pid, st);
    return (window.VisitsGraphs ? VisitsGraphs.strip(vs, P.day()) : '') + '<ol class="v-time">' + vs.map(function (v) { return visitRow(v, notes, e, w); }).join('') + '</ol>' + more(pid, st);
  }
  function more(pid, st) { return st.months < 36 ? '<p><button type="button" class="link" data-act="visits:earlier" data-id="' + esc(pid) + '">' + T('Show earlier') + '</button></p>' : ''; }
  function visitRow(v, notes, e, w) {
    var by = (v.by || []).map(function (x) { return P.nameOf(x); }).join(', '), voided = !!v.void, mine = (v.createdBy || '') === P.me().id;
    var n = notes[v.id], c = notes[v.id + '_c'], m = notes[v.id + '_m'];
    var moved = e && e.open && Visits.team(w) && (e.visitors || []).indexOf(v.createdBy) < 0 && (v.by || []).every(function (x) { return (e.visitors || []).indexOf(x) < 0; }) && v.day >= (e.last || '') && !voided && v.day !== (e.last || '');
    return '<li class="v-visit' + (voided ? ' void' : '') + '"><div class="v-visit-top"><b>' + esc(H.fmt(v.day, true)) + '</b><span class="tag">' + esc(P.kindWord(v.kind)) + '</span><span class="muted">' + esc(P.whereWord(v.where)) + '</span>' + (v.paper ? '<span class="tag grey">' + T('From the paper list') + '</span>' : '') + '</div>' +
      '<p class="hint">' + esc(T('By {names}', { names: by || T('Someone') })) + (v.two === 'yes' ? ' · ' + esc(T('A second adult was there')) : v.two === 'no' ? ' · ' + esc(T('No second adult')) : '') + '</p>' +
      (voided ? '<p class="v-voidline">' + P.ico('alert', 14) + esc(T('Marked as a mistake: {why}', { why: v.void.why || '' })) + '</p>' : '') +
      (n && !voided ? '<blockquote class="v-note" data-own-words><small>' + esc(Visits.PRIVACY[n.privacy] === 'Team' ? T('Team') : Visits.PRIVACY[n.privacy] === 'Leader and pastors' ? T('Leader and pastors') : T('Pastors only')) + '</small>' + esc(n.text) + '</blockquote>' : '') +
      (c && !voided ? '<blockquote class="v-note v-concern-note" data-own-words><small>' + P.ico('quiet', 14) + esc(T('A concern · pastors only')) + '</small>' + esc(c.text) + '</blockquote>' : '') +
      (m ? '<p class="hint">' + P.ico('quiet', 14) + esc(T('You raised a concern that only the concern contacts can read.')) + '</p>' : '') +
      (moved ? '<p class="note info">' + esc(T('This visit was by someone who is not named on the entry, so the next visit date did not move.')) + ' <button type="button" class="btn small" data-act="visits:count" data-id="' + esc(v.id) + '" data-pid="' + esc(v.pid) + '">' + T('Count it as the last visit') + '</button></p>' : '') +
      (!voided && (mine || Visits.team(w)) ? '<button type="button" class="link" data-act="visits:voidask" data-id="' + esc(v.id) + '">' + T('This was a mistake') + '</button>' : '') +
      (voided && w.pastor ? '<button type="button" class="link" data-act="visits:unvoid" data-id="' + esc(v.id) + '">' + T('Put it back') + '</button>' : '') + '</li>';
  }
  function load(pid, months) {
    V.careOf[pid] = { loading: true, months: months };
    H.render();
    S.careOpen(pid, months).then(function (r) { V.careOf[pid] = { visits: r.visits, notes: r.notes, months: months }; H.render(); }, function () { V.careOf[pid] = { visits: [], notes: [], months: months }; H.render(); });
  }
  function voidDialog(id) {
    H.modal(H.dialogHead(T('This was a mistake')) + '<div class="dlg-body"><p>' + T('The visit is kept, marked as a mistake, so the record stays honest.') + '</p>' + P.field(T('Why?'), '<textarea id="v-why" rows="2" maxlength="300"></textarea>', 'req') +
      '<p class="note info">' + P.ico('eye', 16) + ' ' + T('Everyone who can see this visit can read this reason. Please don’t put anything private in it.') + '</p></div><div class="dlg-foot"><button type="button" class="btn" data-act="hub:close">' + T('Cancel') + '</button><button type="button" class="btn primary" data-act="visits:voidgo" data-id="' + esc(id) + '">' + T('Mark as a mistake') + '</button></div>', T('This was a mistake'));
  }

  /* ---------- "Someone is unwell" ---------- */
  function unwellCard() {
    if (!H.isOn('visits') || !H.can('visits.refer')) return '';
    return '<section class="panel v-unwell-card"><div class="row"><span class="v-unwell-ico">' + P.ico('heart', 24) + '</span><div class="grow"><h2 style="margin:0">' + T('Know someone who is unwell?') + '</h2><p class="hint" style="margin:2px 0 0">' + T('Tell the church about someone who needs care. It takes a minute.') + '</p></div><button type="button" class="btn primary" data-act="visits:unwell">' + T('Tell us') + '</button></div></section>';
  }
  function unwellDialog() {
    var d = V.unwell || (V.unwell = { pid: '', name: '', where: '', since: '', knows: '', wants: '', pray: '', phone: '', urgent: false });
    var chosen = d.pid ? '<div class="v-person">' + H.avatar(P.person(d.pid) || {}, 32) + '<b>' + esc(P.nameOf(d.pid)) + '</b><button type="button" class="link" data-act="visits:unwellclear">' + T('Someone else') + '</button></div>' :
      P.field(T('Their name'), '<input type="text" id="uw-name" data-uw="name" maxlength="80" value="' + esc(d.name) + '" autocomplete="off">', 'req') + '<p class="hint">' + T('Or find them in the church’s list:') + '</p>' + CareUI.finder('uw', P.people(), 'visits:unwellpick', {}, null, T('Type part of their name'), { keep: false });
    H.modal(H.dialogHead(T('Someone is unwell'), T('This goes to the pastoral care coordinator and the ministers. You won’t see it again here. If it is urgent, phone the church.')) + '<div class="dlg-body v-unwell">' + chosen +
      P.field(T('Where are they?'), '<input type="text" data-uw="where" maxlength="80" value="' + esc(d.where) + '" placeholder="' + esc(T('At home, in hospital…')) + '">') +
      P.field(T('Since when?'), '<input type="date" data-uw="since" value="' + esc(d.since) + '" max="' + esc(P.day()) + '">') +
      '<div class="field"><span>' + T('Do they know you are telling us?') + '</span>' + P.chips('knows', [['yes', T('Yes')], ['no', T('No')]], d.knows, 'visits:unwellset') + '</div>' +
      '<div class="field"><span>' + T('Would they like a visit?') + '</span>' + P.chips('wants', [['yes', T('Yes')], ['no', T('No')], ['', T('Not sure')]], d.wants, 'visits:unwellset') + '</div>' +
      '<div class="field"><span>' + T('May the prayer team be told?') + '</span>' + P.chips('pray', [['yes', T('Yes')], ['no', T('No')], ['', T('Not sure')]], d.pray, 'visits:unwellset') + '</div>' +
      P.field(T('Your phone number'), '<input type="tel" data-uw="phone" maxlength="20" value="' + esc(d.phone) + '">', '', T('So someone can ask you more.')) + '<p id="uw-err" class="note bad" hidden></p></div>' +
      '<div class="dlg-foot"><button type="button" class="btn" data-act="hub:close">' + T('Cancel') + '</button><button type="button" class="btn primary" data-act="visits:unwellsend">' + T('Send') + '</button></div>', T('Someone is unwell'));
  }
  function unwellSend(el) {
    var d = V.unwell, err = document.getElementById('uw-err'); if (!d) return;
    var name = d.pid ? P.nameOf(d.pid) : d.name.trim();
    if (!name) { err.textContent = T('Please tell us who it is.'); err.hidden = false; return; }
    el.disabled = true;
    S.referSend({ name: name, pid: d.pid || undefined, where: d.where, since: d.since, phone: d.phone, knows: d.knows === 'yes', wantsVisit: d.wants === 'yes', pray: d.pray === 'yes' }).then(function () {
      V.unwell = null; H.closeModal();
      H.modal(H.dialogHead(T('Thank you')) + '<div class="dlg-body"><p>' + T('We have told the pastoral care team. Someone will be in touch. If it is urgent, please phone the church.') + '</p></div><div class="dlg-foot"><button type="button" class="btn primary" data-act="hub:close">' + T('Close') + '</button></div>', T('Thank you'));
    }, function (e) { el.disabled = false; err.textContent = /5 a day/.test(e && e.message || '') ? T('You can send 5 a day. Please ring the church office.') : T('That did not work. Please try again.'); err.hidden = false; });
  }

  /* ---------- concerns to read (pastors: a Concern; concern contacts: a concern about a minister) ---------- */
  function flagsOf() {
    var w = S.careWho(), minister = Visits.concernContact(w);
    return (S.list('careFlags') || []).filter(function (f) { return f.open === true && (f.kind === 'minister' ? minister : f.kind === 'concern' ? w.pastor : false); });
  }
  function concernsPage() {
    var fs = flagsOf();
    return fs.length ? '<div class="v-refs">' + fs.map(function (f) {
      var o = V.opened && V.opened[f.id];
      return '<article class="v-ref"><header><b>' + P.ico('quiet', 16) + esc(f.kind === 'minister' ? T('A concern about a minister') : T('A concern from a visit')) + '</b></header><p class="hint">' + esc(P.ago(Visits.tsMs(f.at) ? new Date(Visits.tsMs(f.at)).toISOString().slice(0, 10) : '')) + '</p>' +
        (o ? (o.loading ? '<p class="hint">' + T('Loading…') + '</p>' : '<blockquote class="v-note v-concern-note" data-own-words>' + esc(o.text || T('This note could not be opened.')) + '</blockquote><button type="button" class="btn primary" data-act="visits:flagdone" data-id="' + esc(f.id) + '">' + P.ico('check', 16) + T('This has been dealt with') + '</button>')
          : '<button type="button" class="btn" data-act="visits:flagopen" data-id="' + esc(f.id) + '" data-kind="' + esc(f.kind) + '">' + P.ico('eye', 16) + T('Read it') + '</button>') + '</article>';
    }).join('') + '</div>' : P.empty(T('No concerns waiting'), T('When a visitor raises a concern, it appears here for the people who may read it.'), '');
  }

  /* ---------- the words of the pastoral care messages (Messages shows them: no words are kept in the message itself) ---------- */
  function dayOf(id) { var m = /^pc_[a-z0-9]+_(\d{8})_/.exec(id || ''); return m ? m[1].slice(0, 4) + '-' + m[1].slice(4, 6) + '-' + m[1].slice(6) : ''; }
  function iniOf(entries) { return Visits.initialsFor(entries.map(function (e) { return (e.card || {}).name || P.nameOf(e.id, e); })); }
  function note(m) {
    if (!m || m.kind !== 'visits') return null;
    var code = m.care || '', me = P.me().id, today = dayOf(m.id) || P.day(), es = (S.list('care') || []).filter(function (e) { return e.open === true; }), pick = [], gone = false;
    if (code === 'visit') pick = es.filter(function (e) { return (e.visitors || []).indexOf(me) >= 0; });
    else if (code === 'late') pick = es.filter(function (e) { return (e.visitors || []).indexOf(me) >= 0 && e.due && Visits.add(e.due, 1) === today; });
    else if (code === 'late3') pick = es.filter(function (e) { return e.due && Visits.add(e.due, 3) === today; });
    else if (code === 'record') pick = es.filter(function (e) { return (e.visitors || []).indexOf(me) >= 0 && e.plan && Visits.add(e.plan, 2) === today; });
    else if (code === 'contact' || code === 'pray') pick = es.filter(function (e) { return Visits.followUps(e).some(function (f) { return f.kind === (code === 'pray' ? 'pray' : f.kind) && (f.kind === 'contact' || f.kind === 'call' || f.kind === 'pray') && (f.day === today || Visits.add(f.day, -7) === today || Visits.add(f.day, -1) === today); }); });
    var list = iniOf(pick), needsPeople = ['visit', 'late', 'late3', 'record', 'contact', 'pray'].indexOf(code) >= 0;
    if (code === 'help' && m.on) {
      var need = V.needs && V.needs[m.on];
      if (need === undefined) { V.needs = V.needs || {}; V.needs[m.on] = null; S.careGet('careNeeds/' + m.on).then(function (n) { V.needs[m.on] = n || false; H.render(); }); }
      if (need) list = [Visits.initials((need.to || {}).name || '')].filter(Boolean); gone = need === false || !!(need && need.done);
    }
    if (needsPeople && !pick.length && !list.length && (code !== 'visit')) gone = true;   // its entry is closed, or nobody is left to visit
    var s = Visits.sentence(code, list), text = s.text ? T(s.text, { list: s.list }) : T('A message about pastoral care');
    var link = ['ack', 'done', 'clist', 'ccheck'].indexOf(code) >= 0 ? (code === 'ccheck' || code === 'clist' ? '#/settings' : '') : '#/visits';
    var open = !link || gone ? '' : link === '#/settings' ? '<a class="btn small" href="#/settings">' + esc(T('Open Settings')) + '</a>' : H.can('visits.record') || H.can('visits.list') ? '<a class="btn small" href="#/visits">' + esc(T('Open Pastoral care')) + '</a>' : '';
    return { title: T('Pastoral care'), body: gone ? text + ' ' + T('This is no longer needed.') : text, open: open };
  }

  var actions = {
    timeline: function (el) { load(el.dataset.id, 3); },
    earlier: function (el) { var st = V.careOf[el.dataset.id]; load(el.dataset.id, (st && st.months || 3) < 12 ? 12 : 36); },
    addthis: function (el) { VisitsList.actions.addpick({ dataset: { id: el.dataset.id } }); },
    count: function (el) {
      var e = P.entry(el.dataset.pid), v = ((V.careOf[el.dataset.pid] || {}).visits || []).filter(function (x) { return x.id === el.dataset.id; })[0]; if (!e || !v) return;
      var isMin = (S.ministers() || []).some(function (x) { return (x.id || x) === v.createdBy; }), ch = Visits.afterVisit(e, v, S.settings() || {}, isMin); if (!ch) return;
      S.careSave(e.id, ch, 'visit counted').then(function () { H.toast(T('Counted as the last visit.')); H.render(); }, P.fail);
    },
    voidask: function (el) { voidDialog(el.dataset.id); },
    voidgo: function (el) {
      var why = document.getElementById('v-why').value.trim(); if (!why) { H.toast(T('Please say why.'), true); return; }
      S.visitVoid(el.dataset.id, why).then(function () { H.closeModal(); H.toast(T('Marked as a mistake.')); Object.keys(V.careOf).forEach(function (k) { var st = V.careOf[k]; (st.visits || []).forEach(function (v) { if (v.id === el.dataset.id) v.void = { why: why, by: P.me().id }; }); }); H.render(); }, P.fail);
    },
    unvoid: function (el) { S.visitUnvoid(el.dataset.id).then(function () { H.toast(T('Put back.')); Object.keys(V.careOf).forEach(function (k) { (V.careOf[k].visits || []).forEach(function (v) { if (v.id === el.dataset.id) delete v.void; }); }); H.render(); }, P.fail); },
    unwell: function () { V.unwell = null; unwellDialog(); },
    unwellclear: function () { V.unwell.pid = ''; unwellDialog(); },
    unwellpick: function (el) { V.unwell.pid = el.dataset.id; unwellDialog(); },
    unwellset: function (el) { V.unwell[el.dataset.k] = V.unwell[el.dataset.k] === el.dataset.v ? '' : el.dataset.v; var s = V.unwell; unwellDialog(); V.unwell = s; },
    unwellsend: unwellSend,
    flagopen: function (el) {
      var id = el.dataset.id, minister = el.dataset.kind === 'minister'; V.opened = V.opened || {}; V.opened[id] = { loading: true }; H.render();
      // A concern about a minister is opened through careGet only (never careOpen, which writes an audit line with the contact's name)
      S.careGet('visitNotes/' + id + (minister ? '_m' : '_c')).then(function (n) { V.opened[id] = { text: n && n.text || '' }; H.render(); });
    },
    flagdone: function (el) { S.flagDone(el.dataset.id).then(function () { P.say(T('Saved.')); H.render(); }, P.fail); }
  };
  if (typeof document !== 'undefined') document.addEventListener('input', function (ev) { var t = ev.target; if (t && t.dataset && t.dataset.uw && V.unwell) V.unwell[t.dataset.uw] = t.value; });
  window.VisitsUI = { personPanel: personPanel, mePanel: unwellCard, homeCard: unwellCard, note: note, flagsOf: flagsOf, concernsPage: concernsPage, actions: actions };
})();
