/* Church & Trellis – the owner's dashboard screen (office.html). The sums are in office/office-rules.js.
 *
 * Without office settings (js/office-config.js empty) it shows MADE-UP sample data (office/sample.js). With them, the owner signs in
 * with Google; only an address listed in the office's owners collection sees anything real. OfficeData.load() then reads the
 * counts the office robot wrote (counts, monthly, modules). The office is a Firebase app with a name of this page's own (APP), so this
 * page can never touch a church's own project, and its sign-in is never the church app's (js/office.js, 'office'), nor the other way
 * round. It never shows anything about a person. A free year is only RECORDED in grants/{projectId};
 * licences are issued by the robot later.
 * Everything from data goes on the page as text (textContent), never as HTML. */
(function () {
  'use strict';
  var O = Office;

  var APP = 'office-owner';   // never 'office': that is the church app's name for the office, on this same website
  var SDK_VERSION = '13.1.0';   // the same as js/store.js
  var cfg = window.CHURCH_TRELLIS_OFFICE || {};
  var live = !!(cfg.projectId && cfg.apiKey);
  var fb = null, db = null, auth = null, me = null;

  /** Where the figures come from. Sample (made up) until the owner is signed in and checked; then the office's own counts. */
  var OfficeData = {
    sample: true,
    load: function () {
      if (OfficeData.sample) return Promise.resolve({ churches: OfficeSample.churches, monthly: OfficeSample.monthly, modules: OfficeSample.modules });
      var all = function (name) { return db.collection(name).get().then(function (q) { var out = []; q.forEach(function (d) { out.push({ id: d.id, data: d.data() }); }); return out; }); };
      return Promise.all([all('counts'), all('monthly'), all('modules')]).then(function (r) {
        return {
          churches: r[0].map(function (d) { var c = {}; Object.keys(d.data).forEach(function (k) { c[k] = d.data[k]; }); c.id = d.id; return c; }),
          monthly: O.monthlyRows(r[1]),
          modules: r[2].map(function (d) { return d.data; })
        };
      });
    }
  };

  var COLORS = ['#E8590C', '#16212E'];
  var STATUS = { live: 'Live', setting_up: 'Setting up', stalled: 'Stalled' };
  var PLAN = { paying: 'Paying', payment_holiday: 'Payment holiday', praying: 'Praying instead', trial: 'Trial', none: '–' };
  var fmt = { int: function (v) { return Math.round(v).toLocaleString('en-ZA').replace(/ /g, ' '); }, pct: function (v) { return Math.round(v) + '%'; }, zar: function (v) { return 'R' + Math.round(v).toLocaleString('en-ZA').replace(/ /g, ' '); } };

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }

  function legend(id, names) {
    var box = $(id); clear(box);
    names.forEach(function (n, i) { var s = el('span'); var sw = el('span', 'sw'); sw.style.background = COLORS[i]; s.appendChild(sw); s.appendChild(document.createTextNode(n)); box.appendChild(s); });
  }

  function kpis(s) {
    var take = $('takeaway'); clear(take);
    [[s.live, 'int'], ' churches are live and ', [s.paying, 'int'], ' of them pay. ', [s.members_on_app, 'int'], ' people use the app, which is ', [s.uptake_pct, 'pct'],
      " of the people on those churches' records. ", [s.attention, 'int'], ' churches need a look.'].forEach(function (p) {
      if (typeof p === 'string') take.appendChild(document.createTextNode(p)); else take.appendChild(el('b', null, fmt[p[1]](p[0])));
    });
    var box = $('headline'); clear(box);
    [['Churches live', s.live, 'int', s.not_live + ' still setting up or stalled'], ['Paying churches', s.paying, 'int', s.paying_pct + '% of live churches'],
      ['People on the app', s.members_on_app, 'int', s.uptake_pct + '% of ' + fmt.int(s.members_total) + ' on records'], ['Expected monthly income', s.income_zar, 'zar', 'from paying churches, in rand'],
      ['Need attention', s.attention, 'int', 'listed further down']].forEach(function (k) {
      var c = el('div', 'card'); c.appendChild(el('span', 'k-label', k[0])); c.appendChild(el('span', 'k-val', fmt[k[2]](k[1]))); c.appendChild(el('span', 'k-sub', k[3])); box.appendChild(c);
    });
  }

  function bars(id, rows, o) {
    var box = $(id); clear(box);
    var max = o.max || Math.max.apply(null, rows.map(function (r) { return Math.max(o.v(r), o.v2 ? o.v2(r) : 0); }).concat([1]));
    rows.forEach(function (r) {
      var row = el('div', 'bar'), tr = el('span', 'track');
      var f = el('span', 'fill' + (o.v2 ? ' soft' : '')); f.style.width = (100 * o.v(r) / max) + '%'; tr.appendChild(f);
      if (o.v2) { var f2 = el('span', 'fill used'); f2.style.width = (100 * o.v2(r) / max) + '%'; tr.appendChild(f2); }
      row.appendChild(el('span', null, o.l(r))); row.appendChild(tr); row.appendChild(el('span', 'val', o.t(r))); box.appendChild(row);
    });
  }

  function line(id, rows, specs, f, label) {
    var box = $(id); clear(box);
    var NS = 'http://www.w3.org/2000/svg', W = Math.max(240, Math.floor(box.clientWidth) || 300), H = 220, m = { t: 14, r: 16, b: 30, l: 44 };
    var ymax = Math.max.apply(null, rows.map(function (r) { return Math.max.apply(null, specs.map(function (s) { return Number(r[s.f]); })); }).concat([1]));
    var step = Math.pow(10, Math.floor(Math.log10(ymax / 4))), mult = [1, 2, 5, 10].filter(function (k) { return ymax / (k * step) <= 4; })[0] || 10, tick = step * mult;
    var top = Math.ceil(ymax / tick) * tick, ticks = []; for (var t = 0; t <= top; t += tick) ticks.push(t);
    m.l = 12 + Math.max.apply(null, ticks.map(function (t) { return f(t).length; })) * 7;
    var y = function (v) { return H - m.b - (H - m.b - m.t) * v / top; };
    var xs = function (i) { return rows.length < 2 ? (m.l + W - m.r) / 2 : m.l + (W - m.l - m.r) * (0.03 + 0.94 * i / (rows.length - 1)); };
    var svg = document.createElementNS(NS, 'svg'); svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('role', 'img');
    var last = rows[rows.length - 1];
    svg.setAttribute('aria-label', label + ' by month. In ' + last.month + ': ' + specs.map(function (s) { return s.name + ' ' + f(Number(last[s.f])); }).join(', '));
    function add(tag, attrs, text) { var n = document.createElementNS(NS, tag); Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); }); if (text != null) n.textContent = text; svg.appendChild(n); return n; }
    ticks.forEach(function (t) { add('line', { x1: m.l, x2: W - m.r, y1: y(t), y2: y(t), stroke: '#E1E2DC' }); add('text', { x: m.l - 6, y: y(t) + 4, 'text-anchor': 'end' }, f(t)); });
    var every = Math.max(1, Math.ceil(rows.length / Math.max(2, Math.floor((W - m.l - m.r) / 40))));
    rows.forEach(function (r, i) { if (i === rows.length - 1 || (i % every === 0 && rows.length - 1 - i >= every)) add('text', { x: xs(i), y: H - 8, 'text-anchor': 'middle' }, r.month); });
    specs.forEach(function (s, k) {
      add('path', { d: rows.map(function (r, i) { return (i ? 'L' : 'M') + xs(i) + ' ' + y(Number(r[s.f])); }).join(''), fill: 'none', stroke: COLORS[k], 'stroke-width': 2 });
      rows.forEach(function (r, i) { add('circle', { cx: xs(i), cy: y(Number(r[s.f])), r: 3, fill: COLORS[k] }); });
      add('text', { x: xs(rows.length - 1), y: y(Number(last[s.f])) - 8, 'text-anchor': 'end' }, f(Number(last[s.f])));
    });
    var guide = add('line', { y1: m.t, y2: H - m.b, stroke: '#6B7480', style: 'display:none' });
    var tip = el('div', 'tip'); tip.hidden = true;
    var hit = add('rect', { x: 0, y: 0, width: W, height: H, fill: 'transparent' });
    hit.addEventListener('pointermove', function (ev) {
      var x = ev.clientX - svg.getBoundingClientRect().left, best = 0;
      rows.forEach(function (r, i) { if (Math.abs(xs(i) - x) < Math.abs(xs(best) - x)) best = i; });
      var r = rows[best]; guide.setAttribute('x1', xs(best)); guide.setAttribute('x2', xs(best)); guide.style.display = '';
      clear(tip); tip.appendChild(el('b', null, r.month));
      specs.forEach(function (s) { tip.appendChild(el('div', null, s.name + ': ' + f(Number(r[s.f])))); });
      tip.hidden = false; tip.style.left = Math.min(Math.max(xs(best) + 10, 4), Math.max(4, W - tip.offsetWidth - 4)) + 'px';
    });
    hit.addEventListener('pointerleave', function () { tip.hidden = true; guide.style.display = 'none'; });
    box.appendChild(svg); box.appendChild(tip);
  }

  function table(id, rows, cols, empty) {
    var tb = $(id); clear(tb);
    if (!rows.length) { var tr = el('tr'), td = el('td', null, empty); td.colSpan = cols.length; tr.appendChild(td); tb.appendChild(tr); return; }
    rows.forEach(function (r) { var tr = el('tr'); cols.forEach(function (c) { var v = c(r); if (v && v.node) { var nd = el('td'); nd.appendChild(v.node); tr.appendChild(nd); } else tr.appendChild(el('td', v && v.cls, v && v.text != null ? v.text : (v == null ? '–' : v))); }); tb.appendChild(tr); });
  }

  var shown = [];

  /** A ⋯ menu: rare actions, kept out of the way. */
  function moreMenu(name, buttons) {
    var d = el('details', 'row-menu'), sm = el('summary', null, '⋯'), pop = el('div', 'pop'); sm.setAttribute('aria-label', 'More for ' + name);
    buttons.forEach(function (b) { pop.appendChild(b); }); d.appendChild(sm); d.appendChild(pop); return d;
  }
  function rowMenu(c) {
    var d = moreMenu(c.church, [button('Give a free year…', '', function () { d.open = false; grantBox(c); })]);
    return d;
  }

  function today() { var n = new Date(); return n.getFullYear() + '-' + ('0' + (n.getMonth() + 1)).slice(-2) + '-' + ('0' + n.getDate()).slice(-2); }

  /** Give a free year: a reason is required; this RECORDS the grant only (grants/{projectId}). */
  function grantBox(c) {
    var box = $('grant'); clear(box); box.hidden = false;
    var until = O.oneYearFrom(today());
    box.appendChild(el('h3', null, 'Give ' + c.church + ' a free year'));
    box.appendChild(el('p', 'muted', 'This records a free year until ' + until + ', with your reason. It does not create a licence: licences are issued by the office robot, which is not built yet. Nothing changes for the church today.'));
    var lab = el('label', null, 'Why? (required)'); lab.setAttribute('for', 'grant-why');
    var ta = el('textarea'); ta.id = 'grant-why'; ta.rows = 3; ta.maxLength = 300;
    var msg = el('p', 'muted'); msg.setAttribute('role', 'status');
    var act = el('div', 'actions'), save = el('button', 'btn primary', 'Record the free year'), cancel = el('button', 'btn', 'Cancel');
    save.type = 'button'; cancel.type = 'button';
    cancel.addEventListener('click', function () { box.hidden = true; });
    save.addEventListener('click', function () {
      var g = O.grantFor(ta.value, me && me.email, today());
      if (!g) { msg.className = 'err'; msg.textContent = 'Please write a reason first.'; ta.focus(); return; }
      save.disabled = true; msg.className = 'muted'; msg.textContent = 'Saving…';
      db.collection('grants').doc(c.id).set(g).then(function () {
        msg.className = 'note'; msg.textContent = 'Recorded: a free year until ' + g.until + ' for ' + c.church + '. A licence will be issued by the robot once it is built.'; cancel.textContent = 'Close';
      }, function () { save.disabled = false; msg.className = 'err'; msg.textContent = 'This could not be saved. Check that you are signed in as the owner, then try again.'; });
    });
    act.appendChild(save); act.appendChild(cancel);
    [lab, ta, msg, act].forEach(function (n) { box.appendChild(n); });
    ta.focus(); box.scrollIntoView({ block: 'nearest' });
  }

  function download() {
    var blob = new Blob(['\ufeff' + O.csv(shown)], { type: 'text/csv;charset=utf-8' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'church-and-trellis-churches-' + today() + '.csv';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  function draw(d) {
    var ch = d.churches;
    kpis(O.summary(ch));
    legend('lg-churches', ['Live', 'Paying']); legend('lg-members', ['People using the app']); legend('lg-income', ["Paying churches' suggested coffee price"]);
    var draws = function () {
      if (!d.monthly.length) return;
      line('g-churches', d.monthly, [{ f: 'churches_live', name: 'Live' }, { f: 'paying', name: 'Paying' }], fmt.int, 'Churches');
      line('g-members', d.monthly, [{ f: 'members_on_app', name: 'People using the app' }], fmt.int, 'People on the app');
      line('g-income', d.monthly, [{ f: 'income_zar', name: 'Expected income' }], fmt.zar, 'Expected monthly income');
    };
    draws(); var w = innerWidth; addEventListener('resize', function () { if (innerWidth !== w) { w = innerWidth; draws(); } });
    bars('b-plans', O.plans(ch), { l: function (r) { return r.label; }, v: function (r) { return r.churches; }, t: function (r) { return String(r.churches); } });
    bars('b-countries', O.countries(ch), { l: function (r) { return r.country; }, v: function (r) { return r.churches; }, t: function (r) { return String(r.churches); } });
    bars('b-versions', O.versions(ch), { l: function (r) { return r.version; }, v: function (r) { return r.churches; }, t: function (r) { return String(r.churches); } });
    bars('b-modules', O.modules(d.modules, ch), { l: function (r) { return O.moduleName(r.module); }, v: function (r) { return r.enabled_pct; }, v2: function (r) { return r.used_pct; }, max: 100, t: function (r) { return r.used_pct + '% / ' + r.enabled_pct + '%'; } });
    table('t-attention', O.attention(ch), [function (r) { return r.church; }, function (r) { return r.city; }, function (r) { return r.country; }, function (r) { return r.reason; }], 'Nothing needs attention right now.');
    table('t-churches', ch.slice().sort(function (a, b) { return b.members_on_app - a.members_on_app || (a.church < b.church ? -1 : 1); }), [
      function (r) { return r.church; }, function (r) { return r.city; }, function (r) { return r.country; },
      function (r) { return { text: STATUS[r.setup_status] || r.setup_status, cls: 'st-' + r.setup_status }; }, function (r) { return PLAN[r.plan] || r.plan; },
      function (r) { return r.members_on_app; }, function (r) { return r.members_total; }, function (r) { return r.days_since_active; }, function (r) { return r.version; }]
      .concat(OfficeData.sample ? [] : [function (r) { return { node: rowMenu(r) }; }]), 'No churches yet.');
    $('th-actions').hidden = OfficeData.sample;
    shown = ch;
  }

  /* ---------- Cards to check: the prayer circle (docs/architecture/handover/prayer-cards-office-screens-sonnet.md) ----------
   * Every new or changed prayer card waits here for the owner. What is on the screen is what goes out: Send it out and Send it
   * back read cards/{id} again inside a transaction and stop if it has changed. Everything from a church goes on the page as text. */
  var PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;   // what the robot lets through (office/circle-rules.js)
  var CHANGED = 'This card changed while you were looking. Look again.';
  function millis(t) { return t && typeof t.toMillis === 'function' ? t.toMillis() : t ? String(t.seconds != null ? t.seconds + '.' + t.nanoseconds : t) : ''; }
  function dayOf(t) { var d = t && typeof t.toDate === 'function' ? t.toDate() : t ? new Date(t) : null; return d && !isNaN(d) ? d.toISOString().slice(0, 10) : '–'; }
  function docOf(path) { return db.doc(path).get().then(function (s) { return s.exists ? s.data() : null; }); }
  function newCid() {
    var abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-', out = '', bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes); for (var i = 0; i < 16; i++) out += abc[bytes[i] & 63];
    return out;
  }
  /* ---------- Churches to confirm (step 24.3b) ----------
   * Until the robot can check a church's public card, the owner confirms each church by hand: `verified` on churches/{id} is that tick,
   * and nothing a church sends is counted before it. Opening the page reads the newest 30 registrations at most; Find reads one.
   * Every button reads the registration again in a transaction and stops when it is no longer the one on the screen. */
  var NEWEST = 30, NEXT_RUN = 'Its figures appear after the robot’s next run.';
  var ENTRY_CHANGED = 'This registration changed while you were looking. Look again.';
  var KEPT = ['churches/', 'reports/', 'cards/', 'approved/', 'cardChecks/', 'grants/'];   // everything the office keeps under a church's id that this page may remove
  var waiting = {};   // the churches with a card waiting to be checked
  function confirmSay(text, bad) { var m = $('confirm-msg'); m.textContent = text || ''; m.className = bad ? 'err' : 'note'; }

  function loadConfirm() {
    $('confirm').hidden = false;
    return db.collection('churches').orderBy('createdAt', 'desc').limit(NEWEST).get().then(function (q) {
      var docs = []; q.forEach(function (d) { docs.push({ id: d.id, data: d.data() }); });
      var list = $('confirm-list'); clear(list);
      O.toConfirm(docs).forEach(function (x) { list.appendChild(churchBox(x, false)); });
      confirmHead();
    }, function () { confirmSay('The registrations could not be loaded. Please check your connection and reload the page.', true); });
  }
  /** The heading and what to check are only there while a church is waiting */
  function confirmHead() { $('confirm-head').hidden = !$('confirm-list').firstChild; }

  /** One registration. found: it was looked up by its id, so it stays on the screen (and may be a confirmed one). */
  function churchBox(x, found) {
    var c = x.data, box = el('div', 'card'), yes = O.confirmed(c), head = el('div', 'entry-top');
    box.setAttribute('data-church', x.id);
    head.appendChild(el('h3', null, c.name + ' · ' + c.country)); box.appendChild(head);
    box.appendChild(el('p', 'muted', 'Church id: ' + x.id));
    box.appendChild(el('p', null, 'Registered by ' + c.ownerEmail + ' on ' + dayOf(c.createdAt)));
    box.appendChild(el('p', null, 'Contact address: ' + c.contactEmail));
    if (yes) box.appendChild(el('p', 'note', 'Confirmed'));
    var act = el('div', 'actions'), all = [];
    function run(fn, said) {
      confirmSay(''); all.forEach(function (b) { b.disabled = true; });
      fn().then(function (now) {
        // The same registration may be in the list and under Find: both are told
        [].slice.call(document.querySelectorAll('#confirm [data-church]')).forEach(function (n) {
          if (n.getAttribute('data-church') !== x.id) return;
          if (now && n.parentNode.id === 'find-result') n.parentNode.replaceChild(churchBox({ id: x.id, data: now }, true), n); else n.parentNode.removeChild(n);
        });
        confirmHead(); confirmSay(said);
        if (waiting[x.id]) loadCards();
      }, function (e) {
        all.forEach(function (b) { b.disabled = false; });
        if (!e || !e.changed) { confirmSay('That did not save. Please try again.', true); return; }
        (found ? find(x.id) : loadConfirm()).then(function () { confirmSay(ENTRY_CHANGED, true); });
      });
    }
    if (yes) {
      all.push(twice('Not confirmed any more', 'Click again: its figures go, and another account may register it', 'btn', function () {
        run(function () { return setConfirmed(x, false); }, c.name + ' is not confirmed any more. Its figures go after the robot’s next run.');
      }));
      act.appendChild(all[0]);
    } else {
      all.push(button('Confirm this church', 'btn primary', function () { run(function () { return setConfirmed(x, true); }, c.name + ' is confirmed. ' + NEXT_RUN); }));
      act.appendChild(all[0]);
      var rm = twice('Remove this registration', 'Click again to remove it and everything the office keeps for it', '', function () {
        run(function () { return removeEntry(x); }, c.name + ' has been removed.');
      });
      all.push(rm); head.appendChild(moreMenu(c.name, [rm]));
    }
    box.appendChild(act); return box;
  }

  /** Reads the registration again; stops unless it is still the one on the screen. Then writes(tx, ref). */
  function ifSameEntry(x, writes) {
    var ref = db.doc('churches/' + x.id);
    return db.runTransaction(function (tx) {
      return tx.get(ref).then(function (now) {
        var d = now.exists ? now.data() : null;
        if (!O.sameEntry(d, x.data) || O.confirmed(d) !== O.confirmed(x.data)) { var e = new Error(ENTRY_CHANGED); e.changed = true; throw e; }
        return writes(tx, ref);
      });
    });
  }
  /** → the entry as it is now, for the screen */
  function setConfirmed(x, on) {
    return ifSameEntry(x, function (tx, ref) { tx.update(ref, { verified: on }); }).then(function () {
      var d = {}; Object.keys(x.data).forEach(function (k) { d[k] = x.data[k]; }); d.verified = on; return d;
    });
  }
  function removeEntry(x) {
    // Still the one on the screen? Then its answers go first (deleteAnswers says why), and after them everything else
    return ifSameEntry(x, function () {}).then(function () { return deleteAnswers(x.id); })
      .then(function () { return ifSameEntry(x, function (tx) { KEPT.forEach(function (p) { tx.delete(db.doc(p + x.id)); }); }); })
      .then(function () { loadThanks(); return null; });
  }

  function find(text) {
    var id = O.churchId(text), out = $('find-result'); clear(out); confirmSay('');
    if (!id) { out.appendChild(el('p', 'err', 'That is not a church id. It looks like grace-church-ab12: small letters, digits and hyphens.')); return Promise.resolve(); }
    return docOf('churches/' + id).then(function (d) {
      clear(out); out.appendChild(d ? churchBox({ id: id, data: d }, true) : el('p', 'muted', 'No church has registered with that id.'));
    }, function () { clear(out); out.appendChild(el('p', 'err', 'That could not be looked up. Please try again.')); });
  }

  function cardsSay(text) { $('cards-msg').textContent = text || ''; }

  function loadCards() {
    $('cards').hidden = false; cardsSay('');
    return db.collection('cards').where('wait', '==', true).get().then(function (q) {
      var list = []; q.forEach(function (d) { list.push({ id: d.id, card: d.data() }); });
      waiting = {}; list.forEach(function (x) { waiting[x.id] = true; });
      return Promise.all(list.map(function (x) {
        return Promise.all([docOf('churches/' + x.id), docOf('approved/' + x.id)]).then(function (r) { x.church = r[0]; x.approved = r[1]; return x; });
      }));
    }).then(function (list) {
      var box = $('cards-list'); clear(box);
      if (!list.length) box.appendChild(el('p', 'muted', 'No cards to check.'));
      list.forEach(function (x) { box.appendChild(cardBox(x)); });
      if ($('cards-all').open) loadAllCards();
    }, function () { cardsSay('The cards could not be loaded. Please check your connection and reload the page.'); });
  }

  function cardBox(x) {
    var box = el('div', 'card'), d = x.card || {}, c = d.card || {}, ch = x.church, ap = x.approved, yes = O.confirmed(ch);
    box.appendChild(el('h3', null, ch ? ch.name + ' · ' + ch.country : 'A church that is not registered'));
    box.appendChild(el('p', 'muted', ch ? 'Registered by ' + ch.ownerEmail + ' on ' + dayOf(ch.createdAt) : 'There is no registration for this card, so it can’t be sent out.'));
    if (ch && !yes) box.appendChild(el('p', 'warnline', 'Confirm this church first (Churches to confirm, above). Until then its photo is not shown and its card can’t be sent out.'));
    if (yes && !ap) { box.appendChild(el('p', 'warnline', 'First card from this church')); box.appendChild(el('p', 'warnline', 'Check that this address belongs to the church before you send its card out.')); }
    if (ch && ap && millis(ap.regAt) !== millis(ch.createdAt)) box.appendChild(el('p', 'warnline', 'Registered again by another account'));
    if (d.out) box.appendChild(el('p', 'warnline', 'Asked to be taken out (already done)'));
    box.appendChild(el('p', 'muted', 'As other churches would see it:'));
    box.appendChild(el('p', null, c.discreet ? 'A church in ' + c.region + ' (kept hidden)' : [c.title, c.place].filter(Boolean).join(' · ')));
    // Everything that goes out is on the screen: the region is what other churches see in place of the name if the church goes hidden
    if (!c.discreet) box.appendChild(el('p', 'muted', 'Region (shown if this church is kept hidden): ' + c.region));
    var ul = el('ul'); (Array.isArray(c.points) ? c.points : []).forEach(function (p) { ul.appendChild(el('li', null, p)); }); box.appendChild(ul);
    if (c.needsHelp) box.appendChild(el('p', 'muted', 'Would be grateful for help with their subscription'));
    if (c.where) box.appendChild(el('p', 'muted', 'Map spot: ' + c.where.lat + ', ' + c.where.lng));
    var badPhoto = false;
    if (d.photo && !yes) box.appendChild(el('p', 'muted', 'There is a photo on this card'));
    else if (d.photo) {
      if (typeof d.photo === 'string' && PHOTO.test(d.photo)) { var img = document.createElement('img'); img.alt = 'The photo on this card'; img.src = d.photo; box.appendChild(img); }
      else { badPhoto = true; box.appendChild(el('p', 'err', 'This photo can’t be shown – send the card back')); }
    }
    var lab = el('label', 'muted', 'Why it is sent back (the church will read this)'), ta = el('textarea'); ta.rows = 2; ta.maxLength = 300; lab.appendChild(ta); box.appendChild(lab);
    var msg = el('p', 'err'); msg.setAttribute('role', 'alert'); box.appendChild(msg);
    var act = el('div', 'actions'), buttons = [];
    function run(fn) {
      msg.textContent = ''; buttons.forEach(function (b) { b.disabled = true; });
      fn().then(loadCards, function (e) {
        if (e && e.changed) { loadCards().then(function () { cardsSay(CHANGED); }); return; }
        buttons.forEach(function (b) { b.disabled = false; }); msg.textContent = 'That did not save. Please try again.';
      });
    }
    if (yes && !badPhoto) buttons.push(button('Send it out', 'btn primary', function () { run(function () { return sendOut(x); }); }));
    buttons.push(button('Send it back', 'btn', function () {
      var why = ta.value.trim().slice(0, 300);
      if (!why) { msg.textContent = 'Please write why first.'; ta.focus(); return; }
      run(function () { return sendBack(x, why); });
    }));
    buttons.push(removeButton(x.id));
    buttons.forEach(function (b) { act.appendChild(b); });
    box.appendChild(act); return box;
  }

  /** Read cards/{id} again and stop if it is not the one on the screen; then `writes(tx, ref)`, reading first as transactions must. */
  function ifUnchanged(x, reads, writes) {
    var ref = db.doc('cards/' + x.id);
    return db.runTransaction(function (tx) {
      return tx.get(ref).then(function (now) {
        if (!now.exists || millis(now.data().sentAt) !== millis(x.card.sentAt)) { var e = new Error(CHANGED); e.changed = true; throw e; }
        return Promise.all(reads.map(function (p) { return tx.get(db.doc(p)); })).then(function (got) { writes(tx, ref, got); });
      });
    });
  }
  function stamp() { return fb.firestore.FieldValue.serverTimestamp(); }
  function sendOut(x) {
    return ifUnchanged(x, ['approved/' + x.id, 'churches/' + x.id], function (tx, ref, got) {
      var had = got[0].exists ? got[0].data() : null, church = got[1].exists ? got[1].data() : null, d = x.card;
      // The registration the owner looked at, not one made since – and still confirmed
      if (!O.confirmed(church) || millis(church.createdAt) !== millis(x.church.createdAt)) { var e = new Error(CHANGED); e.changed = true; throw e; }
      tx.set(db.doc('approved/' + x.id), { cid: had ? had.cid : newCid(), card: d.card, photo: d.photo, v: d.v, okAt: stamp(), by: me.email, regAt: church.createdAt });
      tx.set(db.doc('cardChecks/' + x.id), { v: d.v, state: 'ok', why: '', at: stamp() });
      tx.update(ref, { wait: false });
    });
  }
  function sendBack(x, why) {
    return ifUnchanged(x, [], function (tx, ref) {
      tx.set(db.doc('cardChecks/' + x.id), { v: x.card.v, state: 'back', why: why, at: stamp() });
      tx.update(ref, { wait: false });
    });
  }
  /** A button that asks twice: the first click changes its words for six seconds, the second does it. */
  function twice(label, again, cls, fn) {
    var armed = false, b = button(label, cls, function () {
      if (!armed) { armed = true; b.textContent = again; setTimeout(function () { armed = false; b.textContent = label; }, 6000); return; }
      armed = false; b.textContent = label; fn(b);
    });
    return b;
  }
  /** Always all three records: the next account to hold the registration may read what is left. Two clicks. */
  function removeButton(id) {
    return twice('Remove this church’s card', 'Click again to remove its card, approval and what it was told', 'btn', function (b) {
      b.disabled = true; cardsSay('');
      deleteAnswers(id).then(function () {
        var batch = db.batch();
        ['cards/', 'approved/', 'cardChecks/'].forEach(function (p) { batch.delete(db.doc(p + id)); });
        return batch.commit();
      }).then(function () { loadThanks(); return loadCards(); }, function () { b.disabled = false; cardsSay('That could not be removed. Please try again.'); });
    });
  }
  /** Every church with a card, read only when the fold is opened: where a checked card is removed when a church asks. */
  function loadAllCards() {
    var box = $('cards-all-list');
    return db.collection('cards').get().then(function (q) {
      var ids = []; q.forEach(function (d) { ids.push(d.id); });
      return Promise.all(ids.map(function (id) { return docOf('churches/' + id).then(function (ch) { return { id: id, church: ch }; }); }));
    }).then(function (list) {
      clear(box);
      if (!list.length) box.appendChild(el('p', 'muted', 'No church has sent a card yet.'));
      list.forEach(function (x) {
        var row = el('div', 'card-row'); row.appendChild(el('span', null, x.church ? x.church.name + ' · ' + x.church.country : x.id)); row.appendChild(removeButton(x.id)); box.appendChild(row);
      });
    }, function () { clear(box); box.appendChild(el('p', 'err', 'The list could not be loaded.')); });
  }

  /* ---------- Answers to check: answers to prayer a church wishes to share (docs/architecture/handover/prayer-cards-thanks-screens-sonnet.md) ----------
   * Each waits here for the owner. What is on the screen is what goes out: the check reads thanks/{id} again inside a transaction and
   * stops if the church has sent it again since. Everything from a church goes on the page as text. */
  var ANSWER_CHANGED = 'This answer changed while you were looking. Look again.';
  var FOUND = { email: 'an email address', phone: 'a phone number', link: 'a web link', handle: 'an @name', name: 'the church’s name' };
  function thanksSay(text) { $('thanks-msg').textContent = text || ''; }
  /** A church's answers. They go before its card does: left behind, the next account to hold the registration could read them. */
  function deleteAnswers(pid) {
    return db.collection('thanks').where('pid', '==', pid).get().then(function (q) {
      var ids = []; q.forEach(function (d) { ids.push(d.id); });
      if (!ids.length) return null;
      var batch = db.batch(); ids.forEach(function (id) { batch.delete(db.doc('thanks/' + id)); });
      return batch.commit();
    });
  }
  /** The answer's record with its church, that church's card and the card going out now. */
  function withChurch(list) {
    return Promise.all(list.map(function (x) {
      return Promise.all([docOf('churches/' + x.data.pid), docOf('cards/' + x.data.pid), docOf('approved/' + x.data.pid)])
        .then(function (r) { x.church = r[0]; x.card = r[1]; x.approved = r[2]; return x; });
    }));
  }
  function answersWhere(q) {
    return q.get().then(function (got) { var list = []; got.forEach(function (d) { list.push({ id: d.id, data: d.data() }); }); return withChurch(list); });
  }
  function loadThanks() {
    $('thanks').hidden = false; thanksSay('');
    return answersWhere(db.collection('thanks').where('wait', '==', true)).then(function (list) {
      var box = $('thanks-list'); clear(box);
      if (!list.length) box.appendChild(el('p', 'muted', 'No answers to check.'));
      list.forEach(function (x) { box.appendChild(answerBox(x)); });
      if ($('thanks-all').open) loadCheckedAnswers();
    }, function () { thanksSay('The answers could not be loaded. Please check your connection and reload the page.'); });
  }
  function hiddenChurch(x) { return !(x.card && x.card.card && x.card.card.discreet === false); }
  /** What the church sent, as text: the same for an answer that waits and one already checked. */
  function answerWords(box, x) {
    var d = x.data, ch = x.church;
    box.appendChild(el('h3', null, ch ? ch.name + ' · ' + ch.country : 'A church that is not registered'));
    if (ch) box.appendChild(el('p', 'muted', 'Registered by ' + ch.ownerEmail + ' on ' + dayOf(ch.createdAt)));
    if (hiddenChurch(x)) { var p = el('p'); p.appendChild(el('b', null, 'Hidden church')); box.appendChild(p); }
    box.appendChild(el('p', null, d.point));
    box.appendChild(el('p', 'muted', x.approved && x.approved.v === d.v ? 'on the card going out now' : 'from an earlier card'));
    box.appendChild(el('p', null, d.state === 'part' ? 'Partly answered' : 'Answered'));
    box.appendChild(el('p', null, d.thanks ? 'Thank-you line: ' + d.thanks : 'No thank-you line.'));
  }
  function answerBox(x) {
    var box = el('div', 'card'), d = x.data, ch = x.church, yes = O.confirmed(ch);
    answerWords(box, x);
    var found = {}, names = hiddenChurch(x) && ch ? [ch.name] : [];
    Coffee.screen(d.thanks, names).concat(Coffee.screen(d.point, [])).forEach(function (k) { found[k] = true; });
    var bad = Object.keys(found);
    if (bad.length) box.appendChild(el('p', 'warnline', 'Found in this answer: ' + bad.map(function (k) { return FOUND[k]; }).join(', ') + '. Send it back.'));
    // The robot holds back a request that says it is on the card going out now and is not there word for word
    var tidy = function (p) { return String(p || '').replace(/\s+/g, ' ').trim(); };
    var off = !!(x.approved && x.approved.v === d.v && !((x.approved.card || {}).points || []).some(function (p) { return tidy(p) === tidy(d.point); }));
    if (off) box.appendChild(el('p', 'warnline', 'This request is not word for word on the card going out now. Send it back.'));
    if (ch && !yes) box.appendChild(el('p', 'warnline', 'Confirm this church first (Churches to confirm, above). Until then it can’t be sent out.'));
    var lab = el('label', 'muted', 'Why it is sent back (the church will read this)'), ta = el('textarea'); ta.rows = 2; ta.maxLength = 300; lab.appendChild(ta); box.appendChild(lab);
    var msg = el('p', 'err'); msg.setAttribute('role', 'alert'); box.appendChild(msg);
    var act = el('div', 'actions'), buttons = [];
    function run(ok, why) {
      msg.textContent = ''; buttons.forEach(function (b) { b.disabled = true; });
      check(x, ok, why).then(loadThanks, function (e) {
        if (e && e.changed) { loadThanks().then(function () { thanksSay(ANSWER_CHANGED); }); return; }
        buttons.forEach(function (b) { b.disabled = false; }); msg.textContent = 'That did not save. Please try again.';
      });
    }
    if (yes && !bad.length && !off) buttons.push(button('Send it out', 'btn primary', function () { run(true, ''); }));
    buttons.push(button('Send it back', 'btn', function () {
      var why = ta.value.trim().slice(0, 300);
      if (!why) { msg.textContent = 'Please write why first.'; ta.focus(); return; }
      run(false, why);
    }));
    buttons.forEach(function (b) { act.appendChild(b); });
    box.appendChild(act); return box;
  }
  /** One write to the same record, only if the church has not sent it again since it was read for the screen. */
  function check(x, ok, why) {
    var ref = db.doc('thanks/' + x.id);
    return db.runTransaction(function (tx) {
      return tx.get(ref).then(function (now) {
        if (!now.exists || millis(now.data().sentAt) !== millis(x.data.sentAt)) { var e = new Error(ANSWER_CHANGED); e.changed = true; throw e; }
        tx.update(ref, { wait: false, ok: ok, why: why, okAt: stamp(), by: me.email, seen: now.data().sentAt });
      });
    });
  }
  /** Those already checked, read only when the fold is opened: where one is taken back. */
  function loadCheckedAnswers() {
    var box = $('thanks-all-list');
    return answersWhere(db.collection('thanks').where('wait', '==', false)).then(function (list) {
      clear(box);
      list = list.filter(function (x) { return x.data.ok === true; });
      if (!list.length) box.appendChild(el('p', 'muted', 'No answer has been sent out.'));
      list.forEach(function (x) {
        var c = el('div', 'card'); answerWords(c, x);
        c.appendChild(el('p', 'muted', x.data.went ? 'Went out on ' + x.data.went : 'Goes out on Monday'));
        var act = el('div', 'actions');
        act.appendChild(twice('Take it back', 'Click again to take this answer back', 'btn', function (b) {
          b.disabled = true; thanksSay('');
          db.doc('thanks/' + x.id).delete().then(loadCheckedAnswers, function () { b.disabled = false; thanksSay('That could not be taken back. Please try again.'); });
        }));
        c.appendChild(act); box.appendChild(c);
      });
    }, function () { clear(box); box.appendChild(el('p', 'err', 'The list could not be loaded.')); });
  }

  /* ---------- the screens around it: sign-in, the owner check, sample or real ---------- */
  function gate(title, text, buttons) {
    var g = $('gate'); clear(g); g.hidden = false; $('dash').hidden = true;
    g.appendChild(el('h2', null, title)); if (text) g.appendChild(el('p', null, text));
    (buttons || []).forEach(function (b) { g.appendChild(b); g.appendChild(document.createTextNode(' ')); });
  }
  function button(label, cls, fn) { var b = el('button', cls == null ? 'btn' : cls, label); b.type = 'button'; b.addEventListener('click', fn); return b; }
  function sampleLink(label) { var b = el('button', 'linkbtn', label || 'Show sample figures'); b.type = 'button'; b.addEventListener('click', showSample); var p = el('p'); p.appendChild(b); return p; }

  function showDashboard(d) {
    $('gate').hidden = true; $('dash').hidden = false; $('download').hidden = false;
    var b = $('banner'); clear(b); b.hidden = !OfficeData.sample;
    $('tools-note').textContent = OfficeData.sample ? '' : 'The spreadsheet holds the churches table below and nothing more.';
    if (OfficeData.sample) {
      b.appendChild(el('b', null, 'This is sample data. ')); b.appendChild(document.createTextNode("No outside church has joined yet, so every church, city and number here is made up to show what this page will look like. When the Church & Trellis office starts reporting each church's counts, the real figures replace it. This page only ever holds counts for a church as a whole; nothing about individual people."));
    }
    draw(d);
  }

  function showSample() {
    OfficeData.sample = true; $('grant').hidden = true;
    OfficeData.load().then(function (d) {
      showDashboard(d);
      if (live && !me) { var b = $('banner'); b.appendChild(document.createTextNode(' ')); var l = el('button', 'linkbtn', 'Sign in as the owner'); l.type = 'button'; l.addEventListener('click', showSignIn); b.appendChild(l); }
    });
  }

  function showSignIn() {
    $('who').hidden = true;
    var msg = el('p', 'err'); msg.setAttribute('role', 'alert');
    var go = button('Sign in with Google', 'btn primary', function () {
      msg.textContent = '';
      auth.signInWithPopup(new fb.auth.GoogleAuthProvider()).catch(function (e) { if (e && e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') msg.textContent = 'Sign-in did not work. Please try again.'; });
    });
    gate("Church & Trellis's office", 'Sign in with the Church & Trellis Google account to see the real figures.', [go]);
    $('gate').appendChild(msg); $('gate').appendChild(sampleLink());
  }

  function notOwner() {
    gate("This page is for Church & Trellis's owner", null, [button('Sign out', 'btn', function () { auth.signOut(); })]);
  }

  function showReal() {
    OfficeData.sample = false;
    OfficeData.load().then(function (d) {
      $('who').hidden = false; $('who-text').textContent = 'Signed in as ' + me.email;
      if (!d.churches.length) {
        gate('No church has reported counts yet', 'A church is counted here once you have confirmed it and the robot has run. This page fills in as churches do.', [button('Sign out', 'btn', function () { auth.signOut(); })]);
        $('gate').appendChild(sampleLink()); return;
      }
      showDashboard(d);
    }, function () {
      gate('The figures could not be loaded', 'Please check your connection and reload the page.', [button('Sign out', 'btn', function () { auth.signOut(); })]);
    });
  }

  function onUser(u) {
    me = u || null; $('who').hidden = true; $('cards').hidden = true; clear($('cards-list')); clear($('cards-all-list'));
    $('thanks').hidden = true; thanksSay(''); clear($('thanks-list')); clear($('thanks-all-list'));
    $('confirm').hidden = true; confirmSay(''); clear($('confirm-list')); clear($('find-result')); waiting = {};
    if (!u) { OfficeData.sample = true; showSignIn(); return; }
    // The owner check comes first: nothing real is fetched until it passes.
    db.collection('owners').doc(u.email).get().then(function (snap) {
      if (O.isOwner(snap.exists)) { showReal(); loadConfirm(); loadCards(); loadThanks(); } else notOwner();
    }, function () { notOwner(); });
  }

  function start() {
    $('download').addEventListener('click', download);
    $('cards-all').addEventListener('toggle', function () { if ($('cards-all').open && me) loadAllCards(); });
    $('thanks-all').addEventListener('toggle', function () { if ($('thanks-all').open && me) loadCheckedAnswers(); });
    $('find-form').addEventListener('submit', function (ev) { ev.preventDefault(); if (me) find($('find-id').value); });
    $('signout').addEventListener('click', function () { if (auth) auth.signOut(); });
    if (!live) { showSample(); return; }
    // Hide the sample until we know who is here
    $('dash').hidden = true;
    var n = 0, names = ['app', 'auth', 'firestore'];
    function done() {
      fb = window.firebase;
      var app; try { app = fb.app(APP); } catch (e) { app = fb.initializeApp(cfg, APP); }
      auth = app.auth(); db = app.firestore();
      auth.onAuthStateChanged(onUser);
    }
    function fail() { showSample(); }
    names.reduce(function (p, m) {
      return p.then(function () { return new Promise(function (ok, no) {
        var sc = document.createElement('script'); sc.src = 'https://www.gstatic.com/firebasejs/' + SDK_VERSION + '/firebase-' + m + '-compat.js'; sc.onload = ok; sc.onerror = no; document.head.appendChild(sc);
      }); });
    }, Promise.resolve()).then(done, fail);
  }
  start();
})();
