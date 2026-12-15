/* Church & Trellis – Petty cash: cash tins for small spends (docs/PETTY-CASH-PLAN.md, stage 1).
 * Staff record a spend against a tin ("I took cash" or "I paid and need reimbursing") with a photo of the slip; the Keeper
 * (and, over the level, a second approver) approves it; the Keeper tops the tin up and pays people back. The sums and the
 * "who may approve" decisions are all in js/petty.js (Petty) and enforced by firestore.rules – this file only shows them.
 * Off until an Administrator switches it on (Settings → Apps). Routes: #/petty (the tins), #/petty/waiting (approvers),
 * #/petty/spends (the list of spends). Words: js/i18n/petty.js. The look: css/petty.css. POPIA: docs/POPIA.md "Petty cash".
 * Stage 2, month end: the Month end tab (#/petty/month: Keepers count the cash and close a month; the closed months), an adjustment from a count waits
 * on Waiting for approval for an Administrator, a month is confirmed once by a second person, and the month summary (#/petty/summary/<tin>/<YYYY-MM>) is printed
 * or downloaded. Offline, a person's own spend waits on their phone (Store.pettySave).
 * Stage 3 (rules and data by Opus; screens by Sonnet): the low-balance To do, the year's petty cash total on a month summary,
 * the Reports tab (#/petty/reports: a year, quarter, month or any dates; Print and Download; sums in js/petty-report.js), Move cash between tins… (More menu, Keepers and
 * Administrators – a transfer waits for someone else to approve it on Waiting for approval; both tins move once approved), and the
 * own-spend switch per tin in Petty cash settings (Administrators and the Rector). Transfers need a connection. */
