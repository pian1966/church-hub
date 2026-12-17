/* Church & Trellis – browser test, part: teams (people who serve together within a department), the data layer (step T2;
 * docs/architecture/handover/teams-design.md section 10, the S tests and test 3). What Store saves for a team, in one write with its
 * department's names; putting a team on a date; asking to join; who is taken out when they leave. Nothing on today's screens shows a team.
 * Who may do what is tested in tests/rules-rostering.mjs. One part of tests/app.test.js: node tests/app.test.js (or PARTS=teams). */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session } = ctx;
  console.log('Teams (the data layer):');
  const wait = async (s, fn, arg) => { for (let i = 0; i < 60; i++) { if (await s.page.evaluate(fn, arg)) return true; await s.page.waitForTimeout(50); } return false; };

  /* ---------- the church office: a team and its name in one write; renamed; deleted with its requests ---------- */
  let s = await session('linda.pillay@example.com', seedDocs());
  await s.go('rosters'); await s.page.waitForSelector('.ro-bar');
  const made = await s.page.evaluate(() => Store.saveLineup({ teamId: 'worship', name: 'Band C', seats: [{ id: 'p18', p: 'vocals' }, { id: 'p09', p: 'keys' }], times: ['09:30'], every: 'monthly', ifAway: 'short' }).then(g => g.id, e => 'refused: ' + e.message));
  await s.settle(); let docs = await s.docsNow();
  check(/^gr/.test(made) && docs['groups/' + made].kind === 'lineup' && docs['groups/' + made].memberIds.join() === 'p18,p09' && docs['groups/' + made].seats[0].n === 'David S.' && docs['teams/worship'].lineupNames[made] === 'Band C',
    'a team is saved with its department’s name for it (lineupNames), short names in its seats (test 32)');
  await s.page.evaluate(id => Store.saveLineup(Object.assign({}, Store.get('groups', id), { name: 'Band C (5pm)', leaderId: 'p18' })), made); await s.settle(); docs = await s.docsNow();
  check(docs['teams/worship'].lineupNames[made] === 'Band C (5pm)' && docs['teams/worship'].lineupLeads[made] === 'p18', '…renamed together, and its leader noted where someone asking to join can find them');
  check(await s.page.evaluate(() => Store.saveLineup({ teamId: 'worship', name: '', seats: [] }).then(() => false, () => true)), 'a team needs a name and someone in it');
  // the office's note in Messages: "Elsa v. asks to join Band B" (worked out, never stored)
  const note = await s.page.evaluate(() => Store.list('messages').filter(m => m.about === 'teamAsk')[0]);
  check(!!note && note.local === true && /asks to join Band B/.test(note.body) && !Object.keys(await s.docsNow()).some(k => k.startsWith('messages/ta_')), 'the church office sees "… asks to join Band B" in Messages, worked out on the phone and never stored');
  // groupsWithout: one person left is kept; nobody left is deleted; a serving group as always
  await s.page.evaluate(() => Store.saveLineup({ teamId: 'worship', name: 'Solo', seats: [{ id: 'p26', p: 'keys' }] })); await s.settle();
  const solo = await s.page.evaluate(() => Store.find('groups', g => g.name === 'Solo')[0].id);
  await s.page.evaluate(() => Store.groupsWithout('p18')); await s.settle(); docs = await s.docsNow();
  check(docs['groups/' + made] && docs['groups/' + made].memberIds.join() === 'p09' && docs['groups/' + made].leaderId === '' && !docs['teams/worship'].lineupLeads[made] && !docs['groups/g4'],
    'someone who leaves: out of their team (no longer its leader), the team with one person left is kept; their "keep apart" pair goes as always (test 33)');
  await s.page.evaluate(() => Store.groupsWithout('p26')); await s.settle(); docs = await s.docsNow();
  check(!docs['groups/' + solo] && !(solo in docs['teams/worship'].lineupNames), 'a team with nobody left is deleted, and its name leaves its department');
  // deleting a team takes its waiting requests with it
  await s.page.evaluate(() => Store.removeLineup('gbandb')); await s.settle(); docs = await s.docsNow();
  check(!docs['groups/gbandb'] && !docs['serveOffers/so2'] && !('gbandb' in docs['teams/worship'].lineupNames) && !('gbandb' in (docs['teams/worship'].lineupLeads || {})) && !!docs['groups/gbanda'],
    'deleting a team: its name and leader leave the department in the same write, and its waiting request goes too');
  await finish(s);

  /* ---------- putting a team on a date in a draft month, and taking it off ---------- */
  s = await session('linda.pillay@example.com', seedDocs());
  await s.go('rosters'); await s.page.waitForSelector('.ro-bar');
  await s.page.evaluate(() => Store.backfillAssignmentState()); await s.settle();
  const sv = await s.page.evaluate(() => { const today = RosterCore.churchDay(Date.now()); const x = Store.list('services').filter(v => v.date > today).sort((a, b) => a.date < b.date ? 1 : -1)[0]; return { id: x.id, ym: x.date.slice(0, 7) }; });
  await s.page.evaluate(ym => Store.setRosterMonth(ym, 'draft'), sv.ym); await s.settle();
  const before = Object.keys(await s.docsNow()).filter(k => k.startsWith('messages/')).length;
  const on = await s.page.evaluate(id => Store.putLineupOn('gbanda', id).then(r => ({ n: r.added.length, ids: r.added.map(a => a.id), out: r.plan.out.length }), e => ({ err: e.message })), sv.id);
  await s.settle(); docs = await s.docsNow();
  const put = (on.ids || []).map(id => docs['assignments/' + id]);
  check(on.n > 0 && put.every(a => a && a.lineupId === 'gbanda' && a.state === 'draft' && a.periodId === sv.ym && a.teamId === 'worship' && a.status === 'pending') && Object.keys(docs).filter(k => k.startsWith('messages/')).length === before,
    'putLineupOn in a draft month: the team’s scheduled positions are drafts with their month and department, marked with the team; nobody is told (test 30; ' + (on.n || on.err) + ')');
  const other = await s.page.evaluate(id => Store.put('assignments', { serviceId: id, positionId: 'sound', personId: 'p08', status: 'pending', source: 'manual' }).id, sv.id); await s.settle();
  const off = await s.page.evaluate(id => Store.takeLineupOff('gbanda', id).then(t => t.length), sv.id); await s.settle(); docs = await s.docsNow();
  check(off === on.n && (on.ids || []).every(id => !docs['assignments/' + id]) && !!docs['assignments/' + other], 'takeLineupOff removes only that team’s scheduled positions at that service (test 31)');
  await finish(s);

  /* ---------- asking to join a team, and the answer ---------- */
  s = await session('ayanda.nkosi@example.com', seedDocs());   // Ayanda sings in Band A; asks to join Band B too
  await s.go('me'); await s.page.waitForTimeout(300);
  const asked = await s.page.evaluate(() => Store.askLineup('vocals', 'gbandb', 'I can sing on the 5pm Sundays').then(o => o.id));
  await s.settle(); docs = await s.docsNow();
  check(docs['serveOffers/' + asked] && docs['serveOffers/' + asked].kind === 'team' && docs['serveOffers/' + asked].leadId === 'p21' && docs['serveOffers/' + asked].teamId === 'worship' && docs['serveOffers/' + asked].status === 'waiting',
    'asking to join a team: the request names the team’s leader (from the department), as the rules insist (test 66)');
  const fresh = await s.page.evaluate(() => Store.askLineup('vocals', '', '', ['p24', 'p17', 'p22']).then(o => o.id)); await s.settle(); docs = await s.docsNow();
  check(docs['serveOffers/' + fresh].lineupId === '' && docs['serveOffers/' + fresh].leadId === '' && docs['serveOffers/' + fresh].withIds.join() === 'p24,p17', 'asking to form a new team: the people tapped, never the asker themselves');
  const seed2 = Object.assign(seedDocs(), { ['serveOffers/' + asked]: docs['serveOffers/' + asked] });
  await finish(s);
  // the team's own leader (Thabo) reads the request and is told; he does not answer it
  s = await session('thabo.nkosi@example.com', seed2);
  check(await wait(s, id => Store.list('serveOffers').some(o => o.id === id), asked), 'the team’s own leader receives the request (asks for the ones that name them)');
  check(await wait(s, () => Store.list('messages').some(m => m.about === 'teamAsk' && /Ayanda/.test(m.body))), '…and sees "Ayanda N. asks to join Band B" in Messages');
  check(await s.page.evaluate(id => Store.answerLineupAsk(id, 'add').then(() => false, () => true), asked), '…but can’t answer it (only the church office or the department’s leaders)');
  await finish(s);
  s = await session('linda.pillay@example.com', seed2);
  await s.go('rosters'); await s.page.waitForSelector('.ro-bar');
  await s.page.evaluate(() => Store.answerLineupAsk('so2', 'notnow', 'We’re full this term')); await s.settle(); docs = await s.docsNow();
  check(docs['serveOffers/so2'].status === 'declined' && docs['serveOffers/so2'].reply === 'We’re full this term', 'Not now: the request is kept, declined, with the reply');
  await s.page.evaluate(id => Store.answerLineupAsk(id, 'add'), asked); await s.settle(); docs = await s.docsNow();
  check(docs['groups/gbandb'].memberIds.includes('p22') && docs['groups/gbandb'].seats.some(x => x.id === 'p22' && x.p === 'vocals' && x.n === 'Ayanda N.') && !docs['serveOffers/' + asked], 'Add to the team: the person in their position, and the request gone, in one write');
  await finish(s);

  /* ---------- a department's leader reads their teams with the two-part question, and sets up a team with people on its list ---------- */
  const lead = seedDocs();
  Object.assign(lead['teams/worship'], { rosteredBy: 'leaders', leaderIds: ['p14'] });
  lead['rosterConfig/leaders'] = { by: { worship: 'p14' }, lastTeam: 'worship' };
  lead['teamPools/worship'] = { ids: ['p02', 'p03', 'p06', 'p15', 'p17', 'p21', 'p22', 'p24'], people: [], skills: [], away: [], groups: [] };
  s = await session('tim.jacobs@example.com', lead);
  check(await wait(s, () => ['gbanda', 'gbandb'].every(id => !!Store.get('groups', id))), 'a department’s leader receives its teams (kind and department both named)');
  const ok1 = await s.page.evaluate(() => Store.saveLineup({ teamId: 'worship', name: 'Youth band', seats: [{ id: 'p17', p: 'vocals' }, { id: 'p06', p: 'vocals' }] }).then(() => true, () => false)); await s.settle();
  docs = await s.docsNow();
  check(ok1 && Object.values(docs).some(d => d && d.kind === 'lineup' && d.name === 'Youth band') && Object.values(docs['teams/worship'].lineupNames).includes('Youth band'), '…and sets up a team with people on the department’s list, with its name (no version history refuses it)');
  const ok2 = await s.page.evaluate(() => Store.saveLineup({ teamId: 'worship', name: 'Outsiders', seats: [{ id: 'p26', p: 'keys' }] }).then(() => true, () => false)); await s.settle();
  check(!ok2 && !Object.values(await s.docsNow()).some(d => d && d.name === 'Outsiders'), '…but not with someone who doesn’t serve in it');
  s.errs.length = 0; await s.page.evaluate(() => { window.__fake.denied.length = 0; });   // that refusal was the point
  await finish(s);

  /* ---------- nothing on today's screens shows a team as Serving together or Keep apart (test 3) ---------- */
  s = await session('linda.pillay@example.com', seedDocs());
  await s.go('rosters/together'); await s.page.waitForTimeout(500);
  const together = await s.page.textContent('#app');
  check(/Naidoo family/.test(together) && !/Band A|Band B/.test(together), 'Serving together lists families and friends, never a team');
  await s.go('people/p03'); await s.page.waitForTimeout(500);
  check(!/Band A|Serves together with Clare|Kept apart from Clare/.test(await s.page.textContent('#app')), 'a person’s page shows no team as serving together or kept apart');
  await finish(s);
  s = await session('pieter.vanwyk@example.com', seedDocs());
  await s.go('me'); await s.page.waitForTimeout(500);
  check(!/Band A/.test(await s.page.textContent('#app')), 'Me shows no team yet (its screens come in the next step)');
  await finish(s);
};
