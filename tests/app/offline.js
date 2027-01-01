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

/** A tab nobody is looking at rests (js/store.js "a tab nobody is looking at rests"): hidden for 2 minutes, it lets go of its lists and of the
 *  connection; on screen again it asks once more. The page has a test clock, so nothing here waits for real minutes. */
async function rests(ctx) {
  const { check, finish, seedDocs, session } = ctx, LINDA = 'linda.pillay@example.com', TIM = 'tim.jacobs@example.com', HOUR = 3600;
  // Every record with a change time, so that the lists are on "only what changed", as at a church
  const timed = docs => { const n = {}; Object.keys(docs).forEach(k => { const b = k.split('/'); if (b.length === 2 && !['settings', 'roles', 'leave', 'photos'].includes(b[0])) docs[k]._at = { seconds: Math.round(Date.now() / 1000) - HOUR - 120 * (n[b[0]] = (n[b[0]] || 0) + 1) }; }); return docs; };
  // Another Church & Trellis tab in this browser, as far as this one can tell: a page of the same website that holds a tab's lock
  const otherTab = async (p, church) => { const o = await p.context().newPage(); await o.goto(new URL('js/version.js', p.url()).href);
    await o.evaluate(c => new Promise(r => navigator.locks.request('church_trellis_tab:' + c + ':other', () => { r(); return new Promise(() => {}); })), church || 'demo-church-hub'); return o; };
  const tab = async (email, docs, opts) => {
    const s = await session(email, docs, opts), p = s.page;
    // Back after half an hour the page looks for a newer version: answered here, also while the test has no internet
    await p.route('**/js/version.js?t=*', r => r.fulfill({ contentType: 'text/javascript', body: "var ChurchHubVersion = { version: '0.0.1' };" }));
    await s.atRest(); await p.clock.install(); const second = opts && opts.alone ? null : await otherTab(p);
    const t = {
      second,
      s, p, go: ms => p.clock.fastForward(ms),
      hide: on => p.evaluate(h => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); }, on),
      now: () => p.evaluate(() => { const F = window.__fake; return { net: F.net, log: F.netLog.join(), lists: F.listening().length, asked: F.asked, off: F.whileOff.slice(), resting: Store.resting(), sure: Store.isSure(['people', 'consents']), writes: F.writes.length, bar: !!document.querySelector('.offline-bar'), offline: Store.offline() }; }),
      until: (fn, arg) => p.waitForFunction(fn, arg, { timeout: 8000, polling: 30 }).then(() => true, () => false),
      // Something another device does: the database is changed behind the page's back, and tells whoever listens
      elsewhere: (fn, arg) => p.evaluate(([src, a]) => { const F = window.__fake; (0, eval)('(' + src + ')')(F.docs, a, { seconds: Date.now() / 1000 }); F.redeliver(); }, [fn.toString(), arg])
    };
    // Hidden, and the clock moved on until it rests
    t.rest = async () => { await t.hide(true); return t.sleeps(); };
    // 2 minutes on; when the app was just busy with something of its own, the tab first waits until that has been quiet for 10 seconds
    t.sleeps = async () => { await t.go(121000); for (let i = 0; i < 6; i++) { if (await p.waitForFunction(() => Store.resting() && !window.__fake.net, null, { timeout: 400, polling: 20 }).then(() => true, () => false)) return true; await t.go(11000); } return false; };
    t.back = () => t.hide(false);
    t.fresh = () => t.until(() => !Store.resting());
    return t;
  };

  console.log('A tab nobody is looking at rests (Linda – administrator):');
  let t = await tab(LINDA, timed(seedDocs())), n, m;
  await t.s.go('people'); await t.p.waitForSelector('#dir-q, main input'); await t.p.locator('main input').first().fill('half a na');
  const start = await t.now();
  await t.go(20 * 60000); n = await t.now();
  check(start.lists > 30 && n.net && n.lists === start.lists && n.asked === start.asked && !n.resting, 'on screen it never rests, however long nothing is done (' + n.lists + ' lists listened to)');
  await t.hide(true); await t.go(110000); n = await t.now(); await t.back(); m = await t.now();
  check(n.net && n.lists === start.lists && !n.resting && m.asked === start.asked && m.log === '', 'back within 2 minutes: nothing was let go, and nothing is asked again');
  await t.go(11 * 60000); check((await t.now()).net, '… and the 2 minutes do not go on counting on screen');
  const before = await t.p.evaluate(() => { const r = Store.stats().reads; return { wakes: r.wakes, live: Object.keys(localStorage).filter(k => k.indexOf('church_hub_last_live:') === 0).map(k => localStorage.getItem(k)).join() }; });
  check(await t.rest(), 'hidden for 2 minutes: it rests'); n = await t.now();
  check(n.lists === 0 && n.log === 'off' && n.resting, '… it listens to nothing and the connection is off');
  check(!n.offline && !n.bar && !(await t.p.evaluate(() => Store.waiting().length)), '… which is not being offline: no notice, and no change waits');
  check(n.sure === false, '… and none of its lists counts as the database’s own any more');
  const quiet = await t.now(), known = await t.p.evaluate(() => localStorage.length);
  const live = () => t.p.evaluate(() => Object.keys(localStorage).filter(k => k.indexOf('church_hub_last_live:') === 0).map(k => localStorage.getItem(k)).join());
  const liveThen = await live(); for (let i = 0; i < 4; i++) await t.go(20 * 60000);
  n = await t.now(); check(n.writes === quiet.writes && !n.off.length && n.log === 'off' && n.lists === 0 && await live() === liveThen && await t.p.evaluate(() => localStorage.length) === known,
    'for 80 minutes its timers skip their turn: nothing asked, nothing saved, and it is not noted as listening');
  // Meanwhile, on another device
  const skill = Object.keys(await t.s.docsNow()).find(k => k.startsWith('skills/')).split('/')[1];
  await t.elsewhere((db, id, at) => { db['people/p15'] = Object.assign({}, db['people/p15'], { lastName: 'Changed-elsewhere', _at: at }); delete db['skills/' + id]; db['goneStaff/skills~' + id] = { c: 'skills', id, _at: at }; }, skill);
  const sees = () => t.p.evaluate(id => [(Store.get('people', 'p15') || {}).lastName === 'Changed-elsewhere', !Store.get('skills', id)].join(), skill);
  check(await sees() === 'false,false', 'a change and a deletion on another device don’t reach it');
  // Back, on a slow connection: first only this device's copy answers
  await t.p.evaluate(() => { window.__fake.fromCache = /./; window.__same = true; }); await t.back();
  check(await t.until(x => window.__fake.net && window.__fake.listening().length === x, start.lists), 'on screen again: connected at once, and the same ' + start.lists + ' questions are asked, once each');
  await t.p.evaluate(() => new Promise(r => setTimeout(r, 300))); n = await t.now();
  check(n.asked === start.asked + start.lists && n.resting && !n.sure && !n.bar && await sees() === 'false,false', '… until the database answers, the page shows what it had, and nothing is judged by it');
  await t.p.evaluate(() => { const p = JSON.parse(JSON.stringify(Store.get('people', 'p16'))); p.mobile = '0821112222'; Store.put('people', p); });
  await t.until(() => window.__fake.docs['people/p16'].mobile === '0821112222');
  check(await t.p.evaluate(() => window.__fake.docs['people/p16'].mobile === '0821112222' && Store.get('people', 'p16').mobile === '0821112222'), 'a change made straight after coming back is saved, and stays on the screen');
  await t.p.evaluate(() => window.__fake.confirm()); check(await t.fresh() && await sees() === 'true,true' && await t.p.evaluate(() => Store.get('people', 'p16').mobile === '0821112222'), 'the database has answered: the change and the deletion are here');
  check((await t.now()).sure, '… and its lists count as the database’s own again');
  check(await t.p.locator('main input').first().inputValue() === 'half a na' && await t.p.evaluate(() => window.__same), 'the page was not loaded again, and what was half typed is still there');
  check(await t.p.evaluate(w => Store.stats().reads.wakes === w + 1, before.wakes), 'more than 30 minutes away: noted once as a long break, on coming back');
  // Again, with nothing changed meanwhile: the screen is not drawn again for it
  await t.rest(); await t.p.evaluate(() => { window.__drawn = 0; Store.onRemoteChange(() => { window.__drawn++; }); }); await t.back(); await t.fresh(); await t.go(2000);
  check(await t.p.evaluate(() => window.__drawn === 0), 'back when nothing has changed: no page is drawn again');

  console.log('… what is on its way is saved first, and a resting tab can still save:');
  await t.go(60000); await t.p.evaluate(() => { window.__fake.netLog = []; window.__fake.whileOff = []; window.__fake.slowWrite = /^people\/p17$/; const p = JSON.parse(JSON.stringify(Store.get('people', 'p17'))); p.mobile = '0823334444'; Store.put('people', p); });
  await t.hide(true); for (let i = 0; i < 6; i++) { await t.go(40000); await t.p.evaluate(() => new Promise(r => setTimeout(r, 50))); }
  n = await t.now(); check(n.net && n.lists === start.lists, 'a save that has not been answered: the tab waits with resting, also after 4 minutes');
  await t.p.evaluate(() => window.__fake.letWrite()); await t.s.settle(); await t.sleeps();
  n = await t.now(); check(!n.net && !n.off.length && (await t.s.docsNow())['people/p17'].mobile === '0823334444', '… and rests once it is saved');
  await t.p.evaluate(() => { const p = JSON.parse(JSON.stringify(Store.get('people', 'p18'))); p.mobile = '0825556666'; Store.put('people', p); });
  await t.until(() => window.__fake.docs['people/p18'].mobile === '0825556666'); n = await t.now();
  check(n.net && !n.off.length && !n.bar && n.lists === 0 && (await t.s.docsNow())['people/p18'].mobile === '0825556666', 'something a resting tab must save connects it first: saved at once, no change waits, and its lists stay let go');
  check(await t.sleeps(), '… and then it rests again'); await t.back(); await t.fresh();

  console.log('… the internet really gone:');
  await t.p.context().setOffline(true); check(await t.until(() => !!document.querySelector('.offline-bar')), 'on screen: the offline notice, as always');
  await t.p.context().setOffline(false); await t.until(() => !document.querySelector('.offline-bar'));
  await t.rest(); await t.p.context().setOffline(true); await t.back();
  check(await t.until(() => !!document.querySelector('.offline-bar')) && await sees() === 'true,true', 'it goes while the tab rests: the notice shows on coming back, and so does what the page had');
  await t.p.context().setOffline(false); check(await t.until(() => !document.querySelector('.offline-bar')) && await t.fresh(), '… and goes when the internet is back');
  await t.hide(true); await t.p.context().setOffline(true); await t.go(121000); check(await t.until(() => Store.resting()) && (await t.now()).net, 'hidden without internet: it lets go of its lists all the same, and the connection stays ready for what waits');
  await t.p.context().setOffline(false); await t.back(); check(await t.fresh() && (await t.now()).lists === start.lists, '… and all is well on coming back');

  console.log('… “View as”, and signing out:');
  await t.rest(); await t.back(); await t.p.evaluate(() => Store.preview('member')); await t.s.settle(); check(await t.p.evaluate(() => !Store.resting() && window.__fake.net), '“View as” straight after a rest opens as always');
  check(await t.rest(), '… and a tab left in “View as” rests too'); await t.back(); await t.fresh(); await t.p.evaluate(() => Store.preview('')); await t.s.settle();
  check(await t.rest(), 'resting once more');
  await t.p.evaluate(() => { window.__fake.setUser(null); firebase.auth().signOut(); });   // signed out in another tab: this one hears of it from Firebase
  check(await t.until(() => !!document.querySelector('.signin-card h1') && window.__fake.net && !window.__fake.listening().length), 'signed out in another tab while this one rests: this one shows the sign-in screen too, connected and ready');
  await t.back(); check(await t.p.evaluate(() => !Store.resting()), '… and nothing of the rest is left'); await finish(t.s);
  t = await tab(LINDA, timed(seedDocs())); await t.rest(); await t.p.evaluate(() => Store.live.signOut()); await t.go(4000);
  check(await t.until(() => !!document.querySelector('.signin-card h1') && window.__fake.wiped >= 1 && window.__fake.net) && await t.p.evaluate(() => !Object.keys(localStorage).some(k => /^church_hub_(sync|waiting|offline_owner):/.test(k))), 'signing out from a resting tab: everything kept on the device is wiped'); await finish(t.s);

  console.log('… nothing is cleared, opened or tidied by the old lists (the church office’s app):');
  // A draft place for Johan. While the tab rests another device takes his position away and gives it back as a new record: until both have
  // arrived it looks as if he no longer serves there, and the app of the church office clears the draft places of whoever stopped
  const seed = seedDocs(); Object.keys(seed).filter(k => /^(assignments|skills)\//.test(k) && seed[k].personId === 'p23').forEach(k => delete seed[k]);
  Object.assign(seed, { 'rosterConfig/main': { draftsOn: true }, 'rosterPeriods/2031-01': { state: 'draft', teams: {} }, 'services/jA': { date: '2031-01-05', time: '10:00', slot: '10:00', name: 'Morning service' },
    'skills/kx': { personId: 'p23', positionId: 'prayer', frequency: 'monthly', times: [], createdAt: '2026-01-01 09:00' },
    'assignments/f2': { serviceId: 'jA', positionId: 'prayer', personId: 'p23', status: 'pending', state: 'draft', periodId: '2031-01', createdAt: '2026-01-01 09:00' } });
  t = await tab(LINDA, timed(seed)); check(!!(await t.s.docsNow())['assignments/f2'], 'a draft place that fits is there');
  await t.rest(); await t.elsewhere((db, x, at) => { db['skills/ky'] = Object.assign({}, db['skills/kx'], { _at: at }); delete db['skills/kx']; db['goneStaff/skills~kx'] = { c: 'skills', id: 'kx', _at: at }; });
  await t.p.evaluate(() => { window.__fake.hold = /^skills$/; }); await t.back(); await t.until(() => !Store.get('skills', 'kx'));   // the deletion is known, the new record not yet
  const old = await t.p.evaluate(() => !Store.get('skills', 'kx') && !Store.get('skills', 'ky'));
  await t.p.evaluate(() => { Store.put('blockouts', { personId: 'p05', from: '2031-02-01', to: '2031-02-02', reason: '' }); });   // a change here sets the app's tidying going
  for (let i = 0; i < 3; i++) { await t.go(301000); await t.p.evaluate(() => new Promise(r => setTimeout(r, 60))); }
  n = await t.now(); check(old && n.resting && !n.sure && !!(await t.s.docsNow())['assignments/f2'], 'back, and one list has not been answered yet: the draft place stays, though he seems not to serve there');
  await t.p.evaluate(() => window.__fake.release()); await t.fresh(); await t.go(5000); await t.s.settle();
  check(!!(await t.s.docsNow())['assignments/f2'] && await t.p.evaluate(() => !!Store.get('skills', 'ky')), '… and stays when it has');
  // What did change is dealt with, once, when it is back
  await t.rest(); await t.elsewhere((db, x, at) => { delete db['skills/ky']; db['goneStaff/skills~ky'] = { c: 'skills', id: 'ky', _at: at }; }); await t.go(20 * 60000);
  check(!!(await t.s.docsNow())['assignments/f2'], 'he really stops while the tab rests: the tab does nothing about it'); await t.back(); await t.fresh(); await t.go(5000);
  check(await t.until(() => !window.__fake.docs['assignments/f2']), '… and on coming back his draft place is cleared, as it would have been'); await finish(t.s);

  console.log('… a tab on its own does not rest:');
  t = await tab(TIM, timed(seedDocs()), { alone: true }); const own = await t.now(); await t.hide(true);
  // The question about other tabs is answered between two steps of the clock (never a sleep: the page is asked the same itself, and that comes after)
  const onward = async (ms, times) => { for (let i = 0; i < times; i++) { await t.go(ms); await t.p.evaluate(() => navigator.locks.query().then(() => new Promise(r => setTimeout(r, 0)))); } };
  await onward(121000, 30); n = await t.now();
  check(own.lists > 5 && n.net && n.log === '' && !n.resting && n.asked === own.asked && n.lists === own.lists, 'hidden for an hour with no other tab open: it stays connected, and asks nothing again');
  await t.back(); n = await t.now(); check(n.asked === own.asked && !n.resting && n.sure, '… also not on coming back');
  const far = await otherTab(t.p, 'another-church'); await t.hide(true); await onward(121000, 4); check((await t.now()).net, 'a tab of another church does not count'); await far.close();
  const near = await otherTab(t.p); let gone = false; for (let i = 0; i < 6 && !gone; i++) { await onward(121000, 1); gone = await t.p.waitForFunction(() => Store.resting() && !window.__fake.net, null, { timeout: 400, polling: 20 }).then(() => true, () => false); }
  check(gone, 'another tab of this church is opened: the hidden one rests soon after'); await t.back(); check(await t.fresh(), '… and catches up'); await near.close();
  await t.p.evaluate(() => { navigator.locks.query = () => Promise.reject(new Error('no')); }); check(await t.rest(), 'a browser that can’t say which tabs are open: it rests'); await t.back(); await t.fresh(); await finish(t.s);

  console.log('… the library’s notes that a question was answered (firestore_targets_…):');
  t = await tab(TIM, timed(seedDocs()));
  const KEY = 'firestore/[DEFAULT]/demo_church/', mark = () => t.p.evaluate(k => { ['11', '12'].forEach(n => localStorage.setItem('firestore_targets_' + k + '_' + n, '{"state":"current","updateTimeMs":1}')); localStorage.setItem('firestore_targets_odd_13', '{"state":"current","updateTimeMs":1}');
    localStorage.setItem('firestore_clients_' + k + '_abc', '{"activeTargetIds":[12],"updateTimeMs":1}'); localStorage.setItem('firestore_clients_odd_abc', 'not to be read'); localStorage.setItem('firestore_targets_other_12', '{"state":"current","updateTimeMs":1}'); }, KEY);
  const marks = () => t.p.evaluate(() => Object.keys(localStorage).filter(k => k.indexOf('firestore_targets_') === 0).map(k => k.replace(/.*_/, '') + (k.indexOf('other') > 0 ? 'x' : '')).sort().join());
  await mark(); const all4 = await marks(); await t.rest(); await t.until(() => !localStorage.getItem('firestore_targets_other_12'));
  check(all4 === '11,12,12x,13' && await marks() === '12,13', 'at rest: a note that no open tab’s record names is removed; one that is named stays, and so does one whose record can’t be read');
  await mark(); await t.back(); check(await marks() === '12,13' && await t.fresh(), 'on coming back: the same, before anything is asked');
  await mark();
  await t.p.reload(); await t.p.waitForSelector('.app', { timeout: 8000 }); check(await marks() === '12,13', 'at an opening: the same'); await finish(t.s);

  console.log('… changes that wait are sent on coming back:');
  t = await tab(TIM, timed(seedDocs())); await t.rest();
  await t.p.evaluate(() => localStorage.setItem('church_hub_waiting:demo-church-hub:tim.jacobs@example.com', JSON.stringify([{ path: 'blockouts/bWait', before: null, mine: { personId: 'p14', from: '2032-01-01', to: '2032-01-02', reason: 'waited' }, at: '2026-12-28 09:00', tries: 0 }])));
  await t.p.evaluate(() => window.dispatchEvent(new StorageEvent('storage', { key: 'church_hub_waiting:demo-church-hub:tim.jacobs@example.com' })));
  const waited = await t.p.evaluate(() => Store.waiting().length === 1 && !window.__fake.docs['blockouts/bWait']);
  await t.back(); check(waited && await t.until(() => !!window.__fake.docs['blockouts/bWait'] && !Store.waiting().length), 'one that another tab left while this one rested is sent when it has caught up'); await finish(t.s);

  console.log('… opened in the background, and a shared computer (Tim – member):');
  t = await tab(TIM, timed(seedDocs())); const his = (await t.now()).lists; check(his > 5 && await t.rest() && (await t.now()).lists === 0, 'a member’s tab rests too');
  await t.elsewhere((db, x, at) => { db['people/p14'] = Object.assign({}, db['people/p14'], { mobile: '0829998888', _at: at }); }); await t.back();
  check(await t.fresh() && (await t.now()).lists === his && await t.p.evaluate(() => Store.get('people', 'p14').mobile === '0829998888'), '… and catches up when he is back');
  await t.p.evaluate(() => Store.setSharedComputer(true)); await t.hide(true); await t.go(121000); await t.go(600000);
  check((await t.now()).net && (await t.now()).lists === his, 'a shared or public computer never rests: it keeps no copy, so coming back would download everything'); await t.back(); await t.p.evaluate(() => Store.setSharedComputer(false)); await finish(t.s);
  const s2 = await session(TIM, timed(seedDocs())); await s2.page.addInitScript(() => Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })); await s2.page.clock.install(); await s2.page.reload(); await s2.page.waitForSelector('.app', { timeout: 8000 }); await otherTab(s2.page);
  check(await s2.page.evaluate(() => window.__fake.net && !Store.resting() && window.__fake.listening().length > 5), 'a page opened in the background finishes loading');
  let slept = false; await s2.page.clock.fastForward(121000);
  for (let i = 0; i < 6 && !slept; i++) { slept = await s2.page.waitForFunction(() => Store.resting() && !window.__fake.net && !window.__fake.listening().length, null, { timeout: 400, polling: 20 }).then(() => true, () => false); if (!slept) await s2.page.clock.fastForward(11000); }
  check(slept, '… and rests after 2 minutes'); await finish(s2);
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
  await returns(ctx); await updates(ctx); await rests(ctx);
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

  await savedEarlier(ctx);
  await noted(ctx);
  await onlyDecided(ctx);
  await lastWords(ctx);
  await twoTabs(ctx);
  await slowTabs(ctx);
  await writtenBack(ctx);
  await saysItRight(ctx);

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

