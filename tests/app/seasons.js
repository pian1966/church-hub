/* Church & Trellis – browser test, part: pictures for the church year (js/seasons.js, js/banners.js): the season's picture in place
 * of the page's own on its dates, Plain stays plain, the church's tick for each season and each person's own switch.
 * One part of tests/app.test.js: node tests/app.test.js (or PARTS=seasons). */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session } = ctx;
  console.log('Pictures for the church year:');
  const AT = { date: '2027-05-23T10:00:00' };   // Trinity Sunday
  const open = async (email, more) => {
    const d = seedDocs();
    if (more) more(d);
    const s = await session(email, d, AT);
    await s.page.evaluate(() => { window.HUB_NO_SEASONS = false; });   // this part is about the seasons
    return s;
  };
  const head = async (s, r) => { await s.go(r); await s.page.waitForSelector('main .page-head, main .me-who', { state: 'attached' }); return s.page.$eval('main .page-head, main .me-who', h => h.className); };
  const ADMIN = 'linda.pillay@example.com';

  let s = await open(ADMIN);
  check((await head(s, 'library')).includes('sn-trinity') && (await head(s, 'rosters')).includes('sn-trinity') && (await head(s, 'home')).includes('sn-trinity'), 'on Trinity Sunday every page has the season’s picture');
  check((await head(s, 'me')).includes('sn-trinity') && !!(await s.page.$('main .me-who .av')), 'Me keeps the photo or initials');
  await head(s, 'settings/colours');
  check((await s.page.$$('#st-seasons [data-act="settings:season"]')).length === 11 && (await s.page.textContent('#st-seasons')).includes('23 May 2027'), 'Settings lists the eleven seasons with their dates');
  await s.page.click('[data-act="settings:season"][data-v="trinity"]'); await s.settle();
  check(String((await s.docsNow())['settings/church'].seasonsOff) === 'trinity', 'only the season switched off is saved');
  check(!(await head(s, 'library')).includes(' sn'), 'a season the church switched off shows the ordinary picture');
  await head(s, 'settings/colours'); await s.page.click('[data-act="settings:season"][data-v="trinity"]'); await s.settle();
  check((await head(s, 'library')).includes('sn-trinity'), 'and it comes back when ticked again');
  await head(s, 'me/themes'); await s.page.click('[data-act="me:myseasons"]'); await s.settle();
  check(!(await head(s, 'library')).includes(' sn'), 'a person can switch the pictures off on their device');
  await head(s, 'me/themes'); await s.page.click('[data-act="me:myseasons"]'); await s.settle();
  await head(s, 'me/themes'); await s.page.click('[data-act="me:mylook"][data-v="plain"]'); await s.settle();
  const plain = await head(s, 'library');
  check(!plain.includes('hero') && !plain.includes(' sn'), 'a person whose look is Plain stays plain');
  await finish(s);

  s = await open(ADMIN, d => { d['settings/church'].look = 'line'; });
  check((await head(s, 'library')).includes('sn-trinity'), 'with Warm line art the season’s picture shows too');
  await finish(s);

  s = await open(ADMIN, d => { d['settings/church'].look = 'plain'; });
  check(!(await head(s, 'library')).includes(' sn'), 'a church that chose Plain has no season pictures');
  await finish(s);

  // The solid main button (css/design.css, js/main-colour.js): in the heading and at a window's foot, on a season's picture too
  s = await open(ADMIN);
  const look = sel => s.page.$eval(sel, e => {
    const rgb = c => c.match(/[\d.]+/g).slice(0, 3).map(Number), lum = c => { const f = rgb(c).map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
    const t = document.createElement('i'); t.style.color = 'var(--main)'; document.body.append(t); const main = getComputedStyle(t).color; t.remove();
    const c = getComputedStyle(e), a = lum(c.backgroundColor), b = lum(c.color), r = e.getBoundingClientRect(), front = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { solid: c.backgroundColor === main, ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), front: e.contains(front) }; });
  const good = l => l.solid && l.ratio >= 4.5 && l.front;
  for (const [colour, mode] of [['', 'light'], ['#E8590C', 'light'], ['#FFD400', 'light'], ['', 'dark'], ['#FFD400', 'dark']]) {
    await head(s, 'home'); await s.page.evaluate(([c, m]) => { Store.pref('myColor', c); Store.pref('mode', m); document.documentElement.removeAttribute('data-mode'); Hub.render(); }, [colour, mode]);
    await head(s, 'people'); await s.page.waitForTimeout(250);
    const heading = await look('.page-head [data-act="people:add"]');
    await s.page.click('.page-head [data-act="people:add"]'); await s.page.waitForSelector('#modal .dlg-foot .btn'); await s.page.evaluate(() => document.querySelector('#modal .dlg-foot').scrollIntoView());
    await s.page.mouse.move(2, 2); await s.page.waitForTimeout(250);
    const foot = await s.page.$$eval('#modal .dlg-foot > :is(.primary, .save)', b => b.length), win = await look('#modal .dlg-foot > :is(.primary, .save)');
    check(good(heading) && foot === 1 && good(win), (colour || 'the church’s own colour') + ', ' + mode + ': the main button is solid and easy to read, in the heading and at the foot of a window (' + heading.ratio.toFixed(1) + ' to 1)');
    await s.page.evaluate(() => Hub.closeModal());
  }
  await finish(s);
};
