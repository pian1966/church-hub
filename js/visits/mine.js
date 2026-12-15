/* Church & Trellis – Pastoral care: My people (each pastoral visitor: who is due, I visited, I plan to go on…, their own load, the monthly return) and
 * My group (a Care Group leader: each person in the group, when they were last visited, one tap I visited). The phone holds only the entries this
 * person may see (js/store.js), so nothing here works out who may see whom; a visit is saved by Store.visitSave, a plan by Store.careSave, the
 * return by Store.careReturnSave. Words: js/i18n/visits.js. */
(function () {
  'use strict';
  var H = Hub, S = Store, T = I18n.t, TN = I18n.tn, esc = H.esc, P = VisitsParts, V = P.V;

  function myIds() { return S.careWho().ids || []; }
  function mine() { var ids = myIds(); return P.openEntries().filter(function (e) { return (e.visitors || []).some(function (v) { return ids.indexOf(v) >= 0; }); }); }
  function needsOf(pid) { return (S.list('careNeeds') || []).filter(function (n) { return n.pid === pid && !n.done; }); }
  function monthName(ym) { try { return new Date(ym + '-01T00:00:00Z').toLocaleDateString(I18n.get(), { month: 'long', year: 'numeric', timeZone: 'UTC' }); } catch (x) { return ym; } }
  function kindFor(e) { return e && e.where === 'hospital' ? 'hospital' : 'visit'; }
  function sortDue(l) { return l.slice().sort(function (a, b) { return (a.due || '9') < (b.due || '9') ? -1 : (a.due || '9') > (b.due || '9') ? 1 : 0; }); }

  /** One quick visit, with no note (the Record a visit screen is for a note): the entry's next date moves on by itself. */
  function visited(pid) {
    var e = P.entry(pid);
    return S.visitSave({ pid: pid, day: P.day(), kind: kindFor(e), where: (e && e.where) || 'home' }, null, null).then(function () {
      H.toast(T('Visit recorded.')); return P.whenHeld(function () { var x = P.entry(pid); return !e || (x && x.last === P.day()) || !x; }, 3000);
    }).then(function () { H.render(); }, P.fail);
  }

  /* ---------- My people ---------- */
  function card(e) {
    var needs = needsOf(e.id), late = needs.some(function (n) { return n.by && n.by < P.day(); }), name = P.nameOf(e.id, e), phone = e.card && e.card.phone;
    return '<div class="v-card v-mine" data-id="' + esc(e.id) + '">' +
      '<span class="v-card-top">' + H.avatar(P.person(e.id) || { firstName: name }, 40) + '<span class="grow"><b>' + esc(name) + '</b><small>' + P.ico(e.where === 'hospital' ? 'hospital' : 'home', 14) + esc(P.whereWord(e.where || 'home')) + (e.ward ? ' · ' + esc(e.ward) : '') + '</small></span></span>' +
      (e.card && e.card.addr ? '<span class="v-card-line">' + P.ico('pin', 14) + '<span>' + esc(e.card.addr) + '</span></span>' : '') +
      (phone ? '<span class="v-card-line">' + P.ico('phone', 14) + '<a href="tel:' + esc(phone) + '">' + esc(phone) + '</a></span>' : '') +
      '<span class="v-card-line">' + (e.last ? P.ico('check', 14) + '<span>' + esc(T('Last visited {when}', { when: P.ago(e.last) })) + '</span>' : P.ico('quiet', 14) + '<span>' + esc(T('Not visited yet')) + '</span>') + '</span>' +
      '<span class="v-card-line">' + (P.dueBit(e) || '') + '</span>' +
      (needs.length ? '<span class="v-card-line' + (late ? ' late' : '') + '">' + P.ico(late ? 'alert' : 'plus', 14) + '<span>' + esc(needs.map(function (n) { return P.needWord(n.kind); }).join(', ')) + '</span></span>' : '') +
      '<span class="v-mine-plan"><label>' + esc(T('I plan to go on…')) + '<input type="date" data-vm="plan" value="' + esc(e.plan || '') + '" min="' + P.day() + '"></label></span>' +
      '<span class="v-mine-btns"><button type="button" class="btn primary small" data-act="visits:visited" data-id="' + esc(e.id) + '">' + P.ico('check', 16) + esc(T('I visited')) + '</button>' +
      '<button type="button" class="btn small" data-act="visits:recordfor" data-id="' + esc(e.id) + '">' + esc(T('Add a note')) + '</button></span></div>';
  }
  function loadLine() {
    var me = P.me().id, l = VisitsList.load(me), w = [];
    if (l.warn.indexOf('many') >= 0) w.push(T('That is a lot of people. Please tell the coordinator if it is too much.'));
    if (l.warn.indexOf('level2') >= 0) w.push(T('Several of them are seriously ill.'));
    return '<p class="v-load">' + P.ico('user', 14) + ' ' + esc(TN('You visit {n} person', 'You visit {n} people', l.count)) + (w.length ? ' · <span class="v-warn">' + esc(w.join(' ')) + '</span>' : '') + '</p>';
  }
  function returnBar() {
    var ym = P.day().slice(0, 7), r = S.get('careReturns', ym + '_' + P.me().id);
    return '<div class="v-return-bar">' + P.ico(r ? 'ok' : 'cal', 22) + '<div class="grow"><b>' + esc(T('Your monthly return for {month}', { month: monthName(ym) })) + '</b><small>' + esc(r ? T('Sent. You can change it any time this month.') : T('A few quick questions, by the 5th. Your visits and calls are filled in for you.')) + '</small></div>' +
      '<button type="button" class="btn' + (r ? '' : ' primary') + '" data-act="visits:return">' + esc(r ? T('Look again') : T('Fill it in')) + '</button></div>';
  }
  function myPage() {
    var es = sortDue(mine()), soon = Visits.add(P.day(), 7);
    if (!es.length) return returnBar() + P.empty(T('Nobody is on your list yet'), T('When the coordinator names you as someone’s visitor, they appear here with when to go and what they need.'), '');
    var due = es.filter(function (e) { return !e.due || e.due <= soon; }), rest = es.filter(function (e) { return e.due && e.due > soon; });
    return returnBar() + loadLine() +
      (due.length ? '<section class="v-group"><h2>' + esc(T('To visit this week')) + ' <span class="v-count">' + due.length + '</span></h2><div class="v-cards">' + due.map(card).join('') + '</div></section>' : '') +
      (rest.length ? '<section class="v-group"><h2>' + esc(T('Later')) + ' <span class="v-count">' + rest.length + '</span></h2><div class="v-cards">' + rest.map(card).join('') + '</div></section>' : '');
  }

  /* ---------- the monthly return ---------- */
  /** The return as saved, or a new one. A new one's visits and calls start from Store.careMyCounts (fillCounts): the phone holds no list of visits. */
  function returnOf() {
    var ym = P.day().slice(0, 7), was = S.get('careReturns', ym + '_' + P.me().id);
    var d = Object.assign({ visits: 0, calls: 0, worse: [], off: [], unmet: '', worseText: '', me: 'well', meText: '' }, was || {});   // a box never saved (only changes are) starts empty
    delete d.id; delete d.at; return d;
  }
  /** Fill in the two counts from the visits this person recorded this month (they stay editable). force: the visitor asked ("Count again"),
   *  so both are replaced; otherwise only a new return's boxes the visitor has not typed in. Changes the boxes in place (no redraw). */
  function fillCounts(force) {
    var ym = P.day().slice(0, 7), saved = !!S.get('careReturns', ym + '_' + P.me().id);
    if (!force && saved) { V.retCount = 'saved'; return Promise.resolve(); }
    V.retCount = 'counting'; countLine();
    return S.careMyCounts(ym).then(function (c) {
      if (!V.ret) return;
      var moved = false;
      ['visits', 'calls'].forEach(function (k) {
        if (!force && (V.retTyped || {})[k]) return;
        if (Number(V.ret[k]) !== c[k]) moved = true;
        V.ret[k] = c[k]; var box = document.querySelector('[data-vr="' + k + '"]'); if (box) box.value = c[k];
      });
      V.retCount = 'done'; countLine();
      if (force && moved) retSave();
    }, function () { V.retCount = 'failed'; countLine(); });
  }
  function countWords() {
    return { counting: T('Counting your visits…'), done: T('Counted from the visits you recorded this month. Change them if they are not right.'),
      failed: T('Your visits could not be counted just now. Please type them in.'), saved: T('As you sent them. Count again if you have recorded more visits since.') }[V.retCount] || '';
  }
  function countLine() { var el = document.getElementById('v-ret-count'); if (el) el.textContent = countWords(); }
  function pickPeople(key, cur) {
    var es = mine(); if (!es.length) return '<p class="hint">' + esc(T('Nobody on your list.')) + '</p>';
    return '<div class="v-chips">' + es.map(function (e) {
      var on = (cur || []).indexOf(e.id) >= 0;
      return '<button type="button" class="v-chip' + (on ? ' on' : '') + '" role="checkbox" aria-checked="' + on + '" data-act="visits:retpick" data-k="' + key + '" data-id="' + esc(e.id) + '"><span>' + esc(P.nameOf(e.id, e)) + '</span></button>';
    }).join('') + '</div>';
  }
  function returnDialog() {
    var d = V.ret || (V.ret = returnOf()), ym = P.day().slice(0, 7);
    H.modal(H.dialogHead(T('Your monthly return for {month}', { month: monthName(ym) }), T('It saves by itself. Please leave out names and medical details.')) + '<div class="dlg-body v-return">' +
      '<div class="two">' + P.field(T('Visits this month'), '<input type="number" min="0" max="999" data-vr="visits" value="' + esc(d.visits) + '">') + P.field(T('Phone and video calls'), '<input type="number" min="0" max="999" data-vr="calls" value="' + esc(d.calls) + '">') + '</div>' +
      '<p class="v-ret-count"><small class="hint" id="v-ret-count" aria-live="polite">' + esc(countWords()) + '</small> <button type="button" class="link" data-act="visits:retcount">' + esc(T('Count again')) + '</button></p>' +
      '<div class="field"><span>' + esc(T('Is anyone getting worse?')) + '</span>' + pickPeople('worse', d.worse) + '</div>' +
      '<div class="field"><span>' + esc(T('Is anyone ready to come off the list?')) + '</span>' + pickPeople('off', d.off) + '</div>' +
      P.field(T('Is any need not being met?'), '<textarea rows="2" maxlength="300" data-vr="unmet">' + esc(d.unmet || '') + '</textarea>') +
      '<div class="field"><span>' + esc(T('How are you doing?')) + '</span>' + P.chips('me', [['well', T('Well'), 'ok'], ['tired', T('Tired'), 'quiet'], ['break', T('I need a break'), 'clock']], d.me || 'well', 'visits:retme') + '</div>' +
      P.field(T('Anything you would like to say'), '<textarea rows="2" maxlength="300" data-vr="meText">' + esc(d.meText || '') + '</textarea>') +
      '</div><div class="dlg-foot"><button type="button" class="btn primary" data-act="visits:retdone">' + esc(T('Done')) + '</button></div>', T('Your monthly return'));
  }
  var retTimer = 0;
  function retNow() {
    clearTimeout(retTimer); retTimer = 0;
    var d = Object.assign({}, V.ret); d.visits = Math.max(0, Math.min(999, Number(d.visits) || 0)); d.calls = Math.max(0, Math.min(999, Number(d.calls) || 0));
    return S.careReturnSave(d, V.retFrom).then(function () { P.say(T('Saved.')); }, function (e) { P.fail(e); throw e; });
  }
  function retSave() { clearTimeout(retTimer); retTimer = setTimeout(function () { retNow().catch(function () {}); }, 500); }

  /* ---------- My group ---------- */
  function groupsLed() { var ids = myIds(); return (S.list('careGroups') || []).filter(function (g) { return g.type !== 'life' && (g.leaderIds || []).some(function (l) { return ids.indexOf(l) >= 0; }); }); }
  function groupCard(id, g) {
    var e = P.entry(id), name = P.nameOf(id, e), late = e && e.open && Visits.overdue(e, P.day(), 0), needs = needsOf(id);
    return '<div class="v-card v-mine" data-id="' + esc(id) + '">' +
      '<span class="v-card-top">' + H.avatar(P.person(id) || { firstName: name }, 40) + '<span class="grow"><b>' + esc(name) + '</b><small>' + (e && e.open ? P.ico('heart', 14) + esc(T('On the care list')) : esc(T('Not on the care list'))) + '</small></span></span>' +
      '<span class="v-card-line">' + (e && e.last ? P.ico('check', 14) + '<span>' + esc(T('Last visited {when}', { when: P.ago(e.last) })) + '</span>' : P.ico('quiet', 14) + '<span>' + esc(T('No visit recorded yet')) + '</span>') + '</span>' +
      (late ? '<span class="v-card-line late">' + P.ico('alert', 14) + '<span>' + esc(T('Overdue: {when}', { when: P.ago(e.due) })) + '</span></span>' : '') +
      (needs.length ? '<span class="v-card-line">' + P.ico('plus', 14) + '<span>' + esc(needs.map(function (n) { return P.needWord(n.kind); }).join(', ')) + '</span></span>' : '') +
      '<span class="v-mine-btns"><button type="button" class="btn primary small" data-act="visits:visited" data-id="' + esc(id) + '">' + P.ico('check', 16) + esc(T('I visited')) + '</button></span></div>';
  }
  function groupPage() {
    var gs = groupsLed();
    if (!gs.length) return P.empty(T('You do not lead a Care Group'), T('A Care Group leader sees their group here, with when each person was last visited.'), '');
    return gs.map(function (g) {
      var ids = (g.memberIds || []).filter(function (x) { return x !== P.me().id; }), cared = ids.filter(function (x) { var e = P.entry(x); return e && e.open; });
      return '<section class="v-group"><h2>' + esc(g.name || T('Care Group')) + ' <span class="v-count">' + ids.length + '</span></h2>' +
        (cared.length ? '<p class="hint">' + esc(TN('{n} person in this group is on the care list.', '{n} people in this group are on the care list.', cared.length)) + '</p>' : '') +
        '<div class="v-cards">' + ids.map(function (x) { return groupCard(x, g); }).join('') + '</div></section>';
    }).join('');
  }

  var actions = {
    visited: function (el) { visited(el.dataset.id); },
    recordfor: function (el) { VisitsRecord.open(el.dataset.id); },
    return: function () { V.ret = returnOf(); V.retFrom = returnOf(); V.retTyped = {}; V.retCount = ''; returnDialog(); fillCounts(false); },   // retFrom: the form as it opened (only what changes from it is saved)
    retcount: function () { V.retTyped = {}; fillCounts(true); },
    // Done sends it: a new return whose counts were filled in for the visitor is saved even if nothing was typed
    retdone: function () {
      var ym = P.day().slice(0, 7), saved = !!S.get('careReturns', ym + '_' + P.me().id), wait = !!retTimer;
      if (!V.ret || (saved && !wait)) { H.closeModal(); return; }
      retNow().then(function () { H.closeModal(); return P.whenHeld(function () { return !!S.get('careReturns', ym + '_' + P.me().id); }, 2500); }).then(function () { H.render(); }, function () {});
    },
    retpick: function (el) {
      var k = el.dataset.k, id = el.dataset.id, l = (V.ret[k] || []).slice(), i = l.indexOf(id); if (i >= 0) l.splice(i, 1); else l.push(id);
      V.ret[k] = l.slice(0, 20); returnDialog(); retSave();
    },
    retme: function (el) { V.ret.me = el.dataset.v; returnDialog(); retSave(); }
  };
  if (typeof document !== 'undefined') document.addEventListener('input', function (ev) {
    var t = ev.target; if (!t || !t.getAttribute || !t.hasAttribute('data-vr') || !V.ret) return;
    if (t.tagName === 'TEXTAREA') { V.ret[t.getAttribute('data-vr')] = t.value; retSave(); }
    else { V.retTyped = V.retTyped || {}; V.retTyped[t.getAttribute('data-vr')] = true; }   // a count typed by hand is never replaced by itself
  });
  if (typeof document !== 'undefined') document.addEventListener('change', function (ev) {
    var t = ev.target; if (!t || !t.getAttribute) return;
    if (t.hasAttribute('data-vr') && V.ret) { V.ret[t.getAttribute('data-vr')] = t.value; retSave(); return; }
    if (t.getAttribute('data-vm') === 'plan' && t.closest) {
      var box = t.closest('.v-mine'), pid = box && box.dataset.id; if (!pid || !t.value) return;
      P.change(pid, { plan: t.value }, 'planned a visit', T('Saved.')).then(function () { return P.whenHeld(function () { return (P.entry(pid) || {}).plan === t.value; }, 2500); }).then(function () { H.render(); }, function () {});
    }
  });
  window.VisitsMine = { myPage: myPage, groupPage: groupPage, actions: actions, hasPeople: function () { return mine().length > 0; }, hasGroup: function () { return groupsLed().length > 0; } };
})();
