/* Church & Trellis – browser test, part: the Usage page for Administrators and Pastors (js/usage.js, js/mod-usage.js).
 * The numbers are tested in tests/usage.test.js. One part of tests/app.test.js, which starts the browser and runs every part in turn: node tests/app.test.js */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session } = ctx;
  console.log('Usage page:');
  // Two Church Partners have opened the app; nothing has been recorded yet by the app itself (the live church starts with no usage records)
  let seed = seedDocs();
  const partners = Object.keys(seed).filter(k => /^people\//.test(k) && seed[k].category === 'Church Partner' && seed[k].familyRole !== 'child' && !/^(linda\.pillay|thandi\.mokoena)@/.test(seed[k].email || ''));   // not the people signing in below (their own page has no invite line)
  seed[partners[0]].appFirstSeen = '2026-11-02'; seed[partners[1]].appFirstSeen = '2026-11-10';
  let s = await session('linda.pillay@example.com', seed); await s.go('usage'); await s.page.waitForSelector('main h1');
  await s.page.waitForFunction(() => !document.querySelector('main').textContent.includes('Loading…'), null, { timeout: 8000 });
  let text = await s.text();
  check(text.includes('Usage') && text.includes('Who is on the app'), 'an Administrator can open Usage, which shows who is on the app');
  check(/\d+%/.test(text) && text.includes('Church Partners') && text.includes('Not invited yet'), '… with the share of Church Partners on the app, and who is invited or not');
  check(/On right now[\s\S]*Linda/.test(text), '… and shows who is on right now (the Administrator herself)');
  check(text.includes('How often it is used') && text.includes('Which version people have'), 'the records are fetched and the cards fill in');
  check(text.includes('Church Partners not on the app yet') && text.includes('Invite them'), '… and lists the Church Partners not on yet, with a way to invite them');
  check(!(await s.page.$('details.u-nums table')), 'the cards have no "See the numbers" tables');
  await s.page.click('[data-act="usage:who"][data-v="names"]');   // Who is on the app: the names only
  await s.page.waitForSelector('.u-names', { timeout: 4000 }).catch(() => {});
  const names = await s.page.$$eval('.u-names', els => els.map(e => e.textContent).join(' '));
  check(names.includes('Linda') && !names.includes('linda.pillay@example.com'), 'See the names: people on the app by name, with no contact details');
  await s.page.click('[data-act="usage:who"][data-v="numbers"]');
  check(!!(await s.page.$('.u-adopt')), '… and back to the numbers');
  if (await s.page.$('#u-notq')) {   // searching the Church Partners not on the app yet: partial typing, the whole list is searched
    const listed = await s.page.$$eval('#u-notlist li .grow', els => els.map(e => e.textContent)), part = listed[0].split(' ').pop().slice(0, 3).toLowerCase();
    await s.page.fill('#u-notq', part); await s.page.waitForFunction(() => document.querySelectorAll('#u-notlist li').length > 0, null, { timeout: 4000 }).catch(() => {});
    const found = await s.page.$$eval('#u-notlist li', els => els.map(e => e.textContent));
    check(found.length > 0 && found.some(t => t.toLowerCase().includes(part)), 'typing part of a name narrows the list of Church Partners not on the app yet');
    await s.page.fill('#u-notq', 'zzzqqq'); await s.page.waitForTimeout(500);
    check((await s.page.textContent('#u-notlist')).includes('No one matches'), '… and says so when no one matches');
    await s.page.fill('#u-notq', ''); await s.page.waitForTimeout(500);
  }
  check(!/@example\.com/.test(text), 'no email addresses are shown');
  check(text.includes('How much people use it') && text.includes('Not on the app yet'), 'the "How much people use it" card shows the levels');
  const pid = partners[0].split('/')[1];
  await s.go('people/p/' + pid); await s.page.waitForSelector('.badge-line .u-lv'); text = await s.text();
  check(text.includes('Using Church & Trellis since') && !!(await s.page.$('.badge-line .u-lv')), 'on a person’s page an Administrator sees how much they use the app');
  // Advanced search: a Usage group (invited, signed in, how much they use it)
  await s.go('people/search'); await s.page.waitForSelector('#adv');
  const grp = await s.page.$$eval('.adv-field[data-i="0"] optgroup', gs => gs.map(g => g.label + ': ' + [...g.querySelectorAll('option')].map(o => o.textContent).join('|')));
  const usageGroup = grp.find(g => g.startsWith('Usage:')) || '';
  check(/Using Church & Trellis/.test(usageGroup) && /Has been invited/.test(usageGroup) && /How much they use it/.test(usageGroup), 'Advanced search has a Usage group with invited, signed in and how much they use it');
  await s.page.selectOption('.adv-field[data-i="0"]', 'usageLevel'); await s.page.selectOption('.adv-v[data-i="0"]', 'Not on the app yet');
  await s.page.click('[data-act="people:advrun"]'); await s.page.waitForSelector('#adv-result');
  text = await s.page.textContent('#adv-result');
  check(!/Press Search to look up/.test(text) && !/Linda Pillay/.test(text) && /Pike|Tim|Thandi|Amy|\w+ \w+/.test(text), '… and searching on how much they use it finds people who are not on the app yet (not the Administrator, who is)');
  await finish(s);

  const seed2 = seedDocs(); seed2[partners[0]].appFirstSeen = '2026-11-02';
  s = await session('thandi.mokoena@example.com', seed2); await s.go('usage'); await s.page.waitForSelector('main h1');
  check((await s.text()).includes('Who is on the app'), 'a Pastor can open Usage too');
  await s.go('people/p/' + partners[0].split('/')[1]); await s.page.waitForSelector('main h1');
  check(!!(await s.page.$('.badge-line .u-lv')), 'a Pastor sees it on a person’s page too');
  await finish(s);

  // A member's own app notes that they opened it (and which parts) – their own record only; they can't open Usage
  const memberSeed = seedDocs(), tim = (memberSeed['roles/tim.jacobs@example.com'] || {}).personId;
  s = await session('tim.jacobs@example.com', memberSeed); await s.page.waitForTimeout(2200); await s.go('rosters'); await s.settle();
  let docs = await s.docsNow(), mine = docs['appUse/' + tim];
  check(!!mine && mine.id === tim && /^\d+\.\d+\.\d+$/.test(mine.version) && mine.platform === 'browser' && Object.values(mine.days || {}).some(d => d.n >= 1),
    'a member’s own app records that they opened it, with the version and how (a browser)');
  check(!!mine && Object.keys(mine).sort().join() === 'days,firstSeen,id,lastSeen,platform,version' && !JSON.stringify(mine).includes('@'), '… only counts – no name, email or anything they typed');
  check(Object.keys(docs).filter(k => /^appUse\//.test(k)).length === 1, '… and nobody else’s record');
  await s.go('usage'); await s.settle();
  { const mt = await s.text(); check(!mt.includes('Who is on the app') && !mt.includes('Which version people have') && !mt.includes('Version not known yet') && !(await s.page.$('.u-vrow')), 'a member cannot open Usage – no version list, no "not on the latest" button'); }
  await finish(s);

  // Administrators' own use counts too
  s = await session('linda.pillay@example.com', seedDocs()); await s.page.waitForTimeout(2200); await s.settle();
  docs = await s.docsNow(); const lindaId = (seedDocs()['roles/linda.pillay@example.com'] || {}).personId;
  check(!!docs['appUse/' + lindaId], 'an Administrator’s own use is recorded too');
  await finish(s);

  // With records: who is on right now, the parts, the versions and each person's level
  const seed3 = seedDocs(), pad = n => String(n).padStart(2, '0'), local = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const p0 = partners[0].split('/')[1], p1 = partners[1].split('/')[1], daysOf = (n, v) => Object.fromEntries(Array.from({ length: n }, (_, i) => [local(new Date(Date.now() - i * 864e5)), { n: 1, v }]));
  seed3[partners[0]].appFirstSeen = '2026-01-10'; seed3[partners[1]].appFirstSeen = '2026-01-10';
  seed3[partners[0]].email = 'made.up.one@example.com'; seed3[partners[1]].email = ''; seed3[partners[1]].mobile = '082 000 0001';
  const p2 = partners[2].split('/')[1], p3 = partners[3].split('/')[1];   // p2 is on the newest version; p3 has opened the app but has no version recorded yet
  seed3[partners[2]].appFirstSeen = '2026-01-10'; seed3[partners[3]].appFirstSeen = '2026-01-10';
  seed3['appUse/' + p0] = { id: p0, firstSeen: '2026-01-10', lastSeen: new Date().toISOString(), version: '0.9.0', platform: 'android', days: daysOf(20, { rosters: 3, people: 1, messages: 2, events: 1 }) };
  seed3['appUse/' + p1] = { id: p1, firstSeen: '2026-01-10', lastSeen: new Date(Date.now() - 40 * 864e5).toISOString(), version: '0.9.0', platform: 'app', days: {} };
  seed3['appUse/' + p2] = { id: p2, firstSeen: '2026-01-10', lastSeen: new Date().toISOString(), version: '99.0.0', platform: 'browser', days: {} };
  s = await session('thandi.mokoena@example.com', seed3); await s.go('usage'); await s.page.waitForFunction(() => !document.querySelector('main').textContent.includes('Loading…'), null, { timeout: 8000 });
  text = await s.text();
  const nameOf = d => (d.preferredName || d.firstName) + ' ' + d.lastName;
  check(text.includes('On right now') && text.includes(nameOf(seed3[partners[0]])), 'a Pastor sees who is on right now');
  check(/Most used parts[\s\S]*Rosters/.test(text) && text.includes('0.9.0') && text.includes('Android app'), '… the most used parts, the versions and how people open it');
  check(text.includes('Power user') && text.includes('Slipping away') && text.includes('Might need a nudge'), '… and each person’s level, with who might need a nudge');
  await s.go('people/p/' + p0); await s.page.waitForFunction(() => ((document.querySelector('.badge-line .u-lv') || {}).textContent || '').includes('Power'), null, { timeout: 8000 }).catch(() => {});
  const bl = await s.page.textContent('.badge-line .u-lv').catch(() => '');
  check(bl.includes('Power user'), 'the level shows on that person’s page');
  // Which version people have: tap a version to see who is on it (Administrators and Pastors only)
  const vtext = async () => (await s.page.textContent('#u-vpanel').catch(() => '')) || '';
  await s.go('usage'); await s.page.waitForSelector('.u-vrow', { timeout: 8000 });
  const rows = await s.page.$$eval('.u-vrow', els => els.map(e => e.textContent));
  check(rows[0].includes('99.0.0') && rows[0].includes('Latest') && !rows.find(r => r.includes('0.9.0')).includes('Latest'), 'the newest version is marked Latest, older ones are not');
  check(rows.some(r => r.includes('0.9.0')) && rows.some(r => r.includes('Version not known yet')), '… and "Version not known yet" is its own row, not counted as old');
  await s.page.click('.u-vrow[data-v="0.9.0"]'); await s.page.waitForSelector('#u-vpanel');
  let vt = await vtext();
  check(vt.includes(nameOf(seed3[partners[0]])) && vt.includes(nameOf(seed3[partners[1]])) && !vt.includes(nameOf(seed3[partners[2]])), 'tapping an old version lists the people on it, and only them');
  check(vt.includes('made.up.one@example.com') && vt.includes('082 000 0001') && /Last seen/.test(vt), '… with the sign-in email or cell number under the name, and when they were last seen');
  await s.page.click('[data-act="usage:vold"]'); await s.page.waitForSelector('#u-vpanel .u-pick');
  vt = await vtext(); const order = await s.page.$$eval('#u-vpanel .u-vp b', els => els.map(e => e.textContent));
  check(order.join() === [nameOf(seed3[partners[1]]), nameOf(seed3[partners[0]])].join() && !vt.includes(nameOf(seed3[partners[3]])) && !vt.includes(nameOf(seed3[partners[2]])), 'Show everyone not on the latest version: one list, oldest first, without the up-to-date or unknown ones');
  check(/Send a message to 2 people/.test(vt), '… with a message button for the people ticked');
  await s.page.uncheck('#u-vpanel .u-vp:first-child input'); await s.page.waitForFunction(() => /Send a message to 1 person/.test(document.getElementById('u-vpanel').textContent));
  await s.page.check('#u-vpanel .u-vp:first-child input'); await s.page.waitForFunction(() => /Send a message to 2 people/.test(document.getElementById('u-vpanel').textContent));
  await s.page.click('#u-vsend'); await s.page.waitForSelector('#ms-body');
  check((await s.page.inputValue('#ms-body')) === 'A new version of Church & Trellis is ready. Please close the app and open it again.', 'Send a message opens Messages to those people with the ready-made note');
  await s.go('usage'); await s.page.waitForSelector('.u-vrow'); await s.page.click('.u-vrow[data-v="*unknown"]'); await s.page.waitForSelector('#u-vpanel');
  vt = await vtext();
  check(vt.includes('Version not known yet') && vt.includes(nameOf(seed3[partners[3]])) && !vt.includes('Send a message to'), 'people with no version recorded are shown as "Version not known yet" (no follow-up button, they are not old)');
  await finish(s);

  // The demo (?demo): made-up usage, so the version list can be seen – by an Administrator and a Pastor, never by a member
  for (const [who, id] of [['an Administrator', 'p01'], ['a Pastor', 'p02'], ['a member', 'p14']]) {
    const context = await ctx.browser.newContext({ serviceWorkers: 'block' }), page = await context.newPage(), errs = [];
    page.on('pageerror', e => errs.push(e.message));
    await page.route(u => !u.href.startsWith('http://127.0.0.1'), r => r.abort());
    await page.goto(ctx.BASE + '?demo'); await page.selectOption('#si-any', id); await page.click('[data-act="hub:signinany"]');
    await page.goto(ctx.BASE + '?demo#/usage'); await page.waitForTimeout(500);
    if (who === 'a member') {
      check(!(await page.$('.u-vrow')) && !(await page.$('[data-act="usage:vold"]')) && !(await page.textContent('main')).includes('Which version people have'), 'demo as ' + who + ': no version list and no "not on the latest" button');
    } else {
      const n = await page.$$eval('.u-vrow', e => e.length);
      let ok = n > 0; if (ok && await page.$('[data-act="usage:vold"]')) { await page.click('[data-act="usage:vold"]'); await page.waitForSelector('#u-vpanel .u-vp'); ok = (await page.textContent('#u-vpanel')).includes('Send a message to'); }
      check(ok && errs.length === 0, 'demo as ' + who + ': the version list opens, and "not on the latest" offers a message' + (errs.length ? ': ' + errs[0] : ''));
    }
    await context.close();
  }
};
