/* Church & Trellis – browser test, part: the design check. Every screen of the demo church, at phone width, measured against the
 * rules of docs/DESIGN-SYSTEM.md ("The nine rules", "The check"), so that the app can't drift away from its own design again.
 * One part of tests/app.test.js: node tests/app.test.js (or PARTS=design).
 *
 * What breaks a rule today stands in tests/fixtures/design-exceptions.json, one line each: "who|language|address|rule". This part
 * fails for a fault that is not on the list, and for a line whose fault is gone, so the list is always exactly today's. The list may
 * only get shorter (tests/design-exceptions.test.js compares it with main's).
 *   DESIGN_WRITE=1 PARTS=design node tests/app.test.js    makes the list from what is found (to take lines off after mending a screen)
 *
 * Steady on purpose: the clock stands still on the day in docs/manual/shots.json, chance is seeded, nothing moves, and the app's own
 * letters (Inter) come from tests/fixtures/font, as a computer without them measures every word differently. A screen is measured
 * once it has stopped changing: nothing on its way (fetch, a language file) and nothing drawn for a few frames. */
'use strict';

/** Pages that only a button reaches, not a link: their addresses, as { who: 'admin', at: 'people/…' } (visited in every language of that person). */
// The kinds of group: chosen in a box on Groups → All groups, not through a link (a page a person may not open leads elsewhere and is not measured)
const EXTRA = [].concat(...['admin', 'pastor', 'coordinator', 'volunteer'].map(who => ['care', 'life', 'staffgroup', 'leaders'].map(at => ({ who, at }))));
/** A rule that can't be measured steadily on a screen: 'who|language|address|rule' (any part may be *), each with the reason beside it. */
const UNSTEADY = [];

const PEOPLE = { admin: { id: 'p01', name: 'Administrator' }, pastor: { id: 'p02', name: 'Pastor' }, coordinator: { id: 'p05', name: 'Roster coordinator' }, volunteer: { id: 'p14', name: 'volunteer' } };
const SWEEPS = [['admin', 'en'], ['pastor', 'en'], ['coordinator', 'en'], ['volunteer', 'en'], ['admin', 'xh'], ['volunteer', 'xh']];
const LANG = { en: 'English', xh: 'isiXhosa' };
/** Every part that is off until a church switches it on: on for this visit. */
const PARTS_ON = ['care', 'life', 'leaders', 'customgroups', 'library', 'archive', 'messages', 'words', 'order', 'reading', 'prayer', 'petty', 'visits'];
const TABS_DEEP = 4, LINKS_DEEP = 2, KINDS = 14;
const LONG = 60, TALL = 220, TOUCH = 36;

/** An address with its record numbers and other long parts taken out: two people's pages are the same kind of page. */
const kindOf = at => at.split('/').map(x => (/\d/.test(x) || x.length > 18 ? '*' : x)).join('/');

