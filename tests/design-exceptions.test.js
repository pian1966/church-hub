/* The two lists that keep the design honest may only get shorter (docs/DESIGN-SYSTEM.md, "The check"). No browser.
 *
 *   tests/fixtures/design-exceptions.json   the screens that still break a rule, one line each (made by tests/app/design.js)
 *   tests/fixtures/design-budget.json       for each style file, how many different loose colours, text sizes and corners it has
 *
 * Each is compared with main's copy: no new line, no higher number. The budget is also held against the style files themselves, so it
 * is always exactly today's. When main's copy can't be read (no git, no main, or main has no such file yet) it passes and says so.
 *
 *   node tests/design-exceptions.test.js
 *   DESIGN_WRITE=1 node tests/design-exceptions.test.js    writes the budget from the style files (to lower it after tidying one) */
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), LIST = 'tests/fixtures/design-exceptions.json', BUDGET = 'tests/fixtures/design-budget.json';
let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; if (process.env.GITHUB_ACTIONS) console.log('::error title=Design lists::' + String(msg).replace(/[\r\n]+/g, ' ').slice(0, 300)); } console.log((ok ? '  ✓ ' : '  ✗ ') + msg); };
const sum = (o, k) => Object.values(o).reduce((n, f) => n + f[k], 0);
const WHAT = { colours: 'different colour codes', sizes: 'different text sizes', corners: 'different corners' }, KEYS = Object.keys(WHAT);

/* ---------- counting ---------- */
/** The text without its comments and without what is only for paper (@media print { … }), which has measures of its own. */
function screenOnly(css) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, ' ');
  let out = '', at = 0, m; const re = /@media\s+print\b[^{]*\{/g;
  while ((m = re.exec(css))) {
    let i = re.lastIndex, deep = 1;
    for (; i < css.length && deep; i++) { if (css[i] === '{') deep++; else if (css[i] === '}') deep--; }
    out += css.slice(at, m.index); at = re.lastIndex = i;
  }
  return out + css.slice(at);
}
/** How many different loose values are written in a style file: a colour as #abc or #aabbcc, a text size, a corner. A name (var(--t-md)),
 *  0 and inherit are not loose. */
function count(css) {
  const text = screenOnly(css).replace(/url\([^)]*\)/g, ' '), colours = new Set(), sizes = new Set(), corners = new Set();
  // colours: only in what stands after a colon inside { }, so that a name such as #add is not taken for a colour
  const says = []; text.replace(/([-\w]+)\s*:\s*([^;{}]+)(?=[;}])/g, (all, prop, value) => { says.push([prop.toLowerCase(), value.replace(/!important/g, '').replace(/\s+/g, ' ').trim().toLowerCase()]); return all; });
  const loose = v => v.replace(/var\(--[-\w]+\)/g, '').trim() && !/^(0|inherit|initial|unset)$/.test(v);
  says.forEach(([prop, value]) => {
    (value.match(/#[0-9a-f]{3,8}\b/g) || []).forEach(c => colours.add(c.length === 4 ? '#' + c.slice(1).replace(/./g, '$&$&') : c));
    if (prop === 'font-size' && loose(value)) sizes.add(value);
    if (prop === 'font') { const m = /(?:^|\s)([\d.]+(?:px|em|rem|pt|%))(?=[\s/])/.exec(value); if (m) sizes.add(m[1]); }
    if (/^border(-(top|bottom|start|end)-(left|right|start|end))?-radius$/.test(prop) && loose(value)) corners.add(value);
  });
  return { colours: colours.size, sizes: sizes.size, corners: corners.size };
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
check(same(count('/* #111 */ #add:hover { color: #ABC; background: #aabbcc; font: 700 13px/1 x; font-size: var(--t-md); border-radius: 0; } @media print { a { color: #000; font-size: 9pt; } b { c: d; } } i { font-size: 12.5px !important; border-radius: 8px 0 }'),
  { colours: 1, sizes: 2, corners: 1 }), 'the counting itself: names, comments and what is only for paper are left out');

/* ---------- main's copy ---------- */
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 26 }).trim();
/** Where this branch left main, so that a line main took off since is not taken for a new one; where that can't be known (GitHub's
 *  copy of a pull request holds no history, but has main brought in already), main itself. */
const base = (() => { try { return git('merge-base', 'HEAD', 'origin/main'); } catch (e) { try { return git('rev-parse', 'origin/main'); } catch (e2) { return ''; } } })();
const before = file => { try { return base ? JSON.parse(git('show', base + ':' + file)) : null; } catch (e) { return null; } };
const unknown = file => check(true, file + ': nothing to compare with (' + (base ? 'main has no such file yet' : 'main can’t be read here') + '), so it passes');

