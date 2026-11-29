/* Church & Trellis – the owner's dashboard screen (office.html). The sums are in office/office-rules.js.
 *
 * Today it shows MADE-UP sample data (office/sample.js). When the office robot exists (roadmap tasks 060–067) the owner signs in
 * with Google (an owner email only), and OfficeData.load() reads the churches' counts from the office project instead –
 * the rest of this file stays as it is. It never reads a church's own project, and never shows anything about a person.
 * Everything from data goes on the page as text (textContent), never as HTML. */
(function () {
  'use strict';
  var O = Office;

  /** Where the figures come from. Replace the body with the office project's reads (task 064); keep the shape. */
  var OfficeData = {
    sample: true,
    load: function () { return Promise.resolve({ churches: OfficeSample.churches, monthly: OfficeSample.monthly, modules: OfficeSample.modules }); }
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
    rows.forEach(function (r) { var tr = el('tr'); cols.forEach(function (c) { var v = c(r); tr.appendChild(el('td', v && v.cls, v && v.text != null ? v.text : (v == null ? '–' : v))); }); tb.appendChild(tr); });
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
    bars('b-modules', O.modules(d.modules, ch), { l: function (r) { return r.module; }, v: function (r) { return r.enabled_pct; }, v2: function (r) { return r.used_pct; }, max: 100, t: function (r) { return r.used_pct + '% / ' + r.enabled_pct + '%'; } });
    table('t-attention', O.attention(ch), [function (r) { return r.church; }, function (r) { return r.city; }, function (r) { return r.country; }, function (r) { return r.reason; }], 'Nothing needs attention right now.');
    table('t-churches', ch.slice().sort(function (a, b) { return b.members_on_app - a.members_on_app || (a.church < b.church ? -1 : 1); }), [
      function (r) { return r.church; }, function (r) { return r.city; }, function (r) { return r.country; },
      function (r) { return { text: STATUS[r.setup_status] || r.setup_status, cls: 'st-' + r.setup_status }; }, function (r) { return PLAN[r.plan] || r.plan; },
      function (r) { return r.members_on_app; }, function (r) { return r.members_total; }, function (r) { return r.days_since_active; }, function (r) { return r.version; }], 'No churches yet.');
  }

  OfficeData.load().then(function (d) {
    if (OfficeData.sample) {
      var b = $('banner'); b.hidden = false; clear(b);
      b.appendChild(el('b', null, 'This is sample data. ')); b.appendChild(document.createTextNode("No outside church has joined yet, so every church, city and number here is made up to show what this page will look like. When the Church & Trellis office starts reporting each church's counts, the real figures replace it. This page only ever holds counts for a church as a whole; nothing about individual people."));
    }
    draw(d);
  });
})();
