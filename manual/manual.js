/* Church & Trellis – the manual's page (manual/index.html). Reads docs/manual/manual.json and the Markdown pages it lists from the website,
 * shows a menu, a search that narrows as you type, "Next page" links, and light or dark. The rules are in manual-core.js. */
(function () {
  'use strict';
  var C = window.ManualCore, DOCS = '../docs/manual/', $ = function (id) { return document.getElementById(id); };
  var index = null, pages = [];   // pages: [{ manual, page, title, file, md, info }]

  function get(url, json) {
    return fetch(url, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return json ? r.json() : r.text(); });
  }
  function find(m, p) { return pages.filter(function (x) { return x.manual === m && x.page === p; })[0]; }
  function manualOf(id) { return index.manuals.filter(function (m) { return m.id === id; })[0]; }
  function checked() { return C.oldest(pages.map(function (p) { return p.info.checked; })); }

  function toc(current) {
    $('toc').innerHTML = index.manuals.map(function (m) {
      return '<h2>' + C.esc(m.title) + '</h2>' + m.pages.map(function (p) {
        var on = current && current.manual === m.id && current.page === p.id;
        return '<a href="#/' + m.id + '/' + p.id + '"' + (on ? ' aria-current="page"' : '') + '>' + C.esc(p.title) + '</a>';
      }).join('');
    }).join('');
  }

  function front() {
    document.title = 'Church & Trellis manual';
    toc(null);
    $('main').innerHTML = '<h1>Church &amp; Trellis manual</h1>' +
      '<p>Step-by-step guides with pictures, written for people who are not technical. Choose the one that is for you.</p>' +
      '<div class="cards">' + index.manuals.map(function (m) {
        return '<a class="card" href="#/' + m.id + '/' + m.pages[0].id + '"><h2>' + C.esc(m.title) + '</h2><p>' + C.esc(m.intro || '') + '</p><p class="go">Start reading →</p></a>';
      }).join('') + '</div>' +
      '<p class="meta">Checked against version ' + C.esc(checked()) + ' of Church &amp; Trellis. The pictures are from the demo church, with made-up people.</p>';
  }

  function show(m, p) {
    var pg = find(m, p), man = manualOf(m);
    if (!pg) { front(); return; }
    var nx = C.next(index, m, p), nxPg = nx && find(nx.manual, nx.page), idx = man.pages.map(function (x) { return x.id; }).indexOf(p);
    document.title = pg.title + ' – ' + man.title + ' – Church & Trellis manual';
    toc({ manual: m, page: p });
    $('main').innerHTML = '<p class="crumbs"><a href="#/">Manual</a> › ' + C.esc(man.title) + ' · page ' + (idx + 1) + ' of ' + man.pages.length + '</p>' +
      C.render(pg.md, DOCS) +
      '<p class="meta">Checked against version ' + C.esc(pg.info.checked) + ' of Church &amp; Trellis.</p>' +
      (nxPg ? '<a class="nextpage" href="#/' + nxPg.manual + '/' + nxPg.page + '"><small>Next page</small>' + C.esc(nxPg.title) + ' →</a>'
            : '<a class="nextpage" href="#/"><small>You have reached the end of this manual</small>Back to the front page →</a>');
    $('main').focus({ preventScroll: true }); window.scrollTo(0, 0);
  }

  function route() {
    var h = (location.hash || '#/').replace(/^#\/?/, '').split('/'); $('menu').classList.remove('open'); $('menu-btn').setAttribute('aria-expanded', 'false');
    if (h[0] && h[1]) show(h[0], h[1]); else front();
  }

  function searching() {
    var q = $('q').value, box = $('results');
    if (!q.trim()) { box.hidden = true; box.innerHTML = ''; return; }
    var r = C.search(pages.map(function (p) { return { manual: p.manual, page: p.page, title: p.title, text: p.md }; }), q);
    box.hidden = false;
    box.innerHTML = r.length ? r.map(function (x) { return '<a href="#/' + x.manual + '/' + x.page + '"><b>' + C.esc(x.title) + '</b><small>' + C.esc(x.snippet) + '</small></a>'; }).join('')
      : '<p>Nothing found. Try one word, such as <b>sign</b> or <b>roster</b>.</p>';
  }

  document.addEventListener('DOMContentLoaded', function () {
    $('menu-btn').addEventListener('click', function () { var o = $('menu').classList.toggle('open'); $('menu-btn').setAttribute('aria-expanded', o ? 'true' : 'false'); if (o) $('q').focus(); });
    $('theme-btn').addEventListener('click', function () {
      var el = document.documentElement, dark = el.getAttribute('data-theme') ? el.getAttribute('data-theme') === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
      el.setAttribute('data-theme', dark ? 'light' : 'dark');
    });
    $('q').addEventListener('input', searching);
    $('results').addEventListener('click', function () { $('q').value = ''; searching(); });
    window.addEventListener('hashchange', route);
    get(DOCS + 'manual.json', true).then(function (j) {
      var bad = C.problems(j); if (bad.length) throw new Error(bad[0]);
      index = j; var jobs = [];
      j.manuals.forEach(function (m) { m.pages.forEach(function (p) { jobs.push(get(DOCS + m.id + '/' + p.file).then(function (md) { pages.push({ manual: m.id, page: p.id, title: p.title, md: md, info: C.analyse(md) }); })); }); });
      return Promise.all(jobs);
    }).then(route).catch(function (e) {
      $('main').innerHTML = '<h1>The manual could not be opened</h1><p class="oops">Check your internet connection and try again. (' + C.esc(e.message || e) + ')</p>';
    });
  });
}());
