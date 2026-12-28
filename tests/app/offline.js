/* Church & Trellis – browser test, part: without the internet. Live mode keeps a copy on the device, is view-only offline and
 * wipes the copy at sign-out; changes that may wait are kept and sent when back online (docs/OFFLINE-SAVING-PLAN.md); sw.js keeps Church & Trellis's files so it opens offline.
 * One part of tests/app.test.js, which starts the browser and runs every part in turn: node tests/app.test.js */
'use strict';
const fs = require('fs'), path = require('path');

/** A tab left open looks for a new version when someone comes back to it (js/app.js watchReturn). The test sets the time and says when
 *  the tab is hidden and shown. Every question to the website is caught in the page, so "it didn't ask" is known at once, without a pause. */
async function returns(ctx) {
  const { check, seedDocs, session, finish } = ctx;
  let at = new Date(); at.setHours(8, 0, 0, 0); at = at.getTime();
  const s = await session('tim.jacobs@example.com', seedDocs(), { date: at }), p = s.page;
  await p.route('**/js/version.js?t=*', r => web === 'fail' ? r.abort() : r.fulfill({ contentType: 'text/javascript', body: "var ChurchHubVersion = { version: '" + web + "' };" }));
  let web = '99.0.0';
  await s.go('help'); await p.waitForSelector('main textarea, main input');
  await p.evaluate(() => {
    window.__sameTab = true; window.__looks = []; const real = window.fetch;
    window.fetch = function (u) {
      const f = real.apply(this, arguments); if (!/js\/version\.js\?t=/.test(String(u))) return f;
      let done; window.__looks.push(new Promise(r => { done = r; }));   // kept once the app itself has read the answer, or it failed
      return f.then(r => { const text = r.text.bind(r); r.text = () => { const t = text(); t.then(done, done); return t; }; return r; }, e => { done(); throw e; });
    };
    window.__hide = on => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => on }); document.dispatchEvent(new Event('visibilitychange')); };
  });
  const typed = p.locator('main textarea, main input').first(); await typed.fill('half a question');
  // Leaves, comes back after so many minutes, and waits for any answer; says how many times the website was asked
  const away = async (minutes, how) => {
    await p.evaluate(h => h === 'focus' ? window.dispatchEvent(new Event('blur')) : window.__hide(true), how);
    at += minutes * 60000; await p.clock.setFixedTime(at);
    return p.evaluate(async h => {
      const was = window.__looks.length;
      if (h === 'focus') window.dispatchEvent(new Event('focus')); else { window.__hide(false); window.dispatchEvent(new Event('focus')); }
      const asked = window.__looks.slice(was);
      await Promise.all(asked); await new Promise(r => setTimeout(r, 0));
      return asked.length;
    }, how);
  };
  const bar = async () => (await p.$('.update-bar')) ? p.textContent('.update-bar') : '';
  const shows = v => p.waitForFunction(x => (((document.querySelector('.update-bar') || {}).textContent) || '').includes(x), v, { timeout: 8000 }).then(() => true, () => false);
  const mine = await p.evaluate(() => ChurchHubVersion.version), KEY = 'church_hub_pref_updateCheck';
  const mark = await p.evaluate(k => localStorage.getItem(k), KEY);
  check(!!mark && !(await bar()), 'a tab left open: this device has looked today already, and nothing was newer');
  at += 2 * 3600000; await p.clock.setFixedTime(at);
  check(await away(29) === 0 && !(await bar()), 'back after 29 minutes: it doesn’t look');
  web = 'fail';
  check(await away(30) === 1 && !(await bar()) && !(await p.evaluate(() => { const t = document.querySelector('#toast'); return !!t && t.classList.contains('show'); })), 'back after 30 minutes with no signal: it looks, and says nothing');
  web = mine;
  check(await away(30) === 1 && !(await bar()), 'the next return tries again; the same version shows nothing');
  web = '99.0.0';
  check(await away(31) === 0 && !(await bar()), 'at most one look an hour');
  check(await away(31) === 1 && await shows('99.0.0'), 'back after more than an hour: a newer version shows Update now, though this device had looked today');
  check(await typed.inputValue() === 'half a question' && await p.evaluate(() => window.__sameTab === true), 'the page is not loaded again and what was typed is still there');
  await p.click('[data-act="hub:updatelater"]'); check(!(await bar()), '× closes it');
  check(await away(90) === 1 && !(await bar()), 'closed stays closed for that version');
  web = '99.0.1';
  check(await away(90, 'focus') === 1 && await shows('99.0.1'), 'a still newer version shows again (also when only the window was left, as when a computer sleeps with the tab on screen)');
  check(await p.evaluate(k => localStorage.getItem(k), KEY) === mark, 'the once-a-day mark is left as it was');
  await finish(s);
}

