/* Church & Trellis – browser test, part: phone notifications (no screens yet). First the Store's part (step push-data-opus; js/push.js): a device is saved,
 * taken off and forgotten; the switches; "seen"; the queue note that goes with a message; what is logged and what the church office is told.
 * Then the device's own part (step push-device; js/push-device.js, sw.js), with a stand-in for the browser's push.
 * Who may do what in the database is tested in tests/rules-push.mjs. One part of tests/app.test.js: PARTS=push node tests/app.test.js */
'use strict';
const Push = require('../../js/push.js');
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session, browser, BASE } = ctx;
  console.log('Phone notifications (data):');
  const KEY = 'B' + 'x'.repeat(85) + 'w', TIM = 'tim.jacobs@example.com', LINDA = 'linda.pillay@example.com', today = new Date().toISOString().slice(0, 10), ROPUSH = 'messages/ro_push_p14_' + today;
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
  // A device is only ever saved after the phone said yes: without that, js/push-device.js takes it off again when the app is opened
  // (said here by the test: the browser on GitHub answers "denied" whatever it is told)
  const save = (s, d) => run(s, x => { window.Notification = { permission: 'granted' }; return Store.pushSave(x).then(() => 'yes', e => e.message); }, d);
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
  const died = async x => { await x.go('people/p/p21'); await x.more(); await x.page.click('[data-act="people:death"]'); await x.page.click('[data-act="people:savedeath"]'); await x.settle(); return x.docsNow(); };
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

  /* ---------- the device's own part: what it offers, on and off, the number on the icon (js/push-device.js) ---------- */
  console.log('Phone notifications (this device):');
  // A stand-in for the browser's push: the phone's question (answer), one subscription at a time, the number on the icon and what waits on the screen
  const standIn = (s, o) => run(s, o => {
    const P = window.__push = { answer: o.answer || 'granted', permission: o.permission || 'default', asked: 0, n: 0, sub: null, badge: null, shown: [], ended: 0 };
    const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    window.Notification = { get permission() { return P.permission; }, requestPermission: () => { P.asked++; P.permission = P.answer; return Promise.resolve(P.answer); } };
    const manager = { getSubscription: () => Promise.resolve(P.sub), subscribe: q => {
      if (P.sub) return Promise.reject(new Error('InvalidStateError')); if (P.fail) return Promise.reject(new Error('AbortError'));
      const endpoint = (P.service || 'https://fcm.googleapis.com/fcm/send/') + 'device' + (++P.n);
      P.key = b64(q.applicationServerKey); P.visible = q.userVisibleOnly;
      return Promise.resolve(P.sub = { endpoint, options: { applicationServerKey: q.applicationServerKey.buffer }, toJSON: () => ({ endpoint, keys: { p256dh: 'B' + 'k'.repeat(86), auth: 'a'.repeat(22) } }), unsubscribe: () => { P.ended++; P.sub = null; return Promise.resolve(true); } });
    } };
    const note = tag => { const n = { tag, close: () => { P.shown = P.shown.filter(x => x !== n); } }; return n; };
    P.shown = [note('ct-m'), note('ct-x'), note('another')];
    window.PushManager = window.PushManager || function () {};
    if (!o.realWorker) {
      const reg = { pushManager: manager, getNotifications: () => Promise.resolve(P.shown.slice()) }, real = navigator.serviceWorker;
      Object.defineProperty(navigator, 'serviceWorker', { configurable: true, get: () => ({ getRegistration: () => Promise.resolve(reg), ready: Promise.resolve(reg), dispatchEvent: e => real.dispatchEvent(e) }) });
    } else PushManager.prototype.getSubscription = manager.getSubscription, PushManager.prototype.subscribe = manager.subscribe;
    navigator.setAppBadge = n => { P.badge = n; return Promise.resolve(); }; navigator.clearAppBadge = () => { P.badge = 0; return Promise.resolve(); };
  }, o || {});
  const P = (s, k) => run(s, k => { const v = window.__push[k]; return k === 'shown' ? v.map(n => n.tag).join() : k === 'sub' ? !!v : v; }, k);
  // What the app wrote down on this device for sw.js
  const keptHere = s => run(s, () => new Promise(res => { const q = indexedDB.open('church-hub-push', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => { const g = q.result.transaction('kv').objectStore('kv').get('push'); g.onsuccess = () => { q.result.close(); res(g.result || null); }; }; }));
  const setKept = (s, o) => run(s, o => new Promise(res => { const q = indexedDB.open('church-hub-push', 1); q.onsuccess = () => { const tx = q.result.transaction('kv', 'readwrite'), b = tx.objectStore('kv'), g = b.get('push'); g.onsuccess = () => b.put(Object.assign(g.result, o), 'push'); tx.oncomplete = () => { q.result.close(); res(); }; }; }), o);
  // Wait for what should become true, asked from here (an async question can't be given to waitForFunction)
  const until = async f => { for (const end = Date.now() + 8000; Date.now() < end;) { if (await f()) return true; await new Promise(r => setTimeout(r, 50)); } return false; };
  // A tap on a button of the test's own (there is no screen yet)
  const tapOn = async s => { await run(s, () => { const b = document.createElement('button'); b.id = 'try-push'; b.style.cssText = 'position:fixed;top:0;left:0;z-index:99999;width:80px;height:40px'; b.onclick = () => { window.__said = null; PushDevice.on().then(w => { window.__said = w; }); }; document.body.appendChild(b); });
    await s.page.click('#try-push'); await s.page.waitForFunction(() => window.__said); await run(s, () => document.getElementById('try-push').remove()); return run(s, () => window.__said); };
  const offers = s => run(s, () => PushDevice.why());
  const unread = s => run(s, () => Msg.unread(Store.list('messages'), Hub.user().id, false).length);

  { const c2 = await browser.newContext({ serviceWorkers: 'block' }), p2 = await c2.newPage(); await p2.route(u => !u.href.startsWith('http://127.0.0.1'), r => r.abort());
    await p2.goto(BASE + '?demo'); await p2.selectOption('#si-any', 'p01'); await p2.click('[data-act="hub:signinany"]');
    check(await p2.evaluate(() => Promise.all([PushDevice.why(), PushDevice.on(), PushDevice.isOn(), PushDevice.makeKeys().then(() => 'made', () => 'no')]).then(r => r.join())) === 'demo,demo,false,no', 'the demo offers nothing, and makes no key'); await c2.close(); }

  s = await session(TIM, seed(false)); await standIn(s);
  check(await offers(s) === 'off' && await tapOn(s) === 'off' && await P(s, 'asked') === 0, 'switched off for the church: not offered, and the phone never asks'); await finish(s);

  s = await session(TIM, seed(true)); await standIn(s);
  check(await offers(s) === '' && await P(s, 'asked') === 0 && await P(s, 'badge') === null && await keptHere(s) === null, 'a phone that can: offered, nothing asked, no number and nothing kept until they tap');
  await run(s, () => { window.ChurchHubApp = { version: () => '1' }; }); const older = await offers(s); await run(s, () => { delete window.ChurchHubApp; });
  await run(s, () => { window.__pm = window.PushManager; delete window.PushManager; window.PushManager = undefined; }); const none2 = await offers(s); await run(s, () => { window.PushManager = window.__pm; });
  check(older === 'oldApp' && none2 === 'browser', 'the older Android app, and a browser without notifications: not offered');
  await run(s, () => { window.__push.answer = 'default'; }); const closed = await tapOn(s);
  await run(s, () => { window.__push.answer = 'denied'; }); const no = await tapOn(s);
  check(closed === 'dismissed' && no === 'blocked' && await offers(s) === 'blocked' && !(await run(s, () => Store.pushHere())) && !(await P(s, 'sub')), 'the question closed or answered no: nothing is registered, and after a no it isn’t offered again');
  await run(s, () => { window.__push.permission = 'default'; window.__push.answer = 'granted'; window.__push.service = 'https://push.example.org/'; });
  check(await tapOn(s) === 'browser' && !(await P(s, 'sub')) && await keptHere(s) === null, 'a browser with a notification service we don’t know: refused, and its subscription ended');
  await run(s, () => { window.__push.service = ''; window.__push.fail = true; });
  check(await tapOn(s) === 'failed' && await keptHere(s) === null, 'the browser couldn’t: says so, nothing kept');
  await run(s, () => { window.__push.fail = false; });
  check(await tapOn(s) === 'on' && await P(s, 'key') === KEY && await P(s, 'visible') === true, 'a tap and a yes: on, with the church’s key'); await s.settle(); docs = await s.docsNow();
  check((docs['pushTo/p14'] || { subs: [] }).subs.length === 1 && /device\d+\|.*\|desk\|/.test(docs['pushTo/p14'].subs[0]) && await run(s, () => PushDevice.isOn()), 'the device is in their own record');
  let kept = await keptHere(s);
  check(kept.name === docs['settings/church'].churchName && kept.w.m === 'A message is waiting for you.' && kept.month === today.slice(0, 7) && Object.keys(kept).sort().join() === 'c,k,l,month,n,name,w' && !/fcm|p14|Tim|Jacobs/.test(JSON.stringify(kept)), 'kept on the device for a notification: the church’s name, the three sentences and a number – no person, no address');

  // The number on the icon
  await run(s, () => { window.__fake.seed({ 'messages/pud1': { kind: 'people', fromId: 'p01', fromName: 'Linda Pillay', to: ['p14'], title: '', body: 'Hi', audience: '', deliveredBy: ['p01'], readBy: [], _at: { seconds: Date.now() / 1000 } } }); window.__fake.redeliver(); });
  const u1 = await until(async () => await unread(s) > 0) && await unread(s);
  check(u1 > 0 && await until(async () => await P(s, 'badge') === u1 && (await keptHere(s)).n === u1), 'a message arrives: the icon shows the number of unread Messages (' + u1 + '), worked-out notes too');
  await s.go('messages'); check(await until(async () => await unread(s) === 0 && await P(s, 'badge') === 0), 'read: the number goes');
  await s.go('home'); await run(s, () => I18n.set('af')); await run(s, () => Hub.render());
  check(await until(async () => (await keptHere(s)).w.r === '’n Herinnering oor dien wag vir jou.'), 'another language chosen: the sentences on the device follow'); await run(s, () => { I18n.set('en'); Hub.render(); });
  check(await until(async () => (await keptHere(s)).w.r === 'A reminder about serving is waiting for you.'), '…and back');
  await run(s, () => { window.__push.badge = 9; document.dispatchEvent(new Event('visibilitychange')); });
  check(await until(async () => await P(s, 'badge') === 0 && await P(s, 'shown') === 'another'), 'the app in front again: the true number, and its waiting notifications are cleared (nobody else’s)');
  await run(s, () => { window.__push.badge = 7; }); await run(s, () => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { nudged: true } })));
  check(await until(async () => await P(s, 'badge') === 0), 'a nudge while the app is open behind others: it puts the true number back');
  await run(s, () => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { open: 'messages' } })));
  check(await until(() => run(s, () => location.hash === '#/messages')), 'a notification is tapped while the app is open: it goes to Messages');

  // Kept fresh: a day later (the check is once a day), a month later, another address, a new key, the phone's settings
  const nextDay = async () => { await run(s, () => { const d = Date.prototype.toDateString; let k = window.__day = (window.__day || 0) + 1; Date.prototype.toDateString = function () { return d.call(this).replace(/ #.*/, '') + ' #' + k; }; document.dispatchEvent(new Event('visibilitychange')); }); await s.page.waitForTimeout(500); await s.settle(); };
  const reads = () => run(s, () => window.__fake.serverGets['pushTo/p14']);
  let r0 = await reads(); await nextDay(); check(await reads() === r0, 'opened again in the same month: the database is asked nothing');
  await setKept(s, { month: '2026-01' }); await nextDay();
  check(await reads() === r0 + 1 && (await keptHere(s)).month === today.slice(0, 7), 'a new month: the device is confirmed once'); r0 = await reads();
  await nextDay(); check(await reads() === r0, '…and only once');
  await run(s, () => { window.__push.sub = null; }); await nextDay(); docs = await s.docsNow();
  check(docs['pushTo/p14'].subs.length === 1 && docs['pushTo/p14'].subs[0].startsWith(await run(s, () => window.__push.sub.endpoint) + '|') && await P(s, 'n') >= 3, 'the browser dropped its address: a new one takes the old one’s place');
  const ended = await P(s, 'ended'), KEY2 = 'B' + 'y'.repeat(85) + 'w';
  await run(s, k => { const d = window.__fake.docs['settings/church']; d.push = Object.assign({}, d.push, { key: k }); window.__fake.redeliver(); }, KEY2); await s.page.waitForFunction(k => Store.pushSettings().key === k, KEY2); await nextDay(); docs = await s.docsNow();
  check(await P(s, 'key') === KEY2 && await P(s, 'ended') === ended + 1 && docs['pushTo/p14'].subs.length === 1 && docs['pushTo/p14'].subs[0].startsWith(await run(s, () => window.__push.sub.endpoint) + '|'), 'the church made a new key: subscribed again with it');
  await run(s, () => { window.__push.permission = 'denied'; }); await nextDay(); docs = await s.docsNow();
  check(docs['pushTo/p14'].subs.length === 0 && !(await P(s, 'sub')) && await keptHere(s) === null, 'switched off in the phone’s own settings: the device goes from their record');

  // View as, a shared computer, signing out
  await run(s, () => { window.__push.permission = 'granted'; }); check(await tapOn(s) === 'on', 'on again'); await s.settle();
  await run(s, () => Store.setSharedComputer(true)); await s.settle(); docs = await s.docsNow();
  check(await offers(s) === 'shared' && await tapOn(s) === 'shared' && docs['pushTo/p14'].subs.length === 0 && await until(async () => !(await P(s, 'sub')) && await keptHere(s) === null), 'a shared or public computer: it stops at once and is not offered');
  await run(s, () => Store.setSharedComputer(false)); check(await tapOn(s) === 'on', 'no longer shared: a tap switches it on again'); await s.settle();
  await run(s, () => { window.__push.badge = 4; Store.live.signOut(); }); await s.settle(); docs = await s.docsNow();
  check(docs['pushTo/p14'].subs.length === 0 && await until(async () => !(await P(s, 'sub')) && await P(s, 'badge') === 0 && await keptHere(s) === null) && await offers(s) === 'signedOut', 'signing out: off the record, the browser’s own ended, no number, nothing kept');
  await finish(s);

  // One church at a time: this device's record belongs to another church now
  s = await session(TIM, seed(true)); await standIn(s); await tapOn(s); await s.settle(); await setKept(s, { c: 'other-church' }); await nextDay(); docs = await s.docsNow();
  check(docs['pushTo/p14'].subs.length === 0 && !!(await P(s, 'sub')) && (await keptHere(s)).c === 'other-church', 'the device was switched on for another church since: taken off here, and that church’s left alone'); await finish(s);

  s = await session(TIM, seed(true), { ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' }); await standIn(s);
  check(await offers(s) === 'iphone' && await tapOn(s) === 'iphone' && await P(s, 'asked') === 0, 'an iPhone in a Safari tab: first the Home Screen');
  await run(s, () => Object.defineProperty(navigator, 'standalone', { configurable: true, get: () => true })); const said = await tapOn(s); await s.settle();
  check(said === 'on' && /\|ios\|/.test((await s.docsNow())['pushTo/p14'].subs[0]), '…opened from the Home Screen it can'); await finish(s);

  /* ---------- the church's key ---------- */
  s = await session(LINDA, seed(true)); await standIn(s); const before = await s.atRest();
  const keys = await run(s, () => PushDevice.makeKeys()), ec = require('crypto').createECDH('prime256v1'); ec.setPrivateKey(Buffer.from(keys.secret, 'base64url'));
  check(Push.okKey(keys.key) && /^[A-Za-z0-9_-]{43}$/.test(keys.secret) && ec.getPublicKey('base64url') === keys.key, 'an Administrator makes the church’s key: two halves that belong together');
  const onPage = await run(s, () => JSON.stringify(localStorage) + JSON.stringify(sessionStorage) + document.documentElement.outerHTML);
  check(!onPage.includes(keys.secret) && !(await s.atRest()).includes(keys.secret) && before.length > 0 && (await run(s, () => PushDevice.makeKeys())).key !== keys.key, '…the private half is kept nowhere, and every key is a new one');
  await run(s, () => Store.preview('member')); await s.page.waitForFunction(() => Store.preview() && Hub.user());
  check(await offers(s) === 'viewAs' && await tapOn(s) === 'viewAs' && await P(s, 'asked') === 0 && await run(s, () => PushDevice.makeKeys().then(() => 'made', () => 'no')) === 'no', 'viewing as someone else: nothing is offered, and no key is made'); await finish(s);
  s = await session(TIM, seed(true)); check(await run(s, () => PushDevice.makeKeys().then(() => 'made', () => 'no')) === 'no', 'only an Administrator makes a key'); await finish(s);

  /* ---------- the real sw.js: what a signal shows, the number while the app is closed, the tap ---------- */
  s = await session(TIM, seed(true), { sw: true }); await run(s, () => navigator.serviceWorker.ready);
  const ctx2 = s.page.context(), w = ctx2.serviceWorkers()[0] || await ctx2.waitForEvent('serviceworker');
  await standIn(s, { realWorker: true }); check(await tapOn(s) === 'on', 'switched on with the real sw.js'); await s.settle();
  // Its browser is a stand-in: showNotification, the icon's number, the windows (list) and opening one; waitUntil of an event made here is caught
  await w.evaluate(() => {
    self.__seen = { shown: [], badge: [], opened: [], told: [], focused: 0 }; self.__windows = null;
    self.registration.showNotification = (title, o) => { self.__seen.shown.push({ title, body: o.body, tag: o.tag, lang: o.lang, data: o.data }); return Promise.resolve(); };
    self.navigator.setAppBadge = n => { self.__seen.badge.push(n); return Promise.resolve(); };
    self.clients.openWindow = u => { self.__seen.opened.push(u); return Promise.resolve(null); };
    const real = self.clients.matchAll.bind(self.clients);
    self.clients.matchAll = q => self.__windows ? Promise.resolve(self.__windows.map(x => ({ url: self.registration.scope + x.at, visibilityState: x.state, postMessage: d => self.__seen.told.push(d), focus: () => { self.__seen.focused++; return Promise.resolve(); } }))) : real(q);
    self.__fire = e => { let p; e.waitUntil = x => { p = x; }; self.dispatchEvent(e); return p; };
  });
  const signal = (letter, windows) => w.evaluate(([l, win]) => { self.__windows = win; self.__seen.shown = []; self.__seen.badge = []; self.__seen.told = []; return self.__fire(new PushEvent('push', l === null ? {} : { data: l })).then(() => self.__seen); }, [letter, windows]);
  const churchName = (await s.docsNow())['settings/church'].churchName, says = {};
  // The app writes the number whenever its Messages change: wait until it has nothing more to say, then a number of the test's own
  await s.atRest(); const has = await unread(s); await until(async () => (await keptHere(s)).n === has); await s.page.waitForTimeout(400);
  await setKept(s, { n: 2 });
  for (const l of ['m', 'r', 'c', 'x', 'zz', null]) says[l] = (await signal(l, [])).shown;
  const line = l => says[l].length + '|' + says[l][0].title + '|' + says[l][0].body, PLAIN = '1|' + churchName + '|Something is waiting for you.';
  check(line('m') === '1|' + churchName + '|A message is waiting for you.' && line('r') === '1|' + churchName + '|A reminder about serving is waiting for you.', 'a signal: the church’s name, and the sentence for a message or for serving');
  check(['c', 'x', 'zz', 'null'].every(l => line(l) === PLAIN && says[l][0].tag === 'ct-x' && says[l][0].data === undefined), 'pastoral care, a kind it doesn’t know, or an empty signal: always the plain sentence, and nothing that tells them apart');
  check((await keptHere(s)).n === 8 && (await signal('m', [])).badge.join() === '9', 'the app closed: one more on the icon for each');
  let x = await signal('m', [{ at: '#/me', state: 'visible' }]); check(x.shown.length === 1 && !x.badge.length && !x.told.length && (await keptHere(s)).n === 9, 'the app in front: still shown, but not counted (the app keeps the number)');
  x = await signal('m', [{ at: 'index.html#/me', state: 'hidden' }]); check(x.badge.join() === '10' && x.told.length === 1 && x.told[0].nudged === true, 'the app open behind others: counted, and told, so that it puts the true number back');
  x = await signal('m', [{ at: 'index.html?demo#/me', state: 'visible' }, { at: 'brochure.html', state: 'visible' }]); check(x.badge.join() === '11' && !x.told.length, 'the demo or a brochure open is not the app');
  await run(s, () => { I18n.set('zu'); Hub.render(); }); await until(async () => (await keptHere(s)).l === 'zu');
  check((await signal('m', [])).shown[0].body === 'Kukhona umlayezo okulindile.', 'in the language chosen in the app'); await run(s, () => { I18n.set('en'); Hub.render(); });
  const tap = windows => w.evaluate(win => { self.__windows = win; Object.assign(self.__seen, { opened: [], told: [], focused: 0, closed: 0 }); const e = new ExtendableEvent('notificationclick'); e.notification = { close: () => { self.__seen.closed++; } }; return self.__fire(e).then(() => self.__seen); }, windows);
  x = await tap([]); check(x.closed === 1 && x.opened.length === 1 && /\/#\/messages$/.test(x.opened[0]) && !x.opened[0].includes('?'), 'a tap with the app closed: opens it at Messages');
  x = await tap([{ at: 'brochure.html', state: 'visible' }, { at: '#/me', state: 'hidden' }]); check(!x.opened.length && x.focused === 1 && x.told.length === 1 && x.told[0].open === 'messages', 'a tap with the app open: that window comes forward, no second one');
  await s.go('me'); await tap(null); check(await until(() => run(s, () => location.hash === '#/messages')), '…and the real page goes to Messages when sw.js tells it');
  await run(s, () => PushDevice.off()); await s.settle(); await until(async () => await keptHere(s) === null);
  x = await signal('m', []); check(x.shown.length === 1 && x.shown[0].title === 'Church & Trellis' && x.shown[0].body === 'Something is waiting for you.' && !x.badge.length, 'a last signal after it was switched off: something is still shown, naming no church, and nothing is counted');
  await finish(s);

  /* ---------- the screens (step push-screens; js/push-ui.js) ---------- */
  console.log('Phone notifications (screens):');
  const THE_PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  const me = async s => { await s.go('me/serve'); await s.page.waitForSelector('#me-more'); if (!(await s.page.$eval('#me-more', e => e.open))) await s.page.click('#me-more > summary'); };
  const there = (s, sel) => run(s, x => !!document.querySelector(x), sel);
  const say = (s, sel) => run(s, x => (document.querySelector(x) || {}).textContent || '', sel);
  const click = async (s, sel) => { await s.page.click(sel); await s.settle(); };
  const sees = (s, sel, re) => until(async () => new RegExp(re).test(await say(s, sel)));
  const home = async s => { await s.go('home'); await run(s, () => Hub.render()); };

  // The gentle ask on Home: once, for someone who serves
  s = await session(TIM, seed(true)); await standIn(s); await home(s);
  check(await there(s, '#push-ask') && /never says what it is about, but it shows the church’s name/.test(await say(s, '#push-ask')) && await P(s, 'asked') === 0, 'Home asks someone who serves, saying first what it is; the phone has not been asked yet');
  await click(s, '[data-act="hub:pushno"]'); await run(s, () => Hub.render());
  check(!(await there(s, '#push-ask')) && await P(s, 'asked') === 0 && !(await run(s, () => Store.pushHere())), 'Not now: never again, and the phone was never asked'); await finish(s);
  s = await session(TIM, seed(true)); await standIn(s); await home(s); await s.page.click('[data-act="hub:pushyes"]');
  check(await until(() => run(s, () => !!Store.pushHere() && !document.getElementById('push-ask'))) && await P(s, 'asked') === 1, 'Yes, on this phone: the phone asks, the device is saved, and the ask goes');
  await s.settle(); await run(s, () => PushDevice.off()); await s.settle(); await run(s, () => Hub.render());
  check(!(await there(s, '#push-ask')), '…also not again after switching off'); await finish(s);
  s = await session(TIM, seed(false)); await standIn(s); await home(s);
  check(!(await there(s, '#push-ask')), 'no ask while the church has notifications off');
  await me(s); check(!(await there(s, '#me-push')) && !(await run(s, () => window.__fake.serverGets['pushTo/p14'])), '…and Me says nothing about them, and reads nothing'); await finish(s);
  s = await session(TIM, seed(true)); await standIn(s); await run(s, () => Store.setSharedComputer(true)); await home(s);
  const sharedAsk = await there(s, '#push-ask'); await me(s);
  check(!sharedAsk && /shared or public computer/.test(await say(s, '#me-push')) && !(await there(s, '[data-act="me:pushon"]')), 'a shared computer: no ask, and Me only says why'); await run(s, () => Store.setSharedComputer(false)); await finish(s);

  // Me: the switch, the three kinds, removing the device
  s = await session(TIM, seed(true)); await standIn(s); await s.go('me/serve'); await s.page.waitForSelector('#me-more');
  check(!(await run(s, () => window.__fake.serverGets['pushTo/p14'])), 'Me drawn with More options shut: their record is not read');
  await me(s); await s.settle();
  check(/shows the church’s name/.test(await say(s, '#me-push')) && !(await there(s, '#me-push-kinds')) && await until(() => run(s, () => window.__fake.serverGets['pushTo/p14'] === 1)), 'More options opened: what it is, one switch, one read, and no kinds before there is a device');
  await s.page.click('[data-act="me:pushon"]');
  check(await sees(s, '#me-push', 'Notifications are on\\.') && await sees(s, '#me-push-devices', 'This phone'), 'Switch on: on, and in My devices as This phone');
  check(await sees(s, '#me-push-kinds', 'Serving[\\s\\S]*Messages') && !/Pastoral care/.test(await say(s, '#me-push-kinds')) && /church office will know/.test(await say(s, '#me-push')), 'Serving and Messages (no care work, no Pastoral care), and the line about the church office');
  await click(s, '[data-act="me:pushkind"][data-k="r"]'); await click(s, '[data-act="me:pushkind"][data-k="m"]'); let d2 = await s.docsNow();
  check(d2['pushTo/p14'].r === false && d2['pushTo/p14'].m === false && !!d2['messages/ro_push_p14_' + today], 'both switched off; the office is told about serving');
  await click(s, '[data-act="me:pushkind"][data-k="r"]'); check((await s.docsNow())['pushTo/p14'].r === true, '…and on again');
  await click(s, '#me-push-devices [data-act="me:pushoff"]'); d2 = await s.docsNow();
  check(d2['pushTo/p14'].subs.length === 0 && await sees(s, '#me-push', 'Notifications are off\\.') && !(await there(s, '#me-push-devices')), 'Remove: the device goes, and the switch shows off'); await finish(s);

  // Their devices include another: named by kind and month, with no Remove of its own
  s = await session(TIM, seed(true, { 'pushTo/p14': { subs: ['https://web.push.apple.com/other|Bk|a|ios|2026-11'] } })); await standIn(s); await me(s);
  check(await sees(s, '#me-push-devices', 'iPhone or iPad[\\s\\S]*Nov 2026') && !(await there(s, '#me-push-devices button')) && /open Church & Trellis on it/.test(await say(s, '#me-push')), 'another device: its kind and month, and how to remove it'); await finish(s);

  // Put back after being marked as left by mistake: the phone thinks it is on, the record has no such device
  s = await session(TIM, seed(true)); await standIn(s); await tapOn(s); await s.settle();
  await run(s, () => { delete window.__fake.docs['pushTo/p14']; return Store.pushMine(true); }); await me(s);
  check(await sees(s, '#me-push', 'stopped reaching this phone'), 'the record lost this device: Me says so');
  await click(s, '#me-push [data-act="me:pushon"]');
  check(await sees(s, '#me-push', 'Notifications are on\\.') && (await s.docsNow())['pushTo/p14'].subs.length === 1, '…and Switch on again puts it back'); await finish(s);

  // Marked as left: not invited, on Home or on Me
  s = await session(TIM, seed(true, { 'people/p14': Object.assign(seed(true)['people/p14'], { category: 'Former member' }) })); await standIn(s); await home(s);
  const leftAsk = await there(s, '#push-ask'); await me(s);
  check(!leftAsk && !(await there(s, '#me-push')), 'someone marked as left is not invited'); await finish(s);

  // What an iPhone in Safari and the older Android app are told
  s = await session(TIM, seed(true), { ua: THE_PHONE }); await standIn(s); await home(s);
  const iAsk = await there(s, '#push-ask'); await me(s);
  check(!iAsk && /Add to Home Screen/.test(await say(s, '#me-push')) && (await s.page.$$('#me-push ol li')).length === 4 && !(await there(s, '[data-act="me:pushon"]')), 'iPhone in Safari: the steps to the Home Screen first'); await finish(s);
  s = await session(TIM, seed(true)); await standIn(s); await run(s, () => { window.ChurchHubApp = { version: () => '1' }; }); await me(s);
  check(/older Android app/.test(await say(s, '#me-push')) && /Install app in Chrome|tap Install app/.test(await say(s, '#me-push')) && !(await there(s, '[data-act="me:pushon"]')), 'the older Android app: the new app, or Install app in Chrome'); await finish(s);

  // Pastoral care: for those who have care work
  const careful = seed(true); careful['settings/church'].modules = Object.assign({}, careful['settings/church'].modules, { visits: true });
  s = await session('thandi.mokoena@example.com', careful); await standIn(s); await tapOn(s); await s.settle(); await me(s);
  check(await sees(s, '#me-push-kinds', 'Pastoral care'), 'a Pastor, with Pastoral care on, has its switch too'); await finish(s);

  // The church office's note about phone notifications, in the reader's language
  s = await session(LINDA, seed(true, { ['messages/ro_push_p14_' + today]: { kind: 'roster', roster: 'remindoff', turns: ['puTim'], fromId: 'p14', fromName: 'Tim Jacobs', to: ['p01'], title: '', body: 'Tim Jacobs has switched off phone notifications about serving. Email still reaches them.', audience: '', deliveredBy: ['p14'], readBy: [] } }));
  await s.go('messages'); await s.page.waitForSelector('.msg-chat');
  const noteText = await s.text(); check(/switched off phone notifications about serving/.test(noteText) && !/reminders by email/.test(noteText) && /phone them/.test(noteText), 'the office’s note says phone notifications, not email'); await finish(s);

  // Settings: the key is shown once, a second one asked first
  const bare = seed(false); delete bare['settings/church'].push;
  s = await session(LINDA, bare); await standIn(s); await s.go('settings/reminders'); await s.page.waitForSelector('#rm-push');
  check(/First make the church’s key/.test(await say(s, '#rm-push')) && !(await there(s, '[data-act="settings:pushtoggle"]')), 'no key yet: it is made first');
  await s.page.click('[data-act="settings:pushkey"]'); await s.page.waitForSelector('#push-secret'); await s.settle();
  const secret1 = await run(s, () => document.getElementById('push-secret').value), push1 = (await s.docsNow())['settings/church'].push;
  check(/^[A-Za-z0-9_-]{43}$/.test(secret1) && Push.okKey(push1.key) && push1.on === false && /PUSH_KEY/.test(await say(s, '#modal')) && !(await s.atRest()).includes(secret1), 'the private half is shown once with the steps; only the public half is saved');
  await s.page.click('#modal [data-act="hub:close"].btn'); await s.go('settings/reminders');
  check(!(await run(s, x => document.documentElement.outerHTML.includes(x), secret1)), '…and it is gone from the page afterwards');
  await click(s, '[data-act="settings:pushtoggle"]');
  check((await s.docsNow())['settings/church'].push.on === true, 'switched on');
  await s.page.selectOption('#rm-push-wait', '5'); await click(s, '[data-act="settings:pushwait"]');
  check(await sees(s, '#rm-push', '15:00') && (await s.docsNow())['settings/church'].push.wait === 5, 'the wait, and the example follows it');
  await s.page.click('[data-act="settings:pushkey"]'); await s.page.waitForSelector('[data-act="settings:pushkeyyes"]');
  check(/stops every phone/.test(await say(s, '#modal')) && (await s.docsNow())['settings/church'].push.key === push1.key, 'a second key: asked first, and nothing changed yet');
  await s.page.click('[data-act="settings:pushkeyyes"]'); await s.page.waitForSelector('#push-secret'); await s.settle();
  check((await s.docsNow())['settings/church'].push.key !== push1.key && await run(s, () => document.getElementById('push-secret').value) !== secret1, '…then a new one');
  await s.page.click('#modal [data-act="hub:close"].btn'); await finish(s);
  s = await session(TIM, seed(true)); await s.go('settings/reminders'); check(!(await there(s, '#rm-push')), 'only an Administrator sees it'); await finish(s);

  // Church health: counts from the robots' own records, only while notifications are on
  const ago = days => new Date(Date.now() - days * 864e5).toISOString();
  const robots = { 'robotStatus/push': { lastRun: ago(3), lastWork: ago(0), nudgeFailed: 1, devicesOff: 0 }, 'robotStatus/reminders': { lastRun: ago(0), nudgeFailed: 1, devicesOff: 1 } };
  s = await session(LINDA, seed(true, robots)); await home(s);
  check(await sees(s, '#health-card', '2 phone notifications could not be delivered') && /1 phone was taken off/.test(await say(s, '#health-card')) && /has not run for more than a day/.test(await say(s, '#health-card')), 'Church health: failed, taken off and the robot not running'); await finish(s);
  s = await session(LINDA, seed(false, robots)); await s.go('people'); await s.page.waitForSelector('#pp-stats #health-card', { state: 'attached' }); await s.settle();   // where the tests always are
  check(!/phone notification|taken off|has not run/.test(await say(s, '#health-card')), '…nothing while notifications are off'); await finish(s);
  s = await session(LINDA, seed(true)); await s.go('people'); await s.page.waitForSelector('#pp-stats #health-card', { state: 'attached' }); await s.settle();   // where the tests always are
  check(!/phone notification|taken off|has not run/.test(await say(s, '#health-card')), '…and nothing before the robots have a record'); await finish(s);

  // 390px, English, isiXhosa and Sesotho: nothing runs off the screen
  const narrow = async (s, what) => check(await run(s, () => document.documentElement.scrollWidth <= window.innerWidth + 1), '390px, ' + what);
  s = await session(TIM, seed(true)); await s.page.setViewportSize({ width: 390, height: 844 }); await standIn(s); await home(s);
  for (const lang of ['en', 'xh', 'st']) {
    await run(s, l => I18n.set(l), lang); await s.page.waitForFunction(l => l !== 'st' || I18n.t('Not now') !== 'Not now', lang);
    await home(s); await s.page.waitForSelector('#push-ask'); await narrow(s, lang + ': the ask on Home');
    await me(s); await s.page.waitForSelector('#me-push'); await narrow(s, lang + ': Me');
  }
  await run(s, () => I18n.set('en')); await s.page.click('[data-act="me:pushon"]'); await s.page.waitForSelector('#me-push-kinds');
  for (const lang of ['en', 'xh', 'st']) { await run(s, l => I18n.set(l), lang); await me(s); await run(s, () => Hub.render()); await s.page.waitForSelector('#me-push-devices'); await narrow(s, lang + ': Me with devices'); }
  await run(s, () => I18n.set('en')); await finish(s);
  s = await session(LINDA, seed(true)); await s.page.setViewportSize({ width: 390, height: 844 });
  for (const lang of ['en', 'xh', 'st']) { await run(s, l => I18n.set(l), lang); await s.page.waitForFunction(l => l !== 'st' || I18n.t('Not now') !== 'Not now', lang); await s.go('settings/reminders'); await run(s, () => Hub.render()); await s.page.waitForSelector('#rm-push'); await narrow(s, lang + ': Settings'); }
  await run(s, () => I18n.set('en')); await finish(s);

  /* ---------- offline ---------- */
  const own = await ctx.serve(), AT = 'http://127.0.0.1:' + own.address().port + '/index.html?demo', c3 = await browser.newContext(), p3 = await c3.newPage();
  await c3.route(u => !u.href.startsWith('http://127.0.0.1'), r => r.abort()); await p3.goto(AT); await p3.waitForSelector('#si-any'); await p3.evaluate(() => navigator.serviceWorker.ready);
  const all3 = await until(() => p3.evaluate(async () => { const c = await caches.open('church-hub-files'), have = (await c.keys()).map(r => r.url); const want = performance.getEntriesByType('resource').filter(r => r.name.startsWith(location.origin) && /^(script|link|css|img)$/.test(r.initiatorType)).map(r => r.name.split('?')[0]); return want.length > 40 && want.every(u => have.includes(u)) && have.some(u => /\/index\.html$/.test(u)); }));
  await new Promise(r => { own.close(r); own.closeAllConnections(); });
  const w3 = c3.serviceWorkers()[0], body = await w3.evaluate(() => { let p, o; self.registration.showNotification = (t, x) => { o = x.body; return Promise.resolve(); }; const e = new PushEvent('push', { data: 'm' }); e.waitUntil = x => { p = x; }; self.dispatchEvent(e); return p.then(() => o); });
  await p3.goto(AT).catch(() => {});
  check(all3 && body === 'Something is waiting for you.' && await p3.waitForSelector('#si-any', { timeout: 15000 }).then(() => p3.evaluate(() => typeof PushDevice.why === 'function'), () => false), 'the app still opens without the internet, after a signal too');
  await c3.close();
};
