/* Church & Trellis – browser test, part: the Church health card on an Administrator's Home (js/health.js, js/health-ui.js).
 * The rules are tested in tests/health.test.js. One part of tests/app.test.js, which starts the browser and runs every part in turn: node tests/app.test.js */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session } = ctx;
  /** Where the tests always are, also when all is clear: People → Church at a glance. */
  const always = async s => { await s.go('people'); await s.page.waitForSelector('#pp-stats #health-card', { state: 'attached' }); return s.page.textContent('#pp-stats #health-card'); };
  console.log('Church health card:');
  // An adult with no email and no mobile, and a group without a leader, are worth a look
  let seed = seedDocs();
  seed['people/p23'].email = ''; seed['people/p23'].mobile = '';
  const gid = Object.keys(seed).find(k => /^careGroups\//.test(k));
  if (gid) seed[gid].leaderIds = [];
  let s = await session('linda.pillay@example.com', seed); await s.go('home'); await s.page.waitForSelector('#health-card');
  let card = await s.page.textContent('#health-card');
  check(card.includes('Church health tests') && card.includes('adult has no email address or mobile number') && card.includes('Every 2 weeks'), 'an Administrator’s Home has a Church health card showing what needs a look, and how often');
  check(!gid || card.includes('has no leader'), '… including a group with no leader');
  check(card.includes('other check') || card.includes('All clear'), '… and says how many other checks are all clear');
  check(await s.page.getAttribute('#health-card a[href="#/people/p/p23"]', 'href') === '#/people/p/p23', 'the line opens the person to put it right');
  check(!card.includes('Naidoo') && !/@example\.com/.test(card), 'the card shows counts, not names or email addresses');
  await s.page.click('#health-card a[href="#/people/p/p23"]'); await s.settle();
  check((await s.text()).includes('Edit details'), '… and the page opens');
  await finish(s);

  // Put right, the line goes; Pastors do not see the card
  seed = seedDocs(); s = await session('linda.pillay@example.com', seed); card = await always(s); check(!card.includes('has no email address or mobile number'), 'when nothing is wrong with an item it is not listed'); await finish(s);
  s = await session('thandi.mokoena@example.com', seedDocs()); await s.go('home'); await s.page.waitForSelector('main h1');
  check(!(await s.page.$('#health-card')), 'a Pastor does not see the Church health card');
  await finish(s);
  // All clear: no card on Home; the tests are still in People → Church at a glance
  s = await session('linda.pillay@example.com', seedDocs()); await s.go('home'); await s.page.waitForSelector('main h1');
  // Every test set to one thing to look at, then to none: the made-up church's own answers change with the date
  await s.page.evaluate(() => { const run = Health.run; window.__n = 1; Health.run = d => run(d).map(c => Object.assign({}, c, { count: window.__n })); Store.version = () => 'n' + window.__n; Hub.render(); });
  check(!!(await s.page.$('#health-card')), 'something to look at: the card is on Home');
  await s.page.evaluate(() => { window.__n = 0; Hub.render(); });
  check(!(await s.page.$('#health-card')), 'all clear: no card on Home');
  await s.go('people'); await s.page.click('#pp-stats > summary');
  check(/All clear/.test(await s.page.textContent('#pp-stats #health-card')), '…and People → Church at a glance still has the tests, saying all clear');
  await finish(s);

  // Petty cash lines: only once it is switched on
  s = await session('linda.pillay@example.com', seedDocs());
  check(!/petty cash/i.test(await always(s)), 'with Petty cash off, the card says nothing about it');
  await finish(s);
  seed = seedDocs(); seed['settings/church'].modules.petty = true;
  s = await session('linda.pillay@example.com', seed); await s.go('home'); await s.page.waitForSelector('#health-card a[href="#/petty/spends"]');
  card = await s.page.textContent('#health-card');
  check(/1 petty cash spend still needs its slip/.test(card), 'with Petty cash on, the card counts what needs a look');
  check(!/Craft supplies|office wallet|Grace/i.test(card), '… counts only, no names of people, tins or spends');
  await s.page.click('#health-card a[href="#/petty/spends"]'); await s.settle();
  check(/All spends/.test(await s.text()), '… and the line opens the page');
  await finish(s);

  // Pastoral care reminders by email: the care robot's two counts, only while the reminders are on
  seed = seedDocs(); seed['settings/church'].modules.visits = true; seed['settings/church'].careRemindOn = true;
  seed['robotStatus/care'] = { lastRun: '2026-12-24T05:00:00.000Z', sentMail: 5, failed: 2, noCopy: 1, flags: 3, mailWaiting: 0, state: 'reminders are on' };
  s = await session('linda.pillay@example.com', seed, { ua: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36' }); await s.go('home');
  await s.page.waitForFunction(() => /pastoral care reminders/.test((document.getElementById('health-card') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => {});
  card = await s.page.textContent('#health-card');
  check(/2 pastoral care reminders could not be sent at the last run/.test(card) && /1 person who helps with pastoral care has a reminder address/.test(card) && !/\b3 /.test(card), 'reminders that could not be sent and a missing address each have a line, with counts only');
  check(await s.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), '… and the card fits at 390 px');
  const to = await s.page.$$eval('#health-card li a', a => a.filter(x => /pastoral care/.test(x.textContent) && /remind/.test(x.textContent)).map(x => x.getAttribute('href')).join());
  check(to === '#/settings/reminders,#/people', '… each opening the page to put it right (' + to + ')');
  await finish(s);
  seed['settings/church'].careRemindOn = false; s = await session('linda.pillay@example.com', seed); await always(s); await s.settle();
  check(!/pastoral care reminder|helps with pastoral care/.test(await s.page.textContent('#health-card')), 'with those reminders off, neither line is there'); await finish(s);
};