/** Update now in a tab left open, with sw.js in charge and a second tab open: it asks before typing is lost, then really opens the new version. */
async function updates(ctx) {
  const { check, browser } = ctx, http = require('http');
  const files = await ctx.serve(), answer = files.listeners('request')[0]; let web = '';
  const site = http.createServer((q, a) => {   // the website, on which a new version is published while the tabs are open
    if (!web || q.url.split('?')[0] !== '/js/version.js') return answer(q, a);
    a.writeHead(200, { 'Content-Type': 'text/javascript' });
    a.end(fs.readFileSync(path.join(ctx.ROOT, 'js/version.js'), 'utf8').replace(/version: '[\d.]+'/, "version: '" + web + "'"));
  });
  await new Promise(r => site.listen(0, '127.0.0.1', r));
  const context = await browser.newContext(); await context.route(u => !u.href.startsWith('http://127.0.0.1'), r => r.abort());
  const open = async () => {
    const p = await context.newPage(); await p.goto('http://127.0.0.1:' + site.address().port + '/index.html?demo');
    await p.selectOption('#si-any', 'p14'); await p.click('[data-act="hub:signinany"]'); await p.waitForSelector('.app');
    await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForFunction(() => !!navigator.serviceWorker.controller);
    await p.evaluate(() => { location.hash = '#/help'; }); await p.waitForSelector('main textarea, main input'); return p;
  };
  const one = await open(), two = await open(), version = p => p.evaluate(() => ChurchHubVersion.version), was = await version(one);
  web = '99.0.0';
  let at = Date.now();   // the tabs share one test clock
  const back = async p => {   // two hours away: hidden, then on screen again
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    at += 2 * 3600000; await p.clock.setFixedTime(at);
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
    return p.waitForSelector('.update-bar', { timeout: 8000 }).then(() => true, () => false);
  };
  check(await back(one) && await back(two), 'two tabs left open: each offers the new version');
  const box = one.locator('main textarea, main input').first(); await box.fill('half a question');
  let asked = 0; one.once('dialog', d => { asked += d.type() === 'beforeunload' ? 1 : 0; return d.dismiss(); });
  await one.click('[data-act="hub:update"]');
  for (const end = Date.now() + 8000; !asked && Date.now() < end;) await one.waitForTimeout(50);
  check(asked === 1 && await box.inputValue() === 'half a question' && await version(one) === was, 'Update now: the browser asks first; staying keeps what was typed');
  one.once('dialog', d => d.accept());
  await one.click('[data-act="hub:update"]');
  const now = await one.waitForFunction(() => window.ChurchHubVersion && ChurchHubVersion.version === '99.0.0', null, { timeout: 15000 }).then(() => true, () => false);
  await one.waitForSelector('.app');
  check(now && await one.evaluate(() => location.hash === '#/help' && /[?&]demo/.test(location.search)) && !(await one.$('.update-bar')), '…and leaving opens the new version on the same page');
  check(await version(two) === was && !!(await two.$('.update-bar')), 'the other tab is left alone, still offering it');
  await context.close(); site.close(); site.closeAllConnections(); files.close(); files.closeAllConnections();
}

