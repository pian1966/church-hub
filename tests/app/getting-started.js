/* Church & Trellis – browser test, part: the "Getting started with rosters" card on Home (step 7 of Rostering easier;
 * js/getting-started.js, js/getting-started-card.js). An empty church's next step, the steps in turn until the first roster is
 * published, a church that already has one, hiding it and getting it back from Help, and who never sees it.
 * One part of tests/app.test.js: node tests/app.test.js (or PARTS=getting-started). */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session } = ctx;
  console.log('Getting started with rosters:');
  const keys = (d, start) => Object.keys(d).filter(k => k.startsWith(start));
  /** A church with people but nothing about rosters yet; a new church starts with drafts on. */
  const emptyChurch = () => {
    const d = seedDocs();
    ['services/', 'teams/', 'positions/', 'skills/', 'assignments/', 'serveOffers/', 'rosterPeriods/', 'awayAsks/'].forEach(c => keys(d, c).forEach(k => delete d[k]));
    d['rosterConfig/main'] = { draftsOn: true };
    return d;
  };
  const wait = async (s, fn, arg) => { for (let i = 0; i < 80; i++) { if (await s.page.evaluate(fn, arg)) return true; await s.page.waitForTimeout(50); } return false; };
  const card = s => s.page.evaluate(() => {
    const c = document.getElementById('gs-card'); if (!c) return null;
    const n = c.querySelector('.gs-next');
    return { count: c.querySelector('.gs-count').textContent, next: n && n.dataset.step, title: c.querySelector('h2').textContent, button: n && n.querySelector('.btn').textContent,
      href: n && n.querySelector('.btn').getAttribute('href'), primaries: c.querySelectorAll('.btn.primary').length, all: c.querySelector('#gs-all').getAttribute('href') };
  });
  const home = async (s, step) => { await s.go('rosters/mine'); await s.go('home'); await wait(s, st => { const n = document.querySelector('#gs-card .gs-next'); return st ? !!n && n.dataset.step === st : !document.getElementById('gs-card'); }, step); return card(s); };

  /* ---------- an empty church: one step at a time until it is published ---------- */
  let s = await session('linda.pillay@example.com', emptyChurch()), c = await home(s, 'services');
  check(c && c.title === 'Getting started with rosters' && c.count === '0 of 7 done' && c.next === 'services', 'an empty church: the card says 0 of 7 done, and Services is next');
  check(c && c.button === 'Service dates' && c.href === '#/rosters/dates' && c.primaries === 1 && c.all === '#/rosters/make', '…with one main button to the right screen, and See all steps to Make a roster');
  check(await s.page.evaluate(() => { const top = q => document.querySelector(q).getBoundingClientRect().top, next = document.querySelector('main .page-head').nextElementSibling; return next.id === 'gs-card' && top('main .page-head') < top('#gs-card') && top('#gs-card') < top('#home-todo'); }), 'a new church: the card stands directly under the greeting, above To do');
  await s.page.click('#gs-all'); await s.page.waitForSelector('.mk-list');
  const rows = await s.page.evaluate(() => [...document.querySelectorAll('.mk-step')].map(r => r.className.replace('panel mk-step gs-', '') + ' ' + r.querySelector('b').textContent));
  check(rows.join('|') === 'todo Services|todo Departments and positions|todo Volunteers|confirm Who rosters|todo Ask who’s away|todo Fill the roster|todo Check and publish', 'See all steps opens Make a roster with all seven; Who rosters says Confirm, not a tick');

  await s.page.evaluate(() => { const day = new Date(Date.now() + 40 * 864e5).toISOString().slice(0, 10); Store.put('services', { id: 'gs1', date: day, time: '09:00', name: 'Family service' }); });
  await s.settle(); c = await home(s, 'departments');
  check(c && c.next === 'departments' && c.count === '1 of 7 done' && c.href === '#/rosters/teams', 'a service date added: 1 of 7, and departments and positions are next');
  await s.page.evaluate(() => { Store.put('teams', { id: 'gt', name: 'Welcome' }); Store.put('positions', { id: 'gp', teamId: 'gt', name: 'Door', count: 1 }); });
  await s.settle(); c = await home(s, 'people');
  check(c && c.next === 'people' && c.count === '2 of 7 done' && c.button === 'Departments and positions', 'a department and a position: Volunteers is next');
  await s.page.evaluate(() => Store.put('skills', { personId: 'p14', positionId: 'gp' }));
  await s.settle(); c = await home(s, 'fill');
  check(c && c.next === 'fill' && c.count === '3 of 7 done' && c.button === 'Open the roster', 'someone in the position: Fill the roster is next (the two optional steps are passed over)');
  const ym = await s.page.evaluate(() => { const m = Store.get('services', 'gs1').date.slice(0, 7); Store.setRosterMonth(m, 'draft'); return m; });
  await s.settle();
  // Every open month gets its Sundays: with weeks missing, Services would say "Dates until … only" and be next again
  await s.page.evaluate(() => Store.list('rosterPeriods').filter(p => p.state !== 'published').forEach(p => {
    for (let i = 1; i <= 31; i++) {   // every Sunday of every open month (the one started here, and any that opened by itself today)
      const d = new Date(p.id + '-01T00:00:00Z'); d.setUTCDate(i); const iso = d.toISOString().slice(0, 10);
      if (iso.slice(0, 7) === p.id && d.getUTCDay() === 0 && !Store.list('services').some(x => x.date === iso)) Store.put('services', { id: 'sun' + iso, date: iso, time: '09:00', name: 'Family service' });
    }
  }));
  await s.settle();
  await s.page.evaluate(() => Store.put('assignments', { serviceId: 'gs1', positionId: 'gp', personId: 'p14', status: 'pending', source: 'manual' }));
  await s.settle(); c = await home(s, 'publish');
  check(c && c.next === 'publish' && c.count === '4 of 7 done' && c.button === 'Open the roster', 'a draft with someone in it: Check and publish is next');
  await s.page.evaluate(m => Store.publishRosterMonth(m), ym);
  await s.settle(); c = await home(s, '');
  check(!c, 'the roster published: the card is gone');
  await finish(s);

  /* ---------- hidden, and back from Help; on a phone, in three languages ---------- */
  s = await session('sipho.dlamini@example.com', emptyChurch()); c = await home(s, 'services');
  check(c && c.next === 'services', 'a Roster coordinator sees it too');
  await s.page.setViewportSize({ width: 390, height: 844 });
  for (const lang of ['en', 'xh', 'st']) {
    await s.page.evaluate(l => { I18n.set(l); }, lang); await s.go('rosters/mine'); await s.go('home'); await s.page.waitForSelector('#gs-card');
    const wide = await s.page.evaluate(() => Math.max(document.documentElement.scrollWidth - window.innerWidth, ...[...document.querySelectorAll('#gs-card *')].map(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow === 'visible' && e.clientWidth ? e.scrollWidth - e.clientWidth : 0)));
    check(wide <= 0, 'at 390px in ' + lang + ' nothing in the card runs off the side' + (wide > 0 ? ' (' + wide + 'px)' : ''));
    if (process.env.SHOTS) { await s.page.waitForTimeout(900); await s.page.locator('#gs-card').screenshot({ path: process.env.SHOTS + '/card-' + lang + '.png', animations: 'disabled' }); }
  }
  await s.page.evaluate(() => I18n.set('en')); await s.go('rosters/mine'); await s.go('home'); await s.page.waitForSelector('#gs-card');
  await s.page.click('[data-gs="hide"]');
  check(await wait(s, () => !document.getElementById('gs-card') && /bring it back from Help/.test(document.body.textContent)), 'Hide this card takes it off Home and says where to get it back');
  check(!(await home(s, '')), '…and it stays off');
  await s.page.reload(); await s.page.waitForSelector('.app'); await s.go('home'); await s.page.waitForTimeout(150);
  check(!(await card(s)), '…also after the app is opened again (kept on this device)');
  await s.go('help'); await s.page.waitForSelector('#gs-back');
  await s.page.click('[data-gs="show"]');
  check(await wait(s, () => location.hash === '#/home' && !!document.getElementById('gs-card')), 'Help brings it back');
  await s.go('help'); await s.page.waitForTimeout(100);
  check(await s.page.evaluate(() => !document.getElementById('gs-back')), '…and Help stops offering it');
  await finish(s);

  /* ---------- who never sees it ---------- */
  for (const [who, email] of [['a volunteer', 'tim.jacobs@example.com'], ['a Pastor', 'thandi.mokoena@example.com']]) {
    s = await session(email, emptyChurch()); await s.go('home'); await s.page.waitForTimeout(200);
    check(!(await card(s)), who + ' has no card');
    await finish(s);
  }
  const published = emptyChurch(); published['rosterPeriods/2030-01'] = { state: 'published', teams: {} };
  s = await session('linda.pillay@example.com', published); await s.go('home'); await s.page.waitForTimeout(200);
  check(!(await card(s)), 'a church that has published a roster has no card');
  await finish(s);

  /* ---------- a church that was rostering before drafts: an Administrator prepares it first ---------- */
  s = await session('sipho.dlamini@example.com', seedDocs()); await s.go('home'); await s.page.waitForTimeout(200);
  check(!(await card(s)), 'a church with rosters but no drafts yet: a coordinator has no card (only an Administrator can prepare them)');
  await finish(s);
  s = await session('linda.pillay@example.com', seedDocs()); c = await home(s, 'prepare');
  check(c && c.next === 'prepare' && c.button === 'Prepare existing rosters', '…and an Administrator’s next step is Prepare existing rosters');
  await s.page.click('#gs-card .gs-next .btn');
  await s.page.click('#modal [data-act="rosters:prepare"]'); await s.settle();
  check(await wait(s, () => Store.rosterConfig().draftsOn === true) && !(await home(s, '')), '…done there, from Home: the roster everyone can already see counts as published, so the card goes');
  await finish(s);

  /* ---------- one regular service runs out before the other: the line names it, until it is stopped (walk-through 2, F1) ---------- */
  const both = seedDocs();
  keys(both, 'services/').forEach(k => delete both[k]); keys(both, 'assignments/').forEach(k => delete both[k]);
  Object.assign(both, { 'rosterConfig/main': { draftsOn: true }, 'rosterPeriods/2027-03': { state: 'draft', teams: {} } });
  for (const [slot, last] of [['10:00', '2027-03-28'], ['17:00', '2027-02-21']]) {
    for (let t = Date.parse('2027-01-03T00:00:00Z'); t <= Date.parse(last + 'T00:00:00Z'); t += 7 * 864e5) {
      const d = new Date(t).toISOString().slice(0, 10); both['services/' + d + '-' + slot.slice(0, 2)] = { date: d, time: slot, slot: slot, name: 'Service' };
    }
  }
  s = await session('linda.pillay@example.com', both, { date: '2027-01-27T08:00:00' });
  await s.go('rosters'); await s.page.waitForSelector('.ro-sum');
  const noDates = () => s.page.evaluate(() => (document.querySelector('.ro-sum .ro-line[data-line="nodates"] b') || {}).textContent || '');
  check(await noDates() === 'No Sunday 5pm services after Sun 21 Feb', 'the card names the service that stops short (' + await noDates() + ')');
  await s.page.click('.ro-sum [data-act="rosters:adddates"]'); await s.page.waitForSelector('#sv-slot', { state: 'attached' });
  check(await s.page.evaluate(() => document.getElementById('sv-slot').value === '17:00' && /5pm/.test(document.getElementById('sv-will').textContent)), '…and Add services opens with it chosen');
  await s.page.evaluate(() => Hub.closeModal());
  await s.go('rosters/make'); await s.page.waitForSelector('.mk-step');
  check(/No Sunday 5pm services after/.test(await s.page.textContent('.mk-list')), '…and Make a roster’s Services step says the same');
  await s.go('rosters/dates'); await s.page.click('#sv-stopper summary'); await s.page.selectOption('#sv-stop', '17:00');
  await s.page.fill('#sv-stop-from', '2027-01-27'); await s.page.click('[data-act="rosters:stopsvc"]'); await s.page.click('[data-act="rosters:stopsvcgo"]'); await s.settle();
  await s.go('rosters'); await s.page.waitForSelector('.ro-sum');
  check(await noDates() === '', 'Stop holding a regular service gets rid of the line (' + await noDates() + ')');
  const docs = await s.docsNow();
  check(docs['services/2027-01-24-17'].ended === true && !Object.keys(docs).some(k => k.startsWith('services/') && docs[k].time === '17:00' && docs[k].date > '2027-01-27'), 'its last service is marked as the last one');
  await finish(s);
};
