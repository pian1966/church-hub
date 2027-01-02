/* Church & Trellis – browser test, part: a phone that asks for the desktop website (js/desktop-hint.js).
 * One part of tests/app.test.js: node tests/app.test.js (or PARTS=desktop-hint). */
'use strict';
module.exports = async function (ctx) {
  const { check, browser, BASE } = ctx;
  console.log('Desktop site on a phone:');
  const open = async (width, height) => {
    const context = await browser.newContext({ viewport: { width, height }, screen: { width: 393, height: 873 }, hasTouch: true, isMobile: true });
    const page = await context.newPage(), errs = [];
    page.on('pageerror', e => errs.push(String(e)));
    await page.route(u => !u.href.startsWith('http://127.0.0.1'), r => r.abort());
    await page.goto(BASE + '?demo'); await page.waitForTimeout(1500);
    return { context, page, errs };
  };
  let s = await open(393, 873);
  check(!(await s.page.$('.desk-hint')), 'the ordinary phone page has no note');
  await s.context.close();
  s = await open(980, 2100);
  await s.page.evaluate(() => { const m = document.querySelector('meta[name=viewport]'); m.setAttribute('content', 'width=980'); window.dispatchEvent(new Event('resize')); });
  await s.page.waitForTimeout(600);
  const note = await s.page.$('.desk-hint');
  check(!!note && /Desktop site/.test(await note.textContent()), 'laid out 980 wide on a phone: the note says how to put it right');
  if (note) {
    if (process.env.SHOT) await s.page.screenshot({ path: process.env.SHOT });
    await s.page.evaluate(() => I18n.set('af')); await s.page.waitForTimeout(1200);
    check(/Maak jou webblaaier oop/.test(await s.page.textContent('.desk-hint')), '…in the language chosen');
    await s.page.click('.desk-hint button'); await s.page.waitForTimeout(300);
    check(!(await s.page.$('.desk-hint')), 'Close takes it away');
    await s.page.reload(); await s.page.waitForTimeout(1500);
    check(!(await s.page.$('.desk-hint')), '…and it stays away on this device');
  }
  check(s.errs.length === 0, 'no errors' + (s.errs.length ? ': ' + s.errs.slice(0, 3).join(' | ') : ''));
  await s.context.close();
};