(function () {
  'use strict';
  var H = Hub, S = Store, P = Petty, R = PettyReport, T = I18n.t, TN = I18n.tn, esc = H.esc;
  var TX = function (s) { return s; };
  var TINS = 'M4 8h16v11H4zM4 8l2-4h12l2 4M9 13h6';
  var COLOURS = ['#2F7D6B', '#3B6FB0', '#B07A2A', '#8E3FB5', '#C2564B', '#5C7A29'];
  var STATUS = { draft: TX('Draft'), 'cash-out': TX('Slip to add'), waiting: TX('Waiting for approval'), 'sent-back': TX('Sent back'),
    approved: TX('Approved'), reimbursed: TX('Paid back'), voided: TX('Voided') };
  var STAFF = ['admin', 'pastor', 'rosters', 'kids'];
  var form = null;       // the spend being filled in: { e, kind, slipData, pendingSlip, saved, chain }
  var rp = { kind: 'year', year: '', quarter: '', month: '', from: '', to: '', tin: '', which: 'both' };   // what the Reports tab shows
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
  function seesAll() { return P.seesEverything(who()); }
  function who() { var u = me(); return { id: u ? u.id : '', ids: u ? [u.id] : [], admin: admin(), keeper: keeper(), council: council(), rector: senior() }; }

  /* ---------- the records ---------- */
  function byName(a, b) { return String(a.name || '').localeCompare(String(b.name || '')); }
  function allTins() { return S.list('pettyTins').slice().sort(byName); }
  function tins() { return allTins().filter(function (t) { return t.active !== false; }); }
  function entries() { return S.list('pettyEntries'); }
  function tinOf(id) { return S.get('pettyTins', id) || { id: id, name: '', cash: 0 }; }
  function usable() { var u = me(); return u ? tins().filter(function (t) { return (t.users || []).indexOf(u.id) >= 0; }) : []; }
  /** A person's name on a petty cash record: from the people the reader can see, else the name kept with the records (pettyNames –
   *  a Council member who isn't on the staff, someone who has left or isn't in the church directory). */
  function personName(id) { var p = S.get('people', id), n = S.get('pettyNames', id); return p ? H.name(p) : n && n.name ? n.name : T('Someone'); }
  /** The symbol to show before an amount: the church's confirmed currency (Settings), or R – what every church saw before this was built – until one is confirmed. */
  function sym() { var c = window.Coffee && Coffee.confirmed(S.settings()); return c ? Coffee.currency(c).sym : 'R'; }
  function money(c) { return P.money(c, sym()); }
  /** 'YYYY-MM' as "Nov 2026". */
  function mname(m) { return m ? I18n.mon()[+String(m).slice(5, 7) - 1] + ' ' + String(m).slice(0, 4) : ''; }
  function monthsAll() { return S.list('pettyMonths'); }
  function monthOfTin(tinId, m) { return S.get('pettyMonths', P.monthId(tinId, m)); }
  /** Could this person confirm that month now? (the rules in Petty.confirmMonth decide) */
  function mayConfirm(m) { try { P.confirmMonth(m, who(), S.now()); return true; } catch (er) { return false; } }
  function toConfirm() { return seesAll() ? monthsAll().filter(mayConfirm) : []; }
  function hasEntries(t) { return entries().some(function (e) { return e.tin === t.id; }); }
  /** The months of a tin that have ended and are not closed yet (nothing for a tin with no entries). */
  function dueMonths(t) { return hasEntries(t) ? P.closable(t, entries(), H.today()) : []; }
  function dueTins() { return keeper() ? tins().filter(function (t) { return dueMonths(t).length; }) : []; }
  function title(e) {
    if (e.type === 'transfer') return T('Cash moved to {tin}', { tin: tinOf(e.toTin).name });
    // a count difference says which month was counted: it is dated the day that month was closed (often the next month)
    if (e.type === 'adjust' && e.month) return e.kind === 'over' ? T('The cash count for {month} was over', { month: mname(e.month) }) : T('The cash count for {month} was short', { month: mname(e.month) });
    return e.type === 'topup' ? T('Top-up') : e.type === 'adjust' ? (e.kind === 'over' ? T('The cash count was over') : T('The cash count was short')) : (e.what || T('A spend'));
  }
  function signed(e) { return e.type === 'topup' ? '+' : e.type === 'adjust' ? (e.kind === 'over' ? '+' : '−') : ''; }
  function shown(e) { return e.status === 'cash-out' ? (e.taken || 0) : (e.amount || 0); }
  function val(id) { var el = document.getElementById(id); return el ? el.value.trim() : ''; }
  function newId() { return 'pc' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function mayApproveNow(e) { return P.mayApprove(e, who(), tinOf(e.tin), S.settings(), e.toTin ? S.get('pettyTins', e.toTin) : undefined); }
  function actionable() { return entries().filter(function (e) { return e.status === 'waiting' && mayApproveNow(e); }); }
  function mineToFinish() {
    var u = me(); return u ? entries().filter(function (e) { return e.by === u.id && e.type === 'spend' && ['draft', 'cash-out', 'sent-back'].indexOf(e.status) >= 0; }) : [];
  }

  /* ---------- small pieces of screen ---------- */
  function tag(status) { return '<span class="pc-tag st-' + status + '">' + esc(T(STATUS[status] || status)) + '</span>'; }
  function route(e) { return tinOf(e.tin).name + ' → ' + tinOf(e.toTin).name; }
  /** The sign beside an amount. A transfer: ⇄, or on one tin's month summary + in / − out once the cash has moved. */
  function sign(e, tinId) {
    if (e.type !== 'transfer') return signed(e);
    var x = tinId ? P.effectOn(e, tinId) : 0;
    return x > 0 ? '+' : x < 0 ? '−' : '⇄ ';
  }
  function row(e, tinId, flag) {
    var sg = sign(e, tinId), t = tinOf(e.tin);
    return '<li><button type="button" class="pc-row" data-act="petty:open" data-id="' + esc(e.id) + '"><span class="pc-d">' + esc(H.fmt(e.date, true)) + '</span>' +
      '<span class="pc-w"><b>' + esc(title(e)) + '</b><small>' + esc(e.type === 'transfer' ? route(e) : t.name) + (seesAll() ? ' · ' + esc(personName(e.by)) : '') + (flag ? ' · <em class="pc-unconf">' + esc(flag) + '</em>' : '') + '</small></span>' +
      '<span class="pc-a' + (sg === '+' ? ' in' : '') + '">' + sg + esc(money(shown(e))) + '</span>' + tag(e.status) + '</button></li>';
  }
  function list(es, tinId) { return '<ul class="pc-list">' + es.map(function (e) { return row(e, tinId); }).join('') + '</ul>'; }
  /** "Own spends allowed / not allowed" on a tin whose own choice differs from the church's. */
  function ownTag(t) {
    var here = P.selfOk(t, S.settings());
    return here === P.selfOk(null, S.settings()) ? '' : '<p class="pc-own ' + (here ? 'yes' : 'no') + '">' + (here ? T('Own spends allowed') : T('Own spends not allowed')) + '</p>';
  }
  function card(t) {
    var f = P.figures(t, entries(), S.pettyPending(t.id)), u = me(), mineTin = u && (t.users || []).indexOf(u.id) >= 0, c = COLOURS.indexOf(t.colour) >= 0 ? t.colour : COLOURS[0];
    return '<li class="pc-tin' + (f.low ? ' low' : '') + '" style="--c:' + c + '"><div class="pc-tin-h"><b>' + esc(t.name) + '</b><span class="pc-kind">' + (t.kind === 'personal' ? T('Personal') : T('Shared')) + '</span></div>' +
      '<p class="pc-big"><span>' + esc(money(f.cash)) + '</span> <small>' + T('Cash in the wallet') + '</small></p>' +
      (f.low ? '<p class="pc-low">' + T('Running low') + '</p>' : '') + ownTag(t) +
      (t.closedTo ? '<p class="pc-small pc-lock">' + T('Closed up to {month}', { month: mname(t.closedTo) }) + '</p>' : '') +
      (f.waiting.count ? '<p class="pc-small">' + T('Waiting for approval: {amount}', { amount: money(f.waiting.total) }) + '</p>' : '') +
      (seesAll() && f.owed.count ? '<p class="pc-small">' + T('To pay back: {amount}', { amount: money(f.owed.total) }) + '</p>' : '') +
      (f.slipToAdd && seesAll() ? '<p class="pc-small">' + TN('{n} slip still to come', '{n} slips still to come', f.slipToAdd) + '</p>' : '') +
      '<div class="pc-tin-f">' + (mineTin ? '<button class="btn small primary" data-act="petty:spend" data-tin="' + esc(t.id) + '">' + T('Record a spend') + '</button>' : '') +
      (boss() ? '<button class="btn small" data-act="petty:topup" data-tin="' + esc(t.id) + '">' + T('Top up') + '</button>' : '') + '</div></li>';
  }

  /* ---------- the page ---------- */
  var ICONS = {
    spend: 'M12 5v14M5 12h14', topup: 'M12 19V5M6 11l6-6 6 6', move: 'M4 8h15l-4-4M20 16H5l4 4', tins: 'M4 7h16v12H4zM4 11h16M10 15h4',
    gear: 'M4 7h10M18 7h2M16 5v4M4 17h2M10 17h10M8 15v4'
  };
  /** The page's actions as cards: only what this person may do. With no tins yet, the empty page offers Make a tin instead. */
  function actions() {
    var n = tins().length, out = [];
    function add(act, icon, title, hint, main) {
      out.push('<button type="button" class="pc-act' + (main ? ' main' : '') + '" data-act="petty:' + act + '">' + H.icon(icon, 24) + '<span><b>' + title + '</b><small>' + hint + '</small></span></button>');
    }
    if (usable().length) add('spend', ICONS.spend, T('Record a spend'), T('Take cash or claim back'), true);
    if (boss() && n) add('topup', ICONS.topup, T('Top up a wallet'), T('Add cash to a wallet'));
    if (boss() && n > 1) add('transfer', ICONS.move, T('Move cash'), T('From one wallet to another'));
    if (boss() && n) add('tins', ICONS.tins, T('Manage wallets'), T('Names, floats and people'));
    return out.length ? '<div class="pc-acts">' + out.join('') + '</div>' : '';
  }
  function render(parts) {
    setTimeout(keepNames, 0);   // the names kept with the records (after drawing: it may write a few)
    var tab = (parts && parts[0]) || '', approver = seesAll(), todo = actionable().length, w = who();
    if ((tab === 'waiting' || tab === 'month' || tab === 'summary' || tab === 'reports') && !approver) tab = '';
    if (tab === 'summary') return summaryPage(parts[1], parts[2]);
    var ts = tins(), mineList = mineToFinish();
    var html = '<div class="page-head pc-head"><div><h1>' + T('Petty cash') + '</h1><p class="lead">' + T('Small spends from the church’s cash wallets – with a photo of every slip.') + '</p></div>' +
      (admin() || senior() ? '<div class="pc-gear"><button type="button" class="icon-btn" data-act="petty:settings" aria-label="' + T('Petty cash settings') + '" title="' + T('Petty cash settings') + '">' + H.icon(ICONS.gear, 20) + '</button></div>' : '') + '</div>' + actions();
    html += '<nav class="seg"><a href="#/petty"' + (tab === '' ? ' class="on"' : '') + '>' + T('Wallets') + '</a>' +
      (approver ? '<a href="#/petty/waiting"' + (tab === 'waiting' ? ' class="on"' : '') + '>' + T('Waiting for approval') + (todo ? ' <span class="badge">' + todo + '</span>' : '') + '</a>' : '') +
      '<a href="#/petty/spends"' + (tab === 'spends' ? ' class="on"' : '') + '>' + (approver ? T('All spends') : T('My spends')) + '</a>' +
      (approver ? '<a href="#/petty/month"' + (tab === 'month' ? ' class="on"' : '') + '>' + T('Month end') + (monthTodo() ? ' <span class="badge">' + monthTodo() + '</span>' : '') + '</a>' : '') +
      (approver ? '<a href="#/petty/reports"' + (tab === 'reports' ? ' class="on"' : '') + '>' + T('Reports') + '</a>' : '') + '</nav>';
    if (tab === 'reports') return reportsPage(html);
    if (tab === 'month') return html + monthTab();
    if (tab === 'waiting') {
      var wt = entries().filter(function (e) { return e.status === 'waiting'; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
      var moves = wt.filter(function (e) { return e.type === 'transfer'; }), others = wt.filter(function (e) { return e.type !== 'transfer'; });
      return html + (wt.length ? (others.length ? list(others) : '') + (moves.length ? '<h2 class="pc-h2">' + T('Transfers between wallets') + '</h2>' + list(moves) : '') : '<div class="empty pc-empty"><p>' + T('Nothing is waiting for approval.') + '</p></div>');
    }
    if (tab === 'spends') {
      var all = entries().slice().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : (a.createdAt || '') < (b.createdAt || '') ? 1 : -1; });
      return html + (all.length ? list(all.slice(0, 60)) + (all.length > 60 ? '<p class="muted">' + T('Showing the latest 60.') + '</p>' : '') :
        '<div class="empty pc-empty"><p>' + T('No spends yet.') + '</p>' + (usable().length ? '<button class="btn primary" data-act="petty:spend">' + T('Record a spend') + '</button>' : '') + '</div>');
    }
    if (!ts.length) {
      return html + '<div class="empty pc-empty"><p>' + (boss() ? T('There are no wallets yet. Make the first one, then top it up.') : T('There is no wallet for you yet. Ask the Keeper to set one up.')) + '</p>' +
        (boss() ? '<button class="btn primary" data-act="petty:tinform">' + T('Make a wallet') + '</button>' : '') + '</div>';
    }
    if (mineList.length) html += '<section class="pc-need"><h2>' + T('Waiting for you') + '</h2>' + list(mineList) + '</section>';
    if (approver) {
      var owed = ts.reduce(function (n, t) { return n + P.owed(entries(), t.id).total; }, 0), total = ts.reduce(function (n, t) { return n + P.figures(t, entries(), S.pettyPending(t.id)).cash; }, 0);
      html += '<p class="pc-sum"><span>' + T('All wallets together: {amount}', { amount: money(total) }) + '</span>' + (owed ? '<span>' + T('To pay back: {amount}', { amount: money(owed) }) + '</span>' : '') + '</p>';
    }
    return html + '<ul class="pc-tins">' + ts.map(card).join('') + '</ul>';
  }

  /* ---------- messages for the person ---------- */
  function friendly(x) {
    var m = x && x.message || '', hit = /^There is only (.+) in this wallet\.$/.exec(m);
    if (hit) return T('There is only {amount} in this wallet.', { amount: hit[1] });
    var extra = ['The photo is too big. Please take it again.', 'This wallet no longer exists.', 'Only a draft can be thrown away.'];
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
      if (!us.length) { H.toast(T('There is no wallet for you yet. Ask the Keeper to set one up.')); return; }
      e = P.newSpend(tinId && us.some(function (t) { return t.id === tinId; }) ? tinId : us[0].id, me().id, 'paid'); e.id = newId();
    }
    var stale = false;
    if (e.status === 'draft' && !P.isOpen(tinOf(e.tin), e.date)) { e = Object.assign({}, e, { date: H.today() }); stale = true; }   // a draft dated in a month that has closed is dated today
    var isNew = e.status === 'draft', saved = !!S.get('pettyEntries', e.id);
    form = { e: e, kind: saved || e.status !== 'draft' ? e.kind : '', slipData: '', pendingSlip: '', saved: saved, chain: Promise.resolve() };
    var tinList = us.some(function (t) { return t.id === e.tin; }) ? us : us.concat([tinOf(e.tin)]);
    var title = e.status === 'cash-out' ? T('Add the slip') : e.status === 'sent-back' ? T('Sent back to you') : T('Record a spend');
    H.modal(H.dialogHead(title, e.status === 'cash-out' ? T('You took {amount} from the wallet. Add the slip and what it really cost.', { amount: money(e.taken) }) : T('Saved by itself as you go – no Save button.')) +
      '<div class="dlg-body pc-form">' + offlineNote(true) +
      (stale ? '<p class="pc-over">' + T('This draft was dated in a month that has since been closed, so it now has today’s date.') + '</p>' : '') +
      (e.status === 'sent-back' && e.backNote ? '<p class="pc-back"><b>' + T('Please fix:') + '</b> ' + esc(e.backNote) + '</p>' : '') +
      (tinList.length > 1 ? '<label class="field req">' + T('Which wallet?') + '<select id="pc-tin" class="pc-f"' + (isNew ? '' : ' disabled') + '>' + tinList.map(function (t) {
        return '<option value="' + esc(t.id) + '"' + (t.id === e.tin ? ' selected' : '') + '>' + esc(t.name) + '</option>'; }).join('') + '</select></label>' : '<input type="hidden" id="pc-tin" value="' + esc(e.tin) + '">') +
      (isNew ? '<div class="pc-kinds" role="radiogroup" aria-label="' + esc(T('What happened?')) + '">' +
        ['cash', 'paid'].map(function (k) { return '<button type="button" class="pc-kindbtn" role="radio" aria-checked="false" data-act="petty:kind" data-k="' + k + '">' +
          (k === 'cash' ? T('I took cash') : T('I paid and need reimbursing')) + '</button>'; }).join('') + '</div>' : '') +
      '<label class="field req">' + T('Amount') + '<span class="pc-money"><span aria-hidden="true">' + esc(sym()) + '</span><input id="pc-amt" class="pc-f" inputmode="decimal" autocomplete="off" placeholder="0.00" value="' + (e.amount ? esc(String(e.amount / 100)) : '') + '"></span></label>' +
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
    var dEl = document.getElementById('pc-date'), tn = tinOf(e.tin);   // nothing can be dated in a closed month
    if (dEl) dEl.min = tn.closedTo ? P.monthAfter(tn.closedTo) + '-01' : '';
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

  /* ---------- names kept with the records (pettyNames) ---------- */
  var named = {};   // asked for on this visit already (once each)
  /** Each person writes their own name when they use Petty cash; a Keeper or Administrator writes the names of everyone on the records
   *  whom they can see (a few at a time), so the Council and the reports always have them – also after someone has left. */
  function keepNames() {
    var u = me(); if (!u || !live()) return;
    var mine = function (id, name) { if (!id || named[id] || !name) return; var n = S.get('pettyNames', id); if (n && n.name === name) return; named[id] = 1; S.pettyName(id, name); };
    if (!named[u.id] && (usable().length || seesAll())) mine(u.id, H.name(S.get('people', u.id) || u));
    if (!boss()) return;
    var ids = {}, add = function (x) { if (x) ids[x] = 1; };
    entries().forEach(function (e) { add(e.by); add(e.keeperOk); add(e.secondOk); add(e.paidBy); add(e.voidBy); if (e.slipLost) add(e.slipLost.by); });
    monthsAll().forEach(function (m) { add(m.closedBy); if (m.confirmedBy) add(m.confirmedBy.by); });
    allTins().forEach(function (t) { (t.users || []).forEach(add); });
    Object.keys(ids).filter(function (id) { return !named[id] && S.get('people', id) && !S.get('pettyNames', id); }).slice(0, 25)
      .forEach(function (id) { mine(id, H.name(S.get('people', id))); });
  }

  /* ---------- Messages (Petty.notices: who is told what; firestore.rules pettyNote checks each one) ---------- */
  function alivePerson(p) { return !!p && p.active !== false && !p.binnedAt && !p.mergedInto && p.category !== 'Deceased'; }
  /** Administrators and Council members: the list the Administrators' app keeps in Settings (Store.pettyApprovers – a Keeper who isn't
   *  on the staff can't read who is an Administrator), with those this person can see themselves (staff see everyone; the Leadership
   *  groups they can see) in case the list is behind. The database rules check each one told. */
  function addAll(out, ids) { (ids || []).forEach(function (id) { if (id && out.indexOf(id) < 0) out.push(id); }); return out; }
  function adminIds() { return addAll(S.pettyApprovers().admins, S.find('people', function (p) { return p.appRole === 'admin' && alivePerson(p); }).map(function (p) { return p.id; })); }
  function councilIds() {
    var out = S.pettyApprovers().council; S.list('leaderBodies').forEach(function (b) { if (/council/i.test(b.name || '')) addAll(out, b.memberIds); });
    return out;
  }
  /** The words of a message about petty cash, in the reader's language: { title, body }, or null when it can't be worked out. */
  function noteText(note, x) {
    var w = P.noteWords(note, x); if (!w) return null; var f = w.fill;
    var vals = note === 'low' ? { tin: x.name || tinOf(f.tin).name, amount: money(f.amount), low: money(f.low) }
      : { name: personName(f.name), tin: tinOf(f.tin).name, to: f.to ? tinOf(f.to).name : '', what: f.what || T(f.category || 'Other'),
        amount: money(f.amount), why: f.why, month: f.month ? mname(f.month) : '' };
    return { title: T(w.title), body: T(w.body, vals) };
  }
  /** After a change reaches the database (Store.onPettySaved – also a spend sent later from the phone's waiting list): tell whoever
   *  needs to know, one message each, in this person's language (the reader sees it in theirs when the entry is there to read). */
  function tell(info) {
    var u = me(); if (!u || !live() || !H.isOn('messages') || !info || !info.next) return;
    var next = info.next, st = S.settings();
    var list = P.notices(info.prev, next, { id: u.id, ids: [u.id] }, { settings: st, tin: S.get('pettyTins', next.tin), keepers: P.keepers(st),
      admins: adminIds(), council: councilIds(), tins: info.tins });
    list.forEach(function (n) {
      var about = n.note === 'low' ? Object.assign({ id: n.aboutId }, S.get('pettyTins', n.aboutId) || {}, { cash: info.tins[n.aboutId].after }) : next;
      var w = noteText(n.note, about); if (!w) return;
      var to = S.get('people', n.to) || null, tn = S.get('pettyNames', n.to);
      S.pettyNote({ id: n.id, kind: 'direct', groupId: '', audience: to ? H.name(to) : tn ? tn.name : '', about: 'petty', aboutId: n.aboutId, petty: n.note,
        // the message itself holds only its title: Administrators and Pastors read every message, and Pastors don't see petty cash –
        // the words with the amount and names are made when the reader, who may see the entry, opens Messages (noteFor)
        title: w.title.slice(0, 120), body: T('Open Petty cash to see it.'), fromId: u.id, fromName: Msg.nameOf(S.get('people', u.id) || u), to: [n.to], deliveredBy: [u.id], readBy: [u.id] });
    });
    keepNames();
  }
  S.onPettySaved(function (info) { setTimeout(function () { tell(info); }, 0); });
  /** For Messages (js/mod-messages.js): a petty cash message in the reader's language, made from the entry (or tin) as it is now,
   *  and the way to it – or null when Petty cash is off (then the message's own words are shown: its title and "Open Petty cash"). */
  function noteFor(m) {
    if (!m || m.about !== 'petty' || !H.isOn('petty')) return null;
    var low = m.petty === 'low', x = low ? S.get('pettyTins', m.aboutId) : S.get('pettyEntries', m.aboutId);
    var w = !x ? null : !low ? noteText(m.petty, x) : typeof x.low === 'number' && (x.cash || 0) < x.low ? noteText('low', x)
      : { title: T('A petty cash wallet is low'), body: T('It has been topped up since.') };
    var open = !low && x ? '<button class="btn small primary" data-act="petty:open" data-id="' + esc(x.id) + '">' + T('Open it') + '</button>' : '<a class="btn small" href="#/petty">' + T('Open Petty cash') + '</a>';
    return { title: w ? w.title : m.title, body: w ? w.body : m.body, open: open };
  }
  if (typeof window !== 'undefined') window.PettyUI = { note: noteFor };

  /* ---------- one entry: what it says, and what this person may do with it ---------- */
  function openEntry(id) {
    var e = S.get('pettyEntries', id); if (!e) return;
    var u = me();
    if (e.type === 'spend' && u && e.by === u.id && ['draft', 'cash-out', 'sent-back'].indexOf(e.status) >= 0) { spendDialog(e); return; }
    viewDialog(e);
  }
  function line(label, v) { return v ? '<div><dt>' + esc(label) + '</dt><dd>' + v + '</dd></div>' : ''; }
  function viewDialog(e) {
    var t = tinOf(e.tin), w = who(), may = mayApproveNow(e), needs = P.needs(e, S.settings()), spender = w.ids.indexOf(e.by) >= 0, spend = e.type === 'spend', moving = e.type === 'transfer';
    var shut = !P.isOpen(t, e.date) || (moving && !P.isOpen(tinOf(e.toTin), e.date));
    var buttons = '', menu = [];
    if (may) buttons += '<button class="btn primary" data-act="petty:approve" data-id="' + esc(e.id) + '">' + T('Approve') + '</button>';
    if (spend && e.status === 'waiting' && (w.keeper || w.admin || w.council)) buttons += '<button class="btn" data-act="petty:ask" data-k="back" data-id="' + esc(e.id) + '">' + T('Send back…') + '</button>';
    if (e.type === 'spend' && e.kind === 'paid' && e.status === 'approved' && boss()) buttons += '<button class="btn primary" data-act="petty:payback" data-id="' + esc(e.id) + '">' + T('Mark as paid back') + '</button>';
    if (admin() && !spender && e.type === 'spend' && !e.slipLost && ['cash-out', 'sent-back', 'waiting'].indexOf(e.status) >= 0)
      menu.push('<button class="btn ghost" data-act="petty:ask" data-k="lost" data-id="' + esc(e.id) + '">' + T('The slip is lost…') + '</button>');
    if (boss() && e.status !== 'voided' && e.status !== 'draft' && !(spender && e.type === 'spend') && !(moving && e.status !== 'waiting')) menu.push('<button class="menu-danger" data-act="petty:ask" data-k="void" data-id="' + esc(e.id) + '">' + T('Void this…') + '</button>');
    if (shut) { buttons = ''; menu = []; }   // nothing in a closed month can be changed: it is put right in the open month
    var steps = '';
    if (e.type === 'adjust' && e.status === 'waiting') steps = '<p class="pc-need-line">' + (may ? T('An Administrator who didn’t count the cash approves this.') : T('Waiting for an Administrator who didn’t count the cash.')) + '</p>';
    else if (moving && e.status === 'waiting') steps = '<p class="pc-need-line">' + (needs.keeper ? T('Waiting for a Keeper or an Administrator who didn’t record it.') : '') + (needs.second ? ' ' + T('Waiting for a second approver.') : '') + '</p>';
    else if (moving && e.status === 'approved') steps = '<p class="pc-need-line">' + T('Approved: the cash has moved from one wallet to the other.') + '</p>';
    else if (e.status === 'waiting') steps = '<p class="pc-need-line">' + (needs.keeper && !e.slipLost ? T('Waiting for the Keeper.') : '') + (needs.second ? ' ' + T('Waiting for a second approver.') : '') + '</p>';
    H.modal(H.dialogHead(title(e), t.name) +
      '<div class="dlg-body pc-view"><p class="pc-viewamt">' + esc(sign(e) + money(shown(e))) + ' ' + tag(e.status) + '</p>' + steps +
      (shut ? '<p class="pc-shut">' + T('This is in {month}, which has been closed, so it can’t be changed. If something was wrong, put it right in this month instead.', { month: mname(P.monthOf(e.date)) }) + '</p>' : '') +
      '<dl class="pc-dl">' + (moving ? line(T('From'), esc(t.name)) + line(T('To'), esc(tinOf(e.toTin).name)) : line(T('Wallet'), esc(t.name))) + line(T('Who'), esc(personName(e.by))) + line(T('Date'), esc(H.fmt(e.date, true))) +
      (e.type === 'adjust' ? line(T('Month counted'), esc(mname(e.month))) : '') +
      (e.type === 'spend' ? line(T('What happened'), esc(e.kind === 'cash' ? T('I took cash') : T('I paid and need reimbursing'))) : '') +
      (e.kind === 'cash' && e.taken && e.taken !== e.amount ? line(T('Cash taken'), esc(money(e.taken))) : '') +
      line(T('Category'), esc(e.category ? T(e.category) : '')) + line(e.type === 'adjust' ? T('Why it differs') : T('Note'), esc(e.note || '')) + line(T('Sent back because'), esc(e.backNote || '')) +
      line(T('First approved by'), e.keeperOk ? esc(personName(e.keeperOk)) : '') + line(T('Second approver'), e.secondOk ? esc(personName(e.secondOk)) : '') +
      line(T('Paid back by'), e.paidBy ? esc(personName(e.paidBy)) : '') +
      (e.slipLost ? line(T('The slip is lost'), esc(e.slipLost.reason || '')) : '') + (e.voidReason ? line(T('Voided because'), esc(e.voidReason)) : '') + '</dl>' +
      (e.type === 'spend' && e.slipAt ? '<div class="pc-slipview" id="pc-slipview"><p class="muted">' + T('Loading the slip…') + '</p></div>' : '') +
      '<p class="pc-err" id="pc-err" role="alert"></p></div>' +
      '<div class="dlg-foot">' + (menu.length ? H.menu(T('More'), menu) : '') + buttons + '</div>', title(e), true);
    if (e.type === 'spend' && e.slipAt) S.pettySlip(e.id).then(function (d) {
      var box = document.getElementById('pc-slipview'); if (!box) return;
      box.innerHTML = d ? '<img src="' + esc(d) + '" alt="' + esc(T('The slip')) + '">' : '<p class="muted">' + T('The slip can’t be shown.') + '</p>';
    });
  }
  function approve(id) { var e = S.get('pettyEntries', id); if (e) change(function () { return P.approve(e, who(), tinOf(e.tin), S.settings(), S.now(), e.toTin ? S.get('pettyTins', e.toTin) : undefined); }, 'Approved'); }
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
      function () { return P.voidEntry(e, w, note, S.now(), tinOf(e.tin), e.toTin ? tinOf(e.toTin) : undefined); };
    change(make, k === 'back' ? 'Sent back' : k === 'lost' ? 'Marked as lost' : 'Voided');
  }

  /* ---------- month end (stage 2): count the cash and close a month; confirm it; the month summary ---------- */
  function monthTodo() { return toConfirm().length + dueTins().length; }
  function diffText(d) { return d === 0 ? T('The count matches.') : d < 0 ? T('That is {amount} short.', { amount: money(-d) }) : T('That is {amount} over.', { amount: money(d) }); }
  function monthTab() {
    var ts = tins(), ms = monthsAll().slice().sort(function (a, b) { return a.month < b.month ? 1 : a.month > b.month ? -1 : a.tin < b.tin ? -1 : 1; });
    if (!ts.length) return '<div class="empty pc-empty"><p>' + T('There are no wallets yet. Make the first one, then top it up.') + '</p></div>';
    var cards = ts.map(function (t) {
      var due = dueMonths(t), last = due[due.length - 1], open = last ? P.unfinished(entries(), t.id, last).length : 0, c = COLOURS.indexOf(t.colour) >= 0 ? t.colour : COLOURS[0];
      return '<li class="pc-tin" style="--c:' + c + '"><div class="pc-tin-h"><b>' + esc(t.name) + '</b><span class="pc-kind">' + (t.kind === 'personal' ? T('Personal') : T('Shared')) + '</span></div>' +
        '<p class="pc-small pc-lock">' + (t.closedTo ? T('Closed up to {month}', { month: mname(t.closedTo) }) : T('Not closed yet')) + '</p>' +
        '<p class="pc-small">' + (last ? (open ? TN('{n} spend to finish first', '{n} spends to finish first', open) : T('{month} is ready to count.', { month: mname(last) })) : T('Nothing to close yet.')) + '</p>' +
        '<div class="pc-tin-f">' + (keeper() && last ? '<button class="btn small primary" data-act="petty:monthend" data-tin="' + esc(t.id) + '">' + T('Count the cash…') + '</button>' : '') + '</div></li>';
    }).join('');
    var rows = ms.filter(function (m) { return !!S.get('pettyTins', m.tin); }).map(function (m) {
      var t = tinOf(m.tin), mine = mayConfirm(m);
      return '<li><button type="button" class="pc-row" data-act="petty:summary" data-tin="' + esc(m.tin) + '" data-m="' + esc(m.month) + '"><span class="pc-d">' + esc(mname(m.month)) + '</span>' +
        '<span class="pc-w"><b>' + esc(t.name) + '</b><small>' + T('Counted: {amount}', { amount: money(m.counted) }) + ' · ' + esc(m.difference ? diffText(m.difference).replace(/\.$/, '') : T('The count matches.').replace(/\.$/, '')) + '</small></span>' +
        '<span class="pc-a">' + esc(money(m.counted)) + '</span><span class="pc-tag ' + (m.confirmedBy ? 'st-approved' : 'st-waiting') + '">' + (m.confirmedBy ? T('Confirmed') : mine ? T('Waiting for you to confirm') : T('Waiting to be confirmed')) + '</span></button></li>';
    }).join('');
    return '<ul class="pc-tins">' + cards + '</ul>' + (rows ? '<h2 class="pc-h2">' + T('Closed months') + '</h2><ul class="pc-list">' + rows + '</ul>' : '');
  }

  /** Count the cash and close a month (Keepers). The count is compared with the tin's total as the database has it at that moment. */
  function monthEnd(tinId) {
    var t = tinOf(tinId), due = keeper() ? dueMonths(t) : [];
    if (!due.length) { H.toast(T('There is no month to close yet.')); return; }
    var m = due[due.length - 1];
    H.modal(H.dialogHead(T('Count the cash'), t.name + ' · ' + T('Count what is in the wallet, write it down, then close the month.')) + '<div class="dlg-body pc-form">' + offlineNote() +
      '<input type="hidden" id="pm-tin" value="' + esc(tinId) + '">' +
      (due.length > 1 ? '<label class="field req">' + T('Which month?') + '<select id="pm-month" data-plain>' + due.map(function (x) { return '<option value="' + esc(x) + '"' + (x === m ? ' selected' : '') + '>' + esc(mname(x)) + '</option>'; }).join('') + '</select></label>' +
        '<small>' + T('Closing a later month closes the earlier ones with it.') + '</small>' : '<input type="hidden" id="pm-month" value="' + esc(m) + '"><p class="pc-month-is"><b>' + esc(mname(m)) + '</b></p>') +
      '<div id="pm-fig"></div>' +
      '<label class="field req">' + T('Cash counted') + '<span class="pc-money"><span aria-hidden="true">' + esc(sym()) + '</span><input id="pm-count" class="pm-f" inputmode="decimal" autocomplete="off" placeholder="0.00"></span></label>' +
      '<p class="pc-diff" id="pm-diff" role="status"></p>' +
      '<label class="field req" id="pm-whyf" hidden>' + T('Why is it different?') + '<textarea id="pm-why" class="pm-f" rows="2" maxlength="300"></textarea></label>' +
      '<p class="pc-err" id="pc-err" role="alert"></p></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn primary" id="pm-go" data-act="petty:monthclose" disabled>' + T('Close the month') + '</button></div>', T('Count the cash'), true);
    document.querySelectorAll('.pm-f').forEach(function (el) { el.addEventListener('input', monthRefresh); });
    var sel = document.getElementById('pm-month'); if (sel) sel.addEventListener('change', monthRefresh);
    monthRefresh();
  }
  function fig(label, v, cls) { return '<div class="' + (cls || '') + '"><dt>' + esc(label) + '</dt><dd>' + esc(v) + '</dd></div>'; }
  function figures(sum) {
    return '<dl class="pc-figs">' + fig(T('Opening'), money(sum.opening)) + fig(T('Top-ups'), (sum.topups ? '+' : '') + money(sum.topups)) + fig(T('Spent'), (sum.spent ? '−' : '') + money(sum.spent)) +
      (sum.adjusted ? fig(T('Adjusted'), (sum.adjusted > 0 ? '+' : '−') + money(Math.abs(sum.adjusted))) : '') +
      (sum.transferredIn ? fig(T('Moved in from other wallets'), '+' + money(sum.transferredIn)) : '') + (sum.transferredOut ? fig(T('Moved out to other wallets'), '−' + money(sum.transferredOut)) : '') +
      fig(T('Closing'), money(sum.closing), 'tot') + '</dl>';
  }
  function monthRefresh() {
    var box = document.getElementById('pm-fig'); if (!box) return;
    var t = tinOf(val('pm-tin')), m = val('pm-month'), es = entries(), sum = P.monthSummary(t, es, m), open = P.unfinished(es, t.id, m), expected = t.cash || 0, c = P.cents(val('pm-count')), diff = isNaN(c) ? NaN : c - expected;
    box.innerHTML = figures(sum) + '<p class="pc-expect"><span>' + T('Cash the wallet should hold now') + '</span> <b>' + esc(money(expected)) + '</b></p><small>' + T('This is the wallet’s total as it stands, so it may include a few days of the next month.') + '</small>' +
      (open.length ? '<div class="pc-unf"><p class="pc-need-line">' + T('Finish these first') + '</p>' + list(open) + '</div>' : '');
    var d = document.getElementById('pm-diff'), why = document.getElementById('pm-whyf'), go = document.getElementById('pm-go');
    if (d) { d.textContent = isNaN(diff) ? '' : diffText(diff); d.className = 'pc-diff' + (diff ? ' off' : ''); }
    if (why) why.hidden = !diff || isNaN(diff);
    if (go) go.disabled = S.offline() || open.length > 0 || isNaN(diff) || (diff !== 0 && !val('pm-why'));
  }
  function monthClose() {
    var tinId = val('pm-tin'), m = val('pm-month'), c = P.cents(val('pm-count')), note = val('pm-why');
    S.pettyClose(tinId, function (t) { return P.closeMonth(t, S.list('pettyEntries'), m, c, who(), note, S.now()); }).then(function (r) {
      H.closeModal(); H.render(); H.toast(r.adjust ? T('Month closed. The difference waits for an Administrator to approve it.') : T('Month closed.'));
    }, function (x) { showErr(x); });
  }

  /** Confirm a closed month (an Administrator or Council member who didn't close it). Once. */
  function confirmAsk(tinId, m) {
    var rec = monthOfTin(tinId, m); if (!rec || !mayConfirm(rec)) return;
    H.modal(H.dialogHead(T('Confirm the count'), tinOf(tinId).name + ' · ' + mname(m)) + '<div class="dlg-body">' + offlineNote() +
      '<p>' + T('You are confirming that {amount} was counted for {month}, and the top-ups in that month. This can only be done once and can’t be undone.', { amount: money(rec.counted), month: mname(m) }) + '</p>' +
      '<p class="pc-err" id="pc-err" role="alert"></p></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn primary" data-act="petty:confirmdo" data-id="' + esc(rec.id) + '"' + (S.offline() ? ' disabled' : '') + '>' + T('Confirm') + '</button></div>', T('Confirm the count'));
  }
  function confirmDo(id) {
    var rec = S.get('pettyMonths', id), x; if (!rec) return;
    try { x = P.confirmMonth(rec, who(), S.now()); } catch (er) { showErr(er); return; }
    S.pettyConfirm(x).then(function () { H.closeModal(); H.render(); H.toast(T('Confirmed')); }, function (er) { showErr(er); });
  }

  function typeText(e) {
    if (e.type === 'transfer') return T('Cash moved between wallets');
    return e.type === 'topup' ? T('Top-up') : e.type === 'adjust' ? title(e) : e.kind === 'cash' ? T('I took cash') : T('I paid and need reimbursing');
  }
  function adjustOf(tinId, m) { return entries().filter(function (e) { return e.tin === tinId && e.type === 'adjust' && e.month === m && e.status !== 'voided'; }); }
  /** The month summary page: what happened, the count, who confirmed – with Print and Download. */
  function summaryPage(tinId, m) {
    var t = S.get('pettyTins', tinId);
    if (!t || !/^\d{4}-\d{2}$/.test(m || '')) return '<div class="empty pc-empty"><p>' + T('This wallet no longer exists.') + '</p><a class="btn" href="#/petty/month">' + T('Month end') + '</a></div>';
    var sum = P.monthSummary(t, entries(), m), rec = monthOfTin(tinId, m), adj = adjustOf(tinId, m), conf = rec && mayConfirm(rec);
    var print = '<button class="btn' + (conf ? '' : ' primary') + '" data-act="petty:print" data-tin="' + esc(tinId) + '" data-m="' + esc(m) + '">' + T('Print') + '</button>';
    var down = '<button class="btn ghost" data-act="petty:csv" data-tin="' + esc(tinId) + '" data-m="' + esc(m) + '">' + T('Download as a spreadsheet') + '</button>';
    var html = '<div class="page-head pc-head"><div><h1>' + esc(t.name) + ' · ' + esc(mname(m)) + '</h1><p class="lead">' + T('Month summary') + '</p></div><div class="btns">' +
      H.menu(T('More'), conf ? [print, down] : [down]) + (conf ? '<button class="btn primary" data-act="petty:confirm" data-tin="' + esc(tinId) + '" data-m="' + esc(m) + '">' + T('Confirm the count…') + '</button>' : print) + '</div></div>';
    html += '<p class="pc-back-link"><a href="#/petty/month">‹ ' + T('Month end') + '</a></p>';
    if (rec) {
      html += '<section class="pc-closed"><p class="pc-lockhead">' + T('This month is closed.') + '</p><dl class="pc-dl">' +
        line(T('Counted by'), esc(personName(rec.closedBy)) + ' · ' + esc(H.fmt(String(rec.closedAt || '').slice(0, 10), true))) +
        line(T('Cash counted'), esc(money(rec.counted))) + line(T('Cash the wallet should have held'), esc(money(rec.expected))) +
        line(T('Difference'), esc(rec.difference ? diffText(rec.difference).replace(/\.$/, '') : T('The count matches.').replace(/\.$/, ''))) + line(T('Why it differs'), esc(rec.note || '')) +
        line(T('Confirmed by'), rec.confirmedBy ? esc(personName(rec.confirmedBy.by)) + ' · ' + esc(H.fmt(String(rec.confirmedBy.at || '').slice(0, 10), true)) : '<span class="pc-tag st-waiting">' + T('Waiting to be confirmed') + '</span>') + '</dl></section>';
    } else html += '<p class="muted">' + T('This month has not been closed yet.') + '</p>';
    var from = P.yearStart(S.settings(), H.today());
    html += figures(sum) + '<p class="pc-year"><span>' + T('Petty cash this financial year: {amount}', { amount: '<b>' + esc(money(P.spentBetween(entries(), from, H.today()).spent)) + '</b>' }) +
      '</span><small>' + esc(T('Spent from all wallets since {date}.', { date: H.fmt(from, true) })) + '</small></p>';
    if (adj.length) html += '<h2 class="pc-h2">' + T('Adjustment from the count') + '</h2>' + list(adj, tinId);
    html += '<h2 class="pc-h2">' + T('What happened in the month') + '</h2>' + (sum.entries.length ? list(sum.entries, tinId) : '<p class="muted">' + T('Nothing was recorded this month.') + '</p>');
    return html;
  }
  /** On paper, in the roster's style (the browser's print window can also save a PDF). */
  function printSummary(tinId, m) {
    var t = S.get('pettyTins', tinId); if (!t) return;
    var sum = P.monthSummary(t, entries(), m), rec = monthOfTin(tinId, m), st = S.settings() || {};
    var fg = function (l, v) { return '<td><small>' + esc(l) + '</small><b>' + esc(v) + '</b></td>'; };
    var rows = sum.entries.map(function (e) {
      return '<tr><td>' + esc(H.fmt(e.date)) + '</td><td>' + esc(title(e)) + '<small>' + esc(e.type === 'transfer' ? route(e) : typeText(e)) + '</small></td><td>' + esc(e.category ? T(e.category) : '') + '</td><td>' + esc(personName(e.by)) + '</td><td class="num">' + esc(sign(e, tinId) + money(shown(e))) + '</td><td>' + esc(T(STATUS[e.status] || e.status)) + '</td></tr>';
    }).join('');
    var html = '<section class="pc-sheet"><div class="pc-ph"><div><h1>' + esc(T('Petty cash')) + ' · ' + esc(t.name) + '</h1><p>' + esc(mname(m)) + '</p></div><div class="pc-church">' + esc(st.churchName || '') + '</div></div>' +
      '<table class="pc-fig"><tr>' + fg(T('Opening'), money(sum.opening)) + fg(T('Top-ups'), (sum.topups ? '+' : '') + money(sum.topups)) + fg(T('Spent'), (sum.spent ? '−' : '') + money(sum.spent)) + (sum.adjusted ? fg(T('Adjusted'), (sum.adjusted > 0 ? '+' : '−') + money(Math.abs(sum.adjusted))) : '') +
        (sum.transferredIn ? fg(T('Moved in from other wallets'), '+' + money(sum.transferredIn)) : '') + (sum.transferredOut ? fg(T('Moved out to other wallets'), '−' + money(sum.transferredOut)) : '') + fg(T('Closing'), money(sum.closing)) + '</tr></table>' +
      (rec ? '<p class="pc-pc">' + esc(T('Counted by {name} on {date}', { name: personName(rec.closedBy), date: H.fmt(String(rec.closedAt || '').slice(0, 10), true) })) + ' · ' + esc(T('Cash counted') + ': ' + money(rec.counted) + ' (' + (rec.difference ? diffText(rec.difference).replace(/\.$/, '') : T('The count matches.').replace(/\.$/, '')) + ')') +
        (rec.note ? ' · ' + esc(rec.note) : '') + '<br>' + esc(rec.confirmedBy ? T('Confirmed by {name} on {date}', { name: personName(rec.confirmedBy.by), date: H.fmt(String(rec.confirmedBy.at || '').slice(0, 10), true) }) : T('Waiting to be confirmed')) + '</p>' : '') +
      (rows ? '<table class="pc-t"><thead><tr><th>' + esc(T('Date')) + '</th><th>' + esc(T('What happened')) + '</th><th>' + esc(T('Category')) + '</th><th>' + esc(T('Who')) + '</th><th class="num">' + esc(T('Amount')) + '</th><th>' + esc(T('Status')) + '</th></tr></thead><tbody>' + rows + '</tbody></table>' : '<p>' + esc(T('Nothing was recorded this month.')) + '</p>') +
      '<div class="pc-pf"><span>' + esc(T('Signed')) + ': ________________</span><span>' + esc(T('Printed {date}', { date: H.fmt(H.today(), true) })) + ' · Church &amp; Trellis</span></div></section>';
    printSheet(html, 'Printed the petty cash summary for ' + m, 'pettyTins/' + tinId);
  }
  function printSheet(html, action, target) {
    var box = document.getElementById('print-only') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'print-only' }));
    box.className = 'petty'; box.innerHTML = html; document.documentElement.classList.add('printing');
    var done = function () { document.documentElement.classList.remove('printing'); box.innerHTML = ''; window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    try { S.audit(action, target); } catch (e) {}
    setTimeout(function () { try { window.print(); } catch (e) { done(); H.toast(T('Printing works best from a computer.'), true); } }, 50);
  }
  function csvCell(v) {
    var x = String(v === undefined || v === null ? '' : v);
    if (/^[=+\-@\t\r]/.test(x)) x = "'" + x;   // a spreadsheet must not run what someone typed as a formula
    return '"' + x.replace(/"/g, '""') + '"';
  }
  function downloadSummary(tinId, m) {
    var t = S.get('pettyTins', tinId); if (!t) return;
    var sum = P.monthSummary(t, entries(), m), n = function (c) { return (c / 100).toFixed(2); }, out = [];
    out.push([T('Date'), T('Wallet'), T('What happened'), T('What was it for?'), T('Category'), T('Who'), T('Amount'), T('Status')]);
    sum.entries.forEach(function (e) {
      var neg = e.type === 'transfer' ? P.effectOn(e, tinId) < 0 : signed(e) === '−';
      out.push([e.date, t.name, e.type === 'transfer' ? title(e) : typeText(e), e.type === 'spend' ? e.what : e.type === 'transfer' ? e.note || '' : '', e.category ? T(e.category) : '', personName(e.by), (neg ? '-' : '') + n(shown(e)), T(STATUS[e.status] || e.status)]);
    });
    out.push([]);
    [[T('Opening'), sum.opening], [T('Top-ups'), sum.topups], [T('Spent'), -sum.spent], [T('Adjusted'), sum.adjusted], [T('Moved in from other wallets'), sum.transferredIn], [T('Moved out to other wallets'), -sum.transferredOut], [T('Closing'), sum.closing]].forEach(function (r) { out.push(['', t.name, r[0], '', '', '', n(r[1]), '']); });
    H.download('Petty cash ' + t.name.replace(/[^\w\- ]+/g, '') + ' ' + m + '.csv', '﻿' + out.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n'), 'text/csv');
    try { S.audit('Downloaded the petty cash summary for ' + m, 'pettyTins/' + tinId); } catch (e) {}
  }

  /* ---------- reports (js/petty-report.js does the sums) ---------- */
  var WHICH_NAMES = { both: TX('Both'), confirmed: TX('Confirmed'), unconfirmed: TX('Unconfirmed') };
  var KIND_NAMES = { year: TX('A financial year'), quarter: TX('A quarter'), month: TX('A month'), dates: TX('Any dates') };
  function span(from, to) { return H.fmt(from, true) + ' – ' + H.fmt(to, true); }
  function yearName(y) { return mname(y.from.slice(0, 7)) + ' – ' + mname(y.to.slice(0, 7)); }
  /** What is chosen, filled in where nothing has been picked yet: the report and the lists to choose from. */
  function reportNow() {
    var st = S.settings(), today = H.today(), es = entries();
    var ys = R.years(es, st, today), qs = R.quarters(es, st, today), ms = R.monthList(es, today);
    if (!ys.some(function (y) { return y.from === rp.year; })) rp.year = ys[0].from;
    if (!qs.some(function (q) { return q.from === rp.quarter; })) rp.quarter = qs[0].from;
    if (ms.indexOf(rp.month) < 0) rp.month = ms[0];
    if (!rp.from) rp.from = P.yearStart(st, today);
    if (!rp.to) rp.to = today;
    if (rp.tin && !S.get('pettyTins', rp.tin)) rp.tin = '';
    var range = R.range(rp);
    return { years: ys, quarters: qs, months: ms, range: range,
      report: range ? R.build({ tins: allTins(), entries: es, months: monthsAll(), tin: rp.tin, from: range.from, to: range.to, which: rp.which }) : null };
  }
  function tinName() { return rp.tin ? tinOf(rp.tin).name : T('All wallets'); }
  function pick(key, label, options) {
    return '<label class="field">' + label + '<select data-rp="' + key + '" data-plain>' + options.map(function (o) {
      return '<option value="' + esc(o[0]) + '"' + (o[0] === rp[key] ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></label>';
  }
  function dateBox(key, label) { return '<label class="field">' + label + '<input type="date" data-rp="' + key + '" value="' + esc(rp[key]) + '"></label>'; }
  function reportChoices(n) {
    var period = rp.kind === 'year' ? pick('year', T('Which year?'), n.years.map(function (y) { return [y.from, yearName(y)]; })) :
      rp.kind === 'quarter' ? pick('quarter', T('Which quarter?'), n.quarters.map(function (q) { return [q.from, T('Quarter {n}', { n: q.n }) + ' · ' + mname(q.from.slice(0, 7)) + ' – ' + mname(q.to.slice(0, 7))]; })) :
      rp.kind === 'month' ? pick('month', T('Which month?'), n.months.map(function (m) { return [m, mname(m)]; })) :
      dateBox('from', T('From')) + dateBox('to', T('To'));
    return '<div class="pc-choose">' + pick('kind', T('Period'), R.KINDS.map(function (k) { return [k, T(KIND_NAMES[k])]; })) + period +
      pick('tin', T('Wallet'), [['', T('All wallets')]].concat(allTins().map(function (t) { return [t.id, t.name]; }))) +
      pick('which', T('Which transactions?'), R.WHICH.map(function (w) { return [w, T(WHICH_NAMES[w])]; })) +
      '<p class="pc-hint">' + T('Confirmed: in a month a second person has confirmed. Unconfirmed: everything else.') + '</p></div>';
  }
  /** The figures of a report: [[label, shown, cents, class]]. */
  function reportFigures(r) {
    var plusMinus = function (c) { return (c > 0 ? '+' : c < 0 ? '−' : '') + money(Math.abs(c)); };
    var out = [[T('Opening'), money(r.opening), r.opening], [T('Top-ups'), plusMinus(r.topups), r.topups], [T('Spent'), plusMinus(-r.spent), -r.spent]];
    if (r.adjusted) out.push([T('Adjusted'), plusMinus(r.adjusted), r.adjusted]);
    if (r.movedIn) out.push([T('Moved in from other wallets'), plusMinus(r.movedIn), r.movedIn]);
    if (r.movedOut) out.push([T('Moved out to other wallets'), plusMinus(-r.movedOut), -r.movedOut]);
    out.push([T('Closing'), money(r.closing), r.closing, 'tot']);
    return out;
  }
  /** What a reader must know to match the figures with what was signed off. */
  function reportNotes(r) {
    var out = [], u = r.unconfirmed;
    var pm = function (c) { return (c > 0 ? '+' : c < 0 ? '−' : '') + money(Math.abs(c)); };
    if (rp.which === 'both' && u.count) out.push(TN('{n} entry is unconfirmed', '{n} entries are unconfirmed', u.count) + ': ' + T('spent {spent}, top-ups {topups}.', { spent: money(u.spent), topups: money(u.topups) }) +
      (u.adjusted ? ' ' + T('Count differences: {amount}.', { amount: pm(u.adjusted) }) : '') + (u.movedIn || u.movedOut ? ' ' + T('Moved in {in}, moved out {out}.', { 'in': money(u.movedIn), out: money(u.movedOut) }) : ''));
    // count differences are dated the day a month was closed: say which month each belongs to when that isn't this period
    var months = function (list) { return list.map(function (x) { return mname(x.month) + ' (' + pm(x.change) + ')'; }).join(', '); };
    if (r.countsBefore.length) out.push(TN('{n} count difference in this report is for a month before this period: {months}.', '{n} count differences in this report are for months before this period: {months}.', r.countsBefore.length, { months: months(r.countsBefore) }));
    if (r.countsAfter.length) out.push(TN('{n} count difference for a month in this period is dated after it, so it is not in these figures: {months}.', '{n} count differences for months in this period are dated after it, so they are not in these figures: {months}.', r.countsAfter.length, { months: months(r.countsAfter) }));
    if (r.leftOut.count) out.push(TN('{n} entry in this period is not in this report', '{n} entries in this period are not in this report', r.leftOut.count) +
      (r.leftOut.net ? ' (' + T('they change the cash by {amount}', { amount: (r.leftOut.net > 0 ? '+' : '−') + money(Math.abs(r.leftOut.net)) }) + ')' : '') + '. ' + T('Opening and closing are the real cash.'));
    if (r.notCounted) out.push(TN('{n} entry is listed but not counted yet', '{n} entries are listed but not counted yet', r.notCounted) + '.');
    return out;
  }
  function byCategory(r) {
    return Object.keys(r.byCategory).filter(function (c) { return r.byCategory[c]; }).sort(function (a, b) { return r.byCategory[b] - r.byCategory[a]; }).map(function (c) { return [T(c), r.byCategory[c]]; });
  }
  function byPerson(r) { return r.byPerson.map(function (p) { return [personName(p.id), p.spent]; }); }
  function totalsBox(title, rows) {
    return rows.length ? '<section><h2 class="pc-h2">' + title + '</h2><ul class="pc-totals">' + rows.map(function (x) { return '<li><span>' + esc(x[0]) + '</span><b>' + esc(money(x[1])) + '</b></li>'; }).join('') + '</ul></section>' : '';
  }
  function flagOf(x) { return rp.which === 'both' && !x.confirmed ? T('Unconfirmed') : ''; }
  function reportsPage(html) {
    var n = reportNow(), r = n.report;
    html += reportChoices(n);
    if (!r) return html + '<p class="pc-err" role="alert">' + T('Choose a first and a last date, in that order.') + '</p>';
    var head = '<div class="pc-rhead"><div><h2>' + esc(tinName()) + ' · ' + esc(T(WHICH_NAMES[rp.which])) + '</h2><p class="muted">' + esc(span(n.range.from, n.range.to)) + '</p></div>';
    if (!r.rows.length) return html + head + '</div><div class="empty pc-empty"><p>' + T('Nothing to report for this choice.') + '</p></div>';
    html += head + '<div class="btns">' + H.menu(T('More'), ['<button class="btn ghost" data-act="petty:rcsv">' + T('Download as a spreadsheet') + '</button>']) +
      '<button class="btn primary" data-act="petty:rprint">' + T('Print') + '</button></div></div>';
    html += '<dl class="pc-figs">' + reportFigures(r).map(function (f) { return fig(f[0], f[1], f[3]); }).join('') + '</dl>';
    html += reportNotes(r).map(function (t) { return '<p class="pc-rnote">' + esc(t) + '</p>'; }).join('');
    html += '<div class="pc-two">' + totalsBox(T('Spent by category'), byCategory(r)) + totalsBox(T('Spent by person'), byPerson(r)) + '</div>';
    html += '<h2 class="pc-h2">' + T('Every entry') + '</h2><ul class="pc-list">' + r.rows.map(function (x) { return row(x.e, rp.tin, flagOf(x)); }).join('') + '</ul>';
    return html;
  }
  /** On paper, like the month summary. */
  function printReport() {
    var n = reportNow(), r = n.report; if (!r || !seesAll()) return;
    var st = S.settings() || {};
    var rows = r.rows.map(function (x) {
      var e = x.e;
      return '<tr><td>' + esc(H.fmt(e.date)) + '</td><td>' + esc(title(e)) + '<small>' + esc(e.type === 'transfer' ? route(e) : typeText(e) + (rp.tin ? '' : ' · ' + tinOf(e.tin).name)) + '</small></td><td>' + esc(e.category ? T(e.category) : '') + '</td><td>' + esc(personName(e.by)) + '</td><td class="num">' + esc(sign(e, rp.tin) + money(shown(e))) + '</td><td>' + esc(T(STATUS[e.status] || e.status)) + (flagOf(x) ? '<small><b>' + esc(flagOf(x)) + '</b></small>' : '') + '</td></tr>';
    }).join('');
    var small = function (title, list) {
      return list.length ? '<div class="pc-sum"><table class="pc-t"><thead><tr><th>' + esc(title) + '</th><th class="num">' + esc(T('Amount')) + '</th></tr></thead><tbody>' + list.map(function (x) { return '<tr><td>' + esc(x[0]) + '</td><td class="num">' + esc(money(x[1])) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '';
    };
    var html = '<section class="pc-sheet"><div class="pc-ph"><div><h1>' + esc(T('Petty cash report')) + ' · ' + esc(tinName()) + '</h1><p>' + esc(span(n.range.from, n.range.to)) + ' · ' + esc(T(WHICH_NAMES[rp.which])) + '</p></div><div class="pc-church">' + esc(st.churchName || '') + '</div></div>' +
      '<table class="pc-fig"><tr>' + reportFigures(r).map(function (f) { return '<td><small>' + esc(f[0]) + '</small><b>' + esc(f[1]) + '</b></td>'; }).join('') + '</tr></table>' +
      reportNotes(r).map(function (t) { return '<p class="pc-pc">' + esc(t) + '</p>'; }).join('') +
      '<div class="pc-sums">' + small(T('Spent by category'), byCategory(r)) + small(T('Spent by person'), byPerson(r)) + '</div>' +
      '<table class="pc-t"><thead><tr><th>' + esc(T('Date')) + '</th><th>' + esc(T('What happened')) + '</th><th>' + esc(T('Category')) + '</th><th>' + esc(T('Who')) + '</th><th class="num">' + esc(T('Amount')) + '</th><th>' + esc(T('Status')) + '</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<div class="pc-pf"><span>' + esc(T('Signed')) + ': ________________</span><span>' + esc(T('Printed {date}', { date: H.fmt(H.today(), true) })) + ' · Church &amp; Trellis</span></div></section>';
    printSheet(html, 'Printed a petty cash report (' + reportKey(n) + ')', rp.tin ? 'pettyTins/' + rp.tin : 'pettyTins');
  }
  function reportKey(n) { return n.range.from + ' to ' + n.range.to + ', ' + rp.which; }
  function downloadReport() {
    var n = reportNow(), r = n.report; if (!r || !seesAll()) return;
    var num = function (c) { return (c / 100).toFixed(2); }, out = [];
    out.push([T('Petty cash report'), tinName(), span(n.range.from, n.range.to), T(WHICH_NAMES[rp.which])]);
    out.push([]);
    out.push([T('Date'), T('Wallet'), T('What happened'), T('What was it for?'), T('Category'), T('Who'), T('Amount'), T('Status'), T('Confirmed')]);
    r.rows.forEach(function (x) {
      var e = x.e, neg = e.type === 'transfer' ? !!rp.tin && P.effectOn(e, rp.tin) < 0 : signed(e) === '−';
      out.push([e.date, tinOf(e.tin).name, e.type === 'transfer' ? title(e) : typeText(e), e.type === 'spend' ? e.what : e.type === 'transfer' ? e.note || '' : '', e.category ? T(e.category) : '', personName(e.by), (neg ? '-' : '') + num(shown(e)), T(STATUS[e.status] || e.status), x.confirmed ? T('Confirmed') : T('Unconfirmed')]);
    });
    out.push([]);
    reportFigures(r).forEach(function (f) { out.push([f[0], num(f[2])]); });
    [[T('Spent by category'), byCategory(r)], [T('Spent by person'), byPerson(r)]].forEach(function (g) {
      if (!g[1].length) return;
      out.push([]); out.push([g[0]]); g[1].forEach(function (x) { out.push([x[0], num(x[1])]); });
    });
    var notes = reportNotes(r); if (notes.length) { out.push([]); notes.forEach(function (t) { out.push([t]); }); }
    // numbers stay numbers: only words someone typed are guarded against running as formulas
    var cell = function (v) { return /^-\d+\.\d\d$/.test(String(v)) ? '"' + v + '"' : csvCell(v); };
    H.download('Petty cash report ' + tinName().replace(/[^\w\- ]+/g, '') + ' ' + n.range.from + ' to ' + n.range.to + ' ' + T(WHICH_NAMES[rp.which]).replace(/[^\w\- ]+/g, '') + '.csv', '﻿' + out.map(function (row) { return row.map(cell).join(','); }).join('\r\n'), 'text/csv');
    try { S.audit('Downloaded a petty cash report (' + reportKey(n) + ')', rp.tin ? 'pettyTins/' + rp.tin : 'pettyTins'); } catch (e) {}
  }
  if (typeof document !== 'undefined') document.addEventListener('change', function (ev) {
    var el = ev.target, key = el && el.dataset ? el.dataset.rp : '';
    if (!key) return;
    rp[key] = el.value; H.render();
  });

  /* ---------- top up ---------- */
  function topupDialog(tinId) {
    var ts = tins(); if (!boss() || !ts.length) { H.toast(T('Make a wallet first.')); return; }
    H.modal(H.dialogHead(T('Top up a wallet'), T('Cash you have put into the wallet.')) + '<div class="dlg-body">' + offlineNote() +
      '<label class="field req">' + T('Which wallet?') + '<select id="pc-tin">' + ts.map(function (t) { return '<option value="' + esc(t.id) + '"' + (t.id === tinId ? ' selected' : '') + '>' + esc(t.name) + '</option>'; }).join('') + '</select></label>' +
      '<label class="field req">' + T('Amount') + '<span class="pc-money"><span aria-hidden="true">' + esc(sym()) + '</span><input id="pc-amt" inputmode="decimal" autocomplete="off" placeholder="0.00"></span></label>' +
      '<label class="field">' + T('A note (if you like)') + '<input id="pc-note" maxlength="300"></label><p class="pc-err" id="pc-err" role="alert"></p></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn primary" data-act="petty:topupsave">' + T('Top up') + '</button></div>', T('Top up a wallet'));
  }
  function topupSave() {
    var a = P.cents(val('pc-amt'));
    change(function () { return P.newTopUp(val('pc-tin'), me().id, isNaN(a) ? 0 : a, val('pc-note')); }, 'Topped up');
  }

  /* ---------- moving cash between tins (stage 3; Keepers and Administrators; someone else approves) ---------- */
  function transferDialog() {
    var ts = tins(); if (!boss() || ts.length < 2) { H.toast(T('Make a wallet first.')); return; }
    var opts = function (sel) { return ts.map(function (t, i) { return '<option value="' + esc(t.id) + '"' + (i === sel ? ' selected' : '') + '>' + esc(t.name) + ' (' + esc(money(t.cash || 0)) + ')</option>'; }).join(''); };
    var end = function (id, label, sel) {
      return '<div class="pc-end" id="' + id + '-box"><label class="field req">' + label + '<select id="' + id + '" data-plain>' + opts(sel) + '</select></label>' +
        '<p class="pc-after" id="' + id + '-after"></p></div>';
    };
    H.modal(H.dialogHead(T('Move cash between wallets'), T('Someone else approves it; then the cash moves from one wallet to the other. Move the cash itself once it is approved.')) +
      '<div class="dlg-body pc-form">' + offlineNote() +
      '<div class="pc-move">' + end('pc-from', T('From'), 0) + '<span class="pc-arrow" aria-hidden="true">→</span>' + end('pc-to', T('To'), 1) + '</div>' +
      '<label class="field req">' + T('Amount') + '<span class="pc-money"><span aria-hidden="true">' + esc(sym()) + '</span><input id="pc-amt" inputmode="decimal" autocomplete="off" placeholder="0.00"></span></label>' +
      '<label class="field req">' + T('Why is the cash moving?') + '<input id="pc-note" maxlength="300"></label>' +
      '<p class="pc-over" id="pc-over" hidden>' + T('This is over {amount}, so a second approver will be asked as well.', { amount: money(P.level(S.settings())) }) + '</p>' +
      '<p class="pc-err" id="pc-err" role="alert"></p></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn primary" data-act="petty:transfersave"' + (S.offline() ? ' disabled' : '') + '>' + T('Send for approval') + '</button></div>', T('Move cash between wallets'), true);
    var from = document.getElementById('pc-from'), to = document.getElementById('pc-to'), was = from.value;
    from.addEventListener('change', function () { if (to.value === from.value) to.value = was; was = from.value; transferRefresh(); });   // never the same tin twice
    to.addEventListener('change', transferRefresh);
    document.getElementById('pc-amt').addEventListener('input', transferRefresh);
    transferRefresh();
  }
  /** What each tin holds now and would hold once approved (Petty.transferMove works it out, and says when there isn't enough). */
  function transferRefresh() {
    var f = document.getElementById('pc-from'), t = document.getElementById('pc-to'); if (!f || !t) return;
    Array.prototype.forEach.call(t.options, function (o) { o.disabled = o.value === f.value; });
    var a = P.cents(val('pc-amt')), from = tinOf(f.value), to = tinOf(t.value), mv = null, short = '';
    if (a > 0) try { mv = P.transferMove(from, to, null, { type: 'transfer', status: 'approved', amount: a }, ''); } catch (er) { short = friendly(er); }
    var say = function (id, tin, after) {
      var el = document.getElementById(id); el.className = 'pc-after' + (short && id === 'pc-from-after' ? ' pc-err' : '');
      el.textContent = short && id === 'pc-from-after' ? short : after ? T('After: {amount}', { amount: money(after.cash) }) : T('Now: {amount}', { amount: money(tin.cash || 0) });
      var box = document.getElementById(id.replace('-after', '-box')), c = COLOURS.indexOf(tin.colour) >= 0 ? tin.colour : COLOURS[0]; box.style.setProperty('--c', c);
    };
    say('pc-from-after', from, mv && mv.from); say('pc-to-after', to, mv && mv.to);
    document.getElementById('pc-over').hidden = !(a > 0 && P.needs({ amount: a }, S.settings()).second);
  }
  function transferSave() {
    var a = P.cents(val('pc-amt'));
    change(function () { return P.newTransfer(S.get('pettyTins', val('pc-from')), S.get('pettyTins', val('pc-to')), who(), isNaN(a) ? 0 : a, val('pc-note'), S.now()); }, 'Sent for approval');
  }

  /* ---------- tins (Keepers and Administrators) ---------- */
  function tinsDialog() {
    var ts = allTins();
    H.modal(H.dialogHead(T('Wallets'), T('A wallet is shared by several people or kept by one.')) + '<div class="dlg-body">' +
      (ts.length ? '<ul class="pc-list">' + ts.map(function (t) {
        return '<li><button type="button" class="pc-row" data-act="petty:tinform" data-id="' + esc(t.id) + '"><span class="pc-w"><b>' + esc(t.name) + '</b><small>' +
          (t.active === false ? T('Not in use') : (t.kind === 'personal' ? T('Personal') : T('Shared'))) + '</small></span><span class="pc-a">' + esc(money(t.cash || 0)) + '</span></button></li>'; }).join('') + '</ul>' :
        '<p class="muted">' + T('There are no wallets yet.') + '</p>') + '</div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Close') + '</button><button class="btn primary" data-act="petty:tinform">' + T('Make a wallet') + '</button></div>', T('Wallets'));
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
    H.modal(H.dialogHead(t ? T('Change this wallet') : T('Make a wallet')) + '<div class="dlg-body pc-form">' + offlineNote() +
      '<label class="field req">' + T('Name') + ' ' + H.tip(T('The name everyone sees for this wallet. Example: “Children’s Wallet” or “Youth Camp Float”.')) + '<input id="pt-name" maxlength="60" value="' + esc(t ? t.name : '') + '" placeholder="' + esc(T('The office wallet')) + '"></label>' +
      '<label class="field">' + T('Kept by') + ' ' + H.tip(T('Whether this wallet belongs to one person or is shared by several. “One person” needs exactly one person ticked below; it does not decide who approves spends – that is set in Petty cash settings → Keepers. Example: “One person” for a float only the church secretary holds, “Several people” for a tin two ministry leaders both use.')) + '<select id="pt-kind" data-plain><option value="shared"' + (kind === 'shared' ? ' selected' : '') + '>' + T('Several people (shared)') + '</option><option value="personal"' + (kind === 'personal' ? ' selected' : '') + '>' + T('One person (personal)') + '</option></select></label>' +
      '<fieldset class="field req pc-users"><legend>' + T('Who may spend from it?') + ' ' + H.tip(T('Tick each person allowed to record a spend from this wallet. Anyone not ticked cannot record spends from it, even if they can use the app. Example: tick two leaders for the children’s wallet and leave everyone else unticked.')) + '</legend><small>' + T('Tick only the people who may take cash from this wallet. Everyone else cannot record spends from it.') + '</small>' + peopleChecks('pt-user', users) + '</fieldset>' +
      '<label class="field">' + T('The usual amount in the wallet') + ' ' + H.tip(T('How much cash should normally be in the wallet. The app uses it to show how much has been spent. Example: 1000 if the wallet is topped up to R1,000 each month.')) + '<span class="pc-money"><span aria-hidden="true">' + esc(sym()) + '</span><input id="pt-float" inputmode="decimal" value="' + (t && t.float ? esc(String(t.float / 100)) : '') + '" placeholder="0.00"></span></label>' +
      '<label class="field">' + T('Say it is running low under') + ' ' + H.tip(T('When the balance falls below this amount, the Keeper and Administrators get a message to top it up. Example: 200 means they are told when R200 or less is left.')) + '<span class="pc-money"><span aria-hidden="true">' + esc(sym()) + '</span><input id="pt-low" inputmode="decimal" value="' + (t && t.low ? esc(String(t.low / 100)) : '') + '" placeholder="0.00"></span></label>' +
      '<div class="field"><span>' + T('Colour') + ' ' + H.tip(T('Only used to tell wallets apart on screen. Example: green for children’s money, red for the office.')) + '</span><div class="pc-cols" id="pt-cols" data-c="' + esc(col) + '">' + COLOURS.map(function (c) {
        return '<button type="button" class="pc-col' + (c === col ? ' on' : '') + '" style="--c:' + c + '" data-act="petty:colour" data-c="' + c + '" aria-label="' + esc(c) + '"></button>'; }).join('') + '</div></div>' +
      (t ? '<label class="pc-check"><input type="checkbox" id="pt-off"' + (t.active === false ? ' checked' : '') + '> ' + T('Not in use any more') + ' ' + H.tip(T('Hides the wallet from new spends but keeps its past records. Example: tick when the youth camp tin is closed. Nothing is deleted.')) + '</label>' : '') +
      '<p class="pc-err" id="pc-err" role="alert"></p></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="petty:tins">' + T('Back') + '</button><button class="btn primary" data-act="petty:tinsave"' + (t ? ' data-id="' + esc(t.id) + '"' : '') + '>' + T('Save') + '</button></div>', t ? T('Change this wallet') : T('Make a wallet'), true);
  }
  function tinSave(id) {
    var old = id ? S.get('pettyTins', id) : null, f = P.cents(val('pt-float')), l = P.cents(val('pt-low'));
    var users = Array.prototype.map.call(document.querySelectorAll('.pt-user:checked'), function (el) { return el.value; }), kind = val('pt-kind') || 'shared';
    var err = document.getElementById('pc-err');
    if (!val('pt-name')) { err.textContent = T('Give the wallet a name.'); return; }
    if (kind === 'personal' && users.length !== 1) { err.textContent = T('A personal wallet belongs to exactly one person.'); return; }
    if (!users.length) { err.textContent = T('Choose who may spend from it.'); return; }
    var off = document.getElementById('pt-off'), c = (document.getElementById('pt-cols') || {}).dataset;
    var t = Object.assign({}, old || {}, { name: val('pt-name'), kind: kind, users: users, float: isNaN(f) ? 0 : f, low: isNaN(l) ? 0 : l, colour: c ? c.c : COLOURS[0], active: !(off && off.checked) });
    S.pettyTinSave(t).then(function () { tinsDialog(); H.render(); H.toast(T('Saved')); }, function (x) { showErr(x); });
  }

  /* ---------- settings (Administrators and the Rector) ---------- */
  function yearMonth() { return +P.yearStart(S.settings(), H.today()).slice(5, 7); }
  function settingsDialog() {
    var st = S.settings() || {}, ks = P.keepers(st);
    H.modal(H.dialogHead(T('Petty cash settings')) + '<div class="dlg-body pc-form">' + offlineNote() +
      '<fieldset class="field pc-users"><legend>' + T('Keepers') + '</legend><small>' + T('The Keeper checks the slips, tops the wallets up and pays people back.') + '</small>' + peopleChecks('ps-keeper', ks) + '</fieldset>' +
      '<label class="field">' + T('A second approver is needed over') + '<span class="pc-money"><span aria-hidden="true">' + esc(sym()) + '</span><input id="ps-level" inputmode="decimal" value="' + esc(String(P.level(st) / 100)) + '"></span><small>' + T('Spends over this amount need an Administrator or a Council member as well.') + '</small></label>' +
      '<label class="pc-check"><input type="checkbox" id="ps-self"' + (st.pettySelfApprove === true ? ' checked' : '') + '> ' + T('People may approve their own spends') + '</label>' +
      '<small>' + T('Off: someone else always approves. On: a Keeper’s own spend up to the amount above can be approved by themselves. Over it, someone else always must.') + '</small>' +
      (allTins().length ? '<fieldset class="field pc-users"><legend>' + T('Own spends, wallet by wallet') + '</legend><small>' + T('A wallet can follow the setting above, or allow or not allow own approval for itself.') + '</small>' +
        allTins().map(function (t) {
          var c = P.selfChoice(t);
          return '<div class="pc-three" role="radiogroup" aria-label="' + esc(t.name) + '"><b>' + esc(t.name) + '</b><div>' +
            [['church', T('Church’s setting')], ['on', T('Allowed')], ['off', T('Not allowed')]].map(function (o) {
              return '<label class="' + o[0] + '"><input type="radio" class="ps-tin" name="ps-tin-' + esc(t.id) + '" data-tin="' + esc(t.id) + '" data-was="' + c + '" value="' + o[0] + '"' + (o[0] === c ? ' checked' : '') + '><span>' + esc(o[1]) + '</span></label>';
            }).join('') + '</div></div>';
        }).join('') + '</fieldset>' : '') +
      (admin() ? '<label class="field">' + T('The financial year starts in') + '<select id="ps-year" data-plain data-was="' + yearMonth() + '">' + I18n.mon().map(function (n, i) {
        return '<option value="' + (i + 1) + '"' + (i + 1 === yearMonth() ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select></label>' : '') +
      '<p class="pc-err" id="pc-err" role="alert"></p></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn primary" data-act="petty:settingssave">' + T('Save') + '</button></div>', T('Petty cash settings'), true);
  }
  function settingsSave() {
    var lv = P.cents(val('ps-level')), ks = Array.prototype.map.call(document.querySelectorAll('.ps-keeper:checked'), function (el) { return el.value; });
    if (isNaN(lv)) { document.getElementById('pc-err').textContent = T('Write the amount in numbers, like 500.'); return; }
    if (!ks.length) { document.getElementById('pc-err').textContent = T('Choose at least one Keeper.'); return; }
    var cur = S.settings() || {};
    var w = who(), tinChanges = [];
    try {   // each tin whose choice changed (Petty.setSelf says who may)
      Array.prototype.forEach.call(document.querySelectorAll('.ps-tin:checked'), function (el) {
        if (el.value !== el.dataset.was) tinChanges.push([el.dataset.tin, P.setSelf(S.get('pettyTins', el.dataset.tin), el.value, w)]);
      });
    } catch (er) { showErr(er); return; }
    var patch = { keepers: Object.assign({}, cur.keepers || {}, { petty: ks }), pettyLevel: lv, pettySelfApprove: !!(document.getElementById('ps-self') || {}).checked };
    var year = document.getElementById('ps-year');   // Administrators only (the database lets the Rector change the petty cash settings alone)
    if (year && year.value !== year.dataset.was) patch.financeYearStart = +year.value;
    S.setSettings(patch, 'Petty cash: changed the settings');
    Promise.all(tinChanges.map(function (c) { return S.pettyTinSwitch(c[0], c[1]); })).then(function () { H.closeModal(); H.render(); H.toast(T('Saved')); }, function (x) { showErr(x); });
  }

  /* ---------- the menu entry, the badge and the To do list ---------- */
  function todos() {
    var out = [], u = me(); if (!u) return out;
    var n = actionable().length, slips = mineToFinish();
    if (n) out.push({ text: TN('{n} spend waiting for your approval', '{n} spends waiting for your approval', n), href: '#/petty/waiting', priority: true });
    var back = slips.filter(function (e) { return e.status === 'sent-back'; }).length, slip = slips.filter(function (e) { return e.status === 'cash-out'; }).length;
    if (back) out.push({ text: TN('{n} spend was sent back to you', '{n} spends were sent back to you', back), href: '#/petty' });
    if (slip) out.push({ text: TN('{n} slip still to add', '{n} slips still to add', slip), href: '#/petty' });
    var low = boss() ? tins().filter(function (t) { return P.figures(t, entries(), S.pettyPending(t.id)).low; }).length : 0;
    if (low) out.push({ text: TN('{n} wallet is running low', '{n} wallets are running low', low), href: '#/petty', priority: true });   // priority: Home shows only the first 8
    var due = dueTins().length, conf = toConfirm().length;
    if (due) out.push({ text: TN('{n} wallet ready for its month-end count', '{n} wallets ready for their month-end count', due), href: '#/petty/month' });
    if (conf) out.push({ text: TN('{n} month to confirm', '{n} months to confirm', conf), href: '#/petty/month' });
    return out;
  }

  H.register({
    id: 'petty', name: 'Petty cash', desc: 'Cash wallets for small spends, with slip photos, approvals and top-ups', tint: '#2F7D6B', optIn: true, roles: [], perm: 'petty.use', icon: TINS,
    also: function () { return council(); },
    stat: function () {
      var n = actionable().length, ts = tins();
      return n ? TN('{n} waiting for you', '{n} waiting for you', n) : ts.length ? TN('{n} wallet', '{n} wallets', ts.length) : T('Cash wallets for small spends, with slip photos, approvals and top-ups');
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
      monthend: function (el) { monthEnd(el.dataset.tin); },
      monthclose: monthClose,
      summary: function (el) { location.hash = '#/petty/summary/' + el.dataset.tin + '/' + el.dataset.m; },
      print: function (el) { printSummary(el.dataset.tin, el.dataset.m); },
      csv: function (el) { downloadSummary(el.dataset.tin, el.dataset.m); },
      confirm: function (el) { confirmAsk(el.dataset.tin, el.dataset.m); },
      confirmdo: function (el) { confirmDo(el.dataset.id); },
      settings: settingsDialog,
      settingssave: settingsSave,
      rprint: printReport, rcsv: downloadReport,
      transfer: transferDialog,
      transfersave: transferSave
    }
  });
})();
