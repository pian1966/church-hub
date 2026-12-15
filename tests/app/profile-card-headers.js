/* Church & Trellis – browser test, part: card headers on a person's page at 390 px (css/hub.css "Card headers"): a title and its badge never
 * overlap, a title that fits on one line is not wrapped, the Care card has a calm gap, and the "i" stays beside its title. Made-up people only. */
'use strict';
module.exports = async function (ctx) {
  const { check, seedDocs, session } = ctx;
  console.log('Card headers on a person’s page (390 px):');
  const seed = seedDocs(), st = seed['settings/church'] || {};
  seed['settings/church'] = Object.assign({}, st, { modules: Object.assign({}, st.modules || {}, { visits: true }), seniorPastorId: 'p02' });
  // Thandi is the Rector (a pastor): she sees Pastoral notes, Care and Consent on Sam's page
  const probe = async s => s.page.evaluate(() => {
    const box = e => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; };
    const hit = (a, b) => a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
    const out = [];
    document.querySelectorAll('.panel > .row').forEach(row => {
      const h = row.querySelector(':scope > h2'), b = row.querySelector(':scope > .locked');
      if (!h || !b) return;
      const hr = document.createRange(); hr.selectNodeContents(h);
      const tn = Array.from(h.childNodes).filter(n => n.nodeType === 3 && n.textContent.trim()), tr = document.createRange(); tr.selectNodeContents(tn[tn.length - 1] || h);
      const lines = new Set(Array.from(tr.getClientRects()).map(r => Math.round(r.top))).size;
      out.push({ name: h.textContent.trim(), overlap: hit(box(h), box(b)) || hit(box(tr), box(b)), lines, inside: box(b).r <= box(row).r + 1 });
    });
    const tips = Array.from(document.querySelectorAll('.item b + .tip')).map(t => { const bb = t.previousElementSibling.getBoundingClientRect(), tt = t.getBoundingClientRect(); return Math.abs((tt.top + tt.height / 2) - (bb.top + bb.height / 2)) < bb.height; });
    const care = document.querySelector('.v-care-panel'), gap = care && care.querySelector(':scope > p') && care.querySelector(':scope > .btns') ? care.querySelector(':scope > .btns').getBoundingClientRect().top - care.querySelector(':scope > p').getBoundingClientRect().bottom : null;
    return { cards: out, tips, gap, page: document.documentElement.scrollWidth - window.innerWidth };
  });
  for (const mode of ['light', 'dark']) {
    const s = await session('thandi.mokoena@example.com', seed); await s.page.setViewportSize({ width: 390, height: 844 });
    await s.go('people/p/p19'); await s.page.waitForTimeout(600);
    if (mode === 'dark') { await s.page.evaluate(() => document.documentElement.setAttribute('data-mode', 'dark')); await s.page.waitForTimeout(150); }
    const r = await probe(s), names = r.cards.map(c => c.name);
    check(names.includes('Pastoral notes') && names.some(n => /Care/.test(n)), mode + ': the Pastoral notes and Care cards both show a title and a badge' + (names.length ? '' : ' (none found)'));
    check(r.cards.every(c => !c.overlap), mode + ': no card title overlaps its badge' + r.cards.filter(c => c.overlap).map(c => ' – ' + c.name).join(''));
    check(r.cards.every(c => c.lines === 1), mode + ': a title that fits is not wrapped onto two lines' + r.cards.filter(c => c.lines > 1).map(c => ' – ' + c.name).join(''));
    check(r.cards.every(c => c.inside), mode + ': every badge stays inside its card');
    check(r.tips.length > 0 && r.tips.every(Boolean), mode + ': the "i" help mark sits beside its title on the Consent card');
    if (r.gap !== null) check(r.gap >= 10 && r.gap <= 20, mode + ': the Care card keeps an even gap between its sentence and its buttons (' + Math.round(r.gap) + ' px)');
    check(r.page <= 1, mode + ': the page does not scroll sideways at 390 px');
    await s.close();
  }
  // wider screen (the cards sit in narrower columns there): the same promises hold, and a badge that fits stays beside its title
  const s = await session('thandi.mokoena@example.com', seed); await s.page.setViewportSize({ width: 1280, height: 900 });
  await s.go('people/p/p19'); await s.page.waitForTimeout(600);
  const w = await probe(s);
  check(w.cards.length > 0 && w.cards.every(c => !c.overlap && c.lines === 1 && c.inside), 'on a wide screen no title overlaps or wraps and every badge stays inside its card');
  await s.close();
};
