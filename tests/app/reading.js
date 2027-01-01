/* Church & Trellis – browser test, part: Bible reading (js/mod-reading.js; the rules are tested in tests/reading.test.js).
 * One part of tests/app.test.js, which starts the browser and runs every part in turn: node tests/app.test.js */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session } = ctx;
  console.log('Bible reading:');
  let s = await session('linda.pillay@example.com', seedDocs());
  await s.go('home'); check(!(await s.page.$('nav a[href="#/reading"]')), 'Bible reading is off until it is switched on');
  await finish(s);

  const seed = seedDocs(); seed['settings/church'].modules = Object.assign({}, seed['settings/church'].modules, { reading: true });
  s = await session('tim.jacobs@example.com', seed);   // a church member
  await s.go('reading'); let t = await s.text();
  check(/M’Cheyne’s plan/.test(t) && await s.page.isVisible('[data-act="reading:startplan"]') && !(await s.page.$('.rd-row')), 'before starting there is only a friendly start page');
  await s.page.click('[data-act="reading:startplan"]'); await s.page.waitForSelector('#rd-start');
  check(/Day 1 is the day you start/.test(await s.page.textContent('.dlg-body')), 'starting asks which day is day 1');
  await s.page.click('[data-act="reading:begin"]'); await s.page.waitForSelector('.rd-row');
  t = await s.text();
  check((await s.page.$$('.rd-row')).length === 4 && /Day 1 of 365/.test(t) && /Genesis 1/.test(t) && /Acts 1/.test(t) && /For the family/.test(t) && /On your own/.test(t), 'day 1 shows the four readings in two groups');
  check(!/In the beginning/.test(t), 'no Bible text is shown, only where to read');
  await s.page.click('.rd-row[data-i="0"]');
  check(await s.page.getAttribute('.rd-row[data-i="0"]', 'aria-checked') === 'true' && !(await s.page.$('.rd-well')), 'tapping a reading ticks it');
  await s.go('home'); await s.page.waitForSelector('.rd-home');
  check(/Today’s Bible reading/.test(await s.page.textContent('.rd-home')) && (await s.page.$$('.rd-home .rd-row')).length === 4 && await s.page.getAttribute('.rd-home .rd-row[data-i="0"]', 'aria-checked') === 'true', 'Home shows today’s readings, and the tick is there');
  await s.page.click('.rd-home .rd-row[data-i="1"]'); await s.page.click('.rd-home .rd-row[data-i="2"]'); await s.page.click('.rd-home .rd-row[data-i="3"]');
  check(/Today’s reading is done/.test(await s.page.textContent('.rd-home')), 'ticking all four on Home finishes the day');
  await s.go('reading/progress'); t = await s.text();
  check((await s.page.$$('.rd-cell')).length >= 365 && /1 day finished/.test(t) && /up to date/.test(t) && !(await s.page.$('.rd-key + .rd-key')), 'How it’s going shows the year and one day finished');
  await s.page.click('.rd-grid .rd-cell[data-d="9"]'); await s.page.waitForSelector('.rd-open .rd-row');
  check(/Day 9/.test(await s.page.textContent('.rd-open')) && /Genesis 9-10/.test(await s.page.textContent('.rd-open')), 'tap a day to see and tick its readings');
  // Start again on an earlier date: the days since then are open to catch up on
  check(!(await s.page.isVisible('[data-act="reading:change"]')) && !(await s.page.isVisible('[data-act="reading:stop"]')), 'changing the date and stopping wait behind ☰');
  await s.page.click('.page-head details.menu > summary'); await s.page.click('[data-act="reading:change"]'); await s.page.waitForSelector('#rd-start');
  await s.page.evaluate(() => { const d = new Date(Date.now() - 3 * 864e5), p = n => (n < 10 ? '0' : '') + n; document.getElementById('rd-start').value = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); });
  await s.page.click('[data-act="reading:begin"]'); await s.go('reading'); await s.page.waitForSelector('.rd-catch');
  check(/You have \d+ earlier days? not ticked yet/.test(await s.page.textContent('.rd-catch')) && /Day 4 of 365/.test(await s.text()), 'an earlier start date shows the days to catch up on, without any shaming');
  // Stopping forgets the ticks
  await s.page.click('.page-head details.menu > summary'); await s.page.click('[data-act="reading:stop"]'); await s.page.waitForSelector('[data-act="reading:stopnow"]'); await s.page.click('[data-act="reading:stopnow"]');
  await s.page.waitForSelector('[data-act="reading:startplan"]');
  await s.go('home'); check(!(await s.page.$('.rd-home')), 'after stopping there is no card on Home');
  await finish(s);
};
