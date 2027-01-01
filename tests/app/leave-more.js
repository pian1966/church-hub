/* Church & Trellis – browser test, part: Leave – cover rules and blocked days, and the stand-in approver.
 * One part of tests/app.test.js, which starts the browser and runs every part in turn: node tests/app.test.js */
'use strict';
// Home shows the first 8 To do lines: fewer apps on, so Leave's lines are among them
function lcFewSeed(seed) {
  const d = JSON.parse(JSON.stringify(seed));
  d['settings/church'].modules = Object.assign({}, d['settings/church'].modules, { board: false, market: false, rosters: false });
  return d;
}
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session } = ctx;
  let docs, s;
  /** Thandi's leave page, and Change on her booking. It is a few days ahead: in the last days of a leave year it is on the next year's tab. */
  const toChange = async s => {
    await s.go('leave/staff/p02'); await s.page.waitForSelector('nav.seg a.on');
    if (!(await s.page.$('[data-act="leave:change"]'))) await s.page.click('nav.seg a.on + a[href^="#/leave/staff/p02/"]');
    await s.page.click('[data-act="leave:change"]');
  };
  console.log('Leave – cover rules and the stand-in approver:');
  s = await session('linda.pillay@example.com', seedDocs()); await s.go('leave');
  const leaveTabs = await s.page.$$eval('main nav.seg a', l => l.map(a => a.getAttribute('href')).join());
  check(leaveTabs === '#/leave/dashboard,#/leave/approvals,#/leave/away,#/leave/team', 'Leave has four tabs: Dashboard, Approvals, Who’s away and Team balances (' + leaveTabs + ')');
  check(await s.page.evaluate(() => { const b = [...document.querySelectorAll('main .page-head .btns > *')]; return b.length === 2 && b[0].matches('.btn.main[data-act="leave:request"]') && b[1].matches('details.menu') && !!b[1].querySelector('a[href="#/leave/settings"]') && !!b[1].querySelector('a[href="#/leave/elvanto"]'); }), 'Book leave is the main button, with Settings and Elvanto behind ☰');
  await s.go('leave/staff/p04');
  check(await s.page.evaluate(() => { const m = document.querySelector('main .page-head details.menu'); return !!m && !!m.querySelector('[data-act="leave:print"]') && !!m.querySelector('[data-act="leave:staffcsv"]') && !!m.querySelector('a[href="#/people/p/p04"]'); }), 'one person’s leave: Print report, Download report and Profile are behind ☰');
  await s.page.setViewportSize({ width: 390, height: 844 }); await s.go('leave/staff/p02'); await s.page.waitForSelector('nav.seg a.on');
  check(await s.page.$$eval('main .table-wrap, main table', l => l.every(e => e.scrollWidth <= e.clientWidth + 1)) && await s.page.evaluate(() => document.documentElement.scrollWidth <= 391), 'one person’s leave at 390px: nothing slides sideways');
  check(await s.page.evaluate(() => { const c = document.querySelector('.lv-bal tbody td:nth-child(2)'); return !!c && getComputedStyle(c, '::before').content.includes('Allowance'); }), '…and each figure still says what it is');
  for (const lang of ['en', 'xh', 'st']) {   // the row that adds an adjustment
    await s.page.evaluate(l => new Promise(r => { Store.pref('lang', l); I18n.set(l); setTimeout(() => { Hub.render(); r(); }, 400); }), lang); await s.page.waitForSelector('#adj-n');
    const row = await s.page.evaluate(() => {
      const box = document.getElementById('adj-n').closest('label').parentElement, w = box.getBoundingClientRect(), parts = [...box.children].map(e => e.getBoundingClientRect());
      const inner = [...box.querySelectorAll('input, select, .find-in, .btn')].filter(e => e.offsetWidth > 2 && getComputedStyle(e).opacity !== '0').map(e => e.getBoundingClientRect());
      const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
      return { why: Math.round(document.getElementById('adj-n').getBoundingClientRect().width), over: parts.some((a, i) => parts.slice(i + 1).some(b => hit(a, b))), out: inner.concat(parts).some(r => r.right > w.right + 1 || r.left < w.left - 1),
        cut: [...box.querySelectorAll('label')].some(l => l.scrollWidth > l.clientWidth + 1) };
    });
    check(row.why >= 200 && !row.over && !row.out && !row.cut, 'Adjustments at 390px (' + lang + '): the Why box is wide enough to write in and nothing overlaps ' + JSON.stringify(row));
  }
  await s.page.evaluate(() => new Promise(r => { Store.pref('lang', 'en'); I18n.set('en'); setTimeout(() => { Hub.render(); r(); }, 200); }));
  await s.page.setViewportSize({ width: 1280, height: 900 });
  check(await s.page.isVisible('.lv-bal thead'), '…while on a computer it is still a table');
  await s.go('leave/settings/rules');
  check(await s.page.isVisible('#ls-rules') && (await s.page.$$('.ls-rule')).length === 1, 'Leave → Settings shows the cover rules (the demo’s Sunday cover)');
  await s.page.click('[data-act="leave:addrule"][data-preset="christmas"]'); await s.settle();
   await s.settle(); await s.page.waitForTimeout(300);
  docs = await s.docsNow();
  check(docs['leave/config'].rules.length === 2 && docs['leave/config'].rules[1].from === '24 Dec' && docs['leave/config'].rules[1].action === 'Block', 'adding “Christmas” saves a blocking rule for 24–26 Dec');
  const today = await s.page.evaluate(() => Hub.today()), later = await s.page.evaluate(() => LeaveCore.iso(LeaveCore.addDays(new Date(), 7)));
  await s.go('leave/away');
  check(await s.page.isVisible('.lv-wall') && (await s.page.$$('.lv-wall tbody tr')).length >= 5, 'Who’s away opens on the wallchart: a row per staff member and the count of who is away');
  await s.page.click('[data-act="leave:awayview"][data-v="cal"]'); await s.settle();
  check(await s.page.isVisible('.lv-cal') && (await s.page.$$('.lv-cal-cell:not(.lv-empty)')).length >= 28, '…and as a month calendar');
  await s.go('leave/staff/p02');
  check((await s.page.$$('.lv-pm')).length === 12, 'a person’s leave page has a 12-month year planner');
  await s.go('leave/dashboard');
  check(!!(await s.page.$('a[href="#/leave/weekly"]')), 'the Dashboard reminds leave managers to send this week’s “who’s away” email');
  check((await s.page.$$('main .stats .stat')).length === 4 && (await s.text()).includes('Use it or lose it'), 'leave managers get a Dashboard: four numbers, waiting requests, cover, use it or lose it, busiest months, sick leave');
  const [csv] = await Promise.all([s.page.waitForEvent('download'), (async () => { await s.go('leave/team'); await s.page.click('[data-act="leave:payroll"]'); })()]);
  check(/payroll-unpaid-leave/.test(csv.suggestedFilename()), 'Team balances gives the payroll file of unpaid leave');
  await s.go('leave/team');
  check(!!(await s.page.$('.lv-ring')) && (await s.page.$$('.lv-type .lv-big')).length > 0 && (await s.page.$$('td.lt .lv-mini')).length > 0 && (await s.text()).includes('The leave year ends'), 'Team balances shows pictures: the leave-year countdown ring, a bar for each kind of leave and a small bar under each person’s number');
  await toChange(s); await s.page.waitForSelector('#lf-edit', { state: 'attached' });
  await s.page.fill('#lf-note', 'Family visit in George (changed)'); await s.page.dispatchEvent('#lf-note', 'input'); await s.page.click('[data-act="leave:send"]'); await s.settle(); await s.page.waitForTimeout(300);
  docs = await s.docsNow();
  check(Object.keys(docs).some(k => k.startsWith('leaveRequests/') && docs[k].reason === 'Family visit in George (changed)' && docs[k].status === 'Approved'), '“Change” on a request saves the change (an Administrator’s change keeps it approved)');
  await s.go('leave/approvals');
  check(await s.page.isVisible('#standin'), 'Approvals has a stand-in approver panel');
  await s.page.selectOption('#si-who', 'p02'); await s.page.fill('#si-from', today); await s.page.fill('#si-to', later);
  await s.page.click('[data-act="leave:standin"]'); await s.settle(); await s.page.waitForTimeout(300);
  docs = await s.docsNow();
  const thandi = Object.keys(docs).find(k => k.startsWith('roles/') && docs[k].personId === 'p02');
  check(docs['leave/config'].settings.StandInID === 'p02' && docs[thandi].standInTo > Date.now(), 'setting Thandi (a Pastor) as stand-in saves the dates in the leave settings and on her access entry');
  await finish(s);
  docs['leaveRequests/OWN2'] = { staffId: 'p02', type: 'PSL', status: 'Pending', start: '2027-05-03', end: '2027-05-04', reason: 'Own' };
  s = await session(thandi.slice(6), docs); await s.go('leave/approvals');
  const pending = Object.keys(docs).filter(k => k.startsWith('leaveRequests/') && docs[k].status === 'Pending');
  const theirs = pending.find(k => docs[k].staffId !== 'p02'), own = pending.find(k => docs[k].staffId === 'p02');
  check(!!theirs && !!(await s.page.$('[data-act="leave:decide"][data-id="' + theirs.split('/')[1] + '"]')) && !(await s.page.$('[data-act="leave:decide"][data-id="' + (own || 'x').split('/')[1] + '"]')),
    'the stand-in sees Approvals with other people’s waiting leave – not her own');
  const btn = '[data-act="leave:decide"][data-id="' + theirs.split('/')[1] + '"][data-d="Approved"]';
  await s.page.click(btn); await s.settle(); if (await s.page.$(btn)) { await s.page.click(btn); await s.settle(); }   // "Approve anyway" when over the allowance
  await s.page.waitForTimeout(300);
  docs = await s.docsNow();
  check(docs[theirs].status === 'Approved' && docs[theirs].decidedBy && docs['away/' + theirs.split('/')[1]], 'the stand-in approves it (and it counts as away for rosters)');
  check(await s.page.isVisible('#le-to') && (await s.page.inputValue('#le-body')).includes('approved'), 'after deciding, an email to the person is ready to open (or skip)');
  await s.page.click('.dlg-foot [data-act="hub:close"]'); await s.go('me');
  check((await s.text()).includes('Your leave in'), 'a staff member sees what leave they have left on their Me page');
  await finish(s);

  // Dates away: the person themselves, Administrators, the Rector and the people who make rosters – a member who isn't on the staff sees only their own
  const awaySeed = seedDocs(); awaySeed['away/xTim'] = { personId: 'p14', from: '2027-02-01', to: '2027-02-02' };
  s = await session('tim.jacobs@example.com', awaySeed); await s.page.waitForSelector('main h1');
  const timAway = await s.page.evaluate(async () => {
    const fs = firebase.firestore(), r = p => p.then(q => 'saved:' + q.docs.length, e => e.code);
    const out = [await r(fs.collection('away').get()), await r(fs.collection('away').where('personId', '==', 'p14').get())];
    window.__fake.denied.length = 0; return out.join();
  });
  check(timAway === 'permission-denied,saved:1', 'a member who isn’t on the staff can’t read others’ dates away, only their own');
  await finish(s);
  s = await session('lerato.khumalo@example.com', awaySeed); await s.page.waitForSelector('main h1');
  const lerAway = await s.page.evaluate(async () => {
    const fs = firebase.firestore(), r = p => p.then(q => 'saved:' + q.docs.length, e => e.code);
    const out = [await r(fs.collection('away').get()), await r(fs.collection('away').where('personId', '==', 'p06').get())];
    window.__fake.denied.length = 0; return out.join();
  });
  check(/^permission-denied,saved:/.test(lerAway), 'a staff member (with Member access) no longer sees who’s away – only their own (decided 4 Dec 2026)');
  await finish(s);

  // The Leave Manager check (robot/leave-check.js): what the robot found, for Administrators and the Rector; the note in Messages; the robot's card
  console.log('Leave – the Leave Manager check:');
  const lcSeed = seedDocs(), lcNow = new Date(), lcDay = lcNow.getFullYear() + '-' + String(lcNow.getMonth() + 1).padStart(2, '0') + '-' + String(lcNow.getDate()).padStart(2, '0');   // the browser's own day (a result dated tomorrow isn't fresh)
  const lcReq = Object.keys(lcSeed).find(k => k.startsWith('leaveRequests/') && lcSeed[k].status === 'Approved').split('/')[1];
  lcSeed['leaveCheck/result'] = { day: lcDay, ctDay: lcDay, at: new Date().toISOString(), n: 3, lmOnly: ['LRX1|p06|SSL|2031-04-01|2031-04-02|Approved'], ctOnly: [lcReq], lmStaffOut: ['S9'], ctStaffOut: [] };
  s = await session('linda.pillay@example.com', lcSeed); await s.go('leave/check');
  const lcText = await s.text();
  check(lcText.includes('Leave Manager check') && lcText.includes('In Leave Manager only') && lcText.includes('Lerato') && lcText.includes('Support Staff Leave') && lcText.includes('In Church & Trellis only') &&
    lcText.includes('Leave Manager staff number S9') && (await s.page.$$('main table.simple tbody tr')).length === 2,
    'Leave → Leave Manager check lists the booking in Leave Manager only (with the person’s name), the one in Church & Trellis only, and the staff number that couldn’t be matched');
  check(!(await s.page.$('main nav.seg')) && !!(await s.page.$('main a.crumb[href="#/leave/dashboard"]')) && (await s.page.textContent('main h1')).includes('Leave Manager check') && lcText.includes('Church & Trellis’s bookings as they were on'), '…it is a page of its own with a way back, and says how old Church & Trellis’s side was');
  await s.page.waitForTimeout(2500); docs = await s.docsNow();
  const lcCard = docs['leaveCheck/card'] || {};
  check((lcCard.staff || []).some(x => x.id === 'p06' && /@/.test(x.email)) && (lcCard.tell || []).some(x => x.id === 'p01') && !(lcCard.tell || []).some(x => x.id === 'p06'),
    'an Administrator’s app keeps the robot’s card: the staff with their email, and who to tell (Administrators and the Rector – not other staff)');
  // The list of open bookings the robot reads instead of leave requests
  const lcWant = Object.keys(lcSeed).filter(k => k.startsWith('leaveRequests/') && ['Approved', 'Pending'].includes(lcSeed[k].status) && (lcSeed[k].end || lcSeed[k].start) >= lcDay).map(k => k.split('/')[1]).sort();
  const lcOpen = docs['leaveCheck/open'] || {}, lcEntry = /^[A-Za-z0-9_-]{1,60}\|[A-Za-z0-9_-]{1,60}\|[A-Za-z0-9_-]{1,20}\|\d{4}-\d{2}-\d{2}\|\d{4}-\d{2}-\d{2}\|(Approved|Pending)\|(\d{4}-\d{2}-\d{2})?$/;
  const lcReasons = Object.keys(lcSeed).filter(k => k.startsWith('leaveRequests/') && lcSeed[k].reason).map(k => lcSeed[k].reason);
  check(Array.isArray(lcOpen.list) && lcOpen.list.length > 0 && lcOpen.list.every(x => lcEntry.test(x)) && lcOpen.list.map(x => x.split('|')[0]).sort().join() === lcWant.join() &&
    !lcReasons.some(r => lcOpen.list.join().includes(r)) && !!(lcOpen._at && (lcOpen._at.__serverTs || lcOpen._at.seconds)),   // (the stand-in rules accept only the database's time)
    'an Administrator’s app keeps the list of open bookings for the robot: Approved and Pending that haven’t ended, codes and dates only, stamped with the database’s time');
  await toChange(s); await s.page.waitForSelector('#lf-edit', { state: 'attached' });
  await s.page.fill('#lf-start', '2031-09-01'); await s.page.fill('#lf-end', '2031-09-02'); await s.page.dispatchEvent('#lf-end', 'change');
  await s.page.click('[data-act="leave:send"]'); await s.settle(); await s.page.waitForTimeout(2500);
  docs = await s.docsNow();
  check((docs['leaveCheck/open'].list || []).some(x => /\|2031-09-01\|2031-09-02\|/.test(x)), '…and brings it up to date when leave changes while the app is open');
  await finish(s);
  // The Rector's app keeps the list too, once everyone's leave has loaded; "View as" never writes it
  const lcRector = JSON.parse(JSON.stringify(lcSeed)); lcRector['settings/church'].seniorPastorId = 'p02'; delete lcRector['leaveCheck/open'];
  s = await session('thandi.mokoena@example.com', lcRector); await s.page.waitForSelector('main h1');
  for (let i = 0; i < 24 && !((docs = await s.docsNow())['leaveCheck/open']); i++) await s.page.waitForTimeout(500);   // everyone's leave arrives a moment after the page
  check(Array.isArray((docs['leaveCheck/open'] || {}).list) && docs['leaveCheck/open'].list.map(x => x.split('|')[0]).sort().join() === lcWant.join(), 'the Rector’s app keeps the same list of open bookings');
  await finish(s);
  // Only from what the database itself has confirmed: a phone that starts from its own kept copy (days old, perhaps) writes nothing until then –
  // and does write once the database has confirmed it, also when nothing has changed. For an Administrator, and for the Rector.
  const reopen = async (s, prep, arg) => { await s.page.addInitScript(prep, arg); await s.page.reload(); await s.page.waitForSelector('main h1', { timeout: 8000 }); };
  for (const [who, seed, what] of [['linda.pillay@example.com', lcSeed, 'an Administrator'], ['thandi.mokoena@example.com', lcRector, 'the Rector']]) {
    s = await session(who, seed);
    await reopen(s, () => { window.__fake.fromCache = /^leaveRequests$/; }); await s.page.waitForTimeout(5000); await s.settle();
    const early = (await s.docsNow())['leaveCheck/open'];
    await s.page.evaluate(() => window.__fake.confirm()); await s.page.waitForTimeout(2200); await s.settle();
    const late = (await s.docsNow())['leaveCheck/open'];
    check(!early && !!late && late.list.map(x => x.split('|')[0]).sort().join() === lcWant.join(),
      'while everyone’s leave is only this device’s own copy, ' + what + '’s app writes no list; once the database confirms it, with nothing changed, it does');
    await finish(s);
  }
  // Refused by the database: not tried again until the app is next opened. Any other failure (the network) may be tried again
  for (const code of ['permission-denied', 'unavailable']) {
    s = await session('linda.pillay@example.com', lcSeed);
    await reopen(s, code => {
      const fs = firebase.firestore(), doc = fs.doc; window.__openTries = 0;
      fs.doc = p => { const d = doc(p); if (p === 'leaveCheck/open') d.set = () => { window.__openTries++; return Promise.reject(Object.assign(new Error('refused'), { code })); }; return d; };
    }, code);
    const tries = () => s.page.evaluate(() => window.__openTries), nudge = () => s.page.evaluate(id => { window.__fake.docs['leaveRequests/' + id].end = '2031-12-0' + (1 + window.__openTries); window.__fake.redeliver(); }, lcReq);
    for (let i = 0; i < 24 && !(await tries()); i++) await s.page.waitForTimeout(500);
    const first = await tries();
    await nudge(); await s.page.waitForTimeout(2200); await nudge(); await s.page.waitForTimeout(2200);
    const after = await tries();
    check(code === 'permission-denied' ? first === 1 && after === 1 : first >= 1 && after > first,
      code === 'permission-denied' ? 'the database refuses the list: it is tried once, not again at every refresh' : '…but after any other failure it is tried again' + ' (' + first + ', ' + after + ')');
    await finish(s);
  }
  // When everything matches there is still a way in; when the robot has stopped, Administrators are told
  const lcQuiet = JSON.parse(JSON.stringify(lcSeed)); lcQuiet['leaveCheck/result'] = Object.assign({}, lcSeed['leaveCheck/result'], { n: 0, lmOnly: [], ctOnly: [], lmStaffOut: [] });
  s = await session('linda.pillay@example.com', lcQuiet); await s.go('leave/away');
  check(!!(await s.page.$('main .page-head .menu a[href="#/leave/check"]')), 'everything matches: Leave Manager check is still behind ☰');
  await s.go('leave/check');
  check((await s.text()).includes('Everything matches.') && (await s.text()).includes('Last checked'), '…and says everything matches, and when it was last checked');
  await finish(s);
  const lcOld = JSON.parse(JSON.stringify(lcFewSeed(lcSeed))), oldDay = new Date(Date.now() + 2 * 36e5 - 5 * 864e5).toISOString().slice(0, 10);
  lcOld['leaveCheck/result'] = Object.assign({}, lcSeed['leaveCheck/result'], { day: oldDay, ctDay: oldDay });
  s = await session('linda.pillay@example.com', lcOld); await s.go('home'); await s.settle();
  check((await s.text()).includes('The Leave Manager check hasn’t run since') && !!(await s.page.$('ul.todo a[href="#/leave/check"]')) && !(await s.text()).includes('leave bookings to check against Leave Manager'),
    'the robot hasn’t run for 5 days: Home’s To do says since when (not the old count)');
  await s.go('leave/check');
  check((await s.text()).includes('GitHub → Actions → Leave Manager check'), '…and the screen says where to look');
  check((await s.text()).includes('It also waits when no Administrator or the Senior Pastor has opened Church & Trellis for more than 3 days – it then starts again by itself the next morning.'), '…and the likeliest reason: nobody who keeps the list has opened the app');
  await finish(s);
  const lcNone = seedDocs(); delete lcNone['leaveCheck/result'];
  s = await session('linda.pillay@example.com', lcNone); await s.go('leave/away');
  check(!!(await s.page.$('main .page-head .menu a[href="#/leave/settings"]')) && !(await s.page.$('main a[href="#/leave/check"]')), 'no result (the records deleted at switch-over): no Leave Manager check behind ☰');
  await finish(s);
  const lcFew = lcFewSeed(lcSeed);
  s = await session('linda.pillay@example.com', lcFew); await s.go('home'); await s.settle();
  check((await s.text()).includes('3 leave bookings to check against Leave Manager') && !!(await s.page.$('ul.todo a[href="#/leave/check"]')), 'Home’s To do has a line for the bookings to check');
  await s.go('messages');
  check((await s.text()).includes('3 leave bookings don’t match between Leave Manager and Church & Trellis') && !!(await s.page.$('main a[href="#/leave/check"]')),
    'Messages has a note with the count (never a name or a date) and a link to see which');
  await finish(s);
  s = await session('lerato.khumalo@example.com', lcSeed); await s.page.waitForSelector('main h1');
  const lcStaff = await s.page.evaluate(async () => {
    const fs = firebase.firestore(), r = p => p.then(() => 'read', e => e.code);
    const out = [await r(fs.doc('leaveCheck/result').get()), await r(fs.doc('leaveCheck/card').get())];
    window.__fake.denied.length = 0; return out.join();
  });
  check(lcStaff === 'permission-denied,permission-denied', 'other staff can’t read what the robot found, or its card');
  await s.go('leave/check');
  check(!(await s.text()).includes('In Leave Manager only'), '…and the page shows them only their own leave');
  await finish(s);
};
