/* Tests for the ids Store gives new records (js/store.js uid): always the same length, never the same one twice in a tab, also when many are made in
 * one millisecond ("Keep these") and the random letters come out equal. Run: node tests/ids.test.js */
'use strict';
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'store.js'), 'utf8');
let fails = 0;
const check = (ok, msg) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + msg); };

const from = src.indexOf("  var ABC = '0123456789"), to = src.indexOf('\n  }\n', from) + 5;
check(from > 0 && to > from, 'uid is where this test looks for it');
/** uid as the app has it, with a clock and random numbers of the test's choosing. */
const make = (crypto, random, now) => new Function('crypto', 'Math', 'Date', src.slice(from, to) + 'return uid;')(crypto, Object.assign(Object.create(Math), { floor: Math.floor, random }), { now: now || (() => 1798500000000) });
const same = n => ({ getRandomValues: a => a.fill(n) }), rnd = require('crypto').webcrypto;
const many = (uid, n) => Array.from({ length: n }, () => uid('as'));
const good = l => new Set(l).size === l.length && l.every(x => /^as[0-9a-z]{18}$/.test(x));

check(good(many(make(same(7), Math.random), 13)), '13 places in one millisecond with the same random letters every time: 13 different ids');
check(good(many(make(same(35), Math.random), 3000)), '… and 3,000, from the last letter of all, which has to carry');
check(good(many(make(undefined, () => 0.5), 500)), 'a browser without its own random numbers, and equal ones: all different');
check(good(many(make(undefined, () => 0), 50)) && good(many(make(undefined, () => 0.9999999), 50)), '… also with the smallest and the largest, and always the same length');
check(good(many(make(rnd, Math.random), 5000)), 'real random letters: all different, all the same length');
{ let t = 1798500000000; const uid = make(same(1), Math.random, () => t), a = many(uid, 3); t += 1; const b = many(uid, 3); t -= 1; const c = many(uid, 3); check(good(a.concat(b, c)), 'a clock that is set back gives no id a second time'); }
{ let t = 1798500000000; const uid = make(rnd, Math.random, () => t += 1000), l = many(uid, 20); check(l.join() === l.slice().sort().join(), 'ids still sort by when they were made'); }
{ const uid = make(rnd, Math.random); check(uid().length === 19 && uid('apv').length === 21 && uid('stopped').length === 25, 'short enough for every rule that limits an id (the smallest limit is 40)'); }
console.log(fails ? fails + ' check(s) FAILED' : 'All id checks passed'); process.exit(fails ? 1 : 0);
