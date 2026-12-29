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
};
