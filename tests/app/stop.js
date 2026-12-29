/* Church & Trellis – browser test, part: the page behind the link in every email to a group (stop.html, js/stop-page.js; the link itself:
 * tests/stoplink.test.js). One part of tests/app.test.js: node tests/app.test.js
 * The page talks to the database by plain requests, so its address is answered here: each request is laid on the stand-in database
 * (tests/fake-firebase.js, with its copy of the real rule), one for each church. Nothing goes to the internet. Made-up keys only. */
'use strict';
module.exports = async function (ctx) {
  const { check, browser, fake, seedDocs, BASE } = ctx, StopLink = require('../../js/stoplink.js');
  console.log('The page that stops the emails (stop.html):');
  const SITE = BASE.replace('/index.html', '/'), GOOGLE = 'https://firestore.googleapis.com/';
  global.window = {}; require('../../js/firebase-config.js'); const HOME = global.window.CHURCH_HUB_FIREBASE.projectId; delete global.window;
  const OTHER = 'made-up-church-two', KEY = n => 'madeUpKeyForTests00000' + n, line = (n, more) => Object.assign({ personId: 'p14', purpose: 'Email', given: true, date: '2026-01-01', k: KEY(n) }, more);

  // Two churches, each its own stand-in database with nobody signed in
  const room = await browser.newContext(), dbs = {};
  for (const id of [HOME, OTHER]) {
    const p = dbs[id] = await room.newPage(); await p.evaluate(src => { (0, eval)(src); }, fake);
    await p.evaluate(docs => window.__fake.seed(docs), Object.assign(seedDocs(), { 'consents/s1': line(1), 'consents/s2': line(2), 'consents/s3': line(3), 'consents/s4': line(4), 'consents/s5': line(5), 'consents/s6': line(6), 'consents/s7': line(7), 'consents/s8': line(8) }));
  }
  const docs = id => dbs[id].evaluate(() => JSON.parse(JSON.stringify(window.__fake.docs)));
  const now = new Date(), TODAY = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
  const stopped = (d, n) => JSON.stringify(d['consents/s' + n]) === JSON.stringify(Object.assign(line(n), { withdrawnAt: TODAY, stopKey: KEY(n), _at: d['consents/s' + n]._at })) && !!d['consents/s' + n]._at;
  /** What changed in a church's database, as the names of the records. */
  const changed = (a, b) => Object.keys(Object.assign({}, a, b)).filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k])).join();

  /** The database's answer to one request: [status, answer]. Only a request of exactly the right shape is laid on the stand-in. */
  async function answer(req) {
    const at = /^https:\/\/firestore\.googleapis\.com\/v1\/projects\/([a-z0-9-]+)\/databases\/\(default\)\/documents:commit$/.exec(req.url()), id = at && at[1];
    const w = JSON.parse(req.postData()).writes, x = w[0], name = 'projects/' + id + '/databases/(default)/documents/';
    if (!at || req.method() !== 'POST' || w.length !== 1 || !x.update.name.startsWith(name + 'consents/') || JSON.stringify(x.updateMask) !== '{"fieldPaths":["withdrawnAt","stopKey"]}' ||
      JSON.stringify(x.updateTransforms) !== '[{"fieldPath":"_at","setToServerValue":"REQUEST_TIME"}]' || JSON.stringify(x.currentDocument) !== '{"exists":true}') return [400, { error: { code: 400, status: 'INVALID_ARGUMENT', message: 'not the right shape' } }];
    if (!dbs[id]) return [403, { error: { code: 403, status: 'PERMISSION_DENIED', message: 'Permission denied on resource project ' + id + '.', details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'CONSUMER_INVALID' }] } }];
    const f = {}; Object.keys(x.update.fields).forEach(k => { f[k] = x.update.fields[k].stringValue; });
    const ok = await dbs[id].evaluate(([path, f]) => firebase.firestore().doc(path).update(Object.assign(f, { _at: firebase.firestore.FieldValue.serverTimestamp() })).then(() => true, () => false), [x.update.name.slice(name.length), f]);
    return ok ? [200, { writeResults: [{}] }] : [403, { error: { code: 403, status: 'PERMISSION_DENIED', message: 'Missing or insufficient permissions.' } }];
  }
  /** Someone opens a link, in a browser of their own. opts: { kept (what the device keeps), locale, width } */
  async function open(url, opts) {
    const o = opts || {}, context = await browser.newContext({ serviceWorkers: 'block', locale: o.locale || 'en-GB', viewport: { width: o.width || 390, height: 844 } }), page = await context.newPage();
    const v = { page, sent: [], asked: [], errs: [], online: true, over: null, close: () => context.close(), h1: () => page.textContent('#title'), text: () => page.innerText('#card') };
    page.on('pageerror', e => v.errs.push(e.message));
    page.on('request', r => v.asked.push(r.url()));
    if (o.kept) { await page.goto(SITE + 'sw.js'); await page.evaluate(k => Object.keys(k).forEach(n => localStorage.setItem(n, k[n])), o.kept); v.asked.length = 0; }
    await page.route(u => u.href.startsWith(GOOGLE), async r => {
      v.sent.push(r.request());
      if (!v.online) return r.abort('internetdisconnected');
      const [status, json] = (v.over && v.over(r.request())) || await answer(r.request());
      return r.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(json) });
    });
    v.tap = async () => { await page.click('#stop'); await v.done(); };
    v.done = () => page.waitForFunction(() => { const b = document.getElementById('stop'); return b.hidden || !b.disabled; });
    await page.goto(url); await page.waitForSelector('#card:not([hidden])');
    return v;
  }
  const make = (kind, ns, lang, church) => StopLink.make(SITE, kind, ns.map(n => 's' + n + '.' + KEY(n)), lang || 'en', church);

  /* ---------- opening it, and the tap ---------- */
  let before = await docs(HOME), v = await open(make('e', [1]));
  await v.page.waitForTimeout(500);
  let t = await v.text();
  check((await v.h1()) === 'Stop emails from your church?' && /You will get no more emails that your church sends to groups\. The weekly notices have their own link\./.test(t) && !/everyone who uses/.test(t), 'the link opens a page that asks');
  check(!v.sent.length && !changed(before, await docs(HOME)), 'opening it asks the database nothing and changes nothing');
  check(!t.includes(KEY(1)) && !t.includes('s1') && !(await v.page.content()).includes(KEY(1)), 'the key is nowhere on the page');
  check(await v.page.evaluate(() => document.querySelector('meta[name=robots]').content.includes('noindex') && document.querySelector('meta[name=referrer]').content === 'no-referrer'), 'search engines are asked not to list it, and it sends no referrer');
  await v.page.keyboard.press('Tab');
  check(await v.page.evaluate(() => document.activeElement.id === 'stop'), 'the button is the first thing Tab reaches');
  await v.page.keyboard.press('Enter'); await v.done();
  let after = await docs(HOME); t = await v.text();
  check(changed(before, after) === 'consents/s1' && stopped(after, 1), 'one press of Enter withdraws exactly that line: today’s date, the key, the server’s time and nothing else');
  check(/Done\. You will get no more of these emails\./.test(t) && /it may still arrive in the next two days/.test(t) && /open Me and tap Change my choices/.test(t) && !(await v.page.isVisible('#stop')), 'Done, what may still come, and how to change your mind; no button any more');
  check(v.sent.length === 1 && !(await v.sent[0].allHeaders()).referer && !(await v.sent[0].allHeaders()).authorization && !v.sent[0].url().includes('?'), 'one request, without a sign-in, a referrer or anything in its address');
  check(v.asked.every(u => u.startsWith(SITE) || u.startsWith(GOOGLE)) && v.asked.filter(u => /\.js$/.test(u)).length === 5, 'nothing is asked of any other website, and only five of our own scripts are loaded');
  check(await v.page.evaluate(async () => !localStorage.length && !sessionStorage.length && !document.cookie && !(await indexedDB.databases()).length), 'nothing is kept on the device');
  await v.page.reload(); await v.page.waitForSelector('#card:not([hidden])'); await v.tap(); t = await v.text();
  check(/already been used, or it is too old/.test(t) && /use the link in the newest one/.test(t) && !changed(after, await docs(HOME)), 'the same link again: it says so, and nothing changes');
  await v.page.goto(make('w', [2])); await v.page.waitForFunction(() => /weekly/.test(document.getElementById('title').textContent));
  check((await v.h1()) === 'Stop the weekly notices by email?' && (await v.page.isVisible('#stop')), 'another email’s link in the same tab starts afresh, here for the weekly notices');
  check(!v.errs.length, 'no errors' + v.errs.join(' | ')); await v.close();

  /* ---------- two people, a double tap, made-up and broken links ---------- */
  before = await docs(HOME); v = await open(make('e', [3, 4]));
  check(/This stops them for everyone who uses this email address\./.test(await v.text()), 'two people with one address: it says so first');
  await v.page.evaluate(() => { const b = document.getElementById('stop'); b.click(); b.click(); }); await v.done(); after = await docs(HOME);
  check(changed(before, after) === 'consents/s3,consents/s4' && stopped(after, 3) && stopped(after, 4) && v.sent.length === 2, 'one tap stops both, and a double tap sends nothing twice'); await v.close();
  v = await open(make('e', [3, 5])); await v.tap(); t = await v.text(); after = await docs(HOME);
  check(stopped(after, 5) && /Done\./.test(t) && /use the link in the newest one/.test(t), 'one line already withdrawn doesn’t hold up the other: Done, with the advice'); await v.close();
  before = after; v = await open(SITE + 'stop.html#e/en/s6.' + KEY(7) + '/z'); await v.tap();
  check(/already been used, or it is too old/.test(await v.text()) && !changed(before, await docs(HOME)), 'a made-up key changes nothing'); await v.close();
  for (const [url, what] of [[make('e', [6]).slice(0, -2), 'a link that was cut off'], [SITE + 'stop.html', 'no link at all'], [make('e', [6], 'en', OTHER).replace('c=' + OTHER, 'c=Not_A_Church'), 'a church’s name that can’t be right (never the built-in church instead)']]) {
    v = await open(url); t = await v.text();
    check(/This link is not complete\./.test(t) && /Open it again from the email\./.test(t) && !(await v.page.isVisible('#stop')) && !v.sent.length, what + ': it says so, with no button'); await v.close();
  }

  /* ---------- no network, and which church ---------- */
  v = await open(make('e', [6, 7])); v.online = false; await v.tap();
  check(/There is no internet connection, or it is too weak/.test(await v.text()) && (await v.page.isEnabled('#stop')) && !changed(before, await docs(HOME)), 'no network: it says so, and the button stays');
  v.online = true; v.over = r => r.postData().includes('consents/s7') ? [503, {}] : null; await v.tap();
  check(/tap the button again/.test(await v.text()) && stopped(await docs(HOME), 6), 'the connection goes halfway: the first is stopped, and it asks for another tap');
  v.over = null; const n = v.sent.length; await v.tap(); after = await docs(HOME);
  check(stopped(after, 7) && v.sent.length === n + 1 && /^\s*Done\./.test(await v.text()) && !/newest one/.test(await v.text()), 'the next tap sends only the other one, and it is done'); await v.close();
  before = after; v = await open(make('e', [8], 'en', 'made-up-church-gone')); await v.tap();
  check(/could not reach the church this link belongs to, so the emails have not been stopped/.test(await v.text()) && !changed(before, await docs(HOME)) && v.sent.every(r => r.url().includes('/made-up-church-gone/')), 'a church that can’t be reached: it says so, and writes nothing anywhere else'); await v.close();
  // Any other "no" of Google's is not "already used": nothing was stopped, and it says so
  for (const message of ['Requests to this API must use an API key.', 'App Check token is invalid.', '']) {
    v = await open(make('e', [8])); v.over = () => [403, { error: { code: 403, status: 'PERMISSION_DENIED', message } }]; await v.tap(); t = await v.text();
    check(/have not been stopped/.test(t) && !/already been used/.test(t) && (await v.page.isEnabled('#stop')), 'a refusal in other words (“' + message + '”): not stopped, and the button stays'); await v.close();
  }
  // The emulator's own words for a refusal by the rules, as its log prints them (tests/rules.test.mjs taps the button there)
  for (const end of ['false', 'Null value error.']) {
    v = await open(make('e', [8])); v.over = () => [403, { error: { code: 403, status: 'PERMISSION_DENIED', message: "\nfalse for 'update' @ L451, evaluation error at L455:24 for 'update' @ L455, false for 'update' @ L451, " + end + " for 'update' @ L455" } }]; await v.tap();
    check(/already been used, or it is too old/.test(await v.text()) && !(await v.page.isVisible('#stop')), 'the emulator’s refusal (“… ' + end + '”) is read as the rules’ own no'); await v.close();
  }
  // A browser from before 2018 has no AbortController: the tap still stops the emails
  v = await open(make('e', [1])); v.over = () => [200, {}]; await v.page.evaluate(() => { delete window.AbortController; }); await v.tap();
  check(/Done\./.test(await v.text()) && v.sent.length === 1 && !v.errs.length, 'an old browser without AbortController: the tap works'); await v.close();
  const kept = { church_hub_current: OTHER, ['church_hub_church:' + OTHER]: JSON.stringify({ apiKey: 'made-up', projectId: OTHER }), church_hub_pref_lang: 'af' };
  const device = p => p.evaluate(() => JSON.stringify(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])));
  const keptNow = JSON.stringify(Object.keys(kept).sort().map(k => [k, kept[k]]));
  let other = await docs(OTHER); v = await open(make('e', [8]), { kept }); await v.tap();
  check(stopped(await docs(HOME), 8) && !changed(other, await docs(OTHER)) && (await device(v.page)) === keptNow, 'a link that names no church: the built-in one, also where the device remembers another, and what the device keeps stays as it was'); await v.close();
  const mine = Object.assign({}, kept, { church_hub_current: 'made-up-church-six', 'church_hub_church:made-up-church-six': JSON.stringify({ apiKey: 'made-up', projectId: 'made-up-church-six' }) });
  before = await docs(HOME); v = await open(make('e', [1], 'en', OTHER), { kept: mine }); await v.tap(); after = await docs(OTHER);
  check(changed(other, after) === 'consents/s1' && stopped(after, 1) && !changed(before, await docs(HOME)) && (await device(v.page)) === JSON.stringify(Object.keys(mine).sort().map(k => [k, mine[k]])), 'a link with ?c= talks to that church, whatever the device remembers, and remembers nothing'); await v.close();

  /* ---------- languages, on a phone, with letters 5% wider ---------- */
  const says = { en: 'Stop these emails', af: 'Stop hierdie e-posse', zu: 'Misa la ma-imeyili', xh: 'Misa ezi imeyile', st: 'Emisa diimeile tsena' };
  for (const lang of Object.keys(says)) {
    v = await open(make('e', [1, 2], lang)); const wide = [];
    // letters about 5% wider than here: GitHub's and a phone's fonts can be
    const fits = () => v.page.evaluate(() => document.documentElement.scrollWidth <= 390 && [...document.querySelectorAll('#card > *:not([hidden])')].every(x => x.scrollWidth <= x.clientWidth + 1));
    const label = (await v.page.textContent('#stop')) === says[lang] && (await v.page.evaluate(() => document.documentElement.lang)) === lang;
    await v.page.evaluate(() => { document.body.style.letterSpacing = '.03em'; document.querySelectorAll('#card *').forEach(x => { x.style.letterSpacing = '.03em'; }); });
    wide.push(await fits());
    if (process.env.SHOTS) await v.page.screenshot({ path: process.env.SHOTS + '/ask-' + lang + '.png' });
    v.over = () => [404, { error: { code: 404, status: 'NOT_FOUND', message: 'The database (default) does not exist' } }]; await v.tap();
    wide.push(await fits());
    if (process.env.SHOTS) await v.page.screenshot({ path: process.env.SHOTS + '/trouble-' + lang + '.png' });
    v.over = () => [200, {}]; await v.tap();
    wide.push(await fits());
    if (process.env.SHOTS) await v.page.screenshot({ path: process.env.SHOTS + '/done-' + lang + '.png' });
    const noEnglish = lang === 'en' || !/Done|The weekly|one was already|Changed your mind|everyone/.test(await v.text());
    check(label && noEnglish && wide.every(Boolean) && !v.errs.length, lang + ': the link’s own language, and it fits a phone of 390px with wider letters'); await v.close();
  }
  v = await open(SITE + 'stop.html#e/af', { locale: 'af-ZA' }); check(/Hierdie skakel is nie volledig nie/.test(await v.text()), 'a link that can’t be read: the browser’s own language'); await v.close();
  await room.close();
};
