/* Church & Trellis – browser test, part: birthdays and wedding anniversaries (js/celebrate.js, js/celebrate-ui.js):
 * the card on your own day, 🎂 / 💍 in the church directory for people who agreed to it, Birthdays this week, the Pastors'
 * "May be a hard day", and turning it off on Me. The rules are tested in tests/celebrate.test.js.
 * One part of tests/app.test.js, which starts the browser and runs every part in turn: node tests/app.test.js */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session } = ctx;
  console.log('Birthdays and anniversaries:');
  const pad = n => String(n).padStart(2, '0');
  const now = new Date(), md = pad(now.getMonth() + 1) + '-' + pad(now.getDate());
  const other = pad(((now.getMonth() + 6) % 12) + 1) + '-15';   // half a year away
  const day = (y, m) => y + '-' + m;
  const docs = over => { const d = seedDocs(); over(d); return d; };

  /* ---------- your own birthday: the card on Home and Me; nothing on another day ---------- */
  let s = await session('tim.jacobs@example.com', docs(d => { d['details/p14'].birthDate = day(1980, md); }));
  await s.go('home'); await s.page.waitForSelector('main h1');
  check(!!(await s.page.$('.cel-card')) && /Happy birthday, Tim!/.test(await s.text()), 'on your birthday Home has a card');
  await s.go('me'); await s.page.waitForSelector('main h1');
  check(!!(await s.page.$('.cel-card')), '…and so does Me');
  // no switch to turn it off any more
  check(!(await s.page.$('#me-celebrate')) && !/Celebrate my birthday and anniversary/.test(await s.text()), 'Me has no switch to turn celebrations off');
  await finish(s);

  s = await session('tim.jacobs@example.com', docs(d => { d['details/p14'].birthDate = day(1980, other); }));
  await s.go('home'); await s.page.waitForSelector('main h1');
  check(!(await s.page.$('.cel-card')), 'on any other day: no card');
  await finish(s);

  /* ---------- a widowed person's wedding anniversary is never celebrated ---------- */
  s = await session('tim.jacobs@example.com', docs(d => { Object.assign(d['details/p14'], { maritalStatus: 'Widowed', keyDates: [{ label: 'Wedding anniversary', date: day(2008, md) }] }); }));
  await s.go('home'); await s.page.waitForSelector('main h1');
  check(!(await s.page.$('.cel-card')) && !/anniversary/i.test(await s.page.textContent('.page-head')), 'widowed: no anniversary card');
  await finish(s);

  /* ---------- the church directory: 🎂 only for people whose entry carries the day ---------- */
  s = await session('tim.jacobs@example.com', docs(d => {
    d['directory/p15'] = { firstName: 'Clare', lastName: 'Jacobs', preferredName: '', birthDay: md };
    d['directory/p17'] = Object.assign({}, d['directory/p17'] || { firstName: 'X', lastName: 'Y', preferredName: '' });
    delete d['directory/p17'].birthDay;
  }));
  await s.go('people'); await s.page.waitForSelector('.pp-row');
  const clare = await s.page.textContent('a.pp-row[href="#/people/p/p15"]').catch(() => '');
  check(/Birthday today/.test(clare), 'a Church Partner sees 🎂 beside someone in the directory on their birthday');
  check(!/\b(19|20)\d\d\b/.test(clare), '…without a year');
  check((await s.page.$$('a.pp-row:has-text("Birthday today")')).length === 1, '…and nobody else has one');
  await s.go('people/p/p15'); await s.page.waitForSelector('main h1');
  check(/Birthday today/.test(await s.page.textContent('.page-head')), '…and on their page');
  await finish(s);

  /* ---------- Pastors: Birthdays this week, nobody who has died, and a hard day ---------- */
  s = await session('thandi.mokoena@example.com', docs(d => {
    d['details/p15'].birthDate = day(1982, md);
    d['details/p17'] = Object.assign({}, d['details/p17'], { birthDate: day(1950, md), deceasedAt: '2025-03-01' });
    d['people/p17'] = Object.assign({}, d['people/p17'], { category: 'Deceased', active: false });
    d['details/p18'] = Object.assign({}, d['details/p18'], { maritalStatus: 'Widowed', lateSpouseId: 'p17' });
    d['details/p17'].deceasedAt = day(2020, md);
  }));
  await s.go('home'); await s.page.waitForSelector('main h1');
  const week = (await s.page.textContent('.cel-week-card').catch(() => '')) || '';
  check(/Birthdays and anniversaries this week/.test(week) && /Clare Jacobs/.test(week), 'a Pastor sees Birthdays and anniversaries this week on Home');
  check(/May be a hard day/.test(week), '…and, as a Pastor, someone whose husband or wife died on this day');
  check(!/Happy/.test(week), '…which is never a celebration');
  await s.settle();
  check(/pastoral reminders/.test(JSON.stringify(await s.docsNow())), '…and seeing it is written in the audit log');
  await s.page.waitForTimeout(1700); await s.settle();
  const dir15 = (await s.docsNow())['directory/p15'] || {};
  check(dir15.birthDay === md && !/\d{4}/.test(JSON.stringify(Object.assign({}, dir15, { _at: undefined }))), 'a Pastor signing in fills in the directory birthdays – the day only, never the year');
  await s.go('people/p/p17'); await s.page.waitForSelector('main h1');
  check(!/Birthday today/.test(await s.page.textContent('.page-head')), 'nobody who has died gets a 🎂');
  await finish(s);

  /* ---------- Send a message is there for a birthday a few days ahead too ---------- */
  const soon = new Date(now.getTime() + 3 * 86400000), soonMd = pad(soon.getMonth() + 1) + '-' + pad(soon.getDate());
  s = await session('thandi.mokoena@example.com', docs(d => { d['details/p15'].birthDate = day(1982, soonMd); }));
  await s.go('home'); await s.page.waitForSelector('.cel-week-card');
  check(!!(await s.page.$('.cel-week-card li.cel-later a.btn[href*="/birthday"]')), 'a birthday three days ahead has Send a message too');
  await finish(s);

  /* ---------- a wedding anniversary: Send a message goes to both of them ---------- */
  s = await session('thandi.mokoena@example.com', docs(d => {
    Object.assign(d['details/p14'], { maritalStatus: 'Married', spouseId: 'p15', keyDates: [{ label: 'Wedding anniversary', date: day(2008, md) }] });
    Object.assign(d['details/p15'], { maritalStatus: 'Married', spouseId: 'p14' });
  }));
  await s.go('home'); await s.page.waitForSelector('.cel-week-card');
  const href = await s.page.$eval('.cel-week-card a.btn', e => e.getAttribute('href'));
  check(/^#\/messages\/send\/people\/p1[45],p1[45]\/anniversary$/.test(href), 'the anniversary button on Home goes to both of the couple');
  await s.page.click('.cel-week-card a.btn'); await s.page.waitForSelector('#ms-body');
  check(!(await s.page.$('.ms-pick')) && /Tim Jacobs and Clare Jacobs|Clare Jacobs and Tim Jacobs/.test(await s.page.textContent('#ms-reach')) && /anniversary/i.test(await s.page.inputValue('#ms-body')), '…opens a message to both, with the anniversary words ready');
  await s.page.click('[data-act="messages:send"]'); await s.page.waitForSelector('#modal .overlay'); await s.page.click('[data-act="messages:sendnow"]'); await s.settle();
  check(Object.values(await s.docsNow()).some(d => d.kind === 'people' && d.to.slice().sort().join() === 'p14,p15'), '…and it is sent to both');
  await finish(s);

  /* ---------- Church Partners: Birthdays this week from the church directory – day and month only, a couple on one line ---------- */
  s = await session('tim.jacobs@example.com', docs(d => {
    d['directory/p15'] = { firstName: 'Clare', lastName: 'Jacobs', preferredName: '', birthDay: soonMd };
    d['directory/p16'] = { firstName: 'Ben', lastName: 'Smith', preferredName: '', weddingDay: soonMd, shareSpouse: 'Ann Smith' };
    d['directory/p17'] = { firstName: 'Ann', lastName: 'Smith', preferredName: '', weddingDay: soonMd, shareSpouse: 'Ben Smith' };
  }));
  await s.go('home'); await s.page.waitForSelector('.cel-week-card');
  const cp = await s.page.textContent('.cel-week-card');
  check(/Clare Jacobs/.test(cp) && /Birthday/.test(cp), 'a Church Partner sees Birthdays and anniversaries this week from the church directory');
  check(/Ben Smith and Ann Smith|Ann Smith and Ben Smith/.test(cp) && (cp.match(/Wedding anniversary/g) || []).length === 1, '…a couple on one line');
  check(!/\b(19|20)\d\d\b|Married \d/.test(cp) && !(await s.page.$('.cel-week-card a.btn[href*="/messages/"]')) && !/May be a hard day/.test(cp), '…never a year, an age, a Send a message button or a hard day');
  check(!!(await s.page.$('.cel-week-card a[href="#/people/p/p15"]')), '…and a name opens the person’s page in the directory');
  await finish(s);
  // an attendee sees the card only when "See the church directory" is ticked for them
  const dirSeed = docs(d => { d['directory/p15'] = { firstName: 'Clare', lastName: 'Jacobs', preferredName: '', birthDay: soonMd }; });
  s = await session('jason.naidoo@example.com', dirSeed);
  await s.go('home'); await s.page.waitForSelector('main h1');
  check(!(await s.page.$('.cel-week-card')), 'an attendee without “See the church directory” gets no Birthdays this week');
  await finish(s);
  const dirTicked = Object.assign({}, dirSeed, { 'settings/church': Object.assign({}, dirSeed['settings/church'], { attendeeCan: ['names', 'write', 'directory'] }) });
  s = await session('jason.naidoo@example.com', dirTicked);
  await s.go('home'); await s.page.waitForSelector('main h1');
  check(!!(await s.page.$('.cel-week-card')) && /Clare Jacobs/.test((await s.page.textContent('.cel-week-card').catch(() => '')) || ''), '…and with it ticked, they do');
  await finish(s);

  /* ---------- members don't get Birthdays this week ---------- */
  s = await session('tim.jacobs@example.com', docs(d => { d['details/p15'].birthDate = day(1982, md); }));
  await s.go('home'); await s.page.waitForSelector('main h1');
  check(!(await s.page.$('.cel-week-card')), 'a member who leads no group and nobody in the directory has a date this week: no Birthdays this week');
  await finish(s);
};
