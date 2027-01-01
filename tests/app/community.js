/* Church & Trellis – browser test, part: the Community board and the Marketplace, looked after by keepers (js/mod-board.js,
 * js/mod-market.js, js/community-ui.js; the rules are tested in tests/community.test.js and tests/rules.test.mjs).
 * One part of tests/app.test.js, which starts the browser and runs every part in turn: node tests/app.test.js */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session } = ctx;
  console.log('Community board and Marketplace:');
  const seed = seedDocs();
  // Tim, a Church Partner: sees what is live (not Sam's notice, still waiting), pins one of his own
  let s = await session('tim.jacobs@example.com', seed, { ua: 'Mozilla/5.0 (Linux; Android 14) Mobile' });
  await s.go('board'); let t = await s.text();
  check(/Lost: a blue umbrella/.test(t) && /Lifts to the 10am from Hilton/.test(t) && !/kittens/.test(t), 'a Church Partner sees the live notices on the board, not one still waiting for a keeper');
  check(await s.page.$$eval('.cork .note', n => n.length) === 4, 'four sticky notes on the corkboard');
  await s.page.click('[data-act="board:pin"]'); await s.page.waitForSelector('#bd-title');
  await s.page.click('[data-act="board:pick"][data-k="offer"]');
  check(await s.page.inputValue('#bd-kind') === 'offer' && await s.page.$eval('.bd-preview .note', n => n.className.includes('k-offer')), 'choosing the kind colours the preview note');
  await s.page.click('[data-act="board:save"]');
  check(/Give your notice a title/.test(await s.page.textContent('#bd-err')), 'a notice needs a title');
  await s.page.fill('#bd-title', 'Spare seat to the 8am'); await s.page.fill('#bd-body', 'From Merrivale'); check(await s.page.$eval('#bd-until', e => !!e.min && !!e.max && !e.value), 'a notice may have its own last day, empty to begin with'); await s.page.click('[data-act="board:save"]'); await s.settle();
  let docs = await s.docsNow(), mine = Object.keys(docs).filter(k => k.startsWith('board/') && docs[k].title === 'Spare seat to the 8am').map(k => docs[k]);
  check(mine.length === 1 && mine[0].status === 'waiting' && mine[0].personId === 'p14' && mine[0].kind === 'offer' && mine[0].name === 'Tim', 'pinned: saved as waiting for a keeper, with his first name');
  check(/Waiting for a keeper/.test(await s.text()), 'his own note shows “Waiting for a keeper”');
  await s.go('home'); t = await s.text();
  check(/Community board/.test(await s.page.textContent('.pins h2')) && await s.page.$$eval('.pins .pin-strip', n => n.length) === 3 && !(await s.page.$('main .cork')), 'Home shows the latest 3 notices as pinned strips');
  await s.page.setViewportSize({ width: 390, height: 844 });
  await s.page.evaluate(() => { window.__t = Store.list('board').map(x => [x.id, x.title]); Store.list('board').forEach(x => { x.title = 'A very long title that goes on for more than one line, so that nobody has to guess what it is about'; }); Hub.render(); });
  check(await s.page.$$eval('.pin-strip b', b => b.length === 3 && b.every(e => /what it is about$/.test(e.textContent) && e.scrollWidth <= e.clientWidth + 1 && e.scrollHeight <= e.clientHeight + 1 && getComputedStyle(e).webkitLineClamp === 'none')) && await s.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'a long title wraps and is never cut off');
  await s.page.evaluate(() => { window.__t.forEach(([id, title]) => { Store.get('board', id).title = title; }); Hub.render(); }); await s.page.setViewportSize({ width: 1280, height: 720 });
  for (const mode of ['light', 'dark']) {   // every text on the board: 4.5 to 1 or more against what is behind it
    const worst = await s.page.evaluate(m => { const root = document.documentElement, was = root.getAttribute('data-mode'); root.setAttribute('data-mode', m);
      const lum = c => { const v = c.map(x => { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; }, rgb = x => x.match(/[\d.]+/g).slice(0, 3).map(Number), ratio = (a, b) => { const p = lum(a), q = lum(b); return (Math.max(p, q) + .05) / (Math.min(p, q) + .05); };
      const out = []; document.querySelectorAll('.pin-strip').forEach(e => { const back = rgb(getComputedStyle(e).backgroundColor); e.querySelectorAll(':scope > *').forEach(x => out.push(ratio(rgb(getComputedStyle(x).color), back))); });
      const box = document.querySelector('.pins'); getComputedStyle(box).backgroundImage.match(/rgb\([^)]+\)/g).map(rgb).forEach(e => out.push(ratio(rgb(getComputedStyle(box.querySelector('h2')).color), e), ratio(rgb(getComputedStyle(box.querySelector('.pins-h a')).color), e)));
      root.setAttribute('data-mode', was); return Math.min(...out); }, mode);
    check(worst >= 4.5, 'the pinned notes are easy to read, ' + mode + ' (' + worst.toFixed(1) + ' to 1 at the least)');
  }
  await s.go('me'); check(!!(await s.page.$('.pins .pin-strip')), '…and so does Me');
  await s.go('market'); t = await s.text();
  check(/Pine bookshelf/.test(t) && /R450/.test(t) && /Free/.test(t) && !/Electric kettle/.test(t), 'the Marketplace shows live listings with their prices, not one waiting');
  const order = () => s.page.$$eval('main .page-head .btns :is(button, summary)', b => b.map(x => x.getAttribute('data-act') || x.tagName.toLowerCase()).join());
  check(await order() === 'market:list,market:rules' && !(await s.page.$('main nav.seg')), 'List something is written first, the rules stay one plain button, and with nothing of his own there are no tabs');
  await s.page.selectOption('#mk-kind', 'free');
  check(await s.page.$$eval('.mk-card', n => n.length) > 0 && !/Pine bookshelf/.test(await s.text()) && await s.page.inputValue('#mk-kind') === 'free', 'one box chooses what kind is shown');
  await s.page.selectOption('#mk-kind', '');
  check(/Pine bookshelf/.test(await s.text()), '…and Everything brings the rest back');
  await s.page.click('[data-act="market:list"]'); await s.page.waitForSelector('#mk-title');
  await s.page.fill('#mk-title', 'Lawnmower'); await s.page.fill('#mk-price', '600'); await s.page.click('[data-act="market:save"]'); await s.page.waitForTimeout(200);
  check(/accept the Marketplace rules/.test(await s.page.textContent('#mk-err')), 'the Marketplace rules must be accepted first');
  await s.page.check('#mk-ok'); await s.page.click('[data-act="market:save"]'); await s.settle();
  docs = await s.docsNow(); const mower = Object.keys(docs).find(k => k.startsWith('market/') && docs[k].title === 'Lawnmower');
  check(!!mower && docs[mower].status === 'waiting' && docs[mower].price === 600 && docs[mower].kind === 'sale', 'listed: waiting for a keeper, R600 for sale');
  await finish(s);

  // Thandi, a Pastor – one of the first keepers: approves Sam's kittens and asks Tim for a change
  s = await session('thandi.mokoena@example.com', seed);
  await s.go('board/waiting'); t = await s.text();
  check(/Free to a good home: kittens/.test(t) && /Notices waiting for a keeper/.test(t), 'a keeper sees what is waiting');
  await s.page.click('[data-act="board:decide"][data-id="bn5"][data-a="approve"]'); await s.settle();
  docs = await s.docsNow();
  check(docs['board/bn5'].status === 'live' && docs['board/bn5'].by === 'Thandi', 'approved: the notice is live');
  const told = Object.keys(docs).filter(k => k.startsWith('messages/') && docs[k].about === 'board' && docs[k].aboutId === 'bn5');
  check(told.length === 1 && docs[told[0]].to.join() === 'p19' && /Your notice is up/.test(docs[told[0]].title), 'Sam is told in Messages that the notice is up');
  await s.go('market/waiting'); await s.page.click('[data-act="market:decide"][data-id="mk5"][data-a="change"]'); await s.page.waitForSelector('#cm-note');
  await s.page.click('[data-act="market:decided"]'); check(/short note/.test(await s.page.textContent('#cm-note-err')), 'asking for a change needs a note');
  await s.page.fill('#cm-note', 'Please add a photo'); await s.page.click('[data-act="market:decided"]'); await s.settle();
  docs = await s.docsNow(); check(docs['market/mk5'].status === 'change' && docs['market/mk5'].note === 'Please add a photo', 'asked for a change, with the note');
  await finish(s);

  // Sipho (Roster coordinator, not a keeper): writes privately to Tim about his notice, and reports one
  s = await session('sipho.dlamini@example.com', seed);
  await s.go('board/waiting'); check(!/Notices waiting for a keeper/.test(await s.text()), 'someone who isn’t a keeper has no “Waiting for approval”');
  await s.go('board'); await s.page.click('.note-in[data-id="bn1"]'); await s.page.waitForSelector('[data-act="board:contact"]');
  await s.page.click('[data-act="board:contact"]'); await s.page.fill('#cm-msg', 'My cousin is a plumber in Howick'); await s.page.click('[data-act="board:send"]'); await s.settle();
  docs = await s.docsNow(); const m = Object.keys(docs).map(k => docs[k]).find(x => x.about === 'board' && x.aboutId === 'bn1');
  check(!!m && m.kind === 'direct' && m.to.join() === 'p14' && m.fromId === 'p05' && /cousin/.test(m.body), '“I can help” is a private message to the person who pinned it');
  await s.page.click('.note-in[data-id="bn4"]'); check(/Report to the keepers/.test(await s.page.$eval('[data-act="board:report"]', e => e.innerText)), 'Report to the keepers says so in words'); await s.page.click('[data-act="board:report"]'); await s.settle();
  docs = await s.docsNow(); check((docs['board/bn4'].reports || []).join() === 'p05', 'a report reaches the keepers');
  await finish(s);

  // Tim edits his live notice: it goes back to a keeper with no earlier approval left on it
  s = await session('tim.jacobs@example.com', Object.assign({}, seed, { 'board/bn1': Object.assign({}, seed['board/bn1'], { status: 'live', by: 'Thandi', decidedAt: Date.now() - 1000 }) }));
  await s.page.waitForSelector('main h1');
  const back = await s.page.evaluate(async () => {
    const ref = firebase.firestore().doc('board/bn1'), cur = (await ref.get()).data(), r = p => p.then(() => 'saved', e => e.code);
    const edit = Object.assign({}, cur, { status: 'waiting', title: 'Plumber needed (edited)', reports: [], endsAt: Date.now() + 86400000 });
    const out = [await r(ref.set(edit)), await r(ref.set(Object.assign({}, edit, { by: '', decidedAt: 0, note: '' })))];
    window.__fake.denied.length = 0; return out.join();
  });
  check(back === 'permission-denied,saved', 'an edited notice goes back to a keeper without the earlier approval on it');
  await finish(s);

  // Ended notices and listings: the poster is told, finds them under My notices / My listings, and puts them up again in one tap
  const DAY = 864e5, past = (id, o) => Object.assign({}, seed[id], { personId: 'p14', name: 'Tim', status: 'live', by: 'Linda', decidedAt: Date.now() - 32 * DAY, endsAt: Date.now() - 2 * DAY, renews: 0 }, o);
  const over = Object.assign({}, seed, { 'board/bn1': past('board/bn1'), 'board/bn2': past('board/bn2', { title: 'Lifts, renewed twice', renews: 2 }), 'market/mk1': past('market/mk1', { renews: 1, photos: 1 }), 'marketPhotos/mk1': { data: ['data:image/gif;base64,R0lGODlhAQABAAAAACw='] },
    'board/bnOld': past('board/bn1', { title: 'Long over', endsAt: Date.now() - 20 * DAY }) });
  s = await session('tim.jacobs@example.com', over, { ua: 'Mozilla/5.0 (Linux; Android 14) Mobile' });
  await s.page.setViewportSize({ width: 390, height: 844 });
  await s.go('home'); t = await s.text();
  check(/“I need a plumber” has ended – put it up again\?/.test(t) && /“Pine bookshelf” has ended – put it up again\?/.test(t) && !/Long over/.test(t), 'Home’s To do says a notice and a listing have ended – not one that ended 20 days ago');
  await s.go('messages'); t = await s.text();
  check(/Your notice has ended/.test(t) && /“I need a plumber” is no longer on the Community board/.test(t) && /Your listing has ended/.test(t) && !/Long over/.test(t) && !!(await s.page.$('.msg a[href="#/board/mine"]')), 'Messages has a note for each, with the way to My notices');
  await s.go('board'); t = await s.text();
  check(!/I need a plumber/.test(t) && /Lost: a blue umbrella/.test(t) && /My notices/.test(t), 'the Board tab no longer shows his ended notice; My notices is there');
  await s.go('board/mine');
  check(await s.page.$$eval('.note .cm-ribbon', n => n.map(x => x.textContent).join()) === 'Ended,Ended,Ended', '…it is under My notices, labelled “Ended”');
  const fits = () => s.page.evaluate(() => ({ wide: document.documentElement.scrollWidth <= 390 && Array.from(document.querySelectorAll('#modal *')).every(e => e.getBoundingClientRect().right <= 391), small: Array.from(document.querySelectorAll('#modal .dlg-foot .btn')).filter(b => b.getBoundingClientRect().height < 44).length, main: (document.querySelector('#modal .dlg-foot .btn.main') || {}).textContent, line: (document.querySelector('#modal .cm-ended') || {}).textContent || '' }));
  await s.page.click('.note-in[data-id="bn1"]'); await s.page.waitForSelector('[data-act="board:again"]');
  let f = await fits();
  check(f.wide && !f.small && f.main === 'Put it up again' && /^It ended on .+\. It will be deleted on .+\.$/.test(f.line) && !!(await s.page.$('#modal .cm-ribbon')) && !!(await s.page.$('[data-act="board:edit"]')) && !!(await s.page.$('[data-act="board:remove"]')) && !(await s.page.$('[data-act="board:renew"]')), 'opened at 390 px: the label, when it ended and is deleted, Put it up again, Change and Take it down');
  await s.page.click('[data-act="board:again"]'); await s.settle();
  docs = await s.docsNow(); const upAgain = docs['board/bn1'];
  check(upAgain.status === 'live' && upAgain.renews === 1 && upAgain.endsAt > Date.now() + 29 * DAY && upAgain.title === 'I need a plumber', 'one tap: it is up again for 30 days, and that counts as a renewal');
  await s.go('board'); check(/I need a plumber/.test(await s.text()), '…back on the Board tab');
  await s.go('messages'); check(!/“I need a plumber” is no longer/.test(await s.text()), '…and the note in Messages is gone');
  await s.go('board/mine'); await s.page.click('.note-in[data-id="bn2"]'); await s.page.waitForSelector('[data-act="board:again"]'); f = await fits();
  check(f.main === 'Ask a keeper to put it up again' && f.wide && !f.small, 'renewed twice already: Ask a keeper to put it up again');
  await s.page.click('[data-act="board:again"]'); await s.settle(); docs = await s.docsNow();
  check(docs['board/bn2'].status === 'waiting' && docs['board/bn2'].title === 'Lifts, renewed twice' && docs['board/bn2'].by === '' && docs['board/bn2'].decidedAt === 0, '…it goes to the keepers, unchanged');
  await s.go('market'); check(!/Pine bookshelf/.test(await s.text()), 'the Marketplace’s list leaves the ended listing out');
  await s.go('market/mine'); check(/Ended/.test(await s.page.textContent('.mk-card .cm-ribbon')), '…it is under My listings, labelled “Ended”');
  await s.page.click('.mk-card [data-id="mk1"]'); await s.page.waitForSelector('[data-act="market:again"]'); f = await fits();
  check(f.main === 'Put it up again' && /^It ended on/.test(f.line) && f.wide && !f.small, 'opened at 390 px: the same line and button');
  await s.page.click('[data-act="market:again"]'); await s.settle(); docs = await s.docsNow();
  check(docs['market/mk1'].status === 'live' && docs['market/mk1'].renews === 2 && docs['market/mk1'].endsAt > Date.now() + 29 * DAY && (docs['marketPhotos/mk1'] || {}).data.length === 1, 'one tap: the listing is up again, its photo still there');
  await finish(s);
  // A notice for an event: its own last day; the keeper sees it, approving keeps it, and the buttons on it say what they do
  s = await session('tim.jacobs@example.com', seed);
  const inDays = k => { const d = new Date(Date.now() + k * DAY); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  await s.page.setViewportSize({ width: 390, height: 844 });
  await s.go('board'); await s.page.click('[data-act="board:pin"]'); await s.page.waitForSelector('#bd-until', { state: 'attached' });
  const setDay = v => s.page.$eval('#bd-until', (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, v);
  await s.page.fill('#bd-title', 'Carol service'); await setDay(inDays(45)); await s.page.click('[data-act="board:save"]');
  check(/Choose a day from today to/.test(await s.page.textContent('#bd-err')), 'a last day more than 30 days ahead is refused, in words');
  await setDay(inDays(5)); await s.page.click('[data-act="board:save"]'); await s.settle();
  docs = await s.docsNow(); const carolId = Object.keys(docs).find(k => k.startsWith('board/') && docs[k].title === 'Carol service'), carol = docs[carolId];
  check(!!carol && carol.status === 'waiting' && (carol.endsAt + 1) % 9e5 === 0 && carol.endsAt > Date.now() + 4 * DAY && carol.endsAt < Date.now() + 6 * DAY, 'pinned with its last day');
  await finish(s);
  s = await session('thandi.mokoena@example.com', Object.assign({}, seed, { [carolId]: carol }));
  await s.page.setViewportSize({ width: 390, height: 844 });
  await s.go('board/waiting'); check(/Up until/.test(await s.text()), 'the keeper sees until when it stays up');
  await s.page.click('[data-act="board:decide"][data-id="' + carolId.slice(6) + '"][data-a="approve"]'); await s.settle(); docs = await s.docsNow();
  check(docs[carolId].status === 'live' && docs[carolId].endsAt === carol.endsAt && Object.keys(docs).some(k => k.startsWith('messages/') && docs[k].aboutId === carolId.slice(6) && /It stays up until/.test(docs[k].body)), 'approved: that day is kept, and the poster is told it');
  await s.go('board'); await s.page.click('.note-in[data-id="bn4"]'); await s.page.waitForSelector('#modal [data-act="board:report"]');
  const say = await s.page.$$eval('#modal .dlg-foot .btn', n => n.map(b => ({ t: b.innerText.trim(), h: b.getBoundingClientRect().height, r: b.getBoundingClientRect().right })));
  check(say.map(b => b.t).join() === 'I can help,Report to the keepers,Take it down' && say.every(b => b.h >= 44 && b.r <= 390), 'a keeper’s buttons on someone else’s notice are in words, and fit a phone: ' + say.map(b => b.t).join());
  await finish(s);
  // A notice that was up is changed: the keepers are told exactly what
  const wasUp = Object.assign({}, seed, { 'board/bn1': Object.assign({}, seed['board/bn1'], { personId: 'p14', status: 'live', by: 'Thandi', note: '', title: 'Carol service', body: 'Come at 6pm to the hall.', phone: '', endsAt: Date.now() + 9 * DAY }) });
  s = await session('tim.jacobs@example.com', wasUp);
  await s.go('board'); await s.page.click('.note-in[data-id="bn1"]'); await s.page.waitForSelector('#modal [data-act="board:edit"]'); await s.page.click('#modal [data-act="board:edit"]'); await s.page.waitForSelector('#bd-title');
  await s.page.fill('#bd-body', 'Come at 7pm to the hall.'); await setDay(inDays(5)); await s.page.click('[data-act="board:save"]'); await s.settle();
  docs = await s.docsNow(); const moved = docs['board/bn1'];
  check(moved.status === 'waiting' && moved.note.length <= 300 && /"live"/.test(moved.note), 'a changed notice goes to the keepers with a record of what was changed (the rules allow it)');
  await finish(s);
  s = await session('thandi.mokoena@example.com', Object.assign({}, seed, { 'board/bn1': moved }));
  await s.page.setViewportSize({ width: 390, height: 844 });
  await s.go('home'); check(/2 notices waiting for a keeper \(1 new, 1 changed or sent again\)/.test(await s.text()), 'a keeper’s To do says how many are new and how many changed');
  await s.go('board/waiting'); const told2 = await s.page.$$eval('.cm-q .cm-what', n => n.map(e => e.innerText.replace(/\s+/g, ' ').trim()));
  check(told2.includes('New') && told2.some(x => /^Changed – it was already up Last day Was 30 days after it goes up Now .+ The words Was 6pm Now 7pm$/.test(x)), 'the keepers’ list says new, or exactly what was changed: ' + told2.join(' | '));
  check(await s.page.evaluate(() => document.documentElement.scrollWidth <= 390), '…and it fits a phone');
  await s.page.click('[data-act="board:decide"][data-id="bn1"][data-a="approve"]'); await s.settle(); docs = await s.docsNow();
  check(docs['board/bn1'].status === 'live' && docs['board/bn1'].note === '', 'approved: the record is gone');
  await finish(s);
  // Someone else sees them again, and is never told about someone else's ended ones
  s = await session('sipho.dlamini@example.com', Object.assign({}, over, { 'board/bn1': upAgain, 'market/mk1': docs['market/mk1'] }));
  await s.go('board'); t = await s.text(); check(/I need a plumber/.test(t) && !/Long over|renewed twice/.test(t), 'someone else sees the notice again, and no ended one');
  await s.go('market'); check(/Pine bookshelf/.test(await s.text()), '…and the listing');
  await s.go('home'); check(!/” has ended/.test(await s.text()), '…with nothing about ended ones on their Home');
  await s.go('messages'); check(!/(notice|listing) has ended/.test(await s.text()), '…nor in their Messages');
  await finish(s);
  // Switched off: nothing about it anywhere
  s = await session('tim.jacobs@example.com', Object.assign({}, over, { 'settings/church': Object.assign({}, seed['settings/church'], { modules: Object.assign({}, seed['settings/church'].modules, { board: false, market: false }) }) }));
  await s.go('home'); t = await s.text(); await s.go('messages'); t += await s.text();
  check(!/” has ended|Your (notice|listing) has ended/.test(t), 'while the parts are switched off, nothing says that something has ended');
  await finish(s);

  // Linda (Administrator) chooses the keepers; an attendee never sees either part
  s = await session('linda.pillay@example.com', seed);
  await s.go('board'); await s.page.click('.page-head details.menu summary'); await s.page.click('[data-act="board:keepers"]'); await s.page.waitForSelector('#cm-keeper-list');
  check(await s.page.$$eval('#cm-keeper-list .item', n => n.length) >= 3, 'Keepers… lists the first keepers (Administrators and Pastors)');
  await s.page.fill('.cg-q[data-for="cm-keepers"]', 'Megan'); await s.page.waitForSelector('[data-act="board:keeperin"]'); await s.page.click('[data-act="board:keeperin"]'); await s.settle();
  docs = await s.docsNow(); check((docs['settings/church'].keepers || {}).board.includes('p17'), 'adding a keeper saves the church’s own list');
  await finish(s);
  s = await session('jason.naidoo@example.com', seed);
  await s.go('home'); t = (await s.page.textContent('body')) || '';
  check(!/Community board/.test(t) && !/Marketplace/.test(t), 'an attendee sees neither the Community board nor the Marketplace');
  await finish(s);
  // …until the church ticks "See the Community board" in Settings → Attendees (16 Dec 2026): then they read the notices – and only read
  const ticked = Object.assign({}, seed, { 'settings/church': Object.assign({}, seed['settings/church'], { attendeeCan: ['names', 'write', 'board'] }) });
  s = await session('jason.naidoo@example.com', ticked);
  await s.go('board'); t = await s.text();
  check(/Lost: a blue umbrella/.test(t) && !/kittens/.test(t) && await s.page.$$eval('.cork .note', n => n.length) >= 2, 'an attendee with the tick reads the live notices, not one still waiting');
  check(!(await s.page.$('[data-act="board:pin"]')) && !/Marketplace/.test(t), '…with no Pin a notice button, and no Marketplace');
  await s.page.click('.note-in[data-id="bn1"]'); await s.page.waitForSelector('.dlg-body .note');
  check(!(await s.page.$('[data-act="board:contact"]')) && !(await s.page.$('[data-act="board:report"]')), '…and nothing to write to the poster or report');
  await s.page.keyboard.press('Escape');
  await s.go('home'); check(!!(await s.page.$('.pins .pin-strip')), '…and Home shows the latest notices');
  await s.page.click('[data-act="board:hidecard"]'); await s.settle();
  check(!/Latest on the Community board/.test(await s.text()), '…and “Hide this from my Home” works for an attendee too');
  await s.go('board'); t = await s.text();
  check(/Notices from the church family\. A keeper checks each one first\./.test(t) && !/My notices|Waiting for approval/.test(t), '…the lead says the notices are from the church family, with no My notices or Waiting tab');
  await finish(s);
  // An attendee reads an empty board: one friendly line, no button
  const bare = Object.assign({}, ticked); Object.keys(bare).forEach(k => { if (k.startsWith('board/')) delete bare[k]; });
  s = await session('jason.naidoo@example.com', bare);
  await s.go('board'); t = await s.text();
  check(/Notices from the church family will appear here\./.test(t) && !(await s.page.$('.cork-empty .btn')) && !(await s.page.$('[data-act="board:pin"]')), 'an empty board says one friendly thing to an attendee, with no button');
  await finish(s);
  // A Church Partner pinning a notice is told attendees can see it too, only once the church lets them
  s = await session('tim.jacobs@example.com', ticked);
  await s.go('board'); await s.page.click('[data-act="board:pin"]'); await s.page.waitForSelector('#bd-title');
  check(/Attendees can see this too\./.test(await s.page.textContent('#modal')), 'the pin window says “Attendees can see this too.” when the tick is on');
  await finish(s);
  s = await session('tim.jacobs@example.com', seed);
  await s.go('board'); await s.page.click('[data-act="board:pin"]'); await s.page.waitForSelector('#bd-title');
  check(!/Attendees can see this too\./.test(await s.page.textContent('#modal')), '…and says nothing about it when the tick is off');
  await finish(s);
  // Linda ticks "See the Community board": asked first, because notices are already on the board
  s = await session('linda.pillay@example.com', seed);
  await s.go('settings/attendees'); await s.page.waitForSelector('.st-att[value="board"]');
  await s.atRest();   // the app's own late saves draw the page again, which would take the tick off on a slow computer
  await s.page.check('.st-att[value="board"]'); await s.page.click('[data-act="settings:attendees"]');
  await s.page.waitForSelector('[data-act="settings:attendeesgo"]');
  check(/notices are on the board now\. They were pinned when only Church Partners could see them/.test(await s.page.textContent('#modal')), 'switching the board on for attendees asks first, saying how many notices they would read');
  await s.page.click('#modal [data-act="hub:close"]'); await s.settle();
  docs = await s.docsNow(); check(!(((docs['settings/church'] || {}).attendeeCan) || []).includes('board'), '…Cancel saves nothing about it');
  await s.page.click('[data-act="settings:attendees"]'); await s.page.waitForSelector('[data-act="settings:attendeesgo"]');
  await s.page.click('[data-act="settings:attendeesgo"]'); await s.settle();
  docs = await s.docsNow(); check((docs['settings/church'].attendeeCan || []).includes('board'), '…“Let attendees see the board” saves the tick');
  await finish(s);
};
