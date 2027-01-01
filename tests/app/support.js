/* Church & Trellis – browser test, part: the Subscription page – a coffee a month, paying, a payment holiday, gifts, the prayer
 * circle and the prayer card (js/mod-support.js; the rules are tested in tests/coffee.test.js).
 * One part of tests/app.test.js, which starts the browser and runs every part in turn: node tests/app.test.js */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session } = ctx;
  // Registering with the office is switched on (OfficeReport.LIVE). This loads the page again with it off, so that what "off" promises stays proved
  const regOff = async page => {
    await page.route(u => /\/js\/office-report\.js$/.test(u.pathname), async x => { const b = await (await x.fetch()).text(); await x.fulfill({ contentType: 'text/javascript', body: b.replace('var LIVE = true,', 'var LIVE = false,') }); });
    await page.reload(); await page.waitForSelector('.app, .signin-card h1', { timeout: 8000 });
  };
  console.log('Subscription:');
  let s = await session('linda.pillay@example.com', seedDocs());
  await s.go('support'); let t = await s.text();
  check(/What does one cup cost where you live/.test(t) && /About R50/.test(t) && /Every church, however big or small/.test(t), 'an Administrator sees “one cup where you live”, in rand, starting at R50');
  check(/per church, not per person/.test(t) && /competes with the best church management systems/.test(t), 'the Subscription page says the price is per church, and that a low price is not a lesser product');
  check(await s.page.inputValue('#sp-cup') === '50' && /Who are you paying for/.test(t), 'the price box holds R50, and step 4 asks who you are paying for');
  await s.page.click('[data-act="support:kind"][data-k="street"]'); await s.page.fill('#sp-cup', '20'); await s.page.waitForTimeout(700);
  check(/R200/.test(await s.page.textContent('.sp-plans')), 'a church can choose a street-stall cup and type its own price (R20 → R200 a year)');
  await s.page.click('[data-act="support:kind"][data-k="chain"]'); await s.page.waitForTimeout(100);
  check(await s.page.inputValue('#sp-cup') === '50', 'choosing the coffee-chain cup puts back the price we know (R50)');
  await s.page.click('[data-act="support:plan"][data-p="month"]'); await s.page.click('[data-act="support:cups"][data-n="2"]');
  check(/R150/.test(await s.page.textContent('.sp-total')), 'two gift coffees are added to the month’s coffee (R150)');
  const wide = s.page.viewportSize(); await s.page.setViewportSize({ width: 390, height: 844 }); await s.page.waitForTimeout(200);
  const pay = await s.page.evaluate(() => { const t = document.querySelector('.sp-total'), b = t.querySelector('.btn'); return { floats: /sticky|fixed/.test(getComputedStyle(t).position), full: b.getBoundingClientRect().width >= t.clientWidth - 50, h: b.getBoundingClientRect().height }; });
  check(!pay.floats, 'on a phone the Pay card is part of the page: it covers nothing');
  check(pay.full && pay.h >= 36, '…with the Pay button across the card');
  await s.page.setViewportSize(wide);
  // Paying: until PayFast is live, a kind “opens very soon”; never any bank details
  await s.page.click('.sp-total [data-act="support:pay"]'); await s.page.waitForSelector('#modal .sp-thanks');
  t = await s.page.textContent('#modal');
  check(/R150/.test(t) && /opens very soon/.test(t) && !/Capitec|Account number|Branch code|SWIFT/i.test(await s.page.content()), 'Pay says paying online opens very soon – and no bank or account details are anywhere on the page');
  await s.page.click('#modal [data-act="hub:close"]');
  // Once PayFast is live: on to the payment doorway, then back to “Thank you”, which records the payment
  await s.page.evaluate(() => { const pl = Coffee.payLink; Coffee.payLink = o => pl(o, 'https://churchandtrellis.com/pay'); });
  await s.page.click('.sp-total [data-act="support:pay"]'); await s.page.waitForSelector('#modal [data-act="support:gopay"]');
  const href = await s.page.getAttribute('#modal [data-act="support:gopay"]', 'data-href');
  check(/^https:\/\/churchandtrellis\.com\/pay\?amount=150&currency=ZAR&kind=month&ref=CH-[0-9A-Z]{6}&ok=[^&]+support%2Fthanks&no=[^&]+support%2Fnotpaid$/.test(href) && /Card/.test(await s.page.textContent('#modal .sp-ways')),
    'Continue to PayFast goes to the payment doorway with only the amount, currency, kind and the church’s reference (card, Instant EFT, SnapScan)');
  await s.page.evaluate(() => { document.querySelector('#modal [data-act="support:gopay"]').dataset.href = '#/support/thanks'; });   // stand in for PayFast sending the church back
  await s.page.click('#modal [data-act="support:gopay"]'); await s.page.waitForSelector('.sp-thanks-page'); await s.settle();
  let docs = await s.docsNow(), sup = docs['settings/church'].support || {};
  check(sup.plan === 'month' && !!sup.paidUntil && sup.payments.length === 1 && sup.payments[0].amount === 150 && /Paid until/.test(await s.text()), 'back from PayFast: “Thank you!”, the payment is recorded and the monthly plan starts');
  check(await s.page.evaluate(() => !Store.pref('payPending')), '…once only (the payment on its way is forgotten)');
  await s.go('support');
  check(await s.page.isVisible('.sp-status') && /Paid until/.test(await s.page.textContent('.sp-status')) && /as often as you need/.test(await s.page.textContent('.sp-status')), 'the page now shows “Your subscription”, and that a payment holiday can be taken as often as needed');
  // A payment that never came back: asked whether it went through; “not paid” from PayFast forgets it
  await s.page.evaluate(() => Store.pref('payPending', JSON.stringify({ at: '2026-11-19', kind: 'gift', total: 100, currency: 'ZAR', gift: 100 })));
  await s.go('home'); await s.go('support');
  check(/You started a payment of R100/.test(await s.page.textContent('.sp-pending')), 'a payment that never came back from PayFast: “Did it go through?”');
  await s.page.click('.sp-pending [data-act="support:pendno"]');
  check(!(await s.page.$('.sp-pending')) && (await s.docsNow())['settings/church'].support.payments.length === 1, '“No” forgets it, and nothing is recorded');
  await s.page.evaluate(() => Store.pref('payPending', JSON.stringify({ at: '2026-11-19', kind: 'gift', total: 100, currency: 'ZAR', gift: 100 })));
  await s.go('support/notpaid'); await s.page.waitForTimeout(150);
  check(await s.page.evaluate(() => !Store.pref('payPending')) && /#\/support$/.test(s.page.url()), 'cancelled at PayFast: nothing recorded, back on the Subscription page');
  // Due soon: Home reminds the Administrator, with one-tap gifts and a payment holiday – no questions asked, as often as needed
  const due = (d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'))(new Date(Date.now() + 3 * 864e5));   // the local day (not UTC), so it passes after midnight too
  const dueSoon = d => s.page.evaluate(d => { const st = Store.settings(); Store.setSettings({ support: Object.assign({}, st.support, { paidUntil: d }) }); }, d);
  await dueSoon(due);
  await s.go('home'); t = await s.page.textContent('main');
  check(/Your next coffee is due in 3 days/.test(t) && await s.page.isVisible('.sp-status [data-act="support:extra"]'), 'Home reminds the Administrator a few days before the coffee is due, with gift coffees to add');
  for (let i = 0; i < 4; i++) {
    if (i) { await dueSoon(due); await s.go('support'); await s.go('home'); }
    await s.page.click('.sp-status [data-act="support:holiday"]'); await s.page.waitForSelector('#modal [data-act="support:takehol"]');
    if (!i) check(!(await s.page.$('#modal textarea')) && /no questions asked/.test(await s.page.textContent('#modal')), 'a payment holiday asks no questions');
    await s.page.click('#modal [data-act="support:takehol"]'); await s.settle();
  }
  docs = await s.docsNow(); sup = docs['settings/church'].support;
  check(sup.holidays.length === 4 && sup.paidUntil > due && !sup.holidays.some(h => 'reason' in h), 'four payment holidays in a row – as often as a monthly church needs – each moving the due date a month');
  await s.go('home'); check(!(await s.page.$('.sp-status')), '…and the reminder goes away');
  // A yearly church switches to monthly to take a payment holiday; what it paid stays paid
  await s.page.evaluate(() => { const st = Store.settings(); Store.setSettings({ support: Object.assign({}, st.support, { plan: 'year', paidUntil: '2027-10-01' }) }); });
  await s.go('home'); await s.go('support');
  await s.page.click('.sp-status .menu > button, .sp-status [aria-haspopup]').catch(() => {});
  await s.page.evaluate(() => document.querySelector('.sp-status [data-act="support:holiday"]').click()); await s.page.waitForSelector('#modal [data-act="support:monthly"]');
  check(/one coffee a month/.test(await s.page.textContent('#modal')), 'a yearly church asking for a payment holiday is offered to switch to one coffee a month');
  await s.page.click('#modal [data-act="support:monthly"]'); await s.settle();
  sup = (await s.docsNow())['settings/church'].support;
  check(sup.plan === 'month' && sup.paidUntil === '2027-10-01', '…and switching keeps the year it paid for');
  // Every church must have a prayer card: Home asks the Administrator until there is one
  await s.go('home'); check(/Make your church’s prayer card/.test(await s.page.textContent('main')), 'Home asks the Administrator to make the church’s prayer card');
  // The prayer card: hidden when asked, warnings for phone numbers
  await s.go('support/card');
  check(/Take a photo/.test(await s.text()) && await s.page.getAttribute('.sp-photo-in[capture]', 'capture') === 'environment', 'the prayer card offers “Take a photo” (the phone’s camera) as well as “Choose a photo”');
  await s.page.fill('#sp-pt0', 'Rain for our farmers'); await s.page.fill('#sp-pt1', 'Call 082 123 4567');
  check(/phone number/.test(await s.page.textContent('#sp-w1')), 'a phone number in a prayer point is flagged');
  await s.page.click('[data-act="support:savecard"]'); await s.settle();
  docs = await s.docsNow();
  check(docs['settings/church'].prayerCard.points[0] === 'Rain for our farmers', 'the prayer card is saved in the church’s settings');
  await s.page.check('#sp-discreet'); await s.settle(); await s.page.waitForTimeout(200);
  check(/A church in Southern Africa/.test(await s.page.textContent('#sp-prev')) && !/Christ Church Howick|South Africa,/.test(await s.page.textContent('#sp-prev')), '“Keep us hidden” shows only a wide region to other churches');
  await s.go('home'); check(!/Make your church’s prayer card/.test(await s.page.textContent('main')), '…and stops once the card is made');
  // Once a month: look at the card again (change it, or keep it as it is)
  await s.page.evaluate(() => { const st = Store.settings(); Store.setSettings({ prayerCard: Object.assign({}, st.prayerCard, { updated: '2020-01-01' }) }); });
  await s.go('support'); await s.go('home'); check(/Time to look at your prayer card/.test(await s.page.textContent('main')), 'a month later, Home asks the Administrator to look at the prayer card again');
  await s.page.click('main [data-act="support:keepcard"]'); await s.settle();
  docs = await s.docsNow();
  check(docs['settings/church'].prayerCard.updated > '2020-01-01' && !/Time to look at your prayer card/.test(await s.page.textContent('main')), '“Keep it as it is” counts as looking at it, and the reminder goes');
  // The weekly prayer card: a paying church's Administrator may turn it off; a church that prays instead may not
  await s.go('support/pray');
  check(await s.page.isChecked('#sp-cardson') && !(await s.page.isDisabled('#sp-cardson')), 'a paying church’s Administrator sees the weekly prayer card switched on, and may turn it off');
  await s.page.click('#sp-cardson'); await s.settle();
  docs = await s.docsNow();
  check(docs['settings/church'].support.cardsOff === true && /turned off the weekly prayer card/.test(await s.text()), 'turning it off is saved, and the page says so');
  await s.page.click('main [data-act="support:cardson"]'); await s.settle();
  docs = await s.docsNow(); check(docs['settings/church'].support.cardsOff === false, '…and it can be turned on again');
  await s.page.evaluate(() => { const st = Store.settings(); Store.setSettings({ support: Object.assign({}, st.support, { plan: 'pray', cardsOff: true }) }); });
  await s.go('home'); await s.go('support/pray');
  check(await s.page.isChecked('#sp-cardson') && await s.page.isDisabled('#sp-cardson') && /stays on/.test(await s.text()), 'a church that prays instead of paying can’t turn the weekly prayer card off');
  await finish(s);

  /* ---------- Registering the church with the office, and its counts once a day (step office-counts; js/office-report.js) ---------- */
  console.log('Registering with the office, and the counts:');
  {
  const LINDA = 'linda.pillay@example.com', THANDI = 'thandi.mokoena@example.com', PID = 'demo-church-hub', OFFICE = 'Church.Office@example.com';
  const on = () => s.page.evaluate(() => { OfficeReport.LIVE = true; });
  const office = () => s.page.evaluate(() => JSON.parse(JSON.stringify({ docs: window.__fake.office.docs, calls: window.__fake.office.calls, made: window.__fake.office.made, user: window.__fake.office.user })));
  const put = docs => s.page.evaluate(d => { Object.assign(window.__fake.office.docs, d); window.__fake.office.calls.length = 0; }, docs);
  const nextUser = email => s.page.evaluate(e => { window.__fake.office.nextUser = { email: e, provider: 'google.com' }; }, email);
  const call = (fn, arg) => s.page.evaluate(([fn, arg]) => Store[fn](arg).then(r => ({ ok: r === undefined ? true : r }), e => ({ code: e && e.code })), [fn, arg]);
  const signIn = async email => { await nextUser(email); return call('officeSignIn'); };
  const entry = (email, x) => ({ ['churches/' + PID]: Object.assign({ name: 'Grace Church', country: 'South Africa', ownerEmail: email, contactEmail: 'a@example.com', createdAt: '2026-12-01T00:00:00Z', reg: 'abcdefghij0123456789' }, x) });
  const withReg = x => { const d = seedDocs(); d['settings/church'] = Object.assign({}, d['settings/church'], { officeReg: { members: 84, at: '2026-12-01', by: d['roles/' + LINDA].personId } }, x); return d; };
  const page = async () => { await s.go('support'); await s.go('support/register'); await s.settle(); };
  const box = () => s.page.textContent('#sp-register');
  const forgetDay = () => s.page.evaluate(() => { Store.pref('officeSent', ''); });

  // Switched off: nobody sees it and the office is never opened
  let s = await session(LINDA, withReg()); await regOff(s.page);
  await s.page.waitForTimeout(5500); await s.go('support');
  check(!(await s.page.$('.sp-regcard')) && await s.page.evaluate(() => OfficeReport.LIVE === false), 'the switch off: no Register your church on Subscription');
  await s.go('support/register');
  check(!(await s.page.$('#sp-register')) && /What does one cup cost/.test(await s.text()), '… its address opens the ordinary page');
  const offs = [await call('officeStatus'), await call('officeRegister', { members: 5 }), await call('officeMembers', 5), await call('officeReport'), await call('officeSignIn'), await call('officeEmail')];
  check(offs[0].ok.state === 'off' && offs[1].code === 'office/off' && offs[2].code === 'office/not-allowed' && offs[3].ok === 'skipped' && offs[4].code === 'office/off' && offs[5].ok === '' , '… and the Store does nothing');
  await s.page.evaluate(() => Store.live.signOut()); await s.page.waitForTimeout(200);
  let o = await office();
  check(o.made === 0 && !o.calls.length, '… not even at sign-out: the office’s app is never made');
  await finish(s);

  // Registering, with the prayer circle off; the switch as it is in the app
  s = await session(LINDA, seedDocs()); await s.page.setViewportSize({ width: 390, height: 844 });
  await s.go('support');
  check(await s.page.evaluate(() => OfficeReport.LIVE === true && Coffee.CIRCLE_LIVE === false) && /Register your church/.test(await s.page.textContent('.sp-regcard')) && (await office()).calls.length === 0, 'on: Subscription offers Register your church, and asks the office nothing');
  await s.page.click('.sp-regcard a'); await s.page.waitForSelector('[data-act="support:regin"]');
  let t = await box();
  check(/Registering sends exactly this:/.test(t) && /Church: Christ Church Howick/.test(t) && /Country: South Africa/.test(t) && /The Google address you sign in with/.test(t) && /A contact address/.test(t) && /What is sent once a day/.test(t), 'it shows exactly what is sent before anything is');
  check(!(await s.page.$('#sp-members')) && (await office()).calls.length === 0, '… and nothing has gone to the office');
  await nextUser(OFFICE); await s.page.click('[data-act="support:regin"]'); await s.page.waitForSelector('#sp-members');
  check((await box()).includes(OFFICE) && await s.page.locator('.sp-regform .btn.soft').count() === 1 && await s.page.locator('.field.req #sp-members').count() === 1, 'signed in: the Google address is shown, the number is a box that must be filled in, one main button');
  const reg = () => s.page.click('#sp-register [data-act="support:register"]');
  await reg(); await s.settle();
  check(!(await office()).docs['churches/' + PID] && /Type the number of official members first/.test(await s.page.textContent('body')), 'without the number nothing is sent, and it says so');
  await s.page.fill('#sp-members', '1 084'); await s.page.fill('#sp-regcontact', 'not an address');
  check(await s.page.textContent('#sp-regto') === 'not an address' && await s.page.locator('.sp-regform[data-keep]').count() === 1, 'the list follows the contact address as it is typed, and typing is not wiped by another device’s change');
  await reg(); await s.settle();
  check(!(await office()).docs['churches/' + PID] && await s.page.inputValue('#sp-members') === '1 084' && await s.page.inputValue('#sp-regcontact') === 'not an address', 'a contact address that is not one: refused here, and what was typed stays');
  await s.page.fill('#sp-regcontact', 'hello@example.com');
  for (const lang of ['af', 'zu', 'xh', 'st', 'en']) {
    await s.page.evaluate(l => { I18n.set(l); Hub.render(); }, lang); await s.settle();
    await s.page.evaluate(() => { document.querySelector('.sp-regform').style.letterSpacing = '0.04em'; document.querySelectorAll('.sp-regform details').forEach(d => { d.open = true; }); });
    const wide = await s.page.evaluate(() => [...document.querySelectorAll('#sp-register *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > 390.5 || r.left < 0); }).map(e => e.tagName + ' ' + e.textContent.slice(0, 40)));
    check(!wide.length && await s.page.evaluate(() => document.documentElement.scrollWidth <= 390), 'it fits a phone at 390px, with wider letters (' + lang + ')' + (wide.length ? ': ' + wide.join(' | ') : ''));
  }
  check(await s.page.inputValue('#sp-members') === '1 084', 'what was typed is still there after the page was drawn again');
  await reg(); await s.page.waitForSelector('#sp-register .note.info'); await s.settle();
  o = await office(); let e = o.docs['churches/' + PID], docs = await s.docsNow();
  check(Object.keys(e).sort().join() === 'contactEmail,country,createdAt,name,ownerEmail,reg' && e.name === 'Christ Church Howick' && e.country === 'South Africa' && e.contactEmail === 'hello@example.com', 'the church is registered with its name, country and the two addresses, and nothing else');
  check(e.ownerEmail === OFFICE, 'the Google address goes exactly as Google gives it, capitals and all');
  const kept = docs['settings/church'].officeReg;
  check(kept.members === 1084 && Object.keys(kept).sort().join() === 'at,by,members' && !JSON.stringify(docs).includes(OFFICE), 'the number is kept in the church’s settings; the Google address is nowhere in the church’s records');
  t = await box();
  check(t.includes('Registered by ' + OFFICE) && /Waiting for Church & Trellis to confirm your church/.test(t) && !(await s.page.$('.sp-regform[data-keep]')), 'the page says it is registered, by which address, and that it waits to be confirmed');
  check((await call('officeReport')).ok === 'waiting' && !(await office()).docs['reports/' + PID], 'not confirmed yet: no counts are sent');
  check((await call('officeReport')).ok === 'skipped', '… and the office is not asked again that day');
  // Changing the number
  await s.page.fill('#sp-members', '0'); await s.page.click('[data-act="support:regsave"]'); await s.settle();
  check((await s.docsNow())['settings/church'].officeReg.members === 1084, 'nought is not a number of members');
  await s.page.fill('#sp-members', '1100'); await s.page.click('[data-act="support:regsave"]'); await s.settle();
  docs = await s.docsNow();
  check(docs['settings/church'].officeReg.members === 1100 && docs['settings/church'].officeReg.at === kept.at, 'the number can be changed later');
  await s.go('support'); check(/Your church is registered/.test(await s.page.textContent('.sp-regcard')), 'Subscription says that the church is registered');
  await finish(s);

  // The counts, once a day, with the church confirmed
  s = await session(LINDA, withReg()); await on(); await put(entry(OFFICE, { verified: true }));
  check((await call('officeReport')).ok === 'sign-in' && (await office()).calls.length === 0, 'nobody signed in to the office on this device: nothing is asked or sent');
  await finish(s);
  const start = async (email, x, docs) => { s = await session(LINDA, docs || withReg()); await on(); await put(entry(OFFICE, x)); await signIn(email); await s.page.evaluate(() => { window.__fake.office.calls.length = 0; }); };
  await start(OFFICE, { verified: true });
  const before = JSON.stringify(await s.docsNow());
  check((await call('officeReport')).ok === 'sent', 'the account that registered the church sends its counts');
  o = await office(); const r = o.docs['reports/' + PID];
  check(JSON.stringify(o.calls) === JSON.stringify(['get churches/' + PID, 'set reports/' + PID]), '… with one read and one write in the office');
  check(r.members_total === 84 && !!r.sentAt && /^\d+\.\d+\.\d+$/.test(r.version) && r.modules_enabled.includes('people') && !/@|Howick|Linda/.test(JSON.stringify(r)), '… the number the Administrator entered, and nothing about a person');
  check(JSON.stringify(await s.docsNow()) === before, '… and nothing is written in the church’s own database');
  check((await call('officeReport')).ok === 'skipped' && (await office()).calls.length === 2, 'once a day only');
  await s.page.reload(); await s.page.waitForSelector('.app'); await on();
  check((await call('officeReport')).ok === 'skipped', '… also after the page is loaded again');
  await finish(s);

  await start('someone.else@example.com', { verified: true });
  check((await call('officeReport')).ok === 'other-account' && !(await office()).docs['reports/' + PID], 'another Google account sends nothing');
  await page(); t = await box();
  check(/signed in with another Google account/.test(t) && /Registered on .* by Linda/.test(t) && !t.includes(OFFICE), '… and the page says who registered the church');
  await finish(s);

  await start(OFFICE, { verified: 'true' });
  check((await call('officeReport')).ok === 'waiting', 'only the owner’s tick itself counts as confirmed');
  await finish(s);

  await start(OFFICE, { verified: true }); await s.page.evaluate(() => { window.__fake.office.failSet = /^reports/; });
  check((await call('officeReport')).ok === 'unreachable' && (await call('officeReport')).ok === 'skipped' && !(await s.page.evaluate(() => Store.pref('officeSent'))), 'a send that fails is quiet, and is tried again the next time the app opens');
  await finish(s);

  // The person changes, or View as starts, between the question and the send
  await start(OFFICE, { verified: true });
  await s.page.evaluate(() => { const f = OfficeLink.entry; OfficeLink.entry = id => f(id).then(e => { OfficeReport.LIVE = false; return e; }); });
  check((await call('officeReport')).ok === 'skipped' && !(await office()).docs['reports/' + PID], 'switched off while the office was answering: nothing is sent');
  await finish(s);
  await start(OFFICE, { verified: true }); await forgetDay();
  await s.page.evaluate(() => { Store.preview('pastor'); }); await s.settle();
  await on(); await s.page.evaluate(() => { window.__fake.office.calls.length = 0; });
  const views = [await call('officeReport'), await call('officeStatus'), await call('officeRegister', { members: 5 }), await call('officeMembers', 5), await call('officeSignIn')];
  check(views[0].ok === 'skipped' && views[1].ok.state === 'off' && views[2].code === 'office/not-allowed' && views[3].code === 'office/not-allowed' && views[4].code === 'office/off' && !(await office()).calls.length, 'nothing is sent, asked or changed in View as');
  await finish(s);

  // A Pastor who may change the settings does not register the church
  const pastor = withReg({ pastorCan: ['settings'], seniorCan: ['settings'] }); pastor['roles/' + THANDI].can = ['settings'];
  s = await session(THANDI, pastor); await on(); await s.go('support');
  check(!(await s.page.$('.sp-regcard')) && (await call('officeRegister', { members: 5 })).code === 'office/not-allowed' && (await call('officeReport')).ok === 'skipped' && (await office()).made === 0, 'a Pastor with the settings tick neither registers the church nor sends its counts');
  await finish(s);

  // Refusals, and a registration made before (by a prayer card)
  s = await session(LINDA, seedDocs()); await on(); await put({ 'owners/owner@example.org': { since: 'x' } }); await signIn('owner@example.org'); await page();
  await s.page.fill('#sp-members', '84'); await reg(); await s.settle();
  check(/own Google account, so it can’t register a church/.test(await s.page.textContent('body')) && !(await office()).docs['churches/' + PID] && !(await s.docsNow())['settings/church'].officeReg, 'Church & Trellis’s own account is told kindly that it can’t register a church');
  await put(entry(OFFICE)); check((await call('officeRegister', { members: 84 })).code === 'office/taken', '… nor does it pass for a church somebody else registered');
  await finish(s);
  s = await session(LINDA, seedDocs()); await on(); await put(entry('someone.else@example.com')); await signIn(OFFICE); await page();
  check(/by another Google account\. Write to Church & Trellis/.test(await box()) && !(await s.page.$('#sp-members')), 'registered by another account: it says so');
  await finish(s);
  s = await session(LINDA, seedDocs()); await on(); await put(entry(OFFICE)); await signIn(OFFICE); await page();
  check(/Your church is registered/.test(await box()), 'already registered by this account, with no number yet: the page asks for it');
  await s.page.fill('#sp-members', '84'); await reg(); await s.page.waitForSelector('[data-act="support:regsave"]');
  o = await office();
  check((await s.docsNow())['settings/church'].officeReg.members === 84 && !o.calls.includes('set churches/' + PID), '… and keeps it, without registering twice');
  // Signing out of the church signs the device out of the office, with only this switch on
  await s.page.evaluate(() => Store.live.signOut());
  check(await s.page.waitForFunction(() => !window.__fake.office.user, null, { timeout: 4000 }).then(() => true, () => false), 'signing out of the church signs the device out of the office too, with the prayer circle off');
  await finish(s);
  s = await session(LINDA, seedDocs()); await on(); await signIn(OFFICE); await s.page.evaluate(() => Store.setSharedComputer(true));
  check(await s.page.waitForFunction(() => !window.__fake.office.user, null, { timeout: 4000 }).then(() => true, () => false), '… and so does ticking “shared or public computer”');
  await s.page.evaluate(() => Store.setSharedComputer(false)); await finish(s);
  }

  /* ---------- Our past prayer cards (the screen; the history itself is checked further down) ---------- */
  console.log('Our past prayer cards:');
  {
  const ago = n => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const old = (points, x) => Object.assign({ place: 'Howick', points, discreet: false, needsHelp: false, hadPhoto: false, by: '' }, x);
  const inUse = { place: 'Howick', points: ['The card in use now'], discreet: false, needsHelp: false, photo: '', photoOk: false, updated: ago(2) };
  const withPast = (cards, now) => { const d = seedDocs(); if (now) d['settings/church'].prayerCard = now; if (cards) d['settings/prayerCards'] = { cards, updatedAt: 'x' }; return d; };
  const lindaId = seedDocs()['roles/linda.pillay@example.com'].personId;
  const cards = { [ago(2)]: old(['The card in use now']), [ago(40)]: old(['A hidden point'], { discreet: true, place: 'Secretville' }), [ago(70)]: old(['A point with a photo'], { hadPhoto: true, by: lindaId }), [ago(800)]: old(['A point by somebody gone'], { by: 'nobody-here' }) };
  for (let i = 0; i < 12; i++) cards[ago(100 + i * 30)] = old(['Earlier point number ' + i]);
  const watch = () => s.page.evaluate(() => { window.__asked = 0; const f = Store.cardHistory; Store.cardHistory = () => { window.__asked++; return f(); }; });
  const open = async () => { await s.page.click('#sp-past > summary'); await s.settle(); };
  let s = await session('linda.pillay@example.com', withPast(cards, inUse));
  await s.page.setViewportSize({ width: 390, height: 844 });
  await watch(); await s.go('support/card'); await s.settle();
  check(await s.page.isVisible('#sp-past > summary') && !(await s.page.$('.sp-old')) && await s.page.evaluate(() => window.__asked === 0), 'Our past prayer cards is folded, and the list isn’t asked for until it is opened');
  await s.page.fill('#sp-pt0', 'Typed but not saved'); await open();
  check(await s.page.inputValue('#sp-pt0') === 'Typed but not saved', 'opening it keeps what was typed in the form');
  let rows = await s.page.$$eval('.sp-old', l => l.map(e => e.innerText.replace(/\s+/g, ' ')));
  check(rows.length === 12 && /A hidden point/.test(rows[0]) && /A point with a photo/.test(rows[1]) && /Earlier point number 0/.test(rows[2]) && !rows.some(r => /card in use now/.test(r)), 'newest first, without the card in use, twelve at first');
  check(/This card was hidden/.test(rows[0]) && !/Secretville/.test(rows[0]), 'a hidden card says so');
  check(/It had a photo\. Old photos are not kept\./.test(rows[1]) && /Saved by \S+/.test(rows[1]) && !/Saved by/.test(rows[2]), 'a card with a photo says so, and who saved it is named when known');
  await s.page.click('[data-act="support:pastall"]');
  rows = await s.page.$$eval('.sp-old', l => l.map(e => e.innerText.replace(/\s+/g, ' ')));
  const years = await s.page.$$eval('.sp-year', l => l.map(e => e.textContent));
  check(rows.length === 15 && /somebody gone/.test(rows[14]) && !/Saved by/.test(rows[14]) && years.length > 1 && years.join() === [...years].sort().reverse().join(), 'a button shows the rest, grouped by year; a person not found isn’t named');
  check(!(await s.page.$('#sp-past input, #sp-past textarea, #sp-past a, #sp-past button')), 'it is read only');
  check(await s.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth && [...document.querySelectorAll('.sp-old')].every(e => e.getBoundingClientRect().right <= window.innerWidth)), 'it fits a phone at 390px');
  await s.page.click('#sp-past > summary'); await open();
  check(await s.page.evaluate(() => window.__asked === 1), 'folding and opening again doesn’t ask a second time');
  await s.page.fill('#sp-pt0', 'A brand new point'); await s.page.click('[data-act="support:savecard"]'); await s.settle(); await s.page.waitForSelector('.sp-old');
  check(/The card in use now/.test(await s.page.textContent('.sp-old >> nth=0')) && !/A brand new point/.test(await s.page.textContent('#sp-past')), 'after a save, the card just replaced is in the list');
  await finish(s);
  s = await session('linda.pillay@example.com', withPast(null, inUse));
  await s.go('support/card'); await s.settle(); await open();
  check(/Each time you change your prayer card, the old one is kept here\./.test(await s.page.textContent('#sp-past')) && !(await s.page.$('.sp-old')), 'nothing to show yet: one friendly line');
  await finish(s);
  s = await session('grace.ndlovu@example.com', withPast(cards, inUse));
  await watch(); await s.go('support/card'); await s.settle();
  check(!(await s.page.$('#sp-past')) && await s.page.evaluate(() => window.__asked === 0), 'a member can’t reach it');
  await finish(s);
  }

  /* ---------- The page, the Home card and the past cards (step prayer-cards-review-screens), on 3 June 2027 ---------- */
  console.log('Answers to prayer, the page:');
  {
  const June = { date: '2027-06-03T09:00:00' };
  const entry = (points, by) => ({ place: 'Howick', points, discreet: false, needsHelp: false, hadPhoto: false, by });
  const lindaId = seedDocs()['roles/linda.pillay@example.com'].personId;
  const church = () => {
    const d = seedDocs();
    d['settings/church'] = Object.assign({}, d['settings/church'], { prayerCard: { points: ['Rain for the farmers', 'A new hall', ], place: 'Howick', discreet: false, photo: '', photoOk: false, needsHelp: false, updated: '2027-03-05' }, pastorCan: ['settings'], seniorCan: ['settings'] });
    d['roles/thandi.mokoena@example.com'].can = ['settings'];
    d['settings/prayerCards'] = { cards: { '2027-03-05': entry(['Rain for the farmers', 'A new hall'], lindaId), '2027-01-10': entry(['The youth camp', 'A new hall'], lindaId) }, updatedAt: 'x' };
    return d;
  };
  const look = async () => { await s.page.waitForTimeout(5200); await s.settle(); };
  const home = async () => { await s.go('home'); return s.page.textContent('main'); };
  const notes = () => s.page.evaluate(() => Store.list('messages').filter(m => m.about === 'cardReview').length);

  let s = await session('thandi.mokoena@example.com', church(), June); await look();
  check(!/Answers to prayer/.test(await home()) && !(await notes()), 'someone else who may change the card sees no Home card and no note');
  await finish(s);

  s = await session('linda.pillay@example.com', church(), June); await look();
  await s.page.setViewportSize({ width: 390, height: 844 });
  await home(); await s.page.waitForSelector('.sp-review');
  check(await s.page.locator('.sp-review').count() === 1 && await s.page.locator('.sp-nudge').count() === 1 && /Answers to prayer[\s\S]*Time to look at your prayer card/.test(await s.page.textContent('.sp-review')) && await s.page.locator('.sp-review .btn.soft').count() === 1 && await notes() === 1,
    'the writer sees one Home card, with the monthly look at the card in it and one main button, and the note');
  await s.page.click('.sp-review a[href="#/support/answers"]'); await s.page.waitForSelector('.sp-q');
  check(await s.page.locator('.sp-q').count() === 3 && /5 Mar[\s\S]*Rain for the farmers/.test(await s.page.textContent('.sp-q >> nth=0')) && !(await s.page.locator('.sp-thank:visible').count()) && !(await s.page.$('.sp-ans input[type="checkbox"]')),
    'each prayer point with the date of its card, no thank-you box yet and no tick to share');
  const q = n => s.page.locator('.sp-q').nth(n), pick = (n, v) => q(n).locator('[data-v="' + v + '"]').click();
  await pick(0, 'yes');
  check(await q(0).locator('[data-v="yes"]').getAttribute('aria-pressed') === 'true' && await q(0).locator('textarea').isVisible(), 'Answered opens the thank-you box');
  await q(0).locator('textarea').fill('It rained! Call 082 123 4567');
  check(/phone number/.test(await q(0).locator('.sp-warn').textContent()) && /28 \/ 160/.test(await q(0).locator('.sp-len').textContent()) && await q(0).locator('textarea').getAttribute('maxlength') === '160', 'a phone number is flagged and the letters are counted');
  await q(0).locator('textarea').fill('It rained all week');
  await pick(1, 'still');
  check(!(await q(1).locator('textarea').isVisible()), 'Still praying has no box');
  await pick(2, 'part'); await pick(2, 'part');
  check(await q(2).locator('[aria-pressed="true"]').count() === 0 && !(await q(2).locator('textarea').isVisible()), 'tapping it again leaves the point blank');
  await q(1).locator('[data-v="part"]').focus(); await s.page.keyboard.press('Space');
  check(await q(1).locator('[data-v="part"]').getAttribute('aria-pressed') === 'true', 'the choices work from the keyboard');
  await pick(1, 'still');
  check(await s.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth && [...document.querySelectorAll('.sp-choice')].every(e => e.getBoundingClientRect().right <= window.innerWidth && e.scrollWidth <= e.clientWidth + 1)), 'it fits a phone at 390px');
  await s.page.click('[data-act="support:ansdone"]'); await s.page.waitForSelector('.sp-amen-panel'); await s.settle();
  const hist = (await s.docsNow())['settings/prayerCards'].cards;
  check(JSON.stringify(hist['2027-03-05'].review.points.map(p => [p.state, p.thanks])) === '[["yes","It rained all week"],["still",""]]' && hist['2027-01-10'].review.points[0].state === '', 'Done saves what was chosen, and the blank one as blank');
  check(/Thanks be to God/.test(await s.page.textContent('.sp-amen-panel')), 'something answered: the thank-you gives thanks');
  check(await s.page.evaluate(() => window.innerWidth === 390 && document.documentElement.scrollWidth <= 390 && [...document.querySelectorAll('.sp-amen-panel, .sp-amen-panel *')].every(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= 390; })), '… the thank-you fits a phone, with nothing to scroll sideways');
  check(!(await s.page.locator('.sp-review').count()) && !/Answers to prayer/.test(await home()) && !(await notes()), 'the Home card and the note are gone');
  await s.go('support/card'); await s.settle(); await s.page.click('#sp-past > summary'); await s.settle(); await s.page.waitForSelector('.sp-old');
  const first = await s.page.textContent('.sp-old >> nth=0');
  check(/The card you use now/.test(first) && /Rain for the farmers\s*Answered/.test(first) && /It rained all week/.test(first) && /Still praying/.test(first) && !/Answered|Still praying/.test(await s.page.textContent('.sp-old >> nth=1')), 'Our past prayer cards shows the answer and the thank-you beside each point that has one');
  // Back again in the same round: the answers are there to change; with nothing answered the thank-you is just as kind
  await s.go('support/answers'); await s.page.waitForSelector('.sp-q');
  check(await q(0).locator('textarea').inputValue() === 'It rained all week', 'opened again, the answers are there');
  await pick(0, 'still'); await s.page.click('[data-act="support:ansdone"]'); await s.page.waitForSelector('.sp-amen-panel'); await s.settle();
  check(/Thank you for praying/.test(await s.page.textContent('.sp-amen-panel')) && (await s.docsNow())['settings/prayerCards'].cards['2027-03-05'].review.points[0].thanks === '', 'nothing answered: a kind thank-you, and the old thank-you line goes');
  await s.page.click('[data-act="support:ansagain"]');
  check(await q(0).locator('[data-v="still"]').getAttribute('aria-pressed') === 'true', 'Change an answer goes back to them');
  await finish(s);

  // Nothing to ask: no card, no history
  s = await session('linda.pillay@example.com', seedDocs(), June); await look();
  check(!/Answers to prayer/.test(await home()) && !(await notes()), 'nothing to ask: nothing shows');
  await s.go('support/answers'); await s.page.waitForSelector('.sp-ans .empty');
  check(/nothing to look back on/.test(await s.text()), '… and the page says so');
  await finish(s);
  }

  /* ---------- The prayer circle through Church & Trellis's office (js/office.js, Store.card…/circle…; the stand-in office counts every call) ---------- */
  console.log('The prayer circle through the office:');
  const LINDA = 'linda.pillay@example.com', THANDI = 'thandi.mokoena@example.com', PID = 'demo-church-hub';
  const officeDocs = () => s.page.evaluate(() => window.__fake.office.docs);
  const officeCalls = () => s.page.evaluate(() => window.__fake.office.calls.slice());
  const live = () => s.page.evaluate(() => { Coffee.CIRCLE_LIVE = true; });
  const call = (fn, arg) => s.page.evaluate(([fn, arg]) => Store[fn](arg).then(r => ({ ok: r }), e => ({ code: e && e.code })), [fn, arg]);
  const weekCards = () => s.page.evaluate(() => {
    const d = new Date(), day = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const mon = Coffee.weekKey(day), next = Coffee.weekKey(new Date(Date.parse(mon + 'T12:00:00Z') + 7 * 864e5).toISOString().slice(0, 10));
    const c = (id, t, help) => ({ id, discreet: false, title: t, place: 'Nairobi, Kenya', region: 'East Africa', where: null, photo: '', points: ['Pray for ' + t], needsHelp: !!help });
    return { day, mon, next, turn: { weeks: { [mon]: c('circleAAAAAAAAAA', 'Hope Church'), [next]: c('circleBBBBBBBBBB', 'Grace Chapel') }, need: [c('circleCCCCCCCCCC', 'Small Church', true)], count: 4, madeAt: day, sig: '0a1b2c3d4e5f' } };
  });
  // CIRCLE_LIVE off (as merged): exactly as before – the office is never touched, nothing new is written
  s = await session(LINDA, seedDocs());
  await s.page.waitForTimeout(4500);   // past the moment Store would ask the office after loading
  check((await officeCalls()).length === 0 && await s.page.evaluate(() => window.__fake.office.made === 0 && Store.circleNow() === null), 'CIRCLE_LIVE off: the office is never even opened, and there is no circle copy');
  check((await call('cardSend')).code === 'office/off', '… sending does nothing');
  docs = await s.docsNow();
  check(!docs['settings/prayerCards'] && !docs['settings/circle'], '… and with no card yet, no new records appear in the church’s database');
  // The history of the church's own cards does not wait for the switch (step prayer-cards-history-data)
  const back = n => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const cardOf = (points, updated, x) => Object.assign({ points, place: 'Howick', discreet: false, photo: '', photoOk: false, needsHelp: false, updated }, x);
  const pic = 'data:image/png;base64,' + ctx.PNG.buffer.toString('base64');
  {
  const kept = async () => (((await s.docsNow())['settings/prayerCards'] || {}).cards) || {};
  const saveIt = c => s.page.evaluate(c => Store.cardSave(c, 'test'), c);
  const lindaId = docs['roles/' + LINDA].personId;
  // the card a church has today was never recorded: it is kept when it is replaced
  await s.page.evaluate(c => Store.setSettings({ prayerCard: c }), cardOf(['Rain for our farmers', 'Our youth camp'], back(40), { photo: pic, photoOk: true })); await s.settle();
  check(await saveIt(cardOf(['Rain for our farmers', 'A new hall'], back(0))) === back(0), 'switch off: saving a card adds a dated entry to the church’s own history');
  await s.settle(); docs = await s.docsNow(); let hist = await kept();
  check(Object.keys(hist).sort().join() === [back(40), back(0)].join() && hist[back(40)].points[1] === 'Our youth camp' && hist[back(40)].hadPhoto === true && !('photo' in hist[back(40)]), 'the first card ever is kept when it is replaced, under its own date (old photos are not kept – only that there was one)');
  check(hist[back(40)].by === '' && hist[back(0)].by === lindaId && docs['settings/church'].prayerCard.points[1] === 'A new hall', '… by nobody known; the new card is by who saved it, and is the card in use');
  const first = JSON.stringify(hist[back(40)]);
  // an entry's review (a later step) stays when its day is saved again, in the database and in the copy in memory
  await s.page.evaluate(d => { window.__fake.docs['settings/prayerCards'].cards[d].review = { at: d, by: 'p01', points: [] }; }, back(0));
  await saveIt(cardOf(['Rain for our farmers', 'A bigger hall'], back(0))); await s.settle(); hist = await kept();
  await s.page.evaluate(() => { window.__fake.failGet = /settings\/prayerCards/; });
  let own = await s.page.evaluate(() => Store.cardHistory());
  await s.page.evaluate(() => { window.__fake.failGet = null; });
  check(Object.keys(hist).length === 2 && hist[back(0)].points[1] === 'A bigger hall' && !!hist[back(0)].review && !!own[0].review && own[0].points[1] === 'A bigger hall', 'two saves on one day: the later one is that day’s entry, and its review stays – in the database and in the copy in memory');
  await saveIt(cardOf(['Our winter soup kitchen'], back(0), { discreet: true })); await saveIt(cardOf(['Our Christmas services'], back(0))); await s.settle(); hist = await kept();
  check(JSON.stringify(hist[back(40)]) === first && Object.keys(hist).length === 2, 'an earlier entry is unchanged after three more saves');
  const before = JSON.stringify(await kept());
  await s.go('home'); await s.page.evaluate(d => { const st = Store.settings(); Store.setSettings({ prayerCard: Object.assign({}, st.prayerCard, { updated: d }) }); }, '2020-01-01');
  await s.go('support'); await s.go('home'); await s.page.click('main [data-act="support:keepcard"]'); await s.settle();
  await s.go('support/card'); await s.settle();
  check(JSON.stringify(await kept()) === before, '“Keep it as it is” adds nothing');
  // what a later screen reads
  await s.page.evaluate(() => { window.__fake.docs['settings/prayerCards'].key = 'k'.repeat(32); });
  own = await s.page.evaluate(() => Store.cardHistory());
  check(own.map(c => c.day).join() === [back(0), back(40)].join() && own[1].review === null && Object.keys(own[0]).sort().join() === 'by,day,discreet,hadPhoto,needsHelp,place,points,review' && !JSON.stringify(own).includes('kkkk'), 'Store.cardHistory: newest first, and never the key');
  // a history that can't be read or written never stops the save, and is caught up by the next one
  await s.page.evaluate(() => { window.__fake.failGet = /settings\/prayerCards/; });
  let said = await saveIt(cardOf(['Saved while the history failed'], back(0))); await s.settle(); docs = await s.docsNow();
  check(said === '' && docs['settings/church'].prayerCard.points[0] === 'Saved while the history failed' && JSON.stringify(await kept()) === before, 'a history that can’t be read: the card is saved all the same');
  await s.page.evaluate(() => { const F = window.__fake; F.failGet = null; F.failWrite = /settings\/prayerCards/; });
  said = await saveIt(cardOf(['Saved while the history was refused'], back(0))); await s.settle(); docs = await s.docsNow();
  check(said === '' && docs['settings/church'].prayerCard.points[0] === 'Saved while the history was refused' && JSON.stringify(await kept()) === before, '… and one that can’t be written, too');
  await s.page.evaluate(() => { window.__fake.failWrite = null; });
  check((await officeCalls()).length === 0 && await s.page.evaluate(() => window.__fake.office.made === 0), '… and through all of it the office was never opened');
  await finish(s);

  // Catching up when the card page opens: one read at most, once a session
  const readsOf = () => s.page.evaluate(() => window.__fake.serverGets['settings/prayerCards'] || 0);
  const oldEntry = { place: 'Howick', points: ['Rain for our farmers'], discreet: false, needsHelp: false, hadPhoto: true, by: lindaId };
  const withCards = (now, cards) => { const d = seedDocs(); d['settings/church'].prayerCard = now; if (cards) d['settings/prayerCards'] = { cards, updatedAt: 'x' }; return d; };
  s = await session(LINDA, withCards(cardOf(['Changed on an older copy'], back(10)), { [back(30)]: oldEntry }));
  await s.go('home'); check(await readsOf() === 0, 'the history isn’t read until the card page is opened');
  await s.go('support/card'); await s.settle(); hist = await kept();
  check((hist[back(10)] || {}).points[0] === 'Changed on an older copy' && hist[back(10)].by === '' && JSON.stringify(hist[back(30)]) === JSON.stringify(oldEntry), 'a card changed by an older copy is caught up when the card page opens, by nobody known');
  await s.go('home'); await s.go('support/card'); await s.settle();
  check(await readsOf() === 1, '… with one read, once a session');
  await s.page.fill('#sp-pt0', 'Saved with the button'); await s.page.click('[data-act="support:savecard"]'); await s.settle(); hist = await kept();
  check(Object.keys(hist).length === 3 && hist[back(0)].points[0] === 'Saved with the button' && hist[back(0)].by === lindaId, 'the Save button keeps the new card');
  await s.page.check('#sp-discreet'); await s.settle();
  check((await kept())[back(0)].discreet === true, '… and so does Keep us hidden');
  await finish(s);
  // A photo removed on an older copy leaves the card's date as it was: that day's entry is not written over
  s = await session(LINDA, withCards(cardOf(['Rain for our farmers'], back(30)), { [back(30)]: oldEntry }));
  await s.go('support/card'); await s.settle(); hist = await kept();
  check(JSON.stringify(hist[back(30)]) === JSON.stringify(oldEntry) && (hist[back(29)] || {}).hadPhoto === false && Object.keys(hist).length === 2, 'a caught-up card whose date is taken goes on the next day; the earlier entry is unchanged');
  await finish(s);
  // A photo removed here
  s = await session(LINDA, withCards(cardOf(['Rain for our farmers'], back(30), { photo: pic, photoOk: true }), { [back(30)]: oldEntry }));
  await s.go('support/card'); await s.page.click('[data-act="support:nophoto"]'); await s.settle(); hist = await kept(); docs = await s.docsNow();
  check(JSON.stringify(hist[back(30)]) === JSON.stringify(oldEntry) && (hist[back(0)] || {}).hadPhoto === false && docs['settings/church'].prayerCard.updated === back(30), 'removing the photo is a new entry of today; the card’s own date stays, as before');
  await finish(s);
  // A phone that still shows an older card doesn't add it again
  s = await session(LINDA, withCards(cardOf(['Rain for our farmers'], back(30), { photo: pic }), { [back(30)]: oldEntry, [back(5)]: Object.assign({}, oldEntry, { points: ['Newer'] }) }));
  await s.go('support/card'); await s.settle();
  check(Object.keys(await kept()).length === 2, 'a card that is already there under its own date isn’t added again');
  await finish(s);

  // Who can: a Pastor with the "settings" tick; not one without it, not a member – and their phones read nothing
  const withTicks = can => { const d = withCards(cardOf(['Rain for our farmers'], back(10))); d['settings/church'].pastorCan = can; d['roles/' + THANDI].can = can; return d; };
  s = await session(THANDI, withTicks(['settings'])); await s.go('support/card'); await s.settle();
  check((await kept())[back(10)].by === '' && await saveIt(cardOf(['A Pastor’s point'], back(0))) === back(0) && (await call('cardHistory')).ok.length === 2, 'a Pastor with the “settings” tick can keep cards, also the church’s first, and read them');
  await finish(s);
  for (const [who, name] of [[THANDI, 'a Pastor without the tick'], ['grace.ndlovu@example.com', 'a member']]) {
    const d = withTicks(['rosters']); d['settings/prayerCards'] = { key: 'k'.repeat(32), cards: { [back(30)]: oldEntry } };
    s = await session(who, d); await s.go('home'); await s.go('support/card'); await s.settle();
    const got = [await call('cardHistory'), await call('cardCatchUp')];
    check(JSON.stringify(got) === '[{"ok":[]},{"ok":""}]' && await readsOf() === 0 && Object.keys(await kept()).length === 1, name + ' gets an empty list and adds nothing, and nothing is read');
    await finish(s);
  }

  }

  /* ---------- Answers to prayer, in June and December (step prayer-cards-review-data): who is reminded, the reads, the answers ---------- */
  console.log('Answers to prayer:');
  {
  const C = require('../../js/coffee.js'), round = C.reviewRound(back(0)), plus = (day, n) => new Date(Date.parse(day + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const roles0 = seedDocs(), lindaId = roles0['roles/' + LINDA].personId, thandiId = roles0['roles/' + THANDI].personId;
  const inRound = plus(round.from, 20), older = plus(round.from, 5);   // two cards of the round's six months
  const entry = (points, by) => ({ place: 'Howick', points, discreet: false, needsHelp: false, hadPhoto: false, by });
  // o: { by: the newest card's writer, senior, can: the Pastors' ticks, change: fn(docs) }
  const church = o => {
    const d = seedDocs(), can = o.can || [];
    d['settings/church'] = Object.assign({}, d['settings/church'], { prayerCard: cardOf(['Rain', 'A new hall'], inRound), pastorCan: can, seniorCan: can, seniorPastorId: o.senior || '' });
    d['roles/' + THANDI].can = can;
    d['settings/prayerCards'] = { cards: { [inRound]: entry(['Rain', 'A new hall'], o.by), [older]: entry(['rain ', 'The camp'], '') }, updatedAt: 'x' };
    if (o.change) o.change(d); return d;
  };
  const reads = () => s.page.evaluate(() => window.__fake.serverGets['settings/prayerCards'] || 0);
  const look = async () => { await s.page.evaluate(() => { Coffee.REVIEW_LIVE = true; }); await s.page.waitForTimeout(5200); await s.settle(); };   // past the moment Store looks, after loading
  const notes = () => s.page.evaluate(() => Store.list('messages').filter(m => m.about === 'cardReview').map(m => m.id));
  const noteId = id => 'pc_review_' + round.round.replace('-', '') + '_' + id;
  const kept = () => s.page.evaluate(() => Object.keys(localStorage).filter(k => /cardreview/.test(k)).map(k => localStorage.getItem(k)).join());

  // The writer is asked
  s = await session(LINDA, church({ by: lindaId, senior: thandiId, can: ['settings'] })); await look();
  check((await notes()).join() === noteId(lindaId) && await reads() === 1, 'the one who wrote the card is asked, with one read');
  check(!/Rain|hall|camp/i.test(await kept()) && /"state":"open"/.test(await kept()), 'the device keeps that it looked – never a prayer point');
  await s.go('messages');
  check(/Look back at your church’s prayer points from the last six months/.test(await s.text()) && await s.page.getAttribute('.msg a.btn[href="#/support/answers"]', 'href') === '#/support/answers' && !/A new hall|The camp/.test(await s.text()), 'Messages shows it, with the way to the page and no prayer point');
  await s.page.reload(); await s.page.waitForSelector('.app'); await look();
  check((await notes()).join() === noteId(lindaId) && await reads() === 0, 'opened again the same day: still asked, and nothing is read');
  // The answers
  let got = (await call('cardReview')).ok;
  check(got.round === round.round && got.done === false && JSON.stringify(got.items) === JSON.stringify([{ day: inRound, i: 0, point: 'Rain', answer: null }, { day: inRound, i: 1, point: 'A new hall', answer: null }, { day: older, i: 1, point: 'The camp', answer: null }]), 'Store.cardReview: each point once, on the newest card that has it');
  check((await call('cardReviewSave', [{ day: older, i: 0, state: 'yes' }])).code === 'review/changed', 'an answer to a point that isn’t asked is refused, and nothing is written');
  await s.page.evaluate(() => { window.__fake.failWrite = /settings\/prayerCards/; });
  check((await call('cardReviewSave', [])).code === 'review/unreachable' && (await notes()).length === 1, 'a save that doesn’t go through says so, and the reminder stays');
  await s.page.evaluate(() => { window.__fake.failWrite = null; });
  const writes0 = await s.page.evaluate(() => window.__fake.writes.length);
  got = (await call('cardReviewSave', [{ day: inRound, i: 1, state: 'yes', thanks: ' The roof is on! ', share: true }])).ok; await s.settle();
  let hist = (await s.docsNow())['settings/prayerCards'].cards;
  check(got.done === true && got.items[1].answer.state === 'yes' && got.items[2].answer.state === '', 'saving marks the whole round as looked at; what was left blank is kept as blank');
  check(JSON.stringify(hist[inRound].review) === JSON.stringify({ at: back(0), by: lindaId, points: [{ state: '', thanks: '', share: false }, { state: 'yes', thanks: 'The roof is on!', share: false }] }) && hist[older].review.points.length === 2 && JSON.stringify([hist[inRound].points, hist[older].points]) === '[["Rain","A new hall"],["rain ","The camp"]]', 'the answers are in the entries they belong to, never shared, and the cards’ words are unchanged');
  const paths = await s.page.evaluate(n => window.__fake.writes.slice(n).map(w => typeof w === 'string' ? w : w.path || JSON.stringify(w)), writes0);
  check(paths.filter(p => /prayerCards/.test(p)).length === 1 && !JSON.stringify((await s.docsNow())['settings/church']).includes('roof is on') && !JSON.stringify(Object.entries(await s.docsNow()).filter(([k]) => k !== 'settings/prayerCards')).includes('roof is on'), '… in one write, and nowhere else (not in the log either)');
  check(!(await notes()).length && /"state":"done"/.test(await kept()), 'the reminder is gone at once');
  await finish(s);

  // Done: no phone reads any more. A card saved again on a day that was reviewed keeps its review
  const doneDocs = o => church(Object.assign({ change: d => { const c = d['settings/prayerCards'].cards, r = { at: back(0), by: lindaId, points: [{ state: 'part', thanks: '', share: false }, { state: '', thanks: '', share: false }] }; c[inRound].review = r; c[older].review = r; } }, o));
  s = await session(LINDA, doneDocs({ by: lindaId })); await look();
  check(!(await notes()).length && await reads() === 1, 'the round was done on another phone: one read finds out');
  // as if that was yesterday: the round is done, so this day's look isn't needed
  await s.page.evaluate(() => { const k = Object.keys(localStorage).filter(k => /cardreview/.test(k))[0], x = JSON.parse(localStorage.getItem(k)); x.day = '2020-01-01'; localStorage.setItem(k, JSON.stringify(x)); });
  await s.page.reload(); await s.page.waitForSelector('.app'); await look();
  check(await reads() === 0, '… and after that none, on later days too');
  await s.page.evaluate(d => { window.__fake.docs['settings/prayerCards'].cards[d] = { place: '', points: ['Today'], discreet: false, needsHelp: false, hadPhoto: false, by: '', review: { at: d, by: 'x', points: [{ state: 'yes', thanks: 'Thank you', share: false }] } }; }, back(0));
  await s.page.evaluate(c => Store.cardSave(c, 'test'), cardOf(['Today, in other words'], back(0))); await s.settle();
  hist = (await s.docsNow())['settings/prayerCards'].cards;
  check(hist[back(0)].points[0] === 'Today, in other words' && hist[back(0)].review.points[0].thanks === 'Thank you' && hist[inRound].review.points[0].state === 'part', 'saving the card on a day that was reviewed keeps the review');
  await finish(s);

  // The writer has left (or isn't known): the Senior Pastor; without the tick, or none chosen: the Administrators
  const left = d => { d['people/' + lindaId] = Object.assign({}, d['people/' + lindaId], { appRole: 'member' }); };   // Linda wrote it and is no longer an Administrator
  const gone = 'somebody-gone';
  for (const [name, who, o, asked] of [
    ['the writer is an Administrator: the Senior Pastor isn’t asked', THANDI, { by: lindaId, senior: thandiId, can: ['settings'] }, false],
    ['the writer has left: the Senior Pastor is asked', THANDI, { by: gone, senior: thandiId, can: ['settings'] }, true],
    ['the writer may no longer change the card: the Senior Pastor is asked', THANDI, { by: lindaId, senior: thandiId, can: ['settings'], change: left }, true],
    ['… and an Administrator isn’t', LINDA, { by: gone, senior: thandiId, can: ['settings'] }, false],
    ['the writer isn’t known, no Senior Pastor: the Administrators are asked', LINDA, { by: '', can: ['settings'] }, true],
    ['… and another Pastor with the tick isn’t', THANDI, { by: '', can: ['settings'] }, false],
    ['a Senior Pastor without the tick: the Administrators are asked', LINDA, { by: gone, senior: thandiId, can: [] }, true]
  ]) {
    s = await session(who, church(o)); await look();
    check((await notes()).length === (asked ? 1 : 0) && await reads() === 1, name); await finish(s);
  }
  // Phones that may not change the card read nothing
  for (const [who, name] of [[THANDI, 'the Senior Pastor without the tick'], ['grace.ndlovu@example.com', 'a member']]) {
    s = await session(who, church({ by: gone, senior: thandiId, can: [] })); await look();
    check(!(await notes()).length && (await call('cardReview')).ok === null && (await call('cardReviewSave', [])).code === 'review/not-allowed' && await reads() === 0 && !(await kept()), name + ': no reminder, no answers, and nothing is read'); await finish(s);
  }
  // Nothing recorded yet: the card in use joins the history first, so the church is asked about it
  s = await session(LINDA, church({ by: '', change: d => { delete d['settings/prayerCards']; } })); await look();
  check((await notes()).length === 1 && await reads() === 1 && ((await s.docsNow())['settings/prayerCards'].cards[inRound] || {}).by === '', 'a card that was never recorded is caught up in the same read, and asked about');
  await s.page.evaluate(() => Store.preview('pastor')); await s.settle();
  check(!(await notes()).length && (await call('cardReview')).ok === null && (await call('cardReviewSave', [])).code === 'review/not-allowed', 'never in View as'); await finish(s);
  }

  // Turned on: the office. The church's cards so far
  s = await session(LINDA, seedDocs()); await live();
  await s.page.evaluate(c => Store.cardSave(c), cardOf(['Rain for our farmers', 'Our youth camp'], '2026-12-20', { photo: pic, photoOk: true })); await s.settle();
  await s.page.evaluate(() => { const st = Store.settings(); return Store.cardSave(Object.assign({}, st.prayerCard, { points: ['Rain for our farmers', 'A new hall'] })); });
  await s.settle(); docs = await s.docsNow();
  check(!('cards' in docs['settings/church']) && !('key' in docs['settings/church']), 'the history is a record of its own, never mixed into the church’s settings');
  // Sending: needs the account that registered the church, signed in to the office
  let st = await call('cardStatus');
  check(st.ok.state === 'never' && st.ok.changed === true, 'never sent: the page will offer Send it to the prayer circle');
  check((await call('cardSend')).code === 'office/sign-in', 'sending without signing in to the office: asked to sign in');
  await s.page.evaluate(m => { window.__fake.office.nextUser = { email: m, provider: 'google.com' }; }, LINDA);
  check((await s.page.evaluate(() => Store.officeSignIn())) === LINDA, 'Google’s window for the office (its own sign-in, apart from the church’s)');
  await s.page.evaluate(() => { window.__fake.office.failSet = /^cards\// ; });
  check((await call('cardSend')).code === 'office/unreachable', 'the office failing half-way: it says the office couldn’t be reached');
  docs = await s.docsNow(); let od = await officeDocs();
  const key1 = (docs['settings/prayerCards'] || {}).key;
  check(/^[A-Za-z0-9_-]{32}$/.test(key1 || '') && !od['cards/' + PID] && !docs['settings/prayerCards'].sent, '… the church’s own record (with the key) was written first; nothing was marked as sent');
  await s.page.evaluate(() => { window.__fake.office.failSet = null; });
  let r = await call('cardSend');
  od = await officeDocs(); docs = await s.docsNow();
  const sentCard = od['cards/' + PID] || {};
  check(r.ok && r.ok.made === false && od['churches/' + PID] && od['churches/' + PID].ownerEmail === LINDA && /^[A-Za-z0-9_-]{20}$/.test(od['churches/' + PID].reg) && od['churches/' + PID].name === 'Christ Church Howick',
    'the first try registered the church with the office (exactly the existing rule); the second finds it registered');
  check(sentCard.key === key1 && sentCard.wait === true && sentCard.out === false && sentCard.v === back(0), '… then sends the card with the same key – one key, never two – and it waits for the owner');
  check(sentCard.card.points[1] === 'A new hall' && sentCard.card.title === 'Christ Church Howick' && /^data:image\/jpeg/.test(sentCard.photo) && sentCard.photo.length <= 60000, 'what goes: the public card, and the photo made smaller (at most 60,000 characters)');
  check(!JSON.stringify({ card: sentCard.card, photo: sentCard.photo }).includes(PID), 'the church’s project id is not on the card');
  check(docs['settings/prayerCards'].sent.v === back(0) && docs['settings/prayerCards'].sent.sig && docs['settings/prayerCards'].ownerId, 'the church records what it sent, and who first sent it');
  st = await call('cardStatus');
  check(st.ok.state === 'waiting' && st.ok.changed === false && st.ok.email === LINDA, 'then: waiting to be checked – other churches still see the last checked card');
  // Hidden: nothing that says who or where leaves the church
  await s.page.evaluate(() => { const st = Store.settings(); return Store.setSettings({ prayerCard: Object.assign({}, st.prayerCard, { discreet: true }) }); }); await s.settle();
  check((await call('cardStatus')).ok.changed === true, 'a changed card (gone hidden) is offered again');
  await call('cardSend'); od = await officeDocs();
  const hid = od['cards/' + PID];
  check(hid.card.discreet === true && hid.card.title === '' && hid.card.place === '' && !hid.card.where && hid.photo === '' && hid.key === key1, 'a hidden card goes with no name, town, map spot or photo (same key)');
  // A picture that can't be made smaller here goes as it is only when the office would show it: a JPEG, PNG or WebP (F6)
  const asIs = await s.page.evaluate(async png => {
    const draw = HTMLCanvasElement.prototype.toDataURL; HTMLCanvasElement.prototype.toDataURL = () => { throw new Error('no'); };
    const gif = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', svg = 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>');
    const out = { png: await OfficeLink.smallPhoto(png) === png, gif: await OfficeLink.smallPhoto(gif), svg: await OfficeLink.smallPhoto(svg) };
    HTMLCanvasElement.prototype.toDataURL = draw; out.drawn = /^data:image\/jpeg/.test(await OfficeLink.smallPhoto(gif)); return out;
  }, 'data:image/png;base64,' + ctx.PNG.buffer.toString('base64'));
  check(asIs.png && asIs.gif === '' && asIs.svg === '' && asIs.drawn, 'a picture that can’t be redrawn goes as it is only as a JPEG, PNG or WebP; a GIF is redrawn as a JPEG, or left out');
  // Sent back by the owner; taking the card out
  const v2 = (await s.docsNow())['settings/prayerCards'].sent.v;
  await s.page.evaluate(v => { window.__fake.office.docs['cardChecks/demo-church-hub'] = { v, state: 'back', why: 'Please leave out the phone number.', at: '2026-12-21T10:00:00Z' }; }, v2);
  r = await call('cardOut', true); od = await officeDocs(); docs = await s.docsNow();
  check(r.ok === true && od['cards/' + PID].out === true && od['cards/' + PID].wait === true && docs['settings/prayerCards'].sent.out === true, 'Take our card out of the circle: the office is told at once (it doesn’t wait for the owner)');
  st = await call('cardStatus');
  check(st.ok.state === 'back' && /phone number/.test(st.ok.why) && st.ok.out === true, 'sent back: the church reads the owner’s reason');
  // Out, then the card is changed and sent: it stays out (Architect's read F3) – only “Put our card back” puts it back
  await s.page.evaluate(() => { const st = Store.settings(); return Store.setSettings({ prayerCard: Object.assign({}, st.prayerCard, { points: ['Rain for our farmers', 'Our new hall'] }) }); }); await s.settle();
  r = await call('cardSend'); od = await officeDocs(); docs = await s.docsNow(); st = await call('cardStatus');
  check(r.ok && od['cards/' + PID].out === true && od['cards/' + PID].card.points[1] === 'Our new hall' && docs['settings/prayerCards'].sent.out === true && st.ok.out === true,
    'a card taken out, then changed and sent, stays out of the circle');
  r = await call('cardOut', false); od = await officeDocs(); docs = await s.docsNow();
  check(r.ok === true && od['cards/' + PID].out === false && docs['settings/prayerCards'].sent.out === false && (await call('cardStatus')).ok.out === false, '… only “Put our card back in the circle” puts it back');
  // … also when it was taken out on another device after this one last looked
  await s.page.evaluate(() => { const h = window.__fake.docs['settings/prayerCards']; h.sent.out = true; window.__fake.office.docs['cards/demo-church-hub'].out = true; });
  await call('cardSend'); od = await officeDocs(); docs = await s.docsNow();
  check(od['cards/' + PID].out === true && docs['settings/prayerCards'].sent.out === true, '… also when it was taken out on another device a moment ago');
  await s.page.evaluate(() => { window.__fake.office.user = { email: 'someone.else@example.com', provider: 'google.com' }; });
  await call('cardOut', false);
  check((await s.page.evaluate(() => window.__fake.office.docs['cards/demo-church-hub'].out)) === true, 'another Google account cannot change this church’s card');
  await s.page.evaluate(m => { window.__fake.office.user = { email: m, provider: 'google.com' }; }, LINDA);
  // This week's card: fetched by an Administrator's app, once a day, and copied for everyone
  const wk = await weekCards();
  await s.page.evaluate(([k, t]) => { window.__fake.office.docs['turns/' + k] = t; }, [key1, wk.turn]);
  r = await call('circleFetch');
  docs = await s.docsNow();
  check(r.ok.state === 'copied' && docs['settings/circle'].madeAt === wk.day && docs['settings/circle'].triedOn === wk.day && docs['settings/church'].circleAt === wk.day + '.0a1b2c3d4e5f', 'an Administrator’s app copies this week’s card into the church’s database, and marks when');
  await s.page.waitForFunction(() => Store.circleNow() && Store.circleNow().card);
  const now1 = await s.page.evaluate(() => Store.circleNow());
  check(now1.card.id === 'circleAAAAAAAAAA' && now1.next.id === 'circleBBBBBBBBBB' && now1.need.length === 1 && now1.count === 4, 'Store.circleNow(): this week’s card, next week’s, the churches asking for help and how many are in the circle');
  const before = (await officeCalls()).length;
  r = await call('circleFetch');
  check(r.ok.state === 'skipped' && (await officeCalls()).length === before, 'asked again the same day: the office is not asked again');
  await s.page.evaluate(() => { window.ChurchHubApp = window.ChurchHubApp || {}; });
  check(await s.page.evaluate(() => Store.officeCanSignIn()) === false, 'inside the Android app the office’s Google window can’t open: the screens say “send it from a browser”');
  const carry = await s.docsNow(), officeCarry = await officeDocs();
  await finish(s);

  // Another Administrator's app the same day: does not ask the office (settings/circle.triedOn)
  s = await session(LINDA, carry);
  await live(); await s.page.evaluate(o => { Object.assign(window.__fake.office.docs, o); }, officeCarry);
  r = await call('circleFetch');
  check(r.ok.state === 'done-today' && !(await officeCalls()).some(c => /turns\//.test(c)), 'another Administrator’s app the same day does not ask the office: one fetch a day per church');
  await finish(s);

  // The office's record changed later the same day (a church went hidden): the next day's fetch copies it, although its date is the same (F2)
  const nextDay = JSON.parse(JSON.stringify(carry)); nextDay['settings/circle'].triedOn = '2020-01-01';
  const afternoon = JSON.parse(JSON.stringify(officeCarry)), rec = afternoon['turns/' + key1];
  Object.values(rec.weeks).forEach(c => { if (c.id === 'circleAAAAAAAAAA') Object.assign(c, { discreet: true, title: '', place: '' }); }); rec.sig = 'ffffffffffff';
  s = await session(LINDA, nextDay);
  await live(); await s.page.evaluate(o => { Object.assign(window.__fake.office.docs, o); }, afternoon);
  await s.page.waitForFunction(() => Store.circleNow() && Store.circleNow().card);
  check(await s.page.evaluate(() => Store.circleNow().card.title) === 'Hope Church', 'before that day’s fetch: the morning’s copy');
  r = await call('circleFetch'); await s.settle(); docs = await s.docsNow();
  check(r.ok.state === 'copied' && docs['settings/circle'].madeAt === carry['settings/circle'].madeAt && docs['settings/circle'].sig === 'ffffffffffff' && docs['settings/church'].circleAt === wk.day + '.ffffffffffff',
    'a record changed later the same day is copied the next day, though its date is the same');
  check(await s.page.evaluate(() => { const c = Store.circleNow().card; return c.id === 'circleAAAAAAAAAA' && c.title === '' && c.discreet === true; }), '… and the church that went hidden is hidden here too');
  const carry2 = await s.docsNow();
  await finish(s);
  // A member's phone that already had the morning's copy: circleAt moved, so it reads settings/circle again
  s = await session('grace.ndlovu@example.com', carry);
  await live(); await s.page.waitForFunction(() => Store.circleNow() && Store.circleNow().card);
  await s.page.evaluate(d => { const F = window.__fake; F.docs['settings/circle'] = d['settings/circle']; F.docs['settings/church'] = d['settings/church']; F.redeliver(); }, carry2);
  await s.page.waitForFunction(() => Store.circleNow() && Store.circleNow().card && Store.circleNow().card.title === '', null, { timeout: 5000 }).catch(() => {});
  check(await s.page.evaluate(() => Store.circleNow().card.discreet === true && Store.circleNow().card.title === ''), 'a member’s phone that had the morning’s copy reads settings/circle again');
  await finish(s);
  // Nothing changed at the office: the next day finds the same record and writes nothing but the day it asked
  s = await session(LINDA, nextDay);
  await live(); await s.page.evaluate(o => { Object.assign(window.__fake.office.docs, o); }, officeCarry);
  r = await call('circleFetch'); await s.settle(); docs = await s.docsNow();
  const noTry = d => { const o = Object.assign({}, d['settings/circle']); delete o.triedOn; return JSON.stringify(o); };
  check(r.ok.state === 'same' && noTry(docs) === noTry(nextDay) && JSON.stringify(docs['settings/church']) === JSON.stringify(nextDay['settings/church']), 'a record that did not change is “same”: nothing is copied or written again');
  await finish(s);

  // The next day, on a shared computer, then offline: never; back on an ordinary computer and online: yes
  const yesterday = JSON.parse(JSON.stringify(carry)); yesterday['settings/circle'].triedOn = '2020-01-01';
  s = await session(LINDA, yesterday);
  await live(); await s.page.evaluate(o => { Object.assign(window.__fake.office.docs, o); }, officeCarry);
  await s.page.evaluate(() => Store.setSharedComputer(true));
  check((await call('circleFetch')).ok.state === 'skipped' && (await officeCalls()).length === 0, 'never on a shared or public computer');
  await s.page.evaluate(() => Store.setSharedComputer(false));
  await s.page.context().setOffline(true);
  check((await call('circleFetch')).ok.state === 'skipped' && (await officeCalls()).length === 0, 'never offline');
  await s.page.context().setOffline(false);
  await s.page.waitForFunction(() => Store.circleNow() && Store.circleNow().card, null, { timeout: 5000 }).catch(() => {});
  await s.page.evaluate(() => { window.__fake.office.down = true; });
  r = await call('circleFetch'); await s.settle();
  check(r.ok.state === 'unreachable' && await s.page.evaluate(() => (Store.circleNow() || {}).card && Store.circleNow().card.id === 'circleAAAAAAAAAA')
    && (await s.docsNow())['settings/circle'].madeAt === carry['settings/circle'].madeAt, 'the office unreachable: nothing breaks – the last copy stays');
  await finish(s);

  // A member's phone reads the church's copy and never calls the office
  s = await session('grace.ndlovu@example.com', carry);
  await live();
  await s.page.waitForFunction(() => Store.circleNow() && Store.circleNow().card, null, { timeout: 5000 }).catch(() => {});
  check(await s.page.evaluate(() => (Store.circleNow() || {}).card && Store.circleNow().card.id === 'circleAAAAAAAAAA'), 'a member’s Home can show this week’s card, from the church’s own copy');
  r = await call('circleFetch'); const mSend = await call('cardSend');
  check(r.ok.state === 'skipped' && mSend.code === 'office/not-allowed', '… a member’s phone never fetches or sends');
  await s.page.waitForTimeout(4500);
  check((await officeCalls()).length === 0 && await s.page.evaluate(() => window.__fake.office.made === 0), '… and never calls the office at all (the stand-in office counted no calls)');
  check(await s.page.evaluate(() => Store.officeEmail()) === '' && await s.page.evaluate(() => window.__fake.office.made === 0), '… nor even asks who is signed in to it: Store.officeEmail() is for Administrators only');
  await finish(s);


  // The church's own record is lost (an Administrator may delete the history): the key is fetched back from the office, never replaced (F5)
  const lost = JSON.parse(JSON.stringify(carry)); delete lost['settings/prayerCards']; lost['settings/circle'].triedOn = '2020-01-01';
  const officeSignedIn = o => s.page.evaluate(([o, m]) => { Object.assign(window.__fake.office.docs, o); window.__fake.office.user = { email: m, provider: 'google.com' }; }, [o, LINDA]);
  s = await session(LINDA, lost); await live(); await officeSignedIn(officeCarry);
  await s.page.evaluate(() => { window.__fake.office.docs['cards/demo-church-hub'].out = true; window.__fake.office.failGet = /^cards\//; });
  check((await call('cardSend')).code === 'office/unreachable' && !((await s.docsNow())['settings/prayerCards'] || {}).key, 'the history was deleted, and the office can’t say which key it holds: nothing is sent, and no new key is made');
  await s.page.evaluate(() => { window.__fake.office.failGet = null; });
  r = await call('cardSend'); od = await officeDocs(); docs = await s.docsNow();
  check(r.ok && docs['settings/prayerCards'].key === key1 && od['cards/' + PID].key === key1 && od['cards/' + PID].wait === true, 'sent again after the history was deleted: the same key as before, and the office accepts the card');
  check(od['cards/' + PID].out === true && docs['settings/prayerCards'].sent.out === true, '… and a card that was out of the circle stays out');
  check((await call('circleFetch')).ok.state !== 'nothing' && (await officeCalls()).includes('get turns/' + key1), '… and the church’s own record is still found');
  await finish(s);
  // Two devices sending for the first time at once: the second takes the first one's key
  s = await session(LINDA, lost); await live(); await officeSignedIn({ ['churches/' + PID]: officeCarry['churches/' + PID] });
  await s.page.evaluate(c => { const make = OfficeLink.newKey; OfficeLink.newKey = n => { window.__fake.office.docs['cards/demo-church-hub'] = c; return make(n); }; }, officeCarry['cards/' + PID]);   // the other device's card arrives just after this one looked
  r = await call('cardSend'); od = await officeDocs(); docs = await s.docsNow();
  check(r.ok && od['cards/' + PID].key === key1 && docs['settings/prayerCards'].key === key1, 'two devices sending for the first time at once end with one key, not two');
  await finish(s);
  // The church's record holds another key than the office: said plainly, nothing is changed
  const otherKey = JSON.parse(JSON.stringify(carry)); otherKey['settings/prayerCards'].key = 'x'.repeat(32);
  s = await session(LINDA, otherKey); await live(); await officeSignedIn(officeCarry);
  check((await call('cardSend')).code === 'office/key' && (await officeDocs())['cards/' + PID].key === key1, 'a key that is not the one the office holds: a code of its own (office/key)');
  await s.page.evaluate(() => { window.__fake.office.user = { email: 'someone.else@example.com', provider: 'google.com' }; });
  check((await call('cardSend')).code === 'office/taken', '… another Google account is still told the church is registered by someone else');
  await finish(s);

  // Signing out of the church signs this device out of the office, every time (F4)
  const officeNow = () => s.page.evaluate(() => ({ user: window.__fake.office.user && window.__fake.office.user.email, made: window.__fake.office.made }));
  const officeIn = async () => { await live(); await s.page.evaluate(m => { window.__fake.office.nextUser = { email: m, provider: 'google.com' }; return Store.officeSignIn(); }, LINDA); };
  const again = async () => { await s.page.reload(); await s.page.waitForSelector('.app, .signin-card h1', { timeout: 8000 }); };
  const officeGone = () => s.page.waitForFunction(() => !window.__fake.office.user, null, { timeout: 4000 }).then(() => true, () => false);
  s = await session(LINDA, carry); await officeIn(); await again();
  let on = await officeNow();
  check(on.user === LINDA && on.made === 0, 'the office’s sign-in is still on the device after the page is loaded again');
  await live(); await s.page.evaluate(() => Store.live.signOut());
  check(await officeGone() && (await officeNow()).made === 1, 'signing out of the church then signs the device out of the office too');
  await s.page.waitForSelector('.signin-card h1'); await finish(s);

  s = await session(LINDA, carry); await officeIn(); await again(); await live();
  await s.page.evaluate(() => Store.setSharedComputer(true));
  check(await officeGone(), 'ticking “shared or public computer” does too');
  await s.page.evaluate(() => Store.setSharedComputer(false)); await finish(s);

  s = await session(LINDA, carry); await officeIn(); await again(); await live();
  const linda = await s.page.evaluate(() => Store.live.session().personId);
  await s.page.evaluate(id => Store.purge(id === 'p12' ? 'p14' : 'p12'), linda); await s.settle();
  check((await officeNow()).user === LINDA, 'removing someone else’s information leaves it alone');
  await s.page.evaluate(id => Store.purge(id), linda);
  check(await officeGone(), '… removing your own signs it out');
  await finish(s);

  // From here the switch is on from the moment the page loads (as it will be once the owner says go)
  const onFromStart = () => s.page.route(u => /\/js\/coffee\.js$/.test(u.pathname), async x => { const b = await (await x.fetch()).text(); await x.fulfill({ contentType: 'text/javascript', body: b.replace('var CIRCLE_LIVE = false;', 'var CIRCLE_LIVE = true;') }); });
  s = await session(LINDA, carry); await officeIn(); await onFromStart();
  await s.page.evaluate(() => localStorage.setItem('church_hub_offline_owner:demo-church-hub', 'someone.before@example.com')); await again();
  check(await s.page.evaluate(() => Coffee.CIRCLE_LIVE) && await officeGone(), 'someone else signs in to the church on this device: the office sign-in left behind goes with the old copy');
  await finish(s);

  const removed = async (setUp, what) => {
    s = await session(LINDA, carry); await officeIn(); await onFromStart(); await s.page.addInitScript(setUp); await again();
    check(await officeGone() && await s.page.isVisible('.signin-card h1'), what); await finish(s);
  };
  await removed(() => { delete window.__fake.docs['roles/linda.pillay@example.com']; }, 'a person whose access was removed: the office is signed out too');
  await removed(() => { localStorage.setItem('church_hub_offline_owner:demo-church-hub', '27825550199-1@pin.church-hub.invalid'); window.__fake.setUser({ email: '27825550199-1@pin.church-hub.invalid', emailVerified: false }); }, 'a PIN sign-in the church switched off: the same');

  // One sign-in shared by several people: when somebody else says “it’s me now”, the last person’s office sign-in goes
  {
    const shared = JSON.parse(JSON.stringify(carry)), role = shared['roles/' + LINDA];
    Object.assign(role, { also: ['p14'], people: { [role.personId]: { name: 'Linda', role: 'admin' }, p14: { name: 'Tim', role: 'member' } }, roles: ['admin', 'member'] });
    s = await session(LINDA, shared);
    await s.page.evaluate(id => Store.live.choose(id), role.personId); await s.page.waitForSelector('.app'); await officeIn();
    await s.page.evaluate(id => Store.live.choose(id), role.personId); await s.page.waitForSelector('.app');
    const stays = (await officeNow()).user === LINDA;
    await s.page.evaluate(() => Store.live.choose('p14')); const went = await officeGone();
    check(stays && went, 'a sign-in shared by a family: another person choosing their own name signs the office out (choosing the same name again does not)');
    await s.page.waitForSelector('.app'); await finish(s);
    // An Administrator and a Pastor who may both send, on one sign-in: each signs in to the office for themselves
    const two = JSON.parse(JSON.stringify(shared)), r2 = two['roles/' + LINDA], tid = two['roles/' + THANDI].personId;
    r2.also = [tid]; r2.people[tid] = { name: 'Thandi', role: 'pastor', can: ['settings'] }; r2.roles = ['admin', 'pastor'];
    two['settings/church'].pastorCan = ['settings'];
    s = await session(LINDA, two);
    await s.page.evaluate(id => Store.live.choose(id), r2.personId); await s.page.waitForSelector('.app'); await officeIn();
    await s.page.evaluate(id => Store.live.choose(id), tid); const gone = await officeGone(); await s.page.waitForSelector('.app');
    await s.page.waitForFunction(id => Hub.user() && Hub.user().id === id && Hub.can('support.manage'), tid);
    check(gone && (await call('cardStatus')).ok.state === 'sign-in' && (await call('officeEmail')).ok === '', '… also from an Administrator to a Pastor who may send the card: the Pastor is asked to sign in, never sends as the last one');
    // Nobody chosen on this device any more: the first name on the list is not taken to be the person who was here
    await s.page.evaluate(m => { window.__fake.office.nextUser = { email: m, provider: 'google.com' }; return Store.officeSignIn(); }, LINDA);
    await onFromStart();
    await s.page.evaluate(() => Object.keys(localStorage).filter(k => /who/i.test(k) && k.endsWith('linda.pillay@example.com')).forEach(k => localStorage.removeItem(k)));
    await s.page.reload(); await s.page.waitForFunction(() => window.Store && Store.live.household().length === 2);
    const left = (await officeNow()).user === LINDA;
    await s.page.evaluate(id => Store.live.choose(id), r2.personId);
    check(left && await officeGone(), '… and when nobody was chosen yet, whoever chooses first signs in to the office again');
    await s.page.waitForSelector('.app'); await finish(s);
  }

  // While CIRCLE_LIVE and OfficeReport.LIVE are both false nothing makes the second app – not even signing out
  s = await session(LINDA, carry); await officeIn(); await regOff(s.page);
  await s.page.evaluate(() => Store.setSharedComputer(true)); await s.page.evaluate(() => Store.setSharedComputer(false));
  await s.page.evaluate(() => Store.live.signOut()); await s.page.waitForSelector('.signin-card h1'); await s.page.waitForTimeout(200);
  check((await officeNow()).made === 0, 'with CIRCLE_LIVE and OfficeReport.LIVE off, signing out (or ticking shared computer) never makes the office’s app');
  await finish(s);

  // An older copy of the app (as merged: CIRCLE_LIVE off) with the new records there: unaffected, and its save keeps circleAt
  s = await session(LINDA, carry);
  await s.page.waitForTimeout(300);
  const stNow = await s.page.evaluate(() => Store.settings());
  const asked = await s.page.evaluate(() => Object.keys(window.__fake.serverGets));
  check(!('cards' in stNow) && !('weeks' in stNow) && !('key' in stNow) && !asked.some(p => /settings\/(prayerCards|circle)/.test(p)), 'an older copy never reads settings/prayerCards or settings/circle, and they never mix into the church’s settings');
  await s.page.evaluate(() => Store.setSettings({ churchName: 'Christ Church Howick' }, 'test')); await s.settle();
  check((await s.docsNow())['settings/church'].circleAt === carry['settings/church'].circleAt, 'its save of the whole of settings/church keeps circleAt');
  await finish(s);

  /* ---------- Answers to prayer, shared with the churches that prayed (step prayer-cards-thanks-data: the data; no screens yet) ---------- */
  console.log('Answers to prayer, shared with the churches that prayed:');
  {
  const C = require('../../js/coffee.js'), round = C.reviewRound(back(0)), plus = (day, n) => new Date(Date.parse(day + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10), J = JSON.stringify;
  const D1 = plus(round.from, 5), D2 = plus(round.from, 20), D3 = plus(round.from, 40), KEY = 'k'.repeat(32), T = (day, i) => 'thanks/' + PID + '_' + day + '_' + i;
  const entry = (points, x) => Object.assign({ place: 'Howick', points, discreet: false, needsHelp: false, hadPhoto: false, by: '' }, x);
  // The church's cards of the round: the roof on two of them, and five more requests; all were sent but the last card's
  const church = change => {
    const d = seedDocs(), st = d['settings/church'] = Object.assign({}, d['settings/church'], { prayerCard: cardOf(['Our harvest supper', 'New chairs'], D3) });
    d['settings/prayerCards'] = { key: KEY, ownerId: d['roles/' + LINDA].personId, updatedAt: 'x', sent: { v: D2, sig: 'x', at: 'x', by: '', out: false, vs: [D1, D2] },
      cards: { [D1]: entry(['A new roof', 'The camp']), [D2]: entry(['a new  Roof', 'Rain']), [D3]: entry(['Our harvest supper', 'New chairs']) } };
    if (change) change(d, st); return d;
  };
  const office0 = x => Object.assign({ ['churches/' + PID]: { name: 'Christ Church Howick', country: 'South Africa', ownerEmail: LINDA, contactEmail: LINDA, createdAt: 'x', reg: 'r'.repeat(20) },
    ['cards/' + PID]: { card: { discreet: false, title: 'Christ Church Howick', place: 'Howick', region: 'Southern Africa', points: ['a new  Roof', 'Rain'], needsHelp: false }, photo: '', v: D2, key: KEY, out: false, wait: false, sentAt: 'x' } }, x);
  const bothOn = () => s.page.evaluate(() => { Coffee.CIRCLE_LIVE = true; Coffee.THANKS_LIVE = true; });
  const putOffice = (o, who) => s.page.evaluate(([o, m]) => { Object.assign(window.__fake.office.docs, o); window.__fake.office.user = m ? { email: m, provider: 'google.com' } : null; }, [o, who === undefined ? LINDA : who]);
  const open = async (docs, o, who, as) => { s = await session(as || LINDA, docs); await bothOn(); await putOffice(o || office0(), who); };
  const points = async day => ((((await s.docsNow())['settings/prayerCards'].cards[day] || {}).review || {}).points) || [];
  const roof = (x) => Object.assign({ day: D2, i: 0, state: 'yes', thanks: 'The roof is on!', share: true }, x);
  const item = (r, day, i) => r.items.find(x => x.day === day && x.i === i);
  const sets = async () => (await officeCalls()).filter(c => /^(set|update|delete) /.test(c));

  // Switched off – by its own switch, or by the circle's: exactly as it was
  for (const [name, on] of [['its own switch off', () => { Coffee.CIRCLE_LIVE = true; }], ['the prayer circle off', () => { Coffee.THANKS_LIVE = true; }]]) {
    s = await session(LINDA, church()); await s.page.evaluate(on); await putOffice(office0({ [T(D2, 0)]: { pid: PID } }));
    const c0 = (await officeCalls()).length, rev = (await call('cardReview')).ok, kept = (await call('cardReviewSave', [roof()])).ok;
    check(!('share' in rev) && rev.items.every(x => Object.keys(x).sort().join() === 'answer,day,i,point') && !('share' in kept) && (await points(D2))[0].share === false && J(Object.keys((await points(D2))[0])) === '["state","thanks","share"]', name + ': nothing about sharing is offered, and a tick is not kept');
    const st1 = await call('thanksStatus');
    check((await call('thanksSend')).code === 'office/off' && (await call('thanksLook')).ok === false && st1.ok.state === 'off' && await s.page.evaluate(() => Store.thanksNow()) === null && (await officeCalls()).length === c0 && await s.page.evaluate(d => Store.thanksBack(d, 0).then(() => '', e => e.code), D2) === 'office/off', '… nothing is sent, taken back or asked');
    await finish(s);
  }

  // Which may be ticked, and why not
  await open(church());
  let r = (await call('cardReview')).ok;
  check(r.share.max === 3 && r.share.ticked === 0 && r.share.hidden === false && !r.share.names.length && r.share.ownerId && r.items.every(x => x.share.ticked === false && x.share.stand === 'no'), 'nothing is ever ticked for them; three at most');
  check(item(r, D2, 0).share.may && item(r, D1, 1).share.may && item(r, D3, 0).share.may === false && item(r, D3, 0).share.why === 'not-sent', 'a request that went to the other churches may be shared; one that never did may not, and why');
  const refused = async list => { const n = J((await s.docsNow())['settings/prayerCards']), e = await s.page.evaluate(l => Store.cardReviewSave(l).then(() => ({}), e => ({ code: e.code, day: e.day, i: e.i, why: e.why, found: e.found })), list); return Object.assign(e, { same: J((await s.docsNow())['settings/prayerCards']) === n }); };
  let e = await refused([{ day: D3, i: 0, state: 'yes', thanks: '', share: true }]);
  check(e.code === 'review/share' && e.why === 'not-sent' && e.day === D3 && e.i === 0 && e.same, 'ticking it all the same is refused, and nothing is written');
  for (const [t, f] of [['Phone 082 555 0123', 'phone'], ['a@example.com', 'email'], ['www.example.com', 'link'], ['thanks @joe', 'handle']]) { e = await refused([roof({ thanks: t })]); check(e.code === 'review/share-words' && e.found.join() === f && e.same, 'a thank-you line with ' + f + ' in it can’t be shared'); }
  check((await call('cardReviewSave', [roof({ thanks: 'Phone 082 555 0123', share: false })])).ok && (await points(D2))[0].share === false, '… but may be kept in the church’s own record, as before');
  // Done keeps the tick; nothing has left the church
  const before0 = (await officeCalls()).length;
  r = (await call('cardReviewSave', [roof(), { day: D2, i: 1, state: 'part', thanks: '', share: true }, { day: D1, i: 1, state: 'still', thanks: '', share: true }])).ok;
  check(item(r, D2, 0).share.stand === 'ready' && item(r, D2, 0).share.ticked && item(r, D1, 1).share.ticked === false && r.share.ticked === 2 && r.share.toSend === 2 && (await points(D2))[0].share === true, 'Done keeps the ticks (a line isn’t needed; still praying is never shared): two are ready to share');
  check((await officeCalls()).slice(before0).every(c => /^get /.test(c)), '… and nothing has left the church');

  // Send
  const card0 = (await s.docsNow())['settings/prayerCards'].cards[D2].points;
  await s.page.evaluate(() => { window.__fake.office.user = null; });
  check((await call('thanksSend')).code === 'office/sign-in', 'Send without being signed in to the office: asked to sign in');
  await putOffice({}, 'someone.else@example.com');
  check((await call('thanksSend')).code === 'office/taken' && !(await sets()).length, 'signed in with another Google account than the one that registered the church: told so, and nothing is sent');
  await putOffice({}, LINDA);
  await s.page.evaluate(() => { window.__fake.failWrite = /settings\/prayerCards/; });
  check((await call('thanksSend')).code === 'office/unreachable', 'the office has it, and then the church’s own record can’t be written: Send says it did not go through');
  let od = await officeDocs();
  check(J(Object.assign({}, od[T(D2, 0)], { sentAt: 0 })) === J({ pid: PID, v: D2, i: 0, state: 'yes', point: 'a new Roof', thanks: 'The roof is on!', on: D1 + ',' + D2, wait: true, sentAt: 0 }) && od[T(D2, 1)].state === 'part' && od[T(D2, 1)].thanks === '', 'what goes: the request, the state, the line, and the days of the cards that carried it – and it waits');
  check(!('sent' in (await points(D2))[0]), '… the church’s record doesn’t know yet');
  await s.page.evaluate(t => { window.__fake.failWrite = null; Object.assign(window.__fake.office.docs[t], { wait: false, ok: true, why: '' }); }, T(D2, 0));   // meanwhile the owner has read it
  const n0 = (await sets()).length; r = await call('thanksSend');
  check(r.ok.sent === 0 && r.ok.back === 0 && (await sets()).length === n0 && (await officeDocs())[T(D2, 0)].ok === true, 'sent again: found there with the same words, so it is not sent twice and does not wait twice');
  let p = await points(D2);
  check(p[0].sent.at === back(0) && p[0].sent.by && p[0].sent.sig && p[1].sent && p[0].share === true && p[0].thanks === 'The roof is on!' && J((await s.docsNow())['settings/prayerCards'].cards[D2].points) === J(card0), '… only marked as sent in the church’s own record');
  check((await call('thanksSend')).ok.sent === 0 && (await sets()).length === n0, 'nothing new: Send does nothing');
  // Where it stands
  let st2 = (await call('thanksStatus')).ok; const c1 = (await officeCalls()).length;
  check(st2.state === 'ok' && st2.items.find(x => x.i === 0).state === 'checked' && st2.items.find(x => x.i === 1).state === 'waiting', 'where they stand: one checked (goes out on Monday), one waiting');
  await call('thanksStatus');
  check((await officeCalls()).length === c1, '… the office is asked once');
  const kept = await s.page.evaluate(() => Object.keys(localStorage).filter(k => /cardthanks/.test(k)).map(k => localStorage.getItem(k)).join());
  check(/checked/.test(kept) && !/roof|Rain|howick/i.test(kept), 'the device keeps that it asked today – never a word of an answer');
  const carryA = await s.docsNow(), officeA = await officeDocs();
  // Changed: it is sent again, and waits again
  r = (await call('cardReviewSave', [roof({ thanks: 'The roof is on, praise God!' })])).ok;
  check(item(r, D2, 0).share.stand === 'changed' && r.share.toSend === 1, 'other words: it has to be sent again');
  check((await call('thanksSend')).ok.sent === 1 && (await officeDocs())[T(D2, 0)].wait === true && !('ok' in (await officeDocs())[T(D2, 0)]), '… and then waits to be read again');
  // Unticked: kept for Send, then deleted at the office
  r = (await call('cardReviewSave', [roof({ thanks: 'The roof is on, praise God!', share: false })])).ok;
  check(item(r, D2, 0).share.stand === 'back' && r.share.toTakeBack === 1 && !!(await officeDocs())[T(D2, 0)], 'unticked: still in the office until the registered account sends');
  r = await call('thanksSend');
  check(r.ok.back === 1 && !(await officeDocs())[T(D2, 0)] && !('sent' in (await points(D2))[0]) && !!(await officeDocs())[T(D2, 1)], '… then it is gone there, and the other answer stays');
  check(await s.page.evaluate(d => Store.thanksBack(d, 1), D2) === true && !(await officeDocs())[T(D2, 1)] && (await points(D2))[1].share === false && !('sent' in (await points(D2))[1]) && (await points(D2))[1].state === 'part', 'taking back one answer: unticked, and gone from the office; the answer itself stays in the church’s record');
  const log = Object.entries(await s.docsNow()).filter(([k]) => k !== 'settings/prayerCards').map(([, v]) => J(v)).join();
  check(/shared an answer to prayer with the churches that prayed/.test(log) && /took back an answer to prayer/.test(log) && !/roof is on/i.test(log), 'the log says that answers were shared and taken back – never their words');
  await finish(s);

  // Opened again the same day: nothing is asked again. The office says it went out: that is copied into the church's record, and never asked again
  await open(carryA, officeA); const day1 = (await officeCalls()).length; await s.page.evaluate(() => { const k = Object.keys(localStorage).filter(k => /cardthanks/.test(k)); k.forEach(x => localStorage.removeItem(x)); });
  await s.page.evaluate(([a, b]) => { const o = window.__fake.office.docs; Object.assign(o[a], { went: '2027-06-07', n: 14, nm: true }); Object.assign(o[b], { wait: false, ok: false, why: 'Please leave out the street.' }); }, [T(D2, 0), T(D2, 1)]);
  st2 = (await call('thanksStatus')).ok; p = await points(D2);
  check(st2.items[0].state === 'shared' && st2.items[0].n === 14 && p[0].sent.went === '2027-06-07' && p[0].sent.n === 14 && p[0].sent.sig === carryA['settings/prayerCards'].cards[D2].review.points[0].sent.sig, 'gone out to 14 churches on 7 June: copied into the church’s own record, which keeps it');
  check(st2.items[1].state === 'sent-back' && /street/.test(st2.items[1].why), 'sent back by the owner: the church reads why');
  check(!(await s.page.evaluate(() => Object.keys(localStorage).map(k => localStorage.getItem(k)).join())).includes('leave out the street'), '… his words stay off the device');
  await s.page.evaluate(k => { delete window.__fake.office.docs[k]; }, T(D2, 0));
  r = (await call('cardReview')).ok;
  check(day1 === 0 && item(r, D2, 0).share.stand === 'shared' && item(r, D2, 0).share.n === 14 && item(r, D2, 0).share.went === '2027-06-07', '… also when the office’s record has long been deleted');
  await finish(s);

  // The mending look: an older copy of the app saved over a tick; a Send that stopped half-way
  const olderCopy = JSON.parse(J(carryA)); olderCopy['settings/prayerCards'].cards[D2].review.points[0] = { state: 'yes', thanks: 'The roof is on!', share: false }; delete olderCopy['settings/prayerCards'].cards[D2].review.points[1].sent;
  await open(olderCopy, officeA); await call('cardReview');
  check((await call('thanksLook')).ok === true && !(await officeDocs())[T(D2, 0)], 'an answer that is in the office but not ticked in the church is taken back when the registered person opens the answers');
  p = await points(D2);
  check(!!p[1].sent && (await officeCalls()).filter(c => /^set thanks/.test(c)).length === 0 && !!(await officeDocs())[T(D2, 1)], '… one that is ticked, with the same words, is only marked as sent – not sent again');
  const c2 = (await officeCalls()).length; await call('cardReview'); await s.settle();
  check((await officeCalls()).length === c2, '… once a visit'); await finish(s);
  await open(olderCopy, officeA, null); await call('cardReview'); await s.settle();
  check((await call('thanksLook')).ok === false && !(await officeCalls()).length && !!(await officeDocs())[T(D2, 0)], 'nobody signed in to the office on this device: nothing is asked'); await finish(s);
  await open(olderCopy, officeA, 'someone.else@example.com'); await call('cardReview'); await call('thanksLook');
  check(!(await sets()).length && !!(await officeDocs())[T(D2, 0)], '… nor changed by another Google account'); await finish(s);

  // Unticked, but still in the office (by another Administrator, or on a device that isn't signed in there): taken back when the registered person opens the answers
  await open(carryA, officeA, null);
  r = (await call('cardReviewSave', [roof({ share: false }), { day: D1, i: 1, state: 'yes', thanks: '', share: true }])).ok; await call('cardReview'); await call('thanksLook');
  check(item(r, D2, 0).share.stand === 'back' && item(r, D1, 1).share.stand === 'ready' && !(await officeCalls()).length && !!(await officeDocs())[T(D2, 0)], 'unticked where nobody is signed in to the office: it is still there, and another answer is ticked and ready');
  const unticked = await s.docsNow(), tookBack = d => Object.values(d).filter(x => /took back an answer to prayer/.test(J(x))).length, logged = tookBack(unticked); await finish(s);
  await open(unticked, officeA, 'someone.else@example.com'); await call('cardReview');
  check((await call('thanksLook')).ok === false && !(await sets()).length && !!(await points(D2))[0].sent, '… another Google account can’t take it back'); await finish(s);
  await open(unticked, officeA); await call('cardReview');
  check((await call('thanksLook')).ok === true && !(await officeDocs())[T(D2, 0)] && !('sent' in (await points(D2))[0]) && (await points(D2))[0].thanks === 'The roof is on!', '… the registered person opens the answers: it is gone from the office, and the church’s record says so');
  check((await sets()).join() === 'delete ' + T(D2, 0) && !(await officeDocs())[T(D1, 1)] && item((await call('cardReview')).ok, D1, 1).share.stand === 'ready', '… nothing is sent: the answer that is ticked and ready still waits for Send');
  await s.settle(); check(tookBack(await s.docsNow()) === logged + 1 && !!(await officeDocs())[T(D2, 1)] && !!(await points(D2))[1].sent, '… the log says an answer was taken back, and the other one that was sent stays');
  // … the page is told once: it draws itself again on true, and must not go round and round (each round reads the church's record)
  const c4 = (await officeCalls()).length;
  check((await call('thanksLook')).ok === false, '… and the page is told so once: asked again, nothing new');
  await call('cardReview');
  check((await call('thanksLook')).ok === false, '… also when the answers were read again first');
  check((await officeCalls()).length === c4 && !(await officeDocs())[T(D2, 0)], '… and for that the office was asked nothing, and nothing was deleted again');
  // … also when she opened them before on this visit, and somebody else has unticked one since
  await s.page.evaluate(([d]) => { const F = window.__fake, h = JSON.parse(JSON.stringify(F.docs['settings/prayerCards'])); h.cards[d].review.points[1].share = false; F.docs['settings/prayerCards'] = h; }, [D2]);
  const gets1 = (await officeCalls()).filter(c => /^get thanks/.test(c)).length; await call('cardReview');
  check((await call('thanksLook')).ok === true && !(await officeDocs())[T(D2, 1)] && !('sent' in (await points(D2))[1]) && (await officeCalls()).filter(c => /^get thanks/.test(c)).length === gets1, '… also when somebody else unticks one later on the same visit: the next time she opens them – without asking about the others again');
  await finish(s);
  // … a page that draws itself again for as long as it hears true; and two that wait at the same time
  await open(unticked, officeA);
  const rounds = await s.page.evaluate(async () => { let n = 0, more = true; while (more && n < 6) { n++; await Store.cardReview(); more = await Store.thanksLook(); } return n; });
  check(rounds === 2 && (await sets()).join() === 'delete ' + T(D2, 0) && !('sent' in (await points(D2))[0]), 'a page that draws itself again while it hears that something was put right: twice, then it is done'); await finish(s);
  await open(unticked, officeA);
  const both = await s.page.evaluate(async () => { await Store.cardReview(); await Store.cardReview(); return Promise.all([Store.thanksLook(), Store.thanksLook()]); });
  check(both.join() === 'true,false' && (await sets()).join() === 'delete ' + T(D2, 0), '… reading the answers never uses it up, and of two that wait for the same look only the first is told'); await finish(s);
  // … ticked again since this device read the church's record: the database is asked afresh before anything is taken back
  await open(unticked, officeA, null); r = (await call('cardReview')).ok; await call('thanksLook');
  await s.page.evaluate(d => { const F = window.__fake, h = JSON.parse(JSON.stringify(F.docs['settings/prayerCards'])); h.cards[d].review.points[0].share = true; F.docs['settings/prayerCards'] = h; }, D2);
  await putOffice({}, LINDA); const again1 = (await call('thanksLook')).ok; await s.settle();
  check(item(r, D2, 0).share.stand === 'back' && (await officeCalls()).includes('get cards/' + PID) && again1 === false && !(await sets()).length && !!(await officeDocs())[T(D2, 0)] && !!(await points(D2))[0].sent && (await points(D2))[0].share === true, 'ticked again on another device since this one read it: it stays in the office, and nothing is changed'); await finish(s);
  // … and when no request is unsent, so that there is nothing to ask the office about
  const allSent = JSON.parse(J(carryA)); allSent['settings/prayerCards'].cards = { [D2]: allSent['settings/prayerCards'].cards[D2] }; allSent['settings/prayerCards'].cards[D2].review.points[0].share = false;
  // The card in use is that one, written the same way: any other would be added to the history when the answers are opened, with its requests unsent
  allSent['settings/prayerCards'].cards[D2].points = ['a new Roof', 'Rain']; allSent['settings/church'].prayerCard = cardOf(['a new Roof', 'Rain'], D2);
  await open(allSent, officeA); await call('cardReview');
  check((await call('thanksLook')).ok === true && !(await officeCalls()).some(c => /^get thanks/.test(c)) && (await sets()).join() === 'delete ' + T(D2, 0) && !('sent' in (await points(D2))[0]) && !!(await points(D2))[1].sent, '… and when every request of the round was sent'); await finish(s);
  // … a failure half-way: the next time she opens them puts it right
  await open(allSent, officeA); await s.page.evaluate(() => { window.__fake.failWrite = /settings\/prayerCards/; }); await call('cardReview');
  const half = (await call('thanksLook')).ok === false && !(await officeDocs())[T(D2, 0)] && !!(await points(D2))[0].sent;
  await s.page.evaluate(() => { window.__fake.failWrite = null; }); await call('cardReview');
  check(half && (await call('thanksLook')).ok === true && !('sent' in (await points(D2))[0]), '… gone from the office while the church’s own record couldn’t be written: put right the next time'); await finish(s);
  const asksAgain = async () => { await open(carryA, officeA, 'someone.else@example.com'); await s.page.evaluate(() => Object.keys(localStorage).filter(k => /cardthanks/.test(k)).forEach(k => localStorage.removeItem(k))); };
  await asksAgain(); const oth = (await call('thanksStatus')).ok, c3 = (await officeCalls()).length; await call('thanksStatus');
  check(oth.state === 'other-account' && oth.items.every(x => x.state === '') && (await officeCalls()).length === c3, '… where the answers stand says so, and it is not asked again and again'); await finish(s);

  // Never a fourth
  await open(church(d => { const h = d['settings/prayerCards']; h.sent.v = D3; h.sent.vs = [D1, D2, D3]; }));
  const four = [[D3, 0], [D3, 1], [D2, 1], [D1, 1]].map(([day, i]) => ({ day, i, state: 'yes', thanks: '', share: true }));
  e = await refused(four); check(e.code === 'review/share-full' && e.same, 'four ticks: refused, nothing is written');
  check((await call('cardReviewSave', four.slice(0, 3))).ok.share.ticked === 3 && (await refused(four.slice(3))).code === 'review/share-full', 'three are kept, a fourth later is refused');
  check((await call('cardReviewSave', [Object.assign({}, four[0], { share: false }), four[3]])).ok.share.ticked === 3, '… one for another is fine'); await finish(s);

  // A hidden church
  const hide = (d, st) => { st.prayerCard.discreet = true; const h = d['settings/prayerCards']; [D2, D3].forEach(x => { h.cards[x].discreet = true; }); h.sent.v = D3; h.sent.vs = [D1, D2, D3]; };
  await open(church(hide)); r = (await call('cardReview')).ok;
  check(r.share.hidden && r.share.names.includes('Christ Church Howick') && item(r, D2, 0).share.why === 'named' && item(r, D2, 1).share.may && item(r, D3, 0).share.may, 'a hidden church: not a request that went out with its name on an earlier card; others may be shared');
  check((await refused([roof()])).why === 'named', '… ticking it is refused');
  for (const t of ['Christ Church Howick has a roof', 'Rain at last in HOWICK']) { e = await refused([{ day: D2, i: 1, state: 'yes', thanks: t, share: true }]); check(e.code === 'review/share-words' && e.found.join() === 'name', 'a hidden church’s thank-you line can’t hold its name or town'); }
  await finish(s);
  // … that went hidden later on the day it sent its card with its name: what was sent that day is remembered (sent.vn)
  s = await session(LINDA, seedDocs()); await bothOn(); await putOffice({});
  await s.page.evaluate(c => Store.cardSave(c), cardOf(['A new roof', 'Rain'], back(0))); await s.settle(); await call('cardSend');
  let sentRec = (await s.docsNow())['settings/prayerCards'].sent;
  check(J(sentRec.vs) === J([back(0)]) && J(sentRec.vn) === J([back(0)]), 'sending the card writes down its day, and that its name was on it');
  await s.page.evaluate(c => Store.cardSave(c), cardOf(['A new roof', 'Rain'], back(0), { discreet: true })); await s.settle(); await call('cardSend'); sentRec = (await s.docsNow())['settings/prayerCards'].sent;
  check(J(sentRec.vs) === J([back(0)]) && J(sentRec.vn) === J([back(0)]) && (await s.docsNow())['settings/prayerCards'].cards[back(0)].discreet === true, '… also after it went hidden the same day and that day’s card says hidden');
  await finish(s);

  // Taken out of the circle: nothing can be ticked, and what was ticked is not sent
  await open(church(d => { d['settings/prayerCards'].sent.out = true; d['settings/prayerCards'].cards[D2].review = { at: back(0), by: '', points: [{ state: 'yes', thanks: '', share: true }, { state: '', thanks: '', share: false }] }; }));
  r = (await call('cardReview')).ok; const outSend = (await call('thanksSend')).ok;
  check(item(r, D1, 1).share.why === 'out' && outSend.sent === 0 && J(outSend.held) === J([{ day: D2, i: 0, why: 'out' }]) && !(await sets()).length, 'a church out of the circle: no tick is offered, and a tick from before is held back'); await finish(s);

  // The answers of other churches
  const wk = await (async () => { s = await session(LINDA, seedDocs()); const w = await weekCards(); await finish(s); return w; })();
  const ans = (n, weeksAgo, x) => Object.assign({ id: ('0'.repeat(11) + n).slice(-12), discreet: false, title: 'Hope Church', place: 'Nairobi, Kenya', region: 'East Africa', point: 'Rain ' + n, state: 'yes', thanks: 'It rained', week: plus(wk.mon, -91), from: plus(wk.mon, -7 * weeksAgo) }, x);
  const turnOf = (list, tsig) => Object.assign({}, wk.turn, list ? { thanks: list, tsig } : {}), T1 = 'aaaaaaaaaaaa', T2 = 'bbbbbbbbbbbb';
  await open(church(), office0({ ['turns/' + KEY]: turnOf([ans(1, 0), ans(2, 3, { discreet: true, title: '', place: '', region: 'East Asia' }), ans(3, 4), ans(4, 0, { id: PID })], T1) }));
  r = await call('circleFetch'); let docs2 = await s.docsNow();
  check(r.ok.state === 'copied' && (await officeCalls()).filter(c => /^get turns/.test(c)).length === 1 && docs2['settings/church'].thanksAt === T1 && docs2['settings/circleThanks'].tsig === T1 && docs2['settings/circleThanks'].items.length === 3 && docs2['settings/circle'].tOn === wk.day && !('thanks' in docs2['settings/circle']), 'the week’s one fetch brings the answers too, into a record of their own; one without a proper id is left out');
  check(!('items' in docs2['settings/church']) && !('tsig' in docs2['settings/church']), '… never merged into the church’s settings');
  const nowT = () => s.page.evaluate(() => Store.thanksNow()), waitT = () => s.page.waitForFunction(() => !!Store.thanksNow(), null, { timeout: 5000 }).catch(() => {});
  await waitT(); let tn = await nowT();
  check(tn.all.map(x => x.point).join() === 'Rain 1,Rain 2' && tn.home.map(x => x.point).join() === 'Rain 1' && tn.all[1].discreet && tn.all[1].title === '', 'Store.thanksNow: those of the last four Mondays, and for Home only this week’s; one that is older is not shown although it is in the copy');
  await s.page.evaluate(() => Store.setSettings({ support: { plan: 'month', cardsOff: true } })); await s.settle(); tn = await nowT();
  check(tn.all.length === 2 && !tn.home.length, '… nothing for Home at a church that turned the weekly card off');
  const carryT = await s.docsNow(); await finish(s);
  // A member's phone
  const asked = () => s.page.evaluate(() => Object.assign({}, window.__fake.serverGets, window.__fake.gets || {}));
  await open(carryT, {}, null, 'grace.ndlovu@example.com'); await waitT(); await s.page.waitForTimeout(4500);
  check((await nowT()).all.length === 2 && !(await officeCalls()).length && await s.page.evaluate(() => window.__fake.office.made === 0) && (await call('thanksSend')).code === 'office/not-allowed' && (await call('thanksStatus')).ok.state === 'off', 'a member’s phone shows them from the church’s own copy, and never calls the office');
  // It moves, and is then empty: never the old ones
  await s.page.evaluate(([t, it]) => { const F = window.__fake; F.docs['settings/circleThanks'] = { items: [it], tsig: t, madeAt: 'x' }; F.docs['settings/church'] = Object.assign({}, F.docs['settings/church'], { thanksAt: t }); F.redeliver(); }, [T2, ans(5, 0)]);
  await s.page.waitForFunction(() => { const x = Store.thanksNow(); return x && x.all[0] && x.all[0].point === 'Rain 5'; }, null, { timeout: 5000 }).catch(() => {});
  check(((await nowT()) || { all: [] }).all.map(x => x.point).join() === 'Rain 5', '… when settings/church.thanksAt moves, it reads them again');
  await s.page.evaluate(() => { const F = window.__fake; F.docs['settings/church'] = Object.assign({}, F.docs['settings/church'], { thanksAt: '' }); F.redeliver(); }); await s.settle();
  check(await nowT() === null, '… and with none left, there is nothing at once'); await finish(s);
  const none = JSON.parse(J(carryT)); none['settings/church'].thanksAt = '';
  await open(none, {}, null, 'grace.ndlovu@example.com'); await nowT(); await s.settle();
  check(await nowT() === null && !Object.keys(await asked()).includes('settings/circleThanks'), 'while there are none, a phone doesn’t read the record at all'); await finish(s);
  // The next day: taken back everywhere. The church keeps nothing
  const tomorrow = JSON.parse(J(carryT)); Object.assign(tomorrow['settings/circle'], { triedOn: '2020-01-01', tOn: '2020-01-01' });
  await open(tomorrow, office0({ ['turns/' + KEY]: turnOf(null) })); r = await call('circleFetch'); docs2 = await s.docsNow();
  check(r.ok.state === 'same' && docs2['settings/church'].thanksAt === '' && J(docs2['settings/circleThanks'].items) === '[]' && await nowT() === null, 'the office has none any more: the church’s copy is emptied, though the week’s card is the same'); await finish(s);
  await open(tomorrow, office0({ ['turns/' + KEY]: turnOf([ans(1, 0), ans(2, 3), ans(3, 4)], T1) })); await call('circleFetch');
  const same2 = await s.docsNow(); check(J(same2['settings/circleThanks']) === J(tomorrow['settings/circleThanks']) && same2['settings/church'].thanksAt === T1, 'nothing changed: nothing is written again'); await finish(s);
  // An older copy of the app fetched today (it knows neither tOn nor the answers): it left them alone, and an up-to-date one asks once more
  const older = JSON.parse(J(carryT)); older['settings/circle'].triedOn = '2020-01-01'; delete older['settings/circle'].tOn;
  s = await session(LINDA, older); await live(); await putOffice(office0({ ['turns/' + KEY]: Object.assign(turnOf([ans(5, 0)], T2), { sig: 'cccccccccccc' }) }));
  r = await call('circleFetch'); await s.page.evaluate(() => Store.setSettings({ churchName: 'Christ Church Howick' }, 'test')); await s.settle(); docs2 = await s.docsNow();
  check(r.ok.state === 'copied' && docs2['settings/circle'].sig === 'cccccccccccc' && !('tOn' in docs2['settings/circle']) && J(docs2['settings/circleThanks']) === J(older['settings/circleThanks']) && docs2['settings/church'].thanksAt === T1, 'an older copy fetches the week’s card: the answers and their mark stay as they were, also when it saves the settings');
  const officeO = await officeDocs(); await finish(s);
  await open(docs2, officeO); r = await call('circleFetch'); let docs3 = await s.docsNow();
  check((await officeCalls()).filter(c => /^get turns/.test(c)).length === 1 && docs3['settings/church'].thanksAt === T2 && docs3['settings/circle'].tOn === wk.day, 'an up-to-date Administrator’s app the same day still fetches the answers'); await finish(s);
  await open(docs3, officeO); r = await call('circleFetch');
  check(r.ok.state === 'done-today' && !(await officeCalls()).some(c => /turns/.test(c)), '… once'); await finish(s);
  // Two things the Architect's third read asked for (its Low 2 and Low 3)
  {
    const family = JSON.parse(J(unticked)), role = family['roles/' + LINDA];
    Object.assign(role, { also: ['p14'], people: { [role.personId]: { name: 'Linda', role: 'admin' }, p14: { name: 'Tim', role: 'member' } }, roles: ['admin', 'member'] });
    s = await session(LINDA, family); await s.page.evaluate(id => Store.live.choose(id), role.personId); await s.page.waitForSelector('.app'); await bothOn(); await putOffice(officeA);
    await call('cardReview'); await s.page.waitForFunction(t => !window.__fake.office.docs[t], T(D2, 0)); await s.settle();
    await s.page.evaluate(() => Store.live.choose('p14')); await s.page.waitForSelector('.app'); await s.page.waitForFunction(() => Hub.user() && Hub.user().id === 'p14'); await s.settle();
    check((await call('thanksLook')).ok === false, 'a look put something right, then another person chose their name on a shared sign-in: they are told nothing of it'); await finish(s);
  }
  const onlyMark = JSON.parse(J(carryA)); delete onlyMark['settings/prayerCards'].cards[D2].review.points[1].sent;
  await open(onlyMark, officeA); await call('cardReview');
  check((await call('thanksLook')).ok === true && !!(await points(D2))[1].sent && !(await sets()).length, 'a look that only marks an answer as sent says so too: true'); await finish(s);

  /* ---------- the screens (step prayer-cards-thanks-screens) ---------- */
  console.log('Answers to prayer, shared: the screens:');
  const main = () => s.page.evaluate(() => document.querySelector('main').textContent);
  const has = re => s.page.waitForFunction(src => new RegExp(src).test(document.querySelector('main').textContent), re.source, { timeout: 8000 }).then(() => true, () => false);
  const tick = (day, i) => '[data-share="' + day + '|' + i + '"]';
  const choose = (day, i, v) => s.page.click('[data-act="support:answer"][data-k="' + day + '|' + i + '"][data-v="' + v + '"]');
  const line = (day, i) => 'textarea[data-k="' + day + '|' + i + '"]';
  const qa = (day, i) => s.page.locator('.sp-q').filter({ has: s.page.locator(line(day, i)) });
  const narrow = async what => { await s.page.setViewportSize({ width: 390, height: 844 }); check(await s.page.evaluate(() => document.documentElement.scrollWidth <= 390), what + ' fits a phone (390px)'); await s.page.setViewportSize({ width: 1280, height: 800 }); };
  const gotoAnswers = async () => { await s.go('support/answers'); await s.page.waitForSelector('.sp-qs'); await s.settle(); };
  const mondayNow = C.weekKey(back(0)), thanksAt = 'aaaaaaaaaaaa';
  const got = (n, x) => Object.assign({ id: ('0'.repeat(11) + n).slice(-12), discreet: false, title: 'Hope Church', place: 'Nairobi, Kenya', region: 'East Africa', point: 'Rain ' + n, state: 'yes', thanks: 'It rained', week: plus(mondayNow, -91), from: mondayNow }, x);
  const received = (d, items) => { d['settings/circleThanks'] = { items, tsig: thanksAt, madeAt: back(0) }; d['settings/church'] = Object.assign({}, d['settings/church'], { thanksAt }); return d; };
  const three = [got(1), got(2, { discreet: true, title: '', place: '', region: 'East Asia', state: 'part' }), got(3), got(4, { from: plus(mondayNow, -14) })];

  // Switched off (as merged): the screens are as they were, although everything is there to be shown
  s = await session(LINDA, received(JSON.parse(J(carryA)), three)); await s.page.evaluate(() => { Coffee.CIRCLE_LIVE = true; }); await putOffice(officeA);
  await gotoAnswers();
  check(!(await s.page.$('.sp-share, .sp-stand, #sp-send, [data-share]')) && !/churches that prayed/.test(await main()), 'screens, sharing off: no tick, no panel, nothing about where an answer stands');
  await s.go('home'); await s.settle();
  check(!(await s.page.$('.sp-answered')) && !/Answered prayer/.test(await main()), '… nothing on Home');
  await s.go('support/pray'); await s.settle(); check(!(await s.page.$('.sp-answered')), '… nothing on Churches to pray for');
  await s.go('support/card'); await s.page.click('#sp-past summary'); await s.page.waitForSelector('.sp-old'); await s.settle();
  check(!(await s.page.$('.sp-past-share')), '… nothing beside the past cards');
  check(!(await officeCalls()).some(c => /thanks/.test(c)) && !(await s.page.evaluate(() => Object.keys(Object.assign({}, window.__fake.serverGets, window.__fake.gets)).includes('settings/circleThanks'))), '… and no answer is read, at the office or from the church’s copy');
  await finish(s);

  // The tick, the preview, Send
  await open(church(), office0(), null); await gotoAnswers();
  check(!(await s.page.$('[data-share]:checked')) && !(await s.page.isVisible(tick(D2, 0))), 'screens: nothing is ticked, and no tick before an answer is chosen');
  await choose(D2, 0, 'yes');
  check(await s.page.isVisible(tick(D2, 0)) && !(await s.page.isChecked(tick(D2, 0))) && !/This is exactly what those churches will see/.test(await main()), 'Answered: the tick is offered, not set');
  await choose(D3, 0, 'yes');
  check(/This request was never sent to other churches\./.test(await qa(D3, 0).textContent()) && !(await s.page.$(tick(D3, 0))), 'a request never sent: one line that says why, and no tick');
  await choose(D3, 0, 'yes');
  await s.page.fill(line(D2, 0), 'The roof is on!'); await s.page.check(tick(D2, 0));
  let shown = await qa(D2, 0).locator('.sp-shared-as').textContent();
  check(/This is exactly what those churches will see/.test(shown) && /Christ Church Howick gives thanks/.test(shown) && /a new {1,2}Roof/i.test(shown) && /Answered.*The roof is on!/.test(shown) && /reads it before it goes out\. Don’t name anyone/.test(shown) && !/stays hidden/.test(shown), 'ticked: at once what those churches will see, and who reads it');
  await s.page.fill(line(D2, 0), 'Phone 082 555 0123');
  check(await s.page.isDisabled(tick(D2, 0)) && !(await s.page.isChecked(tick(D2, 0))) && /An answer with a phone number in it can’t be shared\./.test(await qa(D2, 0).textContent()) && await s.page.evaluate(k => document.activeElement.dataset.k === k, D2 + '|0'), 'a phone number in the line: it can’t be ticked, said beside the box, and the typing goes on');
  await s.page.fill(line(D2, 0), 'The roof is on!');
  check(await s.page.isChecked(tick(D2, 0)), '… taken out again: their tick is back');
  await narrow('the answers page, with the preview,');
  await s.page.click('[data-act="support:ansdone"]'); await s.page.waitForSelector('.sp-send'); await s.settle();
  await narrow('after Done, with the Send panel,');
  check(/1 answer is ready to share/.test(await main()) && !!(await s.page.$('.sp-send [data-act="support:thanksin"].soft')) && await s.page.locator('main .btn.soft').count() === 1 && !(await officeDocs())[T(D2, 0)], 'Done: the tick is kept, “1 answer is ready to share”, sign in first; nothing has left the church');
  await s.page.evaluate(m => { window.__fake.office.nextUser = { email: m, provider: 'google.com' }; }, LINDA);
  await s.page.click('[data-act="support:thanksin"]'); await s.page.waitForSelector('[data-act="support:thankssend"]');
  await s.page.click('[data-act="support:thankssend"]');
  check(await has(/Waiting to be checked/) && !!(await officeDocs())[T(D2, 0)] && !(await s.page.$('.sp-send [data-act="support:thankssend"]')), 'Send to the prayer circle: the office has it, and it says waiting to be checked');
  const sentA = await s.docsNow(), sentOfficeA = await officeDocs();
  await finish(s);

  // At most three
  await open(church(d => { const h = d['settings/prayerCards']; h.sent.v = D3; h.sent.vs = [D1, D2, D3]; }), office0(), null); await gotoAnswers();
  for (const [day, i] of [[D3, 0], [D3, 1], [D2, 1]]) { await choose(day, i, 'yes'); await s.page.check(tick(day, i)); }
  await choose(D1, 1, 'yes');
  check(await s.page.isDisabled(tick(D1, 1)) && /You can share three answers each time\./.test(await qa(D1, 1).textContent()), 'a fourth can’t be ticked, and why');
  await s.page.uncheck(tick(D3, 0));
  check(!(await s.page.isDisabled(tick(D1, 1))), '… one unticked: the fourth is offered'); await finish(s);

  // Where each one stands
  const stands = async (change, o, expect, what) => {
    await open(sentA, Object.assign({}, sentOfficeA), LINDA); await s.page.evaluate(([t, x]) => { if (x) Object.assign(window.__fake.office.docs[t], x); else delete window.__fake.office.docs[t]; }, [T(D2, 0), change]);
    await gotoAnswers(); check(await has(expect), what); if (o) await o(); await finish(s);
  };
  await stands({ wait: false, ok: true }, null, /Checked – goes out on Monday/, 'checked: goes out on Monday');
  await stands({ wait: false, ok: true, went: '2027-06-07', n: 14 }, null, /Shared with 14 churches on Mon 7 Jun 2027/, 'gone out: with how many churches, and when');
  await stands({ wait: false, ok: true, went: '2027-06-07', n: 1 }, null, /Shared with 1 church on /, '… one church');
  await stands({ wait: false, ok: true, went: '2027-06-07', n: 0 }, null, /No church had been given this request, so there was nobody to tell/, 'nobody had been given the request');
  await stands(null, null, /Not in the prayer circle any more/, 'gone from the office without going out');
  await stands({ wait: false, ok: false, why: 'Please leave out the street.' }, async () => {
    await s.page.click('[data-act="support:thanksedit"]');
    check(await s.page.evaluate(k => document.activeElement.dataset.k === k, D2 + '|0'), '… “Change this answer” goes to its line');
    await s.page.fill(line(D2, 0), 'The roof is on, praise God!'); await s.page.click('[data-act="support:ansdone"]'); await s.page.waitForSelector('[data-act="support:thankssend"]');
    await s.page.click('[data-act="support:thankssend"]');
    check(await has(/Waiting to be checked/) && (await officeDocs())[T(D2, 0)].thanks === 'The roof is on, praise God!', '… changed and sent again: it waits again');
  }, /Sent back: Please leave out the street\./, 'sent back: the reason');

  // Untick and Done takes it back
  await open(sentA, Object.assign({}, sentOfficeA), LINDA); await gotoAnswers(); await has(/Waiting to be checked/);
  await s.page.uncheck(tick(D2, 0)); await s.page.click('[data-act="support:ansdone"]');
  check(await s.page.waitForFunction(t => !window.__fake.office.docs[t], T(D2, 0), { timeout: 8000 }).then(() => true, () => false) && !(await s.page.$('[data-act="support:thankssend"]')), 'unticked and Done, on the church’s account: gone from the office, with no Send');
  await finish(s);
  // … by somebody else: told whom to ask
  const thandiDocs = d => { const c = JSON.parse(J(d)); c['settings/church'].pastorCan = ['settings']; c['roles/' + THANDI].can = ['settings']; return c; };
  await open(thandiDocs(sentA), Object.assign({}, sentOfficeA), null, THANDI); await gotoAnswers();
  await s.page.uncheck(tick(D2, 0)); await s.page.click('[data-act="support:ansdone"]'); await s.page.waitForSelector('.sp-amen-panel'); await s.settle();
  check(await has(/Ask Linda [A-Za-z ]+ to open Answers to prayer: it is taken back when they do\./) && !!(await officeDocs())[T(D2, 0)], 'unticked by somebody else: “Ask {name} …: it is taken back when they do”');
  await s.page.click('[data-act="support:ansagain"]'); await choose(D1, 1, 'yes'); await s.page.check(tick(D1, 1)); await s.page.click('[data-act="support:ansdone"]'); await s.page.waitForSelector('.sp-send');
  check(await has(/Ask Linda [A-Za-z ]+ to open Answers to prayer and tap Send/) && !(await s.page.$('[data-act="support:thankssend"]')), '… and after a tick of their own: “Ask {name} to open Answers to prayer and tap Send”');
  await finish(s);
  // Another account; the Android app
  await open(church(), office0(), 'someone.else@example.com'); await gotoAnswers(); await choose(D2, 0, 'yes'); await s.page.check(tick(D2, 0)); await s.page.click('[data-act="support:ansdone"]');
  await s.page.click('[data-act="support:thankssend"]');
  check(await has(/registered with Church & Trellis’s office by another Google account/) && !(await s.page.$('[data-act="support:thankssend"]')) && !(await officeDocs())[T(D2, 0)], 'another Google account: told so, and nothing is sent');
  await finish(s);
  s = await session(LINDA, church(), { app: {} }); await bothOn(); await putOffice(office0(), null); await gotoAnswers(); await choose(D2, 0, 'yes'); await s.page.check(tick(D2, 0)); await s.page.click('[data-act="support:ansdone"]'); await s.page.waitForSelector('.sp-send');
  check(/Send it from a browser/.test(await main()) && !(await s.page.$('[data-act="support:thankssend"], [data-act="support:thanksin"]')), 'in the Android app: send it from a browser');
  await finish(s);
  // A hidden church
  await open(church((d, st) => { st.prayerCard.discreet = true; const h = d['settings/prayerCards']; [D2, D3].forEach(x => { h.cards[x].discreet = true; }); }), office0(), null); await gotoAnswers();
  await choose(D2, 0, 'yes'); await choose(D2, 1, 'yes');
  check(/went out with your church’s name/.test(await qa(D2, 0).textContent()), 'a hidden church: not a request that went out with its name');
  await s.page.check(tick(D2, 1)); shown = await qa(D2, 1).locator('.sp-shared-as').textContent();
  check(/A church in Southern Africa gives thanks/.test(shown) && !/Howick/.test(shown) && /Your church stays hidden: no name, no town/.test(shown), '… the preview has no name and no town, and says to take care');
  await s.page.fill(line(D2, 1), 'Rain at last in Howick');
  check(await s.page.isDisabled(tick(D2, 1)) && /your church’s name or town/.test(await qa(D2, 1).textContent()), '… and a line with its town can’t be shared');
  await finish(s);

  // Our past prayer cards
  const out = JSON.parse(J(sentA)); Object.assign(out['settings/prayerCards'].cards[D2].review.points[0].sent, { went: mondayNow, n: 14 });
  await open(out, Object.assign({}, sentOfficeA), LINDA); await s.go('support/card'); await s.page.click('#sp-past summary'); await s.page.waitForSelector('.sp-past-share'); await s.settle();
  check(/Shared with 14 churches/.test(await s.page.textContent('.sp-past-share')), 'a past card: “Shared with 14 churches” beside the answer');
  await s.page.click('[data-act="support:thanksback"]'); check(!!(await officeDocs())[T(D2, 0)], '… Take it back asks once more');
  await s.page.click('[data-act="support:thanksback"]');
  check(await s.page.waitForFunction(t => !window.__fake.office.docs[t], T(D2, 0), { timeout: 8000 }).then(() => true, () => false) && await s.page.waitForFunction(() => !document.querySelector('[data-act="support:thanksback"]'), null, { timeout: 8000 }).then(() => true, () => false), '… and then it is gone from the office');
  await finish(s);

  // What a church receives: a member's Home, an Administrator's Home, Churches to pray for
  await open(received(church(), three), {}, null, 'grace.ndlovu@example.com'); await s.go('help'); await s.go('home');
  check(await has(/Answered prayer/) && await s.page.locator('.sp-answered .sp-answer').count() === 2, 'a member’s Home: two of this week’s answers');
  const home1 = await s.page.textContent('.sp-answered');
  check(/Hope Church gives thanks.*You prayed for them in [A-Z][a-z]+.*Rain 1.*Answered.*It rained/.test(home1) && /A church in East Asia gives thanks/.test(home1) && /Partly answered/.test(home1), '… who gives thanks, when they prayed, the request and the answer');
  check(!(await s.page.$('.sp-answered a[href="#/support/pray"]')), '… a member can’t open Churches to pray for, so no link there');
  await s.page.click('[data-act="support:thanksall"]');
  check(await s.page.locator('.sp-answered .sp-answer').count() === 3 && !(await officeCalls()).length, '… the other one is shown on Home instead, and the office is never called');
  await narrow('Home with the answers');
  await finish(s);
  await open(received(church(), three), {}, null); await s.go('help'); await s.go('home'); await has(/Answered prayer/);
  check(!!(await s.page.$('.sp-answered a[href="#/support/pray"]')), 'an Administrator’s Home: “See all”');
  await s.go('support/pray'); await s.page.waitForSelector('.sp-answered');
  check(await s.page.locator('.sp-answered .sp-answer').count() === 4, 'Churches to pray for: all of the last four weeks');
  await narrow('Churches to pray for with the answers');
  await s.page.evaluate(() => Store.setSettings({ support: { plan: 'month', cardsOff: true } })); await s.settle(); await s.go('home');
  check(!(await s.page.$('.sp-answered')), 'the weekly card turned off: nothing on Home'); await finish(s);
  await open(church(), {}, null); await s.go('support/pray'); await s.settle();
  check(!(await s.page.$('.sp-answered')), 'no answers: no empty section'); await finish(s);
  {
    const context = await ctx.browser.newContext({ serviceWorkers: 'block' }), page = await context.newPage(), errs = [];
    page.on('pageerror', e => errs.push(e.message));
    await page.route(u => !u.href.startsWith('http://127.0.0.1'), x => x.abort());
    await page.goto(ctx.BASE + '?demo'); await page.selectOption('#si-any', 'p01'); await page.click('[data-act="hub:signinany"]'); await page.waitForSelector('.app');
    check(!(await page.$('.sp-answered')), 'the demo, sharing off: no answers on Home');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => { location.hash = '#/support/pray'; }); await page.click('[data-act="support:prayed"]'); await page.waitForSelector('p.sp-amen');
    check(await page.$eval('p.sp-amen', e => { const c = getComputedStyle(e), ok = document.createElement('i'); ok.style.color = 'var(--ok)'; e.after(ok); const green = getComputedStyle(ok).color; ok.remove();
      return c.color === green && c.paddingTop === '0px' && c.paddingLeft === '0px' && c.borderTopWidth === '0px' && c.backgroundImage === 'none' && document.documentElement.scrollWidth <= 390; }),
      '“Amen – thank you for praying” is a small green line with no box around it');
    await page.evaluate(() => { location.hash = '#/home'; }); await page.waitForFunction(() => !document.querySelector('.sp-pray-grid'));   // away again, so that the next line opens the page afresh
    await page.evaluate(() => { Coffee.CIRCLE_LIVE = true; Coffee.THANKS_LIVE = true; location.hash = '#/support/pray'; }); await page.waitForSelector('.sp-answered');
    const two = await page.textContent('.sp-answered');
    check(await page.locator('.sp-answered .sp-answer').count() === 2 && /Hope Chapel gives thanks/.test(two) && /A church in East Asia gives thanks/.test(two), 'the demo, switched on: two made-up answers, one from a hidden church');
    await page.evaluate(() => { location.hash = '#/support/answers'; }); await page.waitForSelector('.sp-qs');
    await page.click('[data-act="support:answer"][data-v="yes"]'); await page.check('[data-share]'); await page.click('[data-act="support:ansdone"]');
    await page.click('[data-act="support:thankssend"]');
    check(await page.waitForFunction(() => /This is the demo: nothing is sent\./.test(document.querySelector('#toast').textContent)).then(() => true, () => false) && !errs.length, '… an answer can be ticked, and Send says that nothing is sent' + errs.join(' '));
    await context.close();
  }
  }

  // The demo: the history is kept apart from the church's settings there too (js/store.js careLocal – the check near line 4666)
  {
    const context = await ctx.browser.newContext({ serviceWorkers: 'block' }), page = await context.newPage();
    await page.route(u => !u.href.startsWith('http://127.0.0.1'), x => x.abort());
    await page.goto(ctx.BASE + '?demo'); await page.selectOption('#si-any', 'p01'); await page.click('[data-act="hub:signinany"]'); await page.waitForSelector('.app');
    const demoOut = await page.evaluate(async () => {
      const sample = await Store.cardHistory(), day = await Store.cardSave({ points: ['Rain'], discreet: false, updated: Hub.today() });
      const st = Store.settings(), kept = JSON.parse(localStorage.getItem('church_hub_demo_v1') || '{}'), after = await Store.cardHistory();
      return { sample, day, today: Hub.today(), after: after.length, mixed: 'cards' in st || 'updatedAt' in st, kept: !!(kept.prayerCards && kept.prayerCards.cards && kept.prayerCards.cards[day]) };
    });
    check(demoOut.sample.length === 8 && demoOut.sample.filter(c => c.discreet).length === 1 && demoOut.sample.filter(c => c.hadPhoto).length === 2 && demoOut.sample[0].day < demoOut.today, 'the demo church has eight earlier prayer cards');
    check(demoOut.day === demoOut.today && demoOut.after === 9 && !demoOut.mixed && demoOut.kept, 'in the demo the history is a record of its own too – never merged into the church’s settings');
    await context.close();
  }

  // A member: no Subscription page
  s = await session('grace.ndlovu@example.com', seedDocs());
  await s.go('support'); check(!/Choose your coffee/.test(await s.text()), 'members can’t open the Subscription page');
  await finish(s);

  /* ---------- typing on the prayer card page is never wiped by a change from another device (prayer-cards-office-ready) ---------- */
  console.log('Typing on the prayer card:');
  for (const on of [false, true]) {
    const said = on ? 'switch on: ' : 'switch off: ';
    s = await session(LINDA, seedDocs());
    if (on) await live();
    await s.go('support/card'); await s.settle();
    if (on) { await s.page.waitForTimeout(4500); await s.settle(); }   // past Store's first fetch from the office
    // Another device saves something in settings/church: the same way it arrives in real life, a new snapshot of the record.
    // Each time, wait until the Store has told the app "something changed" (its own listener comes first, so the page has been
    // redrawn, or left alone, by then) – a fixed pause would pass without proving anything when the computer is busy.
    await s.page.evaluate(() => { window.__told = 0; Store.onRemoteChange(() => window.__told++); });
    let n = 0;
    const elsewhere = async (change) => {
      const before = await s.page.evaluate(() => window.__told);
      await s.page.evaluate(([c, at]) => {
        const F = window.__fake, d = JSON.parse(JSON.stringify(F.docs['settings/church']));
        Object.assign(d, { circleAt: at }, c ? { prayerCard: Object.assign({}, d.prayerCard, c) } : {});
        F.docs['settings/church'] = d; F.redeliver();
      }, [change, '2026-12-23.' + (++n)]);
      await s.page.waitForFunction(([at, b]) => Store.settings().circleAt === at && window.__told > b, ['2026-12-23.' + n, before], { timeout: 15000 });
    };
    const blur = () => s.page.evaluate(() => document.activeElement && document.activeElement.blur());
    const value = sel => s.page.inputValue(sel);
    await elsewhere({ place: 'Saved elsewhere' });
    check(await value('#sp-place') === 'Saved elsewhere', said + 'an untouched form still shows a change from another device');
    await s.page.fill('#sp-pt0', 'Typed, not saved'); await blur(); await elsewhere();
    check(await value('#sp-pt0') === 'Typed, not saved', said + 'typing survives a change that arrives while the cursor is outside the box');
    await s.page.click('#sp-help'); await s.page.fill('#sp-pt0', ''); await blur(); await elsewhere();
    check(await s.page.isChecked('#sp-help'), said + '… and so does a switch that is not saved yet');
    await s.page.click('#sp-help'); await blur();
    check(!(await s.page.$('.sp-cardform[data-keep]')), said + 'put back as it was, nothing is held back');
    await s.page.fill('#sp-pt0', 'Typed, then saved');
    await s.page.click('[data-act="support:savecard"]'); await s.settle(); await blur();
    await elsewhere({ place: 'Changed after saving' });
    check(await value('#sp-place') === 'Changed after saving' && await value('#sp-pt0') === 'Typed, then saved', said + 'after saving, a change from another device shows again');
    await finish(s);
  }

  /* ---------- the screens (step prayer-cards-office-screens) ---------- */
  console.log('The prayer circle screens:');
  const panel = () => s.page.evaluate(() => (document.querySelector('#sp-office') || {}).textContent || '');
  const waitPanel = re => s.page.waitForFunction(src => new RegExp(src).test((document.querySelector('#sp-office') || {}).textContent || ''), re.source, { timeout: 8000 }).then(() => true, () => false);
  const cardsDocs = () => { const d = seedDocs(); d['settings/church'].prayerCard = { points: ['Rain for our farmers', 'Our youth camp'], place: 'Howick', discreet: false, photo: '', photoOk: false, needsHelp: false, updated: '2026-12-20' }; return d; };
  // Off (as merged): the page is as it was
  s = await session(LINDA, cardsDocs()); await s.go('support/card');
  check(!(await s.page.$('#sp-office')) && /Kept in your own church’s settings until/.test(await s.text()), 'screens, CIRCLE_LIVE off: the prayer card page is as before');
  // On: the first time (with a photo on the card)
  await s.page.evaluate(png => { const st = Store.settings(); Store.setSettings({ prayerCard: Object.assign({}, st.prayerCard, { photo: png, photoOk: true }) }); }, 'data:image/png;base64,' + ctx.PNG.buffer.toString('base64'));
  await s.settle();
  await live(); await s.go('support/pray'); await s.go('support/card');
  await s.page.waitForTimeout(4500); await s.settle();   // past Store's first fetch from the office, which redraws the page
  check(await waitPanel(/Sign in to send/), 'first time: the panel asks to sign in to the office');
  check(/This is exactly what other churches will see/.test(await panel()) && /Christ Church Howick/.test(await panel()) && !(await panel()).includes(PID), '… shows the card as it will go and what registering sends, never the project id');
  check(/belongs to the church, not to one person\. The first account to send becomes your church’s only account/.test(await panel()), '… and says to use a Google account that belongs to the church');
  await s.page.fill('#sp-place', 'typed, not yet saved');
  await s.page.evaluate(m => { window.__fake.office.nextUser = { email: m, provider: 'google.com' }; }, LINDA);
  await s.page.click('[data-act="support:officein"]');
  check(await waitPanel(/Signed in to Church & Trellis’s office as linda/) && await s.page.inputValue('#sp-place') === 'typed, not yet saved', 'after signing in: Send is offered, and unsaved typing in the card form is kept');
  await s.page.fill('#sp-contact', 'office@example.com');
  // Send sends the saved card, so it refuses while the form holds anything unsaved
  const refused = async (what) => {
    await s.page.evaluate(() => { document.querySelector('#toast').textContent = ''; });
    await s.page.click('[data-act="support:sendcard"]');
    const said = await s.page.waitForFunction(() => /Save your changes first\./.test(document.querySelector('#toast').textContent), null, { timeout: 3000 }).then(() => true, () => false);
    await s.settle();
    check(said && !(await officeDocs())['cards/' + PID], 'unsaved ' + what + ': “Save your changes first.”, and nothing is sent');
  };
  await refused('town or area');
  check(await s.page.inputValue('#sp-place') === 'typed, not yet saved', '… and what was typed is still there');
  const savedPlace = await s.page.evaluate(() => Store.settings().prayerCard.place || '');
  await s.page.fill('#sp-place', savedPlace);
  const savedPoint = await s.page.inputValue('#sp-pt0');
  await s.page.fill('#sp-pt0', 'A new prayer point'); await refused('prayer point');
  check(await s.page.inputValue('#sp-pt0') === 'A new prayer point', '… and the new prayer point is still there');
  await s.page.fill('#sp-pt0', savedPoint);
  await s.page.click('#sp-help'); await refused('“help paying” switch'); await s.page.click('#sp-help');
  if (await s.page.$('#sp-photook')) { await s.page.click('#sp-photook'); await refused('photo tick box'); await s.page.click('#sp-photook'); }
  else check(false, 'the test card has a photo tick box');
  await s.page.evaluate(() => { const i = document.querySelector('.sp-cardform .sp-photo > img'); i.setAttribute('src', 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'); });
  await refused('photo');
  await s.page.evaluate(() => { const i = document.querySelector('.sp-cardform .sp-photo > img'); i.setAttribute('src', Store.settings().prayerCard.photo); });
  await s.page.fill('#sp-place', savedPlace + '  ');   // spaces at the end are not a change
  await s.page.click('[data-act="support:sendcard"]');
  check(await waitPanel(/Waiting to be checked/), 'nothing unsaved: Send, then waiting to be checked');
  check((await officeDocs())['churches/' + PID].contactEmail === 'office@example.com', '… the contact address typed is the one registered');
  await s.page.setViewportSize({ width: 390, height: 844 });
  check(await s.page.evaluate(() => document.documentElement.scrollWidth <= 390), '… and it fits a phone (390px)');
  // Changed: offered again
  await s.page.fill('#sp-place', 'Howick'); await s.page.fill('#sp-pt1', 'A new hall'); await s.page.click('[data-act="support:savecard"]');
  check(await waitPanel(/Your card has changed since you last sent it/), 'a saved change is offered to be sent again');
  await s.settle();
  check(Object.values((await s.docsNow())['settings/prayerCards'].cards).some(c => c.points[1] === 'A new hall'), '… and saving added it to the history');
  await s.page.click('[data-act="support:sendcard"]');
  check(await s.page.waitForFunction(() => { const t = document.querySelector('#sp-office').textContent; return /Waiting to be checked/.test(t) && !/has changed since/.test(t); }, null, { timeout: 8000 }).then(() => true, () => false), '… sent again: no longer offered');
  await s.settle();
  // Sent back
  const sentDocs = await s.docsNow(), sentOffice = await officeDocs();
  sentOffice['cardChecks/demo-church-hub'] = { v: sentDocs['settings/prayerCards'].sent.v, state: 'back', why: 'Please leave out the phone number.' };
  await finish(s);
  s = await session(LINDA, sentDocs); await live();   // a new visit: the office is asked again
  await s.page.evaluate(([o, m]) => { Object.assign(window.__fake.office.docs, o); window.__fake.office.user = { email: m, provider: 'google.com' }; }, [sentOffice, LINDA]);
  await s.go('support/card');
  check(await waitPanel(/Sent back: Please leave out the phone number/), 'sent back: the reason is shown');
  // Out and back
  await s.page.click('[data-act="support:cardout"]');
  check(await waitPanel(/Your card is out of the circle/), 'take our card out of the circle');
  await s.page.click('[data-act="support:cardin"]');
  check(await s.page.waitForFunction(() => window.__fake.office.docs['cards/demo-church-hub'].out === false && !/out of the circle\./.test(document.querySelector('#sp-office').textContent)).then(() => true, () => false), '… and put it back');
  await s.page.evaluate(() => { window.__fake.office.failSet = /^cards\//; window.__fake.office.down = true; });
  await s.page.click('[data-act="support:cardout"]');
  check(await s.page.waitForFunction(() => /That didn’t go through\. Please try again\./.test(document.body.textContent)).then(() => true, () => false), '… a failure says it didn’t go through');
  await s.page.evaluate(() => { window.__fake.office.failSet = null; window.__fake.office.down = false; });
  const screensCarry = await s.docsNow();
  await finish(s);
  // The office can't be reached: nothing is sent later by itself, so the page doesn't say so
  s = await session(LINDA, screensCarry); await live();
  await s.page.evaluate(m => { window.__fake.office.user = { email: m, provider: 'google.com' }; window.__fake.office.down = true; }, LINDA);
  await s.go('support/card');
  check(await waitPanel(/Couldn’t reach the office – please try again later/) && !/sent later/.test(await panel()), 'the office unreachable: “please try again later”');
  await finish(s);
  // Another account
  s = await session(LINDA, screensCarry); await live();
  await s.page.evaluate(() => { window.__fake.office.user = { email: 'someone.else@example.com', provider: 'google.com' }; });
  await s.go('support/card');
  check(await waitPanel(/Ask .+ to send it/) && !/@example\.com.*to send it/.test(await panel()), 'signed in as another account: “Ask {name} to send it”, by name');
  await finish(s);
  // A Pastor with the "settings" tick, sending before any Administrator has (the church has no settings/prayerCards yet)
  const pastorDocs = can => { const d = cardsDocs(); d['settings/church'].pastorCan = can; d['roles/' + THANDI].can = can; return d; };
  s = await session(THANDI, pastorDocs(['settings'])); await live(); await s.go('support/card');
  check(await waitPanel(/Sign in to send/), 'a Pastor with the “settings” tick sees the panel');
  await s.settle(); docs = await s.docsNow();
  check(Object.keys(docs['settings/prayerCards']).sort().join() === 'cards,updatedAt' && docs['settings/prayerCards'].cards['2026-12-20'].by === '', '… and opening the page keeps the card the church has now (only that: no key, nothing sent)');
  await s.page.fill('#sp-pt1', 'A Pastor’s point'); await s.page.click('[data-act="support:savecard"]'); await s.settle();
  docs = await s.docsNow();
  check(((docs['settings/prayerCards'] || {}).cards || {})[docs['settings/church'].prayerCard.updated].points[1] === 'A Pastor’s point', '… saving the card adds it to the church’s history');
  await finish(s);
  s = await session(THANDI, pastorDocs(['settings'])); await live(); await s.go('support/card'); await waitPanel(/Sign in to send/);
  await s.page.evaluate(() => { window.__fake.office.nextUser = { email: 'office@example.com', provider: 'google.com' }; });
  await s.page.click('[data-act="support:officein"]'); await waitPanel(/Signed in to Church & Trellis’s office as office/);
  await s.page.click('[data-act="support:sendcard"]');
  const sentOk = await waitPanel(/Waiting to be checked/); await s.settle(); docs = await s.docsNow();
  const pc = docs['settings/prayerCards'] || {}, thandi = docs['roles/' + THANDI].personId;
  check(sentOk && /^[A-Za-z0-9_-]{32}$/.test(pc.key || '') && pc.ownerId === thandi && pc.sent.by === thandi && (await officeDocs())['cards/' + PID].key === pc.key, '… and sends it first: the church’s record and key are made, and the office has the card');
  await s.page.click('[data-act="support:cardout"]'); const wentOut = await waitPanel(/Your card is out of the circle/);
  await s.page.click('[data-act="support:cardin"]'); await s.page.waitForFunction(() => window.__fake.office.docs['cards/demo-church-hub'].out === false).catch(() => {}); await s.settle();
  check(wentOut && (await s.docsNow())['settings/prayerCards'].sent.out === false, '… takes it out and puts it back');
  check((await call('circleFetch')).ok.state === 'skipped' && !(await s.docsNow())['settings/circle'], '… but only an Administrator’s app fetches this week’s card');
  const byPastor = await s.docsNow(), byPastorOffice = await officeDocs();
  await finish(s);
  // The Administrator carries on from there, with the same church office account
  s = await session(LINDA, byPastor); await live();
  await s.page.evaluate(o => { Object.assign(window.__fake.office.docs, o); window.__fake.office.user = { email: 'office@example.com', provider: 'google.com' }; }, byPastorOffice);
  check((await call('cardStatus')).ok.state === 'waiting' && !!(await call('cardSend')).ok && (await s.docsNow())['settings/prayerCards'].key === pc.key, 'an Administrator carries on with the same office account and the same key');
  // Viewing as a Pastor: nothing can be sent
  await s.page.evaluate(() => Store.preview('pastor'));
  check(await s.page.evaluate(() => Store.preview() === 'pastor') && (await call('cardSend')).code === 'office/not-allowed' && (await call('cardOut', true)).code === 'office/not-allowed' && (await call('cardStatus')).ok.state === 'off' && (await call('officeEmail')).ok === '' && (await call('officeSignIn')).code === 'office/off',
    '… but not while viewing as a Pastor, even one who may send');
  await finish(s);
  // A Pastor without the tick
  s = await session(THANDI, pastorDocs(['rosters'])); await live(); await s.go('support/card');
  await s.page.evaluate(() => { window.__fake.office.user = { email: 'office@example.com', provider: 'google.com' }; });
  check(!(await s.page.$('#sp-office')) && !(await s.page.$('.sp-cardform')) && (await call('cardSend')).code === 'office/not-allowed' && (await call('cardOut', true)).code === 'office/not-allowed' && (await call('cardStatus')).ok.state === 'off'
    && (await call('officeEmail')).ok === '' && (await call('officeSignIn')).code === 'office/off' && (await call('cardCatchUp')).ok === '', 'a Pastor without the tick sees no panel and can’t send, take out or sign in');
  check((await officeCalls()).length === 0 && !(await s.docsNow())['settings/prayerCards'], '… and nothing reaches the office or the church’s record');
  await finish(s);
  // The Senior Pastor goes by their own ticks (seniorCan), the other Pastors by theirs (pastorCan) – the page and the Store agree (Architect's read)
  const seniorDocs = (own, others) => { const d = cardsDocs(), r = d['roles/' + THANDI]; d['settings/church'].seniorPastorId = r.personId; d['settings/church'].seniorCan = own; d['settings/church'].pastorCan = others; r.can = own; return d; };
  s = await session(THANDI, seniorDocs(['settings'], ['rosters'])); await live(); await s.go('support/card');
  check(await waitPanel(/Sign in to send/) && await s.page.evaluate(() => Hub.can('support.manage')) && (await call('cardStatus')).ok.state !== 'off', 'the Senior Pastor with the “settings” tick of their own may send, though the other Pastors may not');
  await finish(s);
  s = await session(THANDI, seniorDocs(['rosters'], ['settings'])); await live(); await s.go('support/card');
  await s.page.evaluate(() => { window.__fake.office.user = { email: 'office@example.com', provider: 'google.com' }; });
  check(!(await s.page.$('#sp-office')) && !(await s.page.evaluate(() => Hub.can('support.manage'))) && (await call('cardSend')).code === 'office/not-allowed' && (await call('cardStatus')).ok.state === 'off' && (await call('officeEmail')).ok === '' && (await officeCalls()).length === 0,
    '… and a Senior Pastor without it may not, though the other Pastors have it');
  await finish(s);
  // The Android app
  s = await session(LINDA, cardsDocs(), { app: {} }); await live(); await s.go('support/card');
  check(await waitPanel(/Send it from a browser/) && !(await s.page.$('[data-act="support:officein"]')), 'in the Android app: send it from a browser');
  await finish(s);
  // Home and “pay for another church”, from the church’s copy
  const copy = cardsDocs();
  const c = (id, t, help) => ({ id, discreet: false, title: t, place: 'Nairobi, Kenya', region: 'East Africa', where: null, photo: '', points: ['Pray for ' + t], needsHelp: !!help });
  const today = new Date().toISOString().slice(0, 10);
  copy['settings/circle'] = { weeks: {}, need: [c('circleCCCCCCCCCC', 'Small Church', true)], count: 4, madeAt: today, sig: '0a1b2c3d4e5f', triedOn: today };
  copy['settings/church'].circleAt = today + '.0a1b2c3d4e5f';
  const monday = (d => { d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })(new Date());
  copy['settings/circle'].weeks[monday] = c('circleAAAAAAAAAA', 'Hope Church');
  s = await session('grace.ndlovu@example.com', copy); await live(); await s.go('help'); await s.go('home');
  check(await s.page.waitForFunction(() => /Hope Church/.test(document.querySelector('main').textContent)).then(() => true, () => false), 'a member’s Home shows this week’s card from the church’s copy');
  await finish(s);
  s = await session(LINDA, copy); await live(); await s.page.evaluate(() => Store.circleNow()); await s.page.waitForFunction(() => Store.circleNow()); await s.go('support/pray');
  check(/Hope Church/.test(await s.text()) && /4 churches pray for each other/.test(await s.text()) && !(await s.page.$('.sp-all')), 'Churches to pray for: this week’s card and how many, not the whole list');
  await s.go('support'); await s.page.click('[data-act="support:who"][data-w="other"]');
  check(/Small Church/.test(await s.text()) && !!(await s.page.$('[data-act="support:other"][data-id="circleCCCCCCCCCC"]')), 'pay for another church lists the churches asking for help, by circle id');
  await finish(s);

  /* ---------- the owner's page: Churches to confirm, Cards to check ---------- */
  console.log('The owner’s page, churches to confirm and cards to check:');
  {
    const context = await ctx.browser.newContext({ serviceWorkers: 'block' }), page = await context.newPage(), errs = [];
    page.on('pageerror', e => errs.push(e.message));
    await page.route(u => !u.href.startsWith('http://127.0.0.1'), x => x.fulfill({ contentType: 'text/javascript', body: '' }));
    await page.route(u => /\/js\/office-config\.js$/.test(u.pathname), x => x.fulfill({ contentType: 'text/javascript', body: "window.CHURCH_TRELLIS_OFFICE = { apiKey: 'k', projectId: 'p' };" }));
    await page.addInitScript(() => {
      const card = (title, extra) => Object.assign({ card: { discreet: false, title, place: 'Howick', region: 'Southern Africa', points: ['<b>Rain</b>'], needsHelp: false }, photo: '', v: '2026-12-21', key: 'k'.repeat(32), out: false, wait: true, sentAt: 100 }, extra);
      const D = window.__D = { 'owners/andy@example.com': {},
        'churches/aaa-church': { name: 'First Church', country: 'South Africa', ownerEmail: 'a@example.com', contactEmail: 'a@example.com', createdAt: 1, verified: true },
        'churches/bbb-church': { name: 'Second Church', country: 'Lesotho', ownerEmail: 'b@example.com', contactEmail: 'b@example.com', createdAt: 2, verified: true },
        'churches/new-church-cd34': { name: '<i>New</i> Church', country: 'Kenya', ownerEmail: 'c@example.com', contactEmail: 'office@example.com', createdAt: Date.UTC(2026, 11, 20) },
        'churches/old-church-ef56': { name: 'Old Church', country: 'Peru', ownerEmail: 'd@example.com', contactEmail: 'd@example.com', createdAt: Date.UTC(2026, 11, 1), verified: 'true' },
        'reports/old-church-ef56': {},
        'approved/old-church-ef56': {}, 'cardChecks/old-church-ef56': {}, 'grants/old-church-ef56': {},
        'cards/aaa-church': card('First Church'), 'cards/bbb-church': card('Second Church', { photo: 'data:image/gif;base64,AAAA' }),
        'cards/new-church-cd34': card('New Church', { photo: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' }) };
      const snap = p => ({ id: p.split('/')[1], exists: p in D, data: () => JSON.parse(JSON.stringify(D[p])) });
      window.__deleted = [];
      const ref = p => ({ path: p, get: () => Promise.resolve(snap(p)), delete: () => { delete D[p]; return Promise.resolve(); } });
      const query = (name, only) => ({ get: () => Promise.resolve({ forEach: f => Object.keys(D).filter(p => p.startsWith(name + '/') && (!only || D[p][only[0]] === only[1])).forEach(p => f(snap(p))) }),
        orderBy: (k, way) => ({ limit: n => ({ get: () => { window.__asked.push([name, k, way, n].join(' ')); return Promise.resolve({ forEach: f => Object.keys(D).filter(p => p.startsWith(name + '/')).sort((a, b) => D[b][k] - D[a][k]).slice(0, n).forEach(p => f(snap(p))) }); } }) }) });
      window.__asked = []; window.__names = [];
      const write = { set: (r, d) => { D[r.path] = d; }, update: (r, d) => { Object.assign(D[r.path], d); }, delete: r => { window.__deleted.push(r.path); delete D[r.path]; } };
      const db = { doc: ref, collection: n => Object.assign(query(n), { doc: id => ref(n + '/' + id), where: (f, op, v) => query(n, [f, v]) }),
        runTransaction: fn => Promise.resolve(fn(Object.assign({ get: r => r.get() }, write))), batch: () => Object.assign({ commit: () => Promise.resolve() }, write) };
      const auth = { onAuthStateChanged: cb => setTimeout(() => cb({ email: 'andy@example.com' }), 0), signOut: () => {} };
      const app = { auth: () => auth, firestore: () => db };
      window.firebase = { app: n => { window.__names.push(n); throw new Error('not made yet'); }, initializeApp: (c, n) => { window.__names.push(n); return app; }, firestore: { FieldValue: { serverTimestamp: () => 'now' } }, auth: { GoogleAuthProvider: function () {} } };
    });
    await page.goto(ctx.BASE.replace('index.html', 'office.html'));
    await page.waitForSelector('#cards-list .card');
    // Churches to confirm
    await page.waitForSelector('#confirm-list .card');
    const entry = name => page.locator('#confirm-list .card').filter({ hasText: name }), said = t => page.waitForFunction(t => document.querySelector('#confirm-msg').textContent.includes(t), t).then(() => true, () => false);
    const list = await page.textContent('#confirm-list');
    check(await page.evaluate(() => window.__names.length === 2 && window.__names.every(n => n && n !== 'office' && n !== '[DEFAULT]')), 'the page signs in to the office under a name of its own, never the church app’s');
    check(await page.evaluate(() => window.__asked.join() === 'churches createdAt desc 30'), 'one question for the newest 30 registrations');
    check(await page.locator('#confirm-list .card').count() === 2 && /<i>New<\/i> Church · Kenya.*new-church-cd34.*Registered by c@example\.com on 2026-12-20.*Contact address: office@example\.com.*Old Church/.test(list) && !/First Church/.test(list), 'the churches not confirmed yet, newest first, as plain text: name, country, id, who registered it and when, contact address (a tick typed as a word is no tick)');
    check(await page.isVisible('#confirm-head') && /Only confirm a church you set up yourself/.test(await page.textContent('#confirm-head')), 'above them: when to confirm a church');
    const newCard = () => page.locator('#cards-list .card').filter({ hasText: 'New Church' });
    check(await newCard().locator('img').count() === 0 && await newCard().getByRole('button', { name: 'Send it out' }).count() === 0 && /Confirm this church first/.test(await newCard().textContent()), 'a card from a church not confirmed yet: no photo, no Send it out, and a line saying to confirm it first');
    await page.setViewportSize({ width: 390, height: 844 });
    await entry('New').locator('.row-menu summary').click();
    check(await page.evaluate(() => { const p = document.querySelector('#confirm .row-menu[open] .pop').getBoundingClientRect(); return p.left >= 0 && p.right <= 390 && document.documentElement.scrollWidth <= 390; }), 'it fits a phone, with its menu open');
    await entry('New').locator('.row-menu summary').click(); await page.setViewportSize({ width: 1280, height: 800 });
    await page.evaluate(() => { window.__D['churches/new-church-cd34'].ownerEmail = 'other@example.com'; });
    await entry('New').getByRole('button', { name: 'Confirm this church' }).click();
    check(await said('changed while you were looking') && await page.evaluate(() => !window.__D['churches/new-church-cd34'].verified) && /other@example\.com/.test(await entry('New').textContent()), 'a registration that changed while being looked at is not confirmed: it is shown again');
    await entry('New').getByRole('button', { name: 'Confirm this church' }).click();
    check(await said('Its figures appear after the robot’s next run') && await page.evaluate(() => window.__D['churches/new-church-cd34'].verified === true) && await entry('New').count() === 0, 'Confirm this church: the tick is set and it leaves the list');
    check(await newCard().locator('img').waitFor().then(() => true, () => false) && await newCard().getByRole('button', { name: 'Send it out' }).count() === 1, '… and its card now shows its photo and may be sent out');
    await entry('Old').locator('.row-menu summary').click();
    await entry('Old').getByRole('button', { name: 'Remove this registration' }).click();
    check(await page.evaluate(() => !!window.__D['churches/old-church-ef56']), 'Remove this registration asks again first');
    await entry('Old').getByRole('button', { name: /Click again/ }).click();
    check(await said('has been removed') && await page.evaluate(() => !Object.keys(window.__D).some(k => /old-church/.test(k))) && !(await page.isVisible('#confirm-head')), '… then takes the registration and everything kept for it; with nothing left to confirm the heading goes');
    await page.click('#find summary');
    const findChurch = async id => { await page.fill('#find-id', id); await page.click('#find-form button'); await page.waitForFunction(() => document.querySelector('#find-result').firstChild); return page.textContent('#find-result'); };
    check(/No church has registered with that id/.test(await findChurch('nobody-here')) && /not a church id/.test(await findChurch('../owners')), 'Find a church by its id: nothing there, or not an id');
    const found = await findChurch(' New-Church-cd34 '), res = page.locator('#find-result');
    check(/Confirmed/.test(found) && await res.getByRole('button', { name: 'Confirm this church' }).count() === 0 && await res.locator('.row-menu').count() === 0, 'a confirmed church says so, and cannot be removed');
    await res.getByRole('button', { name: 'Not confirmed any more' }).click(); await res.getByRole('button', { name: /Click again/ }).click();
    check(await said('is not confirmed any more') && await page.evaluate(() => window.__D['churches/new-church-cd34'].verified === false) && await res.getByRole('button', { name: 'Confirm this church' }).count() === 1, 'Not confirmed any more: the tick is taken away, and it can be confirmed again');
    await page.waitForFunction(() => /Confirm this church first/.test(document.querySelector('#cards-list').textContent));
    // Cards to check (the stand-in office starts afresh)
    await page.reload(); await page.waitForSelector('#cards-list .card');
    const text = await page.textContent('#cards-list');
    check(/First card from this church/.test(text) && /a@example\.com/.test(text) && /<b>Rain<\/b>/.test(text), 'a first card: the registering address, the warning, and a church’s words as plain text');
    check(/Region \(shown if this church is kept hidden\): Southern Africa/.test(text), 'the region is on the screen too: everything that goes out is seen');
    check(/This photo can’t be shown/.test(text) && await page.locator('#cards-list .card').nth(1).getByRole('button', { name: 'Send it out' }).count() === 0, 'a photo of another kind: not shown, and no Send it out');
    // Changed while looking
    await page.evaluate(() => { window.__D['cards/aaa-church'].sentAt = 101; });
    await page.locator('#cards-list .card').first().getByRole('button', { name: 'Send it out' }).click();
    await page.waitForFunction(() => /changed while you were looking/.test(document.querySelector('#cards-msg').textContent));
    check(await page.evaluate(() => !window.__D['approved/aaa-church']), 'a card that changed while being looked at is not sent out');
    await page.locator('#cards-list .card').first().getByRole('button', { name: 'Send it out' }).click();
    await page.waitForFunction(() => window.__D['approved/aaa-church']);
    const D = await page.evaluate(() => window.__D), a = D['approved/aaa-church'];
    check(Object.keys(a).sort().join() === 'by,card,cid,okAt,photo,regAt,v' && /^[A-Za-z0-9_-]{16}$/.test(a.cid) && a.regAt === 1 && a.by === 'andy@example.com' && D['cardChecks/aaa-church'].state === 'ok' && D['cards/aaa-church'].wait === false, 'Send it out: the approval, what the church is told, and no longer waiting');
    const second = page.locator('#cards-list .card').filter({ hasText: 'Second Church' });
    await second.locator('textarea').fill('That photo, please.'); await second.getByRole('button', { name: 'Send it back' }).click();
    await page.waitForFunction(() => window.__D['cardChecks/bbb-church']);
    check(await page.evaluate(() => window.__D['cardChecks/bbb-church'].state === 'back' && window.__D['cards/bbb-church'].wait === false), 'Send it back, with the reason');
    await page.click('#cards-all summary');
    const row = page.locator('.card-row').filter({ hasText: 'First Church' });
    await row.getByRole('button').click(); await row.getByRole('button', { name: /Click again/ }).click();
    await page.waitForFunction(() => !window.__D['cards/aaa-church']);
    check(await page.evaluate(() => !window.__D['approved/aaa-church'] && !window.__D['cardChecks/aaa-church']), 'Remove takes all three records, after a second click');
    await page.setViewportSize({ width: 390, height: 844 });
    check(await page.evaluate(() => document.documentElement.scrollWidth <= 390) && errs.length === 0, 'the owner’s page fits a phone, with no errors' + errs.join(' '));
    /* Answers to check (step prayer-cards-thanks-screens) */
    await page.setViewportSize({ width: 1280, height: 800 });
    check(/No answers to check\./.test(await page.textContent('#thanks-list')), 'Answers to check: none waiting, and it says so');
    const ans = (pid, x) => Object.assign({ pid, v: '2026-12-21', i: 0, state: 'yes', point: '<b>Rain</b>', thanks: '<i>It rained</i>', on: '2026-12-21', wait: true, sentAt: 500 }, x);
    const first = 'thanks/aaa-church_2026-12-21_0', hid = 'thanks/hid-church_2026-11-02_1';
    const extra = {
      'churches/hid-church': { name: 'Lamp Church', country: 'China', ownerEmail: 'h@example.com', contactEmail: 'h@example.com', createdAt: 3, verified: true },
      'approved/aaa-church': { cid: 'c'.repeat(16), v: '2026-12-21', card: { discreet: false, points: ['<b>Rain</b>'] } },
      'cards/hid-church': { card: { discreet: true, region: 'East Asia', points: ['Courage'] }, v: '2026-12-21', wait: false, sentAt: 1 },
      [first]: ans('aaa-church'),
      [hid]: ans('hid-church', { v: '2026-11-02', i: 1, state: 'part', point: 'Courage', thanks: 'Lamp Church says: write to a@example.com' })
    };
    await page.addInitScript(() => { const x = sessionStorage.getItem('__extra'); if (x) Object.assign(window.__D, JSON.parse(x)); });
    await page.evaluate(x => sessionStorage.setItem('__extra', x), JSON.stringify(extra));
    const again = async () => { await page.reload(); await page.waitForSelector('#thanks-list .card'); };
    await again();
    const answer = name => page.locator('#thanks-list .card').filter({ hasText: name });
    const one = await answer('First Church').textContent(), two = await answer('Lamp Church').first().textContent();
    check(/First Church · South Africa.*Registered by a@example\.com.*<b>Rain<\/b>.*on the card going out now.*Answered.*Thank-you line: <i>It rained<\/i>/.test(one) && !/Hidden church/.test(one), 'an answer waiting: the church and its registering address, the request, where it is from, the answer – all as plain text');
    check(/Hidden church/.test(two) && await answer('Lamp Church').locator('b').textContent() === 'Hidden church' && /from an earlier card.*Partly answered/.test(two), 'a hidden church says so in bold');
    check(/Found in this answer: an email address, the church’s name\. Send it back\./.test(two) && await answer('Lamp Church').getByRole('button', { name: 'Send it out' }).count() === 0, 'an address and the hidden church’s name are pointed out, and it can only be sent back');
    check(/No person who can be worked out/.test(await page.textContent('#thanks')), 'the reminder is above the list');
    await page.setViewportSize({ width: 390, height: 844 });
    check(await page.evaluate(() => document.documentElement.scrollWidth <= 390), '… and it fits a phone');
    await page.setViewportSize({ width: 1280, height: 800 });
    // Changed while looking
    await page.evaluate(k => { window.__D[k].sentAt = 501; }, first);
    await answer('First Church').getByRole('button', { name: 'Send it out' }).click();
    await page.waitForFunction(() => /This answer changed while you were looking\. Look again\./.test(document.querySelector('#thanks-msg').textContent));
    check(await page.evaluate(k => window.__D[k].wait === true && !('ok' in window.__D[k]), first), 'an answer sent again while being looked at is not checked');
    await answer('First Church').getByRole('button', { name: 'Send it out' }).click();
    await page.waitForFunction(k => window.__D[k].wait === false, first);
    let rec = await page.evaluate(k => window.__D[k], first);
    check(JSON.stringify([rec.ok, rec.why, rec.okAt, rec.by, rec.seen]) === JSON.stringify([true, '', 'now', 'andy@example.com', 501]) && rec.point === '<b>Rain</b>' && rec.sentAt === 501, 'Send it out: only the check is written, with the time that was seen');
    await page.waitForFunction(() => !/First Church/.test(document.querySelector('#thanks-list').textContent));
    await answer('Lamp Church').getByRole('button', { name: 'Send it back' }).click();
    check(/Please write why first/.test(await answer('Lamp Church').textContent()), 'Send it back needs a reason');
    await answer('Lamp Church').locator('textarea').fill('Please leave out the address.');
    await answer('Lamp Church').getByRole('button', { name: 'Send it back' }).click();
    await page.waitForFunction(k => window.__D[k].wait === false, hid);
    rec = await page.evaluate(k => window.__D[k], hid);
    check(rec.ok === false && rec.why === 'Please leave out the address.' && rec.seen === 500, '… and writes it for the church to read');
    // Taking one back
    await page.evaluate(([k, v]) => sessionStorage.setItem('__extra', JSON.stringify(Object.assign(JSON.parse(sessionStorage.getItem('__extra')), { [k]: v }))), [first, ans('aaa-church', { wait: false, ok: true })]);
    await page.reload(); await page.waitForSelector('#thanks-list');
    await page.click('#thanks-all summary'); await page.waitForSelector('#thanks-all-list .card');
    await page.getByRole('button', { name: 'Take it back' }).click();
    check(await page.evaluate(k => !!window.__D[k], first), 'Take it back asks again first');
    await page.getByRole('button', { name: 'Click again to take this answer back' }).click();
    check(await page.waitForFunction(k => !window.__D[k], first).then(() => true, () => false), '… then the answer is deleted');
    // Removing a church’s card: its answers go first
    await again();
    await page.click('#cards-all summary'); await page.waitForSelector('#cards-all-list .card-row');
    const cardRow = page.locator('#cards-all-list .card-row').filter({ hasText: 'Lamp Church' });
    await page.evaluate(() => { window.__watch = () => ['thanks/hid-church_2026-11-02_1', 'cards/hid-church'].filter(k => k in window.__D); });
    await cardRow.getByRole('button', { name: 'Remove this church’s card' }).click(); await cardRow.getByRole('button', { name: /Click again/ }).click();
    check(await page.waitForFunction(() => !window.__watch().length).then(() => true, () => false) && await page.evaluate(() => window.__deleted.indexOf('thanks/hid-church_2026-11-02_1') >= 0 && window.__deleted.indexOf('thanks/hid-church_2026-11-02_1') < window.__deleted.indexOf('cards/hid-church')), 'Remove this church’s card deletes its answers too, and first');
    check(errs.length === 0, 'the owner’s page: no errors' + errs.join(' '));
    await context.close();
  }
};
