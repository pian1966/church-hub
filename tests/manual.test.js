/* Church & Trellis – the manual (manual/, docs/manual/): is every page whole and true to the app?
 * Fails when: a screenshot a page shows is missing; a **bold** button, tab or menu name is not in the app's words; a page has no
 * "Checked against version x.y.z" line; or a page, link or picture is broken. The same bold names are then looked up on real screens by
 * tests/app/manual.js (the browser test), which also follows every tap in docs/manual/shots.json.
 * Each check is also tried against a deliberately broken copy, so we know it really fails.
 * Run: node tests/manual.test.js        (this is "manual:check"; it needs no browser)
 */
'use strict';
const fs = require('fs'), path = require('path');
const C = require('../manual/manual-core.js');
const ROOT = path.join(__dirname, '..'), DOCS = path.join(ROOT, 'docs', 'manual');
let fails = 0;
const ok = (c, what) => { if (!c) fails++; console.log((c ? '  ✓ ' : '  ✗ ') + what); };

/* ---------- what the app says (its own English words, always up to date: no screenshots to go stale) ---------- */
function appSource() {
  const out = [], walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(e => {
    const f = path.join(d, e.name);
    if (e.isDirectory()) { if (e.name !== 'lang') walk(f); } else if (/\.js$/.test(e.name)) out.push(fs.readFileSync(f, 'utf8'));
  });
  walk(path.join(ROOT, 'js'));
  return C.norm(out.join('\n').replace(/\\'/g, "'").replace(/\\"/g, '"'));
}

