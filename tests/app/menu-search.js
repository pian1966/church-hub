/* Church & Trellis – browser test, part: the search box at the top of the menu (js/menu-search.js, `menuSearchBox` in js/app.js):
 * partial words, another word for an app, the heading with nothing under it, Escape and the x, Enter and the arrow keys, what a member
 * may not see staying hidden, the box emptying when a page opens, and the All apps window on a phone.
 * One part of tests/app.test.js, which starts the browser and runs every part in turn: node tests/app.test.js */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session } = ctx;
  console.log('Menu search:');
  const shown = s => s.page.$$eval('.side a.nav:not([hidden])', a => a.map(x => x.getAttribute('href')));
  const heads = s => s.page.$$eval('.side .nav-head:not([hidden])', h => h.map(x => x.textContent.trim()));

  let s = await session('thandi.mokoena@example.com', seedDocs());
  await s.go('home'); await s.page.waitForSelector('main h1');
  const all = await shown(s), allHeads = await heads(s);
  check(!!(await s.page.$('.side .msearch-in')) && (await s.page.getAttribute('.side .msearch-in', 'placeholder')) === 'Search the menu', 'the left-hand menu has a search box');
  check(all.length > 8 && allHeads.length >= 4, 'with nothing typed the whole menu shows, with its headings');
  const box = s.page.locator('.side .msearch-in');
  await box.fill('lea');
  let hits = await shown(s);
  check(hits.includes('#/leave') && !hits.includes('#/messages') && !hits.includes('#/home'), 'typing “lea” shows Leave and hides the rest');
  check((await heads(s)).length < allHeads.length && (await heads(s)).length >= 1, 'headings with nothing under them are hidden');
  await box.fill('ESS'); hits = await shown(s);
  check(hits.includes('#/messages') && !hits.includes('#/leave'), 'a bit from the middle of a name, in capitals, finds Messages');
  await box.fill('time off'); hits = await shown(s);
  check(hits.join() === '#/leave', '“time off” finds Leave by another word for it');
  await box.fill('zzzz');
  check((await shown(s)).length === 0 && !(await s.page.$eval('.side .msearch-none', e => e.hidden)) && /Nothing found/.test(await s.page.textContent('.side .msearch-none')), 'no match shows “Nothing found. Try a shorter word.”');
  await box.press('Escape');
  check((await box.inputValue()) === '' && (await shown(s)).length === all.length && (await heads(s)).length === allHeads.length, 'Escape empties the box and brings the whole menu back');
  await box.fill('leave');
  await s.page.click('.side .msearch-x');
  check((await box.inputValue()) === '' && (await shown(s)).length === all.length, 'the x empties it too');

  // Enter opens the first match; the arrow keys move; the box empties on the new page
  await box.fill('e'); await box.press('ArrowDown'); await box.press('ArrowDown');
  const second = (await shown(s))[1];
  check((await s.page.$eval('.side a.nav.sel', a => a.getAttribute('href'))) === second, 'the arrow keys move through the matches');
  await box.fill('time off'); await box.press('Enter'); await s.page.waitForSelector('main h1');
  await s.page.waitForFunction(() => location.hash === '#/leave');
  check((await s.page.locator('.side .msearch-in').inputValue()) === '' && (await shown(s)).length === all.length, 'Enter opens the first match and the box is empty on the new page');
  await box.fill('hol'); await s.page.locator('.side a.nav[href="#/leave"]').click(); await s.page.waitForTimeout(80);
  check((await s.page.locator('.side .msearch-in').inputValue()) === '' && (await shown(s)).length === all.length, 'tapping a result also empties the box');
  // the page is drawn again while someone is typing: what they typed, the filter and the cursor stay
  await s.page.locator('.side .msearch-in').fill('pe'); await s.page.locator('.side .msearch-in').focus();
  await s.page.evaluate(() => Hub.render());
  await s.page.waitForTimeout(80);
  check((await s.page.locator('.side .msearch-in').inputValue()) === 'pe' && (await shown(s)).includes('#/people') && !(await shown(s)).includes('#/messages') && await s.page.evaluate(() => document.activeElement && document.activeElement.classList.contains('msearch-in')),
    'when the page is drawn again what was typed stays filtered, and the cursor stays in the box');
  check(!s.errs.length, 'no errors on the page' + (s.errs.length ? ': ' + s.errs.join(' | ') : ''));
  await finish(s);

  // A member sees only some apps, and the search never shows the others
  s = await session('tim.jacobs@example.com', seedDocs());
  await s.go('home'); await s.page.waitForSelector('main h1');
  const mine = await shown(s);
  for (const word of ['petty', 'usage', 'privacy', 'import', 'settings']) {
    await s.page.locator('.side .msearch-in').fill(word);
    const found = await shown(s);
    check(!mine.includes('#/' + word) ? !found.includes('#/' + word) : true, 'a member searching “' + word + '” does not find an app that is hidden from them');
  }
  await s.page.locator('.side .msearch-in').fill('');
  check((await shown(s)).join() === mine.join(), 'a member’s own menu is the same after clearing');
  await finish(s);

  // On a phone the menu is the All apps window, with the same box at its top
  s = await session('thandi.mokoena@example.com', seedDocs(), { ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148' });
  await s.go('home'); await s.page.waitForSelector('main h1');
  await s.page.click('.tabbar [data-act="hub:menu"]'); await s.page.waitForSelector('#modal .msearch-in');
  const cards = () => s.page.$$eval('#modal a.appcard:not([hidden])', a => a.map(x => x.getAttribute('href')));
  const total = (await cards()).length;
  await s.page.locator('#modal .msearch-in').fill('holiday');
  check((await cards()).join() === '#/leave', 'on a phone, All apps has the box and finds Leave by “holiday”');
  check((await s.page.$$eval('#modal .band:not([hidden])', b => b.length)) === 1, '…and hides the headings with nothing under them');
  const h = await s.page.$eval('#modal .msearch-in', e => e.getBoundingClientRect().height);
  check(h >= 44, 'the box is at least 44 px high (' + Math.round(h) + ')');
  await s.page.locator('#modal .msearch-in').press('Escape');
  check((await cards()).length === total && !!(await s.page.$('#modal .overlay')), 'Escape with text only empties the box (the window stays open)');
  await s.page.locator('#modal .msearch-in').fill('leave'); await s.page.locator('#modal .msearch-in').press('Enter');
  await s.page.waitForFunction(() => location.hash === '#/leave');
  check(!(await s.page.$('#modal .overlay')), 'choosing a result closes the window and opens the page');
  await finish(s);
};
