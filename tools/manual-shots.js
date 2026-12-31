/* Church & Trellis – the manual's screenshot robot.
 *
 * Opens the app in a real browser at phone width (390px), signs in to the made-up DEMO church as a volunteer, a roster coordinator
 * or a department leader (or shows the sign-in screen), follows the taps listed in docs/manual/shots.json, puts a soft ring round the
 * button the manual is talking about, and saves each screen to docs/manual/img/. Demo data only: nothing real, no keys, no internet.
 *
 *   node tools/manual-shots.js            takes every screenshot again (writes docs/manual/img/*.png)
 *   node tools/manual-shots.js --verify   follows every tap and checks the words, writes nothing (this is what the browser test runs)
 *   node tools/manual-shots.js --only id  only that screenshot
 *
 * Needs Playwright and a Chrome: npm i --no-save playwright && npx playwright install chromium   (or CHROME=/path/to/chrome)
 * docs/manual/README.md says how to add a screenshot. The words found on every screen visited are what the manual's **bold** button
 * names are checked against (tests/app/manual.js).
 */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'docs', 'manual');

/* ---------- a tiny web server for the app (like tests/app.test.js) ---------- */
function serve() {
  return new Promise(res => {
    const srv = http.createServer((req, rsp) => {
      let f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
      if (f.startsWith(ROOT) && fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rsp.writeHead(404); return rsp.end(); }
      rsp.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.md': 'text/plain; charset=utf-8' }[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(rsp);
    }).listen(0, '127.0.0.1', () => res(srv));
  });
}

/** Everything a person could read or tap on the screen, as plain lines (spaces squeezed, icons and arrows kept out of the way). */
const WORDS = () => {
  const out = new Set(), add = s => { s = (s || '').replace(/\s+/g, ' ').trim(); if (s && s.length < 300) out.add(s); };
  document.querySelectorAll('button, a, summary, label, option, h1, h2, h3, h4, th, legend, [role=tab], [role=button], .chip, .tag, .seg *').forEach(e => {
    add(e.innerText || e.textContent);
    ['title', 'aria-label', 'placeholder', 'data-tip'].forEach(a => add(e.getAttribute && e.getAttribute(a)));
  });
  document.querySelectorAll('[title], [aria-label], [placeholder]').forEach(e => ['title', 'aria-label', 'placeholder'].forEach(a => add(e.getAttribute(a))));
  document.querySelectorAll('p, li, td, .lead').forEach(e => add(e.innerText));
  return Array.from(out);
};

/** The element a step or a ring means: { text: 'Join this team' } (a button, link, tab or label showing that text) or { css: '…' }. */
async function find(page, t) {
  if (t.css) { const l = page.locator(t.css); const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; }
  const esc = t.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), re = new RegExp(t.exact ? '^\\s*' + esc + '\\s*$' : esc, 'i');
  const l = page.locator('button, a, summary, label, [role=tab], [role=button], select, input, h1, h2, h3, .chip, .tag').filter({ hasText: re }), n = await l.count();
  for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i);
  // an icon button shows its name only as a tooltip
  const tl = page.getByTitle(re), k = await tl.count();
  for (let i = 0; i < k; i++) if (await tl.nth(i).isVisible()) return tl.nth(i);
  return null;
}

const RING = 'outline:3px solid #E8821E !important;outline-offset:3px !important;border-radius:10px !important;box-shadow:0 0 0 7px rgba(232,130,30,.22) !important;';

/**
 * Follow every entry of docs/manual/shots.json.
 * opts: { browser, base, write (save the pictures), only, log }
 * Returns { errors: [text…], words: Set, count }.
 */
