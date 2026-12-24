/* Church & Trellis – Pastoral care and visits: the pieces the screens share (js/mod-visits.js, js/visits/*.js).
 * Nothing here decides who may see what: ask Hub.can('visits.…') about a page and Visits.* about a record (js/visits.js).
 * Words: js/i18n/visits.js. Look: css/visits.css. The rules of the data are in docs/PASTORAL-VISITS-PLAN.md. */
var VisitsParts = (function () {
  'use strict';
  var H = Hub, S = Store, T = I18n.t, esc = H.esc;
  var IC = {
    heart: 'M12 20S3 14 3 8.500A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 9 1.500C21 14 12 20 12 20z', plus: 'M12 5v14M5 12h14', check: 'M20 6 9 17l-5-5',
    clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2', alert: 'M12 3 2 20h20zM12 10v4M12 17h.01', shield: 'M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z',
    home: 'M3 11l9-8 9 8M5 10v10h14V10', hospital: 'M4 21V6l8-3 8 3v15M9 12h6M12 9v6', phone: 'M6 3h4l2 5-2.500 1.500a11 11 0 0 0 5 5L16 12l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2',
    church: 'M12 2v5M10 4.500h4M5 21V12l7-5 7 5v9zM10 21v-5h4v5', pin: 'M12 21s7-6.500 7-12a7 7 0 0 0-14 0c0 5.500 7 12 7 12zM12 11.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
    user: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1-4 4-6 8-6s7 2 8 6', lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    cal: 'M8 3v4M16 3v4M3 9h18M5 5h14v16H5z', meal: 'M7 3v6a2 2 0 0 0 4 0V3M9 11v10M17 21V3c-2.500 1.500-3 4-3 7h3', lift: 'M3 16l1.500-5a2 2 0 0 1 1.900-1.500h11.200a2 2 0 0 1 1.900 1.500L21 16M3 16h18v3H3zM7 19v2M17 19v2', errand: 'M6 8h12l1 12H5zM9 8V6a3 3 0 0 1 6 0v2', cup: 'M7 4h10v4a5 5 0 0 1-10 0zM12 13v6M8 21h8', ok: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12l3 3 5-6', quiet: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 8v5M12 16h.01'
  };
  var V = { draft: null, board: { open: {} }, refOpen: {}, undo: null, careOf: {}, tab: '' };   // what the screens remember between redraws (never the records themselves)
  function me() { return H.user() || {}; }
  function day() { return new Date().toISOString().slice(0, 10); }
  function ico(p, n) { return H.icon(IC[p] || p, n || 18); }
  function who() { return S.careWho(); }
  function person(id) { return S.get('people', id); }
  /** A name for a person this phone may know, otherwise what the entry's own card says, otherwise "Someone". */
  function nameOf(id, entry) {
    var p = person(id); if (p) return H.name(p);
    var e = entry || S.get('care', id); return (e && e.card && e.card.name) || T('Someone');
  }
  function entry(pid) { return S.get('care', pid); }
  function openEntries() { return (S.list('care') || []).filter(function (e) { return e.open === true; }); }
  /* ---------- the words for the codes ---------- */
  function levelName(n) { return n ? T('Care level {n}', { n: n }) : T('Other'); }
  function levelWord(n) { return { 1: T('Urgent'), 2: T('Seriously ill'), 3: T('Recovering'), 4: T('Long-term housebound') }[n] || ''; }
  function whyWord(w) { return { ill: T('Unwell'), housebound: T('Housebound'), bereaved: T('Bereaved'), other: T('Other') }[w] || T('Other'); }
  function kindWord(k) {
    return { visit: T('Visit'), hospital: T('Hospital visit'), prayer: T('Prayer'), communion: T('Communion'), bereavement: T('Bereavement visit'), newcomer: T('Newcomer'),
      welfare: T('Welfare'), call: T('Phone call'), video: T('Video call') }[k] || k;
  }
  function whereWord(w) {
    return { home: T('Home'), hospital: T('Hospital'), carehome: T('Care home'), work: T('Work'), church: T('Church'), phone: T('Phone call'), video: T('Video call'), other: T('Other'), unknown: T('Not known') }[w] || T('Not known');
  }
  function needWord(k) { return { meal: T('A meal'), lift: T('A lift'), errand: T('An errand'), minister: T('A minister'), communion: T('Communion'), other: T('Something else') }[k] || k; }
  function closedWord(w) { return { recovered: T('Recovered'), moved: T('Moved away'), died: T('Died'), declined: T('Asked not to be listed'), other: T('Another reason') }[w] || w; }
  function consentWord(c) { return { none: T('Not yet asked'), person: T('Agreed by the person'), kin: T('Agreed by next of kin'), no: T('Said no') }[c] || T('Not yet asked'); }
  function consentIcon(c) { return c === 'person' || c === 'kin' ? 'ok' : c === 'no' ? 'lock' : 'quiet'; }
  /** "3 weeks ago", "today", "in 2 days" from a yyyy-mm-dd. */
  function ago(d) {
    if (!d) return '';
    var n = Math.round((Date.parse(day() + 'T00:00:00Z') - Date.parse(String(d).slice(0, 10) + 'T00:00:00Z')) / 864e5);
    if (n === 0) return T('today'); if (n === 1) return T('yesterday'); if (n === -1) return T('tomorrow');
    if (n < 0) return T('in {n} days', { n: -n });
    if (n < 14) return T('{n} days ago', { n: n }); if (n < 60) return T('{n} weeks ago', { n: Math.round(n / 7) });
    return T('{n} months ago', { n: Math.round(n / 30) });
  }
  /** What the screens say about a date that is due: its words, and whether it stands out (late = by colour AND icon). */
  function dueBit(e) {
    if (!e || !e.due) return '';
    var late = Visits.overdue(e, day(), 0);
    return '<span class="v-due' + (late ? ' late' : '') + '">' + (late ? ico('alert', 14) : ico('clock', 14)) + '<span>' + esc(late ? T('Overdue: {when}', { when: ago(e.due) }) : T('Next: {when}', { when: ago(e.due) })) + '</span></span>';
  }
  /* ---------- small building blocks ---------- */
  function empty(title, body, button) { return '<div class="v-empty"><div class="v-empty-art">' + ico('heart', 40) + '</div><h2>' + esc(title) + '</h2><p>' + esc(body) + '</p>' + (button || '') + '</div>'; }
  function field(label, inner, cls, hint) { return '<label class="field' + (cls ? ' ' + cls : '') + '">' + esc(label) + inner + (hint ? '<small class="hint">' + esc(hint) + '</small>' : '') + '</label>'; }
  function chips(name, items, cur, act) {
    return '<div class="v-chips" role="radiogroup">' + items.map(function (i) {
      return '<button type="button" class="v-chip' + (String(cur) === String(i[0]) ? ' on' : '') + '" role="radio" aria-checked="' + (String(cur) === String(i[0])) + '" data-act="' + act + '" data-k="' + name + '" data-v="' + esc(i[0]) + '">' + (i[2] ? ico(i[2], 16) : '') + '<span>' + esc(i[1]) + '</span></button>';
    }).join('') + '</div>';
  }
  /** "Who may read this?": three big gentle choices, each with one line saying who that is – never numbers, never radio buttons. */
  function privacyPick(cur, act, pastor) {
    var rows = [[1, T('Team'), pastor ? T('The pastors, the coordinator and the person’s named visitors. A Care Group leader who is also their named visitor is included.') : T('The pastors, the coordinator and the person’s named visitors.'), 'user'],
      [2, T('Leader and pastors'), T('The pastors and the leader of the person’s Care Group.'), 'shield'], [3, T('Pastors only'), T('Only the pastors. Nobody else, not even the coordinator.'), 'lock']];
    return '<div class="v-priv" role="radiogroup" aria-label="' + esc(T('Who may read this?')) + '">' + rows.map(function (r) {
      return '<button type="button" class="v-priv-opt' + (cur === r[0] ? ' on' : '') + '" role="radio" aria-checked="' + (cur === r[0]) + '" data-act="' + act + '" data-v="' + r[0] + '"><span class="v-priv-ico">' + ico(r[3], 22) + '</span><b>' + esc(r[1]) + '</b><small>' + esc(r[2]) + '</small></button>';
    }).join('') + '</div>';
  }
  /* ---------- the Undo bar for changes to the care list (pastoral care is kept out of Version history, so it has its own) ---------- */
  function bar() {
    var b = document.getElementById('v-undo');
    if (!b) { b = document.createElement('div'); b.id = 'v-undo'; b.className = 'undo-bar v-undo'; b.setAttribute('role', 'status'); b.hidden = true; document.body.appendChild(b); }
    return b;
  }
  function say(text, undo) {
    var b = bar(); clearTimeout(V.undoTimer); V.undo = undo || null;
    b.innerHTML = '<span>' + esc(text) + '</span>' + (undo ? '<button type="button" class="btn small" data-v-undo="1">' + esc(T('Undo')) + '</button>' : '') + '<button type="button" class="icon-btn ghost" data-v-undo-x="1" aria-label="' + esc(T('Close')) + '">' + H.icon(H.ICON.x, 16) + '</button>';
    b.hidden = false; V.undoTimer = setTimeout(function () { b.hidden = true; V.undo = null; }, 12000);
  }
  if (typeof document !== 'undefined') document.addEventListener('click', function (ev) {
    var t = ev.target.closest && ev.target.closest('[data-v-undo],[data-v-undo-x]'); if (!t) return;
    var b = bar(); b.hidden = true; clearTimeout(V.undoTimer);
    if (t.hasAttribute('data-v-undo') && V.undo) { var u = V.undo; V.undo = null; u().then(function () { H.toast(T('Undone.')); H.render(); }, function (e) { fail(e); if (e && e.code === 'closed') { H.render(); if (window.VisitsList && e.pid) VisitsList.closedNow(e.pid, e); } }); }
  });
  /** The plain sentence for anything that went wrong (a toast; the Add dialog shows the same words inside itself). The store's refusals
   *  that every care screen can meet are here, so the communion round and the monthly return get them without being touched:
   *  'closed' (their care was closed by someone else), 'look-failed' (the store could not look the entry up: e.cause.code says why –
   *  permission-denied is what a visitor meets when their person's care has been closed) and permission-denied. */
  function failText(e) {
    var m = e && e.message || '', code = e && e.code || '';
    if (m === 'offline') return T('This computer is shared or public, so nothing is kept on it while you are offline. Please try again when you are back online.');
    if (code === 'closed') return T('They were taken off the care list: {why}.', { why: closedWord(e.closedWhy || 'other') });
    if (code === 'look-failed') return e.cause && e.cause.code === 'permission-denied' ? T('Church & Trellis could not save that. Ask the coordinator or a pastor.') :
      T('Church & Trellis could not check the care list just now. Nothing was saved. Please try again when you are back online.');
    if (code === 'counts-failed') return T('The month’s counts could not be read, so no summary was prepared. Please try again when you are online.');
    if (code === 'moved') return T('Someone recorded a visit while you were counting. Please count again.');
    if (code === 'permission-denied') return T('Church & Trellis could not save that. Ask the coordinator or a pastor.');
    return m && !/^[a-z-]+$/.test(m) && m.length < 120 ? m : T('That did not work. Please try again.');
  }
  /** A friendly pop-up for anything that went wrong – unless the store has said so already (e.told: Store.setSettings). */
  function fail(e) { if (!(e && e.told)) H.toast(failText(e), true); }
  /** Change an entry's boxes, then offer Undo: puts the same boxes back as they were. */
  function change(pid, changes, what, said) {
    var was = entry(pid), back = {};
    if (was) Object.keys(changes).forEach(function (k) { back[k] = was[k] === undefined ? (k === 'visitors' ? [] : k === 'gid' ? '' : was[k]) : was[k]; });
    return S.careSave(pid, changes, what).then(function (e) {
      say(said || T('Saved.'), was ? function () { return S.careSave(pid, back, 'undone').catch(function (x) { if (x && x.code === 'closed') x.pid = pid; throw x; }); } : null);   // a closed refusal says whose entry, so the screen can show it
      if (e && e.unlisted && e.unlisted.length) H.toast(T('{name} isn’t on the visitors’ list yet – ask the coordinator or a pastor.', { name: e.unlisted.map(function (x) { return nameOf(x); }).join(', ') }), true);
      return e;
    }, function (e) { fail(e); throw e; });
  }
  /** The entry the phone holds once a save has landed (the phone's copy comes a moment after the database has it). */
  function whenHeld(test, ms) {
    return new Promise(function (ok) {
      var t0 = Date.now(), look = function () { if (test() || Date.now() - t0 > (ms || 6000)) ok(test()); else setTimeout(look, 100); }; look();
    });
  }
  function people() {
    return S.find('people', function (p) { return p.active !== false && !p.binnedAt && !p.mergedInto && p.category !== 'Deceased'; }).sort(function (a, b) { return H.name(a).localeCompare(H.name(b)); });
  }
  function household(pid) {
    var p = person(pid); if (!p) return [];
    var hid = p.householdId; if (!hid) return [p];
    return S.find('people', function (x) { return x.householdId === hid && x.active !== false && !x.binnedAt && !x.mergedInto; });
  }
  function cardOf(p) { var c = { name: H.name(p) }; c.ini = Visits.initials(c.name); return c; }
  return { IC: IC, V: V, me: me, day: day, ico: ico, who: who, person: person, nameOf: nameOf, entry: entry, openEntries: openEntries, levelName: levelName, levelWord: levelWord, whyWord: whyWord,
    kindWord: kindWord, whereWord: whereWord, needWord: needWord, closedWord: closedWord, consentWord: consentWord, consentIcon: consentIcon, ago: ago, dueBit: dueBit, empty: empty, field: field,
    chips: chips, privacyPick: privacyPick, say: say, fail: fail, failText: failText, change: change, whenHeld: whenHeld, people: people, household: household, cardOf: cardOf };
})();
