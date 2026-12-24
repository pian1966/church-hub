/* Church & Trellis – Pastoral care: Record a visit (about 30 seconds; it keeps itself as a draft while you fill it in, and may wait offline).
 * Saves through Store.visitSave only (js/store.js); who may see the note, the second adult and the concern come from js/visits.js. */
(function () {
  'use strict';
  var H = Hub, S = Store, T = I18n.t, esc = H.esc, P = VisitsParts, V = P.V;
  var WHERE_ROWS = [['home', 'home'], ['hospital', 'hospital'], ['carehome', 'home'], ['work', 'user'], ['church', 'church'], ['phone', 'phone'], ['video', 'phone'], ['other', 'pin'], ['unknown', 'quiet']];

  function blank() { return { pids: [], day: P.day(), time: '', kind: 'visit', where: 'home', place: '', by: [], privacy: 1, note: '', concernOn: false, concern: '', minister: false, two: '', followDay: '', needs: [], consent: '', kin: '', pray: '', prayText: '', lat: undefined, lng: undefined, step: 0 }; }
  function draft() { return V.draft || (V.draft = blank()); }
  function primary() { var d = draft(); return d.pids[0] || ''; }
  /** Does this draft hold anything yet? (A banner offers to carry on with it.) */
  function started() { var d = V.draft; return !!d && (d.pids.length || d.note || d.concern || d.needs.length); }
  function contacts() { return ((S.settings() || {}).careConcernIds || []); }
  function placesOf(w) { return (S.list('visitPlaces') || []).filter(function (x) { return !x.kind || x.kind === w; }); }

  /* ---------- the parts of the form ---------- */
  function whoPart(d) {
    if (!d.pids.length) {
      return P.field(T('Who did you visit?'), '', 'req') + CareUI.finder('vrec', P.people(), 'visits:pickwho', {}, function (p) { var e = P.entry(p.id); return e && e.open ? T('On the care list') : ''; }, T('Type part of their name'), { keep: false });
    }
    var first = d.pids[0], hh = P.household(first).filter(function (x) { return x.id !== first; });
    return '<div class="v-who"><div class="v-person">' + H.avatar(P.person(first) || {}, 36) + '<b>' + esc(P.nameOf(first)) + '</b><button type="button" class="link" data-act="visits:changewho">' + T('Someone else') + '</button></div>' +
      (hh.length ? '<fieldset class="v-hh"><legend>' + T('Who was there? Each person you tick gets their own visit.') + '</legend>' + hh.map(function (x) {
        return '<label class="check"><input type="checkbox" data-act="visits:tickhh" data-id="' + esc(x.id) + '"' + (d.pids.indexOf(x.id) >= 0 ? ' checked' : '') + '><span>' + esc(H.name(x)) + '</span></label>';
      }).join('') + '</fieldset>' : '') + '</div>';
  }
  function whenPart(d) {
    return '<div class="v-row2">' + P.field(T('When'), '<input type="date" data-vk="day" value="' + esc(d.day) + '" max="' + esc(P.day()) + '">') + P.field(T('Time'), '<input type="time" data-vk="time" value="' + esc(d.time) + '">') + '</div>';
  }
  function wherePart(d) {
    var w = d.where === 'carehome' || d.where === 'hospital' ? d.where : '', pl = w ? placesOf(w) : [];
    return '<div class="field"><span>' + T('Where') + '</span>' + P.chips('where', WHERE_ROWS.map(function (r) { return [r[0], P.whereWord(r[0]), r[1]]; }), d.where, 'visits:set') + '</div>' +
      (pl.length ? P.field(w === 'hospital' ? T('Which hospital') : T('Which care home'), '<select data-vk="place"><option value="">' + T('Not listed') + '</option>' + pl.map(function (x) { return '<option value="' + esc(x.id) + '"' + (d.place === x.id ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select>') : '') +
      '<div class="v-here"><button type="button" class="btn small" data-act="visits:here">' + P.ico('pin', 16) + T('I’m here') + '</button>' +
      (d.lat !== undefined ? '<span class="hint">' + T('Your position is kept with this visit.') + ' <button type="button" class="link" data-act="visits:nohere">' + T('Take it off') + '</button></span>' : '<span class="hint">' + T('Optional: keeps your plain position with this visit.') + '</span>') + '</div>';
  }
  function kindPart(d) {
    return '<div class="field"><span>' + T('What kind of visit') + '</span>' + P.chips('kind', Visits.KINDS.map(function (k) { return [k, P.kindWord(k)]; }), d.kind, 'visits:set') + '</div>';
  }
  function byPart(d) {
    return '<details class="v-more"><summary>' + T('Someone came with you?') + (d.by.length ? ' · ' + d.by.length : '') + '</summary>' +
      (d.by.length ? '<div class="v-tags">' + d.by.map(function (id) { return '<span class="tag">' + esc(P.nameOf(id)) + ' <button type="button" class="link" data-act="visits:unby" data-id="' + esc(id) + '" aria-label="' + esc(T('Take {name} off', { name: P.nameOf(id) })) + '">✕</button></span>'; }).join('') + '</div>' : '') +
      (d.by.length < 5 ? CareUI.finder('vrecby', P.people().filter(function (x) { return x.id !== P.me().id; }), 'visits:pickby', {}, null, T('Type part of their name'), { keep: false }) : '') + '</details>';
  }
  function notePart(d) {
    var e = P.entry(primary());
    return P.field(T('Your note'), '<textarea rows="3" data-vk="note" maxlength="2000" placeholder="' + esc(T('What you want to remember. No medical details.')) + '">' + esc(d.note) + '</textarea>') +
      '<div class="field"><span>' + T('Who may read this?') + '</span>' + P.privacyPick(d.privacy, 'visits:privacy', S.careWho().pastor) + '</div>';
  }
  function followPart(d) {
    var e = P.entry(primary()), open = e && e.open;
    return '<details class="v-more"' + (d.followDay || d.needs.length ? ' open' : '') + '><summary>' + T('A follow-up') + (d.needs.length ? ' · ' + d.needs.length : '') + '</summary>' +
      (open ? P.field(T('I plan to go again on'), '<input type="date" data-vk="followDay" value="' + esc(d.followDay) + '" min="' + esc(P.day()) + '">') : '') +
      d.needs.map(function (n, i) {
        return '<div class="v-need"><select data-vn="' + i + '" data-vk="kind" aria-label="' + esc(T('What is needed')) + '">' + Visits.NEEDS.map(function (k) { return '<option value="' + k + '"' + (n.kind === k ? ' selected' : '') + '>' + esc(P.needWord(k)) + '</option>'; }).join('') + '</select>' +
          '<select class="findable" data-vn="' + i + '" data-vk="who" aria-label="' + esc(T('Who is responsible')) + '"><option value="">' + T('Nobody yet') + '</option>' + P.people().map(function (p) { return '<option value="' + esc(p.id) + '"' + (n.who === p.id ? ' selected' : '') + '>' + esc(H.name(p)) + '</option>'; }).join('') + '</select>' +
          '<input type="date" data-vn="' + i + '" data-vk="by" value="' + esc(n.by) + '" min="' + esc(P.day()) + '" aria-label="' + esc(T('Done by')) + '">' +
          '<input type="text" data-vn="' + i + '" data-vk="text" value="' + esc(n.text) + '" maxlength="120" placeholder="' + esc(T('A few words, no health details')) + '"><button type="button" class="icon-btn ghost" data-act="visits:needdel" data-i="' + i + '" aria-label="' + esc(T('Take this off')) + '">' + H.icon(H.ICON.x, 16) + '</button></div>';
      }).join('') + '<button type="button" class="btn small" data-act="visits:needadd">' + P.ico('plus', 16) + T('Something they need') + '</button></details>';
  }
  function concernPart(d) {
    var ids = contacts(), minister = d.minister;
    if (!d.concernOn) return '<div class="v-concern-q"><button type="button" class="btn quiet" data-act="visits:concern">' + P.ico('quiet', 18) + T('Something concerns me') + '</button></div>';
    return '<section class="v-concern" aria-label="' + esc(T('A concern')) + '"><h3>' + P.ico('quiet', 18) + T('Something concerns me') + '</h3>' +
      '<p>' + esc(minister ? T('No minister will see this.') : T('Only the ministers will read this. They are told straight away.')) + '</p>' +
      P.field(T('What concerns you?'), '<textarea rows="3" data-vk="concern" maxlength="2000">' + esc(d.concern) + '</textarea>') +
      '<label class="check"><input type="checkbox" data-act="visits:minister"' + (minister ? ' checked' : '') + '><span><b>' + T('This is about a minister') + '</b><small>' + T('It then goes only to the concern contacts, not to any minister.') + '</small></span></label>' +
      (minister ? (ids.length ? '<p class="hint">' + T('It goes to: {names}.', { names: ids.map(function (x) { return P.nameOf(x); }).join(', ') }) + '</p>'
        : '<p class="note bad">' + T('No concern contacts have been chosen yet, so this cannot be sent. Please go in person to a churchwarden, the Council chair or the safeguarding officer.') + '</p>') : '') +
      '<button type="button" class="link" data-act="visits:noconcern">' + T('Take this away') + '</button></section>';
  }
  function secondPart(d) {
    var p = P.person(primary()), e = P.entry(primary());
    if (!d.pids.length || !Visits.secondAdult(e, p, P.day())) return '';
    return '<div class="field v-second"><span>' + T('Was a second adult present?') + '</span>' + P.chips('two', [['yes', T('Yes')], ['no', T('No')]], d.two, 'visits:set') + '<small class="hint">' + T('This is a reminder, not a rule: you can still record the visit.') + '</small></div>';
  }
  /** Next of kin: type part of a name and pick, or use what was typed when they are not in the church directory. Kept as the name only. */
  function kinPart(d) {
    var label = T('Next of kin’s name'), me = primary();
    if (d.kin && !d.kinEdit) return '<div class="field"><span>' + esc(label) + '</span><div class="v-kin"><span class="tag">' + esc(d.kin) + '</span><button type="button" class="link" data-act="visits:kinchanged">' + T('Change') + '</button></div></div>';
    return '<div class="field"><span>' + esc(label) + '</span>' + CareUI.finder('vrkin', P.people().filter(function (p) { return p.id !== me; }), 'visits:kinpickd', {}, null, T('Type part of their name'), { keep: false, none: function (q) {
      var n = String(q || '').trim().slice(0, 60); if (!n) return '';
      return '<button type="button" class="item cg-use" data-act="visits:kinused" data-name="' + esc(n) + '"><span class="grow"><b>' + esc(T('Use “{name}” (not in the church directory)', { name: n })) + '</b></span>' + H.icon(H.ICON.plus, 16) + '</button>';
    } }) + '</div>';
  }
  function consentPart(d) {
    var e = P.entry(primary());
    if (!e || e.open !== true || e.consent !== 'none') return '';
    var name = P.nameOf(primary()), yes = d.consent === 'person' || d.consent === 'kin';
    return '<section class="v-consent"><h3>' + P.ico('shield', 18) + T('Is it all right for a few people to know?') + '</h3><p>' + T('{name} is on the care list. Their named visitors, and the leader of their Care Group, may know they are unwell only if they or their next of kin agree.', { name: name }) + '</p>' +
      P.chips('consent', [['person', T('{name} agreed', { name: name }), 'ok'], ['kin', T('Their next of kin agreed'), 'user'], ['no', T('They said no'), 'lock'], ['', T('Not now'), 'quiet']], d.consent, 'visits:set') +
      (d.consent === 'kin' ? kinPart(d) : '') +
      (yes ? '<div class="field"><span>' + T('May the prayer team be told?') + '</span>' + P.chips('pray', [['yes', T('Yes'), 'heart'], ['ask', T('Ask me first')], ['no', T('No')]], d.pray, 'visits:set') +
        (d.pray === 'yes' ? P.field(T('What may they be told?'), '<input type="text" data-vk="prayText" maxlength="300" value="' + esc(d.prayText) + '" placeholder="' + esc(T('For example: please pray for Mrs P, who is in hospital.')) + '">', '', T('No health details.')) : '') + '</div>' : '') + '</section>';
  }
  function body() {
    var d = draft(), ok = d.pids.length && d.day;
    return whoPart(d) + (d.pids.length ? whenPart(d) + wherePart(d) + kindPart(d) + byPart(d) + notePart(d) + followPart(d) + secondPart(d) + consentPart(d) + concernPart(d) : '') +
      '<p id="v-err" class="note bad" hidden></p><div class="dlg-foot v-foot"><button type="button" class="link" data-act="visits:discard">' + T('Start again') + '</button><span class="grow"></span><button type="button" class="btn" data-act="hub:close">' + T('Close') + '</button>' +
      '<button type="button" class="btn primary" data-act="visits:send"' + (ok ? '' : ' disabled') + '>' + P.ico('check', 18) + T('Record this visit') + '</button></div><p class="hint v-draft">' + T('This stays here as a draft until you record it.') + '</p>';
  }
  function open(pid) {
    var d = draft(); if (pid && d.pids.indexOf(pid) < 0 && !d.pids.length) d.pids = [pid];
    var e = P.entry(d.pids[0]); if (e && e.open && e.where === 'hospital' && d.where === 'home' && !d.note) d.where = 'hospital';
    H.modal(H.dialogHead(T('Record a visit'), T('Only what you need to remember. No medical details.')) + '<div class="dlg-body v-rec" id="v-rec">' + body() + '</div>', T('Record a visit'), true);
    H.markRequired && H.markRequired();
  }
  function redraw() {
    var el = document.getElementById('v-rec'); if (!el) return;
    var y = el.parentNode && el.parentNode.scrollTop || 0; el.innerHTML = body(); if (el.parentNode) el.parentNode.scrollTop = y;
    if (window.Hub && H.markRequired) H.markRequired();
  }
  function stage(d) { return d; }

  /* ---------- sending ---------- */
  function send(el) {
    var d = draft(), err = document.getElementById('v-err'); if (!d.pids.length) return;
    if (d.minister && d.concernOn && !contacts().length) { err.textContent = T('No concern contacts have been chosen yet, so a concern about a minister cannot be sent.'); err.hidden = false; return; }
    el.disabled = true;
    var p0 = d.pids[0], e0 = P.entry(p0), w = d.where, base = { day: d.day, time: d.time, kind: d.kind, by: d.by.slice(), two: d.two };
    if (w === 'work' || w === 'unknown' || w === 'video') { base.where = w === 'video' ? 'other' : 'other'; base.place = ''; if (w === 'video' && d.kind === 'visit') base.kind = 'video'; }
    else { base.where = w; base.place = d.place || ''; }
    if (d.lat !== undefined) { base.lat = d.lat; base.lng = d.lng; }
    var note = d.note.trim() ? { text: d.note.trim(), privacy: d.privacy } : null, concern = d.concernOn && d.concern.trim() ? { text: d.concern.trim(), minister: !!d.minister } : null;
    var needs = d.needs.filter(function (n) { return n.kind; }), consent = d.consent, ids = d.pids.slice();
    var chain = Promise.resolve(), firstId = '';
    ids.forEach(function (pid, i) {
      chain = chain.then(function () {
        return S.visitSave(Object.assign({ pid: pid }, base), note, i === 0 ? concern : null).then(function (id) { if (i === 0) firstId = id; });
      });
    });
    chain.then(function () {
      // The visit's own change to the entry and its timetable (write 2) first; then wait for this phone's copy of the entry to move on.
      // 5 seconds for both together: the visit is saved already, and that change goes on by itself
      var till = Date.now() + 5000;
      return e0 && e0.open ? S.careFollowed(p0, 5000).then(function () { return P.whenHeld(function () { var x = P.entry(p0); return x && (x.last || '') >= d.day; }, Math.max(1, till - Date.now())); }) : null;
    }).then(function () {
      // Each of these writes the person's whole timetable, and the last to land wins. So one after another, each started only when the
      // one before has landed – the needs, then the change to the entry last – and each asks for the needs after the ones before are in:
      // the last timetable written has seen every need. One that fails does not stop the others; the first failure is shown, as before.
      var jobs = [], e = P.entry(p0);
      needs.forEach(function (n) { jobs.push(function () { return S.needSave({ pid: p0, kind: n.kind, who: n.who, by: n.by, text: n.text, fromVisit: firstId }); }); });
      if (e && e.open) {
        var ch = {};
        if (d.followDay) ch.plan = d.followDay;
        if (e.consent === 'none' && (consent === 'person' || consent === 'kin' || consent === 'no')) {
          Object.assign(ch, { consent: consent, consentOn: P.day(), consentBy: P.me().id });
          if (consent === 'kin') ch.kin = d.kin.slice(0, 60);
          if (d.pray) ch.pray = d.pray; if (d.pray === 'yes') ch.prayText = d.prayText.slice(0, 300);
        }
        if (Object.keys(ch).length) jobs.push(function () { return S.careSave(p0, ch, consent ? 'consent ' + consent : 'follow up').then(function (x) { if (x && x.unlisted) return; }); });
      }
      var failed = null;
      return jobs.reduce(function (at, job) {
        return at.then(job).catch(function (x) { if (!failed) failed = x || new Error('failed'); });
      }, Promise.resolve()).then(function () { if (failed) throw failed; });
    }).then(function () {
      V.draft = null; H.closeModal(); H.toast(ids.length > 1 ? T('{n} visits recorded.', { n: ids.length }) : T('Visit recorded.')); H.render();
    }, function (x) { el.disabled = false; P.fail(x); err.textContent = T('The visit was not recorded. Nothing has been lost: it is still here as a draft.'); err.hidden = false; });
  }

  /* ---------- the actions ---------- */
  var actions = {
    record: function (el) { open(el && el.dataset && el.dataset.id); },
    pickwho: function (el) { var d = draft(), e = P.entry(el.dataset.id); d.pids = [el.dataset.id]; d.consent = ''; d.kin = ''; d.kinEdit = false; if (e && e.where && d.where === 'home' && !d.place) d.where = e.where; redraw(); },
    changewho: function () { var d = draft(); d.pids = []; redraw(); },
    kinpickd: function (el) { var p = P.person(el.dataset.id), d = draft(); if (p) { d.kin = H.name(p).slice(0, 60); d.kinEdit = false; redraw(); } },
    kinused: function (el) { var d = draft(), n = String(el.dataset.name || '').trim().slice(0, 60); if (n) { d.kin = n; d.kinEdit = false; redraw(); } },
    kinchanged: function () { draft().kinEdit = true; redraw(); },
    tickhh: function (el) { var d = draft(), i = d.pids.indexOf(el.dataset.id); if (el.checked && i < 0) d.pids.push(el.dataset.id); else if (!el.checked && i > 0) d.pids.splice(i, 1); },
    pickby: function (el) { var d = draft(); if (d.by.indexOf(el.dataset.id) < 0 && d.by.length < 5) d.by.push(el.dataset.id); redraw(); },
    unby: function (el) { var d = draft(); d.by = d.by.filter(function (x) { return x !== el.dataset.id; }); redraw(); },
    set: function (el) {
      var d = draft(), k = el.dataset.k, v = el.dataset.v;
      if (k === 'where') { d.where = v; d.place = ''; if (v === 'phone' && d.kind === 'visit') d.kind = 'call'; if (v === 'video' && (d.kind === 'visit' || d.kind === 'call')) d.kind = 'video'; if ((v === 'hospital') && d.kind === 'visit') d.kind = 'hospital'; }
      else if (k === 'two' || k === 'pray' || k === 'consent') d[k] = d[k] === v ? '' : v;
      else d[k] = v;
      redraw();
    },
    privacy: function (el) { draft().privacy = Number(el.dataset.v); redraw(); },
    concern: function () { draft().concernOn = true; redraw(); var t = document.querySelector('[data-vk=concern]'); if (t) t.focus(); },
    noconcern: function () { var d = draft(); d.concernOn = false; d.minister = false; d.concern = ''; redraw(); },
    minister: function (el) { draft().minister = el.checked; redraw(); },
    needadd: function () { draft().needs.push({ kind: 'meal', who: '', by: '', text: '' }); redraw(); },
    needdel: function (el) { draft().needs.splice(Number(el.dataset.i), 1); redraw(); },
    here: function () {
      if (!navigator.geolocation) { H.toast(T('This phone cannot tell where it is.'), true); return; }
      navigator.geolocation.getCurrentPosition(function (pos) { var d = draft(); d.lat = Math.round(pos.coords.latitude * 1e5) / 1e5; d.lng = Math.round(pos.coords.longitude * 1e5) / 1e5; redraw(); },
        function () { H.toast(T('Could not find where you are. You can leave this out.'), true); }, { timeout: 8000 });
    },
    nohere: function () { var d = draft(); d.lat = undefined; d.lng = undefined; redraw(); },
    discard: function () { V.draft = null; redraw(); },
    send: send
  };
  // The boxes keep the draft as you type (the draft is kept in memory only; Store is the one place records are kept)
  if (typeof document !== 'undefined') {
    var take = function (ev) {
      var t = ev.target; if (!t || !t.dataset || !t.dataset.vk || !V.draft) return;
      var d = V.draft, k = t.dataset.vk;
      if (t.dataset.vn !== undefined) { var n = d.needs[Number(t.dataset.vn)]; if (n) n[k] = t.value; }
      else d[k] = t.value;
      if (ev.type === 'change' && (k === 'day')) { var b = document.querySelector('[data-act="visits:send"]'); if (b) b.disabled = !(d.pids.length && d.day); }
    };
    document.addEventListener('input', take); document.addEventListener('change', take);
  }
  window.VisitsRecord = { open: open, started: started, actions: actions, redraw: redraw };
})();
