/* Tests for js/main-colour.js (the colour of the solid main button: its writing can always be read). Run: node tests/main-colour.test.js */
'use strict';
const fs = require('fs'), path = require('path');
const M = require('../js/main-colour.js');
let fails = 0;
function ok(c, what) { if (!c) { fails++; console.log('  ✗ ' + what); } else console.log('  ✓ ' + what); }
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), app = read('js/app.js'), css = read('css/design.css') + read('css/hub.css');
const on = r => M.contrast(r.main, r.on);

console.log('The nine built-in colours (THEMES in js/app.js)');
const block = /var THEMES = \[([\s\S]*?)\n {2}\];/.exec(app)[1];
const themes = [...block.matchAll(/id: '(\w+)'.*?accent: '(#[0-9A-F]{6})'/g)].map(m => ({ id: m[1], accent: m[2] }));
ok(themes.length === 9, 'all nine are read from js/app.js');
const KEEP = ['trellis', 'blue', 'green', 'purple', 'burgundy', 'teal', 'slate'], DEEPER = ['orange', 'gold'];
themes.forEach(t => {
  const l = M.mainFor(t.accent, false), d = M.mainFor(t.accent, true);
  ok(l.on === '#FFFFFF' && on(l) >= 4.5 && (KEEP.includes(t.id) ? l.main === t.accent : DEEPER.includes(t.id) && l.main !== t.accent && M.contrast(l.main, t.accent) < 1.5),
    t.id + ', light: ' + (KEEP.includes(t.id) ? 'its own colour' : 'a little deeper (' + l.main + ')') + ' with white writing, ' + on(l).toFixed(1) + ' to 1');
  ok(d.on === '#13110F' && on(d) >= 7 && M.contrast(d.main, '#1E1A17') >= 4.5, t.id + ', dark: a light shade (' + d.main + ') with dark writing, ' + on(d).toFixed(1) + ' to 1');
});

console.log('Colours of a church’s own');
[['#FFD400', '#FFD400', '#1C1814', 'bright yellow keeps its colour, with dark writing'], ['#FF8FB1', '#FF8FB1', '#1C1814', 'pink keeps its colour, with dark writing'],
  ['#FFFFFF', '#FFFFFF', '#1C1814', 'white stays white, with dark writing'], ['#000000', '#000000', '#FFFFFF', 'black stays black, with white writing']].forEach(x => {
  const l = M.mainFor(x[0], false), d = M.mainFor(x[0], true);
  ok(l.main === x[1] && l.on === x[2] && on(l) >= 4.5 && on(d) >= 7, x[3] + '; readable in the dark too');
});
ok(JSON.stringify(M.mainFor('', false)) === JSON.stringify(M.mainFor('#24584D', false)) && M.mainFor(null, true).on === '#13110F', 'something that is not a colour: Church & Trellis’s own green');

console.log('Every colour, in steps of 5');
// css/design.css: under the mouse the button is 8% deeper (in the dark 8% lighter)
const hover = (h, to) => '#' + [1, 3, 5].map(i => ('0' + Math.round(parseInt(h.substr(i, 2), 16) * 0.92 + to * 0.08).toString(16)).slice(-2)).join('');
let n = 0, low = 99, lowAt = '', lowHover = 99, card = 99;
for (let r = 0; r < 256; r += 5) for (let g = 0; g < 256; g += 5) for (let b = 0; b < 256; b += 5) {
  const h = '#' + [r, g, b].map(x => ('0' + x.toString(16)).slice(-2)).join('');
  [false, true].forEach(dark => {
    const m = M.mainFor(h, dark), c = on(m); n++;
    if (c < low) { low = c; lowAt = h + (dark ? ' in the dark' : ''); }
    lowHover = Math.min(lowHover, M.contrast(hover(m.main, dark ? 255 : 0), m.on));
    if (dark) card = Math.min(card, M.contrast(m.main, '#1E1A17'));
  });
}
ok(n === 281216, n + ' cases');
ok(low >= 4.5, 'the writing is never under 4.5 to 1 (the lowest is ' + low.toFixed(2) + ', ' + lowAt + ')');
ok(lowHover >= 4.5, 'nor under the mouse (' + lowHover.toFixed(2) + ')');
ok(card >= 4.5, 'and in the dark the button is never under 4.5 to 1 against its card (' + card.toFixed(2) + ')');

console.log('The same sums and colours as the rest of the app');
const lum = new Function(/function lum\(c\) \{.*\}/.exec(app)[0] + '; return lum;')(), rgb = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
const ten = ['#24584D', '#E8590C', '#1D5FB8', '#A86A12', '#FFD400', '#FF8FB1', '#000000', '#FFFFFF', '#0A0A0A', '#7F7F7F'];
ok(ten.every(h => Math.abs(1.05 / (lum(rgb(h)) + 0.05) - M.contrast(h, '#FFFFFF')) < 1e-9), 'contrast is worked out as in js/app.js (ten colours)');
ok(/html\[data-mode=dark\] \{[^}]*--bg: #13110F; --surface: #1E1A17;/.test(css), 'the dark writing and the dark card are the page’s own colours in css/hub.css');
ok(/setProperty\('--main', /.test(app) && /setProperty\('--main-on', /.test(app) && /background: var\(--main\);[^}]*color: var\(--main-on\)/.test(css), 'js/app.js puts both on the page, and css/design.css uses them');

console.log(fails ? '\n' + fails + ' failed' : '\nAll passed'); process.exit(fails ? 1 : 0);