/** Two tabs open at once: two pages of one browser share what is kept on the device. Each page has its own made-up database, so what is
 *  counted is what each page sent (window.__fake.writes). */
async function twoTabs(ctx) {
  const { check, seedDocs, session } = ctx;
  const TIM = 'tim.jacobs@example.com', KEY = 'church_hub_waiting:demo-church-hub:';
  const tab = (s, email, docs) => anotherTab(ctx, s, email, docs);
  const sees = (page, fn, arg, ms) => page.waitForFunction(fn, arg, { timeout: ms || 10000, polling: 50 }).then(() => true, () => false);
  const kept = (page, email) => page.evaluate(k => JSON.parse(localStorage.getItem(k) || '[]'), KEY + email);
  const bar = (page, words) => sees(page, w => ((document.querySelector('.offline-bar') || {}).textContent || '').includes(w), words);
  const offline = async (s, on, pages) => { if (on) for (const p of pages) await p.waitForLoadState('networkidle'); await s.page.context().setOffline(on); for (const p of pages) await sees(p, o => !!document.querySelector('.offline-bar') === o || !o, on); };
  const wrote = (page, re) => page.evaluate(r => window.__fake.writes.filter(w => w.some(p => new RegExp(r).test(p))).length, re);
  const sum = async (pages, re) => { let n = 0; for (const p of pages) n += await wrote(p, re); return n; };
  const away = (page, id, note, from) => page.evaluate(([i, n, f]) => Store.put('blockouts', { id: i, personId: 'p14', from: f || '2034-01-01', to: '2034-12-31', note: n }), [id, note, from]);
  const empty = (page, email) => sees(page, k => !localStorage.getItem(k), KEY + email);
  const failed = page => page.evaluate(() => Store.waiting().some(x => x.error));

  console.log('Two tabs open at once (Tim – member): one list, and only one tab sends');
  let s = await session(TIM, seedDocs()), a = s.page, b = await tab(s, TIM, seedDocs());
  await offline(s, true, [a, b]);
  await away(a, 'boTabA', 'made in tab one');
  await b.evaluate(() => Store.put('messages', { id: 'msTabB', kind: 'office', to: [], fromId: 'p14', fromName: 'Tim Jacobs', title: 'Tab two', body: 'made in tab two', groupId: '', audience: '', deliveredBy: [], readBy: ['p14'], createdAt: '2026-12-25 09:00' }));
  await sees(a, k => JSON.parse(localStorage.getItem(k) || '[]').length === 2, KEY + TIM);   // (the browser shows one tab what another has kept a few milliseconds later)
  const l = await kept(a, TIM);
  check(l.length === 2 && l.some(x => x.path === 'blockouts/boTabA') && l.some(x => x.path === 'messages/msTabB'), 'offline, a change in each tab: the device holds both');
  check(await bar(a, '2 changes waiting to send') && await bar(b, '2 changes waiting to send'), 'both tabs say 2 changes are waiting');
  check(await sees(b, () => Store.list('blockouts').some(x => x.note === 'made in tab one')) && await sees(a, () => Store.list('messages').some(x => x.id === 'msTabB')), 'each tab shows the other’s change');
  await a.close();
  await offline(s, false, [b]);
  check(await empty(b, TIM), 'the first tab is closed, the signal returns: nothing is left waiting');
  let d = await b.evaluate(() => window.__fake.docs);
  check((d['blockouts/boTabA'] || {}).note === 'made in tab one' && (d['messages/msTabB'] || {}).body === 'made in tab two', 'both changes reached the database, also the one from the closed tab');

  // Both open, one change: sent by one of them, once
  a = b; b = await tab(s, TIM, seedDocs()); let c = await tab(s, TIM, seedDocs());
  await offline(s, true, [a, b, c]);
  await away(a, 'boOnce', 'only once');
  check(await bar(b, '1 change waiting to send') && await bar(c, '1 change waiting to send'), 'three tabs: the others hear of a change');
  await offline(s, false, [a, b, c]);
  check(await empty(a, TIM), 'the signal returns with three tabs open: it is sent');
  await a.waitForTimeout(2500);
  check(await sum([a, b, c], '^blockouts/boOnce$') === 1, 'across the three tabs it was written exactly once');
  check(!(await failed(a)) && !(await failed(b)) && !(await failed(c)) && await sees(a, () => !document.querySelector('.offline-bar')) && await sees(b, () => !document.querySelector('.offline-bar')) && await sees(c, () => !document.querySelector('.offline-bar')), 'no tab says "couldn’t be sent", and the notice goes everywhere');
  await c.close();

  // A claim: left alone while it is alive, taken over when it has run out (a tab that crashed while sending)
  await offline(s, true, [a, b]);
  await away(a, 'boClaim', 'claimed by a tab that is gone');
  await a.evaluate(k => { const l = JSON.parse(localStorage.getItem(k)); l[0].tab = 'gone'; l[0].until = Date.now() + 9000; localStorage.setItem(k, JSON.stringify(l)); }, KEY + TIM);
  await offline(s, false, [a, b]);
  await a.waitForTimeout(3500);
  check(await sum([a, b], '^blockouts/boClaim$') === 0 && (await kept(a, TIM)).length === 1, 'a change that another tab is sending is left to it');
  check(await sees(a, k => !localStorage.getItem(k), KEY + TIM, 20000), '…and when that tab’s claim has run out (it was closed), it is sent by itself');
  await a.waitForTimeout(1500);
  check(await sum([a, b], '^blockouts/boClaim$') === 1, '…once');

  // One tab writes back, a moment too late, a list that still holds what the other has just sent: it is not sent a second time
  for (const p of [a, b]) await p.evaluate(() => { window.__fake.slowWrite = /^blockouts\/boLate$/; });
  await offline(s, true, [a, b]);
  await away(a, 'boLate', 'written back late');
  await offline(s, false, [a, b]);
  const sender = await senderOf(), other = sender === a ? b : a, late = await other.evaluate(k => localStorage.getItem(k), KEY + TIM);
  for (const p of [a, b]) await p.evaluate(() => window.__fake.letWrite());
  await empty(other, TIM);
  await other.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY + TIM, late]);
  check(/"tab"/.test(late) && await empty(sender, TIM), 'a list written back a moment too late: the tab that sent the change takes it out again');
  await sender.evaluate(() => Store.sendWaiting()); await sender.waitForTimeout(1500);
  check(await sum([a, b], '^blockouts/boLate$') === 1, '…and it is not sent a second time');
  // The same words again later are a change of their own
  await offline(s, true, [a, b]); await sender.evaluate(() => { window.__fake.docs['blockouts/boLate'].note = 'changed by the office'; window.__fake.redeliver(); });
  await away(sender, 'boLate', 'written back late'); await other.evaluate(() => { window.__fake.docs['blockouts/boLate'] = { personId: 'p14', from: '2034-01-01', to: '2034-12-31', note: 'changed by the office' }; });
  await offline(s, false, [a, b]);
  check(await empty(a, TIM) && await sum([a, b], '^blockouts/boLate$') === 2, 'the same change made again later is sent again');

  // Changed again, in the other tab, while the first change is on its way
  for (const p of [a, b]) await p.evaluate(() => { window.__fake.slowWrite = /^blockouts\/boAgain$/; });
  await offline(s, true, [a, b]);
  await away(a, 'boAgain', 'first');
  await offline(s, false, [a, b]);
  const first = await senderOf(), second = first === a ? b : a;
  check(!!first && (await kept(a, TIM))[0].until > Date.now(), 'one tab is sending, and holds the claim');
  await offline(s, true, [a, b]);
  await away(second, 'boAgain', 'second');
  await second.evaluate(() => { window.__fake.slowWrite = null; });
  await first.evaluate(() => window.__fake.letWrite());
  check(await sees(first, k => { const x = JSON.parse(localStorage.getItem(k) || '[]')[0]; return !!x && x.mine.note === 'second' && !!x.before && x.before.note === 'first'; }, KEY + TIM), 'changed again meanwhile in the other tab: the newer change still waits, and starts from what was sent');
  check(await first.evaluate(() => (Store.list('blockouts').find(x => x.id === 'boAgain') || {}).note) === 'second', '…and is what both tabs show');
  // (each page has its own made-up database: the other one is told what the first has saved)
  const saved = await first.evaluate(() => window.__fake.docs['blockouts/boAgain']);
  await second.evaluate(x => { window.__fake.docs['blockouts/boAgain'] = x; }, saved);
  await offline(s, false, [a, b]);
  check(await empty(a, TIM), '…and is sent when the signal is back');
  check([await a.evaluate(() => window.__fake.docs['blockouts/boAgain'].note), await b.evaluate(() => window.__fake.docs['blockouts/boAgain'].note)].includes('second') && !(await failed(a)) && !(await failed(b)), '…so the last word is the person’s last word');

  // The same box changed by someone else too: asked in one tab only
  await offline(s, true, [a, b]);
  await a.evaluate(() => Store.put('people', Object.assign({}, Store.get('people', 'p14'), { mobile: '083 000 0009' })));
  for (const p of [a, b]) await p.evaluate(() => { window.__fake.docs['people/p14'].mobile = '084 000 0009'; });
  await offline(s, false, [a, b]);
  const asks = p => p.evaluate(() => /Someone else changed this too/.test((document.querySelector('#modal') || {}).textContent || ''));
  let who = null; for (let i = 0; i < 100 && !who; i++) { who = await asks(a) ? a : await asks(b) ? b : null; if (!who) await a.waitForTimeout(100); }
  await a.waitForTimeout(2500);
  check(!!who && !(await asks(who === a ? b : a)), 'the same box changed by both: one tab asks, the other doesn’t');
  await who.click('#modal [data-act="hub:clashdone"]');
  check(await empty(a, TIM) && (await who.evaluate(() => window.__fake.docs['people/p14'].mobile)) === '083 000 0009', 'answered there: his choice is sent, and nothing waits any more');
  await finishTwo();

  // Hidden for more than a minute, a tab lets go, and another one asks. (A test's page can't be hidden, and a minute is long: both are pretended.)
  console.log('Two tabs: a question in a tab nobody is looking at');
  s = await session(TIM, seedDocs()); a = s.page;
  await a.evaluate(() => { let h = false; Object.defineProperty(document, 'hidden', { get: () => h, configurable: true }); window.__hide = x => { h = x; document.dispatchEvent(new Event('visibilitychange')); }; Offline.CLAIM_MS = 1500; });   // the wait in a hidden tab only: a claim is still a minute
  await offline(s, true, [a]);
  await a.evaluate(() => Store.put('people', Object.assign({}, Store.get('people', 'p14'), { mobile: '083 000 0009' })));
  await a.evaluate(() => { window.__fake.docs['people/p14'].mobile = '084 000 0009'; window.__hide(true); });
  await offline(s, false, [a]);
  check(await sees(a, () => /Someone else changed this too/.test((document.querySelector('#modal') || {}).textContent || '')) && !!(await kept(a, TIM))[0].tab, 'asked in a hidden tab: it holds the claim');
  check(await sees(a, k => { const x = JSON.parse(localStorage.getItem(k) || '[]')[0]; return !!x && !x.tab && x.clash === true; }, KEY + TIM), 'still hidden after the wait: it lets go, so another tab can ask');
  b = await tab(s, TIM, Object.assign(seedDocs(), { 'people/p14': await a.evaluate(() => window.__fake.docs['people/p14']) }));
  check(await sees(b, () => /Someone else changed this too/.test((document.querySelector('#modal') || {}).textContent || '')), 'the tab the person looks at asks');
  await b.click('#modal [data-act="hub:clashdone"]');
  check(await empty(b, TIM) && await b.evaluate(() => window.__fake.docs['people/p14'].mobile) === '083 000 0009', 'answered there: sent');
  await a.evaluate(() => window.__hide(false));
  await a.click('#modal [data-act="hub:clashdone"]').catch(() => {});
  await a.waitForTimeout(1500);
  check(await a.evaluate(() => window.__fake.docs['people/p14'].mobile) === '084 000 0009' && !(await kept(a, TIM)).length, 'the old question in the first tab no longer counts: nothing is sent twice');

  // Signing out in one tab
  await offline(s, true, [a, b]);
  await away(a, 'boBye', 'lost at sign-out');
  check(await bar(b, '1 change waiting to send'), 'a change waits, both tabs say so');
  await a.evaluate(() => { window.__out = Store.live.signOut(); });
  check(await empty(b, TIM) && await sees(b, () => !Store.waiting().length && !Store.list('blockouts').some(x => x.id === 'boBye')), 'signed out in one tab: nothing is left on the device, nor in the other tab');
  await a.evaluate(() => window.__out);   // signed out altogether: until then the first tab still draws pages, and nobody is signed in any more
  await offline(s, false, [b]); await b.waitForTimeout(2500);
  check(await sum([a, b], '^blockouts/boBye$') === 0 && !(await kept(b, TIM)).length, '…and nothing is sent or put back afterwards');
  await finishTwo();

  console.log('Two tabs: a petty cash spend and a visit are sent once (Thandi – pastor)');
  const TH = 'thandi.mokoena@example.com', seed = seedDocs(), st = seed['settings/church'];
  st.modules = Object.assign({}, st.modules, { petty: true, visits: true, messages: true }); st.seniorPastorId = 'p02';
  s = await session(TH, seed); a = s.page; b = await tab(s, TH, seed);
  await offline(s, true, [a, b]);
  const cash = seed['pettyTins/pt1'].cash, today = new Date().toISOString().slice(0, 10);
  const r = await a.evaluate(async day => {
    try {
      await Store.pettySave({ id: 'peTwo', tin: 'pt1', type: 'spend', kind: 'cash', taken: 4000, amount: 0, what: 'Milk, two tabs', category: '', date: day, by: 'p02', status: 'cash-out', keeperOk: '', secondOk: '', note: '', step: 0 });
      return 'ok ' + await Store.visitSave({ pid: 'p19', day, kind: 'visit', where: 'home' }, null, null);
    } catch (e) { return 'ERROR ' + e.message; }
  }, today);
  check(/^ok /.test(r) && await bar(b, '2 changes waiting to send') && (await kept(b, TH)).length === 2, 'a spend and a visit wait' + (/^ok /.test(r) ? '' : ': ' + r));
  await offline(s, false, [a, b]);
  check(await empty(a, TH), 'the signal returns: both are sent');
  await a.waitForTimeout(3000);
  const spend = (await kept(a, TH)).length, id = r.slice(3);
  check(await sum([a, b], '^pettyEntries/') === 1 && await sum([a, b], '^visits/' + id + '$') === 1, 'the spend and the visit were each written exactly once');
  const da = await a.evaluate(() => window.__fake.docs), db = await b.evaluate(() => window.__fake.docs), tin = d => d['pettyTins/pt1'].cash;
  check(tin(da) + tin(db) === 2 * cash - 4000, 'the wallet’s total moved once');
  const month = 'careTally/' + today.slice(0, 7), n = d => ((d[month] || {}).n || {}).visit || 0;
  check(n(da) + n(db) - 2 * n(seed) === 1, 'the visits count went up by one');
  check(!spend && !(await failed(a)) && !(await failed(b)), 'neither tab says "couldn’t be sent"');
  await finishTwo();

  // Phone notifications on: a message takes its queue note with it (js/store.js setDoc), and a switch or device waits as the change itself (pushQueue)
  console.log('Two tabs: a message with its queue note, and the notification switches (Linda – administrator)');
  const LI = 'linda.pillay@example.com', on = seedDocs(), PK = 'church_hub_push:demo-church-hub:' + LI;
  on['settings/church'].push = { on: true, key: 'B' + 'x'.repeat(86), wait: 3 };
  s = await session(LI, on); a = s.page; b = await tab(s, LI, on);
  const all = async re => (await Promise.all([a, b].map(p => p.evaluate(r => window.__fake.writes.filter(w => w.some(x => new RegExp(r).test(x))).map(w => w.join('|')), re)))).flat().join();
  const say = (page, id, more) => page.evaluate(([i, m]) => { Store.put('messages', Object.assign({ id: i, kind: 'people', fromId: 'p01', fromName: 'Linda Pillay', to: ['p14', 'p15'], title: '', body: 'Made-up words', audience: 'Tim and Anna', deliveredBy: ['p01'], readBy: ['p01'], createdAt: '2026-12-25 09:00' }, m)); }, [id, more || {}]);
  const swi = (page, k, v) => page.evaluate(([x, y]) => Store.pushSwitch(x, y).then(() => 'yes', e => e.message), [k, v]);
  await offline(s, true, [a, b]);
  await say(a, 'msNote'); await say(a, 'msGone'); await bar(b, '2 changes waiting to send');
  await b.evaluate(() => Store.dropWaiting('messages/msGone'));
  await bar(a, '1 change waiting to send');
  await offline(s, false, [a, b]);
  check(await empty(a, LI), 'a message to others waited, two tabs open: it is sent');
  await a.waitForTimeout(2500);
  check(await all('^(messages|pushQueue)/msNote$') === 'messages/msNote|pushQueue/msNote', '…its queue note went with it, in the same write, once across both tabs: ' + await all('msNote'));
  check(await all('msGone') === '', 'a message thrown away in the other tab: neither it nor a queue note is sent');

  // Marked as read while it is on its way: that is no new message, and brings no second note
  for (const p of [a, b]) await p.evaluate(() => { window.__fake.slowWrite = /^messages\/msSlow$/; });
  await offline(s, true, [a, b]); await say(a, 'msSlow', { to: ['p01', 'p14'], readBy: [] }); await bar(b, '1 change waiting to send'); await offline(s, false, [a, b]);
  const s1 = await senderOf(), s2 = s1 === a ? b : a;
  await offline(s, true, [a, b]); await say(s2, 'msSlow', { to: ['p01', 'p14'], readBy: ['p01'] });
  await s2.evaluate(() => { window.__fake.slowWrite = null; }); await s1.evaluate(() => window.__fake.letWrite());
  await sees(s1, k => { const x = JSON.parse(localStorage.getItem(k) || '[]')[0]; return !!x && !!x.before && !x.tab; }, KEY + LI);
  const gone = await s1.evaluate(() => { const m = window.__fake.docs['messages/msSlow']; delete window.__fake.docs['pushQueue/msSlow']; return m; });   // the robot has read the note, and deleted it
  await s2.evaluate(m => { window.__fake.docs['messages/msSlow'] = m; }, gone);
  await offline(s, false, [a, b]); await empty(a, LI); await a.waitForTimeout(500);
  check(!(await kept(a, LI)).length && await all('^pushQueue/msSlow$') === 'messages/msSlow|pushQueue/msSlow', 'marked as read in the other tab while it was on its way: one queue note, no second: ' + await all('msSlow'));

  // The database refuses a message: no queue note goes without it
  await offline(s, true, [a, b]); await say(a, 'msNo', { fromId: 'p14' }); await offline(s, false, [a, b]);
  check(await sees(b, () => Store.waiting().some(x => x.path === 'messages/msNo' && x.error)) && await all('/msNo$') === '', 'a message the database refuses: no queue note is sent either, and both tabs say it couldn’t be sent');
  await b.evaluate(() => Store.dropWaiting('messages/msNo')); await empty(a, LI);
  for (const p of [a, b]) await p.evaluate(() => { window.__fake.denied.length = 0; });

  // The signal goes while a message is on its way, and a switch is changed then: the switch is not lost and not taken for sent – it goes when the signal is back
  await a.evaluate(() => { window.__fake.slowWrite = /^messages\/msHalf$/; }); await b.evaluate(() => { window.__fake.slowWrite = /^messages\/msHalf$/; });
  await offline(s, true, [a, b]); await say(a, 'msHalf'); await bar(b, '1 change waiting to send'); await offline(s, false, [a, b]);
  const h1 = await senderOf(), before = (await all('^pushTo/')).length;
  await h1.evaluate(() => Store.pushMine()); await offline(s, true, [a, b]); await swi(h1, 'r', false);
  for (const p of [a, b]) await p.evaluate(() => window.__fake.letWrite());
  await sees(h1, k => { const l = JSON.parse(localStorage.getItem(k) || '[]'); return l.length === 1 && l[0].path === 'pushTo/p01' && !l[0].tab; }, KEY + LI); await a.waitForTimeout(500);
  check(JSON.stringify((await kept(a, LI)).map(x => [x.path, x.push])) === JSON.stringify([['pushTo/p01', { r: false }]]) && (await all('^pushTo/')).length === before && !(await failed(a)), 'the signal goes halfway through sending: a switch changed then still waits');
  await offline(s, false, [a, b]); await empty(a, LI); await a.waitForTimeout(500);
  check(await all('^pushTo/') === 'pushTo/p01' && await all('^messages/msHalf$') === 'messages/msHalf|pushQueue/msHalf', '…and goes when it is back, once, as the message did');
  for (const p of [a, b]) await p.evaluate(() => { window.__fake.docs['pushTo/p01'] = undefined; delete window.__fake.docs['pushTo/p01']; window.__fake.writes = window.__fake.writes.filter(w => !w.some(x => /^pushTo\//.test(x))); });

  // The switches: one in each tab, one entry that holds both, laid on the record once
  await a.evaluate(() => Store.pushMine()); await b.evaluate(() => Store.pushMine());
  await offline(s, true, [a, b]);
  await swi(a, 'm', false); await bar(b, '1 change waiting to send');
  check(await b.evaluate(() => Store.pushMine().then(r => r.m)) === false, 'a switch changed offline in one tab shows in the other');
  await swi(b, 'c', false);
  await sees(a, k => { const l = JSON.parse(localStorage.getItem(k) || '[]'); return l.length === 1 && !!l[0].push && l[0].push.c === false; }, KEY + LI);
  check(JSON.stringify((await kept(a, LI)).map(x => [x.path, x.push])) === JSON.stringify([['pushTo/p01', { m: false, c: false }]]), 'a switch changed in each tab: one entry holds both');
  await offline(s, false, [a, b]); await empty(a, LI); await a.waitForTimeout(2500);
  const rec = (await Promise.all([a, b].map(p => p.evaluate(() => window.__fake.docs['pushTo/p01'])))).filter(Boolean);
  check(await all('^pushTo/') === 'pushTo/p01' && rec.length === 1 && rec[0].m === false && rec[0].c === false && !(await failed(a)), '…sent by one tab, once');

  // Another switch while the first is on its way
  for (const p of [a, b]) await p.evaluate(x => { window.__fake.docs['pushTo/p01'] = x; window.__fake.slowWrite = /^pushTo\//; }, rec[0]);
  await offline(s, true, [a, b]); await swi(a, 'm', true); await bar(b, '1 change waiting to send'); await offline(s, false, [a, b]);
  const p1 = await senderOf(), p2 = p1 === a ? b : a;
  await offline(s, true, [a, b]); await swi(p2, 'c', true); await sees(p1, k => JSON.parse(localStorage.getItem(k) || '[]').some(x => x.push && x.push.c === true), KEY + LI);
  await p2.evaluate(() => { window.__fake.slowWrite = null; }); await p1.evaluate(() => window.__fake.letWrite());
  await p2.evaluate(x => { window.__fake.docs['pushTo/p01'] = x; }, await p1.evaluate(() => window.__fake.docs['pushTo/p01']));
  await offline(s, false, [a, b]); await empty(a, LI); await a.waitForTimeout(500);
  check((await Promise.all([a, b].map(p => p.evaluate(() => { const d = window.__fake.docs['pushTo/p01']; return d.m === true && d.c === true; })))).includes(true) && !(await failed(a)), 'another switch changed in the other tab while the first is on its way: both reach the record');

  // Signing out in one tab, with a device saved and a switch waiting
  await a.evaluate(() => Store.pushSave({ address: 'https://fcm.googleapis.com/fcm/send/made-up1', p256dh: 'B' + 'k'.repeat(86), auth: 'a'.repeat(22), kind: 'desk' }));
  await offline(s, true, [a, b]); await swi(a, 'm', false); await say(a, 'msBye'); await bar(b, '2 changes waiting to send');
  const sofar = await sum([a, b], '^pushTo/');
  check(!!(await a.evaluate(k => localStorage.getItem(k), PK)), 'a device is saved, a switch and a message wait');
  await a.evaluate(() => { window.__out = Store.live.signOut(); });
  check(await empty(b, LI) && await sees(b, () => !Store.waiting().length) && !(await b.evaluate(k => localStorage.getItem(k), PK)), 'signed out in one tab: the waiting message, the switch and the device’s own address are gone from the device');
  await a.evaluate(() => window.__out);   // signed out altogether: until then the first tab still draws pages, and nobody is signed in any more
  await offline(s, false, [b]); await b.waitForTimeout(2500);
  check(await all('msBye') === '' && await sum([a, b], '^pushTo/') === sofar && !(await kept(b, LI)).length, '…and none of them is sent or put back afterwards');
  await finishTwo();

  /** The tab whose write is on its way (F.slowWrite holds its answer back). */
  async function senderOf() {
    const sending = p => p.evaluate(() => (window.__fake.slowWrites || []).length > 0);
    for (let i = 0; i < 100; i++) { if (await sending(a)) return a; if (await sending(b)) return b; await a.waitForTimeout(100); }
    return null;
  }
  async function finishTwo() {
    const no = (await a.evaluate(() => window.__fake.denied)).concat(await b.evaluate(() => window.__fake.denied));
    check(no.length === 0, 'nothing refused by the security rules in either tab' + (no.length ? ': ' + no.slice(0, 3).join(' | ') : ''));
    check(s.errs.length === 0, 'no errors' + (s.errs.length ? ': ' + s.errs.slice(0, 3).join(' | ') : '')); await s.close();
  }
}

/** A record saved earlier (another day: the page has been opened again since) and changed offline: it waits with what the database had before,
 *  also when it came in a part of its list (eventSignups:by, pettyEntries:mine, leaveRequests:all). */
async function savedEarlier(ctx) {
  const { check, finish, seedDocs, session } = ctx, KEY = 'church_hub_waiting:demo-church-hub:';
  const sees = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 10000, polling: 50 }).then(() => true, () => false);
  const kept = (page, email) => page.evaluate(k => JSON.parse(localStorage.getItem(k) || '[]'), KEY + email);
  const off = async (s, on) => { if (on) await s.page.waitForLoadState('networkidle'); await s.page.context().setOffline(on); await sees(s.page, o => Store.offline() === o, on); };

  console.log('A record saved earlier, then changed offline (Tim – member; Thandi – the Rector):');
  const TIM = 'tim.jacobs@example.com', TH = 'thandi.mokoena@example.com';
  let s = await session(TIM, seedDocs());
  await sees(s.page, () => !!Store.get('eventSignups', 'ev1_p14'));
  await off(s, true);
  await s.page.evaluate(() => Store.put('eventSignups', Object.assign({}, Store.get('eventSignups', 'ev1_p14'), { guests: 2 })));
  let l = await kept(s.page, TIM);
  check(l.length === 1 && !!l[0].before && l[0].before.guests === 1 && l[0].mine.guests === 2, 'an event sign-up made earlier waits with what it was before');
  await s.page.evaluate(() => { const d = window.__fake.docs['eventSignups/ev1_p14']; d.people = ['p14']; d.names = ['Tim Jacobs']; });   // the organiser took his wife off the list meanwhile
  await off(s, false);
  check(await sees(s.page, k => !localStorage.getItem(k), KEY + TIM), 'back online: it is sent');
  let d = (await s.docsNow())['eventSignups/ev1_p14'];
  check(d.guests === 2 && d.people.join() === 'p14', '…and what someone else changed meanwhile is not written over');
  await finish(s);

  const seed = seedDocs(), st = seed['settings/church'];
  st.modules = Object.assign({}, st.modules, { petty: true, leave: true }); st.seniorPastorId = 'p02';
  seed['pettyTins/pt1'].cash -= 4000;
  seed['pettyEntries/peOld'] = { tin: 'pt1', type: 'spend', kind: 'cash', taken: 4000, amount: 0, what: 'Milk, last week', category: '', date: new Date().toISOString().slice(0, 10), by: 'p02', status: 'cash-out', keeperOk: '', secondOk: '', note: '', step: 0 };
  seed['leaveRequests/OWN2'] = { staffId: 'p02', type: 'PSL', status: 'Pending', start: '2030-05-03', end: '2030-05-04', half: 'None', reason: 'Own' };
  s = await session(TH, seed);
  await sees(s.page, () => !!Store.get('pettyEntries', 'peOld') && Store.leave().requests.some(r => r.id === 'OWN2'));
  await off(s, true);
  const r = await s.page.evaluate(() => Store.pettySave(Object.assign({}, Store.get('pettyEntries', 'peOld'), { amount: 3500 }), { slip: 'data:image/png;base64,AAAA' }).then(() => 'ok', e => e.message));
  await s.page.evaluate(() => { const q = Store.leave().requests.find(x => x.id === 'OWN2'); q.status = 'Cancelled'; q.cancelledBy = 'Thandi Mokoena'; Store.saveLeave('Cancelled leave'); });
  l = await kept(s.page, TH);
  const of = p => l.find(x => x.path === p) || {};
  check(r === 'ok' && !!of('pettyEntries/peOld').before && of('pettyEntries/peOld').before.amount === 0, 'a petty cash spend made earlier waits with what it was before' + (r === 'ok' ? '' : ': ' + r));
  check(!!of('leaveRequests/OWN2').before && of('leaveRequests/OWN2').before.status === 'Pending', 'so does her own leave request (the Rector holds everyone’s in a list of its own)');
  await off(s, false);
  check(await sees(s.page, k => !localStorage.getItem(k), KEY + TH) && !(await s.page.evaluate(() => Store.waiting().length)), 'back online: both are sent, and nothing says it couldn’t be');
  d = await s.docsNow();
  check(d['pettyEntries/peOld'].amount === 3500 && d['leaveRequests/OWN2'].status === 'Cancelled', '…and both reached the database');
  await finish(s);
}

/** With no signal, what a screen says last must be true: "this can only be changed once you're back online", never "Added", "has been told", "Kept" or
 *  "Saved" (the Architect's read of step O2, finding 2). Each of these is the screen's own button, and the words are read off the page once they have settled. */
async function lastWords(ctx) {
  const { check, finish, seedDocs, session } = ctx, KEY = 'church_hub_waiting:demo-church-hub:';
  const today = new Date().toISOString().slice(0, 10), later = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  const off = async (s, on) => { if (on) { await s.settle(); await s.page.waitForLoadState('networkidle'); } await s.page.context().setOffline(on); await s.page.waitForFunction(o => Store.offline() === o, on, { timeout: 10000, polling: 50 }); };
  const act = (s, name, data) => s.page.evaluate(([n, x]) => { const b = document.createElement('button'); b.dataset.act = n; Object.assign(b.dataset, x); document.getElementById('main').appendChild(b); b.click(); b.remove(); }, [name, data || {}]);
  const clear = s => s.page.evaluate(() => { ['toast', 'autosaved'].forEach(i => { const t = document.getElementById(i); if (t) { t.textContent = ''; t.className = ''; } }); });
  /** Do it, and look at everything the app says on the page: the toast and the small note of a page that saves as you go. */
  const says = async (s, email, what, go) => {
    await clear(s); await go(); await s.page.waitForTimeout(150);
    const w = await s.page.evaluate(() => ['toast', 'autosaved'].map(i => { const t = document.getElementById(i); return t && /show/.test(t.className) ? t.textContent.trim() : ''; }).filter(Boolean));
    const waits = await s.page.evaluate(k => JSON.parse(localStorage.getItem(k) || '[]').map(x => x.path), KEY + email);
    const ok = w.length > 0 && w.every(x => /this can only be changed once you’re back online/.test(x)) && !waits.length;
    check(ok, what + ': it needs a signal, and that is all it says' + (ok ? '' : ' (' + (w.join(' | ') || 'nothing said') + (waits.length ? '; waiting: ' + waits.join(' ') : '') + ')'));
  };
  const church = () => { const d = seedDocs(), st = d['settings/church']; st.modules = Object.assign({}, st.modules, { leave: true, messages: true }); return d; };
  const next = d => Object.keys(d).filter(k => k.startsWith('services/') && d[k].date > today).sort((a, b) => d[a].date < d[b].date ? -1 : 1).map(k => k.slice(9));

  for (const [who, email] of [['Sipho – Roster coordinator', 'sipho.dlamini@example.com'], ['Linda – Administrator', 'linda.pillay@example.com']]) {
    console.log('With no signal, the last words on the roster (' + who + '):');
    const seed = church(), sv = seed['assignments/kTim'].serviceId; seed['assignments/kTim'].status = 'accepted';
    const s = await session(email, seed); await s.go('rosters'); await off(s, true);
    await says(s, email, 'add someone', () => act(s, 'rosters:pick', { s: sv, p: 'sound', person: 'p15' }));
    await says(s, email, 'change who serves', () => act(s, 'rosters:pick', { s: sv, p: 'door', person: 'p15', r: 'kTim' }));
    await says(s, email, 'take someone off', async () => { await act(s, 'rosters:slot', { id: 'kTim' }); const b = '#modal [data-act="rosters:remove"]'; await s.page.click(b); await s.page.click(b); });
    await says(s, email, 'answer for someone', () => act(s, 'rosters:status', { id: 'kTim', s: 'declined' }));
    check(await s.page.evaluate(() => { const a = Store.get('assignments', 'kTim'); return a.personId === 'p14' && a.status === 'accepted'; }), '…and Tim is still on the roster, as he answered');
    await act(s, 'rosters:autofill'); await s.page.waitForSelector('[data-act="rosters:keep"]');
    await says(s, email, 'Keep the suggestions', () => s.page.click('[data-act="rosters:keep"]'));
    await off(s, false); await finish(s);
  }

  console.log('With no signal, the last words on My department (Tim, who leads Technical):');
  const TIM = 'tim.jacobs@example.com';
  let seed = church(), sv = next(seed)[2], ym = seed['services/' + sv].date.slice(0, 7), s;
  const ahead = (d => { d.setMonth(d.getMonth() + 1, 1); return d.toISOString().slice(0, 7); })(new Date(ym + '-01T12:00:00Z'));   // the month after: a draft, with places to fill
  seed['services/svAhead'] = { date: ahead + '-15', time: '08:00', slot: '08:00', name: '8am service' };
  seed['rosterConfig/main'] = { draftsOn: true }; seed['rosterPeriods/' + ym] = { state: 'published', teams: {} }; seed['rosterPeriods/' + ahead] = { state: 'draft', teams: {} }; seed['rosterConfig/leaders'] = { by: { tech: 'p14' } };
  seed['teams/tech'] = Object.assign({}, seed['teams/tech'], { rosteredBy: 'leaders', leaderIds: ['p14'] });
  seed['teamPools/tech'] = { people: [{ id: 'p14', n: 'Tim J.' }, { id: 'p20', n: 'Kavi G.' }], away: [], groups: [], skills: [['p14', 'sound'], ['p20', 'sound'], ['p20', 'proj']].map(x => ({ id: 'k' + x.join(''), personId: x[0], positionId: x[1], frequency: 'weekly', times: [] })) };
  seed['assignments/kLed'] = { serviceId: sv, positionId: 'sound', personId: 'p20', status: 'pending', state: 'published', teamId: 'tech', periodId: ym, source: 'manual' };
  s = await session(TIM, seed); await s.go('rosters/team/tech'); await off(s, true);
  await says(s, TIM, 'a leader adds someone', () => act(s, 'rosters:lpickgo', { id: 'tech', s: sv, p: 'proj', person: 'p20' }));
  await says(s, TIM, 'a leader takes someone off', () => act(s, 'rosters:lremove', { id: 'kLed' }));
  await s.page.waitForSelector('main [data-act="rosters:lfill"]'); await s.page.click('main [data-act="rosters:lfill"]');
  await says(s, TIM, 'a leader keeps the suggestions', () => s.page.click('main [data-act="rosters:lkeep"]'));
  check(await s.page.evaluate(() => !!Store.get('assignments', 'kLed')), '…and nobody was taken off');
  await off(s, false); await finish(s);

  console.log('With no signal, the last words in Leave’s settings (Linda – Administrator):');
  const LI = 'linda.pillay@example.com'; seed = church();
  s = await session(LI, seed); await s.go('leave/settings/general'); await s.page.waitForSelector('#ls-prorata'); const conf = JSON.stringify((await s.docsNow())['leave/config']);
  const lv = () => s.page.evaluate(() => JSON.stringify([Store.leave().settings, Store.leave().rules, Store.leave().terms, Store.leave().types, Store.leave().levels, Store.leave().holidays, Store.leave().adjustments || []]));
  await off(s, true); const before = await lv();
  const openRow = async k => { await s.go('leave/settings/' + k); await s.page.waitForSelector('#lv-sec-' + k); };   // each section is a page of its own
  await says(s, LI, 'a tick that saves by itself', () => s.page.click('#ls-prorata'));
  check(await s.page.evaluate(() => document.getElementById('ls-prorata').checked) === !/^false$/i.test(String(seed['leave/config'].settings.ProRata)) && !(await s.page.$('.just-saved')), '…the tick goes back to what is saved, and nothing lights up as saved');
  await openRow('cats'); await says(s, LI, 'a number typed for a category', async () => { await s.page.fill('.ls-ent', '7'); await s.page.waitForTimeout(1100); });
  await openRow('kinds'); await says(s, LI, 'the name of a kind of leave', async () => { await s.page.fill('.ls-tname', 'Changed offline'); await s.page.waitForTimeout(1100); });
  await openRow('terms'); await says(s, LI, 'the school terms', () => act(s, 'leave:saveterms'));
  await act(s, 'leave:copyterms', { y: seed['leave/config'].terms[0].start.slice(0, 4) }); const copied = await s.page.$$eval('#ls-review .ls-term', l => l.length);
  await says(s, LI, 'the copied terms', () => s.page.evaluate(() => document.querySelector('#ls-review [data-act="leave:saveterms"]').click()));
  check(copied > 0 && await s.page.$$eval('#ls-review .ls-term', l => l.length) === copied, '…which stay on the page, to be saved later');
  await says(s, LI, 'a term taken out', () => s.page.evaluate(() => document.querySelector('#ls-terms [data-act="leave:delterm"]').click()));
  await openRow('rules'); await says(s, LI, 'the cover rules', () => act(s, 'leave:saverules'));
  for (const p of ['sunday', 'blank']) await says(s, LI, 'a new cover rule (' + p + ')', () => act(s, 'leave:addrule', { preset: p }));
  await says(s, LI, 'a cover rule removed', () => act(s, 'leave:delrule', { i: '0' }));
  await openRow('cats'); s.page.once('dialog', d => d.accept('Youth Worker')); await says(s, LI, 'a new category', () => act(s, 'leave:addlevel'));
  await openRow('kinds'); await says(s, LI, 'a new kind of leave', async () => { await act(s, 'leave:addtype'); await s.page.fill('#nt-n', 'Study Leave'); await s.page.click('#modal [data-act="leave:savetype"]'); });
  await openRow('hols'); await says(s, LI, 'a day the church is closed', async () => { await s.page.fill('#ls-hd', later(50)); await s.page.fill('#ls-hn', 'Made-up day'); await s.page.click('[data-act="leave:addhol"]'); });
  await says(s, LI, 'public holidays', () => act(s, 'leave:addsa', { y: '2040' }));
  await says(s, LI, 'a public holiday removed', () => act(s, 'leave:delhol', { date: seed['leave/config'].holidays[0].date }));
  for (const x of ['weeklydone', 'reminddone']) await says(s, LI, 'an email marked as sent (' + x + ')', () => act(s, 'leave:' + x));
  await s.go('leave/approvals'); await s.page.waitForSelector('#si-who', { state: 'attached' });
  await says(s, LI, 'a stand-in approver', async () => { await s.page.evaluate(([a, b]) => { const g = i => document.getElementById(i); g('si-who').value = [...g('si-who').options].map(o => o.value).filter(Boolean)[0]; g('si-from').value = a; g('si-to').value = b; }, [later(1), later(9)]); await act(s, 'leave:standin'); });
  await s.go('leave/staff/p02'); await s.page.waitForSelector('#adj-d', { state: 'attached' });
  await says(s, LI, 'an adjustment', async () => { await s.page.evaluate(() => { document.getElementById('adj-d').value = '2'; }); await s.page.evaluate(() => document.querySelector('[data-act="leave:addadj"]').click()); });
  check(await lv() === before, 'the settings on her screen are as they were');
  await off(s, false); await s.settle();
  check(JSON.stringify((await s.docsNow())['leave/config']) === conf, '…and in the database too, once she is back online');
  await finish(s);
}

/** Another tab of the same browser, signed in as the same person: a page of its own, with a made-up database of its own. */
async function anotherTab({ BASE, fake }, s, email, docs) {
  const page = await s.page.context().newPage();
  page.on('pageerror', e => s.errs.push('second tab: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !m.text().includes('ERR_FAILED')) s.errs.push('second tab: ' + m.text()); });
  await page.route(u => !u.href.startsWith('http://127.0.0.1'), r => r.abort());
  await page.addInitScript(([src, seed, mail]) => {
    window.CHURCH_HUB_FIREBASE = { apiKey: 'test-only', projectId: 'demo-church-hub', authDomain: 'localhost', appId: 'test', googleWebClientId: '' };
    (0, eval)(src); window.__fake.seed(seed); window.__fake.setUser({ email: mail, emailVerified: true });
  }, [fake, docs, email]);
  await page.goto(BASE); await page.waitForSelector('.app', { timeout: 15000 });
  return page;
}

/** Two tabs on a device so slow that one tab sees what the other has kept only much later than the 50 to 150 ms it waits before it looks again
 *  (the Architect's third read of step O1, finding A). Each page's own changes show at once; the other's only when the test has waited long enough. */
async function slowTabs(ctx) {
  const { check, seedDocs, session } = ctx, tab = (s, email, docs) => anotherTab(ctx, s, email, docs), TH = 'thandi.mokoena@example.com', KEY = 'church_hub_waiting:demo-church-hub:' + TH;
  const sees = (page, fn, arg, ms) => page.waitForFunction(fn, arg, { timeout: ms || 10000, polling: 50 }).then(() => true, () => false);
  const wrote = async (pages, re) => { let n = 0; for (const p of pages) n += await p.evaluate(r => window.__fake.writes.filter(w => w.some(x => new RegExp(r).test(x))).length, re); return n; };
  const day = new Date().toISOString().slice(0, 10);
  const church = () => { const d = seedDocs(), st = d['settings/church']; st.modules = Object.assign({}, st.modules, { petty: true, visits: true }); st.seniorPastorId = 'p02'; return d; };
  const offline = async (s, on, pages) => { if (on) for (const p of pages) await p.waitForLoadState('networkidle'); await s.page.context().setOffline(on); for (const p of pages) await sees(p, o => Store.offline() === o, on); };
  const spend = (p, id) => p.evaluate(([i, d]) => Store.pettySave({ id: i, tin: 'pt1', type: 'spend', kind: 'cash', taken: 1000, amount: 0, what: 'Milk ' + i, category: '', date: d, by: 'p02', status: 'cash-out', keeperOk: '', secondOk: '', note: '', step: 0 })
    .then(() => Store.visitSave({ pid: 'p19', day: d, kind: 'visit', where: 'home' }, null, null)), [id, day]);
  // For ms from the first look after the signal returns, a page sees the list as it was then, with its own changes
  const slow = (p, ms) => p.evaluate(([key, wait]) => {
    const P = Storage.prototype, get = P.getItem, set = P.setItem, del = P.removeItem; let mine, till = 0;
    const own = k => {
      if (k !== key || !navigator.onLine) return false;
      if (!till) { till = Date.now() + wait; setTimeout(() => window.dispatchEvent(new StorageEvent('storage', { key })), wait + 50); }   // the news of the other tab comes as late as the list itself
      return till > Date.now();
    };
    mine = get.call(localStorage, key);
    P.getItem = function (k) { return own(k) ? mine : get.call(this, k); };
    P.setItem = function (k, v) { if (k === key) mine = v; return set.call(this, k, v); };
    P.removeItem = function (k) { if (k === key) mine = null; return del.call(this, k); };
    window.__quick = () => Object.assign(P, { getItem: get, setItem: set, removeItem: del });
  }, [KEY, ms]);
  const nothingWrong = async (s, pages) => {
    const no = [].concat(...await Promise.all(pages.map(p => p.evaluate(() => window.__fake.denied))));
    check(no.length === 0 && s.errs.length === 0, 'nothing refused, no errors' + (no.concat(s.errs).length ? ': ' + no.concat(s.errs).slice(0, 3).join(' | ') : ''));
  };

  console.log('Two tabs on a slow device: a spend and a visit are still sent once (Thandi – pastor)');
  let seed = church(), s = await session(TH, seed), a = s.page, b = await tab(s, TH, seed);
  await offline(s, true, [a, b]);
  const visit = await spend(a, 'peSlow');
  await sees(b, () => Store.waiting().length === 2);
  await slow(a, 1200); await slow(b, 1200);
  await offline(s, false, [a, b]);
  check(await sees(a, k => !localStorage.getItem(k) && !Store.waiting().length, KEY, 15000) && await sees(b, () => !Store.waiting().length, null, 15000), 'the signal returns, each tab blind to the other for a moment: nothing is left waiting');
  await a.waitForTimeout(2500);
  const one = await wrote([a, b], '^pettyEntries/peSlow$'), two = await wrote([a, b], '^visits/' + visit + '$');
  check(one === 1 && two === 1, 'the spend and the visit were each written exactly once (' + one + ', ' + two + ')');
  for (const p of [a, b]) await p.evaluate(() => window.__quick());

  // The lock is let go of again: the same tab, and the other one, can send the next change
  await offline(s, true, [a, b]); await spend(b, 'peNext'); await sees(a, () => Store.waiting().length === 2); await offline(s, false, [a, b]);
  check(await sees(a, k => !localStorage.getItem(k), KEY, 15000), 'the next changes are sent as usual');
  await a.waitForTimeout(1500);
  check(await wrote([a, b], '^pettyEntries/peNext$') === 1, '…once');

  // A tab that is frozen with the lock in its hand, and will never let go: the change is held back for a while, never for ever
  const c = await s.page.context().newPage(); await c.route(u => !u.href.startsWith('http://127.0.0.1'), r => r.abort()); await c.goto(ctx.BASE.replace('index.html', 'js/version.js'));
  await offline(s, true, [a, b]); await spend(a, 'peHeld'); await sees(b, () => Store.waiting().length === 2);
  const names = (await a.evaluate(() => Store.waiting().map(x => x.path))).map(p => KEY + ':' + p);
  await c.evaluate(l => Promise.all(l.map(n => new Promise(got => { navigator.locks.request(n, () => { got(); return new Promise(() => {}); }).catch(() => {}); }))), names);
  for (const p of [a, b]) await p.evaluate(() => { Offline.CLAIM_MS = 4000; });   // the minute, shortened
  await offline(s, false, [a, b]); await a.waitForTimeout(3500);
  check(await wrote([a, b], '^pettyEntries/peHeld$') === 0, 'another tab holds the lock: the change is left to it');
  check(await sees(a, k => !localStorage.getItem(k), KEY, 25000), '…but not for ever: it is taken over');
  await a.waitForTimeout(1500);
  check(await wrote([a, b], '^pettyEntries/peHeld$') === 1, '…and sent once');
  await c.close(); await nothingWrong(s, [a, b]); await s.close();

  console.log('Two tabs in a browser without such a lock, or where asking for it fails or is never answered');
  for (const [what, locks] of [['none', 'undefined'], ['one that fails', '{ request: () => Promise.reject(new Error("not here")) }'], ['one that never answers', '{ request: () => new Promise(() => {}) }']]) {
    seed = church(); s = await session(TH, seed); a = s.page; b = await tab(s, TH, seed);
    for (const p of [a, b]) await p.evaluate(x => Object.defineProperty(navigator, 'locks', { configurable: true, value: (0, eval)('(' + x + ')') }), locks);
    await offline(s, true, [a, b]); await spend(a, 'peNone'); await sees(b, () => Store.waiting().length === 2); await offline(s, false, [a, b]);
    check(await sees(a, k => !localStorage.getItem(k), KEY, 20000) && await wrote([a, b], '^pettyEntries/peNone$') >= 1, 'a lock: ' + what + ' – the change is sent all the same, by the claim');
    await nothingWrong(s, [a, b]); await s.close();
  }
}

/** A tab that has not seen yet that a change was sent writes the list back as it last saw it, that change and all, and without the claim of the
 *  tab that sent it (the Architect's read of step O2, finding 1; slowTabs meets it by chance, this one every time). It must not be sent again by
 *  either tab – and a change the person makes afterwards, even one that says the same, is never taken for it. */
async function writtenBack(ctx) {
  const { check, seedDocs, session } = ctx, TH = 'thandi.mokoena@example.com', KEY = 'church_hub_waiting:demo-church-hub:' + TH;
  const sees = (page, fn, arg, ms) => page.waitForFunction(fn, arg, { timeout: ms || 10000, polling: 50 }).then(() => true, () => false);
  const wrote = async (pages, re) => { let n = 0; for (const p of pages) n += await p.evaluate(r => window.__fake.writes.filter(w => w.some(x => new RegExp(r).test(x))).length, re); return n; };
  const offline = async (s, on, pages) => { if (on) for (const p of pages) await p.waitForLoadState('networkidle'); await s.page.context().setOffline(on); for (const p of pages) await sees(p, o => Store.offline() === o, on); };
  const day = new Date().toISOString().slice(0, 10);
  const empty = k => !localStorage.getItem(k) && !Store.waiting().length;
  const away = (p, note) => p.evaluate(n => { Store.put('blockouts', { id: 'bAgain', personId: 'p02', from: '2032-03-01', to: '2032-03-02', note: n }); }, note);
  // The list as it was while the change waited, written back by a page; then every page tries to send
  const back = async (p, list, pages) => {
    await p.evaluate(([k, l]) => localStorage.setItem(k, l), [KEY, list]);
    for (const x of pages) await x.evaluate(() => window.dispatchEvent(new Event('online')));
    for (const x of pages) await sees(x, empty, KEY, 6000);
    await p.waitForTimeout(3500);
  };
  for (const [what, gone] of [['', ''], [', in a browser that has no word between tabs', 'BroadcastChannel'], [', in one that has no lock between tabs either', 'BroadcastChannel locks']]) {
    console.log('A sent change written back by another tab' + what + ' (Thandi – pastor)');
    const seed = seedDocs(), st = seed['settings/church']; st.modules = Object.assign({}, st.modules, { petty: true, visits: true }); st.seniorPastorId = 'p02';
    const s = await session(TH, seed), a = s.page;
    if (gone) await a.context().addInitScript(g => { if (/Broad/.test(g)) window.BroadcastChannel = undefined; if (/locks/.test(g)) Object.defineProperty(navigator, 'locks', { configurable: true, value: undefined }); }, gone);
    if (gone) { await a.reload(); await a.waitForSelector('.app', { timeout: 15000 }); }
    const b = await anotherTab(ctx, s, TH, seed);
    await offline(s, true, [a, b]);
    const visit = await a.evaluate(d => Store.pettySave({ id: 'peBack', tin: 'pt1', type: 'spend', kind: 'cash', taken: 1000, amount: 0, what: 'Milk', category: '', date: d, by: 'p02', status: 'cash-out', keeperOk: '', secondOk: '', note: '', step: 0 })
      .then(() => Store.visitSave({ pid: 'p19', day: d, kind: 'visit', where: 'home' }, null, null)), day);
    await away(a, 'Same words'); await sees(b, () => Store.waiting().length === 3);
    const list = await a.evaluate(k => localStorage.getItem(k), KEY), all = '^(pettyEntries/peBack|visits/' + visit + '|blockouts/bAgain)$';
    await b.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); });   // the other tab is behind this one: it sends 1.5 seconds later
    await offline(s, false, [a, b]);
    check(await sees(a, empty, KEY, 15000) && await sees(b, empty, KEY) && await wrote([a], all) === 3, 'the spend, the visit and the away date are sent by the tab she is looking at');
    await back(b, list, [a, b]);
    check(await a.evaluate(empty, KEY) && await b.evaluate(empty, KEY), 'the list comes back as it was before: nothing is left waiting, and nothing “couldn’t be sent”');
    check(await wrote([a, b], all) === 3, '…and nothing was sent again (' + await wrote([a, b], all) + ' of 3)');
    // The same words again, after other words in between: a change of its own
    await away(a, 'Other words'); await offline(s, true, [a, b]); await away(a, 'Same words');
    check(await a.evaluate(k => JSON.parse(localStorage.getItem(k) || '[]').length, KEY) === 1, 'the same change made again waits like any other');
    await offline(s, false, [a, b]); await sees(a, empty, KEY, 15000); await a.waitForTimeout(300);
    check((await wrote([a, b], '^blockouts/bAgain$')) === 3 && (await s.docsNow())['blockouts/bAgain'].note === 'Same words', '…and is sent, not taken for the one from before');
    if (!gone) {
      await a.close();
      await back(b, list, [b]);
      check(await b.evaluate(empty, KEY) && await wrote([b], all) === 0, 'the tab that sent it is closed: the other one knows it too, and doesn’t send it');
      await away(b, 'Other words'); await offline(s, true, [b]); await away(b, 'Same words'); await offline(s, false, [b]);
      check(await sees(b, empty, KEY, 15000) && await b.evaluate(() => window.__fake.docs['blockouts/bAgain'].note) === 'Same words', '…but sends the same change when it is made again there');
    }
    const no = [].concat(...await Promise.all((gone ? [a, b] : [b]).map(p => p.evaluate(() => window.__fake.denied))));
    check(!no.length && !s.errs.length, 'nothing refused, no errors' + (no.concat(s.errs).length ? ': ' + no.concat(s.errs).slice(0, 3).join(' | ') : ''));
    await s.close();
  }
}

/** Step O3b: with no signal an Administrator or a Pastor notes a correction of someone else's contact details; back online one tap runs the ordinary save. */
async function noted(ctx) {
  const { check, finish, seedDocs, session } = ctx, TH = 'thandi.mokoena@example.com', NOTES = 'church_hub_contact:demo-church-hub:';
  const sees = (p, fn, arg) => p.waitForFunction(fn, arg, { timeout: 10000, polling: 50 }).then(() => true, () => false);
  const off = async (s, on) => { if (on) { await s.settle(); await s.page.waitForLoadState('networkidle'); } await s.page.context().setOffline(on); await sees(s.page, o => Store.offline() === o, on); };
  const held = s => s.page.evaluate(k => Object.keys(localStorage).filter(x => x.startsWith(k)).map(x => localStorage.getItem(x)).join(''), NOTES);
  const toast = (s, words) => sees(s.page, w => ((document.querySelector('#toast.show') || {}).textContent || '').includes(w), words);
  const main = s => s.page.textContent('#main');
  // What a save or a read did since mark(): records written (the usage count and the audit log apart), audit lines, versions, reads counted
  const mark = s => s.page.evaluate(() => { const D = window.__fake.docs; window.__m = { w: window.__fake.writes.length, a: Object.keys(D).filter(k => k.startsWith('audit/')), r: Object.assign({}, Store.stats().reads.by), g: (window.__fake.serverGets['people/p20'] || 0) + (window.__fake.serverGets['details/p20'] || 0) }; });
  const since = s => s.page.evaluate(() => {
    const F = window.__fake, all = [].concat(...F.writes.slice(window.__m.w)).filter(p => !p.startsWith('appUse/')), r = Store.stats().reads.by;
    return { all, records: all.filter(p => !/^(audit|history)\//.test(p)).sort(), versions: all.filter(p => p.startsWith('history/')).length,
      audit: Object.keys(F.docs).filter(k => k.startsWith('audit/') && !window.__m.a.includes(k)).map(k => F.docs[k].action).filter(x => !/^Viewed /.test(x)), server: (F.serverGets['people/p20'] || 0) + (F.serverGets['details/p20'] || 0) - window.__m.g, people: (r.people || 0) - (window.__m.r.people || 0), details: (r.details || 0) - (window.__m.r.details || 0) };
  });
  const db = (s, path, boxes, tell) => s.page.evaluate(([p, b, t]) => { if (b) Object.assign(window.__fake.docs[p], b); else delete window.__fake.docs[p]; if (t) window.__fake.redeliver(); }, [path, boxes, tell]);
  const open = async (s, id) => { await s.go('people/p/' + id); await s.page.click('.edit-main[data-id="' + id + '"]'); };
  /** Notes these boxes about someone with no signal, through the buttons. */
  const note = async (s, id, boxes) => { await open(s, id); await s.page.waitForSelector('#cn-f'); for (const b in boxes) await s.page.fill('#cn-' + b, boxes[b]); await s.page.click('[data-act="people:cnkeep"]'); await sees(s.page, () => !document.getElementById('cn-f')); };
  const tap = (s, where) => s.page.click((where || '.cn-row') + ' [data-act="people:cnsave"]');
  const gone = s => sees(s.page, k => !Object.keys(localStorage).some(x => x.startsWith(k)), NOTES);
  const seed = () => {
    const d = seedDocs();
    d['details/p20'] = Object.assign({}, d['details/p20'], { address: { street: '1 Old Road', street2: '', city: 'Howick', postcode: '3290', province: 'KwaZulu-Natal', country: 'South Africa', lat: -29.4833, lng: 30.2333 } });
    d['people/p20'].mobile = '082 555 0100';
    d['settings/church'].seeOthers = Object.assign({}, d['settings/church'].seeOthers, { member: ['mobile', 'address'] });
    d['careGroups/cgN'] = { name: 'Made-up group', leaderIds: ['p17'], memberIds: ['p17', 'p20'], names: { p17: 'Megan Smith', p20: 'Kavi Govender' } };
    d['careGroups/cgN/share/p20'] = { firstName: 'Kavi', lastName: 'Govender', ok: true, mobile: '082 555 0100' };
    Object.keys(d).filter(k => k.startsWith('consents/') && d[k].personId === 'p20' && d[k].purpose === 'Church directory').forEach(k => delete d[k]);
    d['consents/cN'] = { personId: 'p20', purpose: 'Church directory', given: true, date: '2026-01-01', method: 'Made up' };
    d['consents/cG'] = { personId: 'p20', purpose: 'Care group', given: true, date: '2026-01-01', method: 'Made up' };
    return d;
  };

  console.log('No signal: a correction noted, and saved with one tap (Thandi – pastor):');
  let s = await session(TH, seed()), r, t; await s.atRest();
  await off(s, true); await mark(s);
  await open(s, 'p20');
  check(await sees(s.page, () => !!document.getElementById('cn-f')) && !(await s.page.$('#pf')), 'Edit details on someone else opens the small window, not the edit window');
  t = await s.page.textContent('#modal');
  check(/Note a correction for Kavi Govender/.test(t) && /There is no signal/.test(t) && (await s.page.$$('#cn-f input')).length === 6, '…with six boxes, and says that nothing is saved yet');
  await s.page.click('[data-act="people:cnkeep"]');
  check(await sees(s.page, () => !document.getElementById('cn-f')) && !(await held(s)), 'nothing changed: it closes and keeps nothing');
  await open(s, 'p20'); await s.page.fill('#cn-mobile', 'none'); await s.page.click('[data-act="people:cnkeep"]');
  check(/doesn’t look right/.test(await s.page.textContent('#cn-err')) && !(await held(s)), 'a mobile number with no digits is asked again');
  await s.page.fill('#cn-mobile', '083 555 0199'); await s.page.click('[data-act="people:cnkeep"]');
  check(await toast(s, 'Noted on this phone. Not saved yet.'), 'kept: “Noted on this phone. Not saved yet.”');
  check(/082 555 0100/.test(await s.page.textContent('dl.kv')) && !/083 555 0199/.test(await s.page.textContent('dl.kv')) && await s.page.evaluate(() => Store.get('people', 'p20').mobile) === '082 555 0100', 'People still shows the old number');
  check(/082 555 0100 → 083 555 0199/.test(await s.page.textContent('.cn-row')) && !(await s.page.$('[data-act="people:cnsave"]')), '…with the note on their page, and no Save');
  await s.go('home'); check(/082 555 0100 → 083 555 0199/.test(await s.page.textContent('.cn-row')) && /when you are back online/.test(await s.page.textContent('.cn-row')), 'and on Home');
  check(JSON.stringify(Object.keys(JSON.parse(await held(s))[0]).sort()) === '["at","boxes","id","was"]' && !/Kavi|Govender/.test(await held(s)), 'what is kept: whose record, when, and the boxes – no name');
  r = await since(s);
  check(!r.records.length && !r.versions && !r.audit.length && !r.people && !r.details && await s.page.evaluate(() => !Store.waiting().length && !Object.keys(localStorage).some(k => k.startsWith('church_hub_waiting:'))), 'nothing on the waiting list, no write, no audit line, no version, no read' + (r.records.concat(r.audit).length ? ': ' + r.records.concat(r.audit).join(' ') : ''));
  await s.page.click('.cn-row [data-act="people:cnedit"]'); check(await s.page.inputValue('#cn-mobile') === '083 555 0199', 'Change opens it with what was typed'); await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
  // Signing out would forget it
  await s.page.evaluate(() => { const b = document.createElement('button'); b.dataset.act = 'hub:signout'; document.getElementById('main').appendChild(b); b.click(); });
  t = await s.page.textContent('#modal'); check(/1 correction you noted with no signal hasn’t been saved yet/.test(t) && !/Kavi|0199/.test(t), 'signing out warns, with a count only'); await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
  await off(s, false); await s.settle();
  check(await sees(s.page, () => /Save Kavi Govender’s new mobile number\?/.test((document.querySelector('.cn-row') || {}).textContent || '')), 'back online, Home asks');
  await s.page.waitForTimeout(2500); r = await since(s);
  check(!r.records.length && !r.audit.length && !!(await held(s)), 'and saves nothing by itself' + (r.records.length ? ': ' + r.records.join(' ') : ''));
  await mark(s); await tap(s);
  check(await toast(s, 'Saved') && await gone(s), 'Save: saved, and the note is gone'); await s.settle();
  r = await since(s); const d = await s.docsNow(); console.log('    one tap: reads people ' + r.people + ', details ' + r.details + '; writes ' + r.all.map(p => p.replace(/^(history|audit)\/.*/, '$1')).join(' '));
  check(r.server === 2, 'two records asked of the database: the card and the private part (' + r.server + ')');
  check(d['people/p20'].mobile === '083 555 0199' && d['directory/p20'].mobile === '083 555 0199' && d['careGroups/cgN/share/p20'].mobile === '083 555 0199', 'the number is in the database, in the directory and on the group card (' + [d['people/p20'].mobile, d['directory/p20'].mobile, d['careGroups/cgN/share/p20'].mobile].join(', ') + ')');
  check(r.records.every(p => /^(people|details|directory|names|pickNames|contacts)\/p20$|^careGroups\/cgN\/share\/p20$/.test(p)) && r.versions === 1 && r.audit.join() === 'Updated details of Kavi Govender', 'what the ordinary save writes, one version and one audit line, and no more (' + r.records.join(' ') + ')');
  check(!(await s.page.$('.cn-row')), 'Home no longer asks');

  // Mobile and address in one note; the map spot of the old address
  await off(s, true); await note(s, 'p20', { mobile: '083 555 0200', street: '2 New Road', city: 'Hilton' }); await note(s, 'p20', { mobile: '083 555 0201' });
  t = JSON.parse(await held(s)); check(t.length === 1 && t[0].boxes.mobile === '083 555 0201' && t[0].was.mobile === '083 555 0199' && t[0].boxes.street === '2 New Road', 'a second note takes the place of the first, and goes on from what that one started from');
  await off(s, false); await s.go('home'); await sees(s.page, () => !!document.querySelector('[data-act="people:cnsave"]'));
  check(/new details\?/.test(await s.page.textContent('.cn-row')) && /map spot of the old address will be taken off/.test(await s.page.textContent('.cn-row')), 'more than one box: “new details?”, and that the map spot goes');
  await mark(s); await tap(s); check(await toast(s, 'map spot of the old address was taken off') && await gone(s), 'one tap saves both'); await s.settle();
  r = await since(s); t = (await s.docsNow())['details/p20'].address;
  check(t.street === '2 New Road' && t.city === 'Hilton' && t.postcode === '3290' && t.province === 'KwaZulu-Natal' && !('lat' in t) && r.versions === 1 && r.audit.length === 1, 'one ordinary save; the other address boxes stay');

  // The office changed the number meanwhile
  const again = async (typed) => { await off(s, true); await note(s, 'p20', { mobile: typed }); await off(s, false); };
  await again('083 555 0301'); await db(s, 'people/p20', { mobile: '084 555 0001' }, true); await sees(s.page, () => Store.get('people', 'p20').mobile === '084 555 0001');
  await mark(s); await tap(s); await s.page.waitForSelector('#cn-ask'); t = await s.page.textContent('#modal');
  check(/changed while you had no signal/.test(t) && /Keep 084 555 0001/.test(t) && /Use 083 555 0301/.test(t), 'changed meanwhile: both values are shown');
  await s.page.click('#cn-ask [data-v="keep"]'); await tap(s, '#modal'); check(await toast(s, 'Nothing was changed.') && await gone(s), 'Keep: “Nothing was changed.”, and the note goes');
  await s.settle(); r = await since(s); check(!r.records.length && !r.audit.length && (await s.docsNow())['people/p20'].mobile === '084 555 0001', '…and nothing is written');
  await again('083 555 0302'); await db(s, 'people/p20', { mobile: '084 555 0002' }, true); await sees(s.page, () => Store.get('people', 'p20').mobile === '084 555 0002');
  await tap(s); await s.page.waitForSelector('#cn-ask'); await s.page.click('#cn-ask [data-v="use"]');
  await db(s, 'people/p20', { mobile: '084 555 0003' }, true); await sees(s.page, () => Store.get('people', 'p20').mobile === '084 555 0003'); await tap(s, '#modal');
  check(await sees(s.page, () => /Keep 084 555 0003/.test(document.getElementById('modal').textContent)) && !(await s.page.$('#cn-ask .pchip.on')) && !!(await held(s)), 'changed once more before the choice was saved: asked again, with the newest value');
  await s.page.click('#cn-ask [data-v="use"]'); await tap(s, '#modal');
  check(await gone(s) && (await s.docsNow())['people/p20'].mobile === '083 555 0302', 'Use: written');
  await s.page.evaluate(() => { window.__fake.docs['details/p20'].mobileUnknown = true; window.__fake.docs['people/p20'].mobile = ''; window.__fake.redeliver(); }); await sees(s.page, () => Store.get('people', 'p20').mobileUnknown === true);
  await again('083 555 0302'); await sees(s.page, () => !!document.querySelector('.cn-row [data-act="people:cnsave"]')); await tap(s); await gone(s); t = await s.docsNow();
  check(t['people/p20'].mobile === '083 555 0302' && !('mobileUnknown' in t['details/p20']), 'someone marked “Mobile not known”: the number is saved, and the mark goes');
  await again('083 555 0303'); await db(s, 'people/p20', { mobile: '083 555 0303' }, true); await sees(s.page, () => Store.get('people', 'p20').mobile === '083 555 0303');
  await mark(s); await tap(s); check(await toast(s, 'Already up to date.') && await gone(s), 'another Pastor saved the same number first: already up to date'); await s.settle(); r = await since(s); check(!r.records.length && r.people === 1 && r.details === 1, '…nothing written, and two reads counted');

  // This device's copy is behind the database: never saved over it
  await again('083 555 0304'); await db(s, 'people/p20', { category: 'Attender' }); await mark(s); await tap(s);
  check(await toast(s, 'still catching up') && !(await since(s)).records.length && !!(await held(s)), 'this phone’s copy is behind: “still catching up”, nothing written, the note kept');
  await s.page.evaluate(() => window.__fake.redeliver()); await sees(s.page, () => Store.get('people', 'p20').category === 'Attender');
  // The database refuses, and the signal goes at the tap
  await s.page.evaluate(() => { window.__fake.failWrite = /^people\/p20$/; }); await tap(s);
  await s.page.waitForTimeout(800); check(!!(await held(s)) && (await s.docsNow())['people/p20'].mobile === '083 555 0303', 'the save is refused by the database: the note stays');
  await s.page.evaluate(() => { window.__fake.failWrite = null; }); s.errs.length = 0; await s.settle();
  await mark(s); await off(s, true);
  r = await s.page.evaluate(() => Store.contactNoteSave('p20', {}).then(x => JSON.stringify(x))); check(r === '{"no":true}' && !!(await held(s)) && !(await since(s)).people, 'the signal goes again at the tap: refused, the note kept, no read');
  await off(s, false);
  // Marked as left meanwhile: the choice stays theirs, and only the boxes are written
  await db(s, 'people/p20', { active: false }, true); await sees(s.page, () => Store.get('people', 'p20').active === false); await s.go('home'); await s.go('people/p/p20');
  check(/has since been marked as left/.test(await s.page.textContent('.cn-row')) && !!(await s.page.$('.cn-row [data-act="people:cndrop"]')), 'marked as left meanwhile: the row says so');
  await tap(s); check(await gone(s), '…Save still works'); await s.settle(); t = (await s.docsNow())['people/p20']; check(t.mobile === '083 555 0304' && t.active === false && t.category === 'Attender', '…and they stay marked as left');
  await db(s, 'people/p20', { active: true }, true); await sees(s.page, () => Store.get('people', 'p20').active === true);
  // Merged, died, deleted, found out only when the record is read
  await again('083 555 0305'); await db(s, 'details/p20', { mergedInto: 'p21' }); await mark(s); await tap(s); await s.page.waitForSelector('#modal .cn-box');
  check(/joined with another/.test(await s.page.textContent('#modal')) && /083 555 0305/.test(await s.page.textContent('#modal')) && await gone(s) && !(await since(s)).records.length, 'merged: nothing written, the note goes, and what was typed is shown once');
  await s.page.click('#modal .dlg-foot [data-act="hub:close"]'); await s.page.evaluate(() => { delete window.__fake.docs['details/p20'].mergedInto; });
  await again('083 555 0306'); await db(s, 'details/p20', { deceasedAt: '2026-12-01' }); await mark(s); await tap(s);
  check(await sees(s.page, () => /has since died/.test((document.querySelector('.cn-row') || {}).textContent || '')) && !(await s.page.$('.cn-row [data-act="people:cnsave"], .cn-row [data-act="people:cnedit"]')) && !(await since(s)).records.length, 'died: nothing written, and only Throw away is offered');
  await s.page.click('.cn-row [data-act="people:cndrop"]'); check(/Nothing was saved/.test(await s.page.textContent('#modal')) && !!(await held(s)), 'Throw away asks once'); await s.page.click('[data-act="people:cndropyes"]'); check(await gone(s) && !(await s.page.$('.cn-row')), '…and forgets it');
  await s.page.evaluate(() => { delete window.__fake.docs['details/p20'].deceasedAt; });
  await off(s, true); await note(s, 'p21', { mobile: '083 555 0307' }); await off(s, false); await s.page.evaluate(() => { window.__p21 = window.__fake.docs['people/p21']; }); await db(s, 'people/p21', null); await mark(s); await tap(s);
  await s.page.waitForSelector('#modal .dialog'); t = await s.page.textContent('#modal');
  check(/record is no longer there/.test(t) && !/0307|Nkosi/.test(t) && await gone(s) && !(await since(s)).records.length, 'deleted: nothing written, the note goes, and it is said without a value or a name');
  await s.page.click('#modal .dlg-foot [data-act="hub:close"]'); await s.page.evaluate(() => { window.__fake.docs['people/p21'] = window.__p21; });
  // Deleting that person's information on this device
  await off(s, true); await note(s, 'p20', { mobile: '083 555 0308' }); await note(s, 'p21', { mobile: '083 555 0309' }); await off(s, false); await s.settle();
  await s.page.evaluate(() => Store.purge('p20')); t = JSON.parse(await held(s)); check(t.length === 1 && t[0].id === 'p21', 'deleting that person’s information here takes the note about them, and no other'); await s.settle(); s.errs.length = 0;
  // A device with no room keeps nothing, not in memory either
  await s.page.evaluate(k => { const set = Storage.prototype.setItem; window.__set = set; Storage.prototype.setItem = function (n, v) { if (n.startsWith(k)) throw new Error('QuotaExceededError'); return set.call(this, n, v); }; }, NOTES);
  await off(s, true); await open(s, 'p17'); await s.page.fill('#cn-mobile', '083 555 0310'); await s.page.click('[data-act="people:cnkeep"]');
  check(await toast(s, 'no room to keep it') && !!(await s.page.$('#cn-f')) && await s.page.evaluate(() => Store.contactNotes().map(n => n.id).join()) === 'p21', 'no room: said, the window stays, nothing kept in memory'); await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
  await s.page.evaluate(() => { Storage.prototype.setItem = window.__set; }); await off(s, false);
  // 31 days later, at the next opening
  await s.go('help'); await s.page.waitForSelector('main textarea, main input'); await s.settle();   // a page that shows no notes
  await s.page.evaluate(k => { const n = Object.keys(localStorage).find(x => x.startsWith(k)), l = JSON.parse(localStorage.getItem(n)); l[0].at -= 31 * 864e5; localStorage.setItem(n, JSON.stringify(l)); }, NOTES);
  await s.page.reload(); await s.page.waitForSelector('.app'); await s.go('home'); await s.page.waitForSelector('.cn-row'); t = await s.page.textContent('.cn-card');
  check(/1 correction you noted more than 30 days ago was removed without being saved/.test(t) && !/0309|Nkosi/.test(t) && !(await held(s)), '31 days: removed at the next opening, and said without a name or a value');
  await s.page.click('[data-act="people:cnold"]'); check(!(await s.page.$('.cn-row')), '…once');
  // The shared-computer tick, and signing out
  await off(s, true); await note(s, 'p21', { mobile: '083 555 0311' });
  // Another sign-in's notes on the same browser go with the tick too
  await s.page.evaluate(k => { localStorage.setItem(k + 'someone@example.com:p01', '[{"id":"p21","at":1,"boxes":{"mobile":"083"},"was":{}}]'); }, NOTES);
  await off(s, false); await s.page.evaluate(() => Store.setSharedComputer(true)); check(!(await held(s)), 'the shared-computer tick: gone, every sign-in’s');
  await off(s, true); await open(s, 'p21'); check(!(await s.page.$('#cn-f')) && !!(await s.page.$('#pf')) && await s.page.evaluate(() => !Store.contactNoteMay('p21') && !Store.contactNoteKeep('p21', { mobile: '083 555 0312' })) && !(await held(s)), 'on a shared or public computer nothing can be noted');
  await s.page.evaluate(() => Hub.closeModal()); await off(s, false); await s.page.evaluate(() => Store.setSharedComputer(false));
  // Her own details, and those of someone on her sign-in
  await off(s, true); await s.go('people/p/p02'); await s.page.click('.edit-main'); check(!!(await s.page.$('#pf')) && !(await s.page.$('#cn-f')), 'her own details: the edit window, as before'); await s.page.evaluate(() => Hub.closeModal());
  check(await s.page.evaluate(() => { const x = Store.live.session().household; x.push({ personId: 'p29' }); const m = Store.contactNoteMay('p29'); x.pop(); return m === false && Store.contactNoteMay('p29'); }), 'nor for someone who shares her sign-in');
  await note(s, 'p21', { mobile: '083 555 0313' }); await off(s, false); s.errs.length = 0;
  await s.page.evaluate(() => Store.live.signOut()); await s.page.waitForSelector('.signin-card', { timeout: 15000 });
  check(!(await held(s)) && !(await s.page.evaluate(() => JSON.stringify(Object.assign({}, localStorage)).includes('0313'))), 'signing out: nothing of it is left in this browser');
  await s.close();

  console.log('A noted correction, saved in the first moments back online (Thandi – pastor):');
  s = await session(TH, seed()); await s.atRest(); await off(s, true); await note(s, 'p20', { mobile: '083 555 0500' });
  // They said no to the directory while she had no signal, and her phone has not heard: that list is still this device's own copy
  await s.page.evaluate(() => { const F = window.__fake; F.fromCache = /^consents$/; F.redeliver(); F.docs['consents/cN'].withdrawnAt = '2026-12-01'; });
  await off(s, false); await s.go('home'); await s.page.waitForSelector('[data-act="people:cnsave"]'); await mark(s); await tap(s);
  check(await toast(s, 'still catching up') && !(await since(s)).records.length && !!(await held(s)), 'a list the directory is made from has not answered since: “still catching up”, nothing written, the note kept');
  await s.page.evaluate(() => window.__fake.confirm()); await sees(s.page, () => !!Store.get('consents', 'cN').withdrawnAt); await s.settle(); await tap(s);
  check(await gone(s) && (await s.docsNow())['people/p20'].mobile === '083 555 0500' && !(await s.docsNow())['directory/p20'], 'once it has: saved, and the directory follows what they said');
  await s.close();

  console.log('Someone who is no longer an Administrator or a Pastor (Tim – member), with a note from before');
  s = await session('tim.jacobs@example.com', seed()); await s.settle();
  await s.page.evaluate(k => localStorage.setItem(k + 'tim.jacobs@example.com:p14', JSON.stringify([{ id: 'p20', at: Date.now(), boxes: { mobile: '083 555 0600' }, was: { mobile: '082 555 0100' } }])), NOTES);
  await s.go('help'); await s.go('home');
  check(await gone(s) && !(await s.page.$('.cn-row')), 'the next time Home is drawn it is gone from the device, and never shown');
  await s.close();

  console.log('No signal: nobody else can note a correction');
  for (const [who, id] of [['tim.jacobs@example.com', 'a member'], ['sipho.dlamini@example.com', 'a Roster coordinator']]) {
    s = await session(who, seed()); await off(s, true); await s.go('people/p/p20');
    check(await s.page.evaluate(() => !Store.contactNoteMay('p20') && Store.contactNoteKeep('p20', { mobile: '083 555 0400' }) === false && !Store.contactNotes().length) && !(await held(s)) && !(await s.page.$('.cn-row, #cn-f')), id + ': refused, nothing kept');
    await s.close();
  }
  s = await session('linda.pillay@example.com', seed()); await s.atRest(); await off(s, true); await note(s, 'p20', { preferredName: 'Kav' }); await off(s, false);
  // The screen is drawn again a moment after the signal is back; until then the heading is only the name
  check(await sees(s.page, () => /Save the name Kavi Govender is known by\?/.test((document.querySelector('.cn-row') || {}).textContent || '')), 'an Administrator can too');
  await s.page.evaluate(() => Store.preview('pastor')); await s.settle(); await s.go('home');
  check(!!(await held(s)) && !(await s.page.$('.cn-row')) && await s.page.evaluate(() => !Store.contactNotes().length && !Store.contactNoteMay('p21') && Store.contactNoteKeep('p21', { mobile: '083 555 0401' }) === false) && !(await held(s)).includes('0401'), 'View as: not shown, nothing noted');
  r = await s.page.evaluate(() => Store.contactNoteSave('p20', {}).then(x => JSON.stringify(x))); check(r === '{"no":true}' && !!(await held(s)), '…nothing saved, and the note is still there');
  await s.page.evaluate(() => Store.preview('admin')); await s.settle(); await s.go('home'); check(await sees(s.page, () => !!document.querySelector('.cn-row')), '…back to herself, it is shown again');
  await s.settle(); check(s.errs.every(x => /ERR_INTERNET_DISCONNECTED/.test(x)), 'no errors but the browser’s own, asking for the page’s small icon while the signal was off'); s.errs.length = 0;
  await finish(s);
}

/** Step O2: only what was decided waits (docs/OFFLINE-SAVING-PLAN.md). With no signal a person's own answer waits as it always did; the roster,
 *  a team, leave approvals, leave settings and the access list need a signal – refused at once, with the usual words, and nothing half done. */
async function onlyDecided(ctx) {
  const { check, finish, seedDocs, session } = ctx, KEY = 'church_hub_waiting:demo-church-hub:';
  const sees = (p, fn, arg) => p.waitForFunction(fn, arg, { timeout: 10000, polling: 50 }).then(() => true, () => false);
  const kept = (s, email) => s.page.evaluate(k => JSON.parse(localStorage.getItem(k) || '[]').map(x => x.path + (x.mine === null ? ' gone' : '')).sort(), KEY + email);
  const off = async (s, on) => { if (on) { await s.settle(); await s.page.waitForLoadState('networkidle'); } await s.page.context().setOffline(on); await sees(s.page, o => Store.offline() === o, on); };
  const sent = (s, email) => sees(s.page, k => !localStorage.getItem(k) && !Store.waiting().length, KEY + email);
  const listen = s => s.page.evaluate(() => { window.__told = []; Store.onError(m => window.__told.push(m)); });
  // How often "you're offline" was said since the last look. For one tap that is twice, whatever it tried: at once, and at the very end, over the screen's own words (Store noSignal)
  const ONCE = 2, told = s => s.page.evaluate(async () => { await new Promise(r => setTimeout(r, 30)); const n = window.__told.filter(m => m === Store.OFFLINE_MSG).length; window.__told = []; return n; });
  // What reached the made-up database since the last look (the audit log and the usage count aside: they are kept and sent later, as before)
  const writes = s => s.page.evaluate(() => { const n = window.__seen || 0, w = window.__fake.writes; window.__seen = w.length; return [].concat(...w.slice(n)).filter(p => !/^(audit|appUse|history)\//.test(p)); });
  const today = new Date().toISOString().slice(0, 10), later = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

  console.log('Offline, the roster needs a signal (Sipho – Roster coordinator):');
  const SI = 'sipho.dlamini@example.com';
  let seed = seedDocs(), s = await session(SI, seed), r, l, d;
  const sipho = (Object.entries(seed).find(([k, v]) => k.startsWith('people/') && v.email === SI) || [''])[0].slice(7);
  const sv = Object.keys(seed).filter(k => k.startsWith('services/') && seed[k].date > today).sort((a, b) => seed[a].date < seed[b].date ? -1 : 1).map(k => k.slice(9))[2];
  const his = 'assignments/kSipho';
  await s.close(); seed[his] = { serviceId: sv, positionId: 'door', personId: sipho, status: 'pending', source: 'manual' };
  s = await session(SI, seed); await s.atRest(); await listen(s);
  await off(s, true); await writes(s);
  const turn = (extra) => Object.assign({ serviceId: sv, positionId: 'door', personId: 'p15', status: 'pending', source: 'manual' }, extra || {});
  await s.page.evaluate(t => { window.__add = Store.put('assignments', t, 'Added to roster'); }, turn());
  check(await told(s) === ONCE && !(await kept(s, SI)).length && await s.page.evaluate(() => !window.__add.id && !Store.list('assignments').some(a => a.personId === 'p15' && a.positionId === 'door' && a.source === 'manual' && !a.createdAt)), 'adding someone to the roster is refused, and says why');
  await s.page.evaluate(() => Store.remove('assignments', 'kTim', 'Removed from roster'));
  check(await told(s) === ONCE && !(await kept(s, SI)).length && await s.page.evaluate(() => !!Store.get('assignments', 'kTim')), 'taking someone off is refused, and they are still on it');
  await s.page.evaluate(() => { const a = Store.get('assignments', 'kTim') || {}; a.status = 'accepted'; Store.put('assignments', a, 'Roster status changed'); });   // as the screen does: the copy is changed first
  check(await told(s) === ONCE && !(await kept(s, SI)).length && await s.page.evaluate(() => (Store.get('assignments', 'kTim') || {}).status) === 'pending', 'answering for someone else is refused, and the screen’s copy is put back');
  await s.page.evaluate(([t, me]) => { Store.put('assignments', Object.assign({}, t, { personId: me })); Store.put('assignments', Object.assign({}, Store.get('assignments', 'kSipho'), { personId: 'p15', status: 'pending' })); Store.remove('assignments', 'kSipho'); }, [turn(), sipho]);
  check(!(await kept(s, SI)).length && await s.page.evaluate(me => (Store.get('assignments', 'kSipho') || {}).personId === me, sipho), 'nor may he put himself on, give his own place to someone, or take himself off: that is the roster too');
  // Suggest keeps a whole month: not even the coordinator's own places of it
  await told(s);
  await s.page.evaluate(([t, me]) => { ['p15', me, 'p16'].forEach(p => Store.put('assignments', Object.assign({}, t, { personId: p, source: 'auto' }))); }, [turn(), sipho]);
  check(await told(s) === ONCE && !(await kept(s, SI)).length, 'a month of suggestions is refused, and said once');
  // The messages that go with a change of the roster: no "you're no longer needed" for a place that is still theirs
  r = await s.page.evaluate(([v, me]) => ['ask', 'off', 'cancelled', 'back', 'offer', 'awayask'].map(k => { const m = Msg.rosterNote(k, ['p14'], ['kTim'], { id: me, firstName: 'Sipho', lastName: 'Dlamini' }, 'x', 'x'); return k + ':' + (Store.put('messages', m).id || ''); }).join(' '), [sv, sipho]);
  check(!(await kept(s, SI)).length, 'nor does a message about it wait (' + r.replace(/:/g, '') + ')');
  // A whole team, on or off a service
  await told(s);
  r = await s.page.evaluate(v => Promise.race([Store.putLineupOn('gbanda', v).then(() => 'saved', e => e.message), new Promise(x => setTimeout(() => x('no answer'), 1500))]), sv);
  check(r === 'view only' && await told(s) === ONCE, 'a team on a service: refused at once (' + r + ')');
  r = await s.page.evaluate(v => Promise.race([Store.takeLineupOff('gbanda', v).then(() => 'saved', e => e.message), new Promise(x => setTimeout(() => x('no answer'), 1500))]), sv);
  check(r === 'view only' && await told(s) === ONCE, '…and off one');
  l = await writes(s); check(!l.length, 'nothing was handed to the database, to go later by itself' + (l.length ? ': ' + l.slice(0, 4).join(' ') : ''));
  // His own answer is his own
  await s.page.evaluate(() => Store.put('assignments', Object.assign({}, Store.get('assignments', 'kSipho'), { status: 'accepted' }), 'Accepted a serving turn'));
  check((await kept(s, SI)).join() === his, 'his own answer still waits');
  await off(s, false);
  check(await sent(s, SI) && (await s.docsNow())[his].status === 'accepted' && (await s.docsNow())['assignments/kTim'].status === 'pending', '…and is sent; nothing else arrives');
  await finish(s);

  console.log('Offline, a volunteer’s own answers wait as before (Tim – member):');
  const TIM = 'tim.jacobs@example.com';
  seed = seedDocs();
  seed['assignments/kNo'] = { serviceId: sv, positionId: 'sound', teamId: 'tech', personId: 'p14', status: 'pending', source: 'manual', state: 'published' };
  seed['assignments/kSwap'] = { serviceId: sv, positionId: 'proj', teamId: 'tech', personId: 'p15', status: 'declined', source: 'manual', state: 'published', cover: ['p14'], coverNames: ['Tim Jacobs'] };
  seed['serveSwaps/kSwap'] = { fromId: 'p15', fromName: 'Clare Jacobs', toId: 'p14', toName: 'Tim Jacobs', serviceId: sv, positionId: 'proj', status: 'asked', turn: Object.assign({}, seed['assignments/kSwap']) };
  seed['assignments/kTeam'] = Object.assign({}, seed['assignments/kSwap'], { positionId: 'sound', cover: ['p14', 'p20'], coverNames: ['Tim Jacobs', 'Kavi Govender'] });
  seed['serveSwaps/kTeam'] = Object.assign({}, seed['serveSwaps/kSwap'], { toId: '', toName: '', toIds: ['p14', 'p20'], nos: [], positionId: 'sound', turn: Object.assign({}, seed['assignments/kTeam']) });
  s = await session(TIM, seed); await listen(s); await s.go('rosters/mine');
  await sees(s.page, () => !!Store.get('assignments', 'kNo') && !!Store.get('serveSwaps', 'kSwap') && !!Store.get('serveSwaps', 'kTeam'));
  await off(s, true);
  const act = (name, data) => s.page.evaluate(([n, x]) => { const b = document.createElement('button'); b.dataset.act = 'rosters:' + n; Object.assign(b.dataset, x); document.getElementById('main').appendChild(b); b.click(); }, [name, data]);
  await act('reply', { id: 'kTim', s: 'accepted' });
  check((await kept(s, TIM)).join() === 'assignments/kTim', 'yes to a schedule waits');
  await act('reply', { id: 'kNo', s: 'declined' });
  await s.page.fill('#cv-note', 'Made-up reason'); await s.page.click('#modal [data-act="rosters:declinego"]');
  l = await kept(s, TIM);
  check(l.includes('assignments/kNo') && l.filter(p => /^messages\//.test(p)).length === 1 && l.filter(p => /^declineNotes\//.test(p)).length === 1, '“I can’t make it” waits, with the message to the leader and the reason');
  await s.page.evaluate(() => Store.put('assignments', Object.assign({}, Store.get('assignments', 'kTim'), { practised: '2030-01-01 ~p14' }), 'Practised a reading'));
  check(await s.page.evaluate(k => JSON.parse(localStorage.getItem(k)).find(x => x.path === 'assignments/kTim').mine.practised, KEY + TIM) === '2030-01-01 ~p14', '“I’ve practised it” waits');
  await s.page.evaluate(() => { Store.put('people', Object.assign({}, Store.get('people', 'p14'), { mobile: '083 000 0014', preferredName: 'Timmy' })); Store.put('blockouts', { personId: 'p14', from: '2031-06-01', to: '2031-06-02', note: '' }); });
  check(await told(s) === 0, 'for none of it, nor for his own details and a day away, is he told that it needs a signal');
  await act('takeyes', { id: 'kSwap' });
  check((await kept(s, TIM)).includes('assignments/kSwap'), 'yes to taking someone’s place waits');
  check(await s.page.textContent('#toast') === 'Thank you!', '…and the last words he sees are the thanks, though the request beside it (serveSwaps) is not kept');
  check(await s.page.evaluate(() => { const a = Store.get('assignments', 'kSwap'); return a.personId === 'p14' && a.status === 'accepted'; }), '…and shows at once');
  await act('takeno', { id: 'kTeam' }); await s.page.waitForTimeout(100);
  check(/only be changed once you’re back online/.test(await s.page.textContent('#toast')), 'a no to a request the whole team got is kept nowhere, and that is what he is told');
  await off(s, false); await sent(s, TIM); d = await s.docsNow();
  check(d['assignments/kTim'].status === 'accepted' && d['assignments/kTim'].practised === '2030-01-01 ~p14' && d['assignments/kNo'].status === 'declined' && d['assignments/kSwap'].personId === 'p14' && d['assignments/kSwap'].status === 'accepted', 'back online: all four reached the database');
  const why = Object.keys(d).filter(k => /^declineNotes\//.test(k) && d[k].text === 'Made-up reason');
  check(why.length === 1 && (d[why[0].replace('declineNotes', 'messages')] || {}).roster === 'declined', '…with the message and the reason');
  await finish(s);

  console.log('Offline, approving leave and the leave settings need a signal (Thandi – the Rector, who approves leave):');
  const TH = 'thandi.mokoena@example.com';
  seed = seedDocs(); seed['settings/church'].seniorPastorId = 'p02'; seed['settings/church'].seniorCan = ['leave']; seed['settings/church'].modules = Object.assign({}, seed['settings/church'].modules, { leave: true }); seed['roles/' + TH].can = ['leave'];
  seed['leaveRequests/ASK1'] = { staffId: 'p06', type: 'UL', status: 'Pending', start: later(40), end: later(42), half: 'None', reason: 'Made up', submitted: today };
  seed['leaveRequests/OWN2'] = { staffId: 'p02', type: 'PSL', status: 'Pending', start: later(410), end: later(411), half: 'None', reason: 'Own', submitted: today };
  s = await session(TH, seed); await listen(s); await s.go('leave/approvals'); await s.page.waitForSelector('[data-act="leave:decide"][data-id="ASK1"][data-d="Approved"]');
  const conf = JSON.stringify((await s.docsNow())['leave/config']);
  await off(s, true); await writes(s);
  for (const [x, words] of [['Approved', 'Approve'], ['Declined', 'Decline']]) {
    await s.page.click('[data-act="leave:decide"][data-id="ASK1"][data-d="' + x + '"]');
    check(await told(s) === ONCE && !(await kept(s, TH)).length && await s.page.evaluate(() => Store.leave().requests.find(q => q.id === 'ASK1').status) === 'Pending', words + ': refused, and the request is still waiting on her screen');
    check(/only be changed once you’re back online/.test(await s.page.textContent('#toast')) && !(await s.page.$('#le-to')), '…the last words she sees say so, and no email saying it was ' + x.toLowerCase() + ' is offered');
  }
  await s.page.evaluate(() => { const lv = Store.leave(); lv.settings.StandInID = 'p05'; lv.types[0].name = 'Changed offline'; Store.saveLeave('Changed kinds of leave'); });
  check(await told(s) === ONCE && !(await kept(s, TH)).length && await s.page.evaluate(() => Store.leave().settings.StandInID !== 'p05' && Store.leave().types[0].name !== 'Changed offline'), 'leave settings: refused, and put back');
  await s.page.evaluate(() => { const lv = Store.leave(); lv.adjustments = (lv.adjustments || []).concat([{ id: 'ADJ-x', staffId: 'p06', year: 2030, type: 'PSL', days: 2, note: '' }]); Store.saveLeave('Adjustment'); });
  check(await told(s) === ONCE && !(await kept(s, TH)).length && await s.page.evaluate(() => !(Store.leave().adjustments || []).some(a => a.id === 'ADJ-x')), 'an adjustment: refused, and put back');
  // Her own: asking, changing, cancelling
  await s.page.evaluate(([a, b]) => { Store.leave().requests.push({ id: 'OWN3', staffId: 'p02', type: 'PSL', status: 'Pending', start: a, end: b, half: 'None', reason: 'Asked offline', submitted: a }); Store.saveLeave('Requested leave'); }, [later(420), later(421)]);
  await s.page.evaluate(() => { const q = Store.leave().requests.find(x => x.id === 'OWN3'); q.reason = 'Changed offline'; Store.saveLeave('Changed leave'); });
  await s.page.evaluate(() => { const q = Store.leave().requests.find(x => x.id === 'OWN2'); q.status = 'Cancelled'; q.cancelledBy = 'Thandi Mokoena'; Store.saveLeave('Cancelled leave'); });
  check((await kept(s, TH)).join() === 'leaveRequests/OWN2,leaveRequests/OWN3', 'her own leave: asking, changing and cancelling wait');
  check(await told(s) === 0, '…and nothing says that they need a signal');
  // …but not approving it herself, nor somebody else's change beside hers
  await told(s);
  r = await s.page.evaluate(() => { const rq = Store.leave().requests, q = rq.find(x => x.id === 'OWN3'); q.status = 'Approved'; q.decidedBy = 'Thandi Mokoena'; try { Store.saveLeave('Approved leave'); return 'went on'; } catch (e) { return e.message; } });
  check(r !== 'went on' && await s.page.evaluate(() => Store.leave().requests.find(x => x.id === 'OWN3').status) === 'Pending', 'approving her own needs a signal too (' + r + ')');
  l = await writes(s); check(!l.length, 'nothing was handed to the database, to go later by itself' + (l.length ? ': ' + l.slice(0, 4).join(' ') : ''));
  await off(s, false); await sent(s, TH); d = await s.docsNow();
  check(d['leaveRequests/OWN3'].reason === 'Changed offline' && d['leaveRequests/OWN3'].status === 'Pending' && d['leaveRequests/OWN2'].status === 'Cancelled' && d['leaveRequests/ASK1'].status === 'Pending' && !d['leaveAdjustments/ADJ-x'] && JSON.stringify(d['leave/config']) === conf, 'back online: only her own requests arrive');
  await finish(s);

  console.log('Offline, a staff member’s own leave request waits (Lerato – staff):');
  const LE = 'lerato.khumalo@example.com'; seed = seedDocs(); seed['settings/church'].modules = Object.assign({}, seed['settings/church'].modules, { leave: true });
  s = await session(LE, seed); await s.go('leave'); await off(s, true);
  await s.page.click('[data-act="leave:request"]'); await s.page.waitForSelector('#lf-type');
  await s.page.selectOption('#lf-type', 'UL'); await s.page.fill('#lf-start', later(60)); await s.page.fill('#lf-end', later(62)); await s.page.fill('#lf-note', 'Asked in the hall');
  await s.page.click('#modal [data-act="leave:send"]');
  l = await kept(s, LE); check(l.length === 1 && /^leaveRequests\//.test(l[0]), 'asked with the form: it waits' + (l.length === 1 ? '' : ': ' + l.join(' ') + ' ' + await s.page.textContent('#lf-err').catch(() => '')));
  await off(s, false); await sent(s, LE);
  check(Object.values(await s.docsNow()).some(x => x && x.reason === 'Asked in the hall' && x.status === 'Pending'), '…and arrives');
  await finish(s);

  console.log('Offline, an Administrator’s own details (Linda): what follows from them waits, the access list never');
  const LI = 'linda.pillay@example.com'; s = await session(LI, seedDocs()); await s.atRest(); await listen(s);
  await off(s, true); await writes(s);
  const me = x => s.page.evaluate(b => { Store.put('people', Object.assign({}, Store.get('people', 'p01'), b)); }, x);
  await me({ email: 'linda.new@example.com' });
  check(await told(s) === ONCE && !(await kept(s, LI)).length && await s.page.evaluate(() => Store.get('people', 'p01').email) === LI, 'the email address she signs in with needs a signal');
  await me({ mobile: '083 000 0003', preferredName: 'Lin' });
  check(await told(s) === 0, 'for her cellphone number and preferred name nothing says that a signal is needed');
  l = await kept(s, LI);
  check(l.includes('people/p01') && l.every(p => /^(people|details|directory|names|pickNames|contacts)\/p01$/.test(p)), 'her cellphone number and preferred name wait, with her own directory entries only (' + l.join(' ') + ')');
  l = await writes(s); check(!l.length, 'neither the access list nor Settings is handed to the database' + (l.length ? ': ' + l.join(' ') : ''));
  await off(s, false); await sent(s, LI); d = await s.docsNow();
  check(d['people/p01'].mobile === '083 000 0003' && (d['pickNames/p01'] || {}).preferredName === 'Lin' && d['people/p01'].email === LI, 'back online: they arrive');
  await finish(s);
}

/** Step O2b: with no signal a screen asks for one before it does anything, "Saved" never stands beside a refusal, a request to take someone's place
 *  and its message go together or not at all, and the tabs never tell each other an address or what a change says. */
async function saysItRight(ctx) {
  const { check, finish, seedDocs, session } = ctx, KEY = 'church_hub_waiting:demo-church-hub:', NEEDS = /this can only be changed once you’re back online/;
  const SI = 'sipho.dlamini@example.com', LI = 'linda.pillay@example.com', TIM = 'tim.jacobs@example.com';
  const today = new Date().toISOString().slice(0, 10);
  const sees = (p, fn, arg, ms) => p.waitForFunction(fn, arg, { timeout: ms || 10000, polling: 50 }).then(() => true, () => false);
  const off = async (s, on) => { if (on) { await s.settle(); await s.page.waitForLoadState('networkidle'); } await s.page.context().setOffline(on); await sees(s.page, o => Store.offline() === o, on); };
  const kept = (s, email) => s.page.evaluate(k => JSON.parse(localStorage.getItem(k) || '[]').map(x => x.path).sort(), KEY + email);
  const sent = (s, email) => sees(s.page, k => !localStorage.getItem(k) && !Store.waiting().length, KEY + email, 15000);
  const act = (s, name, data) => s.page.evaluate(([n, x]) => { const b = document.createElement('button'); b.dataset.act = n; Object.assign(b.dataset, x); document.getElementById('main').appendChild(b); b.click(); }, [name, data || {}]);
  const toast = async s => { await s.page.waitForTimeout(100); return s.page.textContent('#toast'); };
  const listen = s => s.page.evaluate(() => { window.__told = 0; Store.onError(m => { if (m === Store.OFFLINE_MSG) window.__told++; }); });
  const told = s => s.page.evaluate(async () => { await new Promise(r => setTimeout(r, 30)); const n = window.__told; window.__told = 0; return n; });
  const next = d => Object.keys(d).filter(k => k.startsWith('services/') && d[k].date > today).sort((a, b) => d[a].date < d[b].date ? -1 : 1).map(k => k.slice(9));
  const logged = async (s, re) => Object.values(await s.docsNow()).filter(v => v && re.test(v.action || '')).length;
  let s, d, l, seed;

  console.log('Keep of Suggest with no signal: the suggestions stay (Sipho – Roster coordinator; Tim, who leads Technical)');
  s = await session(SI, seedDocs()); await s.go('rosters'); await act(s, 'rosters:autofill'); await s.page.waitForSelector('main [data-act="rosters:keep"]');
  await off(s, true); await s.page.click('main [data-act="rosters:keep"]');
  check(NEEDS.test(await toast(s)) && !!(await s.page.$('main [data-act="rosters:keep"]')), 'he is told that it needs a signal, and the suggestions are still on the page');
  await off(s, false); await s.settle();
  check(await logged(s, /^Kept \d+/) === 0, '…and the audit log has no “Kept” line');
  await s.page.click('main [data-act="rosters:keep"]'); await s.settle();
  check(await logged(s, /^Kept \d+/) === 1 && !(await s.page.$('main [data-act="rosters:keep"]')), 'back online the very same suggestions can be kept');
  await finish(s);
  seed = seedDocs();
  const ym = seed['services/' + next(seed)[2]].date.slice(0, 7), ahead = (x => { x.setMonth(x.getMonth() + 1, 1); return x.toISOString().slice(0, 7); })(new Date(ym + '-01T12:00:00Z'));
  Object.assign(seed, { 'services/svAhead': { date: ahead + '-15', time: '08:00', slot: '08:00', name: '8am service' }, 'rosterConfig/main': { draftsOn: true }, 'rosterConfig/leaders': { by: { tech: 'p14' } },
    ['rosterPeriods/' + ym]: { state: 'published', teams: {} }, ['rosterPeriods/' + ahead]: { state: 'draft', teams: {} }, 'teams/tech': Object.assign({}, seed['teams/tech'], { rosteredBy: 'leaders', leaderIds: ['p14'] }),
    'teamPools/tech': { people: [{ id: 'p14', n: 'Tim J.' }, { id: 'p20', n: 'Kavi G.' }], away: [], groups: [], skills: [['p14', 'sound'], ['p20', 'sound'], ['p20', 'proj']].map(x => ({ id: 'k' + x.join(''), personId: x[0], positionId: x[1], frequency: 'weekly', times: [] })) } });
  s = await session(TIM, seed); await s.go('rosters/team/tech'); await s.page.waitForSelector('main [data-act="rosters:lfill"]'); await s.page.click('main [data-act="rosters:lfill"]'); await s.page.waitForSelector('main [data-act="rosters:lkeep"]');
  await off(s, true); await s.page.click('main [data-act="rosters:lkeep"]');
  check(NEEDS.test(await toast(s)) && !!(await s.page.$('main [data-act="rosters:lkeep"]')), 'a leader’s suggestions stay too');
  await off(s, false); await s.settle(); check(await logged(s, /^Kept \d+/) === 0, '…and nothing is logged as kept'); await finish(s);

  console.log('A page that saves as you go: no “Saved” beside a refusal (Linda – Administrator)');
  s = await session(LI, seedDocs()); await s.go('settings/church'); await s.page.waitForSelector('[data-act="settings:name"]', { state: 'attached' });
  await s.page.evaluate(() => { window.__notes = []; new MutationObserver(() => { const n = document.getElementById('autosaved'); if (n && /show/.test(n.className)) window.__notes.push(n.textContent); }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] }); });
  const type = async v => { await s.page.evaluate(() => { window.__notes = []; }); const box = s.page.locator('section:has([data-act="settings:name"]) input[type=text], section:has([data-act="settings:name"]) input:not([type])').first(); await box.fill(v); await box.blur(); await s.page.waitForTimeout(1200); return s.page.evaluate(() => window.__notes.slice()); };
  await off(s, true); l = await type('Changed offline');
  check(l.length > 0 && l.every(x => NEEDS.test(x)), 'with no signal the small note says that it needs one, and never “Saved” (' + [...new Set(l)].join(' | ') + ')');
  await off(s, false); await s.settle(); l = await type('Changed online');
  check(l.some(x => /Saved/.test(x)) && !l.some(x => NEEDS.test(x)), 'with a signal it says “Saved” as before');
  // Nobody is signed in any more, or only just: no page is drawn when the signal comes back
  const drawn = await s.page.evaluate(() => { const f = Store.settings, m = document.getElementById('main'); m.dataset.mark = '1'; m.firstElementChild.dataset.mark = '1'; Store.settings = () => null; try { window.dispatchEvent(new Event('online')); } finally { Store.settings = f; } return !document.querySelector('#main > [data-mark]'); });
  check(!drawn, 'signing out as the signal returns: no page is drawn');
  await finish(s);

  console.log('Bigger actions ask for a signal before they do anything (Linda – Administrator)');
  seed = seedDocs();
  seed['blockouts/bTim'] = { personId: 'p14', from: '2031-06-01', to: '2031-06-02', note: '' };
  Object.assign(seed['people/p14'], { elvantoId: 'aaaa-0014' });
  seed['families/fWed'] = { name: 'Pillay' }; Object.assign(seed['people/p01'], { familyId: 'fWed', familyRole: 'adult' }); seed['details/p01'] = Object.assign({}, seed['details/p01'], { maritalStatus: 'Married' });
  seed['people/pWed'] = { firstName: 'Made', lastName: 'Up', familyId: 'fWed', familyRole: 'adult', category: 'Church Partner', active: true }; seed['details/pWed'] = { maritalStatus: 'Married' };
  s = await session(LI, seed); await s.atRest(); await s.page.evaluate(() => { window.__was = JSON.stringify([Store.list('people'), Store.list('blockouts'), Store.list('assignments')]); });
  await off(s, true);
  for (const [what, name, data] of [['Fix a duplicate', 'people:fixdo', { keep: 'p15', drop: 'p14' }], ['Take off everything after a death', 'people:tidydeath', { id: 'p14' }], ['Remove everyone brought in from Elvanto', 'import:unimport', {}]]) {
    await act(s, name, data); if (name === 'import:unimport') await s.page.evaluate(() => { const b = [...document.querySelectorAll('#main > [data-act="import:unimport"]')].pop(); if (b) b.click(); });
    await s.page.waitForTimeout(300);
    check(NEEDS.test(await toast(s)) && !(await kept(s, LI)).length && await s.page.evaluate(() => JSON.stringify([Store.list('people'), Store.list('blockouts'), Store.list('assignments')]) === window.__was), what + ': it needs a signal; nothing is changed and nothing waits');
  }
  // Someone has died, and the Administrator is the husband or wife: their own record could wait, so it would go later without the death
  await s.page.evaluate(() => Hub.closeModal()); await act(s, 'people:death', { id: 'pWed' }); await s.page.waitForSelector('#modal [data-act="people:savedeath"]');
  const wed = await s.page.$$eval('#modal .dd-sp:checked', l => l.map(b => b.value)); await s.page.click('#modal [data-act="people:savedeath"]');
  check(wed.join() === 'p01' && NEEDS.test(await toast(s)) && !(await kept(s, LI)).length && !!(await s.page.$('#modal #dd-date')) && await s.page.evaluate(() => Store.get('people', 'pWed').active !== false && Store.get('people', 'p01').maritalStatus === 'Married'), 'Someone has died: it needs a signal; the window stays open, nothing is changed and her own “Widowed” does not wait');
  await off(s, false); await s.settle(); d = await s.docsNow();
  check(!!d['blockouts/bTim'] && d['blockouts/bTim'].personId === 'p14' && d['people/p14'].active !== false && !(await logged(s, /Duplicate:|after their death|brought in from Elvanto/)), '…also once she is back online');
  await finish(s);

  console.log('“Can you take my place?” with no signal: the request and its message go together (Tim – member)');
  seed = seedDocs(); const sv = next(seed)[2], hours = n => Date.now() + n * 36e5;
  const place = (id, who, x) => { seed['assignments/' + id] = Object.assign({ serviceId: sv, positionId: 'proj', teamId: 'tech', personId: who, status: 'declined', source: 'manual', state: 'published', cover: ['p14', 'p20'], coverNames: ['Tim Jacobs', 'Kavi Govender'] }, x); };
  const ask = (id, x) => { const a = seed['assignments/' + id]; seed['serveSwaps/' + id] = Object.assign({ fromId: a.personId, fromName: 'Someone', toId: '', toName: '', toIds: [], nos: [], serviceId: sv, positionId: a.positionId, status: 'asked', turn: Object.assign({}, a) }, x); };
  const chain = (asked, more) => Object.assign({ mode: 'next', chain: ['p14', 'p20'], asked, before: [], toId: asked[asked.length - 1], untilMs: hours(5), teamId: 'tech' }, more);
  seed['teams/tech'] = Object.assign({}, seed['teams/tech'], { onDecline: 'next' });
  place('kOne', 'p15'); ask('kOne', { toId: 'p14', toName: 'Tim Jacobs' });
  place('kTeam', 'p15', { positionId: 'sound' }); ask('kTeam', { toIds: ['p14', 'p20'] });
  place('kNoOne', 'p15'); ask('kNoOne', { toId: 'p14', toName: 'Tim Jacobs' });
  place('kNoNext', 'p15'); ask('kNoNext', chain(['p14']));
  place('kBack', 'p14', { cover: ['p20', 'p15'], coverNames: ['Kavi Govender', 'Clare Jacobs'] }); ask('kBack', chain(['p20'], { chain: ['p20', 'p15'] }));
  seed['teams/all'] = { name: 'Made-up department', onDecline: 'team', leaderIds: ['p02'], sort: 9 }; seed['positions/helper'] = { name: 'Helper', teamId: 'all', need: 1, min: 0, sort: 9 };
  place('kAskNext', 'p14', { status: 'pending', cover: ['p20'], coverNames: ['Kavi Govender'] }); place('kAskAll', 'p14', { status: 'pending', teamId: 'all', positionId: 'helper', cover: ['p20'], coverNames: ['Kavi Govender'] });
  s = await session(TIM, seed); await s.go('rosters/mine'); await listen(s);
  await sees(s.page, () => ['kOne', 'kTeam', 'kNoOne', 'kNoNext', 'kBack'].every(i => !!Store.get('serveSwaps', i))); await s.atRest();
  const before = await s.docsNow(), mine = Object.keys(before).filter(k => /^messages\//.test(k));
  await off(s, true);
  for (const id of ['kNoOne', 'kNoNext']) {
    await act(s, 'rosters:takeno', { id });
    check(NEEDS.test(await toast(s)) && !(await kept(s, TIM)).length, 'a no (' + (id === 'kNoOne' ? 'one person was asked' : 'one after the other') + '): it needs a signal, and no message waits without it');
  }
  // "I can't make it", asking the next free person, and asking the whole team: the answer waits, nobody is asked, and he is told so
  for (const [id, go] of [['kAskNext', () => act(s, 'rosters:asknext', { id: 'kAskNext' })], ['kAskAll', async () => { await act(s, 'rosters:reply', { id: 'kAskAll', s: 'declined' }); await s.page.click('#modal [data-act="rosters:declinego"]'); }]]) {
    await go(); const w = await toast(s), on = await kept(s, TIM);
    check(/nobody has been asked to take your place/.test(w) && on.includes('assignments/' + id) && !(await s.page.evaluate(() => Store.waiting().some(x => (x.mine || {}).roster === 'cover'))), id + ': his answer waits, no “Can you take my place?” does, and the last words say that nobody has been asked (' + w + ')');
  }
  await told(s); const sofar = (await kept(s, TIM)).length;
  // Nobody answered in time: the app looks by itself, again and again
  await told(s);
  await s.page.evaluate(() => { const f = Store.list, late = Object.assign({}, Store.get('serveSwaps', 'kBack'), { untilMs: Date.now() - 1000 }); Store.list = c => c === 'serveSwaps' ? [late] : f(c); for (let i = 0; i < 3; i++) RosterHelpers.moveDue(); Store.list = f; });
  check((await kept(s, TIM)).length === sofar && await told(s) === 0, 'time ran out for the one who was asked: with no signal the app’s own tries leave no message waiting, and say nothing');
  for (const id of ['kOne', 'kTeam']) await act(s, 'rosters:takeyes', { id });
  check(await toast(s) === 'Thank you!' && (await kept(s, TIM)).filter(p => /^assignments\/k(One|Team)$/.test(p)).length === 2, 'two times yes: the answers wait, as before');
  await act(s, 'rosters:chainstop', { id: 'kBack' });
  check((await kept(s, TIM)).includes('assignments/kBack'), '“I can come after all” waits too');
  await off(s, false); await sent(s, TIM); await s.settle(); await s.page.waitForTimeout(300); d = await s.docsNow();
  check(d['assignments/kOne'].personId === 'p14' && d['serveSwaps/kOne'].status === 'taken' && d['assignments/kTeam'].personId === 'p14' && d['serveSwaps/kTeam'].status === 'taken' && d['serveSwaps/kTeam'].toId === 'p14' && !!d['serveSwaps/kTeam'].toName, 'back online: the places are his, and the requests say so: nobody else is asked');
  check(d['assignments/kBack'].status === 'accepted' && d['serveSwaps/kBack'].status === 'stopped', '…and the asking for his own place has stopped');
  check(['kNoOne', 'kNoNext'].every(i => d['serveSwaps/' + i].status === 'asked'), '…while the two he said no to with no signal are still open');
  const fresh = Object.keys(d).filter(k => /^messages\//.test(k) && !mine.includes(k)).map(k => d[k]);
  check(fresh.length > 0 && fresh.every(m => m.roster === 'declined' ? /^kAsk/.test(m.turns[0]) : /^k(One|Team|Back)$/.test(m.turns[0])), 'the only new messages are about the places he took, and to the leaders that he can’t make two others (' + fresh.map(m => m.roster + ' ' + m.turns).join(', ') + ')');
  const lead = fresh.filter(m => m.roster === 'declined'); check(lead.length === 2 && lead.every(m => /can’t serve/.test(m.body) && !/asked/i.test(m.body)), 'the leader reads that he can’t serve, and not that somebody was asked' + (lead.some(m => /asked/i.test(m.body)) ? ': ' + lead.map(m => m.body.split('\n').pop()).join(' | ') : ''));
  check(!d['serveSwaps/kAskNext'] && !d['serveSwaps/kAskAll'] && d['assignments/kAskNext'].status === 'declined' && d['assignments/kAskAll'].status === 'declined', '…whose answers arrived');
  await act(s, 'rosters:takeno', { id: 'kNoNext' }); await s.settle(); d = await s.docsNow();
  check(d['serveSwaps/kNoNext'].toId === 'p20' && Object.values(d).some(m => m && m.roster === 'cover' && (m.turns || []).join() === 'kNoNext'), 'with a signal a no asks the next person, with the message');
  await finish(s);

  console.log('What the tabs tell each other (Tim): a short hash, never an address or what a change says');
  s = await session(TIM, seedDocs());
  const ear = await s.page.context().newPage(); await ear.route(u => !u.href.startsWith('http://127.0.0.1'), r => r.abort()); await ear.goto(ctx.BASE.replace('index.html', 'js/version.js'));
  await ear.evaluate(n => { window.__heard = []; new BroadcastChannel(n).onmessage = e => window.__heard.push(JSON.stringify(e.data)); }, KEY + 'sent');
  await off(s, true);
  await s.page.evaluate(k => { Store.put('blockouts', { personId: 'p14', from: '2031-06-01', to: '2031-06-02', note: 'Madeupword' }); localStorage.setItem(k, JSON.stringify(JSON.parse(localStorage.getItem(k)).map(x => { delete x.id; return x; }))); window.dispatchEvent(new StorageEvent('storage', { key: k })); }, KEY + TIM);
  await off(s, false); await sent(s, TIM); await sees(ear, () => window.__heard.length > 0); l = await ear.evaluate(() => window.__heard);
  check(l.length > 0 && l.every(x => x.length < 200 && !/@|example|Madeup|p14|blockouts|2031/.test(x)), 'an entry an older version left waiting: ' + l.join(' '));
  await finish(s);
}