async function run(opts) {
  const spec = JSON.parse(fs.readFileSync(path.join(DIR, 'shots.json'), 'utf8')), log = opts.log || (() => {});
  const errors = [], words = new Set(); let count = 0;
  const fake = fs.readFileSync(path.join(ROOT, 'tests', 'fake-firebase.js'), 'utf8');
  const W = spec.width || 390, H = spec.height || 844;
  for (const shot of spec.shots) {
    if (opts.only && shot.id !== opts.only) continue;
    const label = shot.id + ' (' + (shot.who || 'volunteer') + ')', fail = m => { errors.push(label + ': ' + m); log('  ✗ ' + label + ': ' + m); };
    const context = await opts.browser.newContext({ serviceWorkers: 'block', viewport: { width: shot.width || W, height: shot.height || H }, deviceScaleFactor: 2, colorScheme: shot.dark ? 'dark' : 'light', locale: 'en-ZA', timezoneId: 'Africa/Johannesburg' });
    await context.addInitScript(() => { window.HUB_NO_SEASONS = true; });   // the manual's pictures don't change with the church year
    const page = await context.newPage(), problems = [];
    if (spec.today) await page.clock.setFixedTime(new Date(spec.today));   // the robot always works on the day named in shots.json (the demo's dates are made from today's date)
    page.on('pageerror', e => problems.push(e.message));
    await page.route(u => !u.href.startsWith('http://127.0.0.1'), r => r.abort());   // no internet: nothing real can be fetched
    try {
      if (shot.who === 'signed-out') {   // the real sign-in screen: the church's own copy with the stand-in database, nobody signed in
        await page.addInitScript(([fakeSrc, email]) => { window.CHURCH_HUB_FIREBASE = { apiKey: 'test-only', projectId: 'demo-church-hub', authDomain: 'localhost', appId: 'test', googleWebClientId: '' }; (0, eval)(fakeSrc); window.__fake.seed({ 'roles/someone@example.com': { role: 'admin' } }); if (email) window.__fake.setUser({ email: email, emailVerified: true }); }, [fake, shot.user || '']);
        await page.goto(opts.base);
        await page.waitForSelector('.signin-card h1', { timeout: 8000 });   // (with "user": signed in with that address but given no access: the No access yet screen)
      } else {   // the demo church, signed in as one of the made-up people
        const id = spec.people[shot.who || 'volunteer'];
        if (!id) { fail('no person for "' + shot.who + '" in shots.json'); await context.close(); continue; }
        const DEMO = opts.base + '?demo';
        // "leads": a department the person leads and rosters themselves. The demo church has none and its data is shared with the tests, so this one page gets it
        // added as the sample data is made (the file is changed on its way to the page; nothing on disk changes).
        // "add": records a picture needs that the demo church doesn't have, added to the demo's lists in the same way (made-up people only).
        if (shot.leads || shot.add) {
          await page.route(/\/js\/sample\.js/, async route => {
            const r = await route.fetch(), body = await r.text();
            await route.fulfill({ response: r, body: body + '\n;(function (make) { makeSampleData = function () { var d = make(), add = ' + JSON.stringify(shot.add || {}) + '; d.teams.forEach(function (t) { if (t.id === ' + JSON.stringify(shot.leads || '') + ') { t.leaderIds = [' + JSON.stringify(id) + ']; t.rosteredBy = "leaders"; } }); Object.keys(add).forEach(function (k) { d[k] = (d[k] || []).concat(add[k]); }); return d; }; })(makeSampleData);\n' });
          });
        }
        await page.goto(DEMO); await page.selectOption('#si-any', id); await page.click('[data-act="hub:signinany"]');
        await page.waitForSelector('.app', { timeout: 8000 });
        if (shot.route) { await page.goto(DEMO + '#/' + shot.route); }
        await page.waitForTimeout(250);
      }
      const seen = async () => (await page.evaluate(WORDS)).forEach(w => words.add(w));
      await seen();
      for (const st of shot.steps || []) {
        if (st.click) {
          const el = await find(page, st.click);
          if (!el) { fail('cannot find "' + (st.click.text || st.click.css) + '" to tap'); break; }
          await el.click(); await page.waitForTimeout(st.wait || 250);
        } else if (st.fill) {
          const el = await find(page, st.fill);
          if (!el) { fail('cannot find "' + (st.fill.text || st.fill.css) + '" to fill in'); break; }
          await el.fill(st.value || ''); await page.waitForTimeout(150);
        } else if (st.goto !== undefined) { await page.goto(opts.base + '?demo#/' + st.goto); await page.waitForTimeout(st.wait || 300); }
        else if (st.wait) await page.waitForTimeout(st.wait);
        await seen();
      }
      for (const text of shot.mustShow || []) if (!(await page.evaluate(WORDS)).some(w => w.toLowerCase().includes(text.toLowerCase()))) fail('the screen does not show "' + text + '"');
      let ringed = null;
      if (shot.ring) {
        ringed = await find(page, shot.ring);
        if (!ringed) fail('cannot find "' + (shot.ring.text || shot.ring.css) + '" to ring');
        else { await ringed.scrollIntoViewIfNeeded(); await ringed.evaluate(e => { if (!e.closest('#modal') && e.getBoundingClientRect().bottom > innerHeight - 90) e.scrollIntoView({ block: 'center' }); });   // not half under the bar at the foot
          await ringed.evaluate((e, css) => { e.setAttribute('data-manual-ring', '1'); e.style.cssText += ';' + css + (e.closest('.seg') ? 'outline-offset:-3px !important;box-shadow:none !important;' : ''); }, RING);   // a tab's ring stays inside it: the row of tabs clips what stands outside
          await page.waitForTimeout(100); }
      }
      await page.evaluate(() => { const a = document.activeElement; if (a && a.blur) a.blur(); });   // no blue typing ring in the picture
      if (problems.length) fail('the app reported an error: ' + problems[0]);
      if (opts.write && !errors.some(e => e.startsWith(label))) {
        fs.mkdirSync(path.join(DIR, 'img'), { recursive: true });
        await page.screenshot({ path: path.join(DIR, 'img', shot.file), fullPage: !!shot.full });
        log('  ✓ ' + shot.file);
      } else if (!errors.some(e => e.startsWith(label))) log('  ✓ ' + label);
      count++;
    } catch (e) { fail(String(e.message || e).split('\n')[0]); }
    await context.close();
  }
  return { errors, words, count };
}

module.exports = { run, serve, DIR, ROOT };

if (require.main === module) {
  (async () => {
    let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.error('Playwright is needed: npm i --no-save playwright && npx playwright install chromium (or set CHROME to a Chrome)'); process.exit(2); }
    const a = process.argv.slice(2), verify = a.includes('--verify'), only = a.includes('--only') ? a[a.indexOf('--only') + 1] : '';
    const srv = await serve(), browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
    const r = await run({ browser, base: 'http://127.0.0.1:' + srv.address().port + '/index.html', write: !verify, only, log: console.log });
    await browser.close(); srv.close();
    console.log(r.errors.length ? '\n' + r.errors.length + ' problem(s)' : '\n' + r.count + ' screen(s) ' + (verify ? 'checked' : 'saved to docs/manual/img/'));
    process.exit(r.errors.length ? 1 : 0);
  })().catch(e => { console.error(e); process.exit(1); });
}
