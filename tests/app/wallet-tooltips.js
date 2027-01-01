/* Church & Trellis – browser test, part: help tooltips on the wallet form (js/mod-petty.js "Change this wallet", claude/wallet-form-help-tooltips.md),
 * at 390 px: each field's "i" opens its tip, and the tip text fits inside the screen (never runs off the edge). Sipho is the Keeper.
 * Made-up people only. One part of tests/app.test.js: node tests/app.test.js */
'use strict';
module.exports = async function (ctx) {
  const { check, seedDocs, session } = ctx;
  console.log('Wallet form help tooltips (390 px):');
  const seed = seedDocs();
  seed['settings/church'].modules.petty = true;

  const s = await session('sipho.dlamini@example.com', seed);
  await s.page.setViewportSize({ width: 390, height: 844 });
  await s.go('petty'); await s.page.click('.pc-head details.menu > summary'); await s.page.click('.pc-head [data-act="petty:tins"]'); await s.page.waitForSelector('[data-act="petty:tinform"]');
  await s.page.click('[data-act="petty:tinform"][data-id="pt1"]'); await s.page.waitForSelector('#pt-name');

  // The required-boxes key, the form's own fields and their tips
  const tipCount = await s.page.$$eval('.pc-form .tip', els => els.length);
  check(tipCount === 7, 'every field on the wallet form (Name, Kept by, Who may spend, the usual amount, running low, Colour, Not in use) has its own “i” – found ' + tipCount);

  const warn = await s.page.textContent('.pc-users > small');
  check(/Tick only the people who may take cash from this wallet\. Everyone else cannot record spends from it\./.test(warn || ''), 'the warning under “Who may spend from it?” is shown, not only in the tip');

  // Each tip, opened one at a time: its bubble must be fully on screen, and must say something (not empty)
  for (let i = 0; i < tipCount; i++) {
    const before = await s.page.$$eval('.pc-form .tip', els => els.length);   // the form stays the same shape throughout
    check(before === tipCount, 'the form still has all ' + tipCount + ' tips before opening #' + (i + 1));
    // Hovering the next tip opens it and moves the bubble straight to it (as on a desktop); Escape would also close the
    // whole dialog here, not just the tip, so it is never used between tips.
    await s.page.locator('.pc-form .tip').nth(i).hover();
    await s.page.waitForSelector('.tip-box:not([hidden])');
    const box = await s.page.evaluate(() => {
      const b = document.querySelector('.tip-box'); const r = b.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, text: b.textContent || '', vw: window.innerWidth, vh: window.innerHeight };
    });
    check(box.text.trim().length > 10, 'tip #' + (i + 1) + ' has real explaining text');
    check(box.left >= 0 && box.right <= box.vw + 0.5, 'tip #' + (i + 1) + ' fits the screen’s width at 390 px (left ' + Math.round(box.left) + ', right ' + Math.round(box.right) + ' of ' + box.vw + ')');
    check(box.top >= 0 && box.bottom <= box.vh + 0.5, 'tip #' + (i + 1) + ' fits the screen’s height at 390 px (top ' + Math.round(box.top) + ', bottom ' + Math.round(box.bottom) + ' of ' + box.vh + ')');
  }
  await s.page.mouse.move(5, 5);   // away from every tip, so none is left open
  await s.page.click('.dlg-foot [data-act="petty:tins"]');
  await ctx.finish(s);
};
