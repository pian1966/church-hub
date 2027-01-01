/* Church & Trellis – browser test, part: Pastoral care and visits' data layer (js/store.js; the decisions are tested in tests/visits.test.js
 * and who may see what in tests/rules-visits.mjs). No screens yet: the app's own Store is driven as the screens will drive it, in live
 * mode against the rules' copy (tests/fake-firebase.js), so every write passes the same checks as in the database. Made-up people only.
 * One part of tests/app.test.js: node tests/app.test.js */
'use strict';
module.exports = async function (ctx) {
  const { check, seedDocs, session } = ctx;
  console.log('Pastoral care – an Administrator with no part in it:');
  const bare = seedDocs(); bare['settings/church'] = Object.assign({}, bare['settings/church'], { modules: Object.assign({}, bare['settings/church'].modules || {}, { visits: true }) });
  const a = await session('linda.pillay@example.com', bare); await a.go('visits'); await a.page.waitForSelector('main .v-page');
  const said = await a.page.textContent('main');
  check(!/Record a visit in about thirty seconds/.test(said) && !(await a.page.$('main [data-act="visits:record"]')), 'is not told to record a visit, and is given no button for it');
  check(/care list, visits and needs/.test(said) && /pastoral visitors and Care Group leaders/.test(said) && /Settings → Pastoral care/.test(said), '…but is told what the page is, who it is for, and where they are chosen');
  const tile = s => s.page.evaluate(() => { const c = document.querySelector('a.appcard[href="#/visits"]'); return c ? c.textContent : ''; });
  check(!/You have no part in it/.test(said) && /record a visit from a person’s own page, under Care/.test(said), '…and that staff may record a visit from a person’s page');
  await a.go('home'); await a.page.waitForSelector('a.appcard[href="#/visits"]', { state: 'attached' });
  check(!/Record a visit/.test(await tile(a)) && /care list, visits/.test(await tile(a)), 'its tile on Home says what the page is, not Record a visit: ' + await tile(a));
  await a.go('people/p/p19'); await a.page.waitForSelector('.v-care-panel'); check(!!(await a.page.$('.v-care-panel [data-act="visits:record"]')), '…and that button is there, as the page says');
  await a.close();
  // A visitor has the button on the page, so their tile still says so
  const seer = JSON.parse(JSON.stringify(bare)); seer['settings/church'].carers = { visits: ['p17'] };
  const v = await session('megan.smith@example.com', seer); await v.go('home'); await v.page.waitForSelector('a.appcard[href="#/visits"]', { state: 'attached' });
  check(/Record a visit/.test(await tile(v)), 'a pastoral visitor’s tile says Record a visit, as before'); await v.close();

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

  // Step visits-screens-data-leftovers: a visit counts under the household; the date never goes back; Count again; the Council report's boxes;
  // who leads a Care Group, on each phone. On a copy of the records, so the checks further down start from the same ones as before
  const D2 = JSON.parse(JSON.stringify(d)), ym0 = today.slice(0, 7), dayN = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  D2['people/p11'] = Object.assign({}, D2['people/p11'], { familyId: 'famTest' });   // nobody has visited p11 yet
  s = await session('thandi.mokoena@example.com', D2); await s.go('home');
  r = await run(s, async a => {
    const wait = () => new Promise(x => setTimeout(x, 700)), id = await Store.visitSave({ pid: 'p11', day: a[0], kind: 'visit', where: 'home' }, null, null); await wait();
    await Store.visitSave({ pid: 'p11', day: a[1], kind: 'call', where: 'phone' }, null, null); await wait(); return id;
  }, [today, dayN(-3)]);
  let D3 = await s.docsNow();
  check(D3['visits/' + r].hh === 'famTest' && D3['careTally/last'].h.famTest === today, 'a visit counts under the person’s household (familyId), and a visit recorded late doesn’t put the last date back');
  // the counts have drifted; a mistake was counted
  const drift = await run(s, async a => {
    const db = window.firebase.firestore(), wait = ms => new Promise(x => setTimeout(x, ms)), h = async () => (await db.doc('careTally/last').get()).data().h, t = async () => (await db.doc('careTally/' + a[0]).get()).data();
    await Store.visitVoid(a[1], 'the wrong person'); await wait(300);
    await db.doc('careTally/' + a[0]).update({ 'n.visit': 40 });
    const c = await Store.careRecount(a[0]), was = await t(), wasH = await h();
    await Store.careRecountSave(c); const now = await t(), nowH = await h();
    const again = await Store.careRecount(a[0]);
    await Store.careRecountUndo(c); const back = await t(), backH = await h();
    // someone records a visit between the count and the save
    const c2 = await Store.careRecount(a[0]); await Store.visitSave({ pid: 'p24', day: a[2], kind: 'prayer', where: 'home' }, null, null); await wait(700);
    const moved = await Store.careRecountSave(c2).then(() => 'saved', e => e.code);
    return { c, was, now, nowH, same: again.same, back, wasH, backH, moved, prayer: (await t()).n.prayer };
  }, [ym0, r, today]);
  const real = Object.keys(D3).filter(k => /^visits\//.test(k) && D3[k].day.slice(0, 7) === ym0 && !D3[k].void && k !== 'visits/' + r).map(k => D3[k]), kinds = {}; real.forEach(v => { kinds[v.kind] = (kinds[v.kind] || 0) + 1; });
  const sorted = o => JSON.stringify(Object.keys(o || {}).sort().map(k => [k, o[k]]));
  check(drift.c && drift.c.same === false && drift.was.n.visit === 40 && sorted(drift.now.n) === sorted(kinds), 'Count again works the month’s counts out from its visits, without the mistake' + (drift.c ? '' : ': ' + drift));
  check(drift.nowH && drift.nowH.famTest === dayN(-3) && drift.wasH.famTest === today, '… and the household’s last visit is the one before the mistake: ' + JSON.stringify((drift.nowH || {}).famTest));
  check(drift.same === true, '… counted once more, nothing needs changing');
  check(drift.back && drift.back.n.visit === 40 && sorted(drift.backH) === sorted(drift.wasH), '… and Undo puts the counts and the dates back');
  check(drift.moved === 'moved' && drift.prayer >= 1, 'a visit recorded while counting is never lost: the save is refused, to be counted again');
  // Church health on a pastor’s phone: the list as the rules read it, compared with the Care Groups
  r = await run(s, async () => {
    const wait = ms => new Promise(x => setTimeout(x, ms)), n = () => (VisitsOverview.healthLines().find(l => l.id === 'careLeads') || {}).n || 0;
    await Store.careLeadsSync(); await wait(500); const right = n(), list = Store.careWho().careLeads.join();
    await window.firebase.firestore().doc('settings/careLeads').set({ ids: ['p20'].concat(list.split(',')), updatedAt: 'x' }); for (let i = 0; i < 40 && !n(); i++) await wait(100);
    return JSON.stringify([right, n()]);
  });
  check(r === '[0,1]', 'Church health counts a Care Group leaders’ list that is wrong, and nothing when it is right: ' + r);
  check(!s.errs.length, 'no errors' + (s.errs.length ? ': ' + s.errs[0] : ''));
  await s.close();
  for (const [who, want] of [['johan.vandermerwe@example.com', true], ['megan.smith@example.com', false], ['tim.jacobs@example.com', null]]) {
    s = await session(who, D2); await s.go('home');
    r = await run(s, async a => JSON.stringify([Visits.leader(Store.careWho()), await Store.careRecount(a).then(() => 'yes', e => e.code), (VisitsOverview.healthLines().find(l => l.id === 'careLeads') || {}).n || 0]), ym0);
    const got = JSON.parse(/^\[/.test(r) ? r : '[]');
    if (want === null) check(got[1] === 'yes' && got[2] === 0, 'the coordinator may count again, and isn’t told of leaders their phone can’t compare: ' + r);
    else check(got[0] === want && got[1] === 'permission-denied', (want ? 'a Care Group leader’s own phone knows they lead one' : 'a visitor’s phone doesn’t take them for a Care Group leader') + ', and it can’t count again: ' + r);
    await s.close();
  }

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
  await s.settle(); d = await s.docsNow();   // the audit line follows each close: wait until it has landed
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

  // ---------- Looking before writing (claude/care-save-unloaded-entry-fable.md; step care-save-look-first) ----------
  // A phone that holds no copy of a record (its list has not arrived, or the entry is closed) never writes a whole one over it
  console.log('  Looking before writing:');
  let L = seedDocs();
  L['settings/church'] = Object.assign({}, L['settings/church'], { modules: Object.assign({}, (L['settings/church'] || {}).modules || {}, { visits: true, messages: true }), seniorPastorId: 'p02',
    careCoordIds: ['p14'], carers: { visits: ['p17', 'p25'] }, secretaryIds: ['p06'] });
  L['careGroups/gv'] = { name: 'Hilltop', leaderIds: ['p23'], memberIds: ['p23', 'p19', 'p24', 'p16'] }; L['settings/careLeads'] = { ids: ['p23'] };
  L['careRefs/rf1'] = { name: 'Anja Botha', pid: 'p09', from: 'p20', at: { seconds: Date.now() / 1000 }, state: 'new' };
  const ym = today.slice(0, 7), BLANK = { visits: 0, calls: 0, worse: [], off: [], unmet: '', worseText: '', me: 'well', meText: '' };
  // Thandi (a pastor) sets it up with every list on her phone
  s = await session('thandi.mokoena@example.com', L); await s.go('home');
  r = await run(s, async (day) => {
    const wait = async t => { for (let i = 0; i < 60 && !t(); i++) await new Promise(x => setTimeout(x, 100)); };
    await Store.careSave('p19', { level: 2, why: 'ill', where: 'hospital', consent: 'none', visitors: ['p17'], card: { name: 'Sam Peters' } }, 'added');
    await Store.careSave('p24', { level: 3, why: 'ill', consent: 'person', visitors: [], card: { name: 'Elsa van der Merwe' } }, 'added');
    await Store.careSave('p09', { level: 1, why: 'ill', consent: 'person', visitors: ['p25'], card: { name: 'Anja Botha' } }, 'added');
    await Store.careSave('p11', { level: 4, why: 'housebound', consent: 'person', visitors: [], card: { name: 'Made Up' } }, 'added');
    await wait(() => Store.get('care', 'p24') && Store.get('care', 'p11'));
    await Store.careClose('p24', 'recovered');
    await Store.careTeamSave('p17', { since: '2026-01-05', state: 'active', trained: '2026-01-10', check: '2026-02-01', renew: '2027-02-01' });
    await Store.roundMake(day.slice(0, 7)); await wait(() => Store.get('careRounds', day.slice(0, 7)));
    await Store.roundTick(day.slice(0, 7), 'p11');
    const nid = await Store.needSave({ pid: 'p19', kind: 'meal', who: '', by: day, text: '', fromVisit: 'vx1' });
    const plid = await Store.placeSave({ name: 'Made-up Hospital', kind: 'hospital', area: 'North', lat: -29.5, lng: 30.9 });
    return nid + ',' + plid;
  }, today);
  await s.settle(); d = await s.docsNow(); await s.close();
  const [nid, plid] = String(r).split(',');
  if (!d['care/p19'] || !d['careNeeds/' + nid] || !d['visitPlaces/' + plid] || !((d['careRounds/' + ym] || {}).done || {}).p11) console.log('    (set-up said: ' + r + ')');
  const p24was = JSON.stringify(d['care/p24']);

  // Megan (a visitor) sends this month's return
  s = await session('megan.smith@example.com', d); await s.go('home');
  await run(s, async () => { await Store.careReturnSave({ visits: 4, calls: 1, worse: [], off: [], unmet: 'A made-up need', worseText: '', me: 'tired', meText: '' }); return 'ok'; });
  await s.settle(); d = await s.docsNow(); await s.close();

  // Thandi again, on a phone whose care list, Team list and round have not arrived yet
  s = await session('thandi.mokoena@example.com', d, { hold: '^(care|careTeam)$|^careRounds/' }); await s.go('home');
  r = await run(s, async (day) => {
    const out = {}, code = async f => { try { await f(); return 'saved'; } catch (e) { return e.code || e.message; } };
    out.held = !Store.get('care', 'p19') && !Store.get('careTeam', 'p17') && !Store.get('careRounds', day.slice(0, 7));
    out.box = await code(() => Store.careSave('p19', { gid: 'gv', consent: 'person', consentOn: day, consentBy: 'p02' }, 'care group and consent'));
    let e1 = null; try { await Store.careSave('p24', { level: 3, why: 'ill', where: 'home', card: { name: 'Elsa van der Merwe' }, ref: { by: 'p20', on: day, id: 'rf2' } }, 'added from a referral', { add: true }); } catch (e) { e1 = e; }
    out.ref = e1 ? e1.code + '/' + e1.closedWhy : 'saved';
    out.paper = await code(() => Store.careSave('p24', { level: 2, why: 'ill', where: 'home', visitors: ['p17'], card: { name: 'Elsa van der Merwe' } }, 'added from the paper list', { add: true }));
    const a = await Store.careSave('p09', { level: 3, why: 'ill', where: 'home', card: { name: 'Anja Botha' }, ref: { by: 'p20', on: day, id: 'rf1' } }, 'added from a referral', { add: true });
    out.already = !!a.already + '/' + a.level;
    out.fresh = await code(() => Store.careSave('p26', { level: 3, why: 'ill', where: 'home', card: { name: 'Made Up' } }, 'added', { add: true }));
    await Store.careTeamSave('p17', { since: day, state: 'active' });   // put back on the team
    out.round = String(await Store.roundMake(day.slice(0, 7))) + String(await Store.roundMake(day.slice(0, 7)));
    window.__fake.failGet = /^care\//;   // the database can't be reached
    out.failed = await code(() => Store.careSave('p27', { level: 3, why: 'ill', where: 'home', card: { name: 'Made Up' } }, 'added', { add: true }));
    out.find = await code(() => Store.careFind('p27'));
    window.__fake.failGet = null;
    window.__fake.release();
    return out;
  }, today);
  await s.settle();
  r = await run(s, async (x) => {   // with every list here: renaming a need's helper and a place
    for (let i = 0; i < 60 && !(Store.get('careNeeds', x.nid) && Store.get('visitPlaces', x.plid)); i++) await new Promise(y => setTimeout(y, 100));
    const n = Store.get('careNeeds', x.nid);
    await Store.needSave({ id: n.id, pid: n.pid, kind: n.kind, who: 'p25', by: n.by, text: n.text, done: n.done });
    await Store.placeSave({ id: x.plid, name: 'Made-up Hospital (renamed)', kind: 'hospital' });
    return x.out;
  }, { out: r, nid, plid });
  await s.settle(); d = await s.docsNow(); await s.close();
  if (typeof r !== 'object' || !r) console.log('    (the held phone said: ' + r + ')');
  r = r || {};
  const e19 = d['care/p19'] || {};
  check(r.held === true && r.box === 'saved' && (e19.visitors || []).join() === 'p17' && e19.level === 2 && e19.where === 'hospital' && e19.gid === 'gv' && e19.consent === 'person'
    && /added/.test((e19.log || []).join(' ')) && /care group and consent/.test((e19.log || []).join(' ')),
    'saving onto an entry before the care list arrives changes only the boxes asked for: visitors, care level, where and the log are kept' + (r.box !== 'saved' ? ' (' + r.box + ')' : ''));
  check(r.ref === 'closed/recovered' && r.paper === 'closed' && JSON.stringify(d['care/p24']) === p24was,
    'a referral or a paper-list row for someone whose care was closed is refused (closed, with why) and the closed entry is untouched' + (r.ref !== 'closed/recovered' ? ' (' + r.ref + ', ' + r.paper + ')' : ''));
  check(r.already === 'true/1' && d['care/p09'].level === 1 && (d['care/p09'].visitors || []).join() === 'p25' && d['care/p09'].consent === 'person' && (d['care/p09'].ref || {}).id === 'rf1',
    'a referral for someone already on the care list leaves their care, visitors and consent alone, links the referral, and says already' + (r.already !== 'true/1' ? ' (' + r.already + ')' : ''));
  check(r.fresh === 'saved' && !!d['care/p26'] && d['care/p26'].open === true && d['care/p26'].level === 3, 'adding someone new still works when the list has not arrived (looked up, not there)');
  check(r.failed === 'look-failed' && r.find === 'look-failed' && !d['care/p27'], 'when it cannot look (no connection), saving and finding are refused – never taken as "not there"');
  const tm = d['careTeam/p17'] || {};
  check(tm.trained === '2026-01-10' && tm.check === '2026-02-01' && tm.renew === '2027-02-01' && tm.since === today && tm.state === 'active',
    'putting a visitor back on the team keeps their training and safeguarding dates' + (tm.trained ? '' : ' (' + JSON.stringify(tm) + ')'));
  check(r.round === 'falsefalse' && !!((d['careRounds/' + ym] || {}).done || {}).p11, 'making this month\'s round again (it had not reached the phone) keeps the ticks already made');
  const nd = d['careNeeds/' + nid] || {}, pl = d['visitPlaces/' + plid] || {};
  check(nd.who === 'p25' && nd.fromVisit === 'vx1', 'naming a helper for a need keeps which visit the need came from');
  check(pl.name === 'Made-up Hospital (renamed)' && pl.area === 'North' && pl.lat === -29.5 && pl.lng === 30.9, 'renaming a saved place keeps its area and map position');

  // Megan opens her return before last time's answers reach her phone, and changes one box
  s = await session('megan.smith@example.com', d, { hold: '^careReturns/' }); await s.go('home');
  r = await run(s, async (b) => { await Store.careReturnSave(Object.assign({}, b, { meText: 'A made-up word' }), b); return 'ok'; }, BLANK);
  await s.settle(); d = await s.docsNow(); await s.close();
  const ret = d['careReturns/' + ym + '_p17'] || {};
  check(r === 'ok' && ret.visits === 4 && ret.unmet === 'A made-up need' && ret.me === 'tired' && ret.meText === 'A made-up word',
    'a monthly return opened before last time\'s answers arrived saves only the box changed, and the earlier answers stay' + (ret.visits === 4 ? '' : ' (' + JSON.stringify(ret) + ')'));

  // ---------- The Seriously ill list's own small record (D3; docs/architecture/handover/d3-ill-list-design.md section 8, item 10) ----------
  console.log('  The Seriously ill list\'s small record:');
  const V = require('../../js/visits.js');
  let I = seedDocs();
  I['settings/church'] = Object.assign({}, I['settings/church'], { modules: Object.assign({}, (I['settings/church'] || {}).modules || {}, { visits: true, messages: true }), seniorPastorId: 'p02',
    careCoordIds: ['p14'], carers: { visits: ['p17'] }, secretaryIds: ['p06'] });
  // Johan leads Hilltop (Sam, Elsa, Anja); Kavi leads another Care Group
  I['careGroups/gv'] = { name: 'Hilltop', leaderIds: ['p23'], memberIds: ['p23', 'p19', 'p24', 'p09'] }; I['careGroups/gw'] = { name: 'Riverside', leaderIds: ['p20'], memberIds: ['p20', 'p11'] };
  I['settings/careLeads'] = { ids: ['p23', 'p20'] };
  const same = (rec, e) => JSON.stringify(rec || null) === JSON.stringify(V.illRecord(e)) && !!rec && Object.keys(rec).length === 6;
  s = await session('thandi.mokoena@example.com', I); await s.go('home');
  r = await run(s, async () => {
    const wait = async t => { for (let i = 0; i < 60 && !t(); i++) await new Promise(x => setTimeout(x, 100)); };
    await Store.careSave('p19', { level: 2, why: 'ill', where: 'hospital', consent: 'person', gid: 'gv', visitors: ['p17'], card: { name: 'Sam Peters' } }, 'added');
    await Store.careSave('p24', { level: 1, why: 'ill', where: 'home', consent: 'person', gid: 'gv', visitors: [], card: { name: 'Elsa van der Merwe' } }, 'added');
    await Store.careSave('p09', { level: 1, why: 'ill', where: 'home', consent: 'kin', gid: 'gv', visitors: [], card: { name: 'Anja Botha' } }, 'added');
    await Store.careSave('p11', { level: 2, why: 'ill', where: 'home', consent: 'none', visitors: [], card: { name: 'Made Up' } }, 'added');
    await wait(() => Store.get('care', 'p24') && Store.get('care', 'p11'));
    await Store.careSave('p24', { level: 3 }, 'care level 1 to 3');
    await Store.careClose('p11', 'recovered');
    // This phone's copy falls behind: someone else moved Sam to a saved place a moment ago (the database changes, the phone hears nothing)
    const F = window.__fake, before = F.denied.length;
    F.docs['care/p19'] = Object.assign({}, F.docs['care/p19'], { place: 'plX' }); F.docs['careIll/p19'] = Object.assign({}, F.docs['careIll/p19'], { place: 'plX' });
    await Store.careSave('p19', { why: 'operation' }, 'why changed');
    return { refused: F.denied.length - before };
  });
  await s.settle(); d = await s.docsNow(); await s.close();
  r = r || {};
  check(same(d['careIll/p19'], d['care/p19']) && same(d['careIll/p09'], d['care/p09']) && !d['careIll/p24'] && !d['careIll/p11'],
    'saving at care level 1 or 2 with consent writes the small record with it (exactly the six values); care level 3, no consent and a closed entry have none');
  check(r.refused === 1 && d['care/p19'].why === 'operation' && d['careIll/p19'].place === 'plX' && same(d['careIll/p19'], d['care/p19']),
    'a phone whose copy is behind is refused once, fetches that entry fresh and succeeds – the record keeps what the other person changed' + (r.refused === 1 ? '' : ' (refused ' + r.refused + ' times)'));

  // Megan visits Sam: write 2 moves the last visit on the entry and on its record together
  s = await session('megan.smith@example.com', d); await s.go('home');
  await run(s, async (day) => { await Store.visitSave({ pid: 'p19', day, kind: 'visit', where: 'hospital' }, null, null); await new Promise(x => setTimeout(x, 400)); return 'ok'; }, today);
  await s.settle(); d = await s.docsNow(); await s.close();
  check(d['care/p19'].last === today && (d['careIll/p19'] || {}).last === today && same(d['careIll/p19'], d['care/p19']), 'write 2 of a visit moves the record\'s last visit with the entry\'s');

  // The secretary and another group's leader: the small records, never an entry; they still open the visits
  for (const [email, who] of [['lerato.khumalo@example.com', 'the secretary'], ['kavi.govender@example.com', 'another group\'s leader']]) {
    s = await session(email, d); await s.go('home');
    r = await run(s, async () => {
      for (let i = 0; i < 50 && !Store.list('careIll').length; i++) await new Promise(x => setTimeout(x, 100));
      const x = await Store.careOpen('p19'), rows = VisitsRound.illList();
      return { ill: Store.list('careIll').map(r => r.id).sort().join(), entries: Store.list('care').length, visits: x.visits.length, notes: x.notes.length,
        rows: rows.map(r => r.id + ':' + r.level + ':' + r.name).join(), places: !!Store.list('visitPlaces') };
    });
    await s.close();
    check(r.ill === 'p09,p19' && r.entries === 0 && r.visits === 1 && r.notes === 0, who + ' holds the small records and no entry, and still opens the visits made while someone is on the list' + (r.ill === 'p09,p19' ? '' : ' (' + JSON.stringify(r) + ')'));
    check(r.rows === 'p09:1:Anja Botha,p19:2:Sam Peters', '… the Seriously ill list is made from them: Urgent first, then by name' + (r.rows ? '' : ' (' + JSON.stringify(r) + ')'));
  }
  // A church with a secretary and no Care Group leaders (the read of D3, section 2): no settings/careLeads, so the rules refuse the secretary
  // the small records – until a pastor's app writes the record, empty (Store.careLeadsSync, once a session from careTick)
  const N = JSON.parse(JSON.stringify(d)); delete N['settings/careLeads'];
  N['careGroups/gv'] = Object.assign({}, N['careGroups/gv'], { leaderIds: [] }); N['careGroups/gw'] = Object.assign({}, N['careGroups/gw'], { leaderIds: [] });
  const secIll = async docs => {
    const x = await session('lerato.khumalo@example.com', docs); await x.go('home');
    const got = await run(x, async () => { for (let i = 0; i < 30 && !Store.list('careIll').length; i++) await new Promise(y => setTimeout(y, 100)); return Store.list('careIll').map(y => y.id).sort().join(); });
    await x.close(); return got;
  };
  const before = await secIll(N);
  s = await session('thandi.mokoena@example.com', N); await s.go('home');
  r = await run(s, async () => { const F = window.__fake; await Store.careTick(); for (let i = 0; i < 50 && !F.docs['settings/careLeads']; i++) await new Promise(x => setTimeout(x, 100)); return JSON.stringify((F.docs['settings/careLeads'] || {}).ids || null); });
  await s.settle(); const N2 = await s.docsNow(); await s.close();
  const after = await secIll(N2);
  check(before === '' && r === '[]' && after === 'p09,p19', 'a church with no Care Group leaders: a pastor\'s app writes the leaders\' record empty, and the secretary\'s Seriously ill list is no longer empty' + (after === 'p09,p19' ? '' : ' (' + JSON.stringify({ before, r, after }) + ')'));

  s = await session('johan.vandermerwe@example.com', d); await s.go('home');
  r = await run(s, async () => { for (let i = 0; i < 50 && !Store.get('care', 'p19'); i++) await new Promise(x => setTimeout(x, 100)); return !!Store.get('care', 'p19') + ',' + Store.list('careIll').length; });
  await s.close();
  check(r === 'true,2', 'the caring group\'s own leader keeps the entry, and has the small list too');

  // A pastor opens the app with an entry's record missing (saved before D3): the once-a-session check puts it right
  const noRec = Object.assign({}, d); delete noRec['careIll/p09'];
  s = await session('thandi.mokoena@example.com', noRec); await s.go('home');
  r = await run(s, async () => { for (let i = 0; i < 50 && !Store.get('care', 'p09'); i++) await new Promise(x => setTimeout(x, 100)); await Store.careTick(); await new Promise(x => setTimeout(x, 300)); return 'ok'; });
  await s.settle(); d = await s.docsNow();
  check(same(d['careIll/p09'], d['care/p09']), 'the once-a-session check (a pastor\'s or the coordinator\'s app) puts back a missing record');
  // Looking before writing (job 9): an entry found closed, reopened by someone else since, then added again from this phone – already, nothing written
  await s.close();
  s = await session('thandi.mokoena@example.com', d, { hold: '^care$' }); await s.go('home');
  r = await run(s, async () => {
    const F = window.__fake, found = await Store.careFind('p11');
    const was = found && found.open === false;
    F.docs['care/p11'] = Object.assign({}, F.docs['care/p11'], { open: true, level: 3, levelEnd: 0, closedAt: undefined, closedWhy: undefined });   // someone else reopens it
    delete F.docs['care/p11'].closedAt; delete F.docs['care/p11'].closedWhy;
    const n = F.writes.length, a = await Store.careSave('p11', { level: 3, why: 'ill', where: 'home', card: { name: 'Made Up' } }, 'added', { add: true });
    return was + ',' + !!a.already + ',' + (F.writes.length - n);
  });
  await s.close();
  check(r === 'true,true,0', 'an entry found closed and reopened by someone else since: adding the person again answers "already on the care list" and writes nothing' + (r === 'true,true,0' ? '' : ' (' + r + ')'));
  // Tim closes Sam's care; an Administrator's deletion request removes Anja's entry and record in one write
  s = await session('tim.jacobs@example.com', d); await s.go('home');
  await run(s, async () => { for (let i = 0; i < 50 && !Store.get('care', 'p19'); i++) await new Promise(x => setTimeout(x, 100)); await Store.careClose('p19', 'recovered'); return 'ok'; });
  await s.settle(); d = await s.docsNow(); await s.close();
  check(d['care/p19'].open === false && !d['careIll/p19'], 'closing someone\'s care takes them off the list: the record goes in the same write');
  s = await session('linda.pillay@example.com', d); await s.go('home');
  r = await run(s, async () => { const F = window.__fake, n = F.writes.length; Store.purge('p09'); for (let i = 0; i < 30 && F.writes.length === n; i++) await new Promise(x => setTimeout(x, 100)); await new Promise(x => setTimeout(x, 300));
    return F.writes.filter(w => w.indexOf('delete care/p09') >= 0)[0] || []; });
  await s.settle(); d = await s.docsNow(); await s.close();
  check(!d['care/p09'] && !d['careIll/p09'] && Array.isArray(r) && r.indexOf('delete careIll/p09') >= 0, 'a deletion request removes the entry and its small record in one write, without reading');
  check(!Object.keys(d).some(k => /^history\//.test(k) && d[k].c === 'careIll'), 'version history keeps nothing of the small record');

  // ---- What the email robot leans on (robot/care-reminders.js; docs/architecture/handover/visits-robot-opus.md) ----
  // Pastoral care reminders switched on; settings.ministers as Administrators' apps keep it ({ id, name })
  const seed2 = seedDocs(), st2 = seed2['settings/church'] || {};
  seed2['settings/church'] = Object.assign({}, st2, { modules: Object.assign({}, st2.modules || {}, { visits: true, messages: true }), seniorPastorId: 'p02',
    careCoordIds: ['p14'], carers: { visits: ['p17'] }, careConcernIds: ['p21'], secretaryIds: ['p06'], careRemindOn: true, ministers: [{ id: 'p02', name: 'Thandi Mokoena' }] });
  seed2['careGroups/gv'] = { name: 'Hilltop', leaderIds: ['p23'], memberIds: ['p23', 'p19', 'p24', 'p16'] }; seed2['settings/careLeads'] = { ids: ['p23'] };
  const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10), today2 = new Date().toISOString().slice(0, 10);
  s = await session('thandi.mokoena@example.com', seed2); await s.go('home');
  r = await run(s, async (by) => {
    const F = window.__fake, wait = (ms) => new Promise(x => setTimeout(x, ms));
    await Store.careSave('p24', { level: 3, why: 'ill', consent: 'person', visitors: ['p17'], card: { name: 'Elsa Example' } }, 'added');
    for (let i = 0; i < 50 && !Store.get('care', 'p24'); i++) await wait(100);
    await Store.needSave({ pid: 'p24', kind: 'meal', who: 'p06', by, text: '' });
    for (let i = 0; i < 50 && !((F.docs['careDue/p24'] || {}).items || []).some(x => /^help:/.test(x)); i++) await wait(100);
    await Store.careTick('en');
    for (let i = 0; i < 50 && !(F.docs['careDue/_church'] && F.docs['remindTo/p17']); i++) await wait(100);
    await wait(300); return 'ok';
  }, tomorrow);
  await s.settle(); d = await s.docsNow(); await s.close();
  const ch2 = d['careDue/_church'] || {};
  check(r === 'ok' && (ch2.to || []).indexOf('p02') >= 0 && (ch2.items || []).every(x => /^[A-Za-z0-9:_-]+$/.test(x)) && (ch2.to || []).every(x => typeof x === 'string'),
    'the church\'s timetable is written with the ministers\' ids only, so the rules accept it and the robot can reach the pastors about a concern' + (ch2.to ? '' : ' (it was not written)'));
  check(((d['careDue/p24'] || {}).items || []).indexOf('help:' + today2 + ':p06') >= 0 && ((d['careDue/p24'] || {}).to || []).indexOf('p06') >= 0,
    'a pastor names a helper on a need: their "the day before" line is on the entry\'s timetable');
  check(!!d['remindTo/p17'] && !!d['remindTo/p06'] && !!d['remindTo/p02'] && d['remindTo/p17'].email === (d['people/p17'] || {}).email,
    'pastoral care reminders on: a pastor\'s app makes the robot\'s copies of the addresses of the people the timetables name, exactly as People says');
  // The helper's "the day before" line (Way 1, visits-robot-read-fable.md V4). Megan is a named visitor, not a leader: her phone holds
  // none of the needs, so before her visit rewrites the timetable it asks for that person's open needs – the line and the helper stay
  s = await session('megan.smith@example.com', d); await s.go('home');
  r = await run(s, async (day) => {
    for (let i = 0; i < 50 && !Store.get('care', 'p24'); i++) await new Promise(x => setTimeout(x, 100));
    const seen = Store.list('careNeeds').length, id = await Store.visitSave({ pid: 'p24', day, kind: 'visit', where: 'home' }, null, null);
    await new Promise(x => setTimeout(x, 600)); return seen + ',' + !!id;
  }, today2);
  await s.settle(); d = await s.docsNow(); await s.close();
  check(r === '0,true' && d['care/p24'].last === today2 && ((d['careDue/p24'] || {}).items || []).indexOf('help:' + today2 + ':p06') >= 0 && ((d['careDue/p24'] || {}).to || []).indexOf('p06') >= 0,
    'a named visitor who is not the group\'s leader records a visit: her phone holds no needs, asks for that person\'s open needs, and the helper\'s "the day before" line and the helper stay on the timetable' + (r === '0,true' ? '' : ' (' + r + ')'));
  // …and when that question can't be answered (offline, refused), the visit is saved all the same – never held up for a reminder
  s = await session('megan.smith@example.com', d); await s.go('home');
  r = await run(s, async (day) => {
    for (let i = 0; i < 50 && !Store.get('care', 'p24'); i++) await new Promise(x => setTimeout(x, 100));
    window.__fake.failList = /^careNeeds$/;
    const id = await Store.visitSave({ pid: 'p24', day, kind: 'call', where: 'phone' }, null, null);
    await new Promise(x => setTimeout(x, 600)); window.__fake.failList = null; return id || '';
  }, today2);
  await s.settle(); d = await s.docsNow(); await s.close();
  check(!!r && !!d['visits/' + r] && d['visits/' + r].pid === 'p24' && d['care/p24'].open === true,
    '…and when her phone cannot get the needs, the visit is still saved');
  // The rest of Record a visit (visits-robot-second-read-fable.md V5): Megan records a visit with a new need for a second helper and a
  // follow-up day, through the dialog itself. Each later save asks for the needs again, and they are saved one after another with the
  // change to the entry last, so the timetable keeps the first helper's line, gains the second's, and has her "record" line
  const in2 = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), megan = (Object.keys(d).filter(k => /^people\//.test(k) && d[k].email === 'megan.smith@example.com')[0] || 'people/p17').split('/')[1];
  const recordWith = async (fail, follow) => {
    s = await session('megan.smith@example.com', d); await s.go('visits'); await s.page.waitForTimeout(500);
    await s.page.evaluate(async ([day, by, follow, fail]) => {
      for (let i = 0; i < 50 && !Store.get('care', 'p24'); i++) await new Promise(x => setTimeout(x, 100));
      VisitsParts.V.draft = { pids: ['p24'], day, time: '', kind: 'visit', where: 'home', place: '', by: [], privacy: 1, note: '', concernOn: false, concern: '', minister: false, two: '', followDay: follow,
        needs: [{ kind: 'lift', who: 'p21', by, text: '' }], consent: '', kin: '', pray: '', prayText: '', step: 0 };
      if (fail) window.__fake.failList = /^careNeeds$/;
    }, [today2, in2(2), follow, fail]);
    await s.page.click('[data-act="visits:record"]'); await s.page.waitForSelector('#v-rec');
    await s.page.click('[data-act="visits:send"]');
    await s.page.waitForFunction(() => !document.getElementById('v-rec'), null, { timeout: 15000 }).catch(() => {});
    await s.settle(); await s.page.waitForTimeout(600);
    const gone = await s.page.evaluate(() => { window.__fake.failList = null; return !document.getElementById('v-rec'); });
    d = await s.docsNow(); await s.close(); return gone;
  };
  let closed = await recordWith(false, in2(1)), due2 = d['careDue/p24'] || {}, lifts = Object.keys(d).filter(k => /^careNeeds\//.test(k) && d[k].who === 'p21');
  check(closed && lifts.length === 1 && d['care/p24'].plan === in2(1) && (due2.items || []).indexOf('help:' + today2 + ':p06') >= 0 && (due2.items || []).indexOf('help:' + in2(1) + ':p21') >= 0 &&
    (due2.to || []).indexOf('p06') >= 0 && (due2.to || []).indexOf('p21') >= 0 && (due2.items || []).indexOf('record:' + in2(3) + ':' + megan) >= 0,
    'Record a visit with a new need for a second helper and a follow-up day: the timetable keeps the first helper\'s line, has the second\'s, both helpers, and her follow-up line' + (closed ? ' (' + JSON.stringify(due2.items || []) + ')' : ' (the dialog did not close)'));
  // …and when the needs cannot be had, the need and the follow-up day are saved all the same
  closed = await recordWith(true, in2(4)); lifts = Object.keys(d).filter(k => /^careNeeds\//.test(k) && d[k].who === 'p21');
  check(closed && lifts.length === 2 && d['care/p24'].plan === in2(4),
    '…and when her phone cannot get the needs, the new need and the follow-up day are still saved' + (closed ? '' : ' (the dialog did not close)'));
  // Settings → Reminders → Pastoral care: the one switch, off until switched on; the coordinator (no roster reminders) sees only this
  const off2 = Object.assign({}, d, { 'settings/church': Object.assign({}, d['settings/church'], { careRemindOn: false }) });
  s = await session('tim.jacobs@example.com', off2); await s.go('settings/reminders'); await s.page.waitForSelector('#rm-care');
  let txt2 = await s.page.textContent('main');
  check(!(await s.page.$('#rm-on')) && !(await s.page.$('#rm-when')) && /initials only/.test(txt2) && /Off/.test(await s.page.textContent('#rm-care')) && /ROSTER-REMINDERS\.md/.test(txt2),
    'Settings → Reminders → Pastoral care: the coordinator sees only the pastoral care switch, off, with what it sends and the setup line');
  await s.page.click('[data-act="settings:careremind"]'); await s.settle(); d = await s.docsNow();
  check(d['settings/church'].careRemindOn === true && /Switch reminders off/.test(await s.page.textContent('#rm-care')), '…switching it on is saved, and shows On');
  await s.close();
  s = await session('linda.pillay@example.com', d); await s.go('settings/reminders'); await s.page.waitForSelector('#rm-on');
  check(!!(await s.page.$('#rm-care')) && !!(await s.page.$('#rm-when')), 'an Administrator sees it under the roster reminders');
  await s.close();
};
