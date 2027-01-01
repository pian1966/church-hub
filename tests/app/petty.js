/* Church & Trellis – browser test, part: Petty cash screens (js/mod-petty.js; the sums are tested in tests/petty.test.js and the
 * security rules in tests/rules.test.mjs). Sipho is the Keeper, Linda an Administrator, Thandi a Pastor who spends from the office
 * tin, Tim a member who sees nothing. One part of tests/app.test.js: node tests/app.test.js */
'use strict';
const Petty = require('../../js/petty.js');
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session, PNG } = ctx; let r;
  console.log('Petty cash:');
  const seed = seedDocs();
  seed['settings/church'].modules.petty = true;
  const LAST = Petty.monthBefore(new Date().toISOString().slice(0, 7));   // last month: Grace’s wallet is counted for it
  seed['pettyEntries/pe6'].date = LAST + '-10';
  // an old draft of Grace’s dated in that month (the month is closed below), to be dated today when she opens it
  seed['pettyEntries/pd1'] = { tin: 'pt2', type: 'spend', kind: 'paid', taken: 0, amount: 0, what: 'Old draft', category: '', date: LAST + '-05', by: 'p04', status: 'draft', keeperOk: '', secondOk: '', note: '', step: 0 };
  ['pe2', 'pe3', 'pe5'].forEach(id => { seed['pettySlips/' + id] = { data: 'data:image/png;base64,' + PNG.buffer.toString('base64'), at: '2026-11-20 10:00' }; });   // each spend with a slip has its photo
  const tin1 = d => d['pettyTins/pt1'];

  // Sipho, the Keeper: sees every tin, what is waiting, and approves
  let s = await session('sipho.dlamini@example.com', seed);
  await s.go('petty'); let t = await s.text();
  check(/Petty cash/.test(t) && /The office wallet/.test(t) && /Grace’s wallet/.test(t), 'the Keeper sees every tin');
  check(/R1,124\.50/.test(t) && /Cash in the wallet/.test(t), 'each tin shows the cash that should be in it, worked out from its entries');
  check(/Waiting for approval: R1,170/.test(t) && /To pay back/.test(t) === false, 'and what is waiting for approval');
  check(/Slip still to come|slip still to come/.test(t) || /1 slip/.test(t), 'a slip still to come is counted for the Keeper');
  check(await s.page.isVisible('.pc-tin [data-act="petty:topup"]') && !await s.page.isVisible('.pc-tin [data-act="petty:spend"][data-tin="pt2"]'), 'the Keeper can top up; Record a spend is only on a tin they may use');
  const heading = () => s.page.$eval('.pc-head .btns', b => [...b.children].map(k => k.matches('details.menu') ? '☰ ' + [...k.querySelectorAll('.menu-list > *')].map(x => x.getAttribute('data-act') || x.getAttribute('href')).join(',') : (k.classList.contains('main') ? 'main ' : '') + k.getAttribute('data-act')));
  const h = await heading();
  check(h.length === 3 && h[0] === 'main petty:spend' && h[1] === 'petty:topup' && /^☰ #\/petty\/reports,petty:transfer,petty:tins/.test(h[2]), 'the heading: Record a spend (main), Top up, then ☰ with Reports, Move cash and Manage wallets (' + h.join(' | ') + ')');
  check(await s.page.$$eval('main nav.seg a', as => as.map(a => a.getAttribute('href')).join()) === '#/petty,#/petty/waiting,#/petty/spends,#/petty/month' && /^Waiting/.test(await s.page.textContent('main nav.seg a[href="#/petty/waiting"]')), 'four tabs: Wallets, Waiting, All spends and Month end');
  const wide = s.page.viewportSize();
  await s.page.setViewportSize({ width: 390, height: 844 }); await s.page.evaluate(() => { I18n.set('xh'); Hub.render(); }); await s.page.waitForTimeout(200);
  check(await s.page.$eval('.pc-head .btns', b => b.children.length === 2 && Math.abs(b.children[0].offsetTop - b.children[1].offsetTop) < 8 && !!b.querySelector('.menu-list [data-act="petty:topup"]')), 'where Top up does not fit beside Record a spend (isiXhosa on a phone) it goes behind ☰, and the heading stays on one row');
  await s.page.setViewportSize(wide); await s.page.evaluate(() => { I18n.set('en'); Hub.render(); }); await s.page.waitForTimeout(200);
  await s.page.click('.pc-head details.menu > summary'); await s.page.click('.pc-head a[href="#/petty/reports"]'); await s.page.waitForSelector('.pc-rhead');
  check(await s.page.getAttribute('main a.crumb', 'href') === '#/petty' && !(await s.page.$('main nav.seg')) && await s.page.textContent('main h1') === 'Reports', 'Reports opens from ☰, with its way back above the title and no tabs');
  await s.go('petty/waiting'); t = await s.text();
  check(/Printing the Christmas service booklets/.test(t) && /New projector lamp/.test(t), 'Waiting for approval lists the two spends');
  await s.page.click('[data-id="pe3"]'); await s.page.waitForSelector('[data-act="petty:approve"]');
  check(/R320/.test(await s.page.textContent('.pc-viewamt')) && /Thandi Mokoena/.test(await s.page.textContent('.pc-dl')), 'a spend shows its amount and who spent it');
  await s.page.click('[data-act="petty:approve"]'); await s.settle();
  let docs = await s.docsNow();
  check(docs['pettyEntries/pe3'].status === 'approved' && docs['pettyEntries/pe3'].keeperOk === 'p05', 'the Keeper approves a spend within the level');
  await s.page.click('[data-id="pe5"]'); await s.page.waitForSelector('.pc-view');
  check(!await s.page.isVisible('[data-act="petty:approve"]') && /second approver/i.test(await s.page.textContent('.pc-view')), 'over the level, the Keeper’s own approval is not enough: it waits for a second approver');
  await s.page.click('[data-act="hub:close"]');
  // Pay back: the approved "I paid" spend leaves the tin only when the Keeper pays it back
  await s.go('petty/spends'); await s.page.click('[data-id="pe3"]'); await s.page.waitForSelector('[data-act="petty:payback"]');
  await s.page.click('[data-act="petty:payback"]'); await s.settle();
  docs = await s.docsNow();
  check(docs['pettyEntries/pe3'].status === 'reimbursed' && tin1(docs).cash === 112450 - 32000 && docs['pettyEntries/pe3'].paidBy === 'p05', 'Mark as paid back: the cash leaves the tin then, and the tin’s total moves with it');
  // Messages: from step 2b of one shape for notes nothing about petty cash is written – each reader's phone works the note out
  await s.page.waitForTimeout(600); docs = await s.docsNow();
  check(!Object.keys(docs).some(k => k.startsWith('messages/petty_')), 'nothing about petty cash is written to Messages (one shape for notes, step 2b)');
  check(docs['pettyNames/p05'] && docs['pettyNames/p05'].name === 'Sipho Dlamini' && docs['pettyNames/p02'] && docs['pettyNames/p02'].name === 'Thandi Mokoena',
    'the names on the records are kept with them (his own, and those the Keeper can see)');
  // Her own phone works the "paid back" note out from the entry; a note stored before step 2b (the same id) shows once beside it
  {
    const paidDocs = JSON.parse(JSON.stringify(docs));
    paidDocs['messages/petty_pe3_paid_p02'] = { kind: 'direct', groupId: '', audience: '', about: 'petty', aboutId: 'pe3', petty: 'paid', title: 'Your petty cash spend was paid back', body: 'Open Petty cash to see it.',
      fromId: 'p05', fromName: 'Sipho Dlamini', to: ['p02'], deliveredBy: ['p05'], readBy: ['p05'], createdAt: '2026-12-02 09:00', updatedAt: '2026-12-02 09:00' };
    let th = await session('thandi.mokoena@example.com', paidDocs); await th.go('messages'); await th.page.waitForSelector('.msg');
    let shown = await th.page.$$eval('.msg.in', a => a.map(x => x.dataset.id));
    check(shown.filter(x => x === 'petty_pe3_paid_p02').length === 1 && !(await th.page.evaluate(() => Store.get('messages', 'petty_pe3_paid_p02').local)), 'the spender: the stored “paid back” note and the one her phone works out (the same id) show once – the stored one');
    await finish(th);
    delete paidDocs['messages/petty_pe3_paid_p02'];
    th = await session('thandi.mokoena@example.com', paidDocs); await th.go('messages'); await th.page.waitForSelector('.msg');
    shown = await th.page.$$eval('.msg.in', a => a.map(x => x.dataset.id));
    check(shown.filter(x => x === 'petty_pe3_paid_p02').length === 1 && (await th.page.evaluate(() => Store.get('messages', 'petty_pe3_paid_p02').local)) === true && /paid back/i.test(await th.text()), '…and with no stored one, her phone still shows it, worked out from the entry');
    await finish(th);
  }
  // Top up
  await s.go('petty'); await s.page.click('.pc-tin [data-act="petty:topup"][data-tin="pt1"]'); await s.page.waitForSelector('#pc-amt');
  await s.page.fill('#pc-amt', '200'); await s.page.fill('#pc-note', 'From the Sunday plate'); await s.page.click('[data-act="petty:topupsave"]'); await s.settle();
  docs = await s.docsNow(); const top = Object.keys(docs).find(k => k.startsWith('pettyEntries/') && docs[k].type === 'topup' && docs[k].note === 'From the Sunday plate');
  check(!!top && docs[top].amount === 20000 && tin1(docs).cash === 112450 - 32000 + 20000, 'a top-up puts cash in the tin');
  // A new tin
  await s.go('petty'); await s.page.click('.pc-head details.menu > summary'); await s.page.click('.pc-head [data-act="petty:tins"]'); await s.page.waitForSelector('[data-act="petty:tinform"]');
  await s.page.click('.dlg-foot [data-act="petty:tinform"]'); await s.page.waitForSelector('#pt-name');
  await s.page.click('[data-act="petty:tinsave"]');
  check(/Give the wallet a name/.test(await s.page.textContent('#pc-err')), 'a tin needs a name');
  await s.page.fill('#pt-name', 'Youth wallet'); await s.page.click('[data-act="petty:tinsave"]');
  check(/who may spend/i.test(await s.page.textContent('#pc-err')), 'and someone who may spend from it');
  await s.page.check('.pt-user[value="p04"]'); await s.page.fill('#pt-float', '500'); await s.page.click('[data-act="petty:tinsave"]'); await s.settle();
  docs = await s.docsNow(); const yt = Object.keys(docs).find(k => k.startsWith('pettyTins/') && docs[k].name === 'Youth wallet');
  check(!!yt && docs[yt].float === 50000 && docs[yt].cash === 0 && docs[yt].users.join() === 'p04' && docs[yt].active === true, 'a new tin starts empty, with its float noted');
  // Month end (stage 2 screens): Sipho counts Grace’s wallet for last month and is R20 short
  await s.go('petty/month'); t = await s.text();
  check(/Month end/.test(t) && /Grace’s wallet/.test(t) && /Not closed yet/.test(t) && /ready to count/.test(t), 'the Month end tab shows each tin and the month that is ready to be counted');
  await s.page.click('[data-act="petty:monthend"][data-tin="pt2"]'); await s.page.waitForSelector('#pm-count');
  check(await s.page.isDisabled('#pm-go') && /Cash the wallet should hold now/.test(await s.page.textContent('#pm-fig')) && /R500/.test(await s.page.textContent('#pm-fig')), 'counting the cash: the figures are shown and Close the month stays off until a count is written');
  await s.page.fill('#pm-count', '480');
  check(/R20 short/.test(await s.page.textContent('#pm-diff')) && await s.page.isVisible('#pm-why') && await s.page.isDisabled('#pm-go'), 'a different count says by how much and asks why, before the month can be closed');
  await s.page.fill('#pm-why', 'Short R20 – cannot account for it');
  check(!await s.page.isDisabled('#pm-go'), 'with the reason, the month can be closed');
  await s.page.click('#pm-go'); await s.settle(); docs = await s.docsNow();
  const mrec = docs['pettyMonths/pt2_' + LAST] || {}, adjK = 'pettyEntries/' + mrec.adjust;
  check(mrec.expected === 50000 && mrec.counted === 48000 && mrec.difference === -2000 && mrec.closedBy === 'p05' && docs['pettyTins/pt2'].closedTo === LAST,
    'closing a month: the Keeper’s count is kept, and the tin is closed up to that month');
  check(!!docs[adjK] && docs[adjK].status === 'waiting' && docs[adjK].kind === 'short' && docs[adjK].amount === 2000 && docs['pettyTins/pt2'].cash === 50000,
    'R20 short: an adjustment waits for an Administrator, and the cash hasn’t moved yet');
  await s.go('petty/month'); t = await s.text();
  check(/Closed up to/.test(t) && /Closed months/.test(t) && /Waiting to be confirmed/.test(t) && !/Waiting for you to confirm/.test(t) && !await s.page.isVisible('[data-act="petty:monthend"][data-tin="pt2"]'),
    'the closed month is listed, waiting for someone else to confirm it (not the Keeper who closed it)');
  await s.go('petty/waiting'); await s.page.click('[data-id="' + mrec.adjust + '"]'); await s.page.waitForSelector('.pc-view');
  check(/cash count for \w+ \d{4} was short/i.test(await s.page.textContent('.dlg-h')) && /Waiting for an Administrator who didn’t count/.test(await s.page.textContent('.pc-view')) && !await s.page.isVisible('[data-act="petty:approve"]'),
    'the Keeper who counted can’t approve the adjustment: it waits for an Administrator');
  await s.page.click('[data-act="hub:close"]');
  // Nothing in the closed month can be changed – and the page says so gently
  await s.go('petty/spends'); await s.page.click('[data-id="pe6"]'); await s.page.waitForSelector('.pc-view');
  check(/has been closed, so it can’t be changed/.test(await s.page.textContent('.pc-shut')) && !await s.page.isVisible('[data-act="petty:ask"]') && !await s.page.isVisible('#modal .menu-danger') && /^\s*$/.test(await s.page.evaluate(() => document.querySelector('.pc-view ~ .dlg-foot').textContent)), 'an entry in a closed month explains why it can’t be changed, and offers nothing to change it');
  await s.page.click('[data-act="hub:close"]');
  r = await s.page.evaluate(() => { const t = Store.get('pettyTins', 'pt2'); return Store.pettySave(Petty.newTopUp('pt2', 'p05', 1000, '', t.closedTo + '-15')).then(() => 'saved', e => 'refused'); });
  check(r === 'refused' && !Object.values(await s.docsNow()).some(d => d && d.type === 'topup' && d.tin === 'pt2' && d.amount === 1000), 'nothing can be dated in a closed month');
  // The month summary: print and download
  await s.go('petty/month'); await s.page.click('[data-act="petty:summary"][data-tin="pt2"]'); await s.page.waitForSelector('.pc-closed');
  t = await s.text();
  check(/Month summary/.test(t) && /Grace’s wallet/.test(t) && /Cash counted/.test(t) && /R480/.test(t) && /R20 short/.test(t) && /Adjustment from the count/.test(t), 'the month summary shows the figures, the count and the adjustment');
  check(await s.page.isVisible('.page-head .btn.main[data-act="petty:print"]') && !await s.page.isVisible('[data-act="petty:confirm"]'), 'one main button: Print (the Keeper who closed it can’t confirm)');
  await s.page.evaluate(() => { window.print = () => { window.__printed = (document.getElementById('print-only') || {}).innerHTML || ''; }; });
  await s.page.click('[data-act="petty:print"]'); await s.page.waitForFunction(() => window.__printed, null, { timeout: 4000 }).catch(() => {});
  const printed = await s.page.evaluate(() => window.__printed || '');
  check(/pc-sheet/.test(printed) && /Grace’s wallet/.test(printed) && /Closing/.test(printed) && /Counted by/.test(printed), 'Print puts the summary on paper, in the roster’s style');
  await s.page.evaluate(() => { document.documentElement.classList.remove('printing'); const b = document.getElementById('print-only'); if (b) b.innerHTML = ''; });
  await s.page.evaluate(() => { Hub.download = (n, x, ty) => { window.__dl = { n, x, ty }; }; });
  check(await s.page.getAttribute('main a.crumb', 'href') === '#/petty/month' && !(await s.page.$('main nav.seg')), 'the month’s page has its way back above the title, and no tabs');
  await s.page.click('.page-head details.menu > summary'); await s.page.click('[data-act="petty:csv"]');
  const dl = await s.page.evaluate(() => window.__dl || {});
  check(/\.csv$/.test(dl.n || '') && /^\ufeff"Date"/.test(dl.x || '') && /Closing/.test(dl.x || '') && dl.ty === 'text/csv', 'Download gives a spreadsheet (CSV) of the month');
  await finish(s);

  // Thandi, a Pastor on the office tin: records a spend (cash taken, slip to follow – then the slip)
  s = await session('thandi.mokoena@example.com', seed);
  await s.go('petty'); t = await s.text();
  check(/The office wallet/.test(t) && !/Grace’s wallet/.test(t) && await s.page.isVisible('.pc-head .btn.main[data-act="petty:spend"]'), 'a person sees only the tins they use, and Record a spend');
  check(!await s.page.isVisible('.pc-tin [data-act="petty:topup"]') && !await s.page.$('.pc-head details.menu, .pc-head [data-act="petty:topup"], .pc-head [data-act="petty:settings"]'), 'and cannot top a tin up: the heading has the one button, with no ☰');
  await s.page.click('.pc-head [data-act="petty:spend"]'); await s.page.waitForSelector('#pc-amt');
  check(await s.page.isDisabled('#pc-send'), 'Send for approval stays off until it is filled in');
  await s.page.click('[data-act="petty:kind"][data-k="cash"]'); await s.page.fill('#pc-amt', '120'); await s.page.fill('#pc-what', 'Flowers for the Sunday service');
  await s.page.selectOption('#pc-cat', 'Refreshments').catch(() => {}); await s.page.dispatchEvent('#pc-what', 'change'); await s.settle();
  let dk; for (let i = 0; i < 40 && !dk; i++) { docs = await s.docsNow(); dk = Object.keys(docs).find(k => k.startsWith('pettyEntries/') && docs[k].what === 'Flowers for the Sunday service'); if (!dk) await s.page.waitForTimeout(250); }
  if (!dk) console.log('petty draft missing: online=' + await s.page.evaluate(() => navigator.onLine) + ' err=' + await s.page.evaluate(() => (document.getElementById('pc-err') || {}).textContent) + ' saved=' + await s.page.evaluate(() => (document.getElementById('pc-saved') || {}).textContent) + ' doc=' + JSON.stringify(Object.keys(docs).filter(k => k.startsWith('pettyEntries/pc')).map(k => docs[k])) + ' form=' + await s.page.evaluate(() => JSON.stringify({a: (document.getElementById('pc-amt') || {}).value, w: (document.getElementById('pc-what') || {}).value})));
  check(!!dk, 'it saves by itself as a draft (no Save button)'); if (!dk) return;
  check(docs[dk].status === 'draft' && docs[dk].by === 'p02' && docs[dk].kind === 'cash', 'and it is a draft of cash taken, by the person');
  check(await s.page.isDisabled('#pc-send') && await s.page.isVisible('#pc-cashout'), 'no photo yet: it can’t be sent, but the cash can be recorded as taken');
  await s.page.click('#pc-cashout'); await s.settle();
  docs = await s.docsNow();
  check(docs[dk].status === 'cash-out' && docs[dk].taken === 12000 && tin1(docs).cash === 112450 - 12000, 'cash out: the cash leaves the tin when it is taken');
  await s.go('petty'); t = await s.text();
  check(/Waiting for you/.test(t) && /Flowers for the Sunday service/.test(t) && /Slip to add/.test(t), 'it is on their list as a slip to add');
  await s.page.click('.pc-need [data-id="' + dk.split('/')[1] + '"]'); await s.page.waitForSelector('#pc-file');
  check(/You took R120 from the wallet/.test(await s.page.textContent('.dlg-h')), 'adding the slip says how much was taken');
  await s.page.fill('#pc-amt', '95'); await s.page.dispatchEvent('#pc-amt', 'change');
  await s.page.setInputFiles('#pc-file', PNG); await s.page.waitForFunction(() => !document.getElementById('pc-send').disabled, null, { timeout: 8000 });
  await s.page.click('#pc-send'); await s.settle();
  docs = await s.docsNow();
  check(docs[dk].status === 'waiting' && docs[dk].amount === 9500 && !!docs[dk].slipAt && !!docs['pettySlips/' + dk.split('/')[1]] && tin1(docs).cash === 112450 - 9500, 'with the slip and the real cost it is sent for approval, and the change goes back into the tin');
  // A spend over the level says a second approver will be asked
  await s.page.click('.pc-head [data-act="petty:spend"]'); await s.page.waitForSelector('#pc-amt');
  await s.page.click('[data-act="petty:kind"][data-k="paid"]'); await s.page.fill('#pc-amt', '600'); await s.page.dispatchEvent('#pc-amt', 'input');
  check(await s.page.isVisible('#pc-over') && /second approver/.test(await s.page.textContent('#pc-over')), 'over the level, the form says a second approver will be asked');
  await s.page.fill('#pc-what', 'Sound desk repair'); await s.page.dispatchEvent('#pc-what', 'change'); await s.settle();
  await s.page.click('[data-act="petty:kind"][data-k="cash"]');
  await s.page.waitForFunction(() => Object.values(window.__fake.docs).some(d => d && d.what === 'Sound desk repair' && d.kind === 'cash'), null, { timeout: 8000 }).catch(() => {}); await s.settle();
  docs = await s.docsNow(); const drafts = Object.keys(docs).filter(k => k.startsWith('pettyEntries/') && docs[k].what === 'Sound desk repair');
  check(drafts.length === 1 && docs[drafts[0]].kind === 'cash', 'changing the kind starts a fresh draft; the old one is thrown away');
  await s.page.click('[data-act="petty:throw"]'); await s.settle();
  docs = await s.docsNow();
  check(!Object.keys(docs).some(k => k.startsWith('pettyEntries/') && docs[k].what === 'Sound desk repair'), 'Throw this draft away removes it');
  // They may not approve their own spend
  await s.go('petty/spends'); await s.page.click('[data-id="' + dk.split('/')[1] + '"]'); await s.page.waitForSelector('.pc-view');
  check(!await s.page.isVisible('[data-act="petty:approve"]'), 'nobody approves their own spend (the switch is off)');
  await s.page.click('[data-act="hub:close"]').catch(() => {});
  // Offline: her own spend waits on the phone, photo and all, and is sent by itself when she is back online
  const shows = (fn, arg) => s.page.waitForFunction(fn, arg, { timeout: 8000, polling: 50 }).then(() => true, () => false);
  const bar = () => (document.querySelector('.offline-bar') || {}).textContent || '';
  await s.go('petty');
  await s.page.context().setOffline(true);
  await shows(() => !!document.querySelector('.offline-bar'));
  await s.page.click('.pc-head [data-act="petty:spend"]'); await s.page.waitForSelector('#pc-amt');
  check(/kept on your phone/.test(await s.page.textContent('.pc-off').catch(() => '')), 'offline: the form says the spend is kept on the phone');
  await s.page.click('[data-act="petty:kind"][data-k="cash"]'); await s.page.fill('#pc-amt', '40'); await s.page.fill('#pc-what', 'Milk for the office');
  await s.page.dispatchEvent('#pc-what', 'change'); await s.settle();
  check(!await s.page.isDisabled('#pc-cashout'), 'offline: the cash can still be recorded as taken');
  await s.page.click('#pc-cashout');
  check(await shows(() => /Kept on your phone/.test((document.querySelector('#toast') || {}).textContent || '')), 'cash taken offline: kept on the phone');
  docs = await s.docsNow();
  check(!Object.values(docs).some(d => d && d.what === 'Milk for the office'), 'offline: nothing reaches the database yet');
  check(await shows(() => /R989\.50/.test(document.body.textContent)), 'the tin card already counts the cash she took');
  check(await shows(b => new RegExp(b).test((document.querySelector('.offline-bar') || {}).textContent || ''), '1 change waiting to send'), 'the bar says 1 change is waiting to send');
  // More than the tin holds (with what is already waiting): refused at once, not later
  await s.page.click('.pc-head [data-act="petty:spend"]'); await s.page.waitForSelector('#pc-amt');
  await s.page.click('[data-act="petty:kind"][data-k="cash"]'); await s.page.fill('#pc-amt', '2000'); await s.page.fill('#pc-what', 'Too much');
  await s.page.dispatchEvent('#pc-what', 'change'); await s.settle();
  await s.page.click('#pc-cashout');
  check(await shows(() => /There is only R989\.50/.test((document.getElementById('pc-err') || {}).textContent || '')), 'offline: more than the tin holds is refused at once, counting what is waiting');
  await s.page.click('[data-act="petty:throw"]'); await s.settle();
  check(await shows(() => /1 change waiting to send/.test((document.querySelector('.offline-bar') || {}).textContent || '')), 'a draft made and thrown away offline leaves nothing to send');
  await s.page.context().setOffline(false);
  check(await shows(() => !document.querySelector('.offline-bar')), 'back online: it is sent by itself');
  docs = await s.docsNow(); const mk = Object.keys(docs).find(k => k.startsWith('pettyEntries/') && docs[k].what === 'Milk for the office');
  check(!!mk && docs[mk].status === 'cash-out' && docs[mk].taken === 4000 && docs[mk].by === 'p02' && tin1(docs).cash === 112450 - 9500 - 4000,
    'it reached the database, and the tin’s running total moved with it');
  check(!Object.values(docs).some(d => d && d.what === 'Too much'), 'the thrown-away draft never did');
  // Someone else changed it while she was offline: nothing is overwritten, and she is told why
  await s.page.context().setOffline(true); await shows(() => !!document.querySelector('.offline-bar'));
  await s.page.evaluate(id => { const x = Store.get('pettyEntries', id); return Store.pettySave(Object.assign({}, x, { amount: 3500 }), { slip: 'data:image/png;base64,AAAA' }).then(() => {}, () => {}); }, mk.split('/')[1]);
  await s.page.evaluate(id => { const d = window.__fake.docs['pettyEntries/' + id]; d.status = 'voided'; d.voidBy = 'p05'; d.voidReason = 'Recorded twice'; }, mk.split('/')[1]);
  await s.page.context().setOffline(false);
  check(await shows(() => /couldn’t be sent/.test((document.querySelector('.offline-bar') || {}).textContent || '')), 'a spend changed by someone else meanwhile: not sent');
  await s.page.click('[data-act="hub:unsent"]');
  check(await shows(() => /Someone else changed this spend while you were offline/.test((document.querySelector('#modal') || {}).textContent || '')), 'and she is told why');
  docs = await s.docsNow();
  check(docs[mk].status === 'voided' && docs[mk].amount === 4000, 'the Keeper’s change stands');
  await s.page.click('#modal [data-act="hub:dropunsent"]'); await s.page.click('#modal [data-act="hub:close"]').catch(() => {});
  await finish(s);

  // Linda, an Administrator: second approver over the level; the settings
  // Sipho closed last month on Grace’s wallet with R20 short (as above): the month, its adjustment and the tin as they are then
  seed['pettyMonths/pt2_' + LAST] = { tin: 'pt2', month: LAST, expected: 50000, counted: 48000, difference: -2000, closedBy: 'p05', closedAt: '2026-12-01 09:00', note: 'Short R20', adjust: 'pa1' };
  seed['pettyEntries/pa1'] = { tin: 'pt2', type: 'adjust', kind: 'short', amount: 2000, what: '', category: '', date: Petty.monthAfter(LAST) + '-01', by: 'p05', status: 'waiting', keeperOk: '', secondOk: '', note: 'Short R20', month: LAST, step: 0 };
  seed['pettyTins/pt2'] = Object.assign({}, seed['pettyTins/pt2'], { closedTo: LAST });
  s = await session('linda.pillay@example.com', seed);
  await s.go('petty/waiting'); await s.page.click('[data-id="pe5"]'); await s.page.waitForSelector('[data-act="petty:approve"]');
  await s.page.click('[data-act="petty:approve"]'); await s.settle();
  docs = await s.docsNow();
  check(docs['pettyEntries/pe5'].status === 'approved' && docs['pettyEntries/pe5'].secondOk === 'p01' && docs['pettyEntries/pe5'].keeperOk === 'p05', 'an Administrator is the second approver over the level');
  await s.go('petty/waiting'); await s.page.click('[data-id="pe3"]').catch(() => {});
  await s.go('petty'); await s.page.click('.pc-head details.menu > summary'); await s.page.click('.pc-head [data-act="petty:settings"]'); await s.page.waitForSelector('#ps-level');
  await s.page.fill('#ps-level', '400'); await s.page.check('#ps-self'); await s.page.click('[data-act="petty:settingssave"]'); await s.settle();
  docs = await s.docsNow();
  check(docs['settings/church'].pettyLevel === 40000 && docs['settings/church'].pettySelfApprove === true && docs['settings/church'].keepers.petty.join() === 'p05', 'an Administrator sets the second-approver level, the own-spend switch and the Keepers');
  // Month end: she approves the shortage (she didn’t record it) and confirms the count (she didn’t close the month)
  await s.go('petty/waiting'); t = await s.text();
  check(/The cash count for \w+ \d{4} was short/.test(t), 'Waiting for approval lists the adjustment from the count, naming the month that was counted');
  await s.page.click('[data-id="pa1"]'); await s.page.waitForSelector('[data-act="petty:approve"]');
  check(/An Administrator who didn’t count the cash approves this/.test(await s.page.textContent('.pc-view')) && /−R20/.test(await s.page.textContent('.pc-viewamt')), 'an Administrator who did not record it is asked to approve it');
  await s.page.click('[data-act="petty:approve"]'); await s.settle(); docs = await s.docsNow();
  check(docs['pettyEntries/pa1'].status === 'approved' && docs['pettyEntries/pa1'].keeperOk === 'p01' && docs['pettyTins/pt2'].cash === 48000,
    'an Administrator approves the shortage: only then does the cash move, and the tin now holds what was counted');
  await s.go('petty/month'); t = await s.text();
  check(/Waiting for you to confirm/.test(t) && await s.page.isVisible('.tabs .badge, .seg .badge'), 'the closed month waits for her to confirm it');
  await s.page.click('[data-act="petty:summary"][data-tin="pt2"]'); await s.page.waitForSelector('[data-act="petty:confirm"]');
  check(await s.page.isVisible('.page-head .btn.main[data-act="petty:confirm"]') && await s.page.isVisible('.page-head .btn:not(.main)[data-act="petty:print"]') && await s.page.$eval('.page-head .btns', b => b.lastElementChild.matches('details.menu')), 'on the summary the one main button is Confirm, then Print, then ☰');
  await s.page.click('[data-act="petty:confirm"]'); await s.page.waitForSelector('[data-act="petty:confirmdo"]');
  check(/only be done once/.test(await s.page.textContent('.dlg-body')), 'confirming says it can only be done once');
  await s.page.click('[data-act="petty:confirmdo"]'); await s.settle(); docs = await s.docsNow();
  check((docs['pettyMonths/pt2_' + LAST].confirmedBy || {}).by === 'p01', 'and she confirms the month');
  await s.go('petty/summary/pt2/' + LAST); t = await s.text();
  check(/Confirmed by/.test(t) && !await s.page.isVisible('[data-act="petty:confirm"]'), 'once confirmed there is nothing more to confirm');
  await finish(s);

  // Grace: a draft dated in the month that has since been closed is dated today
  s = await session('grace.ndlovu@example.com', seed);
  await s.go('petty'); await s.page.click('.pc-need [data-id="pd1"]'); await s.page.waitForSelector('#pc-date');
  const today = await s.page.evaluate(() => Hub.today());
  check(await s.page.inputValue('#pc-date') === today && /has since been closed/.test(await s.page.textContent('.pc-over')) && await s.page.getAttribute('#pc-date', 'min') === Petty.monthAfter(LAST) + '-01', 'a draft dated in a closed month is dated today, and the date can’t be set back into it');
  await finish(s);

  // Tim, a member: nothing of this
  s = await session('tim.jacobs@example.com', seed);
  await s.go('petty'); t = await s.text();
  check(!/Cash in the wallet/.test(t) && !/Record a spend/.test(t), 'a member sees no petty cash');
  await finish(s);

  // Stage 3: moving cash between tins. Sipho (the Keeper) records it; it waits, and he can't approve his own
  s = await session('sipho.dlamini@example.com', seed);
  await s.go('petty'); await s.page.click('.pc-head details.menu > summary'); await s.page.click('.pc-head [data-act="petty:transfer"]'); await s.page.waitForSelector('#pc-from');
  await s.page.selectOption('#pc-from', 'pt2');
  check(await s.page.inputValue('#pc-to') !== 'pt2' && await s.page.getAttribute('#pc-to option[value="pt2"]', 'disabled') !== null, 'the same tin can’t be chosen in both boxes');
  await s.page.selectOption('#pc-from', 'pt1'); await s.page.selectOption('#pc-to', 'pt2'); await s.page.fill('#pc-amt', '600');
  check(await s.page.isVisible('#pc-over') && /second approver/.test(await s.page.textContent('#pc-over')) && /After: R524\.50/.test(await s.page.textContent('#pc-from-after')), 'over the level it says a second approver will be asked, and what the tin will hold after');
  await s.page.fill('#pc-amt', '5000');
  check(/There is only/.test(await s.page.textContent('#pc-from-after')), 'and says when there isn’t that much');
  await s.page.fill('#pc-amt', '100');
  check(!await s.page.isVisible('#pc-over') && /After: R1,024\.50/.test(await s.page.textContent('#pc-from-after')), 'the figures follow the amount');
  await s.page.click('[data-act="petty:transfersave"]');
  check(/why/i.test(await s.page.textContent('#pc-err')), 'moving cash needs a reason');
  await s.page.fill('#pc-note', 'Grace needs change for the tuck shop'); await s.page.click('[data-act="petty:transfersave"]'); await s.settle();
  docs = await s.docsNow(); const tk = Object.keys(docs).find(k => k.startsWith('pettyEntries/') && docs[k].type === 'transfer');
  check(!!tk && docs[tk].status === 'waiting' && docs[tk].tin === 'pt1' && docs[tk].toTin === 'pt2' && docs[tk].amount === 10000 && docs[tk].by === 'p05' && tin1(docs).cash === 112450,
    'a transfer is recorded and waits for approval: no cash moves yet');
  check(Object.keys(docs).some(k => k.startsWith('audit/') && /transfer between wallets was recorded/.test(docs[k].action)), 'and it is in the audit log');
  await s.go('petty/waiting'); t = await s.text();
  check(/Transfers between wallets/.test(t) && /The office wallet → Grace’s wallet/.test(t) && /⇄ R100/.test(t), 'transfers wait under their own heading, From → To with ⇄');
  await s.page.click('[data-id="' + tk.split('/')[1] + '"]'); await s.page.waitForSelector('.pc-view');
  check(!await s.page.isVisible('[data-act="petty:approve"]') && /Cash moved to Grace’s wallet/.test(await s.page.textContent('.dlg-h')) && /didn’t record it/.test(await s.page.textContent('.pc-view')),
    'the Keeper who recorded it can’t approve it: someone else must');
  await finish(s);
  // Linda (an Administrator) approves a waiting transfer: both tins move together
  const withMove = JSON.parse(JSON.stringify(seed)), pt2Cash = withMove['pettyTins/pt2'].cash || 0;
  withMove['pettyEntries/ptx'] = { tin: 'pt1', toTin: 'pt2', type: 'transfer', amount: 10000, what: '', category: '', date: new Date().toISOString().slice(0, 10), by: 'p05', status: 'waiting',
    keeperOk: '', secondOk: '', note: 'Change for the tuck shop', step: 0, toStep: 0 };
  s = await session('linda.pillay@example.com', withMove);
  await s.go('petty/waiting'); await s.page.click('[data-id="ptx"]'); await s.page.waitForSelector('[data-act="petty:approve"]');
  await s.page.click('[data-act="petty:approve"]'); await s.settle(); docs = await s.docsNow();
  check(docs['pettyEntries/ptx'].status === 'approved' && docs['pettyEntries/ptx'].keeperOk === 'p01' && tin1(docs).cash === 112450 - 10000 && docs['pettyTins/pt2'].cash === pt2Cash + 10000
    && docs['pettyTins/pt2'].lastEntry === 'ptx' && docs['pettyEntries/ptx'].toStep === docs['pettyTins/pt2'].steps, 'an Administrator approves it: R100 leaves one tin and arrives in the other, in the same write');
  const month = new Date().toISOString().slice(0, 7);
  await s.go('petty/summary/pt2/' + month); t = await s.text();
  check(/\+R100/.test(t) && /Moved in from other wallets/.test(t) && /Petty cash this financial year: R/.test(t), 'the receiving tin’s summary shows + in, and the year’s petty cash total');
  await s.page.evaluate(() => { window.print = () => { window.__printed = (document.getElementById('print-only') || {}).innerHTML || ''; }; });
  await s.page.click('[data-act="petty:print"]'); await s.page.waitForFunction(() => window.__printed, null, { timeout: 4000 }).catch(() => {});
  check(/Moved in from other wallets/.test(await s.page.evaluate(() => window.__printed || '')), 'and so does the printed summary');
  await s.page.evaluate(() => { document.documentElement.classList.remove('printing'); const b = document.getElementById('print-only'); if (b) b.innerHTML = ''; });
  await s.go('petty/summary/pt1/' + month); check(/−R100/.test(await s.text()), 'the other tin’s summary shows − out');
  // …and sets the own-spend switch for one tin in Petty cash settings
  await s.go('petty'); await s.page.click('.pc-head details.menu > summary'); await s.page.click('.pc-head [data-act="petty:settings"]'); await s.page.waitForSelector('.ps-tin[data-tin="pt1"]');
  check(await s.page.isChecked('.ps-tin[data-tin="pt1"][value="church"]'), 'each tin follows the church’s own-spend setting until it is given its own');
  await s.page.click('.ps-tin[data-tin="pt1"][value="on"] + span'); await s.page.click('[data-act="petty:settingssave"]'); await s.settle(); docs = await s.docsNow();
  check(tin1(docs).selfApprove === true && docs['settings/church'].pettySelfApprove !== true && Object.keys(docs).some(k => k.startsWith('audit/') && /own-spend approval on the wallet/.test(docs[k].action)),
    'one tin can allow own approval while the church’s setting stays off – and the change is in the audit log');
  await s.go('petty');
  check(/Own spends allowed/.test(await s.page.textContent('.pc-tins')), 'a tin that differs from the church’s setting says so on its card');
  await finish(s);

  // Reports: a year, quarter, month or any dates; Print and Download
  s = await session('sipho.dlamini@example.com', seed);
  await s.go('petty/reports'); await s.settle(); t = await s.text();
  check(/All wallets · Both/.test(t) && /Spent by category/.test(t) && /Spent by person/.test(t) && /entries are unconfirmed/.test(t), 'Reports opens on this financial year, all tins, confirmed and unconfirmed, with totals');
  await s.page.selectOption('[data-rp="which"]', 'confirmed'); await s.settle(); t = await s.text();
  check(/All wallets · Confirmed/.test(t) && /Nothing to report for this choice/.test(t), 'Confirmed only: nothing is confirmed yet');
  await s.page.selectOption('[data-rp="which"]', 'both'); await s.page.selectOption('[data-rp="tin"]', 'pt1'); await s.settle(); t = await s.text();
  check(/The office wallet · Both/.test(t), 'and one tin can be chosen');
  await s.page.selectOption('[data-rp="kind"]', 'dates'); await s.settle();
  await s.page.fill('[data-rp="from"]', '2030-01-01'); await s.page.dispatchEvent('[data-rp="from"]', 'change'); await s.settle();
  check(/Choose a first and a last date/.test(await s.text()), 'dates that run backwards are not reported');
  await s.page.fill('[data-rp="from"]', '2026-01-01'); await s.page.dispatchEvent('[data-rp="from"]', 'change'); await s.settle();
  await s.page.evaluate(() => { window.print = () => {}; });
  await s.page.click('[data-act="petty:rprint"]');
  await s.page.waitForSelector('#print-only .pc-sheet', { state: 'attached' });
  check(/Petty cash report · The office wallet/.test(await s.page.textContent('#print-only')), 'Print makes the report’s sheet, headed with the tin');
  await s.page.evaluate(() => { document.documentElement.classList.remove('printing'); document.getElementById('print-only').innerHTML = ''; });
  const [file] = await Promise.all([s.page.waitForEvent('download'), s.page.click('.pc-rhead details.menu > summary').then(() => s.page.click('[data-act="petty:rcsv"]'))]);
  check(/^Petty cash report The office wallet 2026-01-01 to \d{4}-\d\d-\d\d Both\.csv$/.test(file.suggestedFilename()), 'Download’s file name says the tin, the dates and which transactions');
  await s.settle(); docs = await s.docsNow();
  check(['Printed', 'Downloaded'].every(w => Object.keys(docs).some(k => k.startsWith('audit/') && docs[k].action.startsWith(w + ' a petty cash report'))), 'printing and downloading are in the audit log');
  await finish(s);

  // A Council member who is not staff or a Keeper reads the reports too
  const council = JSON.parse(JSON.stringify(seed));
  council['leaderBodies/cc1'] = { name: 'Church Council', memberIds: ['p14'], open: true };
  council['archivePreviewMembers/p14'] = { personId: 'p14', bodyId: 'cc1' };
  // someone who has left and isn't in the church directory any more: only the name kept with the records
  council['pettyNames/p99'] = { name: 'Old Treasurer' };
  council['pettyEntries/pe99'] = Object.assign({}, seed['pettyEntries/pe3'], { by: 'p99', what: 'Before they left', status: 'reimbursed', keeperOk: 'p05', paidBy: 'p05' });
  s = await session('tim.jacobs@example.com', council);
  await s.go('petty/reports'); await s.settle(); t = await s.text();
  check(/All wallets · Both/.test(t) && /Thandi Mokoena/.test(t) && !/Record a spend/.test(t), 'a Council member who is an ordinary member sees the reports, with names');
  check(/Old Treasurer/.test(t) && !/Someone/.test(await s.page.textContent('.pc-two')), 'including someone who has left: the name kept with the records');
  await finish(s);

  // A petty cash message in Thandi's inbox: in her words, with the way to the spend
  const told = JSON.parse(JSON.stringify(seed));
  told['messages/petty_pe3_approved_p02'] = { kind: 'direct', groupId: '', audience: '', about: 'petty', aboutId: 'pe3', petty: 'approved', title: 'Petty', body: 'Words of the moment',
    fromId: 'p05', fromName: 'Sipho Dlamini', to: ['p02'], deliveredBy: ['p05'], readBy: ['p05'], createdAt: '2026-12-02 09:00' };
  s = await session('thandi.mokoena@example.com', told);
  await s.go('messages'); await s.settle(); t = await s.text();
  check(/Your petty cash spend is approved/.test(t) && /R320 for “Printing the Christmas service booklets” is approved/.test(t) && await s.page.isVisible('.msg [data-act="petty:open"]'), 'Messages shows a petty cash message in the reader’s words, with Open it');
  await s.page.click('.msg [data-act="petty:open"]'); await s.page.waitForSelector('.pc-view');
  check(/R320/.test(await s.page.textContent('.pc-viewamt')), 'Open it shows the spend');
  await finish(s);

  // and someone who only spends from a tin does not
  s = await session('thandi.mokoena@example.com', seed);
  await s.go('petty/reports'); await s.settle();
  check(!/Reports|Spent by person/.test(await s.page.textContent('main')), 'someone who only spends from a tin has no Reports tab');
  await finish(s);

  // A phone: the reports fit
  s = await session('sipho.dlamini@example.com', seed, { ua: 'Mozilla/5.0 (Linux; Android 14) Mobile' });
  await s.go('petty/reports'); await s.settle();
  check(await s.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'at phone width the reports fit');
  await finish(s);

  // Running low: a To do item for Keepers and Administrators, not for others who use the tin
  const lowSeed = JSON.parse(JSON.stringify(seed)); lowSeed['pettyTins/pt1'].low = 200000;
  for (const [email, sees] of [['sipho.dlamini@example.com', true], ['linda.pillay@example.com', true], ['thandi.mokoena@example.com', false]]) {
    s = await session(email, lowSeed); await s.go('home'); await s.settle();
    check(/1 wallet is running low/.test(await s.text()) === sees, (sees ? 'a To do says a tin is running low: ' : 'no low-tin To do for ') + email.split('.')[0]);
    await finish(s);
  }

  // A phone: no sideways scrolling, tins readable
  s = await session('sipho.dlamini@example.com', seed, { ua: 'Mozilla/5.0 (Linux; Android 14) Mobile' });
  await s.go('petty');
  check(await s.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'at phone width the tins fit the screen');
  await s.go('petty/spends');
  check(await s.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'and so does the list of spends');
  await s.go('petty/month');
  check(await s.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'and the Month end tab');
  await s.go('petty/summary/pt2/' + LAST);
  check(await s.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1) && await s.page.isVisible('.pc-closed'), 'and the month summary');
  await s.go('petty'); await s.page.click('.pc-head details.menu > summary'); await s.page.click('.pc-head [data-act="petty:transfer"]'); await s.page.waitForSelector('#pc-from');
  check(await s.page.evaluate(() => ['pc-from', 'pc-to', 'pc-amt'].every(id => { const r = document.getElementById(id + (id === 'pc-amt' ? '' : '-box')).getBoundingClientRect(); return r.left >= 0 && r.right <= window.innerWidth + 1; })), 'moving cash fits a phone');
  await finish(s);
  // counting the cash on a phone (before the month is closed)
  const open = JSON.parse(JSON.stringify(seed)); delete open['pettyMonths/pt2_' + LAST]; delete open['pettyEntries/pa1']; open['pettyTins/pt2'].closedTo = '';
  s = await session('sipho.dlamini@example.com', open, { ua: 'Mozilla/5.0 (Linux; Android 14) Mobile' });
  await s.go('petty/month'); await s.page.click('[data-act="petty:monthend"][data-tin="pt2"]'); await s.page.waitForSelector('#pm-count'); await s.page.fill('#pm-count', '480');
  check(await s.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1 && ['pm-go', 'pm-count', 'pm-why'].every(id => { const r = document.getElementById(id).getBoundingClientRect(); return r.left >= 0 && r.right <= window.innerWidth + 1; })), 'counting the cash fits a phone');
  await finish(s);

  // A Keeper who isn't on the staff (Tim, a member on the Council and the Keeper): he can't read who the Administrators are, so the
  // Administrators' app keeps the second approvers in Settings (settings.pettyApprovers) and his approval over the level asks them
  s = await session('linda.pillay@example.com', seed);
  await s.go('home'); await s.page.waitForFunction(() => !!(window.__fake.docs['settings/church'] || {}).pettyApprovers, null, { timeout: 8000 }).catch(() => {});
  docs = await s.docsNow();
  const pa = docs['settings/church'].pettyApprovers || {};
  check((pa.admins || []).indexOf('p01') >= 0 && !(pa.admins || []).includes('p05') && Array.isArray(pa.council), 'the Administrator’s app keeps the list of second approvers in Settings (ids only)');
  await finish(s);
  const volunteer = JSON.parse(JSON.stringify(seed));
  volunteer['settings/church'].keepers = { petty: ['p14'] };
  volunteer['settings/church'].pettyApprovers = { admins: ['p01'], council: ['p14'] };
  volunteer['leaderBodies/cc1'] = { name: 'Church Council', memberIds: ['p14'], open: false };
  volunteer['archivePreviewMembers/p14'] = { personId: 'p14', bodyId: 'cc1' };
  Object.assign(volunteer['pettyEntries/pe5'], { keeperOk: '', secondOk: '' });
  s = await session('tim.jacobs@example.com', volunteer);
  check(!(await s.page.evaluate(() => Store.get('people', 'p01'))), 'Tim can’t see who the Administrators are');
  await s.go('petty/waiting'); await s.page.click('[data-id="pe5"]'); await s.page.waitForSelector('[data-act="petty:approve"]');
  await s.page.click('[data-act="petty:approve"]'); await s.settle();
  await s.page.waitForTimeout(600); docs = await s.docsNow();
  check(docs['pettyEntries/pe5'].keeperOk === 'p14' && !Object.keys(docs).some(k => k.startsWith('messages/petty_')) && (await s.denied()).length === 0,
    'a Keeper who isn’t on the staff approves a spend over the level: saved, nothing written to Messages (the second approvers’ phones work the note out), nothing refused');
  await finish(s);
};
