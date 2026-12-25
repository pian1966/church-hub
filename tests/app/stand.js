/* Church & Trellis – browser test, part: the Music stand, a part of Service plan (js/stand.js).
 * One part of tests/app.test.js, which starts the browser and runs every part in turn: node tests/app.test.js
 * The story: an Administrator opens next Sunday's stand, turns pages by the keys a foot pedal sends, by tapping and by swiping, goes on
 * into the next song, turns half pages, changes what is shown, and leaves; a song missing from the device is named; after one opening it
 * works without a connection; a singer sees it, a member who is not serving does not; then a phone and a tablet, light and dark.
 * The words and chords here are public domain or made up for this test: never put a song's words from anywhere else in the repository. */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session } = ctx;
  console.log('Music stand:');
  const sec = back => ({ seconds: Math.floor((Date.now() - back) / 1000) });
  const long = '{title: Long Road}\n{key: D}\n' + Array.from({ length: 14 }, (x, i) => '{start_of_verse: Verse ' + (i + 1) + '}\n[D]Made-up line number ' + (i + 1) + ' along the [G]road for a [A]test\n[D]And a second made-up line that is [G]long enough to wrap on a small [D]phone\n{end_of_verse}').join('\n');
  const docs = () => {
    const d = seedDocs(), st = d['settings/church'];
    st.modules = Object.assign({}, st.modules, { order: true });
    st.musicTeams = ['worship'];
    d['songs/p0001'] = { v: 1, _at: sec(864e5), s: {
      a1: { t: 'Amazing Grace', by: 'John Newton', pd: true, key: 'G', bpm: 72, cp: '{title: Amazing Grace}\n{key: G}\n{start_of_verse: Verse 1}\nA[G]mazing grace, how [C]sweet the [G]sound\n{end_of_verse}' },
      a2: { t: 'Long Road', key: 'D', cp: long },
      a3: { t: 'Paper Only', key: 'C', pdf: 'https://drive.google.com/file/d/made-up/view' } } };
    Object.assign(d['services/se2'], { orderOk: { at: Date.now() - 864e5, by: 'p02' }, orderLog: [], order: [
      { id: 'w', k: 'welcome', t: '', m: 5 },
      { id: 'h1', k: 'song', t: 'Amazing Grace', song: 'a1', key: 'A', m: 5, note: 'Start softly' },
      { id: 'h2', k: 'song', t: 'Long Road', song: 'a2', m: 5 },
      { id: 'h3', k: 'song', t: 'Paper Only', song: 'a3', m: 5 },
      { id: 'h4', k: 'song', t: 'Gone Song', song: 'zz9', m: 5 }] });
    return d;
  };
  const at = s => s.page.textContent('#st .st-at');
  const title = s => s.page.textContent('#st .st-head h2');
  const moved = s => s.page.$eval('#st .st-sheet', el => -(new DOMMatrix(getComputedStyle(el).transform).m42 || 0));
  const chords = s => s.page.$$eval('#st .sg-chord', l => l.map(x => x.textContent.trim()).filter(Boolean).join(' '));
  const status = s => s.page.textContent('#st .st-status');
  const tap = (s, what) => s.page.click('#st [data-st="' + what + '"]');
  const press = async (s, k) => { await s.page.keyboard.press(k); await s.page.waitForTimeout(30); };
  const open = async (s, id) => { await s.go('home'); await s.go('order/stand/' + (id || 'se2')); await s.page.waitForSelector('#st .st-at:not(:empty)'); };
  const ready = s => s.page.waitForSelector('#st .st-ready');
  const stageBox = async s => (await s.page.$('#st .st-stage')).boundingBox();
  /** No line is cut in half at the top or the bottom of the page on screen. */
  const whole = s => s.page.evaluate(() => {
    const w = document.querySelector('#st .st-window').getBoundingClientRect();
    return ![].some.call(document.querySelectorAll('#st .sg-line'), l => { const r = l.getBoundingClientRect(); return (r.top < w.top - 1 && r.bottom > w.top + 1) || (r.top < w.bottom - 1 && r.bottom > w.bottom + 1); });
  });

  /* ---------- an Administrator: opening, turning, choices, leaving ---------- */
  let s = await session('linda.pillay@example.com', docs());
  await s.page.setViewportSize({ width: 1024, height: 768 });
  await s.go('order/se2'); await s.page.waitForSelector('.od-item');
  await s.page.evaluate(() => Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: () => { window.__awake = (window.__awake || 0) + 1;
    return Promise.resolve({ release: () => { window.__awake--; return Promise.resolve(); }, addEventListener: () => {} }); } } }));
  const before = await s.atRest();
  await s.page.click('.page-head a[href="#/order/stand/se2"]'); await s.page.waitForSelector('#st .st-at:not(:empty)'); await ready(s);
  const full = await s.page.$eval('#st', el => { const r = el.getBoundingClientRect(); return r.x === 0 && r.y === 0 && r.width === innerWidth && r.height === innerHeight; });
  check(full && await s.page.evaluate(() => !!document.elementFromPoint(20, innerHeight - 10).closest('#st')), 'Music stand fills the whole screen, over the menu');
  check((await s.page.$$eval('#st [data-st="song"]', l => l.map(x => x.textContent))).join('|') === '1. Amazing Grace|2. Long Road|3. Paper Only|4. Gone Song', 'the songs of the service, in the plan’s order, to jump to');
  check(await title(s) === 'Amazing Grace' && /Key: A · 72 bpm/.test(await s.page.textContent('#st .st-head')) && await chords(s) === 'A D A', 'in the planned key, not the song’s own');
  check(/Start softly/.test(await s.page.textContent('#st .st-head')) && /Song 1 of 4 · page 1 of 1/.test(await at(s)), 'with the item’s note, and where you are');
  let t = await status(s);
  check(/Ready offline: 2 of 4 songs/.test(t) && /Only as a PDF, which opens from Google Drive: Paper Only/.test(t) && /No longer in the song library: Gone Song/.test(t), 'what is ready without a connection, and a missing song is named');
  check(await s.page.evaluate(() => window.__awake) === 1, 'the screen is kept awake');
  check(await s.page.$eval('#st [data-st="back"]', b => b.disabled), 'nothing before the first page');

  await press(s, 'PageDown');
  check(await title(s) === 'Long Road' && /Song 2 of 4 · page 1 of [2-9]/.test(await at(s)) && await chords(s) !== '', 'Page Down goes on into the next song');
  const pagesOf = +(await at(s)).match(/of (\d+)$/)[1];
  check(await whole(s), '…and no line is cut in half');
  const lonely = () => s.page.evaluate(() => {
    const w = document.querySelector('#st .st-window').getBoundingClientRect();
    return [].some.call(document.querySelectorAll('#st .sg-sec > h4'), h => { const r = h.getBoundingClientRect(), n = h.nextElementSibling.getBoundingClientRect(); return r.top >= w.top - 1 && r.bottom <= w.bottom + 1 && n.top >= w.bottom - 1; });
  });
  let alone = false;
  for (let i = 0; i < pagesOf; i++) { alone = alone || await lonely(); if (i < pagesOf - 1) await press(s, 'PageDown'); }
  check(!alone, '…and no heading is left alone at the foot of a page');
  await s.page.click('#st [data-st="song"][data-i="1"]');
  const seen = [];
  for (const k of ['ArrowRight', 'ArrowDown', ' ', 'Enter']) { const was = await at(s); await press(s, k); seen.push((await at(s)) !== was && await whole(s)); }
  check(seen.slice(0, Math.min(4, pagesOf - 1)).every(Boolean), 'Right, Down, Space and Enter go on a page');
  await s.page.click('#st [data-st="song"][data-i="1"]');
  await press(s, 'PageDown'); await press(s, 'PageDown'); const third = await at(s);
  const backs = [];
  for (const k of ['PageUp', 'ArrowLeft']) { const was = await at(s); await press(s, k); backs.push((await at(s)) !== was); }
  check(/page 3 of/.test(third) && backs.every(Boolean) && /page 1 of/.test(await at(s)), 'Page Up and Left go back');
  await press(s, 'ArrowUp');
  check(await title(s) === 'Amazing Grace', 'Up goes back into the song before');
  await press(s, 'PageDown'); await press(s, 'Backspace');
  check(await title(s) === 'Amazing Grace', 'Backspace goes back');
  // Back into a song arrives on its last page
  await s.page.click('#st [data-st="song"][data-i="2"]'); await press(s, 'PageUp');
  check(await title(s) === 'Long Road' && new RegExp('page ' + pagesOf + ' of ' + pagesOf).test(await at(s)), 'going back into a song shows its last page');

  // Tapping and swiping
  await s.page.click('#st [data-st="song"][data-i="1"]');
  let b = await stageBox(s);
  await s.page.mouse.click(b.x + b.width * 0.8, b.y + b.height / 2);
  check(/page 2 of/.test(await at(s)), 'a tap on the right half goes on');
  await s.page.mouse.click(b.x + b.width * 0.2, b.y + b.height / 2);
  check(/page 1 of/.test(await at(s)), 'a tap on the left half goes back');
  const swipe = async (from, to) => { await s.page.mouse.move(b.x + b.width * from, b.y + 100); await s.page.mouse.down(); await s.page.mouse.move(b.x + b.width * to, b.y + 110, { steps: 4 }); await s.page.mouse.up(); };
  await swipe(0.4, 0.1);   // starts on the left half: a swipe, not a tap
  check(/page 2 of/.test(await at(s)), 'a swipe to the left goes on');
  await swipe(0.6, 0.9);
  check(/page 1 of/.test(await at(s)), 'a swipe to the right goes back');

  // After a button was tapped, the pedal still turns pages
  await tap(s, 'next'); await press(s, 'Enter');
  check(/page 3 of/.test(await at(s)), 'after tapping a button the pedal’s Enter still turns the page');

  // Half pages
  await s.page.click('#st [data-st="song"][data-i="1"]'); await press(s, 'PageDown');
  const wholeStep = await moved(s);
  await s.page.click('#st [data-st="song"][data-i="1"]'); await tap(s, 'options'); await tap(s, 'half'); await tap(s, 'options');
  await press(s, 'PageDown');
  const halfStep = await moved(s);
  check(halfStep > 0 && halfStep < wholeStep * 0.75 && await whole(s), 'half-page turns go on about half as far, through no line');

  // What is shown, the text size, the dark stage: kept on the device
  await s.page.click('#st [data-st="song"][data-i="0"]'); await tap(s, 'options');
  await s.page.click('#st [data-st="show"][data-v="numbers"]');
  check(await chords(s) === '1 4 1', 'numbers');
  await s.page.click('#st [data-st="show"][data-v="words"]');
  check(await chords(s) === '' && /Amazing grace, how sweet the sound/.test(await s.page.textContent('#st .st-sheet')), 'words only');
  const size = () => s.page.$eval('#st .st-sheet', el => parseFloat(getComputedStyle(el).fontSize));
  const was = await size(); await tap(s, 'bigger');
  check(await size() > was, 'bigger text');
  await tap(s, 'dark');
  check(await s.page.$eval('#st', el => getComputedStyle(el).backgroundColor) === 'rgb(0, 0, 0)', 'a dark stage');
  check(await s.page.evaluate(() => [Store.pref('standShow'), Store.pref('standDark'), Store.pref('standHalf')].join()) === 'words,1,1', 'the choices are kept on the device');

  // Leaving: one tap, and the screen may sleep again
  await s.page.click('#st .st-leave'); await s.page.waitForSelector('.od-item');
  check(!(await s.page.$('#st')) && await s.page.evaluate(() => location.hash === '#/order/se2' && window.__awake === 0), 'one tap leaves, and the screen is let go');
  await press(s, 'PageDown');
  check(await s.atRest() === before, 'nothing was written');
  // Where the browser cannot keep the screen awake, it says so
  await s.page.evaluate(() => Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: undefined }));
  await open(s); await s.page.waitForSelector('#st .st-wake');
  check(/The screen can’t be kept awake here\./.test(await status(s)) && /Amazing grace/.test(await s.page.textContent('#st .st-sheet')), '…and says so where it cannot keep it awake; the choices were remembered');

  /* ---------- without a connection, after one opening ---------- */
  await s.page.evaluate(() => { ['standShow', 'standHalf', 'standDark', 'standSize'].forEach(k => Store.pref(k, '')); });
  await s.go('home'); await s.page.reload(); await s.page.waitForSelector('.app'); await s.settle();
  await s.page.evaluate(() => { window.__fake.failList = /^songs$/; Object.defineProperty(navigator, 'onLine', { get: () => false, configurable: true }); });
  await open(s); await ready(s);
  check(/Ready offline: 2 of 4 songs/.test(await status(s)) && await chords(s) === 'A D A' && /Not on this device yet: Gone Song\. Open this page once with a connection\./.test(await status(s)), 'without a connection the songs opened before are all there');
  s.errs.length = 0;
  await finish(s);

  // Never opened on this device and no connection: every song is named
  s = await session('linda.pillay@example.com', docs());
  await s.page.evaluate(() => { window.__fake.cache = {}; window.__fake.failList = /^songs$/; Object.defineProperty(navigator, 'onLine', { get: () => false, configurable: true }); });
  await open(s); await ready(s);
  t = await status(s);
  check(/Ready offline: 0 of 4 songs/.test(t) && /Not on this device yet: Amazing Grace, Long Road, Paper Only, Gone Song\./.test(t), 'never opened and no connection: the missing songs are named');
  s.errs.length = 0;
  await finish(s);

  /* ---------- who ---------- */
  s = await session('ayanda.nkosi@example.com', docs());
  await s.go('order/se2'); await s.page.waitForSelector('.od-item');
  check(!!(await s.page.$('.page-head a[href="#/order/stand/se2"]')), 'someone in the music team has Music stand on a sent plan');
  await open(s); await ready(s);
  check(await chords(s) === 'A D A', '…and reads the songs there');
  await finish(s);

  const outsider = docs();
  Object.keys(outsider).filter(k => /^assignments\//.test(k) && outsider[k].personId === 'p14').forEach(k => delete outsider[k]);
  s = await session('tim.jacobs@example.com', outsider);
  await s.go('order/se2'); await s.page.waitForSelector('.od-item');
  check(!(await s.page.$('a[href="#/order/stand/se2"]')), 'someone who is not serving and not in the music team has no Music stand');
  await s.go('order/stand/se2'); await s.page.waitForSelector('#st');
  check(/The music stand is for the people serving/.test(await s.page.textContent('#st')) && !(await s.page.$('#st .sg-chart')) && !(await s.page.evaluate(() => Store.songsReady())), '…nor by its address, and no songs are read');
  await finish(s);

  /* ---------- a phone and a tablet, light and dark, five languages ---------- */
  s = await session('linda.pillay@example.com', docs());
  const fits = async what => {
    await s.page.waitForTimeout(250);
    const w = await s.page.evaluate(() => {
      const st = document.getElementById('st'), tight = [].filter.call(st.querySelectorAll('.btn:not([data-st="song"])'), b => b.offsetParent && (b.scrollWidth > b.clientWidth + 1 || b.getBoundingClientRect().right > innerWidth + 1)).map(b => b.textContent.trim());
      const foot = st.querySelector('.st-foot').getBoundingClientRect(), stage = st.querySelector('.st-stage');
      return { over: st.scrollWidth - st.clientWidth, sheet: stage.scrollWidth - stage.clientWidth, tight, foot: foot.bottom <= innerHeight + 1, room: stage.clientHeight };
    });
    const ok = w.over <= 1 && w.sheet <= 1 && !w.tight.length && w.foot && w.room > 150;
    check(ok, what + ' fits' + (ok ? '' : ' (' + JSON.stringify(w) + ')'));
    if (process.env.SHOTS) await s.page.screenshot({ path: process.env.SHOTS + '/stand-' + what.replace(/\W+/g, '-') + '.png', animations: 'disabled' });
  };
  for (const [wide, high] of [[390, 844], [1024, 768]]) {
    await s.page.setViewportSize({ width: wide, height: high });
    for (const lang of ['en', 'af', 'zu', 'xh', 'st']) {
      await s.page.evaluate(async v => { await I18n.set(v); document.body.style.letterSpacing = '0.03em'; Store.pref('standDark', ''); }, lang);
      await open(s); await ready(s); await s.page.click('#st [data-st="song"][data-i="1"]');
      await fits(wide + ' ' + lang + ' light');
      await tap(s, 'options'); await tap(s, 'dark');
      await fits(wide + ' ' + lang + ' dark with choices');
      await tap(s, 'options');
    }
  }
  // Turning the tablet cuts the pages afresh and keeps the place
  await s.page.evaluate(async () => { await I18n.set('en'); document.body.style.letterSpacing = ''; Store.pref('standDark', ''); });
  await open(s); await s.page.click('#st [data-st="song"][data-i="1"]'); await press(s, 'PageDown');
  await s.page.setViewportSize({ width: 768, height: 1024 }); await s.page.waitForTimeout(300);
  check(await title(s) === 'Long Road' && await whole(s), 'turning the tablet cuts the pages afresh, in the same song');
  await finish(s);
};
