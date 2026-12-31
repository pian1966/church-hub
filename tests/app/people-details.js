/* Church & Trellis – browser test, part: wedding anniversaries, leave from a staff page, couples, adding a person, checking before leaving, duplicates.
 * One part of tests/app.test.js, which starts the browser and runs every part in turn: node tests/app.test.js */
'use strict';
module.exports = async function (ctx) {
  const { check, fillHome, finish, seedDocs, session, PNG } = ctx;
  let docs, s, t;
  /** Somebody else changes a record: in the made-up database, so that the app hears of it and keeps it. (Put straight into the Store's list, it is gone
   *  again at the next answer from the database, which on a busy computer came before the test had looked.) Waits until the app has it. */
  const elsewhere = async (path, change) => {
    await s.page.evaluate(([k, x]) => { const F = window.__fake; F.docs[k] = Object.assign({}, F.docs[k], x, { _at: { seconds: Date.now() / 1000 } }); F.redeliver(); }, [path, change]);
    await s.page.waitForFunction(([list, id, x]) => { const r = Store.get(list === 'details' ? 'people' : list, id); return !!r && Object.keys(x).every(k => r[k] === x[k]); }, path.split('/').concat([change]), { timeout: 15000 });
  };
  console.log('Edit details at the top, and latitude and longitude on the address:');
  s = await session('linda.pillay@example.com', seedDocs()); await s.go('people/p/p15');
  check(await s.page.$eval('.profile-btns > [data-act="people:edit"]:first-child', b => b.classList.contains('main') && !b.classList.contains('primary')) && await s.page.$$eval('[data-act="people:edit"].btn', l => l.length) === 1, 'a person’s page has Edit details once, as the main button, first');
  const save = async () => { await s.page.click('[data-act="people:save"]'); await s.settle(); };
  const errText = async () => (await s.page.textContent('#pf-err')) || '';
  await s.page.click('[data-act="people:edit"]'); await fillHome(s); await s.page.fill('#pf-gps', 'nonsense'); await save();
  check(/two numbers/.test(await errText()), 'something that is not a latitude and longitude is refused');
  await s.page.fill('#pf-gps', '29°29′ S, 30°14′ E'); await save();
  check(/decimal numbers/.test(await errText()), 'degrees and minutes are refused with a hint to copy the decimal numbers');
  await s.page.fill('#pf-gps', '-129.4833, 130.2333'); await save();
  check(/between -90 and 90/.test(await errText()), 'a latitude beyond 90 is refused');
  await s.page.fill('#pf-gps', '30.2333, -29.4833'); await save();
  check(/isn’t in South Africa/.test(await errText()) && /-29\.4833, 30\.2333/.test(await errText()), 'numbers the wrong way round for the church’s country are queried, suggesting the fix');
  await save();
  check(await s.page.$('a.plus-code') !== null, 'tapping Save again keeps it as typed');
  await s.page.click('[data-act="people:edit"]'); await s.page.fill('#pf-gps', '29.4833, 30.2333'); await save();
  check(/minus sign/.test(await errText()), 'a missing minus sign (northern hemisphere) is queried');
  const pcTip = await s.page.getAttribute('label:has(#pf-gps) .tip', 'data-tip');
  check(/latitude and longitude/i.test(pcTip || '') && /Apple Maps/.test(pcTip) && /Google Maps/.test(pcTip) && /townships/.test(pcTip) && /informal settlements/.test(pcTip) && /rural or farming/.test(pcTip) && /minus/.test(pcTip), 'an “i” beside Latitude and longitude explains what they are, how to find them on Google Maps and Apple Maps, the minus signs, and why they help in townships, informal settlements and rural or farming areas');
  await s.page.fill('#pf-gps', '-29.4833, 30.2333'); await save();
  const links = await s.page.$$eval('a.plus-code', l => l.map(a => a.href + '|' + a.textContent.trim()));
  check(links.length === 2 && links[0].includes('google.com/maps/search') && links[0].includes(encodeURIComponent('-29.4833,30.2333')) && links[1].includes('maps.apple.com') && links[1].includes('ll=' + encodeURIComponent('-29.4833,30.2333')), 'the numbers show on the address and open in Google Maps and in Apple Maps');
  await finish(s);

  console.log('A person’s page: Edit details, Message and the ☰:');
  s = await session('linda.pillay@example.com', seedDocs()); await s.page.setViewportSize({ width: 390, height: 844 }); await s.go('people/p/p14'); await s.page.waitForSelector('.profile-btns');
  const heading = () => s.page.$$eval('.profile-btns > *', l => l.map(e => e.matches('details') ? '☰' : e.textContent.trim()).join('|'));
  check(await heading() === 'Edit details|Message|☰' && await s.page.$eval('.profile-btns > :first-child', b => b.classList.contains('main')), 'two buttons and the ☰, the main one first');
  check(await s.page.$eval('.profile-btns', e => new Set([...e.children].map(c => Math.round(c.getBoundingClientRect().top))).size) === 1, '… on one row on a phone');
  check(!!(await s.page.$('#pp-photo')) && !(await s.page.$('.profile-btns #pp-photo')) && !(await s.page.$eval('.profile-btns details.menu', d => d.open)), 'the box for a photo file is in the page while the ☰ is closed');
  await s.more();
  const inMenu = await s.page.$$eval('.profile-btns .menu-list [data-act], .profile-btns .menu-list [data-history]', l => l.map(e => e.getAttribute('data-act') || 'history'));
  check(['people:groups', 'people:photo', 'history', 'people:export', 'people:death'].every(a => inMenu.includes(a)), 'Groups, photo, Version history, export and a death are under the ☰');
  const low = () => s.page.$$eval('#main a.btn, #main button, #main summary', l => l.filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height && r.height < 35.5 && !e.closest('.menu-list'); }).map(e => e.textContent.trim() || e.getAttribute('aria-label') || e.className));
  let small = await low();
  check(!small.length, 'every button on the page is tall enough to tap' + (small.length ? ': ' + small.join(', ') : ''));
  await s.go('people/families/spouse-addresses'); await s.page.waitForSelector('#main h1'); small = await s.page.$$eval('#main a.btn, #main button.btn', l => l.filter(e => { const r = e.getBoundingClientRect(); return r.width && !e.closest('.menu-list') && (r.right > document.documentElement.clientWidth || r.left < 0); }).map(e => e.textContent.trim()));
  await s.go('people/p/p12'); await s.page.waitForSelector('[data-act="people:link"]');
  await s.page.evaluate(() => { document.querySelector('[data-act="people:link"]:last-of-type').textContent = 'Eketsa motswadi, mohlokomedi kapa monkangwana (long words in another language)'; });
  const outside = await s.page.$$eval('#main a.btn, #main button.btn', l => l.filter(e => { const r = e.getBoundingClientRect(), p = (e.closest('.panel') || document.body).getBoundingClientRect(); return r.width && !e.closest('.menu-list') && (r.right > p.right + 0.5 || r.left < p.left - 0.5); }).map(e => e.textContent.trim()));
  check(!small.length && !outside.length, 'long buttons wrap and stay inside their card' + (outside.length ? ': ' + outside.join(', ') : ''));
  await finish(s);

  console.log('Email and mobile: “Not known” button and panel:');
  s = await session('linda.pillay@example.com', seedDocs()); await s.page.setViewportSize({ width: 390, height: 780 }); await s.go('people/p/p15');
  await s.page.click('[data-act="people:edit"]'); await fillHome(s); await s.page.waitForTimeout(1300);
  check(!(await s.page.$('#autosaved.show')), 'opening and closing Edit details without touching anything shows no “Saved” or error note');
  await s.page.fill('#pf-email', ''); await s.page.fill('#pf-mobile', '071 234 5678');
  check(await s.page.isVisible('.nk-btn[data-for="pf-email"]') && (await s.page.getAttribute('#pf-email', 'placeholder')) === 'name@example.com', 'an empty email shows the example and a Not known button');
  await s.page.fill('#pf-email', 'abby@example.com');
  check(!(await s.page.isVisible('.nk-btn[data-for="pf-email"]')), 'Not known hides while a real email is typed');
  await s.page.fill('#pf-email', '');
  check(await s.page.isVisible('.nk-btn[data-for="pf-email"]'), '… and comes back when the box is cleared');
  await s.page.click('label[for="pf-email"]');
  check(await s.page.evaluate(() => document.activeElement && document.activeElement.id === 'pf-email') && (await s.page.inputValue('#pf-email-unknown')) === '', 'tapping the word Email puts the cursor in the box and does not press Not known');
  const head = await s.page.$eval('#pf-email-f .field-head', h => { const l = h.querySelector('label').getBoundingClientRect(), b = h.querySelector('.nk-btn').getBoundingClientRect(); return Math.abs((l.top + l.height / 2) - (b.top + b.height / 2)) < 12; });
  check(head, 'at phone width the label and Not known are on one line');
  const inH = await s.page.$eval('#pf-email', e => e.getBoundingClientRect().height);
  await s.page.click('.nk-btn[data-for="pf-email"]'); await s.page.waitForTimeout(900);
  check(await s.page.isVisible('#pf-email-nk') && !(await s.page.isVisible('#pf-email')) && !(await s.page.isVisible('.nk-btn[data-for="pf-email"]')), 'choosing Not known swaps the box for a panel');
  check(Math.abs((await s.page.$eval('#pf-email-nk', e => e.getBoundingClientRect().height)) - inH) < 4, '… the same height as the box');
  check(await s.page.evaluate(() => document.activeElement && document.activeElement.classList.contains('nk-add')), '… and the cursor moves to Add it');
  let dn = await s.docsNow();
  check((dn['details/p15'] || {}).emailUnknown === true && dn['people/p15'].email === '', 'Not known is saved as you go (a flag, with no email), with the mobile filled in');
  await s.page.click('.nk-add[data-for="pf-email"]'); await s.page.waitForTimeout(100);
  check(await s.page.isVisible('#pf-email') && !(await s.page.isVisible('#pf-email-nk')) && await s.page.evaluate(() => document.activeElement && document.activeElement.id === 'pf-email'), 'Add it brings the box back with the cursor in it');
  await s.page.fill('#pf-email', 'Unknown'); await s.page.press('#pf-email', 'Tab'); await s.page.waitForTimeout(100);
  check(await s.page.isVisible('#pf-email-nk') && (await s.page.inputValue('#pf-email')) === '', 'typing “Unknown” and leaving the box turns it into Not known, with the word gone');
  await s.page.click('.nk-add[data-for="pf-email"]'); await s.page.fill('#pf-mobile', ''); await s.page.fill('#pf-email', 'abby@example.com');
  await s.page.click('[data-act="people:save"]'); await s.settle();
  check(await s.page.$('#pf-mobile-f .field-err') && (await s.page.$$('#pf-mobile-f .field-err .fe-act')).length === 1 && /Add their mobile number/.test(await s.page.textContent('#pf-mobile-f .field-err')), 'Done with an empty mobile shows the error card with exactly one Not known button');
  await s.page.click('#pf-mobile-f .fe-act'); await s.page.waitForTimeout(100);
  check(!(await s.page.$('#pf-mobile-f .field-err')) && await s.page.isVisible('#pf-mobile-nk'), '… and pressing it clears the error and shows Not known');
  await finish(s);
  const oldDocs = seedDocs(); oldDocs['people/p15'].email = 'unknown'; oldDocs['people/p15'].mobile = '';
  s = await session('linda.pillay@example.com', oldDocs); await s.go('people/p/p15'); await s.page.click('[data-act="people:edit"]');
  check(await s.page.isVisible('#pf-email-nk') && (await s.page.inputValue('#pf-email')) === '', 'a person stored with the word “unknown” as their email opens in the Not known state');
  await finish(s);

  console.log('Wedding anniversary on the profile:');
  s = await session('linda.pillay@example.com', seedDocs()); await s.go('people/p/p15');
  await s.page.click('[data-act="people:edit"]'); await fillHome(s); await s.page.selectOption('#pf-marital', 'Married'); await s.page.fill('#pf-wed', ''); await s.page.click('[data-act="people:save"]'); await s.settle();
  check(/Wedding anniversary\s*Not recorded/.test(await s.text()), 'a married person without a date shows “Wedding anniversary: Not recorded”');
  await s.page.click('button.link[data-focus="pf-wed"]');
  check(await s.page.evaluate(() => document.activeElement && document.activeElement.id === 'pf-wed-text'), '“Add” opens Edit details at the anniversary box, ready to type');
  await s.page.fill('#pf-wed', '2000-06-10'); await s.page.click('[data-act="people:save"]'); await s.settle();
  check(/Wedding anniversary\s*\S+ 10 Jun 2000\s*Married \d+ years/.test(await s.text()), 'then it shows the date and years married');
  // Boxes that don't apply are greyed out, with the reason; what was saved stays
  await s.page.click('[data-act="people:edit"]'); await s.page.selectOption('#pf-marital', 'Single');
  check(await s.page.$eval('#pf-wed', e => e.disabled) && /Not needed – marital status is Single/.test(await s.page.textContent('#pf-wed-f')) && await s.page.$eval('#pf-wed-f', e => e.classList.contains('is-off')),
    'Edit details: Single → the wedding anniversary is greyed out, saying why');
  await s.page.selectOption('#pf-marital', 'Widowed');
  check(!(await s.page.$eval('#pf-wed', e => e.disabled)) && await s.page.inputValue('#pf-wed') === '2000-06-10', '… Widowed → it is back, with the date kept');
  await s.page.click('[data-act="hub:close"]');
  await finish(s);

  s = await session('linda.pillay@example.com', seedDocs()); await s.go('people/p/p14');
  check(await s.page.$eval('a[href^="mailto:"]', a => a.target === '_blank'), 'email links open in a new tab or window');
  await finish(s);

  console.log('Administrator: leave from a staff member’s page:');
  s = await session('linda.pillay@example.com', seedDocs()); await s.go('people/p/p06');
  await s.more(); await s.page.click('.page-head a.btn[href="#/leave/staff/p06"]'); await s.page.waitForTimeout(100);
  check((await s.page.evaluate(() => location.hash)) === '#/leave/staff/p06' && (await s.text()).includes('Lerato'), 'a staff member’s page has a Leave button that opens their leave');
  await s.go('people/p/p14'); check(!(await s.page.$('.page-head a.btn[href^="#/leave/"]')), 'no Leave button for someone who isn’t staff');
  await elsewhere('people/p14', { category: 'Staff' }); await s.go('people/p/p15'); await s.go('people/p/p14');
  await s.more(); await s.page.click('.page-head [data-focus="pf-staff"]');
  check(!!(await s.page.$('#pf-staff')) && await s.page.evaluate(() => document.activeElement && document.activeElement.id === 'pf-staff'), 'marked Staff but not in Leave yet: Set up leave opens the staff details');
  await finish(s);

  console.log('Couples: spouses, partners and wedding anniversaries:');
  s = await session('thandi.mokoena@example.com', seedDocs()); await s.go('people/p/p15');
  t = await s.text(); check(t.includes('Spouse') && t.includes('Tim Jacobs') && t.includes('22 Nov 2008'), 'Clare’s page names Tim as her spouse and suggests his anniversary');
  await s.go('people/families'); t = await s.page.textContent('#couples').catch(() => '');
  check(t.includes('Tim Jacobs') && t.includes('Clare Jacobs') && t.includes('married to each other'), 'Households: couples to confirm, worked out from the household');
  check((await s.text()).includes('Spouses: Tim Jacobs & Clare Jacobs'), 'each household shows its couple');
  await s.page.click('#couples [data-act="people:couplefix"][data-a="p14"][data-b="p15"], #couples [data-act="people:couplefix"][data-a="p15"][data-b="p14"]'); await s.settle();
  docs = await s.docsNow();
  check((docs['details/p15'].keyDates || []).some(k => /Wedding/.test(k.label) && k.date === '2008-11-22'), 'one tap copies Tim’s wedding anniversary to Clare');
  check(Object.keys(docs).some(k => k.startsWith('audit/') && /Couple: wedding anniversary from Tim Jacobs/.test(JSON.stringify(docs[k]))), 'the change is in the audit log');
  check(!((await s.page.textContent('#couples').catch(() => '')) || '').includes('Clare Jacobs') && (docs['families/f2'].couples || []).includes('p14|p15'), '…the couple is confirmed and no longer needs checking');
  check((await s.text()).includes('Spouses: Tim Jacobs & Clare Jacobs') && !(await s.text()).includes('Spouses: Tim Jacobs & Clare Jacobs (to confirm)'), 'a confirmed couple shows without “to confirm”');
  await s.page.click('#couples [data-act="people:couplefix"][data-a="p23"][data-b="p24"], #couples [data-act="people:couplefix"][data-a="p24"][data-b="p23"]'); await s.settle();
  check(((await s.docsNow())['families/f6'].couples || []).includes('p23|p24'), 'a couple with nothing to fix can be confirmed with one tap');
  await elsewhere('details/p17', { maritalStatus: 'Partner' }); await elsewhere('details/p18', { maritalStatus: '' });
  await s.go('people'); await s.go('people/families'); t = await s.page.textContent('#couples').catch(() => '');
  check(/partners/i.test(t) && t.includes('Megan Smith'), 'partners are suggested too');
  check(!t.includes('anniversary is') || !/Smith[^]*anniversary/.test(t), 'partners get no anniversary');
  await s.page.click('#couples [data-act="people:notcouple"][data-f="f3"]'); await s.settle(); docs = await s.docsNow();
  check((docs['families/f3'].notCouples || []).length === 1 && !((await s.page.textContent('#couples').catch(() => '')) || '').includes('Smith'), '“Not a couple” is remembered and the suggestion goes away');
  await finish(s);
  s = await session('sipho.dlamini@example.com', seedDocs()); await s.go('people/families');
  check(!(await s.page.$('#couples')) && !(await s.text()).includes('Spouses:'), 'a Roster coordinator doesn’t see couples (marital status is private)');
  await finish(s);

  console.log('Adding a person:');
  s = await session('linda.pillay@example.com', seedDocs()); await s.go('people');
  await s.page.click('[data-act="people:add"]'); await s.page.fill('#pf-first', 'Test'); await s.page.fill('#pf-last', 'Person');
  check((await s.page.$eval('#pf-cat', e => e.value)) === '' && (await s.page.$eval('#pf-frole', e => e.value)) === '', 'a new person starts with Category and “in the household as” on Choose…');
  await s.page.click('[data-act="people:save"]'); check((await s.page.textContent('#pf-err')).includes('choose a category'), 'category must be chosen');
  check(await s.page.evaluate(() => { var n = document.querySelector('#pf-cat').closest('label.field').querySelector('.field-err'); return !!n && n.offsetHeight > 0; }) && await s.page.evaluate(() => { var a = document.activeElement; return !!a && !!a.closest('label.field') && !!a.closest('label.field').querySelector('#pf-cat'); }), 'a missing box shows its message right under it and the cursor goes there');
  await s.page.selectOption('#pf-cat', 'Attender'); await s.page.selectOption('#pf-fam', '__new'); await s.page.click('[data-act="people:save"]');
  check((await s.page.textContent('#pf-err')).includes('adult or a child'), '“in the household as” must be chosen');
  await finish(s);

  console.log('Checking before leaving:');
  {
    const asks = async (sess) => { let seen = ''; sess.page.once('dialog', d => { seen = d.type(); d.dismiss().catch(() => {}); });
      await sess.page.click('h1'); await sess.page.close({ runBeforeUnload: true }); await new Promise(r => setTimeout(r, 400)); return seen === 'beforeunload'; };
    s = await session('linda.pillay@example.com', seedDocs()); check(await asks(s), 'signed in on a computer: closing the tab asks first'); await s.close();
    s = await session('', seedDocs()); check(!(await asks(s)), 'on the sign-in screen it doesn’t ask'); await s.close();
    s = await session('tim.jacobs@example.com', seedDocs(), { app: {} });
    check(!(await asks(s)), 'in the Android app the browser question is off (the app asks itself)');
    s = await session('tim.jacobs@example.com', seedDocs(), { app: {} });
    const words = await s.page.evaluate(() => { I18n.set('af'); return JSON.parse(window.churchHubLeaveText()); });
    check(words[0] === 'Verlaat Church & Trellis?' && words[3] === 'Maak Church & Trellis toe', 'the Android question is in the chosen language');
    await s.close();
  }

  console.log('Duplicate check while typing (Administrator):');
  s = await session('linda.pillay@example.com', seedDocs()); docs = await s.docsNow();
  await s.go('people'); await s.page.click('[data-act="people:add"]');
  await s.page.fill('#pf-email', docs['people/p14'].email.toUpperCase()); await s.page.waitForTimeout(600);
  check(await s.page.isVisible('#pf-email-dup') && (await s.page.textContent('#pf-email-dup')).includes('Tim Jacobs'), 'an email already on someone’s record is flagged under the box, before any name is typed');
  await s.page.fill('#pf-mobile', docs['people/p15'].mobile); await s.page.waitForTimeout(600);
  check((await s.page.textContent('#pf-mobile-dup')).includes('Clare Jacobs'), '…and so is a mobile number');
  // Partly typed: the start of a mobile number (7 digits), an email (6 characters) or a street address (number and 3 letters)
  const clareMob = docs['people/p15'].mobile.replace(/\D/g, ''), clareLocal = clareMob.startsWith('27') ? '0' + clareMob.slice(2) : clareMob;
  await s.page.fill('#pf-mobile', clareLocal.slice(0, 3) + ' ' + clareLocal.slice(3, 9)); await s.page.waitForTimeout(600);
  check(/starting like this/.test(await s.page.textContent('#pf-mobile-dup')) && (await s.page.textContent('#pf-mobile-dup')).includes('Clare Jacobs'), 'the start of a mobile number already shows whose number starts that way');
  await s.page.fill('#pf-email', docs['people/p14'].email.slice(0, 7)); await s.page.waitForTimeout(600);
  check(/starting like this/.test(await s.page.textContent('#pf-email-dup')) && (await s.page.textContent('#pf-email-dup')).includes('Tim Jacobs'), 'the start of an email shows whose email starts that way');
  await s.page.evaluate(() => { const p = JSON.parse(JSON.stringify(Store.get('people', 'p14'))); p.address = { street: '14 Hilton Road', city: 'Howick' }; Store.put('people', p); }); await s.settle();
  const home = { lastName: 'Jacobs' }, timStreet = '14 Hilton Road', timStart = '14 Hil';
  await s.page.fill('#pf-street', timStart); await s.page.waitForTimeout(600);
  check(!!timStart && await s.page.isVisible('#pf-street-dup') && /starting like this/.test(await s.page.textContent('#pf-street-dup')) && (await s.page.textContent('#pf-street-dup')).includes(home.lastName), 'a house number and three letters of a street show who lives at an address starting that way');
  await s.page.fill('#pf-street', timStreet.replace(/\bRoad\b/, 'Rd').replace(/\bStreet\b/, 'St')); await s.page.waitForTimeout(600);
  check(/This address is already used by/.test(await s.page.textContent('#pf-street-dup')), 'the whole address (Rd for Road, St for Street) is “already used”');
  await s.page.fill('#pf-street', '');
  await s.page.fill('#pf-email', ''); await s.page.fill('#pf-mobile', ''); await s.page.fill('#pf-first', 'Ti'); await s.page.fill('#pf-last', 'Ja'); await s.page.waitForTimeout(600);
  check(await s.page.isVisible('#pf-dup') && (await s.page.textContent('#pf-dup')).includes('Tim Jacobs') && !(await s.page.isVisible('#pf-email-dup')), 'two letters of each name already show similar names');
  await s.page.click('[data-act="hub:close"]');
  await s.go('people/p/p14'); await s.page.click('[data-act="people:edit"]'); await s.page.waitForTimeout(600);
  check(!(await s.page.isVisible('#pf-email-dup')), 'opening someone with a shared family email doesn’t warn until it’s changed');
  await s.page.click('[data-act="hub:close"]');
  await s.go('people/duplicates');
  check(await s.page.$eval('#dup-sens', e => e.value === '3' && !e.disabled), 'Find duplicates has a sensitivity slider (1–5), set to 3');
  await s.page.$eval('#dup-sens', e => { e.value = '5'; e.dispatchEvent(new Event('change', { bubbles: true })); }); await s.settle();
  check((await s.docsNow())['settings/church'].dupSensitivity === 5 && (await s.text()).includes('Level 5 of 5'), 'moving it saves the church’s choice');
  await finish(s);
  s = await session('thandi.mokoena@example.com', seedDocs()); await s.go('people/duplicates');
  check(await s.page.$eval('#dup-sens', e => e.disabled), 'Pastors see the setting but can’t change it');
  await finish(s);

  console.log('Duplicates (Administrator):');
  s = await session('linda.pillay@example.com', seedDocs()); await s.go('people');
  check(!!(await s.page.$('a[href="#/people/duplicates"]')), 'People has a Find duplicates button for Administrators');
  const timMobile = (await s.docsNow())['people/p14'].mobile;
  await s.page.click('[data-act="people:add"]'); await s.page.fill('#pf-first', 'Timothy'); await s.page.fill('#pf-last', 'Jacobs'); await s.page.fill('#pf-mobile', timMobile);
