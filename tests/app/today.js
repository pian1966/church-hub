/* Church & Trellis – browser test, part: Serving today (Rostering step 17; js/today.js, js/today-ui.js): the page for the day of a
 * service, its card on Home and the link on the Roster tab – what each kind of viewer gets, who gets nothing at all, and a phone.
 * One part of tests/app.test.js: node tests/app.test.js (or PARTS=today). */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session } = ctx;
  console.log('Serving today:');
  const DAY = '2031-01-05', AT = { date: DAY + 'T08:00:00' };
  const WHY = 'Away: having an operation';
  /** A church with a published Sunday: Tim has said no to the door, Sam is on the other place there, Kavi hasn't answered for sound,
   *  projection is empty, and a 6pm service is cancelled. Tim leads Technical. */
  const church = more => {
    const d = seedDocs();
    Object.keys(d).filter(k => k.startsWith('assignments/')).forEach(k => delete d[k]);
    Object.assign(d, { 'rosterConfig/main': { draftsOn: true }, 'rosterPeriods/2031-01': { state: 'published', teams: {} },
      'services/svJan': { date: DAY, time: '09:30', name: 'Morning service' },
      'services/svCan': { date: DAY, time: '18:00', name: 'Prayer evening', cancelled: true, cancelReason: 'Load-shedding' } });
    const put = (id, pos, team, who, status, more2) => { d['assignments/' + id] = Object.assign({ serviceId: 'svJan', positionId: pos, personId: who, status, state: 'published', teamId: team, periodId: '2031-01', askedAt: 1, source: 'manual' }, more2);
      d['skills/' + who + '_' + pos] = { personId: who, positionId: pos, frequency: 'monthly', times: [] }; };
    put('tDoor1', 'door', 'welcome', 'p14', 'declined', { declinedAt: '2030-12-30T10:00:00' });
    put('tDoor2', 'door', 'welcome', 'p19', 'accepted');
    put('tSound', 'sound', 'tech', 'p20', 'pending');
    put('tKeys', 'keys', 'worship', 'p21', 'declined', { declinedAt: '2030-12-30T10:00:00' });
    d['declineNotes/m1'] = { fromId: 'p14', to: ['p01', 'p05'], text: WHY, createdAt: '2030-12-30 10:00' };
    d['blockouts/bSam'] = { personId: 'p21', from: DAY, to: DAY, reason: WHY };
    d['teams/tech'] = Object.assign({}, d['teams/tech'], { leaderIds: ['p14'], rosteredBy: 'leaders' });
    d['rosterConfig/leaders'] = { by: { tech: 'p14' } };
    d['teamPools/tech'] = { people: [{ id: 'p20', n: 'Kavi G.' }, { id: 'p22', n: 'Ayanda N.' }, { id: 'p14', n: 'Tim J.' }], ids: ['p14', 'p20', 'p22'], skills: [{ personId: 'p20', positionId: 'sound', frequency: 'monthly', times: [] }, { personId: 'p22', positionId: 'proj', frequency: 'monthly', times: [] }], away: [], groups: [] };
    if (more) more(d);
    return d;
  };
  const wait = async (s, fn, arg) => { for (let i = 0; i < 100; i++) { if (await s.page.evaluate(fn, arg)) return true; await s.page.waitForTimeout(50); } return false; };
  const open = async s => { await s.go('rosters/today'); await wait(s, () => !!document.querySelector('.td-svc, main .empty')); };
  /** What the page shows: per service, per department, per position. */
  const look = s => s.page.evaluate(() => ({
    h1: (document.querySelector('main h1') || {}).textContent, text: document.querySelector('main').textContent,
    services: [...document.querySelectorAll('.td-svc')].map(x => x.dataset.s),
    depts: [...document.querySelectorAll('.td-dept')].map(x => x.dataset.t + (x.classList.contains('names') ? ':names' : '')),
    pos: [...document.querySelectorAll('.td-pos')].reduce((m, x) => { m[x.dataset.p] = { rows: [...x.querySelectorAll('.td-row')].map(r => r.querySelector('.td-who').textContent.replace(/\s+/g, ' ').trim()), gaps: x.querySelectorAll('.td-gap').length, find: x.querySelectorAll('.td-find').length }; return m; }, {}),
    tags: document.querySelectorAll('.td-svc .tag').length,
    call: [...document.querySelectorAll('.td-call')].map(a => a.getAttribute('href')), wa: [...document.querySelectorAll('.td-wa')].map(a => a.getAttribute('href')),
    find: document.querySelectorAll('.td-find').length
  }));
  const card = async s => { await s.go('rosters/mine'); await s.go('home'); await wait(s, () => !!document.querySelector('main h1')); await s.page.waitForTimeout(300);
    return s.page.evaluate(() => { const c = document.getElementById('td-card'); return c ? { line: c.querySelector('.td-go b').textContent, href: c.querySelector('.td-go').getAttribute('href'), need: c.classList.contains('need') } : null; }); };
  const linkOn = async (s, route) => { await s.go(route); await s.page.waitForTimeout(150); return !!(await s.page.$('main .td-link a[href="#/rosters/today"]')); };

  /* ---------- the church office: everything, Call, WhatsApp and Find someone ---------- */
  let s = await session('linda.pillay@example.com', church(), AT);
  let c = await card(s);
  check(c && c.line === 'Serving today: 13 places need someone' && c.href === '#/rosters/today' && c.need, 'the office has a card on Home that says how many places need someone (' + (c && c.line) + ')');
  check(await linkOn(s, 'rosters') && await linkOn(s, 'rosters/dates'), '…and a link Serving today on Rosters');
  await open(s); let v = await look(s);
  check(v.h1 === 'Serving today' && v.services.join() === 'svJan', 'the page shows today’s service and leaves out the cancelled one');
  check(/Tim Jacobs Said no/.test(v.pos.door.rows.join('|')) && /Sam Peters Yes/.test(v.pos.door.rows.join('|')) && /Kavi Govender Not answered/.test(v.pos.sound.rows.join('|')), 'who is on, with yes, said no and not answered');
  check(v.pos.proj.rows.join() === 'Needs someone' && v.pos.proj.gaps === 1 && v.pos.proj.find === 1 && v.pos.door.gaps === 1 && v.pos.door.find === 1 && v.pos.sound.gaps === 0, 'empty places and places someone said no to are marked, each with one Find someone');
  check(!v.text.includes('operation') && !v.text.includes('Load-shedding'), 'never why someone said no or is away');
  check(v.call.includes('tel:0820001481') && v.wa.includes('https://wa.me/27820001481') && !v.call.includes('tel:0820001000'), 'Call and WhatsApp with the phone’s own apps, and none beside your own name');
  const before = await s.atRest();
  await s.go('home'); await open(s);
  check(await s.atRest() === before, 'looking at the page saves and sends nothing');
  await s.page.click('.td-find[data-p="proj"]'); await s.page.waitForSelector('#modal [data-act="rosters:pick"]');
  check(await s.page.evaluate(() => !!document.querySelector('#modal [data-act="rosters:pick"][data-s="svJan"][data-p="proj"]')), 'Find someone opens the picker for that place');
  await s.page.click('#modal [data-act="rosters:pick"]:not([disabled])'); await s.settle();
  await open(s); v = await look(s);
  check(/Not told yet/.test(v.pos.proj.rows.join()) && !!(await s.page.$('.td-untold a[href="#/rosters"]')), 'someone added to a published roster says Not told yet, with the way to Send updates');
  await s.go('home'); await s.page.waitForSelector('#td-card'); await s.page.click('[data-act="rosters:todayhide"]');
  check(await wait(s, () => !document.getElementById('td-card')) && !(await card(s)), 'Hide for today takes the card off Home');
  await open(s);
  check(!!(await s.page.$('.td-svc')), '…and the page is still there');
  await finish(s);

  /* ---------- roster coordinator, Pastor and Children's ministry: everything ---------- */
  for (const [email, who, finds] of [['sipho.dlamini@example.com', 'the roster coordinator', true], ['thandi.mokoena@example.com', 'a Pastor', null], ['grace.ndlovu@example.com', 'Children’s ministry', false]]) {
    s = await session(email, church(), AT);
    await open(s); v = await look(s);
    const may = await s.page.evaluate(() => Hub.can('rosters.manage'));
    check(v.depts.indexOf('welcome') >= 0 && v.depts.indexOf('tech') >= 0 && !v.depts.some(x => /names/.test(x)) && v.tags >= 3 && v.call.length > 0 && v.wa.length === v.call.length, who + ' sees every department with its answers, Call and WhatsApp');
    check((v.find > 0) === may && (finds === null || may === finds), who + (may ? ' has Find someone' : ' has no Find someone'));
    check(!v.text.includes('operation'), '…and never a reason');
    await finish(s);
  }

  /* ---------- a department's leader: their own department with answers, the others as names ---------- */
  s = await session('tim.jacobs@example.com', church(d => { d['rosterConfig/main'].allowLeaderPostPublishEdits = true; }), AT);
  c = await card(s);
  check(c && c.line === 'Serving today: 1 place needs someone', 'a leader’s card counts their own department only (' + (c && c.line) + ')');
  check(await linkOn(s, 'rosters/team'), '…and My department has the link');
  await open(s); v = await look(s);
  check(v.depts[0] === 'tech' && v.depts.slice(1).every(x => /:names$/.test(x)) && v.depts.indexOf('welcome:names') > 0, 'their department first, the others as names only');
  check(/Kavi G\. Not answered/.test(v.pos.sound.rows.join()) && v.pos.proj.find === 1 && v.find === 1, 'their own department has answers and Find someone');
  check(v.pos.door.rows.length === 1 && /Sam/.test(v.pos.door.rows[0]) && !/Yes|Said no|Tim/.test(v.pos.door.rows[0]) && v.pos.door.gaps === 0 && !v.pos.keys, 'another department: names only, no answers, nobody who said no and no empty places');
  check(v.tags === 1 && !/Said no/.test(v.text) && !v.text.includes('operation'), '…so no answer of another department is anywhere on the page');
  check(v.call.length === 0 && v.wa.length === 0 && !(await s.page.$('main a[href^="tel:"], main a[href*="wa.me"]')), 'a leader has no Call or WhatsApp');
  await s.page.click('.td-find[data-p="proj"]');
  await s.page.waitForSelector('#modal [data-act="rosters:lpickgo"]');
  check(await s.page.evaluate(() => !!document.querySelector('#modal [data-act="rosters:lpickgo"][data-s="svJan"][data-p="proj"][data-id="tech"]')), 'Find someone opens the leader’s own picker for that place');
  await s.page.click('#modal .cand .btn[data-act="rosters:lpickgo"]'); await s.settle();
  await open(s); v = await look(s);
  check(/Ayanda N\. Not told yet/.test(v.pos.proj.rows.join()) && !!(await s.page.$('.td-untold a[href="#/rosters/team/tech"]')), '…and after adding someone, the page says Not told yet and leads to their department’s roster');
  await finish(s);
  // …and when the church doesn't let leaders change a published month, the page says so instead
  s = await session('tim.jacobs@example.com', church(), AT);
  await open(s); v = await look(s);
  check(v.find === 0 && !!(await s.page.$('.td-locked')), 'a leader who may not change a published roster has no button, and is told why');
  await finish(s);

  /* ---------- everyone else: no page, no card, no link ---------- */
  for (const [email, who] of [['kavi.govender@example.com', 'a Church Partner'], ['jason.naidoo@example.com', 'someone who attends']]) {
    s = await session(email, church(), AT);
    check(!(await card(s)), who + ' has no card on Home');
    check(!(await linkOn(s, 'rosters/mine')) && !(await linkOn(s, 'me')), '…no link');
    await s.go('rosters/today'); await s.page.waitForTimeout(300);
    v = await look(s);
    check(v.h1 !== 'Serving today' && !v.services.length && !v.text.includes('Said no'), '…and the address opens nothing of it');
    await finish(s);
  }

  /* ---------- a day with no service, and a month that isn't published ---------- */
  s = await session('linda.pillay@example.com', church(), { date: '2031-01-06T08:00:00' });
  check(!(await card(s)), 'the day after: no card');
  await open(s);
  check(/There’s no service today\./.test(await s.text()), '…and the page says there is no service');
  await finish(s);
  s = await session('linda.pillay@example.com', church(d => { d['rosterPeriods/2031-01'].state = 'draft'; Object.keys(d).filter(k => k.startsWith('assignments/')).forEach(k => { d[k].state = 'draft'; if (d[k].status !== 'declined') d[k].status = 'pending'; }); }), AT);
  check(!(await card(s)), 'a month that isn’t published: no card');
  await open(s); v = await look(s);
  check(!v.depts.length && /hasn’t been published yet/.test(v.text) && !/Kavi/.test(v.text), '…and the page shows nobody from a draft');
  await finish(s);

  /* ---------- on a phone, in three languages ---------- */
  for (const [email, who] of [['linda.pillay@example.com', 'office'], ['tim.jacobs@example.com', 'leader']]) {
    for (const lang of ['en', 'xh', 'st']) {
      s = await session(email, church(d => { d['rosterConfig/main'].allowLeaderPostPublishEdits = true; }), AT);
      await s.page.setViewportSize({ width: 390, height: 844 });
      await s.page.evaluate(l => { I18n.set(l); Store.pref('lang', l); }, lang); await s.page.waitForTimeout(300);
      await s.go('home'); await s.page.waitForSelector('#td-card');
      const onHome = await s.page.evaluate(() => ({ over: document.documentElement.scrollWidth - document.documentElement.clientWidth, right: document.getElementById('td-card').getBoundingClientRect().right }));
      if (process.env.SHOTS) { await s.page.evaluate(() => document.getElementById('td-card').scrollIntoView({ block: 'center' })); await s.page.waitForTimeout(900); await s.page.screenshot({ path: process.env.SHOTS + '/today-home-' + who + '-' + lang + '.png' }); }
      await open(s);
      const fit = await s.page.evaluate(() => ({ over: document.documentElement.scrollWidth - document.documentElement.clientWidth, right: Math.max(...[...document.querySelectorAll('main .td-svc, main .td-svc *')].map(e => e.getBoundingClientRect().right)), w: document.documentElement.clientWidth }));
      if (process.env.SHOTS) { await s.page.waitForTimeout(900); await s.page.screenshot({ path: process.env.SHOTS + '/today-' + who + '-' + lang + '.png', fullPage: true }); }
      check(onHome.over <= 0 && onHome.right <= 391 && fit.over <= 0 && fit.right <= fit.w + 1, 'the card and the page fit a 390px phone (' + who + ', ' + lang + ')');
      await finish(s);
    }
  }
};
