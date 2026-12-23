/* The small files each pull request writes, instead of adding to lists everyone shares (CLAUDE.md, "Changelog, roadmap and
 * What's new"): docs/changes/<date>-<thread>.md (its changelog and roadmap lines) and news/<date>-<thread>.json (a What's new
 * line in five languages; tools/publish-site.js makes js/news.js from them). Checked here: that each one is complete, and that
 * their words reach the screen. Run: node tests/new-lines.test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..'), P = require('../tools/publish-site.js'), I18n = require('../js/i18n.js');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
let fails = 0;
function ok(c, what) { if (!c) { fails++; console.log('  ✗ ' + what); } else console.log('  ✓ ' + what); }

const NAME = /^\d{4}-\d\d-\d\d-[a-z0-9]+(-[a-z0-9]+)*$/;
const realDate = d => /^\d{4}-\d\d-\d\d$/.test(d) && !isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
// The parts of the app (Hub.register ids, found as tests/setup-kit.test.js finds them) and who a line can be for (js/app.js homeTags)
const apps = new Set();
['js', 'js/people', 'js/visits'].forEach(d => fs.readdirSync(path.join(root, d)).filter(f => /\.js$/.test(f)).forEach(f => {
  const src = read(d + '/' + f);
  for (const m of src.matchAll(/register\(\s*(?:\w+\s*=\s*)?\{\s*id:\s*'(\w+)'/g)) apps.add(m[1]);
  for (const m of src.matchAll(/var\s+mod\s*=\s*\{\s*id:\s*'(\w+)'/g)) apps.add(m[1]);
}));
const TAGS = new Set(['everyone', 'admin', 'pastor', 'rosters', 'kids', 'member'].concat([...read('js/app.js').matchAll(/tags\.push\('(\w+)'\)/g)].map(m => m[1])));
const appTexts = new Set(I18n.english());

/** What is wrong with a What's new file, in plain words ([] = nothing). name: without .json; text: what is in it. */
function newsProblems(name, text) {
  let n;
  try { n = JSON.parse(text); } catch (e) { return ['is not valid JSON: ' + e.message]; }
  const wrong = [], add = w => wrong.push(w);
  if (!NAME.test(name)) add('its name must be <date>-<thread>.json, in small letters');
  if (!n || typeof n !== 'object') return ['is not a What’s new line'];
  const extra = Object.keys(n).filter(k => !['date', 'who', 'not', 'app', 'btn', 'text'].includes(k));
  if (extra.length) add('unknown box: ' + extra.join(', '));
  if (!realDate(n.date)) add('date must be a real date, as 2026-12-31');
  else if (!name.startsWith(n.date + '-')) add('the date in its name and the date inside differ');
  const tags = list => Array.isArray(list) && list.length && list.every(t => TAGS.has(t));
  if (!tags(n.who)) add('who must list who it is for: ' + [...TAGS].join(', '));
  if (n.not !== undefined && !tags(n.not)) add('not must list who it is not for');
  if (n.app !== undefined && !apps.has(n.app)) add('app "' + n.app + '" is not a part of the app (' + [...apps].sort().join(', ') + ')');
  if (n.btn !== undefined && !(Array.isArray(n.btn) && n.btn.every(b => typeof b === 'string' && b.trim()))) add('btn must list button names');
  const t = n.text || {};
  if (Object.keys(t).sort().join() !== 'af,en,st,xh,zu') add('text must have en, af, zu, xh and st, and nothing else');
  ['en', 'af', 'zu', 'xh', 'st'].forEach(code => {
    if (typeof t[code] !== 'string' || !t[code].trim()) return add(code + ' is empty');
    if (code === 'en' || typeof t.en !== 'string') return;
    if (t[code].trim() === t.en.trim()) add(code + ' is the English: translate it');
    else if (I18n.check(t.en, t[code])) add(code + ' must have the same {parts} and <b> marks as the English');
  });
  if (appTexts.has(t.en)) add('its English is already a text of the app (js/i18n/), whose translation it would replace');
  return wrong;
}

const DATE = /\b\d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4}\b/;
/** What is wrong with a docs/changes file ([] = nothing). */
function changeProblems(name, text) {
  const wrong = [], lines = text.replace(/\r\n/g, '\n').split('\n'), road = lines.findIndex(l => l.trim() === 'Roadmap:');
  const top = lines.slice(0, road < 0 ? lines.length : road), end = top.findIndex(l => !l.trim()), first = top.slice(0, end < 0 ? top.length : end).join(' ');
  if (!NAME.test(name)) wrong.push('its name must be <date>-<thread>.md, in small letters');
  if (!/^- (✅ )?\S/.test(lines[0]) || !DATE.test(first)) wrong.push('it must start with a changelog line: "- ✅ **What changed** (31 Dec 2026, branch and thread …"');
  if (road >= 0) {
    const bad = lines.slice(road + 1).filter(l => l.trim() && !/^(- )?(done: \S|add under [^:]+: \S)/.test(l) && !/^\s/.test(l));
    if (bad.length) wrong.push('under Roadmap: each line is "- done: …" or "- add under <heading>: …", not: ' + bad.join(' / '));
  }
  return wrong;
}

