/* Church & Trellis – browser test, part: the currency symbol on amounts (claude/wallet-form-help-tooltips.md "Currency symbol").
 * A church with no currency confirmed yet sees Rand, as before; a US church confirms US$ in Settings → General and then
 * sees it on the wallet form and on Petty cash's Record a spend, at 390 px. One part of tests/app.test.js: node tests/app.test.js */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session } = ctx;
  console.log('Currency symbol:');

  // A South African church with nothing confirmed yet: the wallet form still shows R, as it always has
  const za = seedDocs();
  za['settings/church'].modules.petty = true;
  let s = await session('linda.pillay@example.com', za);
  await s.page.setViewportSize({ width: 390, height: 844 });
  await s.go('petty'); await s.page.click('.pc-head details.menu > summary'); await s.page.click('.pc-head [data-act="petty:tins"]'); await s.page.waitForSelector('[data-act="petty:tinform"]');
  await s.page.click('.dlg-foot [data-act="petty:tinform"]'); await s.page.waitForSelector('#pt-float');
  check((await s.page.evaluate(() => document.querySelector('#pt-float').previousElementSibling.textContent)) === 'R', 'a church with no currency confirmed yet still sees R on the wallet form, as before');
  await finish(s);

  // A United States church: nothing confirmed yet either, so Settings suggests US$ but nothing has changed until it is chosen
  const us = seedDocs();
  us['settings/church'].modules.petty = true; us['settings/church'].country = 'US';
  s = await session('linda.pillay@example.com', us);
  await s.page.setViewportSize({ width: 390, height: 844 });
  await s.go('settings/general'); await s.page.waitForSelector('#st-currency');
  check((await s.page.inputValue('#st-currency')) === '', 'nothing is confirmed yet, so the Currency box starts empty');
  check(/We suggest.*US\$.*USD/.test(await s.page.textContent('main')), 'and Settings suggests US$ (USD) for a United States church, asking to choose it to confirm');
  let docs = await s.docsNow();
  check(!docs['settings/church'].currency, 'nothing is confirmed yet – the suggestion alone changes nothing');
  await s.page.selectOption('#st-currency', 'USD'); await s.settle();
  docs = await s.docsNow();
  check(docs['settings/church'].currency === 'USD', 'choosing the suggested currency confirms and saves it, straight away');
  check(!(/We suggest/.test(await s.page.textContent('main'))), 'once confirmed, Settings no longer suggests one');
  await finish(s);

  // Now the wallet form, and Record a spend: both show US$ – at 390 px, nothing overflows
  us['settings/church'].currency = 'USD';
  s = await session('linda.pillay@example.com', us);
  await s.page.setViewportSize({ width: 390, height: 844 });
  await s.go('petty'); await s.page.click('.pc-head details.menu > summary'); await s.page.click('.pc-head [data-act="petty:tins"]'); await s.page.waitForSelector('[data-act="petty:tinform"]');
  await s.page.click('.dlg-foot [data-act="petty:tinform"]'); await s.page.waitForSelector('#pt-float');
  const wallet = await s.page.evaluate(() => ({
    float: document.querySelector('#pt-float').previousElementSibling.textContent,
    low: document.querySelector('#pt-low').previousElementSibling.textContent,
    overflow: document.documentElement.scrollWidth > window.innerWidth + 1
  }));
  check(wallet.float === 'US$' && wallet.low === 'US$', 'the wallet form (“The usual amount in the wallet”, “Say it is running low under”) shows US$, not R or a bare number');
  check(!wallet.overflow, 'the wallet form fits a phone at 390 px');
  await s.page.click('[data-act="hub:close"]');
  await s.page.click('[data-act="petty:spend"][data-tin="pt1"]'); await s.page.waitForSelector('#pc-amt');
  const spend = await s.page.evaluate(() => ({
    amt: document.querySelector('#pc-amt').previousElementSibling.textContent,
    overflow: document.documentElement.scrollWidth > window.innerWidth + 1
  }));
  check(spend.amt === 'US$', 'Record a spend’s Amount field shows US$ too');
  check(!spend.overflow, 'and it fits a phone at 390 px');
  await finish(s);
};