/* ---------- the checks, on any copy of the manual ---------- */
function check(m) {
  const out = [];
  C.problems(m.index).forEach(p => out.push('manual.json: ' + p));
  const known = {}; m.index.manuals.forEach(x => x.pages.forEach(p => { known[x.id + '/' + p.id] = 1; }));
  m.index.manuals.forEach(man => man.pages.forEach(pg => {
    const name = man.id + '/' + pg.file, md = m.read(name);
    if (md === null) { out.push(name + ': the page file is missing'); return; }
    const a = C.analyse(md);
    if (!a.title) out.push(name + ': no title (a first line that starts with # )');
    if (!a.checked) out.push(name + ': no "Checked against version x.y.z." line at the end');
    else if (cmp(a.checked, m.version) > 0) out.push(name + ': says it was checked against version ' + a.checked + ', which is newer than the app (' + m.version + ')');
    a.images.forEach(img => { if (!/^img\/[\w.-]+\.png$/.test(img)) out.push(name + ': picture "' + img + '" must be img/<name>.png'); else if (!m.imageOk(img.slice(4))) out.push(name + ': the screenshot ' + img + ' is missing (run: node tools/manual-shots.js)'); });
    a.bold.forEach(b => { if (!(b in m.sourceOnly) && !C.inSource(m.source, b)) out.push(name + ': **' + b + '** is not a name in the app (renamed? write the new name, and run node tools/manual-shots.js)'); });
    a.links.forEach(l => { const k = /^#\/([\w-]+\/[\w-]+)$/.exec(l); if (/^#/.test(l) && !(k && known[k[1]])) out.push(name + ': the link ' + l + ' goes to no page'); });
  }));
  Object.keys(m.sourceOnly).forEach(b => { if (!C.inSource(m.source, b)) out.push('shots.json sourceOnly: "' + b + '" is not a name in the app'); });
  return out;
}
function cmp(a, b) { a = a.split('.').map(Number); b = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; }

const index = JSON.parse(fs.readFileSync(path.join(DOCS, 'manual.json'), 'utf8')), spec = JSON.parse(fs.readFileSync(path.join(DOCS, 'shots.json'), 'utf8'));
const version = (/version:\s*'(\d+\.\d+\.\d+)'/.exec(fs.readFileSync(path.join(ROOT, 'js/version.js'), 'utf8')) || [])[1];
const real = {
  index, version, source: appSource(), sourceOnly: spec.sourceOnly || {},
  read: f => { try { return fs.readFileSync(path.join(DOCS, f), 'utf8'); } catch (e) { return null; } },
  imageOk: f => { try { return fs.statSync(path.join(DOCS, 'img', f)).size > 2000; } catch (e) { return false; } }
};

/* ---------- the real manual ---------- */
console.log('The manual:');
const problems = check(real);
ok(problems.length === 0, 'every page, picture, button name and version line is in order' + (problems.length ? '\n      ' + problems.join('\n      ') : ''));
ok(index.manuals.length === 2 && index.manuals.some(m => m.id === 'volunteer') && index.manuals.some(m => m.id === 'coordinator'), 'there are two manuals: Volunteer and Roster coordinator');
const files = fs.readdirSync(path.join(DOCS, 'img')).filter(f => /\.png$/.test(f)), listed = spec.shots.map(s => s.file);
ok(files.every(f => listed.includes(f)), 'every picture in docs/manual/img/ is one the robot takes (docs/manual/shots.json)' + (files.filter(f => !listed.includes(f)).length ? ' – not listed: ' + files.filter(f => !listed.includes(f)).join(', ') : ''));
ok(listed.every(f => files.includes(f)), 'every picture listed in shots.json exists' + (listed.filter(f => !files.includes(f)).length ? ' – missing: ' + listed.filter(f => !files.includes(f)).join(', ') : ''));
ok(spec.shots.every(s => /^[\w-]+$/.test(s.id) && /^[\w-]+\.png$/.test(s.file) && (s.who === 'signed-out' || spec.people[s.who || 'volunteer'])), 'every shot has an id, a file name and a person to sign in as');
const used = new Set(); index.manuals.forEach(m => m.pages.forEach(p => C.analyse(real.read(m.id + '/' + p.file)).images.forEach(i => used.add(i.slice(4)))));
ok(listed.every(f => used.has(f)), 'every picture the robot takes is used on a page' + (listed.filter(f => !used.has(f)).length ? ' – unused: ' + listed.filter(f => !used.has(f)).join(', ') : ''));
const day = new Date(spec.today);
ok(typeof spec.today === 'string' && !isNaN(day) && /^\d{4}-\d\d-\d\dT/.test(spec.today) && new Date(spec.today.slice(0, 10) + 'T12:00:00Z').getUTCDay() === 0, '"today" in shots.json is a real date and a Sunday (the demo volunteer\'s only turn is on "last Sunday", which is coming up only on that Sunday)');
Object.keys(real.sourceOnly).forEach(b => ok(String(real.sourceOnly[b]).length > 10, 'the name "' + b + '" is allowed without a screen, and says why'));

/* ---------- each check really fails (a deliberately broken copy) ---------- */
console.log('The checks catch mistakes:');
const page = real.read('volunteer/signing-in.md'), swap = (f, md, over) => Object.assign({}, real, over || {}, { read: n => n === 'volunteer/' + f ? md : real.read(n) });
const has = (m, re) => check(m).some(p => re.test(p));
ok(has(Object.assign({}, real, { imageOk: f => f !== 'signin.png' }), /screenshot img\/signin\.png is missing/), 'a missing screenshot fails');
ok(has(swap('signing-in.md', page.replace('**Sign in with Google**', '**Sign in with Googel**')), /\*\*Sign in with Googel\*\* is not a name in the app/), 'a button name that is not in the app fails');
ok(has(swap('signing-in.md', page.replace('**Email me a link**', '**Mail me a link**')), /\*\*Mail me a link\*\* is not a name in the app/), 'a name that is only part of another name fails (Mail me a link is not Email me a link)');
ok(has(swap('signing-in.md', page.replace(/^Checked against version.*$/m, '')), /no "Checked against version/), 'a page without its version line fails');
ok(has(swap('signing-in.md', page.replace(/^Checked against version.*$/m, 'Checked against version 99.0.0.')), /newer than the app/), 'a version line from the future fails');
ok(has(swap('signing-in.md', page + '\n[x](#/volunteer/nowhere)\n'), /goes to no page/), 'a link to no page fails');
ok(has(Object.assign({}, real, { read: n => n === 'volunteer/signing-in.md' ? null : real.read(n) }), /page file is missing/), 'a page file that is missing fails');

/* ---------- the rules the page uses ---------- */
console.log('The manual page:');
const h = C.render('# T\n\n<script>x</script> **Me** and *this*\n\n![cap](img/a.png)\n\n> A note', '../docs/manual/');
ok(!/<script>/.test(h) && /&lt;script&gt;/.test(h), 'a page is escaped before it is shown');
ok(/<strong class="ui">Me<\/strong>/.test(h) && /<em>this<\/em>/.test(h) && /src="\.\.\/docs\/manual\/img\/a\.png"/.test(h) && /<aside class="note">A note/.test(h), 'bold names, italics, pictures and notes are shown');
const pages = [{ manual: 'v', page: 'a', title: 'Signing in', text: 'Tap Sign in with Google.' }, { manual: 'c', page: 'b', title: 'Who does what', text: 'The roster coordinator makes rosters.' }];
ok(C.search(pages, 'roster')[0].page === 'b' && C.search(pages, 'sign goo')[0].page === 'a' && C.search(pages, 'zzz').length === 0 && C.search(pages, '').length === 0, 'search finds pages as you type, and says nothing for nothing');
ok(C.next(index, 'volunteer', 'who-to-ask') === null && C.next(index, 'volunteer', 'welcome').page === 'signing-in' && C.next({ manuals: [{ id: 'm', pages: [{ id: 'a' }, { id: 'b' }] }] }, 'm', 'a').page === 'b', '"Next page" goes to the next page, and stops at the last');
ok(C.oldest(['0.160.7', '0.159.2', '0.160.1']) === '0.159.2' && C.oldest([]) === '', 'the front page names the oldest version a page was checked against');
const html = fs.readFileSync(path.join(ROOT, 'manual', 'index.html'), 'utf8');
ok(['manual-core.js', 'manual.js', 'manual.css'].every(f => html.includes('"' + f + '"') && fs.existsSync(path.join(ROOT, 'manual', f))), 'manual/index.html loads its three files');
ok(/prefers-color-scheme: dark/.test(fs.readFileSync(path.join(ROOT, 'manual', 'manual.css'), 'utf8')), 'light and dark follow the phone');

/* ---------- where it is linked, and the rule that keeps it up to date ---------- */
console.log('Linked and kept up to date:');
ok(/manual\//.test(fs.readFileSync(path.join(ROOT, 'js', 'mod-help.js'), 'utf8')), 'Help links to the manual');
ok(/href="\.\.\/manual\/"/.test(fs.readFileSync(path.join(ROOT, 'site', 'index.html'), 'utf8')), 'the website footer links to the manual');
const claude = fs.readFileSync(path.join(ROOT, 'CLAUDE.md'), 'utf8');
ok(/no manual change/i.test(claude) && /node tools\/manual-shots\.js/.test(claude) && /tests\/manual\.test\.js/.test(claude), 'CLAUDE.md has the rule: change a screen or a button word, update the manual and its pictures, or say "no manual change"');
ok(/Manual/.test(fs.readFileSync(path.join(ROOT, '.github', 'pull_request_template.md'), 'utf8')), 'the pull request checklist has a Manual line');

console.log(fails ? '\n' + fails + ' check(s) FAILED' : '\nManual: all checks passed');
process.exit(fails ? 1 : 0);
