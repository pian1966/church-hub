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

  // Their own "I am on" is still being saved when Usage opens (a slow connection): everyone's records are asked for only once it is in, and only once
  s = await session('linda.pillay@example.com', seedDocs());
  await s.page.evaluate(() => {
    const save = Store.usageSave, all = Store.usageAll; window.__order = [];
    Store.usageSave = function (a, b) { window.__order.push('save'); return new Promise(ok => setTimeout(ok, 1500)).then(() => save(a, b)).then(x => { window.__order.push('saved'); return x; }); };
    Store.usageAll = function () { window.__order.push('ask'); return all(); };
  });
  await s.page.waitForFunction(() => window.__order.length > 0, null, { timeout: 8000 }); await s.go('usage'); await s.page.evaluate(() => Hub.render());
  await s.page.click('[data-act="usage:refresh"]');
  await s.page.waitForFunction(() => /On right now[\s\S]*Linda/.test(document.querySelector('main').textContent), null, { timeout: 8000 }).catch(() => {});
  const asked = await s.page.evaluate(() => window.__order.join());
  check(asked === 'save,saved,ask' && /On right now[\s\S]*Linda/.test(await s.text()), 'Usage opened while the Administrator’s own record is being saved: it waits for that, and shows her as on right now (' + asked + ')');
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

  // Usage → Database use: what everyone's apps asked of the database (js/allowance.js; its rules are tested in tests/allowance.test.js)
  console.log('Database use:');
  const A = require('../../js/allowance.js'), gday = i => A.back(A.day(Date.now()), i), seed4 = seedDocs(), use = (r, more) => Object.assign({ r, w: 5, a: 100, b: 4, x: '0.9.0', h: [r, 0, 0, 0, 0, 0, 0, 0] }, more);
  const put = (id, n, q) => { seed4['appUse/' + id] = { id, firstSeen: '2026-01-10', lastSeen: new Date().toISOString(), version: '0.9.0', platform: 'browser', days: Object.fromEntries(Array.from({ length: n }, (_, i) => [gday(i + 1), Object.assign({ n: 1, v: {} }, q ? { q: q(i) } : {})])) }; };
  put(p0, 8, i => use(30000, i === 1 ? { o: 600 } : { a: 12000 })); put(p1, 8, () => use(2000)); put(p2, 8, () => use(1500, { l: 5 })); put(p3, 5, null);
  for (const [who, mail] of [['an Administrator', 'linda.pillay@example.com'], ['a Pastor', 'thandi.mokoena@example.com']]) {
    s = await session(mail, JSON.parse(JSON.stringify(seed4))); await s.go('usage'); await s.page.waitForSelector('.u-tabs'); await s.page.click('.u-tabs a[href="#/usage/database"]'); await s.page.waitForSelector('.ud-verdict', { timeout: 8000 });
    text = await s.text();
    check(text.includes('The free allowance is running out') && /What to do next[\s\S]*keep one Church & Trellis tab open[\s\S]*Blaze/.test(text), who + ' sees the verdict first, and what to do next');
    check(text.includes('It ran out on 1 day in the last two weeks') && text.includes(nameOf(seed4[partners[0]])) && /1 person’s app is an older version/.test(text), '… the day it ran out, whose app stands out, and how many aren’t counted yet');
    if (who === 'a Pastor') { await finish(s); continue; }
    const chart = await s.page.evaluate(() => ({ cols: document.querySelectorAll('.ud-col').length, ran: document.querySelectorAll('.ud-col.ran').length, says: document.querySelector('.ud-col.ran').getAttribute('aria-label'), limit: document.querySelector('.ud-limit').textContent, line: !!document.querySelector('.ud-line polyline'), rows: document.querySelectorAll('.ud-wide table tbody tr').length }));
    check(chart.cols === 14 && chart.ran === 1 && /Ran out at about/.test(chart.says) && /50.000/.test(chart.limit) && chart.line && chart.rows === 14, '… a chart of 14 days against the free limit, the day it ran out marked and said in words, and the same as a table');
    await s.page.click('.ud-col[data-v="' + gday(4) + '"]'); await s.page.waitForSelector('.ud-col.on[data-v="' + gday(4) + '"]'); check(true, 'a tap on a day shows when its reads climbed');
    check(/estimates that the app makes itself/.test(text) && /Firebase console, under Usage/.test(text) && text.includes('Emailed sign-in links'), 'it says that these are estimates, and where Google’s own count is');
    check(await s.page.evaluate(() => /estimates that the app makes itself/.test(document.querySelector('.ud-verdict').textContent) && document.body.textContent.split('estimates that the app makes itself').length === 2), '… once, and in the verdict itself, as the day it ran out shows fewer reads than the limit');
    await s.page.setViewportSize({ width: 390, height: 844 }); check(await s.page.evaluate(() => document.documentElement.scrollWidth <= 390), 'it fits a phone');
    await finish(s);
  }
  s = await session('tim.jacobs@example.com', JSON.parse(JSON.stringify(seed4))); await s.go('usage/database'); await s.settle();
  check(!(await s.page.$('.ud-verdict')) && !(await s.text()).includes('free allowance'), 'a member cannot open it'); await finish(s);

  // Counting: with the person's own usage record, on no write of its own
  s = await session('tim.jacobs@example.com', seedDocs()); await s.atRest();
  const today = A.day(Date.now()), flush = () => s.page.evaluate(() => UsageRecord.flush(true)), stored = async () => ((((await s.docsNow())['appUse/' + tim] || {}).days || {})[A.day(Date.now())] || {}).q || {};
  const waits = () => s.page.evaluate(([id, d]) => { Store.stats(); const k = Object.keys(localStorage).find(x => x.startsWith('church_hub_reads_day')), o = JSON.parse(localStorage.getItem(k) || '{}'); return ((o.p || {})[id] || {})[d] || {}; }, [tim, today]);
  const all = async () => (await stored()).r + ((await waits()).r || 0), writes = () => s.page.evaluate(() => window.__fake.writes.filter(w => /appUse/.test(w.join())).length);
  await flush(); let u1 = await stored(), u1w = await writes();
  check(u1.r > 20 && u1.a > 5 && u1.b === 1 && Array.isArray(u1.h) && Object.keys(u1).every(k => 'rwdlabfohxy'.includes(k)) && Object.keys(u1.y || {}).every(k => 'vcasrdwn'.includes(k) && Number.isInteger(u1.y[k])), 'what the app asked goes along with the person’s own usage record (' + u1.r + ' reads for ' + u1.a + ' questions): numbers only');
  await s.page.waitForTimeout(4500); check(await writes() === u1w && !Object.keys(await s.docsNow()).some(k => /^appUse\//.test(k) && k !== 'appUse/' + tim), '… and causes no write of its own');
  const b0 = await all(); await flush(); const b1 = await all();
  check(b1 - b0 < 6, 'what has been sent is not sent again (' + (b1 - b0).toFixed(1) + ' more: that save itself)');
  // Another tab of this browser, open for longer, asks the same questions: it counts them
  const other = on => s.page.evaluate(yes => { const k = Object.keys(localStorage).find(x => x.startsWith('church_hub_asking')), o = JSON.parse(localStorage.getItem(k)); const me = Object.keys(o).find(x => x !== 'older'); if (yes) o.older = { t: Date.now(), s: 1, q: o[me].q }; else delete o.older; localStorage.setItem(k, JSON.stringify(o)); }, on);
  const change = async n => { const was = await all(); await s.page.evaluate(n => { const F = window.__fake, k = Object.keys(F.docs).find(x => /^services\//.test(x)); F.docs[k].note = 'n' + n; F.docs[k]._at = { seconds: Date.now() / 1000 }; F.redeliver(); }, n); await s.page.waitForTimeout(300); return Math.round((await all() - was) * 100) / 100; };
  const alone = await change(1); await other(true); const two = await change(2); await other(false); const again = await change(3);
  check(alone > 1 && two === 0 && again === alone, 'with two tabs open a change is counted by one of them (' + [alone, two, again].join(', ') + ')');
  // Without internet: nothing is asked, so nothing is counted; and what was counted before waits
  await s.page.context().setOffline(true); await s.page.waitForFunction(() => !navigator.onLine); const o0 = await all(); await flush(); check(await all() === o0 && await change(4) === 0, 'offline nothing is counted, and what was counted waits');
  await s.page.context().setOffline(false); await s.page.waitForFunction(() => navigator.onLine); await s.page.waitForTimeout(300);
  const back = await all() - o0; check(back > 5, 'back online every open question is asked again (' + back.toFixed(1) + ')'); await flush(); const c0 = await all(); await flush(); check(await all() - c0 < 6, '… and that is saved once');
  // The allowance runs out: noted at once, kept on the device, sent when the database answers again
  await s.page.evaluate(() => { const p = Object.getPrototypeOf(firebase.firestore().doc('a/b')), g = p.get; p.get = function () { return window.__out ? Promise.reject(Object.assign(new Error('Quota exceeded.'), { code: 'resource-exhausted' })) : g.apply(this, arguments); }; window.__out = true; });
  await flush(); const ran = (await waits()).o; check(typeof ran === 'number' && (await stored()).o === undefined, 'the allowance ran out: the time is kept on the device, as it can’t be saved now');
  await s.page.reload(); await s.page.waitForSelector('.app'); await s.settle();
  // A page that goes away while it was sending keeps its claim on what it sent for 30 seconds (so that no other tab sends it too): as if they had passed
  await s.page.evaluate(() => { const k = Object.keys(localStorage).find(x => x.startsWith('church_hub_reads_day')), o = JSON.parse(localStorage.getItem(k)); if (o.c) o.c.at -= 31000; localStorage.setItem(k, JSON.stringify(o)); });
  for (let i = 0; i < 20 && (await stored()).o === undefined; i++) { await flush(); await s.page.waitForTimeout(300); }   // the usage record starts a moment after the page is there
  check((await stored()).o === ran, '… and is sent when the database answers again, also after the page was opened anew');
  // What waits on the device was spoilt (by hand, or by anything else): the usage record itself is saved all the same, and the counting starts again
  await s.page.evaluate(() => Object.keys(localStorage).forEach(k => { if (k.startsWith('church_hub_reads_day')) localStorage.setItem(k, '{"p":"x","c":7}'); if (k.startsWith('church_hub_asking')) localStorage.setItem(k, '{"a":null,"b":5}'); }));
  const w1 = await writes(); let went = false; for (let i = 0; i < 20 && !went; i++) { went = await flush(); if (!went) await s.page.waitForTimeout(300); }
  await s.page.evaluate(() => window.dispatchEvent(new Event('online'))); await s.page.waitForTimeout(2500);   // a heartbeat: the tabs' list is looked at
  const kept = await s.page.evaluate(() => { Store.stats(); const k = Object.keys(localStorage).find(x => x.startsWith('church_hub_reads_day')); return JSON.parse(localStorage.getItem(k) || '{}'); });
  check(went === true && await writes() > w1 && !!kept.p && typeof kept.p === 'object', 'spoilt counts on the device never keep the usage record from being saved, and the counting starts again');
  await s.page.evaluate(() => Store.live.signOut()); await s.page.waitForSelector('.signin-card h1'); await s.page.waitForTimeout(2500);
  check(await s.page.evaluate(id => !Object.keys(localStorage).some(k => /church_hub_(reads_day|asking)/.test(k) && localStorage.getItem(k).includes(id)), tim), 'signing out leaves none of it on the device');
  check(!s.errs.length, 'no errors' + (s.errs.length ? ': ' + s.errs[0] : '')); s.errs.length = 0; await s.close();

  // The demo (?demo): made-up usage, so the version list can be seen – by an Administrator and a Pastor, never by a member
  // Database use: the sentence about full downloads (js/usage-database.js), from made-up counts
  s = await session('linda.pillay@example.com', seedDocs()); await s.go('usage'); await s.page.waitForSelector('main h1');
  const full = (days, lang) => s.page.evaluate(async ([days, lang]) => {
    const now = Date.now(), day = i => Allowance.back(Allowance.day(now), i);
    const rec = days.map((d, k) => ({ id: 'p0' + (k + 2), version: '1.0.0', days: Object.fromEntries(Object.entries(d).map(([ago, y]) => [day(+ago), { n: 1, q: { r: 100, y } }])) }));
    const was = I18n.get(); if (lang && I18n.set(lang) !== lang) { await new Promise(ok => I18n.onLoad(ok)); I18n.set(lang); }
    const box = document.createElement('div'); box.innerHTML = UsageDatabase.render(rec, now); if (lang) I18n.set(was);
    const t = sel => [...box.querySelectorAll(sel)].map(e => e.textContent).join(' | ');
    return { line: t('.ud-full'), hint: t('.ud-fullhint'), steps: t('.ud-steps li'), who: t('.ud-who small') };
  }, [days, lang || '']);
  let f = await full([{ 0: { s: 1 } }]);
  check(f.line === '1 full download today: 1 after signing in again.' && /fetches everything afresh/.test(f.hint), 'Database use: one full download today, in one sentence with a short hint (' + f.line + ')');
  check(/two separate browser profiles/.test(f.steps) && /1 full download, after signing in again/.test(f.who), '… most after signing in: the next step says to stay signed in; the name’s line says the same');
  f = await full([{ 0: { n: 1, s: 2 } }]);
  check(f.line === '3 full downloads today: 2 after signing in again, 1 new device.' && /3 full downloads, after signing in again, on a new device/.test(f.who), '… several reasons, most first; beside a name at most two (' + f.line + ')');
  f = await full([{ 0: { n: 5, d: 4, w: 3, c: 1, r: 1 } }]);
  check(f.line === '14 full downloads today: 5 new devices, 4 after 14 days without one, 3 because the copy on the device looked wrong and 2 others.' && !/browser profiles/.test(f.steps), '… at most three reasons, then “and others” (' + f.line + ')');
  f = await full([{ 1: { s: 4, n: 1 } }]);
  check(f.line === 'No full downloads today. 5 in the last 7 days, most of them after signing in again.', '… none today: the last 7 days (' + f.line + ')');
  f = await full([{ 1: {} }]);
  check(!f.line && !f.hint && !/full download/.test(f.who), '… none at all: nothing');
  for (const lang of ['af', 'zu', 'xh', 'st']) { f = await full([{ 0: { n: 1, s: 2 } }], lang); check(!!f.line && !/full download|new device|signing/.test(f.line + f.who), '… in ' + lang + ': ' + f.line); }
  await finish(s);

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
