/* Church & Trellis – browser test, part: Service plan (js/mod-order.js; the rules are tested in tests/order.test.js).
 * One part of tests/app.test.js, which starts the browser and runs every part in turn: node tests/app.test.js
 * The story: a Pastor plans next Sunday evening, saves and sends it; Tim (on the door that evening) sees his part; Anja (not
 * serving) sees This Sunday only; changes after sending; a cancellation made meanwhile; then a phone in three languages. Megan, a service
 * planner the church chose, plans and never sends; Tim ticks the reading he practised. */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session } = ctx;
  console.log('Service plan:');
  const ID = 'se2';   // next Sunday, 17:00: nothing planned yet, and Tim is on the door
  const switched = docs => { docs['settings/church'].modules = Object.assign({}, docs['settings/church'].modules, { order: true }); return docs; };
  /** Another person signs in to the database as the last one left it. */
  const carry = async s => { const d = await s.docsNow(); Object.keys(d).forEach(k => { if (d[k]) delete d[k]._at; }); return d; };
  const page = async s => (await s.page.textContent('main')) || '';
  const svc = async (s, id) => (await s.docsNow())['services/' + (id || ID)];
  const writes = async s => (await s.page.evaluate(() => window.__fake.writes)).filter(w => w.indexOf('services/' + ID) >= 0).length;
  const act = (s, a) => s.page.click('[data-act="order:' + a + '"]');
  const row = (s, text) => s.page.locator('.od-item', { hasText: text }).first();
  const edit = async (s, text) => { await row(s, text).locator('[data-act="order:edit"]').click(); await s.page.waitForSelector('#modal #od-t'); };
  const done = async s => { await act(s, 'done'); await s.page.waitForSelector('#modal #od-t', { state: 'detached' }); };
  const menu = async (s, a) => { await s.page.click('.page-head details.menu summary'); await s.page.click('.page-head [data-act="order:' + a + '"]'); };
  const labels = s => s.page.$$eval('.od-item .od-main > b', l => l.map(x => x.textContent));
  const printed = async (s, a) => {
    await s.page.evaluate(() => { window.__printed = ''; window.print = () => { window.__printed = document.getElementById('print-only').textContent; window.dispatchEvent(new Event('afterprint')); }; });
    await menu(s, a); await s.page.waitForFunction(() => window.__printed);
    return s.page.evaluate(() => window.__printed);
  };

  let s = await session('linda.pillay@example.com', seedDocs());
  await s.go('home'); check(!(await s.page.$('nav a[href="#/order"]')) && !(await s.page.$('.od-home')), 'Service plan is off until it is switched on');
  await finish(s);

  /* ---------- a Pastor plans, saves, sends ---------- */
  s = await session('thandi.mokoena@example.com', switched(seedDocs()));
  await s.go('order'); await s.page.waitForSelector('.od-card');
  let t = await page(s);
  check(/Sent/.test(t) && /Draft/.test(t) && /Not planned yet/.test(t), 'the coming services as cards: Sent, Draft, Not planned yet');
  await s.go('order/' + ID); await s.page.waitForSelector('.od-item');
  t = await page(s);
  check(/Starts from the built-in plan/.test(t) && /17:00/.test(t) && /Expected end/.test(t) && !(await s.page.$('[data-act="order:send"]')), 'an empty plan starts from the built-in one and says so; no Send before it is saved');
  check((await s.page.$$('.page-head .btn.main')).length === 1, 'one main button: Save');
  await edit(s, 'Welcome');
  check(/Everyone serving can read this\. Nothing private here\./.test(await s.page.textContent('#modal')), 'the note box says who can read it');
  await s.page.click('#od-lead [data-v="pos"]'); await s.page.selectOption('#od-pos', 'door'); await s.page.fill('#od-note', 'Only the team reads this note'); await done(s);
  await edit(s, 'Sermon');
  await s.page.fill('#od-ref', 'Luke 15:1-10'); await s.page.click('#od-lead [data-v="who"]'); await s.page.selectOption('#od-who', 'p02'); await done(s);
  await edit(s, 'Song'); await s.page.fill('#od-t', 'Amazing Grace'); await s.page.fill('#od-key', 'G'); await done(s);
  await act(s, 'add'); await s.page.waitForSelector('#modal #od-t');
  await s.page.click('#od-kind [data-v="other"]'); await s.page.fill('#od-t', 'Team huddle'); await s.page.check('#od-team'); await done(s);
  let l = await labels(s);
  check(l[l.length - 1] === 'Team huddle', 'an item added at the end');
  check((await row(s, 'Team huddle').locator('[data-act="order:edit"]').isVisible()) && !(await row(s, 'Team huddle').locator('[data-act="order:up"]').isVisible()) && !(await row(s, 'Team huddle').locator('[data-act="order:drop"]').isVisible()), 'a row shows Change; Move and Remove wait behind its ⋯');
  await row(s, 'Team huddle').locator('.row-menu > summary').click(); await row(s, 'Team huddle').locator('[data-act="order:up"]').click();
  l = await labels(s);
  check(l[l.length - 2] === 'Team huddle', '…and moved up with the button');
  await s.page.focus('.od-item:nth-child(1) .od-grip'); await s.page.keyboard.press('ArrowDown');
  l = await labels(s);
  check(l[1] === 'Welcome', 'the handle moves it too (arrow keys)');
  await s.page.click('.od-item:nth-child(2) .row-menu > summary'); await s.page.click('.od-item:nth-child(2) [data-act="order:up"]');
  check(await writes(s) === 0, 'nothing is written while the plan is being put together');
  await act(s, 'save'); await s.settle();
  let x = await svc(s);
  check(x.order.length === 11 && x.order[0].pos === 'door' && !x.orderOk && await writes(s) === 1, 'Save: one write for the whole session, and it is a draft');
  check(x.order.some(i => i.ref === 'Luke 15:1-10' && i.who === 'p02') && x.order.some(i => i.t === 'Team huddle' && i.team === true), 'passage, preacher and the team item are kept');
  const link = await s.page.getAttribute('.od-ref', 'href');
  check(/biblegateway\.com\/passage\/\?search=Luke%2015%3A1-10&version=NIV/.test(link) && await s.page.getAttribute('.od-ref', 'target') === '_blank' && /New International Version/.test(await page(s)), 'the passage is a link that opens in a new tab, with the translation’s name');
  await act(s, 'send'); await s.page.waitForSelector('[data-act="order:sendyes"]');
  check(/17:00 · Evening service/.test(await s.page.textContent('#modal')), 'the confirm names the service');
  check(/shows on Home and in Messages\. No email is sent\./.test(await s.page.textContent('#modal')), '…and says where people see it, and that no email goes');
  await act(s, 'sendyes'); await s.settle();
  x = await svc(s);
  check(x.orderOk && x.orderOk.by === 'p02' && Array.isArray(x.orderLog) && !x.orderLog.length, 'sent to the people serving');
  const sent = await carry(s);
  // Printing: the congregation's sheet has no note and no team item; the run sheet has both
  let sheet = await printed(s, 'print');
  check(/Amazing Grace/.test(sheet) && /Luke 15:1-10/.test(sheet) && !/Only the team|Team huddle|17:05/.test(sheet), 'the congregation sheet: no note, nothing for the team');
  sheet = await printed(s, 'runsheet');
  check(/Only the team reads this note/.test(sheet) && /Team huddle/.test(sheet) && /17:05/.test(sheet), 'the run sheet: times, names and notes');
  await finish(s);

  // A draft: someone serving that evening has no button for it, and a made-up one prints nothing of it either
  const draftPlan = JSON.parse(JSON.stringify(sent)); delete draftPlan['services/' + ID].orderOk;
  s = await session('tim.jacobs@example.com', draftPlan);
  await s.go('order'); await s.page.waitForSelector('.od-cards, .empty');
  t = await s.page.evaluate(id => {
    let out = ''; window.print = () => { out += document.getElementById('print-only').textContent; };
    ['runsheet', 'print'].forEach(a => { const b = document.createElement('button'); b.setAttribute('data-act', 'order:' + a); b.setAttribute('data-id', id); document.querySelector('main').appendChild(b); b.click(); });
    return new Promise(r => setTimeout(() => { window.dispatchEvent(new Event('afterprint')); r(out); }, 300));
  }, ID);
  check(!/Amazing Grace|Only the team|Team huddle|Luke 15/.test(t), 'nothing of a draft can be printed by someone who may not plan');
  await finish(s);

  /* ---------- Tim is on the door that evening ---------- */
  s = await session('tim.jacobs@example.com', JSON.parse(JSON.stringify(sent)));
  await s.go('home'); await s.page.waitForSelector('.od-home');
  t = await s.page.textContent('.od-home');
  check(/You are serving on Sunday at 17:00/.test(t) && /Your part: .*Welcome 17:00/.test(t) && !/This Sunday/.test(t), 'Home says he is serving, and his part');
  await s.page.click('.od-home a[href="#/order/' + ID + '"]'); await s.page.waitForSelector('.od-item.mine');
  t = await s.page.textContent('.od-item.mine');
  check(/Welcome/.test(t) && /Your part/.test(t) && /Only the team reads this note/.test(t) && (await s.page.$$('.od-item.mine')).length === 1, 'his own item is highlighted, and only his');
  check(/Team huddle/.test(await page(s)) && !(await s.page.$('[data-act="order:save"], [data-act="order:add"], [data-act="order:edit"], [data-act="order:send"]')), 'he sees the whole plan and can change nothing');
  await finish(s);

  /* ---------- the notes in Messages, and the link on Me → Serving (js/notes.js order) ---------- */
  const notes = s => s.page.evaluate(() => Store.list('messages').filter(m => m.about === 'order').map(m => m.id).sort());
  s = await session('tim.jacobs@example.com', JSON.parse(JSON.stringify(sent)));
  await s.go('messages'); await s.page.waitForSelector('.msg[data-id="os_' + ID + '"]');
  t = await s.page.textContent('.msg[data-id="os_' + ID + '"]');
  check(/The plan for \S+ \d+ \S+ 17:00 is ready/.test(t) && /Church & Trellis/.test(t) && !(await s.docsNow())['messages/os_' + ID], 'Messages: the plan is ready; nothing is written');
  await s.page.click('.msg[data-id="os_' + ID + '"] a.btn'); await s.page.waitForSelector('.od-item.mine');
  check(await s.page.evaluate(() => location.hash) === '#/order/' + ID, 'See the plan opens the service’s plan');
  await s.go('me/serve'); await s.page.waitForSelector('.me-plan[href="#/order/' + ID + '"]');
  check(/^Service plan$/.test(await s.page.textContent('.me-plan >> nth=0')) && !(await s.page.$('.me-plan[href="#/order/sv3"]')), 'Me → Serving: Service plan beside his scheduled position, only where it was sent');
  await s.page.setViewportSize({ width: 390, height: 844 });
  for (const lang of ['en', 'xh', 'st']) {
    await s.page.evaluate(v => I18n.set(v), lang);
    for (const where of ['me/serve', 'messages']) {
      await s.go('home'); await s.go(where); await s.page.waitForSelector(where === 'messages' ? '.msg[data-id="os_' + ID + '"]' : '.me-plan');
      check(await s.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 1, 'at 390px, ' + where + ' fits (' + lang + ')');
      if (process.env.SHOTS) { await s.page.locator(where === 'messages' ? '.msg[data-id="os_' + ID + '"]' : '.me-plan').first().scrollIntoViewIfNeeded(); await s.page.screenshot({ path: process.env.SHOTS + '/order-' + where.replace('/', '-') + '-' + lang + '.png', animations: 'disabled' }); }
    }
  }
  await s.page.evaluate(() => I18n.set('en'));
  await finish(s);
  const no = JSON.parse(JSON.stringify(sent)); Object.keys(no).forEach(k => { if (/^assignments\//.test(k) && no[k] && no[k].serviceId === ID && no[k].personId === 'p14') no[k].status = 'declined'; });
  s = await session('tim.jacobs@example.com', no);
  await s.go('me/serve'); await s.page.waitForSelector('.me-tabs');
  check(!(await s.page.$('.me-plan[href="#/order/' + ID + '"]')) && !(await notes(s)).some(id => id.indexOf('os_' + ID) === 0), 'he said no: no note and no link');
  await finish(s);
  const partOff = JSON.parse(JSON.stringify(sent)); partOff['settings/church'].modules.order = false;
  s = await session('tim.jacobs@example.com', partOff);
  await s.go('me/serve'); await s.page.waitForSelector('.me-tabs');
  check(!(await s.page.$('.me-plan')) && !(await notes(s)).length, 'Service plan switched off: no note and no link');
  await finish(s);

  /* ---------- Anja is not serving ---------- */
  s = await session('anja.botha@example.com', JSON.parse(JSON.stringify(sent)));
  await s.go('home'); await s.page.waitForSelector('.od-home');
  t = await s.page.textContent('.od-home');
  check(/This Sunday/.test(t) && /Luke 15:1-10/.test(t) && /John 3:16/.test(t) && /Amazing Grace/.test(t) && /Preacher: Thandi Mokoena/.test(t), 'Home: This Sunday with time, passage, preacher and songs');
  check(!/Only the team|Team huddle|Count the offering|Please ask everyone/.test(t), '…no note and no team item');
  await s.go('order'); await s.page.waitForSelector('.od-card');
  check(!/Draft|Not planned yet/.test(await page(s)) && (await s.page.$$('.od-card')).length === 2, 'the list shows only what was sent');
  await s.go('order/sv3'); await s.page.waitForSelector('.od-card');
  check(!(await s.page.$('.od-item')) && !/O God, Our Help/.test(await page(s)), 'nothing of a draft, also by its address');
  await s.go('order/' + ID); await s.page.waitForSelector('.od-item');
  t = await page(s);
  check(/Amazing Grace/.test(t) && !/Only the team|Team huddle|Changed since/.test(t) && !(await s.page.$('[data-act="order:runsheet"]')), 'a sent plan’s page for her: no note, no team item, no run sheet');
  await finish(s);

  /* ---------- changes after sending ---------- */
  s = await session('thandi.mokoena@example.com', JSON.parse(JSON.stringify(sent)));
  await s.go('order/' + ID); await s.page.waitForSelector('.od-item');
  check(!(await s.page.$('.page-head .btn.main')), 'sent and unchanged: no main button');
  await edit(s, 'Sermon'); await s.page.fill('#od-ref', 'Luke 15:11-32'); await done(s);
  await act(s, 'save'); await s.page.waitForSelector('[data-act="order:tell"]');
  check(/The passage for Sermon is now Luke 15:11-32/.test(await s.page.textContent('#modal')), 'Save says in words what changed');
  await act(s, 'tell'); await s.settle();
  x = await svc(s);
  check(x.orderLog.length === 1 && x.orderLog[0].c === 'ref' && x.orderLog[0].by === 'p02' && /The passage for Sermon is now Luke 15:11-32/.test(await s.page.textContent('.od-log')), 'Tell the people serving: it joins Changed since it was sent');
  await edit(s, 'Amazing Grace'); await s.page.fill('#od-key', 'A'); await done(s);
  await act(s, 'save'); await s.page.waitForSelector('[data-act="order:quiet"]'); await act(s, 'quiet'); await s.settle();
  x = await svc(s);
  check(x.orderLog.length === 1 && x.order.some(i => i.key === 'A'), 'Keep quiet saves, and adds nothing');
  const told = await carry(s);
  // Leaving with unsaved changes asks first
  await edit(s, 'Amazing Grace'); await s.page.fill('#od-m', '9'); await done(s);
  await s.page.click('main a.crumb'); await s.page.waitForSelector('[data-act="order:leave"]');
  check(await s.page.evaluate(() => location.hash) === '#/order/' + ID, 'leaving with unsaved changes asks first');
  await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
  check(!!(await s.page.$('[data-act="order:save"]')), 'Keep working: the change is still there');
  // A Roster coordinator cancels the service meanwhile: Save puts the plan on the service as it is now
  await s.page.evaluate(id => { const F = window.__fake, k = 'services/' + id; F.docs[k] = Object.assign({}, F.docs[k], { cancelled: true, cancelReason: 'Storm', _at: { seconds: Date.now() / 1000 } }); F.redeliver(); }, ID);
  await s.page.waitForSelector('.note.bad');
  await act(s, 'save'); await s.page.waitForSelector('[data-act="order:quiet"]'); await act(s, 'quiet'); await s.settle();
  x = await svc(s);
  check(x.cancelled === true && x.cancelReason === 'Storm' && x.order.some(i => i.m === 9), 'the cancellation made meanwhile survives Save');
  await edit(s, 'Amazing Grace'); await s.page.fill('#od-m', '7'); await done(s);
  await s.page.click('main a.crumb'); await s.page.waitForSelector('[data-act="order:leave"]'); await act(s, 'leave'); await s.page.waitForSelector('.od-card');
  check((await svc(s)).order.some(i => i.m === 9) && !(await svc(s)).order.some(i => i.m === 7), 'Leave without saving: nothing was written');
  await finish(s);

  s = await session('tim.jacobs@example.com', JSON.parse(JSON.stringify(told)));
  await s.go('order/' + ID); await s.page.waitForSelector('.od-log');
  check(/The passage for Sermon is now Luke 15:11-32/.test(await s.page.textContent('.od-log')) && !/key|is now in A/.test(await s.page.textContent('.od-log')), 'the people serving see what was told, and not what was kept quiet');
  await s.go('messages'); await s.page.waitForSelector('.msg[data-id^="os_' + ID + '_"]');
  t = await s.page.textContent('.msg[data-id^="os_' + ID + '_"]');
  check(/has changed/.test(t) && /The passage for Sermon is now Luke 15:11-32/.test(t) && (await s.page.$$('.msg[data-id^="os_' + ID + '_"]')).length === 1, 'Messages: one note with what was told');
  await finish(s);

  /* ---------- Set up, the usual order, and a phone in three languages ---------- */
  s = await session('linda.pillay@example.com', JSON.parse(JSON.stringify(sent)));
  await s.go('order/setup'); await s.page.waitForSelector('.od-set');
  await s.page.click('.od-tr[data-key="church"] .od-radio:has(input[value="other"])');
  await s.page.fill('.od-tr[data-key="church"] [data-f="name"]', 'Our Bible'); await act(s, 'setsave');
  check(await s.page.isVisible('#od-err') && !(await s.docsNow())['settings/church'].bible, 'Other needs a code, a name and a link with {passage}');
  await s.page.fill('.od-tr[data-key="church"] [data-f="code"]', 'OB'); await s.page.fill('.od-tr[data-key="church"] [data-f="link"]', 'http://bible.example.com/?q={passage}'); await act(s, 'setsave');
  check(/must start with https/.test(await s.page.textContent('#od-err')) && !(await s.docsNow())['settings/church'].bible, '…and the link must be https');
  await s.page.click('.od-tr[data-key="church"] .od-radio:has(input[value="ESV"])');
  await s.page.click('.od-slot summary >> nth=0');
  const slot = await s.page.getAttribute('.od-slot .od-tr >> nth=0', 'data-key');
  const own = '.od-tr[data-key="' + slot + '"] ';
  await s.page.click(own + '.od-radio:has(input[value="other"])');
  await s.page.fill(own + '[data-f="code"]', 'AFR'); await s.page.fill(own + '[data-f="name"]', 'Ons Bybel'); await s.page.fill(own + '[data-f="link"]', 'https://bible.example.com/?q={passage}');
  await act(s, 'setsave'); await s.settle();
  let set = (await s.docsNow())['settings/church'];
  check(set.bible.code === 'ESV' && set.bibleAt[slot].link === 'https://bible.example.com/?q={passage}', 'the church’s translation, and another for one regular service');
  await s.go('order/' + ID); await s.page.waitForSelector('.od-ref');
  check(/version=ESV/.test(await s.page.getAttribute('.od-ref', 'href')), 'the link follows the choice');
  await menu(s, 'usual'); await s.settle();
  check((await svc(s)).pattern === true && (await svc(s, 'sv2')).pattern === true, 'Use as our usual plan marks this one, for its own regular service');
  await s.page.click('.page-head details.menu summary'); check(/Stop using as our usual plan/.test(await s.page.textContent('.page-head')), 'the button then says Stop using as our usual plan'); await s.page.keyboard.press('Escape');

  // The service planners: nobody until the church chooses; the other keepers stay as they are
  await s.go('order/setup'); await s.page.waitForSelector('.od-planners');
  check(/Nobody yet/.test(await s.page.textContent('.od-planners')), 'Set up: no service planners until the church chooses');
  await act(s, 'planners'); await s.page.fill('.cg-q[data-for="od-planners"]', 'Megan'); await s.page.click('[data-act="order:plannerin"]'); await s.settle();
  set = (await s.docsNow())['settings/church'].keepers;
  check(set.order.join() === 'p17' && set.petty.join() === 'p05' && /Megan Smith/.test(await s.page.textContent('#od-planner-list')), 'an Administrator chooses Megan; the Petty cash keepers stay');
  await s.page.fill('.cg-q[data-for="od-planners"]', 'Tim'); await s.page.click('[data-act="order:plannerin"]'); await s.settle();
  await s.page.click('[data-act="order:plannerout"][data-id="p14"]'); await s.settle();
  check((await s.docsNow())['settings/church'].keepers.order.join() === 'p17', '…and can take someone out again');
  await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
  check(/Megan Smith/.test(await s.page.textContent('.od-planners')), 'Set up names them');

  // The slides: a link for each regular service, and Open the slides on the plan that is in the file now
  const deck = n => 'https://docs.google.com/presentation/d/MadeUpFile' + n + '_abcdefghijklmnop/edit', own17 = '.od-slidesset [data-slot="17:00"]', own10 = '.od-slidesset [data-slot="10:00"]';
  const links = async () => (await s.docsNow())['settings/church'].slides;
  await s.page.fill(own17, 'https://docs.google.com/document/d/MadeUpFile1_abcdefghijklmnop/edit'); await act(s, 'slidessave');
  check(/not a link to a Google Slides file/.test(await s.page.textContent('#od-slides-err')) && !(await links()), 'Slides: a link to something else is refused');
  await s.page.fill(own17, deck(1) + '?usp=sharing'); await s.page.fill(own10, deck(1)); await act(s, 'slidessave');
  check(/Two services have the same file/.test(await s.page.textContent('#od-slides-err')) && !(await links()), '…and one file for two services');
  await s.page.fill(own10, ''); await act(s, 'slidessave'); await s.settle();
  check(JSON.stringify(await links()) === JSON.stringify({ '17:00': deck(1) }) && await s.page.inputValue(own17) === deck(1), 'the link is kept, tidied');
  await s.go('order/' + ID); await s.page.waitForSelector('.od-slides');
  check(await s.page.getAttribute('.od-slides a', 'href') === deck(1) && await s.page.getAttribute('.od-slides a', 'rel') === 'noopener', 'Open the slides on the plan that was sent');
  await s.go('order/sv2'); await s.page.waitForSelector('.od-item');
  check(!(await s.page.$('.od-slides')), '…not on a service without a file');
  await s.go('order/setup'); await s.page.waitForSelector('.od-set');

  await s.page.setViewportSize({ width: 390, height: 844 });
  const fits = async what => {
    const w = await s.page.evaluate(() => {
      const m = document.querySelector('#modal .dlg-body');
      return Math.max(document.documentElement.scrollWidth - document.documentElement.clientWidth, m ? m.scrollWidth - m.clientWidth : 0);
    });
    check(w <= 1, 'at 390px, ' + what + ' fits' + (w > 1 ? ' (' + w + 'px too wide)' : ''));
    if (process.env.SHOTS) { await s.page.waitForTimeout(500); await s.page.screenshot({ path: process.env.SHOTS + '/order-' + what.replace(/\W+/g, '-') + '.png', animations: 'disabled' }); }
  };
  for (const lang of ['en', 'xh', 'st']) {
    await s.page.evaluate(v => I18n.set(v), lang);
    await s.go('home'); await s.go('order'); await s.page.waitForSelector('.od-card'); await fits(lang + ' list');
    await s.go('order/' + ID); await s.page.waitForSelector('.od-item'); await fits(lang + ' plan');
    await s.page.click('.od-item:nth-child(1) [data-act="order:edit"]'); await s.page.waitForSelector('#modal #od-t'); await fits(lang + ' item window');
    await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
    await s.go('order/setup'); await s.page.waitForSelector('.od-set'); await fits(lang + ' set up');
    await act(s, 'planners'); await s.page.waitForSelector('#od-planner-list'); await fits(lang + ' planners window'); await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
    await s.go('home'); await s.page.waitForSelector('.od-home'); await fits(lang + ' Home');
  }
  for (const lang of ['en', 'af', 'zu', 'xh', 'st']) {   // with letters a little wider, as on GitHub's computers
    await s.page.evaluate(async v => { await I18n.set(v); document.body.style.letterSpacing = '0.03em'; }, lang);
    await s.go('home'); await s.go('order/' + ID); await s.page.waitForSelector('.od-slides'); await fits(lang + ' the link to the slides');
    await s.go('order/setup'); await s.page.waitForSelector('.od-slidesset'); await s.page.evaluate(() => { const b = document.querySelector('.od-slidesset .btn'); if (b) b.scrollIntoView({ block: 'center' }); });   // (a redraw as the language arrives can take the button away mid-scroll) await fits(lang + ' the slides under Set up');
  }
  await s.page.evaluate(() => { document.body.style.letterSpacing = ''; });
  await s.page.evaluate(() => I18n.set('en'));
  const chosen = await carry(s);
  await finish(s);

  /* ---------- Megan, a service planner on Basic access ---------- */
  s = await session('megan.smith@example.com', JSON.parse(JSON.stringify(chosen)));
  await s.go('order'); await s.page.waitForSelector('.od-card');
  check(/Draft/.test(await page(s)) && /Not planned yet/.test(await page(s)) && !(await s.page.$('a[href="#/order/setup"]')), 'a service planner sees drafts and the services not planned yet; no Set up');
  await s.go('order/sv3'); await s.page.waitForSelector('.od-item');
  check(!(await s.page.$('[data-act="order:send"]')) && /church office send it/.test(await page(s)), 'a draft: she never sees Send, and the page says who sends it');
  await edit(s, 'O God, Our Help'); await s.page.fill('#od-key', 'C'); await done(s); await act(s, 'save'); await s.settle();
  x = await svc(s, 'sv3');
  check(x.order.some(i => i.key === 'C') && !x.orderOk && !(await s.page.$('[data-act="order:send"]')), 'she saves a draft like the office does');
  await s.go('order/' + ID); await s.page.waitForSelector('.od-item');
  await s.page.click('.page-head details.menu summary');
  check(!(await s.page.$('[data-act="order:usual"]')) && !!(await s.page.$('[data-act="order:startfrom"]')), 'making it the usual plan stays with the church office');
  await s.page.keyboard.press('Escape');
  const before = await svc(s);
  await edit(s, 'Amazing Grace'); await s.page.fill('#od-key', 'E'); await done(s);
  await act(s, 'save'); await s.page.waitForSelector('[data-act="order:tell"]'); await act(s, 'tell'); await s.settle();
  x = await svc(s);
  check(x.order.some(i => i.key === 'E') && x.orderLog[0].by === 'p17' && x.orderOk.by === 'p02' && x.date === before.date && x.time === before.time && x.pattern === before.pattern, 'after sending, her change goes out as a change; the green light, date and time are as they were');
  // Somebody moves the service to another time and this phone hasn't heard of it: her plan is saved all the same, and the new time stays
  const quietly = (o) => s.page.evaluate(([k, o]) => { const F = window.__fake; F.docs[k] = Object.assign({}, F.docs[k], o); }, ['services/' + ID, o]);
  await quietly({ time: '16:30', specialNote: 'made up' });
  await edit(s, 'Amazing Grace'); await s.page.fill('#od-key', 'F'); await done(s); await act(s, 'save'); await act(s, 'quiet'); await s.settle();
  x = await svc(s);
  check(x.order.some(i => i.key === 'F') && x.time === '16:30' && x.specialNote === 'made up' && !(await s.page.$('[data-act="order:save"]')), 'a planner’s Save writes the plan only: a change to the service that this phone has not heard of stays, and is not in the way');
  // Refused all the same (she is no planner any more, and this phone hasn't heard): her work stays on the page, which says so
  await s.page.evaluate(() => { window.__fake.docs['settings/church'].keepers.order = []; });
  await edit(s, 'Amazing Grace'); await s.page.fill('#od-key', 'Bb'); await done(s); await act(s, 'save'); await act(s, 'quiet'); await s.settle();
  await s.page.waitForSelector('.od-failed');
  check(/This plan was not saved/.test(await s.page.textContent('.od-failed')) && /Key: Bb/.test(await row(s, 'Amazing Grace').textContent()) && !!(await s.page.$('[data-act="order:save"]:not([disabled])')) && (await svc(s)).order.some(i => i.key === 'F'),
    'a refused Save: nothing is saved, the unsaved plan stays on the page and the page says so');
  await s.page.setViewportSize({ width: 390, height: 844 });
  for (const lang of ['en', 'af', 'zu', 'xh', 'st']) {   // with letters a little wider, as on GitHub's computers
    await s.page.evaluate(async v => { await I18n.set(v); document.body.style.letterSpacing = '0.03em'; Hub.render(); }, lang); await s.page.waitForTimeout(150);
    check(await s.page.evaluate(() => document.documentElement.scrollWidth <= 390 && !!document.querySelector('.od-failed')), 'at 390px, a plan that was not saved fits (' + lang + ')');
    if (process.env.SHOTS) await s.page.screenshot({ path: process.env.SHOTS + '/order-failed-' + lang + '.png', animations: 'disabled' });
  }
  await s.page.evaluate(async () => { await I18n.set('en'); document.body.style.letterSpacing = ''; Hub.render(); }); await s.page.setViewportSize({ width: 1280, height: 900 });
  await s.page.evaluate(() => { const F = window.__fake; F.docs['settings/church'].keepers.order = ['p17']; F.denied.length = 0; });
  await act(s, 'save'); await act(s, 'quiet'); await s.settle();
  check(!(await s.page.$('.od-failed')) && !(await s.page.$('[data-act="order:save"]')) && (await svc(s)).order.some(i => i.key === 'Bb'), '…and Save again saves it');
  // The connection hangs: the button says so, and what she changes meanwhile is kept
  await s.page.evaluate(id => { window.__fake.slowWrite = new RegExp('services/' + id); }, ID);
  await edit(s, 'Amazing Grace'); await s.page.fill('#od-key', 'C'); await done(s); await act(s, 'save'); await act(s, 'quiet');
  await s.page.waitForSelector('[data-act="order:save"][disabled]');
  await edit(s, 'Amazing Grace'); await s.page.fill('#od-key', 'D'); await done(s);
  await s.page.evaluate(() => window.__fake.letWrite()); await s.settle();
  check((await svc(s)).order.some(i => i.key === 'C') && /Key: D/.test(await row(s, 'Amazing Grace').textContent()) && !!(await s.page.$('[data-act="order:save"]:not([disabled])')), 'what is changed while a Save is on its way stays, to be saved next');
  await act(s, 'save'); await act(s, 'quiet'); await s.settle(); x = await svc(s);
  check(x.order.some(i => i.key === 'D'), '…and is');
  while (await s.page.$('[data-act="order:drop"]')) { await s.page.click('.od-item:nth-child(1) .row-menu > summary'); await s.page.click('.od-item:nth-child(1) [data-act="order:drop"]'); }
  await act(s, 'save'); await s.page.waitForSelector('#modal .dlg-foot');
  check(/Only the pastors and the church office can empty a plan/.test(await s.page.textContent('#modal')) && (await svc(s)).order.length === x.order.length, 'she can’t empty a plan that was sent, and is told so');
  await s.page.click('#modal .dlg-foot [data-act="hub:close"]'); await act(s, 'discard'); if (await s.page.$('[data-act="order:save"]')) await act(s, 'discard');
  await s.page.waitForSelector('.od-item'); check((await labels(s)).length === x.order.length, 'Discard changes brings it back');
  await finish(s);

  /* ---------- emptying a sent plan asks first (a Pastor) ---------- */
  s = await session('thandi.mokoena@example.com', JSON.parse(JSON.stringify(sent)));
  await s.go('order/' + ID); await s.page.waitForSelector('.od-item');
  while (await s.page.$('[data-act="order:drop"]')) { await s.page.click('.od-item:nth-child(1) .row-menu > summary'); await s.page.click('.od-item:nth-child(1) [data-act="order:drop"]'); }
  await act(s, 'save'); await s.page.waitForSelector('#modal .od-changes');
  t = await s.page.textContent('#modal');
  check(/The plan is empty now/.test(t) && /Amazing Grace was taken out/.test(t) && !(await s.page.$('[data-act="order:tell"]')) && !!(await svc(s)).orderOk, 'emptying a sent plan asks first and lists what goes');
  await act(s, 'quiet'); await s.settle();
  x = await svc(s); check(!x.order.length && !x.orderOk && !x.orderLog, 'Save the empty plan: it is not sent any more');
  await finish(s);

  /* ---------- "I've practised it": Tim reads that evening ---------- */
  const reads = JSON.parse(JSON.stringify(sent)), TICK = '.od-tick';
  reads['services/' + ID].order.find(i => i.k === 'reading').pos = 'read'; reads['services/' + ID].order.find(i => i.k === 'reading').ref = 'Luke 2:1-14';
  reads['assignments/kRead'] = { serviceId: ID, positionId: 'read', personId: 'p14', status: 'pending', source: 'manual' };
  s = await session('tim.jacobs@example.com', JSON.parse(JSON.stringify(reads)));
  await s.go('order/' + ID); await s.page.waitForSelector('.od-item.mine');
  check(!(await s.page.$(TICK)), 'no tick before he has said yes to reading');
  await finish(s);
  reads['assignments/kRead'].status = 'accepted';
  reads['rosterConfig/main'] = Object.assign({}, reads['rosterConfig/main'], { remindOn: true });   // reminders are on: Messages asks him too
  s = await session('tim.jacobs@example.com', JSON.parse(JSON.stringify(reads)));
  await s.go('order/' + ID); await s.page.waitForSelector(TICK);
  check((await s.page.$$(TICK)).length === 1 && await s.page.getAttribute(TICK, 'aria-pressed') === 'false' && /I’ve practised it/.test(await s.page.textContent(TICK)), 'I’ve practised it, on his own reading only');
  await s.page.evaluate(id => { const F = window.__fake, k = 'services/' + id, d = new Date(); d.setDate(d.getDate() + 1); F.docs[k] = Object.assign({}, F.docs[k], { date: LeaveCore.iso(d), _at: { seconds: Date.now() / 1000 } }); F.redeliver(); }, ID);
  const asked = () => s.page.evaluate(() => { const m = Store.get('messages', 'osr_kRead'); return m ? m.body : ''; });
  await s.page.waitForFunction(() => Store.get('messages', 'osr_kRead'));
  check(await asked() === 'Have you practised Luke 2:1-14?', 'the day before, Messages asks whether he has practised');
  await s.go('home'); await s.go('order/' + ID); await s.page.waitForSelector(TICK);
  await s.page.click(TICK); await s.settle();
  check(await asked() === '', '…and no longer once he taps the button');
  let turn = (await s.docsNow())['assignments/kRead'];
  check(turn.practised === 'Luke 2:1-14 ~p14' && turn.status === 'accepted' && await s.page.getAttribute(TICK, 'aria-pressed') === 'true', 'his tick is kept on his own scheduled position');
  await s.page.click(TICK); await s.settle();
  check((await s.docsNow())['assignments/kRead'].practised === undefined && await s.page.getAttribute(TICK, 'aria-pressed') === 'false', 'tapped again, the tick is taken back');
  await s.page.click(TICK); await s.settle();
  await s.page.setViewportSize({ width: 390, height: 844 });
  for (const lang of ['en', 'xh', 'st']) {
    await s.page.evaluate(v => I18n.set(v), lang); await s.go('home'); await s.go('order/' + ID); await s.page.waitForSelector(TICK);
    check(await s.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 1 && (await s.page.locator(TICK).boundingBox()).width <= 360, 'at 390px, the tick fits (' + lang + ')');
    if (process.env.SHOTS) await s.page.locator(TICK).scrollIntoViewIfNeeded(), await s.page.screenshot({ path: process.env.SHOTS + '/order-tick-' + lang + '.png', animations: 'disabled' });
  }
  await s.page.evaluate(() => I18n.set('en'));
  const ticked = await carry(s);
  await finish(s);
  s = await session('thandi.mokoena@example.com', JSON.parse(JSON.stringify(ticked)));
  await s.go('order/' + ID); await s.page.waitForSelector('.od-done');
  check(/✓ Practised/.test(await row(s, 'Reading').textContent()) && (await s.page.$$('.od-done')).length === 1 && !(await s.page.$(TICK)), 'the planners see ✓ beside the reading');
  await edit(s, 'Reading');
  check(!(await s.page.isVisible('.od-byhand')), 'a reader from the roster: nothing to explain');
  await s.page.click('#od-lead [data-v="name"]'); check(await s.page.isVisible('.od-byhand'), 'a reader typed in by hand can’t tick, and the window says so');
  await s.page.click('#od-lead [data-v="pos"]'); await s.page.fill('#od-ref', 'Luke 2:1-20'); await done(s);
  check(!(await s.page.$('.od-done')), 'a changed passage is not ticked');
  await finish(s);
  // His place is taken over: no tick that isn't true
  const over = JSON.parse(JSON.stringify(ticked)); over['assignments/kRead'].personId = 'p20';
  s = await session('thandi.mokoena@example.com', over);
  await s.go('order/' + ID); await s.page.waitForSelector('.od-item'); check(!(await s.page.$('.od-done')), 'someone who takes the reading over starts without a tick');
  await finish(s);
  const led = JSON.parse(JSON.stringify(reads)); Object.assign(led['teams/word'], { rosteredBy: 'leaders', leaderIds: ['p20'] });
  // His department makes its own roster: he ticks as anywhere else, and so does its leader on a reading the office gave them
  s = await session('tim.jacobs@example.com', JSON.parse(JSON.stringify(led)));
  await s.go('order/' + ID); await s.page.waitForSelector(TICK); await s.page.click(TICK); await s.settle();
  check((await s.docsNow())['assignments/kRead'].practised === 'Luke 2:1-14 ~p14', 'a department its leaders roster: he ticks his reading there too');
  await finish(s);
  led['teams/word'].leaderIds = ['p14']; led['rosterConfig/leaders'] = { by: { word: 'p14' } }; led['teamPools/word'] = { ids: ['p14'], people: [], groups: [] }; Object.assign(led['assignments/kRead'], { teamId: 'word', updatedBy: 'p01' });
  s = await session('tim.jacobs@example.com', led);
  await s.go('order/' + ID); await s.page.waitForSelector(TICK); await s.page.click(TICK); await s.settle();
  turn = (await s.docsNow())['assignments/kRead'];
  check(turn.practised === 'Luke 2:1-14 ~p14' && turn.updatedBy === 'p01', '…and a department’s leader their own, which leaves who made the roster as it was');
  await finish(s);
  /* ---------- several people on one item ---------- */
  s = await session('thandi.mokoena@example.com', JSON.parse(JSON.stringify(sent)));
  await s.go('order/' + ID); await s.page.waitForSelector('.od-item');
  await edit(s, 'Welcome');
  check(!!(await s.page.$('#modal #od-pos')) && !(await s.page.$('#modal .od-leads')), 'one to lead: the window is as it was, with Add another under it');
  await s.page.click('#modal .od-more');
  check((await s.page.$$('#modal .od-leads li')).length === 1 && !(await s.page.$('#od-lead [data-v="none"]')) && /Add another/.test(await s.page.textContent('#od-whobox')), 'Add another: the one chosen is listed, with the same choices again');
  await s.page.click('#od-lead [data-v="who"]'); await s.page.selectOption('#od-who', 'p02');
  await s.page.waitForFunction(() => document.querySelectorAll('#modal .od-leads li').length === 2);
  check(await s.page.inputValue('#od-who') === '', 'a person chosen is added at once, and the list is ready for the next');
  await s.page.click('#od-lead [data-v="name"]'); await s.page.fill('#od-name', 'Bishop Joe'); await s.page.click('#od-whobox [data-act="order:another"]');
  check((await s.page.$$('#modal .od-leads li')).length === 3, 'a visitor too');
  await s.page.click('#modal .od-leads li:nth-child(2) [data-act="order:unlead"]');
  check((await s.page.$$('#modal .od-leads li')).length === 2 && !/Thandi/.test(await s.page.textContent('#modal .od-leads')), 'each one chosen has an X');
  await done(s);
  check(/Bishop Joe/.test(await row(s, 'Welcome').locator('.od-who').textContent()), 'the plan names them all');
  await act(s, 'save'); await s.page.waitForSelector('[data-act="order:tell"]');
  check(/Bishop Joe was added to Welcome/.test(await s.page.textContent('#modal')), 'Save says who was added');
  await act(s, 'tell'); await s.settle();
  x = await svc(s);
  let wel = x.order.find(i => i.k === 'welcome');
  check(wel.pos === 'door' && JSON.stringify(wel.also) === '[{"name":"Bishop Joe"}]' && x.orderLog[0].c === 'joined', 'both are kept, and the change');
  await edit(s, 'Welcome'); await s.page.click('#modal .od-leads li:nth-child(2) [data-act="order:unlead"]'); await done(s);
  await act(s, 'save'); await s.page.waitForSelector('[data-act="order:tell"]');
  check(/Bishop Joe was taken off Welcome/.test(await s.page.textContent('#modal')), '…and who was taken off');
  await act(s, 'tell'); await s.settle();
  x = await svc(s); wel = x.order.find(i => i.k === 'welcome');
  check(wel.pos === 'door' && !wel.also && (await s.page.$$('.od-log li')).length === 1 && /was taken off/.test(await s.page.textContent('.od-log')), 'the log keeps the newest word on each');
  await finish(s);

  // Two readers, one of them a further one on the item: each ticks for themselves
  const two = JSON.parse(JSON.stringify(sent)), reading = two['services/' + ID].order.find(i => i.k === 'reading');
  reading.who = 'p02'; reading.also = [{ pos: 'read' }]; reading.ref = 'Luke 2:1-14';
  two['assignments/kRead'] = { serviceId: ID, positionId: 'read', personId: 'p14', status: 'accepted', source: 'manual' };
  two['assignments/kRead2'] = { serviceId: ID, positionId: 'read', personId: 'p17', status: 'accepted', source: 'manual' };
  for (const [who, doc] of [['tim.jacobs@example.com', 'kRead'], ['megan.smith@example.com', 'kRead2']]) {
    s = await session(who, JSON.parse(JSON.stringify(two)));
    await s.go('order/' + ID); await s.page.waitForSelector('.od-tick');
    check((await s.page.$$('.od-tick')).length === 1 && /Your part/.test(await row(s, 'Reading').textContent()), 'a second reader has the button too (' + doc + ')');
    await s.page.click('.od-tick'); await s.settle();
    const turn = (await s.docsNow())['assignments/' + doc];
    check(/^Luke 2:1-14 ~/.test(turn.practised || ''), '…and it is ticked on their own place (' + doc + ')');
    two['assignments/' + doc].practised = turn.practised;
    await finish(s);
  }
  s = await session('thandi.mokoena@example.com', two);
  await s.go('order/' + ID); await s.page.waitForSelector('.od-done');
  t = await s.page.textContent('.od-done');
  check(/Practised: /.test(t) && /Tim/.test(t) && /Megan/.test(t), 'the planner sees that both have practised');
  await finish(s);

  /* ---------- from the roster: positions by themselves, how many are still needed, Also serving, and adding someone without losing work ---------- */
  const ros = () => {
    const d = switched(seedDocs()), read = d['positions/read'];
    d['positions/read'] = Object.assign({}, read, { needed: 2, clash: [] });
    d['positions/stew'] = Object.assign({}, read, { name: 'Collection stewards', needed: 4, clash: [], communion: false });
    Object.keys(d).filter(k => /^assignments\//.test(k) && d[k].serviceId === ID && d[k].positionId !== 'door').forEach(k => delete d[k]);
    d['assignments/rR'] = { serviceId: ID, positionId: 'read', personId: 'p17', status: 'accepted', state: 'published', source: 'manual' };
    d['assignments/rP'] = { serviceId: ID, positionId: 'prayer', personId: 'p20', status: 'declined', state: 'published', source: 'manual' };
    return d;
  };
  s = await session('linda.pillay@example.com', ros());
  await s.go('order/' + ID); await s.page.waitForSelector('.od-item');
  let rd = await row(s, 'Reading').textContent();
  check(/Megan Smith/.test(rd) && /1 more needed/.test(rd), 'a new plan fills in the reading’s position: the name, and how many more are needed');
  t = await row(s, 'Prayer').textContent();
  check(/Prayer/.test(t) && /1 more needed/.test(t) && !/said no|declined/i.test(await page(s)), 'someone who said no is not named, and the place is still needed');
  check(await s.page.$('details.od-also:not([open])') && /Door/.test(await s.page.textContent('.od-also')) && /Tim Jacobs/.test(await s.page.textContent('.od-also')), 'Also serving, folded: the other positions and their people');
  await edit(s, 'Welcome'); await s.page.fill('#od-note', 'Not saved yet'); await done(s);
  await row(s, 'Reading').locator('.row-menu > summary').click(); await row(s, 'Reading').locator('[data-act="order:rosteradd"]').click();
  await s.page.waitForSelector('#modal [data-act="rosters:pick"]');
  check(/Add someone/.test(await s.page.textContent('#modal')) && /Reading/.test(await s.page.textContent('#modal')), 'Add someone to the roster opens Rosters’ own window for that position');
  const who = await s.page.getAttribute('#modal [data-act="rosters:pick"]:not([disabled]) >> nth=0', 'data-person');
  const whoName = (await s.page.textContent('#modal [data-person="' + who + '"] b')).trim();
  await s.page.click('#modal [data-act="rosters:pick"][data-person="' + who + '"]'); await s.settle();
  await s.page.waitForSelector('#modal [data-act="rosters:pick"]', { state: 'detached' });
  const added = Object.values(await s.docsNow()).filter(a => a && a.serviceId === ID && a.positionId === 'read' && a.personId === who);
  rd = await row(s, 'Reading').textContent();
  check(added.length === 1 && added[0].status === 'pending' && rd.indexOf(whoName) >= 0 && !/more needed/.test(rd), 'the roster has them, asked; the plan shows the name at once');
  check(/Not saved yet/.test(await row(s, 'Welcome').textContent()) && !!(await s.page.$('.page-head [data-act="order:save"]')) && await s.page.evaluate(() => location.hash) === '#/order/' + ID && await writes(s) === 0, 'the unsaved work is still there');
  await s.page.click('.od-also summary');
  await s.page.click('.od-also [data-act="order:rosteradd"][data-p="door"]'); await s.page.waitForSelector('#modal [data-act="rosters:pick"]');
  await s.page.click('#modal .dlg-foot [data-act="hub:close"]:not(a)');
  check(!!(await s.page.$('details.od-also[open]')), 'and beside each position under Also serving');
  sheet = await printed(s, 'runsheet');
  check(/Also serving/.test(sheet) && /Door/.test(sheet) && /Tim Jacobs/.test(sheet), 'the run sheet has Also serving');
  sheet = await printed(s, 'print');
  check(!/Also serving|Door/.test(sheet), 'the congregation’s sheet does not');
  await act(s, 'save'); await s.settle();
  x = await svc(s);
  check(x.order.find(i => i.k === 'reading').pos === 'read', 'saved: the item keeps the position, not the names');
  await edit(s, 'Reading');
  check(!/Ask the church office/.test(await s.page.locator('#modal .od-ros').isVisible() ? await s.page.textContent('#modal') : ''), 'someone who may add is not told to ask the office');
  await s.page.click('#od-lead [data-v="name"]');
  check(await s.page.locator('#modal .od-only').isVisible(), 'a visitor by name: only in the plan, said in one line');
  await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
  await finish(s);

  // A saved plan is never filled in by itself; ☰ fills only the items nobody leads
  const savedPlan = ros();
  savedPlan['services/' + ID] = Object.assign({}, savedPlan['services/' + ID], { order: [{ id: 'a1', k: 'reading', m: 5 }, { id: 'a2', k: 'prayer', m: 5, who: 'p02' }, { id: 'a3', k: 'notices', m: 5 }] });
  s = await session('linda.pillay@example.com', savedPlan);
  await s.go('order/' + ID); await s.page.waitForSelector('.od-item');
  check(!/Megan/.test(await row(s, 'Reading').textContent()) && !(await s.page.$('.page-head [data-act="order:save"]')), 'a saved plan is left as it is');
  await menu(s, 'fill');
  check(/Megan Smith/.test(await row(s, 'Reading').textContent()) && /Thandi/.test(await row(s, 'Prayer').textContent()) && !/more needed.*more needed/.test(await row(s, 'Prayer').textContent()) && !!(await s.page.$('.page-head [data-act="order:save"]')), 'Fill in positions from the roster: only the empty items, to be saved');
  await finish(s);

  // A planner who may not change the roster
  const noRoster = ros();
  noRoster['settings/church'].keepers = Object.assign({}, noRoster['settings/church'].keepers, { order: ['p17'] });
  s = await session('megan.smith@example.com', noRoster);
  await s.go('order/' + ID); await s.page.waitForSelector('.od-item');
  check(!(await s.page.$('[data-act="order:rosteradd"]')) && /1 more needed/.test(await row(s, 'Reading').textContent()), 'a service planner without roster rights: the counts, no button');
  await edit(s, 'Reading');
  check(await s.page.locator('#modal .od-ros').isVisible() && /People in a position come from the roster\. Ask the church office to add someone\./.test(await s.page.textContent('#modal')), '…and the window says who adds');
  await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
  await finish(s);

  // A draft month: no names, no counts
  const draftMonth = ros(), nextMonth = (draftMonth['services/' + ID].date || '').slice(0, 7);
  draftMonth['rosterPeriods/' + nextMonth] = { state: 'draft', teams: {} };
  Object.keys(draftMonth).filter(k => /^assignments\//.test(k) && draftMonth[k].serviceId === ID).forEach(k => { draftMonth[k] = Object.assign({}, draftMonth[k], { state: 'draft', status: 'pending' }); });
  s = await session('linda.pillay@example.com', draftMonth);
  await s.go('order/' + ID); await s.page.waitForSelector('.od-item');
  t = await page(s);
  check(!/Megan Smith|Tim Jacobs|more needed/.test(t) && /This month’s roster is still a draft/.test(t), 'a draft roster: no names and no counts, and it says so');
  await finish(s);

  // A department’s leader who is not staff: the button for their own department’s positions only
  const withLeader = ros();
  withLeader['teams/word'] = Object.assign({}, withLeader['teams/word'], { leaderIds: ['p14'], rosteredBy: 'leaders' });
  s = await session('linda.pillay@example.com', withLeader);
  await s.go('rosters'); await s.page.waitForFunction(() => window.__fake.docs['teamPools/word']);   // the department’s list, as the church office’s app keeps it
  const leadDocs = await carry(s), month = (leadDocs['services/' + ID].date || '').slice(0, 7);
  await finish(s);
  leadDocs['rosterConfig/leaders'] = { by: { word: 'p14' } };
  leadDocs['rosterConfig/main'] = Object.assign({}, leadDocs['rosterConfig/main'], { draftsOn: true, allowLeaderPostPublishEdits: true });
  leadDocs['rosterPeriods/' + month] = { state: 'published', teams: {} };
  leadDocs['services/' + ID] = Object.assign({}, leadDocs['services/' + ID], { order: [{ id: 'a1', k: 'reading', m: 5, pos: 'read' }, { id: 'a2', k: 'welcome', m: 5, pos: 'door' }], orderOk: { at: Date.now(), by: 'p02' } });
  s = await session('tim.jacobs@example.com', leadDocs);
  await s.go('order/' + ID); await s.page.waitForSelector('.od-item');
  check((await row(s, 'Reading').locator('[data-act="order:rosteradd"]').count()) === 1 && (await row(s, 'Welcome').locator('[data-act="order:rosteradd"]').count()) === 0, 'a department’s leader: Add someone for their own department only');
  await row(s, 'Reading').locator('.row-menu > summary').click(); await row(s, 'Reading').locator('[data-act="order:rosteradd"]').click();
  await s.page.waitForSelector('#modal [data-act="rosters:lpickgo"]');
  await s.page.click('#modal [data-act="rosters:lpickgo"] >> nth=0'); await s.settle();
  check(Object.values(await s.docsNow()).filter(a => a && a.serviceId === ID && a.positionId === 'read').length === 2, '…through their own window, and the person is asked');
  await finish(s);

  /* ---------- where songs are kept (js/store.js songsOpen, songSave…; the screens come next): the reads, the device's copy, one song at a time ---------- */
  console.log('The song library’s data:');
  const DAY = 864e5, sec = back => ({ seconds: Math.floor((Date.now() - back) / 1000) });
  const songDocs = () => {
    const d = switched(seedDocs()), st = d['settings/church']; st.keepers = Object.assign({}, st.keepers, { order: ['p17'] });
    d['songs/p0001'] = { v: 1, s: { a1: { t: 'Amazing Grace', pd: true, key: 'G', keys: { p22: 'A' } }, a2: { t: 'Holy, Holy, Holy', pd: true, key: 'D' } }, _at: sec(5 * DAY) };
    d['songs/p0002'] = { v: 1, s: { b1: { t: 'Be Thou My Vision', pd: true, key: 'D' } }, _at: sec(2 * DAY) };
    return d;
  };
  const openSongs = s => s.page.evaluate(() => Store.songsOpen()), titles = s => s.page.evaluate(() => Store.songs().map(x => x.t).join('|')), cost = s => s.page.evaluate(() => Store.stats().reads.by.songs || 0);
  const mark = s => s.page.evaluate(() => { const k = Object.keys(localStorage).filter(x => /church_hub_songs/.test(x)); return k.length ? JSON.parse(localStorage.getItem(k[0])) : null; });
  const change = (s, id, o) => s.page.evaluate(([k, o]) => { const F = window.__fake; F.docs[k] = Object.assign({}, F.docs[k], o, { _at: { seconds: Date.now() / 1000 } }); }, ['songs/' + id, o]);
  const later = (s, min) => s.page.evaluate(m => { const now = Date.now; Date.now = () => now.call(Date) + m * 60000; }, min);
  const again = async s => { await s.page.reload(); await s.page.waitForSelector('.app'); await s.settle(); };
  const all3 = 'Amazing Grace|Be Thou My Vision|Holy, Holy, Holy';

  s = await session('tim.jacobs@example.com', songDocs());
  check(await cost(s) === 0 && !(await s.page.evaluate(() => Store.songsReady())) && await titles(s) === '' && !(await mark(s)), 'nothing is asked for until a page needs the songs');
  check(await openSongs(s) === true && await titles(s) === all3 && await cost(s) === 2, 'the first time: every page (2 reads for 2 pages)');
  await openSongs(s); check(await cost(s) === 2, '…and nothing more within a few minutes');
  await again(s);
  check(await openSongs(s) === true && await titles(s) === all3 && await cost(s) === 1, 'the next visit: from the device’s copy, and only what changed since (1 read)');
  await change(s, 'p0001', { s: { a1: { t: 'Amazing Grace', key: 'G' } } }); await later(s, 6);
  await openSongs(s); check(await titles(s) === 'Amazing Grace|Be Thou My Vision' && await cost(s) === 3, 'a page someone changed is fetched, beside the newest one this device had (2 reads)');
  await again(s); await s.page.evaluate(() => { const k = Object.keys(localStorage).filter(x => /church_hub_songs/.test(x))[0], m = JSON.parse(localStorage.getItem(k)); m.full -= 15 * 864e5; localStorage.setItem(k, JSON.stringify(m)); });
  await openSongs(s); check(await cost(s) === 2 && Date.now() - (await mark(s)).full < 6e5, 'after 14 days: every page once more');
  await again(s); await s.page.evaluate(() => { const F = window.__fake; F.freezeCache(); delete F.cache['songs/p0001']; });
  await openSongs(s); check(await titles(s) === all3 && await cost(s) === 2, 'a copy with a page missing is not trusted: every page');
  await again(s); await s.page.evaluate(() => { window.__fake.failList = /^songs$/; });
  check(await openSongs(s) === false && await titles(s) === all3, 'the database can’t be reached: the device’s copy, and the answer says so');
  await again(s); await s.page.evaluate(() => { Object.defineProperty(navigator, 'onLine', { get: () => false, configurable: true }); });
  check(await openSongs(s) === false && await titles(s) === all3 && await cost(s) === 0, 'without a connection: the songs opened before, and no reads');
  await again(s); await openSongs(s);
  const refusal = (s, fn, a) => s.page.evaluate(([f, a]) => (new Function('a', 'return ' + f))(a).then(() => 'saved', e => e.code), [fn, a]);
  const wrote = (await s.page.evaluate(() => window.__fake.writes)).filter(w => /songs\//.test(w.join())).length;
  check(await refusal(s, 'Store.songSave({ t: "Mine" })') === 'not-yours' && await refusal(s, 'Store.songRemove("a1")') === 'not-yours' && !(await s.denied()).length && wrote === 0, 'a member is refused before the database is asked');
  await s.page.evaluate(() => Store.put('songs', { id: 'p0009', s: {} })); check(!(await s.docsNow())['songs/p0009'] && !(await s.page.evaluate(() => Store.list('songs').length)), 'nor is there a way round it');
  await s.page.evaluate(() => { Store.live.signOut(); }); await s.page.waitForSelector('.signin-card h1');
  check(!(await mark(s)) && !(await s.page.evaluate(() => Store.songs().length)) && await s.page.evaluate(() => window.__fake.wiped) > 0, 'signing out: the songs go with the device’s copy');
  await finish(s);
  s = await session('tim.jacobs@example.com', songDocs());
  await s.page.evaluate(() => localStorage.setItem('church_hub_shared_computer', '1')); await again(s);
  check(await openSongs(s) === true && await titles(s) === all3 && !(await mark(s)), 'a shared or public computer: they open, and nothing is remembered');
  await s.page.evaluate(() => localStorage.removeItem('church_hub_shared_computer')); await finish(s);
  // No connection to the database at the very first opening
  s = await session('tim.jacobs@example.com', songDocs()); await s.page.evaluate(() => { const F = window.__fake; F.freezeCache(); Object.keys(F.cache).forEach(k => { if (/^songs\//.test(k)) delete F.cache[k]; }); F.failList = /^songs$/; });
  check(await openSongs(s) === false && await titles(s) === '' && !(await s.page.evaluate(() => Store.songsReady())), 'nothing here and nothing to be had: not ready, and no error');
  await finish(s);
  s = await session('linda.pillay@example.com', songDocs()); await s.page.evaluate(() => { window.__fake.olderRules = true; });
  check(await openSongs(s) === false && await s.page.evaluate(() => Store.songKeysWithout('p22')) === 0, 'the app is newer than the database’s rules: no songs yet, so nobody is named in one');
  await s.page.evaluate(() => { window.__fake.olderRules = false; window.__fake.denied.length = 0; window.__fake.failList = /^songs$/; });
  check(await refusal(s, 'Store.songKeysWithout("p22")') === 'failed', '…but when the database can’t be reached, that is said');
  await s.page.evaluate(() => { window.__fake.failList = null; }); const reads0 = await cost(s);
  check(await s.page.evaluate(() => Store.songKeysWithout('p22')) === 1 && !(await s.docsNow())['songs/p0001'].s.a1.keys.p22 && await cost(s) === reads0 + 2 && (await s.page.evaluate(() => window.__fake.writes)).filter(w => /songs/.test(w.join())).length === 1, 'a singer’s key goes off every song in one write; it reads each page once where this device never had them');
  await finish(s);

  /* Megan, a service planner, keeps songs */
  s = await session('megan.smith@example.com', songDocs());
  const songOf = async (s, page, id) => ((await s.docsNow())['songs/' + page] || { s: {} }).s[id];
  const songWrites = async s => (await s.page.evaluate(() => window.__fake.writes)).filter(w => /songs\//.test(w.join())).map(w => w.join());
  check(await refusal(s, 'Store.songSave({ t: "  " })') === 'no-title', 'a song needs a title');
  // Someone else added a song to the page and this phone hasn't heard
  await openSongs(s); await change(s, 'p0001', { s: { a1: { t: 'Amazing Grace', pd: true, key: 'G', keys: { p22: 'A', p14: 'E' }, bpm: 72 }, a2: { t: 'Holy, Holy, Holy', pd: true, key: 'D' }, a3: { t: 'Abide with Me' } } });
  const made = await s.page.evaluate(() => Store.songSave({ t: 'Rock of Ages', key: 'Bb', colour: 'red' })); await s.settle();
  let d1 = (await s.docsNow())['songs/p0001'];
  check(d1.s[made].t === 'Rock of Ages' && !d1.s[made].colour && !d1.s[made].id && d1.s.a3 && d1._at.seconds > Date.now() / 1000 - 60 && (await songWrites(s)).join() === 'songs/p0001', 'a new song: one write, on a page with room; a song someone else added meanwhile stays');
  await s.page.evaluate(() => { const x = Object.assign({}, Store.songs().find(y => y.id === 'a1')); x.key = 'F'; x.keys = { p22: 'A', p17: 'C' }; return Store.songSave(x, { id: 'a1', t: 'Amazing Grace', pd: true, key: 'G', keys: { p22: 'A' } }); }); await s.settle();
  const a1 = await songOf(s, 'p0001', 'a1');
  check(a1.key === 'F' && a1.bpm === 72 && a1.pd === true && a1.keys.p22 === 'A' && a1.keys.p14 === 'E' && a1.keys.p17 === 'C', 'a change writes only what was changed: someone else’s tempo and singer’s key in the same song stay');
  await s.page.evaluate(() => { const x = Object.assign({}, Store.songs().find(y => y.id === 'a1')); delete x.keys; return Store.songSave(x); }); await s.settle();
  check(!(await songOf(s, 'p0001', 'a1')).keys && (await songOf(s, 'p0001', 'a1')).t === 'Amazing Grace', 'taking out what the song had works too');
  const before5 = (await songWrites(s)).length;
  await s.page.evaluate(() => Promise.all([1, 2, 3, 4, 5].map(n => Store.songSave({ t: 'Imported ' + n })))); await s.settle();
  check((await s.page.evaluate(() => Store.songs().filter(x => /^Imported/.test(x.t)).length)) === 5 && Object.values((await s.docsNow())['songs/p0001'].s).filter(x => /^Imported/.test(x.t)).length === 5 && (await songWrites(s)).length === before5 + 5, 'five saved at once: all five are there');
  await s.page.waitForTimeout(1700); await s.settle();
  check((await mark(s)).at > Date.now() - 60000 && await titles(s) === await s.page.evaluate(() => Songs.fromPages(Object.keys(window.__fake.docs).filter(k => /^songs\//.test(k)).map(k => Object.assign({ id: k.slice(6) }, window.__fake.docs[k]))).map(x => x.t).join('|')), '…and this device fetched the page once afterwards, for when there is no connection');
  check(await s.page.evaluate(() => Store.songRemove('a2')) === true && !(await songOf(s, 'p0001', 'a2')) && !(await titles(s)).includes('Holy') && !!(await songOf(s, 'p0001', 'a3')), 'taken out: that song, and no other');
  check(await s.page.evaluate(() => Store.songRemove('a2')) === false, '…and again: there was nothing left');
  // Both pages turn out to be full: the next new page
  await s.page.evaluate(() => { const F = window.__fake, full = n => Object.fromEntries(Array.from({ length: 40 }, (_, i) => ['f' + n + i, { t: 'Full ' + n + i }])); ['1', '2'].forEach(n => { F.docs['songs/p000' + n] = { v: 1, s: full(n), _at: { seconds: Date.now() / 1000 } }; }); });
  const onNew = await s.page.evaluate(() => Store.songSave({ t: 'On a new page' })); await s.settle();
  check((await songOf(s, 'p0003', onNew) || {}).t === 'On a new page' && Object.keys((await s.docsNow())['songs/p0001'].s).length === 40 && Object.keys((await s.docsNow())['songs/p0003']).sort().join() === '_at,s,v', 'pages that filled up meanwhile are left alone: the song goes on the next new page');
  // Refused, or not reached: nothing is changed here either
  await s.page.evaluate(() => { window.__fake.failWrite = /^songs\//; });
  check(await refusal(s, 'Store.songSave({ t: "Not saved" })') === 'failed' && !(await titles(s)).includes('Not saved'), 'a save that fails says so, and nothing here pretends otherwise');
  await s.page.evaluate(() => { window.__fake.failWrite = null; });
  check(await s.page.evaluate(() => Store.songSave({ t: 'Saved after all' }).then(() => true)), '…and the next one is saved');
  await s.page.evaluate(() => { Object.defineProperty(navigator, 'onLine', { get: () => false, configurable: true }); });
  check(await refusal(s, 'Store.songSave({ t: "Offline" })') === 'not-now', 'without a connection nothing can be changed');
  await finish(s);

  /* The demo keeps them with its other made-up data */
  {
    const context = await ctx.browser.newContext({ serviceWorkers: 'block' }), p = await context.newPage();
    await p.route(u => !u.href.startsWith('http://127.0.0.1'), r => r.abort());
    await p.goto(ctx.BASE + '?demo'); await p.selectOption('#si-any', 'p02'); await p.click('[data-act="hub:signinany"]'); await p.waitForSelector('.app');
    const demo = await p.evaluate(async () => { const n = Store.songs().length, pd = Store.songs().every(x => x.pd === true), id = await Store.songSave({ t: 'A made-up song', keys: { p14: 'G' } }); const x = Object.assign({}, Store.songs().find(y => y.id === id)); x.key = 'D'; await Store.songSave(x);
      const k = await Store.songKeysWithout('p14'); return { n, pd, k, ready: Store.songsReady(), open: await Store.songsOpen(), song: Store.songs().find(y => y.id === id), kept: JSON.parse(localStorage.getItem('church_hub_demo_v1')).songs.length, gone: await Store.songRemove(id), left: Store.songs().length }; });
    check(demo.n === 6 && demo.pd && demo.ready && demo.open === true && demo.song.key === 'D' && !demo.song.keys && demo.k === 1 && demo.kept === 1 && demo.gone === true && demo.left === 6, 'the demo: six public-domain hymns; adding, changing and taking out work there too');
    await context.close();
  }
};
