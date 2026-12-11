/* Church & Trellis – browser test, part: Pastoral care and visits' data layer (js/store.js; the decisions are tested in tests/visits.test.js
 * and who may see what in tests/rules-visits.mjs). No screens yet: the app's own Store is driven as the screens will drive it, in live
 * mode against the rules' copy (tests/fake-firebase.js), so every write passes the same checks as in the database. Made-up people only.
 * One part of tests/app.test.js: node tests/app.test.js */
'use strict';
module.exports = async function (ctx) {
  const { check, seedDocs, session } = ctx;
  console.log('Pastoral care and visits (data layer):');
  const seed = seedDocs(), st = seed['settings/church'] || {};
  // Thandi is the Rector (a pastor); Tim coordinates pastoral care; Megan is a pastoral visitor; Thabo is a concern contact
  seed['settings/church'] = Object.assign({}, st, { modules: Object.assign({}, st.modules || {}, { visits: true, messages: true }), seniorPastorId: 'p02',
    careCoordIds: ['p14'], carers: { visits: ['p17'] }, careConcernIds: ['p21'], secretaryIds: ['p06'] });
  // Johan leads the Hilltop Care Group: Sam, Elsa and Liam (a child) are in it
  seed['careGroups/gv'] = { name: 'Hilltop', leaderIds: ['p23'], memberIds: ['p23', 'p19', 'p24', 'p16'] }; seed['settings/careLeads'] = { ids: ['p23'] };
  const today = new Date().toISOString().slice(0, 10);
  const run = (s, fn, arg) => s.page.evaluate(fn, arg).catch(e => 'ERROR ' + e.message);

  let s = await session('thandi.mokoena@example.com', seed); await s.go('home');
  let r = await run(s, async () => { await Store.careSave('p19', { level: 2, why: 'ill', consent: 'person', visitors: ['p17'], card: { name: 'Sam Peters', ini: 'SP' } }, 'added at care level 2'); return 'ok'; });
  let d = await s.docsNow();
  check(r === 'ok' && !!d['care/p19'] && d['care/p19'].forList === true && d['care/p19'].forGroup === '' && !!d['careDue/p19'] && d['careDue/p19'].due === d['care/p19'].due,
    'a pastor puts someone on the care list: who may see it is worked out, and its reminder timetable is written with it');
  check(/added at care level 2/.test((d['care/p19'].log || []).join(' ')) && !JSON.stringify(d['careDue/p19']).match(/Sam|Peters|ill/), '… the entry keeps its log; the timetable holds codes, dates and initials only');
  await s.close();

  // Each sign-in starts from the records the last one left (as on the database)
  s = await session('megan.smith@example.com', d); await s.go('home');
  r = await run(s, async (day) => { const id = await Store.visitSave({ pid: 'p19', day, kind: 'visit', where: 'home' }, { text: 'A made-up note', privacy: 1 }, null); await new Promise(x => setTimeout(x, 400)); return id; }, today);
  d = await s.docsNow();
  const vid = String(r);
  if (!d['visits/' + vid]) console.log('    (visitSave said: ' + r + '; refused: ' + JSON.stringify(await s.denied()) + ')');
  check(!!d['visits/' + vid] && d['visits/' + vid].ill === true && d['visits/' + vid].writerRole === 'other' && !!d['visitNotes/' + vid], 'a named visitor records a visit with its note (write 1)');
  check(d['care/p19'].last === today && d['care/p19'].lastBy === 'p17' && d['careDue/p19'].due === d['care/p19'].due, '… the entry and its timetable move on together (write 2)');
  check(!!d['careTally/' + today.slice(0, 7)] && (d['careTally/' + today.slice(0, 7)].n || {}).visit === 1 && !!d['careTally/last'], '… and the counts go up by one (write 3)');
  const CARE = ['care', 'careDue', 'visits', 'visitNotes', 'careNeeds', 'careRefs', 'careFlags', 'careTally'];
  check(!Object.keys(d).some(k => /^history\//.test(k) && CARE.indexOf(d[k].c) >= 0), 'version history keeps nothing of pastoral care');
  r = await run(s, async () => { const x = await Store.careOpen('p19'); return x.visits.length + ',' + x.notes.length; });
  check(r === '1,1', 'the visitor opens their person’s care record: the visit and the note');
  await s.close();

  s = await session('kavi.govender@example.com', d); await s.go('home');
  r = await run(s, async () => { await Store.referSend({ name: 'A made-up neighbour', where: 'Hospital', knows: true }); return Store.list('careRefs').length; });
  d = await s.docsNow();
  check(Object.keys(d).some(k => /^careRefs\/p20_/.test(k)) && Object.keys(d).some(k => /^careFlags\/p20_/.test(k)) && r === 0, 'anyone says "Someone is unwell", and reads nothing back');
  await s.close();

  s = await session('tim.jacobs@example.com', d); await s.go('home');
  r = await run(s, async () => { await new Promise(x => setTimeout(x, 300)); return Store.list('careRefs').length + ',' + Store.list('care').length; });
  check(r === '1,1', 'the coordinator sees the referral and the care list');
  r = await run(s, async () => { await Store.careClose('p19', 'recovered'); return 'ok'; });
  d = await s.docsNow();
  check(r === 'ok' && d['care/p19'].open === false && d['care/p19'].visitors.length === 0 && !d['careDue/p19'], 'closing an entry empties it and deletes its reminders');
  await s.close();

  s = await session('linda.pillay@example.com', d); await s.go('home');
  r = await run(s, async () => { await Store.careConcernSave(['p21', 'p22']); return 'ok'; });
  d = await s.docsNow();
  const notices = Object.keys(d).filter(k => /^messages\/pc_clist_/.test(k));
  check(r === 'ok' && JSON.stringify(d['settings/church'].careConcernIds) === '["p21","p22"]' && !!d['settings/church'].careConcernOk && notices.length === 2,
    'an Administrator changes the concern contacts; everyone on the old and the new list is told');
  check(notices.every(k => d[k].body === '' && d[k].title === ''), '… the notices carry no words');
  await s.close();

  // ---------- The fixes after the Architect's read (claude/visits-data-final-read-fable.md) ----------
  // An ordinary pastor (Pieter: not the Rector) names a visitor who isn't on the visitors' list yet; a child's entry gets the second adult
  s = await session('pieter.vanwyk@example.com', d); await s.go('home');
  r = await run(s, async () => {
    const a = await Store.careSave('p24', { level: 3, why: 'ill', consent: 'none', gid: 'gv', visitors: ['p25'], card: { name: 'Elsa van der Merwe' } }, 'added');
    const b = await Store.careSave('p16', { level: 3, why: 'ill', consent: 'kin', gid: 'gv', visitors: [], card: { name: 'Liam Jacobs' } }, 'added');
    return (a.unlisted || []).join() + '|' + b.two;
  });
  d = await s.docsNow();
  check(r === '|true' && ((d['settings/church'].carers || {}).visits || []).indexOf('p25') >= 0, 'naming a visitor puts them on the visitors’ list (any pastor may), so their phone loads their people');
  check(d['care/p16'].two === true, '… and an under-18’s entry always asks for a second adult');
  await s.close();

  // Johan, the caring group's leader, can't see either entry: a visit to Sam (entry closed) and to Elsa (no consent yet) are still saved
  s = await session('johan.vandermerwe@example.com', d); await s.go('home');
  r = await run(s, async (day) => {
    const a = await Store.visitSave({ pid: 'p19', day, kind: 'visit', where: 'home' }, null, null), b = await Store.visitSave({ pid: 'p24', day, kind: 'call', where: 'phone' }, null, null);
    return a + ',' + b;
  }, today);
  d = await s.docsNow();
  const [va, vb] = String(r).split(',');
  check(!!d['visits/' + va] && d['visits/' + va].gid === 'gv' && !d['visits/' + va].ill, 'a leader records a visit to their group’s member whose entry is closed: the Care Group is tried and accepted');
  check(!!d['visits/' + vb] && d['visits/' + vb].gid === '', '… and to one whose entry waits for consent: the Care Group is refused, then no group is accepted');
  await s.close();

  // Faith is Elsa's named visitor. On a shared computer, offline, a visit is not kept; on her own phone it waits and is sent
  s = await session('faith.adams@example.com', d); await s.go('home');
  await run(s, async () => { await Store.setSharedComputer(true); return 'ok'; });
  await s.page.context().setOffline(true);
  r = await run(s, async (day) => { try { await Store.visitSave({ pid: 'p24', day, kind: 'visit', where: 'home' }, { text: 'A made-up note', privacy: 1 }, { text: 'A made-up concern' }); return 'saved'; } catch (e) { return 'refused'; } }, today);
  const kept = await s.page.evaluate(() => Object.keys(localStorage).filter(k => /church_hub_waiting:/.test(k)).map(k => localStorage.getItem(k)).join(''));
  check(r === 'refused' && !/made-up/.test(kept), 'offline on a shared or public computer: a visit isn’t kept on it (its note and concern neither)');
  await run(s, async () => { await Store.setSharedComputer(false); return 'ok'; });
  r = await run(s, async (day) => { await Store.visitSave({ pid: 'p24', day, kind: 'visit', where: 'home' }, null, null); return 'ok'; }, today);
  await s.page.context().setOffline(false);
  await s.page.waitForTimeout(2500); await s.settle();
  d = await s.docsNow();
  const tal = d['careTally/' + today.slice(0, 7)] || {}, last = (d['careTally/last'] || {}).h || {};
  check(r === 'ok' && Object.keys(d).filter(k => /^visits\//.test(k) && d[k].pid === 'p24' && d[k].createdBy === 'p25').length === 1, 'offline on her own phone: the visit waits and is sent when she is back');
  if ((tal.n || {}).visit !== 3) console.log('    (counts: ' + JSON.stringify(tal) + ' last: ' + JSON.stringify(last) + ')');
  check((tal.n || {}).visit === 3 && (tal.n || {}).call === 1 && Object.keys(last).length >= 2, 'the counts only ever go up by one, and keep every household’s last visit');
  await s.close();

  // Closing as declined (Pieter, a pastor): the consent becomes "no" in the same write; for a current member (Anja) only after the pastor
  // confirms; for someone who has left (David, marked as left here) at once. Their records go 30 days on.
  d['people/p18'] = Object.assign({}, d['people/p18'], { active: false, category: 'Former member' });
  s = await session('pieter.vanwyk@example.com', d); await s.go('home');
  r = await run(s, async () => {
    await Store.careSave('p09', { level: 3, why: 'ill', consent: 'person', visitors: [], card: { name: 'Anja Botha' } }, 'added');
    await Store.careSave('p18', { level: 3, why: 'ill', consent: 'person', visitors: [], card: { name: 'David Smith' } }, 'added');
    // Wait for this phone's copy to hold both entries (slower on GitHub)
    for (let i = 0; i < 50 && !(Store.get('care', 'p09') && Store.get('care', 'p18')); i++) await new Promise(x => setTimeout(x, 100));
    let first = 'closed';
    try { await Store.careClose('p09', 'declined'); } catch (e) { first = (e.code || e.message) + '/' + e.kind; }
    const still = Store.get('care', 'p09').open;
    await Store.careClose('p09', 'declined', { confirmed: true });
    await Store.careClose('p18', 'declined');
    return first + '|' + still;
  });
  d = await s.docsNow();
  if (r !== 'needs-confirm/member|true') console.log('    (closing as declined said: ' + r + '; refused: ' + JSON.stringify(await s.denied()) + ')');
  check(r === 'needs-confirm/member|true', 'closing a current member’s care as declined is refused until the pastor confirms (needs-confirm, kind "member"), and nothing changes');
  check(d['care/p09'].open === false && d['care/p09'].closedWhy === 'declined' && d['care/p09'].consent === 'no' && d['care/p09'].consentBy === 'p03' && !d['careDue/p09'],
    '… confirmed, it closes and the consent is recorded as "no" in the same write');
  check(d['care/p18'].open === false && d['care/p18'].closedWhy === 'declined' && d['care/p18'].consent === 'no', 'someone who has left: no confirmation needed');
  const closings = Object.keys(d).filter(k => /^audit\//.test(k) && /an entry was closed/.test(d[k].action || ''));
  check(closings.length >= 3 && closings.every(k => !/p09|p18|Anja|David|member|declined/i.test((d[k].action || '') + ' ' + (d[k].target || ''))),
    '… the audit log says only that an entry was closed: no person, no reason, nothing about members');
  await s.close();

  // The daily clean-up (Tim, the coordinator): everything past its date goes – the entry last – and what is held stays
  const old = { seconds: (Date.now() - 1900 * 864e5) / 1000 }, oldYm = new Date(Date.now() - 1900 * 864e5).toISOString().slice(0, 7);
  const ymAgo = n => { const x = new Date(); x.setUTCDate(1); x.setUTCMonth(x.getUTCMonth() - n); return x.toISOString().slice(0, 7); };
  const closedOld = more => Object.assign({ open: false, level: 0, why: 'ill', where: 'home', gid: '', visitors: [], forGroup: '', forList: false, consent: 'person', closedWhy: 'moved', closedAt: old, log: [] }, more);
  const oldVisit = pid => ({ pid, hh: 'h' + pid, gid: '', day: oldYm + '-02', ym: oldYm, kind: 'visit', where: 'home', by: ['p17'], createdBy: 'p17', writerRole: 'other', createdAt: old, ill: false, hasNote: true, notePrivacy: 1 });
  Object.assign(d, { 'care/p27': closedOld(), 'visits/sw1': oldVisit('p27'), 'visitNotes/sw1': { v: 'sw1', pid: 'p27', gid: '', privacy: 1, writerRole: 'other', createdBy: 'p17', createdAt: old, text: 'Made-up', about: '' },
    'careNeeds/sw1': { pid: 'p27', gid: '', kind: 'meal', who: '', by: '', text: '', done: true, createdBy: 'p14', createdAt: old },
    'careRefs/sw1': { name: 'Made-up', pid: 'p27', from: 'p20', at: old, state: 'added' }, 'careFlags/sw1': { kind: 'ref', at: old, by: 'p20', open: false },
    'care/p29': closedOld({ hold: true }), 'visits/sw2': oldVisit('p29'), 'visits/sw3': oldVisit('p26'),
    'careRefs/sw4': { name: 'Made-up', from: 'p20', at: old, state: 'closed' }, ['careReturns/' + ymAgo(13) + '_p17']: { visits: 1, at: ymAgo(13) + '-01' },
    ['careReturns/' + ymAgo(2) + '_p17']: { visits: 2, at: ymAgo(2) + '-01' }, ['careMonth/' + oldYm]: { ym: oldYm }, ['careRounds/' + oldYm]: { week: oldYm + '-07', rows: {}, done: {} } });
  s = await session('tim.jacobs@example.com', d); await s.go('home');
  // Closing as declined on the coordinator's phone (Basic access: it holds no categories, so it cannot tell who is a member): it asks too
  r = await run(s, async () => {
    await Store.careSave('p20', { level: 3, why: 'ill', consent: 'person', visitors: [], card: { name: 'Kavi Govender' } }, 'added');
    for (let i = 0; i < 50 && !Store.get('care', 'p20'); i++) await new Promise(x => setTimeout(x, 100));
    let first = 'closed';
    try { await Store.careClose('p20', 'declined'); } catch (e) { first = (e.code || e.message) + '/' + e.kind; }
    const still = Store.get('care', 'p20').open;
    await Store.careClose('p20', 'declined', { confirmed: true });
    return first + '|' + still;
  });
  d = await s.docsNow();
  if (r !== 'needs-confirm/check|true') console.log('    (the coordinator closing as declined said: ' + r + '; refused: ' + JSON.stringify(await s.denied()) + ')');
  check(r === 'needs-confirm/check|true', 'the coordinator on Basic access is asked to confirm too (needs-confirm, kind "check"), and nothing changes until then');
  check(d['care/p20'].open === false && d['care/p20'].closedWhy === 'declined' && d['care/p20'].consent === 'no' && d['care/p20'].consentBy === 'p14',
    '… confirmed, it closes and the consent is recorded as "no"');
  r = await run(s, async () => { await new Promise(x => setTimeout(x, 300)); return Store.careSweep(); });
  d = await s.docsNow();
  check(!d['care/p27'] && !d['visits/sw1'] && !d['visitNotes/sw1'] && !d['careNeeds/sw1'] && !d['careRefs/sw1'] && !d['careFlags/sw1'],
    'the clean-up: an entry past its date goes with its visits, notes, needs, referrals and flags (the entry last)');
  check(!!d['care/p29'] && !!d['visits/sw2'], '… what a pastor keeps for safeguarding stays');
  check(!d['visits/sw3'] && !d['careRefs/sw4'], '… a visit to someone never on the list, and a referral about nobody on it, go 60 months on');
  check(!d['careReturns/' + ymAgo(13) + '_p17'] && !!d['careReturns/' + ymAgo(2) + '_p17'] && !d['careMonth/' + oldYm] && !d['careRounds/' + oldYm],
    '… returns after 12 months; the monthly summary with names and the round after visitsKeep months');
  await s.close();

  // The audit log names no one: Administrators read it, and it must not say who is on the care list
  const vids = Object.keys(d).filter(k => /^visits\//.test(k)).map(k => k.slice(7));
  const care = Object.keys(d).filter(k => /^audit\//.test(k) && /Pastoral care/.test(d[k].action || ''));
  check(care.length > 3 && care.every(k => !/\bp\d+\b|level/i.test((d[k].action || '') + ' ' + (d[k].target || '')) && !vids.some(v => ((d[k].action || '') + (d[k].target || '')).indexOf(v) >= 0)),
    'the audit log’s pastoral care lines name no person, no visit and no care level');

  // What each first load reads (the reads counter, Store.stats): a pastor, a named visitor, a Care Group leader
  const CARE_LISTS = ['care', 'careNeeds', 'careRefs', 'careFlags', 'careTeam', 'careRounds', 'careReturns', 'visitPlaces', 'visits', 'visitNotes', 'careDue'];
  const firstLoad = async email => {
    const x = await session(email, d); await x.go('home'); await x.page.waitForTimeout(500);
    const by = await x.page.evaluate(() => (Store.stats().reads || {}).by || {}); await x.close();
    return CARE_LISTS.reduce((a, k) => a + (by[k] || 0), 0);
  };
  const reads = { pastor: await firstLoad('thandi.mokoena@example.com'), visitor: await firstLoad('faith.adams@example.com'), leader: await firstLoad('johan.vandermerwe@example.com') };
  console.log('    (pastoral care, records read on a first load in this made-up church: pastor ' + reads.pastor + ', named visitor ' + reads.visitor + ', Care Group leader ' + reads.leader + ')');
  check(reads.pastor > 0 && reads.visitor > 0 && reads.leader > 0 && reads.visitor < reads.pastor, 'each care job loads its own lists, a visitor less than a pastor');
};
