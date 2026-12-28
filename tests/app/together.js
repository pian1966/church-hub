/* Church & Trellis – browser test, part: serving together, Keep apart and private requests (step S2;
 * docs/architecture/handover/serving-together-privacy-design.md 8). Keep apart groups move once to the church office's own list, and nobody
 * else's phone or screen has any sign of one; the office still sees a clash before publishing; who asked for a serving group, leaving one,
 * and a private request are the Store's; and the screens of step S4 (the note, Leave this group, the private request, the office's card).
 * Who may do what in the database is tested in tests/rules-rostering.mjs. One part of tests/app.test.js: node tests/app.test.js (or PARTS=together). */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session, browser, BASE } = ctx;
  console.log('Serving together, Keep apart and private requests:');
  const SIGN = /Kept apart|Keep apart|kept apart|mustn’t serve|Megan & David|One stays with the baby|SECRET/;
  const wait = async (s, fn, arg) => { for (let i = 0; i < 80; i++) { if (await s.page.evaluate(fn, arg)) return true; await s.page.waitForTimeout(50); } return false; };
  const keys = (d, start) => Object.keys(d).filter(k => k.startsWith(start));
  const audits = d => keys(d, 'audit/').map(k => d[k]);
  const hist = (id, rid, before, after, by) => ({ id, c: 'groups', rid, at: '2026-12-01 09:00', by: by || 'p01', byName: 'Linda Pillay', kind: before ? 'edit' : 'add', before, after, fields: before ? ['note'] : [] });
  const OLD = { kind: 'apart', strength: 'must', name: 'Megan & David Smith', memberIds: ['p17', 'p18'], note: 'One stays with the baby.', createdAt: '2026-10-01 09:00', updatedAt: '2026-10-01 09:00' };
  /** The church as it was before this step: Keep apart groups still in groups, with their earlier versions; no list of who the church office is. */
  const before = (more) => {
    const d = seedDocs(); keys(d, 'apart/').forEach(k => delete d[k]); delete d['settings/church'].rosterOffice;
    d['groups/g4'] = JSON.parse(JSON.stringify(OLD)); d['groups/g5'] = Object.assign({}, OLD, { name: 'SECRET pair', memberIds: ['p14', 'p15'], note: 'SECRET' });
    Object.assign(d, { 'history/h1': hist('h1', 'g4', null, OLD), 'history/h2': hist('h2', 'g4', { note: '' }, { note: 'x' }), 'history/h3': hist('h3', 'gone1', Object.assign({}, OLD), Object.assign({}, OLD, { note: 'y' })),
      'history/h4': hist('h4', 'g3', null, { kind: 'together', name: 'Sam & Kavi', memberIds: ['p19', 'p20'] }) });
    if (more) more(d); return d;
  };

  /* ---------- before the move: the people in one, a Pastor and Children's ministry hold nothing of it ---------- */
  let s = await session('megan.smith@example.com', before()), docs, t;
  check(await s.page.evaluate(() => !Store.list('groups').some(g => g.kind === 'apart') && !Store.get('groups', 'g4') && !Store.find('groups', g => g.id === 'g4').length && !Store.list('apart').length), 'a volunteer in a Keep apart group from before the move: their phone’s lists do not hold it');
  for (const r of ['rosters/together', 'me/serve', 'people/p/p17', 'rosters', 'rosters/mine', 'home']) { await s.go(r); await s.page.waitForTimeout(150); t = await s.text(); if (SIGN.test(t)) break; }
  check(!SIGN.test(t), 'no sign of it on Serving together, Me, their own page, Rosters or Home');
  check(await s.page.evaluate(() => { try { Store.put('groups', { kind: 'apart', name: 'x', memberIds: ['p17', 'p18'] }); return false; } catch (e) { return /church office/.test(e.message); } }) && !keys(await s.docsNow(), 'apart/').length, 'a volunteer can’t make one: refused before it is sent, with the reason');
  await finish(s);
  for (const [who, email] of [['a Pastor without the roster tick', 'thandi.mokoena@example.com'], ['Children’s ministry', 'grace.ndlovu@example.com']]) {
    s = await session(email, before()); await s.page.waitForTimeout(1200);
    check(await s.page.evaluate(() => Store.list('groups').length > 2 && !Store.list('groups').some(g => g.kind === 'apart')) && !!(await s.docsNow())['groups/g4'], who + ': every together group and team, and no Keep apart group (nor do they move one)');
    await finish(s);
  }

  /* ---------- the move: once, one write for each, by the first of the church office to open the app ---------- */
  s = await session('sipho.dlamini@example.com', before());
  check(await s.page.evaluate(() => Store.list('groups').filter(g => g.kind === 'apart').length === 2), 'a Roster coordinator sees both groups at once, before they have moved');
  await wait(s, () => !!window.__fake.docs['apart/g4'] && !!window.__fake.docs['apart/g5']); await s.settle(); docs = await s.docsNow();
  check(docs['apart/g4'].name === OLD.name && docs['apart/g4'].note === OLD.note && docs['apart/g4'].memberIds.join() === 'p17,p18' && docs['apart/g4'].createdAt === OLD.createdAt && !docs['groups/g4'] && !docs['groups/g5'], 'the groups move to the church office’s own list with the same id, and are gone from the old place');
  let writes = await s.page.evaluate(() => window.__fake.writes.map(w => w.join('|')));
  check(writes.includes('apart/g4|delete groups/g4|gone/groups~g4') && writes.includes('apart/g5|delete groups/g5|gone/groups~g5') && docs['gone/groups~g4'].id === 'g4', 'one write for each: the copy, the delete and the note that tells other phones');
  check(await s.page.evaluate(() => { const l = Store.list('groups').filter(g => g.kind === 'apart'); return l.length === 2 && l.every(g => g.strength === 'must') && Store.get('groups', 'g4').name === 'Megan & David Smith' && !Store.list('groups').some((g, i, a) => a.findIndex(x => x.id === g.id) !== i); }), 'the office’s screens and engine still get them in today’s shape, each once');
  const again = await s.page.evaluate(() => { const n = window.__fake.writes.length; return Store.moveApart().then(m => [m, window.__fake.writes.length - n]); });
  check(again.join() === '0,0' && !!docs['history/h1'], 'running it again changes nothing (a coordinator can’t delete earlier versions: an Administrator’s app does)');
  const moved = await s.docsNow(); await finish(s);

  // A phone that still shows the old copy of a group that has moved, and has been changed since, never puts the old one back
  s = await session('sipho.dlamini@example.com', Object.assign({}, before(), { 'apart/g4': Object.assign({}, OLD, { note: 'Newer' }) }));
  await s.page.evaluate(() => { delete window.__fake.docs['groups/g4']; }); await wait(s, () => !!window.__fake.docs['apart/g5']); await s.settle(); docs = await s.docsNow();
  check(docs['apart/g4'].note === 'Newer' && await s.page.evaluate(() => Store.get('groups', 'g4').note === 'Newer' && Store.list('groups').filter(g => g.id === 'g4').length === 1), 'one another phone moved meanwhile is left as the database has it');
  await finish(s);

  // The Architect's read (step S3): someone in a group that has not moved yet knows its id, and the rules can't tell a private request sent
  // to that id from any other. It must not hide the group from the church office, nor keep it from moving: the group is written over it
  s = await session('sipho.dlamini@example.com', before(d => { d['apart/g4'] = { personId: 'p17', otherId: 'p18', note: '', createdAt: '2026-12-22 09:00' }; }));
  check(await s.page.evaluate(() => Store.list('groups').filter(g => g.kind === 'apart').length === 2 && (Store.get('groups', 'g4') || {}).name === 'Megan & David Smith'), 'a private request sent to the id of a group that has not moved yet does not hide the group from the church office');
  await wait(s, () => !!(window.__fake.docs['apart/g4'] || {}).memberIds && !!window.__fake.docs['apart/g5']); await s.settle(); docs = await s.docsNow();
  check(docs['apart/g4'].kind === 'apart' && docs['apart/g4'].memberIds.join() === 'p17,p18' && docs['apart/g4'].otherId === undefined && !docs['groups/g4']
    && await s.page.evaluate(() => Store.list('groups').filter(g => g.id === 'g4').length === 1 && Store.get('groups', 'g4').kind === 'apart' && !Store.apartAsks().length), '…nor does it stop the move: the group is written over it');
  await finish(s);

  // The Administrator's app: the earlier versions go (g4's, both; also of a Keep apart group deleted before), and who the church office is
  s = await session('linda.pillay@example.com', Object.assign({}, moved, { 'roles/thandi.mokoena@example.com': moved['roles/thandi.mokoena@example.com'] }));
  await wait(s, () => !window.__fake.docs['history/h1'] && !window.__fake.docs['history/h2'] && !!window.__fake.docs['settings/church'].rosterOffice); await s.settle(); docs = await s.docsNow();
  check(!docs['history/h1'] && !docs['history/h2'] && !docs['history/h3'] && !!docs['history/h4'], 'an Administrator’s app deletes the earlier versions of Keep apart groups, and only those');
  check(docs['settings/church'].rosterOffice.join() === 'p01,p05', 'who is the church office is kept in Settings: Administrators and Roster coordinators');
  await s.page.evaluate(() => { Store.setSettings({ pastorCan: ['rosters'] }); Store.syncPastors(); }); await s.settle(); docs = await s.docsNow();
  check(docs['settings/church'].rosterOffice.join() === 'p01,p02,p03,p05' && docs['settings/church'].rosterTeam.join() === 'p01,p05', '…and Pastors once they have the roster tick; who hears that someone can’t make it does not change');

  /* ---------- the office changes and deletes one through today's window; the log names nobody; no version, no note for other phones ---------- */
  await s.go('rosters/together'); await s.page.click('[data-act="rosters:group"][data-id="g5"]'); await s.page.fill('#gr-note', 'Changed note'); await s.page.click('[data-act="rosters:savegroup"]'); await s.settle(); docs = await s.docsNow();
  check(docs['apart/g5'].note === 'Changed note' && !docs['groups/g5'] && docs['apart/g5'].strength === undefined, 'changing one through the window saves it in the office’s list');
  await s.page.click('[data-act="rosters:group"][data-id="g5"]'); await s.page.click('[data-act="rosters:delgroup"]'); await s.page.click('[data-act="rosters:delgroup"]'); await s.settle(); docs = await s.docsNow();
  check(!docs['apart/g5'] && !docs['gone/apart~g5'], 'deleting one through the window deletes it there');
  let log = audits(docs).map(a => a.action);
  check(log.includes('Changed a keep-apart group') && log.includes('Removed a keep-apart group') && !audits(docs).some(a => /SECRET|Changed note|g5/.test(a.action + a.target)), 'the log says a keep-apart group was changed and removed, and names nobody');
  check(!keys(docs, 'history/').some(k => docs[k].rid === 'g5'), 'no version of it is kept');
  await finish(s);

  /* ---------- a department's list: the office's app writes it again without the Keep apart group; the leader never reads "kept apart" ---------- */
  const TECH = [{ id: 'p17', n: 'Megan S.' }, { id: 'p18', n: 'David S.' }, { id: 'p14', n: 'Tim J.' }];
  const roster = (d) => {
    keys(d, 'assignments/').forEach(k => { d[k].state = 'published'; });
    Object.assign(d, { 'rosterConfig/main': { draftsOn: true }, 'rosterPeriods/2031-01': { state: 'draft', teams: {} }, 'services/svJan': { date: '2031-01-05', time: '09:30', name: 'Morning service' },
      'assignments/dMeg': { serviceId: 'svJan', positionId: 'sound', personId: 'p17', status: 'pending', state: 'draft', teamId: 'tech', periodId: '2031-01' } });
    d['positions/sound'] = Object.assign({}, d['positions/sound'], { needed: 2 });
    ['p17', 'p18', 'p14'].forEach(id => ['sound'].forEach(p => { d['skills/' + id + '_' + p] = { personId: id, positionId: p, frequency: 'weekly', times: [] }; }));
    d['teams/tech'] = Object.assign({}, d['teams/tech'], { leaderIds: ['p14'], rosteredBy: 'leaders' }); d['rosterConfig/leaders'] = { by: { tech: 'p14' }, lastTeam: 'tech' };
    d['teamPools/tech'] = { people: TECH, ids: ['p14', 'p17', 'p18'], skills: ['p14', 'p17', 'p18'].map(id => ({ personId: id, positionId: 'sound', frequency: 'weekly', times: [] })), away: [], groups: [{ id: 'g4', kind: 'apart', strength: 'must', name: '', memberIds: ['p17', 'p18'] }] };
    return d;
  };
  const leaderSees = async (d, what) => {
    s = await session('tim.jacobs@example.com', d); await s.go('rosters'); await s.page.waitForSelector('.ro-month');
    check(await s.page.evaluate(() => Store.list('teamPools').every(p => (p.groups || []).every(g => g.kind !== 'apart')) && !Store.list('groups').some(g => g.kind === 'apart')), what + ': no Keep apart group in the department’s list on their phone');
    for (let i = 0; i < 90 && !/January 2031/.test(await s.page.textContent('.ro-month')); i++) { await s.page.click('[data-act="rosters:lmonth"][data-d="1"]'); await s.settle(); }
    const cands = await s.page.evaluate(() => RosterCore.candidates(RosterCore.fromPool(Store.get('teamPools', 'tech'), { positions: Store.list('positions'), services: Store.list('services'), assignments: Store.list('assignments'), groups: Store.list('groups'), specialSlots: [], noCommunion: [] }), Store.get('services', 'svJan'), 'sound', {}).map(c => c.personId + ':' + c.level + ':' + (c.why || '')).join('|'));
    check(/p18:green/.test(cands) && !SIGN.test(cands) && !SIGN.test(await s.text()), what + ': the other person is simply free, and nothing on the page says “kept apart”');
    await s.page.click('.lsvc .chip.gap[data-s="svJan"][data-p="sound"]'); await s.page.waitForSelector('#modal .cand'); t = await s.page.textContent('#modal');
    check(/David S/.test(t) && !SIGN.test(t), what + ': nor does their list of who could serve, with the other person in it');
    await finish(s);
  };
  await leaderSees(roster(seedDocs()), 'a department’s leader, with a list written before this step');
  s = await session('linda.pillay@example.com', roster(seedDocs())); await s.go('rosters'); await s.page.waitForSelector('#ro-date');
  await wait(s, () => (window.__fake.docs['teamPools/tech'].groups || []).length === 0); await s.settle(); docs = await s.docsNow();
  check(!JSON.stringify(docs['teamPools/tech']).includes('apart') && docs['teamPools/tech'].ids.includes('p17') && docs['teamPools/tech'].ids.includes('p18'), 'the office’s app writes the department’s list again by itself, without the Keep apart group');
  await finish(s); docs['assignments/dDav'] = Object.assign({}, docs['assignments/dMeg'], { personId: 'p18' });
  const clash = docs; { const d = Object.assign({}, clash); delete d['assignments/dDav']; await leaderSees(d, 'a department’s leader, with today’s list'); }
  s = await session('linda.pillay@example.com', clash); await s.go('rosters'); await s.page.waitForSelector('#ro-date');
  await s.page.evaluate(() => { const i = document.getElementById('ro-date'); i.value = '2031-01-05'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await s.settle();
  check(/Megan Smith & David Smith are both serving, but should be kept apart/.test(await s.text()), 'the church office, before publishing: the clash is on the list of things to check');
  await finish(s);

  /* ---------- who asked, and today's window for a volunteer ---------- */
  const together = (d) => { d['groups/gThree'] = { kind: 'together', name: 'Three friends', strength: 'prefer', memberIds: ['p15', 'p14', 'p19'], note: '', byId: 'p15', byName: 'Clare Jacobs', askedAt: '2026-12-20', createdAt: 'x', updatedAt: 'x' };
    d['groups/gPair'] = { kind: 'together', name: 'A pair', strength: 'must', memberIds: ['p14', 'p20'], note: '', byId: 'p20', byName: 'Kavi Govender', askedAt: '2026-12-20', createdAt: 'x', updatedAt: 'x' }; return d; };
  s = await session('tim.jacobs@example.com', together(seedDocs()));
  await s.go('rosters/together'); await s.page.click('[data-act="rosters:group"][data-kind="together"]'); await s.page.check('.gr-m[value="p15"]'); await s.page.fill('#gr-name', 'Tim and Clare'); await s.page.click('[data-act="rosters:savegroup"]'); await s.settle(); docs = await s.docsNow();
  const mine = keys(docs, 'groups/').filter(k => docs[k].name === 'Tim and Clare')[0], today = await s.page.evaluate(() => RosterCore.churchDay(Date.now()));
  check(!!mine && docs[mine].byId === 'p14' && docs[mine].byName === 'Tim Jacobs' && docs[mine].askedAt === today && docs[mine].kind === 'together', '“Ask to serve with someone” saves as before, and says who asked and when');
  const may = await s.page.evaluate(id => [id, 'gThree', 'g2', 'g1'].map(x => Store.groupMay(x)), mine.slice(7));
  check(may[0].change && may[0].remove && may[0].asker.me && may[0].asker.name === 'Tim Jacobs' && may[0].askedAt === today && !may[0].why, 'a screen can ask: their own group – they may change it');
  check(!may[1].change && !may[1].remove && may[1].leave && may[1].asker.name === 'Clare Jacobs' && !may[1].asker.me && /Only the person who asked/.test(may[1].why), '…one someone else asked for – only leave it, and why');
  check(!may[2].change && may[2].leave && may[2].asker === null && may[2].remove && !may[3].leave && !may[3].change, '…one from before who asked was kept – leave it; one they are not in – nothing');
  await s.page.evaluate(id => { Store.put('groups', Object.assign({}, Store.get('groups', id), { strength: 'must', byId: 'p15', byName: 'Someone else', askedAt: '2020-01-01' })); }, mine.slice(7)); await s.settle(); docs = await s.docsNow();
  check(docs[mine].strength === 'must' && docs[mine].byId === 'p14' && docs[mine].byName === 'Tim Jacobs' && docs[mine].askedAt === today, 'a change by the asker keeps who asked and when, whatever the screen sends');
  const no = await s.page.evaluate(id => { const go = f => { try { f(); return ''; } catch (e) { return e.message; } }; const c = o => Object.assign({}, Store.get('groups', id), o);
    return [go(() => Store.put('groups', c({ memberIds: ['p15', 'p19'] }))), go(() => Store.put('groups', c({ memberIds: ['p14'].concat(Array.from({ length: 12 }, (_, i) => 'x' + i)) }))), go(() => Store.put('groups', { kind: 'together', name: 'Not me', memberIds: ['p15', 'p19'] })), go(() => Store.remove('groups', 'gThree'))]; }, mine.slice(7));
  check(/you stay in it/.test(no[0]) && /at most 12/.test(no[1]) && /you are in yourself/.test(no[2]) && /Only the person who asked/.test(no[3]), 'what the rules would refuse is refused first, each with its reason');
  // The window opened for a group someone else asked for (no button leads there): nothing is saved, the window stays, and this phone's copy is as it was
  await s.go('rosters/together'); await s.page.waitForSelector('[data-act="rosters:tgleave"][data-id="gThree"]');
  check(!(await s.page.$('[data-act="rosters:group"][data-id="gThree"]')), 'someone else’s group has no Edit for a volunteer');
  await s.page.evaluate(() => { const b = document.createElement('button'); b.setAttribute('data-act', 'rosters:group'); b.setAttribute('data-id', 'gThree'); document.querySelector('main').appendChild(b); b.click(); }); await s.page.fill('#gr-name', 'Mine now'); await s.page.click('[data-act="rosters:savegroup"]'); await s.page.waitForTimeout(200);
  check(!!(await s.page.$('#gr-id')) && /Only the person who asked/.test(await s.page.textContent('#toast')) && (await s.docsNow())['groups/gThree'].name === 'Three friends' && await s.page.evaluate(() => Store.get('groups', 'gThree').name === 'Three friends'), 'a change to someone else’s group: the reason is shown, the window stays open, and nothing changed');
  check(s.errs.length === 1 && /Only the person who asked/.test(s.errs[0]), '…stopped before “Saved” could be said'); s.errs.length = 0;
  await s.page.click('#modal [data-act="hub:close"]');

  /* ---------- leaving ---------- */
  let r = await s.page.evaluate(() => Store.leaveGroup('gThree')); await s.settle(); docs = await s.docsNow();
  check(r.gone === false && docs['groups/gThree'].memberIds.join() === 'p15,p19' && docs['groups/gThree'].byId === 'p15' && docs['groups/gThree'].name === 'Three friends' && !(await s.page.evaluate(() => !!Store.get('groups', 'gThree') && Store.get('groups', 'gThree').memberIds.includes('p14'))), 'leaving a group of three: only they are taken out');
  r = await s.page.evaluate(() => Store.leaveGroup('gPair')); await s.settle(); docs = await s.docsNow();
  check(r.gone === true && !docs['groups/gPair'] && !!docs['gone/groups~gPair'] && !(await s.page.evaluate(() => Store.get('groups', 'gPair'))), 'leaving a group of two: the group goes, with the note for other phones');
  r = await s.page.evaluate(() => Store.leaveGroup('g2')); await s.settle(); docs = await s.docsNow();
  check(r.gone === true && !docs['groups/g2'], 'a group from before who asked was kept can be left too');
  check(await s.page.evaluate(() => Promise.all(['g1', 'gbanda', 'none'].map(id => Store.leaveGroup(id).then(() => 'left', e => e.message))).then(l => l.every(m => m === 'You are not in this group.'))), 'not a group they are not in, nor a team');
  check(!keys(docs, 'messages/').some(k => /leav|left/i.test(docs[k].body || '')) && audits(docs).filter(a => a.action === 'Left a serving group').length === 3, 'nobody is sent a message; the log says a group was left, without a name');

  /* ---------- a private request ---------- */
  const ask = (id, note) => s.page.evaluate(([i, n]) => Store.askApart(i, n).then(x => 'sent ' + x, e => e.code + ': ' + e.message), [id, note]);
  const count = async () => keys(await s.docsNow(), 'apart/').filter(k => !/g4$|demorequestone$/.test(k)), logs = audits(docs).length;
  check(/^self: /.test(await ask('p14')) && /^nobody: /.test(await ask('')) && /^office: This person is part of the church office/.test(await ask('p05')) && /^office: /.test(await ask('p01')) && !(await count()).length, 'a private request is refused for themselves, for nobody, and for someone in the church office (who would read it)');
  await s.page.evaluate(() => { Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false }); });
  const off = await ask('p19', 'SECRET offline');
  check(/^offline: /.test(off) && !(await s.page.evaluate(() => JSON.stringify(Object.assign({}, localStorage)))).includes('SECRET'), 'offline it is refused, and nothing is kept on the device or on the list of things that wait');
  check(await s.page.evaluate(() => { try { return Store.leaveGroup('g1').then(() => false, () => true); } catch (e) { return false; } }), '…and leaving a group does not wait offline either');
  await s.page.evaluate(() => { delete navigator.onLine; });
  check((await ask('p19', '  SECRET reason ' + 'x'.repeat(400))) === 'sent true', 'sent while online'); await s.settle();
  const sent = await count(); docs = await s.docsNow();
  const rq = docs[sent[0]];
  check(sent.length === 1 && Object.keys(rq).sort().join() === 'createdAt,note,otherId,personId' && rq.personId === 'p14' && rq.otherId === 'p19' && rq.note.startsWith('SECRET reason x') && rq.note.length === 300 && !/p14|p19/.test(sent[0]) && sent[0].length === 26, 'one record with only the four things a request may hold, its reason at most 300 characters, and an id that says nothing');
  const left = await s.page.evaluate(() => ({ list: Store.list('apart').length + Store.apartAsks().length + (Store.get('apart', 'x') ? 1 : 0), kept: JSON.stringify(Object.assign({}, localStorage)) + JSON.stringify(Store.exportAll()) }));
  check(left.list === 0 && !/SECRET/.test(left.kept) && audits(docs).length === logs, 'nothing about it stays on the sender’s phone, and nothing is in the log');
  for (const r1 of ['me/serve', 'rosters/together', 'home', 'messages', 'people/p/p14']) { await s.go(r1); await s.page.waitForTimeout(80); t = await s.text(); if (/SECRET|rivate request/.test(t)) break; }
  check(!/SECRET|rivate request/.test(t), '…nor on any of their screens');
  const asked = await s.docsNow(); await finish(s);

  /* ---------- someone who shares a sign-in with the church office could read it too (step S2b) ---------- */
  // Sam (p19) signs in with the Administrator's address, Kavi (p20) with the Roster coordinator's, Bongani (p26) with that of a Pastor who has
  // the roster tick; Megan (p17) lives with the Administrator and has a sign-in of her own
  const pairs = [['p01', 'p19'], ['p05', 'p20'], ['p03', 'p26']], couple = seedDocs(), role0 = id => couple['people/' + id].appRole, mail = id => couple['people/' + id].email.toLowerCase();
  couple['settings/church'].pastorCan = ['rosters']; keys(couple, 'roles/').forEach(k => { if (couple[k].role === 'pastor') couple[k].can = ['rosters']; });
  pairs.forEach(([a, b]) => { delete couple['roles/' + mail(b)]; Object.assign(couple['people/' + b], { email: couple['people/' + a].email, appRole: 'member' });
    couple['roles/' + mail(a)] = Object.assign({}, couple['roles/' + mail(a)], { roles: [role0(a), 'member'], also: [b], people: { [a]: { role: role0(a), name: a }, [b]: { role: 'member', name: b } } }); });
  couple['people/p17'].familyId = couple['people/p01'].familyId;
  delete couple['settings/church'].rosterOfficeShares; delete couple['settings/church'].rosterOffice;
  // Asked for by someone who only shares the sign-in: once in the group, once no longer
  couple['groups/gSam'] = { kind: 'together', name: 'Sam asks', strength: 'must', memberIds: ['p19', 'p14'], note: '', byId: 'p19', byName: 'Sam Peters', askedAt: today, createdAt: 'x', updatedAt: 'x' };
  couple['groups/gLeft'] = Object.assign({}, couple['groups/gSam'], { name: 'Sam left', memberIds: ['p14', 'p21'] });
  // Before an Administrator's app has kept the lists: nobody can be checked, so nobody is let through
  const made0 = docs => keys(docs, 'apart/').filter(k => docs[k].personId === 'p14').length;
  s = await session('tim.jacobs@example.com', couple);
  const early = [await ask('p17', 'SECRET early'), await ask('p19', 'SECRET early')];
  check(early.every(x => /^unsure: This phone can’t check yet/.test(x)) && await s.page.evaluate(() => Store.seesApartAsk('p17').sees === null) && !made0(await s.docsNow()), 'until the lists have arrived on this phone a request is refused, kindly, and nothing is written');
  await finish(s);
  const admin = async (d) => { s = await session('linda.pillay@example.com', d); if (await s.page.$('[data-act="hub:choose"][data-id="p01"]')) await s.page.click('[data-act="hub:choose"][data-id="p01"]'); await s.page.waitForSelector('.app'); await s.settle(); };
  const listWrites = () => s.page.evaluate(() => window.__fake.writes.map(w => w.join('|')).filter(w => /settings\/church/.test(w)).length);
  await admin(couple); await wait(s, () => !!window.__fake.docs['settings/church'].rosterOfficeShares); await s.settle(); docs = await s.docsNow();
  check(docs['settings/church'].rosterOffice.join() === 'p01,p02,p03,p05' && docs['settings/church'].rosterOfficeShares.join() === 'p19,p20,p26' && await listWrites() === 1, 'an Administrator’s app keeps who shares a sign-in with the church office in a list of their own, in one write with who the office is');
  const lists = docs; await finish(s);
  await admin(lists); await s.page.waitForTimeout(2600); await s.settle();
  check(await listWrites() === 0, '…and writes nothing when nothing has changed');
  await finish(s);
  s = await session('tim.jacobs@example.com', lists);
  for (const [i, who, name] of [['p19', 'an Administrator', 'Sam Peters'], ['p20', 'a Roster coordinator', 'Kavi Govender'], ['p26', 'a Pastor with the roster tick', 'Bongani Mthembu']]) {
    const said = await ask(i, 'SECRET shared');
    check(said === 'office: ' + name + ' shares a sign-in with someone in the church office and could see this request. Please speak to a pastor instead.' && !made0(await s.docsNow()), 'sharing a sign-in with ' + who + ': refused, with a reason that is true, and nothing is written: ' + said);
  }
  check(/^office: This person is part of the church office/.test(await ask('p03')), 'the church office itself is refused as before');
  check((await ask('p17')) === 'sent true' && made0(await s.docsNow()) === 1, 'someone in the Administrator’s household with a sign-in of their own can be named');
  const sees = await s.page.evaluate(() => ['p19', 'p05', 'p17'].map(id => Store.seesApartAsk(id)).concat(Store.seesApartAsk('p05', 'Sipho Dlamini')));
  check(sees[0].sees === true && sees[0].shares && sees[1].sees === true && !sees[1].shares && /^This person is part of the church office/.test(sees[1].why) && /^Sipho Dlamini is part of the church office/.test(sees[3].why) && sees[2].sees === false && !sees[2].why, 'a screen can ask first: would this person see it, and the sentence to show');
  check(await s.page.evaluate(() => !Store.groupMay('gSam').office && !Store.groupMay('gLeft').office && Store.groupMay('gSam').asker.name === 'Sam Peters' && !Store.rosterOfficeIds().includes('p19')), 'a group asked for by someone who only shares the sign-in was not set up by the church office');
  await wait(s, () => { Store.put('blockouts', { personId: 'p14', from: '2031-02-01', to: '2031-02-01' }); return Store.list('messages').some(m => m.about === 'together'); });
  const told = await s.page.evaluate(() => Store.list('messages').filter(m => m.about === 'together').map(m => m.body));
  check(told.length === 1 && /^Sam Peters asked to serve at the same service as you/.test(told[0]), '…and the note says who asked, never “The church office”: ' + told.join(' / '));
  await finish(s);
  // Kavi gets an email address of their own: the list follows, in one write
  await admin(lists);
  await s.page.evaluate(() => { Store.put('people', Object.assign({}, Store.get('people', 'p20'), { email: 'kavi.own@example.com' })); }); await s.settle(); docs = await s.docsNow();
  check(docs['settings/church'].rosterOfficeShares.join() === 'p19,p26' && await listWrites() === 1, 'when they no longer share a sign-in, the list follows');
  await finish(s);
  s = await session('tim.jacobs@example.com', docs);
  check((await ask('p20')) === 'sent true', '…and they can be named');
  await finish(s);

  /* ---------- the church office answers ---------- */
  for (const [who, email] of [['the person named', 'sam.peters@example.com'], ['a Pastor without the roster tick', 'thandi.mokoena@example.com']]) {
    s = await session(email, asked); await s.page.waitForTimeout(200);
    check(await s.page.evaluate(() => !Store.apartAsks().length && !Store.list('apart').length && !JSON.stringify(Store.exportAll()).includes('SECRET')) && await s.page.evaluate(() => Store.answerApart('demorequestone', true).then(() => false, () => true)), who + ' has nothing of it, and can’t answer one');
    await finish(s);
  }
  s = await session('sipho.dlamini@example.com', asked); await s.page.waitForTimeout(200);
  let asks = await s.page.evaluate(() => Store.apartAsks());
  check(asks.length === 2 && asks.some(a => a.personId === 'p14' && a.otherId === 'p19') && await s.page.evaluate(() => !Store.list('groups').some(g => g.otherId || g.personId)), 'the church office has the waiting requests, and none is mistaken for a group');
  const noteOf = () => s.page.evaluate(() => Store.list('messages').filter(m => ['apartAsk', 'together', 'togetherTell'].includes(m.about)).map(m => m.about + ': ' + m.body + ' ' + (m.readBy || []).includes(Store.myIds()[0])));
  check((await noteOf()).some(x => /^apartAsk: /.test(x)) && await s.page.evaluate(() => Notes.TOGETHER_LIVE === true), 'the church office has the note that a request is waiting (the notes are on with the screens)');
  const mineId = asks.filter(a => a.personId === 'p14')[0].id, nWrites = await s.page.evaluate(() => window.__fake.writes.length);
  r = await s.page.evaluate(id => Store.answerApart(id, true), mineId); await s.settle(); docs = await s.docsNow();
  writes = await s.page.evaluate(n => window.__fake.writes.slice(n).map(w => w.join('|')).filter(w => /apart\//.test(w)), nWrites);
  const made = keys(docs, 'apart/').filter(k => (docs[k].memberIds || []).join() === 'p14,p19')[0];
  check(r.kept === true && !!made && docs[made].name === '' && docs[made].note === '' && docs[made].kind === 'apart' && !docs['apart/' + mineId] && writes.length === 1 && writes[0] === made + '|delete apart/' + mineId, 'Keep them apart: the group is made without a name or the reason, and the request is gone, in one write');
  check(await s.page.evaluate(k => { const g = Store.get('groups', k.slice(6)); return g.name === 'Tim & Sam' && g.strength === 'must' && RosterCore.groupsOf({ groups: Store.list('groups') }, 'p14', 'apart').length === 1; }, made), '…and the engine follows it at once; screens show it by the two first names');
  r = await s.page.evaluate(() => Store.answerApart('demorequestone', false)); await s.settle(); docs = await s.docsNow();
  check(r.kept === false && !docs['apart/demorequestone'] && !keys(docs, 'apart/').some(k => (docs[k].memberIds || []).includes('p25')), 'Not now: the request is only deleted');
  log = audits(docs).filter(a => a.action === 'Answered a private request about serving');
  check(log.length === 2 && log.every(a => a.target === 'apart') && !audits(docs).some(a => /SECRET/.test(a.action + ' ' + a.target)) && !keys(docs, 'messages/').some(k => /SECRET|private request/i.test(JSON.stringify(docs[k]))), 'the log says a request was answered, naming nobody, and nothing was sent to anyone');
  check(await s.page.evaluate(() => Store.answerApart('demorequestone', true).then(() => false, e => /already been answered/.test(e.message))), 'one already answered can’t be answered again');
  s.errs.length = 0; await finish(s);

  /* ---------- the notes ---------- */
  const noted = together(seedDocs()); noted['groups/gThree'].askedAt = today; noted['groups/gThree'].memberIds = ['p15', 'p14', 'p16'];
  s = await session('tim.jacobs@example.com', noted); 
  await wait(s, () => { Store.put('blockouts', { personId: 'p14', from: '2031-02-01', to: '2031-02-01' }); return Store.list('messages').some(m => m.about === 'together'); });
  let notes = await noteOf();
  check(notes.some(n => /^together: Clare Jacobs asked to serve at the same service as you: Together when possible\. The roster will keep you together/.test(n)) && !(await s.docsNow())['messages/sw_gThree_p14'], 'a person named: the note is worked out on their own phone and never stored: ' + notes[0]);
  await finish(s);
  s = await session('linda.pillay@example.com', noted);
  await wait(s, () => { Store.put('blockouts', { personId: 'p01', from: '2031-02-01', to: '2031-02-01' }); return Store.list('messages').some(m => m.about === 'apartAsk'); });
  notes = await noteOf();
  check(notes.includes('apartAsk: A private request about serving is waiting. false') && notes.some(n => /^togetherTell: Clare Jacobs asked to serve with Liam Jacobs\. Liam Jacobs can’t be told in the app/.test(n)), 'the church office: a request is waiting (nobody named), and a child who can’t be told');
  // Hidden, then answered: the next request shows as new
  await s.page.evaluate(() => { Store.remove('messages', 'ap_p01'); }); const hid = await noteOf();
  await s.page.evaluate(() => Store.answerApart('demorequestone', false)); await s.settle();
  await s.page.evaluate(() => { window.__fake.seed({ 'apart/again': { personId: 'p20', otherId: 'p19', note: '', createdAt: '2026-12-23 09:00' } }); Store.put('blockouts', { personId: 'p01', from: '2031-02-03', to: '2031-02-03' }); }); await s.settle();
  check(!hid.some(n => /^apartAsk/.test(n)) && (await wait(s, () => Store.list('messages').some(m => m.about === 'apartAsk'))), 'hidden, it stays away until everything is answered; the next request is a new note');

  /* ---------- a person who is deleted or merged leaves every group and every request ---------- */
  await s.page.evaluate(() => { window.__fake.seed({ 'apart/r1': { personId: 'p17', otherId: 'p20', note: '', createdAt: 'x' }, 'apart/r2': { personId: 'p26', otherId: 'p17', note: '', createdAt: 'x' }, 'apart/r3': { personId: 'p26', otherId: 'p20', note: '', createdAt: 'x' },
    'apart/k3': { kind: 'apart', name: '', memberIds: ['p17', 'p21', 'p22'], note: '', createdAt: 'x', updatedAt: 'x' }, 'groups/gMeg': { kind: 'together', name: 'Megan’s', strength: 'prefer', memberIds: ['p17', 'p21', 'p22'], note: '', byId: 'p17', byName: 'Megan Smith', askedAt: '2026-12-20', createdAt: 'x', updatedAt: 'x' },
    'groups/gDav': { kind: 'together', name: 'David’s', strength: 'prefer', memberIds: ['p18', 'p21'], note: '', byId: 'p18', byName: 'David Smith', askedAt: '2026-12-20', createdAt: 'x', updatedAt: 'x' } }); Store.put('blockouts', { personId: 'p01', from: '2031-02-05', to: '2031-02-05' }); });
  await wait(s, () => !!Store.get('groups', 'gDav') && !!Store.get('groups', 'k3')); await s.page.evaluate(() => Store.groupsWithout('p17')); await s.settle(); docs = await s.docsNow();
  check(!docs['apart/g4'] && docs['apart/k3'].memberIds.join() === 'p21,p22' && !docs['apart/r1'] && !docs['apart/r2'] && !!docs['apart/r3'], 'someone deleted: out of every Keep apart group (one with one person left goes), and every request they sent or are named in is deleted');
  check(docs['groups/gMeg'].memberIds.join() === 'p21,p22' && !('byId' in docs['groups/gMeg']) && !('byName' in docs['groups/gMeg']) && !JSON.stringify(docs['groups/gMeg'].byName || '').includes('Megan'), '…and their name comes off the group they asked for');
  await s.page.evaluate(() => Store.groupsWithout('p18', 'p26')); await s.settle(); docs = await s.docsNow();
  check(docs['groups/gDav'].memberIds.join() === 'p26,p21' && docs['groups/gDav'].byId === 'p26' && docs['groups/gDav'].byName === 'Bongani Mthembu', 'merged into another record: that record takes their place, also as the one who asked');
  await finish(s);
  // Someone whose death a Pastor without the roster tick recorded: the office's app puts it right when it next opens
  const died = seedDocs(); Object.assign(died['people/p18'], { category: 'Deceased', active: false }); died['apart/r5'] = { personId: 'p18', otherId: 'p20', note: '', createdAt: 'x' };
  s = await session('sipho.dlamini@example.com', died); await wait(s, () => !window.__fake.docs['apart/g4'] && !window.__fake.docs['apart/r5']); await s.settle(); docs = await s.docsNow();
  check(!docs['apart/g4'] && !docs['apart/r5'], 'someone who has died, recorded by an app that may not change these: the office’s app takes them out at its next start');
  await finish(s);

  /* ---------- the screens (step S4) ---------- */
  const modal = () => s.page.evaluate(() => (document.getElementById('modal').textContent || '').replace(/\s+/g, ' ').trim());
  const gone = () => s.page.evaluate(() => !document.querySelector('#modal .dialog'));
  const narrow = async what => { const o = await s.page.evaluate(() => Math.max(document.documentElement.scrollWidth - document.documentElement.clientWidth, ...[...document.querySelectorAll('#modal .dialog, #modal .dlg-body')].map(e => e.scrollWidth - e.clientWidth))); check(o <= 0, what + ' is not wider than a 390px screen (' + o + 'px)'); };
  const reload = async () => { await s.page.reload(); await s.page.waitForSelector('.app'); await s.settle(); };
  const row = id => `.list .item:has([data-id="${id}"])`;
  const screens = (d) => { together(d); d['directory/p05'] = { firstName: 'Sipho', lastName: 'Dlamini', preferredName: '' };   // a church office member this phone knows
    d['groups/gOffice'] = { kind: 'together', name: 'Office made', strength: 'prefer', memberIds: ['p14', 'p21'], note: '', byId: 'p01', byName: 'Linda Pillay', askedAt: today, createdAt: 'x', updatedAt: 'x' };
    d['groups/gOld'] = { kind: 'together', name: 'From before', strength: 'prefer', memberIds: ['p14', 'p22'], note: '', createdAt: 'x', updatedAt: 'x' }; return d; };
  const long = d => s.page.evaluate(x => RosterCore && Hub.fmt(x, false), d);

  // Asking to serve with someone
  s = await session('tim.jacobs@example.com', screens(seedDocs())); await s.page.setViewportSize({ width: 390, height: 844 });
  await s.go('rosters/together'); await s.page.waitForSelector('.tg-quiet');
  check(await s.page.textContent('.page-head .btn.primary').then(x => x.trim() === 'Ask to serve with someone') && !(await s.page.$('[data-kind="apart"], .note.warn, .tg-asks')) && (await s.page.textContent('.tg-quiet')).trim() === 'Rather not serve with someone?', 'a volunteer: one blue box, “Ask to serve with someone” and the quiet link “Rather not serve with someone?”');
  t = await s.text(); const on = await long(today);
  check((await s.page.textContent(row('gThree'))).includes('Clare Jacobs asked on ') && (await s.page.textContent(row('gOffice'))).includes('Set up by the church office') && !/asked on|church office/.test(await s.page.textContent(row('gOld'))), 'each group says who asked and when, “Set up by the church office”, or nothing for one from before');
  check(await s.page.$$eval('[data-act="rosters:tgleave"]', l => l.length) === await s.page.$$eval('.page-body .list .item', l => l.length) && !(await s.page.$('.list [data-act="rosters:group"]')), 'a member who did not ask has Leave this group on every group, and no Edit');
  await s.page.click('[data-act="rosters:group"][data-kind="together"]'); await s.page.waitForSelector('.gr-m');
  t = await modal();
  check(/^Ask to serve with someone/.test(t) && t.includes('To serve with a child, ask the church office.') && !(await s.page.$('#modal input[type=radio]')) && await s.page.$$eval('#modal .tg-str .seg button', l => l.map(b => b.textContent + ' ' + b.getAttribute('aria-pressed')).join()) === 'Always together false,Together when possible true'
    && !(await s.page.$('.gr-m[value="p16"]')), 'the window: who may be ticked is adults only, the line about a child, and how important is a segmented choice (no round buttons)');
  check(await s.page.isHidden('#gr-will'), '…no line about a note until someone is ticked');
  await s.page.check('.gr-m[value="p19"]');
  check(await s.page.textContent('#gr-will') === 'Sam Peters will see a note in the app and can leave the group.', '…then it says who will see a note');
  await s.page.click('.tg-str button[data-v="must"]'); await s.page.fill('#gr-name', 'Tim and Sam');
  check(await s.page.textContent('#gr-str-h') === 'If one can’t serve, none of them are rostered that week.', '…and what the choice means');
  await narrow('the window, in English,');
  await s.page.click('[data-act="rosters:savegroup"]'); await s.settle(); docs = await s.docsNow();
  const tsId = keys(docs, 'groups/').filter(k => docs[k].name === 'Tim and Sam')[0].slice(7);
  check((await modal()).includes('Saved. Sam Peters will see a note the next time they open Church & Trellis, and can leave the group if they would rather not.') && docs['groups/' + tsId].strength === 'must' && docs['groups/' + tsId].byId === 'p14', 'afterwards: the words about the note, and it is saved');
  await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
  check((await s.page.textContent(row(tsId))).includes('Tim Jacobs asked on ' + on) && !!(await s.page.$(row(tsId) + ' [data-act="rosters:group"]')) && !(await s.page.$(row(tsId) + ' [data-act="rosters:tgleave"]')), 'their own group says who asked and has Edit');

  // Leave this group: three people, with Cancel first
  const msgs = keys(docs, 'messages/').length;
  await s.page.click('[data-act="rosters:tgleave"][data-id="gThree"]'); t = await modal();
  check(t.includes('Leave Three friends? The roster will no longer keep you with Clare Jacobs, Sam Peters. Places already on a roster stay. Clare Jacobs is not sent a message. They will see on their own Me page that you are no longer in the group.') && !t.includes('This removes the group.'), 'Leave this group (three people): the one confirmation: ' + t);
  await narrow('that confirmation');
  await s.page.click('#modal .dlg-foot [data-act="hub:close"]'); await s.settle(); docs = await s.docsNow();
  check(docs['groups/gThree'].memberIds.join() === 'p15,p14,p19' && !!(await s.page.$(row('gThree'))), 'Cancel leaves everything as it was');
  await s.page.click('[data-act="rosters:tgleave"][data-id="gThree"]'); await s.page.click('[data-act="rosters:tgleavego"]'); await s.settle(); docs = await s.docsNow();
  check(docs['groups/gThree'].memberIds.join() === 'p15,p19' && (await s.page.textContent('#toast')).includes('You have left Three friends.') && !(await s.page.$(row('gThree'))) && keys(docs, 'messages/').length === msgs, 'left: only they are taken out, the page says so, and nothing is sent');
  await s.page.click('[data-act="rosters:tgleave"][data-id="gOffice"]'); t = await modal();
  check(t.includes('This removes the group.') && !/not sent a message|Linda/.test(t), 'one the church office set up: no words about an asker, who would not see it on their own Me page: ' + t);
  await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
  await s.page.click('[data-act="rosters:tgleave"][data-id="gOld"]'); t = await modal();
  check(t.includes('This removes the group.') && !/not sent a message/.test(t), 'one from before who asked was kept: no words about an asker either');
  await s.page.click('#modal .dlg-foot [data-act="hub:close"]');

  // Me → Serving: a group of two
  await s.go('me/serve'); await s.page.click('#me-more > summary');
  t = await s.page.textContent('.me-family');
  check(t.includes('Kavi Govender asked on ') && t.includes('Set up by the church office') && !!(await s.page.$('.me-family [data-act="rosters:tgleave"][data-id="gPair"]')) && !!(await s.page.$('.me-family [data-act="rosters:group"][data-id="' + tsId + '"]')) && !(await s.page.$('.me-family [data-act="rosters:tgleave"][data-id="' + tsId + '"]')) && !!(await s.page.$('.me-family [data-act="rosters:tgask"]')), 'Me → Serving: each group with who asked, Leave this group or Edit, and the private link');
  await s.page.click('.me-family [data-act="rosters:tgleave"][data-id="gPair"]'); t = await modal();
  check(t.includes('Leave A pair?') && t.includes('Kavi Govender is not sent a message.') && t.includes('This removes the group.'), 'a group of two: it says the group goes: ' + t);
  await s.page.click('#modal .dlg-foot [data-act="hub:close"]'); await s.settle();
  check(!!(await s.docsNow())['groups/gPair'], 'Cancel: still there');
  await s.page.click('.me-family [data-act="rosters:tgleave"][data-id="gPair"]'); await s.page.click('[data-act="rosters:tgleavego"]'); await s.settle(); docs = await s.docsNow();
  check(!docs['groups/gPair'] && !(await s.page.$('.me-family [data-group="gPair"]')), 'left: the group of two is gone');

  // The private request, from Me
  const askFrom = async where => { await s.page.click(where + ' [data-act="rosters:tgask"]'); await s.page.waitForSelector('#tg-who', { state: 'attached' }); };
  const reqs = async () => { const d = await s.docsNow(); return keys(d, 'apart/').filter(k => d[k].otherId && d[k].personId === 'p14').map(k => d[k]); };
  await askFrom('.me-family'); t = await modal();
  check(/^Ask not to serve with someone/.test(t) && t.includes('This goes only to the church office. They decide. The other person is never told.') && t.includes('You don’t have to say why. Only the church office reads this. If you feel unsafe, please speak to a pastor.') && !/optional/i.test(t)
    && await s.page.$$eval('#modal .dlg-foot button', l => l.map(b => b.textContent.trim()).join()) === 'Send privately' && !(await s.page.$('#tg-who option[value="p14"]')), 'the private window: the words, one person, a reason that isn’t asked for, one button');
  await narrow('the private window');
  await s.page.selectOption('#tg-who', 'p05');
  check(await s.page.textContent('#tg-sees') === 'Sipho Dlamini is part of the church office and would see this request. Please speak to a pastor instead.' && await s.page.isHidden('#tg-go'), 'someone in the church office: it says so, and there is no Send privately button');
  await s.page.evaluate(() => document.querySelector('[data-act="rosters:tgsend"]').click()); await s.settle();
  check(!(await reqs()).length, '…and nothing is sent, even if the button is pressed');
  await s.page.selectOption('#tg-who', 'p19');
  check(await s.page.isHidden('#tg-sees') && await s.page.isVisible('#tg-go'), '…someone else: the button is back');
  await s.page.fill('#tg-why', 'SECRET from Me');
  await s.page.evaluate(() => { Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false }); window.dispatchEvent(new Event('offline')); });
  check(await s.page.isDisabled('#tg-go') && (await s.page.textContent('#tg-off')) === 'You need to be online to send this. Nothing is kept on this phone.' && await s.page.isVisible('#tg-off'), 'offline: the button is off, and it says why');
  await s.page.evaluate(() => document.querySelector('[data-act="rosters:tgsend"]').click()); await s.page.waitForTimeout(150);
  check(!(await reqs()).length && !(await s.page.evaluate(() => JSON.stringify(Object.assign({}, localStorage)))).includes('SECRET'), '…it can’t be sent, and nothing is kept on the phone');
  await s.page.evaluate(() => { delete navigator.onLine; window.dispatchEvent(new Event('online')); });
  const logged = audits(await s.docsNow()).length;
  await s.page.click('#tg-go'); await s.page.waitForSelector('#modal .tg-said'); await s.settle();
  check((await modal()).includes('Sent privately to the church office. They will decide, and will speak to you if they need to. Sam Peters is not told. To keep this private, nothing more about it shows in the app. If you would like to know what was decided, ask the church office.') && await s.page.$$eval('#modal .dlg-foot button', l => l.map(b => b.textContent.trim()).join()) === 'Done', 'sent: a window says what happens next, with one button, Done');
  check((await reqs()).length === 1 && (await reqs())[0].note === 'SECRET from Me' && audits(await s.docsNow()).length === logged, '…one request, and nothing in the log (so nothing in the Undo bar either)');
  await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
  const clean = async when => {
    await s.page.waitForTimeout(350);
    for (const r1 of ['me/serve', 'rosters/together', 'messages', 'home']) { await s.go(r1); await s.page.waitForTimeout(120); const all = await s.page.evaluate(() => document.body.innerText + document.body.innerHTML.replace(/<script[\s\S]*?<\/script>/g, '')); if (/SECRET|Sent privately|rivate request|>Waiting</.test(all.replace(/me-offer[\s\S]{0,0}/g, ''))) return check(false, when + ': something about the request shows on ' + r1); }
    check(await gone(), when + ': nothing about it on Me, Serving together, Messages or Home, and no window left open');
  };
  await clean('straight after sending');

  // …and from Serving together, without a reason
  await s.go('rosters/together'); await askFrom('.tg-quiet'); await s.page.selectOption('#tg-who', 'p22'); await s.page.click('#tg-go'); await s.page.waitForSelector('#modal .tg-said'); await s.settle();
  check((await reqs()).length === 2 && (await reqs()).some(x => x.otherId === 'p22' && x.note === ''), 'sent from Serving together too, with no reason');
  await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
  await clean('after the second');
  const sent4 = await s.docsNow();

  // 390px in isiXhosa and Sesotho
  for (const lang of ['xh', 'st']) {
    await s.page.evaluate(l => I18n.set(l), lang); await s.page.waitForFunction(l => l !== 'st' || I18n.t('Send privately') !== 'Send privately', lang);
    await s.go('rosters/together'); await s.page.waitForSelector('.tg-quiet'); await narrow(lang + ': Serving together');
    await s.page.click('[data-act="rosters:group"][data-kind="together"]'); await s.page.check('.gr-m[value="p19"]'); await narrow(lang + ': the window Ask to serve with someone'); await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
    await s.page.click('[data-act="rosters:tgleave"][data-id="' + 'gOffice' + '"]'); await narrow(lang + ': Leave this group'); await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
    await askFrom('.tg-quiet'); await s.page.selectOption('#tg-who', 'p05'); await narrow(lang + ': the private window'); await s.page.click('#modal [data-act="hub:close"]');
    await s.go('me/serve'); if (!(await s.page.isVisible('.me-family'))) await s.page.click('#me-more > summary'); await narrow(lang + ': Me → Serving');
  }
  await s.page.evaluate(() => I18n.set('en'));
  await reload(); await clean('after a reload');   // last on this phone: the test's database starts again with the page
  await finish(s);

  // The other person: the note, and the way to Me → Serving
  s = await session('sam.peters@example.com', sent4); await s.page.setViewportSize({ width: 390, height: 844 });
  await s.go('messages'); await s.page.waitForSelector('.msg [data-act="rosters:tgsee"]');
  t = await s.text();
  check(t.includes('Tim Jacobs would like to serve with you') && t.includes('Tim Jacobs asked to serve at the same service as you: Always together. The roster will keep you together from now on. If you would rather not, open Me → Serving and tap Leave this group.') && !/SECRET|rivate request/.test(t), 'the person named: the note in Messages, and nothing about a private request');
  await s.page.click('.msg [data-act="rosters:tgsee"]'); await s.page.waitForSelector('.me-family', { state: 'visible' });
  check(/#\/me\/serve$/.test(s.page.url()) && !!(await s.page.$('.me-family [data-act="rosters:tgleave"][data-id="' + tsId + '"]')) && !(await s.page.$('.me-family [data-act="rosters:group"][data-id="' + tsId + '"]')) && (await s.page.textContent('.me-family')).includes('Tim Jacobs asked on '), 'the note opens Me → Serving at the group: Leave this group, and no Edit');
  await finish(s);

  // The church office: the card, the To do line and the notes
  s = await session('linda.pillay@example.com', ctx.roomInTodo(sent4)); await s.page.setViewportSize({ width: 390, height: 844 });
  await s.go('home'); await s.page.waitForSelector('ul.todo');
  t = await s.page.$$eval('ul.todo li', l => l.map(x => x.textContent).filter(x => /private request/i.test(x)));
  check(t.length === 1 && t[0].includes('A private request about serving is waiting') && !/Tim|Sam|Jacobs|Peters|SECRET/.test(t[0]), 'the office’s To do line: one, naming nobody');
  await s.go('rosters/together'); await s.page.waitForSelector('.tg-asks'); t = await s.page.textContent('.tg-asks');
  const mineAsk = '.tg-ask:has-text("Tim Jacobs would rather not serve with Sam Peters")';
  check(t.includes('Private requests') && t.includes('SECRET from Me') && t.includes('Tell Tim Jacobs yourself, in person or by phone. Nothing is sent.') && await s.page.$$eval('.tg-ask', l => l.length) === 3
    && await s.page.$eval('.tg-asks', e => !!(e.compareDocumentPosition(document.querySelector('.page-body .note.info')) & 4)) && !!(await s.page.$('[data-kind="apart"]')), 'the church office: Private requests on top, each with who, the reason, the date and two buttons');
  check((await s.page.textContent(row('gThree'))).includes('Clare Jacobs asked on ') && !/Set up by/.test(await s.text()) && !(await s.page.$('.list [data-act="rosters:tgleave"]')), '…a group a volunteer asked for says who and when, and every group keeps Edit');
  await narrow('the office’s Serving together');
  for (const lang of ['xh', 'st']) { await s.page.evaluate(l => I18n.set(l), lang); await s.page.waitForFunction(l => l !== 'st' || I18n.t('Keep them apart') !== 'Keep them apart', lang); await s.go('home'); await s.go('rosters/together'); await s.page.waitForSelector('.tg-asks'); await narrow(lang + ': the office’s Serving together'); }
  await s.page.evaluate(() => I18n.set('en')); await s.go('home'); await s.go('rosters/together'); await s.page.waitForSelector('.tg-asks');
  await s.page.click(mineAsk + ' [data-act="rosters:tgno"]');
  check((await modal()).includes('Remove this request? Nothing is sent to Tim Jacobs.'), 'Not now asks once');
  await s.page.click('#modal .dlg-foot [data-act="hub:close"]'); await s.settle();
  check(await s.page.$$eval('.tg-ask', l => l.length) === 3, '…Cancel keeps it');
  await s.page.click(mineAsk + ' [data-act="rosters:tgno"]'); await s.page.click('[data-act="rosters:tgnogo"]'); await s.settle(); docs = await s.docsNow();
  check(await s.page.$$eval('.tg-ask', l => l.length) === 2 && !keys(docs, 'apart/').some(k => docs[k].note === 'SECRET from Me') && !keys(docs, 'apart/').some(k => (docs[k].memberIds || []).join() === 'p14,p19'), 'Not now: it is removed, and nobody is kept apart');
  await s.page.click('.tg-ask:has-text("Tim Jacobs would rather") [data-act="rosters:tgkeep"]'); await s.page.waitForSelector('#modal .tg-said'); await s.settle(); docs = await s.docsNow();
  check((await modal()).includes('Tim Jacobs and Ayanda Nkosi will not be rostered at the same service. Nobody has been told.'), 'Keep them apart says what happens, and that nobody was told: ' + await modal());
  check(keys(docs, 'apart/').some(k => (docs[k].memberIds || []).join() === 'p14,p22') && !keys(docs, 'messages/').some(k => /private request|kept apart|SECRET/i.test(JSON.stringify(docs[k]))), '…the Keep apart group is made, and no message');
  await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
  await s.page.click('.tg-ask [data-act="rosters:tgkeep"]'); await s.page.waitForSelector('#modal .tg-said'); await s.page.click('#modal .dlg-foot [data-act="hub:close"]'); await s.settle();
  await s.go('home'); await s.go('rosters/together'); await s.page.waitForTimeout(150);
  check(!(await s.page.$('.tg-asks')), 'with nothing waiting there is no card');
  await s.go('home'); await s.page.waitForTimeout(150);
  check(!/private request about serving/i.test(await s.text()), '…and no To do line');
  await finish(s);
  const waiting = together(seedDocs()); waiting['groups/gThree'].askedAt = today; waiting['groups/gThree'].memberIds = ['p15', 'p14', 'p16'];
  s = await session('linda.pillay@example.com', waiting); await s.go('messages'); await s.page.waitForSelector('.msg [data-act="rosters:tgopen"][data-id="gThree"]');
  await s.page.click('.msg [data-act="rosters:tgopen"][data-id="gThree"]'); await s.page.waitForSelector('#gr-id', { state: 'attached' });
  check(/#\/rosters\/together$/.test(s.page.url()) && await s.page.inputValue('#gr-id') === 'gThree' && await s.page.inputValue('#gr-name') === 'Three friends', 'the office’s note about someone who can’t be told opens that group on Serving together');
  await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
  await s.go('messages'); await s.page.click('.msg a[href="#/rosters/together"]'); await s.page.waitForSelector('.tg-asks');
  check(true, 'its note about a waiting request opens Serving together, at the requests');
  await finish(s);

  // A department's leader, with a request waiting: none of it is theirs
  s = await session('tim.jacobs@example.com', roster(seedDocs()));
  await s.go('rosters/together'); await s.page.waitForSelector('.tg-quiet'); const dl = await s.text(); await s.go('home'); await s.page.waitForTimeout(150); const dh = await s.text(); await s.go('me/serve'); await s.page.waitForTimeout(150);
  check(!SIGN.test(dl + dh + await s.text()) && !/private request about serving|Private requests/i.test(dl + dh), 'a department’s leader: no “kept apart”, no Private requests and no To do line');
  await finish(s);

  /* ---------- the demo: the same, in one browser ---------- */
  {
    const context = await browser.newContext({ serviceWorkers: 'block' }), page = await context.newPage(), errs = [];
    page.on('pageerror', e => errs.push(e.message)); await page.route(u => !u.href.startsWith('http://127.0.0.1'), x => x.abort());
    const as = async id => { await page.goto(BASE + '?demo'); await page.reload(); if (await page.$('[data-act="hub:signout"]')) await page.evaluate(() => document.querySelector('[data-act="hub:signout"]').click()); await page.waitForSelector('#si-any'); await page.selectOption('#si-any', id); await page.click('[data-act="hub:signinany"]'); await page.waitForTimeout(200); };
    await as('p19');
    const v = await page.evaluate(() => { const g = Store.get('groups', 'g3'); return { apart: Store.list('groups').some(x => x.kind === 'apart') || !!Store.get('groups', 'g4') || Store.list('apart').length > 0, me: Store.groupMay('g3').asker.me, by: g.byName }; });
    check(!v.apart && v.me && v.by === 'Sam Peters', 'the demo: a volunteer has no Keep apart group, and Sam’s group says Sam asked');
    const d1 = await page.evaluate(() => Store.askApart('p26', 'Made-up').then(() => Store.leaveGroup('g3')).then(x => ({ gone: x.gone, asks: Store.apartAsks().length, g3: !!Store.get('groups', 'g3') })));
    check(d1.gone && d1.asks === 0 && !d1.g3, '…they can send a private request, never see it again, and leave a group of two');
    await page.evaluate(() => Store.setUser(Store.get('people', 'p01')));
    const d2 = await page.evaluate(() => { const q = Store.apartAsks(); return Store.answerApart(q.filter(x => x.personId === 'p19')[0].id, true).then(() => ({ n: q.length, now: Store.apartAsks().length, g: Store.list('groups').filter(g => g.kind === 'apart').map(g => g.name).sort().join() })); });
    check(d2.n === 2 && d2.now === 1 && d2.g === 'Megan & David Smith,Sam & Bongani' && !errs.length, '…and the church office reads and answers it' + (errs.length ? ': ' + errs[0] : ''));
    await context.close();
  }
};
