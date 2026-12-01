/* Church & Trellis – Petty cash: cash tins for small spends (docs/PETTY-CASH-PLAN.md, stage 1).
 * Staff record a spend against a tin ("I took cash" or "I paid and need reimbursing") with a photo of the slip; the Keeper
 * (and, over the level, a second approver) approves it; the Keeper tops the tin up and pays people back. The sums and the
 * "who may approve" decisions are all in js/petty.js (Petty) and enforced by firestore.rules – this file only shows them.
 * Off until an Administrator switches it on (Settings → Apps). Routes: #/petty (the tins), #/petty/waiting (approvers),
 * #/petty/spends (the list of spends). Words: js/i18n/petty.js. The look: css/petty.css. POPIA: docs/POPIA.md "Petty cash".
 * Stage 2 (month end) and stage 3 (transfers, per-tin own-spend switch) are not built yet; offline, a person's own spend waits on their phone (Store.pettySave). */
(function () {
  'use strict';
  var H = Hub, S = Store, P = Petty, T = I18n.t, TN = I18n.tn, esc = H.esc;
  var TX = function (s) { return s; };
  var TINS = 'M4 8h16v11H4zM4 8l2-4h12l2 4M9 13h6';
  var COLOURS = ['#2F7D6B', '#3B6FB0', '#B07A2A', '#8E3FB5', '#C2564B', '#5C7A29'];
  var STATUS = { draft: TX('Draft'), 'cash-out': TX('Slip to add'), waiting: TX('Waiting for approval'), 'sent-back': TX('Sent back'),
    approved: TX('Approved'), reimbursed: TX('Paid back'), voided: TX('Voided') };
  var STAFF = ['admin', 'pastor', 'rosters', 'kids'];
  var form = null;       // the spend being filled in: { e, kind, slipData, pendingSlip, saved, chain }
  var retry = null;      // what "Let it go below zero" runs again

  /* ---------- who is asking ---------- */
  function me() { return H.user(); }
  function live() { return !S.preview(); }
  function admin() { return H.can('*') && live(); }
  function senior() { var u = me(); return !!u && live() && H.isSenior(S.get('people', u.id) || u); }
  function keeper() { var u = me(); return !!u && live() && P.keepers(S.settings()).indexOf(u.id) >= 0; }
  function council() {
    var u = me();
    return !!(u && live() && window.LeadersUI && LeadersUI.mine(u.id).some(function (id) { var b = S.get('leaderBodies', id); return b && /council/i.test(b.name || ''); }));
  }
  function boss() { return keeper() || admin(); }
  function seesAll() { return boss() || council(); }
  function who() { var u = me(); return { id: u ? u.id : '', ids: u ? [u.id] : [], admin: admin(), keeper: keeper(), council: council() }; }

  /* ---------- the records ---------- */
  function byName(a, b) { return String(a.name || '').localeCompare(String(b.name || '')); }
  function allTins() { return S.list('pettyTins').slice().sort(byName); }
  function tins() { return allTins().filter(function (t) { return t.active !== false; }); }
  function entries() { return S.list('pettyEntries'); }
  function tinOf(id) { return S.get('pettyTins', id) || { id: id, name: '', cash: 0 }; }
  function usable() { var u = me(); return u ? tins().filter(function (t) { return (t.users || []).indexOf(u.id) >= 0; }) : []; }
  function personName(id) { var p = S.get('people', id); return p ? H.name(p) : T('Someone'); }
  function money(c) { return P.money(c); }
  function shown(e) { return e.status === 'cash-out' ? (e.taken || 0) : (e.amount || 0); }
  function val(id) { var el = document.getElementById(id); return el ? el.value.trim() : ''; }
  function newId() { return 'pc' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function mayApproveNow(e) { return P.mayApprove(e, who(), tinOf(e.tin), S.settings()); }
  function actionable() { return entries().filter(function (e) { return e.status === 'waiting' && mayApproveNow(e); }); }
  function mineToFinish() {
    var u = me(); return u ? entries().filter(function (e) { return e.by === u.id && e.type === 'spend' && ['draft', 'cash-out', 'sent-back'].indexOf(e.status) >= 0; }) : [];
  }

  /* ---------- small pieces of screen ---------- */
  function tag(status) { return '<span class="pc-tag st-' + status + '">' + esc(T(STATUS[status] || status)) + '</span>'; }
  function row(e) {
    var isTop = e.type === 'topup', t = tinOf(e.tin);
    return '<li><button type="button" class="pc-row" data-act="petty:open" data-id="' + esc(e.id) + '"><span class="pc-d">' + esc(H.fmt(e.date, true)) + '</span>' +
      '<span class="pc-w"><b>' + esc(isTop ? T('Top-up') : (e.what || T('A spend'))) + '</b><small>' + esc(t.name) + (seesAll() ? ' · ' + esc(personName(e.by)) : '') + '</small></span>' +
      '<span class="pc-a' + (isTop ? ' in' : '') + '">' + (isTop ? '+' : '') + esc(money(shown(e))) + '</span>' + tag(e.status) + '</button></li>';
  }
  function list(es) { return '<ul class="pc-list">' + es.map(row).join('') + '</ul>'; }
  function card(t) {
    var f = P.figures(t, entries(), S.pettyPending(t.id)), u = me(), mineTin = u && (t.users || []).indexOf(u.id) >= 0, c = COLOURS.indexOf(t.colour) >= 0 ? t.colour : COLOURS[0];
    return '<li class="pc-tin' + (f.low ? ' low' : '') + '" style="--c:' + c + '"><div class="pc-tin-h"><b>' + esc(t.name) + '</b><span class="pc-kind">' + (t.kind === 'personal' ? T('Personal') : T('Shared')) + '</span></div>' +
      '<p class="pc-big"><span>' + esc(money(f.cash)) + '</span> <small>' + T('Cash in the tin') + '</small></p>' +
      (f.low ? '<p class="pc-low">' + T('Running low') + '</p>' : '') +
      (f.waiting.count ? '<p class="pc-small">' + T('Waiting for approval: {amount}', { amount: money(f.waiting.total) }) + '</p>' : '') +
      (seesAll() && f.owed.count ? '<p class="pc-small">' + T('To pay back: {amount}', { amount: money(f.owed.total) }) + '</p>' : '') +
      (f.slipToAdd && seesAll() ? '<p class="pc-small">' + TN('{n} slip still to come', '{n} slips still to come', f.slipToAdd) + '</p>' : '') +
      '<div class="pc-tin-f">' + (mineTin ? '<button class="btn small primary" data-act="petty:spend" data-tin="' + esc(t.id) + '">' + T('Record a spend') + '</button>' : '') +
      (boss() ? '<button class="btn small" data-act="petty:topup" data-tin="' + esc(t.id) + '">' + T('Top up') + '</button>' : '') + '</div></li>';
  }

  /* ---------- the page ---------- */
  function render(parts) {
    var tab = (parts && parts[0]) || '', approver = seesAll(), todo = actionable().length, w = who();
    if (tab === 'waiting' && !approver) tab = '';
    var ts = tins(), mineList = mineToFinish();
    var more = [];
    if (boss()) more.push('<button class="btn ghost" data-act="petty:topup">' + T('Top up a tin…') + '</button>', '<button class="btn ghost" data-act="petty:tins">' + T('Tins…') + '</button>');
    if (admin() || senior()) more.push('<button class="btn ghost" data-act="petty:settings">' + T('Petty cash settings…') + '</button>');
    var html = '<div class="page-head pc-head"><div><h1>' + T('Petty cash') + '</h1><p class="lead">' + T('Small spends from the church’s cash tins – with a photo of every slip.') + '</p></div>' +
      '<div class="btns">' + (more.length ? H.menu(T('More'), more) : '') + (usable().length ? '<button class="btn primary" data-act="petty:spend">' + H.icon('M12 5v14M5 12h14', 16) + ' ' + T('Record a spend') + '</button>' : '') + '</div></div>';
    html += '<nav class="seg"><a href="#/petty"' + (tab === '' ? ' class="on"' : '') + '>' + T('Tins') + '</a>' +
      (approver ? '<a href="#/petty/waiting"' + (tab === 'waiting' ? ' class="on"' : '') + '>' + T('Waiting for approval') + (todo ? ' <span class="badge">' + todo + '</span>' : '') + '</a>' : '') +
      '<a href="#/petty/spends"' + (tab === 'spends' ? ' class="on"' : '') + '>' + (approver ? T('All spends') : T('My spends')) + '</a></nav>';
    if (tab === 'waiting') {
      var wt = entries().filter(function (e) { return e.status === 'waiting'; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
      return html + (wt.length ? list(wt) : '<div class="empty pc-empty"><p>' + T('Nothing is waiting for approval.') + '</p></div>');
    }
    if (tab === 'spends') {
      var all = entries().slice().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : (a.createdAt || '') < (b.createdAt || '') ? 1 : -1; });
      return html + (all.length ? list(all.slice(0, 60)) + (all.length > 60 ? '<p class="muted">' + T('Showing the latest 60.') + '</p>' : '') :
        '<div class="empty pc-empty"><p>' + T('No spends yet.') + '</p>' + (usable().length ? '<button class="btn primary" data-act="petty:spend">' + T('Record a spend') + '</button>' : '') + '</div>');
    }
    if (!ts.length) {
      return html + '<div class="empty pc-empty"><p>' + (boss() ? T('There are no tins yet. Make the first one, then top it up.') : T('There is no tin for you yet. Ask the Keeper to set one up.')) + '</p>' +
        (boss() ? '<button class="btn primary" data-act="petty:tinform">' + T('Make a tin') + '</button>' : '') + '</div>';
    }
    if (mineList.length) html += '<section class="pc-need"><h2>' + T('Waiting for you') + '</h2>' + list(mineList) + '</section>';
    if (approver) {
      var owed = ts.reduce(function (n, t) { return n + P.owed(entries(), t.id).total; }, 0), total = ts.reduce(function (n, t) { return n + P.figures(t, entries(), S.pettyPending(t.id)).cash; }, 0);
      html += '<p class="pc-sum"><span>' + T('All tins together: {amount}', { amount: money(total) }) + '</span>' + (owed ? '<span>' + T('To pay back: {amount}', { amount: money(owed) }) + '</span>' : '') + '</p>';
    }
    return html + '<ul class="pc-tins">' + ts.map(card).join('') + '</ul>';
  }

  /* ---------- messages for the person ---------- */
  function friendly(x) {
    var m = x && x.message || '', hit = /^There is only (.+) in this tin\.$/.exec(m);
    if (hit) return T('There is only {amount} in this tin.', { amount: hit[1] });
    var extra = ['The photo is too big. Please take it again.', 'This tin no longer exists.', 'Only a draft can be thrown away.'];
    return x && (x.petty || extra.indexOf(m) >= 0) ? T(m) : T('That didn’t save – please try again.');
  }
  function showErr(x, again) {
    var el = document.getElementById('pc-err'), msg = friendly(x);
    if (!el) { H.toast(msg); return; }
    el.innerHTML = esc(msg) + (again && boss() && /^There is only/.test(x.message || '') ? ' <button type="button" class="btn small" data-act="petty:anyway">' + T('Let it go below zero') + '</button>' : '');
    retry = again || null;
  }
  /** Make a change with Petty, save it, and close the dialog – or say plainly why not. */
  function change(make, done, opts) {
    var x; try { x = make(); } catch (er) { showErr(er); return; }
    var run = function (below) {
      S.pettySave(x, Object.assign({}, opts || {}, below ? { allowBelow: true } : {})).then(function () { H.closeModal(); H.render(); H.toast(T(S.offline() ? 'Kept on your phone – it will be sent when you’re back online.' : done)); }, function (er) { showErr(er, function () { run(true); }); });
    };
    run(false);
  }
  /** No signal: a spend of one's own is kept on the phone and sent later (Store.pettySave); everything else needs a connection. */
  function noSignal() { return S.offline() && !S.savesOffline(); }
  function offlineNote(spend) {
    if (!S.offline()) return '';
    return '<p class="pc-err pc-off" role="status">' + (spend && S.savesOffline() ? T('You’re offline: this spend is kept on your phone and sent when you’re back online.')
      : spend ? T('Spends need a connection on a shared or public computer.') : T('This needs a connection. Please try again when you’re back online.')) + '</p>';
  }

  /* ---------- the slip photo (made small on the phone before it is sent) ---------- */
  function shrink(file) {
    return new Promise(function (ok, fail) {
      if (!file || !/^image\//.test(file.type)) return fail(new Error('not a picture'));
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var k = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight)), cv = document.createElement('canvas'), q = 0.72, out;
        cv.width = Math.max(1, Math.round(img.naturalWidth * k)); cv.height = Math.max(1, Math.round(img.naturalHeight * k));
        var g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url);
        out = cv.toDataURL('image/jpeg', q);
        while (out.length > 390000 && q > 0.3) { q -= 0.1; out = cv.toDataURL('image/jpeg', q); }
        ok(out);
      };
      img.onerror = function () { URL.revokeObjectURL(url); fail(new Error('could not read')); };
      img.src = url;
    });
  }
  function showSlip(data) {
    var box = document.getElementById('pc-slipimg'), msg = document.getElementById('pc-slipmsg');
    if (box) { box.src = data || ''; box.hidden = !data; }
    if (msg) msg.textContent = data ? T('Change the photo') : T('Take a photo of the slip');
  }

  /* ---------- recording a spend (saved by itself as a draft) ---------- */
  function spendDialog(e, tinId) {
    var us = usable();
    if (!e) {
      if (!us.length) { H.toast(T('There is no tin for you yet. Ask the Keeper to set one up.')); return; }
      e = P.newSpend(tinId && us.some(function (t) { return t.id === tinId; }) ? tinId : us[0].id, me().id, 'paid'); e.id = newId();
    }
    var isNew = e.status === 'draft', saved = !!S.get('pettyEntries', e.id);
    form = { e: e, kind: saved || e.status !== 'draft' ? e.kind : '', slipData: '', pendingSlip: '', saved: saved, chain: Promise.resolve() };
    var tinList = us.some(function (t) { return t.id === e.tin; }) ? us : us.concat([tinOf(e.tin)]);
    var title = e.status === 'cash-out' ? T('Add the slip') : e.status === 'sent-back' ? T('Sent back to you') : T('Record a spend');
    H.modal(H.dialogHead(title, e.status === 'cash-out' ? T('You took {amount} from the tin. Add the slip and what it really cost.', { amount: money(e.taken) }) : T('Saved by itself as you go – no Save button.')) +
      '<div class="dlg-body pc-form">' + offlineNote(true) +
      (e.status === 'sent-back' && e.backNote ? '<p class="pc-back"><b>' + T('Please fix:') + '</b> ' + esc(e.backNote) + '</p>' : '') +
      (tinList.length > 1 ? '<label class="field req">' + T('Which tin?') + '<select id="pc-tin" class="pc-f"' + (isNew ? '' : ' disabled') + '>' + tinList.map(function (t) {
        return '<option value="' + esc(t.id) + '"' + (t.id === e.tin ? ' selected' : '') + '>' + esc(t.name) + '</option>'; }).join('') + '</select></label>' : '<input type="hidden" id="pc-tin" value="' + esc(e.tin) + '">') +
      (isNew ? '<div class="pc-kinds" role="radiogroup" aria-label="' + esc(T('What happened?')) + '">' +
        ['cash', 'paid'].map(function (k) { return '<button type="button" class="pc-kindbtn" role="radio" aria-checked="false" data-act="petty:kind" data-k="' + k + '">' +
          (k === 'cash' ? T('I took cash') : T('I paid and need reimbursing')) + '</button>'; }).join('') + '</div>' : '') +
      '<label class="field req">' + T('Amount') + '<input id="pc-amt" class="pc-f" inputmode="decimal" autocomplete="off" placeholder="0.00" value="' + (e.amount ? esc(String(e.amount / 100)) : '') + '"></label>' +
      '<label class="field req">' + T('What was it for?') + '<input id="pc-what" class="pc-f" maxlength="200" value="' + esc(e.what || '') + '"></label>' +
      '<label class="field">' + T('Category') + '<select id="pc-cat" class="pc-f"><option value=""></option>' + P.CATEGORIES.map(function (c) {
        return '<option value="' + esc(c) + '"' + (c === e.category ? ' selected' : '') + '>' + esc(T(c)) + '</option>'; }).join('') + '</select></label>' +
      '<label class="field">' + T('Date') + '<input id="pc-date" class="pc-f" type="date" value="' + esc(e.date) + '" max="' + esc(H.today()) + '"></label>' +
      '<div class="field req"><span>' + T('Photo of the slip') + '</span><label class="pc-slip"><input type="file" id="pc-file" accept="image/*" capture="environment"><span id="pc-slipmsg">' +
        (e.slipAt ? T('Change the photo') : T('Take a photo of the slip')) + '</span></label><img id="pc-slipimg" alt="' + esc(T('The slip')) + '" hidden>' +
        '<small>' + T('Please don’t photograph card numbers.') + '</small></div>' +
      '<label class="field">' + T('A note (if you like)') + '<textarea id="pc-note" class="pc-f" rows="2" maxlength="300">' + esc(e.note || '') + '</textarea></label>' +
      '<p class="pc-over" id="pc-over" hidden>' + T('This is over {amount}, so a second approver will be asked as well.', { amount: money(P.level(S.settings())) }) + '</p>' +
      '<p class="pc-err" id="pc-err" role="alert"></p><p class="pc-saved" id="pc-saved" role="status"></p></div>' +
      '<div class="dlg-foot">' + (e.status === 'draft' ? '<button class="btn ghost" id="pc-throw" data-act="petty:throw"' + (saved ? '' : ' hidden') + '>' + T('Throw this draft away') + '</button>' : '') +
      '<button class="btn" id="pc-cashout" data-act="petty:cashout" hidden>' + T('I have the cash – slip to follow') + '</button>' +
      '<button class="btn primary" id="pc-send" data-act="petty:send" disabled>' + T('Send for approval') + '</button></div>', title, true);
    if (e.kind && isNew && saved) pickKind(e.kind, true);
    if (e.slipAt) S.pettySlip(e.id).then(function (d) { if (form && form.e.id === e.id && d) { form.slipData = d; showSlip(d); } });
    wire(); refresh();
  }
  function wire() {
    document.querySelectorAll('.pc-form .pc-f').forEach(function (el) {
      el.addEventListener('input', refresh);
      el.addEventListener('change', function () { refresh(); autosave(); });
    });
    var f = document.getElementById('pc-file');
    if (f) f.addEventListener('change', function () {
      var file = f.files && f.files[0]; if (!file) return;
      shrink(file).then(function (d) { form.slipData = d; form.pendingSlip = d; showSlip(d); refresh(); autosave(); }, function () { showErr(new Error('')); });
    });
  }
  function readForm() {
    var e = form.e, a = P.cents(val('pc-amt'));
    e.tin = val('pc-tin') || e.tin; e.what = val('pc-what'); e.category = val('pc-cat'); e.date = val('pc-date') || e.date; e.note = val('pc-note');
    e.amount = isNaN(a) ? 0 : a; e.kind = form.kind || e.kind;
    return e;
  }
  function hasSlip() { return !!(form.slipData || form.e.slipAt); }
  function formOpen() { return !!form && !!document.getElementById('pc-send'); }   // the form is still on screen (not closed while a photo was being made small)
  function refresh() {
    if (!formOpen()) return;
    var e = readForm(), send = document.getElementById('pc-send'), co = document.getElementById('pc-cashout'), over = document.getElementById('pc-over');
    var kindOk = !!form.kind || e.status !== 'draft';
    if (send) send.disabled = noSignal() || !(kindOk && e.amount > 0 && e.what && hasSlip());
    if (co) { co.hidden = !(e.status === 'draft' && form.kind === 'cash'); co.disabled = noSignal() || !(e.amount > 0); }
    if (over) over.hidden = !(e.amount > P.level(S.settings()));
  }
  function pickKind(k, quiet) {
    if (!form) return;
    document.querySelectorAll('.pc-kindbtn').forEach(function (b) { var on = b.dataset.k === k; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
    var changed = form.kind && form.kind !== k;
    form.kind = k; form.e.kind = k;
    if (changed && form.saved) {   // the kind can't change once saved: start a fresh draft (the photo goes with it)
      var old = form.e.id;
      form.chain = form.chain.then(function () { return S.pettyDeleteDraft(old); }).then(function () {
        form.e.id = newId(); form.e.kind = form.kind; delete form.e.slipAt; form.saved = false; form.pendingSlip = form.slipData || '';
      }, function (x) { showErr(x); });
    }
    refresh(); if (!quiet) autosave();
  }
  function autosave() {
    if (!formOpen() || !form.kind && form.e.status === 'draft' || noSignal()) return;
    readForm();
    if (!form.e.what && !form.e.amount && !hasSlip() && !form.saved) return;
    form.chain = form.chain.then(function () {
      if (formOpen()) readForm();   // an earlier save has just replaced form.e with what it saved: put what is on screen now back on it
      var slip = form.pendingSlip; form.pendingSlip = '';
      return S.pettySave(form.e, slip ? { slip: slip } : {}).then(function (saved) {
        form.e = saved; form.saved = true;
        var el = document.getElementById('pc-saved'); if (el) el.textContent = T(S.offline() ? 'Draft kept on your phone' : 'Draft saved');
        var th = document.getElementById('pc-throw'); if (th) th.hidden = false;
        var err = document.getElementById('pc-err'); if (err) err.textContent = '';
      }, function (x) { if (slip && !form.pendingSlip) form.pendingSlip = slip; showErr(x); });
    });
  }
  function send() {
    if (!form) return;
    var e = readForm(); if (!e.slipAt && form.slipData) e.slipAt = new Date().toISOString();
    var slip = form.pendingSlip;
    form.chain.then(function () {
      change(function () { return P.submit(e); }, 'Sent for approval', slip ? { slip: slip } : {});
    });
  }
  function cashout() {
    if (!form) return;
    var e = readForm(), slip = form.pendingSlip;
    form.chain.then(function () {
      change(function () { return P.cashOut(e, e.amount); }, 'Recorded – add the slip when you have it', slip ? { slip: slip } : {});
    });
  }
  function throwAway() {
    if (!form) return;
    form.chain.then(function () {
      var id = form.e.id;
      if (!form.saved) { form = null; H.closeModal(); return; }
      return S.pettyDeleteDraft(id).then(function () { form = null; H.closeModal(); H.render(); }, function (x) { showErr(x); });
    });
  }

  /* ---------- one entry: what it says, and what this person may do with it ---------- */
  function openEntry(id) {
    var e = S.get('pettyEntries', id); if (!e) return;
    var u = me();
    if (e.type === 'spend' && u && e.by === u.id && ['draft', 'cash-out', 'sent-back'].indexOf(e.status) >= 0) { spendDialog(e); return; }
    viewDialog(e);
  }
  function line(label, v) { return v ? '<div><dt>' + esc(label) + '</dt><dd>' + v + '</dd></div>' : ''; }
  function viewDialog(e) {
    var t = tinOf(e.tin), w = who(), may = e.type === 'spend' ? mayApproveNow(e) : '', needs = P.needs(e, S.settings()), spender = w.ids.indexOf(e.by) >= 0;
    var buttons = '', menu = [];
    if (may) buttons += '<button class="btn primary" data-act="petty:approve" data-id="' + esc(e.id) + '">' + T('Approve') + '</button>';
    if (e.status === 'waiting' && (w.keeper || w.admin || w.council)) buttons += '<button class="btn" data-act="petty:ask" data-k="back" data-id="' + esc(e.id) + '">' + T('Send back…') + '</button>';
    if (e.type === 'spend' && e.kind === 'paid' && e.status === 'approved' && boss()) buttons += '<button class="btn primary" data-act="petty:payback" data-id="' + esc(e.id) + '">' + T('Mark as paid back') + '</button>';
    if (admin() && !spender && e.type === 'spend' && !e.slipLost && ['cash-out', 'sent-back', 'waiting'].indexOf(e.status) >= 0)
      menu.push('<button class="btn ghost" data-act="petty:ask" data-k="lost" data-id="' + esc(e.id) + '">' + T('The slip is lost…') + '</button>');
    if (boss() && e.status !== 'voided' && e.status !== 'draft' && !(spender && e.type === 'spend')) menu.push('<button class="menu-danger" data-act="petty:ask" data-k="void" data-id="' + esc(e.id) + '">' + T('Void this…') + '</button>');
    var steps = '';
    if (e.status === 'waiting') steps = '<p class="pc-need-line">' + (needs.keeper && !e.slipLost ? T('Waiting for the Keeper.') : '') + (needs.second ? ' ' + T('Waiting for a second approver.') : '') + '</p>';
    H.modal(H.dialogHead(e.type === 'topup' ? T('Top-up') : (e.what || T('A spend')), t.name) +
      '<div class="dlg-body pc-view"><p class="pc-viewamt">' + esc((e.type === 'topup' ? '+' : '') + money(shown(e))) + ' ' + tag(e.status) + '</p>' + steps +
      '<dl class="pc-dl">' + line(T('Tin'), esc(t.name)) + line(T('Who'), esc(personName(e.by))) + line(T('Date'), esc(H.fmt(e.date, true))) +
      (e.type === 'spend' ? line(T('What happened'), esc(e.kind === 'cash' ? T('I took cash') : T('I paid and need reimbursing'))) : '') +
      (e.kind === 'cash' && e.taken && e.taken !== e.amount ? line(T('Cash taken'), esc(money(e.taken))) : '') +
      line(T('Category'), esc(e.category ? T(e.category) : '')) + line(T('Note'), esc(e.note || '')) + line(T('Sent back because'), esc(e.backNote || '')) +
      line(T('First approved by'), e.keeperOk ? esc(personName(e.keeperOk)) : '') + line(T('Second approver'), e.secondOk ? esc(personName(e.secondOk)) : '') +
      line(T('Paid back by'), e.paidBy ? esc(personName(e.paidBy)) : '') +
      (e.slipLost ? line(T('The slip is lost'), esc(e.slipLost.reason || '')) : '') + (e.voidReason ? line(T('Voided because'), esc(e.voidReason)) : '') + '</dl>' +
      (e.type === 'spend' && e.slipAt ? '<div class="pc-slipview" id="pc-slipview"><p class="muted">' + T('Loading the slip…') + '</p></div>' : '') +
      '<p class="pc-err" id="pc-err" role="alert"></p></div>' +
      '<div class="dlg-foot">' + (menu.length ? H.menu(T('More'), menu) : '') + buttons + '</div>', e.what || T('Top-up'), true);
    if (e.type === 'spend' && e.slipAt) S.pettySlip(e.id).then(function (d) {
      var box = document.getElementById('pc-slipview'); if (!box) return;
      box.innerHTML = d ? '<img src="' + esc(d) + '" alt="' + esc(T('The slip')) + '">' : '<p class="muted">' + T('The slip can’t be shown.') + '</p>';
    });
  }
  function approve(id) { var e = S.get('pettyEntries', id); if (e) change(function () { return P.approve(e, who(), tinOf(e.tin), S.settings(), S.now()); }, 'Approved'); }
  function payback(id) { var e = S.get('pettyEntries', id); if (e) change(function () { return P.reimburse(e, who(), S.now()); }, 'Marked as paid back'); }
  var ASK = { back: [TX('Send it back'), TX('What does the person need to fix?'), TX('Send back')], lost: [TX('The slip is lost'), TX('Why is the slip lost?'), TX('Approve without a slip')],
    void: [TX('Void this'), TX('Why is this being voided?'), TX('Void it')] };
  function ask(k, id) {
    var a = ASK[k]; if (!a) return;
    H.modal(H.dialogHead(T(a[0])) + '<div class="dlg-body"><label class="field req">' + T(a[1]) + '<textarea id="pc-reason" rows="3" maxlength="300"></textarea></label><p class="pc-err" id="pc-err" role="alert"></p></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn primary" data-act="petty:asked" data-k="' + k + '" data-id="' + esc(id) + '">' + T(a[2]) + '</button></div>', T(a[0]));
  }
  function asked(k, id) {
    var e = S.get('pettyEntries', id); if (!e) return; var note = val('pc-reason'), w = who(), s = S.settings();
    var make = k === 'back' ? function () { return P.sendBack(e, w, note, S.now()); } : k === 'lost' ? function () { return P.lostSlip(e, w, note, s, S.now()); } :
      function () { return P.voidEntry(e, w, note, S.now(), tinOf(e.tin)); };
    change(make, k === 'back' ? 'Sent back' : k === 'lost' ? 'Marked as lost' : 'Voided');
  }

  /* ---------- top up ---------- */
  function topupDialog(tinId) {
    var ts = tins(); if (!boss() || !ts.length) { H.toast(T('Make a tin first.')); return; }
    H.modal(H.dialogHead(T('Top up a tin'), T('Cash you have put into the tin.')) + '<div class="dlg-body">' + offlineNote() +
      '<label class="field req">' + T('Which tin?') + '<select id="pc-tin">' + ts.map(function (t) { return '<option value="' + esc(t.id) + '"' + (t.id === tinId ? ' selected' : '') + '>' + esc(t.name) + '</option>'; }).join('') + '</select></label>' +
      '<label class="field req">' + T('Amount') + '<input id="pc-amt" inputmode="decimal" autocomplete="off" placeholder="0.00"></label>' +
      '<label class="field">' + T('A note (if you like)') + '<input id="pc-note" maxlength="300"></label><p class="pc-err" id="pc-err" role="alert"></p></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn primary" data-act="petty:topupsave">' + T('Top up') + '</button></div>', T('Top up a tin'));
  }
  function topupSave() {
    var a = P.cents(val('pc-amt'));
    change(function () { return P.newTopUp(val('pc-tin'), me().id, isNaN(a) ? 0 : a, val('pc-note')); }, 'Topped up');
  }

  /* ---------- tins (Keepers and Administrators) ---------- */
  function tinsDialog() {
    var ts = allTins();
    H.modal(H.dialogHead(T('Tins'), T('A tin is shared by several people or kept by one.')) + '<div class="dlg-body">' +
      (ts.length ? '<ul class="pc-list">' + ts.map(function (t) {
        return '<li><button type="button" class="pc-row" data-act="petty:tinform" data-id="' + esc(t.id) + '"><span class="pc-w"><b>' + esc(t.name) + '</b><small>' +
          (t.active === false ? T('Not in use') : (t.kind === 'personal' ? T('Personal') : T('Shared'))) + '</small></span><span class="pc-a">' + esc(money(t.cash || 0)) + '</span></button></li>'; }).join('') + '</ul>' :
        '<p class="muted">' + T('There are no tins yet.') + '</p>') + '</div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Close') + '</button><button class="btn primary" data-act="petty:tinform">' + T('Make a tin') + '</button></div>', T('Tins'));
  }
  function staff() {
    return S.find('people', function (p) { return p.active !== false && !p.binnedAt && !p.mergedInto && STAFF.indexOf(p.appRole || 'member') >= 0; })
      .sort(function (a, b) { return H.name(a).localeCompare(H.name(b)); });
  }
  if (typeof document !== 'undefined') document.addEventListener('input', function (ev) {
    var f = ev.target; if (!f.classList || !f.classList.contains('pc-filter')) return;
    var q = f.value.trim(); f.parentNode.querySelectorAll('.pc-person').forEach(function (l) { l.hidden = !!q && !H.matches(l.textContent, q) && !l.querySelector('input').checked; });
  });
  /** A short list of people to tick, the ones already chosen first, with a box to narrow it when it is long. */
  function peopleChecks(cls, chosen) {
    var ps = staff().slice().sort(function (a, b) { return (chosen.indexOf(b.id) >= 0) - (chosen.indexOf(a.id) >= 0); });
    return (ps.length > 8 ? '<input type="search" class="pc-filter" data-for="' + cls + '" placeholder="' + esc(T('Type part of a name to narrow the list')) + '" aria-label="' + esc(T('Type part of a name to narrow the list')) + '" autocomplete="off">' : '') +
      '<div class="pc-people">' + ps.map(function (p) {
        return '<label class="pc-check pc-person"><input type="checkbox" class="' + cls + '" value="' + esc(p.id) + '"' + (chosen.indexOf(p.id) >= 0 ? ' checked' : '') + '>' + H.avatar(p, 26) + '<span>' + esc(H.name(p)) + '</span></label>'; }).join('') + '</div>';
  }
  function tinForm(id) {
    var t = id ? S.get('pettyTins', id) : null, kind = t ? t.kind : 'shared', col = t && t.colour || COLOURS[0], users = t ? t.users || [] : [];
    H.modal(H.dialogHead(t ? T('Change this tin') : T('Make a tin')) + '<div class="dlg-body pc-form">' + offlineNote() +
      '<label class="field req">' + T('Name') + '<input id="pt-name" maxlength="60" value="' + esc(t ? t.name : '') + '" placeholder="' + esc(T('The office tin')) + '"></label>' +
      '<label class="field">' + T('Kept by') + '<select id="pt-kind" data-plain><option value="shared"' + (kind === 'shared' ? ' selected' : '') + '>' + T('Several people (shared)') + '</option><option value="personal"' + (kind === 'personal' ? ' selected' : '') + '>' + T('One person (personal)') + '</option></select></label>' +
      '<fieldset class="field req pc-users"><legend>' + T('Who may spend from it?') + '</legend>' + peopleChecks('pt-user', users) + '</fieldset>' +
      '<label class="field">' + T('The usual amount in the tin') + '<input id="pt-float" inputmode="decimal" value="' + (t && t.float ? esc(String(t.float / 100)) : '') + '" placeholder="0.00"></label>' +
      '<label class="field">' + T('Say it is running low under') + '<input id="pt-low" inputmode="decimal" value="' + (t && t.low ? esc(String(t.low / 100)) : '') + '" placeholder="0.00"></label>' +
      '<div class="field"><span>' + T('Colour') + '</span><div class="pc-cols" id="pt-cols" data-c="' + esc(col) + '">' + COLOURS.map(function (c) {
        return '<button type="button" class="pc-col' + (c === col ? ' on' : '') + '" style="--c:' + c + '" data-act="petty:colour" data-c="' + c + '" aria-label="' + esc(c) + '"></button>'; }).join('') + '</div></div>' +
      (t ? '<label class="pc-check"><input type="checkbox" id="pt-off"' + (t.active === false ? ' checked' : '') + '> ' + T('Not in use any more') + '</label>' : '') +
      '<p class="pc-err" id="pc-err" role="alert"></p></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="petty:tins">' + T('Back') + '</button><button class="btn primary" data-act="petty:tinsave"' + (t ? ' data-id="' + esc(t.id) + '"' : '') + '>' + T('Save') + '</button></div>', t ? T('Change this tin') : T('Make a tin'), true);
  }
  function tinSave(id) {
    var old = id ? S.get('pettyTins', id) : null, f = P.cents(val('pt-float')), l = P.cents(val('pt-low'));
    var users = Array.prototype.map.call(document.querySelectorAll('.pt-user:checked'), function (el) { return el.value; }), kind = val('pt-kind') || 'shared';
    var err = document.getElementById('pc-err');
    if (!val('pt-name')) { err.textContent = T('Give the tin a name.'); return; }
    if (kind === 'personal' && users.length !== 1) { err.textContent = T('A personal tin belongs to exactly one person.'); return; }
    if (!users.length) { err.textContent = T('Choose who may spend from it.'); return; }
    var off = document.getElementById('pt-off'), c = (document.getElementById('pt-cols') || {}).dataset;
    var t = Object.assign({}, old || {}, { name: val('pt-name'), kind: kind, users: users, float: isNaN(f) ? 0 : f, low: isNaN(l) ? 0 : l, colour: c ? c.c : COLOURS[0], active: !(off && off.checked) });
    S.pettyTinSave(t).then(function () { tinsDialog(); H.render(); H.toast(T('Saved')); }, function (x) { showErr(x); });
  }

  /* ---------- settings (Administrators and the Rector) ---------- */
  function settingsDialog() {
    var st = S.settings() || {}, ks = P.keepers(st);
    H.modal(H.dialogHead(T('Petty cash settings')) + '<div class="dlg-body pc-form">' + offlineNote() +
      '<fieldset class="field pc-users"><legend>' + T('Keepers') + '</legend><small>' + T('The Keeper checks the slips, tops the tins up and pays people back.') + '</small>' + peopleChecks('ps-keeper', ks) + '</fieldset>' +
      '<label class="field">' + T('A second approver is needed over') + '<input id="ps-level" inputmode="decimal" value="' + esc(String(P.level(st) / 100)) + '"><small>' + T('Spends over this amount need an Administrator or a Council member as well.') + '</small></label>' +
      '<label class="pc-check"><input type="checkbox" id="ps-self"' + (st.pettySelfApprove === true ? ' checked' : '') + '> ' + T('People may approve their own spends') + '</label>' +
      '<small>' + T('Off: someone else always approves. On: a Keeper’s own spend up to the amount above can be approved by themselves. Over it, someone else always must.') + '</small>' +
      '<p class="pc-err" id="pc-err" role="alert"></p></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn primary" data-act="petty:settingssave">' + T('Save') + '</button></div>', T('Petty cash settings'), true);
  }
  function settingsSave() {
    var lv = P.cents(val('ps-level')), ks = Array.prototype.map.call(document.querySelectorAll('.ps-keeper:checked'), function (el) { return el.value; });
    if (isNaN(lv)) { document.getElementById('pc-err').textContent = T('Write the amount in numbers, like 500.'); return; }
    if (!ks.length) { document.getElementById('pc-err').textContent = T('Choose at least one Keeper.'); return; }
    var cur = S.settings() || {};
    S.setSettings({ keepers: Object.assign({}, cur.keepers || {}, { petty: ks }), pettyLevel: lv, pettySelfApprove: !!(document.getElementById('ps-self') || {}).checked }, 'Petty cash: changed the settings');
    H.closeModal(); H.render(); H.toast(T('Saved'));
  }

  /* ---------- the menu entry, the badge and the To do list ---------- */
  function todos() {
    var out = [], u = me(); if (!u) return out;
    var n = actionable().length, slips = mineToFinish();
    if (n) out.push({ text: TN('{n} spend waiting for your approval', '{n} spends waiting for your approval', n), href: '#/petty/waiting', priority: true });
    var back = slips.filter(function (e) { return e.status === 'sent-back'; }).length, slip = slips.filter(function (e) { return e.status === 'cash-out'; }).length;
    if (back) out.push({ text: TN('{n} spend was sent back to you', '{n} spends were sent back to you', back), href: '#/petty' });
    if (slip) out.push({ text: TN('{n} slip still to add', '{n} slips still to add', slip), href: '#/petty' });
    return out;
  }

  H.register({
    id: 'petty', name: 'Petty cash', desc: 'Cash tins for small spends, with slip photos, approvals and top-ups', tint: '#2F7D6B', optIn: true, roles: [], perm: 'petty.use', icon: TINS,
    also: function () { return council(); },
    stat: function () {
      var n = actionable().length, ts = tins();
      return n ? TN('{n} waiting for you', '{n} waiting for you', n) : ts.length ? TN('{n} tin', '{n} tins', ts.length) : T('Cash tins for small spends, with slip photos, approvals and top-ups');
    },
    badge: function () { return actionable().length; },
    todos: todos,
    render: render,
    actions: {
      open: function (el) { openEntry(el.dataset.id); },
      spend: function (el) { spendDialog(null, el.dataset.tin || ''); },
      kind: function (el) { pickKind(el.dataset.k); },
      send: send, cashout: cashout, throw: throwAway,
      approve: function (el) { approve(el.dataset.id); },
      payback: function (el) { payback(el.dataset.id); },
      ask: function (el) { ask(el.dataset.k, el.dataset.id); },
      asked: function (el) { asked(el.dataset.k, el.dataset.id); },
      anyway: function () { if (retry) retry(); },
      topup: function (el) { topupDialog(el.dataset.tin || ''); },
      topupsave: topupSave,
      tins: tinsDialog,
      tinform: function (el) { tinForm(el.dataset.id || ''); },
      tinsave: function (el) { tinSave(el.dataset.id || ''); },
      colour: function (el) {
        var box = document.getElementById('pt-cols'); if (!box) return; box.dataset.c = el.dataset.c;
        box.querySelectorAll('.pc-col').forEach(function (b) { b.classList.toggle('on', b === el); });
      },
      settings: settingsDialog,
      settingssave: settingsSave
    }
  });
})();
