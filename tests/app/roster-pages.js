/* Church & Trellis – browser test, part: the published roster on small pages (step roster-pages-data; docs/ARCHITECTURE.md "The roster on small pages").
 * That what people see from the pages is what they saw from the whole list, that no page is ever trusted about the person's own places, that the app works as
 * before where the pages can't be used, and that the church office's app keeps them right. Who may read and change a page is tested in
 * tests/rules-rostering.mjs, the lines in tests/roster.test.js. Made-up people; 65 weeks of made-up places. One part of tests/app.test.js:
 * PARTS=roster-pages node tests/app.test.js. The Church office's looks need 20 quiet seconds, so this part waits a few times. */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session, ROOT, path } = ctx, R = require(path.join(ROOT, 'js/roster.js'));
  console.log('The roster on small pages:');
  const TIM = 'tim.jacobs@example.com', SAM = 'sam.peters@example.com', KAVI = 'kavi.govender@example.com', CLARE = 'clare.jacobs@example.com', LINDA = 'linda.pillay@example.com', SIPHO = 'sipho.dlamini@example.com', PRIYA = 'priya.naidoo@example.com';
  const keys = (d, start) => Object.keys(d).filter(k => k.startsWith(start)), list = (d, c) => keys(d, c + '/').filter(k => k.split('/').length === 2).map(k => Object.assign({ id: k.slice(c.length + 1) }, d[k]));
  const today = R.churchDay(Date.now()), ym0 = today.slice(0, 7), secs = Date.now() / 1000, OLD = secs - 40 * 3600;
  const PEOPLE = ['p14', 'p15', 'p18', 'p19', 'p20', 'p22', 'p23', 'p24', 'p26', 'p10', 'p11'];
  let sunday = today; while (new Date(sunday + 'T12:00:00Z').getUTCDay() !== 0) sunday = R.addDays(sunday, 1);
  const svId = (w, k) => 'sv' + (w < 0 ? 'b' + -w : 'c' + w) + k, dateOf = w => R.addDays(sunday, w * 7);
  /** The made-up church: two services a Sunday for a year back and 12 weeks on, Door (2), Greeter, Tea and Reading; every place saved 40 hours ago. more(d) changes it. */
  const church = more => {
    const d = seedDocs(); ['assignments/', 'services/', 'serveSwaps/', 'messages/', 'blockouts/', 'skills/', 'groups/', 'apart/', 'away/', 'leaveRequests/'].forEach(c => keys(d, c).forEach(k => delete d[k]));
    const POS = ['door', 'door', 'greet', 'tea', 'read']; let n = 0;
    POS.slice(1).forEach((p, j) => PEOPLE.forEach((id, i) => { if ((i + j) % 2 === 0 || p === 'door') d['skills/' + id + '_' + p] = { personId: id, positionId: p, frequency: i % 3 ? 'monthly' : 'fortnightly', times: [], createdAt: 'x', updatedAt: 'x' }; }));
    for (let w = -52; w < 13; w++) ['10:00', '17:00'].forEach((time, k) => {
      const sid = svId(w, k), date = dateOf(w); d['services/' + sid] = { date, time, slot: time, name: k ? 'Evening service' : 'Morning service', createdAt: 'x', updatedAt: 'x' };
      d['rosterPeriods/' + date.slice(0, 7)] = { state: 'published', teams: {} };
      POS.forEach((p, j) => { n++; const id = PEOPLE[(n * 7 + j * 3 + w + 60) % PEOPLE.length];
        d['assignments/a' + sid + j] = Object.assign({ serviceId: sid, positionId: p, personId: id, status: n % 13 === 0 ? 'declined' : n % 4 === 0 ? 'pending' : 'accepted', state: 'published', source: 'auto', reason: 'Fair scheduling', teamId: d['positions/' + p].teamId, periodId: date.slice(0, 7), createdAt: 'x', updatedAt: 'x' }, n % 29 === 0 ? { trainee: true } : {}); });
    });
    d['rosterConfig/main'] = { draftsOn: true, allowLeaderPostPublishEdits: true };
    d['teams/welcome'] = Object.assign({}, d['teams/welcome'], { leaderIds: ['p15'], rosteredBy: 'leaders' }); d['rosterConfig/leaders'] = { by: { welcome: 'p15' }, lastTeam: 'welcome' };
    const sk = keys(d, 'skills/').map(k => d[k]).filter(k => d['positions/' + k.positionId].teamId === 'welcome'), ids = [...new Set(sk.map(k => k.personId))];
    d['teamPools/welcome'] = { ids, people: ids.map(id => ({ id, n: d['people/' + id].firstName + ' ' + d['people/' + id].lastName[0] + '.' })), skills: sk, away: [], groups: [] };
    keys(d, 'assignments/').concat(keys(d, 'services/'), keys(d, 'skills/'), keys(d, 'teams/'), keys(d, 'positions/')).forEach((k, i) => { d[k]._at = { seconds: OLD - i / 1000 }; });
    if (more) more(d); return d;
  };
  /** …with its pages, right up to a mark an hour ago. */
  const paged = (d, more) => {
    const want = R.pagesWant(list(d, 'assignments'), list(d, 'services')), mark = { seconds: secs - 3600 };
    Object.keys(want).forEach(ym => { d['rosterPages/' + ym] = { v: 1, t: want[ym], _at: mark }; }); d['rosterPages/now'] = { v: 1, mark, months: Object.keys(want).sort(), full: mark, _at: mark };
    if (more) more(d); return d;
  };
  const wait = async (s, fn, arg, ms) => { for (let t = 0; t < (ms || 9000); t += 50) { if (await s.page.evaluate(fn, arg)) return true; await s.page.waitForTimeout(50); } return false; };
  const open = async (email, d, o) => {
    const s = await session(email, d, o); await wait(s, () => typeof Store !== 'undefined' && !!Store.list('services').length && Store.list('assignments').length > 0);
    await wait(s, () => { const l = window.__fake.listening(); return l.some(x => x.list === 'assignments' && x.since) || l.some(x => x.list === 'assignments' && !x.since && x.n > 60); }); await s.settle(); return s;
  };
  const ev = (s, fn, arg) => s.page.evaluate(fn, arg), pagesIn = d => JSON.stringify(keys(d, 'rosterPages/').sort().map(k => [k, d[k]])), noAt = d => JSON.stringify(keys(d, 'rosterPages/').sort().map(k => [k, d[k].t]));
  const lineIn = (d, id) => keys(d, 'rosterPages/2').map(k => (d[k].t || {})[id]).filter(Boolean)[0] || '';
  const wrong = d => R.pagesDiff(R.pagesWant(list(d, 'assignments'), list(d, 'services')), Object.fromEntries(keys(d, 'rosterPages/2').map(k => [k.slice(12), d[k]])));
  const how = s => ev(s, () => ({ on: Store.rosterOnPages(), asks: window.__fake.listening().filter(l => l.list === 'assignments' || l.list === 'rosterPages').map(l => l.list + (l.since ? ' since' : '') + ' ' + l.n) }));
  /** What the roster looks like on a phone: every coming place with a name, as the screens get it, without the answers. */
  const seen = (s, from) => ev(s, f => JSON.stringify(Store.list('assignments').filter(a => a.status !== 'declined' && Store.get('people', a.personId) && Store.get('services', a.serviceId) && Store.get('services', a.serviceId).date >= f).map(a => [a.id, a.serviceId, a.positionId, a.personId, !!a.trainee, a.lineupId || ''].join()).sort()), from || today);
  const printed = (s, from, to) => ev(s, async ([f, t]) => {
    const m = []; for (let ym = f.slice(0, 7); ym <= t.slice(0, 7); ym = RosterCore.ymAdd(ym, 1)) m.push(ym);
    const ok = await Store.rosterMonths(m); const L = c => Store.list(c);
    return ok + JSON.stringify(RosterCore.printSheets({ people: L('people'), teams: L('teams'), groups: L('groups'), positions: L('positions'), services: L('services'), assignments: L('assignments') }, { from: f, to: t, name: Hub.name }));
  }, [from, to]);
  const swaps = s => ev(s, async () => { const out = {}; for (const a of Store.list('assignments').filter(x => x.personId === Hub.user().id && x.status !== 'declined' && Store.get('services', x.serviceId).date >= Hub.today())) { await Store.swapReady(a.id); out[a.id] = Store.swapDates(a.id).map(x => x.id).join(); } return JSON.stringify(out); });
  const q = [R.addDays(sunday, -91), R.addDays(sunday, -1)], ahead = [sunday, R.addDays(sunday, 84)];

  /* ---------- the same as from the whole list ---------- */
  let was = {}, s, docs, r;
  for (const [who, email] of [['member', TIM], ['attendee', PRIYA]]) {
    s = await open(email, church()); r = await how(s); check(!r.on && r.asks.some(x => /^assignments [2-9]\d\d$/.test(x)), who + ', no pages yet: everyone’s published places, whole, as before (' + r.asks.join(', ') + ')');
    was[who] = { seen: await seen(s), ahead: await printed(s, ...ahead), back: await printed(s, ...q), swaps: await swaps(s) }; await finish(s);
    s = await open(email, paged(church())); r = await how(s);
    check(r.on && r.asks.includes('assignments since 0') && !r.asks.some(x => /^assignments [2-9]\d\d/.test(x)) && r.asks.some(x => /^rosterPages [3-6]$/.test(x)), who + ', with the pages: this month’s page and the coming ones, and what changed since (' + r.asks.join(', ') + ')');
    check(await ev(s, () => Store.list('assignments').filter(a => a.personId !== Hub.user().id).every(a => a.brief && !('status' in a) && !('reason' in a) && !('practised' in a) && !('updatedBy' in a)) && Store.list('assignments').filter(a => a.personId === Hub.user().id).every(a => !a.brief && !!a.status)), '…others’ places carry no answer, reason or anything else; the person’s own are the real ones');
    check((await seen(s)) === was[who].seen, '…and it is the same roster');
    check((await printed(s, ...ahead)) === was[who].ahead && was[who].ahead.length > 5000, '…printed: the same, letter for letter');
    check(!(await ev(s, m => Store.rosterHas([m]), R.ymAdd(ym0, -2))) && (await printed(s, ...q)) === was[who].back, '…an earlier quarter too: its pages are fetched when they are chosen');
    const reads = await ev(s, () => Store.stats().reads.by.rosterPages); check(reads <= 14, '…' + reads + ' pages read in all');
    if (who === 'member') check((await swaps(s)) === was.member.swaps && was.member.swaps.length > 60, 'the dates to swap for are the same, for each of his places: who said no and who served before are fetched when Swap is tapped');
    await finish(s);
  }

  /* ---------- the screens: print, Swap, Ask to join a team ---------- */
  const sheets = async s => {
    await s.go('me/serve'); await s.page.click('.page-head details.menu > summary'); await s.page.click('[data-act="rosters:print"]'); await s.page.fill('#ro-pstart', q[0]); await s.page.dispatchEvent('#ro-pstart', 'change');
    await wait(s, () => !document.getElementById('ro-pgo').disabled); const n = await s.page.textContent('#ro-pn');
    await ev(s, () => { window.print = () => { window.__printed = document.getElementById('print-only').innerHTML; }; }); await s.page.click('#ro-pgo'); await wait(s, () => !!window.__printed); return n + (await ev(s, () => window.__printed));
  };
  s = await open(TIM, church()); const paper = await sheets(s), swapBtns = await ev(s, () => { location.hash = '#/me/serve'; return Store.list('assignments').length; }); await finish(s);
  s = await open(TIM, paged(church())); const paper2 = await sheets(s); check(paper2 === paper && paper.includes('Peters'), 'Print, from an earlier date: the sheets are the same');
  await s.go('me/serve'); const swapOne = await s.page.$('.sw-go'); check(!!swapOne && swapBtns > 0, 'Swap is offered from the coming pages');
  const forId = await swapOne.evaluate(b => b.dataset.id); await swapOne.click(); await wait(s, () => !!document.querySelector('.sw-list, .sw-said'));
  check((await ev(s, () => [...document.querySelectorAll('.sw-date')].map(b => b.dataset.with).join())) === JSON.parse(was.member.swaps)[forId], '…and the list that opens is the whole one');
  await ev(s, () => Hub.closeModal()); await finish(s);
  const band = d => { d['groups/gdoor'] = { kind: 'lineup', name: 'Door A', teamId: 'welcome', memberIds: ['p18'], seats: [{ id: 'p18', p: 'door', n: 'David S.' }], times: ['10:00'], every: 'monthly', weeks: '', ifAway: 'standin', leaderId: '', order: 1, createdAt: R.addDays(today, -700) }; d['teams/welcome'].lineupNames = { gdoor: 'Door A' }; };
  const mates = async s => { await ev(s, () => { const b = document.createElement('button'); b.dataset.act = 'rosters:tmask'; b.dataset.id = 'welcome'; document.querySelector('main').appendChild(b); b.click(); }); await s.page.waitForSelector('[data-act="rosters:taskteam"][data-v=""]'); await s.page.click('[data-act="rosters:taskteam"][data-v=""]'); return ev(s, () => [...document.querySelectorAll('[data-act="rosters:taskwith"]')].map(b => b.textContent).join()); };
  s = await open(TIM, church(band)); const m1 = await mates(s); await finish(s); s = await open(TIM, paged(church(band))); const m2 = await mates(s); check(m1 === m2 && m1.split(',').length > 4, 'Ask to join a team: the same people to serve with (' + m1.split(',').length + ')'); await ev(s, () => Hub.closeModal()); await finish(s);

  /* ---------- members' changes: seen by others, and no page is written ---------- */
  const start = paged(church()), P0 = pagesIn(start), mine = pid => list(start, 'assignments').filter(a => a.personId === pid && a.status !== 'declined' && !a.trainee && start['services/' + a.serviceId].date > today);
  const tims = mine('p14').filter(a => a.positionId === 'door')[0];
  s = await open(TIM, JSON.parse(JSON.stringify(start))); await ev(s, id => { const a = JSON.parse(JSON.stringify(Store.get('assignments', id))); a.status = 'accepted'; Store.put('assignments', a); }, tims.id); await s.settle();
  await ev(s, id => { const a = JSON.parse(JSON.stringify(Store.get('assignments', id))); a.status = 'declined'; Store.put('assignments', a); }, tims.id); await s.settle(); docs = await s.docsNow();
  check(docs['assignments/' + tims.id].status === 'declined' && pagesIn(docs) === P0, 'a member says yes, then no: no page is written'); await finish(s);
  s = await open(SAM, docs); check(!(await seen(s)).includes(tims.id) && lineIn(docs, tims.id) && (await ev(s, id => Store.get('assignments', id).status, tims.id)) === 'declined', '…and another member’s phone no longer shows them there, though the page still does'); await finish(s);
  // a swap, both ways
  const sams = mine('p19').filter(a => a.positionId === 'door' && a.serviceId !== tims.serviceId)[0], swapped = JSON.parse(JSON.stringify(start)), T1 = { seconds: secs - 60 };
  Object.assign(swapped['assignments/' + tims.id], { personId: 'p19', status: 'accepted', _at: T1 }); Object.assign(swapped['assignments/' + sams.id], { personId: 'p14', status: 'accepted', swapped: tims.id, _at: T1 });
  s = await open(TIM, JSON.parse(JSON.stringify(swapped))); r = await ev(s, ([x, y]) => [Store.get('assignments', x), Store.get('assignments', y)], [tims.id, sams.id]);
  check(r[0].personId === 'p19' && r[1].personId === 'p14' && !r[1].brief, 'after a swap the old page never shows a person a date they gave away, and the one they took is theirs'); await finish(s);
  s = await open(KAVI, JSON.parse(JSON.stringify(swapped))); r = await seen(s); check(r.includes([tims.id, tims.serviceId, 'door', 'p19'].join()) && r.includes([sams.id, sams.serviceId, 'door', 'p14'].join()), '…and others see both dates changed'); await finish(s);
  // a page that is wrong about the person, with nothing to say what is right: their own list decides
  s = await open(TIM, paged(church(), d => { const k = sams.id, m = d['services/' + sams.serviceId].date.slice(0, 7); d['rosterPages/' + m].t[k] = d['rosterPages/' + m].t[k].replace('|p19', '|p14'); }));
  check(await ev(s, id => !Store.get('assignments', id) && !Store.find('assignments', a => a.personId === 'p14' && a.brief).length, sams.id), 'a wrong page that names the person: never shown as theirs'); await finish(s);
  // asking for a swap from the pages, and taking a place
  s = await open(TIM, JSON.parse(JSON.stringify(start))); const offer = JSON.parse(was.member.swaps), x0 = Object.keys(offer).find(k => offer[k]), y0 = offer[x0].split(',')[0];
  r = await ev(s, async ([x, y]) => { try { return (await Store.swapAsk(x, y)).swap; } catch (e) { return 'no ' + e.code; } }, [x0, y0]); await s.settle(); docs = await s.docsNow();
  check(r === y0 && docs['serveSwaps/' + x0].turn.personId === 'p14' && !('brief' in docs['serveSwaps/' + x0].turn) && pagesIn(docs) === P0, 'a swap is asked for from the pages: the request holds the real place'); await finish(s);
  s = await open(LINDA.replace('linda.pillay', 'sam.peters'), Object.assign(docs, {})); const other = docs['assignments/' + y0].personId;
  if (other !== 'p19') { await finish(s); s = await open(Object.keys(docs).find(k => k.startsWith('roles/') && docs[k].personId === other).slice(6), docs); }
  r = await ev(s, async x => { const v = Store.swapSee(x); if (!v.can) return v.why || 'closed'; try { await Store.swapYes(x); return 'yes'; } catch (e) { return e.code; } }, x0); await s.settle(); docs = await s.docsNow();
  check(['yes', 'serving', 'position', 'service', 'day', 'no', 'learning'].includes(r) && (r !== 'yes' || (docs['assignments/' + x0].personId === other && !('brief' in docs['assignments/' + x0]) && docs['assignments/' + x0].source === 'auto')) && pagesIn(docs) === P0, 'the person asked answers from their own phone (' + r + '): the real places move, no page is written'); await finish(s);
  // someone takes a place they were asked to take
  const asks = JSON.parse(JSON.stringify(start)); asks['serveSwaps/' + tims.id] = { fromId: 'p14', fromName: 'Tim Jacobs', toId: 'p19', toName: 'Sam Peters', serviceId: tims.serviceId, positionId: 'door', status: 'asked', turn: Object.assign({}, start['assignments/' + tims.id]), createdAt: today, updatedAt: today };
  s = await open(SAM, asks); await ev(s, id => { const b = document.createElement('button'); b.dataset.act = 'rosters:takeyes'; b.dataset.id = id; document.querySelector('main').appendChild(b); b.click(); }, tims.id); await s.settle(); docs = await s.docsNow();
  check(docs['assignments/' + tims.id].personId === 'p19' && docs['serveSwaps/' + tims.id].status === 'taken' && pagesIn(docs) === P0, 'someone takes another’s place: no page is written…'); await finish(s);
  s = await open(KAVI, docs); r = await seen(s); check(r.includes([tims.id, tims.serviceId, 'door', 'p19'].join()) && !r.includes([tims.id, tims.serviceId, 'door', 'p14'].join()), '…and another member’s phone shows who took it'); await finish(s);
  s = await open(TIM, JSON.parse(JSON.stringify(start)));
  check(await ev(s, () => { const a = Store.list('assignments').find(x => x.brief), n = window.__fake.writes.length; const c = JSON.parse(JSON.stringify(a)); c.status = 'accepted'; Store.put('assignments', c); Store.remove('assignments', a.id); return window.__fake.writes.length === n && !!Store.get('assignments', a.id); }), 'a line of a page is never saved back or deleted as if it were the place'); await finish(s);
  // consent withdrawn: the name goes, whatever the page says
  s = await open(TIM, paged(church(d => { delete d['directory/p20']; delete d['names/p20']; }))); check(!(await seen(s)).includes('p20') && !(await printed(s, ...ahead)).includes('Govender'), 'somebody who withdrew “Church directory” shows nowhere: a page holds only a number'); await finish(s);
  // a service deleted, and one cancelled
  s = await open(TIM, paged(church(), d => { delete d['services/' + svId(2, 0)]; d['services/' + svId(3, 0)].cancelled = true; }));
  check(!(await seen(s)).includes(svId(2, 0) + ',') && (await printed(s, ...ahead)).includes('"cancelled":true'), 'the places of a service that was deleted show nowhere, though the page still has them; a cancelled one says so'); await finish(s);

  /* ---------- as before, wherever the pages can't be used ---------- */
  const asBefore = async (what, d, tweak) => {
    s = await session(TIM, d, { fake: tweak });
    const ok = await wait(s, n => Store.list('assignments').length > n && !window.__fake.listening().some(l => l.list === 'rosterPages') && !Store.rosterOnPages(), 60); await s.settle();
    check(ok && (await seen(s)) === was.member.seen, what + ': the whole list, as before'); await ev(s, () => { window.__fake.denied = window.__fake.denied.filter(x => !/rosterPages/.test(x)); }); await finish(s);
  };
  await asBefore('a month’s page is missing', paged(church(), d => { delete d['rosterPages/' + R.ymAdd(ym0, 1)]; }));
  await asBefore('the pages are switched off', paged(church(), d => { d['rosterPages/now'].off = true; }));
  await asBefore('the older rules', paged(church()), { beforePages: true });
  await asBefore('the index was never made', paged(church()), { noIndex: true });
  s = await open(TIM, church(d => { delete d['rosterConfig/main'].draftsOn; })); check(!(await ev(s, () => window.__fake.listening().some(l => l.list === 'rosterPages'))) && (await seen(s)) === was.member.seen, 'drafts not switched on in that church: as before, and no page is asked for'); await finish(s);
  // while the page is open: switched off, then the names closed
  s = await open(TIM, paged(church())); await ev(s, () => { window.__least = Store.list('assignments').length; window.__watch = setInterval(() => { window.__least = Math.min(window.__least, Store.list('assignments').length); }, 5); });
  await ev(s, () => { window.__fake.docs['rosterPages/now'].off = true; window.__fake.redeliver(); }); const over = await wait(s, () => !Store.rosterOnPages() && !window.__fake.listening().some(l => l.list === 'rosterPages')); await s.settle();
  r = await ev(s, () => { clearInterval(window.__watch); return window.__least; }); check(over && r > 60 && (await seen(s)) === was.member.seen, 'switched off while the page is open: over to the whole list, and the roster is never empty in between (' + r + ')'); await finish(s);
  s = await open(TIM, paged(church())); await ev(s, () => { window.__fake.docs['settings/church'].crewView = false; window.__fake.redeliver(); }); await wait(s, () => Store.list('assignments').every(a => a.personId === 'p14'));
  check(await ev(s, () => Store.list('assignments').length > 0 && Store.list('assignments').every(a => a.personId === 'p14') && !Store.rosterOnPages() && !window.__fake.listening().some(l => l.list === 'rosterPages')), '“Volunteers see who else is serving” switched off: everybody else’s places leave the phone at once');
  await ev(s, () => { window.__fake.denied = window.__fake.denied.filter(x => !/rosterPages|assignments/.test(x)); }); await finish(s);
  // offline from the device's own copy of the pages, and a used-up day
  s = await open(TIM, paged(church())); const before = await seen(s); await s.page.waitForLoadState('networkidle'); await s.page.context().setOffline(true); await wait(s, () => Store.offline()); check((await seen(s)) === before && before.length > 2000, 'no signal: the roster stays'); await s.page.context().setOffline(false); await finish(s);

  /* ---------- a department's leader ---------- */
  const lead = d => { // a draft month with gaps, and a team that has been serving for a while
    const last = R.monthOf(dateOf(12)); list(d, 'assignments').filter(a => a.periodId === last).forEach((a, i) => { const x = d['assignments/' + a.id]; x.state = 'draft'; x.status = 'pending'; if (a.teamId === 'welcome' && i % 2) delete d['assignments/' + a.id]; });
    d['rosterPeriods/' + last] = { state: 'draft', teams: { welcome: 'draft' } };
    // next month: nothing in it and no record (it may be opened early); tomorrow: a service with someone at the door who hasn't answered
    // (today on the last day of a month: tomorrow is then in the month that has no record, where a leader may change nothing)
    const next1 = R.ymAdd(ym0, 1), sum = R.monthOf(R.addDays(today, 1)) === ym0 ? R.addDays(today, 1) : today; list(d, 'services').filter(x => R.monthOf(x.date) === next1).forEach(x => { list(d, 'assignments').filter(a => a.serviceId === x.id).forEach(a => delete d['assignments/' + a.id]); }); delete d['rosterPeriods/' + next1];
    d['services/svsoon'] = { date: sum, time: '23:59', slot: '23:59', name: 'Prayer evening', createdAt: 'x', updatedAt: 'x', _at: { seconds: OLD } };
    d['assignments/asoon'] = { serviceId: 'svsoon', positionId: 'door', personId: 'p20', status: 'pending', state: 'published', source: 'manual', teamId: 'welcome', periodId: R.monthOf(sum), createdAt: 'x', updatedAt: 'x', _at: { seconds: OLD } };
    d['groups/gdoor'] = { kind: 'lineup', name: 'Door A', teamId: 'welcome', memberIds: ['p18', 'p24'], seats: [{ id: 'p18', p: 'door', n: 'David S.' }, { id: 'p24', p: 'door', n: 'Elsa M.' }], times: ['17:00'], every: 'monthly', weeks: '', ifAway: 'standin', leaderId: '', order: 1, createdAt: R.addDays(today, -300) }; d['teams/welcome'].lineupNames = { gdoor: 'Door A' }; d['teams/welcome'].lineupLeads = {}; d['rosterConfig/main'].remindOn = true;
    list(d, 'services').filter(x => x.time === '17:00' && x.date < today).forEach((x, i) => { if (i % 4 === 0) ['p18', 'p24'].forEach((p, j) => { const t = d['assignments/a' + x.id + j]; if (t) Object.assign(t, { personId: p, lineupId: 'gdoor', status: 'accepted' }); }); });
  };
  const leaderSays = async s => {
    await s.go('rosters/team'); await wait(s, () => !!document.querySelector('.ro-month')); if (await ev(s, () => Store.rosterOnPages())) await wait(s, () => Store.rosterBackHas(12)); await s.settle();
    return ev(s, async () => {
      const L = c => Store.list(c), pool = Store.get('teamPools', 'welcome'), rest = { positions: L('positions'), services: L('services'), assignments: L('assignments'), specialSlots: [], noCommunion: [], groups: L('groups'), slotName: x => x, cancelled: [], rosterDouble: Store.rosterExtras().rosterDouble };
      const full = RosterCore.fromPool(pool, rest), own = Object.assign({}, full, { positions: full.positions.filter(p => p.teamId === 'welcome'), allPositions: full.positions }), svcs = L('services').filter(x => x.date >= Hub.today()), last = svcs.map(x => x.date.slice(0, 7)).sort().pop();
      const fill = RosterCore.autoFill(own, svcs.filter(x => x.date.slice(0, 7) === last).map(x => x.id), {});
      return { n: fill.assignments.length, fill: JSON.stringify([fill.assignments.map(a => [a.serviceId, a.positionId, a.personId, a.reason, a.lineupId]), fill.gaps, fill.lineups]),
        cand: JSON.stringify(svcs.map(x => ['door', 'greet'].map(p => RosterCore.candidates(full, x, p, {}).map(c => [c.personId, c.level, c.why, (c.elsewhere || []).length])))), over: JSON.stringify(RosterCore.overcommitted(full)),
        rota: JSON.stringify(svcs.map(x => RosterCore.lineupDue(full, 'welcome', x, { all: true }))), page: document.querySelector('main').innerText, late: JSON.stringify(Store.list('messages').filter(m => m.roster === 'unanswered').map(m => [m.id, m.to, (m.turns || []).slice().sort()]).sort()),
        early: [1, 2, 3, 4].map(n => RosterCore.ymAdd(Hub.today().slice(0, 7), n)).map(m => Store.mayOpenEarly(m, 'welcome') + ' ' + RosterCore.openable([m], { periods: L('rosterPeriods'), assignments: L('assignments'), services: L('services') }).length).join(), today: JSON.stringify(Today.page({ services: L('services'), teams: L('teams'), periods: L('rosterPeriods'), assignments: L('assignments'), positions: L('positions'), specialSlots: [], noCommunion: [] }, svcs[0].date, { led: ['welcome'] })) };
    });
  };
  s = await open(CLARE, church(lead)); await wait(s, () => Store.list('groups').length > 0); const wl = await leaderSays(s); await finish(s);
  s = await open(CLARE, paged(church(lead))); await wait(s, () => Store.list('groups').length > 0); const pl = await leaderSays(s); r = await how(s);
  check(r.on && !r.asks.some(x => /^assignments [3-9]\d\d$/.test(x)), 'a department’s leader is on the pages too: their own departments’ places, drafts and who said no beside them (' + r.asks.join(', ') + ')');
  check(wl.n > 3 && pl.fill === wl.fill, 'Fill the gaps for me gives the same (' + wl.n + ' places)'); check(pl.cand === wl.cand, 'Who could serve: the same people, colours and reasons'); check(pl.over === wl.over && wl.over.length > 40, 'may be overcommitted: the same'); check(pl.rota === wl.rota && wl.rota.includes('gdoor'), 'whose turn it is among the teams: the same');
  check(pl.page === wl.page, 'My department reads the same'); check(pl.early === wl.early && / 1/.test(wl.early), 'which months may be opened early: the same (' + pl.early + ')'); check(pl.today === wl.today, 'Serving today: the same'); check(pl.late === wl.late && wl.late.includes('"asoon"'), '“Still to answer”: the same notes, about the same places (' + pl.late + ')');
  check((await seen(s)) === (await (async () => { const t = await open(CLARE, church(lead)), v = await seen(t); await finish(t); return v; })()), 'every coming place, drafts too: the same');
  // taking someone off a published place: the place, its note and its line in one write
  const off = await ev(s, () => { const a = Store.list('assignments').find(x => x.teamId === 'welcome' && x.state === 'published' && x.status !== 'declined' && !x.lineupId && Store.get('services', x.serviceId).date > Hub.today() && x.personId !== 'p15'); window.__n = window.__fake.writes.length; Store.remove('assignments', a.id); return a.id; }); await s.settle(); docs = await s.docsNow();
  r = await ev(s, () => window.__fake.writes.slice(window.__n).filter(w => w.some(p => /assignments/.test(p)))[0]);
  check(!docs['assignments/' + off] && !lineIn(docs, off) && r.length === 3 && r.some(p => /^rosterPages\//.test(p)) && r.includes('goneStaff/assignments~' + off) && !(await ev(s, id => Store.get('assignments', id), off)), 'the leader takes someone off: the place, its note and its line go in one write'); await finish(s);
  s = await open(CLARE, paged(church())); await wait(s, () => Store.rosterOnPages()); const off2 = await ev(s, () => { window.__fake.beforePages = true; const a = Store.list('assignments').find(x => x.teamId === 'welcome' && x.state === 'published' && x.status !== 'declined' && Store.get('services', x.serviceId).date > Hub.today() && x.personId !== 'p15'); Store.remove('assignments', a.id); return a.id; }); await s.settle(); docs = await s.docsNow();
  check(!docs['assignments/' + off2] && !!lineIn(docs, off2) && !(await ev(s, id => Store.get('assignments', id), off2)), 'a page that may not be changed never stops a deletion; the person doesn’t come back on the leader’s screen'); await ev(s, () => { window.__fake.beforePages = false; window.__fake.denied = window.__fake.denied.filter(x => !/rosterPages/.test(x)); }); await finish(s);

  // Home's question about days away (F3, 1 Jan 2027): never for a roster that is out, also where its month has no record – from the pages as from the whole list
  const nextYm = R.ymAdd(ym0, 1), asking = more => church(d => { Object.assign(d['rosterConfig/main'], { dueDay: 28, promptDays: 28 }); delete d['rosterPeriods/' + nextYm]; if (more) more(d); });
  const empty = d => list(d, 'assignments').filter(a => a.periodId === nextYm).forEach(a => delete d['assignments/' + a.id]);
  for (const [what, more, want] of [['people scheduled next month and no record of it', null, ''], ['nobody scheduled and no record', empty, 'welcome']]) for (const on of [false, true]) {
    s = await open(CLARE, on ? paged(asking(more)) : asking(more)); await wait(s, () => Store.rosterHere());
    r = await ev(s, () => ({ on: Store.rosterOnPages(), ask: Store.awayPrompts().map(p => p.teamId).join() })); check(r.on === on && r.ask === want, what + ', ' + (on ? 'from the pages' : 'from the whole list') + ': the leader is ' + (want ? 'asked' : 'not asked') + ' about days away'); await finish(s);
  }

  /* ---------- the month's end ---------- */
  const eve = new Date(Date.UTC(+ym0.slice(0, 4), +ym0.slice(5, 7), 0, 21, 30)).toISOString(), next = R.ymAdd(ym0, 1);   // 23:30 on the church's clock, the last day of this month…
  for (const [day, from] of [[eve, ym0], [new Date(+new Date(eve) + 3600e3).toISOString(), next]]) {
    s = await session(TIM, paged(church()), { date: day }); await wait(s, () => typeof Store !== 'undefined' && Store.rosterOnPages && Store.rosterOnPages());
    r = await ev(s, () => [...new Set(Store.list('assignments').filter(a => a.brief).map(a => a.periodId))].sort()[0]); check(r >= from && (from === next ? r === next : true), 'the church’s clock decides the month: at ' + day.slice(11, 16) + ' UTC the first page is ' + r); await finish(s);
  }

  /* ---------- the church office's app keeps them right ---------- */
  const quiet = s => s.page.waitForTimeout(21500), look = (s, full) => ev(s, f => Store.rosterPagesCheck(f), !!full);
  s = await open(SIPHO, church(d => { d['assignments/dr1'] = { serviceId: svId(4, 0), positionId: 'tea', personId: 'p20', status: 'pending', state: 'draft', periodId: dateOf(4).slice(0, 7), teamId: 'hosp', _at: { seconds: OLD } }; }));
  check((await look(s)).why === 'later' && !keys(await s.docsNow(), 'rosterPages/').length, 'the first time: not before what this phone has just heard has been quiet for 20 seconds');
  const made = await wait(s, () => !!window.__fake.docs['rosterPages/now'], null, 40000); await s.settle(); docs = await s.docsNow(); const months = keys(docs, 'rosterPages/2').map(k => k.slice(12)).sort();
  check(made && !wrong(docs).length && docs['rosterPages/now'].months.join() === months.join() && months.length > 14, 'then it makes them by itself: a page for each month there is a roster (' + months.length + '), each line right, and “now” names them');
  const order = (await ev(s, () => window.__fake.writes)).map((w, i) => [i, w]).filter(x => x[1].some(p => /^rosterPages/.test(p))); check(order[order.length - 1][1].includes('rosterPages/now') && !order.slice(0, -1).some(x => x[1].includes('rosterPages/now')), '“now” is written last, after the pages were read back');
  check(!lineIn(docs, 'dr1') && !/Peters|Fair|accepted|declined|draft/.test(pagesIn(docs)), 'no draft, name, answer or reason on them'); check(keys(docs, 'audit/').some(k => /^Put the roster on small pages: \d+ months, \d+ scheduled positions$/.test(docs[k].action)), 'the audit log says so, with counts only');
  check((await ev(s, () => { const x = Store.rosterPagesState(); return x.on && x.months.length > 14 && !!x.checked && x.why === ''; })), 'the screens can ask how it stands');
  // the office changes someone: heard by others at once, folded in after 20 seconds; mark moves on
  const c1 = list(docs, 'assignments').find(a => a.serviceId === svId(5, 1) && a.positionId === 'tea' && a.status !== 'declined'), mark1 = docs['rosterPages/now'].mark.seconds;
  await ev(s, id => { const a = JSON.parse(JSON.stringify(Store.get('assignments', id))); a.personId = 'p26'; a.status = 'pending'; Store.put('assignments', a); }, c1.id); await s.settle(); check(lineIn(await s.docsNow(), c1.id).includes(c1.personId), 'the office puts someone else there: the page isn’t touched in that write…');
  await wait(s, id => Object.keys(window.__fake.docs).some(k => /^rosterPages\/2/.test(k) && /\|p26/.test((window.__fake.docs[k].t || {})[id] || '')), c1.id, 40000); docs = await s.docsNow();
  check(!wrong(docs).length && docs['rosterPages/now'].mark.seconds > mark1 && docs['rosterPages/now'].mark.seconds > docs['assignments/' + c1.id]._at.seconds, '…it is folded in by itself, and the mark moves past it');
  // taken off by the office: in the same write
  await ev(s, id => { window.__n = window.__fake.writes.length; Store.remove('assignments', id); }, c1.id); await s.settle(); docs = await s.docsNow(); check(!lineIn(docs, c1.id) && (await ev(s, () => window.__fake.writes.slice(window.__n).filter(w => w.some(p => /assignments/.test(p)))[0].length)) === 3, 'the office takes someone off: their line goes in the same write');
  // a month published, and published again
  await ev(s, () => Store.publishRosterMonth(Store.get('services', Store.get('assignments', 'dr1').serviceId).date.slice(0, 7))); await wait(s, () => Object.keys(window.__fake.docs).some(k => /^rosterPages\/2/.test(k) && !!(window.__fake.docs[k].t || {}).dr1)); await s.settle(); docs = await s.docsNow();
  check(!!lineIn(docs, 'dr1') && docs['rosterPages/now'].mark.seconds < docs['assignments/dr1']._at.seconds, 'a month is published: its page at once, with the mark left as it was, so nobody misses it');
  await ev(s, sid => { Store.put('assignments', { id: 'dr2', serviceId: sid, positionId: 'greet', personId: 'p22', status: 'pending', state: 'draft', source: 'manual', teamId: 'welcome', periodId: Store.get('services', sid).date.slice(0, 7) }); }, svId(4, 0)); await s.settle(); check(!lineIn(await s.docsNow(), 'dr2'), 'a new draft in it: not on the page…');
  await ev(s, () => Store.publishRosterMonth(Store.get('services', Store.get('assignments', 'dr1').serviceId).date.slice(0, 7))); await wait(s, () => Object.keys(window.__fake.docs).some(k => /^rosterPages\/2/.test(k) && !!(window.__fake.docs[k].t || {}).dr2)); await s.settle(); docs = await s.docsNow();
  check(!!lineIn(docs, 'dr2') && !wrong(docs).length, '…until the month is published again'); const paged1 = docs;
  await ev(s, () => { window.__fake.docs['rosterPages/now'].extra = 0; }); await finish(s);

  // the office deletes a service: its lines leave the page before the service goes, or Undo would bring the service back with people who are no longer on it
  const gone1 = svId(3, 0), gm = R.monthOf(dateOf(3)), onPage = (d, sid) => keys(d, 'rosterPages/2').reduce((n, k) => n + Object.values(d[k].t || {}).filter(l => l.startsWith(sid + '|')).length, 0);
  const delSvc = (s, sid) => ev(s, id => { window.__n = window.__fake.writes.length; const b = document.createElement('button'); b.dataset.act = 'rosters:delsvcgo'; b.dataset.s = id; document.querySelector('main').appendChild(b); b.click(); b.remove(); }, sid);
  const svcGone = (s, sid) => wait(s, id => !window.__fake.docs['services/' + id], sid), noNew = s => ev(s, () => { window.__fake.denied = window.__fake.denied.filter(x => !/rosterPages/.test(x)); });
  s = await open(SIPHO, paged(church(), d => { const a = list(d, 'assignments').find(x => x.serviceId === gone1 && x.status !== 'declined' && x.personId !== 'p14'); Object.assign(d['assignments/' + a.id], { status: 'declined', _at: { seconds: secs - 60 } }); }));   // one of them said no a minute ago: the page doesn't know yet
  await look(s); docs = await s.docsNow(); const lines0 = onPage(docs, gone1); await delSvc(s, gone1); const went = await svcGone(s, gone1); docs = await s.docsNow();
  r = (await ev(s, () => window.__fake.writes.slice(window.__n))).map((w, i) => [i, w]); const pw = r.filter(x => x[1].some(p => /^rosterPages\//.test(p))), last = f => Math.max(...r.filter(x => x[1].some(f)).map(x => x[0]));
  check(went && lines0 > 2 && !list(docs, 'assignments').some(a => a.serviceId === gone1) && onPage(docs, gone1) === 0, 'the office deletes a service: no page holds a line of it any more (' + lines0 + ' before, ' + onPage(docs, gone1) + ' after), nor of somebody who had just said no');
  check(pw.length === 1 && pw[0][1].join() === 'rosterPages/' + gm && pw[0][0] > last(p => /^delete assignments\//.test(p)) && last(p => /^delete assignments\//.test(p)) > 0 && pw[0][0] < last(p => p === 'delete services/' + gone1), '…in one write, after its places and before the service itself (' + pw.length + ')');
  await s.page.click('#undo-bar [data-undo]'); await wait(s, id => !!window.__fake.docs['services/' + id], gone1); docs = JSON.parse(JSON.stringify(await s.docsNow()));
  // a page that may not be changed, or isn't there, never stops a service from being deleted
  await ev(s, () => { window.__fake.beforePages = true; }); await delSvc(s, svId(4, 0)); check(await svcGone(s, svId(4, 0)) && await ev(s, () => window.__fake.denied.some(x => /rosterPages/.test(x))), 'a page that refuses never stops a service from being deleted'); await ev(s, () => { window.__fake.beforePages = false; });
  await ev(s, m => { delete window.__fake.docs['rosterPages/' + m]; }, R.monthOf(dateOf(8))); await delSvc(s, svId(8, 0)); check(await svcGone(s, svId(8, 0)) && !(await s.docsNow())['rosterPages/' + R.monthOf(dateOf(8))], '…nor one that isn’t there'); await noNew(s); await finish(s);
  s = await open(TIM, docs); r = await ev(s, id => [Store.rosterOnPages(), !!Store.get('services', id), Store.list('assignments').filter(a => a.serviceId === id).length], gone1);
  check(r[0] && r[1] && r[2] === 0, 'Undo brings the service back: a member sees nobody on it (' + r[2] + ')'); await finish(s);

  // the check mends what is wrong, and leaves alone what somebody else has just taken off
  const mendable = JSON.parse(JSON.stringify(paged1)); delete mendable['rosterPages/now'].extra; const m0 = R.monthOf(dateOf(6)), onM = Object.keys(mendable['rosterPages/' + m0].t);
  const t = mendable['rosterPages/' + m0].t, real = JSON.parse(JSON.stringify(t)); t[onM[0]] = t[onM[0]].replace(/\|p\d+/, '|p99'); delete t[onM[1]]; t.ghost = real[onM[2]]; delete t[onM[3]]; delete mendable['assignments/' + onM[3]];
  s = await open(LINDA, mendable); await ev(s, id => { const a = window.__fake.docs['rosterPages/now']; window.__was = JSON.stringify(a.mark); }, 0);
  await ev(s, ([id, x]) => { Store.list('assignments').length; }, [onM[3], 0]); await quiet(s); r = await look(s, true); await s.settle(); docs = await s.docsNow();
  check(r.ok && lineIn(docs, onM[0]) === real[onM[0]], 'the check mends a line that says the wrong person'); check(lineIn(docs, onM[1]) === real[onM[1]], '…puts back one that is missing'); check(!lineIn(docs, 'ghost'), '…takes out one too many'); check(!lineIn(docs, onM[3]) && !wrong(docs).length, '…and never a line of a place that is gone');
  // this phone's own list is behind (it hasn't heard of the deletion yet): the database is asked before a line is put back
  const gid = onM[4]; await ev(s, ([id, m]) => { const F = window.__fake; F.hold = /./; delete F.docs['assignments/' + id]; delete F.docs['rosterPages/' + m].t[id]; }, [gid, m0]);
  check(await ev(s, id => !!Store.get('assignments', id), gid), 'a leader takes someone off, and this phone hasn’t heard of it yet…'); r = await look(s); await s.settle(); docs = await s.docsNow(); check(r.ok && !lineIn(docs, gid), '…the line is not put back'); await ev(s, () => window.__fake.release());
  // another phone was first
  const g2 = onM[5]; await ev(s, ([id, m]) => { const F = window.__fake; delete F.docs['rosterPages/' + m].t[id]; F.slowGet = new RegExp('^rosterPages/now$'); }, [g2, m0]);
  r = ev(s, () => Store.rosterPagesCheck()); await wait(s, () => (window.__fake.slowGets || []).length > 0); await ev(s, () => { window.__fake.docs['rosterPages/now']._at = { seconds: Date.now() / 1000 + 5 }; window.__fake.letGet(); }); r = await r; check(!r.ok && !lineIn(await s.docsNow(), g2), 'another phone wrote in the meantime: this one writes nothing');
  await quiet(s); r = await look(s); await s.settle(); check(r.ok && lineIn(await s.docsNow(), g2) === real[g2], '…and looks again later');
  r = await look(s); const quietWrites = await ev(s, () => window.__fake.writes.length); await look(s); check(r.ok && r.wrote === 0 && (await ev(s, () => window.__fake.writes.length)) === quietWrites, 'nothing wrong and little changed: nothing is written');
  // off, and on again
  r = await ev(s, () => Store.rosterPagesOff(true)); await s.settle(); check(r.ok && (await s.docsNow())['rosterPages/now'].off === true && (await ev(s, () => { const x = Store.rosterPagesState(); return !x.on && x.why === 'off'; })), 'an Administrator switches the pages off'); await look(s); check((await s.docsNow())['rosterPages/now'].off === true, '…and the check leaves them off');
  await ev(s, m => { window.__fake.docs['rosterPages/' + m].t.ghost2 = 'x|door|p14'; }, m0); r = await ev(s, () => Store.rosterPagesOff(false)); await s.settle(); docs = await s.docsNow(); check(r.ok && docs['rosterPages/now'].off === false && !wrong(docs).length, 'on again: only after every page has been checked'); await finish(s);
  s = await open(SIPHO, JSON.parse(JSON.stringify(docs))); check(await ev(s, () => Store.rosterPagesOff(true).then(() => false, () => true)), 'a Roster coordinator can’t switch them off'); await finish(s);
  s = await open(TIM, JSON.parse(JSON.stringify(docs))); check(await ev(s, () => Store.rosterPagesCheck(true).then(() => false, () => true)) && !(await ev(s, () => window.__fake.writes.some(w => w.some(p => /^rosterPages/.test(p))))), 'a member’s phone never writes one'); await finish(s);
  // a build that doesn't read back right, no index, and another phone already made them
  s = await open(LINDA, church()); await ev(s, () => { window.__fake.afterApply = ops => { ops.forEach(o => { if (/^rosterPages\/2/.test(o.path)) { const t = window.__fake.docs[o.path].t; delete t[Object.keys(t)[0]]; } }); }; });
  await wait(s, () => Object.keys(window.__fake.docs).some(k => /^audit\//.test(k) && /^Tried to put/.test(window.__fake.docs[k].action)), null, 40000); await s.settle(); docs = await s.docsNow(); check(!docs['rosterPages/now'] && keys(docs, 'rosterPages/2').length > 14 && keys(docs, 'audit/').some(k => /^Tried to put the roster on small pages/.test(docs[k].action)), 'pages that don’t read back right are never used: no “now”, and the audit log says so');
  await ev(s, () => { window.__fake.afterApply = null; }); check((await look(s)).why === 'later' && !(await s.docsNow())['rosterPages/now'], '…and it isn’t tried again the same day'); await finish(s);
  s = await open(LINDA, church()); await ev(s, () => { window.__fake.noIndex = true; }); await quiet(s); r = await look(s); check(r.why === 'index' && !keys(await s.docsNow(), 'rosterPages/').length && (await ev(s, () => Store.rosterPagesState().why)) === 'index', 'no index: no page is made, and the screens can say why'); await finish(s);

  /* ---------- why a full download happened ---------- */
  // what waits on the device, and what has gone with the usage record already
  const noted = async s => { await ev(s, () => window.dispatchEvent(new Event('pagehide'))); await s.settle(); return ev(s, () => { const out = {}, add = y => Object.keys(y || {}).forEach(l => { out[l] = (out[l] || 0) + y[l]; });
    const k = Object.keys(localStorage).find(x => /^church_hub_reads_day/.test(x)), o = JSON.parse(localStorage.getItem(k) || '{}'); Object.values(o.p || {}).forEach(d => Object.values(d).forEach(x => add(x.y)));
    Object.keys(window.__fake.docs).filter(x => /^appUse\//.test(x)).forEach(x => Object.values(window.__fake.docs[x].days || {}).forEach(d => add((d.q || {}).y))); return JSON.stringify(out); }); };
  const users = async (s, email) => { await ev(s, e => { window.__fake.setUser({ email: e, emailVerified: true }); window.__fake.nextUser = { email: e, emailVerified: true }; return firebase.auth().signInWithPopup(); }, email); await wait(s, () => !!Hub.user() && Store.list('services').length > 0); await s.settle(); };
  // signing out throws away what was counted and not sent yet (as it always did), so it is sent first (the usage record starts a few seconds after signing in)
  const leave = async s => { await wait(s, () => UsageRecord.saved().then(() => UsageRecord.flush(true)), null, 15000); await s.settle(); await ev(s, () => Store.live.signOut()); await wait(s, () => !Hub.user()); };
  s = await open(LINDA, church()); r = await noted(s); check(r === '{"n":1}', 'a new device: one full download, whatever the number of lists (' + r + ')');
  await leave(s); const left = await ev(s, () => Object.keys(localStorage).filter(k => /^church_hub_left/.test(k)).map(k => localStorage.getItem(k)).join()); check(/^left [0-9a-z]{2}$/.test(left), 'signing out leaves a word and two characters on the device, never the address (“' + left + '”)');
  await users(s, LINDA); r = await noted(s); check(JSON.parse(r).s === 1 && !(await ev(s, () => Object.keys(localStorage).some(k => /^church_hub_left/.test(k)))), 'signed in again: that is the reason, and the note is gone (' + r + ')');
  await leave(s); await users(s, 'thandi.mokoena@example.com'); r = JSON.parse(await noted(s)); check(r.a === 1 && r.s === 1 && r.n === 1 && Object.keys(r).length === 3, 'another account on this device: one more reason, each of the three once (' + JSON.stringify(r) + ')'); await finish(s);

  /* ---------- the screens: How phones load the roster, Church health, and an earlier month with no signal ---------- */
  const card = s => ev(s, () => { const c = document.getElementById('setup-pages'); return c ? c.textContent : ''; });
  s = await open(LINDA, paged(church())); await quiet(s); await look(s, true); await s.go('rosters/setup');
  check(!!(await s.page.$('#setup-pages:not([open])')), 'Set up: an Administrator has “How phones load the roster”, folded');
  await s.page.click('#setup-pages summary'); check(/On \d+ small pages, last checked today at \d\d:\d\d/.test(await card(s)), '…it says how many pages and when they were checked (' + (await card(s)) + ')');
  await s.page.click('[data-act="rosters:pagescheck"]'); check(await wait(s, () => /up to date/.test(document.body.textContent), null, 30000), '…Check the roster pages looks and says so');
  await s.page.click('[data-act="rosters:pagesoff"]'); check((await s.page.textContent('[data-act="rosters:pagesoff"]')).includes('Tap again') && !(await s.docsNow())['rosterPages/now'].off, '…the old way asks once');
  await s.page.click('[data-act="rosters:pagesoff"]'); await wait(s, () => !!document.querySelector('[data-act="rosters:pageson"]')); check((await s.docsNow())['rosterPages/now'].off === true && /Switched off/.test(await card(s)), '…then switches the pages off');
  await quiet(s); await s.page.click('[data-act="rosters:pageson"]'); await wait(s, () => !!document.querySelector('[data-act="rosters:pagesoff"]'), null, 30000); check((await s.docsNow())['rosterPages/now'].off === false, '…and Use the pages again switches them back on'); await finish(s);
  s = await open('thandi.mokoena@example.com', paged(church())); await s.go('rosters/setup'); check(!(await card(s)), 'a Pastor who is not an Administrator has no such box'); await finish(s);
  s = await open(LINDA, church()); await ev(s, () => { window.__fake.noIndex = true; }); await quiet(s); await look(s); await s.go('home'); await ev(s, () => Hub.render());
  check(await wait(s, () => /The roster loads the slow way/.test((document.getElementById('health-card') || {}).textContent || '')), 'no index: Church health has one line');
  await s.page.click('#health-card a[href="#/rosters/setup/pages"]'); await wait(s, () => !!document.querySelector('#setup-pages[open]'));
  check(/database index/.test(await card(s)) && !!(await s.page.$('#setup-pages a[href*="ROSTER-REMINDERS"]')), '…which opens the box: the missing index, with the steps'); await finish(s);
  s = await open(TIM, paged(church())); await s.go('me/serve'); await s.page.click('.page-head details.menu > summary'); await s.page.click('[data-act="rosters:print"]');
  await ev(s, () => { Store.rosterHas = l => l.every(m => m >= Hub.today().slice(0, 7)); Store.rosterMonths = () => new Promise(() => {}); });   // as a phone that never fetched the earlier months
  await s.page.fill('#ro-pstart', q[0]); await s.page.dispatchEvent('#ro-pstart', 'change');
  check(/^Fetching \S+ \d{4} …$/.test(await s.page.textContent('#ro-pn')) && await ev(s, () => document.getElementById('ro-pgo').disabled), 'Print an earlier month still being fetched: it names the month, and the buttons are off');
  await s.page.context().setOffline(true); await s.page.click('[data-act="rosters:printshape"][data-v="portrait"]');
  check((await s.page.textContent('#ro-pn')).includes('This month isn’t on your phone') && await ev(s, () => document.getElementById('ro-pgo').disabled && document.getElementById('ro-pdl').disabled), 'Print an earlier month with no signal: it says so, and the buttons are off');
  await s.page.context().setOffline(false); await ev(s, () => Hub.closeModal()); await finish(s);
};
