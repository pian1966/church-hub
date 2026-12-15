/* Church & Trellis – Pastoral care: the care list's Team tab (the pastoral visitors: appoint, their load, trained, safeguarding check and renewal date,
 * taking a break) and Add from the paper list (the pilot's paper list typed in once). Every change goes through Store.setSettings (who the visitors
 * are), Store.careTeamSave (their private dates), Store.careSave and Store.visitSave (js/store.js); who may see this page is Hub.can('visits.list')
 * and nothing is worked out here. Words: js/i18n/visits.js. */
(function () {
  'use strict';
  var H = Hub, S = Store, T = I18n.t, TN = I18n.tn, esc = H.esc, P = VisitsParts, V = P.V;
  var STATES = [['active', 'Visiting'], ['break', 'Taking a break'], ['stepping', 'Stepping down']];

  function ids() { return ((S.settings() || {}).carers || {}).visits || []; }
  function dataOf(id) { return S.get('careTeam', id) || {}; }
  function warnWords(l) {
    var w = [];
    if (l.warn.indexOf('many') >= 0) w.push(T('Many people'));
    if (l.warn.indexOf('level2') >= 0) w.push(T('Several who are seriously ill'));
    if (l.warn.indexOf('level1') >= 0) w.push(T('Someone urgent (a minister usually visits them)'));
    return w.join(' · ');
  }
  function stateWord(s) { return { active: T('Visiting'), break: T('Taking a break'), stepping: T('Stepping down') }[s] || T('Visiting'); }

  /* ---------- the Team tab ---------- */
  function row(id) {
    var d = dataOf(id), l = VisitsList.load(id), late = d.renew && d.renew < P.day(), warn = warnWords(l);
    return '<div class="v-team-row" data-id="' + esc(id) + '">' +
      '<div class="v-team-top">' + H.avatar(P.person(id) || {}, 40) + '<span class="grow"><b>' + esc(P.nameOf(id)) + '</b><small>' + P.ico('user', 14) + esc(TN('{n} person', '{n} people', l.count)) +
      (warn ? ' · <span class="v-warn">' + P.ico('alert', 14) + esc(warn) + '</span>' : '') + '</small></span>' +
      H.menu('⋯', ['<button type="button" class="btn small" data-act="visits:teamremove" data-id="' + esc(id) + '">' + T('Take off the team') + '</button>'], 'row-menu', T('More about {name}', { name: P.nameOf(id) })) + '</div>' +
      '<div class="v-chips">' + STATES.map(function (s) {
        return '<button type="button" class="v-chip' + ((d.state || 'active') === s[0] ? ' on' : '') + '" data-act="visits:teamstate" data-id="' + esc(id) + '" data-v="' + s[0] + '"><span>' + esc(stateWord(s[0])) + '</span></button>';
      }).join('') + '</div>' +
      '<div class="v-team-dates">' +
      P.field(T('Trained on'), '<input type="date" data-vt="trained" value="' + esc(d.trained || '') + '">') +
      P.field(T('Safeguarding check done'), '<input type="date" data-vt="check" value="' + esc(d.check || '') + '">') +
      P.field(T('Check to be renewed by'), '<input type="date" data-vt="renew" value="' + esc(d.renew || '') + '">', late ? 'v-late' : '') +
      '</div>' + (late ? '<p class="v-late-note">' + P.ico('alert', 14) + ' ' + esc(T('The safeguarding check is past its renewal date.')) + '</p>' : '') + '</div>';
  }
  function teamPage() {
    var l = ids(), have = {}; l.forEach(function (x) { have[x] = 1; });
    var add = '<div class="v-team-add"><h3>' + esc(T('Add a pastoral visitor')) + '</h3>' +
      CareUI.finder('vteam', P.people().filter(function (p) { return !have[p.id]; }), 'visits:teamadd', {}, null, T('Type part of their name'), { keep: false }) + '</div>';
    if (!l.length) return P.empty(T('No pastoral visitors yet'), T('Name the people who visit on the church’s behalf. They will see only the people they are named for, and you can keep their training and safeguarding dates here.'), '') + add;
    return '<p class="hint">' + esc(T('Only you, the coordinator and the pastors see these dates. Each box saves by itself.')) + '</p><div class="v-team">' + l.map(row).join('') + '</div>' + add;
  }
  function saveDates(id, ch, said) {
    var cur = Object.assign({}, dataOf(id)); delete cur.id;
    var next = Object.assign({}, cur, ch); Object.keys(next).forEach(function (k) { if (next[k] === '' || next[k] === undefined) delete next[k]; });
    if (!next.state) next.state = 'active'; if (!next.since) next.since = P.day();
    // Store.careTeamSave changes only the boxes named ('' removes one): send the change, and Undo sends those boxes back as they were
    var send = Object.assign({}, ch), back = {};
    Object.keys(ch).forEach(function (k) { back[k] = cur[k] === undefined ? '' : cur[k]; });
    if (!cur.state && !send.state) send.state = 'active'; if (!cur.since && !send.since) send.since = P.day();
    return S.careTeamSave(id, send).then(function () {
      P.say(said || T('Saved.'), function () { return S.careTeamSave(id, back); });
      return P.whenHeld(function () { return JSON.stringify(Object.keys(next).sort().map(function (k) { return next[k]; })) === JSON.stringify(Object.keys(dataOf(id)).filter(function (k) { return k !== 'id'; }).sort().map(function (k) { return dataOf(id)[k]; })); }, 2500);
    }).then(function () { H.render(); }, P.fail);
  }
  function appoint(id) {
    var st = S.settings() || {}, list = ids().concat([id]);
    S.setSettings({ carers: Object.assign({}, st.carers || {}, { visits: list }) }, 'A pastoral visitor was appointed').then(function () {
      return S.careTeamSave(id, { since: P.day(), state: 'active' });
    }).then(function () { P.say(T('{name} is on the team.', { name: P.nameOf(id) })); return P.whenHeld(function () { return ids().indexOf(id) >= 0; }, 2500); }).then(function () { H.render(); }, P.fail);
  }
  function remove(id) {
    var st = S.settings() || {}, list = ids().filter(function (x) { return x !== id; });
    S.setSettings({ carers: Object.assign({}, st.carers || {}, { visits: list }) }, 'A pastoral visitor was taken off the team').then(function () {
      P.say(T('{name} is off the team.', { name: P.nameOf(id) }), function () { return S.setSettings({ carers: Object.assign({}, S.settings().carers || {}, { visits: ids().concat([id]) }) }, 'A pastoral visitor was put back'); });
      return P.whenHeld(function () { return ids().indexOf(id) < 0; }, 2500);
    }).then(function () { H.render(); }, P.fail);
  }

  /* ---------- Add from the paper list ---------- */
  var LV = [['1', 'Care level 1'], ['2', 'Care level 2'], ['3', 'Care level 3'], ['4', 'Care level 4'], ['b', 'Bereaved'], ['o', 'Other']];
  var WH = [['home', 'Home'], ['hospital', 'Hospital'], ['carehome', 'Care home'], ['phone', 'Phone call'], ['other', 'Other']];
  var CO = [['none', 'Not yet asked'], ['person', 'Agreed by the person'], ['kin', 'Agreed by next of kin']];
  function sel(i, k, items, cur, label) {
    return P.field(label, '<select data-vp="' + k + '" data-i="' + i + '" data-plain>' + items.map(function (x) { return '<option value="' + esc(x[0]) + '"' + (String(cur) === String(x[0]) ? ' selected' : '') + '>' + esc(T(x[1])) + '</option>'; }).join('') + '</select>');
  }
  function paperDialog() {
    var rows = V.paper || (V.paper = []), have = {}; P.openEntries().forEach(function (e) { have[e.id] = 1; }); rows.forEach(function (r) { have[r.pid] = 1; });
    var team = [['', 'Nobody yet']].concat(ids().map(function (id) { return [id, P.nameOf(id)]; }));
    var html = H.dialogHead(T('Add from the paper list'), T('Type in the people from your paper list once. Each row becomes someone on the care list.')) + '<div class="dlg-body v-paper">' +
      rows.map(function (r, i) {
        return '<div class="v-paper-row"><div class="v-person">' + H.avatar(P.person(r.pid) || {}, 32) + '<b>' + esc(P.nameOf(r.pid)) + '</b><button type="button" class="link" data-act="visits:paperdrop" data-i="' + i + '">' + T('Remove') + '</button></div>' +
        '<div class="v-paper-grid">' + sel(i, 'level', LV, r.level, T('How are they?')) + sel(i, 'where', WH, r.where, T('Where are they?')) +
        P.field(T('Visitor'), '<select data-vp="visitor" data-i="' + i + '" data-plain>' + team.map(function (x) { return '<option value="' + esc(x[0]) + '"' + (r.visitor === x[0] ? ' selected' : '') + '>' + esc(x[0] ? x[1] : T(x[1])) + '</option>'; }).join('') + '</select>') +
        sel(i, 'consent', CO, r.consent, T('Do they agree to be on the list?')) +
        P.field(T('Last visited'), '<input type="date" data-vp="last" data-i="' + i + '" value="' + esc(r.last || '') + '" max="' + P.day() + '">') + '</div></div>';
      }).join('') +
      '<h3 class="v-sub">' + esc(T('Add a person')) + '</h3>' + CareUI.finder('vpaper', P.people().filter(function (p) { return !have[p.id]; }), 'visits:paperpick', {}, null, T('Type part of their name'), { keep: false }) + '</div>' +
      '<div class="dlg-foot"><button type="button" class="btn" data-act="hub:close">' + T('Cancel') + '</button>' +
      (rows.length ? '<button type="button" class="btn primary" data-act="visits:papergo">' + P.ico('plus', 18) + esc(TN('Add {n} person to the care list', 'Add {n} people to the care list', rows.length)) + '</button>' : '') + '</div>';
    H.modal(html, T('Add from the paper list'), true);
  }
  function paperGo() {
    var rows = (V.paper || []).slice(); if (!rows.length) return; var me = P.me().id, done = 0;
    var chain = rows.reduce(function (p, r) {
      return p.then(function () {
        var lv = r.level, data = { level: /^[1-4]$/.test(lv) ? Number(lv) : 0, why: lv === '4' ? 'housebound' : lv === 'b' ? 'bereaved' : lv === 'o' ? 'other' : 'ill', where: r.where || 'home', card: P.cardOf(P.person(r.pid) || { firstName: P.nameOf(r.pid) }) };
        if (r.visitor) data.visitors = [r.visitor];
        if (r.consent === 'person' || r.consent === 'kin') Object.assign(data, { consent: r.consent, consentOn: P.day(), consentBy: me });
        return S.careSave(r.pid, data, 'added from the paper list', { add: true }).then(function () {
          done++;
          if (r.last) return S.visitSave({ pid: r.pid, day: r.last, kind: r.where === 'hospital' ? 'hospital' : 'visit', where: r.where || 'home', paper: true }, null, null);
        });
      });
    }, Promise.resolve());
    chain.then(function () { V.paper = null; H.closeModal(); H.toast(TN('{n} person is on the care list.', '{n} people are on the care list.', done)); return P.whenHeld(function () { return rows.every(function (r) { return !!P.entry(r.pid); }); }, 4000); })
      .then(function () { H.render(); }, function (e) { H.render(); P.fail(e); });
  }

  var actions = {
    teamadd: function (el) { appoint(el.dataset.id); },
    teamremove: function (el) { if (H.confirmBtn(el, T('Click again: take off the team'))) remove(el.dataset.id); },
    teamstate: function (el) { saveDates(el.dataset.id, { state: el.dataset.v }, T('Saved.')); },
    paper: function () { V.paper = V.paper || []; paperDialog(); },
    paperpick: function (el) { V.paper = V.paper || []; V.paper.push({ pid: el.dataset.id, level: '3', where: 'home', visitor: '', consent: 'none', last: '' }); paperDialog(); },
    paperdrop: function (el) { (V.paper || []).splice(Number(el.dataset.i), 1); paperDialog(); },
    papergo: paperGo
  };
  if (typeof document !== 'undefined') document.addEventListener('change', function (ev) {
    var t = ev.target; if (!t || !t.closest) return;
    var row2 = t.closest('.v-team-row');
    if (row2 && t.hasAttribute('data-vt')) { var c = {}; c[t.getAttribute('data-vt')] = t.value; saveDates(row2.dataset.id, c, T('Saved.')); return; }
    if (t.hasAttribute('data-vp') && V.paper) { var r = V.paper[Number(t.getAttribute('data-i'))]; if (r) r[t.getAttribute('data-vp')] = t.value; }
  });
  window.VisitsTeam = { teamPage: teamPage, actions: actions, ids: ids };
})();
