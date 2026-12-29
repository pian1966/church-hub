/* The names Store gives back (js/store.js, the object at the end of the file) are each given once. A name given twice is silently won by
 * the later one: 0.159.5's Store.setCover (happy to cover) was hidden behind the Library's Store.setCover (a book's cover picture), so
 * happy to cover could not be saved at all and nothing said so.
 * And no function in js/store.js declares one name twice when either is a function: the browser keeps only one of them, without a word. (Dec 2026: a new
 * `var askNo` hid the function askNo, and nobody could ask not to serve with someone.) Run: node tests/store-names.test.js */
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
const mail = ['mailData', 'mailWho', 'mailDay', 'mailQueue', 'mailOwn', 'mailStop', 'mailLeft', 'mailTidy'];
check(mail.every(k => keys.includes(k)), 'email to a group: the names the screens call are all there (' + mail.join(', ') + ')');
check(!keys.includes('mailSwitchOn') && fs.existsSync(path.join(__dirname, '..', 'stop.html')), 'email to a group is on for everyone (no switch left for the tests alone), and the stop page (stop.html) its link opens is there');
check(keys.includes('setServeDouble') && keys.includes('setCover'), 'happy to cover is Store.setServeDouble; the Library keeps Store.setCover');

// The reader itself: a made-up object with a name given twice is caught, and nested objects, strings and expressions don't confuse it
const sample = 'x\n  return { a: 1, b: function () { var q = { a: 2 }; return /[}]/.test("}") ? 1 : 2; }, c: [1, { a: 3 }], // a: 4\n d: \'a: 5\', a: 6 };';
const sk = keysOf(sample, sample.indexOf('{', sample.lastIndexOf('\n  return {')));
check(sk.join() === 'a,b,c,d,a', 'the reader finds the top-level names only (' + sk.join() + ')');

/** Every function of a file with the names declared in it: [{ name, line, d: { name: [{ kind: 'function' | 'var' | 'param', line }] } }], the file itself first.
 *  A small reader, not a whole parser: strings, comments and regular expressions are skipped; a declaration's names are those outside its brackets. */
function scopesOf(text) {
  const T = []; let line = 1, m;
  const re = /\n|\/\/[^\n]*|\/\*[\s\S]*?\*\/|'(?:\\[\s\S]|[^'\\])*'|"(?:\\[\s\S]|[^"\\])*"|`(?:\\[\s\S]|[^`\\])*`|[A-Za-z_$][\w$]*|\d[\w.]*|=>|\/|[^\s\w]/g;
  while ((m = re.exec(text))) {
    let t = m[0]; const at = line; line += t.split('\n').length - 1;
    if (t === '\n' || t.startsWith('//') || t.startsWith('/*')) continue;
    const p = T.length ? T[T.length - 1].t : '';
    if (t === '/' && (!p || /^[(,=:[!&|?{};+*%<>~^-]$|^(return|typeof|case|in|of|=>)$/.test(p))) {   // a regular expression, not a division
      const r = /\/(?:\\.|\[(?:\\.|[^\]\\])*\]|[^/\\\n[])+\/[a-z]*/y; r.lastIndex = m.index; const x = r.exec(text); if (x) { t = '""'; re.lastIndex = r.lastIndex; }
    }
    T.push({ t: /^['"`]/.test(t) ? '""' : t, line: at });
  }
  const isName = t => /^[A-Za-z_$]/.test(t), scopes = [], file = { name: 'the file', line: 1, d: {} }; scopes.push(file);
  const add = (s, x, kind) => { (Object.prototype.hasOwnProperty.call(s.d, x.t) ? s.d[x.t] : (s.d[x.t] = [])).push({ kind, line: x.line }); };
  const open = [];   // the open brackets: { c, scope: the function whose body it is, vars: names of a declaration may follow at this depth }
  let next = null; const here = () => { for (let i = open.length - 1; i >= 0; i--) if (open[i].scope) return open[i].scope; return file; };
  for (let i = 0; i < T.length; i++) {
    const t = T[i].t, before = i ? T[i - 1].t : '', top = open[open.length - 1] || (open.base = open.base || {});
    if (t === 'function' && before !== '.' && T[i + 1].t !== ':') {
      let j = i + 1, name = '(no name)'; if (isName(T[j].t)) { name = T[j].t; if (/^[{};)]?$/.test(before) || before === 'else') add(here(), T[j], 'function'); j++; }
      next = { name, line: T[i].line, d: {} }; scopes.push(next);
      for (let deep = 0; ; j++) { if (T[j].t === '(') deep++; else if (T[j].t === ')' && !--deep) break; else if (deep === 1 && isName(T[j].t)) add(next, T[j], 'param'); }
      i = j; continue;   // the next bracket is its body
    }
    if ('([{'.includes(t)) { open.push({ c: t, scope: next && t === '{' ? next : null }); next = null; continue; }
    if (')]}'.includes(t)) { open.pop(); continue; }
    if (/^(var|let|const)$/.test(t) && before !== '.' && T[i + 1].t !== ':') { top.vars = true; if (isName(T[i + 1].t)) add(here(), T[i + 1], 'var'); continue; }
    if (top.vars && t === ',' && isName(T[i + 1].t)) { add(here(), T[i + 1], 'var'); continue; }
    if (t === ';' || (top.vars && before !== ',' && /^(in|of)$/.test(t))) top.vars = false;
  }
  if (open.length) throw new Error('the reader lost its way: ' + open.length + ' brackets still open');
  return scopes;
}
/** The names declared twice in one function, where one hides the other: with a function among them, or in a function that holds many others (Store, Live). */
function twiceIn(text) {
  return [].concat(...scopesOf(text).map(s => {
    const big = Object.values(s.d).filter(l => l.some(x => x.kind === 'function')).length >= 50;
    return Object.keys(s.d).filter(n => s.d[n].length > 1 && (big || s.d[n].some(x => x.kind === 'function'))).map(n => n + ' (in ' + s.name + ', lines ' + s.d[n].map(x => x.line).join(' and ') + ')');
  }));
}
const sizes = scopesOf(src).map(s => Object.keys(s.d).length).sort((a, b) => b - a), same2 = twiceIn(src);
check(sizes.length > 1000 && sizes[1] > 500, 'read every function of js/store.js (' + sizes.length + '; the two largest declare ' + sizes[0] + ' and ' + sizes[1] + ' names)');
check(!same2.length, 'no name in it is declared twice, one hiding the other' + (same2.length ? ': ' + same2.join('; ') : ''));
// The reader itself
const two = twiceIn("var S = (function () {\n var a = {}, no = /[(/{]'/, LATE = 'x, y';\n function ok(no) { var i, q = [1, no]; for (var i = 0, n = 2; i < n; i++) {} return q / 2; }\n if (a) { a.function = 1; }\n function no(code) { return { no: code, ok: 1 }; }\n return { ok: ok };\n})();");
check(two.length === 1 && /^no \(.*lines 2 and 5\)$/.test(two[0]), 'the reader finds a function hidden by a variable of the same name, and nothing else (' + two.join('; ') + ')');

console.log(fails ? '\n' + fails + ' FAILED' : '\nAll Store name checks passed');
process.exit(fails ? 1 : 0);
