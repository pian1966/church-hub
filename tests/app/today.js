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
  const emailOf = async (d, id) => d['people/' + id].email.toLowerCase();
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
  const card = async s => { await s.go('rosters/mine'); await s.go('home'); await wait(s, () => !!document.querySelector('main h1') && Store.rosterHere()); await s.page.waitForTimeout(300);   // no card before the roster is here
    return s.page.evaluate(() => { const c = document.getElementById('td-card'); return c ? { line: c.querySelector('.td-go b').textContent, href: c.querySelector('.td-go').getAttribute('href'), need: c.classList.contains('need') } : null; }); };
  const linkOn = async (s, route) => { await s.go(route); await s.page.waitForTimeout(150); return !!(await s.page.$('main .td-link a[href="#/rosters/today"]')); };
  /** Call and WhatsApp in the whole page, however they are drawn. */
  const phoneLinks = s => s.page.evaluate(() => document.querySelectorAll('main a[href^="tel:"], main a[href*="wa.me"]').length);
  /** Is there a Call button, and a WhatsApp one, on the row of this person? */
  const buttonsFor = (s, id) => s.page.evaluate(id => { const n = Hub.name(Store.get('people', id)), r = [...document.querySelectorAll('.td-row')].filter(r => (r.querySelector('.td-who b') || {}).textContent === n)[0];
    return r ? { call: !!r.querySelector('.td-call'), wa: !!r.querySelector('.td-wa'), held: !!Store.get('people', id).mobile } : null; }, id);
  /** Does their own page in People give this viewer a number to tap? */
  const telInPeople = async (s, id) => { await s.go('people/p/' + id); await wait(s, id => { const h = document.querySelector('main h1'); return !!h && h.textContent.indexOf(Store.get('people', id).lastName) >= 0; }, id); await s.page.waitForTimeout(150); return !!(await s.page.$('main a[href^="tel:"]')); };
  /** Nothing of the page for this viewer: no card, no link, and the address shows none of it. */
  const nothing = async (s, who) => {
    check(!(await card(s)), who + ' has no card on Home');
    let linked = false; for (const r of ['rosters', 'rosters/dates', 'rosters/mine', 'me']) linked = (await linkOn(s, r)) || linked;
    check(!linked, '…no link');
    await s.go('rosters/today'); await s.page.waitForTimeout(300);
    const v = await look(s);
    // They get what that address gave before (the Pastor's own Serving page names Thabo, who is in their band: not from today's roster)
    check(v.h1 !== 'Serving today' && !v.services.length && !v.depts.length && !(await s.page.$('.td-row, main a.crumb[href="#/rosters"]')) && !/Said no|Tim Jacobs|Sam Peters|Kavi/.test(v.text), '…and the address opens nothing of it: no names from it and nobody who said no');
  };
  const viewAs = async (s, role) => { await s.page.click('.side-viewas'); await s.page.click('#modal [data-act="hub:viewas"][data-r="' + role + '"]'); await wait(s, () => !!document.querySelector('.viewas')); };
  const viewBack = async s => { await s.page.click('.viewas [data-act="hub:viewas"]'); await wait(s, () => !document.querySelector('.viewas')); };
  const ticked = d => { d['settings/church'].seeOthers = { member: [], rosters: ['mobile'], kids: [] }; };

  /* ---------- the church office, here an Administrator: everything, Call, WhatsApp and Find someone ---------- */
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

  /* ---------- roster coordinator: everything, but a number only where People would show it ---------- */
  const everything = v => v.depts.indexOf('welcome') >= 0 && v.depts.indexOf('tech') >= 0 && !v.depts.some(x => /names/.test(x)) && v.tags >= 3;
  s = await session('sipho.dlamini@example.com', church(), AT);
  c = await card(s);
  check(c && c.line === 'Serving today: 13 places need someone' && await linkOn(s, 'rosters'), 'the roster coordinator has the card and the link');
  await open(s); v = await look(s);
  const coordinator = { depts: v.depts.join(), pos: JSON.stringify(v.pos) };
  check(everything(v) && v.find > 0, '…every department with its answers, and Find someone');
  check((await buttonsFor(s, 'p19')).held && !v.call.length && !v.wa.length && !(await phoneLinks(s)), '…and with nothing ticked in Settings, no Call or WhatsApp at all, though the phone holds the numbers');
  check(!v.text.includes('operation'), '…and never a reason');
  check(!(await telInPeople(s, 'p19')), '…just as People shows them no number');
  await finish(s);

  s = await session('sipho.dlamini@example.com', church(ticked), AT);
  await open(s); v = await look(s);
  const withMobile = v.call.join();
  check(everything(v) && v.call.includes('tel:0820001481') && v.wa.length === v.call.length, 'with Mobile ticked for Roster coordinators: Call and WhatsApp for people in the church directory');
  const b19 = await buttonsFor(s, 'p19'), b21 = await buttonsFor(s, 'p21');
  check(b21 && b21.held && !b21.call && !b21.wa, '…and none for someone who is not in the directory');
  const tel19 = await telInPeople(s, 'p19'), tel21 = await telInPeople(s, 'p21');
  check(b19 && b19.call === tel19 && b19.wa === tel19 && tel19 && b21.call === tel21 && !tel21, '…the button is there exactly when their page in People has a number to tap');
  await finish(s);

  /* ---------- a Pastor with the rosters tick is the church office too ---------- */
  s = await session('thandi.mokoena@example.com', church(d => { d['settings/church'].pastorCan = ['rosters']; d['roles/thandi.mokoena@example.com'].can = ['rosters']; }), AT);
  await open(s); v = await look(s);
  check(everything(v) && v.find > 0 && v.call.includes('tel:0820001481') && v.call.length > 0 && v.wa.length === v.call.length, 'a Pastor with the rosters tick sees every department with its answers, Call, WhatsApp and Find someone');
  await finish(s);

  /* ---------- a Pastor without it, and Children's ministry: nothing, unless they lead a department ---------- */
  for (const [email, who] of [['thandi.mokoena@example.com', 'a Pastor without the rosters tick'], ['grace.ndlovu@example.com', 'Children’s ministry']]) {
    s = await session(email, church(), AT);
    await nothing(s, who);
    await finish(s);
    s = await session(email, church(d => { const me = d['roles/' + email].personId; d['teams/tech'].leaderIds = [me]; d['rosterConfig/leaders'] = { by: { tech: me } }; d['rosterConfig/main'].allowLeaderPostPublishEdits = true; }), AT);
    await open(s); v = await look(s);
    check(v.depts[0] === 'tech' && v.depts.slice(1).every(x => /:names$/.test(x)) && v.tags === 1 && !/Said no/.test(v.text) && v.find === 1, who + ' who leads a department has the leader’s view: their own answers, the others as names');
    check(!v.call.length && !v.wa.length && !(await phoneLinks(s)), '…with no Call or WhatsApp');
    await s.page.click('.td-find[data-p="proj"]');
    check(await wait(s, () => !!document.querySelector('#modal [data-act="rosters:lpickgo"][data-s="svJan"][data-p="proj"][data-id="tech"]')), '…and Find someone opens the leader’s picker');
    await finish(s);
  }

  /* ---------- View as, from an Administrator: the same as the real ones ---------- */
  s = await session('linda.pillay@example.com', church(), AT);
  await open(s); await viewAs(s, 'rosters'); await open(s); v = await look(s);
  check(v.depts.join() === coordinator.depts && JSON.stringify(v.pos) === coordinator.pos && !v.call.length && !v.wa.length && !(await phoneLinks(s)), 'View as Roster coordinator: the same page as theirs, with no Call or WhatsApp');
  for (const [role, who] of [['kids', 'View as Children’s ministry'], ['member', 'View as Basic access']]) { await viewBack(s); await viewAs(s, role); await nothing(s, who); }
  await finish(s);
  s = await session('linda.pillay@example.com', church(ticked), AT);
  await open(s); await viewAs(s, 'rosters'); await open(s); v = await look(s);
  check(v.call.join() === withMobile && v.wa.length === v.call.length, 'View as Roster coordinator with Mobile ticked: the same buttons as theirs');
  await finish(s);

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

  /* ---------- a leader's message (step leader-message): Tim leads Technical, where Kavi and Ayanda serve today; Grace is the children's minister ---------- */
  const PUSH = { on: true, key: 'B' + 'x'.repeat(86), wait: 3 };
  const led = more => church(d => { d['assignments/tProj'] = Object.assign({}, d['assignments/tSound'], { positionId: 'proj', personId: 'p22', status: 'accepted' }); d['settings/church'].push = PUSH; d['settings/church'].childMinisterIds = ['p04']; if (more) more(d); });
  const young = d => { d['details/p20'] = Object.assign({}, d['details/p20'], { birthDate: '2016-03-01' }); };
  const msgs = async s => { const d = await s.docsNow(); return Object.keys(d).filter(k => /^messages\//.test(k) && d[k].about === 'turn').map(k => Object.assign({ id: k.split('/')[1], note: d['pushQueue/' + k.split('/')[1]] }, d[k])); };
  const audits = async s => { const d = await s.docsNow(); return Object.keys(d).filter(k => /^audit\//.test(k)).map(k => JSON.stringify(d[k])); };
  const press = async (s, id) => { await s.page.click('.td-msg[data-id="' + id + '"]'); await s.page.waitForSelector('#td-words'); };
  const say = s => s.page.evaluate(() => { const x = document.getElementById('td-say'), b = document.getElementById('td-send'); return { modal: x ? document.querySelector('#modal').textContent.replace(/\s+/g, ' ') : '', say: x ? x.textContent.trim() : '', btn: b ? b.textContent.trim() : '', words: (document.getElementById('td-words') || {}).value }; });
  const quiet = async s => (await s.page.evaluate(() => document.body.textContent)).match(/under 18|\bchild\b|young/i);
  const refusedNow = s => s.page.evaluate(() => { const n = window.__fake.denied.length; window.__fake.denied.length = 0; return n; });
  const buttons = s => s.page.evaluate(() => [...document.querySelectorAll('.td-msg')].map(b => b.dataset.id).sort().join());

  s = await session('tim.jacobs@example.com', led(young), AT);
  await open(s);
  check(await buttons(s) === 'tProj,tSound', 'a leader has Message beside each person in their own department, and nowhere else');
  check(!(await s.page.$('main a[href^="tel:"], main a[href*="wa.me"]')), '…still with no phone number');
  await press(s, 'tProj'); await s.page.click('#td-send'); await wait(s, () => document.getElementById('td-say').textContent);
  check((await say(s)).say === 'Write the message first.' && !(await msgs(s)).length, 'an empty box: nothing is sent');
  await s.page.fill('#td-words', 'Can you come at 8:30?'); await s.page.click('#td-send'); await wait(s, () => !document.getElementById('td-words'));
  let m = (await msgs(s))[0];
  check(m && m.to.join() === 'p22' && m.kind === 'direct' && m.aboutId === 'tProj' && m.groupId === '' && m.audience === 'Ayanda N.' && m.body === 'Can you come at 8:30?' && m.fromId === 'p14', 'to an adult: one tap, and to that person alone');
  check(m.note && m.note.to.join() === 'p22' && (await s.page.evaluate(id => window.__fake.writes.filter(w => w.includes('messages/' + id)).map(w => w.slice().sort().join()), m.id)).join('|') === 'messages/' + m.id + ',pushQueue/' + m.id, '…with its queue note in the same write');
  let lines = (await audits(s)).filter(x => x.includes(m.id));
  check(lines.length === 1 && !/8:30|Ayanda/.test(lines[0]), '…and one line in the log, without the words or a name');
  const logged = (await audits(s)).length;
  await press(s, 'tSound'); await s.page.fill('#td-words', 'Bring your headphones'); await s.page.click('#td-send'); await wait(s, () => document.getElementById('td-say').textContent);
  let w = await say(s);
  check(w.say.startsWith('This message also goes to the children’s minister') && w.say.endsWith('Nothing has been sent yet.') && w.btn === 'Send to both' && w.words === 'Bring your headphones', 'to someone under 18: the window says who else gets it, before anything is sent (' + w.say + ')');
  check((await msgs(s)).length === 1 && (await audits(s)).length === logged && (await refusedNow(s)) > 0, '…nothing was sent, and the database’s no is told to nobody and leaves no line in the log');
  check(!(await s.page.$('.toast.bad, .toast.err')) && !(await quiet(s)), '…no error, and not a word about age');
  await s.page.click('#modal [data-act="hub:close"]'); await s.page.waitForTimeout(150);
  check((await msgs(s)).length === 1, 'Cancel: nothing is sent');
  await press(s, 'tSound'); check((await say(s)).btn === 'Send', '…and nothing is remembered: the next time starts afresh');
  await s.page.fill('#td-words', 'Bring your headphones'); await s.page.click('#td-send'); await wait(s, () => document.getElementById('td-send').dataset.copied === '1');
  await s.page.click('#td-send'); await wait(s, () => !document.getElementById('td-words'));
  m = (await msgs(s)).filter(x => x.aboutId === 'tSound')[0];
  check(m && m.to.join() === 'p20,p04' && m.groupId === 'children' && m.audience === 'Kavi G.' && m.note.to.join() === 'p20,p04', 'Send to both: to the person and the children’s minister, both on the queue note');
  await refusedNow(s); check(!(await quiet(s)), '…and the leader’s screen still says nothing about age');
  check(!/"(minor|under18|birthDate|age)"/.test(await s.page.evaluate(() => JSON.stringify(Object.assign({}, localStorage)))), '…nor is anything about it kept on the phone');
  const sentDocs = await s.docsNow();
  await finish(s);
  // What arrives is headed with what it is about, never with the reader's own name (walk-through 2, F7)
  const heads = {};
  for (const [who, email] of [['the person written to', await emailOf(sentDocs, 'p22')], ['the children’s minister, who has a copy', await emailOf(sentDocs, 'p04')]]) {
    const r = await session(email, sentDocs, AT); await r.go('messages'); await wait(r, () => !!document.querySelector('.msg-top b'));
    heads[who] = await r.page.$$eval('.msg-top b', b => b.map(x => x.textContent));
    await finish(r);
  }
  check(heads['the person written to'].join() === 'Projection · Sun 5 Jan, 09:30', 'the person reads the position, date and time at the top (' + heads['the person written to'] + ')');
  check(heads['the children’s minister, who has a copy'].includes('Sound desk · Sun 5 Jan, 09:30'), '…and so does whoever has a copy (' + heads['the children’s minister, who has a copy'] + ')');

  s = await session('tim.jacobs@example.com', led(d => { young(d); Object.assign(d['settings/church'], { childMinisterIds: ['p14'], secretaryIds: [], seniorPastorId: '' }); }), AT);
  await open(s); await press(s, 'tSound'); await s.page.fill('#td-words', 'Hello'); await s.page.click('#td-send'); await wait(s, () => document.getElementById('td-say').textContent);
  w = await say(s);
  check(/^This message can’t be sent from here yet\. The church office first has to choose/.test(w.say) && w.btn === 'Send' && !(await msgs(s)).length && !(await quiet(s)), 'nobody chosen (the leader is the only children’s minister): the leader is sent to the church office, with no reason');
  await refusedNow(s); await finish(s);

  s = await session('tim.jacobs@example.com', led(d => { young(d); Object.assign(d['settings/church'], { childMinisterIds: ['p04', 'p02'] }); }), AT);
  await open(s); await press(s, 'tSound'); await s.page.fill('#td-words', 'Hello');
  // no answer from the database is not a no: nothing about anybody else is said, and the same words sent again can't arrive twice
  await s.page.evaluate(() => { window.__fake.failWrite = /^messages\//; }); await s.page.click('#td-send'); await wait(s, () => document.getElementById('td-say').textContent);
  check((await say(s)).say === 'This message could not be sent. Please try again.' && (await say(s)).btn === 'Send' && !(await msgs(s)).length, 'no answer from the database: please try again, and nothing about anyone else');
  await s.page.evaluate(() => { window.__fake.failWrite = null; }); await s.page.click('#td-send'); await wait(s, () => document.getElementById('td-send').dataset.copied === '1');
  check((await say(s)).btn === 'Send to all of them' && /the children’s ministers/.test((await say(s)).say), 'two children’s ministers: both are named');
  await s.page.evaluate(() => { window.__fake.loseAnswer = () => true; }); await s.page.click('#td-send'); await wait(s, () => /try again/.test(document.getElementById('td-say').textContent));
  await s.page.evaluate(() => { window.__fake.loseAnswer = null; }); await s.page.click('#td-send'); await wait(s, () => !document.getElementById('td-words'));
  check((await msgs(s)).length === 1 && (await msgs(s))[0].to.join() === 'p20,p04,p02', 'its answer was lost on the way: sent again, it is there once');
  await refusedNow(s);
  await press(s, 'tProj'); await s.page.fill('#td-words', 'Are you there?'); await s.page.context().setOffline(true); await s.page.click('#td-send'); await wait(s, () => document.getElementById('td-say').textContent);
  check(/^You’re offline, so nothing was sent/.test((await say(s)).say) && (await say(s)).words === 'Are you there?' && (await msgs(s)).length === 1, 'offline: it says so, keeps the words and sends nothing');
  await s.page.click('#modal [data-act="hub:close"]'); await s.page.context().setOffline(false); await s.page.waitForTimeout(600);
  check((await msgs(s)).length === 1, '…also not later: it never waits on the phone');
  await finish(s);

  // who has it, and who hasn't: a department the church office rosters too (the names from the directory), never the office as such
  s = await session('tim.jacobs@example.com', led(d => { d['teams/tech'].rosteredBy = 'office'; delete d['teamPools/tech']; }), AT);
  await open(s);
  const known = await s.page.evaluate(() => ['p20', 'p22'].filter(id => { const p = Store.get('people', id); return !!(p && Hub.name(p)); }).map(id => ({ p20: 'tSound', p22: 'tProj' })[id]).sort().join());
  check(await buttons(s) === known && await s.page.evaluate(() => Hub.can('rosters.message', 'tech') && !Hub.can('rosters.message', 'worship')), 'a department the church office rosters: Message beside those whose name the phone knows (' + (known || 'none here') + '), none beside “Someone”');
  await finish(s);
  for (const [email, who] of [['linda.pillay@example.com', 'an Administrator'], ['sipho.dlamini@example.com', 'a Roster coordinator']]) {
    s = await session(email, led(), AT); await open(s); check(await buttons(s) === '', who + ' who leads no department has no Message button here'); await finish(s);
  }
  s = await session('linda.pillay@example.com', led(d => { young(d); d['teams/tech'].leaderIds = ['p01']; d['assignments/tProj'].personId = 'p01'; }), AT);
  await open(s); check(await buttons(s) === 'tSound', 'an Administrator who leads the department has it, not beside themselves');
  await press(s, 'tSound'); await s.page.fill('#td-words', 'Hello'); await s.page.click('#td-send'); await wait(s, () => document.getElementById('td-say').textContent);
  check(/^This message also goes to the children’s minister \(Grace Ndlovu\)\./.test((await say(s)).say), '…and must copy like anyone; the name is shown where this phone knows it');
  await refusedNow(s); await s.page.click('#modal [data-act="hub:close"]'); await viewAs(s, 'rosters'); await open(s); check(await buttons(s) === '', 'View as: no Message button'); await finish(s);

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
      s = await session(email, led(d => { young(d); d['rosterConfig/main'].allowLeaderPostPublishEdits = true; }), AT);
      await s.page.setViewportSize({ width: 390, height: 844 });
      await s.page.evaluate(l => { I18n.set(l); Store.pref('lang', l); }, lang); await s.page.waitForTimeout(300);
      await s.go('home'); await s.page.waitForSelector('#td-card');
      const onHome = await s.page.evaluate(() => ({ over: document.documentElement.scrollWidth - document.documentElement.clientWidth, right: document.getElementById('td-card').getBoundingClientRect().right }));
      if (process.env.SHOTS) { await s.page.evaluate(() => document.getElementById('td-card').scrollIntoView({ block: 'center' })); await s.page.waitForTimeout(900); await s.page.screenshot({ path: process.env.SHOTS + '/today-home-' + who + '-' + lang + '.png' }); }
      await open(s);
      const fit = await s.page.evaluate(() => ({ over: document.documentElement.scrollWidth - document.documentElement.clientWidth, right: Math.max(...[...document.querySelectorAll('main .td-svc, main .td-svc *')].map(e => e.getBoundingClientRect().right)), w: document.documentElement.clientWidth }));
      if (process.env.SHOTS) { await s.page.waitForTimeout(900); await s.page.screenshot({ path: process.env.SHOTS + '/today-' + who + '-' + lang + '.png', fullPage: true }); }
      if (who === 'leader') {
        await press(s, 'tSound'); await s.page.fill('#td-words', 'Hello'); await s.page.click('#td-send'); await wait(s, () => document.getElementById('td-send').dataset.copied === '1');
        const box = await s.page.evaluate(() => ({ over: document.documentElement.scrollWidth - document.documentElement.clientWidth, right: Math.max(...[...document.querySelectorAll('#modal *')].map(e => e.getBoundingClientRect().right)), en: document.getElementById('td-send').textContent.trim() }));
        if (process.env.SHOTS) { await s.page.waitForTimeout(500); await s.page.screenshot({ path: process.env.SHOTS + '/today-message-' + lang + '.png' }); }
        check(box.over <= 0 && box.right <= 391 && (lang === 'en') === (box.en === 'Send to both'), 'the message window fits a 390px phone, in ' + lang); await refusedNow(s);
      }
      check(onHome.over <= 0 && onHome.right <= 391 && fit.over <= 0 && fit.right <= fit.w + 1, 'the card and the page fit a 390px phone (' + who + ', ' + lang + ')');
      await finish(s);
    }
  }
};