module.exports = async function (ctx) {
  const { BASE, check, finish, seedDocs, session } = ctx;
  let s, docs, t;

  console.log('Offline (live mode, Tim – member):');
  s = await session('tim.jacobs@example.com', seedDocs());
  check(await s.page.evaluate(() => window.__fake.kept === 1), 'keeps a copy on this device for offline use');
  check(!(await s.page.$('.offline-bar')), 'online: no offline notice');
  // A new version is ready: checked once a day, when the app opens (js/app.js checkUpdate, updateBar; a tab left open: returns, above)
  {
    const KEY = 'church_hub_pref_updateCheck', bar = () => s.page.waitForSelector('.update-bar', { timeout: 8000 }).then(() => true, () => false);
    let hits = 0, mode = 'newer';
    await s.page.route('**/js/version.js?t=*', r => { hits++; mode === 'fail' ? r.abort() : r.fulfill({ contentType: 'text/javascript', body: "var ChurchHubVersion = { version: '" + (mode === 'newer' ? '99.0.0' : '0.0.1') + "' };" }); });
    check(!(await s.page.$('.update-bar')), 'no update notice when this is the newest version');
    mode = 'fail'; await s.page.evaluate(k => localStorage.removeItem(k), KEY); await s.page.reload(); await s.settle();
    check(!(await s.page.$('.update-bar')) && await s.page.evaluate(k => !localStorage.getItem(k), KEY), 'a check that could not reach the website is tried again next time');
    mode = 'newer'; hits = 0; await s.page.reload();
    check(await bar(), 'a newer version shows the notice at the top of the page');
    check((await s.page.textContent('.update-bar')).includes('99.0.0'), 'the notice names the new version');
    await s.go('me'); check(!!(await s.page.$('.update-bar')), 'the notice is on other pages too');
    await s.page.click('[data-act="hub:updatelater"]'); check(!(await s.page.$('.update-bar')), 'close hides the notice');
    hits = 0; await s.page.reload(); await s.settle();
    check(hits === 0 && !(await s.page.$('.update-bar')), 'checked once a day: opening again the same day does not ask the website');
    await s.page.unroute('**/js/version.js?t=*');
  }
  await returns(ctx); await updates(ctx);
  await s.go('me');
  // Wait for what the person would see, never a fixed pause: a busy test computer can take longer than any guess
  const shows = (fn, arg) => s.page.waitForFunction(fn, arg, { timeout: 8000, polling: 50 }).then(() => true, () => false);
  await s.page.context().setOffline(true);
  await shows(() => !!document.querySelector('.offline-bar'));
  t = await s.page.textContent('.offline-bar').catch(() => '');
    check((await s.text()).length > 50, 'offline: their page is still shown');
  check(t.includes('kept on this device'), 'offline: says changes are kept and sent later');
  check((await s.text()).length > 50, 'offline: their page is still shown');
  const before = Object.keys(await s.docsNow()).length;
  // Stage 1 (docs/OFFLINE-SAVING-PLAN.md): an away date may wait on the device
  await s.page.evaluate(() => Store.put('blockouts', { personId: 'p14', from: '2030-01-01', to: '2030-01-02', note: 'offline' }));
  check(await shows(() => Store.list('blockouts').some(b => b.note === 'offline')), 'offline: an away date shows at once');
  docs = await s.docsNow();
  check(Object.keys(docs).length === before, 'offline: nothing reaches the database yet');
  check(await shows(() => /1 change waiting to send/.test((document.querySelector('.offline-bar') || {}).textContent || '')), 'offline: the bar says 1 change is waiting to send');
  check(await s.page.evaluate(() => (JSON.parse(localStorage.getItem('church_hub_waiting:demo-church-hub:tim.jacobs@example.com') || '[]')).length === 1), 'offline: kept on the device (it survives closing the app)');
  // Something that can't wait yet: refused, and says why
  await s.page.evaluate(() => Store.put('families', { name: 'Offline household' }));
  check(await shows(() => ((document.querySelector('#toast') || {}).textContent || '').includes('only be changed once you’re back online')), 'offline: something that can’t wait says so');
  check(!(await s.page.evaluate(() => Store.list('families').some(f => f.name === 'Offline household'))), 'offline: and isn’t changed');
  // Tim changes his own details offline; meanwhile someone else changes his mobile and his last name
  await s.page.evaluate(() => Store.put('people', Object.assign({}, Store.get('people', 'p14'), { mobile: '083 000 0001', preferredName: 'Timmy' })));
  await s.page.evaluate(() => { const d = window.__fake.docs['people/p14']; d.mobile = '084 000 0002'; d.lastName = 'Jacobs-Smith'; });
  // Signing out now would lose them: the warning says so
  await s.page.click('.side [data-act="hub:signout"]');
  check(await shows(() => /\d of your changes haven’t been sent yet/.test((document.querySelector('#modal') || {}).textContent || '')), 'signing out with changes waiting: a warning first');
  await s.page.click('#modal [data-act="hub:close"]');
  await s.page.context().setOffline(false);
  check(await shows(() => ((document.querySelector('#toast') || {}).textContent || '').includes('sending your changes')), 'back online: says it is sending the changes');
  check(await shows(() => /Someone else changed this too/.test((document.querySelector('#modal') || {}).textContent || '')), 'the same box changed by both: the person is asked');
  t = await s.page.textContent('#modal');
  check(t.includes('083 000 0001') && t.includes('084 000 0002') && !t.includes('Jacobs-Smith'), 'shows both versions of only the clashing box');
  await s.page.click('#modal [data-act="hub:clashdone"]');   // "Yours" is chosen by default
  check(await shows(() => !document.querySelector('.offline-bar')), 'all sent: the bar goes');
  docs = await s.docsNow();
  check(Object.values(docs).some(d => d && d.note === 'offline'), 'back online: the away date reached the database');
  const p14 = docs['people/p14'] || {};
  check(p14.mobile === '083 000 0001' && p14.preferredName === 'Timmy' && p14.lastName === 'Jacobs-Smith', 'box by box: his choice, his other change and the other person’s change all kept');
  check(await s.page.evaluate(() => !localStorage.getItem('church_hub_waiting:demo-church-hub:tim.jacobs@example.com')), 'nothing left waiting on the device');
  await s.page.evaluate(() => Store.put('blockouts', { personId: 'p14', from: '2030-01-01', to: '2030-01-02', note: 'online' })); await s.settle();
  docs = await s.docsNow(); check(Object.values(docs).some(d => d && d.note === 'online'), 'back online: changes are saved straight away again');
  // A shared or public computer: no copy kept, so it stays view-only offline
  await s.page.evaluate(() => Store.setSharedComputer(true)); await s.settle();
  check(await s.page.evaluate(() => Store.sharedComputer()), 'a shared or public computer: chosen');
  await s.page.context().setOffline(true);
  await shows(() => !!document.querySelector('.offline-bar'));
  check((await s.page.textContent('.offline-bar')).includes('view-only'), 'a shared computer offline: view-only, as before');
  await s.page.evaluate(() => Store.put('blockouts', { personId: 'p14', from: '2031-01-01', to: '2031-01-02', note: 'shared' }));
  check(!(await s.page.evaluate(() => Store.list('blockouts').some(b => b.note === 'shared'))), 'a shared computer offline: nothing is kept to send later');
  await s.page.context().setOffline(false);
  await shows(() => !document.querySelector('.offline-bar'));
  await s.page.click('.side [data-act="hub:signout"]'); await s.page.click('[data-act="hub:signoutyes"]'); await s.settle();
  check(await s.page.evaluate(() => window.__fake.wiped >= 1 && !localStorage.getItem('church_hub_offline_owner:demo-church-hub')), 'signing out wipes the copy on this device');
  check(await s.page.evaluate(() => { const b = document.getElementById('si-shared'); return !!b && b.checked; }), 'the sign-in screen remembers "shared or public computer" on this device');
  await s.page.evaluate(() => { const b = document.getElementById('si-shared'); b.checked = false; b.dispatchEvent(new Event('change')); });
  check(await s.page.evaluate(() => !Store.sharedComputer()), 'and it can be unticked');
  await finish(s);

  console.log('Offline: the parts that need the internet step aside (Linda – administrator):');
  s = await session('linda.pillay@example.com', seedDocs());
  const nav = id => s.page.evaluate(i => !!document.querySelector('.side a.nav[href="#/' + i + '"]'), id);
  check((await nav('usage')) && (await nav('import')) && (await nav('support')), 'online: Usage, Import and Subscription are in the menu');
  await s.page.context().setOffline(true);
  await shows(() => !!document.querySelector('.offline-bar'));
  check(!(await nav('usage')) && !(await nav('import')) && !(await nav('support')) && (await nav('people')), 'offline: they are gone from the menu, the rest stays');
  check(await s.page.evaluate(() => !document.querySelector('[data-act="hub:viewaspick"]')), 'offline: "View as" is not offered');
  await s.page.evaluate(() => { location.hash = '#/usage'; });
  check(await shows(() => /^#\/home/.test(location.hash)), 'offline: a typed Usage address goes Home');
  await s.page.context().setOffline(false);
  await shows(() => !document.querySelector('.offline-bar'));
  check((await nav('usage')) && (await nav('import')), 'back online: they return');
  await finish(s);

  console.log('Offline: a brochure that can’t be reached shows a kind message, not the phone’s error (Linda – administrator):');
  s = await session('linda.pillay@example.com', seedDocs());
  await s.page.route('**/brochure.html*', route => route.abort());
  await s.go('about/brochure/tech');
  check(await shows(() => !!document.querySelector('.bro-wrap .no-connection')), 'brochure unreachable: a kind message takes the frame’s place');
  t = await s.page.textContent('.bro-wrap').catch(() => '');
  check(t.includes('We can’t reach the internet just now') && t.includes('No worries') && !/ERR_|not available/i.test(t), 'brochure unreachable: warm words, no error code');
  check(!(await s.page.$('#bro-frame')), 'brochure unreachable: no broken frame is left on the page');
  await s.page.unroute('**/brochure.html*');
  await s.page.click('.bro-wrap [data-act="about:broretry"]');
  check(await shows(() => !!document.querySelector('#bro-frame') && !document.querySelector('.bro-wrap .no-connection')), 'Try again: the brochure comes back once it can be reached');
  await finish(s);

  console.log('Someone else signs in on the same device:');
  s = await session('tim.jacobs@example.com', seedDocs());
  check(await s.page.evaluate(() => localStorage.getItem('church_hub_offline_owner:demo-church-hub') === 'tim.jacobs@example.com' && window.__fake.wiped === 0), 'the copy belongs to the person signed in');
  await s.page.evaluate(() => localStorage.setItem('church_hub_offline_owner:demo-church-hub', 'someone.else@example.com'));
  await s.page.reload(); await s.page.waitForSelector('.app', { timeout: 8000 });
  check(await s.page.evaluate(() => window.__fake.wiped === 1 && localStorage.getItem('church_hub_offline_owner:demo-church-hub') === 'tim.jacobs@example.com'), 'a copy left by someone else is wiped first');
  await finish(s);

  // Gemini review 2026-12-19, item 1: what a device keeps carries the church's project id. A change left waiting by an older
  // version (under the name with no church in it) is moved to this church's name when the app opens, and still sent.
  console.log('A change left waiting by an older version (names without the church):');
  s = await session('tim.jacobs@example.com', seedDocs());
  await s.page.evaluate(() => {
    localStorage.setItem('church_hub_waiting:tim.jacobs@example.com', JSON.stringify([{ path: 'blockouts/bOld1', before: null,
      mine: { id: 'bOld1', personId: 'p14', from: '2032-01-01', to: '2032-01-02', note: 'waited from before' }, at: '2026-12-18 09:00', tries: 0 }]));
  });
  await s.page.reload(); await s.page.waitForSelector('.app', { timeout: 8000 });
  check(await s.page.evaluate(() => !localStorage.getItem('church_hub_waiting:tim.jacobs@example.com')), 'opened: the old name is gone');
  check(await shows(() => Object.values(window.__fake.docs).some(d => d && d.note === 'waited from before')), 'the change that waited was sent (moved to this church’s name, then sent as usual)');
  docs = await s.docsNow();
  check(Object.values(docs).filter(d => d && d.note === 'waited from before').length === 1, 'it reached the database once');
  check(await s.page.evaluate(() => !Object.keys(localStorage).some(k => k.indexOf('church_hub_waiting:') === 0)), 'nothing left waiting on the device');
  await finish(s);

  console.log('Opening Church & Trellis with no internet (sw.js, demo):');
  // Real "no internet": Church & Trellis comes from a web server of its own, which is switched off once the files are kept.
  // (The browser's pretend-offline switch doesn't reliably reach sw.js on a busy test computer, which made this flaky.)
  const own = await ctx.serve(), DEMO = 'http://127.0.0.1:' + own.address().port + '/index.html?demo';
  const context = await ctx.browser.newContext(), page = await context.newPage(), errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await context.route(u => !u.href.startsWith('http://127.0.0.1'), r => r.abort());
  await page.goto(DEMO); await page.waitForSelector('#si-any', { timeout: 15000 });
  await page.evaluate(() => navigator.serviceWorker.ready);
  // Wait until sw.js has kept every file this page loaded (each is only put in the copy once fully downloaded).
  // Asked again and again from here: waitForFunction doesn't wait for an async check (a promise counts as "done").
  const allKept = () => page.evaluate(async () => {
    const c = await caches.open('church-hub-files'), have = (await c.keys()).map(r => r.url);
    const want = performance.getEntriesByType('resource').filter(r => r.name.startsWith(location.origin) && /^(script|link|css|img)$/.test(r.initiatorType)).map(r => r.name.split('?')[0]);
    return want.length > 40 && want.every(u => have.includes(u)) && have.some(u => /\/index\.html$/.test(u));
  });
  let kept = false;
  for (const end = Date.now() + 30000; !kept && Date.now() < end;) { kept = await allKept(); if (!kept) await page.waitForTimeout(200); }
  check(kept, 'keeps Church & Trellis’s files from the first visit');
  let helpKept = false;
  for (const end = Date.now() + 15000; !helpKept && Date.now() < end;) { helpKept = await page.evaluate(async () => (await (await caches.open('church-hub-files')).keys()).some(r => /\/docs\/help\/getting-started\.md$/.test(r.url))); if (!helpKept) await page.waitForTimeout(200); }
  check(helpKept, 'keeps the help pages from the first visit, so Help answers offline');
  // A script or style without a fingerprint is asked of the server each time; one with ?v= comes from the browser's own copy.
  // This little server says "keep for 10 minutes", as GitHub Pages does, and counts what reaches it.
  {
    const asked = {}, pages = require('http').createServer((q, a) => {
      const f = q.url.split('?')[0].slice(1) || 'index.html', at = path.join(__dirname, '../..', f); asked[q.url] = (asked[q.url] || 0) + 1;
      if (!['index.html', 'sw.js', 'manifest.webmanifest', 'js/qr.js', 'css/help.css', 'js/version.js'].includes(f) || !fs.existsSync(at)) { a.writeHead(404); return a.end(); }
      const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(f)] || 'text/plain';
      a.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'max-age=600' }); a.end(f === 'index.html' ? '<!doctype html><title>x</title>' : fs.readFileSync(at));
    });
    await new Promise(r => pages.listen(0, '127.0.0.1', r));
    const plain = await ctx.browser.newContext(), p2 = await plain.newPage();   // a context of its own: page.route switches the browser's own copies off
    await p2.goto('http://127.0.0.1:' + pages.address().port + '/');
    const twice = await p2.evaluate(async () => {
      await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready;
      while (!navigator.serviceWorker.controller) await new Promise(r => setTimeout(r, 50));
      let ok = true;
      for (const u of ['js/qr.js', 'css/help.css', 'js/qr.js?v=abc', 'css/help.css?v=abc']) for (let n = 0; n < 2; n++) { const r = await fetch(u); await r.text(); ok = ok && r.ok; }
      return ok;
    });
    check(twice && asked['/js/qr.js'] === 2 && asked['/css/help.css'] === 2, 'a script or style without a fingerprint is asked of the server each time');
    check(twice && asked['/js/qr.js?v=abc'] === 1 && asked['/css/help.css?v=abc'] === 1, 'one with a fingerprint is downloaded once');
    const opened = await p2.goto('http://127.0.0.1:' + pages.address().port + '/js/qr.js').then(r => r.ok(), () => false);
    check(opened, 'a script opened as a page of its own still opens');
    await plain.close(); await new Promise(r => { pages.close(r); pages.closeAllConnections(); });
  }
  await new Promise(r => { own.close(r); own.closeAllConnections(); });   // the internet is gone: every download now fails at once
  await page.goto(DEMO).catch(() => {});
  const ok = await page.waitForSelector('#si-any', { timeout: 15000 }).then(() => true, () => false);
  check(ok, 'opens with no internet');
  if (ok) { await page.selectOption('#si-any', 'p14'); await page.click('[data-act="hub:signinany"]'); }
  check(ok && !!(await page.waitForSelector('.app', { timeout: 8000 }).catch(() => null)) && !(await page.$('.offline-bar')), 'the demo works as usual offline (it is kept in the browser)');
  check(errs.length === 0, 'no errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await context.close();
};
