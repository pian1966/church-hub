/* Church & Trellis – browser test, part: away dates (kind of leave and reason), languages, and better wording from the church (Translations).
 * One part of tests/app.test.js, which starts the browser and runs every part in turn: node tests/app.test.js */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session } = ctx;
  let docs, s;
  console.log('Away dates – kind of leave and reason:');
  {
    const docs0 = seedDocs(), today = new Date().toISOString().slice(0, 10);
    const lr = Object.keys(docs0).filter(k => k.startsWith('leaveRequests/')).map(k => docs0[k]).filter(r => r.status === 'Approved' && r.end >= today && r.reason && r.staffId !== 'p05')[0];
    s = await session('linda.pillay@example.com', seedDocs()); await s.go('rosters/away');
    check(!!lr && (await s.text()).includes(lr.reason), 'Administrators see the reason for leave on Away dates');
    await finish(s);
    s = await session('sipho.dlamini@example.com', seedDocs()); await s.go('rosters/away');
    const ts = await s.text();
    const who = docs0['people/' + lr.staffId] || {};
    check(ts.includes(who.firstName) && !ts.includes('On leave') && !ts.includes('From Leave') && !ts.includes(lr.reason), 'a Roster coordinator sees only “Away” – not that it is leave, nor the reason');
    await finish(s);
  }

  console.log('Languages:');
  s = await session('tim.jacobs@example.com', seedDocs());
  await s.page.selectOption('.side-lang .lang-sel', 'zu'); await s.page.waitForTimeout(80);
  check((await s.page.textContent('.side nav')).includes('Abantu') && (await s.page.getAttribute('html', 'lang')) === 'zu', 'a member can switch the screens to isiZulu');
  await s.go('me/serve'); check((await s.text()).includes('Lapho ngingakhonza khona'), 'Serving in isiZulu');
  await s.page.reload(); await s.page.waitForSelector('.app');
  check((await s.page.textContent('.side nav')).includes('Abantu'), 'the language is remembered on this device');
  await s.page.selectOption('.side-lang .lang-sel', 'af'); await s.go('people/p/p14');
  check((await s.text()).includes('Kontak en besonderhede') && (await s.text()).includes('Toestemming'), 'my details in Afrikaans');
  await s.page.selectOption('.side-lang .lang-sel', 'en'); await s.page.waitForTimeout(80);
  check((await s.page.textContent('.side nav')).includes('People'), 'back to English');
  // Sesotho: South African or Lesotho spelling
  await s.page.selectOption('.side-lang .lang-sel', 'st'); await s.page.waitForSelector('#modal [data-act="hub:sesotho"]');
  check((await s.page.$$('#modal [data-act="hub:sesotho"]')).length === 2, 'choosing Sesotho asks which spelling (South Africa or Lesotho)');
  await s.page.click('#modal [data-l="st-LS"]'); await s.page.waitForFunction(() => document.documentElement.lang === 'st-LS');
  check(await s.page.evaluate(() => I18n.t('Groups') === 'Lihlopha' && I18n.t('People') === 'Batho'), 'Lesotho spelling: Lihlopha');
  check((await s.page.inputValue('.side-lang .lang-sel')) === 'st', '…and the list shows Sesotho');
  await s.page.reload(); await s.page.waitForSelector('.app'); await s.page.waitForFunction(() => document.documentElement.lang === 'st-LS');
  check(await s.page.evaluate(() => I18n.t('Groups') === 'Lihlopha'), 'the Lesotho spelling is remembered on this device');
  await s.page.selectOption('.side-lang .lang-sel', 'en'); await s.page.waitForTimeout(80);
  await s.page.selectOption('.side-lang .lang-sel', 'st'); await s.page.click('#modal [data-l="st"]'); await s.page.waitForFunction(() => document.documentElement.lang === 'st');
  check(await s.page.evaluate(() => I18n.t('Groups') === 'Dihlopha'), 'South African spelling: Dihlopha');
  await s.page.selectOption('.side-lang .lang-sel', 'en'); await s.page.waitForTimeout(80);
  await finish(s);

  // Sesotho's long name for Rosters once took two lines, and the heading more than 160px while a draft was open
  s = await session('linda.pillay@example.com', Object.assign(seedDocs(), { 'rosterConfig/main': { draftsOn: true } })); await s.page.setViewportSize({ width: 390, height: 844 });
  await s.page.evaluate(() => { I18n.set('st'); Store.pref('lang', 'st'); }); await s.go('rosters');
  // Measured in the app's own letters, as the design check does: a test computer without Inter writes the title wider than any phone does
  const inter = ctx.fs.readFileSync(ctx.path.join(ctx.ROOT, 'tests', 'fixtures', 'font', 'inter-latin.woff2')).toString('base64');
  await s.page.addStyleTag({ content: "@font-face { font-family: 'Inter'; font-weight: 100 900; src: url(data:font/woff2;base64," + inter + ") format('woff2'); }" });
  await s.page.evaluate(() => document.fonts.load('700 22px Inter'));
  await s.page.click('[data-act="rosters:startdraft"]'); await s.page.waitForSelector('[data-act="rosters:monthready"]'); await s.page.evaluate(() => Hub.render()); await s.page.waitForTimeout(300);
  const head = await s.page.$eval('.page-head', h => ({ h: h.getBoundingClientRect().height, lines: h.querySelector('h1').getClientRects().length }));
  check(head.h <= 160 && head.lines === 1, 'in Sesotho, on a phone, the Roster heading is at most 160px high while a draft is open (' + Math.round(head.h) + 'px)');
  await finish(s);

  console.log('Translations (suggesting and checking better wording):');
  s = await session('tim.jacobs@example.com', seedDocs());
  await s.go('me/serve'); await s.page.selectOption('.side-lang .lang-sel', 'zu'); await s.page.waitForTimeout(80);
  check(!!(await s.page.$('.improve a')), 'in another language, every page offers to improve its wording');
  await s.page.click('.improve a'); await s.page.waitForTimeout(80);
  const onPage = await s.page.$$eval('#w-list .item small', x => x.map(e => e.textContent));
  check(onPage.length > 3 && onPage.some(x => x.includes('When I can serve')) && !onPage.some(x => x.includes('Shaded boxes')), '…which lists the texts that were on that page');
  await s.page.fill('#w-q', 'sign out'); await s.page.waitForTimeout(500);
  await s.page.click('#w-list [data-act="words:suggest"]'); await s.page.fill('#w-text', 'Phuma'); await s.page.click('[data-act="words:send"]');
  check((await s.page.textContent('#w-err')).length > 0, 'the same wording as now isn’t sent');
  await s.page.fill('#w-text', 'Phuma {name}'); await s.page.click('[data-act="words:send"]');
  check(await s.page.$eval('#w-err', e => !e.hidden), 'a suggestion that adds or loses a {part} isn’t sent');
  await s.page.fill('#w-text', 'Phuma manje'); await s.page.fill('#w-note', 'shorter'); await s.page.click('[data-act="words:send"]'); await s.settle();
  docs = await s.docsNow();
  let idea = Object.keys(docs).filter(k => k.startsWith('wordIdeas/')).map(k => docs[k]).find(w => w.text === 'Phuma manje');
  check(!!idea && idea.lang === 'zu' && idea.en === 'Sign out' && idea.personId === 'p14' && idea.status === 'waiting' && idea.note === 'shorter', 'a member sends a suggestion, saved as theirs and waiting to be checked');
  check((await s.text()).includes('Phuma manje') && !(await s.page.$('a[href="#/words/check"]')), '…sees it under their suggestions, and has nothing to check');
  await finish(s);

  s = await session('linda.pillay@example.com', seedDocs());
  await s.go('words/checkers'); await s.page.selectOption('#w-who', 'p14'); await s.page.selectOption('#w-l2', 'zu'); await s.page.click('[data-act="words:addchecker"]'); await s.settle();
  docs = await s.docsNow();
  check((docs['roles/tim.jacobs@example.com'].langs || []).join() === 'zu' && docs['roles/tim.jacobs@example.com'].role === 'member' && (docs['people/p14'].reviewLangs || []).join() === 'zu', 'an Administrator makes Tim the isiZulu checker (on his access-list entry)');
  check((await s.text()).includes('Tim Jacobs'), '…and sees who checks which language');
  await finish(s);

  const tDocs = seedDocs();
  tDocs['roles/tim.jacobs@example.com'].langs = ['zu'];
  tDocs['wordIdeas/wC'] = { lang: 'zu', en: 'Sign out', text: 'Phuma manje', personId: 'p15', name: 'Clare Jacobs', status: 'waiting', createdAt: '2026-10-29 10:00' };
  tDocs['wordIdeas/wA'] = { lang: 'af', en: 'Sign out', text: 'Teken uit', personId: 'p15', name: 'Clare Jacobs', status: 'waiting', createdAt: '2026-10-29 10:01' };
  s = await session('tim.jacobs@example.com', tDocs);
  check((await s.text()).includes('1 wording suggestion to check'), 'a checker gets a to-do for suggestions in their language only');
  await s.go('words/check'); let tc = await s.text();
  check(tc.includes('Phuma manje') && !tc.includes('Teken uit') && tc.includes('Clare Jacobs'), '…and sees who suggested what (not the other languages)');
  await s.page.click('[data-act="words:use"]'); await s.settle();
  docs = await s.docsNow();
  check(docs['words/zu'] && docs['words/zu'].words['Sign out'] === 'Phuma manje' && docs['wordIdeas/wC'].status === 'used' && docs['wordIdeas/wC'].reviewedBy === 'Tim Jacobs', '“Use this” puts the wording in use and marks the suggestion');
  await s.page.selectOption('.side-lang .lang-sel', 'zu'); await s.page.waitForTimeout(80);
  check((await s.page.getAttribute('.side [data-act="hub:signout"]', 'data-tip')) === 'Phuma manje', 'everyone now sees the new wording, without a new version of the app');
  await s.go('words/check'); await s.page.click('main details summary'); await s.page.click('[data-act="words:revert"]'); await s.page.click('[data-act="words:revert"]'); await s.settle();
  docs = await s.docsNow();
  check(!docs['words/zu'] && (await s.page.getAttribute('.side [data-act="hub:signout"]', 'data-tip')) === 'Phuma', '“Go back to the original” undoes it');
  await finish(s);

};
