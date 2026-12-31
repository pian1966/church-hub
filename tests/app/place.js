/* Church & Trellis – browser test, part: Settings → General → Where your church is (js/church-place.js, js/mod-settings.js).
 * The rules are tested in tests/church-place.test.js. One part of tests/app.test.js, which starts the browser and runs every part in turn: node tests/app.test.js */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session } = ctx;
  console.log('Where your church is:');
  const seed = seedDocs(); delete seed['settings/church'].location;
  const s = await session('linda.pillay@example.com', seed);
  const answer = { v: null }, asked = [];
  await s.page.route(u => u.hostname === 'nominatim.openstreetmap.org', r => { asked.push(r.request().url()); r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(answer.v) }); });
  const fillSpot = async (v) => { for (let i = 0; i < 5; i++) { await s.settle(); await s.page.fill('#st-gps', v); await s.page.waitForTimeout(300); if ((await s.page.inputValue('#st-gps')) === v) return; } };
  const saved = async () => (await s.docsNow())['settings/church'].location;
  // Ask once and read the answer straight away (no settle in between: a redraw would clear the message)
  const ask = async (v, text) => { answer.v = v; await s.page.click('[data-act="settings:saveplace"]');
    try { await s.page.waitForFunction(t => document.getElementById('st-gps-say').textContent.includes(t), text, { timeout: 30000 }); }
    catch (e) { console.log('  (the message said: ' + JSON.stringify(await s.page.textContent('#st-gps-say')) + ' – asked for ' + JSON.stringify(text) + ')'); }
    return s.page.textContent('#st-gps-say'); };

  // The app's own first jobs after signing in come first (the last starts at 8 seconds). Each saves something, and the page is then drawn again unless
  // a box is being typed in: that empties the message under the numbers and the box itself, in the middle of a check
  await s.atRest();
  await s.go('home'); await s.page.waitForSelector('#health-card');
  check((await s.page.textContent('#health-card')).includes('has not given where it is'), 'a church with no location has a Church health line asking for it');
  await s.go('settings/general'); await s.page.waitForSelector('#set-place'); await s.settle();
  check(await s.page.inputValue('#st-gps') === '' && !(await s.page.$('#st-place-hide')), 'Settings → General asks where the church is, and offers no privacy switch until there is a spot');

  await fillSpot('-29.4833 30.2333');
  const sea = await ask({ error: 'Unable to geocode' }, 'does not place');
  check(sea.includes('does not place that spot on land') && !(await saved()), 'a spot in the sea is refused and nothing is saved');
  const redraw = () => s.page.evaluate(() => { if (document.activeElement) document.activeElement.blur(); Hub.render(); });
  await redraw();
  check(await s.page.inputValue('#st-gps') === '-29.4833 30.2333' && (await s.page.textContent('#st-gps-say')).includes('does not place that spot on land'), 'the page drawn again just after “Check and save”: the numbers and the message stay');
  await s.go('home'); await s.go('settings/general'); await s.page.waitForSelector('#set-place');
  check(await s.page.inputValue('#st-gps') === '' && !(await s.page.textContent('#st-gps-say')), 'leaving the page forgets them');
  await fillSpot('-29.4833 30.2333');
  const other = await ask({ address: { country_code: 'ls', country: 'Lesotho' } }, 'Lesotho');
  check(other.includes('Lesotho') && !(await saved()), 'a spot in another country than the church’s is refused, naming the country');
  await fillSpot('29.4833, 30.2333'); const askedBefore = asked.length;
  const minus = await ask({ address: { country_code: 'za', country: 'South Africa' } }, 'Did you mean'); await s.settle();   // settled: a question to OpenStreetMap, or a save, would have shown by now
  check(minus.includes('Did you mean -29.4833, 30.2333') && !(await saved()) && askedBefore === 2 && asked.length === askedBefore, 'a missing minus sign is caught before OpenStreetMap is asked');
  await fillSpot('-29.4833, 30.2333'); answer.v = { address: { country_code: 'za', country: 'South Africa', state: 'KwaZulu-Natal', village: 'Mpophomeni' } };
  await s.page.click('[data-act="settings:saveplace"]'); await s.page.waitForSelector('#st-place-map', { timeout: 20000 }); await s.settle();
  let l = await saved();
  check(!l && /lat=-29.4833&lon=30.2333/.test(asked[asked.length - 1]), 'a good spot is not saved yet – the church is first asked to confirm it');
  const frame = await s.page.getAttribute('#st-place-map', 'src');
  check(frame && frame.includes('marker=-29.4833,30.2333') && frame.includes('openstreetmap.org/export/embed.html'), 'the OpenStreetMap window in the app shows the pin on the spot the church typed');
  check((await s.page.textContent('#st-place-confirm')).includes('Is this where your church is?'), 'the church is asked to look at the pin and confirm it');
  await s.page.click('[data-act="settings:placeundo"]'); await s.settle();
  check(!(await s.page.$('#st-place-map')) && !(await saved()), 'changing the numbers instead keeps nothing');
  await s.page.fill('#st-gps', '-29.4833, 30.2333'); await s.settle();
  await s.page.click('[data-act="settings:saveplace"]'); await s.page.waitForSelector('#st-place-map', { timeout: 20000 }); await s.settle();
  await s.page.click('[data-act="settings:placeconfirm"]'); await s.settle();
  l = await saved();
  check(l && l.lat === -29.4833 && l.lng === 30.2333 && l.place === 'Mpophomeni, KwaZulu-Natal, South Africa' && !l.hidden, 'once confirmed, the spot is saved with the area OpenStreetMap names, and shared by default');
  check((await s.page.textContent('#set-place')).includes('Checked with OpenStreetMap: Mpophomeni'), 'the screen says what OpenStreetMap found, with a link to see it');

  await s.page.click('#st-place-hide'); await s.settle();
  check(!!(await s.page.$('#st-place-ask')) && !(await saved()).hidden, 'the switch asks first: nothing is hidden until a reason is chosen');
  await s.page.click('[data-act="settings:placehidecancel"]'); await s.settle();
  check(!(await s.page.$('#st-place-ask')) && !(await saved()).hidden, 'cancelling keeps the location shared');
  await s.page.click('#st-place-hide'); await s.settle(); await s.page.click('[data-reason="danger"]'); await s.settle();
  l = await saved();
  check(l.hidden === true && l.hiddenReason === 'danger' && /^\d{4}-\d{2}-\d{2}$/.test(l.hiddenSince) && l.lat === -29.4833, 'with a reason, the location is kept from other churches (and the numbers stay)');
  check(await s.page.isChecked('#st-place-hide') && (await s.page.textContent('#set-place')).includes('Kept since'), 'the screen shows it is hidden, since when and why');
  await s.page.click('#st-place-hide'); await s.settle();
  l = await saved();
  check(!l.hidden && l.hiddenReason === undefined && l.lat === -29.4833, 'switching it off shares again at once, with no questions');
  await finish(s);
};
