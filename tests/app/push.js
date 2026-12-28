/* Church & Trellis – browser test, part: phone notifications, the Store's part (step push-data-opus; js/push.js; no screens yet). A device is saved,
 * taken off and forgotten; the switches; "seen"; the queue note that goes with a message; what is logged and what the church office is told.
 * Who may do what in the database is tested in tests/rules-push.mjs. One part of tests/app.test.js: PARTS=push node tests/app.test.js */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session, browser, BASE } = ctx;
  console.log('Phone notifications (data):');
  const KEY = 'B' + 'x'.repeat(86), TIM = 'tim.jacobs@example.com', LINDA = 'linda.pillay@example.com', today = new Date().toISOString().slice(0, 10), ROPUSH = 'messages/ro_push_p14_' + today;
  const day = n => new Date(Date.now() + 120 * 60000 + n * 864e5).toISOString().slice(0, 10);
  const dev = (n, kind) => ({ address: 'https://fcm.googleapis.com/fcm/send/made-up' + n, p256dh: 'B' + 'k'.repeat(86), auth: 'a'.repeat(22), kind: kind || 'android' });
  const seed = (on, more) => {
    const d = seedDocs(); d['settings/church'].push = { on, key: KEY, wait: 3 };
    Object.keys(d).filter(k => k.startsWith('assignments/')).forEach(k => { d[k].state = 'published'; if (d[k].personId === 'p14') delete d[k]; });
    d['rosterConfig/main'] = { draftsOn: true, remindOn: true }; d['services/svPu'] = { date: day(20), time: '10:00', name: 'Morning' };
    d['assignments/puTim'] = { serviceId: 'svPu', positionId: 'door', personId: 'p14', status: 'accepted', state: 'published', teamId: 'welcome', periodId: day(20).slice(0, 7) };
    return Object.assign(d, more);
  };
  const run = (s, fn, arg) => s.page.evaluate(fn, arg), why = p => p.then(() => 'yes', e => String(e.message));
  const save = (s, d) => run(s, x => Store.pushSave(x).then(() => 'yes', e => e.message), d);
  const audits = d => Object.keys(d).filter(k => k.startsWith('audit/') && /^pushTo\//.test(d[k].target)).map(k => d[k]);
  const writesOf = (s, re) => run(s, r => window.__fake.writes.filter(w => w.some(x => new RegExp(r).test(x))).map(w => w.join('|')), re);

  /* ---------- the demo, off, and the settings ---------- */
  const c = await browser.newContext({ serviceWorkers: 'block' }), p = await c.newPage(); await p.route(u => !u.href.startsWith('http://127.0.0.1'), r => r.abort());
  await p.goto(BASE + '?demo'); await p.selectOption('#si-any', 'p01'); await p.click('[data-act="hub:signinany"]');
  check(await p.evaluate(x => Promise.all([Store.pushWhy(), Store.pushSave(x).catch(e => e.message), Store.setPush({ on: true }).then(() => 'yes', () => 'no')]).then(r => r.join()), dev(1)) === 'demo,demo,no', 'the demo has none of it');
  await c.close();
  let s = await session(TIM, seed(false)), docs;
  check(await run(s, () => Store.pushWhy()) === 'off' && await save(s, dev(1)) === 'off', 'switched off for the church: no device can be saved');
  check(await run(s, () => Store.setPush({ on: true }).then(() => 'yes', e => e.message)) !== 'yes', 'only an Administrator changes the church’s switch');
  await run(s, () => { Store.put('messages', { kind: 'office', fromId: 'p14', fromName: 'Tim Jacobs', to: [], title: '', body: 'Hello', audience: 'Office', deliveredBy: ['p14'], readBy: ['p14'] }); }); await s.settle();
  await finish(s);
  const none = seed(false); delete none['settings/church'].push;
  s = await session(LINDA, none);
  check(await run(s, k => Promise.all([{ on: true }, { on: true, key: 'short' }, { key: k, wait: 0 }, { key: k, wait: 2.5 }, { key: k, on: 'yes' }].map(o => Store.setPush(o).then(() => 1, () => 0))).then(r => r.join('')), KEY) === '00000', 'never on without a proper key, or with a wait that isn’t 1 to 12 hours');
  await run(s, k => Store.setPush({ on: true, key: k }), KEY); await run(s, () => Store.setPush({ wait: 5 })); await s.settle(); docs = await s.docsNow();
  check(JSON.stringify(docs['settings/church'].push) === JSON.stringify({ on: true, key: KEY, wait: 5 }) && Object.keys(docs).filter(k => k.startsWith('audit/')).some(k => /^Notifications on phones on, an email after 5 hours$/.test(docs[k].action)), 'an Administrator switches it on and sets the wait; both are logged');

  // Who the robot nudges for a message to the church office (settings.officeReaders): there with the switch, gone with it, in the same write
  const readersOf = d => Object.keys(d).filter(k => k.startsWith('roles/') && ['admin', 'pastor'].includes(d[k].role)).map(k => d[k].personId).sort().join();   // whom firestore.rules lets read one: manager()
  const listed = d => { const l = d['settings/church'].officeReaders; return l === undefined ? 'none' : l.join(); };
  const onList = listed(docs); await run(s, () => Store.setPush({ on: false })); await s.settle(); docs = await s.docsNow();
  check(onList === readersOf(docs) && listed(docs) === 'none' && docs['settings/church'].push.on === false, 'the list of who reads the church office’s messages comes with the switch and goes with it');
  await run(s, () => Store.setPush({ on: true })); await s.settle();

  /* ---------- a message takes its queue note with it, in one write ---------- */
  const send = o => run(s, x => Store.put('messages', Object.assign({ kind: 'people', fromId: 'p01', fromName: 'Linda Pillay', to: ['p14', 'p15'], title: '', body: 'Made-up words', audience: 'Tim and Anna', deliveredBy: ['p01'], readBy: ['p01'] }, x)).id, o);
  const m1 = await send({ id: 'pum1' }), m2 = await send({ id: 'pum2', showFrom: 1900000000000 }), m3 = await send({ id: 'pum3', to: ['p01'] }); await s.settle(); docs = await s.docsNow();
  const q = docs['pushQueue/' + m1];
  check(!!docs['messages/' + m1] && !!q && q.to.join() === 'p14,p15' && q.due === 0 && Object.keys(q).sort().join() === 'at,due,to' && docs['pushQueue/' + m2].due === 1900000000000, 'a message to others: its note says who and when, and nothing else');
  check((await writesOf(s, '^messages/pum1$')).join() === 'messages/pum1|pushQueue/pum1' && !!docs['messages/' + m3] && !docs['pushQueue/' + m3], '…in the same write; none for a note to oneself');
  // A message that waits for the database's answer (publishing a roster, Send updates: Store.noteOnce) takes its note with it too
  const once = await run(s, () => Store.noteOnce({ id: 'pum5', kind: 'roster', roster: 'ask', turns: ['puTim'], fromId: 'p01', fromName: 'Linda Pillay', to: ['p14'], title: '', body: 'Made-up words', audience: '', deliveredBy: ['p01'], readBy: ['p01'] })); await s.settle(); docs = await s.docsNow();
  check(once === true && (docs['pushQueue/pum5'] || { to: [] }).to.join() === 'p14' && (await writesOf(s, '^messages/pum5$')).join() === 'messages/pum5|pushQueue/pum5', '…and so does one that waits for the database’s answer, as when a roster is published');
  // A message to the church office names nobody, and neither does its note (step push-leavers)
  await send({ id: 'pum7', kind: 'office', to: [], audience: '' }); await s.settle(); docs = await s.docsNow();
  check(!!docs['messages/pum7'] && !!docs['pushQueue/pum7'] && JSON.stringify(docs['pushQueue/pum7'].to) === '[]' && Object.keys(docs['pushQueue/pum7']).sort().join() === 'at,due,to' && (await writesOf(s, '^messages/pum7$')).join() === 'messages/pum7|pushQueue/pum7', 'a message to the church office: a note that names nobody, in the same write');
  // The note is refused (older rules): the message still goes
  await run(s, () => { window.__fake.docs['pushQueue/pum4'] = { to: [], due: 0 }; }); await send({ id: 'pum4' }); await s.settle(); docs = await s.docsNow();
  check(!!docs['messages/pum4'] && docs['pushQueue/pum4'].to.length === 0 && (await s.denied()).length === 1, 'a queue note the database refuses never holds the message up');
  await run(s, () => { window.__fake.denied.length = 0; });
  // The rules from before notifications altogether (the app arrives before its rules do): a message goes alone, and an Administrator who deletes
  // someone for good is told nothing about devices – there are none, and the refusal is no news (the Architect's read, 25 Dec 2026)
  await run(s, () => { window.__fake.beforePush = true; window.__told = []; Store.onError(m => window.__told.push(m)); }); await send({ id: 'pum6' }); await s.settle();
  await run(s, () => Store.purge('p27')); await s.settle(); docs = await s.docsNow();
  check(!!docs['messages/pum6'] && !docs['pushQueue/pum6'] && (await s.denied()).some(x => /pushTo\/p27/.test(x)) && (await run(s, () => window.__told.join(' | '))) === '',
    'the rules from before notifications: the message goes alone, and deleting someone for good tells the Administrator nothing about devices' + (await run(s, () => window.__told.length ? ': ' + window.__told.join(' | ') : '')));
  await run(s, () => { window.__fake.beforePush = false; window.__fake.denied.length = 0; });
  // Someone is marked as left: their devices go, without being read
  await run(s, x => window.__fake.seed({ 'pushTo/p14': { subs: [x] } }), 'made up'); await run(s, () => { const t = JSON.parse(JSON.stringify(Store.get('people', 'p14'))); t.active = false; Store.put('people', t); }); await s.settle(); docs = await s.docsNow();
  check(!docs['pushTo/p14'] && !(await run(s, () => window.__fake.serverGets['pushTo/p14'])), 'marked as left: their devices are deleted at once, and nobody’s app read them');
  // Viewing as someone else
  await run(s, () => Store.preview('member')); await s.page.waitForTimeout(300);
  check(await run(s, () => Store.pushWhy()) === 'viewAs' && await save(s, dev(1)) === 'viewAs', 'nothing while viewing as someone else');
  await run(s, () => Store.preview('')); await s.page.waitForTimeout(300); await finish(s);

  // Deleted for good by a Pastor who may use the Bin: their devices go too, also when an earlier attempt (a Pastor without the tick) had left them
  const byPastor = seed(true, { 'pushTo/p14': { subs: ['made up'] } }); byPastor['settings/church'].pastorCan = ['people']; byPastor['settings/church'].seniorPastorId = '';
  Object.keys(byPastor).filter(k => k.startsWith('roles/') && byPastor[k].role === 'pastor').forEach(k => { byPastor[k].can = ['people']; });
  Object.assign(byPastor['people/p14'], { active: false }); s = await session('thandi.mokoena@example.com', byPastor); await s.settle();
  await run(s, () => Store.purge('p14')); await s.settle(); docs = await s.docsNow();
  check(!docs['pushTo/p14'] && !(await run(s, () => window.__fake.serverGets['pushTo/p14'])), 'deleted for good by a Pastor with the tick for people: their devices go, unread'); await finish(s);

  /* ---------- someone has left or died: their devices go at once, whoever records it (step push-leavers) ---------- */
  // Thandi is a Pastor without the "people" tick. Nobody is told anything, nobody's app reads the devices, and nothing about them is logged
  const THANDI = 'thandi.mokoena@example.com';
  const church = (on, f) => {
    const d = seed(on, { 'pushTo/p14': { subs: ['made up'], c: false }, 'pushTo/p21': { subs: ['made up'] }, 'pushTo/p15': { subs: ['made up'] } });
    d['settings/church'].pastorCan = []; d['settings/church'].seniorCan = []; Object.keys(d).filter(k => k.startsWith('roles/')).forEach(k => { delete d[k].can; }); if (f) f(d); return d;
  };
  const open = async (who, d) => { const x = await session(who, d); await x.settle(); await run(x, () => { window.__told = []; Store.onError(m => window.__told.push(m)); }); return x; };
  const quiet = async x => !(await run(x, () => window.__told.length || Object.keys(window.__fake.serverGets).some(k => /^pushTo/.test(k)) || window.__fake.listening().some(l => /pushTo/.test(l.doc || l.list)))) && !audits(await x.docsNow()).length;
  const died = async x => { await x.go('people/p/p21'); await x.page.click('[data-act="people:death"]'); await x.page.click('[data-act="people:savedeath"]'); await x.settle(); return x.docsNow(); };
  const pushWrites = x => run(x, () => window.__fake.writes.filter(w => w.some(p => /^(delete )?push/.test(p))).length);
  for (const [who, name] of [[THANDI, 'a Pastor without the tick for people'], [LINDA, 'an Administrator']]) {
    s = await open(who, church(true)); docs = await died(s);
    check(docs['people/p21'].category === 'Deceased' && !docs['pushTo/p21'] && await quiet(s) && (await s.denied()).length === 0, name + ' records a death: that person’s devices go at once, unread, and nobody is told');
    if (who === LINDA) { await s.go('people/p/p14'); await s.page.click('[data-act="people:edit"]'); await s.page.click('[data-act="people:archive"]'); await s.page.click('[data-act="people:archive"]'); }   // Mark as left
    else await run(s, () => { const t = JSON.parse(JSON.stringify(Store.get('people', 'p14'))); t.category = 'Former member'; Store.put('people', t); });   // as Edit details does it
    await s.settle(); docs = await s.docsNow();
    check(docs['people/p14'].category === 'Former member' && !docs['pushTo/p14'] && !!docs['pushTo/p15'] && await quiet(s) && (await s.denied()).length === 0, name + ' marks someone as left: theirs go too, and nobody else’s');
    await run(s, () => { const t = JSON.parse(JSON.stringify(Store.get('people', 'p15'))); t.mobile = '082 000 0000'; Store.put('people', t); }); await s.settle();
    check(!!(await s.docsNow())['pushTo/p15'], '…any other change to somebody leaves their devices alone'); await finish(s);
  }
  // Rules older than this step (the app arrives first): the database refuses the Pastor. The death is saved, and nobody hears of it
  s = await open(THANDI, church(true)); await run(s, () => { window.__fake.beforeLeavers = true; }); docs = await died(s);
  check(docs['people/p21'].category === 'Deceased' && !!docs['pushTo/p21'] && await quiet(s) && (await s.denied()).join() === 'delete pushTo/p21', 'older rules: the death is recorded, the devices stay, and nobody is told');
  await run(s, () => { window.__fake.beforeLeavers = false; window.__fake.denied.length = 0; const t = JSON.parse(JSON.stringify(Store.get('people', 'p21'))); t.category = 'Former member'; Store.put('people', t); }); await s.settle();
  check(!(await s.docsNow())['pushTo/p21'], '…and go once the rules are there and it is recorded again another way'); await finish(s);
  // A church that has never had notifications on: nothing is asked or written. One that switched them off again may still hold devices
  s = await open(THANDI, church(true, d => { delete d['settings/church'].push; })); docs = await died(s);
  check(!!docs['pushTo/p21'] && await pushWrites(s) === 0 && await quiet(s), 'a church that never switched notifications on: nothing about devices is read or written'); await finish(s);
  s = await open(THANDI, church(false)); docs = await died(s);
  check(!docs['pushTo/p21'] && await pushWrites(s) === 1 && await quiet(s), 'switched off again: the devices it still holds for that person go, with one write'); await finish(s);

  // The list of who reads the church office's messages (settings.officeReaders), kept in step by an Administrator's app
  const settingsWrites = x => run(x, () => window.__fake.writes.filter(w => w.includes('settings/church')).length);
  const change = (x, id, o) => run(x, a => { const t = JSON.parse(JSON.stringify(Store.get('people', a.id))); Object.assign(t, a.o); Store.put('people', t); }, { id, o }).then(() => x.settle()).then(() => x.docsNow());
  s = await open(LINDA, church(true)); await s.page.waitForFunction(() => !!window.__fake.docs['settings/church'].officeReaders, null, { timeout: 8000 }); docs = await s.docsNow();
  const roster = Object.keys(docs).filter(k => k.startsWith('people/') && docs[k].appRole === 'rosters').map(k => k.slice(7)), full = listed(docs);
  check(full === readersOf(docs) && full.split(',').includes('p02') && roster.length > 0 && !roster.some(x => full.split(',').includes(x)), 'exactly the Administrators and Pastors whom the rules let read one; no Roster coordinator');
  const w0 = await settingsWrites(s); await change(s, 'p15', { mobile: '082 000 0001' });
  check(await settingsWrites(s) === w0, '…and nothing is written when nothing changed');
  const third = full.split(',').filter(x => x !== 'p01' && x !== 'p02')[0];
  docs = await change(s, 'p15', { appRole: 'pastor' }); const more = listed(docs); docs = await change(s, 'p15', { appRole: 'rosters' }); const less = listed(docs);
  check(more.split(',').includes('p15') && less === full && less === readersOf(docs), 'someone becomes a Pastor, and stops being one: the list follows');
  docs = await change(s, 'p02', { active: false, category: 'Former member' }); const left2 = listed(docs);
  docs = third ? await change(s, third, { active: false, category: 'Deceased', deceasedAt: today, appRole: 'none' }) : docs;
  check(!left2.split(',').includes('p02') && !listed(docs).split(',').includes(third) && listed(docs).split(',').includes('p01'), '…and when one of them leaves or dies'); await finish(s);
  // Opened again: right already, so nothing is written. A Pastor took somebody off: the next Administrator's app puts the list right
  s = await open(LINDA, church(true, d => { d['settings/church'].officeReaders = full.split(','); })); await s.page.waitForTimeout(3000); await s.settle();
  check(await settingsWrites(s) === 0, 'opening the app writes nothing while the list is right'); await finish(s);
  s = await open(LINDA, church(true, d => { d['settings/church'].officeReaders = full.split(',').concat('p99'); })); await s.page.waitForFunction(n => window.__fake.docs['settings/church'].officeReaders.length === n, full.split(',').length, { timeout: 8000 });
  check(listed(await s.docsNow()) === full && await settingsWrites(s) === 1, '…and puts right one that isn’t'); await finish(s);
  // Off, but the list is still there (an older copy of the settings was saved over it): taken away. Never on: never made. A Pastor's app never writes it
  s = await open(LINDA, church(false, d => { d['settings/church'].officeReaders = ['p01']; })); await s.page.waitForFunction(() => window.__fake.docs['settings/church'].officeReaders === undefined, null, { timeout: 8000 });
  check(await settingsWrites(s) === 1, 'switched off: a list that is still there is taken away'); await finish(s);
  s = await open(LINDA, church(true, d => { delete d['settings/church'].push; })); await s.page.waitForTimeout(3000); await s.settle();
  check(listed(await s.docsNow()) === 'none' && await settingsWrites(s) === 0, 'never switched on: no list'); await finish(s);
  s = await open(THANDI, church(true)); await s.page.waitForTimeout(3000); await s.settle();
  check(listed(await s.docsNow()) === 'none', 'a Pastor’s app doesn’t keep it'); await finish(s);

  // A message written offline waits without a note, and takes it along when it is sent (the rules accept a note only together with a new message)
  s = await open(LINDA, church(true)); await s.page.context().setOffline(true);
  await run(s, () => Store.put('messages', { id: 'pum8', kind: 'people', fromId: 'p01', fromName: 'Linda Pillay', to: ['p15'], title: '', body: 'Made-up words', audience: 'Anna', deliveredBy: ['p01'], readBy: ['p01'] }));
  const waited = await run(s, () => Store.waiting().map(w => w.path).join()) === 'messages/pum8' && await pushWrites(s) === 0;
  await s.page.context().setOffline(false); await s.page.waitForFunction(() => !Store.waiting().length, null, { timeout: 8000 }); await s.settle(); docs = await s.docsNow();
  check(waited && !!docs['messages/pum8'] && (docs['pushQueue/pum8'] || { to: [] }).to.join() === 'p15' && (await writesOf(s, '^messages/pum8$')).join() === 'messages/pum8|pushQueue/pum8', 'a message that waited offline: its note goes with it, in one write'); await finish(s);

  // Marked as left, while their own phone is still signed in: renewing it brings nothing back, and this device stops
  s = await session(TIM, seed(true)); await save(s, dev(9)); await s.settle();
  await run(s, () => { window.__stopped = 0; Store.onPushForget(() => { window.__stopped++; }); const D = window.__fake.docs; D['people/p14'].active = false; delete D['pushTo/p14']; });
  const left = await save(s, dev(9)); await s.settle();
  check(left === 'left' && !(await s.docsNow())['pushTo/p14'] && await run(s, () => window.__stopped) === 1 && await run(s, () => Store.pushHere()) === '', 'marked as left with their phone still signed in: the device isn’t saved again, and stops'); await finish(s);
  // …and the same when only their category says so (the Category box, Change selected or an import: "active" stays as it was), as the rules and the reminders by email have it
  const former = seed(true); former['people/p14'].category = 'Former member';
  s = await session(TIM, former); await s.settle();
  check(await save(s, dev(9)) === 'left' && !(await s.docsNow())['pushTo/p14'] && await run(s, () => Store.pushHere()) === '', 'the category Former member alone: no device is saved for them either'); await finish(s);

  /* ---------- a person's own device and switches ---------- */
  s = await session(TIM, seed(true)); await s.settle();
  check(!(await run(s, () => window.__fake.serverGets['pushTo/p14'])) && !(await run(s, () => window.__fake.listening().some(l => /pushTo/.test(l.doc || l.list)))), 'opening the app asks nothing about devices, and listens to nothing');
  check(await run(s, () => Store.pushMine().then(m => JSON.stringify(m))) === '{"r":true,"m":true,"c":true,"devices":[]}', 'no device yet; all three switches on');
  check(await save(s, Object.assign(dev(1), { address: 'https://example.org/x' })) !== 'yes' && await save(s, dev(1)) === 'yes', 'an address that isn’t a browser’s notification service is refused; a proper one is saved');
  await s.settle(); docs = await s.docsNow();
  check(docs['pushTo/p14'].subs.length === 1 && docs['pushTo/p14'].subs[0].endsWith('|android|' + today.slice(0, 7)) && await run(s, () => Store.pushMine().then(m => JSON.stringify(m.devices))) === JSON.stringify([{ kind: 'android', month: today.slice(0, 7), here: true }]), 'the device is in their own record; a screen gets its kind and month, never its address');
  check(await run(s, () => window.__fake.serverGets['pushTo/p14']) === 2, 'two reads so far: one when asked for, one with the save');
  const writes0 = (await writesOf(s, '^pushTo/')).length; await save(s, dev(1)); await s.settle();
  check((await writesOf(s, '^pushTo/')).length === writes0 && audits(await s.docsNow()).length === 1, 'renewed in the same month: nothing to write, and it is logged once');
  await save(s, dev(2)); await s.settle(); docs = await s.docsNow();
  check(docs['pushTo/p14'].subs.length === 1 && /made-up2\|/.test(docs['pushTo/p14'].subs[0]) && await run(s, () => Store.pushHere()) === dev(2).address, 'the browser gave another address: it takes the old one’s place');
  // Pastoral care and messages: logged as "which", never which one, and nobody is told
  await run(s, () => Store.pushSwitch('c', false)); await run(s, () => Store.pushSwitch('m', false)); await s.settle(); docs = await s.docsNow();
  check(docs['pushTo/p14'].c === false && docs['pushTo/p14'].m === false && docs['pushTo/p14'].r === undefined && !docs[ROPUSH], 'the messages and pastoral care switches: nobody is told');
  await run(s, () => Store.pushSwitch('r', false)); await s.settle(); docs = await s.docsNow();
  const lines = audits(docs), all = JSON.stringify(lines), note = docs[ROPUSH];
  check(lines.length === 4 && lines.filter(l => l.action === 'Changed which notifications they get').length === 3 && !/care|serving|https|made-up/i.test(all), 'the audit log has a line for each change – never which switch, never an address');
  check(!!note && note.roster === 'remindoff' && note.turns.join() === 'puTim' && note.to.join() === docs['settings/church'].rosterTeam.filter(x => x !== 'p14').join() && note.body === 'Tim Jacobs has switched off phone notifications about serving. Email still reaches them.' && !!docs['pushQueue/ro_push_p14_' + today],
    'serving switched off, with a scheduled position to come: the church office is told once, with whether email still reaches them');
  await run(s, () => Store.pushSwitch('r', true)); await run(s, () => Store.pushSwitch('r', false)); await s.settle();
  check((await writesOf(s, '^messages/ro_push')).length === 1, '…at most once a day');
  await run(s, () => Store.pushSwitch('r', true));

  /* ---------- seen: at most every 5 minutes, only in front of them ---------- */
  const arrive = async id => { await run(s, i => { window.__fake.seed({ ['messages/' + i]: { kind: 'people', fromId: 'p01', fromName: 'Linda Pillay', to: ['p14'], title: '', body: 'Hi', audience: '', deliveredBy: ['p01'], readBy: [], _at: { seconds: Date.now() / 1000 } } }); window.__fake.redeliver(); }, id); await s.page.waitForTimeout(700); await s.settle(); };
  const seenWrites = async () => (await writesOf(s, '^pushTo/')).length;
  let n = await seenWrites(); await arrive('pus1'); docs = await s.docsNow();
  const first = !!docs['pushTo/p14'].seen;
  await arrive('pus2'); await arrive('pus3');
  check(first && await seenWrites() === n + 1, 'a message arrives while the app is open: noted once, also when three arrive within 5 minutes');
  await run(s, () => Store.pushRemove()); await s.settle(); docs = await s.docsNow();
  check(docs['pushTo/p14'].subs.length === 0 && docs['pushTo/p14'].c === false && await run(s, () => Store.pushHere()) === '', 'the device taken off: the record keeps only the switches');
  n = await seenWrites(); await arrive('pus4'); check(await seenWrites() === n, 'no device: nothing is noted');

  /* ---------- offline: the change itself waits, and is laid on the record as it is then ---------- */
  await save(s, dev(3)); await s.settle();
  await s.page.context().setOffline(true); await run(s, () => Store.pushSwitch('m', true)); await run(s, () => Store.pushSwitch('c', true));
  check(await run(s, () => Store.waiting().map(w => w.path).join()) === 'pushTo/p14', 'offline: one change waits');
  await run(s, x => { window.__fake.docs['pushTo/p14'].subs.push(x); }, 'https://web.push.apple.com/other|Bk|a|ios|2026-12');   // meanwhile, from their other phone
  await s.page.context().setOffline(false); await s.page.waitForFunction(() => !Store.waiting().length, null, { timeout: 8000 }); await s.settle(); docs = await s.docsNow();
  check(docs['pushTo/p14'].m === true && docs['pushTo/p14'].c === true && docs['pushTo/p14'].subs.length === 2, 'back online: both switches are sent, and the device added meanwhile stays');

  /* ---------- signing out, and a shared or public computer ---------- */
  await run(s, () => { window.__stopped = 0; Store.onPushForget(() => { window.__stopped++; }); delete window.__fake.docs['messages/ro_push_p14_' + new Date().toISOString().slice(0, 10)]; });
  await run(s, () => { window.__fake.docs['pushTo/p14'].subs = window.__fake.docs['pushTo/p14'].subs.slice(0, 1); });   // the last device
  await run(s, () => Store.live.signOut()); await s.settle(); docs = await s.docsNow();
  check(docs['pushTo/p14'].subs.length === 0 && await run(s, () => window.__stopped) === 1 && !(await run(s, () => Object.keys(localStorage).some(k => k.startsWith('church_hub_push:')))), 'signing out takes this device off, stops the browser’s own, and leaves nothing on the device');
  await finish(s);
  s = await session(TIM, seed(true)); await save(s, dev(4)); await s.settle(); await run(s, () => { window.__stopped = 0; Store.onPushForget(() => { window.__stopped++; }); Store.setSharedComputer(true); }); await s.settle(); docs = await s.docsNow();
  check(docs['pushTo/p14'].subs.length === 0 && await run(s, () => window.__stopped) === 1 && await save(s, dev(4)) === 'shared', 'marked as a shared or public computer: the device is taken off, and none can be saved');
  await run(s, () => Store.setSharedComputer(false)); await finish(s);
  s = await session(TIM, seed(true)); await save(s, dev(5)); await s.settle(); await s.page.context().setOffline(true); await run(s, () => { window.__stopped = 0; Store.onPushForget(() => { window.__stopped++; }); Store.live.signOut(); }); await s.page.waitForTimeout(500);
  check(await run(s, () => window.__stopped) === 1 && !(await run(s, () => Object.keys(localStorage).some(k => k.startsWith('church_hub_push:')))), 'signing out offline: the browser’s own stops at once (the robot takes the address off later)');
  await s.page.context().setOffline(false); await s.close();

  /* ---------- a couple on one email address ---------- */
  const two = seed(true); two['roles/' + TIM].also = ['p15']; two['roles/' + TIM].people = { p14: 'Tim Jacobs', p15: 'Anna Jacobs' };
  s = await session(TIM, two); await run(s, () => { if (!Store.user && Store.live.household().length) Store.live.choose('p14'); }); await s.page.waitForSelector('.app'); await s.settle();
  await save(s, dev(6)); await s.settle(); docs = await s.docsNow();
  check(!!docs['pushTo/p14'] && !!docs['pushTo/p15'] && docs['pushTo/p15'].subs.join() === docs['pushTo/p14'].subs.join(), 'a shared sign-in: the device is saved for each of them');
  // One of the two has died, and their sign-in is not taken apart yet: the other's phone, renewed next month, doesn't bring the devices back
  await run(s, () => { const D = window.__fake.docs; D['people/p15'].active = false; D['people/p15'].category = 'Deceased'; delete D['pushTo/p15']; });
  const again = await save(s, dev(7)); await s.settle(); docs = await s.docsNow();
  check(again === 'yes' && !docs['pushTo/p15'] && /made-up7/.test(docs['pushTo/p14'].subs.join()), 'one of the two has died: the other’s phone is renewed for themselves only');
  await run(s, () => { const D = window.__fake.docs; D['people/p15'].active = true; D['people/p15'].category = 'Church Partner'; }); await save(s, dev(8)); await s.settle();
  check(!!(await s.docsNow())['pushTo/p15'], '…and for both again once that was a mistake');
  await run(s, () => Store.pushSwitch('c', false)); await run(s, () => Store.pushRemove()); await s.settle(); docs = await s.docsNow();
  check(docs['pushTo/p14'].c === false && docs['pushTo/p15'].c === undefined && docs['pushTo/p14'].subs.length + docs['pushTo/p15'].subs.length === 0, '…a switch is each person’s own, and taking the device off takes it off for both');
  await finish(s);
};
