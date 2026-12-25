/* Church & Trellis – browser test, part: Songs, a part of Service plan (js/songs-ui.js; the rules are tested in tests/songs.test.js and
 * tests/chordpro.test.js, the Store's reads and writes in tests/app/order.js).
 * One part of tests/app.test.js, which starts the browser and runs every part in turn: node tests/app.test.js
 * The story: an Administrator fills in Set up, adds a song, reads it in another key, brings in two files (one with a problem) and makes the
 * CCLI report; a Pastor picks a song for next Sunday with the singer's key; a singer reads the songs and changes none; a member with no
 * music position sees no Songs tab; a song opened once opens again without a connection; then a phone in five languages.
 * The words and chords here are public domain or made up for this test: never put a song's words from anywhere else in the repository. */
'use strict';
const fs = require('fs');
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session } = ctx;
  console.log('Songs:');
  const sec = back => ({ seconds: Math.floor((Date.now() - back) / 1000) });
  const amazing = '{title: Amazing Grace}\n{key: G}\n{start_of_verse: Verse 1}\nA[G]mazing grace, how [C]sweet the [G]sound\n{end_of_verse}\n{start_of_chorus}\n[D]Made-up refrain for a [G]test\n{end_of_chorus}';
  const lanterns = '{title: Lanterns on the Water}\n{key: D}\n[D]Lanterns on the [G]water, [A]made up for a [D]test';
  const songDocs = () => {
    const d = seedDocs(), st = d['settings/church'];
    st.modules = Object.assign({}, st.modules, { order: true });
    d['songs/p0001'] = { v: 1, _at: sec(864e5), s: {
      a1: { t: 'Amazing Grace', by: 'John Newton', pd: true, c: 'Public domain', key: 'G', tags: ['Grace'], cp: amazing, keys: { p22: 'A' } },
      a2: { t: 'Lanterns on the Water', by: 'A made-up writer', ccli: '0000001', key: 'D', tags: ['Evening'], cp: lanterns, pdf: 'https://drive.google.com/file/d/made-up/view', link: 'https://example.com/recording' } } };
    // The last two Sunday mornings, planned and sent, so that there is something to count
    Object.keys(d).filter(k => /^services\/sv[01]$/.test(k)).forEach(k => {
      d[k].orderOk = { at: Date.now() - 864e6, by: 'p02' }; d[k].orderLog = [];
      d[k].order = [{ id: 'h1', k: 'song', t: 'Amazing Grace', song: 'a1', key: 'G', m: 5 }, { id: 'h2', k: 'song', t: 'Lanterns on the Water', song: 'a2', key: 'D', m: 5 }];
    });
    return d;
  };
  const carry = async s => { const d = await s.docsNow(); Object.keys(d).forEach(k => { if (d[k]) delete d[k]._at; }); return d; };
  const page = async s => (await s.page.textContent('main')) || '';
  const act = (s, a) => s.page.click('[data-act="order:' + a + '"]');
  const chip = (s, a, v) => s.page.click('[data-act="order:' + a + '"][data-v="' + v + '"]');
  const songs = async s => { const d = await s.docsNow(); return Object.keys(d).filter(k => /^songs\//.test(k) && d[k]).reduce((all, k) => all.concat(Object.keys(d[k].s).map(id => Object.assign({ id }, d[k].s[id]))), []); };
  const songCalled = async (s, t) => (await songs(s)).filter(x => x.t === t)[0];
  const chords = s => s.page.$$eval('.sg-chartbox .sg-chord', l => l.map(x => x.textContent.trim()).filter(Boolean).join(' '));
  const titles = s => s.page.$$eval('.sg-card:not([hidden]) .sg-name b', l => l.map(x => x.textContent));
  const tabs = s => s.page.$$eval('.seg a', l => l.map(x => x.getAttribute('href')));
  const catchPrint = s => s.page.evaluate(() => { window.__printed = ''; window.print = () => { window.__printed = document.getElementById('print-only').textContent; window.dispatchEvent(new Event('afterprint')); }; });
  const openList = async s => { await s.go('home'); await s.go('order/songs'); await s.page.waitForSelector('.sg-card'); };
  const openSong = async (s, id) => { await s.go('home'); await s.go('order/songs/' + id); await s.page.waitForSelector('.sg-chartbox'); };
  const moreBtn = async (s, href) => { await s.page.click('.sg-top details.menu summary'); await s.page.click('.sg-top a[href="' + href + '"]'); };

  /* ---------- an Administrator: Set up, the library, a new song, another key, import, the report ---------- */
  let s = await session('linda.pillay@example.com', songDocs());
  await s.go('order/setup'); await s.page.waitForSelector('.sg-set');
  await s.page.fill('.sg-set [data-s="licence"]', '0000000');
  await chip(s, 'song-kind', 'digital'); await chip(s, 'song-team', 'worship');
  await act(s, 'song-setsave'); await s.settle();
  let set = (await s.docsNow())['settings/church'];
  check(set.ccli && set.ccli.licence === '0000000' && set.ccli.kinds.join() === 'digital' && (set.musicTeams || []).join() === 'worship', 'Set up: the licence number, what the church does, and the music departments');

  await openList(s);
  check((await tabs(s)).indexOf('#/order/songs') >= 0 && (await titles(s)).join('|') === 'Amazing Grace|Lanterns on the Water', 'the Songs tab: each song as a card, by title');
  check(/Sung 2 times in the past year · last on/.test(await s.page.textContent('.sg-card[data-id="a1"]')) && (await s.page.textContent('.sg-card[data-id="a1"] .sg-key')) === 'G', '…with its key and how often it was sung');
  await s.page.fill('#sg-q', 'made up water');
  check((await titles(s)).join() === 'Lanterns on the Water', 'search by words of the song');
  await s.page.fill('#sg-q', 'grace');
  check((await titles(s)).join() === 'Amazing Grace', '…and by tag or title');
  await s.page.fill('#sg-q', 'nothing like it');
  check((await titles(s)).length === 0 && await s.page.isVisible('.sg-none'), 'nothing found is said');
  await s.page.fill('#sg-q', '');

  await s.page.click('.sg-top a[href="#/order/songs/new"]'); await s.page.waitForSelector('#sg-form');
  await act(s, 'song-save'); await s.page.waitForSelector('#sg-form .note.bad');
  check(/Give the song a title\./.test(await page(s)), 'a song needs a title');
  await s.page.fill('#sg-form [data-f="t"]', 'River Stones');
  await s.page.fill('#sg-form [data-f="ccli"]', '0000002');
  await s.page.selectOption('#sg-form [data-f="key"]', 'G');
  await s.page.fill('#sg-form [data-f="cp"]', '[G]River stones are [C]smooth and [D]round [');
  check(/A square bracket \[ or \] has no partner\./.test(await s.page.textContent('#sg-preview')) && /River/.test(await s.page.textContent('#sg-preview')), 'the preview beside the box, with the problems listed');
  await s.page.fill('#sg-form [data-f="cp"]', '[G]River stones are [C]smooth and [D]round');
  check(!(await s.page.$('#sg-preview .sg-problems')), '…and gone once put right');
  await s.page.selectOption('#sg-singer', 'p22'); await s.page.selectOption('#sg-singerkey', 'E'); await act(s, 'song-keyin');
  await act(s, 'song-save'); await s.settle(); await s.page.waitForSelector('.sg-chartbox');
  let x = await songCalled(s, 'River Stones');
  check(x && x.key === 'G' && x.ccli === '0000002' && /^\{key: G\}/.test(x.cp) && x.keys.p22 === 'E' && !x.pd, 'saved: the fields, the chart with its key, and a singer’s key');
  check(await s.page.evaluate(() => location.hash) === '#/order/songs/' + x.id && await chords(s) === 'G C D' && /Ayanda Nkosi: E/.test(await page(s)), 'its page shows the chart and the singer’s key');

  await chip(s, 'song-key', 'A');
  check(await chords(s) === 'A D E', 'another key: the chords follow');
  await s.page.click('.sg-capos summary'); await chip(s, 'song-capo', 2);
  check(await chords(s) === 'G C D' && /Capo 2: play these shapes \(G\)\. It sounds in A\./.test(await page(s)), 'with a capo: the shapes, and what it sounds in');
  await chip(s, 'song-chart', 'numbers');
  check(await chords(s) === '1 4 5', 'numbers');
  await chip(s, 'song-chart', 'words');
  check(await chords(s) === '' && /River stones are smooth and round/.test(await s.page.textContent('.sg-chart')), 'words only');
  check((await songCalled(s, 'River Stones')).key === 'G', 'reading it in another key changes nothing');
  await openSong(s, 'a2');
  check((await s.page.getAttribute('.sg-links a[href*="drive.google.com"]', 'target')) === '_blank' && /A PDF cannot be put into another key\./.test(await page(s)), 'the recording and the church’s PDF are links, and the page says what a PDF cannot do');
  check(/Morning service/.test(await s.page.textContent('.sg-sunglist')) && (await s.page.$$('.sg-sunglist li')).length === 2, 'where it was sung');

  // Change: what was saved by someone else in the meantime stays (songSave gets the song as it was when the form opened)
  await s.page.click('.sg-head a.btn.primary'); await s.page.waitForSelector('#sg-form');
  await s.page.evaluate(() => { const F = window.__fake, k = 'songs/p0001', d = JSON.parse(JSON.stringify(F.docs[k])); d.s.a2.tags = ['Evening', 'Made up']; d._at = { seconds: Date.now() / 1000 }; F.docs[k] = d; });
  await s.page.fill('#sg-form [data-f="by"]', 'Another made-up writer');
  await s.page.click('#sg-form [data-act="order:song-pd"]'); await s.page.click('#sg-form [data-act="order:song-pd"]');
  await act(s, 'song-save'); await s.settle();
  x = await songCalled(s, 'Lanterns on the Water');
  check(x.by === 'Another made-up writer' && x.tags.join() === 'Evening,Made up', 'Change saves what was changed, and only that');

  // Leaving a half-typed song asks first
  await s.go('home'); await s.go('order/songs/new'); await s.page.waitForSelector('#sg-form');
  await s.page.fill('#sg-form [data-f="t"]', 'Half a song');
  await s.page.click('.sg-back a'); await s.page.waitForSelector('[data-act="order:song-leave"]');
  check(/#\/order\/songs\/new$/.test(await s.page.evaluate(() => location.hash)), 'leaving with unsaved words asks first');
  await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
  check(await s.page.inputValue('#sg-form [data-f="t"]') === 'Half a song', '…and keeps them');
  await s.page.click('.sg-back a'); await act(s, 'song-leave'); await s.page.waitForSelector('.sg-card');
  check(!(await songCalled(s, 'Half a song')), 'leaving saves nothing');

  // Import: two files, one with a problem
  await moreBtn(s, '#/order/songs/import'); await s.page.waitForSelector('#sg-file');
  check(/If your church has SongSelect, download the ChordPro file there and bring it in here\./.test(await page(s)), 'the sentence about SongSelect');
  const file = (name, body) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(body) });
  await s.page.setInputFiles('#sg-file', [
    file('morning.cho', '{title: Morning Lamp}\n{key: C}\n[C]A made-up lamp for [F]morning'),
    file('gate.cho', '{title: Broken Gate}\n{key: G}\n[G]A made-up gate [D that will not close')]);
  await s.page.waitForSelector('.sg-imp');
  check((await s.page.$$('.sg-imp')).length === 2 && (await s.page.$$('.sg-imp .sg-problems li')).length === 1 && /has no partner/.test(await s.page.textContent('.sg-imp:nth-of-type(2), .sg-imp >> nth=1')), 'two files read; the one problem is shown on its own song');
  check(!(await songCalled(s, 'Morning Lamp')), 'nothing is saved before Save all');
  // A file with a capo: the question is asked, and Save all waits for the answer
  await s.page.fill('#sg-pastebox', '{title: Capo Song}\n{key: G}\n{capo: 2}\n[G]A made-up line with a [D]capo');
  await act(s, 'song-paste'); await s.page.waitForSelector('[data-act="order:song-impanswer"]');
  check(/This song says capo 2\. What do its chords show\?/.test(await page(s)) && !!(await s.page.$('[data-act="order:song-saveall"][disabled]')), 'a file with a capo asks how its chords are written, and nothing is saved until answered');
  await chip(s, 'song-impanswer', 'shapes');
  await act(s, 'song-saveall'); await s.settle();
  const all = await songs(s), by = t => all.filter(y => y.t === t)[0];
  check(by('Morning Lamp') && by('Broken Gate') && by('Capo Song'), 'Save all saves each song');
  check(/\[A\]A made-up line with a \[E\]capo/.test(by('Capo Song').cp) && by('Capo Song').key === 'A', 'written as shapes: kept as the chords that sound');

  // Take a song out
  await openSong(s, by('Broken Gate').id);
  await s.page.click('.sg-head details.menu summary'); await act(s, 'song-remove'); await act(s, 'song-removeyes'); await s.settle();
  check(!(await songCalled(s, 'Broken Gate')), 'Take out of the library, after asking');

  // The CCLI report
  await openList(s); await moreBtn(s, '#/order/ccli'); await s.page.waitForSelector('.sg-table');
  let t = await s.page.textContent('.sg-table');
  check(/Lanterns on the Water/.test(t) && /0000001/.test(t) && !/Amazing Grace/.test(t), 'the report: the songs sung, and a public-domain song left out');
  check(/Public-domain songs left out: 1/.test(await page(s)), '…and says that one was left out');
  check(!/No CCLI licence number/.test(await page(s)) && /Digital/.test(t), 'a column for what the church does');
  const [down] = await Promise.all([s.page.waitForEvent('download'), act(s, 'song-csv')]);
  const csv = fs.readFileSync(await down.path(), 'utf8');
  check(/ccli-report-.*\.csv$/.test(down.suggestedFilename()) && /Lanterns on the Water,0000001,2/.test(csv) && !/Amazing/.test(csv), 'Download gives the same table');
  await catchPrint(s); await act(s, 'song-print'); await s.page.waitForFunction(() => window.__printed);
  check(/Lanterns on the Water/.test(await s.page.evaluate(() => window.__printed)), 'Print');
  const made = await carry(s);
  await finish(s);

  // With no licence number filled in, the page says so and still lists the songs
  const none = JSON.parse(JSON.stringify(made)); delete none['settings/church'].ccli;
  s = await session('linda.pillay@example.com', none);
  await s.go('order/ccli'); await s.page.waitForSelector('.sg-table');
  check(/No CCLI licence number is filled in yet\./.test(await page(s)) && /Lanterns on the Water/.test(await s.page.textContent('.sg-table')), 'with no licence number the page says so and still lists the songs');
  await finish(s);

  /* ---------- a Pastor picks a song for a plan ---------- */
  s = await session('thandi.mokoena@example.com', JSON.parse(JSON.stringify(made)));
  await s.go('order/se2'); await s.page.waitForSelector('.od-item');
  await act(s, 'add'); await s.page.waitForSelector('#modal #od-t');
  await s.page.click('#od-kind [data-v="song"]'); await s.page.click('#od-lead [data-v="who"]'); await s.page.selectOption('#od-who', 'p22');
  await act(s, 'picksong'); await s.page.waitForSelector('.sg-pick');
  check(/Ayanda Nkosi sings it in A/.test(await s.page.textContent('.sg-pick[data-id="a1"]')), 'the picker says the key the leader sings it in');
  await s.page.fill('#sg-pq', 'amazing');
  check((await s.page.$$('.sg-pick')).length === 1, 'find a song in the picker');
  await s.page.click('.sg-pick[data-id="a1"]'); await s.page.waitForSelector('#modal #od-t');
  check(await s.page.inputValue('#od-t') === 'Amazing Grace' && await s.page.inputValue('#od-key') === 'A' && /From the song library: Amazing Grace/.test(await s.page.textContent('#modal')), 'the item takes the song, its title and the leader’s key');
  await s.page.fill('#od-key', 'Bb'); await act(s, 'done'); await s.page.waitForSelector('#modal #od-t', { state: 'detached' });
  await act(s, 'save'); await s.settle();
  let item = (await s.docsNow())['services/se2'].order.filter(i => i.song === 'a1')[0];
  check(item && item.key === 'Bb' && item.t === 'Amazing Grace' && item.who === 'p22', 'the plan keeps song, key and title; the key can be changed');
  await catchPrint(s);
  if (await s.page.$('.page-head details.menu')) await s.page.click('.page-head details.menu summary');
  await s.page.click('.page-head [data-act="order:setprint"]'); await s.page.waitForFunction(() => window.__printed);
  check(/Amazing Grace/.test(await s.page.evaluate(() => window.__printed)) && /Bb/.test(await s.page.evaluate(() => window.__printed)), 'Print the set list');
  if (await s.page.$('.page-head details.menu')) await s.page.click('.page-head details.menu summary');
  const [list] = await Promise.all([s.page.waitForEvent('download'), s.page.click('.page-head [data-act="order:setcsv"]')]);
  check(/^set-list-.*\.csv$/.test(list.suggestedFilename()) && /Amazing Grace/.test(fs.readFileSync(await list.path(), 'utf8')), '…and download it');
  await finish(s);

  /* ---------- a singer reads; a member with no music position sees no Songs tab ---------- */
  s = await session('ayanda.nkosi@example.com', JSON.parse(JSON.stringify(made)));
  await openList(s);
  check(!(await s.page.$('a[href="#/order/songs/new"]')) && !(await s.page.$('a[href="#/order/songs/import"]')) && !(await s.page.$('a[href="#/order/ccli"]')), 'someone with a position in a music department sees the songs, with no Add, Import or report');
  await openSong(s, 'a1');
  check(!(await s.page.$('.sg-head .btn')) && await chords(s) !== '', '…and reads the chart, with nothing to change it');
  await s.go('order/songs/new'); await s.page.waitForSelector('.sg-card');
  check(!(await s.page.$('#sg-form')), '…also by its address');

  /* ---------- offline: a song opened once opens again ---------- */
  await openSong(s, 'a2');
  await s.page.reload(); await s.page.waitForSelector('.app'); await s.settle();
  await s.page.evaluate(() => { window.__fake.failList = /^songs$/; Object.defineProperty(navigator, 'onLine', { get: () => false, configurable: true }); });
  await openSong(s, 'a2');
  check(/Lanterns on the Water/.test(await page(s)) && /D G A D/.test(await chords(s)), 'without a connection a song opened before opens again, with its chart');
  s.errs.length = 0;
  await finish(s);

  s = await session('tim.jacobs@example.com', JSON.parse(JSON.stringify(made)));
  await s.go('order'); await s.page.waitForSelector('.od-card');
  check((await tabs(s)).indexOf('#/order/songs') < 0, 'a member without music sees no Songs tab');
  await s.go('order/songs'); await s.page.waitForTimeout(200);
  check(!(await s.page.$('.sg-card')) && !!(await s.page.$('.od-card')) && !(await s.page.evaluate(() => Store.songsReady())), '…nothing by its address either, and no songs are read');
  await finish(s);

  /* ---------- a phone, in five languages ---------- */
  s = await session('linda.pillay@example.com', JSON.parse(JSON.stringify(made)));
  await s.page.setViewportSize({ width: 390, height: 844 });
  const fits = async what => {
    await s.page.waitForTimeout(80);
    const w = await s.page.evaluate(() => {
      const m = document.querySelector('#modal .dlg-body');
      const tight = [].filter.call(document.querySelectorAll('main .btn, #modal .btn'), b => b.offsetParent && b.scrollWidth > b.clientWidth + 1).map(b => b.textContent.trim());
      return { over: Math.max(document.documentElement.scrollWidth - document.documentElement.clientWidth, m ? m.scrollWidth - m.clientWidth : 0), tight };
    });
    check(w.over <= 1 && !w.tight.length, 'at 390px, ' + what + ' fits' + (w.over > 1 ? ' (' + w.over + 'px too wide)' : '') + (w.tight.length ? ' (too long for its button: ' + w.tight.join(' | ') + ')' : ''));
    if (process.env.SHOTS) { await s.page.waitForTimeout(400); await s.page.screenshot({ path: process.env.SHOTS + '/songs-' + what.replace(/\W+/g, '-') + '.png', animations: 'disabled', fullPage: !(await s.page.$('#modal .overlay')) }); }
  };
  for (const lang of ['en', 'af', 'zu', 'xh', 'st']) {   // with letters a little wider, as on GitHub's computers
    await s.page.evaluate(async v => { await I18n.set(v); document.body.style.letterSpacing = '0.03em'; }, lang);
    await openList(s); await s.page.click('.sg-filters summary'); await fits(lang + ' list');
    await openSong(s, 'a1'); await s.page.click('.sg-capos summary'); await chip(s, 'song-capo', 2); await fits(lang + ' song');
    await openSong(s, 'a2'); await fits(lang + ' song with links');
    await s.go('home'); await s.go('order/songs/new'); await s.page.waitForSelector('#sg-form');
    await s.page.fill('#sg-form [data-f="cp"]', '{capo: 2}\n[G]A made-up line that is long enough to have to wrap on a small phone [D]screen [');
    await s.page.selectOption('#sg-singer', 'p22'); await s.page.selectOption('#sg-singerkey', 'E'); await act(s, 'song-keyin');
    await fits(lang + ' new song');
    await act(s, 'song-save'); await s.page.waitForSelector('#modal .sg-answer, #sg-form .note.bad');
    if (await s.page.$('#modal .sg-answer')) await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
    await fits(lang + ' new song with no title');
    await s.page.fill('#sg-form [data-f="t"]', 'A made-up title'); await act(s, 'song-save'); await s.page.waitForSelector('#modal .sg-answer'); await fits(lang + ' capo question');
    await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
    await s.page.click('.sg-back a'); await act(s, 'song-leave'); await s.page.waitForSelector('.sg-card');
    await s.go('order/songs/import'); await s.page.waitForSelector('#sg-pastebox');
    for (const n of [1, 2]) { await s.page.fill('#sg-pastebox', '{title: Capo Song ' + n + '}\n{key: A}\n{capo: 2}\n[G]A made-up line with a [D]capo ['); await act(s, 'song-paste'); }
    await s.page.waitForSelector('[data-act="order:song-impanswer"]'); await fits(lang + ' import');
    while (await s.page.$('[data-act="order:song-impout"]')) await s.page.click('[data-act="order:song-impout"]');
    await s.go('order/ccli'); await s.page.waitForSelector('.sg-table'); await fits(lang + ' report');
    await s.go('order/setup'); await s.page.waitForSelector('.sg-set'); await fits(lang + ' set up');
    await s.go('order/se2'); await s.page.waitForSelector('.od-item'); await act(s, 'add'); await s.page.waitForSelector('#modal #od-t');
    await s.page.click('#od-kind [data-v="song"]'); await act(s, 'picksong'); await s.page.waitForSelector('.sg-pick'); await fits(lang + ' choose a song');
    await s.page.click('.sg-pick[data-id="a1"]'); await s.page.waitForSelector('#modal .sg-linked'); await fits(lang + ' item with a song');
    await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
  }
  await s.page.evaluate(async () => { await I18n.set('en'); document.body.style.letterSpacing = ''; });
  await finish(s);
};
