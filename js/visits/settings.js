/* Church & Trellis – Pastoral care: Settings → Pastoral care (the times for each care level, the visitor load, saved places, communion assistants, the
 * prayer team's message group, "not visited in N months", the map, how long records are kept), Who does what (the coordinator and deputy, the
 * visitors and the secretary, chosen right there), the concern contacts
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
  /** One change to the settings, shown at once (show). Resolves only when the database has taken it; when it has not, everything on the
   *  screen goes back to what is true and it is refused with e.told (the store has said why). */
  function write(change, log, holds, show) {
    var saved = S.setSettings(change, log), held = holds(); show();
    return Promise.resolve(saved).then(function () { if (!held) { var e = new Error('not saved'); e.told = true; throw e; } }).catch(function (e) { show(); throw e; });
  }
  /** One setting: "Saved." and its Undo come only once it is saved. */
  function put(key, value, back, said) {
    var one = function (v, log) { var c = {}; c[key] = v; return write(c, log, function () { return JSON.stringify(st()[key]) === JSON.stringify(v); }, H.render); };
    one(value, 'Pastoral care: ' + key + ' changed').then(function () {
      P.say(said || T('Saved.'), function () { return one(back, 'Pastoral care: ' + key + ' put back'); });
    }, P.fail);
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
      P.field(T('Keep records for (months, up to 60)'), '<input type="number" min="6" max="60" data-vs="keep" value="' + esc(s.visitsKeep || 60) + '">', '', T('This long after someone comes off the care list, their entry, visits and notes are deleted. Anything kept for safeguarding stays until a pastor lets it go.')));
  }

  /* ---------- Who does what: the coordinator and deputy, the pastoral visitors and the secretary ---------- */
  /** label: on the page; title and does: in the window; who: said on the page to someone who may not choose, while nobody is chosen. */
  function jobInfo(job) {
    if (job === 'coord') return { label: T('Pastoral care coordinator and deputy'), title: T('Pastoral care coordinator and deputy'),
      does: T('They look after the whole care list: they see everyone on it, every visit date and need, and the notes marked Team.'),
      who: T('An Administrator or the Senior Pastor chooses them.') };
    if (job === 'visitors') return { label: T('Pastoral visitors'), title: T('Pastoral visitors'),
      does: T('They visit the people they are named for, and see only those people’s entry, needs, visit dates and Team notes.'),
      who: T('An Administrator, a Pastor or the coordinator chooses them.') };
    return { label: T('Secretary'), title: T('Church secretary'),
      does: T('They see the Seriously ill list and the dates of visits to the people on it, but no notes.'),
      who: T('An Administrator, or a Pastor who may change the church’s settings, chooses them.') };
  }
  function jobIds(job) {
    return job === 'coord' ? Access.holders('careCoord', st()) : job === 'secretary' ? Access.holders('secretary', st()) : (st().carers || {}).visits || [];
  }
  /** Who may choose is Visits.mayChoose (as the rules allow); nobody while viewing as someone else. */
  function mayChoose(job) {
    if (S.preview()) return false;
    return Visits.mayChoose(job, { admin: S.isAdmin(), pastor: S.isPastor(), rector: S.isRector(), coord: Visits.coord(S.careWho()), settingsTick: H.can('settings.manage') });
  }
  function jobsPart() {
    var line = function (job) {
      var j = jobInfo(job), ids = jobIds(job), can = mayChoose(job), word = ids.length ? T('Change') : T('Choose');
      return '<div class="v-who" data-job="' + job + '"><div class="v-who-text"><b>' + esc(j.label) + '</b><span>' + (ids.length ? esc(names(ids).join(', ')) : '<i>' + esc(T('Nobody chosen')) + '</i>') + '</span>' +
        (!can && !ids.length ? '<small class="hint">' + esc(j.who) + '</small>' : '') + '</div>' +
        (can ? '<button type="button" class="btn' + (ids.length ? ' quiet' : '') + '" data-act="visits:jobopen" data-job="' + job + '" aria-label="' + esc(word + ': ' + j.label) + '">' + esc(word) + '</button>' : '') + '</div>';
    };
    return section(T('Who does what'), '', line('coord') + line('visitors') + line('secretary'));
  }
  /** Who is offered for a job. The coordinator and deputy: adults who are Church Partners (or on the staff, as everywhere:
   *  Msg.partnerLevel). Visitors: the same people as the Team tab. The secretary: the same people as under Designated jobs. */
  function offered(job, have) {
    if (job === 'secretary') return S.find('people', function (p) { return p.active !== false && p.familyRole !== 'child' && !p.binnedAt && !p.mergedInto && !have[p.id]; });
    var l = P.people().filter(function (p) { return !have[p.id]; });
    return job === 'coord' ? l.filter(function (p) { return Msg.partnerLevel(p) && p.familyRole !== 'child' && !Access.under18(p, P.day()); }) : l;
  }
  function jobDialog(job) {
    if (!mayChoose(job)) return;
    var j = jobInfo(job), ids = jobIds(job), have = {}; ids.forEach(function (x) { have[x] = 1; });
    var rows = ids.map(function (id, i) {
      var name = P.nameOf(id);
      return '<div class="v-pick">' + H.avatar(P.person(id) || {}, 32) + '<span class="v-pick-name"><b>' + esc(name) + '</b>' + (job === 'coord' ? '<small>' + esc(i ? T('Deputy') : T('Coordinator')) + '</small>' : '') + '</span>' +
        '<button type="button" class="icon-btn ghost" data-act="visits:jobout" data-job="' + job + '" data-id="' + esc(id) + '" aria-label="' + esc(T('Take {name} off', { name: name })) + '">' + H.icon(H.ICON.x, 18) + '</button></div>';
    }).join('');
    var full = job === 'coord' && ids.length >= 2;
    var html = H.dialogHead(j.title, j.does) + '<div class="dlg-body v-choose" data-v-job="' + job + '">' +
      (job === 'coord' ? '<p class="hint">' + esc(T('The first is the coordinator, the second the deputy. Only adults who are Church Partners or on the staff are offered.')) + '</p>' : '') +
      (rows || '<p class="v-none"><i>' + esc(T('Nobody chosen')) + '</i></p>') +
      (full ? '<p class="note info">' + esc(T('Take one off first to choose someone else.')) + '</p>' :
        CareUI.finder('vjob', offered(job, have), 'visits:jobadd', { job: job }, null, T('Type part of their name'), { keep: false })) +
      '</div><div class="dlg-foot"><button type="button" class="btn primary" data-act="hub:close">' + P.ico('check', 16) + esc(T('Done')) + '</button></div>';
    H.modal(html, j.title);
    // never start on a ×: the name box while nobody is chosen, otherwise Done (on a phone that also keeps the keyboard away)
    var at = document.querySelector(ids.length ? '#modal .dlg-foot .btn' : '#modal .cg-q'); if (at) at.focus();
  }
  /** Save who holds a job at once, show it (the line behind the window too) and offer Undo. Only the settings: never careTeam (the
   *  rules refuse an Administrator without a care job there, and the Team tab copes with a visitor who has no record yet). */
  function setJob(job, ids, said, what) {
    var was = jobIds(job).slice();
    var save = function (list, log) {
      var c = {};
      if (job === 'visitors') c.carers = Object.assign({}, st().carers || {}, { visits: list });   // every other key in carers stays
      else c[job === 'coord' ? 'careCoordIds' : 'secretaryIds'] = list;
      return write(c, log, function () { return JSON.stringify(jobIds(job)) === JSON.stringify(list); }, function () {
        H.render();
        var open = document.querySelector('#modal [data-v-job]'); if (open) jobDialog(open.getAttribute('data-v-job'));
      });
    };
    save(ids, what).then(function () { P.say(said, function () { return save(was, what + ' (undone)'); }); }, P.fail);
  }
  function jobWhat(job, id, added) {
    if (job === 'visitors') return added ? 'A pastoral visitor was appointed' : 'A pastoral visitor was taken off the team';
    var who = P.nameOf(id), j = job === 'coord' ? 'pastoral care coordinator or deputy' : 'Church secretary';
    return who + (added ? ' is now a ' : ' is no longer a ') + j;
  }

  /* ---------- the concern contacts ---------- */
  function confirmedWord() {
    var ok = st().careConcernOk, on = ok && ok.on ? String(ok.on) : '';
    return on.length === 8 ? T('The list was last checked on {d}.', { d: H.fmt(on.slice(0, 4) + '-' + on.slice(4, 6) + '-' + on.slice(6), true) }) : T('The list has not been checked yet.');
  }
  function contactsPart() {
    var ids = st().careConcernIds || [], can = mayChangeContacts(), pastorAdmin = H.can('*') && S.careWho().pastor;
    return section(T('The concern contacts'), T('They are the only people who read a concern about a minister. No minister sees it.'),
      '<div class="v-job"><b>' + esc(T('Now')) + '</b><span>' + (ids.length ? esc(names(ids).join(', ')) : '<i>' + esc(T('Nobody chosen')) + '</i>') + '</span></div><p class="hint">' + esc(confirmedWord()) + '</p>' +
      (can ? '<div class="btns">' + (ids.length ? '<button type="button" class="btn primary" data-act="visits:ccok">' + P.ico('check', 16) + esc(T('This list is right')) + '</button><button type="button" class="btn" data-act="visits:ccchange">' + esc(T('Change the list')) + '</button>' :
        '<button type="button" class="btn primary" data-act="visits:ccchange">' + esc(T('Choose people')) + '</button>') + '</div>' :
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
    jobopen: function (el) { jobDialog(el.dataset.job); },
    jobadd: function (el) {
      var job = el.dataset.job, id = el.dataset.id, ids = jobIds(job);
      if (!mayChoose(job) || ids.indexOf(id) >= 0 || (job === 'coord' && ids.length >= 2)) return;
      setJob(job, ids.concat([id]), T('{name} added', { name: P.nameOf(id) }), jobWhat(job, id, true));
    },
    jobout: function (el) {
      var job = el.dataset.job, id = el.dataset.id; if (!mayChoose(job)) return;
      setJob(job, jobIds(job).filter(function (x) { return x !== id; }), T('Saved.'), jobWhat(job, id, false));
    },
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
