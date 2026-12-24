/* Tests for js/stoplink.js (the link that stops the emails). Made-up keys only. Run: node tests/stoplink.test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const L = require('../js/stoplink.js');
let fails = 0;
function ok(value, what) { if (!value) { fails++; console.log('  ✗ ' + what); } else console.log('  ✓ ' + what); }
const same = (a, b, what) => ok(JSON.stringify(a) === JSON.stringify(b), what + (JSON.stringify(a) === JSON.stringify(b) ? '' : ': ' + JSON.stringify(a)));
const SITE = 'https://app.example.org/', K1 = 'AAAAbbbbCCCCdddd_-1234', K2 = 'zzzzYYYYxxxxWWWW0000--', A = 'cmc1x2y3z.' + K1, B = 'cmc9x8y7w.' + K2;
const hash = link => link.slice(link.indexOf('#'));

console.log('Making and reading');
const one = L.make(SITE, 'e', [A], 'en'), two = L.make(SITE, 'w', [A, B], 'af');
ok(one === 'https://app.example.org/stop.html#e/en/' + A + '/z', 'one key: the site, stop.html, and the rest after the #');
same(L.parse(hash(one)), { kind: 'e', lang: 'en', keys: [{ id: 'cmc1x2y3z', k: K1 }] }, 'read back: one key');
same(L.parse(hash(two)), { kind: 'w', lang: 'af', keys: [{ id: 'cmc1x2y3z', k: K1 }, { id: 'cmc9x8y7w', k: K2 }] }, 'read back: two keys, the weekly notices, Afrikaans');
same(L.parse(hash(two).slice(1)), L.parse(hash(two)), 'with or without the #');
ok(['zu', 'xh', 'st', 'nso', 'en-US', 'st-LS', 'zh-Hans'].every(l => L.parse(hash(L.make(SITE, 'e', [A], l))).lang === l) && [undefined, '', 'Afrikaans', 'af/x', null].every(l => L.parse(hash(L.make(SITE, 'e', [A], l))).lang === 'en'), 'every language code the app has; anything else is English');
ok(L.make('https://app.example.org', 'e', [A], 'en') === one && L.make('https://example.org/app/', 'e', [A], 'en').startsWith('https://example.org/app/stop.html#') && L.make('http://localhost:8123/', 'e', [A], 'en'), 'a site with or without its last /, in a folder, and a test on this computer');
ok(L.make(SITE, 'e', [A, A], 'en') === one, 'the same key twice is once');

console.log('Which church');
const c = L.make(SITE, 'e', [A], 'en', 'hill-church-1');
ok(c === 'https://app.example.org/stop.html?c=hill-church-1#e/en/' + A + '/z', 'named before the #, as in the app’s own links');
ok(require('../js/church.js').param(new URL(c).search, 'c') === 'hill-church-1' && L.parse(new URL(c).hash).keys.length === 1, 'the page reads both back from its own address');
ok(L.make(SITE, 'e', [A], 'en', 'Hill Church') === '' && L.make(SITE, 'e', [A], 'en', '') === one, 'something that is not a project id makes no link; none is not named');

console.log('What make refuses');
ok([[], null, undefined, A, [''], ['cmc1.' + K1.slice(1)], [K1], [A, ''], ['a b.' + K1], ['x@example.org.' + K1], [A + '~' + B], [{ id: 'a', k: K1 }]].every(k => L.make(SITE, 'e', k, 'en') === ''), 'no key, a short one, and anything that is not one');
ok(['', null, 'app.example.org', 'http://app.example.org/', 'javascript:alert(1)//', 'https://a@b.co/', 'https://app.example.org/?c=x', 'https://app.example.org/#x', 'https://app.example.org/>\nBcc: x', 'https://app.example.org/ '].every(s => L.make(s, 'e', [A], 'en') === ''), 'a site that is not a plain, safe web address');
ok(['', 'x', undefined, 'weekly'].every(k => L.make(SITE, k, [A], 'en') === ''), 'a kind it does not know');

console.log('What parse refuses');
ok(Array.from({ length: hash(two).length }, (_, i) => hash(two).slice(0, i)).every(h => L.parse(h) === null), 'a link cut off anywhere, also between two keys');
ok([undefined, null, 5, {}, '', '#', '#/me', '#e/en/z', '#x/en/' + A + '/z', '#e//' + A + '/z', '#e/en/' + A + '/z/', '#e/en/' + A + '/z ', '##e/en/' + A + '/z', '#e/en/' + A + '//z', '#e/en/' + A + '/' + A + '/z', '#e/en/' + A + '/Mrs%20Naidoo/z',
  '#e/en/../../people/x.' + K1 + '/z', '#e/en/' + A + '/z?x=1', '#e/en/' + A + '\n/z', '#E/EN/' + A + '/z'].every(h => L.parse(h) === null), 'broken and made-up ones');

console.log('What a link can hold');
ok([one, two, c].every(l => /^https:\/\/[a-z.]+\/stop\.html(\?c=[a-z0-9-]+)?#[ew]\/[a-z]+(\/[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{22,})+\/z$/.test(l) && !l.includes('@')), 'the kind, the language and the keys: nothing else, and no @');
ok(['Jack', 'jack@example.org', 'Jack & Ann', 'p-jack', 'cmc1.Jack'].every(x => L.make(SITE, 'e', [A, x], 'en') === '' && L.parse('#e/en/' + A + '/' + x + '/z') === null), 'a name, an address or a person’s id is never taken for a key');
{
  const box = {}; vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'stoplink.js'), 'utf8') + ';this.out = StopLink.make("' + SITE + '", "e", ["' + A + '"], "en");', box);
  ok(box.out === one, 'it needs no other file (the stop page loads it alone)');
}

if (fails) { console.log('\n' + fails + ' stop link test(s) FAILED'); process.exit(1); }
console.log('\nAll stop link tests passed');
