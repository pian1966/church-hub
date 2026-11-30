/* Church & Trellis – the owner's dashboard screen (office.html). The sums are in office/office-rules.js.
 *
 * Without office settings (js/office-config.js empty) it shows MADE-UP sample data (office/sample.js). With them, the owner signs in
 * with Google; only an address listed in the office's owners collection sees anything real. OfficeData.load() then reads the
 * counts the office robot wrote (counts, monthly, modules). The office is a named Firebase app ('office'), so this page can never
 * touch a church's own project, and it never shows anything about a person. A free year is only RECORDED in grants/{projectId};
 * licences are issued by the robot later.
 * Everything from data goes on the page as text (textContent), never as HTML. */
(function () {
  'use strict';
  var O = Office;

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

  /** The ⋯ menu on a church row: one rare action, kept out of the way. */
  function rowMenu(c) {
    var d = el('details', 'row-menu'), sm = el('summary', null, '⋯'); sm.setAttribute('aria-label', 'More for ' + c.church);
    var pop = el('div', 'pop'), b = el('button', null, 'Give a free year…'); b.type = 'button';
    b.addEventListener('click', function () { d.open = false; grantBox(c); });
    pop.appendChild(b); d.appendChild(sm); d.appendChild(pop); return d;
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

  /* ---------- the screens around it: sign-in, the owner check, sample or real ---------- */
  function gate(title, text, buttons) {
    var g = $('gate'); clear(g); g.hidden = false; $('dash').hidden = true;
    g.appendChild(el('h2', null, title)); if (text) g.appendChild(el('p', null, text));
    (buttons || []).forEach(function (b) { g.appendChild(b); g.appendChild(document.createTextNode(' ')); });
  }
  function button(label, cls, fn) { var b = el('button', cls || 'btn', label); b.type = 'button'; b.addEventListener('click', fn); return b; }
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
        gate('No church has reported counts yet', 'The office is ready and the robot has run, but no church has sent its counts. This page fills in as churches do.', [button('Sign out', 'btn', function () { auth.signOut(); })]);
        $('gate').appendChild(sampleLink()); return;
      }
      showDashboard(d);
    }, function () {
      gate('The figures could not be loaded', 'Please check your connection and reload the page.', [button('Sign out', 'btn', function () { auth.signOut(); })]);
    });
  }

  function onUser(u) {
    me = u || null; $('who').hidden = true;
    if (!u) { OfficeData.sample = true; showSignIn(); return; }
    // The owner check comes first: nothing real is fetched until it passes.
    db.collection('owners').doc(u.email).get().then(function (snap) {
      if (O.isOwner(snap.exists)) showReal(); else notOwner();
    }, function () { notOwner(); });
  }

  function start() {
    $('download').addEventListener('click', download);
    $('signout').addEventListener('click', function () { if (auth) auth.signOut(); });
    if (!live) { showSample(); return; }
    // Hide the sample until we know who is here
    $('dash').hidden = true;
    var n = 0, names = ['app', 'auth', 'firestore'];
    function done() {
      fb = window.firebase;
      var app; try { app = fb.app('office'); } catch (e) { app = fb.initializeApp(cfg, 'office'); }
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
