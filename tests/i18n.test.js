/* Tests for js/i18n.js and its word files js/i18n/*.js (languages). Run: node tests/i18n.test.js
 * Every T('…') / TN('…', '…') text in the app must have Afrikaans, isiZulu and isiXhosa, with the same {parts}.
 * The 22 extra languages (js/lang/) may lag behind until a release: RELEASE=1 node tests/i18n.test.js requires them too. */
'use strict';
const fs = require('fs'), path = require('path');
const I18n = require('../js/i18n.js');
let fails = 0;
function check(ok, what) { if (!ok) { fails++; console.log('  ✗ ' + what); } else console.log('  ✓ ' + what); }

const rows = I18n.ROWS, byEn = {};
rows.forEach(r => { byEn[r[0]] = r; });
console.log('The word list');
check(rows.every(r => r.length === 4 && r.every(x => typeof x === 'string' && x.trim())), 'every line has English, Afrikaans, isiZulu and isiXhosa');
const dup = rows.map(r => r[0]).filter((x, i, a) => a.indexOf(x) !== i);
check(!dup.length, 'no English text twice' + (dup.length ? ': ' + dup.join(' | ') : ''));
const parts = s => (s.match(/\{\w+\}/g) || []).sort().join();
const badParts = rows.filter(r => r.slice(1).some(x => parts(x) !== parts(r[0])));
check(!badParts.length, 'every translation keeps the {parts}' + (badParts.length ? ': ' + badParts.map(r => r[0]).join(' | ') : ''));
const badTags = rows.filter(r => r.slice(1).some(x => (x.match(/<\/?\w+/g) || []).join() !== (r[0].match(/<\/?\w+/g) || []).join()));
check(!badTags.length, 'no translation adds or loses markup');

console.log('Texts used in the app');
const dir = path.join(__dirname, '..', 'js'), used = new Set();
// js/*.js and the parts in js/people/ and js/visits/ (not the word files themselves: js/i18n.js, js/i18n/, js/lang/)
const appFiles = fs.readdirSync(dir).filter(f => /\.js$/.test(f) && f !== 'i18n.js')
  .concat(fs.readdirSync(path.join(dir, 'people')).filter(f => /\.js$/.test(f)).map(f => 'people/' + f))
  .concat(fs.readdirSync(path.join(dir, 'visits')).filter(f => /\.js$/.test(f)).map(f => 'visits/' + f));
