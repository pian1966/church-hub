/* The names Store gives back (js/store.js, the object at the end of the file) are each given once. A name given twice is silently won by
 * the later one: 0.159.5's Store.setCover (happy to cover) was hidden behind the Library's Store.setCover (a book's cover picture), so
 * happy to cover could not be saved at all and nothing said so. Run: node tests/store-names.test.js */
'use strict';
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'store.js'), 'utf8');
let fails = 0;
const check = (ok, msg) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + msg); };

/** The top-level names of the object literal that starts at text[at] ('{'): strings, comments, regular expressions and nested brackets skipped. */
function keysOf(text, at) {
  const keys = []; let depth = 0, i = at, expectKey = false;
  const closer = { '{': '}', '(': ')', '[': ']' }, stack = [];
  for (; i < text.length; i++) {
    const c = text[i], n = text[i + 1];
    if (c === '/' && n === '/') { i = text.indexOf('\n', i); continue; }
    if (c === '/' && n === '*') { i = text.indexOf('*/', i) + 1; continue; }
    if (c === '"' || c === "'" || c === '`') { const q = c; for (i++; i < text.length && text[i] !== q; i++) if (text[i] === '\\') i++; continue; }
    if (c === '/' && depth > 1) {   // a regular expression inside a function: skip to its end (a division is never written right after these)
      const before = text.slice(0, i).replace(/\s+$/, '').slice(-1);
      if ('(,=:[!&|?{};'.includes(before)) { for (i++; i < text.length && text[i] !== '/'; i++) { if (text[i] === '\\') i++; else if (text[i] === '[') { for (i++; text[i] !== ']'; i++) if (text[i] === '\\') i++; } } continue; }
    }
    if (closer[c]) { stack.push(closer[c]); depth++; if (depth === 1) expectKey = true; continue; }
    if (c === stack[stack.length - 1]) { stack.pop(); depth--; if (depth === 0) return keys; continue; }
    if (depth === 1 && c === ',') { expectKey = true; continue; }
    if (depth === 1 && expectKey && /[A-Za-z_$]/.test(c)) {
      const m = /^([A-Za-z_$][\w$]*)\s*:/.exec(text.slice(i));
      if (m) { keys.push(m[1]); i += m[1].length - 1; }
      expectKey = false;
    }
  }
  throw new Error('the object never closes');
}

const start = src.lastIndexOf('\n  return {');
check(start > 0, 'found the object Store gives back');
const keys = keysOf(src, src.indexOf('{', start));
check(keys.length > 200 && ['list', 'put', 'setServeMany', 'setConflict', 'staffIds', 'rosterExtras', 'live'].every(k => keys.includes(k)), 'read its names (' + keys.length + ')');
const twice = keys.filter((k, i) => keys.indexOf(k) !== i);
check(!twice.length, 'Store gives back each name once' + (twice.length ? ': given twice – ' + twice.filter((k, i) => twice.indexOf(k) === i).join(', ') : ''));
const mail = ['mailData', 'mailWho', 'mailDay', 'mailSwitchOn', 'mailOwn', 'mailStop', 'mailLeft', 'mailTidy'];
check(mail.every(k => keys.includes(k)), 'email to a group: the names the screens call are all there (' + mail.join(', ') + ')');
check(!keys.includes('mailQueue') || fs.existsSync(path.join(__dirname, '..', 'stop.html')), 'Store.mailQueue is not given to the pages before the stop page (stop.html) is there');
check(keys.includes('setServeDouble') && keys.includes('setCover'), 'happy to cover is Store.setServeDouble; the Library keeps Store.setCover');

// The reader itself: a made-up object with a name given twice is caught, and nested objects, strings and expressions don't confuse it
const sample = 'x\n  return { a: 1, b: function () { var q = { a: 2 }; return /[}]/.test("}") ? 1 : 2; }, c: [1, { a: 3 }], // a: 4\n d: \'a: 5\', a: 6 };';
const sk = keysOf(sample, sample.indexOf('{', sample.lastIndexOf('\n  return {')));
check(sk.join() === 'a,b,c,d,a', 'the reader finds the top-level names only (' + sk.join() + ')');

console.log(fails ? '\n' + fails + ' FAILED' : '\nAll Store name checks passed');
process.exit(fails ? 1 : 0);
