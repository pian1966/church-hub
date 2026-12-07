/* Church & Trellis – browser test, part: draft rosters and team leaders, the data layer (docs/ROSTERING-PLAN.md, Phase 1; js/store.js).
 * What each person's app asks the database for and receives, before and after the existing rosters are prepared. Who may do what is
 * tested in tests/rules-rostering.mjs. One part of tests/app.test.js: node tests/app.test.js (or PARTS=rostering). */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session } = ctx;
  console.log('Draft rosters and team leaders:');
  const turns = s => s.page.evaluate(() => Store.list('assignments').map(a => a.id));
  const has = async (s, id, want) => { for (let i = 0; i < 40; i++) { if ((await turns(s)).includes(id) === want) return true; await s.page.waitForTimeout(50); } return false; };

  /* ---------- an Administrator prepares the existing rosters, opens a month, publishes it ---------- */
  const seed = seedDocs();   // Pieter (p03, staff) is on the sound desk and has approved sick leave
  Object.assign(seed, { 'skills/kLv': { personId: 'p03', positionId: 'sound', frequency: 'monthly' }, 'leaveRequests/Lv9': { staffId: 'p03', type: 'SL', status: 'Approved', start: '2031-01-04', end: '2031-01-06', half: 'None', reason: 'An operation' }, 'away/Lv9': { personId: 'p03', from: '2031-01-04', to: '2031-01-06' } });
  let s = await session('linda.pillay@example.com', seed);
  let docs = await s.docsNow(); const n = Object.keys(docs).filter(k => k.startsWith('assignments/')).length;
  check(await s.page.evaluate(() => Store.setRosterMonth('2031-01', 'draft').then(() => false, () => true)), 'a month can’t be a draft before the existing rosters are prepared');
  const first = await s.page.evaluate(() => Store.backfillAssignmentState()); await s.settle();
  docs = await s.docsNow();
  check(first.count === n && Object.keys(docs).filter(k => k.startsWith('assignments/')).every(k => docs[k].state === 'published') && docs['rosterConfig/main'].draftsOn === true, 'Prepare existing rosters: every turn is published (' + n + '), and drafts are on');
  check((await s.page.evaluate(() => Store.backfillAssignmentState())).count === 0, '…and running it again changes nothing');
  await s.page.evaluate(() => {
    Store.put('services', { id: 'svJan', date: '2031-01-05', time: '09:30', name: 'Morning service' });
    Store.setTeamLeaders('tech', ['p14'], 'leaders'); Store.setTeamLeaders('welcome', ['p15']);
    return Store.setRosterMonth('2031-01', 'draft');
  }); await s.settle();
  docs = await s.docsNow();
  check(docs['teams/tech'].leaderIds.join() === 'p14' && docs['teams/tech'].rosteredBy === 'leaders' && docs['rosterConfig/leaders'].by.tech === 'p14' && docs['rosterConfig/leaders'].by.welcome === 'p15', 'a team’s leaders are saved with the list of leaders');
  await s.page.evaluate(() => { Store.put('assignments', { id: '', serviceId: 'svJan', positionId: 'door', personId: 'p19', status: 'pending', source: 'manual' }); }); await s.settle();
  docs = await s.docsNow(); let id = Object.keys(docs).find(k => k.startsWith('assignments/') && docs[k].serviceId === 'svJan'), t = docs[id];
  check(t.state === 'draft' && t.teamId === 'welcome' && t.periodId === '2031-01', 'a new turn in a draft month is a draft, with its team and month');
  await s.page.evaluate(() => RosterHelpers.syncCrews()); await s.page.evaluate(() => RosterHelpers.syncPools()); await s.settle();
  docs = await s.docsNow();
  check(!docs['crews/svJan'] && !!docs['teamPools/tech'] && !docs['teamPools/welcome'], 'a draft is never in “who’s serving with you”; only a team its leaders roster gets a list for them');
  check(docs['teamPools/tech'].away.some(a => a.personId === 'p03' && a.from === '2031-01-04' && a.to === '2031-01-06' && Object.keys(a).length === 3) && !/operation|"SL"|leave/i.test(JSON.stringify(docs['teamPools/tech'])),
    'a leader’s list says staff on leave are away on those dates – never the kind of leave or why');
  const pub = await s.page.evaluate(() => Store.publishRosterMonth('2031-01')); await s.settle();
  docs = await s.docsNow();
  check(pub.ids.length === 1 && docs[id].state === 'published' && docs['rosterPeriods/2031-01'].state === 'published' && docs['rosterPeriods/2031-01'].publishedBy === 'p01', 'Publish: the month and its turns');
  await s.page.evaluate(() => { Store.dropTeamLeader('p15'); Store.remove('teams', 'tech'); }); await s.settle();
  docs = await s.docsNow();
  check(!docs['teams/welcome'].leaderIds.length && !docs['teams/tech'] && !Object.keys(docs['rosterConfig/leaders'].by).length, 'someone who leaves leads no team any more; a team that goes takes its leaders off the list');
  await finish(s);

  /* ---------- a volunteer: before (as always) and after (published turns only) ---------- */
  s = await session('tim.jacobs@example.com', seedDocs());
  check(await has(s, 'kTim', true), 'before the rosters are prepared a volunteer still sees their turns');
  await finish(s);
  // The app can arrive before its rules are published: the switches are refused, and turns load as they always did
  s = await session('tim.jacobs@example.com', seedDocs(), { older: true });
  check(await has(s, 'kTim', true), '…also while the database still has the older rules');
  await s.close();
  const drafts = (more) => {
    const d = seedDocs(); Object.keys(d).filter(k => k.startsWith('assignments/')).forEach(k => { d[k].state = 'published'; });
    Object.assign(d, { 'rosterConfig/main': { draftsOn: true }, 'rosterPeriods/2031-01': { state: 'draft', teams: {} }, 'services/svJan': { date: '2031-01-05', time: '09:30', name: 'Morning service' },
      'assignments/dTim': { serviceId: 'svJan', positionId: 'door', personId: 'p14', status: 'pending', state: 'draft', teamId: 'welcome', periodId: '2031-01' } });
    d['teams/tech'] = Object.assign({}, d['teams/tech'], { leaderIds: ['p14'], rosteredBy: 'leaders' }); d['rosterConfig/leaders'] = { by: { tech: 'p14' } };
    d['teamPools/tech'] = { people: [{ id: 'p20', n: 'Kavi G.' }], skills: [], away: [], groups: [] };
    d['serveOffers/oTech'] = { personId: 'p20', positionId: 'sound', teamId: 'tech', kind: 'join', status: 'waiting', frequency: 'monthly', createdAt: 'x' };
    if (more) more(d); return d;
  };
  const nobodyLeads = d => { delete d['teams/tech'].leaderIds; d['rosterConfig/leaders'] = { by: {} }; };
  s = await session('tim.jacobs@example.com', drafts(nobodyLeads));
  check(await has(s, 'kTim', true) && !(await turns(s)).includes('dTim'), 'a volunteer gets their published turns and never a draft, even their own');
  await s.go('me/serve'); await s.page.waitForSelector('main h1'); await s.go('home'); await s.page.waitForSelector('main h1');
  check(!/2031/.test(await s.text()), '…nor a to-do about one');
  await s.page.evaluate(() => { const a = JSON.parse(JSON.stringify(Store.get('assignments', 'kTim'))); a.status = 'declined'; Store.put('assignments', a); }); await s.settle();
  docs = await s.docsNow();
  check(docs['assignments/kTim'].status === 'declined' && !!docs['assignments/kTim'].declinedAt, 'saying no still works, and notes when');
  await finish(s);

  /* ---------- a team leader who isn't on the staff ---------- */
  s = await session('tim.jacobs@example.com', drafts());
  check(await has(s, 'dTim', true), 'a team leader sees draft turns, every team’s');
  const can = (...a) => s.page.evaluate(x => Hub.can(...x), a);
  check(await can('rosters.leaderEdit', 'tech', '2031-01') && !(await can('rosters.leaderEdit', 'welcome', '2031-01')) && !(await can('rosters.leaderEdit', 'tech', '2030-01')) && !(await can('rosters.publish')) && !(await can('rosters.manage')), 'Hub.can: their own team, in a draft month – nothing more');
  check(await s.page.evaluate(() => Store.list('teamPools').length === 1 && Store.list('serveOffers').some(o => o.id === 'oTech')), '…with that team’s list and the offers to join it');
  await s.page.evaluate(() => { window.__t = Store.put('assignments', { serviceId: 'svJan', positionId: 'sound', personId: 'p20', status: 'pending', source: 'manual' }).id; return Store.markRosterTeam('2031-01', 'tech', 'ready'); }); await s.settle();
  id = await s.page.evaluate(() => window.__t); docs = await s.docsNow();
  check((docs['assignments/' + id] || {}).state === 'draft' && docs['rosterPeriods/2031-01'].teams.tech === 'ready' && docs['rosterPeriods/2031-01'].state === 'draft', 'a leader adds a turn and marks the team ready; the month stays a draft');
  await s.page.evaluate(x => Store.remove('assignments', x), id); await s.settle(); docs = await s.docsNow();
  check(!docs['assignments/' + id], '…and takes it away again');
  check(await s.page.evaluate(() => !Store.find('people', p => p.mobile && p.id !== 'p14' && !p.inDirectory).length && !Store.list('blockouts').some(b => b.personId !== 'p14')), '…and has nobody’s contact details or reasons for being away');
  await finish(s);

  /* ---------- why someone can't make it: the roster team, never a Pastor ---------- */
  const reason = d => { d['messages/mNo'] = { kind: 'roster', roster: 'declined', turns: ['kTim'], groupId: '', audience: '', title: '', body: 'Can’t serve', fromId: 'p14', fromName: 'Tim Jacobs', to: ['p01', 'p05'], readBy: ['p14'], deliveredBy: ['p14'], createdAt: '2031-01-01 08:00' };
    d['declineNotes/mNo'] = { fromId: 'p14', to: ['p01', 'p05'], text: 'In hospital', createdAt: '2031-01-01 08:00' }; };
  for (const [email, sees, who] of [['thandi.mokoena@example.com', false, 'a Pastor'], ['sipho.dlamini@example.com', true, 'a Roster coordinator']]) {
    s = await session(email, drafts(reason)); await s.page.waitForTimeout(300);
    check((await s.page.evaluate(() => Store.list('declineNotes').length === 1)) === sees, who + (sees ? ' gets the reason' : ' never receives the reason'));
    await finish(s);
  }
};
