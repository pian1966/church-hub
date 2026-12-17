/* Church & Trellis – browser test, part: teams (people who serve together within a department), the data layer (step T2;
 * docs/architecture/handover/teams-design.md section 10, the S tests and test 3). What Store saves for a team, in one write with its
 * department's names; putting a team on a date; asking to join; who is taken out when they leave. Nothing on today's screens shows a team.
 * Who may do what is tested in tests/rules-rostering.mjs. One part of tests/app.test.js: node tests/app.test.js (or PARTS=teams). */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session, browser, BASE } = ctx;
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

  /* ---------- saves to one department run one after the other (T2b, F1): no save puts back a name another took away ----------
   * Run in the browser, in live mode and in the demo: (c) two new teams started together both keep their names; (a) the last person in two
   * teams of one department leaves: both teams, both names and both leaders go; (b) someone who leads two teams leaves: neither names them. */
  const oneAfterOther = async () => {
    const mk = (name, seats, leaderId) => Store.saveLineup({ teamId: 'worship', name: name, seats: seats, leaderId: leaderId || '', times: ['09:30'] }).then(g => g.id);
    const c = await Promise.all([mk('Choir', [{ id: 'p17', p: 'vocals' }]), mk('Youth band', [{ id: 'p06', p: 'vocals' }])]);
    const a = [await mk('Solo 1', [{ id: 'p26', p: 'keys' }], 'p26'), await mk('Solo 2', [{ id: 'p26', p: 'keys' }], 'p26')];
    const b = [await mk('Duo 1', [{ id: 'p18', p: 'vocals' }, { id: 'p09', p: 'keys' }], 'p18'), await mk('Duo 2', [{ id: 'p18', p: 'vocals' }, { id: 'p10', p: 'keys' }], 'p18')];
    const t0 = Store.get('teams', 'worship');
    const made = [...c, ...a, ...b].every(id => !!t0.lineupNames[id]) && t0.lineupLeads[a[0]] === 'p26' && t0.lineupLeads[a[1]] === 'p26' && t0.lineupLeads[b[0]] === 'p18' && t0.lineupLeads[b[1]] === 'p18';
    await Promise.all([Store.groupsWithout('p26'), Store.groupsWithout('p18')]);
    const t = Store.get('teams', 'worship'), g = id => Store.get('groups', id);
    return { c, a, b, made,
      phone: { c: c.every(id => !!t.lineupNames[id]),
        a: a.every(id => !g(id) && !(id in t.lineupNames) && !(id in (t.lineupLeads || {}))),
        b: b.every(id => g(id) && g(id).leaderId === '' && !g(id).memberIds.includes('p18') && !(id in (t.lineupLeads || {})) && t.lineupNames[id]) } };
  };
  s = await session('linda.pillay@example.com', seedDocs());
  await s.go('rosters'); await s.page.waitForSelector('.ro-bar');
  let r1 = await s.page.evaluate(oneAfterOther); await s.settle(); docs = await s.docsNow();
  const dw = docs['teams/worship'];
  check(r1.made && r1.phone.c && r1.c.every(id => !!dw.lineupNames[id] && !!docs['groups/' + id]), 'two teams of one department saved at the same moment: both names are on the department, on the database and on the phone (T2b F1, c)');
  check(r1.phone.a && r1.a.every(id => !docs['groups/' + id] && !(id in dw.lineupNames) && !(id in (dw.lineupLeads || {}))), 'the last person in two teams of one department leaves: both teams go, with both names and both leaders, on the database and on the phone (F1, a)');
  check(r1.phone.b && r1.b.every(id => docs['groups/' + id] && docs['groups/' + id].leaderId === '' && !(id in (dw.lineupLeads || {})) && !!dw.lineupNames[id]), 'someone who leads two teams of one department leaves: neither team names them, nor its department’s lineupLeads (F1, b)');
  await finish(s);
  {
    const context = await browser.newContext({ serviceWorkers: 'block' }), page = await context.newPage(), errs = [];
    page.on('pageerror', e => errs.push(e.message));
    await page.route(u => !u.href.startsWith('http://127.0.0.1'), x => x.abort());
    await page.goto(BASE + '?demo'); await page.selectOption('#si-any', 'p01'); await page.click('[data-act="hub:signinany"]'); await page.waitForTimeout(200);
    r1 = await page.evaluate(oneAfterOther);
    check(r1.made && r1.phone.c && r1.phone.a && r1.phone.b && !errs.length, 'the demo: the same three, one after the other (F1, a, b and c)' + (errs.length ? ': ' + errs[0] : ''));
    await context.close();
  }

  /* ---------- people who leave one team at the same moment (T3d, G1): each removal starts from the team the earlier one left ----------
   * Called in a loop, as Import's "remove the people brought in" does. In live mode and in the demo: (a) two of Band A's four, one its
   * leader; (b) every member of a team; (c) one person leaves two teams of one department while another leaves one of them; (d) one record
   * merged into another while a third person leaves the same team. */
  const leaveTogether = async () => {
    const mk = (name, seats, leaderId) => Store.saveLineup({ teamId: 'worship', name: name, seats: seats, leaderId: leaderId || '', times: ['09:30'] }).then(g => g.id);
    const t = () => Store.get('teams', 'worship'), g = id => Store.get('groups', id);
    const out = (id, p) => !g(id).memberIds.includes(p) && !g(id).seats.some(x => x.id === p);
    const together = (ids, keep) => { const ps = []; ids.forEach(id => ps.push(keep && keep[id] ? Store.groupsWithout(id, keep[id]) : Store.groupsWithout(id))); return Promise.all(ps); };
    await Store.saveLineup(Object.assign({}, g('gbanda'), { leaderId: 'p22' }));
    const led = t().lineupLeads.gbanda === 'p22';
    await together(['p22', 'p24']);
    const a = led && !!g('gbanda') && out('gbanda', 'p22') && out('gbanda', 'p24') && g('gbanda').memberIds.join() === 'p15,p03' && g('gbanda').leaderId === '' && !('gbanda' in (t().lineupLeads || {}));
    const four = await mk('Four', [{ id: 'p09', p: 'keys' }, { id: 'p10', p: 'guitar' }, { id: 'p11', p: 'vocals' }, { id: 'p12', p: 'vocals' }], 'p10');
    const fourMade = t().lineupLeads[four] === 'p10' && !!t().lineupNames[four];
    await together(['p09', 'p10', 'p11', 'p12']);
    const b = fourMade && !g(four) && !(four in t().lineupNames) && !(four in (t().lineupLeads || {}));
    const trio = await mk('Trio', [{ id: 'p26', p: 'keys' }, { id: 'p18', p: 'vocals' }, { id: 'p08', p: 'guitar' }]), pair = await mk('Pair', [{ id: 'p26', p: 'keys' }, { id: 'p19', p: 'vocals' }]);
    await together(['p26', 'p18']);
    const c = !!g(trio) && g(trio).memberIds.join() === 'p08' && !!g(pair) && g(pair).memberIds.join() === 'p19' && !!t().lineupNames[trio] && !!t().lineupNames[pair];
    const mg = await mk('Merge', [{ id: 'p01', p: 'keys' }, { id: 'p05', p: 'vocals' }, { id: 'p07', p: 'guitar' }], 'p05');
    await together(['p05', 'p07'], { p05: 'p25' });
    const d = !!g(mg) && g(mg).memberIds.join() === 'p01,p25' && g(mg).seats.some(x => x.id === 'p25' && x.p === 'vocals') && out(mg, 'p05') && out(mg, 'p07') && g(mg).leaderId === 'p25' && t().lineupLeads[mg] === 'p25';
    return { a, b, c, d, four, trio, pair, mg };
  };
  s = await session('linda.pillay@example.com', seedDocs());
  await s.go('rosters'); await s.page.waitForSelector('.ro-bar');
  let g1 = await s.page.evaluate(leaveTogether); await s.settle(); docs = await s.docsNow();
  const dg = docs['teams/worship'], gd = id => docs['groups/' + id];
  check(g1.a && gd('gbanda').memberIds.join() === 'p15,p03' && !gd('gbanda').seats.some(x => x.id === 'p22' || x.id === 'p24') && gd('gbanda').leaderId === '' && !('gbanda' in (dg.lineupLeads || {})),
    'two of a team’s four leave at the same moment, one its leader: neither is in the team, it has no leader, and its department no longer names them, on the database and on the phone (T3d G1, a)');
  check(g1.b && !gd(g1.four) && !(g1.four in dg.lineupNames) && !(g1.four in (dg.lineupLeads || {})), 'every member of a team leaves at the same moment: the team is deleted, and its name and leader leave its department (G1, b)');
  check(g1.c && gd(g1.trio).memberIds.join() === 'p08' && gd(g1.pair).memberIds.join() === 'p19', 'one person leaves two teams while another leaves one of them: all three changes hold (G1, c)');
  check(g1.d && gd(g1.mg).memberIds.join() === 'p01,p25' && gd(g1.mg).leaderId === 'p25' && dg.lineupLeads[g1.mg] === 'p25', 'one record merged into another while a third person leaves the same team: the other record has the seat, and the leaver is out (G1, d)');
  await finish(s);
  {
    const context = await browser.newContext({ serviceWorkers: 'block' }), page = await context.newPage(), errs = [];
    page.on('pageerror', e => errs.push(e.message));
    await page.route(u => !u.href.startsWith('http://127.0.0.1'), x => x.abort());
    await page.goto(BASE + '?demo'); await page.selectOption('#si-any', 'p01'); await page.click('[data-act="hub:signinany"]'); await page.waitForTimeout(200);
    g1 = await page.evaluate(leaveTogether);
    check(g1.a && g1.b && g1.c && g1.d && !errs.length, 'the demo: the same four (G1, a, b, c and d; ' + JSON.stringify({ a: g1.a, b: g1.b, c: g1.c, d: g1.d }) + ')' + (errs.length ? ': ' + errs[0] : ''));
    await context.close();
  }

  /* ---------- a department's leader puts a team on a date and one write is refused (T2b, F2): nothing of the team stays ----------
   * Band A has a seat on the sound desk, a position of Tech, which this leader (Worship) may not roster: that one write is refused. */
  const half = seedDocs();
  Object.keys(half).filter(k => k.startsWith('assignments/')).forEach(k => { half[k].state = 'published'; });
  Object.assign(half['teams/worship'], { rosteredBy: 'leaders', leaderIds: ['p14'] });
  Object.assign(half, { 'rosterConfig/main': { draftsOn: true }, 'rosterConfig/leaders': { by: { worship: 'p14' }, lastTeam: 'worship' }, 'rosterPeriods/2031-01': { state: 'draft', teams: {} },
    'services/svJan': { date: '2031-01-05', time: '09:30', name: 'Morning service' },
    'teamPools/worship': { ids: ['p02', 'p03', 'p06', 'p08', 'p15', 'p17', 'p21', 'p22', 'p24'], people: [], skills: [], away: [], groups: [] } });
  half['groups/gbanda'] = Object.assign({}, half['groups/gbanda'], { seats: half['groups/gbanda'].seats.concat([{ id: 'p08', p: 'sound', n: 'Sam' }]), memberIds: half['groups/gbanda'].memberIds.concat(['p08']) });
  const listOf = c => Object.keys(half).filter(k => k.startsWith(c + '/')).map(k => Object.assign({ id: k.slice(c.length + 1) }, half[k]));
  const engine = { people: listOf('people'), positions: listOf('positions'), skills: listOf('skills'), services: listOf('services'), assignments: [], groups: [Object.assign({ id: 'gbanda' }, half['groups/gbanda'])], away: [], specialSlots: [], noCommunion: [] };
  s = await session('tim.jacobs@example.com', half);
  check(await wait(s, () => !!Store.get('groups', 'gbanda') && !!Store.get('rosterPeriods', '2031-01')), 'a department’s leader holds the team and the draft month');
  const f2 = await s.page.evaluate(d => Store.putLineupOn('gbanda', 'svJan', d).then(r => ({ ok: r.added.length }), e => ({ err: e.message, left: e.left })), engine);
  await s.settle(); docs = await s.docsNow();
  const stayed = Object.keys(docs).filter(k => k.startsWith('assignments/') && docs[k] && docs[k].serviceId === 'svJan');
  check(f2.err && /none of it was/.test(f2.err) && (f2.left || []).length === 0 && stayed.length === 0 && (await s.page.evaluate(() => Store.list('assignments').filter(a => a.serviceId === 'svJan').length)) === 0,
    'one of a leader’s writes for a team is refused: the ones already saved are taken off again, nothing of the team stays on that service, and it says so plainly (T2b F2; ' + JSON.stringify(f2) + ')');
  s.errs.length = 0; await s.page.evaluate(() => { window.__fake.denied.length = 0; });   // that refusal was the point
  await finish(s);

  /* ---------- …and taking them off is refused too (T3d, G2): the ones left on are listed once on this phone ----------
   * The month is published the moment the first refusal lands (leaders may not change a published month here), so the take-offs are refused. */
  s = await session('tim.jacobs@example.com', half);
  check(await wait(s, () => !!Store.get('groups', 'gbanda') && !!Store.get('rosterPeriods', '2031-01')), 'a department’s leader holds the team and the draft month (G2)');
  await s.page.evaluate(() => { const d = window.__fake.denied, push = d.push.bind(d); d.push = function (w) { window.__fake.docs['rosterPeriods/2031-01'].state = 'published'; return push(w); }; });
  const g2 = await s.page.evaluate(d => Store.putLineupOn('gbanda', 'svJan', d).then(r => ({ ok: r.added.length }), e => ({ err: e.message, left: e.left || [] })), engine);
  await s.settle(); docs = await s.docsNow();
  const onDb = Object.keys(docs).filter(k => k.startsWith('assignments/') && docs[k] && docs[k].serviceId === 'svJan').map(k => k.slice(12)).sort();
  const onPhone = await s.page.evaluate(() => Store.list('assignments').filter(a => a.serviceId === 'svJan').map(a => a.id));
  check(g2.err && new RegExp(' ' + g2.left.length + ' of them couldn’t be taken off again').test(g2.err) && g2.left.length > 0 && g2.left.slice().sort().join() === onDb.join()
    && onPhone.length === onDb.length && onDb.every(id => onPhone.filter(x => x === id).length === 1),
    'taking the team off is refused too: the message says how many are still on, e.left names exactly those on the database, and this phone lists each of them once (T3d G2; ' + JSON.stringify({ err: g2.err, left: g2.left.length, db: onDb.length, phone: onPhone.length }) + ')');
  s.errs.length = 0; await s.page.evaluate(() => { window.__fake.denied.length = 0; });   // those refusals were the point
  await finish(s);

  /* ---------- answering a request filed under another department is refused (T2b, F3) ---------- */
  const wrong = seedDocs();
  wrong['serveOffers/soWrong'] = { personId: 'p11', positionId: 'tea', teamId: 'hosp', kind: 'team', lineupId: 'gbanda', leadId: '', note: '', status: 'waiting', frequency: '', times: [], createdAt: 'x' };
  s = await session('linda.pillay@example.com', wrong);
  await s.go('rosters'); await s.page.waitForSelector('.ro-bar');
  check(await wait(s, () => !!Store.get('serveOffers', 'soWrong')), 'the office holds a request whose department is not its team’s');
  const f3 = await s.page.evaluate(() => Store.answerLineupAsk('soWrong', 'add').then(() => 'added', e => e.message)); await s.settle(); docs = await s.docsNow();
  check(f3 === 'That didn’t work – please try again' && !docs['groups/gbanda'].memberIds.includes('p11') && !!docs['serveOffers/soWrong'], '…Add to the team is refused, and the team and the request stay as they were (T2b F3)');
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