/* ---------- in the page ---------- */
/** Before anything of the app runs: the same chance every time, and a count of what is on its way. */
function prepare() {
  let n = 20261220;
  Math.random = () => { n = (n * 1664525 + 1013904223) % 4294967296; return n / 4294967296; };
  const st = window.__design = { waiting: 0, last: performance.now() };
  const real = window.fetch, done = () => { st.waiting--; st.last = performance.now(); };
  window.fetch = function () { st.waiting++; const p = real.apply(this, arguments); p.then(done, done); return p; };
  const add = Node.prototype.appendChild;   // a language file is a script put into the page
  Node.prototype.appendChild = function (el) {
    if (el && el.tagName === 'SCRIPT' && el.src) { st.waiting++; el.addEventListener('load', done); el.addEventListener('error', done); }
    return add.call(this, el);
  };
  new MutationObserver(() => { st.last = performance.now(); }).observe(document, { childList: true, subtree: true, attributes: true, characterData: true });
}
/** Resolves when nothing is on its way and nothing has been drawn for `calm` milliseconds and three frames; false after ten seconds. */
function quiet(calm) {
  const st = window.__design, from = performance.now();
  return new Promise(res => {
    let frames = 0, last = st.last;
    const look = () => {
      if (st.waiting > 0 || st.last !== last) { frames = 0; last = st.last; } else frames++;
      if (frames >= 3 && performance.now() - st.last >= calm) return res(true);
      if (performance.now() - from > 10000) return res(false);
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
}

/** Everything about the screen as it stands. Returns { faults: [{ rule, why }], controls, screens, tabs, links, title }. */
function measure(o) {
  const main = document.querySelector('main'), faults = [], bad = (rule, why) => faults.push({ rule, why });
  const all = (sel, from) => [].slice.call((from || main).querySelectorAll(sel));
  const seen = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && el.checkVisibility({ visibilityProperty: true }); };
  const words = el => (el.innerText || el.textContent || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 40) || el.getAttribute('aria-label') || el.getAttribute('title') || el.className || el.tagName.toLowerCase();
  const q = el => '“' + words(el) + '”';
  const HEAD = '.page-head, .me-who';
  const SOLID = '.btn.main, :is(.page-head, .me-who) .btns > .btn.primary:not(.danger), .page-head > .btn.primary:not(.danger)';   // as css/design.css draws it

  // main: one solid main button
  const solid = all(SOLID).filter(seen);
  if (solid.length > 1) bad('main', solid.length + ' main buttons: ' + solid.map(q).join(', '));

  // head: at most two buttons and a ☰, the main one first and the ☰ last, as the eye reads them
  const heads = all(HEAD).filter(seen);
  heads.forEach(h => {
    const menus = all('details.menu', h).filter(seen), btns = all('button, a.btn', h).filter(b => seen(b) && !b.matches('.lead-i') && !b.closest('details.menu'));
    if (btns.length > 2) bad('head', btns.length + ' buttons besides the menu: ' + btns.map(q).join(', '));
    const row = btns.concat(menus).map(el => ({ el, r: el.getBoundingClientRect() })).sort((a, b) => (a.r.bottom <= b.r.top + 4 ? -1 : b.r.bottom <= a.r.top + 4 ? 1 : a.r.left - b.r.left)).map(x => x.el);
    if (menus.length && row[row.length - 1] !== menus[menus.length - 1]) bad('head', 'the ☰ is not last');
    const m = btns.filter(b => b.matches(SOLID))[0];
    if (m && row[0] !== m) bad('head', 'the main button, ' + q(m) + ', is not first');
  });

  // tabs, rows, slide
  const segs = all('.seg').filter(seen);
  segs.forEach(s => {
    const kids = [].filter.call(s.children, seen), links = kids.filter(k => k.matches('a[href^="#/"]'));
    if (links.length > 4) bad('tabs', links.length + ' tabs: ' + links.map(q).join(', '));
    const rects = kids.map(k => k.getBoundingClientRect());
    if (rects.length && Math.max(...rects.map(r => r.top)) >= Math.min(...rects.map(r => r.bottom))) bad('rows', 'the tabs ' + kids.slice(0, 3).map(q).join(', ') + ' … stand on more than one row');
    if (o.lang === 'en' && s.matches('nav.seg') && s.scrollWidth > s.clientWidth + 1) bad('slide', 'the tabs ' + kids.slice(0, 3).map(q).join(', ') + ' … are ' + (s.scrollWidth - s.clientWidth) + ' px wider than their row');
  });

  // start: where the content begins, under the heading and the tabs that belong to it
  if (heads.length) {
    let end = heads[0].getBoundingClientRect().bottom;
    for (const s of segs.filter(x => x.querySelector('a[href^="#/"]'))) { const r = s.getBoundingClientRect(); if (r.top >= end - 1 && r.top - end <= 40) end = r.bottom; }
    const down = Math.round(end - main.getBoundingClientRect().top);
    if (down > o.TALL) bad('start', 'the content starts ' + down + ' px down');
  }

  // wide: nothing sticks out of the phone
  const de = document.documentElement;
  if (de.scrollWidth > de.clientWidth) {
    const inside = el => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { if (getComputedStyle(p).overflowX !== 'visible') return true; } return false; };
    const out = [].filter.call(document.body.querySelectorAll('*'), el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.right + window.scrollX > de.clientWidth + 0.5 && !inside(el); }).pop();
    bad('wide', (de.scrollWidth - de.clientWidth) + ' px wider than the phone' + (out ? ': ' + out.tagName.toLowerCase() + ' ' + q(out) : ''));
  }

  // over: nothing that floats lies on a button (the bar at the foot, the Undo bar and a short message may)
  const btnsNow = all('button, a.btn, summary').filter(seen);
  for (const b of btnsNow) {
    const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
    let top = document.elementFromPoint(x, y); if (!top || b.contains(top)) continue;
    while (top && top !== document.body && getComputedStyle(top).position !== 'fixed') top = top.parentElement;
    if (!top || top === document.body || top.contains(b) || top.matches('.tabbar, .undo-bar, .v-undo, .toast, #autosaved')) continue;
    bad('over', q(b) + ' lies under ' + (top.id ? '#' + top.id : '.' + top.className)); break;
  }

  // long, empty
  all('.list').filter(seen).forEach(l => { const n = [].filter.call(l.children, seen).length; if (n > o.LONG) bad('long', n + ' rows in one list'); });
  const none = all('.empty').filter(seen);
  if (none.length > 1) bad('empty', none.length + ' “nothing here” blocks: ' + none.map(q).join(', '));

  // touch: not a menu's list, nor a link inside a sentence
  const inSentence = b => b.matches('.link, a') && !b.matches('.btn') && getComputedStyle(b).display.startsWith('inline') && [].some.call(b.parentNode.childNodes, n => n.nodeType === 3 && /\p{L}{2}/u.test(n.textContent));
  const low = btnsNow.filter(b => b.getBoundingClientRect().height < o.TOUCH - 0.5 && !b.closest('.menu-list') && !inSentence(b));
  if (low.length) bad('touch', low.length + ' under ' + o.TOUCH + ' px high, such as ' + q(low[0]) + ' (' + Math.round(low[0].getBoundingClientRect().height) + ' px)');

  // contrast: the main button's writing against its fill
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const lum = col => { c.clearRect(0, 0, 1, 1); c.fillStyle = col; c.fillRect(0, 0, 1, 1); const d = [].slice.call(c.getImageData(0, 0, 1, 1).data, 0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * d[0] + 0.7152 * d[1] + 0.0722 * d[2]; };
  solid.filter(b => !b.disabled).forEach(b => {
    const s = getComputedStyle(b), a = lum(s.color), f = lum(s.backgroundColor), ratio = (Math.max(a, f) + 0.05) / (Math.min(a, f) + 0.05);
    if (ratio < 4.5) bad('contrast', q(b) + ' is ' + ratio.toFixed(1) + ' to 1');
  });

  const to = a => decodeURI(a.getAttribute('href').replace(/^#\//, '').split('?')[0]);
  return {
    faults, title: ((main.querySelector('h1') || {}).textContent || '').replace(/\s+/g, ' ').trim(),
    controls: all('button, a.btn, summary, select, textarea, input:not([type=hidden])').filter(seen).length,
    screens: Math.round(de.scrollHeight / innerHeight * 10) / 10,
    tabs: all('.seg a[href^="#/"]').map(to), links: all('a[href^="#/"]').filter(a => !a.closest('.seg')).map(to),
    menu: [].map.call(document.querySelectorAll('.side nav a[href^="#/"]'), to)
  };
}

/** A screen that breaks every rule, put in place of the page: what the check must be able to see (so that a rule which finds nothing is known to look). */
const WORST = `<div class="page-head" style="padding-bottom:230px"><h1>Worst</h1><div class="btns"><details class="menu"><summary class="btn">☰</summary></details><button class="btn">One</button><button class="btn">Two</button><button class="btn primary">Three</button></div></div>
  <nav class="seg" style="display:flex;flex-wrap:wrap">${'<a href="#/worst" style="flex:none;width:120px">A tab</a>'.repeat(5)}</nav>
  <nav class="seg" style="display:flex;flex-wrap:nowrap;overflow:auto;max-width:300px">${'<a href="#/worst" style="flex:none;width:200px">A tab</a>'.repeat(3)}</nav>
  <button class="btn main" style="background:#888;color:#999;position:absolute;top:20px;left:20px">Under</button><div id="lid" style="position:fixed;top:0;left:0;width:200px;height:200px;z-index:99"></div>
  <button class="btn" style="min-height:0;height:20px;width:500px">Low and wide</button>
  <div class="list">${'<div class="item">Row</div>'.repeat(61)}</div><div class="empty">Nothing</div><div class="empty">Nothing</div>`;
const RULES = ['main', 'head', 'tabs', 'rows', 'slide', 'start', 'wide', 'over', 'long', 'empty', 'touch', 'contrast'];

module.exports = async function (ctx) {
  const { check, fs, path, ROOT, BASE, browser } = ctx, P = require('../../tools/publish-site.js');
  console.log('The design check:');
  const FILE = path.join(ROOT, 'tests', 'fixtures', 'design-exceptions.json'), WRITE = !!process.env.DESIGN_WRITE;
  const listed = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : [], onList = new Set(listed);
  const day = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs', 'manual', 'shots.json'), 'utf8')).today;
  // (Georgia, used for a few headings and the "i", is drawn with them too: few computers here have it, and each puts another in its place)
  const letters = ['Inter', 'Georgia'].map(name => "@font-face { font-family: '" + name + "'; font-style: normal; font-weight: 100 900; font-display: block; src: url(data:font/woff2;base64," + fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'font', 'inter-latin.woff2')).toString('base64') + ") format('woff2'); }").join('\n');
  const DEMO = BASE + '?demo', found = new Map(), visited = new Set(), told = [];
  const unsteady = key => UNSTEADY.some(u => { const a = u.split('|'), b = key.split('|'); return a.every((x, i) => x === '*' || x === b[i]); });
  const note = (who, lang, at, title, faults) => {
    visited.add([who, lang, at].join('|'));
    faults.forEach(f => { const key = [who, lang, at, f.rule].join('|'); if (!unsteady(key) && !found.has(key)) found.set(key, { title, why: f.why }); });
  };

  for (const [who, lang] of SWEEPS) {
    const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, colorScheme: 'light', reducedMotion: 'reduce', locale: 'en-ZA', timezoneId: 'Africa/Johannesburg' });
    const page = await context.newPage(), errs = [], restless = [], moved = [];
    await page.clock.setFixedTime(new Date(day));
    page.on('pageerror', e => errs.push(e.message));
    await page.addInitScript(prepare);
    await page.route(u => !u.href.startsWith('http://127.0.0.1'), r => (r.request().url().startsWith('https://fonts.googleapis.com/') ? r.fulfill({ contentType: 'text/css', body: letters }) : r.abort()));
    // What's new on Home: always the same made-up line, as the real ones come and go with the days
    await page.route(/\/js\/news\.js/, r => r.fulfill({ contentType: 'text/javascript', body: P.newsJs([{ date: day.slice(0, 10), btn: ['Me'], text: { en: 'A line about something new, for the design check. See Me.', af: 'n', zu: 'n', xh: 'Umgca malunga nento entsha, wokuhlola uyilo. Bona iMna.', st: 'n' } }]) }));
    // Every part switched on as the sample data is made (the file is changed on its way to the page, as tools/manual-shots.js does; nothing on disk changes)
    await page.route(/\/js\/sample\.js/, async route => {
      const r = await route.fetch(), body = await r.text();
      await route.fulfill({ response: r, body: body + '\n;(function (make) { makeSampleData = function () { var d = make(); ' + JSON.stringify(PARTS_ON) + '.forEach(function (k) { d.settings.modules[k] = true; }); return d; }; })(makeSampleData);\n' });
    });
    await page.goto(DEMO);
    // Nothing moves, and letters keep their true width (geometricPrecision): without it a computer may round each letter to whole dots of its screen
    await page.addStyleTag({ content: '*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; text-rendering: geometricPrecision !important; }' });
    await page.selectOption('#si-any', PEOPLE[who].id); await page.click('[data-act="hub:signinany"]'); await page.waitForSelector('.app');
    if (lang !== 'en') { await page.evaluate(l => { I18n.set(l); Store.pref('lang', l); Hub.render(); }, lang); await page.waitForFunction(l => document.documentElement.lang === l || I18n.get() === l, lang); await page.evaluate(quiet, 100); await page.evaluate(() => Hub.render()); }
    await page.evaluate(() => document.fonts.ready);

    /** Opens an address, lets it come to rest and measures it. Returns null when it leads somewhere else (then that page is on the list by its own address). */
    const open = async (at, settle) => {
      await page.evaluate(a => { const h = '#/' + a; if (location.hash !== h) location.hash = h; else Hub.render(); }, at);
      if (settle) await page.waitForTimeout(settle);
      if (!(await page.evaluate(quiet, 60))) restless.push(at);
      await page.evaluate(() => { if (document.querySelector('#modal .overlay')) Hub.closeModal(); window.scrollTo(0, 0); });
      await page.evaluate(quiet, 0);
      const now = await page.evaluate(() => decodeURI(location.hash.replace(/^#\//, '').split('?')[0]) || 'home');
      if (now !== at) return null;
      const m = await page.evaluate(measure, { lang, TALL, LONG, TOUCH });
      note(who, lang, at, m.title, m.faults);
      told.push({ at: PEOPLE[who].name + ', ' + LANG[lang] + ': ' + at, controls: m.controls, screens: m.screens });
      return m;
    };

    // Every address in the menu; from each page every tab, and the first link of each kind inside the same part
    const known = new Set(), kinds = {}, line = [];
    const add = (at, tabs, links) => { if (!known.has(at)) { known.add(at); line.push({ at, tabs, links }); } };
    await page.evaluate(quiet, 60);
    (await page.evaluate(measure, { lang, TALL, LONG, TOUCH })).menu.forEach(at => add(at, 0, 0));
    EXTRA.filter(x => x.who === who).forEach(x => add(x.at, 0, 0));
    let count = 0;
    while (line.length) {
      const { at, tabs, links } = line.shift(), part = at.split('/')[0];
      const m = await open(at, at === 'home' || at === 'me' ? 2500 : 0);
      if (!m) { moved.push(at); continue; }
      count++;
      if (tabs < TABS_DEEP) m.tabs.forEach(t => add(t, tabs + 1, links));
      if (links < LINKS_DEEP) {
        const seen = kinds[part] = kinds[part] || new Set(), here = {};
        m.links.filter(l => l.split('/')[0] === part).forEach(l => { (here[kindOf(l)] = here[kindOf(l)] || []).push(l); });
        Object.keys(here).forEach(k => {
          if (seen.has(k) || seen.size >= KINDS || known.has(here[k][0])) return;
          seen.add(k);
          // one that is on the list of exceptions already, if it is here, else the first: so a new person or book in the demo church doesn't change which page is measured
          add(here[k].filter(l => listed.some(x => x.startsWith([who, lang, l, ''].join('|'))))[0] || here[k][0], tabs, links + 1);
        });
      }
    }

    // One window: People → Add person. Its foot has exactly one main button
    if (lang === 'en') {
      await page.evaluate(() => { location.hash = '#/people'; }); await page.evaluate(quiet, 60);
      const btn = page.locator('main [data-act="people:add"]').first();
      if (await btn.count() && await btn.isVisible()) {
        await btn.click(); await page.waitForSelector('#modal .dlg-foot'); await page.evaluate(quiet, 60);
        const n = await page.$$eval('#modal .dlg-foot > :is(.btn.main, .btn.primary, .btn.save):not(.danger), #modal .btn.main', e => new Set(e.filter(x => x.checkVisibility())).size);
        note(who, lang, 'people (Add person)', 'Add person', n === 1 ? [] : [{ rule: 'main', why: n + ' main buttons at the foot of the window' }]);
        await page.evaluate(() => Hub.closeModal());
      }
    }
    if (who === 'volunteer' && lang === 'en') {
      await page.evaluate(html => { document.querySelector('main').innerHTML = html; window.scrollTo(0, 0); }, WORST);
      const seen = new Set((await page.evaluate(measure, { lang, TALL, LONG, TOUCH })).faults.map(f => f.rule)), blind = RULES.filter(r => !seen.has(r));
      check(!blind.length, 'a made-up screen that breaks every rule is caught on each of the ' + RULES.length + (blind.length ? '; not on: ' + blind.join(', ') : ''));
    }
    check(count >= 20 && !errs.length && !restless.length, PEOPLE[who].name + ', ' + LANG[lang] + ': ' + count + ' screens opened and measured' + (moved.length ? ' (' + moved.length + ' addresses lead to another page: ' + moved.join(', ') + ')' : '') + (errs.length ? '; errors: ' + errs.slice(0, 2).join(' | ') : '') + (restless.length ? '; never came to rest: ' + restless.join(', ') : ''));
    await context.close();
  }

  const lines = Array.from(found.keys()).sort(), by = {};
  lines.forEach(l => { const r = l.split('|')[3]; by[r] = (by[r] || 0) + 1; });
  const say = l => { const [who, lang, at, rule] = l.split('|'), f = found.get(l); return { who: PEOPLE[who] ? PEOPLE[who].name : who, lang: LANG[lang] || lang, at, rule, f }; };
  if (WRITE) {
    fs.writeFileSync(FILE, JSON.stringify(lines, null, 1) + '\n');
    console.log('  ✎ tests/fixtures/design-exceptions.json written: ' + lines.length + ' lines (it had ' + listed.length + ')');
  } else {
    const fresh = lines.filter(l => !onList.has(l)), gone = listed.filter(l => !found.has(l));
    fresh.forEach(l => { const s = say(l); check(false, (s.f.title || s.at) + ' (' + s.at + ', ' + s.who + ', ' + s.lang + ') breaks \'' + s.rule + '\': ' + s.f.why + '. Mend it; the list of exceptions may not grow (docs/DESIGN-SYSTEM.md, "The check").'); });
    gone.forEach(l => { const at = l.split('|').slice(0, 3).join('|'); check(false, 'Take this line off tests/fixtures/design-exceptions.json: "' + l + '": ' + (visited.has(at) ? 'the screen now keeps the rule.' : 'no such screen is found any more.') + ' (DESIGN_WRITE=1 PARTS=design node tests/app.test.js does it.)'); });
    check(!fresh.length && !gone.length, 'every screen keeps the design’s rules, but for the ' + listed.length + ' lines on the list of exceptions');
  }
  if (process.env.DESIGN_WHY) lines.forEach(l => console.log('    ' + l + '  –  ' + found.get(l).why));
  console.log('  Exceptions by rule: ' + (Object.keys(by).sort((a, b) => by[b] - by[a]).map(r => r + ' ' + by[r]).join(', ') || 'none'));
  // Told, not failed: for the owner's eye
  const pad = (s, n) => String(s).padEnd(n), row = t => '  ' + pad(t.controls, 10) + pad(t.screens, 10) + t.at;
  console.log('  The twenty busiest screens (told, not failed):\n  controls  screens   where\n' + told.sort((a, b) => b.controls - a.controls || b.screens - a.screens || (a.at < b.at ? -1 : 1)).slice(0, 20).map(row).join('\n'));
  console.log('  ' + told.length + ' screens measured in all');
};
