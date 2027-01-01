/* Church & Trellis – browser test, part: Leave → Settings look at 390 px (card tints, nothing clipped, school terms grouped by year,
 * the current term, the next-term line, the date check, copy to next year). One part of tests/app.test.js: node tests/app.test.js */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session } = ctx;
  console.log('Leave → Settings look at 390 px:');
  const iso = off => { const d = new Date(); d.setDate(d.getDate() + off); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const docs = seedDocs();
  // a past term, the current term, and the next term 45 days away
  const TERMS = [{ name: 'Old term', start: iso(-420), end: iso(-380) }, { name: 'Now term', start: iso(-30), end: iso(30) }, { name: 'Soon term', start: iso(45), end: iso(100) }];
  docs['leave/config'].terms = TERMS;
  const s = await session('linda.pillay@example.com', docs);
  await s.page.setViewportSize({ width: 390, height: 844 });
  await s.go('leave/settings'); await s.page.waitForSelector('main .list.sections');
  const q = (fn, arg) => s.page.evaluate(fn, arg);
  const KEYS = ['general', 'terms', 'cats', 'rules', 'kinds', 'hols'];
  const open = async k => { await s.go('leave/settings/' + k); await s.page.waitForSelector('#lv-sec-' + k); };

  // the same list as Settings has: a row a section, with its coloured icon, name, what is set now and an arrow
  const rows = await q(() => Array.from(document.querySelectorAll('main .list.sections > a.item')).map(a => ({ href: a.getAttribute('href'), icon: a.querySelector('.sec-ico').getAttribute('style'), svg: !!a.querySelector('.sec-ico svg'),
    name: a.querySelector('.grow b').textContent, now: a.querySelector('.grow small').textContent.trim(), chev: !!a.querySelector('.chev'), h: Math.round(a.getBoundingClientRect().height) })));
  check(rows.map(r => r.href).join() === KEYS.map(k => '#/leave/settings/' + k).join() && rows.every(r => r.svg && r.chev && r.name && r.now && r.h >= 44), 'six rows, as in Settings, each with its name and what is set now: ' + rows.map(r => r.name + ' (' + r.now.slice(0, 30) + ')').join('; '));
  check(new Set(rows.map(r => r.icon)).size === rows.length, '…each icon in a colour of its own');
  check(!(await s.page.$('main .ls-body')) && !!(await s.page.$('main a.crumb[href^="#/leave"]')) && await q(() => document.documentElement.scrollWidth <= 391), '…the list alone, with the way back to Leave, nothing wider than the phone');
  await s.page.click('main .list.sections a[href="#/leave/settings/kinds"]'); await s.page.waitForSelector('#lv-sec-kinds');
  check((await q(() => Array.from(document.querySelectorAll('main .ls-sec')).map(d => d.dataset.sec).join())) === 'kinds' && !(await s.page.$('main .list.sections')), 'a tap opens that section alone');
  check((await s.page.textContent('main .page-head h1')).trim() === rows[4].name && !!(await s.page.$('main a.crumb[href="#/leave/settings"]')), '…with its name as the title and ‹ Settings above it');
  await s.page.click('main a.crumb[href="#/leave/settings"]'); await s.page.waitForSelector('main .list.sections');
  check((await q(() => document.querySelectorAll('main .list.sections > a.item').length)) === 6, '…which goes back to the list');
  await open('hols');
  await s.page.fill('#ls-hn', 'Typed, not saved'); await s.page.setViewportSize({ width: 844, height: 390 }); await s.page.waitForTimeout(200); await s.page.setViewportSize({ width: 390, height: 844 });
  check((await s.page.inputValue('#ls-hn')) === 'Typed, not saved', 'turning the phone loses nothing typed');
  await s.page.fill('#ls-hn', '');
  const small = await s.page.$('.ls-hols .ls-body > .link');
  check(!!small && (await small.boundingBox()).height >= 36, '“Add public holidays for …” is at least 36 px high');
  // colours → [r,g,b] through a canvas, so color-mix() and color() values read the same everywhere
  const lib = `window.__rgb = c => { const x = document.createElement('canvas').getContext('2d'); x.fillStyle = '#000'; x.fillStyle = c; x.fillRect(0, 0, 1, 1); return Array.from(x.getImageData(0, 0, 1, 1).data).slice(0, 3); };
    window.__lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * r + .7152 * g + .0722 * b; };
    window.__ratio = (a, b) => { const x = __lum(a), y = __lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };`;
  await s.page.evaluate(lib);

  for (const mode of ['light', 'dark']) {
    const cards = [];
    for (const k of KEYS) {
      await open(k);
      await q(m => document.documentElement.setAttribute('data-mode', m), mode);
      cards.push(await q(() => {
        const c = document.querySelector('main .ls-card'), bg = getComputedStyle(c).backgroundColor, lead = c.querySelector('.ls-lead'), inp = c.querySelector('.find-in, .check, .field input:not([type=checkbox]):not([type=date])');
        const A = __rgb(bg);
        return { bg: A.join(','), lead: __ratio(__rgb(getComputedStyle(lead).color), A), text: !!lead.textContent.trim(), lighter: __lum(__rgb(getComputedStyle(inp).backgroundColor)) > __lum(A) };
      }));
    }
    check(new Set(cards.map(c => c.bg)).size === KEYS.length, mode + ': every section has its own tint');
    check(cards.every(c => c.text), mode + ': every section has a one-line explanation');
    check(cards.every(c => c.lead >= 4.5), mode + ': the explanations are readable on every tint (contrast ' + Math.min(...cards.map(c => c.lead)).toFixed(1) + ':1 or better)');
    check(cards.every(c => c.lighter), mode + ': boxes sit on a lighter surface than their section');
  }
  await q(() => document.documentElement.setAttribute('data-mode', 'light'));

  // nothing needs sideways scrolling, nothing is clipped, in each section as it is opened
  const fit = { page: 0, cards: 0, clipped: [], short: [], delPos: [] };
  for (const k of KEYS) {
    await open(k);
    const f = await q(() => ({
      page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      cards: Array.from(document.querySelectorAll('.ls-card')).filter(c => c.scrollWidth > c.clientWidth + 1).length,
      clipped: Array.from(document.querySelectorAll('main .ls-sec input')).filter(i => i.offsetParent && !['checkbox', 'date'].includes(i.type) && !i.classList.contains('lr-msg') && i.value && i.scrollWidth > i.clientWidth + 1).map(i => i.className + '=' + i.value),
      short: Array.from(document.querySelectorAll('main .ls-sec .field input:not([type=checkbox]), main .ls-sec .find-in')).filter(i => i.offsetParent && i.getBoundingClientRect().height < 43).map(i => i.className + '/' + i.tagName + '/' + Math.round(i.getBoundingClientRect().height)),
      delPos: Array.from(document.querySelectorAll('.ls-sec .ls-row')).map(r => { const d = r.querySelector('.ls-del'); return d && r.offsetParent ? Math.round(r.getBoundingClientRect().right - d.getBoundingClientRect().right) : null; }).filter(x => x != null)
    }));
    fit.page = Math.max(fit.page, f.page); fit.cards += f.cards; ['clipped', 'short', 'delPos'].forEach(x => fit[x].push(...f[x]));
  }
  check(fit.page <= 0 && fit.cards === 0, 'at 390 px nothing needs sideways scrolling');
  check(fit.clipped.length === 0, 'no box cuts its text off at 390 px, dates included' + (fit.clipped.length ? ': ' + fit.clipped.join(' | ') : ''));
  check(fit.short.length === 0, 'text boxes, dropdowns and date boxes are all at least 44 px high' + (fit.short.length ? ': ' + fit.short.slice(0, 4).join(' | ') : ''));
  check(fit.delPos.length > 5 && new Set(fit.delPos).size === 1, 'the delete icon sits in the same place on every row');

  // school terms: grouped by school year, the current term, the next-term line
  await open('terms');
  const years = [...new Set(TERMS.map(t => t.start.slice(0, 4)))].sort();
  const groups = await q(() => Array.from(document.querySelectorAll('.ls-year')).map(y => ({ y: y.dataset.y, names: Array.from(y.querySelectorAll('.ls-tn')).map(i => i.value), blocks: y.querySelectorAll('.ls-blk').length })));
  check(groups.map(g => g.y).join() === years.join() && groups.every(g => TERMS.filter(t => t.start.slice(0, 4) === g.y).map(t => t.name).join() === g.names.join()), 'terms are grouped under a heading per school year: ' + groups.map(g => g.y + ' (' + g.names.join(', ') + ')').join('; '));
  check(groups.every(g => g.blocks === g.names.length), 'each year shows its terms as one row of blocks');
  const nowYear = TERMS[1].start.slice(0, 4);
  check(await q(y => document.querySelector('.ls-year[data-y="' + y + '"]').open, nowYear), 'the year of the current term is open');
  check(!(await q(y => document.querySelector('.ls-year[data-y="' + y + '"]').open, years[0])), 'a year that has finished starts closed');
  const cur = await q(() => Array.from(document.querySelectorAll('.ls-term.is-current')).map(r => r.querySelector('.ls-tn').value + '|' + (r.querySelector('.ls-cur') || {}).textContent));
  check(cur.length === 1 && cur[0] === 'Now term|Current term' && (await q(() => document.querySelectorAll('.ls-blk.is-current').length)) === 1, 'only the current term is highlighted, with “Current term” on it');
  check(/Next term starts in 45 days/.test(await q(() => document.querySelector('.ls-next').textContent)), '“Next term starts in 45 days” is shown');
  const wide = await q(() => { const l = document.querySelector('.ls-year[open] .ls-line'); return l ? Math.round(l.getBoundingClientRect().width) : 0; });
  check(wide > 200, 'the timeline fits the phone');

  // the date check and the day names
  await s.page.click('[data-act="leave:addterm"]');
  const row = (await s.page.$$('#ls-terms > .ls-term')).pop();
  await (await row.$('.ls-ts')).fill('2027-03-02'); await (await row.$('.ls-te')).fill('2027-02-01');
  await s.page.waitForTimeout(100);
  const dc = await row.evaluate(r => ({ s: r.querySelector('.ls-dn-s').textContent, e: r.querySelector('.ls-dn-e').textContent, note: !r.querySelector('.ls-calm').hidden, txt: r.querySelector('.ls-calm').textContent, bg: getComputedStyle(r.querySelector('.ls-calm')).backgroundColor }));
  const dow = iso => ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(iso + 'T12:00:00Z').getUTCDay()];
  check(dc.s === dow('2027-03-02') && dc.e === dow('2027-02-01'), 'the date boxes show the day name (' + dc.s + ', ' + dc.e + ')');
  check(dc.note && /end date is before the start date/.test(dc.txt), 'an end before the start gets a short, calm message');
  check(await q(c => { const [r, g, b] = __rgb(c); return !(r > 150 && g < 100 && b < 100); }, dc.bg), 'the message is not a red block');
  await (await row.$('.ls-te')).fill('2027-03-30'); await s.page.waitForTimeout(100);
  check(await row.evaluate(r => r.querySelector('.ls-calm').hidden), 'the message goes away once the end is after the start');
  await s.page.click('[data-act="leave:delterm"] >> nth=-1'); await s.settle();

  // copy this term pattern to next year: shown for review, saved only on request
  const before = (await s.docsNow())['leave/config'].terms.length;
  const copyYear = Number(years[years.length - 1]), has = TERMS.filter(t => t.start.slice(0, 4) === String(copyYear)).length;
  await s.page.click('[data-act="leave:copyterms"][data-y="' + copyYear + '"]');
  const rev = await q(() => Array.from(document.querySelectorAll('#ls-review .ls-term')).map(r => r.querySelector('.ls-ts').value));
  check(rev.length === has && rev.every(d => d.startsWith(String(copyYear + 1))), 'the copy button makes next year’s terms for review (' + rev.length + ')');
  await s.page.waitForTimeout(1400);
  check((await s.docsNow())['leave/config'].terms.length === before, 'nothing is saved until the person presses Save these terms');
  await s.page.click('[data-act="leave:saveterms"][data-review="1"]'); await s.settle();
  const after = (await s.docsNow())['leave/config'].terms;
  check(after.length === before + has && after.filter(t => t.start.startsWith(String(copyYear + 1))).length === has, 'Save these terms keeps them');
  check(!(await s.page.$('[data-act="leave:copyterms"][data-y="' + copyYear + '"]')), 'a year that already has a next year offers no copy button');
  await finish(s);
};
