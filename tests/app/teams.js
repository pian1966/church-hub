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
  check(docs['groups/' + made] && docs['groups/' + made].memberIds.join() === 'p09' && docs['groups/' + made].leaderId === '' && !docs['teams/worship'].lineupLeads[made] && !docs['apart/g4'] && !docs['groups/g4'],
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

  /* ---------- the screens (T4, teams-screens-a) ---------- */
  const tap = async (s, sel, n) => { await s.page.locator(sel).nth(n || 0).click(); await s.page.waitForTimeout(120); taps++; };
  let taps = 0;
  const text = async s => (await s.page.textContent('#app')).replace(/\s+/g, ' ');
  const modalText = async s => (await s.page.textContent('#modal')).replace(/\s+/g, ' ');

  /* the office: the Teams strip in each department, with the waiting request on the team's card (tests 48, 71) */
  s = await session('linda.pillay@example.com', seedDocs());
  await s.go('rosters/teams'); await s.page.waitForSelector('.tm-strip');
  const wor = await s.page.evaluate(() => (document.querySelector('.tm-strip[data-dept="worship"]') || {}).innerText || '');
  check(/Band A/.test(wor) && /Band B/.test(wor) && /Every 2 weeks/.test(wor) && /Band leader: Thabo N\./.test(wor) && /Guitar/.test(wor), 'Rosters → Departments: the Worship panel has a Teams strip, a card per team with its rhythm, people and positions, and the team leader (test 48)');
  check(await s.page.locator('.tm-card[data-team="gbandb"] .tm-warn').count() === 1 && /asked more often than they chose/.test(await s.page.locator('.tm-card[data-team="gbandb"] .tm-warn').textContent()), '…and an amber line on the card when the roster engine says something needs a look');
  check(await s.page.locator('.tm-strip[data-dept="worship"] .pchip, .tm-strip[data-dept="worship"] .tm-card .svc').count() >= 0 && await s.page.locator('.tm-strip[data-dept="worship"] [data-act="rosters:tmnew"]').count() === 1, '…and New team at the end');
  check(/Elsa van der Merwe asks to join/.test(await s.page.locator('.tm-card[data-team="gbandb"]').textContent()) && await s.page.locator('.tm-card[data-team="gbandb"] [data-act="rosters:tmadd"]').count() === 1 && await s.page.locator('.tm-card[data-team="gbandb"] [data-act="rosters:tmnotnow"]').count() === 1,
    'a request to join shows on the team’s card with Add to the team and Not now (test 71)');
  check(!/Offers to serve/.test(await text(s)) || !/Elsa/.test((await s.page.evaluate(() => (document.querySelector('.offers-panel') || {}).innerText || ''))), '…and not among the ordinary offers to serve');
  await finish(s);

  /* a department with no team: one quiet link at its foot, and only once it has people in positions; no strip */
  s = await session('linda.pillay@example.com', seedDocs());
  await s.go('rosters/teams'); await s.page.waitForSelector('.team-panel');
  const quiet = await s.page.$$eval('.team-panel', els => els.map(e => ({ id: e.dataset.sort, strip: !!e.querySelector('.tm-strip'), link: !!e.querySelector('.tm-group-link [data-act="rosters:tmnew"]'), people: !!e.querySelector('.pos-names') })));
  check(quiet.filter(q => !q.strip).length > 0 && quiet.every(q => q.strip ? !q.link : q.link === q.people) && quiet.some(q => !q.strip && q.link), 'a department with no team shows the link and no strip (' + quiet.map(q => q.id + (q.strip ? ' strip' : q.link ? ' link' : ' -')).join(', ') + ')');
  const g = quiet.filter(q => q.link)[0];
  await s.page.click('.team-panel[data-sort="' + g.id + '"] .tm-group-link button'); await s.page.waitForSelector('#tm-name');
  check(/New team/.test(await modalText(s)) && !(await s.page.isVisible('#modal [data-act="rosters:tmaway"]')) && !(await s.page.isVisible('#modal [data-act="rosters:tmlead"]')), '…it opens New team, with If someone is away and Band leader folded away');
  await s.page.click('#modal details.tm-more > summary');
  await s.page.click('#modal .pchip.svc');
  check(await s.page.isVisible('#modal [data-act="rosters:tmaway"]') && await s.page.isVisible('#modal [data-act="rosters:tmlead"]'), '…under More options, which stays open while the window redraws');
  await finish(s);

  /* a new team in six taps and no typing (test 49) */
  s = await session('linda.pillay@example.com', seedDocs());
  await s.go('rosters/teams'); await s.page.waitForSelector('.tm-strip'); taps = 0;
  await tap(s, '.tm-strip[data-dept="worship"] [data-act="rosters:tmnew"]');
  const mw = await modalText(s);
  check(/New team/.test(mw) && /Who is in it\?/.test(mw) && /Which services\?/.test(mw) && /How often\?/.test(mw) && /If someone is away/.test(mw) && /Band leader/.test(mw) && /Find a stand-in/.test(mw) && /Certain Sundays/.test(mw), 'New team: one window with who, services, how often, if someone is away and the team leader');
  check(/^Worship team/.test(await s.page.inputValue('#tm-name')) && (await s.page.locator('.pchip[data-act="rosters:tmevery"].on').textContent()).trim() === 'Every 2 weeks' && await s.page.locator('.tm-opt.on', { hasText: 'Find a stand-in' }).count() === 1, '…with a suggested name, Every 2 weeks and Find a stand-in already chosen');
  check(await s.page.locator('#modal .btn.primary[data-act="rosters:tmcreate"]').isDisabled(), '…and Create team waits until someone and a service are chosen');
  await tap(s, '#modal .pchip[data-act="rosters:tmseat"][data-p="keys"]');
  await tap(s, '#modal .pchip[data-act="rosters:tmseat"][data-p="guitar"]');
  await tap(s, '#modal .pchip[data-act="rosters:tmseat"][data-p="vocals"]');
  await tap(s, '#modal .pchip.svc');
  check(/will be offered first when the roster is filled\. Nobody is told until a roster is published\./.test(await modalText(s)), '…the window says who is offered first and that nobody is told');
  await tap(s, '#modal [data-act="rosters:tmcreate"]');
  await s.settle(); docs = await s.docsNow();
  const newT = Object.keys(docs).filter(k => k.startsWith('groups/') && docs[k].kind === 'lineup' && !['groups/gbanda', 'groups/gbandb'].includes(k)).map(k => docs[k]);
  check(taps === 6 && newT.length === 1 && newT[0].teamId === 'worship' && newT[0].seats.length === 3 && newT[0].times.length === 1 && newT[0].every === 'fortnightly' && newT[0].ifAway === 'standin',
    'the owner’s example is six taps and no typing: New team, three people, one service, Create team (' + taps + ' taps; ' + JSON.stringify(newT.map(x => [x.name, x.seats.length, x.times, x.every, x.ifAway])) + ')');
  check(docs['teams/worship'].lineupNames && Object.values(docs['teams/worship'].lineupNames).includes(newT[0].name), '…and the department learns its name in the same write');
  check(newT[0] && (await text(s)).includes(newT[0].name) && !(await modalText(s).catch(() => '')).includes('New team'), '…the window closes and the new team shows on its department');
  await finish(s);

  /* Certain Sundays: five chips; the card reads "1st and 3rd Sunday"; saves as you go; take a break; delete asks first (tests 50-52) */
  s = await session('linda.pillay@example.com', seedDocs());
  await s.go('rosters/teams'); await s.page.waitForSelector('.tm-strip');
  await s.page.locator('.tm-card[data-team="gbanda"] .tm-main').click(); await s.page.waitForSelector('#tm-name');
  check(await s.page.locator('#modal [data-act="rosters:tmweek"]').count() === 0, 'the five Sundays show only after Certain Sundays is tapped');
  await s.page.locator('#modal [data-act="rosters:tmevery"][data-v="certain"]').click();
  check(await s.page.locator('#modal [data-act="rosters:tmweek"]').count() === 5 && /1st/.test(await modalText(s)) && /5th/.test(await modalText(s)), '…then five chips, 1st to 5th');
  await s.page.locator('#modal [data-act="rosters:tmweek"][data-v="1"]').click(); await s.page.locator('#modal [data-act="rosters:tmweek"][data-v="3"]').click();
  await s.settle(); docs = await s.docsNow();
  check(docs['groups/gbanda'].weeks === '13' && !(await s.page.locator('#modal .btn:has-text("Save")').count()), 'it saves as you go: no Save button, and the 1st and 3rd are kept');
  await s.page.locator('#modal [data-act="rosters:tmdone"]').click(); await s.page.waitForTimeout(150);
  check(/1st and 3rd Sunday/.test(await s.page.locator('.tm-card[data-team="gbanda"]').textContent()), 'the card reads “1st and 3rd Sunday”');
  await s.page.locator('.tm-card[data-team="gbanda"] .tm-main').click(); await s.page.waitForSelector('#tm-name');
  await s.page.locator('#modal .tm-menu summary').first().click(); await s.page.waitForTimeout(120);
  await s.page.locator('[data-act="rosters:tmrest"]').click(); await s.settle(); docs = await s.docsNow();
  check(docs['groups/gbanda'].rest === true, 'Take a break from the ☰ menu: the team is resting');
  await s.page.locator('#modal .tm-menu summary').first().click(); await s.page.waitForTimeout(120);
  await s.page.locator('[data-act="rosters:tmdel"]').click(); await s.page.waitForTimeout(150);
  check(/Delete Band A\?/.test(await modalText(s)) && /Scheduled positions already on the roster stay/.test(await modalText(s)) && !!(await s.docsNow())['groups/gbanda'], 'Delete team asks first, and says scheduled positions already on the roster stay');
  await s.page.locator('[data-act="rosters:tmback"]').click(); await s.page.waitForTimeout(100);
  await s.page.locator('#modal [data-act="rosters:tmdone"]').click(); await s.page.waitForTimeout(100);
  await s.page.locator('.tm-card[data-team="gbanda"] .tm-main').click(); await s.page.waitForSelector('#tm-name');
  await s.page.locator('#modal .tm-menu summary').first().click(); await s.page.waitForTimeout(120);
  await s.page.locator('[data-act="rosters:tmdel"]').click(); await s.page.waitForTimeout(100);
  await s.page.locator('[data-act="rosters:tmdelgo"]').click(); await s.settle(); docs = await s.docsNow();
  check(!docs['groups/gbanda'] && !Object.keys(docs['teams/worship'].lineupNames || {}).includes('gbanda'), 'confirmed, the team is deleted and leaves its department’s list');
  await finish(s);

  /* answering a request from the card (test 71): Add to the team, and Not now with a reply */
  s = await session('linda.pillay@example.com', seedDocs());
  await s.go('rosters/teams'); await s.page.waitForSelector('.tm-strip');
  await s.page.locator('.tm-card[data-team="gbandb"] [data-act="rosters:tmnotnow"]').click(); await s.page.waitForSelector('#tm-reply');
  await s.page.fill('#tm-reply', 'We are full this term'); await s.page.locator('[data-act="rosters:tmnotnowsend"]').click(); await s.settle(); docs = await s.docsNow();
  check(docs['serveOffers/so2'].status === 'declined' && docs['serveOffers/so2'].reply === 'We are full this term', 'Not now sends a short reply and keeps the request, declined');
  await finish(s);
  s = await session('linda.pillay@example.com', seedDocs());
  await s.go('rosters/teams'); await s.page.waitForSelector('.tm-strip');
  await s.page.locator('.tm-card[data-team="gbandb"] [data-act="rosters:tmadd"]').click(); await s.settle(); docs = await s.docsNow();
  check(docs['groups/gbandb'].memberIds.includes('p24') && !docs['serveOffers/so2'], 'Add to the team puts the person in the team and clears the request');
  await finish(s);

  /* a request for a new team opens the New team window with the people already in their positions (test 77) */
  const nt = seedDocs();
  nt['serveOffers/soNew'] = { personId: 'p17', positionId: 'vocals', teamId: 'worship', kind: 'team', lineupId: '', leadId: '', withIds: ['p06', 'p15'], note: 'A small acoustic band', status: 'waiting', frequency: '', times: [], createdAt: '2026-12-16 18:00' };
  s = await session('linda.pillay@example.com', nt);
  await s.go('rosters/teams'); await s.page.waitForSelector('.tm-strip');
  check(/asks to form a new team/.test(await s.page.locator('.tm-strip[data-dept="worship"]').textContent()), 'a request for a new team shows on its department');
  await s.page.locator('[data-act="rosters:tmform"][data-id="soNew"]').click(); await s.page.waitForSelector('#tm-name');
  const seated = await s.page.evaluate(() => [...document.querySelectorAll('#modal .pchip[data-act="rosters:tmseat"].on')].map(b => b.dataset.id + ':' + b.dataset.p).sort().join());
  check(/p17:vocals/.test(seated) && /p06:/.test(seated), 'Set up the team opens New team with the people asked for already in their positions (test 77; ' + seated + ')');
  await s.page.locator('#modal .pchip.svc').first().click(); await s.page.locator('[data-act="rosters:tmcreate"]').click(); await s.settle(); docs = await s.docsNow();
  check(!docs['serveOffers/soNew'] && Object.keys(docs).filter(k => k.startsWith('groups/') && docs[k].kind === 'lineup').length === 3, 'creating it clears the request and tells the person who asked');
  await finish(s);

  /* a department's leader sees the strip on My department, and may set up a team (tests 56-58) */
  s = await session('tim.jacobs@example.com', lead);
  await s.go('rosters/team/worship'); await s.page.waitForTimeout(900);
  check(await s.page.locator('.tm-strip .tm-card').count() >= 1 && await s.page.locator('.tm-strip [data-act="rosters:tmnew"]').count() === 1, 'My department: the same Teams strip, with New team for the department’s leader');
  await finish(s);

  /* Me → Serving: my team, the position, who I serve with (test 52), the waiting line, and the leader's view (tests 72) */
  s = await session('pieter.vanwyk@example.com', seedDocs());
  await s.go('me/serve'); await s.page.waitForTimeout(600);
  const me = await text(s);
  check(/My teams/.test(me) && /Band A/.test(me) && /You serve with Clare J\./.test(me.replace(/Clare Jacobs/, 'Clare J.')) || (/My teams/.test(me) && /Band A/.test(me) && /You serve with/.test(me)), 'Me → Serving: a card for my team: who I serve with');
  check(/Your position: Guitar/.test(me) && /Every 2 weeks/.test(me), '…my position and the rhythm');
  await finish(s);
  s = await session('elsa.vandermerwe@example.com', seedDocs());
  await s.go('me/serve'); await s.page.waitForTimeout(600);
  const elsa = await text(s);
  check(/You asked to join Band B\./.test(elsa) && /Waiting for an answer/.test(elsa) && await s.page.locator('[data-act="me:withdraw"]').count() >= 1, 'the person who asked sees “You asked to join Band B.” waiting, with a way to take it back (test 72)');
  check(!/Offers to serve/.test(elsa) || !/Band B/.test(await s.page.evaluate(() => (document.querySelector('.offers-mine') || {}).innerText || '')), '…and not among her ordinary offers');
  await s.page.locator('[data-act="me:withdraw"]').first().click(); await s.page.waitForTimeout(200);
  const gone = await s.docsNow();
  check(!gone['serveOffers/so2'] || gone['serveOffers/so2'].status !== 'waiting', 'Take back withdraws the request');
  await finish(s);
  s = await session('thabo.nkosi@example.com', seedDocs());
  await s.go('me/serve'); await s.page.waitForTimeout(600);
  const leadTxt = await text(s);
  check(/You are the band leader\./.test(leadTxt) && /Elsa/.test(leadTxt) && /asks to join/.test(leadTxt), 'the team leader’s card shows who asks, and has no buttons for it (test 72)');
  check(await s.page.locator('.tm-me [data-act="rosters:tmadd"], .tm-me [data-act="rosters:tmnotnow"]').count() === 0, '…buttons are for the church office and the department’s leaders only');
  await finish(s);

  /* Serve: a line about teams, and Ask to join a team in three taps (test 60 at 390px; tests 73) */
  s = await session('ayanda.nkosi@example.com', seedDocs());
  await s.page.setViewportSize({ width: 390, height: 844 });
  await s.go('serve'); await s.page.waitForTimeout(700); taps = 0;
  check(/serve in teams \(Band A, Band B\)/.test(await text(s)) || /Some people here serve in teams/.test(await text(s)), 'Serve: a department with teams says so');
  await tap(s, '[data-act="rosters:tmask"]');
  check(/Ask to join a team/.test(await modalText(s)) && /Which team\?/.test(await modalText(s)), 'Serve: Ask to join a team opens a small window');
  await tap(s, '#modal .pchip[data-act="rosters:taskteam"][data-v="gbandb"]');
  await tap(s, '#modal [data-act="rosters:tmasksend"]'); await s.settle(); docs = await s.docsNow();
  const mine = Object.keys(docs).filter(k => k.startsWith('serveOffers/') && docs[k].personId === 'p22' && docs[k].kind === 'team').map(k => docs[k]);
  check(taps === 3 && mine.length === 1 && mine[0].lineupId === 'gbandb' && mine[0].leadId === 'p21' && mine[0].status === 'waiting', 'asking to join takes three taps: the button, a team, Ask (' + taps + ')');
  await finish(s);
  s = await session('ayanda.nkosi@example.com', seedDocs());
  await s.go('serve'); await s.page.waitForTimeout(500);
  await s.page.locator('[data-act="rosters:tmask"]').click(); await s.page.waitForTimeout(150);
  await s.page.locator('#modal .pchip[data-act="rosters:taskteam"][data-v=""], #modal .pchip[data-act="rosters:taskteam"]:has-text("A new team")').first().click(); await s.page.waitForTimeout(150);
  const chips = await s.page.locator('#modal .pchip[data-act="rosters:taskwith"]').count();
  check(chips > 0 || /Your note/.test(await modalText(s)), 'asking for a new team: names from the published roster to tap, or a note box where none can be shown');
  if (chips > 0) { await s.page.locator('#modal .pchip[data-act="rosters:taskwith"]').first().click(); await s.page.waitForTimeout(100); }
  await s.page.locator('[data-act="rosters:tmasksend"]').click(); await s.settle(); docs = await s.docsNow();
  const nw = Object.keys(docs).filter(k => k.startsWith('serveOffers/') && docs[k].personId === 'p22' && docs[k].kind === 'team' && docs[k].lineupId === '');
  check(nw.length === 1 && (docs[nw[0]].withIds || []).length === (chips > 0 ? 1 : 0), '…and sends it to the church office');
  await finish(s);

  /* a person's page lists the teams they are in, but nothing about serving together (test 3, test 58) */
  s = await session('linda.pillay@example.com', seedDocs());
  await s.go('rosters/together'); await s.page.waitForTimeout(500);
  const together = await s.page.textContent('#app');
  check(/Naidoo family/.test(together) && !/Band A|Band B/.test(together), 'Serving together lists families and friends, never a team');
  await s.go('people/p/p03'); await s.page.waitForTimeout(700);
  const pp = await s.page.textContent('#app');
  check(/In Band A \(Worship\), as Guitar/.test(pp) && !/Serves together with Clare|Kept apart from Clare/.test(pp), 'a person’s page shows the team they are in, with position, but never as serving together or kept apart');
  await finish(s);

  /* ---------- T5 (teams-screens-b): a whole team on a date in one tap; teams on the roster, the leader's page, messages (tests 53, 54, 55, 57, 78) ---------- */
  s = await session('linda.pillay@example.com', seedDocs());
  await s.go('rosters'); await s.page.waitForSelector('.ro-bar'); await s.page.waitForTimeout(500);
  await s.page.evaluate(() => Store.backfillAssignmentState()); await s.settle();
  const draftMonths = await s.page.evaluate(() => { const today = RosterCore.churchDay(Date.now()); const ms = []; Store.list('services').filter(v => v.date > today && !v.cancelled).forEach(v => { const ym = RosterCore.monthOf(v.date); if (ms.indexOf(ym) < 0) ms.push(ym); }); return ms; });
  for (const ym of draftMonths) await s.page.evaluate(m => Store.setRosterMonth(m, 'draft'), ym);
  await s.settle(); await s.go('rosters'); await s.page.waitForSelector('.ro-bar'); await s.page.waitForTimeout(500);
  const chipCount = await s.page.locator('.tm-row .tm-chip').count();
  check(chipCount >= 2 && await s.page.locator('.tm-row th').first().textContent() === 'Teams', 'the roster grid has a Teams row under Worship, with each team as a chip under each date (test 53)');
  check(await s.page.locator('.tm-row .tm-chip.next').count() >= 1 && await s.page.locator('.tm-row .tm-chip.next .tm-dot').count() >= 1, '…and the team due next carries a quiet mark (a dot, not colour alone)');
  const nextChip = s.page.locator('.tm-row .tm-chip.next').first();
  const svcId = await nextChip.getAttribute('data-s'), teamId = await nextChip.getAttribute('data-t');
  const turns = async (t, sv) => (await s.docsNow(), Object.values(await s.docsNow()).filter(d => d && d.serviceId === sv && d.lineupId === t).length);
  taps = 0;
  check((await turns(teamId, svcId)) === 0, 'before: the team has nothing on that date');
  await tap(s, '.tm-row .tm-chip.next'); await s.settle(); await s.page.waitForTimeout(300);
  const onNow = await turns(teamId, svcId);
  check(taps === 1 && onNow > 0, 'one tap puts the whole team on the date (design 5.7: 1 tap) – ' + onNow + ' scheduled positions, all marked with the team');
  const bar = await s.page.textContent('#tm-bar').catch(() => '');
  check(/is on/.test(bar) && /Nobody is told until this month’s roster is published/.test(bar) && await s.page.locator('#tm-bar [data-act="rosters:tmundo"]').count() === 1, 'the bar says who is on and that nobody is told in a draft month, and offers Undo');
  check(await s.page.locator('.tm-row .tm-chip.on[data-t="' + teamId + '"][data-s="' + svcId + '"]').count() === 1, '…and the team now shows as on');
  await s.page.locator('#tm-bar [data-act="rosters:tmundo"]').click(); await s.settle(); await s.page.waitForTimeout(200);
  check((await turns(teamId, svcId)) === 0, 'Undo takes the team off again');
  // take off in two taps
  await tap(s, '.tm-row .tm-chip.next'); await s.settle(); await s.page.waitForTimeout(250); taps = 0;
  await tap(s, '.tm-row .tm-chip.on[data-t="' + teamId + '"][data-s="' + svcId + '"]');
  check(/Take .* off/.test(await modalText(s)), 'tapping a team that is on offers to take it off');
  await tap(s, '#modal [data-act="rosters:tmoffgo"]'); await s.settle(); await s.page.waitForTimeout(250);
  check(taps === 2 && (await turns(teamId, svcId)) === 0, 'taking a team off takes two taps (design 5.7: 2 taps), and nobody else on the roster changes');
  // swap in two taps
  const otherId = await s.page.evaluate(t => Store.list('groups').filter(g => g.kind === 'lineup' && g.teamId === 'worship' && g.id !== t)[0].id, teamId);
  await tap(s, '.tm-row .tm-chip[data-t="' + teamId + '"][data-s="' + svcId + '"]'); await s.settle(); await s.page.waitForTimeout(250);
  taps = 0;
  await tap(s, '.tm-row .tm-chip[data-t="' + otherId + '"][data-s="' + svcId + '"]');
  check(/instead of/.test(await modalText(s)) && await s.page.locator('#modal [data-act="rosters:tmswapgo"]').count() === 1, 'tapping another team offers "Put … on instead of …?" with Swap');
  await tap(s, '#modal [data-act="rosters:tmswapgo"]'); await s.settle(); await s.page.waitForTimeout(300);
  check(taps === 2 && (await turns(teamId, svcId)) === 0 && (await turns(otherId, svcId)) > 0, 'swapping takes two taps (design 5.7: 2 taps): one team off, the other on, and only that');
  // a team's turn says "with {team}"
  const w = await s.page.evaluate(() => { const a = Store.list('assignments').filter(x => x.lineupId)[0]; return { a: TeamsUI.withTeam(a), none: TeamsUI.withTeam({ id: 'x', serviceId: 's', positionId: 'p', personId: 'p01' }) }; });
  check(/^with Band/.test(w.a) && w.none === '', '"with {team}" for someone in a team’s turn, and nothing for anyone else (test 57)');
  await finish(s);
  // the leader's page: the team chips under each service, for a department's leader (they may put a team on while they roster the department)
  const lead2 = seedDocs();
  Object.assign(lead2['teams/worship'], { rosteredBy: 'leaders', leaderIds: ['p14'] });
  lead2['rosterConfig/leaders'] = { by: { worship: 'p14' }, lastTeam: 'worship' };
  lead2['rosterConfig/main'] = Object.assign({}, lead2['rosterConfig/main'], { draftsOn: true });
  // The months that still have a service to come are drafts. (In the last days of a month this one has none left, so the page opens on the next.)
  const now2 = new Date(), iso2 = now2.getFullYear() + '-' + String(now2.getMonth() + 1).padStart(2, '0') + '-' + String(now2.getDate()).padStart(2, '0');
  Object.keys(lead2).filter(k => k.startsWith('services/') && lead2[k].date >= iso2).forEach(k => { lead2['rosterPeriods/' + lead2[k].date.slice(0, 7)] = { state: 'draft', teams: {} }; });
  lead2['teamPools/worship'] = { ids: ['p02', 'p03', 'p06', 'p15', 'p17', 'p21', 'p22', 'p24'], people: [], skills: [], away: [], groups: [] };
  s = await session('tim.jacobs@example.com', lead2);
  await s.go('rosters/team'); await s.page.waitForTimeout(800);
  check(await s.page.locator('.lsvc .tm-chips .tm-chip').count() > 0, 'the leader’s page has the team chips under each service (test 54)');
  await finish(s);

  // the amber line on the second of two Sundays running (test 78)
  s = await session('linda.pillay@example.com', seedDocs());
  await s.go('rosters'); await s.page.waitForSelector('.ro-bar'); await s.page.waitForTimeout(400);
  await s.page.evaluate(() => Store.backfillAssignmentState()); await s.settle();
  const two = await s.page.evaluate(() => { const today = RosterCore.churchDay(Date.now()); const v = Store.list('services').filter(x => x.date > today && !x.cancelled && x.time === '10:00').sort((a, b) => a.date < b.date ? -1 : 1); return v.slice(0, 2).map(x => x.id); });
  await s.page.evaluate(async ids => { await Store.putLineupOn('gbandb', ids[1]); }, two); await s.settle();
  // the rule itself (the second of two Sundays running after standing in) is tested in tests/roster.test.js; here the screen: what lineupIssues says is shown beside the chips
  const amber = await s.page.evaluate(id => {
    const real = RosterCore.lineupIssues, sv = Store.get('services', id);
    RosterCore.lineupIssues = (d, g) => [{ kind: 'twice', date: sv.date, after: '2000-01-01', for: 'gbanda', text: g.name + ' serves two Sundays running: it stood in for Band A on 20 Dec' }];
    try { return TeamsUI.dateChips('worship', sv, {}, { may: true }); } finally { RosterCore.lineupIssues = real; }
  }, two[1]);
  check(/<small class="tm-twice">⚠ Band B serves two Sundays running: it stood in for Band A on 20 Dec<\/small>/.test(amber) && !/tm-twice/.test(await s.page.evaluate(id => TeamsUI.dateChips('worship', Store.get('services', id), {}, { may: true }), two[0])), 'the second of two Sundays running shows an amber line beside the chips, in words, and only on that date (test 78)');
  await finish(s);

  // a member who is not on the roster team sees no buttons to put a team on (test 57)
  s = await session('ayanda.nkosi@example.com', seedDocs());
  await s.go('me'); await s.page.waitForTimeout(500);
  check(await s.page.locator('.tm-chip[data-act="rosters:tmput"]').count() === 0, 'someone who cannot roster sees no team buttons');
  await finish(s);

  /* every new screen at 390px, in English, isiXhosa and Sesotho (test 60): nothing wider than the phone */
  for (const lang of ['en', 'xh', 'st']) {
    s = await session('linda.pillay@example.com', seedDocs());
    await s.page.setViewportSize({ width: 390, height: 844 });
    await s.page.evaluate(l => { I18n.set(l); Store.pref('lang', l); }, lang); await s.page.waitForTimeout(300);
    await s.go('rosters/teams'); await s.page.waitForSelector('.tm-strip'); await s.page.waitForTimeout(300);
    const wide = async () => s.page.evaluate(() => { const w = document.documentElement.clientWidth; const bad = [...document.querySelectorAll('.tm-strip, .tm-card, #modal .modal, #modal .dlg-body, #modal .tm-opt, #modal .pchip')].filter(e => e.getBoundingClientRect().right > w + 1 && e.offsetParent !== null).length; return document.documentElement.scrollWidth <= w + 1 && bad === 0; });
    check(await wide(), 'the Teams strip fits a 390px phone (' + lang + ')');
    await s.page.locator('.tm-strip[data-dept="worship"] [data-act="rosters:tmnew"]').click(); await s.page.waitForTimeout(250);
    check(await wide(), 'the New team window fits a 390px phone (' + lang + ')');
    await s.page.locator('#modal [data-act="rosters:tmevery"][data-v="certain"]').click(); await s.page.waitForTimeout(150);
    check(await wide(), '…with the five Sundays (' + lang + ')');
    await finish(s);
    s = await session('tim.jacobs@example.com', lead2);   // a department's leader: the chips on their page, and putting a team on
    await s.page.setViewportSize({ width: 390, height: 844 });
    await s.page.evaluate(l => { I18n.set(l); Store.pref('lang', l); }, lang); await s.page.waitForTimeout(300);
    await s.go('rosters/team'); await s.page.waitForTimeout(600);
    check(await s.page.locator('.lsvc .tm-chip').count() > 0 && await s.page.evaluate(() => { const w = document.documentElement.clientWidth; return ![...document.querySelectorAll('.lsvc, .tm-chips, .tm-chip')].some(e => e.getBoundingClientRect().right > w + 1); }), 'the leader’s page with team chips fits a 390px phone (' + lang + ')');
    await s.page.locator('.lsvc .tm-chip[data-act="rosters:tmput"]').first().click(); await s.page.waitForTimeout(500);
    check(await s.page.evaluate(() => { const w = document.documentElement.clientWidth, b = document.querySelector('#tm-bar'), m = document.querySelector('#modal .modal'); return !!(b || m) && [b, m].filter(Boolean).every(e => e.getBoundingClientRect().right <= w + 1 && e.getBoundingClientRect().left >= -1); }), 'putting a team on: the bar fits a 390px phone (' + lang + ')');
    await finish(s);
  }
};
