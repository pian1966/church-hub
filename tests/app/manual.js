/* Church & Trellis – browser test, part: the manual (manual/, docs/manual/; tools/manual-shots.js).
 * Follows every tap in docs/manual/shots.json on real screens of the demo church (as a volunteer, a roster coordinator and a department
 * leader, and the sign-in screen), then checks that every **bold** button, tab or menu name in the manual is on a screen the robot visited,
 * and that the manual page itself works at phone width: menu, search as you type, a picture, Next page, light and dark.
 * The quick checks that need no browser (pictures exist, version lines, names in the app's words) are in tests/manual.test.js.
 * One part of tests/app.test.js, which starts the browser and runs every part in turn: node tests/app.test.js */
'use strict';
module.exports = async function (ctx) {
  const { check, browser, BASE, fs, path, ROOT } = ctx;
  const C = require(path.join(ROOT, 'manual', 'manual-core.js')), robot = require(path.join(ROOT, 'tools', 'manual-shots.js'));
  console.log('Manual:');

  /* ---------- every tap in shots.json, on real screens ---------- */
  const r = await robot.run({ browser, base: BASE, write: false });
  check(r.errors.length === 0 && r.count > 0, 'the screenshot robot follows every tap and finds every ring (' + r.count + ' screens)' + (r.errors.length ? ': ' + r.errors.slice(0, 3).join(' | ') : ''));

  /* ---------- every **bold** name is on a screen ---------- */
  const spec = JSON.parse(fs.readFileSync(path.join(robot.DIR, 'shots.json'), 'utf8')), index = JSON.parse(fs.readFileSync(path.join(robot.DIR, 'manual.json'), 'utf8')), words = Array.from(r.words);
  let names = 0, missing = [];
  index.manuals.forEach(m => m.pages.forEach(p => C.analyse(fs.readFileSync(path.join(robot.DIR, m.id, p.file), 'utf8')).bold.forEach(b => {
    if (b in (spec.sourceOnly || {})) return; names++;
    if (!C.onScreen(words, b)) missing.push(m.id + '/' + p.file + ': ' + b);
  })));
  check(names > 10 && missing.length === 0, 'every **bold** button, tab and menu name in the manual is on a real screen (' + names + ' names)' + (missing.length ? ' – not found: ' + missing.join(' | ') : ''));
  check(!C.onScreen(words, 'Sign in with Googel') && C.onScreen(words, 'Sign in with Google'), 'a name that is not on any screen is found out');

  /* ---------- the manual page, at phone width ---------- */
  const ORIGIN = BASE.slice(0, BASE.indexOf('/index.html')), errs = [];
  const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } }), page = await context.newPage();
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|favicon/.test(m.text())) errs.push(m.text()); });
  await page.route(u => !u.href.startsWith('http://127.0.0.1'), x => x.abort());
  await page.goto(ORIGIN + '/manual/index.html'); await page.waitForSelector('.cards .card');
  const front = await page.textContent('main');
  check(/Checked against version \d+\.\d+\.\d+/.test(front) && (await page.$$('.cards .card')).length === 2 && /Volunteer manual/.test(front) && /Roster coordinator manual/.test(front), 'the front page shows both manuals and "Checked against version x.y.z"');
  check(!(await page.isVisible('#menu')) , 'on a phone the menu is closed until ☰ is tapped');
  await page.click('#menu-btn');
  check(await page.isVisible('#menu') && await page.isVisible('#q'), '☰ opens the menu, with the search box');
  await page.fill('#q', 'sign'); await page.waitForSelector('#results a');
  check(/Signing in/.test(await page.textContent('#results')), 'search narrows as you type: "sign" finds Signing in');
  await page.fill('#q', 'zzzqq'); check(/Nothing found/.test(await page.textContent('#results')), 'nothing matches: it says so');
  await page.fill('#q', 'who does what'); await page.click('#results a >> nth=0');
  await page.waitForFunction(() => /who-does-what$/.test(location.hash) && (document.querySelector('main h1') || {}).textContent === 'Who does what', null, { timeout: 8000 }).catch(() => {});
  check(/#\/coordinator\/who-does-what$/.test(page.url()) && (await page.textContent('main h1')) === 'Who does what', 'tapping a result opens the page');
  await page.$$eval('main img', a => a.forEach(i => { i.loading = 'eager'; }));   // the pictures load as you scroll to them: a longer page leaves the last one waiting
  await page.waitForFunction(() => Array.from(document.images).every(i => i.complete));
  const imgs = await page.$$eval('main img', a => a.map(i => i.naturalWidth));
  check(imgs.length === 1 && imgs.every(w => w > 300), 'the page shows its pictures (' + imgs.length + ')');
  const fit = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  check(fit, 'nothing runs off the side of a 390px screen');
  check(await page.$$eval('main strong.ui', a => a.length) > 5 && /Checked against version/.test(await page.textContent('.meta')), 'button names are shown as little buttons, and the page says which version it was checked against');
  check(/Finding your way in Rosters/.test(await page.textContent('.nextpage')), 'a page offers the next page of its manual');
  await page.goto(ORIGIN + '/manual/index.html#/coordinator/department-leaders'); await page.waitForFunction(() => (document.querySelector('main h1') || {}).textContent === 'For department leaders', null, { timeout: 8000 }).catch(() => {});
  check(/Back to the front page/.test(await page.textContent('.nextpage')), 'the last page offers the front page instead of a Next page');
  await page.goto(ORIGIN + '/manual/index.html#/coordinator/who-does-what'); await page.waitForFunction(() => (document.querySelector('main h1') || {}).textContent === 'Who does what', null, { timeout: 8000 }).catch(() => {});
  await page.goto(ORIGIN + '/manual/index.html#/volunteer/signing-in'); await page.waitForFunction(() => (document.querySelector('main h1') || {}).textContent === 'Signing in', null, { timeout: 8000 }).catch(() => {});
  check((await page.textContent('main h1')) === 'Signing in' && (await page.$$eval('main figure', f => f.length)) >= 4, 'a page opens from its own address, with its pictures');
  const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const light = await bg(); await page.click('#theme-btn'); const dark = await bg();
  check(light !== dark && (await page.getAttribute('html', 'data-theme')) === 'dark', 'the light and dark button changes the colours');
  await page.goto(ORIGIN + '/manual/index.html#/volunteer/nowhere'); await page.waitForSelector('.cards');
  check((await page.textContent('main h1')) === 'Church & Trellis manual', 'an address that is not a page shows the front page');
  check(errs.length === 0, 'no errors on the manual page' + (errs.length ? ': ' + errs.slice(0, 2).join(' | ') : ''));
  await context.close();
};