for (const f of appFiles) {
  const src = fs.readFileSync(path.join(dir, f), 'utf8');
  // T('…') and TN('…', '…') are shown at once; TX('…') marks a text kept in a list and translated where it is shown
  for (const m of src.matchAll(/\bT[NX]?\(\s*'((?:[^'\\]|\\.)*)'(?:\s*,\s*'((?:[^'\\]|\\.)*)')?/g)) {
    used.add(m[1].replace(/\\'/g, "'"));
    if (/\bTN\(/.test(m[0]) && m[2] !== undefined) used.add(m[2].replace(/\\'/g, "'"));
  }
  for (const m of src.matchAll(/\bT\(\s*[^'()]*\?\s*'((?:[^'\\]|\\.)*)'\s*:\s*(?:[^'()]*\?\s*'((?:[^'\\]|\\.)*)'\s*:\s*)?'((?:[^'\\]|\\.)*)'/g)) [m[1], m[2], m[3]].forEach(x => x !== undefined && used.add(x));
}
const missing = [...used].filter(s => !byEn[s]);
check(used.size > 150, 'found the texts in the app (' + used.size + ')');
check(!missing.length, 'every text in the app is translated' + (missing.length ? ':\n      ' + missing.join('\n      ') : ''));

console.log('Using it');
check(I18n.t('Home') === 'Home', 'English by default');
I18n.set('af'); check(I18n.t('Home') === 'Tuis' && I18n.mon()[2] === 'Mrt', 'Afrikaans words and months');
check(I18n.tn('{n} person', '{n} people', 3) === '3 mense' && I18n.tn('{n} person', '{n} people', 1) === '1 persoon', 'one and many');
check(I18n.t('Edit {name}', { name: 'Thandi' }) === 'Wysig Thandi', 'fills in {parts}');
check(I18n.t('Something not in the list') === 'Something not in the list', 'falls back to English');
I18n.set('zu'); check(I18n.t('Sign out') === 'Phuma' && I18n.dow()[0] === 'Son', 'isiZulu');
I18n.set('xh'); check(I18n.t('Yes') === 'Ewe', 'isiXhosa');
I18n.set('fr'); check(I18n.get() === 'en', 'an unknown language becomes English');

console.log('Better wording from the church (Translations)');
I18n.set('zu');
I18n.override('zu', { 'Sign out': 'Phuma manje' });
check(I18n.t('Sign out') === 'Phuma manje' && I18n.word('zu', 'Sign out') === 'Phuma manje' && I18n.word('zu', 'Sign out', true) === 'Phuma', 'approved wording is used before the built-in one');
I18n.override('zu', {}); check(I18n.t('Sign out') === 'Phuma', 'and the built-in wording comes back when it is removed');
check(I18n.check('Edit {name}', 'Hlela {name}') === '' && I18n.check('Edit {name}', 'Hlela') === 'parts' && I18n.check('Edit {name}', ' ') === 'empty', 'a suggestion must keep the {parts}');
check(I18n.check('Tap <b>Save</b>', 'Thepha <b>Gcina</b>') === '' && I18n.check('Tap <b>Save</b>', 'Thepha Gcina') === 'tags', 'and the bold marks');
I18n.page('#/me'); I18n.t('Sign out'); I18n.t('Yes'); I18n.page('#/me'); I18n.t('Home');
check(['Sign out', 'Yes', 'Home'].every(x => I18n.seen().indexOf(x) >= 0), 'remembers the texts shown on a page (also when it is drawn again)');
I18n.page(null); I18n.t('Cancel'); check(I18n.seen().indexOf('Cancel') < 0 && I18n.seen().indexOf('Yes') >= 0, 'not while on the Translations page, which keeps the page before it');
I18n.page('#/home'); check(I18n.seen().indexOf('Yes') < 0, 'and starts again on the next page');
check(I18n.name('zu') === 'isiZulu' && I18n.name('ve') === 'Tshivenḓa' && I18n.english().indexOf('Sign out') >= 0, 'language names and the list of English texts');
I18n.set('en');

console.log('More languages (js/lang/*.js, loaded when chosen; missing lines show in English)');
let waitingLines = 0;
const EVERY_TIME = ['st'];
const vm = require('vm'), langDir = path.join(__dirname, '..', 'js', 'lang');
for (const [code, name, , , from] of I18n.MORE) {
  if (from) continue;   // made from another language's file (Sesotho as written in Lesotho: tests/sesotho.test.js)
  const file = path.join(langDir, code + '.js');
  if (!fs.existsSync(file)) { check(false, name + ': js/lang/' + code + '.js exists'); continue; }
  let pack = null;
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), { I18n: { add: (c, p) => { if (c === code) pack = p; } } });
  const words = (pack && pack.words) || {}, keys = Object.keys(words);
  const bad = keys.filter(k => parts(k) !== parts(words[k]) || !String(words[k]).trim() || (k.match(/<\/?\w+/g) || []).join() !== (String(words[k]).match(/<\/?\w+/g) || []).join());
  const missingHere = [...used].filter(x => !words[x]);
  check(!!pack && pack.mon.length === 12 && pack.dow.length === 7 && !bad.length, name + ': months, days, and every line keeps its {parts}' + (bad.length ? ': ' + bad.slice(0, 3).join(' | ') : ''));
  // While Church & Trellis is used by one church only, these are translated in one go before it is released (docs/RELEASE.md):
  // a missing line shows in English and is only counted here. RELEASE=1 node tests/i18n.test.js makes it a failure.
  // Sesotho (Lesotho) is kept up to date with every change, like Afrikaans, isiZulu and isiXhosa
  if (process.env.RELEASE || EVERY_TIME.indexOf(code) >= 0) check(!missingHere.length, name + ': every text in the app is translated' + (missingHere.length ? ':\n      ' + missingHere.slice(0, process.env.ALL ? 9999 : 10).join('\n      ') : ''));
  else if (missingHere.length) waitingLines = Math.max(waitingLines, missingHere.length);
}

console.log('The short names of the months');
{
  const S = require('../js/sesotho.js'), D = require('../js/datebox.js'), packs = {};
  I18n.LANGS.forEach(l => { I18n.set(l[0]); packs[l[0]] = { name: l[1], mon: I18n.mon() }; }); I18n.set('en');
  I18n.MORE.forEach(m => vm.runInNewContext(fs.readFileSync(path.join(langDir, (m[4] || m[0]) + '.js'), 'utf8'), { I18n: { add: (c, p) => { packs[m[0]] = { name: m[1], mon: (m[4] ? S.pack(p) : p).mon }; } } }));
  const plain = x => x.toLowerCase().replace(/\.$/, ''), en = packs.en.mon.map(plain), twice = [], other = [], back = [];
  Object.keys(packs).forEach(c => packs[c].mon.forEach((n, i) => {
    const at = packs[c].mon.map(plain).indexOf(plain(n)), e = en.indexOf(plain(n)), iso = '2026-' + String(i + 1).padStart(2, '0') + '-05';
    if (at !== i) twice.push(packs[c].name + ' ' + n);
    if (e >= 0 && e !== i) other.push(packs[c].name + ' ' + n);
    const read = D.parse('5 ' + n + ' 2026', { months: packs[c].mon }); if (read !== iso) back.push(packs[c].name + ' ' + n + ' → ' + read);
  }));
  check(Object.keys(packs).length === I18n.LANGS.length + I18n.MORE.length && !twice.length, 'no two months of a language have the same short name' + (twice.length ? ': ' + twice.join(', ') : ''));
  check(!other.length, 'no language’s short name for a month is another month’s in English (June in Sesotho was “Jan”)' + (other.length ? ': ' + other.join(', ') : ''));
  check(!back.length, 'a date box reads its own text back as the same day, in every language' + (back.length ? ': ' + back.join(', ') : ''));
}
I18n.set('af'); check([0, 5].every(i => I18n.monLines(i).join() === I18n.mon()[i]), 'a short month is one line in a narrow column');
I18n.add('xx', { mon: ['Phe', 'Phupjane'], words: {} }); I18n.set('xx'); check(I18n.monLines(1).join('|') === 'Phup|jane' && I18n.monLines(0).join('|') === 'Phe', '… a name written in full is two'); I18n.set('en');
if (waitingLines) console.log('  · up to ' + waitingLines + ' text(s) still in English in the extra languages – translated before release (RELEASE=1 checks them)');

if (fails) { console.log('\n' + fails + ' language test(s) FAILED'); process.exit(1); }
console.log('\nAll language tests passed');