/* ---------- the exceptions ---------- */
const list = JSON.parse(fs.readFileSync(path.join(ROOT, LIST), 'utf8')), oldList = before(LIST);
check(same(list, Array.from(new Set(list)).sort()) && list.every(l => /^[a-z]+\|[a-z]+\|[^|]+\|[a-z]+$/.test(l)), 'the list of exceptions is in order, each line once: who|language|address|rule');
if (!oldList) unknown(LIST);
else {
  const fresh = list.filter(l => !oldList.includes(l));
  fresh.slice(0, 20).forEach(l => check(false, 'a new line on ' + LIST + ': "' + l + '". Mend the screen instead; the list may only get shorter.'));
  check(!fresh.length, 'the list of exceptions has no new line: ' + list.length + ' now, ' + oldList.length + ' on main');
}

/* ---------- the budget ---------- */
const files = fs.readdirSync(path.join(ROOT, 'css')).filter(f => f.endsWith('.css')).sort().map(f => 'css/' + f);
const budget = fs.existsSync(path.join(ROOT, BUDGET)) ? JSON.parse(fs.readFileSync(path.join(ROOT, BUDGET), 'utf8')) : { drawings: {}, files: {} };
const now = {}; files.filter(f => !budget.drawings[f]).forEach(f => { now[f] = count(fs.readFileSync(path.join(ROOT, f), 'utf8')); });
if (process.env.DESIGN_WRITE) {
  const row = o => Object.keys(o).map(k => '    ' + JSON.stringify(k) + ': ' + JSON.stringify(o[k]).replace(/([:,])"/g, '$1 "').replace(/":/g, '": ').replace(/:  /g, ': ')).join(',\n');
  budget.files = now;
  fs.writeFileSync(path.join(ROOT, BUDGET), '{\n  "drawings": {\n' + row(budget.drawings) + '\n  },\n  "files": {\n' + row(now) + '\n  }\n}\n');
  console.log('  ✎ ' + BUDGET + ' written');
}
const FIX = ' (DESIGN_WRITE=1 node tests/design-exceptions.test.js does it)';
let exact = true; const wrong = msg => { exact = false; check(false, msg); };
files.filter(f => now[f]).forEach(f => KEYS.forEach(k => {
  const may = (budget.files[f] || {})[k], has = now[f][k];
  if (may === undefined) { if (k === KEYS[0]) wrong(f + ' is not in ' + BUDGET + ': add it' + FIX); } else if (has > may) wrong(f + ' has ' + has + ' ' + WHAT[k] + ', and may have ' + may + ': use the names of docs/DESIGN-SYSTEM.md "Measures", not a new value');
  else if (has < may) wrong(f + ' now has only ' + has + ' ' + WHAT[k] + ': lower it to ' + has + ' in ' + BUDGET + FIX);
}));
Object.keys(budget.files).concat(Object.keys(budget.drawings)).filter(f => !files.includes(f) || (budget.files[f] && budget.drawings[f])).forEach(f => wrong(f + ' is in ' + BUDGET + ' but is no longer a style file, or stands there twice: take it off'));
check(exact, 'the budget is exactly what the ' + Object.keys(now).length + ' style files have: ' + KEYS.map(k => sum(now, k) + ' ' + WHAT[k]).join(', '));

const oldBudget = before(BUDGET);
if (!oldBudget) unknown(BUDGET);
else {
  let up = 0; const no = msg => { up++; check(false, msg); };
  Object.keys(budget.files).forEach(f => KEYS.forEach(k => {
    if (oldBudget.drawings[f]) return;   // a drawing that is counted from now on: stricter than main
    const was = (oldBudget.files[f] || { colours: 0, sizes: 0, corners: 0 })[k], is = budget.files[f][k];
    if (is > was) no(f + ': ' + is + ' ' + WHAT[k] + ' in ' + BUDGET + ', ' + (oldBudget.files[f] ? 'main has ' + was : 'and a new style file may have none') + ': use the names of docs/DESIGN-SYSTEM.md "Measures"');
  }));
  Object.keys(budget.drawings).filter(f => oldBudget.files[f]).forEach(f => no(f + ' was counted on main, so it can’t become a drawing'));
  check(!up, 'no number in the budget is higher than on main');
}
process.exit(fails ? 1 : 0);
