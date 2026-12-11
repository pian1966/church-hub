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
};
