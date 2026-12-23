/* Church & Trellis – Serving together: the screens (step S4; docs/architecture/handover/serving-together-privacy-design.md section 7, what they
 * may call: serving-together-privacy-screens-sonnet.md).
 *   Rosters → Serving together (the page and its window are in js/mod-rosters.js): who asked, Leave this group, the private request, and the
 *     church office's Private requests;
 *   Me → Serving: Serve with family or friends;
 *   Messages and Home: the way to what a note is about, and the church office's To do line.
 * Only through the data layer: Store.groupMay / leaveGroup / askApart / seesApartAsk / apartAsks / answerApart. A screen never writes a
 * serving group or a private request any other way, and nothing about a request is kept, listed or remembered on the sender's phone.
 * The actions are added to the Rosters part (rosters:tg…), which Me and Messages call too. */
(function () {
  'use strict';
  var H = Hub, esc = H.esc, S = Store, T = I18n.t;
  var NOTE_DAYS = 30;   // how long after a group is asked for a person named in it gets the note (js/notes.js)
  var help = {};   // set by Rosters: openGroup(id), its window for one serving group

  /* ---------- small helpers ---------- */
  function personOf(id) { return S.get('people', id) || S.get('pickNames', id); }
  function nameOf(id) { var p = personOf(id); return p ? (H.name(p) || p.name || '') : ''; }
  function namesOf(ids) { return ids.map(nameOf).filter(Boolean).join(', '); }
  function myId() { return (H.user() || {}).id; }
  function day(iso) { return H.fmt(iso, iso.slice(0, 4) !== H.today().slice(0, 4)); }
  function strength(g) { return T(g.strength === 'must' ? 'Always together' : 'Together when possible'); }
  function btn(act, id, label, cls) { return '<button class="btn small' + (cls || '') + '" data-act="rosters:' + act + '" data-id="' + esc(id) + '">' + label + '</button>'; }
  function refused(e) {
    var m = (e && e.message) || ''; if (m === 'view only') return;   // the app has already said why (offline, or viewing as another role)
    H.toast(m ? T(m) : T('That didn’t work – please try again'), true);
  }
  /** A window that says what happened, with one Done button: for words too long for the pop-up line. */
  function said(title, words) {
    H.modal(H.dialogHead(title) + '<div class="dlg-body"><p class="tg-said">' + esc(words) + '</p></div><div class="dlg-foot"><button class="btn primary" data-act="hub:close">' + T('Done') + '</button></div>', title);
  }

  /* ---------- a serving group's row ---------- */
  /** "{asker} asked on {date}", "Set up by the church office" (not for the office's own screens), or nothing for a group from before who
   *  asked was kept. */
  function askedLine(g, office) {
    var may = S.groupMay(g.id); if (!may.asker) return '';
    if (may.office) return office ? '' : '<small class="tg-asked">' + esc(T('Set up by the church office')) + '</small>';
    if (!may.askedAt) return '';
    return '<small class="tg-asked">' + esc(T('{asker} asked on {date}', { asker: may.asker.name || T('Someone'), date: day(may.askedAt) })) + '</small>';
  }
  /** Edit on the group I asked for; Leave this group on every other one I am in. */
  function groupButton(g) {
    var may = S.groupMay(g.id);
    if (g.byId !== myId() && may.leave) return btn('tgleave', g.id, T('Leave this group'));
    return may.change ? '<button class="btn small" data-act="rosters:group" data-id="' + esc(g.id) + '">' + T('Edit') + '</button>' : '';
  }
  /** The quiet link that opens the private request. */
  function askLink() { return '<p class="tg-quiet"><button type="button" class="link" data-act="rosters:tgask">' + T('Rather not serve with someone?') + '</button></p>'; }

  /* ---------- Me → Serving: Serve with family or friends ---------- */
  function meBlock() {
    var me = myId(), gs = S.find('groups', function (g) { return g.kind === 'together' && (g.memberIds || []).indexOf(me) >= 0; });
    return '<section class="panel me-family"><h2>' + T('Serve with family or friends') + '</h2>' + (gs.length ? '<div class="list">' + gs.map(function (g) {
      var others = namesOf((g.memberIds || []).filter(function (m) { return m !== me; }));
      return '<div class="item wrap-phone" data-group="' + esc(g.id) + '"><span class="grow"><b>' + esc(g.name) + '</b><small>' + esc(others) + '</small>' + askedLine(g) + '</span>' +
        '<span class="tag">' + strength(g) + '</span>' + groupButton(g) + '</div>';
    }).join('') + '</div>' : '<p class="muted" style="margin-top:0">' + T('Tell us who you’d like to serve with, and the roster will keep you together.') + '</p>') +
      '<p style="margin:10px 0 0"><a class="btn small" href="#/rosters/together">' + T('Serving together') + '</a></p>' + askLink() + '</section>';
  }

  /* ---------- the window "Ask to serve with someone" (js/mod-rosters.js groupDialog) ---------- */
  function strengthHint(v) { return v === 'must' ? T('If one can’t serve, none of them are rostered that week.') : T('Otherwise they can be rostered separately.'); }
  /** How important is it? A choice of two, not a list of round buttons. */
  function strengthChoice(g) {
    var v = g.strength === 'must' ? 'must' : 'prefer';
    var one = function (k, label) { return '<button type="button" class="' + (v === k ? 'on' : '') + '" aria-pressed="' + (v === k) + '" data-act="rosters:tgstrength" data-v="' + k + '">' + label + '</button>'; };
    return '<div class="field tg-str"><span>' + T('How important is it?') + '</span><div class="seg" role="group" aria-label="' + esc(T('How important is it?')) + '">' +
      one('must', T('Always together')) + one('prefer', T('Together when possible')) + '</div><input type="hidden" id="gr-str" value="' + v + '"><small id="gr-str-h">' + strengthHint(v) + '</small></div>';
  }
  /** Who would get a note if the group is saved with these people: everyone newly in it but me. `fresh`: notes are still shown for this group. */
  function toTell(before, ids) { var me = myId(); return ids.filter(function (x) { return x !== me && before.indexOf(x) < 0; }); }
  function fresh(g) { return !g || !g.id || !!g.askedAt && Date.now() - Date.parse(g.askedAt + 'T00:00:00Z') <= NOTE_DAYS * 864e5; }
  /** The line above Save, filled in as people are ticked. Volunteers only. g: the group being edited, or null for a new one. */
  function wireWindow(g) {
    var line = document.getElementById('gr-will'); if (!line) return;
    var before = g && g.id ? (g.memberIds || []).slice() : [], ok = fresh(g);
    var update = function () {
      var ids = [].map.call(document.querySelectorAll('.gr-m:checked'), function (b) { return b.value; }), names = namesOf(toTell(before, ids));
      line.textContent = names && ok ? T('{names} will see a note in the app and can leave the group.', { names: names }) : ''; line.hidden = !line.textContent;
    };
    document.querySelectorAll('.gr-m').forEach(function (b) { b.addEventListener('change', update); });
    update();
  }
  /** After a volunteer saves: who will see a note, or (on a group asked for too long ago for one) who to tell. */
  function afterSave(before, g) {
    var names = namesOf(toTell(before, g.memberIds || []));
    if (!names) return H.toast(T('Saved – the roster will follow this from now on'));
    said(T('Serving together'), fresh(S.get('groups', g.id))
      ? T('Saved. {names} will see a note the next time they open Church & Trellis, and can leave the group if they would rather not.', { names: names })
      : T('Saved. {names} won’t get a note. Please tell them yourself.', { names: names }));
  }

  /* ---------- Leave this group ---------- */
  function leaveWindow(id) {
    var g = S.get('groups', id); if (!g) return;
    var may = S.groupMay(id); if (!may.leave) return;
    var me = myId(), words = [T('Leave {group}? The roster will no longer keep you with {names}.', { group: g.name, names: namesOf(g.memberIds.filter(function (m) { return m !== me; })) || T('Someone') }),
      T('Places already on a roster stay.')];
    // Only where it is true: the person who asked is still in the group, so their own Me page lists it
    if (may.asker && g.memberIds.indexOf(may.asker.id) >= 0) words.push(T('{asker} is not sent a message. They will see on their own Me page that you are no longer in the group.', { asker: may.asker.name || T('Someone') }));
    if (g.memberIds.length <= 2) words.push(T('This removes the group.'));
    H.modal(H.dialogHead(T('Leave this group')) + '<div class="dlg-body"><p class="tg-said">' + esc(words.join(' ')) + '</p></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn primary" data-act="rosters:tgleavego" data-id="' + esc(id) + '">' + T('Leave this group') + '</button></div>', T('Leave this group'));
  }

  /* ---------- the private request: Ask not to serve with someone ---------- */
  function askWindow() {
    var me = myId();
    var people = S.find('people', function (p) { return p.id !== me && p.active !== false && !p.binnedAt && !p.mergedInto && p.category !== 'Deceased' && p.category !== 'Deleted'; }).sort(H.byName);
    var title = T('Ask not to serve with someone');
    H.modal(H.dialogHead(title, T('This goes only to the church office. They decide. The other person is never told.')) + '<div class="dlg-body">' +
      '<label class="field">' + T('Who') + '<select class="findable" id="tg-who"><option value="">' + T('Choose…') + '</option>' +
      people.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(H.name(p)) + '</option>'; }).join('') + '</select></label>' +
      '<p class="note warn" id="tg-sees" role="status" hidden></p>' +
      '<label class="field">' + T('Why') + '<textarea id="tg-why" rows="3" maxlength="300" autocomplete="off"></textarea><small>' + T('You don’t have to say why. Only the church office reads this. If you feel unsafe, please speak to a pastor.') + '</small></label>' +
      '<p class="note warn" id="tg-off" hidden>' + T('You need to be online to send this. Nothing is kept on this phone.') + '</p>' +
      '<p class="note bad" id="tg-err" role="alert" hidden></p></div>' +
      '<div class="dlg-foot" id="tg-foot"><button class="btn primary" data-act="rosters:tgsend" id="tg-go">' + T('Send privately') + '</button></div>', title);
    document.getElementById('tg-who').addEventListener('change', askState);
    askState();
  }
  /** Whether it can be sent, as the window stands: not to someone who would see it (the Store says), and only online. */
  function askState() {
    var go = document.getElementById('tg-go'); if (!go) return;
    var id = document.getElementById('tg-who').value, would = id ? S.seesApartAsk(id, nameOf(id)) : null, no = !!would && would.sees !== false, off = !!S.offline();
    var line = document.getElementById('tg-sees'); line.textContent = no ? would.why : ''; line.hidden = !no;
    document.getElementById('tg-foot').hidden = no;
    go.disabled = off; document.getElementById('tg-off').hidden = !off || no;
    document.getElementById('tg-err').hidden = true;
  }
  function askSend() {
    var go = document.getElementById('tg-go'), id = document.getElementById('tg-who').value, why = document.getElementById('tg-why');
    var err = document.getElementById('tg-err'), name = nameOf(id);
    askState(); if (id && S.seesApartAsk(id, name).sees !== false) return;
    if (!id) { err.textContent = T('Choose the person first.'); err.hidden = false; return; }
    go.disabled = true;
    S.askApart(id, why.value).then(function () {
      why.value = '';
      var title = T('Sent privately');
      said(title, T('Sent privately to the church office. They will decide, and will speak to you if they need to. {name} is not told. To keep this private, nothing more about it shows in the app. If you would like to know what was decided, ask the church office.', { name: name }));
    }, function (e) {
      if (!document.getElementById('tg-go')) return;   // closed meanwhile
      go.disabled = false; askState();
      if (e && e.code === 'offline') return;   // the window's own line says it
      err.textContent = (e && e.message) || T('Your request wasn’t sent. Please try again.'); err.hidden = false;
    });
  }
  if (typeof window !== 'undefined') { window.addEventListener('online', askState); window.addEventListener('offline', askState); }

  /* ---------- the church office's Private requests (only while there are any) ---------- */
  function ask(id) { return S.apartAsks().filter(function (x) { return x.id === id; })[0]; }
  function askNames(q) { return { asker: nameOf(q.personId) || T('Someone'), other: nameOf(q.otherId) || T('Someone') }; }
  function officeCard() {
    var list = S.apartAsks(); if (!list.length) return '';
    return '<section class="panel tg-asks"><h2>' + T('Private requests') + '</h2>' + list.map(function (q) {
      var n = askNames(q), at = String(q.createdAt || '').slice(0, 10);
      return '<div class="tg-ask" data-id="' + esc(q.id) + '"><p><b>' + esc(T('{asker} would rather not serve with {other}', n)) + '</b></p>' +
        (q.note ? '<p class="tg-why">' + esc(q.note) + '</p>' : '') + (at ? '<p class="muted small">' + esc(day(at)) + '</p>' : '') +
        '<div class="btns">' + btn('tgkeep', q.id, T('Keep them apart'), ' ok') + btn('tgno', q.id, T('Not now')) + '</div>' +
        '<p class="hint">' + esc(T('Tell {asker} yourself, in person or by phone. Nothing is sent.', n)) + '</p></div>';
    }).join('') + '</section>';
  }
  function answered(r) { H.render(); if (r && r.gone) H.toast(T('This request has already been answered.')); return !(r && r.gone); }

  /* ---------- Messages and Home ---------- */
  /** A worked-out note's words and the way to what it is about (js/notes.js: together, togetherTell, apartAsk). */
  function note(m) {
    var go = m.about === 'together' ? btn('tgsee', '', T('See the group')) : m.about === 'togetherTell' ? btn('tgopen', m.aboutId, T('Open the group'))
      : '<a class="btn small" href="#/rosters/together">' + T('Open Serving together') + '</a>';
    return '<p class="msg-body">' + esc(m.body || '') + '</p><p style="margin:8px 0 0">' + go + '</p>';
  }
  /** The church office, while a request waits. It names nobody. */
  function todo() { return S.apartAsks().length ? { text: T('A private request about serving is waiting'), href: '#/rosters/together' } : null; }
  /** Go to a page, then do something there (the page is drawn, and any window closed, when the address changes). */
  function goThen(path, fn) {
    if (location.hash === '#/' + path) return fn();
    window.addEventListener('hashchange', function () { fn(); }, { once: true });
    H.go(path);
  }

  var actions = {
    tgstrength: function (el) {
      var v = el.dataset.v, box = el.parentNode; document.getElementById('gr-str').value = v; document.getElementById('gr-str-h').textContent = strengthHint(v);
      [].forEach.call(box.querySelectorAll('button'), function (b) { var on = b === el; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    },
    tgleave: function (el) { leaveWindow(el.dataset.id); },
    tgleavego: function (el) {
      var g = S.get('groups', el.dataset.id), name = g ? g.name : '';
      el.disabled = true;
      S.leaveGroup(el.dataset.id).then(function () { H.closeModal(); H.render(); H.toast(T('You have left {group}.', { group: name })); }, function (e) { H.closeModal(); refused(e); });
    },
    tgask: function () { askWindow(); },
    tgsend: function () { askSend(); },
    tgkeep: function (el) {
      var q = ask(el.dataset.id); if (!q) return H.render();
      var n = askNames(q); el.disabled = true;
      S.answerApart(q.id, true).then(function (r) {
        if (answered(r)) said(T('Private requests'), T('{asker} and {other} will not be rostered at the same service. Nobody has been told.', n));
      }, function (e) { el.disabled = false; refused(e); });
    },
    tgno: function (el) {
      var q = ask(el.dataset.id); if (!q) return H.render();
      var words = T('Remove this request? Nothing is sent to {asker}.', askNames(q));
      H.modal(H.dialogHead(T('Not now')) + '<div class="dlg-body"><p class="tg-said">' + esc(words) + '</p></div>' +
        '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn primary" data-act="rosters:tgnogo" data-id="' + esc(q.id) + '">' + T('Remove') + '</button></div>', T('Not now'));
    },
    tgnogo: function (el) {
      el.disabled = true;
      S.answerApart(el.dataset.id, false).then(function (r) { H.closeModal(); answered(r); }, function (e) { H.closeModal(); refused(e); });
    },
    // The note for a person named: Me → Serving, with More options unfolded at the group
    tgsee: function () {
      goThen(H.isOn('me') ? 'me/serve' : 'rosters/together', function () {
        var more = document.getElementById('me-more'); if (!more) return;
        more.open = true; var box = more.querySelector('.me-family'); if (box) box.scrollIntoView({ block: 'start' });
      });
    },
    // The church office's note about someone who can't be told: that group on Serving together
    tgopen: function (el) { var id = el.dataset.id; goThen('rosters/together', function () { if (help.openGroup) help.openGroup(id); }); }
  };

  window.TogetherUI = {
    actions: actions, askedLine: askedLine, groupButton: groupButton, askLink: askLink, meBlock: meBlock, strengthChoice: strengthChoice, wireWindow: wireWindow,
    afterSave: afterSave, officeCard: officeCard, note: note, todo: todo,
    setHelpers: function (h) { help = h || {}; }
  };
})();