await s.page.waitForFunction(() => {
  const box = document.querySelector('#pf-dup');
  return box && !box.hidden && box.textContent.includes('Tim Jacobs');
}, { timeout: 4000 });
  check(await s.page.isVisible('#pf-dup') && (await s.page.textContent('#pf-dup')).includes('Tim Jacobs'), 'typing Timothy Jacobs with Tim’s mobile warns straight away');
  await s.page.selectOption('#pf-cat', 'Attender'); await s.page.selectOption('#pf-fam', '__new'); await s.page.selectOption('#pf-frole', 'adult');
  await s.page.fill('#pf-email', 'unknown'); await s.page.press('#pf-email', 'Tab'); if (await s.page.$('#pf-marital')) await s.page.selectOption('#pf-marital', 'Married');
  const nBefore = Object.keys(await s.docsNow()).filter(k => k.startsWith('people/')).length;
  await s.page.click('[data-act="people:save"]'); await s.page.waitForTimeout(100);
  check((await s.page.textContent('#pf-err')).includes('already in Church & Trellis') && Object.keys(await s.docsNow()).filter(k => k.startsWith('people/')).length === nBefore, 'a very likely duplicate can’t be saved');
  await s.page.check('#pf-dup-ok'); await s.page.click('[data-act="people:save"]'); await s.settle(); docs = await s.docsNow();
  const newId = Object.keys(docs).filter(k => k.startsWith('people/') && docs[k].firstName === 'Timothy').map(k => k.slice(7))[0];
  check(!!newId && (docs['details/' + newId].notSame || []).includes('p14') && (docs['details/p14'].notSame || []).includes(newId), 'an Administrator can confirm it’s a different person; that is remembered on both');
  await s.go('people/duplicates'); t = await s.text();
  check(t.includes('Find duplicates') && !t.includes('Timothy Jacobs'), 'the confirmed pair isn’t suggested as a duplicate');
  const dupId = await s.page.evaluate(() => Store.put('people', { firstName: 'Clare', lastName: 'Jacobs', email: Store.get('people', 'p15').email, mobile: '', birthDate: '1982-03-04', familyId: '', familyRole: 'adult', category: 'Attender', active: true, appRole: 'none', keyDates: [] }).id);
  await s.page.evaluate(id => { Store.put('consents', { personId: id, purpose: 'Photos', given: true, date: '2026-01-01', how: 'Form' }); Store.put('skills', { personId: id, positionId: 'door', frequency: 'monthly' }); }, dupId);
  await s.go('people'); await s.go('people/duplicates'); t = await s.text();
  check(t.includes('Probably the same person') && t.includes('Same email address'), 'Find duplicates lists a second Clare Jacobs with the reasons');
  await s.page.click('[data-act="people:fixdup"]'); await s.page.waitForSelector('[data-act="people:fixdo"]');
  await s.page.click('[data-act="people:fixkeep"][data-keep="p15"]'); await s.page.waitForTimeout(100);
  t = await s.page.textContent('#modal'); check(t.includes('Birthday') && t.includes('1 consent') && t.includes('1 serving position'), 'Fix shows what will be filled in and moved');
  await s.page.click('[data-act="people:fixdo"]'); await s.settle(); docs = await s.docsNow();
  check(docs['people/' + dupId].active === false && docs['details/' + dupId].mergedInto === 'p15', 'the extra record is retired, pointing to the kept one');
  check(docs['details/p15'].birthDate === '1982-03-04', 'the kept record gets the birthday it was missing');
  check(Object.keys(docs).some(k => k.startsWith('consents/') && docs[k].personId === 'p15' && docs[k].purpose === 'Photos') && Object.keys(docs).some(k => k.startsWith('skills/') && docs[k].personId === 'p15' && docs[k].positionId === 'door'), 'consents and serving moved to the kept record');
  check((await s.page.evaluate(() => location.hash)) === '#/people/p/p15', 'opens the kept record afterwards');
  await s.go('people/p/' + dupId); check((await s.text()).includes('merged into'), 'the old record says where it went');
  await s.go('people/duplicates'); check(!(await s.text()).includes('Probably the same person'), 'nothing left to fix');
  await finish(s);
  s = await session('thandi.mokoena@example.com', seedDocs()); await s.go('people');
  check(!!(await s.page.$('a[href="#/people/duplicates"]')), 'Pastors can find duplicates too');
  const d1 = await s.page.evaluate(() => Store.put('people', { firstName: 'Megan', lastName: 'Smith', email: Store.get('people', 'p17').email, familyId: '', familyRole: 'adult', category: 'Attender', active: true, appRole: 'none', keyDates: [] }).id);
  const d2 = await s.page.evaluate(() => Store.put('people', { firstName: 'Ruth', lastName: 'Daniels', email: Store.get('people', 'p27').email, familyId: '', familyRole: 'adult', category: 'Attender', active: true, appRole: 'none', keyDates: [] }).id);
  await s.settle(); await elsewhere('skills/kx', { personId: d2, positionId: 'door' });
  await s.go('people/duplicates');
  await s.page.click('[data-act="people:fixdup"][data-a="' + d2 + '"], [data-act="people:fixdup"][data-b="' + d2 + '"]'); await s.page.waitForSelector('#modal [data-act="people:fixkeep"]');
  await s.page.click('[data-act="people:fixkeep"][data-keep="p27"]'); await s.page.waitForTimeout(100);
  check((await s.page.textContent('#modal')).includes('only an Administrator can move') && !(await s.page.$('[data-act="people:fixdo"]')), 'a Pastor can’t fix a duplicate that has rosters: ask an Administrator');
  await s.page.click('[data-act="hub:close"]');
  await s.page.click('[data-act="people:fixdup"][data-a="' + d1 + '"], [data-act="people:fixdup"][data-b="' + d1 + '"]'); await s.page.waitForSelector('#modal [data-act="people:fixkeep"]');
  await s.page.click('[data-act="people:fixkeep"][data-keep="p17"]'); await s.page.waitForTimeout(100); await s.page.click('[data-act="people:fixdo"]'); await s.settle();
  check((await s.docsNow())['details/' + d1].mergedInto === 'p17' && !(await s.denied()).length, 'a Pastor can fix a simple duplicate (nothing refused by the security rules)');
  await s.go('people'); await s.page.click('[data-act="people:add"]'); await s.page.fill('#pf-first', 'Tim'); await s.page.fill('#pf-last', 'Jacobs'); await s.page.fill('#pf-mobile', timMobile);
  check(await s.page.waitForSelector('#pf-dup-ok', { timeout: 4000 }).then(() => true, () => false), 'a Pastor can also confirm “a different person” when adding someone');
  await finish(s);


  console.log('A home address from the family:');
  const addrSeed = seedDocs();
  addrSeed['details/p10'].address = { street: '4 Cormorant Close', street2: 'Amberfield', city: 'Howick', postcode: '3290', province: 'KwaZulu-Natal', country: 'South Africa' };
  delete addrSeed['details/p11'].address; delete addrSeed['details/p12'].address;
  addrSeed['families/f1'].couples = ['p10|p11'];
  // A couple sharing one email address: only Jason signs in (as a Pastor); saving Priya must leave his sign-in alone.
  const jEmail = addrSeed['people/p10'].email.toLowerCase(), pEmail = addrSeed['people/p11'].email && addrSeed['people/p11'].email.toLowerCase();
  if (pEmail) delete addrSeed['roles/' + pEmail];
  addrSeed['people/p11'].email = addrSeed['people/p10'].email; addrSeed['people/p11'].appRole = 'none';
  addrSeed['people/p10'].appRole = 'pastor'; addrSeed['roles/' + jEmail] = { role: 'pastor', personId: 'p10' };
  addrSeed['roles/thandi.mokoena@example.com'].can = ['access'];   // a Pastor who gives sign-in access (the rules refuse her removing a Pastor's)
  s = await session('thandi.mokoena@example.com', addrSeed); await s.go('people/p/p11');
  check((await s.text()).includes('Probably the same as Jason Naidoo') && (await s.text()).includes('4 Cormorant Close, Amberfield'), 'a confirmed spouse with no address: their page suggests the spouse’s address');
  await s.page.click('[data-act="people:copyaddress"][data-id="p11"]'); await s.settle(); await s.page.waitForTimeout(300); let dd = await s.docsNow();
  check(dd['details/p11'].address && dd['details/p11'].address.street === '4 Cormorant Close' && !(await s.text()).includes('Probably the same as'), '“Use this address” copies it, and the suggestion goes');
  check(Object.values(dd).some(d => d.action && /Home address of Priya Naidoo copied from Jason Naidoo/.test(d.action)), '…written in the history log');
  check(dd['roles/' + jEmail] && dd['roles/' + jEmail].personId === 'p10' && !(await s.denied()).length, '…and when the couple share an email address, his sign-in stays (nothing refused)');
  await s.go('people/p/p12');
  check((await s.text()).includes('Probably the same as') && (await s.text()).includes('4 Cormorant Close'), 'a child with no address: their parents’ address is suggested (once, though both parents have it)');
  check((await s.page.$$('[data-act="people:copyaddress"][data-id="p12"]')).length === 1, '…one button, as both parents share one address');
  await finish(s);
  s = await session('grace.ndlovu@example.com', addrSeed); await s.go('people/p/p12');
  check(!(await s.page.$('[data-act="people:copyaddress"]')), 'Children’s ministry (who can’t change addresses) isn’t offered it');
  await finish(s);


  console.log('Edit details saves as you go:');
  s = await session('linda.pillay@example.com', seedDocs()); await s.go('people/p/p15');
  await s.page.click('[data-act="people:edit"]'); await fillHome(s); await s.page.waitForTimeout(100);
  check(!(await s.page.$('.dlg-foot [data-act="hub:close"]')) && (await s.page.textContent('.dlg-foot [data-act="people:save"]')).trim() === 'Done', 'no Save or Cancel: one “Done” button');
  const updLines = d => Object.keys(d).filter(k => k.startsWith('audit/') && /Updated details of/.test(d[k].action || '')).length;
  const auditsBefore = updLines(await s.docsNow());
  await s.page.fill('#pf-pref', 'Clarabel'); await s.page.waitForTimeout(1300); await s.settle(); docs = await s.docsNow();
  check(docs['people/p15'].preferredName === 'Clarabel' && !!(await s.page.$('#modal .dialog')), 'a pause in typing saves the change, and the window stays open');
  check(/Saved/.test(await s.page.textContent('#autosaved')), '… with a small “Saved” note');
  await s.page.fill('#pf-pref', 'Clara-Belle'); await s.page.waitForTimeout(1300); await s.settle(); docs = await s.docsNow();
  check(docs['people/p15'].preferredName === 'Clara-Belle' && updLines(docs) - auditsBefore === 1, 'saving again doesn’t add another line to the history log each time');
  const goodEmail = docs['people/p15'].email;
  await s.page.fill('#pf-email', 'not-an-email'); await s.page.waitForTimeout(1300); docs = await s.docsNow();
  check(docs['people/p15'].email === goodEmail && /doesn’t look right/.test(await s.page.textContent('#autosaved')), 'something that can’t be saved isn’t, and the note says why');
  await s.page.keyboard.press('Escape'); await s.page.waitForTimeout(100);
  check(!!(await s.page.$('#modal .dialog')), 'closing then keeps the window open once, so the change isn’t lost by accident');
  await s.page.keyboard.press('Escape'); await s.page.waitForTimeout(300); docs = await s.docsNow();
  check(!(await s.page.$('#modal .dialog')) && docs['people/p15'].email === goodEmail, '… closing again lets it go');
  await s.page.click('[data-act="people:edit"]'); await s.page.fill('#pf-pref', 'Clara'); await s.page.keyboard.press('Escape'); await s.page.waitForTimeout(300); docs = await s.docsNow();
  check(docs['people/p15'].preferredName === 'Clara' && !(await s.page.$('#modal .dialog')), 'closing straight after typing still saves what was typed');
  await s.go('people'); await s.page.click('[data-act="people:add"]');
  check(!(await s.page.$('#pf[data-autoscope]')) && (await s.page.textContent('.dlg-foot [data-act="people:save"]')).trim() === 'Add person', 'adding someone new still waits for “Add person”');
  await finish(s);

  console.log('Compulsory boxes are clearly marked in dark mode:');
  s = await session('linda.pillay@example.com', seedDocs()); await s.page.setViewportSize({ width: 390, height: 780 });
  await s.go('people'); await s.page.selectOption('.side .mode-sel', 'dark').catch(() => {});
  await s.page.evaluate(() => { document.documentElement.setAttribute('data-mode', 'dark'); });
  await s.page.click('[data-act="people:add"]'); await s.page.waitForTimeout(600);   // let the colours settle (they fade)
  const lum = c => { const v = c.match(/[\d.]+/g).slice(0, 3).map(n => { n /= 255; return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const reqs = await s.page.$$eval('#modal .field.req', els => els.map(e => { const cs = getComputedStyle(e, '::after'), inp = e.querySelector('.find-in, input:not([type=hidden]), select, textarea'), ics = inp && getComputedStyle(inp); return { star: cs.content, mark: cs.color, page: getComputedStyle(document.querySelector('#modal .dialog')).backgroundColor, edge: ics ? ics.boxShadow : '', box: ics ? ics.backgroundColor : '', line: ics ? ics.borderColor : '' }; }));
  check(reqs.length >= 2 && reqs.every(r => /\*/.test(r.star)), 'dark mode, 390 px: every compulsory box on Add person carries a * beside its label');
  check(reqs.every(r => ratio(r.mark, r.page) >= 4.5 && ratio(r.mark, r.box) >= 4.5), '… and the * is readable (contrast at least 4.5 to 1 on the window and on the shaded box)');
  check(reqs.every(r => r.edge && r.edge !== 'none' && r.box !== r.page && ratio(r.line, r.page) >= 3), '… and each box has a solid accent edge and a border that shows against the window, not colour shading alone');
  check(/\*/.test(await s.page.textContent('#modal .req-key')), '… with a quiet key at the top saying what the * means');
  await s.page.evaluate(() => { document.documentElement.setAttribute('data-mode', 'light'); }); await s.page.waitForTimeout(600);
  const lreq = await s.page.$$eval('#modal .field.req', els => els.map(e => { const cs = getComputedStyle(e, '::after'); return { mark: cs.color, page: getComputedStyle(document.querySelector('#modal .dialog')).backgroundColor, box: getComputedStyle(e.querySelector('input:not([type=hidden]), select, textarea')).backgroundColor }; }));
  check(lreq.length === reqs.length && lreq.every(r => ratio(r.mark, r.page) >= 4.5 && ratio(r.mark, r.box) >= 4.5), 'light mode: the * is still readable');
  await finish(s);

  console.log('A lock label sits under its heading:');
  const below = () => s.page.$$eval('.person-cols .panel > .row:has(> .locked)', rows => rows.map(r => {
    const h = r.querySelector('h2').getBoundingClientRect(), l = r.querySelector('.locked').getBoundingClientRect();
    return l.top >= h.bottom - 1 && Math.abs(l.left - h.left) < 3;
  }));
  s = await session('thandi.mokoena@example.com', seedDocs()); await s.page.setViewportSize({ width: 390, height: 844 }); await s.go('people/p/p15');
  for (const lang of ['en', 'xh', 'st']) {
    await s.page.evaluate(l => I18n.set(l), lang); await s.go('people'); await s.go('people/p/p15'); await s.page.waitForSelector('.person-cols .locked');
    const r = await below();
    check(r.length >= 2 && r.every(Boolean) && await s.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), '390px, ' + lang + ': Church office notes and Pastoral notes: who may see them is under the heading, nothing runs off the screen');
  }
  await s.page.evaluate(() => I18n.set('en')); await s.page.setViewportSize({ width: 1400, height: 900 }); await s.go('people'); await s.go('people/p/p15');
  check((await below()).every(Boolean), '… and on a wide screen too');
  await finish(s);

  console.log('A picture dragged onto the photo:');
  const drag = (type, what) => s.page.$eval('.photo-drop', (el, a) => {
    const dt = new DataTransfer();
    if (a.what === 'text') dt.setData('text/plain', 'just words');
    else dt.items.add(new File([Uint8Array.from(atob(a.png), c => c.charCodeAt(0))], 'face.png', { type: 'image/png' }));
    const e = new DragEvent(a.type, { bubbles: true, cancelable: true, dataTransfer: dt });
    el.querySelector('.av').dispatchEvent(e);
    return e.defaultPrevented;
  }, { type, what, png: PNG.buffer.toString('base64') });
  s = await session('linda.pillay@example.com', seedDocs()); await s.go('people/p/p15');
  check(!(await drag('dragover', 'text')) && !(await s.page.$('.photo-drop.drag')), 'dragged words are left alone');
  check(await drag('dragover', 'file') && await s.page.$('.photo-drop.drag') !== null && await s.page.$eval('.photo-drop', e => getComputedStyle(e).outlineStyle === 'dashed'), 'a dragged picture: the photo is highlighted');
  await drag('dragleave', 'file');
  check(!(await s.page.$('.photo-drop.drag')), '… and not once it is dragged away');
  await drag('dragover', 'file'); await drag('drop', 'file'); await s.page.waitForSelector('#crop-c');
  check(!(await s.page.$('.photo-drop.drag')), 'dropping it opens the same “Choose the face” window as the button');
  await s.page.click('#crop-ok'); await s.settle(); docs = await s.docsNow();
  check(/^data:image\/jpeg;base64,/.test((docs['photos/p15'] || {}).data || '') && !!docs['people/p15'].photo | !!(docs['details/p15'] || {}).photo, '… and it is saved as a small JPEG');
  await finish(s);
  s = await session('tim.jacobs@example.com', seedDocs()); await s.go('people/p/p14');
  check(!!(await s.page.$('.photo-drop')), 'a member can drag a picture onto their own photo');
  await s.go('people/p/p15');
  check(!(await s.page.$('.photo-drop')), '… but not onto someone else’s');
  await finish(s);

  console.log('Add another person to this household:');
  const addSeed = seedDocs();
  addSeed['details/p15'].address = { street: '7 Made-up Road', city: 'Howick', postcode: '3290', province: 'KwaZulu-Natal', country: 'South Africa', lat: -29.4833, lng: 30.2333 };
  s = await session('linda.pillay@example.com', addSeed); await s.page.setViewportSize({ width: 390, height: 844 });
  const addOne = async first => {
    await s.page.fill('#pf-first', first);
    await s.page.click('.nk-btn[data-for="pf-email"]'); await s.page.click('.nk-btn[data-for="pf-mobile"]'); await s.page.selectOption('#pf-cat', 'Attender');
    await s.page.selectOption('#pf-frole', 'adult'); await s.page.selectOption('#pf-marital', 'Single');
    await s.page.check('#pf-dup-ok', { timeout: 1500 }).catch(() => {});
    await s.page.click('[data-act="people:save"]'); await s.settle();
    await s.page.waitForSelector('#cf-guardian, .cf-p'); await s.page.click('#modal [data-act="hub:close"]'); await s.page.waitForSelector('#pp-another');
  };
  await s.go('people'); await s.page.click('[data-act="people:add"]');
  await s.page.fill('#pf-last', 'Newfamily'); await s.page.selectOption('#pf-fam', '__new'); await s.page.fill('#pf-street', '12 Invented Lane'); await s.page.fill('#pf-gps', '-29.4833, 30.2333');
  await addOne('Nomsa');
  for (const lang of ['en', 'xh', 'st']) {
    await s.page.evaluate(l => I18n.set(l), lang); await s.page.waitForTimeout(400);
    check(await s.page.isVisible('#pp-another') && await s.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), '390px, ' + lang + ': after adding someone, their page offers to add another person to the household');
  }
  await s.page.evaluate(() => I18n.set('en')); await s.page.waitForTimeout(400);
  await s.page.click('[data-act="people:anotheryes"]');
  const got = await s.page.evaluate(() => { const v = i => document.getElementById(i).value; return [v('pf-last'), v('pf-fam') !== '__new' && v('pf-fam') !== '', v('pf-street'), v('pf-gps'), v('pf-first'), v('pf-email'), v('pf-mobile'), v('pf-birth')].join('|'); });
  check(got === 'Newfamily|true|12 Invented Lane|-29.48330, 30.23330|||' || /^Newfamily\|true\|12 Invented Lane\|-29\.4833\d*, 30\.2333\d*\|\|\|\|$/.test(got), 'Yes opens Add with the surname, household, address and home location, and nothing else: ' + got);
  await addOne('Thabo');
  docs = await s.docsNow();
  const two = Object.keys(docs).filter(k => k.startsWith('people/') && docs[k].lastName === 'Newfamily').map(k => docs[k.replace('people/', 'details/')] ? Object.assign({}, docs[k], docs[k.replace('people/', 'details/')]) : docs[k]);
  check(two.length === 2 && two[0].familyId === two[1].familyId && two.every(p => p.address && p.address.street === '12 Invented Lane' && p.address.lat != null), 'both are in one household, at the same address');
  await s.page.click('[data-act="people:anotherno"]');
  check(!(await s.page.$('#pp-another')), 'Not now takes the question away');
  await s.go('people/p/p15');
  check(!(await s.page.$('#pp-another')), '… and it isn’t asked on anyone else’s page');
  // The small window for a correction (js/people/contact-note.js) is only for when there is no signal (tests/app/offline.js)
  await s.page.click('.edit-main'); check(!!(await s.page.$('#pf #pf-birth')) && !!(await s.page.$('#pf #pf-email')) && !(await s.page.$('#cn-f')) && !(await s.page.$('.cn-row')), 'with a signal, Edit details opens the edit window, whole, as before');
  await s.page.click('#modal [data-act="people:save"]');
  await finish(s);

  // Someone stopped the emails with the link in an email: their consent says so, not "Missing" or "Not asked yet"
  const stopped = seedDocs(), who = Object.keys(stopped).filter(k => k.startsWith('people/') && stopped[k].email === 'linda.pillay@example.com')[0].slice(7);
  Object.keys(stopped).forEach(k => { if (k.startsWith('consents/') && stopped[k].personId === who) delete stopped[k]; });
  const line = (purpose) => ({ personId: who, purpose, given: true, date: '2026-01-05', method: 'Changed in the app', createdAt: '2026-01-05 10:00', withdrawnAt: '2026-03-07', stopKey: 'made-up-key' });
  stopped['consents/stop1'] = line('Email'); stopped['consents/stop2'] = line('Weekly Church Notices (via Email)');
  s = await session('linda.pillay@example.com', stopped);
  await s.go('people/p/' + who);
  let said = await s.page.textContent('#main');
  check((said.match(/Emails stopped on [^0-9]*7 (March|Mar) 2026/g) || []).length === 2, 'their page says that they stopped the emails, and when');
  await s.go('me/consent');
  said = await s.page.textContent('#main');
  check(/Emails stopped on [^0-9]*7 (March|Mar) 2026/.test(said), '… and so does their own Me page');
  await s.page.evaluate(() => { Store.put('consents', { id: 'later', personId: Hub.user().id, purpose: 'Email', given: true, date: '2026-04-01', method: 'Changed in the app', createdAt: '2026-04-01 10:00' }); });
  await s.settle(); await s.go('people/p/' + who);
  said = await s.page.textContent('#main');
  check((said.match(/Emails stopped/g) || []).length === 1, 'an answer given later stands instead');
  await finish(s);
};
