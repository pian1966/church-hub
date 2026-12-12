/* Church & Trellis – Pastoral care: Settings → Pastoral care (the times for each care level, the visitor load, saved places, communion assistants, the
 * prayer team's message group, "not visited in N months", the map, how long records are kept), the Designated jobs lines, the concern contacts
 * ("This list is right", changing the list) and the Home card when that list is 12 months old. Every setting saves by itself through
 * Store.setSettings; the concern contacts only through Store.careConcernSave / careConcernOk (Administrators; never someone who is also a pastor:
 * the rules refuse it). Words: js/i18n/visits.js. */
(function () {
  'use strict';
  var H = Hub, S = Store, T = I18n.t, TN = I18n.tn, esc = H.esc, P = VisitsParts, V = P.V;

  function st() { return S.settings() || {}; }
  /** An Administrator who is not also a pastor: the only person who may change the concern contacts. */
  function mayChangeContacts() { return H.can('*') && !S.careWho().pastor; }
  function names(ids) { return (ids || []).map(function (id) { return P.nameOf(id); }); }
  function put(key, value, back, said) {
    var c = {}; c[key] = value;
    return S.setSettings(c, 'Pastoral care: ' + key + ' changed').then(function () {
      P.say(said || T('Saved.'), function () { var b = {}; b[key] = back; return S.setSettings(b, 'Pastoral care: ' + key + ' put back'); });
      return P.whenHeld(function () { return JSON.stringify(st()[key]) === JSON.stringify(value); }, 2500);
    }).then(function () { H.render(); }, P.fail);
  }
  function section(title, hint, inner) { return '<section class="panel v-set"><h2>' + esc(title) + '</h2>' + (hint ? '<p class="hint">' + esc(hint) + '</p>' : '') + inner + '</section>'; }

  /* ---------- the times and the load ---------- */
  function timesPart() {
    var rows = [1, 2, 3, 4].map(function (lv) {
      var t = Visits.times(st(), lv);
      return '<div class="v-set-row"><b>' + esc(P.levelName(lv)) + ' · ' + esc(P.levelWord(lv)) + '</b>' +
        P.field(T('First contact within (days)'), '<input type="number" min="0" max="60" data-vs="times" data-lv="' + lv + '" data-k="first" value="' + esc(t.first) + '">') +
        P.field(T('Then every (days)'), '<input type="number" min="1" max="365" data-vs="times" data-lv="' + lv + '" data-k="every" value="' + esc(t.every) + '">') +
        P.field(T('A minister every (days)'), '<input type="number" min="0" max="730" data-vs="times" data-lv="' + lv + '" data-k="min" value="' + (t.min === null || t.min === undefined ? '' : esc(t.min)) + '" placeholder="' + esc(T('When asked')) + '">') + '</div>';
    }).join('');
    return section(T('How often people are visited'), T('Each care level has its own times. A minister every 0 days means at every visit; leave it empty for when asked.'), rows);
  }
  function loadPart() {
    var l = Object.assign({}, Visits.LOAD, st().careLoad || {});
    return section(T('How many people one visitor has'), T('The app warns when a visitor would have more than this. It never stops you.'),
      '<div class="two">' + P.field(T('Most people for one visitor'), '<input type="number" min="1" max="30" data-vs="load" data-k="max" value="' + esc(l.max) + '">') +
      P.field(T('Most seriously ill people for one visitor'), '<input type="number" min="0" max="10" data-vs="load" data-k="level2" value="' + esc(l.level2) + '">') + '</div>');
  }

  /* ---------- places, assistants, prayer group, months ---------- */
  function placesPart() {
    var l = (S.list('visitPlaces') || []).slice().sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); });
    return section(T('Saved places'), T('Hospitals and care homes you visit often, so Record a visit can offer them.'),
      (l.length ? '<div class="v-places">' + l.map(function (x) {
        return '<div class="v-place"><input type="text" maxlength="60" data-vs="place" data-id="' + esc(x.id) + '" value="' + esc(x.name) + '" aria-label="' + esc(T('Name of the place')) + '"><span class="tag">' + esc(x.kind === 'carehome' ? T('Care home') : T('Hospital')) + '</span>' +
          H.menu('⋯', ['<button class="menu-danger" data-act="visits:placeoff" data-id="' + esc(x.id) + '">' + H.icon(H.ICON.trash, 16) + esc(T('Remove this place')) + '</button>'], 'row-menu', T('Remove {name}', { name: x.name })) + '</div>';
      }).join('') + '</div>' : '') +
      '<div class="v-place-add"><input type="text" id="vs-place" maxlength="60" placeholder="' + esc(T('Name of a hospital or care home')) + '"><select id="vs-placekind" data-plain><option value="hospital">' + esc(T('Hospital')) + '</option><option value="carehome">' + esc(T('Care home')) + '</option></select>' +
      '<button type="button" class="btn" data-act="visits:placeadd">' + P.ico('plus', 16) + esc(T('Add')) + '</button></div>');
  }
  function assistantsPart() {
    var ids = st().communionIds || [], have = {}; ids.forEach(function (x) { have[x] = 1; });
    return section(T('Communion assistants'), T('They see only the communion round, and can tick off who has taken communion.'),
      (ids.length ? '<div class="v-tags">' + ids.map(function (id) { return '<span class="tag">' + esc(P.nameOf(id)) + ' <button type="button" class="link" data-act="visits:commoff" data-id="' + esc(id) + '" aria-label="' + esc(T('Take {name} off', { name: P.nameOf(id) })) + '">×</button></span>'; }).join('') + '</div>' : '<p class="hint">' + esc(T('Nobody yet.')) + '</p>') +
      (ids.length < 20 ? CareUI.finder('vcomm', P.people().filter(function (p) { return !have[p.id]; }), 'visits:commadd', {}, null, T('Type part of their name'), { keep: false }) : ''));
  }
  function prayPart() {
    var gs = S.list('msgGroups') || [], cur = st().carePrayGroup || '';
    return section(T('The prayer team'), T('When someone has agreed, Tell the prayer team sends the agreed wording to this group in Messages.'),
      P.field(T('Message group'), '<select data-vs="pray" data-plain><option value="">' + esc(T('None chosen')) + '</option>' + gs.map(function (g) { return '<option value="' + esc(g.id) + '"' + (g.id === cur ? ' selected' : '') + '>' + esc(g.name || g.id) + '</option>'; }).join('') + '</select>'));
  }
  function otherPart() {
    var s = st(), map = s.visitsMap || 'on';
    return section(T('Other settings'), '', P.field(T('“Not visited in a while” after (months)'), '<input type="number" min="1" max="36" data-vs="months" value="' + esc(s.visitsMonths || 6) + '">', '', T('The church’s own list of households nobody has visited for this long.')) +
      '<div class="field"><span>' + esc(T('The map')) + '</span>' + P.chips('map', [['on', T('Show places')], ['area', T('Area only')], ['off', T('No map')]], map, 'visits:setmap') + '<small class="hint">' + esc(T('Area only shows a spot about a kilometre away, never the house.')) + '</small></div>' +
      P.field(T('Keep records for (months, up to 60)'), '<input type="number" min="6" max="60" data-vs="keep" value="' + esc(s.visitsKeep || 60) + '">', '', T('After this, closed entries, their visits and notes are deleted. Anything kept for safeguarding stays until a pastor lets it go.')));
  }

  /* ---------- Designated jobs and the concern contacts ---------- */
  function jobsPart() {
    var s = st(), line = function (label, ids) { return '<div class="v-job"><b>' + esc(label) + '</b><span>' + (ids && ids.length ? esc(names(ids).join(', ')) : '<i>' + esc(T('Nobody chosen')) + '</i>') + '</span></div>'; };
    return section(T('Who does what'), T('These are chosen under Access and roles → Designated jobs.'),
      line(T('Pastoral care coordinator and deputy'), s.careCoordIds) + line(T('Pastoral visitors'), (s.carers || {}).visits) + line(T('Secretary'), s.secretaryIds) +
      '<p><a class="btn small" href="#/settings/access">' + esc(T('Open Designated jobs')) + '</a></p>');
  }
  function confirmedWord() {
    var ok = st().careConcernOk, on = ok && ok.on ? String(ok.on) : '';
    return on.length === 8 ? T('The list was last checked on {d}.', { d: H.fmt(on.slice(0, 4) + '-' + on.slice(4, 6) + '-' + on.slice(6), true) }) : T('The list has not been checked yet.');
  }
  function contactsPart() {
    var ids = st().careConcernIds || [], can = mayChangeContacts(), pastorAdmin = H.can('*') && S.careWho().pastor;
    return section(T('The concern contacts'), T('They are the only people who read a concern about a minister. No minister sees it.'),
      '<div class="v-job"><b>' + esc(T('Now')) + '</b><span>' + (ids.length ? esc(names(ids).join(', ')) : '<i>' + esc(T('Nobody chosen')) + '</i>') + '</span></div><p class="hint">' + esc(confirmedWord()) + '</p>' +
      (can ? '<div class="btns"><button type="button" class="btn primary" data-act="visits:ccok">' + P.ico('check', 16) + esc(T('This list is right')) + '</button><button type="button" class="btn" data-act="visits:ccchange">' + esc(T('Change the list')) + '</button></div>' :
        pastorAdmin ? '<p class="note info">' + esc(T('You are an Administrator and a minister, so you cannot change this list: no minister may. A church whose only Administrator is a minister needs a second Administrator for this.')) + '</p>' :
        '<p class="hint">' + esc(T('Only an Administrator who is not a minister can change this list.')) + '</p>'));
  }
  function ccDialog() {
    var cc = V.cc || (V.cc = (st().careConcernIds || []).slice()), have = {}; cc.forEach(function (x) { have[x] = 1; });
    var html = H.dialogHead(T('Change the concern contacts'), T('Up to five people. Usually both churchwardens, the Council chair (unless the chair is a minister) and the safeguarding officer.')) + '<div class="dlg-body">' +
      (cc.length ? '<div class="v-tags">' + cc.map(function (id) { return '<span class="tag">' + esc(P.nameOf(id)) + ' <button type="button" class="link" data-act="visits:ccoff" data-id="' + esc(id) + '" aria-label="' + esc(T('Take {name} off', { name: P.nameOf(id) })) + '">×</button></span>'; }).join('') + '</div>' : '') +
      (cc.length < 5 ? CareUI.finder('vcc', P.people().filter(function (p) { return !have[p.id] && p.appRole !== 'pastor'; }), 'visits:ccadd', {}, null, T('Type part of their name'), { keep: false }) : '') +
      (V.ccAsk ? '<p class="note warn">' + P.ico('alert', 16) + ' ' + esc(T('Everyone on the old and the new list will be told. Go ahead?')) + '</p>' : '') + '</div>' +
      '<div class="dlg-foot"><button type="button" class="btn" data-act="visits:ccclose">' + esc(T('Cancel')) + '</button><button type="button" class="btn primary" data-act="' + (V.ccAsk ? 'visits:ccgo' : 'visits:ccsave') + '">' + esc(V.ccAsk ? T('Go ahead') : T('Save the list')) + '</button></div>';
    H.modal(html, T('Change the concern contacts'));
  }

  function page() {
    return '<div class="v-settings">' + jobsPart() + contactsPart() + timesPart() + loadPart() + placesPart() + assistantsPart() + prayPart() + otherPart() + '</div>';
  }

  /* ---------- the Home card, 12 months on ---------- */
  function checkDue() { var s = st(); return !!Visits.concernCheckDue(s.careConcernOk, s.careConcernIds, Date.now()); }
  function homeCard() {
    if (!H.isOn('visits') || !(H.can('*') || S.careWho().pastor) || !(st().careConcernIds || []).length || !checkDue()) return '';
    var can = mayChangeContacts();
    return '<section class="panel v-concern-card"><h2>' + P.ico('shield', 20) + ' ' + esc(T('Is the list of concern contacts still right?')) + '</h2><p>' + esc(names(st().careConcernIds).join(', ')) + '</p>' +
      (can ? '<div class="btns"><button type="button" class="btn primary" data-act="visits:ccok">' + esc(T('This list is right')) + '</button><button type="button" class="btn" data-act="visits:ccchange">' + esc(T('Change the list')) + '</button></div>' :
        '<p class="hint">' + esc(T('Please tell an Administrator if it is not.')) + '</p>') + '</section>';
  }

  var actions = {
    setmap: function (el) { put('visitsMap', el.dataset.v, st().visitsMap || 'on'); },
    // Removed at once, with Undo (the same id comes back, so entries and visits that named it find it again)
    placeoff: function (el) {
      var id = el.dataset.id, using = P.openEntries().filter(function (e) { return e.place === id; }).length;
      S.placeRemove(id).then(function (was) {
        P.say(using ? TN('Removed. {n} person on the care list was there: their entry now says Not listed.', 'Removed. {n} people on the care list were there: their entries now say Not listed.', using) : T('Removed.'),
          was ? function () { return S.placeSave(Object.assign({}, was, { id: id })); } : null);
        return P.whenHeld(function () { return !S.get('visitPlaces', id); }, 2500);
      }).then(function () { H.render(); }, P.fail);
    },
    placeadd: function () {
      var n = document.getElementById('vs-place'), k = document.getElementById('vs-placekind'); if (!n || !n.value.trim()) return;
      S.placeSave({ name: n.value.trim().slice(0, 60), kind: k.value }).then(function () { P.say(T('Added.')); return P.whenHeld(function () { return (S.list('visitPlaces') || []).some(function (x) { return x.name === n.value.trim().slice(0, 60); }); }, 2500); }).then(function () { H.render(); }, P.fail);
    },
    commadd: function (el) { var l = (st().communionIds || []).concat([el.dataset.id]); put('communionIds', l, st().communionIds || [], T('{name} can use the communion round.', { name: P.nameOf(el.dataset.id) })); },
    commoff: function (el) { put('communionIds', (st().communionIds || []).filter(function (x) { return x !== el.dataset.id; }), st().communionIds || [], T('Saved.')); },
    ccok: function () { S.careConcernOk().then(function () { P.say(T('Thank you. The list is marked as right.')); return P.whenHeld(function () { return !checkDue(); }, 2500); }).then(function () { H.render(); }, P.fail); },
    ccchange: function () { V.cc = (st().careConcernIds || []).slice(); V.ccAsk = false; ccDialog(); },
    ccadd: function (el) { V.cc = V.cc || []; if (V.cc.length < 5 && V.cc.indexOf(el.dataset.id) < 0) V.cc.push(el.dataset.id); V.ccAsk = false; ccDialog(); },
    ccoff: function (el) { V.cc = (V.cc || []).filter(function (x) { return x !== el.dataset.id; }); V.ccAsk = false; ccDialog(); },
    ccsave: function () { V.ccAsk = true; ccDialog(); },
    ccclose: function () { V.cc = null; V.ccAsk = false; H.closeModal(); },
    ccgo: function () {
      var l = (V.cc || []).slice(); S.careConcernSave(l).then(function () { V.cc = null; V.ccAsk = false; H.closeModal(); H.toast(T('The concern contacts have been saved and told.')); return P.whenHeld(function () { return JSON.stringify(st().careConcernIds || []) === JSON.stringify(l); }, 3000); }).then(function () { H.render(); }, P.fail);
    }
  };
  if (typeof document !== 'undefined') document.addEventListener('change', function (ev) {
    var t = ev.target, k = t && t.getAttribute && t.getAttribute('data-vs'); if (!k || !t.closest || !t.closest('.v-settings')) return;
    var s = st(), n = Number(t.value);
    if (k === 'times') {
      var lv = t.getAttribute('data-lv'), key = t.getAttribute('data-k'), all = JSON.parse(JSON.stringify(s.careTimes || {})), cur = Visits.times(s, Number(lv)), was = s.careTimes || {};
      var val = t.value === '' ? (key === 'min' ? null : cur[key]) : Math.max(0, Math.round(n)); if (key === 'every' && !val) val = 1;
      all[lv] = Object.assign({}, all[lv] || {}); all[lv][key] = val; put('careTimes', all, was, T('Saved. New dates use this from now on.'));
    } else if (k === 'load') {
      var l = Object.assign({}, s.careLoad || {}); l[t.getAttribute('data-k')] = Math.max(0, Math.round(n)); if (l.max < 1) l.max = 1; put('careLoad', l, s.careLoad || {});
    } else if (k === 'place') {
      var id = t.getAttribute('data-id'), pl = S.get('visitPlaces', id); if (pl && t.value.trim()) S.placeSave({ id: id, name: t.value.trim().slice(0, 60), kind: pl.kind }).then(function () { P.say(T('Saved.')); }, P.fail);
    } else if (k === 'pray') put('carePrayGroup', t.value, s.carePrayGroup || '');
    else if (k === 'months') put('visitsMonths', Math.max(1, Math.min(36, Math.round(n) || 6)), s.visitsMonths || 6);
    else if (k === 'keep') put('visitsKeep', Math.max(6, Math.min(60, Math.round(n) || 60)), s.visitsKeep || 60);
  });
  window.VisitsSettings = { page: page, homeCard: homeCard, actions: actions, checkDue: checkDue };
})();
