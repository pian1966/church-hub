/* Church & Trellis – browser test, part: children's ministry, a Pastor and the roster coordinator on People; Church at a glance, advanced search, Change selected…, Settings services and offers to serve.
 * One part of tests/app.test.js, which starts the browser and runs every part in turn: node tests/app.test.js */
'use strict';
module.exports = async function (ctx) {
  const { Serving, check, finish, seedDocs, session } = ctx;
  let docs, s, tt;
  console.log('Children’s ministry – parents, guardians and collection:');
  s = await session('grace.ndlovu@example.com', seedDocs());
  await s.go('people/p/p12'); let t = await s.text();
  check(t.includes('Parents, guardians and collection') && t.includes('Jason Naidoo') && t.includes('Granny Naidoo') && t.includes('Trusted collector'), 'a child’s parents and a trusted collector (not in Church & Trellis) are shown');
  await s.go('people/p/p13'); t = await s.text();
  check(t.includes('Not allowed to collect') && t.includes('J. Example') && t.includes('court order'), 'collection restrictions are shown on the child');
  await s.settle(); docs = await s.docsNow();
  check(Object.keys(docs).some(k => k.startsWith('audit/') && docs[k].action === 'Viewed collection restrictions for Ravi Naidoo'), 'viewing a collection restriction is logged');
  await s.go('people/p/p16'); await s.page.click('[data-act="people:link"][data-child="p16"]');
  await s.page.click('#modal .find-in');
  check(await s.page.$$eval('#modal .find-list li[data-i]', l => l.length) === await s.page.$$eval('#gl-who option', o => o.length), 'a long list of people shows everyone as soon as it is opened');
  await s.page.fill('#modal .find-in', 'elsa van'); await s.page.waitForTimeout(100);
  check(await s.page.$$eval('#modal .find-list li[data-i]:not(.keep)', l => l.map(x => x.textContent).join('|')) === await s.page.$eval('#gl-who option[value="p24"]', o => o.textContent), 'long lists of people narrow as you type part of a name');
  await s.page.keyboard.press('Enter');
  check(await s.page.inputValue('#gl-who') === 'p24' && await s.page.$eval('#modal .find-list', l => l.hidden), 'Enter chooses the match and closes the list');
  await s.page.selectOption('#gl-who', 'p24'); await s.page.selectOption('#gl-rel', 'Step-parent');
  check(!(await s.page.isChecked('#gl-consent')) && await s.page.isChecked('#gl-collect'), 'a step-parent can collect but can’t give consent by default');
  await s.page.click('[data-act="people:linksave"]'); await s.settle();
  await s.page.click('[data-act="people:nc"][data-child="p16"]'); await s.page.fill('#nc-name', 'Made-up Person'); await s.page.fill('#nc-note', 'Court order'); await s.page.click('[data-act="people:ncsave"]'); await s.settle();
  docs = await s.docsNow();
  check(Object.keys(docs).some(k => k.startsWith('guardians/') && docs[k].childId === 'p16' && docs[k].adultId === 'p24' && docs[k].relationship === 'Step-parent' && docs[k].confirmed) &&
    Object.keys(docs).some(k => k.startsWith('noCollect/') && docs[k].childId === 'p16' && docs[k].name === 'Made-up Person'), 'Children’s ministry can add a responsible adult and a collection restriction');
  await finish(s);

  console.log('Pastor – consent, households and search by family:');
  s = await session('thandi.mokoena@example.com', seedDocs());
  await s.go('people/p/p28'); t = await s.text();
  check(t.includes('Lives in 2 households') && t.includes('Musa Mokoena'), 'a child of separated parents shows both homes');
  await s.page.click('[data-act="people:consent"][data-id="p28"]');
  const givers = await s.page.$$eval('#cf-guardian option', os => os.map(o => o.textContent));
  check(givers.length === 2 && givers.includes('Thandi Mokoena') && givers.includes('Musa Mokoena'), 'consent for a child can only come from the parents or guardians who can give consent');
  await s.page.click('[data-act="hub:close"]');
  await s.go('people/p/p16'); await s.page.click('[data-act="people:addhome"][data-id="p16"]'); await s.page.selectOption('#hm-f', 'f3'); await s.page.click('[data-act="people:savehome"]'); await s.settle();
  docs = await s.docsNow(); check(JSON.stringify(docs['people/p16'].householdIds) === '["f3"]', 'a child can be added to another household');
  await s.go('people'); await s.page.fill('#pp-q', 'jacobs'); await s.page.waitForTimeout(500); t = await s.text();
  check(t.includes('Jacobs, Tim') && t.includes('Jacobs, Clare') && t.includes('Jacobs, Liam'), 'People search finds everyone in a family by the family’s name');
  await s.page.evaluate(() => { const p = JSON.parse(JSON.stringify(Store.get('people', 'p14'))); p.preferredName = 'TJ'; Store.put('people', p); }); await s.settle();   // Tim Jacobs, known as TJ – saved properly, so a late refresh of the list can't undo it
  await s.go('people'); await s.page.fill('#pp-q', 'tim jacobs'); await s.page.waitForTimeout(500); const t1 = await s.text();
  await s.page.fill('#pp-q', 'tj'); await s.page.waitForTimeout(500); const t2 = await s.text();
  check(t1.includes('Jacobs, TJ (Tim)') && t2.includes('Jacobs, TJ (Tim)'), 'People search finds someone by first name and by what they are known as');
  await s.page.fill('#pp-q', 'clar jac'); await s.page.waitForTimeout(500); const t3 = await s.text();
  await s.page.fill('#pp-q', 'jac cla'); await s.page.waitForTimeout(500); const t4 = await s.text();
  check(t3.includes('Jacobs, Clare') && !t3.includes('Naidoo') && t4.includes('Jacobs, Clare'), 'search by parts of words, in any order (“clar jac”, “jac cla”)');
  await s.page.fill('#pp-q', 'jacobs'); await s.page.waitForTimeout(500);
  const order = async () => s.page.$$eval('#main .list .item b', (els) => els.map((e) => e.textContent));
  let o = await order();
  check(o.join('|') === 'Jacobs, Clare|Jacobs, Liam|Jacobs, TJ (Tim)', 'People list is sorted by surname by default: ' + o.join('|'));
  await s.page.selectOption('select.pp-sortsel', 'first'); o = await order();
  check(o.join('|') === 'Clare Jacobs|Liam Jacobs|Tim Jacobs (TJ)', 'switching to First name sorts and shows by first name: ' + o.join('|'));
  await s.page.selectOption('select.pp-sortsel', 'known'); o = await order();
  check(o.join('|') === 'Clare Jacobs|Liam Jacobs|TJ Jacobs (Tim)', 'switching to Known as sorts and shows by the name they go by: ' + o.join('|'));
  await s.go('people'); await s.page.fill('#pp-q', 'jacobs'); await s.page.waitForTimeout(500);
  check(await s.page.inputValue('select.pp-sortsel') === 'known', 'the chosen sort order is remembered');
  await s.page.selectOption('select.pp-sortsel', 'last');
  await s.go('people/families'); await s.page.fill('#fm-q', 'Tim'); await s.page.waitForTimeout(500);
  check((await s.text()).includes('Jacobs'), 'Households search also finds someone by first name when they have a known-as name');
  await s.page.evaluate(() => { Store.get('people', 'p14').preferredName = ''; });
  await s.go('people');
  await s.page.fill('#pp-q', 'musa'); await s.page.waitForTimeout(500); t = await s.text();
  check(t.includes('Mokoena, Noah'), 'searching a parent’s name also finds the children who live with them');
  await s.go('people/families'); await s.page.fill('#fm-q', 'Liam'); await s.page.waitForTimeout(500); t = await s.text();
  check(t.includes('Tim & Clare Jacobs') && !t.includes('Naidoo'), 'Households page: search by household or anyone in it');
  await s.go('people');
  const choices = await s.page.$$eval('#pp-filter option', os => os.map(o => o.textContent).join('|'));
  check(choices === 'Everyone|Church Partners|Attenders|Roster Volunteers|Staff|Children|Deceased', 'one filter box, with the same seven choices: ' + choices);
  await s.page.selectOption('#pp-filter', 'roster'); await s.page.waitForTimeout(300); t = await s.text();
  check(await s.page.inputValue('#pp-filter') === 'roster' && /\d+ (person|people)/.test(t), 'Roster Volunteers lists the people on the serving teams');
  await s.page.selectOption('#pp-filter', 'all'); await s.page.waitForTimeout(300);
  await finish(s);

  console.log('People: 30 at a time, and back to the same place:');
  {
    const many = seedDocs();
    for (let i = 100; i < 170; i++) many['people/z' + i] = Object.assign({}, many['people/p14'], { firstName: 'Zed' + i, lastName: 'Zulu' + i, preferredName: '', familyId: '', householdIds: [], email: '', mobile: '' });
    s = await session('linda.pillay@example.com', many); await s.go('people'); await s.settle();
    const rows = () => s.page.$$eval('#pp-list .pp-row', r => r.length);
    const found = () => s.page.textContent('#pp-count').then(x => parseInt(x, 10));
    const all = await found();
    check(await rows() === 30 && all > 90 && /Show 30 more/.test(await s.page.textContent('[data-act="people:more"]')), 'the list draws 30, counts all ' + all + ', and offers Show more');
    check(await s.page.$$eval('#pp-list > a.pp-row', r => r.length) === 30 && !(await s.page.$('.pp-sel')), 'each row is one link, with no tick boxes');
    await s.page.click('[data-act="people:more"]');
    check(await rows() === 60, 'Show more draws 30 more');
    await s.page.evaluate(() => window.scrollTo(0, 2000)); await s.page.waitForTimeout(150);
    const y = await s.page.evaluate(() => window.scrollY);
    await s.page.evaluate(() => { const bottom = document.documentElement.clientHeight - 80; const row = [].filter.call(document.querySelectorAll('#pp-list > a.pp-row'), a => { const r = a.getBoundingClientRect(); return r.top > 100 && r.bottom < bottom; })[0]; row.click(); });
    await s.page.waitForSelector('#main .profile-btns');
    await s.page.click('#main .crumb'); await s.page.waitForSelector('#pp-list'); await s.page.waitForTimeout(400);
    check(await rows() === 60 && Math.abs(await s.page.evaluate(() => window.scrollY) - y) < 60, 'back from a person: the same 60 drawn, at the same place');
    await s.page.selectOption('select.pp-sortsel', 'first');
    check(await rows() === 30, 'a new order starts again at 30');
    await s.page.selectOption('select.pp-sortsel', 'last'); await s.page.click('[data-act="people:more"]');
    await s.go('home'); await s.go('people');
    check(await rows() === 30, 'coming to People from somewhere else starts at 30');
    await s.page.fill('#pp-q', 'zed1'); await s.page.waitForTimeout(500);
    check(await found() === 70 && await rows() === 30, 'search looks at everyone, not only those drawn');
    await s.page.fill('#pp-q', 'zed169'); await s.page.waitForTimeout(500);
    check(await rows() === 1, '… so someone far down the list is found');
    await finish(s);
  }

  console.log('People: one main button, the rest behind ☰:');
  {
    const HEAD = 'main .page-head .btns', LINKS = ['families', 'duplicates', 'late', 'badges', 'applications', 'welcome', 'renewal', 'mail'];
    const seen = () => s.page.$$eval(HEAD + ' .btn', b => b.filter(x => x.offsetParent && !x.closest('.menu-list')).length);
    const inMenu = () => s.page.$$eval(HEAD + ' .menu-list a', a => a.map(x => x.getAttribute('href').split('/').pop()).join());
    const docs2 = seedDocs(); docs2['details/p15'].badgeWanted = '2026-12-01';   // Clare waits for a name badge
    s = await session('linda.pillay@example.com', docs2); await s.go('people'); await s.settle();
    check(await seen() === 2 && await s.page.isVisible(HEAD + ' > [data-act="people:add"].primary'), 'an Administrator’s People header has two buttons: ☰ and Add person');
    check(await inMenu() === LINKS.join() && !!(await s.page.$(HEAD + ' .menu-list [data-act="people:scan"]')), 'everything else is behind ☰');
    check(await s.page.$eval(HEAD + ' details.menu', d => d.classList.contains('has-dot')) && /Name badges: 1/.test(await s.page.$eval(HEAD + ' details.menu > summary', x => x.getAttribute('aria-label'))), 'someone waits for a badge: the ☰ has a dot, and says why');
    for (const l of LINKS) { await s.go('people'); await s.page.click(HEAD + ' details.menu > summary'); await s.page.click(HEAD + ' .menu-list a[href="#/people/' + l + '"]'); await s.page.waitForSelector('main .page-head h1'); check(await s.page.evaluate(() => location.hash) === '#/people/' + l, 'People → ☰ opens ' + l); }
    await s.go('people'); check(await s.page.getAttribute('#pp-q', 'placeholder') === 'Search people', 'the search box says “Search people”');
    await finish(s);
    s = await session('pieter.vanwyk@example.com', seedDocs()); await s.go('people'); await s.settle();
    check(await seen() === 2 && await inMenu() === LINKS.filter(l => l !== 'late').join(), 'a Pastor has the same, without Late spouses');
    await finish(s);
    s = await session('tim.jacobs@example.com', seedDocs()); await s.go('people');
    check(await seen() === 1 && !(await s.page.$(HEAD + ' details.menu')) && /My details/.test(await s.page.textContent(HEAD)), 'a member sees My details only');
    await finish(s);
  }

  console.log('Roster coordinator and member – no access to children’s responsible adults:');
  s = await session('sipho.dlamini@example.com', seedDocs());
  await s.go('people/p/p13'); t = await s.text();
  check(!t.includes('Parents, guardians and collection') && await s.page.evaluate(() => Store.list('guardians').length === 0 && Store.list('noCollect').length === 0), 'a Roster coordinator sees no parents/guardians list or collection restrictions');
  await finish(s);
  s = await session('tim.jacobs@example.com', seedDocs());
  check(await s.page.evaluate(() => Store.list('noCollect').length === 0 && Store.list('guardians').every(l => l.adultId === 'p14') && Store.list('guardians').length === 1), 'a parent (member) sees only the link naming them, never collection restrictions');
  await finish(s);

  console.log('People: statistics hidden at first, advanced search:');
  s = await session('linda.pillay@example.com', seedDocs());
  await s.go('people');
  check(!!(await s.page.$('#pp-stats')) && !(await s.page.$('#pp-stats[open]')), '“Church at a glance” is closed until opened');
  await s.page.click('#pp-stats > summary'); check(!!(await s.page.$('#pp-stats[open]')), 'opens with a click');
  await s.page.click('a[href="#/people/search"]'); await s.page.waitForSelector('#adv');
  await s.page.selectOption('.adv-field[data-i="0"]', 'category'); await s.page.selectOption('.adv-v[data-i="0"]', 'Church Partner');
  await s.page.click('[data-act="people:advadd"][data-i="0"]');
  await s.page.selectOption('.adv-field[data-i="1"]', 'adultChild'); await s.page.selectOption('.adv-v[data-i="1"]', 'Child');
  await s.page.click('[data-act="people:advrun"]');
  let want = await s.page.evaluate(() => Store.find('people', p => p.active !== false && p.category === 'Church Partner' && p.familyRole === 'child').map(p => p.id).sort().join());
  let got = await s.page.$$eval('.adv-table tbody a', as => as.map(a => a.getAttribute('href').split('/').pop()).sort().join());
  check(want && got === want, 'all of: Partner AND child finds exactly the right people');
  await s.page.selectOption('#adv-match', 'any'); await s.page.click('[data-act="people:advrun"]');
  want = await s.page.evaluate(() => Store.find('people', p => p.active !== false && (p.category === 'Church Partner' || p.familyRole === 'child')).length);
  check((await s.page.$$('.adv-table tbody tr')).length === want, 'any of: Partner OR child');
  await s.page.selectOption('#adv-match', 'logic'); await s.page.fill('#adv-logic', '1 AND NOT 2'); await s.page.press('#adv-logic', 'Enter');
  want = await s.page.evaluate(() => Store.find('people', p => p.active !== false && p.category === 'Church Partner' && p.familyRole !== 'child').length);
  check((await s.page.$$('.adv-table tbody tr')).length === want, 'your own logic: 1 AND NOT 2');
  await s.page.selectOption('select.pp-sortsel', 'first');
  let names = await s.page.$$eval('.adv-table tbody td a[href^="#/people/p/"]', as => as.map(a => a.textContent));
  check(names.length > 1 && names.every((n, i) => !i || names[i - 1].localeCompare(n, undefined, { sensitivity: 'base' }) <= 0) && !names[0].includes(','), 'Advanced search results can be sorted by first name: ' + names.slice(0, 3).join(' | '));
  await s.page.selectOption('select.pp-sortsel', 'last');
  names = await s.page.$$eval('.adv-table tbody td a[href^="#/people/p/"]', as => as.map(a => a.textContent));
  check(names.every(n => n.includes(', ')), 'and by surname, shown as “Surname, Name”');
  await s.page.fill('#adv-logic', '1 AND 3'); await s.page.click('[data-act="people:advrun"]');
  check((await s.text()).includes('There is no filter 3'), 'a mistake in the logic is explained in plain English');
  await s.page.fill('#adv-logic', '1 OR 2'); await s.page.selectOption('#adv-addcol', 'birthday'); await s.page.click('[data-act="people:advrun"]');
  check((await s.page.$$eval('.adv-table th', th => th.map(x => x.textContent))).some(x => x.includes('Birthday')), 'a column can be added');
  const [dl] = await Promise.all([s.page.waitForEvent('download'), s.page.click('[data-act="people:advcsv"]')]);
  check(/people-search-.*\.csv/.test(dl.suggestedFilename()), 'results download as a CSV file');
  await s.settle(); docs = await s.docsNow();
  check(Object.keys(docs).some(k => k.startsWith('audit/') && /Downloaded an advanced search/.test(docs[k].text || docs[k].what || JSON.stringify(docs[k]))), 'downloading search results is in the audit log');
  check(await s.page.$$eval('.adv-field[data-i="0"] option', o => ['marital', 'consents', 'access', 'status'].every(k => o.some(x => x.value === k))), 'Administrators can search marital status, consent, app access and status');
  await s.page.evaluate(() => { const p = Store.get('people', 'p05'); p.deceasedAt = '2019-03-04'; p.active = false; p.category = 'Deceased'; Store.put('people', p); }); await s.settle();   // saved, so a fresh copy of the data can't undo it
  await s.go('people/search'); await s.page.click('[data-act="people:advreset"]');
  await s.page.selectOption('.adv-field[data-i="0"]', 'diedYear');
  await s.page.fill('input.adv-v[data-i="0"]', '2019'); await s.page.click('[data-act="people:advrun"]');
  await s.page.waitForSelector('.adv-table tbody td a[href^="#/people/p/"]', { timeout: 5000 }).catch(() => {}); await s.settle();   // the results are drawn a moment later
  names = await s.page.$$eval('.adv-table tbody td a[href^="#/people/p/"]', as => as.map(a => a.textContent));
  const p05 = await s.page.evaluate(() => Store.get('people', 'p05').lastName);
  check(names.length === 1 && names[0].includes(p05), 'Advanced search: Year of death finds who died that year: ' + names.join(' | '));
  await s.page.evaluate(() => { const p = Store.get('people', 'p05'); delete p.deceasedAt; p.active = true; p.category = 'Staff'; Store.put('people', p); }); await s.settle();
  // Finding a field by typing part of its name; searching church office notes
  await s.go('people'); await s.go('people/search'); await s.page.click('[data-act="people:advreset"]');
  const shownFields = () => s.page.$$eval('.adv-fpick[data-i="0"] .adv-fo', o => o.filter(x => x.offsetParent).map(x => x.textContent));
  await s.page.click('.adv-fbtn[data-i="0"]');
  check(await s.page.isVisible('.adv-ff[data-i="0"]') && (await s.page.evaluate(() => document.activeElement.classList.contains('adv-ff'))) && (await shownFields()).length > 20 && (await s.page.isVisible('.adv-fpick[data-i="0"] .adv-fgh')),
    'clicking the field opens the whole list, with group headings and a box to type in (ready to type)');
  await s.page.keyboard.type('marit');
  check(JSON.stringify(await shownFields()) === '["Marital status"]', 'typing “marit” narrows the list to Marital status: ' + (await shownFields()).join(', '));
  await s.page.keyboard.type('xyz'); check(await s.page.isVisible('.adv-fpick[data-i="0"] .adv-fnone'), 'nothing matching says so');
  await s.page.fill('.adv-ff[data-i="0"]', 'name'); const nameHits = await shownFields();
  check(nameHits.length > 1 && nameHits.every(x => /name/i.test(x)), 'typing “name” shows only the name fields: ' + nameHits.join(', '));
  await s.page.fill('.adv-ff[data-i="0"]', 'marit'); await s.page.keyboard.press('Enter'); await s.settle();
  check(await s.page.inputValue('.adv-field[data-i="0"]') === 'marital' && (await s.page.textContent('.adv-fbtn[data-i="0"]')).includes('Marital status') && await s.page.isHidden('.adv-ff[data-i="0"]'), 'Enter picks it and closes the list');
  await s.page.click('.adv-fbtn[data-i="0"]'); await s.page.keyboard.type('office not'); await s.page.click('.adv-fpick[data-i="0"] .adv-fo:visible'); await s.settle();
  check(await s.page.inputValue('.adv-field[data-i="0"]') === 'officeNotes', '“office not” finds Church office notes, and a click picks it');
  await s.page.click('.adv-fbtn[data-i="0"]'); await s.page.keyboard.press('Escape'); check(await s.page.isHidden('.adv-ff[data-i="0"]') && await s.page.inputValue('.adv-field[data-i="0"]') === 'officeNotes', 'Esc closes the list without changing the field');
  await s.page.evaluate(() => Store.put('officeNotes', { personId: 'p16', text: 'Moved from Durban in 2019', by: 'Elvanto', at: '2026-10-28' })); await s.settle();
  await s.page.fill('input.adv-v[data-i="0"]', 'durban'); await s.page.click('[data-act="people:advrun"]');
  const onames = await s.page.$$eval('.adv-table tbody td a[href^="#/people/p/"]', as => as.map(a => a.getAttribute('href')));
  check(onames.length === 1 && onames[0].endsWith('/p16'), 'Advanced search finds people by their church office notes');
  check(!(await s.page.$$eval('.adv-field[data-i="0"] option', o => o.map(x => x.textContent))).some(x => /pastoral|medical/i.test(x)), 'pastoral and medical notes are never searchable');
  // Add a column: type part of a field's name
  await s.go('people'); await s.go('people/search'); await s.page.click('[data-act="people:advreset"]');
  await s.page.click('.adv-fbtn[data-i="col"]'); await s.page.keyboard.type('marit');
  const colHits = await s.page.$$eval('.adv-fpick[data-i="col"] .adv-fo', o => o.filter(x => x.offsetParent).map(x => x.textContent));
  check(JSON.stringify(colHits) === '["Marital status"]', 'Add a column: typing “marit” narrows the list to Marital status');
  await s.page.keyboard.press('Enter'); await s.settle();
  check((await s.page.$$eval('.adv-col', c => c.map(x => x.textContent))).some(x => /Marital status/.test(x)) && !(await s.page.$('.adv-fpick[data-i="col"] .adv-fo[data-key="marital"]')),
    '…Enter adds it as a column (and it leaves the list of columns to add)');
  // Columns: drag one to a new place (finger or mouse), or move it with the arrow keys
  // (at rest first: the app's own saves draw the page again a moment later, and a chip drawn afresh has lost the focus)
  await s.atRest();
  const elsewhere = () => s.page.evaluate(() => { const F = window.__fake, k = Object.keys(F.docs).find(x => x.startsWith('services/')); F.docs[k].name += ' *'; F.redeliver(); });   // another phone changes something
  const colOrder = () => s.page.$$eval('.adv-col[data-k]', c => c.map(x => x.dataset.k));
  const before = await colOrder(), last = before[before.length - 1], firstCol = before[0];
  await s.page.locator('.adv-cols').scrollIntoViewIfNeeded();
  const from = await s.page.locator('.adv-col[data-k="' + last + '"]').boundingBox(), to = await s.page.locator('.adv-col[data-k="' + firstCol + '"]').boundingBox();
  await s.page.mouse.move(from.x + 15, from.y + from.height / 2); await s.page.mouse.down();
  await s.page.mouse.move(from.x + 40, from.y + from.height / 2, { steps: 3 }); await elsewhere(); await s.page.waitForTimeout(500);   // …while it is held: the page isn't drawn from under the finger
  await s.page.mouse.move(to.x + 5, to.y + to.height / 2, { steps: 10 }); await s.page.mouse.up(); await s.settle();
  let after = await colOrder();
  check(after[0] === last && after.length === before.length && !(await s.page.$('.adv-hole')), 'Columns: dragging the last column onto the first puts it first, also when a change from another phone arrives meanwhile');
  await s.atRest();
  await s.page.focus('.adv-col[data-k="' + last + '"]'); await s.page.keyboard.press('ArrowRight'); await s.settle(); after = await colOrder();
  check(after[1] === last && await s.page.evaluate(k => document.activeElement.dataset.k === k, last), '…and the arrow keys move a column, keeping it in focus');
  // Quotes: an exact phrase
  await s.page.evaluate(() => { const p = JSON.parse(JSON.stringify(Store.get('people', 'p16'))); p.address = { street: '4 Amber Glen', city: 'Howick' }; Store.put('people', p);
    const q = JSON.parse(JSON.stringify(Store.get('people', 'p17'))); q.address = { street: '9 Glen Rd', street2: 'Amber Valley', city: 'Howick' }; Store.put('people', q); }); await s.settle();
  await s.page.selectOption('.adv-field[data-i="0"]', 'address'); await s.page.fill('input.adv-v[data-i="0"]', 'amber glen'); await s.page.click('[data-act="people:advrun"]');
  const loose = await s.page.$$eval('.adv-table tbody td a[href^="#/people/p/"]', as => as.map(a => a.getAttribute('href').split('/').pop()));
  await s.page.fill('input.adv-v[data-i="0"]', '"amber glen"'); await s.page.click('[data-act="people:advrun"]');
  const exact = await s.page.$$eval('.adv-table tbody td a[href^="#/people/p/"]', as => as.map(a => a.getAttribute('href').split('/').pop()));
  check(loose.includes('p16') && loose.includes('p17') && exact.join() === 'p16', 'Advanced search: amber glen finds both words anywhere; "amber glen" in quotes only the exact phrase');
  await s.go('people'); await s.page.fill('#pp-q', '"amber glen"'); await s.page.waitForTimeout(600);
  const listHits = await s.page.$$eval('a[href^="#/people/p/p1"]', as => as.map(a => a.getAttribute('href').split('/').pop()));
  check(listHits.includes('p16') && !listHits.includes('p17'), 'the People list search understands quotes too');
  // Changing many people at once
  await s.go('people'); await s.go('people/search'); await s.page.click('[data-act="people:advreset"]');
  await s.page.fill('input.adv-v[data-i="0"]', 'Jacobs'); await s.page.click('[data-act="people:advrun"]');
  check(await s.page.isDisabled('#adv-bulk'), 'Change selected… waits until someone is ticked');
  await s.page.check('#adv-selall');
  const ticked = await s.page.$$eval('.adv-sel:checked', b => b.map(x => x.value));
  check(ticked.length >= 3 && (await s.page.textContent('#adv-bulk')).includes(ticked.length + ' selected'), 'tick everyone found: ' + ticked.length);
  await s.page.click('#adv-bulk'); await s.page.selectOption('.bk-f[data-i="0"]', 'maritalStatus'); await s.page.selectOption('#bk-v-0', 'Widowed');
  await s.page.click('[data-act="people:bulksave"]'); await s.page.click('[data-act="people:bulksave"]'); await s.settle(); docs = await s.docsNow();
  const kidsT = await s.page.evaluate(ids => ids.filter(id => Store.get('people', id).familyRole === 'child'), ticked);
  check(ticked.filter(id => !kidsT.includes(id)).every(id => docs['details/' + id].maritalStatus === 'Widowed') && kidsT.every(id => !docs['details/' + id].maritalStatus) && kidsT.length > 0,
    'one change for everyone ticked (marital status → Widowed); children are left out');
  check((await s.text()).includes('Changed Marital status to Widowed') && Object.keys(docs).some(k => k.startsWith('audit/') && /at once/.test(docs[k].action)), 'it says what changed and it’s in the history log');
  check(await s.page.evaluate(() => { const b = document.getElementById('busy'); return !!b && b.hidden && !!b.querySelector('.busy-cross'); }), 'a turning cross showed while it worked, and has gone again');
  await s.page.click('[data-act="people:bulkundo"]'); await s.settle(); docs = await s.docsNow();
  check(docs['details/p14'].maritalStatus === 'Married' && docs['details/p15'].maritalStatus === 'Married', 'Undo puts everyone back');
  // Several changes at once, App access among them
  await s.page.check('#adv-selall'); await s.page.click('#adv-bulk');
  await s.page.selectOption('.bk-f[data-i="0"]', 'gender'); await s.page.selectOption('#bk-v-0', 'Male');
  await s.page.click('[data-act="people:bulkmore"]'); await s.page.selectOption('.bk-f[data-i="1"]', 'appRole');
  check(/Roster coordinator/.test(await s.page.textContent('#bk-v-1')) && /email address/.test(await s.page.textContent('#bk-note-1')), 'Add another change: App access, with the roles (people need an email address)');
  await s.page.selectOption('#bk-v-1', 'rosters');
  await s.page.click('[data-act="people:bulksave"]'); await s.page.click('[data-act="people:bulksave"]'); await s.settle(); docs = await s.docsNow();
  check(docs['details/p14'].gender === 'Male' && docs['people/p14'].appRole === 'rosters' && docs['people/p15'].appRole === 'rosters' && !kidsT.some(id => docs['people/' + id].appRole === 'rosters'),
    'both changes made for everyone ticked; children get no access');
  check(/Made 2 changes for/.test(await s.text()), 'it says what changed');
  await s.page.click('[data-act="people:bulkundo"]'); await s.settle(); docs = await s.docsNow();
  check(docs['people/p14'].appRole === 'member' && !docs['details/p14'].gender, 'Undo puts both back');
  // Missing email → "not known"; no household → a new one each
  await s.page.evaluate(() => { const p = JSON.parse(JSON.stringify(Store.get('people', 'p15'))); p.email = ''; delete p.emailUnknown; Store.put('people', p);
    const q = JSON.parse(JSON.stringify(Store.get('people', 'p19'))); q.familyId = ''; q.householdIds = []; Store.put('people', q); }); await s.settle();
  await s.go('people'); await s.go('people/search'); await s.page.click('[data-act="people:advreset"]');
  await s.page.fill('input.adv-v[data-i="0"]', 'Jacobs'); await s.page.click('[data-act="people:advrun"]'); await s.page.check('#adv-selall');
  await s.page.click('#adv-bulk'); await s.page.selectOption('.bk-f[data-i="0"]', 'email'); await s.page.selectOption('#bk-v-0', 'Not known');
  await s.page.click('[data-act="people:bulksave"]'); await s.page.click('[data-act="people:bulksave"]'); await s.settle(); docs = await s.docsNow(); tt = await s.text();
  check((docs['details/p15'] || {}).emailUnknown === true && !(docs['details/p14'] || {}).emailUnknown && docs['people/p14'].email && tt.includes('already have an email address'), 'missing email → “Not known” for those without one (shown as Not known); anyone with an email is left alone');
  await s.page.fill('input.adv-v[data-i="0"]', 'Peters'); await s.page.click('[data-act="people:advrun"]'); await s.page.check('#adv-selall');
  await s.page.click('#adv-bulk'); await s.page.selectOption('.bk-f[data-i="0"]', 'household'); await s.page.selectOption('#bk-v-0', { index: 1 });
  await s.page.click('[data-act="people:bulksave"]'); await s.page.click('[data-act="people:bulksave"]'); await s.settle(); docs = await s.docsNow();
  const newFam = docs['people/p19'].familyId;
  check(newFam && docs['families/' + newFam] && docs['families/' + newFam].name === 'Peters family', 'no household → “+ New household” for each person, named after their surname');
  await s.page.click('[data-act="people:bulkundo"]'); await s.settle(); docs = await s.docsNow();
  check(!docs['people/p19'].familyId && !docs['families/' + newFam], 'Undo takes them out again and removes the new household');
  // Consent for many people at once: a new record each (today, how it was given), children left out, undo brings the old answer back
  await s.page.fill('input.adv-v[data-i="0"]', 'Jacobs'); await s.page.click('[data-act="people:advrun"]'); await s.page.check('#adv-selall');
  await s.page.click('#adv-bulk'); await s.page.selectOption('.bk-f[data-i="0"]', 'consent-Photos');
  check(await s.page.isVisible('#bk-m-f-0') && (await s.page.textContent('.bk-f[data-i="0"]')).includes('Consent: Photos'), 'Change selected… offers each kind of consent, and asks how it was given');
  await s.page.selectOption('#bk-v-0', 'No'); await s.page.click('[data-act="people:bulksave"]');
  check((await s.page.textContent('#bk-err')).includes('how it was given'), 'how it was given must be chosen (POPIA)');
  await s.page.selectOption('#bk-m-0', 'Paper connect card'); await s.page.click('[data-act="people:bulksave"]'); await s.page.click('[data-act="people:bulksave"]'); await s.settle(); docs = await s.docsNow(); tt = await s.text();
  const photo = pid => Object.entries(docs).filter(([k, d]) => k.startsWith('consents/') && d.personId === pid && d.purpose === 'Photos');
  const nowP14 = photo('p14').filter(([, d]) => !d.withdrawnAt);
  check(nowP14.length === 1 && nowP14[0][1].given === false && nowP14[0][1].method === 'Paper connect card' && photo('p14').some(([, d]) => d.withdrawnAt && d.given), 'Tim: a new “No” for Photos (paper connect card); his old “Yes” is kept, marked as replaced');
  check(!photo('p16').some(([, d]) => !d.withdrawnAt && d.method === 'Paper connect card') && tt.includes('children'), 'their child is left out');
  await s.page.click('[data-act="people:bulkundo"]'); await s.settle(); docs = await s.docsNow();
  const back = photo('p14').filter(([, d]) => !d.withdrawnAt);
  check(back.length === 1 && back[0][1].given === true, 'Undo brings back the answer they had');
  // Empty country → South Africa (people with no home address left out); Only where it's empty; town as typed
  await s.page.evaluate(() => {
    const set = (id, a) => { const p = JSON.parse(JSON.stringify(Store.get('people', id))); if (a) p.address = a; else delete p.address; Store.put('people', p); };
    set('p14', { street: '7 Oak Rd', city: 'Howick', postcode: '3290' }); set('p15', { street: '7 Oak Rd', city: 'Howick', postcode: '3290', country: 'Namibia' });
    set('p16', { street: '2 Elm St', city: '' }); set('p17', null); }); await s.settle();
  await s.go('people'); await s.go('people/search'); await s.page.click('[data-act="people:advreset"]');
  await s.page.selectOption('.adv-field[data-i="0"]', 'country'); await s.page.selectOption('.adv-op[data-i="0"]', 'empty'); await s.page.click('[data-act="people:advrun"]');
  let found = await s.page.$$eval('.adv-sel', b => b.map(x => x.value));
  check(found.includes('p14') && found.includes('p16') && !found.includes('p15'), 'Country can be searched: “Country is empty” finds people with no country');
  await s.page.check('#adv-selall'); await s.page.click('#adv-bulk'); await s.page.selectOption('.bk-f[data-i="0"]', 'addr-country');
  check(await s.page.inputValue('#bk-v-0') === '' && (await s.page.$eval('#bk-v-0 option:nth-child(2)', o => o.value)) === 'South Africa', 'Country is a choice, with the church’s country first');
  await s.page.selectOption('#bk-v-0', 'South Africa'); await s.page.click('[data-act="people:bulksave"]'); await s.page.click('[data-act="people:bulksave"]'); await s.settle(); docs = await s.docsNow(); tt = await s.text();
  check(docs['details/p14'].address.country === 'South Africa' && docs['details/p14'].address.street === '7 Oak Rd' && docs['details/p16'].address.country === 'South Africa' && !(docs['details/p17'] || {}).address && tt.includes('people with no home address'),
    'empty country → South Africa for everyone ticked with an address (the rest of their address kept); people with no address left out');
  await s.page.click('[data-act="people:bulkundo"]'); await s.settle(); docs = await s.docsNow();
  check(!docs['details/p14'].address.country && docs['details/p14'].address.street === '7 Oak Rd', 'Undo takes the country off again');
  await s.page.fill('input.adv-v[data-i="0"]', '').catch(() => {}); await s.page.click('[data-act="people:advreset"]');
  await s.page.fill('input.adv-v[data-i="0"]', 'Jacobs'); await s.page.click('[data-act="people:advrun"]'); await s.page.check('#adv-selall'); await s.page.click('#adv-bulk');
  await s.page.selectOption('.bk-f[data-i="0"]', 'addr-country'); await s.page.selectOption('#bk-v-0', 'South Africa'); await s.page.check('#bk-empty-0');
  await s.page.click('[data-act="people:bulksave"]'); await s.page.click('[data-act="people:bulksave"]'); await s.settle(); docs = await s.docsNow(); tt = await s.text();
  check(docs['details/p15'].address.country === 'Namibia' && docs['details/p14'].address.country === 'South Africa' && tt.includes('already filled in'), '“Only where it’s empty” leaves a country already there (Namibia) alone');
  await s.page.click('#adv-selall').catch(() => {}); await s.page.check('#adv-selall'); await s.page.click('#adv-bulk'); await s.page.selectOption('.bk-f[data-i="0"]', 'addr-province');
  check(await s.page.$eval('#bk-v-0', e => e.tagName === 'INPUT' && !!e.list), 'Province is typed, with the country’s provinces to pick from');
  await s.page.fill('#bk-v-0', 'kzn'); await s.page.click('[data-act="people:bulksave"]'); await s.page.click('[data-act="people:bulksave"]'); await s.settle(); docs = await s.docsNow();
  check(docs['details/p14'].address.province === 'KwaZulu-Natal', 'typing “kzn” saves KwaZulu-Natal');
  await s.page.check('#adv-selall'); await s.page.click('#adv-bulk'); await s.page.selectOption('.bk-f[data-i="0"]', 'addr-city'); await s.page.fill('#bk-v-0', ' Hilton ');
  await s.page.click('[data-act="people:bulksave"]'); await s.page.click('[data-act="people:bulksave"]'); await s.settle(); docs = await s.docsNow();
  check(docs['details/p14'].address.city === 'Hilton' && docs['details/p14'].address.street === '7 Oak Rd', 'Town or city can be changed for many people too (spaces trimmed)');
  await s.go('settings/access');
  const pastors = await s.page.evaluate(() => Store.find('people', p => p.active !== false && p.appRole === 'pastor' && p.familyRole !== 'child').map(p => p.lastName));
  const tip = await s.page.getAttribute('.who-has[data-role="pastor"] summary', 'title');
  await s.page.click('.who-has[data-role="pastor"] summary');
  const shown = await s.page.textContent('.who-has[data-role="pastor"] .who-list');
  check(pastors.length > 0 && pastors.every(n => tip.includes(n) && shown.includes(n)), 'Settings: pointing at (or tapping) the number of Pastors shows their names: ' + tip);
  await s.go('settings'); check(await s.page.inputValue('#st-country') === 'ZA', 'Settings: the church is in South Africa to start with');
  for (let i = 0; i < 3 && (await s.docsNow())['settings/church'].country !== 'KE'; i++) {   // the screen may redraw between choosing and saving
    await s.settle(); await s.page.selectOption('#st-country', 'KE'); await s.page.waitForTimeout(1200);
    await s.page.waitForFunction(() => window.__fake.docs['settings/church'].country === 'KE', null, { timeout: 3000 }).catch(() => {});
  }
  await s.settle(); docs = await s.docsNow();
  check(docs['settings/church'].country === 'KE' && Object.values(docs).some(d => d.action && /Country: Kenya/.test(d.action)), 'an Administrator can change the church’s country (logged)');
  check(await s.page.$$eval('[data-act="settings:name"]', b => b.every(x => !x.offsetParent)) && /Saved/.test(await s.page.textContent('#autosaved').catch(() => '')), 'Settings save as you go: no Save button, a large “Saved” notice instead');
  check(await s.page.$eval('#autosaved', e => { const c = getComputedStyle(e); return parseFloat(c.fontSize) >= 16 && c.backgroundColor !== 'rgba(0, 0, 0, 0)'; }), 'the “Saved” notice is large and solid green');
  await s.go('privacy'); t = await s.text();
  check(t.includes('Privacy (Data Protection Act)') && t.includes('Office of the Data Protection Commissioner') && !t.includes('POPIA') && !t.includes('Information Regulator'), 'Privacy follows the country’s law (Kenya: Data Protection Act, ODPC)');
  await s.page.evaluate(() => Store.setSettings({ country: 'DE' })); await s.settle(); await s.go('privacy/breaches'); t = await s.text();
  check(t.includes('Privacy (GDPR)') && t.includes('72 hours'), 'Germany: GDPR and its 72 hours for a breach');
  await s.page.evaluate(() => Store.setSettings({ country: 'ZA' })); await s.settle(); await s.go('privacy'); t = await s.text();
  check(t.includes('Privacy (POPIA)') && t.includes('Information Regulator'), 'South Africa: POPIA and the Information Regulator');
  await s.go('settings');
  await s.page.selectOption('#st-country', 'ZA'); await s.page.waitForTimeout(1200); await s.page.waitForFunction(() => window.__fake.docs['settings/church'].country === 'ZA', null, { timeout: 5000 }).catch(() => {}); await s.settle();
  // Terminology: an Anglican church
  await s.go('settings/terminology');
  await s.page.selectOption('#wd-set', 'anglican');
  check(await s.page.inputValue('.wd-1[data-k="pastor"]') === 'Clergy' && await s.page.inputValue('.wd-1[data-k="partner"]') === 'Parishioner', 'Church wording: choosing Anglican fills in its words');
  await s.page.fill('.wd-1[data-k="pastor"]', 'Rector'); await s.page.fill('.wd-2[data-k="pastor"]', 'Rectors'); await s.page.waitForTimeout(1200);
  await s.page.waitForFunction(() => (window.__fake.docs['settings/church'].wording || {}).set === 'anglican', null, { timeout: 5000 }).catch(() => {}); await s.settle(); docs = await s.docsNow();
  check(docs['settings/church'].wording.set === 'anglican' && docs['settings/church'].wording.custom.pastor[0] === 'Rector', 'the set and own words are saved');
  await s.go('settings/access');
  t = await s.page.textContent('#see-others');
  check(/Rector/.test(t) && !/\bPastor\b/.test(t), 'the screens use the church’s words (Who can see what: Rector)');
  const someP = Object.keys(docs).find(k => k.startsWith('people/') && docs[k].category === 'Church Partner').split('/')[1];
  await s.go('people/p/' + someP); t = await s.text();
  check(t.includes('Parishioner') && !t.includes('Church Partner') && docs['people/' + someP].category === 'Church Partner', 'a Church Partner shows as a Parishioner – the record itself is unchanged');
  await s.go('settings/terminology'); await s.page.selectOption('#wd-set', 'general'); await s.page.waitForTimeout(1200);
  await s.page.waitForFunction(() => (window.__fake.docs['settings/church'].wording || {}).set === 'general', null, { timeout: 5000 }).catch(() => {}); await s.settle();
  check((await s.text()).includes('Church Partner'), 'back to General, the usual words return');
  await s.go('settings/services');
  t = await s.text(); check(t.includes('Services and venues') && t.includes('8am') && t.includes('10am') && t.includes('5pm'), 'Settings lists the regular services (8am, 10am, 5pm to start with)');
  await s.page.fill('#sl-time', '09:30'); await s.page.fill('#sl-label', '9:30am'); await s.page.fill('#sl-venue', 'Hilton hall'); await s.page.click('[data-act="settings:addslot"]'); await s.settle(); docs = await s.docsNow();
  const slotsNow = docs['settings/church'].serviceSlots || [];
  const hilton = slotsNow.filter(x => x.venue === 'Hilton hall')[0];
  check(slotsNow.filter(x => !x.special).length === 4 && hilton && hilton.time === '09:30' && hilton.id !== '09:30' && (await s.text()).includes('Hilton hall'), 'an Administrator can add a service at another time and venue');
  await s.go('rosters/dates'); await s.page.click('[data-act="rosters:adddates"]'); await s.page.selectOption('#sv-slot', hilton.id); await s.page.click('#sv-n [data-n="4"]'); await s.page.click('[data-act="rosters:addsvc"]'); await s.settle(); docs = await s.docsNow();
  const hs = Object.keys(docs).filter(k => k.startsWith('services/') && docs[k].slot === hilton.id);
  check(hs.length === 4 && hs.every(k => docs[k].time === '09:30' && docs[k].venue === 'Hilton hall'), 'services that need a roster can be added for the new service and venue');
  await s.page.click('[data-act="rosters:adddates"]'); await s.page.click('#modal [data-k="special"]'); await s.page.type('#sp-name', 'Good Friday');
  check(await s.page.inputValue('#sp-date') === Serving.specialDate('Good Friday', new Date().toISOString().slice(0, 10)), 'choosing Good Friday fills in its date (worked out from Easter)');
  await s.page.fill('#sp-time', '09:00'); await s.page.click('[data-act="rosters:addspecial"]'); await s.settle(); docs = await s.docsNow();
  const gf = Object.keys(docs).filter(k => k.startsWith('services/') && docs[k].name === 'Good Friday' && docs[k].special);
  if (await s.page.$('[data-act="rosters:alldates"]')) { await s.page.click('[data-act="rosters:alldates"]'); await s.settle(); }
  check(gf.length === 1 && docs[gf[0]].time === '09:00' && (await s.text()).includes('Special'), 'a special service can be added, and shows as Special');
  const hiltonLeft = async () => Object.entries(await s.docsNow()).some(([k, d]) => k.startsWith('services/') && d.slot === hilton.id && !d.special);
  let stopNote = '';
  for (let i = 0; i < 3 && await hiltonLeft(); i++) {   // the screen may redraw between steps on a slow computer
    await s.settle();
    if (!(await s.page.$eval('#sv-stopper', d => d.open).catch(() => false))) await s.page.click('#sv-stopper summary');
    await s.page.selectOption('#sv-stop', hilton.id); await s.page.click('[data-act="rosters:stopsvc"]');
    const go = await s.page.waitForSelector('[data-act="rosters:stopsvcgo"]', { timeout: 5000 }).catch(() => null);
    if (go) { await go.click(); await s.settle(); } else stopNote = ' (no dialog; message: ' + (await s.page.textContent('#toast').catch(() => '')) + ')';
  }
  docs = await s.docsNow();
  check(!(await hiltonLeft()) && gf.every(k => docs[k]), 'stopping a regular service removes its upcoming services (special ones stay)' + stopNote);
  await finish(s);
  s = await session('tim.jacobs@example.com', (() => { const d = seedDocs(); d['settings/church'] = Object.assign({}, d['settings/church'], { serviceSlots: slotsNow }); return d; })());
  await s.go('serve'); await s.page.click('[data-act="serve:join"][data-p="tea"]');
  check(await s.page.$$eval('#sv-choice .sc-services .pchip', o => o.length === 4 && o.every(x => x.getAttribute('aria-pressed') === 'true') && o.some(x => x.textContent.includes('Hilton hall'))), 'offering to help asks which services – the new venue included, every one ticked to begin with');
  for (const v of await s.page.$$eval('#sv-choice .sc-services .pchip', o => o.map(x => x.dataset.v))) if (v !== hilton.id) await s.page.click('#sv-choice .sc-services [data-v="' + v + '"]');   // each tap draws the chips again
  await s.page.click('[data-act="serve:send"]'); await s.settle(); docs = await s.docsNow();
  const hOff = Object.keys(docs).filter(k => k.startsWith('serveOffers/') && docs[k].personId === 'p14' && docs[k].positionId === 'tea')[0];
  check(hOff && JSON.stringify(docs[hOff].times) === JSON.stringify([hilton.id]), 'the offer remembers which services they chose');
  await finish(s);
  s = await session('sipho.dlamini@example.com', seedDocs());
  await s.go('people/search');
  check(await s.page.$$eval('.adv-field[data-i="0"] option', o => { const v = o.map(x => x.value); return v.includes('positions') && v.includes('lastServed') && !['birthDate', 'birthday', 'age', 'marital', 'consents', 'guardians', 'access', 'status'].some(k => v.includes(k)); }),
    'a Roster coordinator searches names, contact and serving – not birthdays, marital status, consent or children’s adults');
  await finish(s);
  s = await session('tim.jacobs@example.com', seedDocs());
  await s.go('people'); check(!(await s.page.$('a[href="#/people/search"]')), 'members have no advanced search button');
  await s.go('people/search'); check((await s.text()).includes('isn’t available'), 'and can’t open it');
  await finish(s);


  console.log('Advanced search: saved searches:');
  s = await session('linda.pillay@example.com', seedDocs());
  await s.page.setViewportSize({ width: 390, height: 844 });
  await s.go('people/search');
  const resultMenu = async () => { await s.page.click('#adv-result details.menu > summary'); await s.page.click('#adv-result [data-act="people:savesearch"]'); };
  const hits = () => s.page.$$eval('.adv-table tbody a[href^="#/people/p/"]', as => as.map(a => a.getAttribute('href').split('/').pop()).sort().join());
  const lists = async () => { await s.settle(); return (await s.docsNow())['settings/church'].smartLists || []; };
  await s.page.fill('input.adv-v[data-i="0"]', 'Jacobs'); await s.page.click('[data-act="people:advrun"]');
  await resultMenu();
  check(!(await s.page.$('#ss-name')) && /can’t keep what is in “Name”/.test(await s.page.textContent('#ss-no')), 'a search with a typed name can’t be saved, and says why');
  await s.page.click('.dlg-foot [data-act="hub:close"]');
  await s.page.click('[data-act="people:advreset"]');
  await s.page.selectOption('.adv-field[data-i="0"]', 'category'); await s.page.selectOption('.adv-v[data-i="0"]', 'Church Partner'); await s.page.click('[data-act="people:advrun"]');
  const partners = await hits();
  await resultMenu();
  check(/Everyone who signs in could read this name\. Don’t put a person’s name in it\./.test(await s.page.textContent('#modal')) && await s.page.getAttribute('#ss-name', 'maxlength') === '60', 'the name box says who can read the name, and takes 60 letters');
  await s.page.fill('#ss-name', 'Our Partners'); await s.page.click('[data-act="people:savedsave"]');
  let saved = await lists(); docs = await s.docsNow();
  check(saved.length === 1 && saved[0].name === 'Our Partners' && saved[0].by && saved[0].match === 'all' && JSON.stringify(saved[0].filters) === JSON.stringify([{ field: 'category', op: 'eq', value: 'Church Partner' }]), 'the search is saved in the settings');
  check(Object.keys(docs).filter(k => k.startsWith('audit/') && /Saved a search: Our Partners/.test(JSON.stringify(docs[k]))).length === 1, 'with one line in the audit log');
  await s.page.click('[data-act="people:advreset"]');
  await s.page.click('#adv-saved [data-act="people:savedrun"]'); await s.page.waitForSelector('.adv-table');
  check(await s.page.$eval('.adv-field[data-i="0"]', e => e.value) === 'category' && await s.page.$eval('.adv-v[data-i="0"]', e => e.value) === 'Church Partner' && await hits() === partners, 'a tap on its chip fills in the filters and runs it');
  await s.page.click('#adv-saved details.menu > summary'); await s.page.click('#adv-saved [data-act="people:savedrename"]');
  await s.page.fill('#ss-name', 'Partners'); await s.page.click('[data-act="people:savedsave"]');
  check((await lists())[0].name === 'Partners' && (await s.page.textContent('#adv-saved')).includes('Partners'), 'it can be renamed');
  const now = await s.page.evaluate(() => {
    const id = PeopleParts.savedSearches()[0].ids;
    const a = Store.get('people', id[0]); a.active = false; Store.put('people', a);
    const b = Store.get('people', id[1]); b.deceasedAt = '2026-01-05'; Store.put('people', b);
    Store.setSettings({ smartLists: Store.settings().smartLists.concat([
      { id: 'sl_left', name: 'By status', match: 'any', logic: '', filters: [{ field: 'status', op: 'eq', value: 'Left' }, { field: 'status', op: 'eq', value: 'Active' }] },
      { id: 'sl_age', name: 'Adults by age', match: 'all', logic: '', filters: [{ field: 'age', op: 'gt', value: '18' }] }]) });
    const r = PeopleParts.savedSearches();
    return { gone: [id[0], id[1]], before: id.length, r };
  });
  check(now.r.length === 3 && now.r[0].name === 'Partners' && now.r[0].ids.length === now.before - 2 && now.r[1].ids.length > 0 && now.r.every(x => now.gone.every(g => !x.ids.includes(g))),
    'PeopleParts.savedSearches(): run now, and people who have left or died are never in it');
  await s.go('people'); await s.go('people/search');
  check(await s.page.$$eval('#adv-saved [data-act="people:savedrun"]', b => b.length) === 3 && await s.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), '390px: the chips fit the screen');
  const onScreen = async sel => {
    await s.page.click(sel + ' >> summary');
    const ok = await s.page.waitForFunction(() => { const l = document.querySelector('details.menu[open] .menu-list'); if (!l) return false; const r = l.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= window.innerWidth; }, null, { timeout: 2000 }).then(() => true, () => false);
    await s.page.click(sel + ' >> summary'); return ok;
  };
  check(await onScreen('#adv-saved details.menu >> nth=0') && await onScreen('#adv-saved details.menu >> nth=2'), '390px: a chip’s ☰ opens on the screen');
  await s.page.click('#adv-saved [data-act="people:savedrun"] >> nth=0'); await s.page.waitForSelector('.adv-table');
  check(await onScreen('#adv-result details.menu'), '390px: so does the ☰ with Save this search');
  await s.page.click('#adv-saved details.menu >> nth=0 >> summary'); await s.page.click('#adv-saved [data-act="people:savedask"][data-id="' + saved[0].id + '"]');
  await s.page.click('[data-act="people:saveddel"]');
  check((await lists()).map(x => x.id).join() === 'sl_left,sl_age', 'and deleted, after being asked');
  const kept = (await s.docsNow())['settings/church'].smartLists;
  await finish(s);
  const withSaved = () => { const d = seedDocs(); d['settings/church'] = Object.assign({}, d['settings/church'], { smartLists: kept.concat([{ id: 'sl_cat', name: 'Partners', match: 'all', logic: '', filters: [{ field: 'category', op: 'eq', value: 'Church Partner' }] }]) }); return d; };
  s = await session('sipho.dlamini@example.com', withSaved());
  await s.go('people/search');
  check(JSON.stringify(await s.page.$$eval('#adv-saved [data-act="people:savedrun"]', b => b.map(x => x.textContent))) === '["Partners"]', 'a Roster coordinator gets only the saved searches whose every field they may see');
  await s.page.click('#adv-saved [data-act="people:savedrun"]'); await s.page.waitForSelector('.adv-table');
  check(!(await s.page.$('#adv-saved details.menu')) && !(await s.page.$('[data-act="people:savesearch"]')), '…can run it, but sees no Save, Rename or Delete');
  await finish(s);
  s = await session('tim.jacobs@example.com', withSaved());
  check(await s.page.evaluate(() => PeopleParts.savedSearches().length === 0), 'a member gets no saved searches');
  await finish(s);

  console.log('Home stays quick for an Administrator (the duplicate check runs just after)');
  const dSeed = seedDocs();
  dSeed['people/pDup'] = Object.assign({}, dSeed['people/p14']); dSeed['details/pDup'] = Object.assign({}, dSeed['details/p14']);   // Tim entered twice
  delete dSeed['people/pDup'].email;
  s = await session('linda.pillay@example.com', dSeed); await s.go('home');
  const dupLine = await s.page.waitForFunction(() => /look(s)? entered twice/.test(document.querySelector('main').textContent), null, { timeout: 4000 }).then(() => true, () => false);
  check(dupLine, 'Home still shows “… entered twice” for an Administrator (worked out just after Home appears)');
  const ms = await s.page.evaluate(() => { Store.setSettings({}); const a = performance.now(); Hub.render(); return performance.now() - a; });
  check(ms < 1500, 'drawing Home again is quick (' + Math.round(ms) + ' ms)');
  await finish(s);

  console.log('The church’s colours (Settings → Appearance)');
  s = await session('linda.pillay@example.com', seedDocs()); await s.go('settings');
  check(await s.page.$$eval('.set-link', a => a.length) === 9 && await s.page.isVisible('.set-link.on[href="#/settings/general"]') && await s.page.isVisible('#st-name') && !(await s.page.$('#see-others')),
    'Settings: a list of topics down the left, and one topic at a time (General first)');
  await s.page.fill('#set-q', 'birthday'); await s.page.waitForTimeout(100);
  check(JSON.stringify(await s.page.$$eval('.set-link', a => a.filter(x => !x.hidden).map(x => x.getAttribute('href')))) === '["#/settings/emails"]', 'searching the settings for “birthday” leaves Email templates');
  await s.page.press('#set-q', 'Enter'); await s.page.waitForSelector('#em-sub-birthday');
  check(await s.page.isVisible('.set-link.on[href="#/settings/emails"]'), '…and Enter opens it');
  await s.page.fill('#set-q', 'zzzz'); await s.page.waitForTimeout(100); check(await s.page.isVisible('.set-none'), 'no match says so');
  await s.go('settings/apps'); await s.page.uncheck('.st-mod[value="import"]'); await s.settle();
  check((await s.docsNow())['settings/church'].modules.import === false && await s.page.$$eval('.st-mod', b => b.every(x => x.getAttribute('role') === 'switch')), 'Apps are switches; switching one off saves straight away');
  await s.page.check('.st-mod[value="import"]'); await s.settle();
  await s.page.setViewportSize({ width: 800, height: 800 }); await s.go('settings/emails'); await s.page.waitForTimeout(300);
  check(await s.page.evaluate(() => { const n = document.querySelector('.set-nav'), on = document.querySelector('.set-link.on').getBoundingClientRect(), r = n.getBoundingClientRect(); return n.scrollWidth > n.clientWidth && on.left >= r.left - 1 && on.right <= r.right + 1 && !document.querySelector('.set-back').checkVisibility(); }), 'on a small tablet the topics are a strip across the top, scrolled to the open one');
  await s.page.setViewportSize({ width: 390, height: 800 }); await s.page.waitForTimeout(200);
  check(await s.page.isVisible('.set-back') && !(await s.page.isVisible('.set-nav')) && !(await s.page.isVisible('main .page-head')) && await s.page.isVisible('.set-head h2'), 'on a phone a section has “‹ Settings” above its title, and no strip of topics');
  await s.page.click('.set-back'); await s.page.waitForSelector('.set-phone');
  const phoneList = () => s.page.$$eval('.set-phone .list.sections > a.item', a => a.filter(x => x.checkVisibility()).map(x => x.getAttribute('href')));
  const sections = await phoneList();
  check(sections.length === 9 && sections[0] === '#/settings/general' && !(await s.page.isVisible('#st-name')) && !(await s.page.isVisible('.set-nav')), 'a phone’s Settings is only the list of sections (' + sections.length + ')');
  check(await s.page.$$eval('.set-phone .sec-ico', i => i.every((x, n) => Hub.THEMES.some(t => { const d = document.createElement('i'); d.style.color = t.accent; return x.getAttribute('style') === '--c:' + t.accent; }))), '…each with an icon in one of the theme colours');
  await s.page.fill('.set-phone input[type=search]', 'birthday'); await s.page.waitForTimeout(100);
  check(JSON.stringify(await phoneList()) === '["#/settings/emails"]', 'searching the phone’s list for “birthday” leaves Templates');
  await s.page.press('.set-phone input[type=search]', 'Enter'); await s.page.waitForSelector('#em-sub-birthday');
  check(await s.page.isVisible('.set-back'), '…and Enter opens it');
  // typed, then the phone is turned or the window widened: nothing is drawn again, so it is still there
  await s.go('settings'); await s.page.setViewportSize({ width: 1280, height: 900 });
  check(await s.page.isVisible('#st-name') && !(await s.page.isVisible('.set-phone')), 'on a computer #/settings is General beside the list, as before');
  await s.page.fill('#st-name', 'Typed, not saved'); await s.page.setViewportSize({ width: 390, height: 800 }); await s.page.waitForTimeout(100);
  check(await s.page.isVisible('#st-name') && await s.page.inputValue('#st-name') === 'Typed, not saved' && /#\/settings\/general$/.test(s.page.url()), 'what was typed stays, and stays in sight, when the window becomes a phone’s width');
  check(await s.page.$$eval('.set-l.req', l => l.length >= 3 && l.every(x => { const c = x.closest('.set-row').querySelector('[aria-required="true"]'); return c && getComputedStyle(x.querySelector('b'), '::after').content === 'none'; })), 'what must be filled in says so to a screen reader, with no red star');
  await s.page.setViewportSize({ width: 1280, height: 900 }); await s.go('home');
  await s.go('settings/colours');
  const accent = () => s.page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim().toUpperCase());
  check(await s.page.$$eval('.th-sw', b => b.length) >= 16 && await s.page.isVisible('#th-prev .th-pcross svg') && await s.page.isVisible('#st-th-c'), 'round colour swatches, any colour, and a live sample with the turning cross');
  await s.atRest(); await s.page.click('.th-sw[data-c="#2E7D4F"]');
  await s.page.evaluate(() => { const F = window.__fake, k = Object.keys(F.docs).find(x => x.startsWith('services/')); F.docs[k].name += ' *'; F.redeliver(); }); await s.page.waitForTimeout(500);   // another phone changes something: the choice stays
  check(await s.page.$eval('#th-prev', e => e.getAttribute('style').includes('--a:#2E7D4F')) && await accent() === '#24584D' && (await s.page.textContent('#th-hex')) === '#2E7D4F', 'picking a colour changes only the sample until Save');
  await s.page.click('[data-act="settings:theme"]'); await s.settle(); docs = await s.docsNow();
  check(JSON.stringify(docs['settings/church'].theme) === '{"id":"custom","color":"#2E7D4F"}' && await accent() === '#2E7D4F' && await s.page.evaluate(() => getComputedStyle(document.querySelector('.mark')).backgroundColor) === 'rgb(46, 125, 79)', 'Save: buttons, the cross, the logo and the menu turn that colour, for everyone');
  await s.page.$eval('#st-th-c', e => { e.value = '#ffe14d'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  check(await s.page.isVisible('#th-dark') && await s.page.$eval('#th-prev', e => e.getAttribute('style').includes('--a:#FFE14D')) && await s.page.$eval('#th-prev .th-pbtn', e => getComputedStyle(e).backgroundColor) === 'rgb(255, 225, 77)' && await s.page.$eval('#th-prev .th-pbtn', e => getComputedStyle(e).color) === 'rgb(28, 24, 20)', 'a pale colour (yellow) chosen with the picker: the sample shows that very yellow at once, with dark writing on the button');
  await s.page.click('[data-act="settings:theme"]'); await s.settle(); docs = await s.docsNow();
  const a2 = await accent();
  check(docs['settings/church'].theme.color === '#FFE14D' && a2 === '#FFE14D' && await s.page.evaluate(() => getComputedStyle(document.querySelector('.mark')).backgroundColor) === 'rgb(255, 225, 77)' && await s.page.evaluate(() => getComputedStyle(document.querySelector('.mark')).color) === 'rgb(28, 24, 20)', '… Save: the logo and buttons are that exact yellow, with dark writing so it stays readable');
  check(await s.page.$eval('#th-hex', e => e.textContent) === '#FFE14D' && await s.page.$eval('#st-th-c', e => e.value) === '#FFE14D' && await s.page.$eval('#th-prev', e => e.getAttribute('style').includes('--a:#FFE14D')), '… and Settings still shows the yellow that was saved');
  check(await s.page.evaluate(() => JSON.parse(localStorage.getItem('church_hub_pref_theme') || '{}').accent) === a2, 'remembered on the device for the sign-in screen');
  await s.page.$eval('#st-th-c', e => { e.value = '#9333ea'; e.dispatchEvent(new Event('change', { bubbles: true })); });
  check(await s.page.$eval('#th-prev', e => e.getAttribute('style').includes('--a:#9333EA')) && (await s.page.textContent('#th-hex')) === '#9333EA', 'any colour: the sample and the turning cross change straight away, also where the colour window only says when it closes');
  // Our own picker (not the phone's colour window): drag across the colour area, slide the rainbow bar, type a code
  check(await s.page.$eval('#st-th-c', e => e.type) === 'text' && !(await s.page.$('#st-theme input[type=color]')), 'any colour: Church & Trellis’s own picker, not the phone’s colour window');
  await s.page.fill('#th-hue', '0'); await s.page.$eval('#th-hue', e => e.dispatchEvent(new Event('input', { bubbles: true })));
  const sv = await s.page.$('#th-sv'); await sv.scrollIntoViewIfNeeded(); const box = await sv.boundingBox();
  await s.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await s.page.mouse.down(); await s.page.mouse.move(box.x + box.width + 30, box.y - 30, { steps: 4 }); await s.page.mouse.up();
  const dragged = (await s.page.textContent('#th-hex')).trim();
  check(/^#F[C-F]0[0-4]0[0-4]$/.test(dragged) && await s.page.$eval('#th-prev', e => e.getAttribute('style').includes('--a:' + e.ownerDocument.getElementById('th-hex').textContent)) && await s.page.$eval('#st-th-c', e => e.value) === dragged, 'dragging from the middle past the strong, light corner (rainbow bar on red): a bright red (' + dragged + '), in the sample and the code box');
  await s.page.fill('#th-hue', '120'); await s.page.$eval('#th-hue', e => e.dispatchEvent(new Event('input', { bubbles: true })));
  check(/^#0[0-4]F[C-F]0[0-4]$/.test((await s.page.textContent('#th-hex')).trim()), 'sliding the rainbow bar to green: the same strength of green');
  await s.page.fill('#st-th-c', '27375e'); await s.page.$eval('#st-th-c', e => e.dispatchEvent(new Event('change', { bubbles: true })));
  check((await s.page.textContent('#th-hex')) === '#27375E' && await s.page.$eval('#st-th-c', e => e.value) === '#27375E' && await s.page.$eval('.th-sw[data-c="#27375E"]', e => e.classList.contains('on')), 'typing a code (even without #): the sample, the code box and the matching round swatch follow');
  // Light or dark: each person's own choice on this device
  check(await s.page.$$eval('.side .mode-sel option', o => o.map(x => x.value).join()) === ',light,dark', 'a quiet Appearance drop-down in the menu: Automatic (same as this device), Light or Dark');
  await s.page.selectOption('.side .mode-sel', 'dark');
  const dark = await s.page.evaluate(() => ({ mode: document.documentElement.getAttribute('data-mode'), bg: getComputedStyle(document.body).backgroundColor, pref: localStorage.getItem('church_hub_pref_mode') }));
  check(dark.mode === 'dark' && dark.bg === 'rgb(19, 17, 15)' && dark.pref === 'dark' && await s.page.$eval('.side .mode-sel', e => e.value) === 'dark', 'Dark: dark pages, remembered on this device');
  await s.page.selectOption('.side .mode-sel', 'light');
  check(await s.page.evaluate(() => document.documentElement.getAttribute('data-mode')) === 'light' && await s.page.evaluate(() => getComputedStyle(document.body).backgroundColor) === 'rgb(246, 244, 241)', 'Light again');
  check(!Object.values(await s.docsNow()).some(d => d && d.action && /mode|dark/i.test(d.action)), 'a personal choice: nothing saved for the church');
  // Back to the top, on a long page
  await s.go('settings/services'); await s.page.evaluate(() => window.scrollTo(0, 0)); await s.page.waitForTimeout(400); check(!(await s.page.isVisible('#to-top')), 'at the top of a page: no “back to the top” button');
  await s.page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await s.page.waitForTimeout(400);
  check(await s.page.isVisible('#to-top'), 'well down a long page (Settings): a round arrow at the bottom right');
  await s.page.click('#to-top'); await s.page.waitForFunction(() => window.scrollY < 5, null, { timeout: 3000 }).catch(() => {});
  check(await s.page.evaluate(() => window.scrollY) < 5, '… which goes back to the top');
  // …and to the bottom: shown at the top of a long page, gone once there
  await s.page.waitForTimeout(400);
  check(await s.page.isVisible('#to-bottom') && !(await s.page.isVisible('#to-top')), 'at the top of a long page: a round arrow to go to the bottom (and none to the top)');
  await s.page.click('#to-bottom'); await s.page.waitForFunction(() => window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 5, null, { timeout: 3000 }).catch(() => {});
  await s.page.waitForTimeout(400);
  check(await s.page.evaluate(() => window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 5) && !(await s.page.isVisible('#to-bottom')) && await s.page.isVisible('#to-top'),
    '… which goes to the bottom, and then only the arrow back to the top shows');
  await s.go('home'); await s.page.evaluate(() => window.scrollTo(0, 0)); await s.page.waitForTimeout(400);
  check(await s.page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight < 600) ? !(await s.page.isVisible('#to-bottom')) : true, 'a short page: no arrows');
  await finish(s);

  // People → Bin, "Delete forever": a phone that isn't given everyone's leave can't know that somebody took none, so it always keeps an anonymous
  // record and says so (step bin-nameless-record, 25 Dec 2026). lva: approved leave only; lvd: declined; lvj: an adjustment; lvn: nothing at all
  console.log('Delete forever from the Bin, by whose phone it is:');
  const IDS = ['lva', 'lvd', 'lvj', 'lvn'], KNOWN = 'an anonymous record will be kept', MAYBE = 'keeps an anonymous record, in case they took leave', THANDI = 'thandi.mokoena@example.com';
  const binSeed = (senior, ticks) => { const x = seedDocs(), st = x['settings/church'], day = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
    IDS.forEach(id => { x['people/' + id] = { firstName: id, lastName: 'Bin', familyRole: 'adult', category: 'Church Partner', active: false, appRole: 'member' };
      x['details/' + id] = { familyRole: 'adult', binnedAt: day(5), binnedBy: 'Linda Pillay', binPrev: { active: true, category: 'Church Partner' } }; });
    const leave = (id, status) => ({ staffId: id, type: 'Annual', start: '2026-03-02', end: '2026-03-03', half: 'None', status, reason: '' });
    x['leaveRequests/lr1'] = leave('lva', 'Approved'); x['away/lr1'] = { personId: 'lva', from: '2026-03-02', to: '2026-03-03' }; x['leaveRequests/lr2'] = leave('lvd', 'Declined');
    x['leaveAdjustments/la1'] = { staffId: 'lvj', type: 'Annual', days: 1, date: '2026-03-02', reason: '' };
    st.seniorPastorId = senior; st.pastorCan = ticks; st.seniorCan = ticks; Object.keys(x).filter(k => k.startsWith('roles/') && x[k].role === 'pastor').forEach(k => { x[k].can = ticks.slice(); });
    return x; };
  for (const [who, email, senior, ticks, known, maybe, stays] of [
    ['an Administrator', 'linda.pillay@example.com', 'p02', [], 'lva,lvd,lvj', '', 'lva,lvd,lvj'],
    ['the Senior Pastor with the tick', THANDI, 'p02', ['people'], 'lva,lvd,lvj', '', null],
    ['another Pastor with the tick', THANDI, 'p03', ['people'], '', '', null],
    ['another Pastor who also has the rosters tick', THANDI, 'p03', ['people', 'rosters'], 'lva', '', null]]) {
    s = await session(email, binSeed(senior, ticks)); await s.atRest(); await s.go('people/bin');
    const says = what => s.page.$$eval('main .list .item', (a, w) => a.filter(x => x.textContent.includes(w)).map(x => x.querySelector('[data-act="people:binrestore"]').dataset.id).sort().join(), what);
    const a = await says(KNOWN), b = await says(MAYBE);
    check(a === known && b === maybe, who + ': the Bin says what will be kept, and for whom (known: ' + a + '; in case: ' + b + ')');
    if (who === 'another Pastor with the tick') { await s.page.setViewportSize({ width: 390, height: 844 });
      for (const lang of ['af', 'zu', 'xh', 'st', 'en']) { await s.page.evaluate(l => new Promise(r => { const f = () => { Hub.render(); setTimeout(r, 200); }, y = I18n.set(l); if (y && y.then) y.then(f, f); else f(); }), lang);
        check(await s.page.evaluate(() => document.documentElement.scrollWidth <= 390 && Array.from(document.querySelectorAll('main .list .item .grow')).every(e => e.offsetWidth >= 220)) && /Only an Administrator can delete them for good/.test(await s.text()) === (lang === 'en'), '390px, ' + lang + ': the page fits, with room to read it, in the reader’s language'); }
      if (process.env.SHOTS) await s.page.screenshot({ path: process.env.SHOTS + '/bin-pastor.png' }); }
    if (stays === null) {   // a Pastor (the owner's answer 16)
      check(!(await s.page.$('[data-act="people:binforever"]')) && await s.page.$$eval('[data-act="people:binrestore"]', l => l.length) === 4, '… no Delete forever: Restore only'); await finish(s); continue; }
    for (const id of IDS) { await s.page.click('[data-act="people:binforever"][data-id="' + id + '"]'); await s.page.click('[data-act="people:binforever"][data-id="' + id + '"]'); await s.settle(); }
    await s.atRest(); docs = await s.docsNow();
    const left = IDS.filter(id => (docs['people/' + id] || {}).firstName === 'Deleted').join(), whole = IDS.filter(id => !docs['people/' + id]).join();
    check(left === stays && whole === IDS.filter(id => !stays.split(',').includes(id)).join(), '… an anonymous record is left of ' + (left || 'nobody') + '; removed whole: ' + (whole || 'nobody'));
    check(!Object.keys(docs).some(k => IDS.some(id => k.endsWith('/' + id)) && (docs[k].lastName === 'Bin' || docs[k].binnedAt)) && ['leaveRequests/lr1', 'leaveRequests/lr2', 'leaveAdjustments/la1'].every(k => docs[k]) && /The Bin is empty/.test(await s.text()), '… their names are gone, the leave stays, and the Bin is empty');
    await finish(s);
  }
  // "View as" a Pastor: an Administrator sees what such a Pastor sees, and nothing is deleted
  s = await session('linda.pillay@example.com', binSeed('p02', ['people'])); await s.atRest(); await s.page.evaluate(() => Store.preview('pastor')); await s.atRest(); await s.go('people/bin');
  check(!!(await s.page.$('[data-act="people:binrestore"][data-id="lvn"]')) && !(await s.page.$('[data-act="people:binforever"]')), 'in “View as” a Pastor the Bin looks as on such a Pastor’s phone: no Delete forever');
  check((await s.docsNow())['people/lvn'].firstName === 'lvn', '… and nothing is deleted'); await finish(s);

  console.log('A household’s names the other way round:');
  s = await session('linda.pillay@example.com', seedDocs()); await s.page.setViewportSize({ width: 390, height: 844 }); await s.go('people/families');
  const rename = async () => { await s.page.click('[data-act="people:renamefam"][data-id="f2"]'); await s.page.waitForSelector('#rf-swap'); };
  const save = async () => { await s.page.click('[data-act="people:saverename"]'); await s.settle(); docs = await s.docsNow(); };
  for (const lang of ['xh', 'st', 'en']) {
    await s.page.evaluate(l => I18n.set(l), lang); await s.go('people'); await s.go('people/families'); await rename();
    check(/Clare & Tim Jacobs/.test(await s.page.textContent('#modal')) && await s.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), '390px, ' + lang + ': Rename offers the names the other way round');
    if (lang !== 'en') await s.page.click('#modal [data-act="hub:close"]');
  }
  await s.page.check('#rf-swap'); await save();
  check(docs['families/f2'].swap === true && !docs['families/f2'].custom && (await s.text()).includes('Clare & Tim Jacobs'), 'ticked and saved: the household shows “Clare & Tim Jacobs”, still named after its adults');
  await s.go('people/p/p15');
  check((await s.text()).includes('Clare & Tim Jacobs'), '… on a person’s page too');
  await s.go('people/families'); await rename(); await save();
  check(docs['families/f2'].swap === true, 'saving again without the tick keeps the order');
  await rename(); await s.page.check('#rf-swap'); await save();
  check(!docs['families/f2'].swap && (await s.text()).includes('Tim & Clare Jacobs'), 'ticking it again puts them back');
  await finish(s);
};