console.log('The checks themselves');
const good = { date: '2026-12-31', who: ['everyone'], app: 'me', btn: ['Me'], text: { en: 'New on <b>Me</b>: {n} things.', af: 'Nuut op <b>Ek</b>: {n} dinge.', zu: 'Okusha ku-<b>Mina</b>: {n}.', xh: 'Okutsha ku-<b>Mna</b>: {n}.', st: 'Tse ntjha ho <b>Nna</b>: {n}.' } };
const bad = change => { const n = JSON.parse(JSON.stringify(good)); change(n); return newsProblems('2026-12-31-x', JSON.stringify(n)).join('; '); };
ok(!newsProblems('2026-12-31-x', JSON.stringify(good)).length && !newsProblems('2026-12-31-x-2', JSON.stringify(good)).length, 'a complete line passes' );
ok(/date/.test(bad(n => n.date = '2026-02-30')) && /differ/.test(bad(n => n.date = '2026-12-30')) && /who/.test(bad(n => n.who = [])) && /who/.test(bad(n => n.who = ['nobody'])) && /not a part/.test(bad(n => n.app = 'home')), 'a wrong date, audience or part of the app is found');
ok(/st is empty/.test(bad(n => delete n.text.st)) && /zu is empty/.test(bad(n => n.text.zu = ' ')) && /af is the English/.test(bad(n => n.text.af = n.text.en)) && /xh must have/.test(bad(n => n.text.xh = 'Okutsha ku-<b>Mna</b>.')) && /af must have/.test(bad(n => n.text.af = 'Nuut op Ek: {n}.')), 'a missing, untranslated or broken translation is found');
ok(/name/.test(newsProblems('My line', JSON.stringify(good)).join()) && /JSON/.test(newsProblems('2026-12-31-x', '{').join()), 'a wrong file name or broken file is found');
const line = '- ✅ **A thing** (31 Dec 2026, branch and thread `x`, Sonnet 5.6, effort high): what changed,\n  on two lines.\n';
ok(!changeProblems('2026-12-31-x', line).length && !changeProblems('2026-12-31-x', line + '\nRoadmap:\n- done: ⬜ The thing\n- add under Phase 1 – Foundation: ⬜ another\n').length, 'a changelog line, with or without a roadmap list, passes');
ok(changeProblems('2026-12-31-x', 'Roadmap:\n- done: y').length && changeProblems('2026-12-31-x', '- ✅ no date here').length && changeProblems('2026-12-31-x', line + 'Roadmap:\n- tidy y\n').length && changeProblems('x', line).length, 'a file without its changelog line, a wrong roadmap line or a wrong name is found');

console.log('The files');
const inFolder = dir => fs.existsSync(path.join(root, dir)) ? fs.readdirSync(path.join(root, dir)) : [];
function folder(dir, ext, problems) {
  const found = [];
  inFolder(dir).forEach(f => {
    if (!f.endsWith(ext)) return found.push(dir + '/' + f + ': only ' + ext + ' files belong here');
    problems(f.slice(0, -ext.length), read(dir + '/' + f)).forEach(w => found.push(dir + '/' + f + ': ' + w));
  });
  ok(!found.length, 'every file in ' + dir + '/ is right (' + inFolder(dir).length + ')' + (found.length ? ':\n      ' + found.join('\n      ') : ''));
}
folder('news', '.json', newsProblems);
folder('docs/changes', '.md', changeProblems);
const all = P.newsList(root, '2000-01-01'), english = all.map(n => n.text && n.text.en);
ok(all.length === inFolder('news').length && english.every((x, i) => english.indexOf(x) === i), 'no What’s new line is written twice');
ok(!/var NEWS\b|NEWS_FOR/.test(read('js/tips.js')), 'js/tips.js has no list of its own (a What’s new line is a file in news/)');

console.log('The words reach the screen (js/news.js as published, in a page’s order)');
/** A fresh language engine, as a page has it: js/sesotho.js, js/i18n.js and, when asked, the made js/news.js. */
function page() {
  const sandbox = { document: { createElement: () => ({}), head: { appendChild: () => {} }, documentElement: {} }, console };
  vm.createContext(sandbox);
  vm.runInContext(read('js/sesotho.js') + read('js/i18n.js'), sandbox);
  return sandbox;
}
// Two made-up lines, so this still tests something after the weekly release has emptied news/
const made = [good, { date: '2026-12-30', who: ['admin'], text: { en: 'A second line.', af: 'Nog ’n lyn.', zu: 'Umugqa wesibili.', xh: 'Umgca wesibini.', st: 'Mola wa bobedi, ntjha.' } }];
const list = P.newsList(root, '2000-01-01').concat(made), js = P.newsJs(list), Sesotho = require('../js/sesotho.js');
const reaches = x => list.every(n => ['af', 'zu', 'xh'].every(c => { x.set(c); return x.t(n.text.en) === n.text[c]; }));
const sesotho = x => {
  x.set('st'); const za = list.every(n => x.t(n.text.en) === n.text.st);
  x.set('st-LS'); return za && x.get() === 'st-LS' && list.every(n => x.t(n.text.en) === Sesotho.text(n.text.st));
};
const pack = () => ({ words: { Home: 'Lehae' } });
let s = page(); vm.runInContext(js, s);
let x = vm.runInContext('I18n', s);
ok(vm.runInContext('ChurchHubNews', s).length === list.length && vm.runInContext('ChurchHubNews[0].text', s) === list[0].text.en, 'the list is there, with the English as its text');
ok(reaches(x), 'Afrikaans, isiZulu and isiXhosa');
x.set('st-LS'); x.add('st', pack());   // Sesotho (Lesotho) chosen, and st.js arrives after js/news.js
ok(sesotho(x) && (x.set('st'), x.t('Home') === 'Lehae'), 'Sesotho, both spellings, when its file arrives after js/news.js');
s = page(); x = vm.runInContext('I18n', s);
x.set('st-LS'); x.add('st', pack()); vm.runInContext(js, s);   // … and when it was there first
ok(sesotho(x) && (x.set('st'), x.t('Home') === 'Lehae'), 'Sesotho, both spellings, when its file was there first');

if (fails) { console.log('\n' + fails + ' new-lines test(s) FAILED'); process.exit(1); }
console.log('\nAll new-lines tests passed');
