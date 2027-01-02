/* Church & Trellis – browser test, part: draft rosters and team leaders, the data layer (docs/ROSTERING-PLAN.md, Phase 1; js/store.js).
 * What each person's app asks the database for and receives, before and after the existing rosters are prepared. Who may do what is
 * tested in tests/rules-rostering.mjs. One part of tests/app.test.js: node tests/app.test.js (or PARTS=rostering). */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session } = ctx;
  /** Set up → Who rosters each department: open a department's row (they are folded, one open at a time). */
  const openDept = async (s, id) => { const row = '.setup-dept[data-dept="' + id + '"]'; if (!(await s.page.$(row + '[open]'))) await s.page.click(row + ' > summary'); await s.page.waitForSelector(row + '[open] .pchip', { state: 'visible' }); };
  console.log('Draft rosters and team leaders:');
  const turns = s => s.page.evaluate(() => Store.list('assignments').map(a => a.id));
  const has = async (s, id, want) => { for (let i = 0; i < 40; i++) { if ((await turns(s)).includes(id) === want) return true; await s.page.waitForTimeout(50); } return false; };

  /* ---------- the roster page stays still: the database hands records back with their boxes in another order ---------- */
  {
    const d = seedDocs(); d['rosterConfig/main'] = { draftsOn: true }; d['rosterConfig/leaders'] = { by: { tech: 'p14' } };
    d['teams/tech'] = Object.assign({}, d['teams/tech'], { leaderIds: ['p14'], rosteredBy: 'leaders' });
    const s = await session('linda.pillay@example.com', d, { fake: { sortKeys: true } });
    await s.go('rosters'); await s.page.waitForSelector('#ro-wrap'); await s.page.waitForTimeout(3000);
    const saves = () => s.page.evaluate(() => window.__fake.writes.flat().filter(p => /^(teamPools|crews)\//.test(p)).length);
    const before = await saves(); await s.page.waitForTimeout(4000);
    check(Object.keys(await s.docsNow()).some(k => k.startsWith('teamPools/')) && await saves() === before, 'the roster page stays still: a department’s list and “who’s serving” are not saved again when nothing changed (' + (await saves() - before) + ' saves in 4 s)');
    // The slider: never on screen before the page knows the roster is wider than the screen
    const arrived = await s.page.evaluate(() => new Promise(done => {
      const first = [], o = new MutationObserver(list => list.forEach(x => x.addedNodes.forEach(n => { const r = n.querySelector && n.querySelector('.ro-slide'); if (r) first.push(r.hidden); })));
      o.observe(document.body, { childList: true, subtree: true }); Hub.render(); setTimeout(() => { o.disconnect(); done(first); }, 100);
    }));
    check(arrived.length > 0 && arrived.every(Boolean), 'the slider arrives hidden, and shows only once the roster is known to be wider than the screen');
    await s.page.setViewportSize({ width: 800, height: 800 });
    await s.page.evaluate(() => Hub.render()); await s.page.waitForTimeout(100);
    check(await s.page.evaluate(() => { const r = document.querySelector('.ro-slide'), w = document.getElementById('ro-wrap'); return !!r && r.hidden === (w.scrollWidth - w.clientWidth < 4); }), '…and it does show when there is more roster than fits');
    await finish(s);
  }

  /* ---------- an Administrator prepares the existing rosters, opens a month, publishes it ---------- */
  const seed = seedDocs();   // Pieter (p03, staff) is on the sound desk and has approved sick leave
  Object.assign(seed, { 'skills/kLv': { personId: 'p03', positionId: 'sound', frequency: 'monthly' }, 'leaveRequests/Lv9': { staffId: 'p03', type: 'SL', status: 'Approved', start: '2031-01-04', end: '2031-01-06', half: 'None', reason: 'An operation' }, 'away/Lv9': { personId: 'p03', from: '2031-01-04', to: '2031-01-06' } });
  let s = await session('linda.pillay@example.com', seed);
  // The window before it: how many turns, what to know first; nothing happens until Yes
  await s.go('rosters/setup'); await s.page.click('.setup [data-act="rosters:prepareask"]'); await s.page.waitForSelector('#pp-n');
  const none = Object.values(await s.docsNow()).filter(d => d.serviceId && d.positionId && d.status && !d.state && !d.fromId).length, ask = await s.page.textContent('#modal');
  check((await s.page.textContent('#pp-n')).includes('About ' + none + ' scheduled positions') && /can’t be undone/.test(ask) && /empty Serving list/.test(ask) && /quiet time/.test(ask) && !!(await s.page.$('#modal a[href="#/usage"]')) && !(await s.page.$('#pp-old')), 'Prepare existing rosters asks first: how many turns (' + none + '), and what to know; no Usage figures are fetched for it');
  if (process.env.SHOTS) await s.page.screenshot({ path: process.env.SHOTS + '/prepare.png' });
  check(!(await s.docsNow())['rosterConfig/main'], '…and nothing has changed yet');
  await s.page.click('#modal .dlg-foot button[data-act="hub:close"]');
  let docs = await s.docsNow(); const n = Object.keys(docs).filter(k => k.startsWith('assignments/')).length, before = JSON.parse(JSON.stringify(docs));
  check(await s.page.evaluate(() => Store.setRosterMonth('2031-01', 'draft').then(() => false, () => true)), 'a month can’t be a draft before the existing rosters are prepared');
  const first = await s.page.evaluate(() => Store.backfillAssignmentState()); await s.settle();
  docs = await s.docsNow();
  check(first.count === n && Object.keys(docs).filter(k => k.startsWith('assignments/')).every(k => docs[k].state === 'published') && docs['rosterConfig/main'].draftsOn === true, 'Prepare existing rosters: every turn is published (' + n + '), and drafts are on');
  const today = await s.page.evaluate(() => RosterCore.churchDay(Date.now())), turnKeys = Object.keys(docs).filter(k => k.startsWith('assignments/'));
  const coming = turnKeys.filter(k => (docs['services/' + docs[k].serviceId] || {}).date >= today);
  check(coming.length > 0 && coming.every(k => docs[k].state === 'published' && docs[k].periodId === docs['services/' + docs[k].serviceId].date.slice(0, 7) && docs[k].teamId === (docs['positions/' + docs[k].positionId] || {}).teamId),
    '…and every coming one has its month and team as well, so the reminder robot finds it (' + coming.length + ')');
  check(turnKeys.every(k => Object.keys(docs[k]).every(f => ['state', 'periodId', 'teamId', '_at'].indexOf(f) >= 0 || JSON.stringify(docs[k][f]) === JSON.stringify(before[k][f]))),
    '…nothing else on a scheduled position changes');
  check((await s.page.evaluate(() => Store.backfillAssignmentState())).count === 0, '…and running it again changes nothing');
  // Run again with drafts on: an older coming position that has lost its month and team (as before 0.138.2) gets them back
  const older = coming[0];
  await s.page.evaluate(k => { const d = window.__fake.docs[k]; delete d.periodId; delete d.teamId; }, older);
  const again = await s.page.evaluate(() => Store.backfillAssignmentState()); await s.settle(); docs = await s.docsNow();
  check(again.count === 1 && docs[older].periodId === docs['services/' + docs[older].serviceId].date.slice(0, 7) && docs[older].teamId === docs['positions/' + docs[older].positionId].teamId && docs[older].state === 'published',
    'run again with drafts on (the rules let an Administrator): an older coming position gets its month and team, and only that one is written');
  await s.page.evaluate(() => {
    Store.put('services', { id: 'svJan', date: '2031-01-05', time: '09:30', name: 'Morning service' });
    Store.setTeamLeaders('tech', ['p14'], 'leaders'); Store.setTeamLeaders('welcome', ['p15']);
    return Store.setRosterMonth('2031-01', 'draft');
  }); await s.settle();
  docs = await s.docsNow();
  check(docs['teams/tech'].leaderIds.join() === 'p14' && docs['teams/tech'].rosteredBy === 'leaders' && docs['rosterConfig/leaders'].by.tech === 'p14' && docs['rosterConfig/leaders'].by.welcome === 'p15' && docs['rosterConfig/leaders'].lastTeam === 'welcome', 'a team’s leaders are saved with the list of leaders');
  await s.page.evaluate(() => { Store.put('assignments', { id: '', serviceId: 'svJan', positionId: 'door', personId: 'p19', status: 'pending', source: 'manual' }); }); await s.settle();
  docs = await s.docsNow(); let id = Object.keys(docs).find(k => k.startsWith('assignments/') && docs[k].serviceId === 'svJan'), t = docs[id];
  check(t.state === 'draft' && t.teamId === 'welcome' && t.periodId === '2031-01' && t.updatedBy === 'p01', 'a new turn in a draft month is a draft, with its team and month, and who put them on it');
  await s.page.evaluate(() => RosterHelpers.syncCrews()); await s.page.evaluate(() => RosterHelpers.syncPools()); await s.settle();
  docs = await s.docsNow();
  check(!docs['crews/svJan'] && !!docs['teamPools/tech'] && !docs['teamPools/welcome'], 'a draft is never in “who’s serving with you”; only a team its leaders roster gets a list for them');
  check(docs['teamPools/tech'].away.some(a => a.personId === 'p03' && a.from === '2031-01-04' && a.to === '2031-01-06' && Object.keys(a).length === 3) && !/operation|"SL"|leave/i.test(JSON.stringify(docs['teamPools/tech'])),
    'a leader’s list says staff on leave are away on those dates – never the kind of leave or why');
  const pub = await s.page.evaluate(() => Store.publishRosterMonth('2031-01')); await s.settle();
  docs = await s.docsNow();
  check(pub.ids.length === 1 && docs[id].state === 'published' && docs['rosterPeriods/2031-01'].state === 'published' && docs['rosterPeriods/2031-01'].publishedBy === 'p01', 'Publish: the month and its turns');
  check(typeof docs[id].askedAt === 'number' && Math.abs(docs[id].askedAt - Date.now()) < 600000, '…each turn notes when its person was asked (the 7-day reminder counts from it)');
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
  // Everyone on a draft here serves in that position: the church office's app clears the drafts of someone who doesn't (Store.clearDrafts, tests/app/serving.js)
  const servesThere = (d) => {
    const has = {}; Object.keys(d).filter(k => k.startsWith('skills/')).forEach(k => { has[d[k].personId + '|' + d[k].positionId] = 1; });
    Object.keys(d).filter(k => k.startsWith('assignments/') && d[k].state === 'draft' && !has[d[k].personId + '|' + d[k].positionId]).forEach(k => { d['skills/' + d[k].personId + '_' + d[k].positionId] = { personId: d[k].personId, positionId: d[k].positionId, frequency: 'monthly', times: [] }; });
    return d;
  };
  const drafts = (more) => {
    const d = seedDocs(); Object.keys(d).filter(k => k.startsWith('assignments/')).forEach(k => { d[k].state = 'published'; });
    Object.assign(d, { 'rosterConfig/main': { draftsOn: true }, 'rosterPeriods/2031-01': { state: 'draft', teams: {} }, 'services/svJan': { date: '2031-01-05', time: '09:30', name: 'Morning service' },
      'assignments/dTim': { serviceId: 'svJan', positionId: 'door', personId: 'p14', status: 'pending', state: 'draft', teamId: 'welcome', periodId: '2031-01' } });
    d['teams/tech'] = Object.assign({}, d['teams/tech'], { leaderIds: ['p14'], rosteredBy: 'leaders' }); d['rosterConfig/leaders'] = { by: { tech: 'p14' } };
    d['teamPools/tech'] = { people: [{ id: 'p20', n: 'Kavi G.' }], skills: [], away: [], groups: [] };
    d['serveOffers/oTech'] = { personId: 'p20', positionId: 'sound', teamId: 'tech', kind: 'join', status: 'waiting', frequency: 'monthly', createdAt: 'x' };
    if (more) more(d); return servesThere(d);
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

  // A draft can't be answered yet: Home's To do and the Rosters tile count only turns somebody has really been asked about
  const replyLine = async (s, id) => { await s.go('home'); await s.page.waitForSelector('main h1'); const t = await s.text(), m = /Reply to (\d+) serving request/.exec(t), tile = /(\d+) requests? to reply to/.exec(t);
    const want = await s.page.evaluate(x => Store.list('assignments').filter(a => a.personId === x && a.status === 'pending' && a.state !== 'draft' && (Store.get('services', a.serviceId) || {}).date >= Hub.today()).length, id);
    return { got: m ? +m[1] : 0, tile: tile ? +tile[1] : 0, want }; };
  let rl;
  s = await session('linda.pillay@example.com', drafts(d => { d['assignments/dLinda'] = { serviceId: 'svJan', positionId: 'door', personId: 'p01', status: 'pending', state: 'draft', teamId: 'welcome', periodId: '2031-01' }; }));
  rl = await replyLine(s, 'p01');
  check(rl.want === 0 && rl.got === 0 && rl.tile === 0 && !/Reply to \d+ serving/.test(await s.text()), 'an Administrator on a draft has no “Reply to” line on To do');
  await finish(s);

  /* ---------- a team leader who isn't on the staff ---------- */
  s = await session('tim.jacobs@example.com', drafts());
  check(await has(s, 'dTim', true), 'a team leader sees draft turns, every team’s');
  const can = (...a) => s.page.evaluate(x => Hub.can(...x), a);
  rl = await replyLine(s, 'p14');
  check(rl.got === rl.want && rl.tile <= rl.want, 'a team leader with a draft turn of their own gets no “Reply to” for it, on To do or the Rosters tile (' + rl.got + ' of ' + rl.want + ')');
  check(await can('rosters.leaderEdit', 'tech', '2031-01') && !(await can('rosters.leaderEdit', 'welcome', '2031-01')) && !(await can('rosters.leaderEdit', 'tech', '2030-01')) && !(await can('rosters.publish')) && !(await can('rosters.manage')), 'Hub.can: their own team, in a draft month – nothing more');
  check(await s.page.evaluate(() => Store.list('teamPools').length === 1 && Store.list('serveOffers').some(o => o.id === 'oTech')), '…with that team’s list and the offers to join it');
  await s.page.evaluate(() => { window.__t = Store.put('assignments', { serviceId: 'svJan', positionId: 'sound', personId: 'p20', status: 'pending', source: 'manual' }).id; return Store.markRosterTeam('2031-01', 'tech', 'ready'); }); await s.settle();
  id = await s.page.evaluate(() => window.__t); docs = await s.docsNow();
  check((docs['assignments/' + id] || {}).state === 'draft' && docs['assignments/' + id].updatedBy === 'p14' && docs['rosterPeriods/2031-01'].teams.tech === 'ready' && docs['rosterPeriods/2031-01'].state === 'draft', 'a leader adds a turn and marks the team ready; the month stays a draft');
  await s.page.evaluate(x => Store.remove('assignments', x), id); await s.settle(); docs = await s.docsNow();
  check(!docs['assignments/' + id], '…and takes it away again');
  // Their own answer isn't a change of who serves, also for a leader
  await s.page.evaluate(() => { const a = JSON.parse(JSON.stringify(Store.get('assignments', 'kTim'))); a.status = 'accepted'; Store.put('assignments', a); }); await s.settle(); docs = await s.docsNow();
  check(docs['assignments/kTim'].status === 'accepted' && !docs['assignments/kTim'].updatedBy, '…a leader’s answer to their own turn is only an answer');
  check(await s.page.evaluate(() => !Store.find('people', p => p.mobile && p.id !== 'p14' && !p.inDirectory).length && !Store.list('blockouts').some(b => b.personId !== 'p14')), '…and has nobody’s contact details or reasons for being away');
  await finish(s);

  /* ---------- when a roster is due, and asking a team for days away first (catch-up plan step 3; no screens yet) ---------- */
  // Due on the 28th, prompt 28 days before: whatever today is, the next month's prompt is open, so this never depends on the date
  const roster = require('../../js/roster.js'), soon = roster.ymAdd(roster.churchDay(Date.now()).slice(0, 7), 1);
  const due = (more) => drafts(d => {
    d['rosterConfig/main'] = { draftsOn: true, dueDay: 28, promptDays: 28 };
    // The roster asked about is still being made (the demo has people scheduled in the coming weeks: with no record, that month would be out)
    d['rosterPeriods/' + soon] = { state: 'draft', teams: {} };
    d['teamPools/tech'] = { people: [{ id: 'p20', n: 'Kavi G.' }, { id: 'p14', n: 'Tim J.' }], ids: ['p14', 'p20'], skills: [{ personId: 'p20', positionId: 'sound', frequency: 'monthly', times: [] }, { personId: 'p14', positionId: 'sound', frequency: 'monthly', times: [] }], away: [], groups: [] };
    d['awayAsks/qWel'] = { from: '2031-01-01', to: '2031-01-31', people: ['p19'], free: [], away: [], fromId: 'p01', teamId: 'welcome', createdAt: 'x' };
    if (more) more(d);
  });
  s = await session('tim.jacobs@example.com', due());
  let pr = await s.page.evaluate(() => Store.awayPrompts());
  check(pr.length === 1 && pr[0].teamId === 'tech' && pr[0].ask === null && /^\d{4}-\d{2}-28$/.test(pr[0].due.due) && pr[0].due.months.length === 1, 'a team leader is prompted to ask their own team for days away, from the church’s due date (nothing read for it)');
  check(await s.page.evaluate(() => Hub.can('rosters.askAway', 'tech') && !Hub.can('rosters.askAway', 'welcome') && JSON.stringify(Store.awayAskWho('tech')) === '["p20"]'), '…may ask only that team, and would ask everyone on its list but themselves');
  check(await s.page.evaluate(() => !Store.list('awayAsks').some(q => q.id === 'qWel')), '…and never receives another team’s ask');
  await s.page.evaluate(() => {
    const p = Store.awayPrompts()[0], q = Store.askAway('tech', p.due, null, 'Tim Jacobs');
    window.__q = q.id; const m = Msg.rosterNote('awayask', q.people, [q.id], Hub.user(), 'Are you away soon?', 'Please add your days away');
    if (!m.error) Store.put('messages', m);
  }); await s.settle(); docs = await s.docsNow();
  const qid = await s.page.evaluate(() => window.__q), q1 = docs['awayAsks/' + qid] || {};
  check(q1.teamId === 'tech' && q1.people.join() === 'p20' && !q1.free.length && !q1.away.length && q1.fromId === 'p14' && !/reason|dates/.test(JSON.stringify(q1)), 'Ask my team: one ask for the team – who was asked, nobody answered, no dates or reasons');
  check(Object.values(docs).some(d => d.roster === 'awayask' && d.turns && d.turns[0] === qid && d.to.join() === 'p20'), '…and the leader’s “Are you away soon?” message reaches the people asked');
  pr = await s.page.evaluate(() => Store.awayPrompts());
  check(pr[0].ask && pr[0].ask.id === qid && (await s.page.evaluate(x => JSON.stringify(RosterCore.askCount(Store.get('awayAsks', x))), qid)) === '{"asked":1,"answered":0,"free":0,"away":0,"waiting":["p20"]}', '…after which the prompt shows how many have answered');
  check(await s.page.evaluate(() => Store.askAway('welcome', Store.awayPrompts()[0].due) === null), 'a leader can’t ask a team they don’t roster');
  await finish(s);
  // Next time the app opens, the leader gets their team's asks (one question for the team) – and the Roster coordinator's settings
  s = await session('tim.jacobs@example.com', due(d => { d['awayAsks/qTech'] = { from: '2031-01-01', to: '2031-01-31', people: ['p20'], free: ['p20'], away: [], fromId: 'p14', teamId: 'tech', createdAt: 'x' }; }));
  check(await s.page.evaluate(() => Store.list('awayAsks').some(q => q.id === 'qTech') && !Store.list('awayAsks').some(q => q.id === 'qWel')), 'on opening the app a leader has their team’s asks, and only those');
  check(await s.page.evaluate(() => Store.setRosterDue({ every: 'quarter', day: 20, before: 10 }).then(() => false, () => true)), '…and can’t change when rosters are due');
  await finish(s);
  s = await session('linda.pillay@example.com', due());
  check((await s.page.evaluate(() => Store.awayPrompts().map(x => x.teamId).join('|'))) === '', 'the Administrator (the office) is prompted once, for the teams the office rosters');
  await s.page.evaluate(() => Store.setRosterDue({ every: 'quarter', day: 20, before: 10 })); await s.settle(); docs = await s.docsNow();
  check(docs['rosterConfig/main'].rosterEvery === 'quarter' && docs['rosterConfig/main'].dueDay === 20 && docs['rosterConfig/main'].promptDays === 10 && docs['rosterConfig/main'].draftsOn === true, 'the roster team sets the rhythm: quarterly, due on the 20th, prompt 10 days before');
  check((await s.page.evaluate(() => JSON.stringify([Store.rosterBlock('2031-02'), RosterCore.dueFor(Store.rosterConfig(), '2031-02').due]))) === '[["2031-01","2031-02","2031-03"],"2030-12-20"]', '…so January to March is one roster, due on 20 December');
  check(await s.page.evaluate(() => Store.setRosterDue({ every: 'month', day: 31, before: 10 }).then(() => false, () => true)), '…and a day that not every month has is refused');
  await finish(s);

  /* ---------- blockout requests: the screens (catch-up plan step 4) ---------- */
  // A card on Home while a prompt is open, the confirm window, "2 of 3 have answered" with Remind; the roster team's settings; a quarter opened and published together.
  const RC = require('../../js/roster.js'), cfgDue = { draftsOn: true, dueDay: 28, promptDays: 28 }, dueNow = RC.askTime(cfgDue, RC.churchDay(Date.now()));
  const homeAsk = (more) => due(d => { d['rosterConfig/main'] = Object.assign({}, cfgDue); if (more) more(d); });
  const away1 = { from: dueNow.from, to: dueNow.to, people: ['p19', 'p20', 'p21'], fromId: 'p14', teamId: 'tech', createdAt: 'x' };
  s = await session('tim.jacobs@example.com', homeAsk()); await s.go('home'); await s.page.waitForSelector('.away-home');
  let card = await s.page.textContent('.away-home');
  check(/Ask volunteers when they’ll be away/.test(card) && /Everyone who serves in them is asked for their dates away/.test(card) && (dueNow.late ? /was due on .+ It’s not too late to ask/ : /is due on .+ The church office needs replies by then/).test(card) && /Ask my department/.test(card) && !!(await s.page.$('.away-home [data-act="rosters:askteam"][data-t="tech"]')) && (await s.page.$$('.away-home .btn.soft')).length === 1,
    'a department leader sees “Ask volunteers when they’ll be away” on Home, with the roster’s due date and one main button (from the 29th: that it was due, and it isn’t too late)');
  check(!(await s.page.$('.away-home [data-act="rosters:awayremind"]')), '…and no Remind button before anyone was asked');
  if (process.env.SHOTS) { await s.page.locator('.away-home').scrollIntoViewIfNeeded(); await s.page.waitForTimeout(300); await s.page.screenshot({ path: process.env.SHOTS + '/ask-team-home.png' }); }
  await s.page.click('.away-home [data-act="rosters:askteam"]'); await s.page.waitForSelector('#modal [data-act="rosters:askteamgo"], #at-none');
  const ask1 = await s.page.textContent('#modal');
  check(/1 volunteer will be asked in Messages/.test(ask1) && !/dates?:|reason/i.test(ask1) && !!(await s.page.$('#modal [data-act="rosters:askteamgo"]')), 'the confirm window says how many will be asked');
  if (process.env.SHOTS) await s.page.screenshot({ path: process.env.SHOTS + '/ask-team-confirm.png' });
  await s.page.click('#modal [data-act="rosters:askteamgo"]'); await s.settle(); docs = await s.docsNow();
  const aq = Object.keys(docs).find(k => k.startsWith('awayAsks/') && docs[k].teamId === 'tech' && docs[k].fromId === 'p14'), amsg = Object.values(docs).filter(m => m.roster === 'awayask');
  check(!!aq && docs[aq].people.join() === 'p20' && amsg.length === 1 && amsg[0].turns[0] === aq.slice(9) && amsg[0].to.join() === 'p20', 'Ask my team: the ask is saved for the team, then the “Are you away soon?” message goes to the people asked');
  await s.page.waitForSelector('.away-home [data-act="rosters:awayremind"]'); card = await s.page.textContent('.away-home');
  check(/0 of 1 have replied/.test(card) && /Kavi/.test(card) && !(await s.page.$('.away-home [data-act="rosters:askteam"]')), 'the same card now shows how many have answered, and who hasn’t');
  await s.page.click('.away-home [data-act="rosters:awayremind"]'); await s.settle(); docs = await s.docsNow();
  const rem = Object.values(docs).filter(m => m.roster === 'awayask' && /Reminder/.test(m.subject || m.title || ''));
  check(Object.values(docs).filter(m => m.roster === 'awayask').length === 2 && (!rem.length || rem.every(m => m.to.join() === 'p20')), 'Remind the others: a second message, only to the person who hasn’t answered');
  await finish(s);
  // Some have answered: counts, and names only of those who haven't; never anyone’s days away
  s = await session('tim.jacobs@example.com', homeAsk(d => { d['awayAsks/qHalf'] = Object.assign({}, away1, { free: ['p20'], away: ['p21'] }); }));
  await s.go('home'); await s.page.waitForSelector('.away-home [data-act="rosters:awayremind"]'); card = await s.page.textContent('.away-home');
  if (process.env.SHOTS) { await s.page.locator('.away-home').scrollIntoViewIfNeeded(); await s.page.waitForTimeout(300); await s.page.screenshot({ path: process.env.SHOTS + '/ask-team-answered.png' }); }
  check(/2 of 3 have replied/.test(card) && /1 person hasn’t replied yet/.test(card) && /Sam Peters/.test(card) && !/Kavi/.test(card) && !(await s.page.$('.away-home [data-act="rosters:askteam"]')), '“2 of 3 have replied”, with the name of the one who hasn’t (and only that one)');
  await finish(s);
  s = await session('tim.jacobs@example.com', homeAsk(d => { d['awayAsks/qAll'] = Object.assign({}, away1, { free: ['p19', 'p20'], away: ['p21'] }); }));
  await s.go('home'); await s.page.waitForSelector('.away-home'); card = await s.page.textContent('.away-home');
  check(/Everyone has answered/.test(card) && !(await s.page.$('.away-home .btn')), 'when everyone has answered the card says so and has no button');
  await finish(s);
  // Who hasn't replied, grouped: service → department → position → names (Kavi serves in several places; Noah has no position at all)
  const awayOffice = { from: dueNow.from, to: dueNow.to, people: ['p19', 'p20', 'p21', 'p28'], fromId: 'p01', createdAt: 'x', free: [], away: [] };
  for (const lang of ['en', 'xh', 'st']) {
    s = await session('linda.pillay@example.com', homeAsk(d => { d['awayAsks/qOffice'] = Object.assign({}, awayOffice); }));
    await s.page.setViewportSize({ width: 390, height: 844 });
    await s.page.evaluate(l => { I18n.set(l); Store.pref('lang', l); }, lang); await s.page.waitForTimeout(300);
    await s.go('home'); await s.page.waitForSelector('.away-home .pos-names > summary'); await s.atRest();   // the app's own start-up saves draw Home again, which folds the list up
    await s.page.click('.away-home .pos-names > summary'); await s.page.waitForSelector('.away-home .away-groups .away-svc');
    const g = await s.page.evaluate(() => {
      const svcs = [...document.querySelectorAll('.away-home .away-svc')];
      return { heads: svcs.map(x => x.querySelector('summary').textContent.replace(/\s+/g, ' ').trim()), open: svcs.map(x => x.open), depts: [...document.querySelectorAll('.away-home .away-dept')].map(x => x.open),
        kavi: svcs.filter(x => /Kavi/.test(x.textContent)).length, last: svcs.length ? svcs[svcs.length - 1].textContent.replace(/\s+/g, ' ') : '', note: /serve in more than one place|more than once/i.test(document.querySelector('.away-home .away-groups').textContent),
        wide: document.documentElement.scrollWidth - document.documentElement.clientWidth, right: Math.max(...[...document.querySelectorAll('.away-home, .away-home .away-groups *')].map(e => e.getBoundingClientRect().right)) , w: document.documentElement.clientWidth };
    });
    if (lang === 'en') {
      check(g.heads[0].startsWith('8am') && g.heads[1].startsWith('10am') && g.heads[2].startsWith('5pm'), 'the grouped list starts with the services in time order: 8am, 10am, 5pm');
      check(g.open.every(Boolean) && g.depts.length > 0 && g.depts.every(o => !o), '…services open, departments closed');
      check(g.kavi >= 2 && g.note, '…a person who serves in several places appears under each, with the one-line note saying why');
      check(/Not yet placed/.test(g.heads[g.heads.length - 1]) && /Noah Mokoena/.test(g.last), '…and a person with no position is under “Not yet placed”, last');
      check(/4 people haven’t replied yet/.test(await s.page.textContent('.away-home')) && /0 of 4 have replied/.test(await s.page.textContent('.away-home')), '…while the count at the top still counts four different people');
      await s.page.click('.away-home .away-svc:first-of-type .away-dept > summary'); await s.page.waitForTimeout(150);
      const pos = await s.page.textContent('.away-home .away-svc .away-dept[open]');
      check(/›|: /.test(pos) && /\w+: .+/.test(pos), '…a department opens to its positions with the names on one line each');
    }
    check(g.wide <= 0 && g.right <= g.w + 1, 'the grouped list fits a 390px phone (' + lang + ')');
    await finish(s);
  }
  // Late: due on the 1st of this month, so the next roster’s date has passed (not on the 1st itself)
  if (!RC.churchDay(Date.now()).endsWith('-01')) {
    s = await session('tim.jacobs@example.com', due(d => { d['rosterConfig/main'] = { draftsOn: true, dueDay: 1, promptDays: 1 }; }));
    await s.go('home'); await s.page.waitForSelector('.away-home'); card = await s.page.textContent('.away-home');
    check(/was due on/.test(card) && /not too late to ask/.test(card) && !!(await s.page.$('.away-home [data-act="rosters:askteam"]')), 'a roster that is late says so gently, and still offers Ask my team');
    await finish(s);
  }
  // Nothing to ask, nothing on Home: not the time, and someone who leads no team
  // (the due day is three days ahead of today, and a due day is 28 at most: this holds up to the 25th; later in the month it is skipped)
  const dayNow = +RC.churchDay(Date.now()).slice(8);
  if (dayNow <= 25) {
    s = await session('tim.jacobs@example.com', due(d => { d['rosterConfig/main'] = { draftsOn: true, dueDay: dayNow + 3, promptDays: 1 }; }));
    await s.go('home'); await s.page.waitForSelector('.app main');
    check(!(await s.page.$('.away-home')), 'no card until the prompt day has come');
    await finish(s);
  }
  s = await session('clare.jacobs@example.com', homeAsk()); await s.go('home'); await s.page.waitForSelector('.app main');
  check(!(await s.page.$('.away-home')), '…and none for someone who is not a leader or on the roster team');
  await finish(s);
  // The roster team asks for the teams the office makes the roster for
  s = await session('linda.pillay@example.com', homeAsk()); await s.go('home'); await s.page.waitForSelector('.away-home');
  card = await s.page.textContent('.away-home');
  check((/Departments: .+\. Everyone who serves/.test(card) || /Departments: the departments the church office rosters/.test(card)) && !!(await s.page.$('.away-home [data-act="rosters:askteam"][data-t=""]')), 'the roster team gets the card for the teams it rosters');
  await s.page.click('.away-home [data-act="rosters:askteam"]'); await s.page.waitForSelector('#modal [data-act="rosters:askteamgo"]');
  const nOffice = await s.page.evaluate(() => Store.awayAskWho('').length), shown = await s.page.textContent('#at-n');
  check(shown.includes(String(nOffice)) || /volunteers? will be asked/.test(shown), 'the confirm window counts the people it would ask (' + nOffice + ' on the office’s teams)');
  await s.page.click('#modal [data-act="rosters:askteamgo"]'); await s.settle(); docs = await s.docsNow();
  const oq = Object.keys(docs).find(k => k.startsWith('awayAsks/') && docs[k].fromId === 'p01' && !docs[k].teamId);
  check(!!oq && docs[oq].from === dueNow.from && docs[oq].to === dueNow.to && Object.values(docs).some(m => m.roster === 'awayask' && m.turns[0] === oq.slice(9)), '…and the ask is saved for the roster’s dates, then the message is sent');
  await s.page.waitForSelector('.away-home [data-act="rosters:awayremind"]');
  check(/of \d+ have replied/.test(await s.page.textContent('.away-home')), '…and the card then follows who has answered');
  await finish(s);
  // Never for a roster that is out (F3, 1 Jan 2027): a month, a quarter, six months; part published; an older month with no record. On 11 December
  // the roster from January on is the one asked about. The leader and the church office get the same answer.
  const wipe = d => Object.keys(d).filter(k => /^(assignments|services|rosterPeriods)\//.test(k)).forEach(k => delete d[k]), halfYear = ['01', '02', '03', '04', '05', '06'].map(m => '2031-' + m);
  const placed = (d, ym) => { d['services/s' + ym] = { date: ym + '-12', time: '09:30', name: 'Morning service' }; d['assignments/a' + ym] = { serviceId: 's' + ym, positionId: 'sound', personId: 'p20', status: 'accepted', state: 'published', teamId: 'tech', periodId: ym }; };
  const outs = d => m => { d['rosterPeriods/' + m] = { state: 'published', teams: {} }; placed(d, m); };
  for (const [what, every, asks, more] of [
    ['a month that is published', 'month', false, d => outs(d)('2031-01')],
    ['a month still a draft', 'month', true, d => { outs(d)('2031-01'); d['rosterPeriods/2031-01'].state = 'draft'; }],
    ['an older month with no record and people scheduled in it', 'month', false, d => placed(d, '2031-01')],
    ['a quarter that is published', 'quarter', false, d => halfYear.slice(0, 3).forEach(outs(d))],
    ['a quarter with one month still a draft', 'quarter', true, d => { halfYear.slice(0, 2).forEach(outs(d)); d['rosterPeriods/2031-03'] = { state: 'draft', teams: {} }; }],
    ['six months that are published, one of them with no record', 'half', false, d => { halfYear.forEach(outs(d)); delete d['rosterPeriods/2031-02']; }],
    ['six months with the last one only ready', 'half', true, d => { halfYear.forEach(outs(d)); d['rosterPeriods/2031-06'].state = 'ready'; }]
  ]) for (const who of ['tim.jacobs@example.com', 'linda.pillay@example.com']) {
    s = await session(who, homeAsk(d => { wipe(d); placed(d, '2030-12'); d['rosterConfig/main'] = { draftsOn: true, rosterEvery: every, dueDay: 20, promptDays: 10 }; more(d); }), { date: '2030-12-11T08:00:00.000Z' });
    await s.go('home'); await s.page.waitForSelector('.app main h1'); await s.settle();
    check((await s.page.$$('.away-home')).length === (asks ? 1 : 0), what + ': Home ' + (asks ? 'asks' : 'doesn’t ask') + ' about days away (' + (who[0] === 't' ? 'a department’s leader' : 'the church office') + ')');
    if (who[0] === 'l' && what === 'a quarter that is published') {   // Make a roster asks about the next roster that isn't out
      await s.go('rosters/make'); await s.page.waitForSelector('[data-mk="away"]'); await s.page.evaluate(() => { document.querySelector('[data-mk="away"]').open = true; });
      await s.page.click('[data-act="rosters:mkask"]'); await s.page.waitForSelector('#modal .mk-ask');
      check(/April to June 2031/.test(await s.page.textContent('#modal')), '…and Make a roster asks about the quarter after it, which isn’t out');
    }
    await finish(s);
  }
  // On a phone (390px wide)
  s = await session('tim.jacobs@example.com', homeAsk(), { ua: 'Mozilla/5.0 (Linux; Android 14) Mobile' }); await s.go('home'); await s.page.waitForSelector('.away-home');
  const fitH = await s.page.evaluate(() => { const b = document.querySelector('.away-home [data-act="rosters:askteam"]').getBoundingClientRect(); return { w: innerWidth, over: document.documentElement.scrollWidth > innerWidth, in: b.right <= innerWidth && b.left >= 0 }; });
  check(fitH.w === 390 && !fitH.over && fitH.in, 'phone width (390px): the Home card fits');
  await s.page.click('.away-home [data-act="rosters:askteam"]'); await s.page.waitForSelector('#modal .dlg-foot [data-act="rosters:askteamgo"]');
  const fitD = await s.page.evaluate(() => { const b = document.querySelector('#modal [data-act="rosters:askteamgo"]').getBoundingClientRect(); return { over: document.documentElement.scrollWidth > innerWidth, in: b.bottom <= innerHeight && b.right <= innerWidth }; });
  check(!fitD.over && fitD.in, '…and so does the confirm window, with its button in view');
  if (process.env.SHOTS) { await s.page.waitForTimeout(400); await s.page.screenshot({ path: process.env.SHOTS + '/ask-team-phone.png' }); }
  await finish(s);

  // How often rosters are made (Set up): only the roster team; every month or every quarter, the due day and the reminder days (1 to 28)
  const rhythm = async s => { await s.go('rosters/setup'); await s.page.click('.setup [data-act="rosters:rhythm"]'); await s.page.waitForSelector('#rs-every'); };
  const saveRhythm = s => s.page.click('#modal [data-act="rosters:rhythmsave"]');
  s = await session('linda.pillay@example.com', homeAsk()); await rhythm(s);
  let rs = await s.page.textContent('#modal');
  check(/How often rosters are made/.test(rs) && /Every month/.test(rs) && /Every quarter/.test(rs) && /Due on day/.test(rs) && /of the month before/.test(rs) && /Remind leaders/.test(rs) && /days before/.test(rs) && (await s.page.inputValue('#rs-day')) === '28' && (await s.page.inputValue('#rs-before')) === '28' && /is due on/.test(await s.page.textContent('#rs-next')),
    'How often rosters are made: every month or quarter, the due day, the reminder days, and the next due date');
  await s.page.fill('#rs-day', '29'); await saveRhythm(s);
  check(!(await s.page.$('#rs-err[hidden]')) && /1 to 28/.test(await s.page.textContent('#rs-err')) && (await s.docsNow())['rosterConfig/main'].dueDay === 28, 'a day past the 28th is refused with a plain message, and nothing is saved');
  await s.page.click('#rs-every [data-v="quarter"]'); await s.page.fill('#rs-day', '15'); await s.page.fill('#rs-before', '5');
  // The line under the boxes follows what is chosen, before anything is saved: the opening day is only promised while it is still to come
  const dueSaid = await s.page.evaluate(() => { const nx = RosterCore.nextDue({ rosterEvery: 'quarter', dueDay: 15, promptDays: 5 }, Hub.today()); return { line: document.getElementById('rs-next').textContent, due: Hub.fmt(nx.due, true), opens: nx.prompt > Hub.today() ? Hub.fmt(nx.prompt, true) : '' }; });
  check(dueSaid.line.includes('is due on ' + dueSaid.due) && (dueSaid.opens ? dueSaid.line.includes('It opens by itself on ' + dueSaid.opens) : !/It opens by itself/.test(dueSaid.line)), 'the line follows the choices before Save: ' + dueSaid.line);
  await saveRhythm(s); await s.settle(); docs = await s.docsNow();
  check(docs['rosterConfig/main'].rosterEvery === 'quarter' && docs['rosterConfig/main'].dueDay === 15 && docs['rosterConfig/main'].promptDays === 5 && docs['rosterConfig/main'].draftsOn === true, 'Save: quarterly, due on the 15th, leaders reminded 5 days before');
  check(/Every quarter/.test(await s.page.textContent('.setup [data-act="rosters:rhythm"]')), '…and the card on Set up says so');
  await finish(s);
  s = await session('tim.jacobs@example.com', homeAsk()); await s.go('rosters/setup'); await s.page.waitForTimeout(150);
  check(await s.page.evaluate(() => !Hub.can('rosters.publish')) && !(await s.page.$('[data-act="rosters:rhythm"]')) && !(await s.page.$('.setup')), 'a team leader doesn’t get the roster team’s settings');
  await finish(s);
  s = await session('linda.pillay@example.com', homeAsk(), { ua: 'Mozilla/5.0 (Linux; Android 14) Mobile' }); await rhythm(s);
  const fitS = await s.page.evaluate(() => ({ over: document.documentElement.scrollWidth > innerWidth, chips: [...document.querySelectorAll('#rs-every .pchip')].every(c => c.getBoundingClientRect().right <= innerWidth) }));
  check(!fitS.over && fitS.chips, 'phone width (390px): the window fits');
  if (process.env.SHOTS) { await s.page.waitForTimeout(400); await s.page.screenshot({ path: process.env.SHOTS + '/rhythm-phone.png' }); }
  await finish(s);

  // A quarterly roster: its three months are opened, marked ready and published together, with one message for each person
  const openJan = async (s) => { await s.go('rosters'); await s.page.waitForSelector('#ro-date'); await s.page.evaluate(() => { const i = document.getElementById('ro-date'); i.value = '2031-01-05'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await s.settle(); };
  const quarter = more => drafts(d => {
    d['rosterConfig/main'] = { draftsOn: true, rosterEvery: 'quarter' };
    // From a quarter's reminder date until it begins, the church office's app opens it by itself (Store.openDue, 0.162.0) a moment after things go
    // quiet – and its months are in view here, beside 2031's. These checks are about 2031, on any day of the year: that roster is already out.
    ((RC.askTime(d['rosterConfig/main'], RC.churchDay(Date.now())) || {}).months || []).forEach(m => { d['rosterPeriods/' + m] = { state: 'published', teams: {} }; });
    d['services/svFeb'] = { date: '2031-02-02', time: '09:30', name: 'Morning service' };
    d['assignments/dTim2'] = { serviceId: 'svFeb', positionId: 'door', personId: 'p14', status: 'pending', state: 'draft', teamId: 'welcome', periodId: '2031-02' };
    d['rosterPeriods/2031-02'] = { state: 'draft', teams: {} }; d['rosterPeriods/2031-03'] = { state: 'draft', teams: {} };
    if (more) more(d);
  });
  s = await session('linda.pillay@example.com', quarter()); await openJan(s);
  check(/January to March 2031/.test(await s.page.textContent('.ro-month')), 'a quarterly roster shows its three months as one');
  await s.page.click('[data-act="rosters:monthready"]'); await s.settle(); docs = await s.docsNow();
  check(['01', '02', '03'].every(m => docs['rosterPeriods/2031-' + m].state === 'ready'), 'Mark ready: all three months are ready');
  await s.page.click('[data-act="rosters:greenlight"]'); await s.page.waitForSelector('#modal [data-act="rosters:publishgo"]');
  check(/January to March 2031/.test(await s.page.textContent('#modal')), 'Check and publish is for the whole quarter');
  await s.page.click('#modal [data-act="rosters:publishgo"]'); await s.settle(); docs = await s.docsNow();
  await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
  const qm = Object.values(docs).filter(m => m.roster === 'ask' && m.turns && (m.turns.includes('dTim') || m.turns.includes('dTim2')));
  check(['01', '02', '03'].every(m => docs['rosterPeriods/2031-' + m].state === 'published') && docs['assignments/dTim'].state === 'published' && docs['assignments/dTim2'].state === 'published', 'Publish: every month of the quarter and every turn in it');
  check(!!(await s.page.$('.ro-month [data-act="rosters:startdraft"][data-m="2031-04"]')) && !(await s.page.$('.ro-month [data-act="rosters:startdraft"][data-m="2031-01"]')), 'straight after publishing a quarter, the button offers the next quarter');
  check(qm.length === 1 && qm[0].to.join() === 'p14' && qm[0].turns.includes('dTim') && qm[0].turns.includes('dTim2'), '…and the person with turns in two of its months gets one message, not two');
  await finish(s);
  // Starting a quarter from nothing opens its three months; a quarter whose first month is already published opens only the month asked
  s = await session('linda.pillay@example.com', quarter(d => { ['2031-01', '2031-02', '2031-03'].forEach(m => delete d['rosterPeriods/' + m]); })); await openJan(s);
  check(/Start a draft for January to March 2031/.test(await s.page.textContent('[data-act="rosters:startdraft"]')), 'with no month opened yet the main button starts the whole quarter');
  await s.page.click('[data-act="rosters:startdraft"]'); await s.settle(); docs = await s.docsNow();
  check(['01', '02', '03'].every(m => docs['rosterPeriods/2031-' + m] && docs['rosterPeriods/2031-' + m].state === 'draft'), 'Start a draft: all three months become drafts');
  await finish(s);
  s = await session('linda.pillay@example.com', quarter(d => { d['rosterPeriods/2031-01'] = { state: 'published', teams: {} }; })); await s.go('rosters'); await s.page.waitForSelector('#ro-date');
  await s.page.evaluate(() => { const i = document.getElementById('ro-date'); i.value = '2031-02-02'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await s.settle();
  await s.page.click('[data-act="rosters:monthready"]'); await s.settle(); docs = await s.docsNow();
  check(docs['rosterPeriods/2031-01'].state === 'published' && docs['rosterPeriods/2031-02'].state === 'ready' && docs['rosterPeriods/2031-03'].state === 'draft', 'a published month in the quarter is never turned back into a draft: only the month asked is marked ready');
  await finish(s);

  /* ---------- the screens (Phase 1, Sonnet): month steps, green light, late changes, decline sheet, team leader ---------- */
  const goJan = async (s) => { await s.go('rosters'); await s.page.waitForSelector('#ro-date'); await s.page.evaluate(() => { const i = document.getElementById('ro-date'); i.value = '2031-01-05'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await s.settle(); };
  // The Administrator sees the month as a draft, marks it ready, checks and publishes: one message per person, only then
  s = await session('linda.pillay@example.com', drafts(d => { d['messages/none'] = undefined; delete d['messages/none']; }));
  await goJan(s);
  let t2 = await s.text();
  check(!!(await s.page.$('.ro-sum .ro-stage.draft')) && /January 2031 · Draft/.test(await s.page.textContent('.ro-sum h2')) && /Draft – nobody else can see it yet\./.test(await s.page.textContent('.ro-sum')), 'the roster opens with its summary: the month, its stage, and what that means');
  check(!!(await s.page.$('.chip.draft')) && !(await s.page.$('.chip.pending[data-id="dTim"]')), 'a draft turn is a plain grey name – never “waiting for a reply”');
  await s.page.click('[data-act="rosters:monthready"]'); await s.settle(); docs = await s.docsNow();
  check(docs['rosterPeriods/2031-01'].state === 'ready' && !!(await s.page.$('[data-act="rosters:greenlight"]')), 'Mark the month ready: the main button becomes Check and publish');
  await s.page.click('[data-act="rosters:greenlight"]'); await s.page.waitForSelector('#modal [data-act="rosters:publishgo"]');
  t2 = await s.page.textContent('#modal');
  check(/aren’t ready yet/.test(t2), 'the check says which teams are not ready yet');
  check(!Object.values(await s.docsNow()).some(d => d.roster === 'ask'), 'nothing is sent while the month is a draft or ready');
  await s.page.click('#modal [data-act="rosters:publishgo"]'); await s.settle(); docs = await s.docsNow();
  await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
  const asks = Object.values(docs).filter(d => d.roster === 'ask' && d.turns && d.turns.includes('dTim'));
  check(docs['rosterPeriods/2031-01'].state === 'published' && docs['assignments/dTim'].state === 'published' && asks.length === 1 && asks[0].to.join() === 'p14', 'Publish: the month and its turns go out, and each person gets one message');
  check(!(await s.page.$('.ro-month-teams')) && !(await s.page.$('[data-act="rosters:startdraft"][data-m="2031-01"]')), 'a published month shows no team chips, and its main button never offers its own month as a draft');
  check((await s.page.textContent('.ro-month')).includes('Published – volunteers can see it and answer.'), 'a published month says so in one line: volunteers can see it and answer');
  check(!!(await s.page.$('.ro-month [data-act="rosters:startdraft"][data-m="2031-02"]')) && /Start a draft for February 2031/.test(await s.page.textContent('.ro-month')), 'straight after publishing a coming month, the button offers the month after');
  docs = await s.docsNow(); check(docs['rosterPeriods/2031-01'].state === 'published' && !docs['rosterPeriods/2031-02'], '…and nothing turns the published month back into a draft');
  // After publishing, a change waits: Send updates / Keep quiet
  const published = (d) => { d['rosterPeriods/2031-01'].state = 'published'; d['assignments/dTim'].state = 'published'; d['messages/mTimAsk'] = { kind: 'roster', roster: 'ask', turns: ['dTim'], groupId: '', audience: '', title: 'x', body: 'y', fromId: 'p01', fromName: 'Linda Pillay', to: ['p14'], readBy: ['p01', 'p14'], deliveredBy: ['p01', 'p14'], createdAt: '2031-01-01 08:00' }; };
  const takeOff = async (s) => { await s.page.click('.chip[data-id="dTim"]'); await s.page.waitForSelector('#modal [data-act="rosters:remove"]'); for (let i = 0; i < 4 && (await s.page.$('#modal [data-act="rosters:remove"]')); i++) { await s.page.click('#modal [data-act="rosters:remove"]'); await s.page.waitForTimeout(150); } await s.settle(); };
  await goJan(s); await takeOff(s);
  check(!!(await s.page.$('.ro-late [data-act="rosters:sendupdates"]')) && (await s.page.textContent('.ro-late')).includes('Tim Jacobs') && !Object.values(await s.docsNow()).some(d => d.roster === 'off'), 'a change after publishing waits, showing exactly who will be told');
  await s.page.click('.ro-late [data-act="rosters:sendupdates"]'); await s.settle(); docs = await s.docsNow();
  check(!(await s.page.$('.ro-late')) && !Object.values(docs).some(d => d.roster === 'ask' && d.turns.includes('dTim')), 'Send updates: a message they hadn’t opened is quietly taken back');
  await finish(s);
  s = await session('linda.pillay@example.com', drafts(published));
  await goJan(s); await takeOff(s);
  await s.page.click('.ro-late [data-act="rosters:sendupdates"]'); await s.settle(); docs = await s.docsNow();
  const offs = Object.values(docs).filter(d => d.roster === 'off');
  check(offs.length === 1 && offs[0].to.join() === 'p14' && !(await s.page.$('.ro-late')), 'Send updates tells only the people named (they had read it, so they are told they are no longer needed)');
  await finish(s);
  s = await session('linda.pillay@example.com', drafts(published));
  await goJan(s); await takeOff(s);
  await s.page.click('.ro-late [data-act="rosters:keepquiet"]'); await s.settle(); docs = await s.docsNow();
  check(!Object.values(docs).some(d => d.roster === 'off') && !(await s.page.$('.ro-late')) && !(await s.page.$('#modal .dialog')), 'Keep quiet: a single small correction goes in one tap, and nobody is told');
  await finish(s);
  // The scheduled person's window on a phone: two answers of one width side by side, then the full-width rows
  s = await session('linda.pillay@example.com', drafts(published)); await s.page.setViewportSize({ width: 390, height: 844 });
  await goJan(s);
  for (const lang of ['en', 'af', 'zu', 'xh', 'st']) {
    await s.page.evaluate(l => { Hub.closeModal(); I18n.set(l); Store.pref('lang', l); Hub.render(); }, lang);
    await s.page.waitForTimeout(400); await s.settle();   // a language's words may arrive a moment later and draw the page again
    await s.page.click('.chip[data-id="dTim"]');
    await s.page.waitForSelector('#modal .slot-foot'); await s.page.waitForTimeout(350);   // the window has finished coming in
    const box = await s.page.evaluate(() => {
      const d = document.querySelector('#modal .dialog'), r = d.getBoundingClientRect(), rect = e => e.getBoundingClientRect();
      return { answers: [...d.querySelectorAll('.slot-answers .btn')].map(rect).map(b => ({ w: b.width, top: b.top })), rows: [...d.querySelectorAll('.slot-row')].map(rect).map(b => b.height),
        out: [...d.querySelectorAll('.slot-foot *')].filter(e => { const b = rect(e); return b.width && (b.left < r.left - 0.5 || b.right > r.right + 0.5); }).length + [...d.querySelectorAll('.slot-foot .btn')].filter(e => e.scrollWidth > e.clientWidth + 1).length + (d.scrollWidth > d.clientWidth + 1 ? 1 : 0) };
    });
    check(box.out === 0 && box.rows.length === 2 && box.rows.every(h => h >= 44), lang + ': nothing sticks out of the scheduled person’s window, and its rows are at least 44 px high');
    if (lang === 'en') check(box.answers.length === 2 && Math.abs(box.answers[0].w - box.answers[1].w) < 1 && Math.abs(box.answers[0].top - box.answers[1].top) < 1, 'Can’t make it and Accepted are equal in width and side by side');
  }
  await finish(s);

  {
  // Don’t tell them says who will not be told before it does it (step 13b)
  const qWaiting = s => s.page.evaluate(() => Store.rosterLate().length);
  const qMessages = async s => Object.keys(await s.docsNow()).filter(k => k.startsWith('messages/')).length;
  const qThree = async (s) => {
    await goJan(s);
    await s.page.evaluate(() => { Store.put('services', { id: 'svEve', date: '2031-01-05', time: '17:00', name: 'Evening service' }); });
    for (const [sid, who] of [['svJan', 'p14'], ['svEve', 'p14'], ['svJan', 'p19']]) {
      await s.page.evaluate(([sid, who]) => { const a = Store.put('assignments', { serviceId: sid, positionId: sid === 'svEve' || who === 'p14' ? 'door' : 'sound', personId: who, status: 'pending', source: 'manual' }); window.__asked = (window.__asked || []).concat(a.id); }, [sid, who]);
    }
    await s.page.evaluate(() => { const list = window.__asked.map(id => { const a = Store.get('assignments', id); return { id, kind: 'ask', month: '2031-01', date: Store.get('services', a.serviceId).date, a: { id, serviceId: a.serviceId, positionId: a.positionId, personId: a.personId, status: 'pending' } }; }); Store.rosterLate(list); Hub.render(); });
    await s.settle();
  };
  s = await session('linda.pillay@example.com', drafts(d => { published(d); delete d['assignments/dTim']; delete d['messages/mTimAsk']; }));
  await qThree(s);
  let qBar = await s.page.textContent('.ro-late'), qSent = await qMessages(s);
  check(/3 changes since publishing/.test(qBar) && /Door · [^<]*, 09:30/.test(qBar) && /Door · [^<]*, 17:00/.test(qBar), 'one person at two services on a day: each line says the time (' + qBar + ')');
  await s.page.click('.ro-late [data-act="rosters:keepquiet"]'); await s.page.waitForSelector('#modal .dlg-foot');
  let qWin = (await s.page.textContent('#modal')).replace(/\s+/g, ' ');
  check(/Don’t tell 2 people\?/.test(qWin) && /, 17:00/.test(qWin) && /They stay on the roster and can see it in the app, but get no message\./.test(qWin), 'Don’t tell them opens a window first: how many people, the same lines, and what follows');
  check(/2 people were asked to serve\. They will not hear about it\./.test(await s.page.textContent('#modal .note.warn')), '…with an amber line saying how many were asked to serve');
  check((await qWaiting(s)) === 3 && (await qMessages(s)) === qSent && !!(await s.page.$('.ro-late')), '…and nothing is sent or dropped until it is confirmed');
  check((await s.page.$$('#modal .dlg-foot .btn.main')).length === 1 && (await s.page.textContent('#modal .dlg-foot .btn.main')).trim() === 'Send updates instead', '…the one main button is Send updates instead');
  await s.page.click('#modal .dlg-foot [data-act="hub:close"]'); await s.settle();
  check((await qWaiting(s)) === 3 && !!(await s.page.$('.ro-late')), 'Cancel leaves the changes waiting');
  await s.page.click('.ro-late [data-act="rosters:keepquiet"]'); await s.page.click('#modal [data-act="rosters:sendupdates"]'); await s.settle();
  check((await qMessages(s)) > qSent && !(await qWaiting(s)) && !(await s.page.$('#modal .dialog')) && !(await s.page.$('.ro-late')), 'Send updates instead tells them');
  await finish(s);
  s = await session('linda.pillay@example.com', drafts(d => { published(d); delete d['assignments/dTim']; delete d['messages/mTimAsk']; }));
  await s.page.setViewportSize({ width: 390, height: 844 }); await qThree(s); qSent = await qMessages(s);
  await s.page.click('.ro-late [data-act="rosters:keepquiet"]'); await s.page.waitForSelector('#modal [data-act="rosters:quietgo"]'); await s.page.waitForTimeout(400);
  check(await s.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('#modal .dlg-foot .btn')].every(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; })), 'at 390px the window fits, with its three buttons in view');
  if (process.env.SHOTS) await s.page.screenshot({ path: process.env.SHOTS + '/dont-tell-phone.png' });
  await s.page.click('#modal [data-act="rosters:quietgo"]'); await s.settle();
  check((await qMessages(s)) === qSent && !(await qWaiting(s)) && !(await s.page.$('.ro-late')), 'Don’t tell them in the window: nobody is told');
  await finish(s);
  // More than three changes: one compact bar, the list behind Show list, and the same two choices
  const qFive = async s => { await qThree(s); await s.page.evaluate(() => {
    Store.put('services', { id: 'svNoon', date: '2031-01-12', time: '09:30', name: 'Morning service' });
    const more = [['p20', 'door'], ['p15', 'sound']].map(([personId, positionId]) => Store.put('assignments', { serviceId: 'svNoon', positionId, personId, status: 'pending', source: 'manual' }));
    Store.rosterLate(Store.rosterLate().concat(more.map(a => ({ id: a.id, kind: 'ask', month: '2031-01', date: '2031-01-12', a: { id: a.id, serviceId: a.serviceId, positionId: a.positionId, personId: a.personId, status: 'pending' } })))); Hub.render(); }); await s.settle(); };
  s = await session('linda.pillay@example.com', drafts(d => { published(d); delete d['assignments/dTim']; delete d['messages/mTimAsk']; }));
  await s.page.setViewportSize({ width: 390, height: 844 }); await qFive(s); qSent = await qMessages(s); qBar = await s.page.textContent('.ro-late');
  check(/5 changes since publishing/.test(qBar) && /Nobody has been told yet/.test(qBar) && /Show list/.test(qBar) && !(await s.page.$('.ro-late li')) && !/Tim Jacobs/.test(qBar), 'five changes: one compact bar, the list closed at first (' + qBar + ')');
  check((await s.page.$eval('.ro-late', e => e.getBoundingClientRect().height)) < 230, '…small enough to leave the roster in sight on a phone');
  if (process.env.SHOTS) await s.page.locator('.ro-late').screenshot({ path: process.env.SHOTS + '/late-closed.png' });
  await s.page.click('[data-act="rosters:latelist"]'); qBar = await s.page.textContent('.ro-late');
  check((await s.page.$$('.ro-late li')).length === 5 && /Tim Jacobs/.test(qBar) && /Hide list/.test(qBar) && await s.page.getAttribute('[data-act="rosters:latelist"]', 'aria-expanded') === 'true', 'Show list opens the same list in place');
  if (process.env.SHOTS) await s.page.locator('.ro-late').screenshot({ path: process.env.SHOTS + '/late-open.png' });
  await s.page.click('[data-act="rosters:latelist"]'); check(!(await s.page.$('.ro-late li')), '…and Hide list closes it');
  await s.page.click('[data-act="rosters:latelist"]'); await s.go('home'); await s.go('rosters'); await s.page.waitForSelector('.ro-late');
  check(!(await s.page.$('.ro-late li')), 'left and opened again: closed, as at first');
  await s.page.click('.ro-late [data-act="rosters:keepquiet"]'); await s.page.waitForSelector('#modal [data-act="rosters:quietgo"]');
  check(/Don’t tell 4 people\?/.test(await s.page.textContent('#modal')) && (await qWaiting(s)) === 5, 'Don’t tell them, with the list closed, still asks first and says who');
  await s.page.click('#modal [data-act="hub:close"]'); await s.page.waitForFunction(() => !document.querySelector('#modal .overlay')); await s.page.click('.ro-late [data-act="rosters:sendupdates"]'); await s.settle();
  check((await qMessages(s)) > qSent && !(await qWaiting(s)) && !(await s.page.$('.ro-late')), 'Send updates, with the list closed, tells them all');
  await finish(s);
  // Someone who had said yes is taken off: the window says so
  s = await session('linda.pillay@example.com', drafts(d => { published(d); d['assignments/dTim'].status = 'accepted'; }));
  await goJan(s); await takeOff(s);
  await s.page.click('.ro-late [data-act="rosters:keepquiet"]'); await s.page.waitForSelector('#modal .dlg-foot');
  qWin = (await s.page.textContent('#modal')).replace(/\s+/g, ' ');
  check(/Don’t tell 1 person\?/.test(qWin) && /1 person was taken off after saying yes\./.test(qWin) && /Your changes stay and show in the app/.test(qWin) && !/They stay on the roster/.test(qWin) && (await qWaiting(s)) === 1, 'taken off after saying yes: the window opens and says so');
  await finish(s);
  }

  /* ---------- waiting changes are kept on this device until someone chooses ---------- */
  // A reload, with the database as it is now (the stand-in starts again from what it is given)
  const reload = async (s) => {
    await s.settle(); const now = await s.docsNow();
    await s.page.addInitScript(d => { Object.keys(window.__fake.docs).forEach(k => delete window.__fake.docs[k]); window.__fake.seed(d); }, now);
    await s.page.reload(); await s.page.waitForSelector('.app'); await s.settle();
  };
  const notes = async (s, kind) => Object.values(await s.docsNow()).filter(d => d.roster === kind);
  const kept = s => s.page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('church_hub_late:')).map(k => localStorage.getItem(k)).join(''));
  s = await session('linda.pillay@example.com', drafts(published));
  await goJan(s); await takeOff(s);
  await reload(s); await goJan(s);
  let bar = (await s.page.$('.ro-late')) ? await s.page.textContent('.ro-late') : '';
  check(/January 2031/.test(bar) && /Tim Jacobs/.test(bar) && !!(await s.page.$('.ro-late [data-act="rosters:sendupdates"]')) && !!(await s.page.$('.ro-late [data-act="rosters:keepquiet"]')), 'after a reload the waiting change is still at the top, with the month, who will be told and both buttons');
  await s.go('home'); await s.go('rosters'); await s.page.waitForSelector('.ro-late');
  check(!(await notes(s, 'off')).length, '…and nothing has been sent by itself');
  check(!/Jacobs/.test(await kept(s)), '…and what is kept on the device holds no names');
  await s.page.click('.ro-late [data-act="rosters:sendupdates"]'); await reload(s); await goJan(s);
  check((await notes(s, 'off')).length === 1 && !(await s.page.$('.ro-late')) && !(await kept(s)), 'Send updates after a reload tells them once, and the list is cleared');
  await finish(s);
  s = await session('linda.pillay@example.com', drafts(published));
  await goJan(s); await takeOff(s); await reload(s); await goJan(s);
  await s.page.click('.ro-late [data-act="rosters:keepquiet"]'); await reload(s); await goJan(s);
  check(!(await notes(s, 'off')).length && !(await s.page.$('.ro-late')) && !(await kept(s)), 'Keep quiet after a reload: nobody is told, and the list stays cleared');
  await finish(s);

  // Someone put on after publishing: never told twice
  const addOne = async (s) => {
    await s.page.click('[data-act="rosters:assign"][data-s="svJan"]'); await s.page.waitForSelector('#modal [data-act="rosters:pick"]');
    const who = await s.page.getAttribute('#modal [data-act="rosters:pick"]', 'data-person');
    await s.page.click('#modal [data-act="rosters:pick"]'); await s.settle();
    const d = await s.docsNow(), id = Object.keys(d).find(k => /^assignments\//.test(k) && d[k].serviceId === 'svJan' && d[k].personId === who && k !== 'assignments/dTim').split('/')[1];
    return { who, id };
  };
  const asksFor = async (s, x) => (await notes(s, 'ask')).concat(await notes(s, 'remind')).filter(m => m.turns.includes(x.id)).length;
  s = await session('linda.pillay@example.com', drafts(published));
  await goJan(s); let x = await addOne(s);
  await reload(s); await goJan(s);
  check(!!(await s.page.$('.ro-late')) && !(await asksFor(s, x)), 'someone added after publishing waits too, through a reload');
  check(!(await s.page.$('.ro-sum [data-act="rosters:remind"]')) || !/Tim Jacobs/.test(await s.page.textContent('.ro-late')), 'the summary offers Remind only for people who were asked');
  if (await s.page.$('.ro-sum [data-act="rosters:remind"]')) await s.page.click('.ro-sum [data-act="rosters:remind"]');
  await s.page.waitForTimeout(200);
  if (await s.page.$('#modal [data-act="rosters:remindnow"]')) await s.page.click('#modal [data-act="rosters:remindnow"]');
  await s.settle();
  check(!(await asksFor(s, x)), 'Remind leaves out someone who hasn’t been asked yet');
  await s.page.click('.ro-late [data-act="rosters:sendupdates"]'); await reload(s); await goJan(s);
  check((await asksFor(s, x)) === 1 && !(await s.page.$('.ro-late')), 'Send updates asks them once');
  await s.page.click('[data-act="rosters:startdraft"]').catch(() => {});
  await s.page.evaluate(() => Store.setRosterMonth('2031-01', 'ready')); await s.settle(); await goJan(s);
  await s.page.click('[data-act="rosters:greenlight"]'); await s.page.click('#modal [data-act="rosters:publishgo"]'); await s.settle();
  await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
  check((await asksFor(s, x)) === 1, 'publishing the month again doesn’t ask them a second time');
  await finish(s);
  // Already told by the time they come back (here: a message is there): not listed, not sent again
  s = await session('linda.pillay@example.com', drafts(published));
  await goJan(s); x = await addOne(s);
  await s.page.evaluate(v => { Store.put('messages', Msg.rosterNote('ask', [v.who], [v.id], Hub.user(), 'x', 'y')); }, x);
  await reload(s); await goJan(s);
  check(!(await s.page.$('.ro-late')) && (await asksFor(s, x)) === 1, 'someone who already has the message is not listed again');
  await finish(s);

  /* ---------- published again after it was put back to draft: only new or changed places are asked about (step 18.4) ---------- */
  {
  const askedOf = async (s, id) => Object.values(await s.docsNow()).filter(m => (m.roster === 'ask' || m.roster === 'remind') && (m.turns || []).includes(id)).length;
  const backToDraft = async s => { await s.page.evaluate(() => Store.setRosterMonth('2031-01', 'ready')); await s.settle(); await goJan(s); };
  const publishJan = async s => {
    await s.page.click('[data-act="rosters:greenlight"]'); await s.page.waitForSelector('#modal [data-act="rosters:publishgo"]'); const said = await s.page.textContent('#modal .pub-big');
    await s.page.click('#modal [data-act="rosters:publishgo"]'); await s.page.waitForSelector('#modal .pub-next'); await s.settle(); const after = await s.page.textContent('#modal .pub-facts');
    await s.page.click('#modal .dlg-foot [data-act="hub:close"]'); return { said, after };
  };
  const place = (d, id, personId, positionId) => { d['assignments/' + id] = { serviceId: 'svJan', positionId, personId, status: 'pending', state: 'draft', teamId: 'welcome', periodId: '2031-01' }; };
  // Two devices and two people, each way round: a Roster coordinator can't see the messages the other one sent; an Administrator sees them all
  for (const [first, second] of [['linda.pillay@example.com', 'sipho.dlamini@example.com'], ['sipho.dlamini@example.com', 'linda.pillay@example.com']]) {
    const who = second.startsWith('sipho') ? 'a Roster coordinator' : 'an Administrator';
    let a = await session(first, drafts(d => place(d, 'dSam', 'p19', 'sound')));
    await goJan(a); await a.page.evaluate(() => Store.setRosterMonth('2031-01', 'ready')); await a.settle(); await goJan(a);
    await publishJan(a);
    check((await askedOf(a, 'dTim')) === 1 && (await askedOf(a, 'dSam')) === 1, 'published once: both are asked');
    // After publishing: one more is added and told, another is added and not told yet
    const told = await addOne(a); await a.page.click('.ro-late [data-act="rosters:sendupdates"]'); await a.settle();
    const waits = await addOne(a);
    check(told.id !== waits.id && (await askedOf(a, told.id)) === 1 && !(await askedOf(a, waits.id)), '…later one more is told, and another is still waiting for Send updates');
    const plan = await a.page.evaluate(id => { const t = Store.get('assignments', id), s = Store.get('services', t.serviceId), cfg = Object.assign({}, Store.rosterConfig(), { remindOn: true }); return Remind.plan(t, { svc: s, period: Store.get('rosterPeriods', '2031-01'), away: [], cfg }, 0).map(x => x.kind); }, waits.id);
    check(!plan.includes('nudge') && plan.includes('first'), '…who is never reminded that they haven’t answered, as nobody asked them; the reminder before the service stays');
    await a.page.evaluate(() => { const t = JSON.parse(JSON.stringify(Store.get('assignments', 'dTim'))); t.status = 'accepted'; Store.put('assignments', t); }); await a.settle();
    const now = await a.docsNow(); await finish(a);
    // The other device: the database as it is now, and nothing of what the first device remembers
    const b = await session(second, now); await goJan(b); await backToDraft(b);
    const fresh = await b.page.evaluate(() => Store.put('assignments', { serviceId: 'svJan', positionId: 'sound', personId: 'p14', status: 'pending', source: 'manual' }).id); await b.settle(); await goJan(b);
    const words = await publishJan(b), d = await b.docsNow();
    check((await askedOf(b, 'dTim')) === 1 && d['assignments/dTim'].status === 'accepted', 'published again by ' + who + ' on another device: someone who said yes keeps it and hears nothing');
    check((await askedOf(b, 'dSam')) === 1 && (await askedOf(b, told.id)) === 1, '…someone who was asked and hasn’t answered isn’t asked again, also when they were asked after publishing');
    check((await askedOf(b, fresh)) === 1 && (await askedOf(b, waits.id)) === 1, '…only the new place, and the one nobody was told about, are asked');
    check(/^2 people will be told/.test(words.said) && /2 people told in Messages/.test(words.after), '…and the window says so before and after (' + words.said + ')');
    check(d['assignments/' + waits.id].askedAt <= Date.now() + 6e5, '…and the record says when they were asked');
    await backToDraft(b); const third = await publishJan(b);
    check((await askedOf(b, waits.id)) === 1 && (await askedOf(b, fresh)) === 1 && /Nobody will be told/.test(third.said), '…and a third time nobody is asked');
    const later = await b.docsNow(); await finish(b);
    // Back on the first device, which still remembers a line: the other one has asked them since
    const c = await session(first, later);
    await c.page.evaluate(x => { const t = Store.get('assignments', x); Store.rosterLate([{ id: x, kind: 'ask', at: t.askedAt - 60000, month: '2031-01', date: '2031-01-05', a: { id: x, serviceId: t.serviceId, positionId: t.positionId, personId: t.personId, status: 'pending', state: 'published' } }]); }, waits.id);
    await goJan(c); check(!(await c.page.$('.ro-late')), '…the first device no longer lists them as waiting'); await finish(c);
  }
  // Publishing goes through but the database refuses a message: that person stays on the list, on any device
  s = await session('sipho.dlamini@example.com', drafts()); await goJan(s); await s.page.evaluate(() => Store.setRosterMonth('2031-01', 'ready')); await s.settle(); await goJan(s);
  await s.page.evaluate(() => { window.__fake.failWrite = /^messages\//; });
  let pubWords = await publishJan(s);
  check(/1 person could not be told/.test(pubWords.after) && !/told in Messages/.test(pubWords.after) && /Tim Jacobs/.test(await s.page.textContent('.ro-late')), 'publishing: a message the database refuses is not counted, and the person waits under Send updates');
  await s.page.evaluate(() => { window.__fake.failWrite = null; }); const refusedDocs = await s.docsNow(); await finish(s);
  s = await session('linda.pillay@example.com', refusedDocs); await goJan(s); await backToDraft(s); await publishJan(s);
  check((await askedOf(s, 'dTim')) === 1, '…and publishing again from another device asks them, as nobody had'); await finish(s);

  /* ---------- Don’t tell them: no message now, but reminded to answer as anyone who was asked (step 18.4b) ---------- */
  const planOf = (s, id) => s.page.evaluate(id => { const t = Store.get('assignments', id), sv = Store.get('services', t.serviceId); return Remind.plan(t, { svc: sv, period: Store.get('rosterPeriods', '2031-01'), away: [], cfg: Store.rosterConfig() }, 0).map(x => x.kind).join(); }, id);
  const quietNow = async s => { await s.page.click('.ro-late [data-act="rosters:keepquiet"]'); await s.page.waitForSelector('#modal [data-act="rosters:quietgo"]'); const w = (await s.page.textContent('#modal')).replace(/\s+/g, ' '); return w; };
  for (const [first, second] of [['linda.pillay@example.com', 'sipho.dlamini@example.com'], ['sipho.dlamini@example.com', 'linda.pillay@example.com']]) {
    let a = await session(first, drafts(d => { published(d); d['rosterConfig/main'].remindOn = true; })); await goJan(a);
    const quiet = await addOne(a), count = Object.keys(await a.docsNow()).filter(k => k.startsWith('messages/')).length;
    check((await planOf(a, quiet.id)) === 'first,last,day', 'still waiting under Send updates: no “you haven’t answered” reminder');
    let w = await quietNow(a);
    check(/They get no message now\. They are still reminded to answer before the day\./.test(w) && !/will not hear about it/.test(w), 'the window says they get no message now and are still reminded');
    await a.page.click('#modal .dlg-foot [data-act="hub:close"]'); await a.settle();
    check((await a.docsNow())['assignments/' + quiet.id].askedAt === 9999999999999, 'Cancel changes nothing: nobody has dealt with it yet');
    // Offline the choice can't be kept, so the line stays
    await a.page.context().setOffline(true); await a.page.waitForFunction(() => Store.offline());
    await quietNow(a); await a.page.click('#modal [data-act="rosters:quietgo"]'); await a.page.waitForTimeout(200);
    check(!!(await a.page.$('.ro-late')) && /offline/.test(await a.page.textContent('#toast')), '…offline the line stays, and it says why');
    await a.page.context().setOffline(false); await a.page.waitForFunction(() => !Store.offline()); await a.settle();
    await quietNow(a); await a.page.click('#modal [data-act="rosters:quietgo"]'); await a.settle();
    let d = await a.docsNow(); const at = d['assignments/' + quiet.id].askedAt;
    check(Math.abs(at - Date.now()) < 6e5 && d['assignments/' + quiet.id].status === 'pending' && !(await a.page.$('.ro-late')), 'Don’t tell them: the place carries the time of the choice');
    check((await planOf(a, quiet.id)) === 'nudge,first,last,day', '…so the week-before reminder comes, as for anyone who was asked');
    check(!(await askedOf(a, quiet.id)) && Object.keys(d).filter(k => k.startsWith('messages/')).length === count, '…and nobody is sent a message at that moment');
    const waits = await addOne(a); d = await a.docsNow(); await finish(a);
    const b = await session(second, d); await goJan(b); await backToDraft(b); const words = await publishJan(b);
    check(!(await askedOf(b, quiet.id)) && (await askedOf(b, waits.id)) === 1 && /^1 person will be told/.test(words.said), 'published again on another device: not asked again, only the one still waiting is (' + words.said + ')');
    await finish(b);
  }
  // The window in every language on a phone: the words fit, also with somebody taken off in the same list
  s = await session('linda.pillay@example.com', drafts(d => { published(d); d['rosterConfig/main'].remindOn = true; d['messages/mTimAsk'].readBy.push('p05'); }));
  await s.page.setViewportSize({ width: 390, height: 844 }); await goJan(s); await takeOff(s); await addOne(s);
  for (const lang of ['en', 'af', 'zu', 'xh', 'st']) {
    await s.page.evaluate(async l => { await I18n.set(l); Hub.render(); }, lang); await s.settle(); const w = await quietNow(s);
    check(await s.page.evaluate(() => { const m = document.querySelector('#modal .dialog'); return document.documentElement.scrollWidth <= innerWidth && m.scrollWidth <= m.clientWidth + 1; }), 'at 390px the window fits in ' + lang);
    check((lang === 'en') === /Nobody here gets a message now\. Those asked to serve are still reminded to answer before the day\./.test(w), '…and says who is still reminded, in ' + lang);
    if (process.env.SHOTS) await s.page.screenshot({ path: process.env.SHOTS + '/quiet-' + lang + '.png' });
    await s.page.click('#modal .dlg-foot [data-act="hub:close"]'); await s.settle();
  }
  await finish(s);

  /* ---------- Send updates: a line goes only once the database has its message ---------- */
  const twoLines = async (who) => {
    const s = await session(who, drafts(d => { published(d); d['messages/mTimAsk'].readBy.push('p05'); })); await goJan(s);
    await takeOff(s); const x = await addOne(s); return { s, x };
  };
  let { s: u, x: put } = await twoLines('sipho.dlamini@example.com');
  await u.page.evaluate(() => { window.__fake.failWrite = /^messages\//; });
  await u.page.click('.ro-late [data-act="rosters:sendupdates"]'); await u.settle();
  let line = (await u.page.$('.ro-late')) ? await u.page.textContent('.ro-late') : '', pop = await u.page.textContent('#toast');
  check(/2 changes since publishing/.test(line) && /2 people could not be told/.test(pop) && !/told in Messages/.test(pop), 'Send updates: both messages refused – both lines stay, and it says so plainly (' + pop + ')');
  await reload(u); await goJan(u);
  check(/2 changes since publishing/.test((await u.page.$('.ro-late')) ? await u.page.textContent('.ro-late') : ''), '…also after a reload');
  // One is refused, the other is not
  await u.page.evaluate(() => { let n = 0; window.__fake.failWrite = { test: p => /^messages\//.test(p) && n++ === 0 }; });
  await u.page.click('.ro-late [data-act="rosters:sendupdates"]'); await u.settle(); pop = await u.page.textContent('#toast');
  check(/1 change since publishing/.test(await u.page.textContent('.ro-late')) && /1 person told in Messages/.test(pop) && /1 person could not be told/.test(pop), '…one refused: only that line stays, and one person is counted as told (' + pop + ')');
  await u.page.evaluate(() => { window.__fake.failWrite = null; });
  await u.page.click('.ro-late [data-act="rosters:sendupdates"]'); await u.settle();
  check(!(await u.page.$('.ro-late')) && (await notes(u, 'off')).length === 1 && (await askedOf(u, put.id)) === 1 && !(await kept(u)), '…and trying again tells the last one: each heard once, and the list is empty');
  await finish(u);
  // Two quick taps, and an answer that takes its time
  ({ s: u, x: put } = await twoLines('sipho.dlamini@example.com'));
  await u.page.evaluate(() => { window.__fake.slowWrite = /^messages\//; const b = document.querySelector('.ro-late [data-act="rosters:sendupdates"]'); b.click(); b.click(); });
  await u.page.waitForTimeout(150);
  line = (await u.page.$('.ro-late')) ? await u.page.textContent('.ro-late') : '';
  check(/2 changes since publishing/.test(line) && /Sending…/.test(line), 'while the database hasn’t answered the lines stay, and the button says Sending…');
  await u.page.evaluate(() => { const b = document.querySelector('.ro-late [data-act="rosters:sendupdates"]'); if (b) b.click(); });
  await u.page.evaluate(() => window.__fake.letWrite()); await u.settle();
  check((await notes(u, 'off')).length === 1 && (await askedOf(u, put.id)) === 1 && !(await u.page.$('.ro-late')), 'two quick taps send once');
  await finish(u);
  }

  // Signing out warns, and forgets; a shared or public computer keeps nothing
  s = await session('linda.pillay@example.com', drafts(published));
  await goJan(s); await takeOff(s);
  await s.page.evaluate(() => { const b = document.createElement('button'); b.dataset.act = 'hub:signout'; b.id = 't-out'; document.querySelector('main').appendChild(b); b.click(); });
  await s.page.waitForSelector('#modal [data-act="hub:signoutyes"]');
  check(/1 roster change is still waiting/.test(await s.page.textContent('#modal')), 'signing out says a roster change is still waiting');
  await s.page.click('#modal [data-act="hub:signoutyes"]'); await s.page.waitForSelector('.signin-card h1');
  check(!(await kept(s)), '…and forgets it');
  await s.close();
  s = await session('linda.pillay@example.com', drafts(published));
  await s.page.evaluate(() => localStorage.setItem('church_hub_shared_computer', '1'));
  await goJan(s); await takeOff(s);
  check(/shared or public computer/.test(await s.page.textContent('.ro-late')) && !(await kept(s)), 'on a shared or public computer nothing is kept, and the bar says to choose now');
  await finish(s);

  /* ---------- taking someone off a role (Gemini’s review) ---------- */
  const onDoor = d => { published(d); d['skills/kDoorTim'] = { personId: 'p14', positionId: 'door', frequency: 'monthly' };
    d['services/svFeb'] = { date: '2031-02-02', time: '09:30', name: 'Morning service' }; d['rosterPeriods/2031-02'] = { state: 'draft', teams: {} };
    d['assignments/dFeb'] = { serviceId: 'svFeb', positionId: 'door', personId: 'p14', status: 'pending', state: 'draft', teamId: 'welcome', periodId: '2031-02' }; };
  s = await session('linda.pillay@example.com', drafts(onDoor));
  await s.go('rosters/teams'); await s.page.waitForSelector('.pos-names');
  const openX = async () => { await s.page.evaluate(() => document.querySelectorAll('.pos-names').forEach(d => { d.open = true; })); await s.page.click('[data-act="rosters:unskill"][data-id="kDoorTim"]'); await s.page.waitForSelector('#modal [data-act="rosters:unskillgo"]'); };
  await openX();
  let said = await s.page.textContent('#modal'); docs = await s.docsNow();
  check(/Take Tim Jacobs off/.test(said) && /1 scheduled position not yet published/.test(said) && /Send updates/.test(said) && !!docs['skills/kDoorTim'] && !!docs['assignments/dFeb'], 'taking someone off a role asks first, and says what happens to their turns');
  await s.page.click('#modal [data-act="rosters:unskillgo"]'); await s.settle(); docs = await s.docsNow();
  check(!docs['skills/kDoorTim'] && !docs['assignments/dFeb'] && !docs['assignments/dTim'] && !(await notes(s, 'off')).length, 'their draft and published turns for the role go, and nobody is told yet');
  await goJan(s);
  check(/Tim Jacobs/.test(await s.page.textContent('.ro-late')), '…the published one waits for Send updates');
  check((await s.page.$$('.ro-late')).length === 1, '…and a turn nobody was ever sent a message about is not listed as someone who will be told');
  await s.page.click('.ro-late [data-act="rosters:sendupdates"]'); await s.settle();
  const off = await notes(s, 'off');
  check(off.length === 1 && off[0].turns.join() === 'dTim', '…and only that one is told about');
  await finish(s);
  // Cancelling a service in a month not yet published tells nobody
  s = await session('linda.pillay@example.com', drafts());
  await goJan(s);
  await s.page.click('th.svc-col [data-act="rosters:cancelsvc"]'); await s.page.waitForSelector('#cx-why');
  check(!(await s.page.$('#cx-tell')), 'cancelling a service nobody has been told about offers no message');
  await finish(s);

  // Edit volunteering → taking someone off a position says what happens to their places first (step 11)
  s = await session('linda.pillay@example.com', drafts());
  await s.go('people/p/p14'); await s.page.click('[data-act="people:volunteer"]');
  const off14 = '#modal .vol-row[data-p="door"] [data-act="people:voloff"]';
  const offWas = await s.atRest();
  await s.page.click(off14); await s.page.waitForSelector('#modal [data-act="people:voloffgo"]');
  const offAsk = await s.page.textContent('#modal .dialog');
  check(/1 draft place will be cleared\./.test(offAsk) && /1 published place stays until they tap “I can’t make it”\./.test(offAsk) && /Nobody is sent a message\. The church office sees a line about it\./.test(offAsk), 'taking someone off a position: how many draft places are cleared, how many published ones stay, and the office’s line');
  await s.page.click('#modal .dlg-foot [data-act="people:volunteer"]');
  check(await s.atRest() === offWas && !!(await s.page.$(off14)), '…Cancel leaves them serving, and nothing is cleared');
  await s.page.click(off14); await s.page.click('#modal [data-act="people:voloffgo"]'); await s.settle();
  check(await has(s, 'dTim', false) && await has(s, 'kTim', true), '…then the draft place is cleared and the published one stays');
  await finish(s);

  // Who rosters each department, and the church's one switch (Set up)
  s = await session('linda.pillay@example.com', drafts());
  await s.go('rosters/setup'); await s.page.waitForSelector('#setup-who .setup-dept');
  const rows = await s.page.$$eval('#setup-who .setup-dept', els => els.map(e => ({ who: [...e.querySelectorAll('[data-act="rosters:teamby"]')].map(b => b.textContent).join('|'), leader: !!e.querySelector('[data-act="rosters:leaderadd"]'), when: e.querySelectorAll('[data-act="rosters:teamwhen"]').length })));
  check(rows.length === (await s.page.evaluate(() => Store.list('teams').length)) && rows.every(r => r.who === 'Office|Department leaders' && r.leader && r.when === 3), 'Set up: a row per department – Office or Department leaders, Let a leader roster it, and When someone can’t make it');
  check(/Let a leader roster Welcome/.test(await s.page.textContent('.setup-dept[data-dept="welcome"]')), '…the button names the department it hands over');
  // Folded: one row a department with what is chosen now; one is open at a time, and it stays open when the page is drawn again
  const folded = () => s.page.$$eval('.setup-dept[open]', els => els.map(e => e.dataset.dept).join()), nowOf = id => s.page.textContent('.setup-dept[data-dept="' + id + '"] > summary small');
  check(await folded() === '' && await nowOf('welcome') === 'Church office · tells the leader' && await nowOf('tech') === 'Tim Jacobs · tells the leader' && !(await s.page.isVisible('.setup-dept[data-dept="welcome"] .team-who')), 'Set up: every department is folded to one row that says what is chosen now');
  await openDept(s, 'tech'); await openDept(s, 'welcome'); await s.page.waitForFunction(() => document.querySelectorAll('.setup-dept[open]').length === 1);
  check(await folded() === 'welcome', '…opening one closes the other');
  await s.page.evaluate(() => Hub.render()); check(await folded() === 'welcome', '…and it stays open when the page is drawn again');
  // Each of these asks first (step 11): what changes, for whom, what stays, whether anyone is told – and Cancel leaves everything alone
  const win = async (tap) => { await s.page.click(tap); await s.page.waitForSelector('#modal .dlg-body.sure'); return s.page.textContent('#modal .dialog'); };
  const cancel = async () => { await s.page.click('#modal .dlg-foot [data-act="hub:close"]'); await s.settle(); };
  const go = async (act) => { await s.page.click('#modal [data-act="rosters:' + act + '"]'); await s.settle(); docs = await s.docsNow(); };
  const same = async (before) => await s.atRest() === before;   // the whole database, before the window opened and after Cancel
  const msgs = async () => Object.keys(await s.docsNow()).filter(k => k.startsWith('messages/')).length;
  const byChip = v => '.team-who [data-act="rosters:teamby"][data-id="welcome"][data-v="' + v + '"]';
  let was = await s.atRest(), sent = await msgs(), winText = await win(byChip('leaders'));
  check(/Let department leaders roster Welcome\?/.test(winText) && /No leader is chosen yet, so the church office still makes this roster/.test(winText) && /Drafts already made stay\. Nobody is sent a message\./.test(winText) && /Cancel.*Choose Department leaders/.test(winText), 'Office → Department leaders asks first: who makes the roster, drafts stay, nobody is told');
  await cancel();
  check(await same(was) && await s.page.getAttribute(byChip('office'), 'aria-pressed') === 'true', '…Cancel leaves the department with the office');
  await win(byChip('leaders')); await go('teambygo');
  check(docs['teams/welcome'].rosteredBy === 'leaders' && await msgs() === sent && !(await s.page.$('#modal .dialog:not(.leaving)')), 'a team can be switched to Team leaders');
  check(await nowOf('welcome') === 'Department leaders (nobody chosen yet) · tells the leader', '…and its row says so, and that nobody is chosen yet');
  await s.page.click(byChip('leaders')); await s.settle();
  check(!(await s.page.$('#modal .dlg-body.sure')), '…and tapping the choice it already has asks nothing');
  const drop = '#setup-who [data-act="rosters:leaderdrop"][data-id="tech"][data-person="p14"]', dropName = (await s.docsNow())['teams/tech'].name;
  await openDept(s, 'tech');
  was = await s.atRest(); winText = await win('#setup-who [data-act="rosters:teamby"][data-id="tech"][data-v="office"]');
  check(winText.includes('Let the church office roster ' + dropName + '?') && winText.includes('The church office will make ' + dropName + '’s roster.') && /Tim Jacobs can no longer change it\. Nobody is removed as a leader\./.test(winText) && /Drafts already made stay/.test(winText) && /Let the office roster/.test(winText), 'Department leaders → Office asks first, naming the leader');
  await cancel();
  check(await same(was), '…and Cancel changes nothing');
  await s.page.evaluate(() => Store.setTeamLeaders('welcome', ['p14'])); await s.settle();
  winText = await win(drop);
  check(/They can no longer make this department’s roster\./.test(winText) && /They still lead Welcome, so they can still see drafts\./.test(winText), 'removing someone who leads another department too says they still see drafts');
  await cancel(); await s.page.evaluate(() => Store.setTeamLeaders('welcome', [])); await s.settle();
  was = await s.atRest(); winText = await win(drop);
  check(winText.includes('Remove Tim Jacobs as a leader of ' + dropName + '?') && /They lose this department’s roster and other departments’ drafts at once\./.test(winText) && /They are its only leader, so the church office makes this roster until another leader is chosen\./.test(winText) && /already on the roster stay\. Nobody is sent a message\./.test(winText) && /Remove as leader/.test(winText), 'removing the last leader asks first: what they lose, and that the office makes the roster meanwhile');
  await cancel();
  check(await same(was) && !!(await s.page.$(drop)), '…Cancel keeps them as a leader');
  await win(drop); await go('leaderdropgo');
  check(!docs['teams/tech'].leaderIds.length && !docs['rosterConfig/leaders'].by.tech && !(await s.page.$(drop)) && await msgs() === sent, '…Remove as leader removes them, and nobody is sent a message');
  await s.page.click('#undo-bar [data-undo]'); await s.settle(); docs = await s.docsNow();
  check(docs['teams/tech'].leaderIds.join() === 'p14' && docs['rosterConfig/leaders'].by.tech === 'p14', '…and Undo puts the leader back');
  await s.page.check('#rs-late'); await s.settle(); docs = await s.docsNow();
  check(docs['rosterConfig/main'].allowLeaderPostPublishEdits === true && await s.page.isChecked('#rs-late'), 'Set up: allow leaders to edit after publishing, saved at once');
  check(await s.page.isChecked('#rs-swap'), '…with “People may swap dates between themselves” beside it, on until it is switched off');
  await finish(s);

  // The volunteer's "I can't make it" sheet
  s = await session('tim.jacobs@example.com', (() => { const d = drafts(); d['assignments/kTim'].cover = ['p15', 'p20']; d['assignments/kTim'].coverNames = ['Clare Jacobs', 'Kavi G.']; d['assignments/kTim'].state = 'published'; d['assignments/kTim'].teamId = 'welcome'; d['teams/welcome'] = Object.assign({}, d['teams/welcome'], { onDecline: 'team' }); return d; })());
  await s.go('me/serve'); await s.page.waitForSelector('[data-act="rosters:reply"][data-id="kTim"][data-s="declined"]');
  await s.page.click('[data-act="rosters:reply"][data-id="kTim"][data-s="declined"]'); await s.page.waitForSelector('#modal input[name=cv-who]');
  t2 = await s.page.textContent('#modal');
  check(t2.includes('Just tell the church office') && !t2.includes('Just tell my leader') && t2.includes('Ask everyone in this position') && !t2.includes('Ask a person') && !/Clare|Kavi/.test(t2) && (await s.page.$$('#modal input[name=cv-who]')).length === 2 && !/decline|slot/i.test(t2), 'a team that asks the whole team (and has no leader): two choices in plain words – “Just tell the church office” – and no names of people who are free');
  await s.page.check('#modal input[name=cv-who][value="*"]'); await s.page.fill('#cv-note', 'Away at a wedding'); await s.page.click('[data-act="rosters:declinego"]'); await s.settle(); docs = await s.docsNow();
  const dm = Object.keys(docs).find(k => /^messages\//.test(k) && docs[k].roster === 'declined');
  check(docs['assignments/kTim'].status === 'declined' && docs['serveSwaps/kTim'] && docs['serveSwaps/kTim'].toId === '' && docs['serveSwaps/kTim'].toIds.join() === 'p15,p20', 'Ask the whole team: everyone free is asked at once');
  check(!!dm && !/wedding/.test(docs[dm].body) && !/wedding/.test(JSON.stringify(docs['assignments/kTim'])) && docs['declineNotes/' + dm.split('/')[1]] && /wedding/.test(docs['declineNotes/' + dm.split('/')[1]].text), 'the reason is only in the note for the people who hear, never in the message or on the turn');
  await finish(s);
  // …the first to say yes takes the turn
  s = await session('clare.jacobs@example.com', docs); await s.go('me/serve'); await s.page.waitForSelector('[data-act="rosters:takeyes"][data-id="kTim"]');
  await s.page.click('[data-act="rosters:takeyes"][data-id="kTim"]'); await s.settle(); docs = await s.docsNow();
  check(docs['assignments/kTim'].personId === 'p15' && docs['assignments/kTim'].status === 'accepted' && docs['serveSwaps/kTim'].status === 'taken' && docs['serveSwaps/kTim'].toId === 'p15', 'the first yes gets the turn');
  await finish(s);

  // Printing: drafts stay off paper until someone asks, every time
  const printOpen = async s => { await s.page.evaluate(() => { const b = document.createElement('button'); b.dataset.act = 'rosters:print'; document.querySelector('main').appendChild(b); b.click(); }); await s.page.waitForSelector('#ro-pr'); };
  const printFrom = (s, d) => s.page.evaluate(v => { const i = document.getElementById('ro-pstart'); i.value = v; i.dispatchEvent(new Event('change', { bubbles: true })); }, d);
  const paper = async s => { await s.page.evaluate(() => { window.print = () => {}; }); await s.page.click('#ro-pgo'); await s.page.waitForTimeout(150); return s.page.evaluate(() => { const b = document.getElementById('print-only'), t = b.textContent; window.dispatchEvent(new Event('afterprint')); return t; }); };
  s = await session('linda.pillay@example.com', drafts(d => { d['assignments/pSam'] = { serviceId: 'svJan', positionId: 'door', personId: 'p19', status: 'accepted', state: 'published', teamId: 'welcome', periodId: '2031-01' }; }));
  await s.go('rosters'); await s.page.waitForSelector('#ro-date'); await printOpen(s); await printFrom(s, '2031-01-19');
  check(!(await s.page.$('#ro-pdr')), 'Print: no “Include drafts” when the dates hold none');
  await printFrom(s, '2031-01-01'); await s.page.waitForSelector('#ro-pdr');
  if (process.env.SHOTS) await s.page.screenshot({ path: process.env.SHOTS + '/print-drafts.png' });
  let page1 = await paper(s);
  check(/Sam Peters/.test(page1) && !/Tim Jacobs|DRAFT|draft/.test(page1), '…left alone, a draft name isn’t printed');
  await printOpen(s); await s.page.click('#ro-pdr .pchip'); page1 = await paper(s);
  check(/DRAFT/.test(page1) && /Tim Jacobs \(draft\)/.test(page1) && /Sam Peters(?! \(draft)/.test(page1), '…Include drafts: the page says DRAFT and the name is marked');
  await printOpen(s);
  check((await s.page.getAttribute('#ro-pdr .pchip', 'aria-pressed')) === 'false', '…and it is off again the next time');
  await finish(s);

  /* ---------- the roster opens itself, a leader opens early, longer rosters, a new church (step B1c) ---------- */
  {
    const thisYm = RC.churchDay(Date.now()).slice(0, 7), plusM = n => { const k = +thisYm.slice(0, 4) * 12 + +thisYm.slice(5, 7) - 1 + n; return Math.floor(k / 12) + '-' + ('0' + (k % 12 + 1)).slice(-2); }, nextYm = plusM(1);
    // due(): the next month's reminder date has always come (due on the 28th, reminder 28 days before). Nothing scheduled from next month on, unless a test says so
    const bare = (more) => due(d => { delete d['rosterPeriods/' + nextYm]; Object.keys(d).filter(k => k.startsWith('assignments/') && ((d['services/' + d[k].serviceId] || {}).date || '9') >= nextYm && d[k].serviceId !== 'svJan').forEach(k => delete d[k]);
      d['services/svNext'] = { date: nextYm + '-14', time: '09:30', name: 'Morning service' }; if (more) more(d); });
    const place = (id, o) => ({ ['assignments/' + id]: Object.assign({ serviceId: 'svNext', positionId: 'door', personId: 'p19', status: 'accepted', state: 'published', teamId: 'welcome', periodId: nextYm }, o) });
    const months = d => Object.keys(d).filter(k => k.startsWith('rosterPeriods/')).map(k => k.slice(14)).sort();
    // What the app does by itself comes 1.2 seconds after the last change it heard of (js/mod-rosters.js, onChange), which on a busy computer is
    // long after the page opened. So: wait in the page until nothing has changed for longer than that – the app's own timer was set first and is
    // shorter, so it has run – and until whatever it saved has arrived.
    const later = async s => { await s.page.evaluate(() => new Promise(done => { let t; const again = () => { clearTimeout(t); t = setTimeout(done, 1700); }; Store.onChange(again); again(); })); await s.settle(); };
    // … and where something must come of it, until it is there (the check after it says so if it never comes)
    const arrives = (s, id) => s.page.waitForFunction(k => !!window.__fake.docs[k], id, { timeout: 20000 }).catch(() => {});
    const wrote = s => s.page.evaluate(() => window.__fake.writes.filter(w => w.some(p => p.startsWith('rosterPeriods/'))).length);
    for (const [who, mail] of [['an Administrator', 'linda.pillay@example.com'], ['a Roster coordinator', 'sipho.dlamini@example.com']]) {
      s = await session(mail, bare()); await s.go('home'); await arrives(s, 'rosterPeriods/' + nextYm); await later(s); docs = await s.docsNow();
      const rec = docs['rosterPeriods/' + nextYm] || {};
      check(rec.state === 'draft' && JSON.stringify(rec.teams) === '{}' && months(docs).join() === nextYm + ',2031-01' && await wrote(s) === 1, 'the roster opens itself: on the reminder date, when ' + who + ' opens the app, the next month becomes a draft – one record, nothing else');
      check(Object.keys(docs).some(k => k.startsWith('audit/') && /^The roster opened by itself as a draft/.test(docs[k].action)) && !Object.values(docs).some(m => m.roster === 'ask'), '…the history log says so, and nobody is told');
      await finish(s);
    }
    s = await session('linda.pillay@example.com', docs); await s.go('home'); await later(s);
    check(await wrote(s) === 0, '…the next time the app opens it does nothing more'); await finish(s);
    for (const [what, more] of [['a month already published', d => { d['rosterPeriods/' + nextYm] = { state: 'published', teams: {} }; }], ['a month marked ready', d => { d['rosterPeriods/' + nextYm] = { state: 'ready', teams: {} }; }],
      ['a month with no record that holds scheduled positions (it reads as published)', d => Object.assign(d, place('pNext'))], ['drafts are off', d => { d['rosterConfig/main'].draftsOn = false; }]]) {
      const seed = bare(more); s = await session('linda.pillay@example.com', JSON.parse(JSON.stringify(seed))); await s.go('home'); await later(s); docs = await s.docsNow();
      check(await wrote(s) === 0 && JSON.stringify(docs['rosterPeriods/' + nextYm]) === JSON.stringify(seed['rosterPeriods/' + nextYm]), 'the roster opens itself – never: ' + what); await finish(s);
    }
    for (const mail of ['tim.jacobs@example.com', 'thandi.mokoena@example.com', 'clare.jacobs@example.com']) { s = await session(mail, bare()); await s.go('home'); await later(s); check(await wrote(s) === 0, '…nor from ' + mail.split('.')[0] + '’s phone (a department leader, a Pastor without the tick, a volunteer)'); await finish(s); }
    // Someone else was first: the phone looks in the database before it writes
    // (drafts come on in the same moment, so that the phone's own look, 1.2 seconds after a change, can't come first)
    s = await session('linda.pillay@example.com', bare(d => { d['rosterConfig/main'].draftsOn = false; })); await later(s);
    const race = await s.page.evaluate(async ym => { window.__fake.docs['rosterConfig/main'].draftsOn = true; window.__fake.redeliver(); while (!Store.rosterConfig().draftsOn) await new Promise(r => setTimeout(r, 10));
      const had = !!Store.get('rosterPeriods', ym); window.__fake.docs['rosterPeriods/' + ym] = { state: 'ready', teams: { tech: 'ready' } }; return Store.openDue().then(r => ({ had, r, asked: window.__fake.serverGets['rosterPeriods/' + ym] || 0 })); }, nextYm); docs = await s.docsNow();
    check(!race.had && race.r.length === 0 && race.asked === 1 && docs['rosterPeriods/' + nextYm].state === 'ready' && docs['rosterPeriods/' + nextYm].teams.tech === 'ready', 'a month another phone has opened meanwhile is left exactly as it is'); await finish(s);
    // Six months and a year: every month of the roster together
    s = await session('linda.pillay@example.com', bare(d => { d['rosterConfig/main'].rosterEvery = 'half'; }));
    const half = RC.askTime({ rosterEvery: 'half', dueDay: 28, promptDays: 28 }, RC.churchDay(Date.now())), want = (half ? half.months : []).concat(['2031-01']).sort().join();
    await s.go('home'); for (const m of half ? half.months : []) await arrives(s, 'rosterPeriods/' + m); await later(s); docs = await s.docsNow();
    check(months(docs).join() === want, 'a roster of six months: ' + (half ? 'its six months open together' : 'not its reminder date yet, so nothing opens')); await finish(s);

    // A department's leader starts early
    const quiet = more => bare(d => { d['rosterConfig/main'] = { draftsOn: true }; delete d['rosterPeriods/2031-01']; if (more) more(d); });
    const shownYm = s => s.page.getAttribute('.ro-month', 'data-m');
    const toNext = async s => { await s.go('rosters/team'); await s.page.waitForSelector('.ro-month'); for (let i = 0; i < 90 && await shownYm(s) !== nextYm; i++) { await s.page.click('[data-act="rosters:lmonth"][data-d="' + (await shownYm(s) < nextYm ? 1 : -1) + '"]'); await s.settle(); } };
    s = await session('tim.jacobs@example.com', quiet()); await toNext(s);
    const btn = await s.page.textContent('[data-act="rosters:openearly"]');
    check(/^Start \w+ \d{4} early for .+$/.test(btn.trim()) && /Not open yet/.test(await s.page.textContent('.ro-month')) && /Nobody sees it until the church office publishes\./.test(await s.page.textContent('#lm-early')), 'a department’s leader, next month not open yet: “' + btn.trim() + '”, and who sees it');
    if (process.env.SHOTS) await s.page.screenshot({ path: process.env.SHOTS + '/leader-early.png' });
    check(await s.page.evaluate(ms => Promise.all(ms.map(m => Store.openEarly(m, 'tech').then(() => 'opened', e => e.message))), [thisYm, plusM(-1), plusM(2)]).then(r => r.every(x => x === 'This month can’t be opened early. Ask the church office.')), '…never this month, an earlier one, or one after the next roster');
    check(await s.page.evaluate(ym => Store.openEarly(ym, 'welcome').then(() => false, () => true), nextYm) && !(await s.docsNow())['rosterPeriods/' + nextYm], '…nor for a department they don’t lead');
    await s.page.click('[data-act="rosters:openearly"]'); await s.settle(); await s.page.waitForTimeout(200); docs = await s.docsNow();
    const er = docs['rosterPeriods/' + nextYm] || {};
    check(er.state === 'draft' && JSON.stringify(er.teams) === '{"tech":"draft"}' && er.lastTeam === 'tech' && !!(await s.page.$('.lsvc .chip.gap')) && /Draft/.test(await s.page.textContent('.ro-month')), 'one tap: the month is a draft that names only their department, and they can start');
    await finish(s);
    const opened = docs;
    s = await session('linda.pillay@example.com', JSON.parse(JSON.stringify(opened))); await s.go('home'); await later(s);
    check(await wrote(s) === 0 && JSON.stringify((await s.docsNow())['rosterPeriods/' + nextYm]) === JSON.stringify(er), '…and the church office’s app leaves it as the leader made it'); await finish(s);
    s = await session('tim.jacobs@example.com', quiet(d => Object.assign(d, place('pNext')))); await toNext(s);
    check(!(await s.page.$('[data-act="rosters:openearly"]')) && /already out/.test(await s.page.textContent('#lm-closed')) && await s.page.evaluate(ym => Store.openEarly(ym, 'tech').then(() => false, () => true), nextYm), 'a month that already has published places is never offered, and is refused: it reads as published'); await finish(s);
    s = await session('tim.jacobs@example.com', quiet()); await toNext(s);
    await s.page.evaluate(a => { Object.assign(window.__fake.docs, a); }, place('pHidden'));   // published a moment ago; this phone hasn't heard yet
    await s.page.click('[data-act="rosters:openearly"]'); await s.settle(); await s.page.waitForTimeout(200);
    check(!(await s.docsNow())['rosterPeriods/' + nextYm] && /can’t be opened early/.test(await s.page.textContent('#toast')), '…also when this phone hasn’t heard of them yet: the database is asked first'); await finish(s);
    s = await session('tim.jacobs@example.com', quiet(d => { d['teams/tech'].rosteredBy = 'office'; })); await toNext(s);
    check(!(await s.page.$('[data-act="rosters:openearly"]')), 'while the office rosters the department its leader has no button'); await finish(s);
    for (const lang of ['en', 'xh', 'st']) {
      s = await session('tim.jacobs@example.com', quiet()); await s.page.setViewportSize({ width: 390, height: 844 }); await s.page.evaluate(l => I18n.set(l), lang); await toNext(s);
      const fit = await s.page.evaluate(() => { const r = document.querySelector('[data-act="rosters:openearly"]').getBoundingClientRect(); return document.documentElement.scrollWidth <= innerWidth && r.left >= 0 && r.right <= innerWidth; });
      check(fit, 'Start early fits a 390px phone (' + lang + ')'); if (process.env.SHOTS) await s.page.screenshot({ path: process.env.SHOTS + '/leader-early-' + lang + '.png' }); await finish(s);
    }

    // How often: six months and a year; the month bar names the whole roster
    for (const [v, n, name] of [['half', 6, 'January to June 2031'], ['year', 12, 'January to December 2031']]) {
      s = await session('linda.pillay@example.com', quarter(d => { ['2031-01', '2031-02', '2031-03'].forEach(m => delete d['rosterPeriods/' + m]); Object.keys(d).filter(k => k.startsWith('services/') && d[k].date.slice(0, 7) > thisYm && d[k].date < '2031').forEach(k => delete d[k]); }), { ua: 'Mozilla/5.0 (Linux; Android 14) Mobile' });
      await rhythm(s);
      check((await s.page.$$eval('#rs-every .pchip', b => b.map(x => x.textContent).join('|'))) === 'Every month|Every quarter|Every six months|Every year' && await s.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('#rs-every .pchip')].every(c => c.getBoundingClientRect().right <= innerWidth)), 'How often: four lengths, and they fit a phone');
      if (process.env.SHOTS) await s.page.screenshot({ path: process.env.SHOTS + '/lengths-' + v + '.png' });
      await s.page.click('#rs-every [data-v="' + v + '"]'); await saveRhythm(s); await s.settle(); docs = await s.docsNow();
      check(docs['rosterConfig/main'].rosterEvery === v && (await s.page.evaluate(() => Store.rosterBlock('2031-03').length)) === n, 'Save: ' + v + ' – a roster is ' + n + ' months, counted from January');
      await openJan(s); await s.page.click('[data-act="rosters:startdraft"]'); await s.settle(); await s.page.waitForTimeout(150); docs = await s.docsNow();
      check(Object.keys(docs).filter(k => k.startsWith('rosterPeriods/2031-') && docs[k].state === 'draft').length === n && (await s.page.textContent('.ro-month b')) === name, 'Start a draft opens all ' + n + ' months, and the month bar says “' + name + '”');
      check(await s.page.evaluate(() => { const b = document.querySelector('.ro-month').getBoundingClientRect(); return document.documentElement.scrollWidth <= innerWidth && b.right <= innerWidth; }), '…and fits a phone');
      if (process.env.SHOTS) { await s.page.locator('.ro-month').scrollIntoViewIfNeeded(); await s.page.screenshot({ path: process.env.SHOTS + '/bar-' + v + '.png' }); }
      await finish(s);
    }

    // One of its months is already out with no record (made before drafts): the bar never opens or readies it together with the others
    s = await session('linda.pillay@example.com', quarter(d => { delete d['rosterPeriods/2031-01']; d['assignments/dTim'].state = 'published'; })); await openJan(s);
    await s.page.click('[data-act="rosters:monthready"]'); await s.settle(); docs = await s.docsNow();
    check(!docs['rosterPeriods/2031-01'] && docs['rosterPeriods/2031-02'].state === 'ready' && docs['rosterPeriods/2031-03'].state === 'draft', 'a month that is out with no record is never turned back into a draft by the others: only the month shown is marked ready'); await finish(s);

    // A new church: drafts are on from the first time an Administrator opens Rosters; a church with scheduled positions keeps Prepare existing rosters
    const empty = () => { const d = seedDocs(); Object.keys(d).filter(k => k.startsWith('assignments/') || k.startsWith('rosterPeriods/') || k.startsWith('rosterConfig/')).forEach(k => delete d[k]); return d; };
    const cfgWrites = s => s.page.evaluate(() => window.__fake.writes.filter(w => w.some(p => p === 'rosterConfig/main')).length);
    s = await session('linda.pillay@example.com', empty()); await s.go('home'); await later(s);
    check(!(await s.docsNow())['rosterConfig/main'], 'a new church: nothing before Rosters is opened');
    await s.go('rosters'); await arrives(s, 'rosterConfig/main'); await later(s); docs = await s.docsNow();
    check((docs['rosterConfig/main'] || {}).draftsOn === true && await cfgWrites(s) === 1 && !(await s.page.$('#modal > *')), '…then draft rosters are on, quietly, in one write');
    await s.go('rosters/setup'); await s.page.waitForSelector('.setup');
    check(!(await s.page.$('.rs-prep')) && !(await s.page.$('[data-act="rosters:prepareask"]')), '…and Set up has no Prepare existing rosters card'); await finish(s);
    s = await session('sipho.dlamini@example.com', empty()); await s.go('rosters'); await later(s); check(!(await s.docsNow())['rosterConfig/main'], '…never from a Roster coordinator’s phone (an Administrator’s switch)'); await finish(s);
    s = await session('linda.pillay@example.com', seedDocs()); await s.go('rosters'); await later(s);
    check(!((await s.docsNow())['rosterConfig/main'] || {}).draftsOn, 'a church with scheduled positions: drafts stay off');
    await s.go('rosters/setup'); check(!!(await s.page.waitForSelector('.rs-prep [data-act="rosters:prepareask"]')), '…until its Administrator chooses Prepare existing rosters'); await finish(s);
    // One was scheduled a moment ago on another phone: the database is asked, and nothing changes
    s = await session('linda.pillay@example.com', empty()); await s.go('home'); await later(s);
    await s.page.evaluate(() => { window.__fake.docs['assignments/other'] = { serviceId: 'sv2', positionId: 'door', personId: 'p19', status: 'pending' }; }); await s.go('rosters'); await later(s); docs = await s.docsNow();
    check(!docs['rosterConfig/main'] && !docs['assignments/other'].state, '…nor when the database holds a scheduled position this phone hasn’t heard of'); await finish(s);
  }

  // A leader with someone in mind who hasn't offered: the roster team is asked; a month nobody has opened says so
  // A leader whose team has a draft month lands on it, without moving
  s = await session('tim.jacobs@example.com', drafts());
  await s.go('rosters/team'); await s.page.waitForSelector('.ro-month');
  check((await s.page.textContent('.ro-month')).includes('January 2031') && !(await s.page.$('#lm-closed')), 'a leader with a draft month lands on it, not on the next service’s month');
  await finish(s);
  // Nobody is scheduled yet in the month after this one: with a place in it a month is out, and can't be started. (In the last days of a month
  // the sample church's next Sunday, with Tim's place, is in that month.)
  s = await session('tim.jacobs@example.com', drafts(d => {
    delete d['rosterPeriods/2031-01']; const now = require('../../js/roster.js').churchDay(Date.now()), k = +now.slice(0, 4) * 12 + +now.slice(5, 7), next = Math.floor(k / 12) + '-' + ('0' + (k % 12 + 1)).slice(-2);
    Object.keys(d).filter(a => a.startsWith('assignments/') && ((d['services/' + d[a].serviceId] || {}).date || '').slice(0, 7) === next).forEach(a => delete d[a]);
  }));
  await s.go('rosters/team'); await s.page.waitForSelector('[data-act="rosters:openearly"]');   // it opens on the month they can start (13d)
  await s.page.click('[data-act="rosters:lmonth"][data-d="-1"]'); await s.settle();
  check(/This month’s roster is already out\. Ask the church office if something needs to change\./.test(await s.page.textContent('#lm-closed')) && !/roster coordinator|hasn’t opened/.test(await s.page.textContent('#lm-closed')) && !(await s.page.$('.lsvc .chip.gap')) && !(await s.page.$('[data-act="rosters:lfill"]')), 'a month with no record that is this month or earlier: the leader reads that it is already out and to ask the church office, and can’t change it');
  await s.page.click('[data-act="rosters:lmonth"][data-d="1"]'); await s.settle();
  check(!!(await s.page.$('[data-act="rosters:openearly"]')) && !(await s.page.$('#lm-closed')) && !(await s.page.$('.lsvc .chip.gap')), 'the next roster’s month, not open yet: the leader may start it early (and can’t change it before that)');
  await s.page.click('[data-act="rosters:lmonth"][data-d="1"]'); await s.settle();
  check(/The church office hasn’t opened \w+ \d{4} yet/.test(await s.page.textContent('#lm-closed')) && !(await s.page.$('[data-act="rosters:openearly"]')), 'a month after the next roster, with no record, keeps “hasn’t opened yet”');
  if (process.env.SHOTS) await s.page.screenshot({ path: process.env.SHOTS + '/leader-closed.png' });
  await s.page.click('[data-act="rosters:askjoin"]'); await s.page.fill('#aj-who', 'Jason Naidoo'); await s.page.fill('#aj-note', 'He did sound at his last church'); if (process.env.SHOTS) await s.page.screenshot({ path: process.env.SHOTS + '/ask-join.png' });
  await s.page.click('[data-act="rosters:askjoingo"]'); await s.settle(); docs = await s.docsNow();
  const wish = Object.values(docs).filter(d => d.roster === 'lead'), hears = docs['settings/church'].rosterTeam;
  check(wish.length === hears.length && wish.every(m => m.to.length === 1 && hears.includes(m.to[0]) && /Jason Naidoo/.test(m.body) && /last church/.test(m.body)) && !Object.values(docs).some(d => d.personId === 'p10' && d.positionId === 'sound'), 'Ask for someone to join: the roster team hears, and nobody is added');
  await finish(s);
  s = await session('sipho.dlamini@example.com', docs); await s.go('messages'); await s.page.click('text=Someone for a department');
  check(/Jason Naidoo/.test(await s.text()), '…and the coordinator reads it in Messages'); await finish(s);

  // A team leader's own roster
  s = await session('tim.jacobs@example.com', drafts(d => { d['teamPools/tech'].skills = [{ personId: 'p20', positionId: 'sound', frequency: 'monthly', times: [] }]; }));
  await s.go('rosters'); await s.page.waitForSelector('.ro-month');
  for (let i = 0; i < 90 && !(await s.page.textContent('.ro-month')).includes('January 2031'); i++) { await s.page.click('[data-act="rosters:lmonth"][data-d="1"]'); await s.settle(); }
  check((await s.page.textContent('.ro-month')).includes('January 2031') && !!(await s.page.$('.lsvc')), 'a team leader opens their team’s roster by month');
  check(!!(await s.page.$('.lsvc .chip.gap[data-p="sound"]')) && !(await s.page.$('.lsvc .lpos:has-text("Door")')), '…sees only their own team’s roles');
  await s.page.click('.lsvc .chip.gap[data-p="sound"]'); await s.page.waitForSelector('#modal .cand');
  check(!!(await s.page.$('#modal .cand .dot')) && !/\+27|@/.test(await s.page.textContent('#modal')), 'who could serve: coloured, with no phone numbers');
  await s.page.click('#modal .cand .btn[data-act="rosters:lpickgo"]'); await s.settle(); docs = await s.docsNow();
  const added = Object.keys(docs).find(k => /^assignments\//.test(k) && docs[k].positionId === 'sound' && docs[k].serviceId === 'svJan');
  check(!!added && docs[added].state === 'draft' && !Object.values(docs).some(d => d.roster === 'ask' && d.turns && d.turns.includes(added.split('/')[1])), 'a leader adds someone: it is a draft, and nobody is asked');
  await s.page.click('[data-act="rosters:lready"]'); await s.settle(); docs = await s.docsNow();
  check(docs['rosterPeriods/2031-01'].teams.tech === 'ready' && !!(await s.page.$('[data-act="rosters:lunready"]')), 'Mark my team ready');
  await finish(s);
  // A long roster: the department's leader marks all of it ready in one tap (F3, 1 Jan 2027); each month keeps its own record
  const long = (every, states, more) => drafts(d => {
    d['rosterConfig/main'] = { draftsOn: true, rosterEvery: every }; delete d['rosterPeriods/2031-01'];
    states.forEach((st, i) => { if (st) d['rosterPeriods/2031-0' + (i + 1)] = { state: st === 'mine' ? 'draft' : st, teams: st === 'mine' ? { tech: 'ready' } : {} }; }); if (more) more(d);
  });
  const mineIn = d => [1, 2, 3, 4, 5, 6, 7].map(n => ((d['rosterPeriods/2031-0' + n] || {}).teams || {}).tech === 'ready' ? n : '').join('');
  const leadPage = async (every, states) => { const x = await session('tim.jacobs@example.com', long(every, states), { date: '2030-12-11T08:00:00.000Z' }); await x.go('rosters/team'); await x.page.waitForSelector('.ro-month'); await x.page.setViewportSize({ width: 390, height: 844 }); await x.settle(); return x; };
  const says = async x => (await x.page.$('[data-act="rosters:lready"]')) ? (await x.page.textContent('[data-act="rosters:lready"]')).trim() : '';
  const D = 'draft', six = [D, D, D, D, D, D];
  s = await leadPage('half', six);
  check((await says(s)) === 'Mark January to June 2031 ready', 'six months open: one button for all of them (' + (await says(s)) + ')');
  for (const lang of ['en', 'xh', 'st']) {
    await s.page.evaluate(l => { I18n.set(l); Store.pref('lang', l); Hub.render(); }, lang); await s.settle();
    const fit = await s.page.evaluate(() => { const b = document.querySelector('[data-act="rosters:lready"]').getBoundingClientRect(); const c = document.querySelector('.ro-month').getBoundingClientRect(); return b.left >= c.left && b.right <= c.right && document.documentElement.scrollWidth <= innerWidth; });
    check(fit, 'phone width (390px): the button fits in its card (' + lang + ')'); if (process.env.SHOTS) await s.page.screenshot({ path: process.env.SHOTS + '/leader-long-' + lang + '.png' });
  }
  await s.page.evaluate(() => { I18n.set('en'); Store.pref('lang', 'en'); Hub.render(); }); await s.settle();
  await s.page.click('[data-act="rosters:lready"]'); await s.settle(); docs = await s.docsNow();
  check(mineIn(docs) === '123456' && halfYear.every(m => docs['rosterPeriods/' + m].state === 'draft') && !(await s.denied()).some(x => /rosterPeriods/.test(x)) && /January to June 2031 is marked ready/.test(await s.page.textContent('body')), '…one tap marks the department ready in each month; the months themselves stay drafts');
  await s.page.click('[data-act="rosters:lunready"]'); await s.settle();
  check(mineIn(await s.docsNow()) === '23456' && (await says(s)) === 'Mark my department ready', '…“Not ready after all” is for the month shown; with one month left to mark, the words are as before');
  await finish(s);
  for (const [every, states, text, after, what] of [
    ['month', [D, D], 'Mark my department ready', '1', 'rosters made every month: only that month'],
    ['quarter', [D, 'ready', D, D], 'Mark January to March 2031 ready', '123', 'a quarter, also where the church office has marked a month ready: never the next quarter'],
    ['quarter', ['published', D, D], 'Mark February to March 2031 ready', '23', 'part published: the months still being made'],
    ['half', [D, D, 'published', D, D, D], 'Mark January to February 2031 ready', '12', 'a published month in between: not named as if it were marked'],
    ['half', ['mine', D, D, 'mine', D, D], 'Mark February to June 2031 ready', '123456', 'some months marked before: the rest'],
    ['quarter', [D, '', ''], 'Mark my department ready', '1', 'one month opened early: as before']
  ]) {
    s = await leadPage(every, states); if (states[0] !== D) for (let i = 0; i < 3 && !(await s.page.textContent('.ro-month')).includes('February 2031'); i++) { await s.page.click('[data-act="rosters:lmonth"][data-d="1"]'); await s.settle(); }
    const t = await says(s); await s.page.click('[data-act="rosters:lready"]'); await s.settle();
    check(t === text && mineIn(await s.docsNow()) === after, what + ' (' + t + '; marked: ' + mineIn(await s.docsNow()) + ')'); await finish(s);
  }
  // One month's save is refused (the church office published it a moment ago, and this phone has not heard): which one is said, the others stay marked
  s = await leadPage('quarter', [D, D, D]);
  await s.page.evaluate(() => { window.__fake.docs['rosterPeriods/2031-02'].state = 'published'; }); await s.page.click('[data-act="rosters:lready"]'); await s.settle(); docs = await s.docsNow();
  check(mineIn(docs) === '13' && docs['rosterPeriods/2031-02'].state === 'published' && /Not marked ready: February 2031\. The other months are marked ready\./.test(await s.page.textContent('body')), 'one month can’t be saved: the leader is told which, and the others are marked');
  if (process.env.SHOTS) await s.page.screenshot({ path: process.env.SHOTS + '/leader-long-failed.png' });
  await s.page.evaluate(() => { window.__fake.denied = window.__fake.denied.filter(x => !/rosterPeriods/.test(x)); });
  for (let i = s.errs.length - 1; i >= 0; i--) if (/^mark the team/.test(s.errs[i])) s.errs.splice(i, 1);   // that refusal is what is tested
  await finish(s);

  /* ---------- “no longer needed” from someone who didn't send the first message (they can't see it) ---------- */
  const offTo = async (s, pid, id) => { const l = await notes(s, 'off'); return l.length === 1 && l[0].to.join() === pid && l[0].turns.join() === id; };
  const asked = (d, more) => { published(d); Object.assign(d['messages/mTimAsk'], more); };
  for (const [more, what] of [[{}, 'they had opened it'], [{ readBy: ['p01'] }, 'not opened yet, and not theirs to take back']]) {
    s = await session('sipho.dlamini@example.com', drafts(d => asked(d, more)));
    await goJan(s); await takeOff(s); await s.page.click('.ro-late [data-act="rosters:sendupdates"]'); await s.settle();
    check(await offTo(s, 'p14', 'dTim'), 'a Roster coordinator takes someone off whom another person asked: they are told (' + what + ')');
    await finish(s);
  }
  s = await session('sipho.dlamini@example.com', drafts(d => { published(d); d['messages/mTimRem'] = Object.assign({}, d['messages/mTimAsk'], { roster: 'remind', fromId: 'p05', fromName: 'Sipho Dlamini', readBy: ['p05'], deliveredBy: ['p05'] }); }));
  await goJan(s); await takeOff(s); await s.page.click('.ro-late [data-act="rosters:sendupdates"]'); await s.settle();
  check(await offTo(s, 'p14', 'dTim') && !(await notes(s, 'remind')).length, '…also when their own reminder is taken back, as the first message is still there');
  await finish(s);
  s = await session('sipho.dlamini@example.com', drafts(d => { published(d); Object.assign(d['messages/mTimAsk'], { fromId: 'p05', fromName: 'Sipho Dlamini', readBy: ['p05'], deliveredBy: ['p05'] }); }));
  await goJan(s); await takeOff(s); await s.page.click('.ro-late [data-act="rosters:sendupdates"]'); await s.settle();
  check(!(await notes(s, 'off')).length && !(await notes(s, 'ask')).length, '…their own unopened message is still quietly taken back');
  await finish(s);
  s = await session('sipho.dlamini@example.com', drafts());
  await goJan(s); await takeOff(s);
  check(!(await s.docsNow())['assignments/dTim'] && !(await s.page.$('.ro-late')) && !(await notes(s, 'off')).length, '…and nobody is ever told about a draft');
  await finish(s);
  // A team leader, after publishing: the turn is gone from the database before they choose Send updates
  const leads = d => { published(d); d['rosterConfig/main'].allowLeaderPostPublishEdits = true; d['teamPools/tech'].skills = [{ id: 'kp20', personId: 'p20', positionId: 'sound', frequency: 'monthly' }];
    d['assignments/dKavi'] = { serviceId: 'svJan', positionId: 'sound', personId: 'p20', status: 'accepted', state: 'published', teamId: 'tech', periodId: '2031-01' };
    d['messages/mKaviAsk'] = Object.assign({}, d['messages/mTimAsk'], { turns: ['dKavi'], to: ['p20'], readBy: ['p01', 'p20'], deliveredBy: ['p01', 'p20'] }); };
  const myTeam = async s => { await s.go('rosters'); await s.page.waitForSelector('.ro-month'); for (let i = 0; i < 90 && !/January 2031/.test(await s.page.textContent('.ro-month')); i++) { await s.page.click('[data-act="rosters:lmonth"][data-d="1"]'); await s.settle(); } };
  s = await session('tim.jacobs@example.com', drafts(leads)); await myTeam(s);
  await s.page.click('.chip[data-id="dKavi"]'); await s.page.click('#modal [data-act="rosters:lremove"]'); await s.settle(); docs = await s.docsNow();
  check(!docs['assignments/dKavi'] && docs['goneStaff/assignments~dKavi'].personId === 'p20' && !(await notes(s, 'off')).length, 'a team leader takes someone off after publishing: the turn goes, and nobody is told yet');
  await s.page.click('.ro-late [data-act="rosters:sendupdates"]'); await s.settle();
  check(await offTo(s, 'p20', 'dKavi') && !(await s.page.$('.ro-late')), '…and Send updates tells that person, and only them');
  await s.page.click('.lsvc .chip.gap[data-s="svJan"][data-p="sound"]'); await s.page.click('#modal .cand .btn[data-act="rosters:lpickgo"]'); await s.settle();
  await s.page.click('.ro-late [data-act="rosters:sendupdates"]'); await s.settle();
  check((await notes(s, 'ask')).some(m => m.fromId === 'p14' && m.to.join() === 'p20'), '…and someone they add is asked');
  await finish(s);

  /* ---------- why someone can't make it: the roster team, never a Pastor ---------- */
  const reason = d => { d['messages/mNo'] = { kind: 'roster', roster: 'declined', turns: ['kTim'], groupId: '', audience: '', title: '', body: 'Can’t serve', fromId: 'p14', fromName: 'Tim Jacobs', to: ['p01', 'p05'], readBy: ['p14'], deliveredBy: ['p14'], createdAt: '2031-01-01 08:00' };
    d['declineNotes/mNo'] = { fromId: 'p14', to: ['p01', 'p05'], text: 'In hospital', createdAt: '2031-01-01 08:00' }; };
  for (const [email, sees, who] of [['thandi.mokoena@example.com', false, 'a Pastor'], ['sipho.dlamini@example.com', true, 'a Roster coordinator']]) {
    s = await session(email, drafts(reason)); await s.page.waitForTimeout(300);
    check((await s.page.evaluate(() => Store.list('declineNotes').length === 1)) === sees, who + (sees ? ' gets the reason' : ' never receives the reason'));
    await finish(s);
  }

  /* ---------- Children's ministry: other teams' drafts only when asked; the amber “is on a draft for…” warning ---------- */
  // Grace (Children's ministry) leads Children. Tim (p14) is on a Welcome draft at 9:30, Kavi (p20) on a Welcome draft at 8:00 the same day.
  const kidsLead = d => {
    d['teams/kids'] = Object.assign({}, d['teams/kids'], { leaderIds: ['p04'], rosteredBy: 'leaders' }); d['rosterConfig/leaders'] = { by: { tech: 'p14', kids: 'p04' } };
    d['services/svJanE'] = { date: '2031-01-05', time: '08:00', name: 'Early service' };
    d['assignments/dKavi2'] = { serviceId: 'svJanE', positionId: 'door', personId: 'p20', status: 'pending', state: 'draft', teamId: 'welcome', periodId: '2031-01' };
    d['teamPools/kids'] = { people: [{ id: 'p14', n: 'Tim J.' }, { id: 'p20', n: 'Kavi G.' }, { id: 'p21', n: 'Free F.' }], away: [], groups: [],
      skills: ['p14', 'p20', 'p21'].map(id => ({ id: 'k' + id, personId: id, positionId: 'ss', frequency: 'weekly', times: [] })) };
  };
  s = await session('grace.ndlovu@example.com', drafts(kidsLead)); await myTeam(s);
  check(!(await s.page.$('.lsvc .lother')) && (await s.page.getAttribute('#ro-others', 'aria-pressed')) === 'false', 'Children’s ministry: other teams’ drafts are hidden when Rosters opens, and the switch is off');
  const sw = await s.page.$eval('#ro-others', e => ({ t: e.textContent, title: e.getAttribute('data-tip') || e.title, svg: !!e.querySelector('svg'), more: /More|▾/.test(e.textContent) }));
  check(/Show other departments’ drafts/.test(sw.t) && sw.svg && !sw.more && /hidden to keep this page tidy/.test(sw.title), '…a switch with an icon and a tooltip, not a “More” menu');
  await s.page.click('.lsvc .chip.gap[data-s="svJan"][data-p="ss"]'); await s.page.waitForSelector('#modal .cand');   // the 9:30 service
  let cand = n => s.page.$$eval('#modal .cand', (els, n) => els.filter(e => e.querySelector('b').textContent === n).map(e => ({ t: e.textContent, cls: e.className, tag: !!e.querySelector('.tag.warn'), add: !!e.querySelector('[data-act="rosters:lpickgo"]') }))[0], n);
  let tim = await cand('Tim J.'), kavi = await cand('Kavi G.'), free = await cand('Free F.');
  check(tim && /amber/.test(tim.cls) && /is on a draft for Welcome/.test(tim.t) && !/is on a draft for Welcome ·/.test(tim.t) && tim.tag && tim.add && !/serving/.test(tim.t), 'with the drafts hidden, someone on another team’s draft at this service is still amber: “is on a draft for Welcome”, never “serving”, and can still be added');
  check(kavi && /amber/.test(kavi.cls) && /is on a draft for Welcome · 08:00/.test(kavi.t) && kavi.add && free && /green/.test(free.cls) && !/draft/.test(free.t), '…and one on a draft at another service the same day says which (08:00); someone free is green');
  await s.page.click('#modal [data-act="hub:close"]');
  await s.page.click('#ro-others'); await s.settle();
  check((await s.page.getAttribute('#ro-others', 'aria-pressed')) === 'true' && /Tim J\. · Welcome/.test(await s.page.textContent('.lsvc:has-text("Morning service") .lother')) && /Kavi G\. · Welcome/.test(await s.page.textContent('.lsvc:has-text("Early service") .lother')), 'Show other teams’ drafts: they appear, marked as drafts');
  await s.go('home'); await s.page.waitForSelector('main h1'); await myTeam(s);
  check(!(await s.page.$('.lsvc .lother')) && (await s.page.getAttribute('#ro-others', 'aria-pressed')) === 'false', '…and it is off again the next time the page opens');
  await s.page.click('[data-act="rosters:lfill"]'); await s.page.waitForSelector('.lsvc .chip.auto');
  const marks = await s.page.$$eval('.lsvc .chip.auto.drafted', els => els.map(e => e.textContent));
  check(marks.length > 0 && marks.every(t => /is on a draft for Welcome/.test(t) && !/serving/.test(t)), 'Fill the gaps: a suggestion for someone already on another team’s draft that day carries the same mark (' + marks.length + ')');
  if (process.env.SHOTS) await s.page.screenshot({ path: process.env.SHOTS + '/kids-drafts.png' });
  await finish(s);

  // The office’s Add someone window agrees: amber with the same words, still pickable; a real turn at the same service still blocks
  const officeSkills = d => { kidsLead(d); d['assignments/pSam'] = { serviceId: 'svJan', positionId: 'door', personId: 'p19', status: 'accepted', state: 'published', teamId: 'welcome', periodId: '2031-01' };
    ['p14', 'p20', 'p19'].forEach(id => { d['skills/kO' + id] = { personId: id, positionId: 'ss', frequency: 'weekly' }; }); };
  s = await session('linda.pillay@example.com', drafts(officeSkills)); await goJan(s);
  await s.page.click('.chip.gap[data-act="rosters:assign"][data-s="svJan"][data-p="ss"]'); await s.page.waitForSelector('#modal .list .item');
  const row = n => s.page.$$eval('#modal .list .item', (els, n) => els.filter(e => e.querySelector('b').textContent === n).map(e => ({ t: e.textContent, off: e.disabled, warn: !!e.querySelector('.tag.warn') }))[0], n);
  const oTim = await row('Tim Jacobs'), oKavi = await row('Kavi Govender'), oSam = await row('Sam Peters');
  check(oTim && !oTim.off && oTim.warn && /is on a draft for Welcome/.test(oTim.t) && !/serving/.test(oTim.t) && oKavi && !oKavi.off && /is on a draft for Welcome · 08:00/.test(oKavi.t), 'the office’s Add someone: someone on another team’s draft is a warning, not a block – the same words as a leader’s list');
  check(oSam && !oSam.off && oSam.warn && /Also on Door at this service/.test(oSam.t), '…and someone with a real turn at that service in another position is offered too, in amber (by hand it is allowed, roster-conflicts-design.md)');
  if (process.env.SHOTS) await s.page.screenshot({ path: process.env.SHOTS + '/office-add.png' });
  await finish(s);

  // The month shown is published and is this month: the button offers the first later month with no record, never this month. Always seen on the 5th:
  // from the 10th (the reminder date) the office's app opens next month by itself a moment after, and then the button rightly offers the one after it
  const pad = n => String(n).padStart(2, '0'), real = new Date(), nowD = new Date(real.getFullYear(), real.getMonth(), 5, 12), todayIso = nowD.getFullYear() + '-' + pad(nowD.getMonth() + 1) + '-' + pad(nowD.getDate());
  const ymAhead = k => { const x = new Date(nowD.getFullYear(), nowD.getMonth() + k, 1); return x.getFullYear() + '-' + pad(x.getMonth() + 1); };
  const thisOnly = d => { Object.keys(d).filter(k => /^(services|assignments|rosterPeriods)\//.test(k)).forEach(k => delete d[k]); d['services/svNow'] = { date: todayIso, time: '06:00', name: 'Early service' }; };
  const startFor = async (more) => { const x = await session('linda.pillay@example.com', drafts(d => { thisOnly(d); if (more) more(d); }), { date: nowD.getTime() }); await x.go('rosters'); await x.page.waitForSelector('.ro-month'); const m = await x.page.getAttribute('.ro-month [data-act="rosters:startdraft"]', 'data-m'); await finish(x); return m; };
  check((await startFor()) === ymAhead(1), 'this month is published: Start a draft is offered for next month, never this month');
  check((await startFor(d => { d['rosterPeriods/' + ymAhead(1)] = { state: 'draft', teams: {} }; })) === ymAhead(2), '…and skips a month that already has a record');

  /* ---------- "Ask the next free person" (catch-up plan step 2: the screens; the rules and logic are step 1) ---------- */
  console.log('Ask the next free person:');
  const chainSeed = (more) => {
    const d = seedDocs();
    Object.keys(d).filter(k => k.startsWith('assignments/') || k.startsWith('serveSwaps/')).forEach(k => { delete d[k]; });
    Object.assign(d, { 'rosterConfig/main': { draftsOn: true }, 'rosterPeriods/2031-03': { state: 'published', teams: {} }, 'services/svNx': { date: '2031-03-02', time: '09:30', name: 'Morning service' },
      'assignments/tTim': { serviceId: 'svNx', positionId: 'door', personId: 'p14', status: 'pending', state: 'published', teamId: 'welcome', periodId: '2031-03', cover: ['p19', 'p20', 'p10'], coverNames: ['Sam Peters', 'Kavi Govender', 'Jason Naidoo'] } });
    d['teams/welcome'] = Object.assign({}, d['teams/welcome'], { leaderIds: ['p15'], rosteredBy: 'leaders' }); d['rosterConfig/leaders'] = { by: { welcome: 'p15' } }; d['teamPools/welcome'] = { people: [], skills: [], away: [], groups: [] };
    if (more) more(d); return d;
  };
  // The team setting: the office and the Pastors see it; a volunteer doesn't; choosing writes it on the team
  s = await session('linda.pillay@example.com', chainSeed()); await s.go('rosters/setup/welcome'); await s.page.waitForSelector('.setup-dept[data-dept="welcome"][open] .team-when');
  let chips = await s.page.$$eval('.setup-dept[data-dept="welcome"] .team-when .pchip', els => els.map(e => e.textContent + (e.classList.contains('on') ? '*' : '')));
  check(chips.join('|') === 'Tell my leader*|Ask the next free person|Ask everyone in this position', 'a team’s roster settings: “When someone can’t make it” – Tell my leader (the default), Ask the next free person, Ask the whole team');
  const nextChip = '.setup-dept[data-dept="welcome"] [data-act="rosters:teamwhen"][data-v="next"]';
  const whenWas = await s.atRest();
  await s.page.click(nextChip); await s.page.waitForSelector('#modal [data-act="rosters:teamwhengo"]');
  const whenAsk = await s.page.textContent('#modal .dialog');
  check(/someone in Welcome can’t make it\?/.test(whenAsk) && /asked one at a time/.test(whenAsk) && /applies from the next “I can’t make it”\. Asks already running carry on\./.test(whenAsk) && /Nobody is sent a message\./.test(whenAsk), 'changing When someone can’t make it asks first: what it does, from when, and that running asks carry on');
  await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
  check(await s.atRest() === whenWas && await s.page.$eval('.setup-dept[data-dept="welcome"] [data-v="leader"]', e => e.classList.contains('on')), '…Cancel leaves the choice as it was');
  await s.page.click(nextChip); await s.page.click('#modal [data-act="rosters:teamwhengo"]'); await s.settle();
  let docs2 = await s.docsNow();
  check(docs2['teams/welcome'].onDecline === 'next' && await s.page.$eval('.setup-dept[data-dept="welcome"] [data-v="next"]', e => e.classList.contains('on')) && / · asks the next free person$/.test(await s.page.textContent('.setup-dept[data-dept="welcome"] > summary small')), '…choosing “Ask the next free person” is saved on the team');
  if (process.env.SHOTS) { await s.page.waitForTimeout(500); await s.page.screenshot({ path: process.env.SHOTS + '/team-when.png' }); }
  await finish(s);
  s = await session('tim.jacobs@example.com', chainSeed()); await s.go('rosters/setup'); await s.page.waitForTimeout(150);
  check(!(await s.page.$('.team-when')) && !(await s.page.evaluate(() => Hub.can('rosters.onDecline', 'welcome'))), 'a volunteer doesn’t see the setting, and Hub.can says no');
  await finish(s);
  const nextSeed = more => chainSeed(d => { d['teams/welcome'].onDecline = 'next'; if (more) more(d); });

  // A volunteer who can't come: the turn first, then the ask, then the message – the reason only to the people who hear about it
  s = await session('tim.jacobs@example.com', nextSeed()); await s.go('me/serve'); await s.page.waitForSelector('[data-act="rosters:reply"][data-id="tTim"][data-s="declined"]');
  await s.page.click('[data-act="rosters:reply"][data-id="tTim"][data-s="declined"]'); await s.page.waitForSelector('#modal [data-act="rosters:asknext"]');
  const dlg = await s.page.textContent('#modal');
  check(/ask the next free person to take your place, one at a time/.test(dlg) && !/Ask a person|whole team|decline/i.test(dlg) && (await s.page.$$('#modal .btn.main')).length === 1, 'Can’t make it?: nothing to choose, one main button, no “decline” – “We’ll ask the next free person…”');
  await s.page.fill('#cv-note', 'Away with the flu'); await s.page.click('#modal [data-act="rosters:asknext"]'); await s.settle();
  docs = await s.docsNow();
  const chainAsk = docs['serveSwaps/tTim'], msgs1 = Object.values(docs).filter(d => d.kind === 'roster');
  check(docs['assignments/tTim'].status === 'declined' && chainAsk && chainAsk.mode === 'next' && chainAsk.status === 'asked' && chainAsk.toId === 'p19' && chainAsk.asked.join() === 'p19' && chainAsk.chain.join() === 'p19,p20,p10' && chainAsk.teamId === 'welcome' && chainAsk.untilMs > Date.now(), 'the turn is saved as declined, then the ask starts with the first free person (Sam)');
  const cover1 = msgs1.filter(m => m.roster === 'cover'), told = msgs1.filter(m => m.roster === 'declined');
  check(cover1.length === 1 && cover1[0].to.join() === 'p19' && /Can you take Tim Jacobs’s place\?/.test(cover1[0].title) && told.length === 1 && told[0].to.includes('p15') && told[0].to.includes('p01') && /Sam Peters/.test(told[0].body), 'Sam gets “Can you take Tim Jacobs’s place?”; the leader and the office are told who was asked');
  check(!JSON.stringify(docs['assignments/tTim']).includes('flu') && !JSON.stringify(chainAsk).includes('flu') && !JSON.stringify(cover1).includes('flu') && Object.values(docs).some(d => d.text === 'Away with the flu'), 'the reason is only with the people who hear about it (never on the turn, the ask or the message to Sam)');
  await s.go('me/serve'); await s.page.waitForSelector('.turn-more');
  const mine = await s.page.textContent('.turn-more');
  check(/Sam Peters has until .* to answer/.test(mine) && !!(await s.page.$('[data-act="rosters:chainstop"][data-id="tTim"]')), 'Tim sees who has until when to answer, and a way back (“I can come after all”)');
  check(/This is still your place until someone says yes\./.test(mine) && !/asked before/.test(mine), 'a cover chain: “This is still your place until someone says yes.”, and no “asked before” while the first person is asked');
  await finish(s);
  const afterTim = docs;

  // The first person (Sam) says no: the second (Kavi) is asked – by Sam's app, with the card on Me and in Messages
  s = await session('sam.peters@example.com', afterTim); await s.go('me/serve'); await s.page.waitForSelector('[data-act="rosters:takeno"][data-id="tTim"]');
  check(/Tim Jacobs asks if you can take their place/.test(await s.page.textContent('.swap-card')), 'Sam sees the card on Me');
  await s.page.click('[data-act="rosters:takeno"][data-id="tTim"]'); await s.settle(); docs = await s.docsNow();
  check(docs['serveSwaps/tTim'].toId === 'p20' && docs['serveSwaps/tTim'].asked.join() === 'p19,p20' && docs['serveSwaps/tTim'].status === 'asked' && Object.values(docs).some(m => m.roster === 'cover' && m.fromId === 'p19' && m.to.join() === 'p20'), 'Sam says no: the ask moves to Kavi, with the message from Sam');
  check(!Object.values(docs).some(m => m.roster === 'cover' && m.to.join() === 'p14' && m.fromId === 'p19'), '…and Tim isn’t told about each no');
  await finish(s);
  s = await session('tim.jacobs@example.com', docs); await s.go('me/serve'); await s.page.waitForSelector('.turn-more');
  check(/Kavi Govender has until .* to answer/.test(await s.page.textContent('.turn-more')) && /1 asked before/.test(await s.page.textContent('.turn-more')), 'a cover chain: after one no, “1 asked before” (a count, never names)');
  await finish(s);

  // Kavi gets the card in Messages too (the message comes from Sam, not from Tim), says no there: the third (Jason) is asked
  s = await session('kavi.govender@example.com', docs); await s.go('messages'); await s.page.waitForSelector('.swap-card');
  check(/Can you take Tim Jacobs’s place\?/.test(await s.page.textContent('main')) && !!(await s.page.$('.msg [data-act="rosters:takeno"], article [data-act="rosters:takeno"]')), 'Kavi sees the card in Messages although the message came from Sam');
  const askSvc = docs['services/' + docs['serveSwaps/tTim'].serviceId];
  const askArt = await s.page.$eval('article:has(.swap-card)', e => e.textContent);
  check(askArt.split(askSvc.time + ' · ' + askSvc.name).length === 2 && /Could you take their place\? Please answer by/.test(askArt), 'the message to someone asked to step in names the position and date once, on the card (' + (askArt.split(askSvc.time).length - 1) + ')');
  await s.page.click('article [data-act="rosters:takeno"][data-id="tTim"]'); await s.settle(); docs = await s.docsNow();
  check(docs['serveSwaps/tTim'].toId === 'p10' && docs['serveSwaps/tTim'].asked.join() === 'p19,p20,p10', 'Kavi says no: the third person (Jason) is asked');
  await finish(s);

  // The third says no: nobody is asked again; a place is needed, and the leader and the office are told
  s = await session('jason.naidoo@example.com', docs); await s.go('me/serve'); await s.page.waitForSelector('[data-act="rosters:takeno"][data-id="tTim"]');
  await s.page.click('[data-act="rosters:takeno"][data-id="tTim"]'); await s.settle(); docs = await s.docsNow();
  const need = Object.values(docs).filter(m => m.roster === 'needed');
  check(docs['serveSwaps/tTim'].status === 'needed' && docs['serveSwaps/tTim'].toId === '' && need.length === 1 && need[0].to.includes('p15') && need[0].to.includes('p01') && !need[0].to.includes('p14'), 'the third says no: the ask ends as needed and the leader and the office are told (“a place is needed”)');
  await finish(s);
  s = await session('clare.jacobs@example.com', docs); await s.go('messages'); await s.page.waitForSelector('article');
  check(/A place is needed/.test(await s.page.textContent('main')) && /Nobody could take Tim Jacobs’s place/.test(await s.page.textContent('main')), 'the leader (Clare) reads “A place is needed” in Messages');
  await finish(s);
  const goMar = async (x) => { await x.go('rosters'); await x.page.waitForSelector('#ro-date'); await x.page.evaluate(() => { const i = document.getElementById('ro-date'); i.value = '2031-03-02'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await x.settle(); };
  s = await session('linda.pillay@example.com', docs); await goMar(s); await s.page.waitForSelector('[data-act="rosters:slot"][data-id="tTim"]');
  await s.page.click('[data-act="rosters:slot"][data-id="tTim"]'); await s.page.waitForSelector('#modal .chain-view');
  const view = await s.page.textContent('#modal .chain-view');
  check(/Asked: Sam Peters, Kavi Govender, Jason Naidoo/.test(view) && /A place is needed/.test(view) && !(await s.page.$('#modal [data-act="rosters:chainstop"]')), 'the office sees, on the turn, who was asked in order and that a place is needed');
  if (process.env.SHOTS) { await s.page.waitForTimeout(500); await s.page.screenshot({ path: process.env.SHOTS + '/chain-needed.png' }); }
  await finish(s);

  // Who is being asked now and by when; and "they can come after all" stops it (the turn is theirs again, then the ask is stopped)
  s = await session('linda.pillay@example.com', afterTim); await goMar(s); await s.page.waitForSelector('[data-act="rosters:slot"][data-id="tTim"]');
  await s.page.click('[data-act="rosters:slot"][data-id="tTim"]'); await s.page.waitForSelector('#modal .chain-view');
  check(/Sam Peters has until .* to answer/.test(await s.page.textContent('#modal .chain-view')) && !!(await s.page.$('#modal [data-act="rosters:chainstop"]')), 'the office sees who is being asked now and by when, and “They can come after all”');
  await s.page.click('#modal [data-act="rosters:chainstop"]'); await s.settle(); docs = await s.docsNow();
  check(docs['assignments/tTim'].status === 'accepted' && docs['serveSwaps/tTim'].status === 'stopped', '“They can come after all”: the turn is accepted again, then the ask is stopped');
  await finish(s);

  // Nobody answered in time: the app of the person who can't come moves it on, as a no does
  const late = Object.assign({}, afterTim, { 'serveSwaps/tTim': Object.assign({}, afterTim['serveSwaps/tTim'], { untilMs: Date.now() - 60000 }) });
  s = await session('tim.jacobs@example.com', late); await s.go('me/serve'); await s.page.waitForFunction(() => { const w = Store.get('serveSwaps', 'tTim'); return w && w.toId === 'p20'; }, null, { timeout: 8000 }); await s.settle();
  docs = await s.docsNow();
  check(docs['serveSwaps/tTim'].asked.join() === 'p19,p20' && docs['serveSwaps/tTim'].untilMs > Date.now(), 'nobody answered in time: Tim’s open app moves it on to Kavi');
  await finish(s);

  // On a phone (390px wide): the window and the turn's list fit, Send is in view, and the team setting wraps instead of overflowing
  const PHONE = 'Mozilla/5.0 (Linux; Android 14) Mobile';
  s = await session('tim.jacobs@example.com', nextSeed(), { ua: PHONE }); await s.go('me/serve'); await s.page.waitForSelector('[data-act="rosters:reply"][data-id="tTim"][data-s="declined"]');
  await s.page.click('[data-act="rosters:reply"][data-id="tTim"][data-s="declined"]'); await s.page.waitForSelector('#modal [data-act="rosters:asknext"]');
  const fit = await s.page.evaluate(() => { const m = document.querySelector('#modal'), b = document.querySelector('#modal [data-act="rosters:asknext"]').getBoundingClientRect(); return { w: innerWidth, over: document.documentElement.scrollWidth > innerWidth, in: b.bottom <= innerHeight && b.right <= innerWidth && b.left >= 0, small: m.scrollHeight <= innerHeight }; });
  check(fit.w === 390 && !fit.over && fit.in && fit.small, 'phone width (390px): Can’t make it? fits and Send is in view');
  if (process.env.SHOTS) { await s.page.waitForTimeout(500); await s.page.screenshot({ path: process.env.SHOTS + '/cant-make-it-phone.png' }); }
  await finish(s);
  s = await session('linda.pillay@example.com', nextSeed(), { ua: PHONE }); await s.go('rosters/setup'); await s.page.waitForSelector('.setup-dept'); await openDept(s, 'welcome');
  const fit2 = await s.page.evaluate(() => ({ over: document.documentElement.scrollWidth > innerWidth, chips: [...document.querySelectorAll('.setup-dept[data-dept="welcome"] .team-when .pchip')].every(c => c.getBoundingClientRect().right <= innerWidth) }));
  check(!fit2.over && fit2.chips, '…and the team setting fits too');
  if (process.env.SHOTS) { await s.page.locator('.setup-dept[data-dept="welcome"] .team-when').scrollIntoViewIfNeeded(); await s.page.waitForTimeout(500); await s.page.screenshot({ path: process.env.SHOTS + '/team-when-phone.png' }); }
  await finish(s);
  /* ---------- who could step in: a record of its own (standIns), which no phone downloads (step cover-lists) ---------- */
  {
  console.log('Who could step in: a record of its own:');
  // A button of the app, tapped wherever it stands on the screens
  const press = (s, act, id) => s.page.evaluate(([a, i]) => { const b = document.createElement('button'); b.dataset.act = 'rosters:' + a; b.dataset.id = i; document.querySelector('main').appendChild(b); b.click(); b.remove(); }, [act, id]);
  const gotten = (s, id) => s.page.evaluate(i => window.__fake.serverGets['standIns/' + i] || 0, id), dayFrom = n => new Date(Date.now() + 120 * 60000 + n * 864e5).toISOString().slice(0, 10);
  const oldList = { cover: ['p20'], coverNames: ['Kavi Govender'] }, stand = { ids: ['p19', 'p20', 'p10', 'p15'], names: ['Sam Peters', 'Kavi Govender', 'Jason Naidoo', 'Clare Jacobs'], date: '2031-03-02', updatedAt: 'x' };
  const stepSeed = more => nextSeed(d => {
    ['cover', 'coverNames'].forEach(k => { delete d['assignments/tTim'][k]; });
    ['svNy', 'svNz'].forEach((v, i) => { const id = ['tOld', 'tWait'][i]; d['services/' + v] = { date: ['2031-03-09', '2031-03-16'][i], time: '09:30', name: 'Morning service' }; d['assignments/' + id] = Object.assign({}, d['assignments/tTim'], { serviceId: v }); });
    if (more) more(d);
  });

  // The church office's app: the list goes beside the place, never on it; the ones long past are cleared when Rosters is opened, once
  s = await session('linda.pillay@example.com', stepSeed(d => {
    Object.assign(d['assignments/tOld'], oldList); Object.assign(d['assignments/tWait'], oldList);
    d['serveSwaps/tWait'] = { fromId: 'p14', fromName: 'Tim Jacobs', toId: '', toName: '', toIds: ['p20'], nos: [], serviceId: 'svNz', positionId: 'door', status: 'asked', turn: Object.assign({}, d['assignments/tWait']) };
    d['standIns/pastA'] = Object.assign({}, stand, { date: '2020-01-05' }); d['standIns/pastB'] = Object.assign({}, stand, { date: dayFrom(-8) }); d['standIns/lately'] = Object.assign({}, stand, { date: dayFrom(-7) });
  }));
  await s.settle(); check(!!(await s.docsNow())['standIns/pastA'] && !(await s.page.evaluate(() => window.__fake.listening().some(l => (l.list || l.doc || '').startsWith('standIns')))), 'the office’s app listens to none of the lists, and clears nothing before Rosters is opened');
  await s.go('rosters'); await s.page.waitForSelector('#ro-date'); await s.page.waitForFunction(() => !window.__fake.docs['standIns/pastA']); await s.settle(); docs = await s.docsNow();
  check(!docs['standIns/pastA'] && !docs['standIns/pastB'] && !!docs['standIns/lately'], 'Rosters is opened: the lists of dates more than 7 days ago go, the others stay');
  await s.page.evaluate(x => { window.__fake.docs['standIns/pastC'] = x; }, Object.assign({}, stand, { date: '2020-01-05' })); await s.go('home'); await s.go('rosters'); await s.settle();
  check(!!(await s.docsNow())['standIns/pastC'], '…once in a session');
  await press(s, 'remindone', 'tTim'); await s.settle(); docs = await s.docsNow();
  const noted = docs['standIns/tTim'] || {}, nameOf = id => docs['people/' + id].firstName + ' ' + docs['people/' + id].lastName;
  check((noted.ids || []).length > 0 && noted.ids.length <= 8 && !noted.ids.includes('p14') && noted.names.join() === noted.ids.map(nameOf).join() && noted.date === '2031-03-02' && !!noted.updatedAt && !('id' in noted), 'someone is reminded: who could step in is noted beside the place (' + (noted.names || []).join(', ') + ')');
  check(!('cover' in docs['assignments/tTim']) && !('coverNames' in docs['assignments/tTim']), '…and nothing of it on the place, which every volunteer’s phone downloads');
  await press(s, 'remindone', 'tOld'); await press(s, 'remindone', 'tWait'); await s.settle(); docs = await s.docsNow();
  check(!('cover' in docs['assignments/tOld']) && !('coverNames' in docs['assignments/tOld']) && docs['assignments/tOld'].personId === 'p14' && docs['assignments/tOld'].status === 'pending' && (docs['standIns/tOld'] || {}).date === '2031-03-09' && docs['standIns/tOld'].ids.length > 0,
    'a place that still carries an older list: the new one goes beside it, and the old one comes off');
  check(JSON.stringify(docs['assignments/tWait'].cover) === '["p20"]' && !docs['standIns/tWait'], '…but not while somebody is being asked from it: both stay as they are');
  await finish(s);
  s = await session('linda.pillay@example.com', stepSeed(d => Object.assign(d['assignments/tOld'], { cover: noted.ids, coverNames: noted.names }))); await s.go('rosters'); await s.page.waitForSelector('#ro-date');
  await press(s, 'remindone', 'tOld'); await s.settle(); docs = await s.docsNow();
  check(JSON.stringify(docs['assignments/tOld'].cover) === JSON.stringify(noted.ids) && !docs['standIns/tOld'] && Object.values(docs).some(m => m.roster === 'remind' && (m.turns || []).join() === 'tOld'), 'an older list that is still right is left alone, and nothing is written');
  await finish(s);

  // The church's rules don't know the lists yet: as it was before, for the rest of the session, and nobody sees an error
  s = await session('linda.pillay@example.com', stepSeed()); await s.page.evaluate(() => { window.__fake.beforeStandIns = true; }); await s.go('rosters'); await s.page.waitForSelector('#ro-date');
  await press(s, 'remindone', 'tTim'); await s.settle(); await press(s, 'remindone', 'tOld'); await s.settle(); docs = await s.docsNow();
  const no = (await s.denied()).filter(x => /standIns/.test(x));
  check(docs['assignments/tTim'].cover.join() === noted.ids.join() && docs['assignments/tTim'].coverNames.join() === noted.names.join() && docs['assignments/tOld'].cover.length > 0 && !Object.keys(docs).some(k => /^standIns\//.test(k)), 'older rules: the lists are kept on the places, as before');
  check(no.filter(x => !/^list/.test(x)).length === 1 && !s.errs.length && !/permission/i.test(await s.page.textContent('body')), '…the database is asked once in the session, and nobody is told (' + no.length + ')');
  await s.page.evaluate(() => { const l = window.__fake.denied; l.splice(0, l.length); }); await finish(s);

  // The person's own phone: opened when they say they can't make it, for that place only
  const cant = async (s, id) => { await s.page.waitForSelector('[data-act="rosters:reply"][data-id="' + id + '"][data-s="declined"]'); await s.page.click('[data-act="rosters:reply"][data-id="' + id + '"][data-s="declined"]'); };
  s = await session('tim.jacobs@example.com', stepSeed(d => { d['standIns/tTim'] = stand; })); await s.go('me/serve'); await s.settle();
  check((await gotten(s, 'tTim')) === 0 && !(await s.page.evaluate(() => window.__fake.listening().some(l => (l.list || l.doc || '').startsWith('standIns')))), 'a volunteer’s phone holds no list, and asks for none by itself');
  await cant(s, 'tTim'); await s.page.waitForSelector('#modal [data-act="rosters:asknext"]');
  check(/ask the next free person to take your place, one at a time/.test(await s.page.textContent('#modal')) && (await gotten(s, 'tTim')) === 1, 'I can’t make it: the list is asked for then, once, and the window is the one it always was');
  await s.page.click('#modal [data-act="rosters:asknext"]'); await s.settle(); docs = await s.docsNow();
  const nextAsk = docs['serveSwaps/tTim'] || {};
  check(nextAsk.toId === 'p19' && nextAsk.toName === 'Sam Peters' && nextAsk.chain.join() === 'p19,p20,p10' && nextAsk.names.join() === 'Sam Peters,Kavi Govender,Jason Naidoo' && !JSON.stringify(nextAsk).includes('Clare'), 'Ask the next free person: the first is asked, three are in line with their names, and the fourth is in nobody’s request');
  check(!('cover' in nextAsk.turn) && !('cover' in docs['assignments/tTim']) && docs['assignments/tTim'].status === 'declined' && (await gotten(s, 'tTim')) === 1, '…its copy of the place is the place as it is; the list isn’t asked for again');
  check(Object.values(docs).some(m => m.roster === 'declined' && /Sam Peters/.test(m.body)), '…and the leader and the office are told who was asked');
  await finish(s);
  // An older phone that says no leaves the next name empty: the screens take it from the names beside the chain
  const older = Object.assign({}, docs, { 'serveSwaps/tTim': Object.assign({}, nextAsk, { toId: 'p20', toName: '', asked: ['p19', 'p20'] }) });
  s = await session('sam.peters@example.com', docs); await s.go('me/serve'); await s.page.waitForSelector('[data-act="rosters:takeno"][data-id="tTim"]'); await s.page.click('[data-act="rosters:takeno"][data-id="tTim"]'); await s.settle();
  docs = await s.docsNow(); check(docs['serveSwaps/tTim'].toId === 'p20' && docs['serveSwaps/tTim'].toName === 'Kavi Govender' && docs['serveSwaps/tTim'].names.length === 3, 'Sam says no: Kavi is asked, by the name in the request');
  await finish(s);
  s = await session('tim.jacobs@example.com', older); await s.go('me/serve'); await s.page.waitForSelector('.turn-more');
  check(/Kavi Govender has until .* to answer/.test(await s.page.textContent('.turn-more')), 'a request whose name was left empty by an older phone still says who is asked');
  await finish(s);
  s = await session('kavi.govender@example.com', docs); await s.go('me/serve'); await s.page.waitForSelector('[data-act="rosters:takeyes"][data-id="tTim"]'); await s.page.click('[data-act="rosters:takeyes"][data-id="tTim"]'); await s.settle(); docs = await s.docsNow();
  check(docs['assignments/tTim'].personId === 'p20' && docs['assignments/tTim'].status === 'accepted' && !('cover' in docs['assignments/tTim']) && docs['serveSwaps/tTim'].status === 'taken', 'Kavi says yes: the place is his, and still carries no list');
  await finish(s);

  // Everyone in this position; a second tap while the list is on its way does nothing
  const teamStep = more => stepSeed(d => { d['teams/welcome'].onDecline = 'team'; if (more) more(d); });
  s = await session('tim.jacobs@example.com', teamStep(d => { d['standIns/tTim'] = stand; })); await s.go('me/serve'); await s.settle(); await s.page.evaluate(() => { window.__fake.slowGet = /^standIns\//; });
  await cant(s, 'tTim'); const waits = await s.page.evaluate(() => { const b = document.querySelector('[data-act="rosters:reply"][data-id="tTim"][data-s="declined"]'), was = b.disabled; b.click(); return was; });
  check(waits && (await gotten(s, 'tTim')) === 1, 'while the list is on its way the button waits, and a second tap asks for nothing more');
  // A slow connection: the window is there within half a second, says that it is loading, and becomes the real one
  await s.page.waitForSelector('#modal .cv-wait [role="status"]', { timeout: 5000 }); const slowWin = await s.page.textContent('#modal');
  check(/Can’t make it\?/.test(slowWin) && /Loading/.test(slowWin) && !(await s.page.$('#modal [data-act="rosters:declinego"]')), 'a slow connection: the window opens and says that it is loading – a tap is never met with silence');
  if (process.env.SHOTS) { await s.page.setViewportSize({ width: 390, height: 844 }); await s.page.waitForTimeout(500); await s.page.screenshot({ path: process.env.SHOTS + '/cant-make-it-loading.png' }); }
  await s.page.evaluate(() => { const b = document.querySelector('[data-act="rosters:reply"][data-id="tTim"][data-s="declined"]'); b.disabled = false; b.click(); });   // the button as a page drawn again has it
  check((await gotten(s, 'tTim')) === 1 && (await s.page.$$('#modal .cv-wait')).length === 1, '…tapped once more on a page drawn again: still one window, and nothing more is asked for');
  await s.page.click('#modal [data-act="hub:close"] >> nth=0'); await s.page.evaluate(() => window.__fake.letGet()); await s.page.waitForFunction(() => !document.querySelector('[data-act="rosters:reply"][data-id="tTim"][data-s="declined"]').disabled); await s.settle();
  check(!(await s.page.$('#modal .dialog')) && (await s.docsNow())['assignments/tTim'].status === 'pending', '…closed before the list came: it doesn’t open by itself, and nothing is answered');
  // Answered Yes meanwhile (another date): the window stays away
  await s.page.evaluate(() => { window.__fake.slowGet = /^standIns\//; }); await cant(s, 'tWait');
  await s.page.evaluate(() => { const b = document.createElement('button'); b.dataset.act = 'rosters:reply'; b.dataset.id = 'tWait'; b.dataset.s = 'accepted'; document.querySelector('main').appendChild(b); b.click(); window.__fake.letGet(); }); await s.settle();
  check(!(await s.page.$('#modal .dialog')) && (await s.docsNow())['assignments/tWait'].status === 'accepted', 'Yes tapped while the list is on its way: the window stays away');
  await cant(s, 'tTim'); await s.page.waitForSelector('#modal input[name=cv-who][value="*"]');
  check(!/Sam|Kavi|Jason/.test(await s.page.textContent('#modal')) && await s.page.isEnabled('[data-act="rosters:reply"][data-id="tTim"][data-s="declined"]'), '“Ask everyone in this position” is offered, without a name');
  await s.page.click('#modal [data-act="rosters:declinego"]'); await s.settle(); docs = await s.docsNow();
  check(docs['serveSwaps/tTim'].toIds.join() === 'p19,p20,p10,p15' && !('cover' in docs['serveSwaps/tTim'].turn) && !('names' in docs['serveSwaps/tTim']) && Object.values(docs).some(m => m.roster === 'cover' && m.to.length === 4), '…and sends: everyone on the list is asked');
  await finish(s);

  // Nobody noted, no answer, no signal, "View as": the leader is told, as when nobody is free
  const leaderTold = async s => { const w = await s.page.textContent('#modal'); return /Your department leader, Clare Jacobs, will be told and will find someone\./.test(w) && !(await s.page.$('#modal input[name=cv-who]')); };
  s = await session('tim.jacobs@example.com', teamStep(d => Object.assign(d['assignments/tOld'], oldList))); await s.go('me/serve'); await cant(s, 'tTim'); await s.page.waitForSelector('#modal [data-act="rosters:declinego"]');
  check((await gotten(s, 'tTim')) === 1 && await leaderTold(s), 'nobody noted for this place: the window that tells the leader');
  await s.page.click('#modal [data-act="rosters:declinego"]'); await s.settle(); docs = await s.docsNow();
  check(docs['assignments/tTim'].status === 'declined' && !docs['serveSwaps/tTim'] && Object.values(docs).some(m => m.roster === 'declined'), '…Send tells them, and nobody is asked');
  await cant(s, 'tOld'); await s.page.waitForSelector('#modal input[name=cv-who][value="*"]');
  check((await gotten(s, 'tOld')) === 0, 'a place that still carries its own list: as before, with nothing asked of the database');
  await s.page.click('#modal [data-act="rosters:declinego"]'); await s.settle(); docs = await s.docsNow();
  check(docs['serveSwaps/tOld'].toIds.join() === 'p20' && JSON.stringify(docs['serveSwaps/tOld'].turn.cover) === '["p20"]' && JSON.stringify(docs['assignments/tOld'].cover) === '["p20"]', '…and the copy in the request is the place exactly as it is');
  await finish(s);
  // A department that tells its leader (as most do) never needs the list: the window is there in the same moment, and nothing is asked for
  s = await session('tim.jacobs@example.com', stepSeed(d => { d['teams/welcome'].onDecline = 'leader'; d['standIns/tTim'] = stand; })); await s.go('me/serve'); await s.page.waitForSelector('[data-act="rosters:reply"][data-id="tTim"][data-s="declined"]');
  const atOnce = await s.page.evaluate(() => { document.querySelector('[data-act="rosters:reply"][data-id="tTim"][data-s="declined"]').click(); return !!document.querySelector('#modal [data-act="rosters:declinego"]'); });
  check(atOnce && await leaderTold(s) && (await gotten(s, 'tTim')) === 0, 'a department that tells its leader: the window opens at once, and no list is asked for');
  await finish(s);
  s = await session('tim.jacobs@example.com', teamStep(d => { d['standIns/tTim'] = stand; })); await s.go('me/serve'); await s.settle();
  check(await s.page.evaluate(() => Store.standInSet([{ id: 'tTim', ids: ['p14'], names: ['x'], date: '' }])) === false && await s.page.evaluate(() => Store.standInsOld()) === false, 'a volunteer’s app never writes one');
  await s.page.evaluate(() => { window.__fake.slowGet = /^standIns\//; }); const t0 = Date.now(); await cant(s, 'tTim'); await s.page.waitForSelector('#modal [data-act="rosters:declinego"]', { timeout: 20000 });
  check(Date.now() - t0 >= 5500 && await leaderTold(s), 'no answer from the database in 6 seconds: the window opens all the same, and tells the leader');
  await s.page.evaluate(() => { window.__fake.letGet(); Hub.closeModal(); }); await s.settle();
  await s.page.context().setOffline(true); const none = await s.page.evaluate(() => Store.standIn('tTim')); await s.page.context().setOffline(false);
  check(none === null && (await gotten(s, 'tTim')) === 1, 'no signal: no list, and nothing is asked for');
  await finish(s);
  s = await session('linda.pillay@example.com', stepSeed(d => { d['standIns/tTim'] = stand; })); await s.settle();
  const asOffice = await s.page.evaluate(() => Store.standIn('tTim')), asOther = await s.page.evaluate(() => { Store.preview('member'); return Store.standIn('tTim').then(x => { Store.preview('admin'); return x; }); });
  check(asOffice && asOffice.ids.length === 4 && asOther === null, 'the office may open one; “View as” opens none');
  await finish(s);
  }
  /* ---------- roster reminders (catch-up plan step 5; js/remind.js): each person's own app, into their own Messages ---------- */
  console.log('Roster reminders:');
  const Remind = require('../../js/remind.js');
  const dayN = n => new Date(Date.now() + 120 * 60000 + n * 864e5).toISOString().slice(0, 10);   // the church's clock
  let pick = null;   // a service soon enough that a reminder is due now, whatever the day and time the test runs
  for (let n = 1; n <= 8 && !pick; n++) {
    const svc = { id: 'svRm', date: dayN(n), time: '18:00' }, k = Remind.due({ id: 'rmTim', serviceId: 'svRm', personId: 'p14', status: 'pending', state: 'published' }, { svc, cfg: { remindOn: true } }, Date.now(), []);
    if (k) pick = { svc, k };
  }
  const remindSeed = on => {
    const d = seedDocs(); Object.keys(d).filter(k => k.startsWith('assignments/')).forEach(k => { d[k].state = 'published'; });
    d['rosterConfig/main'] = { draftsOn: true, remindOn: on }; d['services/svRm'] = { date: pick.svc.date, time: '18:00', name: 'Evening service' };
    d['assignments/rmTim'] = { serviceId: 'svRm', positionId: 'door', personId: 'p14', status: 'pending', state: 'published', teamId: 'welcome', periodId: pick.svc.date.slice(0, 7) };
    return d;
  };
  s = await session('tim.jacobs@example.com', remindSeed(false));
  check(await s.page.evaluate(() => Store.remindTick('en')) === 0, 'reminders off (as every church starts): nothing is written');
  await s.settle(); docs = await s.docsNow();
  check(!Object.keys(docs).some(k => k.startsWith('messages/rr_')) && !docs['remindTo/p14'], '…not a message, not a copy for the robot');
  await finish(s);
  // One shape for notes, step 2a: their own reminders are worked out on their own phone and shown in Messages – never written.
  // Two reminders due (two services): before 2a, opening the app wrote two messages; now none.
  let pick2 = null;
  for (let n = 1; n <= 8 && !pick2; n++) {
    const svc = { id: 'svRm2', date: dayN(n), time: '08:00' };
    if (svc.date !== pick.svc.date && Remind.due({ id: 'rmTim2', serviceId: 'svRm2', personId: 'p14', status: 'pending', state: 'published' }, { svc, cfg: { remindOn: true } }, Date.now(), [])) pick2 = svc;
  }
  const twoSeed = remindSeed(true);
  // Only these two: Tim's Sunday turns in the demo church have reminders of their own, and on a Wednesday (4 days before) one is due as well
  Object.keys(twoSeed).filter(k => k.startsWith('assignments/') && k !== 'assignments/rmTim' && twoSeed[k].personId === 'p14').forEach(k => { delete twoSeed[k]; });
  if (pick2) { twoSeed['services/svRm2'] = { date: pick2.date, time: '08:00', name: 'Early service' }; twoSeed['assignments/rmTim2'] = { serviceId: 'svRm2', positionId: 'door', personId: 'p14', status: 'pending', state: 'published', teamId: 'welcome', periodId: pick2.date.slice(0, 7) }; }
  s = await session('tim.jacobs@example.com', twoSeed);
  const wrote = await s.page.evaluate(() => Store.remindTick('en')); await s.settle(); docs = await s.docsNow();
  const rmId = Remind.messageId(pick.k, pick.svc.date, 'p14');   // one per person, kind and service day: the id an older copy wrote
  const shownRm = await s.page.evaluate(k => Store.get('messages', k), rmId), ownRm = await s.page.evaluate(() => Store.list('messages').filter(m => m.local && m.kind === 'roster' && m.to.join() === 'p14').length);
  const msgWrites = (await s.page.evaluate(() => window.__fake.writes)).filter(w => w.some(x => /^messages\//.test(x))).length;
  check(wrote === 0 && !!shownRm && shownRm.local === true && shownRm.to.join() === 'p14' && shownRm.fromId === 'p14' && shownRm.kind === 'roster', 'reminders on: their own reminder is in their Messages, worked out on their phone (the same id an older copy wrote)');
  check(ownRm === (pick2 ? 2 : 1) && msgWrites === 0 && !Object.keys(docs).some(k => k.startsWith('messages/rr_')), '…with ' + ownRm + ' reminders due, opening the app writes no message at all (before step 2a: one write for each)');
  check(!!docs['remindTo/p14'] && docs['remindTo/p14'].email === docs['people/p14'].email && docs['remindTo/p14'].mobile === '' && docs['remindTo/p14'].lang === 'en', '…and the robot’s copy of their email address, never their number');
  check(await s.page.evaluate(() => Store.remindTick('en')) === 0, 'never written later either');
  await s.page.evaluate(() => Store.setRemindPrefs('p14', { email: false })); await s.settle(); docs = await s.docsNow();
  check(docs['remindPrefs/p14'].email === false && !docs['remindTo/p14'], 'email switched off: the robot’s copy goes');
  const offId = 'messages/ro_email_p14_' + new Date().toISOString().slice(0, 10), offN = docs[offId];
  check(!!offN && offN.roster === 'remindoff' && offN.fromId === 'p14' && offN.to.join() === docs['settings/church'].rosterTeam.filter(x => x !== 'p14').join() && offN.turns.includes('rmTim') && !/because|reason/i.test(offN.body),
    '…and the roster team is told in Messages who switched off which way, about their coming scheduled position (never a reason)');
  check(Object.keys(docs).filter(k => k.startsWith('messages/ro_')).length === 1, '…once');
  await s.page.evaluate(() => Store.setRemindPrefs('p14', { sms: true })); await s.settle(); docs = await s.docsNow();
  check(docs['remindPrefs/p14'].sms === true && docs['remindPrefs/p14'].smsHow === 'me' && docs['remindPrefs/p14'].smsBy === 'p14' && !!docs['remindPrefs/p14'].smsAt && !docs['remindTo/p14'],
    'agreed to SMS on their own page, kept with the date – but with an email address on People, the robot still gets no number');
  await s.page.evaluate(() => Store.put('blockouts', { personId: 'p14', from: '2031-06-01', to: '2031-06-03', reason: 'Away: a wedding' })); await s.settle(); docs = await s.docsNow();
  check(JSON.stringify(docs['remindPrefs/p14'].away) === JSON.stringify(['2031-06-01~2031-06-03']), 'their days away are kept with their choices as dates only – never the reason');
  await finish(s);
  // Days away that repeat, and for one service only (step away-patterns-data): kept with their boxes; the robot's copy holds whole days as plain dates
  const RCore = require('../../js/roster.js'), today8 = RCore.churchDay(Date.now()), third8 = { every: 'month', nth: 3, weekday: 0 };
  const want8 = RCore.awayTimes(Object.assign({ from: '2026-01-18', to: '2026-01-18' }, third8), today8, RCore.addDays(today8, 112)).map(x => x.from + '~' + x.to);
  const prefWrites = async () => (await s.page.evaluate(() => window.__fake.writes)).filter(w => w.some(x => /^remindPrefs\//.test(x))).length;
  const patSeed = remindSeed(true); Object.keys(patSeed).filter(k => k.startsWith('blockouts/') && patSeed[k].personId === 'p14').forEach(k => { delete patSeed[k]; });
  patSeed['blockouts/bPat'] = Object.assign({ personId: 'p14', from: '2026-01-18', to: '2026-01-18', reason: 'Away: my parents' }, third8);
  patSeed['blockouts/bSlot'] = { personId: 'p14', from: today8, to: today8, slot: '08:00', reason: 'Away: a run' };
  s = await session('tim.jacobs@example.com', patSeed);
  await s.page.evaluate(() => Store.remindTick('en')); await s.settle(); docs = await s.docsNow();
  check(JSON.stringify((docs['remindPrefs/p14'] || {}).away) === JSON.stringify(want8) && want8.length >= 3, 'days away that repeat: opening the app gives the robot the next 16 weeks as plain dates (' + want8.length + '), without the one for one service only, never the reason');
  await s.page.evaluate(() => { Store.remindTick('en'); Store.remindTick('en'); }); await s.settle();
  check(await prefWrites() === 1, '…one write, and none while nothing changed');
  const saved8 = await s.page.evaluate(() => { const b = Store.put('blockouts', { personId: 'p14', from: '2031-06-05', to: '', every: 'month', nth: 'last', weekday: 0, slot: '10:00', until: '' }); return b.id; }); await s.settle(); docs = await s.docsNow();
  check(docs['blockouts/' + saved8].from === '2031-06-29' && docs['blockouts/' + saved8].to === '2031-06-29' && docs['blockouts/' + saved8].slot === '10:00' && docs['blockouts/' + saved8].nth === 'last' && !('until' in docs['blockouts/' + saved8]), 'saved with its boxes, from and to made its first time, so an older copy of the app sees one plain day');
  check(await prefWrites() === 1, '…and no write to the robot’s copy: it is for one service only');
  const none8 = await s.page.evaluate(() => { const n = Store.list('blockouts').length; Store.put('blockouts', { personId: 'p14', from: '2031-06-05', to: '2031-06-05', every: 'month', nth: 9, weekday: 0 }); return Store.list('blockouts').length - n; });
  check(none8 === 0, 'a pattern that makes no sense isn’t saved');
  await s.page.evaluate(() => { location.hash = '#/me/away'; }); await s.settle();
  const me8 = await s.page.evaluate(() => document.querySelector('main, #main, body').innerText);
  check(/The 3rd Sunday of every month/.test(me8) && /Not at 10am, the last Sunday of every month/.test(me8) && /Not at 8am, /.test(me8), 'Me → Days away says them in words');
  await s.page.evaluate(() => Store.remove('blockouts', 'bPat')); await s.settle(); docs = await s.docsNow();
  check(docs['remindPrefs/p14'].away.length === 0 && await prefWrites() === 2, 'taken off again: the robot’s copy is empty');
  await finish(s);
  const plainSeed = remindSeed(true); plainSeed['blockouts/bOld'] = { personId: 'p14', from: '2026-01-04', to: '2026-01-04' }; plainSeed['blockouts/bNew'] = { personId: 'p14', from: '2031-01-05', to: '2031-01-05' };
  plainSeed['remindPrefs/p14'] = { away: ['2026-01-04~2026-01-04'] };
  s = await session('tim.jacobs@example.com', plainSeed); await s.page.evaluate(() => Store.remindTick('en')); await s.settle();
  check(await prefWrites() === 0, 'someone with plain days away only: opening the app writes nothing, as before');
  await finish(s);
  /* ---------- Days away that repeat, and for one service only: the screens (step away-patterns-screens) ----------
   * The clock is fixed on a Friday (25 Dec 2026), so "the first time" of each choice is a known date. */
  const NOW9 = '2026-12-25T10:00:00+02:00', today9 = '2026-12-25';
  const screen9 = more => {
    const d = seedDocs({ date: NOW9 }); Object.keys(d).filter(k => k.startsWith('blockouts/') && d[k].personId === 'p14').forEach(k => { delete d[k]; });
    d['blockouts/bOld'] = { personId: 'p14', from: '2027-03-07', to: '2027-03-07', reason: 'Away: holiday' };
    if (more) more(d); return d;
  };
  const mine9 = async s => Object.entries(await s.docsNow()).filter(([k, v]) => k.startsWith('blockouts/') && v.personId === 'p14' && k !== 'blockouts/bOld').map(([k, v]) => Object.assign({ id: k.slice(10) }, v));
  const said9 = s => s.page.evaluate(() => { const x = document.getElementById('aw-say'); return x.hidden ? '' : x.textContent; });
  const chip9 = (k, v) => '#modal .pchip[data-k="' + k + '"][data-v="' + v + '"]';
  const rows9 = s => s.page.$$eval('main .list .item', els => els.map(e => e.textContent.replace(/\s+/g, ' ').trim()));
  const openAway9 = async s => { await s.page.click('main .page-head [data-act="rosters:addaway"]'); await s.page.waitForSelector('#modal #aw-more'); };
  s = await session('tim.jacobs@example.com', screen9(), { date: NOW9 });
  await s.page.setViewportSize({ width: 390, height: 844 }); await s.go('me/away');
  const before9 = await rows9(s);
  check(before9.length === 1 && /7 Mar 2027/.test(before9[0]) && /Away: holiday/.test(before9[0]), 'an old plain entry looks as it did: its date and reason');
  await openAway9(s);
  check(!(await s.page.$('#modal .req-key')) && !(await s.page.$eval('#aw-more', e => e.open)) && !(await s.page.isVisible('#modal .pchip')) && await said9(s) === '',
    'the plain window shows nothing of patterns until More options is opened');
  await s.page.click('#aw-more > summary');
  check((await s.page.$$eval('#aw-svcs .pchip', els => els.map(e => e.textContent))).join() === 'The whole day,8am,10am,5pm', 'Only one service: a chip for each service they serve at');
  await s.page.click(chip9('every', 'month'));
  check(!(await s.page.isVisible('#aw-once')) && await said9(s) === 'Tap which one: 1st to last.', 'Every month: the ticks and dates are put away, and it asks which one');
  await s.page.click('#modal [data-act="rosters:saveaway"]'); await s.settle();
  check((await mine9(s)).length === 0 && await s.page.isVisible('#aw-err'), '…nothing is saved without it');
  await s.page.click(chip9('nth', '3'));
  check(await said9(s) === 'The 3rd Sunday of every month', 'the line says what is chosen, in the engine’s words');
  await s.page.click(chip9('slot', '08:00'));
  check(await said9(s) === 'Not at 8am, the 3rd Sunday of every month', '…and with one service');
  await s.page.click('#modal [data-act="rosters:saveaway"]'); await s.settle();
  let got = await mine9(s);
  check(got.length === 1 && got[0].every === 'month' && got[0].nth === 3 && got[0].weekday === 0 && got[0].slot === '08:00' && got[0].from === '2027-01-17' && got[0].to === '2027-01-17' && got[0].reason === 'Away' && !('until' in got[0]),
    'saved: every month, from the first such day on or after today');
  if (await s.page.$('#modal .aw-on')) await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
  check((await rows9(s)).some(t => /Not at 8am, the 3rd Sunday of every month/.test(t)) && !!(await s.page.$('main [data-act="rosters:delaway"][data-id="' + got[0].id + '"]')), 'the list shows it as its plain line, with Remove');
  // Every year: dates that are over mean the next time
  await openAway9(s); await s.page.click('#aw-more > summary'); await s.page.click(chip9('every', 'year'));
  await s.page.fill('#aw-yf', '2026-01-01'); await s.page.fill('#aw-yt', '2027-01-01'); await s.page.dispatchEvent('#aw-yt', 'change');
  check(await said9(s) === 'A time away that comes every year must be shorter than a year.', 'a year or longer can’t come every year, and the line says so');
  await s.page.click('#modal [data-act="rosters:saveaway"]'); await s.settle();
  check((await mine9(s)).length === 1, '…and it isn’t saved');
  await s.page.fill('#aw-yf', '2026-06-01'); await s.page.fill('#aw-yt', '2026-08-31'); await s.page.dispatchEvent('#aw-yt', 'change');
  check(await said9(s) === 'June to August, every year', 'Every year, in words');
  await s.page.click('#modal [data-act="rosters:saveaway"]'); await s.settle();
  const year9 = (await mine9(s)).find(b => b.every === 'year');
  check(!!year9 && year9.from === '2027-06-01' && year9.to === '2027-08-31' && !year9.slot, 'June to August chosen in December is saved as next winter');
  if (await s.page.$('#modal .aw-on')) await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
  // One service only, once
  await openAway9(s); await s.page.locator('#modal .aw-d').first().check(); await s.page.click('#aw-more > summary'); await s.page.click(chip9('slot', '10:00'));
  const day9 = await s.page.locator('#modal .aw-d').first().getAttribute('value');
  check(/^Not at 10am, .*27 Dec/.test(await said9(s)), 'one service, once: the line names the service and the day');
  await s.page.click('#modal [data-act="rosters:saveaway"]'); await s.settle();
  const once9 = (await mine9(s)).find(b => !b.every);
  check(!!once9 && once9.slot === '10:00' && once9.from === day9 && once9.to === day9 && !('nth' in once9), 'saved for that service only');
  if (await s.page.$('#modal .aw-on')) await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
  check((await rows9(s)).some(t => /Not at 10am, /.test(t)), '…and listed in words');
  // Remove: a pattern goes as a whole
  for (const b of await mine9(s)) { await s.page.click('main [data-act="rosters:delaway"][data-id="' + b.id + '"]'); await s.settle(); }
  check((await mine9(s)).length === 0 && JSON.stringify(await rows9(s)) === JSON.stringify(before9), 'each one removed again, all of it; the old entry is as it was');
  await finish(s);

  // Once a year: "Still right?" on Me, kept on this device only
  const old9 = d => {
    d['blockouts/bDue'] = { personId: 'p14', from: '2026-06-01', to: '2026-08-31', every: 'year', slot: '08:00', reason: 'Away', updatedAt: '2025-12-20 10:00' };
    d['blockouts/bNew'] = { personId: 'p14', from: '2027-01-03', to: '2027-01-03', every: 'month', nth: 1, weekday: 0, reason: 'Away', updatedAt: '2026-12-01 10:00' };
  };
  s = await session('tim.jacobs@example.com', screen9(old9), { date: NOW9 });
  await s.page.setViewportSize({ width: 390, height: 844 }); await s.go('me'); await s.page.waitForSelector('.aw-still');
  check((await s.page.$$('.aw-still')).length === 1 && (await s.page.textContent('.aw-still p')) === 'Still right? Not at 8am, June to August, every year', 'a year after it was saved: one line on Me asks if it is still right (not for one saved this month)');
  await s.page.click('.aw-still [data-act="me:stillyes"]'); await s.settle();
  check(!(await s.page.$('.aw-still')) && await s.page.evaluate(() => Store.pref('awayStill_bDue')) === today9 && (await s.docsNow())['blockouts/bDue'].updatedAt === '2025-12-20 10:00',
    'Yes: remembered on this device; the entry is not written again');
  await s.go('home'); await s.go('me'); await s.page.waitForSelector('main h1');
  check(!(await s.page.$('.aw-still')), '…and it isn’t asked again');
  await s.page.evaluate(() => { Store.pref('awayStill_bDue', '2025-12-24'); Hub.render(); });
  check(!!(await s.page.$('.aw-still')), 'a year after that Yes it asks again');
  await s.page.click('.aw-still [data-act="me:stillremove"]');
  check(!!(await s.docsNow())['blockouts/bDue'], 'Remove asks for a second tap');
  await s.page.click('.aw-still [data-act="me:stillremove"]'); await s.settle();
  check(!(await s.docsNow())['blockouts/bDue'] && !!(await s.docsNow())['blockouts/bNew'] && !(await s.page.$('.aw-still')), '…and then the whole pattern is gone');
  await finish(s);

  // The church office: the Days away page and the picker say "Away at 8am"; choosing another person redraws their services
  const office9 = d => {
    d['services/svAway'] = { date: '2027-01-10', time: '08:00', name: 'Early service' };
    d['blockouts/bRun'] = { personId: 'p14', from: '2027-01-10', to: '2027-01-10', slot: '08:00', reason: 'Away: a run' };
  };
  s = await session('linda.pillay@example.com', screen9(office9), { date: NOW9 });
  await s.page.setViewportSize({ width: 390, height: 844 }); await s.go('rosters/away');
  const off9 = await rows9(s);
  check(off9.some(t => /10 Jan · Away at 8am: a run/.test(t)) && off9.some(t => /7 Mar · Away: holiday/.test(t)), 'Days away: one service says “Away at 8am”; a plain entry reads as before');
  const why9 = await s.page.evaluate(() => { const k = Store.list('skills').find(x => x.personId === 'p14'); window.__pos = k.positionId; return k.positionId; });
  await s.go('rosters'); await s.page.waitForSelector('#ro-wrap');
  await s.page.evaluate(p => { const b = document.createElement('button'); b.dataset.act = 'rosters:assign'; b.dataset.s = 'svAway'; b.dataset.p = p; document.querySelector('main').appendChild(b); b.click(); }, why9);
  await s.page.waitForSelector('#modal .item[data-person="p14"]');
  check(/Away at 8am: a run/.test(await s.page.textContent('#modal .item[data-person="p14"]')), 'the picker says “Away at 8am” for that service');
  await s.page.click('#modal .dlg-foot button[data-act="hub:close"]');
  await s.go('rosters/away'); await openAway9(s); await s.page.click('#aw-more > summary');
  // walk-through 2, F10: the office's window for someone else never says "you"; for oneself it still does
  const awHead9 = () => s.page.evaluate(() => [document.querySelector('#modal .dlg-h').textContent, (document.querySelector('#aw-once legend') || {}).textContent || ''].join(' '));
  check(/Add days away/.test(await awHead9()) && /days you can’t serve/.test(await awHead9()), 'the office’s window, for oneself: Add days away, the days you can’t serve');
  await s.page.selectOption('#aw-p', 'p14');
  check(!/you can’t|you won’t|You won’t/.test(await awHead9()) && /days they can’t serve/.test(await awHead9()) && /Days they can’t serve/.test(await awHead9()), '…for someone else: the days they can’t serve (' + await awHead9() + ')');
  const three9 = await s.page.$$eval('#aw-svcs .pchip', els => els.map(e => e.textContent));
  await s.page.click(chip9('slot', '08:00'));
  const nobody9 = await s.page.evaluate(() => Store.list('people').find(p => p.active !== false && p.familyRole !== 'child' && !Store.list('skills').some(k => k.personId === p.id)).id);
  await s.page.selectOption('#aw-p', nobody9);
  check(three9.length === 4 && !(await s.page.$('#aw-svcs .pchip')) && await said9(s) === '', 'the office choosing someone else gets that person’s services, and none where there is nothing to choose');
  await finish(s);

  // A department's leader: the same words, never a reason
  const lead9 = () => drafts(d => {
    d['services/svJan'] = { date: '2031-01-05', time: '08:00', name: 'Early service' };
    d['teamPools/tech'] = { people: [{ id: 'p20', n: 'Kavi G.' }], ids: ['p20'], skills: [{ personId: 'p20', positionId: 'sound', frequency: 'monthly', times: [] }], away: [{ personId: 'p20', from: '2031-01-05', to: '2031-01-05', slot: '08:00' }], groups: [] };
    d['blockouts/bKavi'] = { personId: 'p20', from: '2031-01-05', to: '2031-01-05', slot: '08:00', reason: 'Away: SECRET' };
    d['assignments/dKavi'] = { serviceId: 'svJan', positionId: 'sound', personId: 'p20', status: 'pending', state: 'draft', teamId: 'tech', periodId: '2031-01' };
  });
  s = await session('tim.jacobs@example.com', lead9()); await s.page.setViewportSize({ width: 390, height: 844 });
  await has(s, 'dKavi', true); await s.go('rosters/team'); await s.page.waitForSelector('.chip[data-id="dKavi"]');
  const chipText = await s.page.textContent('.chip[data-id="dKavi"]'), lines9 = await s.page.textContent('main .ro-lines');
  check(/Away at 8am/.test(chipText) && /Kavi G\.: Away at 8am, /.test(lines9), 'a leader’s page: “Away at 8am” on the name and on the line above');
  check(!/SECRET/.test(await s.page.evaluate(() => document.body.innerHTML + JSON.stringify(Store.list('blockouts')))), '…and never the reason');
  await finish(s);

  /* 390px: the window with More options, in English, isiXhosa and Sesotho */
  for (const lang of ['en', 'xh', 'st']) {
    s = await session('tim.jacobs@example.com', screen9(old9), { date: NOW9 });
    await s.page.setViewportSize({ width: 390, height: 844 }); await s.page.evaluate(l => I18n.set(l), lang); await s.go('me/away');
    const wide = sel => s.page.evaluate(q => Math.max(0, document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll(q)].map(e => Math.round(e.getBoundingClientRect().right - innerWidth))), sel);
    let over = await wide('main .list *');
    await openAway9(s); await s.page.click('#aw-more > summary'); await s.page.click(chip9('slot', '08:00')); await s.page.click(chip9('every', 'month')); await s.page.click(chip9('nth', 'last'));
    over = Math.max(over, await wide('#modal .dialog, #modal .dialog *'));
    await s.page.click(chip9('every', 'year')); await s.page.fill('#aw-yf', '2027-12-15'); await s.page.fill('#aw-yt', '2028-01-10'); await s.page.dispatchEvent('#aw-yt', 'change');
    over = Math.max(over, await wide('#modal .dialog, #modal .dialog *'));
    await s.page.click('#modal .dlg-foot [data-act="hub:close"]'); await s.go('me'); await s.page.waitForSelector('.aw-still');
    over = Math.max(over, await wide('.aw-still, .aw-still *'));
    check(over <= 1, lang + ' at 390px: the list, the window and “Still right?” fit' + (over > 1 ? ' (+' + over + ')' : ''));
    await finish(s);
  }

  s = await session('linda.pillay@example.com', remindSeed(true));
  await s.page.evaluate(() => Store.remindTick('en')); await s.settle(); docs = await s.docsNow();
  const copies = Object.keys(docs).filter(k => k.startsWith('remindTo/'));
  check(copies.includes('remindTo/p14') && copies.every(k => !docs[k].mobile && docs[k].email === docs['people/' + k.slice(9)].email),
    'the roster team’s app keeps the robot’s copies for everyone serving soon: exactly the email on People');
  // Someone who has left or died: their copy goes at once, and the roster team's app never writes it back (catch-up plan step 8, R1)
  await s.page.evaluate(() => { const p = Store.get('people', 'p14'); p.active = false; p.category = 'Former member'; p.archivedAt = '2031-01-01'; Store.put('people', p); });   // as Mark as left does it
  await s.settle(); docs = await s.docsNow();
  check(docs['people/p14'].active === false && !docs['remindTo/p14'], 'marked as left: the robot’s copy of their address is deleted at once');
  await s.page.evaluate(() => Store.remindTick('en')); await s.settle(); docs = await s.docsNow();
  check(!docs['remindTo/p14'] && docs['assignments/rmTim'].personId === 'p14' && Object.keys(docs).some(k => k.startsWith('remindTo/')),
    '…and though they are still on a published roster, the roster team’s app writes no copy for them (it still does for the others)');
  await finish(s);
  const gone = remindSeed(false); gone['remindTo/p14'] = { email: gone['people/p14'].email, mobile: '', name: '', lang: 'en' };
  s = await session('linda.pillay@example.com', gone);
  await s.page.evaluate(() => { const p = JSON.parse(JSON.stringify(Store.get('people', 'p14'))); p.active = false; p.category = 'Deceased'; p.deceasedAt = '2031-01-01'; p.appRole = 'none'; Store.put('people', p); });   // as Record a death does it
  await s.settle(); docs = await s.docsNow();
  check(!docs['remindTo/p14'] && docs['people/p14'].active === false, 'with reminders switched off too: recording a death deletes their copy');
  await finish(s);
  // Only the category changed to Former member (the Category box, Change selected…, the Elvanto import), active still true (Architect's F1)
  const catOnly = remindSeed(true); catOnly['remindTo/p14'] = { email: catOnly['people/p14'].email, mobile: '', name: '', lang: 'en' };
  s = await session('linda.pillay@example.com', catOnly);
  await s.page.evaluate(() => { const p = JSON.parse(JSON.stringify(Store.get('people', 'p14'))); p.category = 'Former member'; Store.put('people', p); });   // as Edit details → Category does it
  await s.settle(); docs = await s.docsNow();
  check(!docs['remindTo/p14'] && docs['people/p14'].active !== false && docs['people/p14'].category === 'Former member', 'only the category changed to Former member: their copy is deleted at once');
  await s.page.evaluate(() => Store.remindTick('en')); await s.settle(); docs = await s.docsNow();
  check(!docs['remindTo/p14'], '…and the roster team’s app writes no copy for them');
  const w0 = (await s.page.evaluate(() => window.__fake.writes)).length;
  const newId = await s.page.evaluate(() => Store.put('people', { firstName: 'Made', lastName: 'Up', email: 'made.up@example.org', category: 'Former member', active: true }).id);   // a first import of a former member
  await s.settle();
  const after = (await s.page.evaluate(() => window.__fake.writes)).slice(w0);
  check(!!newId && !after.some(w => w.some(x => x === 'delete remindTo/' + newId)), 'adding someone who is already a Former member: no delete of a copy they never had');
  await finish(s);

  /* ---------- the reminder screens (catch-up plan step 7): Me, a leader's list, Settings → Reminders, Messages, Church health ---------- */
  console.log('Roster reminder screens:');
  const screenSeed = (o) => {
    const d = remindSeed(true); o = o || {};
    d['skills/p14_door'] = { personId: 'p14', positionId: 'door', frequency: 'monthly' };
    d['teams/welcome'] = Object.assign({}, d['teams/welcome'], { leaderIds: ['p15'], rosteredBy: 'leaders' });
    d['rosterConfig/leaders'] = { by: { welcome: 'p15' } };
    d['teamPools/welcome'] = { people: [{ id: 'p14', n: 'Tim J' }], ids: ['p14'], skills: [{ personId: 'p14', positionId: 'door', frequency: 'monthly', times: [] }], away: [], groups: [] };
    d['rosterPeriods/' + pick.svc.date.slice(0, 7)] = { state: 'published', teams: {} };
    if (o.noEmail) d['people/p14'] = Object.assign({}, d['people/p14'], { email: '' });
    if (o.noMobile) d['people/p14'] = Object.assign({}, d['people/p14'], { email: '', mobile: '' });
    return d;
  };
  const narrow = async s => (await s.page.evaluate(() => document.documentElement.scrollWidth)) <= 391;
  const phone = { ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' };

  // Me → Serving: How should we remind you? (at phone width)
  s = await session('tim.jacobs@example.com', screenSeed(), phone);
  await s.go('me/serve'); await s.page.click('#me-more > summary'); await s.page.waitForSelector('#me-remind');
  let txt = await s.page.textContent('#me-remind');
  check(/How should we remind you\?/.test(txt) && /In Messages/.test(txt) && /Always on/.test(txt) && /By email/.test(txt) && /Sent to tim\.jacobs@example\.com/.test(txt) && /SMS reminders are only for people without an email address/.test(txt)
    && !(await s.page.$('#me-remind [data-act="me:remindsms"]')), 'Me → Serving: Messages always on; email on, with its address; SMS only for someone without an email address');
  check(/the church office will know/.test(txt) && await narrow(s), '…says the church office will know if email is switched off, and fits at 390px');
  await s.page.click('#me-remind [data-act="me:remindemail"]'); await s.settle(); docs = await s.docsNow();
  check(docs['remindPrefs/p14'].email === false && /Switched off/.test(await s.page.textContent('#me-remind')) && !!(await s.page.$('#me-remind [data-act="me:remindemail"][data-v="on"]')), '…switching email off is saved, and the button becomes Switch on');
  await finish(s);
  s = await session('tim.jacobs@example.com', screenSeed({ noEmail: true }), phone);
  await s.go('me/serve'); await s.page.click('#me-more > summary'); await s.page.waitForSelector('#me-remind');
  txt = await s.page.textContent('#me-remind');
  check(/Send me an SMS reminder/.test(txt) && /The church pays for each one/.test(txt) && /stop at any time/.test(txt) && !/082 000/.test(txt) && /We don’t have an email address for you/.test(txt), 'no email address: Send me an SMS reminder, with plain words about cost and stopping (and never the number)');
  await s.page.click('#me-remind [data-act="me:remindsms"]'); await s.settle(); docs = await s.docsNow();
  check(docs['remindPrefs/p14'].sms === true && docs['remindPrefs/p14'].smsHow === 'me' && docs['remindTo/p14'] && docs['remindTo/p14'].mobile === docs['people/p14'].mobile && /Stop SMS reminders/.test(await s.page.textContent('#me-remind')), '…agreeing is saved (on their own page), and the button becomes Stop SMS reminders');
  await s.page.click('#me-remind [data-act="me:remindsms"]'); await s.settle(); docs = await s.docsNow();
  check(docs['remindPrefs/p14'].sms === false && !!docs['remindPrefs/p14'].smsOffAt && !docs['remindTo/p14'], '…and stopping them removes the robot’s copy of the number');
  await finish(s);
  s = await session('tim.jacobs@example.com', screenSeed({ noMobile: true }), phone);
  await s.go('me/serve'); await s.page.click('#me-more > summary'); await s.page.waitForSelector('#me-remind');
  check(/Ask the office to add your cellphone number/.test(await s.page.textContent('#me-remind')) && !(await s.page.$('#me-remind [data-act="me:remindsms"]')), 'no email address and no cellphone number: Ask the office to add your cellphone number');
  await finish(s);

  // A team leader records an agreement – never a number; then the office does the same from the person's page
  s = await session('clare.jacobs@example.com', screenSeed({ noEmail: true }), phone);
  await s.go('rosters/team'); await s.page.waitForSelector('#sms-rec');
  await s.page.click('#sms-rec > summary');
  txt = await s.page.textContent('#sms-rec');
  check(/Tim J/.test(txt) && /They agreed to SMS reminders/.test(txt) && !/082 000/.test(await s.page.textContent('main')) && await narrow(s), 'a team leader’s list: each person without email, with They agreed to SMS reminders; no number is shown; fits at 390px');
  await s.page.click('#sms-rec [data-act="rosters:smsagree"][data-id="p14"]'); await s.settle(); docs = await s.docsNow();
  check(docs['remindPrefs/p14'] && docs['remindPrefs/p14'].sms === true && docs['remindPrefs/p14'].smsHow === 'leader' && docs['remindPrefs/p14'].smsTeam === 'welcome' && docs['remindPrefs/p14'].smsPos === 'door' && docs['remindPrefs/p14'].smsBy === 'p15',
    '…recorded by the leader: kept with who, how, and the team and position');
  await finish(s);
  s = await session('linda.pillay@example.com', Object.assign(screenSeed({ noEmail: true }), { 'remindPrefs/p14': { sms: true, smsAt: '2026-12-01 09:00', smsBy: 'p14', smsHow: 'me' } }));
  await s.go('people/p/p14'); await s.page.waitForSelector('main h1');
  txt = await s.page.textContent('main');
  check(/Reminders by SMS/.test(txt) && /agreed to SMS reminders on/.test(txt) && !!(await s.page.$('[data-act="people:smsstop"]')), 'the office sees on a person’s page that they agreed, and can record that they no longer want SMS reminders');
  await s.page.click('[data-act="people:smsstop"]'); await s.settle(); docs = await s.docsNow();
  check(docs['remindPrefs/p14'].sms === false && docs['remindPrefs/p14'].smsOffBy === 'p01', '…recorded, with who did it');
  await finish(s);

  // Settings → Reminders (roster team), with SMS only for Administrators
  s = await session('linda.pillay@example.com', Object.assign(screenSeed(), { 'rosterConfig/main': { draftsOn: true } }), phone);
  await s.go('settings/reminders'); await s.page.waitForSelector('#rm-on');
  txt = await s.page.textContent('main');
  check(/Roster reminders/.test(txt) && /Switch reminders on/.test(txt) && /ROSTER-REMINDERS\.md/.test(txt) && /database index/.test(txt) && /Gmail and BulkSMS secrets/.test(txt) && /up to four messages for one service/.test(txt)
    && (txt.match(/A service on /g) || []).length === 2 && !/Monday|Tuesday|Wednesday|Thursday/.test(await s.page.evaluate(() => [].map.call(document.querySelectorAll('#rm-when select, #rm-when label'), x => x.textContent).join(' '))), 'Settings → Reminders: on/off with the setup line, the four kinds, quiet hours, an example for a Sunday and for Good Friday, the four-messages line – no weekdays to choose');
  check(await narrow(s), '…fits at 390px');
  const eg = await s.page.textContent('#rm-eg'), sun = /A service on Sun/.test(eg), fri = /A service on Fri/.test(eg);
  check(sun && fri && /7 days|Sun/.test(eg) && /at 10:00/.test(eg) && /at 16:00/.test(eg), '…the example is for a Sunday and for a Good Friday, from the saved times');
  await s.page.fill('#rm-nudgeBefore', '10'); await s.page.fill('#rm-firstAt', '09:00'); await s.page.uncheck('#rm-lastOn');
  await s.page.click('[data-act="settings:remindsave"]'); await s.settle(); docs = await s.docsNow();
  const c1 = docs['rosterConfig/main'];
  check(c1.nudgeBefore === 10 && c1.firstAt === '09:00' && c1.lastOn === false && c1.remindOn !== true && c1.draftsOn === true && c1.firstDay === undefined, 'saving: days before, a time and a kind switched off are kept – and reminders are still off');
  await s.atRest();   // what was just saved draws the page again a moment later, which would put the saved number back in the box
  await s.page.fill('#rm-nudgeBefore', '99'); await s.page.click('[data-act="settings:remindsave"]'); await s.settle(); docs = await s.docsNow();
  check(!(await s.page.$eval('#rm-err', e => e.hidden)) && /Days before must be a whole number/.test(await s.page.textContent('#rm-err')) && docs['rosterConfig/main'].nudgeBefore === 10, 'a bad number of days is refused with a line saying what to fix, and nothing is saved');
  await s.page.fill('#rm-nudgeBefore', '10'); await s.page.fill('#rm-firstAt', ''); await s.page.click('[data-act="settings:remindsave"]'); await s.settle(); docs = await s.docsNow();
  check(/hours and minutes/.test(await s.page.textContent('#rm-err')) && docs['rosterConfig/main'].firstAt === '09:00', '…and so is a missing time');
  check(!Object.keys(await s.docsNow()).some(k => k.startsWith('remindTo/')), 'before switching on: no copies of addresses for the robot');
  await s.page.click('[data-act="settings:remindtoggle"]'); await s.settle(); docs = await s.docsNow();
  check(docs['rosterConfig/main'].remindOn === true && /Switch reminders off/.test(await s.page.textContent('#rm-on')), 'Switch reminders on is its own button, and shows On');
  check(!!docs['remindTo/p14'] && docs['remindTo/p14'].email === docs['people/p14'].email, '…and straight after switching on, the robot’s copies for people serving soon are there (not up to 15 minutes later)');
  check(!!(await s.page.$('#rm-sms')), 'an Administrator sees the SMS box');
  await s.page.check('#rm-smsOn'); await s.page.fill('#rm-smsLimit', '60'); await s.page.click('[data-act="settings:smssave"]'); await s.settle(); docs = await s.docsNow();
  check(docs['rosterConfig/main'].smsOn === true && docs['rosterConfig/main'].smsLimit === 60, '…and can switch SMS on with a monthly limit');
  // Typed, saved and read in one step: the page redraws whenever the database confirms the save above, which can come at any moment
  const refused = await s.page.evaluate(() => {
    document.getElementById('rm-smsLimit').value = '-5'; document.querySelector('[data-act="settings:smssave"]').click();
    return !document.getElementById('rm-sms-err').hidden;
  });
  await s.settle(); docs = await s.docsNow();
  check(refused && docs['rosterConfig/main'].smsLimit === 60, '…a limit that is not allowed is refused');
  await finish(s);
  s = await session('sipho.dlamini@example.com', Object.assign(screenSeed(), { 'rosterConfig/main': { draftsOn: true } }));
  await s.go('settings/reminders'); await s.page.waitForSelector('#rm-on');
  check(!!(await s.page.$('#rm-when')) && !(await s.page.$('#rm-sms')) && !/Reminders by SMS/.test(await s.page.textContent('main')) && !(await s.page.$('.set-link[href="#/settings/apps"]')), 'a Roster coordinator reaches Settings → Reminders (and nothing else in Settings) but has no SMS box');
  await finish(s);

  // Messages: the new kinds, and Church & Trellis as the sender
  const mk = (id, roster, from, fromName, to, extra) => Object.assign({ kind: 'roster', roster, turns: ['rmTim'], fromId: from, fromName, to, title: '', audience: '', body: roster === 'needed' || roster === 'cover' ? '' : '-', readBy: [], deliveredBy: [], createdAt: '2026-12-11 08:00' }, extra || {});
  const msgSeed = Object.assign(screenSeed(), {
    ['messages/rr_first_' + pick.svc.date + '_p14']: mk('', 'soon', 'p14', 'Tim Jacobs', ['p14']),
    ['messages/rr_last_' + pick.svc.date + '_p14']: mk('', 'answer', 'p14', 'Tim Jacobs', ['p14']),
    'messages/rl_x_p15': mk('', 'unanswered', 'p15', 'Clare Jacobs', ['p15']), 'messages/rl_y_p01': mk('', 'unanswered', 'p01', 'Linda Pillay', ['p01']),
    'messages/needed_rmTim': mk('', 'needed', 'robot', '', ['p01', 'p05'])
  });
  s = await session('tim.jacobs@example.com', msgSeed, phone);
  await s.go('messages'); await s.page.waitForSelector('.msg');
  txt = await s.page.textContent('main');
  check(/Reminder: you’re serving soon/.test(txt) && /Please answer about serving/.test(txt) && (await s.page.$$('.msg [data-act="rosters:reply"][data-s="accepted"]')).length >= 1 && await narrow(s), 'Messages: soon and answer show their words and the Yes / I can’t make it buttons (at 390px)');
  await finish(s);
  s = await session('clare.jacobs@example.com', msgSeed);
  await s.go('messages'); await s.page.waitForSelector('.msg');
  txt = await s.page.textContent('main');
  check(/Still to answer/.test(txt) && /These people have not said yes yet/.test(txt) && /Tim Jacobs/.test(txt) && !(await s.page.$('.msg [data-act="rosters:remindone"]')) && /ask the church office to remind them/.test(txt), 'Messages: a leader’s Still to answer lists who – a leader cannot send the reminder (the rules allow only the roster team), so it says to ask the church office');
  await finish(s);
  s = await session('linda.pillay@example.com', msgSeed);
  await s.go('messages'); await s.page.waitForSelector('.msg');
  txt = await s.page.textContent('main');
  // Tim's own turn, by id: once the day's reminders are due other people's turns join the list too, and the first button is theirs
  check(/Still to answer/.test(txt) && !!(await s.page.$('.msg [data-act="rosters:remindone"][data-id="rmTim"]')), 'Messages: the roster team’s Still to answer has Remind them');
  await s.page.click('.msg [data-act="rosters:remindone"][data-id="rmTim"]'); await s.settle(); docs = await s.docsNow();
  check(Object.values(docs).some(m => m && m.kind === 'roster' && m.roster === 'remind' && (m.to || []).join() === 'p14' && m.fromId === 'p01'), '…Remind them sends that one person a message');
  check(/A place is needed/.test(txt) && /From Church & Trellis/.test(txt) && /Nobody was free to take this place/.test(txt) && !/From Someone/.test(txt), 'Messages: the robot’s notes are From Church & Trellis, with the position and service');
  await finish(s);

  // Church health: nothing until the robot has written robotStatus/reminders
  s = await session('linda.pillay@example.com', screenSeed());
  // Read where the tests always are (People → Church at a glance): Home shows the card only when there is something to look at
  await s.go('people'); await s.page.waitForSelector('#pp-stats #health-card', { state: 'attached' });
  check(!/reminder|SMS/i.test(await s.page.textContent('#pp-stats #health-card')), 'Church health: no reminder lines until robotStatus/reminders exists');
  await finish(s);
  s = await session('linda.pillay@example.com', Object.assign(screenSeed(), { 'robotStatus/reminders': { lastRun: new Date().toISOString(), sentMail: 3, sentSms: 1, failed: 2, noCopy: 1, smsLeft: 4, smsOn: true, chainsMoved: 0, mailWaiting: 0, smsWaiting: 0, reads: 10, state: 'ran' } }));
  await s.go('home'); await s.page.waitForSelector('#health-card');
  txt = await s.page.textContent('#health-card');
  check(/2 reminders by email or SMS could not be sent/.test(txt) && /1 person’s reminder address is missing or out of date/.test(txt) && /Only 4 SMS reminders are left this month/.test(txt) && !!(await s.page.$('#health-card a[href="#/settings/reminders"]')),
    'Church health: failed reminders, a missing address copy and fewer than 10 SMS left each get a line, opening Settings → Reminders');
  await finish(s);

  /* ---------- Rename… a department or a position (departments-rename; docs/architecture/handover/departments-design.md section 9, items 12–20) ---------- */
  console.log('Rename a department or a position:');
  const Serving = ctx.Serving;
  const rnTap = async (sess, sel) => {   // Rename… lives in Position settings and Department settings: open that window first
    if (/rosters:rename"/.test(sel)) {
      const id = sel.match(/data-id="([^"]+)"/)[1];
      await sess.page.evaluate(q => document.querySelector(q).click(), /data-kind="position"/.test(sel) ? '[data-act="rosters:posset"][data-p="' + id + '"]' : '[data-act="rosters:deptset"][data-id="' + id + '"]');
    }
    await sess.page.evaluate(q => document.querySelector(q).click(), sel);
  };
  const starterSeed = more => drafts(d => {   // the starter departments are all there, with a draft month, a published month and a waiting request on Piano
    const tl = Object.keys(d).filter(k => k.startsWith('teams/')).map(k => Object.assign({ id: k.slice(6) }, d[k])), pl = Object.keys(d).filter(k => k.startsWith('positions/')).map(k => Object.assign({ id: k.slice(10) }, d[k]));
    const add = Serving.missing(tl, pl);
    add.teams.forEach(t => { d['teams/' + t.id] = { name: t.name }; });
    add.positions.forEach(x => { const c = Object.assign({}, x); delete c.id; d['positions/' + x.id] = c; });
    Object.assign(d['positions/pos-piano'], { tooltip: 'Keys', needed: 2 });
    d['services/svDec'] = { date: '2030-12-01', time: '09:30', name: 'Morning service' };
    Object.assign(d, { 'rosterPeriods/2030-12': { state: 'published', teams: {} },
      'assignments/pPiano': { serviceId: 'svDec', positionId: 'pos-piano', personId: 'p14', status: 'pending', state: 'published', teamId: 'dept-music', periodId: '2030-12' },
      'assignments/dPiano': { serviceId: 'svJan', positionId: 'pos-piano', personId: 'p14', status: 'pending', state: 'draft', teamId: 'dept-music', periodId: '2031-01' },
      'serveOffers/oPiano': { personId: 'p20', positionId: 'pos-piano', teamId: 'dept-music', kind: 'join', status: 'waiting', frequency: 'monthly', createdAt: 'x' } });
    d['teams/dept-music'].leaderIds = ['p14'];
    if (more) more(d);
  });
  s = await session('linda.pillay@example.com', drafts()); await s.go('rosters/teams'); await s.page.waitForSelector('[data-act="rosters:setupdepts"]');
  const starterTxt = await s.page.evaluate(() => document.querySelector('[data-act="rosters:setupdepts"]').parentElement.textContent);
  check(/as a starter set/.test(starterTxt) && !/Elvanto/.test(starterTxt), 'Rosters → Teams: the starter set says “a starter set”, never “as in Elvanto”');
  await finish(s);
  // The short starter set (13g): a church with no departments gets four of them and ten positions in one tap
  const bare = more => drafts(d => { Object.keys(d).filter(k => /^(teams|positions|skills|assignments|serveOffers|teamPools|groups)\//.test(k)).forEach(k => delete d[k]); delete d['rosterConfig/leaders']; if (more) more(d); });
  const SHORT = ['Welcoming & Service Assistant', 'Ushers', 'Singers', 'Piano', 'Sound Desk', 'Children’s Church Teacher', 'Children’s Church Assistant', 'Creche Duty', 'Tea Duty', 'Providing Eats'];
  const setNow = async s => { const d = await s.docsNow(), of = c => Object.keys(d).filter(k => k.startsWith(c + '/')).map(k => d[k]); return { teams: of('teams').map(x => x.name).sort().join(), positions: of('positions').map(x => x.name).sort().join() }; };
  const tapStarter = async s => { await s.page.click('[data-act="rosters:setupdepts"]'); await s.page.waitForSelector('#undo-bar:not([hidden]) [data-undo]', { timeout: 6000 }); await s.settle(); };
  const undoBar = s => s.page.textContent('#undo-bar');
  s = await session('linda.pillay@example.com', bare()); await s.go('rosters/teams'); await s.page.waitForSelector('[data-act="rosters:setupdepts"]');
  const listed = await s.page.textContent('.empty');
  check(SHORT.concat(['Welcome:', 'Music:', 'Children:', 'Tea:']).every(n => listed.includes(n)) && /4 departments and 10 positions/.test(listed) && !/Verger|Memorial/.test(listed), 'starter set: before the tap, the page names the four departments and ten positions');
  await tapStarter(s);
  let now = await setNow(s);
  check(now.teams === 'Children,Music,Tea,Welcome' && now.positions === SHORT.slice().sort().join(), 'starter set: an empty church gets exactly this set – ' + now.teams + ' / ' + now.positions);
  check(/4 departments and 10 positions added/.test(await undoBar(s)) && !/Added:/.test(await undoBar(s)), '…and the Undo line speaks of the whole set');
  await s.page.evaluate(() => { const b = document.createElement('button'); b.dataset.act = 'rosters:setupdepts'; document.querySelector('main').appendChild(b); b.click(); });
  await s.page.waitForTimeout(400); await s.settle();
  check((await setNow(s)).positions === now.positions && (await setNow(s)).teams === now.teams && !(await s.page.$('.note [data-act="rosters:setupdepts"]')), '…a second tap adds nothing, and the offer is gone');
  await s.page.click('#undo-bar [data-undo]'); await s.settle(); now = await setNow(s);
  check(now.teams === '' && now.positions === '' && /Undone/.test(await undoBar(s)), '…one Undo takes the whole set away: ' + now.teams + ' / ' + now.positions);
  // something from the set that is already in use stays
  await tapStarter(s);
  await s.page.evaluate(() => Store.put('skills', { id: 'kTea', personId: 'p14', positionId: 'pos-tea', frequency: 'monthly' }));
  await s.page.click('#undo-bar [data-undo]'); await s.settle(); now = await setNow(s);
  check(now.teams === 'Tea' && now.positions === 'Tea Duty' && /already on/.test(await undoBar(s)), '…but a position someone is already on stays, with its department, and the bar says so: ' + now.teams + ' / ' + now.positions);
  await finish(s);
  s = await session('linda.pillay@example.com', bare(d => { d['teams/mine'] = { name: 'Music' }; d['positions/mine1'] = { teamId: 'mine', name: 'Keys', needed: 1 }; }));
  await s.go('rosters/teams'); await s.page.waitForSelector('[data-act="rosters:setupdepts"]');
  check(/3 departments and 10 positions as a starter set/.test(await s.page.evaluate(() => document.querySelector('[data-act="rosters:setupdepts"]').parentElement.textContent)), 'a church with its own Music department is offered three departments');
  await tapStarter(s); now = await setNow(s);
  const mineNow = await s.docsNow();
  check(now.teams === 'Children,Music,Tea,Welcome' && mineNow['teams/mine'].name === 'Music' && mineNow['positions/mine1'].name === 'Keys' && mineNow['positions/pos-piano'].teamId === 'mine', '…it keeps its own Music department and Keys, with no second Music');
  await s.page.click('#undo-bar [data-undo]'); await s.settle(); now = await setNow(s);
  check(now.teams === 'Music' && now.positions === 'Keys', '…and Undo leaves only what was there: ' + now.teams + ' / ' + now.positions);
  await finish(s);
  s = await session('linda.pillay@example.com', starterSeed()); await s.go('rosters/teams'); await s.page.waitForSelector('.team-panel');
  const inWindow = async (open, want) => { await s.page.click(open); const there = !!(await s.page.$('#modal ' + want)); await s.page.click('#modal [data-act="rosters:deptdone"], #modal [data-act="rosters:posdone"]'); return there; };
  check(await inWindow('.team-more[data-id="dept-music"]', '[data-act="rosters:rename"][data-kind="department"]') && await inWindow('.pos-more[data-p="pos-piano"]', '[data-act="rosters:rename"][data-kind="position"]') && !(await s.page.$('[data-act="rosters:setupdepts"]')), 'Rename… is in the settings of every department and position (an Administrator); the starter note is not shown');
  const rnWas = await s.docsNow(), pianoBefore = JSON.parse(JSON.stringify(rnWas['positions/pos-piano']));
  await rnTap(s, '[data-act="rosters:rename"][data-kind="position"][data-id="pos-piano"]'); await s.page.waitForSelector('#rn-name');
  const rnWin = await s.page.textContent('#modal');
  check(/Rename position/.test(rnWin) && /Everything that uses Piano will show/.test(rnWin) && /Messages already sent keep the old name/.test(rnWin) && (await s.page.getAttribute('#rn-name', 'maxlength')) === '60' && !!(await s.page.$('#modal .field.req #rn-name')) && !/Save/.test(await s.page.textContent('#modal .dlg-foot')), 'the window: the name in a required box (60 characters), what will happen, Cancel and Rename, no Save');
  // refused names say why beside the box, and nothing is saved
  const rnRefuse = async (text, want) => { await s.page.fill('#rn-name', text); await s.page.click('[data-act="rosters:renamego"]'); await s.page.waitForSelector('#rn-err:not([hidden])'); const t = await s.page.textContent('#rn-err'); return want.test(t) && !!(await s.page.$('#modal #rn-name[aria-invalid="true"]')); };
  const rnRefusals = [await rnRefuse('', /Type a name/), await rnRefuse('Piano, Keys', /^\s*Use \/ or & instead of a comma\.\s*$/), await rnRefuse('Piano', /already its name/), await rnRefuse('Guitar', /already has a position with that name/)];
  check(rnRefusals.length === 4 && rnRefusals.every(Boolean), 'a refused name (empty, a comma, no change, a name already used in the department) says why beside the box: ' + rnRefusals.join());
  await s.settle(); check(JSON.stringify((await s.docsNow())['positions/pos-piano']) === JSON.stringify(pianoBefore), '…and nothing is saved');
  await s.page.fill('#rn-name', 'Piano/Keyboard'); await s.page.click('[data-act="rosters:renamego"]'); await s.settle(); docs = await s.docsNow();
  const rnPos = docs['positions/pos-piano'];
  check(rnPos.name === 'Piano/Keyboard' && rnPos.aka.join() === 'Piano' && rnPos.needed === 2 && rnPos.tooltip === 'Keys' && rnPos.teamId === 'dept-music' && rnPos.communion === false, 'Piano/Keyboard: the name, the old name in aka, and the number needed, tooltip and department as they were');
  check(Object.keys(docs).some(k => k.startsWith('audit/') && docs[k].action === 'Renamed the position Piano to Piano/Keyboard') && Object.keys(docs).some(k => k.startsWith('history/') && JSON.stringify(docs[k]).includes('pos-piano')), '…the history log says “Renamed the position Piano to Piano/Keyboard”, and Version history has a copy');
  check(['assignments/pPiano', 'assignments/dPiano', 'serveOffers/oPiano', 'rosterPeriods/2030-12', 'rosterPeriods/2031-01'].every(k => JSON.stringify(docs[k]) === JSON.stringify(rnWas[k])), 'a draft month, a published month and a waiting request are exactly as they were');
  await s.page.waitForSelector('#undo-bar:not([hidden]) [data-undo]', { timeout: 6000 });
  check(/Piano\/Keyboard/.test(await s.page.textContent('.team-panel[data-id="dept-music"], main')) && !(await s.page.$('[data-act="rosters:setupdepts"]')), 'the page shows the new name, and the “Set up the church’s departments” note does not come back');
  check(await s.page.evaluate(() => { const m = Serving.missing(Store.list('teams'), Store.list('positions')); return !m.teams.length && !m.positions.length && !m.renames.length; }), 'the starter set finds nothing missing');
  await s.page.click('#undo-bar [data-undo]'); await s.settle(); docs = await s.docsNow();
  check(docs['positions/pos-piano'].name === 'Piano' && !docs['positions/pos-piano'].aka, 'Undo straight after puts the old name back');
  // a department
  await s.go('rosters/teams'); await s.page.waitForSelector('.team-panel');
  await rnTap(s, '[data-act="rosters:rename"][data-kind="department"][data-id="dept-music"]'); await s.page.waitForSelector('#rn-name');
  check(/Rename department/.test(await s.page.textContent('#modal')) && await rnRefuse('worship', /already a department/), 'a department can’t take the name of another department (any capitals)');
  await s.page.fill('#rn-name', 'Praise, Worship & Band'); await s.page.click('[data-act="rosters:renamego"]'); await s.settle(); docs = await s.docsNow();
  const rnDept = docs['teams/dept-music'];
  check(rnDept.name === 'Praise, Worship & Band' && rnDept.aka.join() === 'Music' && rnDept.leaderIds.join() === 'p14' && Object.keys(docs).some(k => k.startsWith('audit/') && docs[k].action === 'Renamed the department Music to Praise, Worship & Band'), 'a department: the new name (a comma is allowed), the old name in aka, the leaders as they were, and the history line');
  check(['assignments/pPiano', 'assignments/dPiano', 'serveOffers/oPiano', 'rosterPeriods/2031-01'].every(k => JSON.stringify(docs[k]) === JSON.stringify(rnWas[k])) && !(await s.page.$('[data-act="rosters:setupdepts"]')), '…its draft and published months and waiting request are untouched, and the starter note stays away');
  // the New position box has the same comma check
  await rnTap(s, '[data-act="rosters:newpos"][data-t="dept-music"]'); await s.page.waitForSelector('#np-name');
  check(/What it involves/.test(await s.page.textContent('#modal')) && !/optional/i.test(await s.page.textContent('#modal')), 'New position: no “(optional)” beside What it involves');
  await s.page.fill('#np-name', 'Pad, Strings'); await s.page.click('[data-act="rosters:newposgo"]'); await s.page.waitForSelector('#modal .field-err');
  check(/Use \/ or & instead of a comma/.test(await s.page.textContent('#modal')) && !Object.values(await s.docsNow()).some(x => x && x.name === 'Pad, Strings'), 'New position: a comma is refused with the same words, and nothing is saved');
  await finish(s);
  // 390px in the longest languages
  for (const [lang, word] of [['xh', 'Thiya ngokutsha'], ['st', 'Fetola lebitso']]) {
    s = await session('linda.pillay@example.com', starterSeed()); await s.page.setViewportSize({ width: 390, height: 844 });
    await s.page.evaluate(l => I18n.set(l), lang); await s.go('rosters/teams'); await s.page.waitForSelector('.team-panel');
    await rnTap(s, '[data-act="rosters:rename"][data-kind="position"][data-id="pos-piano"]'); await s.page.waitForSelector('#rn-name');
    await s.page.fill('#rn-name', 'Piano, Keys'); await s.page.click('[data-act="rosters:renamego"]'); await s.page.waitForSelector('#rn-err:not([hidden])');
    const rnFit = await s.page.evaluate(() => { const m = document.getElementById('modal'), r = m.querySelector('.dlg-foot').getBoundingClientRect(), e = document.getElementById('rn-err').getBoundingClientRect(); return { page: document.documentElement.scrollWidth <= window.innerWidth + 1, modal: m.scrollWidth <= m.clientWidth + 1, foot: r.left >= 0 && r.right <= window.innerWidth, err: e.left >= 0 && e.right <= window.innerWidth, text: m.textContent }; });
    check(rnFit.page && rnFit.modal && rnFit.foot && rnFit.err && rnFit.text.includes(word) && !/Rename position|Everything that uses/.test(rnFit.text), 'Rename at 390px in ' + (lang === 'xh' ? 'isiXhosa' : 'Sesotho') + ': fits, in its own words (' + word + '), with the refusal beside the box');
    await finish(s);
  }
  // who doesn't see it
  for (const [who, mail, where] of [['a volunteer', 'tim.jacobs@example.com', 'rosters/team'], ['a Pastor without the Manage rosters tick', 'thandi.mokoena@example.com', 'rosters/teams'], ['a department’s leader', 'tim.jacobs@example.com', 'rosters/team/tech']]) {
    s = await session(mail, starterSeed()); await s.go(where); await s.page.waitForTimeout(400);
    await s.page.evaluate(() => { const b = document.querySelector('[data-act="rosters:posset"], [data-act="rosters:deptset"]'); if (b) b.click(); }); await s.page.waitForTimeout(200);
    check(!(await s.page.$('[data-act="rosters:rename"]')) && !(await s.page.$('[data-act="rosters:renamego"]')), 'Rename… is not offered to ' + who);
    await finish(s);
  }

  /* ---------- Rosters in three tabs, and Set up (step T) ---------- */
  console.log('Rosters in three tabs:');
  const tabs = s => s.page.$$eval('main nav.seg a', els => els.map(e => e.textContent.trim() + ' ' + e.getAttribute('href') + (e.classList.contains('on') ? ' *' : '')).join('|'));
  const onTab = async s => (await s.page.$$eval('main nav.seg a.on', els => els.map(e => e.getAttribute('href')).join()));
  const h1 = s => s.page.textContent('main h1');
  s = await session('sipho.dlamini@example.com', seedDocs()); await s.go('rosters'); await s.page.waitForSelector('.ro-bar');
  check(await tabs(s) === 'Roster #/rosters *|Departments and positions #/rosters/teams|Set up #/rosters/setup|Dates #/rosters/dates', 'a Roster coordinator, who also sets dates: Roster, Departments and positions, Set up, Dates');
  // (every coordinator sets dates today: the three tabs are what is left for someone who plans rosters but doesn't)
  await s.page.evaluate(() => { const can = Hub.can; Hub.can = (p, a, b, c) => p === 'rosters.dates' ? false : can(p, a, b, c); Hub.render(); });
  check(await tabs(s) === 'Roster #/rosters *|Departments and positions #/rosters/teams|Set up #/rosters/setup', 'without setting dates: three tabs');
  await finish(s);
  s = await session('linda.pillay@example.com', seedDocs()); await s.go('rosters'); await s.page.waitForSelector('.ro-bar');
  const away = await s.page.evaluate(() => { const d = Store.list('services').filter(x => x.date >= Hub.today()).sort((a, b) => a.date < b.date ? -1 : 1)[0].date; Store.put('blockouts', { id: 'bTabs', personId: 'p15', from: d, to: d }); Hub.render(); return document.querySelector('.ro-away').textContent; });
  check(/Days away· [1-9]\d* (person|people)/.test(away), 'Roster: Days away says how many are away in the dates shown (' + away + ')');
  await s.page.click('.ro-away'); await s.page.waitForSelector('[data-act="rosters:addaway"]');
  check(await h1(s) === 'Days away' && await onTab(s) === '#/rosters', 'it opens Days away, under the Roster tab');
  for (const [where, title, tab] of [['rosters/teams', 'Departments and positions', '#/rosters/teams'], ['rosters/services', 'Services', '#/rosters/setup'], ['rosters/together', 'Serving together', '#/rosters/setup'], ['rosters/away', 'Days away', '#/rosters'], ['rosters/dates', 'Service dates', '#/rosters/dates'], ['rosters/setup', 'Set up', '#/rosters/setup']]) {
    await s.go(where); check(await h1(s) === title && await onTab(s) === tab, '#/' + where + ' opens “' + title + '” under the right tab');
  }
  check(!!(await s.page.$('.setup a[href="#/rosters/services"]')) && !!(await s.page.$('.setup [data-act="rosters:rhythm"]')) && !!(await s.page.$('#setup-who')) && !!(await s.page.$('.setup a[href="#/rosters/together"]')) && !!(await s.page.$('.setup #cf-panel #cf-switch')) && !!(await s.page.$('.setup .rs-prep')),
    'Set up, an Administrator: Services, How often, Who rosters, Serving together, Conflicts, Prepare existing rosters');
  await s.go('rosters/teams'); await s.page.waitForSelector('.team-panel');
  check(!(await s.page.$('.team-who')) && !(await s.page.$('#cf-panel')) && (await s.page.$$('.who-line')).length === (await s.page.$$('.team-panel')).length && /^\s*Rostered by the office\s*$/.test(await s.page.textContent('.who-line')), 'People and positions: one line says who rosters each department; the settings and Conflicts are gone');
  await s.page.click('.who-line a[href="#/rosters/setup/welcome"]'); await s.page.waitForSelector('.setup-dept[data-dept="welcome"][open]'); await s.page.waitForTimeout(150);
  check(await h1(s) === 'Set up' && await s.page.$$eval('.setup-dept[open]', e => e.map(x => x.dataset.dept).join()) === 'welcome' && await s.page.$eval('.setup-dept[data-dept="welcome"] > summary', e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), '…with a link to Set up, which opens that department and brings it into view');
  await s.page.evaluate(() => document.querySelector('.setup-dept[data-dept="tech"] > summary').click()); await s.page.waitForFunction(() => !document.querySelector('.setup-dept[data-dept="welcome"][open]')); await s.page.evaluate(() => Hub.render());
  check(await s.page.$$eval('.setup-dept[open]', e => e.map(x => x.dataset.dept).join()) === 'tech', '…until another one is opened');
  await s.go('rosters'); await s.page.waitForSelector('.ro-bar'); await s.page.click('.page-head details.menu > summary');
  check((await s.page.$$eval('.page-head .menu-list button', e => e.map(x => x.dataset.act).join())) === 'rosters:print,rosters:awayask' && !(await s.page.$('.page-head [data-act="rosters:emergencyfill"], .page-head [data-act="rosters:remind"]')) && !/Roster settings/.test(await s.text()), 'the ☰ menu on Roster: Print and Ask who’s away, no Emergency fill (step 8b) and no Roster settings');
  await s.page.click('.page-head details.menu > summary');
  await finish(s);
  s = await session('sipho.dlamini@example.com', seedDocs()); await s.go('rosters/setup'); await s.page.waitForSelector('.setup');
  check(!(await s.page.$('.rs-prep')) && !(await s.page.$('#cf-switch')) && !!(await s.page.$('#cf-panel')), 'a Roster coordinator: no Prepare card and no switch for Suggest'); await finish(s);
  // the Senior Pastor without the rosters tick: People and positions as before, and Set up with only what they may change
  const rector = seedDocs(); Object.assign(rector['settings/church'], { pastorCan: [], seniorPastorId: 'p02' }); rector['rosterConfig/main'] = { draftsOn: true };
  s = await session('thandi.mokoena@example.com', rector); await s.go('rosters/teams'); await s.page.waitForSelector('.who-line');
  check(!(await s.page.$('main nav.seg')), 'the Senior Pastor without the tick sees no planners’ tabs');
  await s.page.click('.who-line a'); await s.page.waitForSelector('#setup-who .setup-dept[open] .team-who');
  check(!(await s.page.$('.setup-link')) && !(await s.page.$('#rs-late')) && !(await s.page.$('#rs-swap')) && !(await s.page.$('#cf-panel')) && !(await s.page.$('.rs-prep')) && !!(await s.page.$('#setup-who .team-when')) && !!(await s.page.$('main a[href="#/rosters/teams"]')), '…and on Set up only who rosters each department, with the way back');
  await finish(s);
  // a leader and a volunteer see what they saw before
  const led = seedDocs(); led['teams/welcome'] = Object.assign({}, led['teams/welcome'], { leaderIds: ['p14'], rosteredBy: 'leaders' }); led['rosterConfig/main'] = { draftsOn: true }; led['rosterConfig/leaders'] = { by: { welcome: 'p14' } }; led['teamPools/welcome'] = { people: [], skills: [], away: [], groups: [] };
  for (const [who, docs3] of [['a department’s leader', led], ['a volunteer', seedDocs()]]) {
    s = await session('tim.jacobs@example.com', docs3); await s.go('rosters/setup'); await s.page.waitForTimeout(300);
    check(!(await s.page.$('.setup')) && !(await s.page.$('[data-act="rosters:teamby"]')) && !(await s.page.$('main nav.seg a[href="#/rosters/setup"]')), who + ': no Set up page and no tabs for it'); await finish(s);
  }
  {
  /* ---------- Departments and positions, slim (step P) ---------- */
  console.log('Departments and positions, slim:');
  const slim = seedDocs(); slim['rosterConfig/main'] = { draftsOn: true };
  s = await session('linda.pillay@example.com', slim); await s.go('rosters/teams'); await s.page.waitForSelector('.pos-row');
  const rowsNow = await s.page.$$eval('.pos-row', els => els.map(r => ({ acts: [...r.querySelectorAll('button')].filter(b => !b.closest('.pos-names') && !b.classList.contains('pos-grip')).map(b => b.dataset.act).join(), extra: !!r.querySelector('.need-step, .tip, .need-line'), name: !!r.querySelector('.pos-name'), chips: !!r.querySelector('.svc-chips'), fill: !!r.querySelector('.pos-names > summary, p.hint') })));
  check(rowsNow.length > 3 && rowsNow.every(r => r.acts === 'rosters:posset,rosters:addmember,rosters:posset' && !r.extra && r.name && r.chips && r.fill), 'a position row shows only its name, its service chips, the fill line and Add (with the dots to move it and the ☰ to its settings)');
  // a position is dragged (or moved with the arrow keys) above another in its department, and the roster follows
  const rowIds = () => s.page.$$eval('.team-panel[data-sort="welcome"] .pos-row', els => els.map(e => e.dataset.p));
  const wasOrder = await rowIds(), lastOne = wasOrder[wasOrder.length - 1];
  check(wasOrder.length > 1 && (await s.page.$$('.team-panel[data-sort="welcome"] .pos-grip')).length === wasOrder.length && /Drag a department or a position/.test(await s.page.textContent('.sort-hint')), 'each position has dots to drag it by, and the hint says so');
  check(/\d+ volunteers?/.test(await s.page.textContent('.team-panel[data-sort="welcome"]')) && /Departments and positions/.test(await s.page.textContent('.page-head h1')), 'the page says volunteers, in its title and its counts');
  await s.page.$eval('.team-panel[data-sort="welcome"]', e => e.scrollIntoView({ block: 'start' }));
  const gripFrom = await (await s.page.$('.pos-row[data-p="' + lastOne + '"] .pos-grip')).boundingBox(), over = await (await s.page.$('.pos-row[data-p="' + wasOrder[0] + '"] .pos-head')).boundingBox();
  await s.page.mouse.move(gripFrom.x + gripFrom.width / 2, gripFrom.y + gripFrom.height / 2); await s.page.mouse.down();
  await s.page.mouse.move(over.x + 20, over.y + over.height / 2, { steps: 15 }); await s.page.mouse.up(); await s.settle();
  const wanted = [lastOne].concat(wasOrder.slice(0, -1));
  check((await rowIds()).join() === wanted.join(), 'the last position is dragged to the top of its department');
  docs = await s.docsNow();
  check(wanted.every((id, i) => docs['positions/' + id].order === i), '…and the order is saved on the positions');
  await s.page.focus('.pos-row[data-p="' + lastOne + '"] .pos-grip'); await s.page.keyboard.press('ArrowDown'); await s.settle();
  const keyed = [wanted[1], lastOne].concat(wanted.slice(2));
  check((await rowIds()).join() === keyed.join(), 'the arrow keys move a position too');
  await s.go('rosters'); await s.page.waitForSelector('.matrix');
  const onRoster = await s.page.evaluate(ids => Store.list('positions').filter(p => ids.includes(p.id)).map(p => p.id), keyed);
  const names = await s.page.evaluate(ids => ids.map(id => Store.get('positions', id).name), keyed), grid = await s.page.textContent('.matrix');
  check(onRoster.join() === keyed.join() && names.every((n, i) => !i || grid.indexOf(names[i - 1]) < grid.indexOf(n)), '…and the roster lists them in the same order');
  await s.go('rosters/teams'); await s.page.waitForSelector('.pos-row');
  // add three people in one go, with one “how often”
  const inPos = async pid => Object.values(await s.docsNow()).filter(d => d.positionId === pid && d.personId && !d.serviceId && !d.kind).map(d => d.personId);
  const teaBefore = await inPos('tea');
  await s.page.click('.pos-row[data-p="tea"] [data-act="rosters:addmember"]'); await s.page.waitForSelector('#modal .am-who');
  check(await s.page.isDisabled('#modal [data-act="rosters:savemember"]') && (await s.page.textContent('#modal .sc .pchip.on[data-k="freq"]')) === 'Monthly' && !(await s.page.$('#modal select, #modal input[type="checkbox"]')), 'Add: a list of people to tap, Monthly to start with, and the button waits for someone');
  const who = await s.page.$$eval('#modal .am-who', els => els.slice(0, 3).map(e => ({ id: e.dataset.id, n: e.textContent.replace(/ \(child\/teen\)$/, '') })));
  await s.page.fill('#am-find', who[2].n.split(' ')[0]);
  check(await s.page.isVisible('#modal .am-who[data-id="' + who[2].id + '"]') && (await s.page.$$eval('#modal .am-who', els => els.filter(e => !e.hidden).length)) < (await s.page.$$eval('#modal .am-who', els => els.length)), '…the find box narrows the list');
  await s.page.fill('#am-find', '');
  for (const w of who) await s.page.click('#modal .am-who[data-id="' + w.id + '"]');
  check((await s.page.textContent('#modal [data-act="rosters:savemember"]')).trim() === 'Add 3 volunteers', '…and the button says Add 3 volunteers');
  // someone already on the position: hidden until searched for, then shown greyed with what they do – never as if they were missing
  const onTea = teaBefore[0], has = '#modal .am-has[data-id="' + onTea + '"]';
  check(!!onTea && !(await s.page.isVisible(has)) && !(await s.page.$('#modal .am-who[data-id="' + onTea + '"]')), 'Add: before a search, people already on the position are not listed');
  const onName = await s.page.$eval(has + ' b', e => e.textContent.replace(/ \(child\/teen\)$/, ''));
  await s.page.fill('#am-find', onName);
  const said = await s.page.textContent(has + ' small');
  check(await s.page.isVisible(has) && /^Already on .+ · .+/.test(said) && !(await s.page.$(has + '[data-act], ' + has + ' button')) && !(await s.page.isVisible('#modal .am-none')), '…a search shows them, not tappable, with what they do – ' + said);
  await s.page.fill('#am-find', 'zzqxv');
  check(await s.page.isVisible('#modal .am-none') && !(await s.page.isVisible(has)), '…“No one matches” only when neither kind matches');
  await s.page.fill('#am-find', '');
  check(!(await s.page.isVisible(has)) && !(await s.page.isVisible('#modal .am-none')), '…and clearing the box brings the list back as it was');
  check(await s.page.isDisabled('#modal [data-act="rosters:savemember"]') && (await s.page.textContent('#am-err')) === 'Tap at least one service.', '…and it waits for a service: none is ticked at the start');
  for (const v of await s.page.$$eval('#am-how .sc-services .pchip', o => o.map(x => x.dataset.v))) await s.page.click('#am-how .sc-services [data-v="' + v + '"]');
  await s.page.click('#modal [data-act="rosters:savemember"]'); await s.settle(); docs = await s.docsNow();
  const added = (await inPos('tea')).filter(x => !teaBefore.includes(x));
  check(added.sort().join() === who.map(w => w.id).sort().join() && added.every(id => docs['skills/' + id + '_tea'].frequency === 'monthly') && !(await s.page.$('#modal .overlay')), 'three people are added in one go, each monthly');
  // hand a department to a leader: one confirmation; Cancel leaves everything as it was
  const state = async () => { const d = await s.docsNow(); return JSON.stringify([d['teams/welcome'], d['rosterConfig/leaders'] || null]); };
  const was = await state();
  const choose = async () => {
    await s.page.click('.team-more[data-id="welcome"]'); await s.page.click('#modal [data-act="rosters:leaderadd"]'); await s.page.waitForSelector('#ld-who', { state: 'attached' });
    await s.page.selectOption('#ld-who', 'p14'); await s.page.click('#modal [data-act="rosters:leaderaddgo"]'); await s.page.waitForSelector('#modal [data-act="rosters:leadergo"]');
  };
  await choose();
  const asked = await s.page.textContent('#modal');
  check(/Let Tim Jacobs roster Welcome\?/.test(asked) && /Tim Jacobs will make this department’s roster and will see other departments’ drafts \(names and dates only\)\. The church office still publishes\./.test(asked), 'Let a leader roster: one question says what it means');
  await s.page.click('#modal .dlg-foot button[data-act="hub:close"]'); await s.settle();
  check(await state() === was, '…Cancel leaves everything as it was');
  await choose(); await s.page.evaluate(() => { window.__fake.writes.length = 0; });
  await s.page.click('#modal [data-act="rosters:leadergo"]'); await s.settle(); docs = await s.docsNow();
  const writes = await s.page.evaluate(() => window.__fake.writes.filter(w => w.includes('teams/welcome') || w.includes('rosterConfig/leaders')));
  check(docs['teams/welcome'].rosteredBy === 'leaders' && docs['teams/welcome'].leaderIds.join() === 'p14' && writes.length === 1 && writes[0].includes('teams/welcome') && writes[0].includes('rosterConfig/leaders'), '…yes adds the leader and sets Department leaders in one save');
  check(/Rostered by Tim Jacobs/.test(await s.page.textContent('.team-panel[data-sort="welcome"] .who-line')), '…and the department says who rosters it');
  await finish(s);
  // who may not change a thing sees no settings for it
  s = await session('tim.jacobs@example.com', (() => { const d = seedDocs(); d['teams/welcome'] = Object.assign({}, d['teams/welcome'], { leaderIds: ['p14'], rosteredBy: 'leaders' }); d['rosterConfig/main'] = { draftsOn: true }; d['rosterConfig/leaders'] = { by: { welcome: 'p14' } }; d['teamPools/welcome'] = { people: [], skills: [], away: [], groups: [] }; return d; })());
  await s.go('rosters/team'); await s.page.waitForTimeout(400);
  check(!(await s.page.$('[data-act="rosters:posset"], [data-act="rosters:deptset"], [data-act="rosters:needed"], [data-act="rosters:leaderadd"], [data-act="rosters:addmember"]')), 'a department’s leader sees no position or department settings on their page');
  await finish(s);
  const seen = seedDocs(); Object.assign(seen['settings/church'], { pastorCan: [], seniorPastorId: 'p02' }); seen['rosterConfig/main'] = { draftsOn: true };
  s = await session('thandi.mokoena@example.com', seen); await s.go('rosters/teams'); await s.page.waitForSelector('.pos-name');
  await s.page.click('.pos-name[data-p="tea"]'); await s.page.waitForSelector('#modal .pos-set');
  check(!!(await s.page.$('#pi-text')) && !(await s.page.$('#modal [data-act="rosters:needed"], #modal [data-act="rosters:joinset"], #modal [data-act="rosters:joincheck"], #modal [data-act="rosters:rename"], #modal [data-act="rosters:posdel"], #modal [data-act="rosters:cfpos"]')) && !(await s.page.$('[data-act="rosters:addmember"]')),
    'a Senior Pastor without the rosters tick may only write what a position involves: no other position settings');
  await s.page.click('#modal [data-act="rosters:posdone"]'); await s.page.click('.team-more[data-id="welcome"]'); await s.page.waitForSelector('#modal .pos-set');
  check(!!(await s.page.$('#modal [data-act="rosters:leaderadd"]')) && !(await s.page.$('#modal [data-act="rosters:rename"], #modal [data-act="rosters:teammerge"], #modal [data-act="rosters:teamdel"]')), '…and in Department settings only who rosters it, which they may change');
  await finish(s);
  }
  // 390px: the tabs and both pages, in English, isiXhosa and Sesotho
  for (const lang of ['en', 'xh', 'st']) {
    const big = seedDocs(); big['rosterConfig/main'] = { draftsOn: true }; big['teams/welcome'] = Object.assign({}, big['teams/welcome'], { leaderIds: ['p15'], rosteredBy: 'leaders' });
    s = await session('linda.pillay@example.com', big); await s.page.setViewportSize({ width: 390, height: 844 }); await s.page.evaluate(l => I18n.set(l), lang);
    const wide = [];
    for (const where of ['rosters', 'rosters/teams', 'rosters/setup']) {
      await s.go(where); await s.page.waitForTimeout(500);
      const over = await s.page.evaluate(() => Math.max(document.documentElement.scrollWidth - document.documentElement.clientWidth, ...[...document.querySelectorAll('main nav.seg, main nav.seg a.on, .ro-away, .setup .panel, .setup .pchip, .who-line')].map(e => Math.round(e.getBoundingClientRect().right - innerWidth))));
      if (over > 1) wide.push(where + ' +' + over);
      const thin = await s.page.$$eval('.ro-sum .ro-line > .grow', els => els.filter(e => e.getBoundingClientRect().width < 120).length); if (thin) wide.push(where + ': ' + thin + ' line(s) of the summary squeezed by their button');
      // the tabs stand on one row, which slides where the names are too long; the open one is in sight
      const lines = await s.page.$$eval('main nav.seg a', l => new Set(l.map(e => Math.round(e.getBoundingClientRect().top))).size); if (lines !== 1) wide.push(where + ': tabs on ' + lines + ' rows');
      if (process.env.SHOTS) await s.page.screenshot({ path: process.env.SHOTS + '/' + where.replace('/', '-') + '-' + lang + '.png', fullPage: true });
    }
    check(!wide.length, lang + ' at 390px: the tabs keep to one row, the open one in sight, and Roster, Departments and positions and Set up fit' + (wide.length ? ' (' + wide.join(', ') + ')' : ''));
    await finish(s);
  }

  /* ---------- the summary above the roster, and a leader’s page (step 8a) ---------- */
  console.log('The summary above the roster:');
  const line = (s, k) => s.page.$('.ro-sum .ro-line[data-line="' + k + '"]');
  const lineText = async (s, k) => ((await s.page.textContent('.ro-sum .ro-line[data-line="' + k + '"]')) || '').replace(/\s+/g, ' ').trim();
  const found = s => s.page.waitForSelector('.matrix .ro-found', { timeout: 4000 }).then(h => h.evaluate(e => ({ cls: e.className, s: e.dataset.s || '', p: e.dataset.p || '', id: e.dataset.id || '', text: e.textContent })), () => null);
  const lines = s => s.page.$$eval('.ro-sum > .ro-lines > .ro-line', els => els.map(e => e.dataset.line).join(' '));
  // A month: the stage, one button, and only the lines that have something to say (nothing else scheduled, so nothing to answer or check)
  const only = d => { Object.keys(d).filter(k => k.startsWith('groups/') || k.startsWith('assignments/') && k !== 'assignments/dTim').forEach(k => delete d[k]);
    // with nobody scheduled, next month would open by itself from its reminder date (Store.openDue), and the summary be about that: it is already out
    ((RC.askTime(d['rosterConfig/main'], RC.churchDay(Date.now())) || {}).months || []).forEach(m => { d['rosterPeriods/' + m] = { state: 'published', teams: {} }; }); };
  s = await session('linda.pillay@example.com', drafts(only)); await s.go('rosters'); await s.page.waitForSelector('.ro-sum');
  check(/January 2031 · Draft/.test(await s.page.textContent('.ro-sum h2')) && (await s.page.$$('.ro-sum-head .btn')).length === 1 && /Mark January 2031 ready/.test(await s.page.textContent('.ro-sum-head .btn.soft')) && !(await s.page.$('.ro-sum .btn.primary, .ro-sum .btn.main, .ro-sum .btn:not(.soft)')) && !!(await s.page.$('.matrix thead th[data-s="svJan"]')) && !(await line(s, 'below')),
    'before the grid is moved, the summary is about the roster being made, and the grid starts there');
  for (let i = 0; i < 6 && await s.page.$('.matrix thead th[data-s="svJan"]'); i++) { await s.page.click('.ro-nav .ro-arrow:not(.next)'); await s.page.waitForTimeout(60); }
  check(/January 2031 · Draft/.test(await s.page.textContent('.ro-sum h2')) && /The dates below are already published\./.test(await lineText(s, 'below')) && /Show January 2031/.test(await s.page.getAttribute('.ro-sum [data-line="below"] [data-act="rosters:showmonth"]', 'aria-label')), 'moved back to published dates, the summary stays about it and says the dates below are published');
  await s.page.click('.ro-sum [data-act="rosters:showmonth"]'); await s.settle();
  check(!!(await s.page.$('.matrix thead th[data-s="svJan"]')) && !(await line(s, 'below')) && /January 2031/.test(await s.page.textContent('.ro-sum h2')), 'Show January moves the grid to that roster');
  let have = await lines(s);
  check(have === 'nodates empty away depts', 'a new draft: weeks with no service yet, empty places, people who haven’t given days away, departments – and nothing else (' + have + ')');
  check(/\d+ positions? (has|have) nobody yet/.test(await lineText(s, 'empty')) && /\d+ (hasn’t|haven’t) given days away/.test(await lineText(s, 'away')) && /1 department still in draft/.test(await lineText(s, 'depts')), '…each with its count');
  check(!(await s.page.$('.page-head [data-act="rosters:awayask"]')) && !!(await s.page.$('.page-head details.menu [data-act="rosters:print"]')), '…and Ask who’s away has moved from ☰ to its line; Print stays behind ☰');
  // What the stage means is behind the "i", in the page; it stays open when the page is drawn again, and is closed after leaving it
  const iBtn = '.ro-sum .ro-i[data-k="stage"]', iSays = () => s.page.isVisible('#ro-why-stage');
  check(!(await iSays()), 'the summary: the explanation is behind the “i”'); await s.page.click(iBtn);
  check(await iSays() && /nobody else can see it yet/.test(await s.page.textContent('#ro-why-stage')) && await s.page.getAttribute(iBtn, 'aria-expanded') === 'true', '…a tap opens it under the line');
  await s.page.evaluate(() => Hub.render()); check(await iSays(), '…and it stays open when the page is drawn again');
  await s.go('home'); await s.go('rosters'); await s.page.waitForSelector('.ro-sum'); check(!(await iSays()), '…until the page is left');
  await s.page.click('.ro-sum [data-line="empty"] .ro-go'); let at = await found(s);
  check(!!at && /gap/.test(at.cls), 'the empty places line goes to an empty place in the grid');
  check(!(await s.page.isVisible('.ro-sum .ro-tm')), 'the departments are behind their line'); await s.page.click('.ro-sum [data-line="depts"] .ro-go');   // one line, which opens to the departments
  await s.page.click('.ro-sum [data-act="rosters:todept"][data-id="tech"]'); await s.page.waitForTimeout(150);
  check(await s.page.evaluate(() => !!document.querySelector('.matrix tr.team-row[data-team="tech"] .ro-found')), 'a department’s chip goes to that department in the grid');
  await s.page.click('.ro-sum [data-act="rosters:awayask"]'); await s.page.waitForSelector('#aa-f');
  check((await s.page.inputValue('#aa-f')) === '2031-01-01' && (await s.page.inputValue('#aa-t')) === '2031-01-31', 'Ask who’s away opens the window with the roster’s own dates');
  await s.page.click('#modal [data-act="rosters:awaysend"]'); await s.settle(); docs = await s.docsNow();
  const sumAsk = Object.keys(docs).find(k => k.startsWith('awayAsks/') && docs[k].from === '2031-01-01' && docs[k].to === '2031-01-31');
  check(!!sumAsk && !(await line(s, 'away')) && /Days away for/.test(await lineText(s, 'asked')) && /0 of \d+ answered/.test(await lineText(s, 'asked')) && !!(await s.page.$('.ro-sum [data-act="rosters:awayremind"]')), '…once asked, the line follows who has answered, with Remind the others');
  // Mark ready and publish from the summary; after publishing, the next one
  await s.page.click('.ro-sum [data-act="rosters:monthready"]'); await s.settle();
  check(/January 2031 · Ready/.test(await s.page.textContent('.ro-sum h2')) && /Ready – nobody is told until you publish\./.test(await s.page.textContent('.ro-sum')) && /Check and publish/.test(await s.page.textContent('.ro-sum-head .btn')), 'ready: the next button is Check and publish');
  await finish(s);
  // Who hasn’t answered: Remind them, from the summary
  s = await session('linda.pillay@example.com', drafts(published)); await goJan(s);
  check(/Published – volunteers can see it and answer\./.test(await s.page.textContent('.ro-sum')) && /\d+ (person hasn’t|people haven’t) answered/.test(await lineText(s, 'unanswered')) && !(await line(s, 'away')) && !(await line(s, 'depts')), 'a published roster: who hasn’t answered; no draft lines');
  await s.page.click('.ro-sum [data-act="rosters:remind"]'); await s.page.waitForSelector('#modal [data-act="rosters:remindnow"]');
  check(/Tim Jacobs/.test(await s.page.textContent('#modal')), 'Remind them names who will be reminded');
  await s.page.click('#modal [data-act="rosters:remindnow"]'); await s.settle();
  check((await notes(s, 'remind')).some(m => m.to.join() === 'p14' && m.turns.includes('dTim')), '…and sends the reminder');
  await finish(s);
  // A quarter and six months are one line each
  for (const [every, last, name] of [['quarter', 3, 'January to March 2031'], ['half', 6, 'January to June 2031']]) {
    s = await session('linda.pillay@example.com', quarter(d => { d['rosterConfig/main'].rosterEvery = every; for (let m = 1; m <= last; m++) d['rosterPeriods/2031-0' + m] = { state: 'draft', teams: {} }; })); await openJan(s);
    check((await s.page.textContent('.ro-sum h2')).replace(/\s+/g, ' ').trim() === name + ' · Draft' && (await s.page.$$('.ro-sum h2')).length === 1 && (await s.page.textContent('.ro-sum-head .btn')).trim() === 'Mark ' + name + ' ready', 'a roster of ' + last + ' months is one line: ' + name);
    await finish(s);
  }
  // It opens by itself: said while the next roster’s reminder date is still to come
  s = await session('linda.pillay@example.com', drafts(d => { d['rosterConfig/main'] = { draftsOn: true, dueDay: 28, promptDays: 1 }; })); await s.go('rosters'); await s.page.waitForSelector('.ro-sum');
  check(/The roster for \w+ \d{4} opens by itself on .*\d{4}\./.test(await s.page.textContent('.ro-sum .ro-next')), 'the summary says when the next roster opens by itself (' + (await s.page.textContent('.ro-sum .ro-next')) + ')');
  await finish(s);
  // Someone who stopped: what was cleared and what stays, in the words of the office’s notice
  const stopped = () => {
    const d = drafts(x => {
      x['rosterPeriods/2030-12'] = { state: 'published', teams: {} }; x['services/svDec'] = { date: '2030-12-01', time: '09:30', name: 'Morning service' };
      x['assignments/dStay'] = { serviceId: 'svDec', positionId: 'sound', personId: 'p19', status: 'accepted', state: 'published', teamId: 'tech', periodId: '2030-12' };
      x['assignments/dGone'] = { serviceId: 'svJan', positionId: 'sound', personId: 'p19', status: 'pending', state: 'draft', teamId: 'tech', periodId: '2031-01' };
    });
    Object.keys(d).filter(k => k.startsWith('skills/') && d[k].personId === 'p19' && d[k].positionId === 'sound').forEach(k => delete d[k]);
    return d;
  };
  s = await session('linda.pillay@example.com', stopped()); await goJan(s);
  await s.page.waitForFunction(() => /draft place cleared/.test((document.querySelector('.ro-sum [data-line="stale"]') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => {});
  const lineSays = (await line(s, 'stale')) ? await lineText(s, 'stale') : '';
  check(/Sam Peters no longer serves as/.test(lineSays) && /1 draft place cleared/.test(lineSays) && /1 published place stays/.test(lineSays) && !(await s.docsNow())['assignments/dGone'], 'a stopped volunteer: the draft place is cleared and the line says so, with the published one that stays (' + lineSays + ')');
  await s.atRest();   // clearing the draft place draws the page again a moment later: a tap just then would land on a line that has gone
  await s.page.click('.ro-sum [data-line="stale"] .ro-go'); at = await found(s);
  check(!!at && at.id === 'dStay', '…and it goes to the published place');
  // A change arriving while the place is marked draws the grid afresh: the person must not lose the place they asked for
  await s.page.evaluate(() => { window.__fake.docs['services/svDec'].name = 'Carol service'; window.__fake.redeliver(); });
  const stayed = await s.page.waitForFunction(() => {
    const th = document.querySelector('.matrix thead th[data-s="svDec"]'); if (!th || !/Carol service/.test(th.textContent)) return null;
    const c = document.querySelector('.matrix .chip[data-id="dStay"]'), r = c.getBoundingClientRect(), g = document.getElementById('ro-wrap').getBoundingClientRect();
    return { marked: c.classList.contains('ro-found'), inView: r.top >= Math.max(0, g.top) && r.bottom <= Math.min(innerHeight, g.bottom) && r.left >= g.left && r.right <= g.right };
  }, null, { timeout: 4000 }).then(h => h.jsonValue(), () => null);
  check(!!stayed && stayed.marked && stayed.inView, '…and a change arriving then leaves it marked and in view (' + JSON.stringify(stayed) + ')');
  check(await s.page.waitForFunction(() => !document.querySelector('.ro-found'), null, { timeout: 5000 }).then(() => true, () => false), '…until the mark’s time is up');
  await finish(s);
  // Changes not yet sent, and a clash: each line only while there is something
  s = await session('linda.pillay@example.com', drafts(d => { published(d); only(d); })); await goJan(s);
  check(!(await line(s, 'late')) && !(await line(s, 'check')), 'nothing changed and nothing clashes: neither line');
  await s.page.evaluate(() => { Store.put('blockouts', { id: 'bSum', personId: 'p14', from: '2031-01-05', to: '2031-01-05' }); Hub.render(); }); await s.settle();
  check(/Please check/.test(await lineText(s, 'check')) && /Tim Jacobs is away/.test(await lineText(s, 'check')), 'away but scheduled: Please check');
  await s.page.click('.ro-sum [data-line="check"] .ro-at'); at = await found(s);
  check(!!at && at.id === 'dTim', '…which goes to that place');
  await takeOff(s);
  check(/1 change since publishing/.test(await lineText(s, 'late')) && /Tim Jacobs/.test(await lineText(s, 'late')) && /waiting on this device/.test(await lineText(s, 'late')) && !!(await s.page.$('.ro-sum [data-act="rosters:sendupdates"]')) && !!(await s.page.$('.ro-sum [data-act="rosters:keepquiet"]')),
    'a change since publishing waits in the summary: who will be told, on this device, Send updates and Don’t tell them');
  await finish(s);
  // The To do line when a department is marked ready
  s = await session('sipho.dlamini@example.com', drafts(d => { d['rosterPeriods/2031-01'].teams = { tech: 'ready' }; })); await s.go('home'); await s.page.waitForSelector('main h1');
  const techName = await s.page.evaluate(() => Store.get('teams', 'tech').name);
  check((await s.text()).includes(techName + ' is ready to check') && !!(await s.page.$('a[href="#/rosters/open/2031-01"]')), 'a department marked ready: the roster team gets a To do line on Home');
  await s.page.click('a[href="#/rosters/open/2031-01"]'); await s.page.waitForSelector('.ro-sum');
  check(/January 2031/.test(await s.page.textContent('.ro-sum h2')) && !!(await s.page.$('.matrix thead th[data-s="svJan"]')) && /The departments that make their own roster are ready/.test(await lineText(s, 'depts')), '…which opens that roster');
  await finish(s);
  s = await session('sipho.dlamini@example.com', drafts()); await s.go('home'); await s.page.waitForSelector('main h1');
  check(!/is ready to check/.test(await s.text()), '…and none while it is still in draft');
  await finish(s);

  /* ---------- a leader’s page ---------- */
  console.log('A department leader’s page:');
  s = await session('tim.jacobs@example.com', drafts()); await s.go('rosters/team'); await s.page.waitForSelector('.ro-month');
  let top = (await s.page.textContent('.ro-month')).replace(/\s+/g, ' ');
  check(/January 2031/.test(top) && /Draft/.test(top) && /Not marked ready yet/.test(top) && /You mark your department ready\. The church office publishes\./.test(top), 'a leader’s page leads with the month, its stage, and that they mark it ready');
  check(await s.page.evaluate(() => { const c = document.querySelector('main .ro-month'), o = [...document.querySelectorAll('main .ro-when, main .lsvc')]; return o.every(x => c.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING); }), '…before the rest');
  check(!(await s.page.$('.ro-sum')) && !(await s.page.$('[data-act="rosters:lteam"][data-id="welcome"]')) && !(await s.page.$('.pchip[data-act="rosters:teamwhen"][data-id="welcome"]')), '…only their own department');
  await s.go('rosters/team/welcome'); await s.page.waitForSelector('.ro-month');
  check(!(await s.page.$('.lsvc .lpos:has-text("Door")')) && !(await s.page.$('[data-id="welcome"][data-act="rosters:teamwhen"]')), '…and asking for another department’s page shows their own');
  // When someone can’t make it: the department’s setting, saved by its leader
  check((await s.page.$$('.ro-when [data-act="rosters:teamwhen"]')).length === 3 && /tells their leader/.test(await s.page.textContent('#ro-when-says')), 'When someone can’t make it: three choices and what the chosen one does');
  await s.page.click('.ro-when [data-v="next"]'); await s.page.waitForSelector('#modal [data-act="rosters:teamwhengo"]');
  await s.page.click('#modal .dlg-foot [data-act="hub:close"]'); await s.settle();
  check(((await s.docsNow())['teams/tech'].onDecline || 'leader') === 'leader', 'a leader is asked first too, and Cancel changes nothing');
  await s.page.click('.ro-when [data-v="next"]'); await s.page.click('#modal [data-act="rosters:teamwhengo"]'); await s.settle(); docs = await s.docsNow();
  check(docs['teams/tech'].onDecline === 'next' && /asked one at a time/.test(await s.page.textContent('#ro-when-says')), 'a leader’s choice arrives');
  await s.page.click('.ro-when [data-v="team"]'); await s.page.click('#modal [data-act="rosters:teamwhengo"]'); await s.settle(); docs = await s.docsNow();
  check(docs['teams/tech'].onDecline === 'team' && /first to say yes/.test(await s.page.textContent('#ro-when-says')), '…and can be changed again');
  await s.page.click('[data-act="rosters:lready"]'); await s.settle();
  check(/Marked ready/.test(await s.page.textContent('.ro-mine')), 'marking the department ready shows on the card');
  await finish(s);
  s = await session('tim.jacobs@example.com', drafts());
  check(await s.page.evaluate(() => !Hub.can('rosters.onDecline', 'welcome')), 'the choice is not offered for another department');
  await s.page.evaluate(() => Store.put('teams', Object.assign({}, Store.get('teams', 'welcome'), { onDecline: 'team' }))); await s.settle();
  check(((await s.docsNow())['teams/welcome'].onDecline || '') !== 'team' && (await s.denied()).some(x => /teams\/welcome/.test(x)), '…and a save for another department is refused by the rules');
  await s.close();
  s = await session('tim.jacobs@example.com', drafts(d => { d['teams/tech'].rosteredBy = 'office'; }));
  check(await s.page.evaluate(() => !Hub.can('rosters.onDecline', 'tech')), 'a department the office rosters: its leader is not offered the choice');
  await s.page.evaluate(() => Store.put('teams', Object.assign({}, Store.get('teams', 'tech'), { onDecline: 'team' }))); await s.settle();
  check(((await s.docsNow())['teams/tech'].onDecline || '') !== 'team' && (await s.denied()).some(x => /teams\/tech/.test(x)), '…and a save for it is refused by the rules');
  await s.close();
  // A draft place of theirs that no longer matches, and a month that is out
  const left = () => { const d = drafts(x => { x['assignments/dLeft'] = { serviceId: 'svJan', positionId: 'sound', personId: 'p20', status: 'pending', state: 'draft', teamId: 'tech', periodId: '2031-01' }; }); Object.keys(d).filter(k => k.startsWith('skills/') && d[k].personId === 'p20').forEach(k => delete d[k]); d['teamPools/tech'] = { people: [{ id: 'p20', n: 'Kavi G.' }], ids: ['p20'], skills: [], away: [], groups: [] }; return d; };
  s = await session('tim.jacobs@example.com', left()); await s.go('rosters/team'); await s.page.waitForSelector('.ro-month [data-line="stale"]');
  check(/Kavi G\. no longer serves as/.test(await s.page.textContent('.ro-month [data-line="stale"]')) && !!(await s.page.$('.lsvc .chip.stale[data-id="dLeft"]')), 'a leader sees their own draft place that no longer matches, flagged and listed');
  await s.settle();
  // noted as it happens: the page may be drawn again a moment later (slower machines), which drops the focus
  await s.page.evaluate(() => document.addEventListener('focusin', e => { window.__went = window.__went || e.target.dataset.id; }));
  await s.page.click('.ro-month [data-line="stale"] .ro-go');
  check(await s.page.waitForFunction(() => window.__went === 'dLeft', null, { timeout: 3000 }).then(() => true, () => false), '…and the line goes to it');
  await finish(s);
  s = await session('tim.jacobs@example.com', drafts(published)); await s.go('rosters/team'); await s.page.waitForSelector('.ro-month');
  for (let i = 0; i < 90 && !/January 2031/.test(await s.page.textContent('.ro-month')); i++) { await s.page.click('[data-act="rosters:lmonth"][data-d="1"]'); await s.settle(); }
  check(/This month’s roster is already out\. Ask the church office if something needs to change\./.test(await s.page.textContent('#lm-out')) && !(await s.page.$('.ro-mine')), 'a published month: already out, ask the church office');
  await finish(s);
  // Fill the gaps for me: Keep these is where the leader is looking, not far down the page
  const poolOf = d => {
    d['teamPools/tech'] = { people: [{ id: 'p14', n: 'Tim J.' }, { id: 'p20', n: 'Kavi G.' }], ids: ['p14', 'p20'], skills: ['p14', 'p20'].map(id => ({ personId: id, positionId: 'sound', frequency: 'weekly', times: [] })), away: [], groups: [] };
  };
  s = await session('tim.jacobs@example.com', drafts(d => { poolOf(d); ['12', '19', '26'].forEach(day => { d['services/svJan' + day] = { date: '2031-01-' + day, time: '09:30', name: 'Morning service' }; }); }));
  await s.page.setViewportSize({ width: 390, height: 844 }); await s.go('rosters/team'); await s.page.waitForSelector('.ro-month');
  await s.page.click('[data-act="rosters:lfill"]'); await s.page.waitForSelector('.lsvc .chip.auto'); await s.page.waitForTimeout(500);
  const seen = sel => s.page.evaluate(x => { const b = document.querySelector(x); if (!b) return false; const r = b.getBoundingClientRect(), at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.top >= 0 && r.bottom <= innerHeight && !!at && (at === b || b.contains(at)); }, sel);
  check(await seen('[data-act="rosters:lkeep"]') && await seen('[data-act="rosters:ldiscard"]'), '390px: after Fill the gaps for me, Keep these and Discard are on the screen');
  check(await s.page.evaluate(() => { const c = document.querySelector('main .ro-month'), bar = c.nextElementSibling; return !!bar && bar.classList.contains('ro-filled') && !!document.querySelector('main .ro-when') && !!(bar.compareDocumentPosition(document.querySelector('main .ro-when')) & Node.DOCUMENT_POSITION_FOLLOWING); }), '…the bar sits directly under the month card, above When someone can’t make it');
  if (process.env.SHOTS) await s.page.screenshot({ path: process.env.SHOTS + '/leader-fill.png' });
  await finish(s);
  // The church office marks the roster ready before the leader does: they can still say they are finished
  s = await session('tim.jacobs@example.com', drafts(d => { d['rosterPeriods/2031-01'].state = 'ready'; })); await s.go('rosters/team'); await s.page.waitForSelector('.ro-month');
  const officeLine = 'The church office has marked this roster ready. Mark your department ready when you are finished.';
  check((await s.page.textContent('.ro-month')).includes(officeLine) && !!(await s.page.$('.ro-month [data-act="rosters:lready"]')), 'a roster the office has marked ready: one line says so, and Mark my department ready is there');
  if (await s.page.$('.ro-month [data-act="rosters:lready"]')) { await s.page.click('.ro-month [data-act="rosters:lready"]'); await s.settle(); docs = await s.docsNow(); }
  check(docs['rosterPeriods/2031-01'].teams.tech === 'ready' && docs['rosterPeriods/2031-01'].state === 'ready' && !(await s.denied()).some(x => /rosterPeriods/.test(x)), '…and it works: their department is marked, the month stays ready');
  check(!(await s.page.textContent('.ro-month')).includes(officeLine) && /Marked ready/.test(await s.page.textContent('.ro-mine')) && !!(await s.page.$('[data-act="rosters:lunready"]')), '…then the line goes and Not ready after all is offered');
  await finish(s);
  // With no draft open the page opens on the month that can be started early; a month that is out says Published, once
  const [today13, here13] = await (async () => { const x = await session('tim.jacobs@example.com', drafts()); const t = await x.page.evaluate(() => [RosterCore.churchDay(Date.now()), Hub.today()]); await finish(x); return t; })();   // the church's day (what may be opened early) and this computer's ("this month"): not the same month late on a month's last day in UTC
  const ym13 = n => { const k = +today13.slice(0, 4) * 12 + +today13.slice(5, 7) - 1 + n; return Math.floor(k / 12) + '-' + ('0' + (k % 12 + 1)).slice(-2); };
  const noDraft = more => drafts(d => { delete d['rosterPeriods/2031-01']; Object.keys(d).filter(k => k.startsWith('assignments/') && ((d['services/' + d[k].serviceId] || {}).date || '9').slice(0, 7) === ym13(1)).forEach(k => delete d[k]); if (more) more(d); });
  const cardText = async s => (await s.page.textContent('.ro-month')).replace(/\s+/g, ' ');
  s = await session('tim.jacobs@example.com', noDraft()); await s.go('rosters/team'); await s.page.waitForSelector('.ro-month');
  check((await s.page.getAttribute('.ro-month', 'data-m')) === ym13(1) && !!(await s.page.$('[data-act="rosters:openearly"]')) && !/already out/.test(await cardText(s)), 'no draft open: the page opens on the month the leader can start early');
  await s.page.click('[data-act="rosters:lmonth"][data-d="-1"]'); await s.settle();
  check(/already out/.test(await cardText(s)) && /Published/.test(await cardText(s)) && !/Not open yet/.test(await cardText(s)), '…the month before is out: it says Published, never Not open yet beside already out');
  await finish(s);
  s = await session('tim.jacobs@example.com', noDraft(d => { d['teams/tech'].rosteredBy = 'office'; })); await s.go('rosters/team'); await s.page.waitForSelector('.ro-month');
  check((await s.page.getAttribute('.ro-month', 'data-m')) === here13.slice(0, 7) && !/Not open yet/.test(await cardText(s)) && /Published/.test(await cardText(s)), 'nothing to work on and nothing to start early: the current month, Published');
  await finish(s);
  // The owner’s word is “church office”, on every screen a leader reads
  s = await session('tim.jacobs@example.com', noDraft()); await s.go('rosters/team'); await s.page.waitForSelector('.ro-month');
  const words = () => s.page.evaluate(() => { const b = document.body.cloneNode(true); b.querySelectorAll('script').forEach(x => x.remove()); return b.innerHTML; });
  let read = await words();
  await s.page.click('[data-act="rosters:lmonth"][data-d="1"]'); await s.settle(); read += await words();
  check(/The church office hasn’t opened \w+ \d{4} yet/.test(await cardText(s)), 'a month after the next roster: the church office hasn’t opened it yet');
  await s.page.click('[data-act="rosters:askjoin"]'); await s.page.waitForSelector('#aj-who'); read += await words();
  check(/The church office speaks to them first, and adds them if they say yes\./.test(await s.page.textContent('#modal')), '…Ask for someone to join: the church office speaks to them first');
  await s.page.fill('#aj-who', 'Jason Naidoo'); await s.page.click('[data-act="rosters:askjoingo"]'); await s.settle(); read += await words();
  check(/The church office has been asked/.test(await s.page.textContent('#toast')) && !/roster coordinator/i.test(read), 'no leader’s screen says “roster coordinator”');
  await finish(s);
  // Placed, and since then away that day: the word on their place and one line above the dates, never why
  s = await session('tim.jacobs@example.com', drafts(d => { poolOf(d); d['teamPools/tech'].away = [{ personId: 'p20', from: '2031-01-04', to: '2031-01-06' }];
    ['p20', 'p14'].forEach(id => { d['assignments/dAway' + id] = { serviceId: 'svJan', positionId: 'sound', personId: id, status: 'pending', state: 'draft', teamId: 'tech', periodId: '2031-01' }; }); }));
  await s.go('rosters/team'); await s.page.waitForSelector('.lsvc .chip[data-id="dAwayp20"]');
  const chipSays = id => s.page.textContent('.lsvc .chip[data-id="' + id + '"]');
  check(/Away/.test(await chipSays('dAwayp20')) && !/Away/.test(await chipSays('dAwayp14')), 'someone placed on a day they are away: their place says Away, nobody else’s');
  const awayDay = await s.page.evaluate(() => Hub.fmt('2031-01-05', true)), awayLines = await s.page.$$eval('.ro-month [data-line="away"]', l => l.map(x => x.textContent.replace('›', '').trim()));
  check(awayLines.join('|') === 'Kavi G. is away on ' + awayDay, '…and one line above the dates says who and when (' + awayLines.join('|') + ')');
  if (process.env.SHOTS) await s.page.screenshot({ path: process.env.SHOTS + '/leader-away.png', fullPage: true });
  await finish(s);
  // The first time: whose job is what
  s = await session('tim.jacobs@example.com', drafts()); await s.go('rosters/team'); await s.page.waitForSelector('.ro-month');
  const tech = await s.page.evaluate(() => Store.get('teams', 'tech').name), job = 'You make the ' + tech + ' roster. You mark it ready; the church office publishes.';
  const above = () => s.page.evaluate(() => { const c = document.querySelector('main .ro-month'), p = document.querySelector('main #lm-first'); return p && !!(p.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING) ? p.textContent : ''; });
  check(await above() === job, 'a leader who has never marked anything ready reads whose job is what, above the month');
  await s.page.click('[data-act="rosters:lready"]'); await s.settle();
  check(await above() === '', '…and no longer once they have');
  await finish(s);
  s = await session('tim.jacobs@example.com', drafts(d => { d['rosterPeriods/2030-11'] = { state: 'published', teams: { tech: 'ready' } }; })); await s.go('rosters/team'); await s.page.waitForSelector('.ro-month');
  check(!(await s.page.$('#lm-first')), '…nor when an earlier roster was marked ready by them');
  await finish(s);
  // 390px: the summary and the leader’s page, in English, isiXhosa and Sesotho
  for (const lang of ['en', 'xh', 'st']) {
    for (const [mail, where, seed] of [['linda.pillay@example.com', 'rosters', stopped()], ['tim.jacobs@example.com', 'rosters/team', drafts()]]) {
      s = await session(mail, seed); await s.page.setViewportSize({ width: 390, height: 844 }); await s.page.evaluate(l => I18n.set(l), lang);
      await s.go(where); await s.page.waitForSelector('.ro-month'); await s.page.waitForTimeout(400);
      const over = await s.page.evaluate(() => Math.max(document.documentElement.scrollWidth - document.documentElement.clientWidth, ...[...document.querySelectorAll('.ro-month, .ro-month *, .ro-when, .ro-when *')].filter(e => !e.closest('.sr')).map(e => Math.round(e.getBoundingClientRect().right - innerWidth))));
      const wideOne = over > 1 ? await s.page.evaluate(() => [...document.querySelectorAll('.ro-month *, .ro-when *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1).map(e => e.tagName + '.' + e.className + ' “' + e.textContent.slice(0, 40) + '”').pop()) : '';
      check(over <= 1, lang + ' at 390px: ' + (where === 'rosters' ? 'the summary' : 'a leader’s page') + ' fits' + (over > 1 ? ' (+' + over + ' ' + wideOne + ')' : ''));
      if (process.env.SHOTS) await s.page.screenshot({ path: process.env.SHOTS + '/summary-' + where.replace('/', '-') + '-' + lang + '.png', fullPage: true });
      await finish(s);
    }
  }

  /* ---------- after Fill the gaps: a headline, the right button, a remedy beside each empty place (step 8b) ---------- */
  console.log('Fill the gaps:');
  {
  const oneService = d => {   // one date, and nobody for the sound desk, so that a place stays empty
    Object.keys(d).filter(k => k.startsWith('services/') && k !== 'services/svJan' || k.startsWith('skills/') && d[k].positionId === 'sound').forEach(k => delete d[k]);
  };
  const filledUp = async s => { await goJan(s); await s.page.click('[data-act="rosters:autofill"]'); await s.page.waitForSelector('.ro-filled'); };
  const numbers = async s => {
    const head = (await s.page.textContent('.ro-filled .ro-head')).trim(), m = head.match(/^(\d+) places? filled(?: in January 2031|, \w+ 5 Jan)(?: · (\d+) still empty)?$/);
    const chips = (await s.page.$$('.matrix .chip.auto')).length;
    const empty = await s.page.$$eval('.ro-gaps summary', els => els.reduce((n, e) => n + Number((e.textContent.match(/(\d+) more needed/) || [0, 0])[1]), 0));
    return { head, ok: !!m && Number(m[1]) === chips && Number(m[2] || 0) === empty, filled: chips, empty };
  };
  const popup = async (s, re) => { await s.page.waitForFunction(x => [...document.querySelectorAll('.toast')].some(t => new RegExp(x).test(t.textContent)), re.source, { timeout: 4000 }).catch(() => {}); return s.page.$$eval('.toast', els => els.map(e => e.textContent).join(' | ')); };
  // A draft month: Keep these, and nobody is told
  s = await session('linda.pillay@example.com', drafts(oneService)); await filledUp(s);
  let nums = await numbers(s);
  check(nums.ok && nums.filled > 0 && nums.empty > 0, 'the headline gives the two numbers: places filled and still empty (' + nums.head + ')');
  check((await s.page.textContent('.ro-filled [data-act="rosters:keep"]')).trim() === 'Keep these' && !!(await s.page.$('.ro-filled [data-act="rosters:discard"]')), 'a draft month: the button says Keep these, beside Discard');
  check(!(await s.page.$('.ro-filled details[open]')) && /See details/.test(await s.page.textContent('.ro-filled summary')) && /shared fairly/.test(await s.page.textContent('.ro-filled details')), '…the rest folds under See details');
  const msgs = async () => Object.values(await s.docsNow()).filter(d => d.roster === 'ask').length, askedBefore = await msgs();
  await s.page.click('.ro-filled [data-act="rosters:keep"]'); let said = await popup(s, /places? filled/); await s.settle();
  check(new RegExp(nums.filled + ' places? filled\\. Nobody is told until you publish\\.').test(said) && (await msgs()) === askedBefore, '…the pop-up says nobody is told until you publish, and nobody is (' + said + ')');
  await finish(s);
  // A published month (no drafts): Keep these and ask people, and how many
  const open = () => { const d = drafts(oneService); delete d['rosterConfig/main']; delete d['rosterPeriods/2031-01']; delete d['assignments/dTim']; return d; };
  s = await session('linda.pillay@example.com', open()); await filledUp(s);
  check((await s.page.textContent('.ro-filled [data-act="rosters:keep"]')).trim() === 'Keep these and ask people', 'a published month: the button says Keep these and ask people');
  await s.page.click('.ro-filled [data-act="rosters:keep"]'); said = await popup(s, /asked now/); await s.settle();
  const askedOf = [...new Set(Object.values(await s.docsNow()).filter(d => d.roster === 'ask').flatMap(d => d.to))].length, saidN = Number((said.match(/(\d+) (person|people) asked now/) || [])[1]);
  check(saidN > 0 && saidN === askedOf, '…and the pop-up says how many are asked now (' + said + '; ' + askedOf + ' messaged)');
  await finish(s);
  // The remedies beside each empty place, and emergency-only volunteers from the foot
  s = await session('linda.pillay@example.com', drafts(oneService)); await filledUp(s);
  const gap = await s.page.$eval('.ro-gap', e => ({ s: e.querySelector('[data-act="rosters:assign"]').dataset.s, p: e.querySelector('[data-act="rosters:assign"]').dataset.p, name: e.querySelector('summary b').textContent, btns: [...e.querySelectorAll('.btns button')].map(b => b.textContent.trim()) }));
  check(gap.btns.join('|') === 'Add a person to this position|Ask someone directly', 'each empty place has its two remedies (' + gap.btns.join(', ') + ')');
  await s.page.click('.ro-gap [data-act="rosters:addmember"]'); await s.page.waitForSelector('#modal .am-win');
  check((await s.page.textContent('#modal')).includes('Add to ' + gap.name) && (await s.page.getAttribute('#modal [data-act="rosters:savemember"]', 'data-p')) === gap.p, 'Add a person to this position opens Add for that position');
  await s.page.click('#modal .dlg-foot button[data-act="hub:close"]');
  await s.page.click('.ro-gap [data-act="rosters:assign"]'); await s.page.waitForSelector('#modal .dlg-foot');
  const opened = await s.page.evaluate(() => { const items = [...document.querySelectorAll('#modal .add-list .item')], em = document.querySelector('#modal [data-act="rosters:emergencyassign"]'); return items.map(e => e.dataset.s + '/' + e.dataset.p).concat(em ? [em.dataset.s + '/' + em.dataset.p] : []); });
  check((await s.page.textContent('#modal')).includes(gap.name + ' · ') && opened.every(x => x === gap.s + '/' + gap.p) && (opened.length > 0 || /Nobody (else )?has volunteered for /.test(await s.page.textContent('#modal'))), 'Ask someone directly opens the picker for that place and date');
  await s.page.click('#modal .dlg-foot button[data-act="hub:close"]');
  check((await s.page.$$('.ro-gaps [data-act="rosters:emergencyfill"]')).length === 1, 'at the foot, once: Also ask emergency-only volunteers');
  await s.page.click('.ro-gaps [data-act="rosters:emergencyfill"]'); await s.settle();
  check(/Emergency-only volunteers are included/.test(await s.page.textContent('.ro-filled')) && !(await s.page.$('[data-act="rosters:emergencyfill"]')), '…which runs Emergency fill');
  await finish(s);
  // 390px in English, isiXhosa and Sesotho
  for (const lang of ['en', 'xh', 'st']) {
    s = await session('linda.pillay@example.com', drafts(oneService)); await s.page.setViewportSize({ width: 390, height: 844 }); await s.page.evaluate(l => I18n.set(l), lang); await filledUp(s);
    await s.page.click('.ro-filled summary');
    const over = await s.page.evaluate(() => Math.max(...[...document.querySelectorAll('.ro-filled, .ro-filled .btn, .ro-gaps, .ro-gaps .btn')].map(e => Math.round(e.getBoundingClientRect().right - innerWidth))));
    check(over <= 1 && !(await s.page.$('details.ro-view')), lang + ' at 390px: the headline, the buttons and the empty places fit, and there is no View menu' + (over > 1 ? ' (+' + over + ')' : ''));
    if (process.env.SHOTS) await s.page.screenshot({ path: process.env.SHOTS + '/fill-' + lang + '.png', fullPage: true });
    await finish(s);
  }
  }
  await (async () => {
  /* ---------- Fill all of {month}, or one week at a time (step 13a): on a phone, with a published service before the draft ---------- */
  console.log('Fill the whole month:');
  const PHONE = { date: '2030-12-10T10:00:00+02:00', ua: 'Mozilla/5.0 (Linux; Android 14) Mobile' }, who = [1, 2, 3, 4, 5, 6].map(i => 'w' + i);
  const JAN = ['2031-01-05', '2031-01-12', '2031-01-19', '2031-01-26'], DEC = ['2030-12-15', '2030-12-22'], FEB = ['2031-02-02', '2031-02-09'];
  // A made-up church: one position, two services every Sunday, six people who can each serve every week; December is published
  const fillChurch = (months, more) => {
    const d = seedDocs();
    Object.keys(d).filter(k => /^(assignments|apart|services|skills|positions|blockouts|away|rosterPeriods)\//.test(k) || (/^groups\//.test(k) && ['apart', 'together', 'lineup'].includes(d[k].kind))).forEach(k => delete d[k]);
    d['positions/door'] = { name: 'Door', teamId: 'welcome', needed: 1, times: [] };
    d['rosterConfig/main'] = { draftsOn: true };
    Object.assign(d, { 'rosterPeriods/2030-12': { state: 'published', teams: {} } });
    Object.keys(months).forEach(m => { d['rosterPeriods/' + m] = { state: months[m], teams: {} }; });
    who.forEach((id, i) => { d['people/' + id] = { firstName: 'Wil' + (i + 1), lastName: 'Tester', category: 'Church Partner', active: true, email: id + '@example.com', appRole: 'member' }; d['skills/' + id] = { personId: id, positionId: 'door', frequency: 'weekly', times: [] }; });
    DEC.concat(JAN, FEB).forEach(x => { d['services/a' + x] = { date: x, time: '09:30', name: 'Morning service' }; d['services/b' + x] = { date: x, time: '17:00', name: 'Evening service' }; });
    d['services/cOff'] = { date: '2031-01-19', time: '14:00', name: 'Afternoon service', cancelled: true };
    if (more) more(d); return d;
  };
  const phone = (docs, mail) => session(mail || 'sipho.dlamini@example.com', docs, PHONE);
  const onRoster = async s => { await s.go('rosters'); await s.page.waitForSelector('#ro-wrap'); };
  const on = async s => { const d = await s.docsNow(), n = {}; Object.keys(d).filter(k => k.startsWith('assignments/')).forEach(k => { n[d[k].serviceId] = (n[d[k].serviceId] || 0) + 1; }); return n; };
  const both = list => list.flatMap(x => ['a' + x, 'b' + x]).sort().join();
  const cols = s => s.page.$$eval('.matrix thead th[data-s]', els => els.map(e => e.dataset.s));
  const words = async (s, sel) => ((await s.page.textContent(sel)) || '').replace(/\s+/g, ' ').trim();
  const later = async s => { await s.page.click('.ro-nav .ro-arrow.next'); await s.page.waitForTimeout(60); }, earlier = async s => { await s.page.click('.ro-nav .ro-arrow:not(.next)'); await s.page.waitForTimeout(60); };
  const FILL = '.page-head [data-act="rosters:autofill"]', WEEK = '.page-head [data-act="rosters:weekfill"]', KEEP = '.ro-filled [data-act="rosters:keep"]', LIVE = 'This roster is already published. Volunteers will see the change at once.';

  // Six taps for an ordinary month: Rosters, Fill all of January, Keep these, Mark ready, Check and publish, Publish
  let f = await phone(fillChurch({ '2031-01': 'draft' })), taps = 0;
  const tap = async sel => { await f.page.click(sel); taps++; await f.page.waitForTimeout(120); };
  await f.go('home'); await f.page.waitForSelector('main h1'); await tap('main a[href="#/rosters"] >> visible=true'); await f.page.waitForSelector('#ro-wrap');
  check((await cols(f)).join() === 'a2031-01-05,b2031-01-05,a2031-01-12' && /January 2031 · Draft/.test(await words(f, '.ro-sum h2')) && !(await f.page.$('.ro-sum [data-line="below"]')), 'a draft is open and nobody moved the grid: it starts at the first service of the draft, as the card says (' + (await cols(f)).join() + ')');
  check(await words(f, FILL) === 'Fill all of January' && await words(f, WEEK) === 'One week at a time' && (await f.page.$$('.page-head .btn.main')).length === 1 && (await f.page.$$eval('.page-head .btns > *', e => e.map(x => x.dataset.act || x.tagName).join())) === 'rosters:autofill,rosters:weekfill,DETAILS', 'the main button names the month, with One week at a time beside it and ☰ last');
  await tap(FILL); await f.page.waitForSelector('.ro-filled');
  check(/^8 places filled in January 2031$/.test(await words(f, '.ro-filled .ro-head')) && (await words(f, '.ro-filled')).includes('Nobody is told until you publish.') && !(await words(f, '.ro-filled')).includes(LIVE), 'the preview says how many, in which month, and that nobody is told (' + await words(f, '.ro-filled .ro-head') + ')');
  check(!Object.keys(await on(f)).length, '…nothing is saved yet');
  await later(f); check(!!(await f.page.$('.ro-filled')) && (await f.page.$$('.matrix .chip.auto')).length === 2 && !(await cols(f)).includes('a2031-01-05'), 'going on to later services keeps the suggestions, so they can all be looked at first'); await earlier(f);
  await tap(KEEP); await f.settle();
  let got = await on(f);
  check(Object.keys(got).sort().join() === both(JAN) && Object.values(got).every(n => n === 1), 'one tap on Fill all of January and one on Keep these: every coming service of the draft is filled, also off the screen, and none of December, February or a cancelled one (' + Object.keys(got).sort().join() + ')');
  const all8 = await f.docsNow();
  check(Object.keys(all8).filter(k => k.startsWith('assignments/')).every(k => all8[k].state === 'draft') && !Object.values(all8).some(x => x.roster === 'ask'), '…all as a draft, and nobody is told');
  await tap('.ro-sum [data-act="rosters:monthready"]'); await f.settle(); check(await words(f, FILL) === 'Fill all of January', 'marked ready, the button still names the month');
  await tap('.ro-sum [data-act="rosters:greenlight"]'); await f.page.waitForSelector('#modal [data-act="rosters:publishgo"]');
  await tap('#modal [data-act="rosters:publishgo"]'); await f.settle();
  check((await f.docsNow())['rosterPeriods/2031-01'].state === 'published' && taps === 6, 'a month with two services every Sunday, from Home to published: ' + taps + ' taps');
  await f.page.click('#modal .dlg-foot [data-act="hub:close"]'); await f.settle();
  check((await cols(f))[0] === 'a2031-01-05' && await words(f, FILL) === 'Fill the gaps for me' && !(await f.page.$(WEEK)), '…the grid stays on the roster just published, and the button is Fill the gaps for me again');
  await finish(f);

  // Back at the published dates: the card stays about the draft, says so, and one tap still never touches them
  f = await phone(fillChurch({ '2031-01': 'draft' })); await onRoster(f); await earlier(f);
  check((await cols(f)).every(id => /2030-12/.test(id)) && /January 2031 · Draft/.test(await words(f, '.ro-sum h2')) && (await words(f, '.ro-sum [data-line="below"]')).startsWith('The dates below are already published.') && await f.page.getAttribute('.ro-sum [data-line="below"] .ro-go', 'aria-label') === 'The dates below are already published. Show January 2031', 'moving back to published dates: the line says so, with Show January');
  await f.page.click(FILL); await f.page.waitForSelector('.ro-filled');
  check((await cols(f))[0] === 'a2031-01-05' && !!(await f.page.$('.matrix .chip.auto')), 'Fill all of January from there brings January into view');
  await f.page.click(KEEP); await f.settle(); check(Object.keys(await on(f)).sort().join() === both(JAN), '…and writes nothing to the published dates');
  await finish(f);
  f = await phone(fillChurch({ '2031-01': 'draft' })); await onRoster(f); await f.page.click(FILL); await later(f); await f.page.click('.ro-filled [data-act="rosters:discard"]'); await f.settle();
  check(!(await f.page.$('.ro-filled')) && !(await f.page.$('.matrix .chip.auto')) && !Object.keys(await on(f)).length, 'Discard drops everything, also what is off the screen');
  await finish(f);

  // A big month: each place is a save of its own, so the app says it is saving until they are all there
  const bigMonth = d => { d['positions/door'].needed = 4; ['v1', 'v2'].forEach(id => { d['people/' + id] = { firstName: id, lastName: 'Tester', category: 'Church Partner', active: true }; d['skills/' + id] = { personId: id, positionId: 'door', frequency: 'weekly', times: [] }; }); };
  f = await phone(fillChurch({ '2031-01': 'draft' }, bigMonth)); await onRoster(f);
  await f.page.click(FILL); await f.page.waitForSelector('.ro-filled'); await f.page.click(KEEP);
  check(await f.page.waitForSelector('#busy:not([hidden])', { timeout: 4000 }).then(h => h.textContent()).then(t => /Saving/.test(t) && /keep this page open/.test(t), () => false), 'a big month: Saving, and to keep the page open');
  await f.settle(); got = await on(f);
  check(Object.keys(got).sort().join() === both(JAN) && Object.values(got).every(n => n === 4) && /32 places filled\. Nobody is told until you publish\./.test(await f.page.textContent('.toast')), '…and then all 32 places are saved (' + Object.values(got).join() + ')');
  await finish(f);
  // Enter twice on Keep these: the grey page stops taps, not keys, and the button keeps the cursor
  f = await phone(fillChurch({ '2031-01': 'draft' }, bigMonth)); await onRoster(f); await f.page.click(FILL); await f.page.waitForSelector('.ro-filled');
  await f.page.evaluate(() => { const put = Store.put; Store.put = function () { Store.put = put; throw new Error('made up by the test: the first save fails'); }; });
  await f.page.focus(KEEP); await f.page.keyboard.press('Enter'); await f.page.waitForFunction(() => /Something went wrong/.test((document.querySelector('.toast') || { textContent: '' }).textContent)); await f.settle();
  check(!Object.keys(await on(f)).length && !!(await f.page.$(KEEP)), 'a big month whose saving fails: nothing is saved, and Keep these is still there');
  for (let i = f.errs.length - 1; i >= 0; i--) if (/made up by the test/.test(f.errs[i])) f.errs.splice(i, 1);   // the app writes the failure in the browser's log, as it should
  await f.page.focus(KEEP); await Promise.all([f.page.keyboard.press('Enter'), f.page.keyboard.press('Enter')]); await f.settle(); await f.page.waitForTimeout(300); await f.settle(); got = await on(f);
  check(Object.keys(got).sort().join() === both(JAN) && Object.values(got).every(n => n === 4), '…it can be tried again, and Enter twice saves each place once (' + Object.values(got).join() + ')');
  await finish(f);

  // One week at a time
  f = await phone(fillChurch({ '2031-01': 'draft' }, d => { ['a', 'b'].forEach(x => { d['assignments/z' + x] = { serviceId: x + '2031-01-05', positionId: 'door', personId: x === 'a' ? 'w1' : 'w2', status: 'pending', state: 'draft', teamId: 'welcome', periodId: '2031-01' }; });
    d['services/sGF'] = { date: '2031-01-24', time: '18:00', name: 'Prayer evening' }; })); await onRoster(f);
  await f.page.click(WEEK); await f.page.waitForSelector('.ro-filled');
  check(/^2 places filled in the week of Sun 12 Jan$/.test(await words(f, '.ro-filled .ro-head')) && (await cols(f))[0] === 'a2031-01-12' && /January 2031 · Draft/.test(await words(f, '.ro-sum h2')), 'One week at a time goes to the first week that still has an empty place, and moves the grid there (' + await words(f, '.ro-filled .ro-head') + ')');
  await f.page.click(KEEP); await f.settle(); got = await on(f);
  check(Object.keys(got).sort().join() === both(JAN.slice(0, 2)), '…and fills that week only');
  check(/Next: the week of Sun 19 Jan/.test(await words(f, '.ro-week')) && !(await f.page.$('.ro-filled')), 'after Keep these it offers the next week');
  await f.page.click('.ro-week [data-act="rosters:weekfill"]'); await f.page.waitForSelector('.ro-filled'); check(/week of Sun 19 Jan$/.test(await words(f, '.ro-filled .ro-head')), '…one tap away');
  await f.page.click(KEEP); await f.settle(); await f.page.click('.ro-week [data-act="rosters:weekfill"]'); await f.page.waitForSelector('.ro-filled');
  check(/^3 places filled in the week of Fri 24 Jan$/.test(await words(f, '.ro-filled .ro-head')), 'a week is Monday to Sunday, so a Friday service goes with its Sunday (' + await words(f, '.ro-filled .ro-head') + ')');
  await f.page.click(KEEP); await f.settle(); got = await on(f);
  check(!(await f.page.$('.ro-week')) && Object.keys(got).sort().join() === both(JAN).split(',').concat('sGF').sort().join(), 'after the last week of the draft it stops: it never goes on to February');
  await f.page.click(WEEK); await f.page.waitForTimeout(100);
  check(!(await f.page.$('.ro-filled')) && /Every place in January 2031 is filled\./.test((await f.page.$$eval('.toast', els => els.map(e => e.textContent).join(' | ')))), 'with nothing left empty it says so');
  await finish(f);
  // A week nobody can fill: go on to the next one instead of staying on it
  f = await phone(fillChurch({ '2031-01': 'draft' }, d => { who.forEach(id => { d['blockouts/b' + id] = { personId: id, from: '2031-01-05', to: '2031-01-05' }; }); })); await onRoster(f);
  await f.page.click(WEEK); await f.page.waitForSelector('.ro-filled');
  check(/^0 places filled in the week of Sun 5 Jan · 2 still empty$/.test(await words(f, '.ro-filled .ro-head')) && !(await f.page.$(KEEP)), 'a week nobody can fill says so');
  await f.page.click('.ro-filled [data-act="rosters:weekfill"]'); await f.page.waitForTimeout(100); check(/week of Sun 12 Jan$/.test(await words(f, '.ro-filled .ro-head')), '…with the way on to the next week');
  // Emergency-only volunteers: the same dates as the preview
  await f.page.click('.ro-filled [data-act="rosters:discard"]'); await f.page.click(FILL); await f.page.waitForSelector('.ro-gaps [data-act="rosters:emergencyfill"]');
  await f.page.evaluate(() => Store.put('skills', { id: 'emg', personId: 'p14', positionId: 'door', frequency: 'emergency', times: [] })); await f.settle();
  check(/^6 places filled in January 2031 · 2 still empty$/.test(await words(f, '.ro-filled .ro-head')), 'Fill all of January fills what it can, and counts the rest (' + await words(f, '.ro-filled .ro-head') + ')');
  await f.page.click('.ro-gaps [data-act="rosters:emergencyfill"]'); await f.settle();
  check(/^8 places filled in January 2031$/.test(await words(f, '.ro-filled .ro-head')), 'Also ask emergency-only volunteers covers the whole month too (' + await words(f, '.ro-filled .ro-head') + ')');
  await f.page.click(KEEP); await f.settle(); got = await on(f); check(Object.keys(got).sort().join() === both(JAN), '…and only it');
  await finish(f);

  // A quarter: its open months only – a month with no record reads as published, so a name there would show at once
  const quarterly = d => { d['rosterConfig/main'] = { draftsOn: true, rosterEvery: 'quarter' }; d['services/aMar'] = { date: '2031-03-02', time: '09:30', name: 'Morning service' }; };
  f = await phone(fillChurch({ '2031-01': 'draft', '2031-02': 'draft', '2031-03': 'draft' }, quarterly)); await onRoster(f);
  check(await words(f, FILL) === 'Fill January to March', 'a longer roster: Fill January to March');
  await f.page.click(FILL); await f.page.waitForSelector('.ro-filled'); check(/^13 places filled in January to March 2031$/.test(await words(f, '.ro-filled .ro-head')), '…all of its months (' + await words(f, '.ro-filled .ro-head') + ')');
  await finish(f);
  f = await phone(fillChurch({ '2031-01': 'draft' }, quarterly)); await onRoster(f);
  const only1 = await words(f, FILL); await f.page.click(FILL); await f.page.waitForSelector('.ro-filled'); await f.page.click(KEEP); await f.settle();
  check(only1 === 'Fill all of January' && Object.keys(await on(f)).sort().join() === both(JAN), 'a quarter with only January open: only January is filled (' + only1 + ')');
  await finish(f);

  // Published, and nothing open: the services in view, as before – but it says so before anything is saved
  f = await phone(fillChurch({}, d => { ['2031-01', '2031-02'].forEach(m => { d['rosterPeriods/' + m] = { state: 'published', teams: {} }; }); })); await onRoster(f);
  check(await words(f, FILL) === 'Fill the gaps for me' && !(await f.page.$(WEEK)) && (await cols(f))[0] === 'a2030-12-15', 'a published roster: Fill the gaps for me, from the first coming service');
  await f.page.click(FILL); await f.page.waitForSelector('.ro-filled');
  const bar = await words(f, '.ro-filled');
  check(bar.startsWith(LIVE) && /3 places filled, Sun 15 Dec to Sun 22 Dec/.test(bar) && !/Nobody is told until you publish/.test(bar) && !Object.keys(await on(f)).length, 'the warning comes first, with the dates, and nothing is saved yet (' + bar.slice(0, 160) + ')');
  if (process.env.SHOTS) await f.page.screenshot({ path: process.env.SHOTS + '/fill-published.png' });
  await f.page.click(KEEP); await f.settle(); check(Object.keys(await on(f)).sort().join() === 'a2030-12-15,a2030-12-22,b2030-12-15', '…then Keep these fills the services in view, as before');
  await finish(f);
  // Published by someone else while the suggestions are on the screen: the bar changes to the warning
  f = await phone(fillChurch({ '2031-01': 'draft' })); await onRoster(f); await f.page.click(FILL); await f.page.waitForSelector('.ro-filled');
  await f.page.evaluate(() => { window.__fake.docs['rosterPeriods/2031-01'].state = 'published'; window.__fake.redeliver(); });
  check(await f.page.waitForFunction(l => (document.querySelector('.ro-filled') || { textContent: '' }).textContent.startsWith(l), LIVE, { timeout: 4000 }).then(() => true, () => false), 'published elsewhere meanwhile: the bar warns before Keep these');
  await finish(f);
  // … also when the page is not redrawn, because a window is open or the cursor is in a box: the first tap on Keep these only shows the warning
  const elsewhere = async (s, months) => {
    await s.page.evaluate(ms => { ms.forEach(m => { window.__fake.docs['rosterPeriods/' + m].state = 'published'; }); window.__fake.redeliver(); }, months);
    await s.page.waitForFunction(ms => ms.every(m => (Store.get('rosterPeriods', m) || {}).state === 'published'), months); await s.page.waitForTimeout(500);
  };
  const warnedFirst = async (s, places, live, what, again) => {   // again: the bar was already warning, about another month
    if (!again) check((await words(s, '.ro-filled')).includes('Nobody is told until you publish.'), what + ': the page was not redrawn, so the bar is still the old one');
    await s.page.click(KEEP); await s.settle();
    const bar = (await s.page.$('.ro-filled')) ? await words(s, '.ro-filled') : '(no bar)', n = Object.keys(await on(s)).length;
    check(n === 0 && bar.startsWith(LIVE) && !bar.includes('Nobody is told until you publish.'), what + ': one tap on Keep these writes nothing, and the bar now starts with the warning (' + n + ' dates written; ' + bar.slice(0, 90) + ')');
    check((await words(s, '.toast')) === LIVE, '…and the pop-up says so too, so the tap is not lost');
    if (await s.page.$(KEEP)) await s.page.click(KEEP); await s.settle();
    const d = await s.docsNow(), as = Object.keys(d).filter(k => k.startsWith('assignments/')).map(k => d[k]);
    check(as.length === places && as.filter(a => a.state === 'published').length === live && !(await s.page.$('.ro-filled')), what + ': the next tap saves (' + as.length + ' places, ' + as.filter(a => a.state === 'published').length + ' published)');
  };
  f = await phone(fillChurch({ '2031-01': 'draft' })); await onRoster(f); await f.page.click(FILL); await f.page.waitForSelector('.ro-filled');
  await f.page.click('.matrix .chip.auto'); await f.page.waitForSelector('#modal .overlay'); await elsewhere(f, ['2031-01']);
  await f.page.click('#modal [data-act="hub:close"]'); await f.page.waitForSelector('#modal .overlay', { state: 'detached' });
  await warnedFirst(f, 8, 8, 'published while a suggestion’s window was open');
  await finish(f);
  f = await phone(fillChurch({ '2031-01': 'draft' })); await onRoster(f); await f.page.click(FILL); await f.page.waitForSelector('.ro-filled');
  await f.page.focus('#ro-date'); await elsewhere(f, ['2031-01']);
  await warnedFirst(f, 8, 8, 'published while the cursor was in Go to a date');
  await finish(f);
  f = await phone(fillChurch({ '2031-01': 'draft', '2031-02': 'draft', '2031-03': 'draft' }, quarterly)); await onRoster(f); await f.page.click(FILL); await f.page.waitForSelector('.ro-filled');
  await f.page.focus('#ro-date'); await elsewhere(f, ['2031-02']);
  await warnedFirst(f, 13, 4, 'only February of the quarter published meanwhile');
  await finish(f);
  // … and a further month published after the warning about the first one
  f = await phone(fillChurch({ '2031-01': 'draft', '2031-02': 'draft', '2031-03': 'draft' }, quarterly)); await onRoster(f); await f.page.click(FILL); await f.page.waitForSelector('.ro-filled');
  await elsewhere(f, ['2031-02']); check((await words(f, '.ro-filled')).startsWith(LIVE), 'February of the quarter published: the page is redrawn, with the warning');
  await f.page.focus('#ro-date'); await elsewhere(f, ['2031-01']);
  await warnedFirst(f, 13, 12, 'January published too, after the warning about February', true);
  await finish(f);

  // 390px in English, isiXhosa and Sesotho
  for (const lang of ['en', 'xh', 'st']) {
    f = await phone(fillChurch({ '2031-01': 'draft' }, quarterly)); await f.page.evaluate(l => I18n.set(l), lang); await onRoster(f);
    const wide = sel => f.page.evaluate(q => Math.max(document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll(q)].map(e => Math.round(e.getBoundingClientRect().right - innerWidth))), sel);
    const shot = async n => { if (process.env.SHOTS) await f.page.screenshot({ path: process.env.SHOTS + '/month-' + n + '-' + lang + '.png' }); };
    let over = [await wide('.page-head .btn, .ro-sum .btn')]; await shot('open');
    await f.page.click(WEEK); await f.page.waitForSelector('.ro-filled'); over.push(await wide('.ro-filled, .ro-filled *')); await shot('week');
    await f.page.click(KEEP); await f.settle(); over.push(await wide('.ro-week, .ro-week *')); await shot('next');
    check(over.every(x => x <= 1), lang + ' at 390px: the two buttons, the bar and the next week fit (' + over.join() + ')');
    await finish(f);
  }
  })();
  await (async () => {
  /* ---------- publishing (step 10): the check, the publish window, and what comes next ---------- */
  console.log('Publishing a roster:');
  const NOW = { date: '2030-12-10T10:00:00+02:00' };   // every roster below is still to come
  const six = [1, 2, 3, 4, 5, 6], ins = six.map(i => 'x' + i), outs = six.map(i => 'y' + i);
  // A made-up church of its own: x1–x6 can sign in, y1–y6 can't; positions and turns are only what each check needs
  const pubChurch = (months, more) => {
    const d = seedDocs();
    Object.keys(d).filter(k => /^(assignments|apart|services)\//.test(k) || (/^groups\//.test(k) && d[k].kind === 'apart')).forEach(k => delete d[k]);
    d['rosterConfig/main'] = { draftsOn: true };
    months.forEach(m => { d['rosterPeriods/2031-' + m] = { state: 'ready', teams: {} }; });
    ins.forEach((id, i) => { d['people/' + id] = { firstName: 'Ina' + (i + 1), lastName: 'Tester', category: 'Church Partner', active: true, email: id + '@example.com', appRole: 'member' }; });
    outs.concat(['z1']).forEach((id, i) => { d['people/' + id] = { firstName: (id === 'z1' ? 'Zed' : 'Yan' + (i + 1)), lastName: 'Tester', category: 'Church Partner', active: true }; });
    Object.assign(d['people/z1'], { email: 'z1@example.com', appRole: 'member' });
    const sv = (id, date, extra) => { d['services/' + id] = Object.assign({ date, time: '09:30', name: 'Morning service' }, extra); };
    const turn = (person, serviceId, extra) => {
      d['assignments/' + person + '_' + serviceId] = Object.assign({ serviceId, positionId: 'door', personId: person, status: 'pending', source: 'manual', state: 'draft', teamId: 'welcome', periodId: d['services/' + serviceId].date.slice(0, 7) }, extra);
      d['skills/' + person + '_door'] = { personId: person, positionId: 'door', frequency: 'monthly', times: [] };
    };
    more(d, sv, turn);
    return d;
  };
  const troubles = (d, sv, turn) => {
    sv('s05', '2031-01-05'); sv('s12', '2031-01-12'); sv('s19', '2031-01-19'); sv('sOff', '2031-01-26', { cancelled: true });
    ins.concat(['p03']).forEach(id => { turn(id, 's05'); turn(id, 's12'); });   // twice a week apart, each asking for monthly; p03 is employed staff
    turn('p01', 's05'); outs.forEach(id => turn(id, 's19')); turn('z1', 'sOff');   // z1 is only on a cancelled service
    ins.forEach(id => { d['blockouts/b' + id] = { personId: id, from: '2031-01-12', to: '2031-01-12', reason: 'Visiting family' }; });
    [['x1', 'x2'], ['x3', 'x4'], ['x5', 'x6']].forEach((m, i) => { d['apart/a' + i] = { memberIds: m, name: 'Pair ' + i, note: '' }; });
  };
  const publisher = async (docs, opts) => { const s = await session('linda.pillay@example.com', docs, opts || NOW); return s; };
  const openPublish = async (s, date) => {
    await s.go('rosters'); await s.page.waitForSelector('#ro-date');
    await s.page.evaluate(v => { const i = document.getElementById('ro-date'); i.value = v; i.dispatchEvent(new Event('change', { bubbles: true })); }, date || '2031-01-05'); await s.settle();
    await s.page.click('.ro-sum [data-act="rosters:greenlight"]'); await s.page.waitForSelector('#modal [data-act="rosters:publishgo"]');
  };
  const sections = s => s.page.$$eval('#modal .gl-sec', els => els.map(e => ({ t: e.querySelector('b').textContent, lines: [...e.querySelectorAll('li:not(.muted)')].map(x => x.textContent), more: (e.querySelector('li.muted') || {}).textContent || '' })));
  const publish = async s => { await s.page.click('#modal [data-act="rosters:publishgo"]'); await s.page.waitForSelector('#modal .pub-next'); await s.settle(); };
  const askMsgs = async s => Object.values(await s.docsNow()).filter(d => d.roster === 'ask');

  let ps = await publisher(pubChurch(['01'], troubles)); await openPublish(ps);
  let secs = await sections(ps);
  const sec = t => secs.find(x => x.t === t) || { lines: [], more: '' };
  const five = (t, line) => sec(t).lines.length === 5 && /^and \d+ more$/.test(sec(t).more) && sec(t).lines.every(l => line.test(l));
  check(five('People who are away but scheduled', /Tester – .+ · .*12 Jan.*09:30$/) && sec('People who are away but scheduled').more === 'and 1 more' && !/Visiting/.test(await ps.page.textContent('#modal')), 'away but scheduled: five, then "and 1 more", each with its date and never the reason');
  check(five('People who may be overcommitted', /^Ina\d Tester – Only 7 days/) && sec('People who may be overcommitted').more === 'and 1 more' && !/Pieter/.test(sec('People who may be overcommitted').lines.join()), 'may be overcommitted: five, then "and 1 more"; employed staff are left out');
  check(five('People kept apart who are serving together', /^Ina\d Tester & Ina\d Tester · .*Jan.*09:30$/) && sec('People kept apart who are serving together').more === 'and 1 more', 'kept apart but serving together: five, then "and 1 more", with the date');
  check(five('Volunteers who can’t sign in yet', /^Yan\d Tester$/) && sec('Volunteers who can’t sign in yet').more === 'and 1 more', 'can’t sign in yet: five, then "and 1 more"');
  check(sec('Places still empty').lines.every(l => /Jan.*09:30/.test(l)) && !secs.some(x => x.lines.some(l => /26 Jan/.test(l))), 'empty places carry their date and time; nothing about the cancelled service');
  let win = await ps.page.textContent('#modal .pub-facts');
  check(/January 2031/.test(await ps.page.textContent('#modal .dlg-h')) && /7 people will be told in Messages now\./.test(win) && /6 people can’t sign in yet and must be reached another way\./.test(win) && /Changes after publishing are sent separately\./.test(win) && !/reminders follow|every Sunday/.test(win),
    'the publish window: the roster, 7 will be told, 6 can’t sign in, changes go separately; nothing about reminders while they are off (' + win + ')');
  check((await ps.page.textContent('#modal [data-act="rosters:publishgo"]')).trim() === 'Publish anyway' && !(await askMsgs(ps)).length, 'with warnings open the button is Publish anyway, and nothing is sent yet');
  check(await ps.page.evaluate(() => { const r = document.querySelector('#modal .pub-big').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), 'the window opens at its top: how many will be told is in view');
  if (process.env.SHOTS) await ps.page.screenshot({ path: process.env.SHOTS + '/publish-check.png' });
  await publish(ps);
  let msgs = await askMsgs(ps), docs2 = await ps.docsNow(), after = await ps.page.textContent('#modal');
  check(msgs.length === 7 && msgs.every(m => m.to.length === 1) && !msgs.some(m => m.to[0] === 'z1' || m.to[0] === 'p01') && docs2['rosterPeriods/2031-01'].state === 'published',
    'published: one message for each of the 7, none for the publisher or for someone only on a cancelled service');
  check(/January 2031 is published/.test(after) && /7 people told in Messages/.test(after) && /doesn’t mean they have read it/.test(after) && /6 people couldn’t be reached in the app/.test(after) && /Yan1 Tester/.test(after),
    'afterwards: the same 7 told (written, not read) and the same 6 to reach another way, by name');
  const kinds = () => ps.page.$$eval('#modal .pub-next .ro-line', els => els.map(e => e.dataset.line));
  check((await kinds()).join() === 'remind,cant,away,opens' && /The roster for February 2031 opens by itself on /.test(after), 'next: Remind them, who can’t make it, Ask who’s away for February, and when February opens by itself (' + (await kinds()).join() + ')');
  if (process.env.SHOTS) await ps.page.screenshot({ path: process.env.SHOTS + '/publish-done.png' });
  await ps.page.click('#modal .pub-next [data-act="rosters:remind"]'); await ps.page.waitForSelector('#modal [data-act="rosters:remindnow"]');
  check(/Remind \d+ people\?/.test(await ps.page.textContent('#modal .dlg-h')), 'Remind them opens the reminder window, which asks first');
  await finish(ps);

  ps = await publisher(pubChurch(['01'], troubles)); await openPublish(ps); await publish(ps);
  await ps.page.click('#modal .pub-next [data-act="rosters:awayask"]'); await ps.page.waitForSelector('#aa-f');
  check((await ps.page.inputValue('#aa-f')) === '2031-02-01' && (await ps.page.inputValue('#aa-t')) === '2031-02-28', 'Ask who’s away opens the ask with February’s dates');
  await finish(ps);

  ps = await publisher(pubChurch(['01'], (d, sv, turn) => { troubles(d, sv, turn); d['assignments/x1_s12'].status = 'declined'; })); await openPublish(ps); await publish(ps);
  await ps.page.click('#modal .pub-next [data-act="rosters:pubcant"]');
  await ps.page.waitForSelector('.matrix .chip.ro-found[data-id="x1_s12"]');
  check(!(await ps.page.$('#modal .dialog')), 'See who can’t make it goes to the roster, at the person who said no');
  await finish(ps);

  ps = await publisher(pubChurch(['01'], (d, sv, turn) => { troubles(d, sv, turn); d['rosterPeriods/2031-02'] = { state: 'draft', teams: {} }; sv('sFeb', '2031-02-02'); })); await openPublish(ps); await publish(ps);
  await ps.page.click('#modal .pub-next [data-act="rosters:pubcant"]'); await ps.page.waitForSelector('#toast.show');
  check(/Nobody has said they can’t make it yet\./.test(await ps.page.textContent('#toast')) && !!(await ps.page.$('.matrix')), '…and with nobody, it says so on the roster');
  await ps.go('home'); await finish(ps);
  ps = await publisher(pubChurch(['01'], (d, sv, turn) => { troubles(d, sv, turn); d['rosterPeriods/2031-02'] = { state: 'draft', teams: {} }; sv('sFeb', '2031-02-02'); })); await openPublish(ps); await publish(ps);
  await ps.page.click('#modal .pub-next [data-act="rosters:pubopen"]'); await ps.settle();
  check(/February 2031 · Draft/.test(await ps.page.textContent('.ro-sum h2')), 'a next roster already open: Open the roster for February takes you to it');
  await finish(ps);

  // The next roster’s day has passed and it isn’t open: Start the next roster
  ps = await publisher(pubChurch(['01'], (d, sv, turn) => { troubles(d, sv, turn); d['rosterConfig/main'] = { draftsOn: true, dueDay: 28, promptDays: 28 }; sv('sFeb', '2031-02-02'); }), { date: '2031-01-02T10:00:00+02:00' });
  await ps.page.evaluate(() => { Store.openDue = () => Promise.resolve([]); });   // nobody's phone has opened it by itself yet
  await openPublish(ps); await publish(ps);
  await ps.page.click('#modal .pub-next [data-act="rosters:pubstart"]'); await ps.settle();
  check((await ps.docsNow())['rosterPeriods/2031-02'].state === 'draft' && /February 2031 · Draft/.test(await ps.page.textContent('.ro-sum h2')), 'Start the next roster: February is a draft, and on screen');
  await finish(ps);

  // Nothing to look at: Publish roster
  ps = await publisher(pubChurch(['01'], (d, sv, turn) => {
    Object.keys(d).filter(k => /^positions\//.test(k) && k !== 'positions/door').forEach(k => delete d[k]); d['positions/door'] = Object.assign({}, d['positions/door'], { needed: 1, neededBy: {}, times: [] });
    Object.keys(d).filter(k => /^teams\//.test(k)).forEach(k => { d[k].rosteredBy = 'office'; });
    sv('s05', '2031-01-05'); turn('x1', 's05'); d['rosterConfig/main'].remindOn = true;
  })); await openPublish(ps);
  win = await ps.page.textContent('#modal');
  check(/Everything looks good\./.test(win) && (await ps.page.textContent('#modal [data-act="rosters:publishgo"]')).trim() === 'Publish roster' && /1 person will be told in Messages now\./.test(win) && /Email reminders follow before each service\./.test(win),
    'nothing open: Publish roster, and with reminders on it says email reminders follow');
  await finish(ps);

  // A quarter, and six months
  for (const [every, months] of [['quarter', ['01', '02', '03']], ['half', ['01', '02', '03', '04', '05', '06']]]) {
    ps = await publisher(pubChurch(months, (d, sv, turn) => {
      Object.assign(d['rosterConfig/main'], { rosterEvery: every, remindOn: true, smsOn: true });
      months.forEach(m => { sv('s' + m, '2031-' + m + '-02'); turn('x1', 's' + m); turn('x2', 's' + m); turn('y1', 's' + m); });
    })); await openPublish(ps, '2031-01-02');
    win = await ps.page.textContent('#modal .pub-facts');
    const long = months.length === 6, name = long ? 'January to June 2031' : 'January to March 2031';
    check((await ps.page.textContent('#modal .dlg-h')).includes(name) && /2 people will be told in Messages now\./.test(win) && /Email and SMS reminders follow before each service\./.test(win) &&
      (long ? /This tells 2 people about every Sunday up to .*2 Jun/.test(win) : !/every Sunday/.test(win)), every + ': ' + name + (long ? ', with the line about every Sunday up to the last date' : ', no line about every Sunday') + ' (' + win + ')');
    await publish(ps);
    docs2 = await ps.docsNow(); msgs = await askMsgs(ps);
    check(months.every(m => docs2['rosterPeriods/2031-' + m].state === 'published' && docs2['assignments/x1_s' + m].state === 'published') && msgs.length === 2 && msgs.every(m => m.turns.length === months.length) &&
      /2 people told in Messages/.test(await ps.page.textContent('#modal')) && /1 person couldn’t be reached/.test(await ps.page.textContent('#modal')), '…every month published, one message each for 2 people, 1 to reach another way');
    await finish(ps);
  }
  // Another month of the quarter at its own stage is never published along with the one the window names
  ps = await publisher(pubChurch(['02'], (d, sv, turn) => {
    d['rosterConfig/main'].rosterEvery = 'quarter'; d['rosterPeriods/2031-01'] = { state: 'published', teams: {} }; d['rosterPeriods/2031-03'] = { state: 'draft', teams: {} };
    sv('s02', '2031-02-02'); sv('s03', '2031-03-02'); turn('x1', 's02'); turn('x2', 's03');
  })); await openPublish(ps, '2031-02-02');
  check(/February 2031/.test(await ps.page.textContent('#modal .dlg-h')) && !/March/.test(await ps.page.textContent('#modal .dlg-h')), 'part of a quarter already out: the window names only February');
  await publish(ps); docs2 = await ps.docsNow();
  check(docs2['rosterPeriods/2031-02'].state === 'published' && docs2['rosterPeriods/2031-03'].state === 'draft' && docs2['assignments/x2_s03'].state === 'draft' && (await askMsgs(ps)).length === 1, '…and only February goes out; March stays a draft');
  await finish(ps);

  // 390px in English, isiXhosa and Sesotho
  for (const lang of ['en', 'xh', 'st']) {
    ps = await publisher(pubChurch(['01'], troubles)); await ps.page.setViewportSize({ width: 390, height: 844 }); await ps.page.evaluate(l => I18n.set(l), lang);
    const wide = () => ps.page.evaluate(() => Math.max(0, ...[...document.querySelectorAll('#modal .dialog, #modal .dialog *')].map(e => Math.round(e.getBoundingClientRect().right - innerWidth))));
    await openPublish(ps); let over = await wide();
    check(over <= 1, lang + ' at 390px: the publish window fits' + (over > 1 ? ' (+' + over + ')' : ''));
    if (process.env.SHOTS) await ps.page.screenshot({ path: process.env.SHOTS + '/publish-check-' + lang + '.png' });
    await publish(ps); over = await wide();
    check(over <= 1, lang + ' at 390px: the window afterwards fits' + (over > 1 ? ' (+' + over + ')' : ''));
    if (process.env.SHOTS) { await ps.page.waitForTimeout(400); await ps.page.screenshot({ path: process.env.SHOTS + '/publish-done-' + lang + '.png' }); }
    await finish(ps);
  }
  })();

  /* ---------- Make a roster (#/rosters/make; step 9): the seven steps on one page, each opening the screen that does it ---------- */
  {
    console.log('Make a roster:');
    /** A church with its people but nothing about rosters; drafts on, as a new church. how: 'office', 'leaders' or 'mixed' adds two departments. */
    const church = (how, more) => {
      const d = seedDocs();
      ['services/', 'teams/', 'positions/', 'skills/', 'assignments/', 'serveOffers/', 'serveSwaps/', 'rosterPeriods/', 'awayAsks/', 'teamPools/', 'groups/'].forEach(c => Object.keys(d).filter(k => k.startsWith(c)).forEach(k => delete d[k]));
      d['rosterConfig/main'] = { draftsOn: true };
      if (how) {
        const led = id => how === 'leaders' || (how === 'mixed' && id === 'music');
        Object.assign(d, { 'services/mk1': { date: '2031-01-05', time: '09:00', name: 'Family service' }, 'services/mk2': { date: '2031-02-02', time: '09:00', name: 'Family service' },
          'teams/welcome': { name: 'Welcome' }, 'teams/music': { name: 'Music' }, 'positions/door': { teamId: 'welcome', name: 'Door', needed: 1, signup: 'open' }, 'positions/tea': { teamId: 'welcome', name: 'Tea', needed: 1 },
          'positions/keys': { teamId: 'music', name: 'Keyboard', needed: 1 }, 'skills/p14_door': { personId: 'p14', positionId: 'door', frequency: 'monthly', times: [] },
          'skills/p12_door': { personId: 'p12', positionId: 'door', frequency: 'monthly', times: [] }, 'skills/p19_keys': { personId: 'p19', positionId: 'keys', frequency: 'monthly', times: [] } });
        const by = {};
        [['welcome', 'p15'], ['music', 'p21']].forEach(x => { if (led(x[0])) { Object.assign(d['teams/' + x[0]], { rosteredBy: 'leaders', leaderIds: [x[1]] }); by[x[0]] = x[1]; } });
        d['rosterConfig/leaders'] = { by: by };
      }
      if (more) more(d); return d;
    };
    const open = async (s, r) => { await s.go(r || 'rosters/make'); await s.page.waitForSelector('main h1'); await s.page.waitForTimeout(150); };
    const steps = s => s.page.evaluate(() => [...document.querySelectorAll('.mk-step')].map(e => ({ id: e.dataset.step, state: /gs-(done|todo|confirm)/.exec(e.className)[1], open: e.querySelector('details').open,
      tags: [...e.querySelectorAll('summary .tag')].map(t => t.textContent).join(',') })));
    const states = async s => (await steps(s)).map(x => x.id + ':' + x.state).join(' ');
    const unfold = async (s, id) => { if (!(await s.page.evaluate(i => document.querySelector('.mk-step[data-step="' + i + '"] details').open, id))) await s.page.click('.mk-step[data-step="' + id + '"] summary'); };
    const step = id => '.mk-step[data-step="' + id + '"] ';
    const modal = s => s.page.evaluate(() => ((document.getElementById('modal') || {}).textContent) || '');
    const close = s => s.page.click('#modal [data-act="hub:close"]');
    const hash = s => s.page.evaluate(() => location.hash);
    const until = async (s, fn, arg) => { for (let i = 0; i < 80; i++) { if (await s.page.evaluate(fn, arg)) return true; await s.page.waitForTimeout(50); } return false; };
    const clickIn = (s, id, sel) => s.page.click(step(id) + sel);

    /* an empty church is led here from the Roster tab, and each step opens the right screen */
    let s = await session('linda.pillay@example.com', church(''));
    await open(s, 'rosters');
    check(!(await s.page.$('.matrix')) && !!(await s.page.$('.mk-empty a.btn.main[href="#/rosters/make"]')), 'an empty church’s Roster tab points to Make a roster instead of showing an empty grid');
    await s.page.click('.mk-empty a'); await s.page.waitForSelector('.mk-list');
    check((await hash(s)) === '#/rosters/make' && (await states(s)) === 'services:todo departments:todo people:todo who:confirm away:todo fill:todo publish:todo' && /0 of 7 done/.test(await s.text()), 'seven steps, nothing ticked, Who rosters says Confirm, and no Prepare');
    check((await steps(s)).filter(x => x.open).map(x => x.id).join() === 'services', '…only the next step is open');
    check(/Who does what/.test(await s.text()) && /Department leader: makes their own department’s roster as a draft and marks it ready; the church office publishes\./.test(await s.text()), '…with the Who does what line');
    await clickIn(s, 'services', '[data-act="rosters:adddates"]');
    check(/Add services/.test(await modal(s)) && !!(await s.page.$('#sv-slot')), 'Services opens the Add services window');
    await close(s);
    check(await s.page.getAttribute(step('services') + 'a[href="#/rosters/dates"]', 'href') === '#/rosters/dates', '…and links to Service dates');
    await unfold(s, 'departments');
    check(!!(await s.page.$(step('departments') + '[data-act="rosters:setupdepts"]')) && !!(await s.page.$(step('departments') + '[data-act="rosters:newteam"]')), 'no departments: the starter departments or the first one, as on People and positions');
    check(/4 departments and 10 positions/.test(await s.page.textContent(step('departments'))) && /Providing Eats/.test(await s.page.textContent(step('departments'))), '…and lists what the starter departments will add');
    await unfold(s, 'fill');
    check(/Add your service dates first/.test(await s.page.textContent(step('fill'))), 'Fill the roster asks for service dates first (only the steps that need them wait)');
    await finish(s);

    /* the office rosters; a church that returns half-way */
    s = await session('linda.pillay@example.com', church('office'));
    await open(s);
    check((await states(s)) === 'services:done departments:done people:done who:confirm away:todo fill:todo publish:todo' && /3 of 7 done/.test(await s.text()), 'returning half-way: ticks for what is there, 3 of 7');
    check((await steps(s)).filter(x => x.open).map(x => x.id).join() === 'fill' && /Next step/.test((await steps(s)).find(x => x.id === 'fill').tags), '…and Fill the roster is open as the next step');
    await unfold(s, 'departments');
    const tags = await s.page.evaluate(() => [...document.querySelectorAll('.mk-step[data-step="departments"] .mk-row')].map(r => r.querySelector('.mk-pos').textContent + ' ' + r.querySelector('.tag').textContent).join('|'));
    check(tags === 'Door Anyone can join|Tea They ask first|Keyboard They ask first', 'beside each position, how people join (they ask first where nothing is set)');
    await s.page.click(step('departments') + '.mk-pos[data-p="tea"]');
    check(/Position settings/.test(await modal(s)) && /Tea/.test(await modal(s)) && /How people join/.test(await modal(s)), '…and a position opens its settings');
    await s.page.click('#modal [data-act="rosters:posdone"]');
    await unfold(s, 'people');
    check(/1 can’t sign in/.test(await s.page.textContent(step('people') + '.mk-cant')) && /Aisha/.test(await s.page.textContent(step('people') + '.mk-cant')), 'People: who can’t sign in yet');
    await s.page.click(step('people') + '[data-act="rosters:addmember"][data-p="tea"]');
    check(/Add to Tea/.test(await modal(s)), '…Add opens the window for that position');
    await close(s);
    await s.page.click(step('people') + 'details.pos-names[data-p="door"] summary');
    const learn = on => step('people') + '[data-act="rosters:mklearn"][data-p="door"][data-person="p14"][data-on="' + on + '"]';
    check(await s.page.getAttribute(learn(''), 'aria-pressed') === 'true', '…someone starts as Signed off');
    await s.page.click(learn('1')); await s.settle();
    let docs = await s.docsNow();
    check(docs['skills/p14_door'].trainee === true && await s.page.getAttribute(learn('1'), 'aria-pressed') === 'true', 'Still learning is saved, and the list stays open');
    await s.page.click(learn('')); await s.settle(); docs = await s.docsNow();
    check(!('trainee' in docs['skills/p14_door']) && await s.page.getAttribute(learn(''), 'aria-pressed') === 'true', '…and Signed off again');
    await unfold(s, 'who');
    check(await s.page.$$eval(step('who') + '.mk-dept', x => x.length) === 2 && !!(await s.page.$(step('who') + '[data-act="rosters:teamby"]')), 'Who rosters: a card per department with Office or Department leaders');
    await s.page.click(step('who') + '[data-act="rosters:leaderadd"][data-id="music"]');
    check(/Let a leader roster Music/.test(await modal(s)), '…and Let a leader roster Music opens with Music chosen');
    await close(s);

    await unfold(s, 'away');
    check(await s.page.$$eval(step('away') + '.mk-choices .pchip', x => x.map(b => b.textContent).join('|')) === 'Every department the office rosters|One department|Skip for now', 'Ask who’s away: three choices');
    await clickIn(s, 'away', '[data-act="rosters:mkaskone"]');
    check(/Choose a department/.test(await modal(s)) && !(await s.page.$('#modal [data-act="rosters:mkaskgo"]')), 'One department asks which one first');
    await s.page.click('#modal [data-act="rosters:mkaskdept"][data-t="music"]');
    check(/1 volunteer serving in Music/.test(await modal(s)) && !!(await s.page.$('#modal [data-act="rosters:mkaskgo"][data-t="music"]')), '…then says who would be asked there');
    await close(s);
    await clickIn(s, 'away', '[data-act="rosters:mkskip"]');
    check((await steps(s)).filter(x => x.open).map(x => x.id).indexOf('away') < 0 && !Object.keys(await s.docsNow()).some(k => k.startsWith('awayAsks/')), 'Skip for now folds the step and asks nobody');
    await unfold(s, 'away'); await clickIn(s, 'away', '[data-act="rosters:mkask"]');
    const facts = await s.page.$$eval('#modal .mk-fact', x => x.map(f => f.dataset.fact + ': ' + f.textContent));
    check(facts.length === 4 && /2 volunteers serving in (Welcome, Music|Music, Welcome)/.test(facts[0]) && /can’t sign in/.test(facts[0]) && /Aisha/.test(facts[0]) && /Messages/.test(facts[1]) && /is due on/.test(facts[2]) && /No\./.test(facts[3]),
      'before sending: who will be asked, how it arrives, the date replies are needed by, and whether a leader already asked');
    await s.page.click('#modal [data-act="rosters:mkaskgo"]'); await s.settle(); docs = await s.docsNow();
    const asks = Object.keys(docs).filter(k => k.startsWith('awayAsks/')).map(k => docs[k]);
    check(asks.length === 1 && !asks[0].teamId && asks[0].people.slice().sort().join() === 'p14,p19' && asks[0].from === '2031-01-01' && asks[0].to === '2031-01-31', 'the existing request is made: January, for the two who can sign in');
    check(Object.keys(docs).filter(k => k.startsWith('messages/') && docs[k].roster === 'awayask').length === 1, '…and sent in Messages');
    check((await steps(s)).find(x => x.id === 'away').state === 'done' && /has asked about days away/.test(await s.page.textContent(step('away'))), '…the step is ticked and says it was asked');
    await unfold(s, 'away'); await clickIn(s, 'away', '[data-act="rosters:mkask"]');
    check(/already asked about these dates/.test(await modal(s)) && !(await s.page.$('#modal [data-act="rosters:mkaskgo"]')), '…and it isn’t asked a second time');
    await close(s);

    await unfold(s, 'fill');
    check((await s.page.textContent(step('fill') + '.btn.soft')) === 'Start a draft for January 2031' && !(await s.page.$(step('fill') + 'a[href^="#/rosters/open"]')), 'Fill the roster leads to a draft first');
    await s.page.click(step('fill') + '.btn.soft'); await s.settle();
    check(await until(s, () => location.hash === '#/rosters' && !!document.querySelector('.matrix')) && (await s.docsNow())['rosterPeriods/2031-01'].state === 'draft', '…and opens the Roster tab on it');
    check(!!(await s.page.$('.mk-link a[href="#/rosters/make"]')), 'until the first roster is published the Roster tab links to Make a roster');
    check(/No services yet after/.test(await s.page.textContent('.ro-sum [data-line="nodates"]')), 'the open January has one Sunday only: the summary says so');
    await s.page.click('.mk-link a'); await s.page.waitForSelector('.mk-list'); await unfold(s, 'fill');
    check(await s.page.getAttribute(step('fill') + 'a.btn.soft', 'href') === '#/rosters/open/2031-01', 'with a draft open, Open the roster goes to it');
    await s.page.evaluate(() => Store.list('rosterPeriods').filter(p => p.state !== 'published').forEach(p => {
      for (let i = 1; i <= 31; i++) {   // every Sunday of every open month (the one started here, and any that opened by itself today)
        const d = new Date(p.id + '-01T00:00:00Z'); d.setUTCDate(i); const iso = d.toISOString().slice(0, 10);
        if (iso.slice(0, 7) === p.id && d.getUTCDay() === 0 && !Store.list('services').some(x => x.date === iso)) Store.put('services', { id: 'sun' + iso, date: iso, time: '09:00', name: 'Family service' });
      }
    })); await s.settle();   // …so it gets its Sundays
    await s.page.evaluate(() => Store.put('assignments', { serviceId: 'mk1', positionId: 'door', personId: 'p14', status: 'pending', source: 'manual' })); await s.settle();
    await s.go('rosters');   // away and back: Make a roster forgets which steps were opened while Services was next
    await open(s); await s.page.waitForSelector('.mk-step.gs-done[data-step="fill"]').catch(() => {});   // drawn again once the name is in
    check((await steps(s)).find(x => x.id === 'fill').state === 'done' && (await steps(s)).filter(x => x.open).map(x => x.id).join() === 'publish', 'a name in the draft: Fill is ticked, Check and publish is next');
    await clickIn(s, 'publish', '[data-act="rosters:monthready"]'); await s.settle(); await unfold(s, 'publish');
    await clickIn(s, 'publish', '[data-act="rosters:greenlight"]');
    check(/Check and publish/.test(await modal(s)) && !!(await s.page.$('#modal [data-act="rosters:publishgo"]')), 'Check and publish opens the check window');
    await s.page.click('#modal [data-act="rosters:publishgo"]'); await s.page.waitForSelector('#modal [data-act="rosters:pubcant"]'); await s.settle();
    await s.page.click('#modal [data-act="rosters:pubcant"]');
    check(await until(s, () => location.hash === '#/rosters' && !!document.querySelector('.matrix')), '…and the steps after publishing go to the roster');
    check(!(await s.page.$('.mk-link')), 'published: the Roster tab no longer links to Make a roster');
    await open(s, 'rosters/setup');
    check(!!(await s.page.$('.setup a[href="#/rosters/make"]')), '…it is under Set up');
    await open(s);
    check(/6 of 7 done/.test(await s.text()) && (await steps(s)).find(x => x.id === 'publish').state === 'done', '…and the page shows 6 of 7, with Who rosters still to confirm');
    await finish(s);

    /* the leaders roster */
    s = await session('linda.pillay@example.com', church('leaders', d => { d['awayAsks/qm'] = { from: '2031-01-01', to: '2031-01-31', people: ['p19'], free: [], away: [], fromId: 'p21', fromName: 'Thabo', teamId: 'music', createdAt: 'x' }; }));
    await open(s);
    check((await steps(s)).find(x => x.id === 'who').state === 'done', 'leaders roster every department: Who rosters is ticked');
    await unfold(s, 'away');
    check(!(await s.page.$(step('away') + '[data-act="rosters:mkask"]')) && /rostered by its leaders/.test(await s.page.textContent(step('away'))) && /Thabo has asked Music/.test(await s.page.textContent(step('away'))), '…no office-wide choice, and what a leader has asked is shown');
    await clickIn(s, 'away', '[data-act="rosters:mkaskone"]'); await s.page.click('#modal [data-act="rosters:mkaskdept"][data-t="music"]');
    check(/Thabo has asked Music/.test(await s.page.textContent('#modal [data-fact="asked"]')) && !(await s.page.$('#modal [data-act="rosters:mkaskgo"]')), 'a department its leader has asked isn’t asked again');
    await s.page.click('#modal [data-act="rosters:mkaskdept"][data-t="welcome"]'); await s.page.click('#modal [data-act="rosters:mkaskgo"]'); await s.settle(); docs = await s.docsNow();
    check(Object.keys(docs).some(k => k.startsWith('awayAsks/') && docs[k].teamId === 'welcome' && docs[k].people.join() === 'p14'), 'the other one can be asked');
    await finish(s);

    /* a mixed church */
    s = await session('sipho.dlamini@example.com', church('mixed', d => { d['awayAsks/qm'] = { from: '2031-01-01', to: '2031-01-31', people: ['p19'], free: [], away: [], fromId: 'p21', fromName: 'Thabo', teamId: 'music', createdAt: 'x' }; }));
    await open(s);
    await unfold(s, 'away'); await clickIn(s, 'away', '[data-act="rosters:mkask"]');
    check(/1 volunteer serving in Welcome/.test(await s.page.textContent('#modal [data-fact="who"]')) && /Thabo has asked Music/.test(await s.page.textContent('#modal [data-fact="asked"]')), 'a mixed church: the office asks its own department, and sees that Music’s leader already asked');
    await close(s);
    await finish(s);

    /* Prepare existing rosters, only where it applies; a coordinator where drafts aren't on yet */
    s = await session('linda.pillay@example.com', seedDocs());
    await open(s);
    check((await steps(s))[0].id === 'prepare' && (await steps(s))[0].open, 'a church that rostered before drafts: an Administrator sees Prepare existing rosters first');
    await clickIn(s, 'prepare', '[data-act="rosters:prepareask"]'); check(!!(await s.page.$('#modal #pp-n')), '…which opens its window');
    await finish(s);
    s = await session('sipho.dlamini@example.com', seedDocs()); await open(s);
    check((await steps(s)).length === 7 && (await steps(s))[0].id === 'services', 'a Roster coordinator there has no Prepare step');
    await finish(s);
    s = await session('sipho.dlamini@example.com', church('office', d => { delete d['rosterConfig/main']; })); await open(s); await unfold(s, 'fill');
    check(/Draft rosters aren’t on yet/.test(await s.page.textContent(step('fill'))) && !(await s.page.$(step('fill') + '.btn')), 'a new church where drafts aren’t on yet: no way to fill a live month from here');
    await finish(s);
    s = await session('tim.jacobs@example.com', church('office')); await s.go('rosters/make'); await s.page.waitForTimeout(300);
    check(!(await s.page.$('.mk-list')), 'a volunteer doesn’t get the page');
    await finish(s);

    /* 390px in English, isiXhosa and Sesotho */
    for (const lang of ['en', 'xh', 'st']) {
      s = await session('linda.pillay@example.com', church('mixed')); await s.page.setViewportSize({ width: 390, height: 844 }); await s.page.evaluate(l => I18n.set(l), lang);
      await open(s);
      await s.page.evaluate(() => document.querySelectorAll('.mk details').forEach(d => { d.open = true; }));
      const wide = sel => s.page.evaluate(q => Math.max(0, document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll(q)].map(e => Math.round(e.getBoundingClientRect().right - innerWidth))), sel);
      let over = await wide('.mk *');
      check(over <= 1, lang + ' at 390px: Make a roster fits' + (over > 1 ? ' (+' + over + ')' : ''));
      if (process.env.SHOTS) { await s.page.waitForTimeout(600); await s.page.screenshot({ path: process.env.SHOTS + '/make-' + lang + '.png', fullPage: true }); }
      await s.page.click('.mk [data-act="rosters:mkask"]'); over = await wide('#modal .dialog, #modal .dialog *');
      check(over <= 1, lang + ' at 390px: the window before asking fits' + (over > 1 ? ' (+' + over + ')' : ''));
      if (process.env.SHOTS) { await s.page.waitForTimeout(600); await s.page.screenshot({ path: process.env.SHOTS + '/make-ask-' + lang + '.png' }); }
      await finish(s);
    }
  }

  /* ---------- a reminder sent from the person's own phone (step 23): Send on WhatsApp for the church office, Share for a leader ---------- */
  console.log('Send on WhatsApp and Share:');
  {
    const seed = () => drafts(d => {
      d['rosterPeriods/2031-01'].state = 'published'; d['assignments/dTim'].state = 'published';
      // Tim leads Tech: Kavi and Sam's scheduled positions there are waiting for an answer
      [['wKavi', 'sound', 'p20', 'tech'], ['wSam', 'sound', 'p19', 'tech'], ['wClare', 'door', 'p15', 'welcome'], ['wThandi', 'door', 'p21', 'welcome']].forEach(([id, positionId, personId, teamId]) => {
        d['assignments/' + id] = { serviceId: 'svJan', positionId, personId, status: 'pending', state: 'published', teamId, periodId: '2031-01' };
      });
      d['people/p19'].mobile = '082 555 0199';                       // fits: 27825550199
      delete d['people/p20'].mobile;                                 // no number
      d['people/p15'].mobile = '555 0123';                           // no country code: WhatsApp can't use it
      d['people/p21'].mobile = '082 555 0121'; d['people/p21'].familyRole = 'child';
      d['people/p14'].mobile = '082 555 0114';
      d['serveOffers/oTech'].createdAt = '2030-12-01 09:00';   // a real record always has a date (the Store sets it); shown on the leader's page
    });
    const rows = s => s.page.$$eval('#modal .ro-rem .item', els => els.map(e => ({ name: e.querySelector('b').textContent, wa: (e.querySelector('a.ro-wa') || {}).href || '', share: (e.querySelector('[data-act="rosters:washare"]') || {}).dataset ? e.querySelector('[data-act="rosters:washare"]').dataset.id : '' })));
    const nameOf = (s, id) => s.page.evaluate(x => Hub.name(Store.get('people', x)), id);
    const others = (s, text) => s.page.evaluate(t => Store.list('people').filter(p => [p.firstName, p.lastName, p.preferredName].some(n => n && new RegExp('\\b' + n + '\\b').test(t.replace((Store.settings() || {}).churchName, '')))).map(p => p.id), text);
    const openOffice = async s => { await goJan(s); await s.page.click('.ro-sum [data-act="rosters:remind"]'); await s.page.waitForSelector('#modal .ro-rem'); };
    const over = s => s.page.evaluate(() => Math.max(document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll('#modal .dialog, #modal .dialog *')].map(e => Math.round(e.getBoundingClientRect().right - innerWidth))));
    const shot = async (s, name) => { if (process.env.SHOTS) { await s.page.waitForTimeout(600); await s.page.screenshot({ path: process.env.SHOTS + '/' + name + '.png' }); } };

    s = await session('linda.pillay@example.com', seed()); await openOffice(s);
    const before = await s.atRest(); let list = await rows(s);
    const of = async id => { const n = await nameOf(s, id); return list.find(r => r.name === n) || {}; };
    const sam = await of('p19'), url = new URL(sam.wa || 'http://none'), words = url.searchParams.get('text') || '';
    check(url.origin + url.pathname === 'https://wa.me/27825550199', 'the office: Send on WhatsApp beside someone with a cellphone number, addressed to it');
    const church = await s.page.evaluate(() => Store.settings().churchName), when = await s.page.evaluate(() => Hub.fmt('2031-01-05', true));
    check(words.includes(church) && words.includes(when + ', 09:30 – ') && words.includes(await s.page.evaluate(() => Store.get('positions', 'sound').name)) && /#\/me\/serve$/.test(words),
      '…with the church’s name, the day, time and position, and the app at Me → Serving');
    const link = words.slice(words.lastIndexOf('\n') + 1), named = await others(s, words);
    check(!named.length && !/p\d\d|svJan|wSam/.test(words) && !/\?(?!c=)/.test(link), '…nobody’s name and no id: ' + link);
    for (const [id, why] of [['p20', 'no number'], ['p15', 'a number with no country code'], ['p21', 'a child']]) { const r = await of(id); check(!!r.name && !r.wa, 'no button for ' + why); }
    check(!(await s.page.$('#modal [data-act="rosters:washare"]')) && (await s.page.textContent('#modal')).split('This opens WhatsApp on your phone. Church & Trellis does not send it.').length === 2, 'the line under the buttons says it once, and the office has no Share');
    await s.page.evaluate(() => document.querySelector('#modal').addEventListener('click', e => { if (e.target.closest('a.ro-wa')) e.preventDefault(); }));
    await s.page.click('#modal a.ro-wa'); await s.page.waitForTimeout(200);
    check((await s.atRest()) === before, 'opening WhatsApp records nothing: nobody is marked as reminded');
    await finish(s);

    // A Roster coordinator whose church doesn't show them cellphone numbers: the phone holds them, and there is still no button
    const hidden = seed(); hidden['settings/church'].seeOthers = Object.assign({}, hidden['settings/church'].seeOthers, { rosters: [] });
    s = await session('sipho.dlamini@example.com', hidden); await openOffice(s);
    check((await rows(s)).length > 0 && !(await s.page.$('#modal a.ro-wa')), 'no button where People doesn’t show this person the number');
    await finish(s);

    s = await session('tim.jacobs@example.com', seed()); await s.go('rosters/team'); await s.page.waitForSelector('[data-act="rosters:lunanswered"]');
    check(/2 people haven’t answered/.test(await s.page.textContent('.ro-month [data-line="unanswered"]')), 'a leader: how many of their department haven’t answered');
    await s.page.evaluate(() => { window.__shared = []; Object.defineProperty(navigator, 'share', { configurable: true, value: d => { window.__shared.push(d); return Promise.resolve(); } }); });
    await s.page.click('[data-act="rosters:lunanswered"]'); await s.page.waitForSelector('#modal .ro-rem');
    const lead = await s.atRest(); list = await rows(s);
    check(list.length === 2 && list.every(r => r.share && !r.wa) && !/wa\.me|tel:|555 ?0/.test(await s.page.innerHTML('#modal')), '…Share for each, and no number anywhere');
    check((await s.page.textContent('#modal')).includes('This opens your phone’s share window. Church & Trellis does not send it.'), '…and says what Share does');
    await s.page.click('#modal [data-act="rosters:washare"][data-id="p20"]');
    let sent = await s.page.evaluate(() => window.__shared);
    check(sent.length === 1 && Object.keys(sent[0]).join() === 'text' && sent[0].text.includes(await s.page.evaluate(() => Store.settings().churchName)) && sent[0].text.includes('09:30 – ') && /#\/me\/serve$/.test(sent[0].text) && !(await others(s, sent[0].text)).length && !/p\d\d|svJan|wKavi/.test(sent[0].text),
      '…the same words through the phone’s share window, with no name and no id');
    // No share window: the words are copied, and it says so
    await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
    await s.page.evaluate(() => { Object.defineProperty(navigator, 'share', { configurable: true, value: undefined }); Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: t => { window.__copied = t; return Promise.resolve(); } } }); });
    await s.page.click('[data-act="rosters:lunanswered"]'); await s.page.waitForSelector('#modal .ro-rem');
    check((await s.page.textContent('#modal')).includes('This copies the words for you to paste.'), 'without a share window it says the words are copied');
    await s.page.click('#modal [data-act="rosters:washare"][data-id="p20"]'); await s.page.waitForSelector('text=Copied. Paste it into WhatsApp.');
    check((await s.page.evaluate(() => window.__copied)) === sent[0].text, '…and they are');
    check((await s.atRest()) === lead, 'sharing records nothing');
    await finish(s);

    // The words in each language, and both windows at 390px
    for (const lang of ['en', 'af', 'zu', 'xh', 'st']) {
      s = await session('linda.pillay@example.com', seed()); await s.page.setViewportSize({ width: 390, height: 844 }); await s.page.evaluate(l => I18n.set(l), lang); await openOffice(s);
      const got = new URL(await s.page.getAttribute('#modal a.ro-wa', 'href')).searchParams.get('text');
      const want = await s.page.evaluate(() => [I18n.t('{church}: this is a reminder. You haven’t answered yet about serving:', { church: Store.settings().churchName }), I18n.t('Please answer here:')]);
      check(got.startsWith(want[0]) && got.includes(want[1]) && (lang === 'en' || !/reminder|Please answer/.test(got)), lang + ': the words are in the sender’s language');
      let wide = await over(s); check(wide <= 1, lang + ' at 390px: the office’s window fits' + (wide > 1 ? ' (+' + wide + ')' : '')); await shot(s, 'office-' + lang);
      await finish(s);
      s = await session('tim.jacobs@example.com', seed()); await s.page.setViewportSize({ width: 390, height: 844 }); await s.page.evaluate(l => I18n.set(l), lang);
      await s.go('rosters/team'); await s.page.waitForSelector('[data-act="rosters:lunanswered"]');
      if (process.env.SHOTS) await s.page.evaluate(() => document.querySelector('[data-line="unanswered"]').scrollIntoView({ block: 'center' }));
      await shot(s, 'leader-page-' + lang);
      await s.page.click('[data-act="rosters:lunanswered"]'); await s.page.waitForSelector('#modal .ro-rem');
      wide = await over(s); check(wide <= 1, lang + ' at 390px: a leader’s window fits' + (wide > 1 ? ' (+' + wide + ')' : '')); await shot(s, 'leader-' + lang);
      await finish(s);
    }
  }
};
