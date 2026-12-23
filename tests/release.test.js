/* The weekly release (tools/release.js), with made-up files in a temporary folder – nothing in the repository is touched.
 * Run: node tests/release.test.js */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const R = require('../tools/release.js');
let fails = 0;
function ok(c, what) { if (!c) { fails++; console.log('  ✗ ' + what); } else console.log('  ✓ ' + what); }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'release-'));
const put = (root, rel, text) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), text); };
const at = (root, rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const there = (root, dir) => fs.readdirSync(path.join(root, dir)).sort().join();

const VERSION = "/* a comment about version, date: and time: */\nvar ChurchHubVersion = {\n  version: '0.163.0',\n  date: '2026-12-23',\n  time: '10:11',\n  repo: 'x/y'\n};\n";
const CHANGELOG = '# Changelog\n\nAbout this file.\n\n## Phase 1\n- old line\n';
const NOW = Date.parse('2026-12-31T22:30:00Z');   // 00:30 on 1 January in South Africa

/** A made-up repository. */
function repo(name) {
  const root = path.join(tmp, name);
  put(root, 'js/version.js', VERSION);
  put(root, 'docs/CHANGELOG.md', CHANGELOG);
  fs.mkdirSync(path.join(root, 'docs/changes'), { recursive: true });
  // News is published for 15 days up to the release day: 18 Dec is the first day still kept on 1 Jan
  ['2026-12-01-a', '2026-12-17-b', '2026-12-18-c', '2026-12-31-d'].forEach(n => put(root, 'news/' + n + '.json', JSON.stringify({ date: n.slice(0, 10) })));
  return root;
}

try {
  console.log('The version');
  const v = R.raisedVersion(VERSION, NOW);
  ok(v.version === '0.164.0' && v.date === '2027-01-01' && v.src.includes("version: '0.164.0'") && v.src.includes("date: '2027-01-01'") && v.src.includes("time: '00:30'"), 'the middle number goes up, with the date and time in South African time');
  ok(v.src.replace('0.164.0', '0.163.0').replace('2027-01-01', '2026-12-23').replace('00:30', '10:11') === VERSION, 'nothing else in js/version.js changes');
  ok(R.raisedVersion(VERSION.replace('0.163.0', '1.9.4'), NOW).version === '1.10.0', 'the third number starts again at 0');
  let threw = false; try { R.raisedVersion('var x;', NOW); } catch (e) { threw = true; }
  ok(threw, 'a js/version.js without a version is refused');

  console.log('A changes file');
  const parts = R.changeParts('- ✅ **One** (31 Dec 2026):\r\n  and more.\r\n\r\nRoadmap:\r\n- done: ⬜ A thing\r\n- add under Phase 1 – Foundation: ⬜ another,\r\n  wrapped\r\n');
  ok(parts.line === '- ✅ **One** (31 Dec 2026):\n  and more.', 'the changelog line, without the roadmap list');
  ok(parts.roadmap.join('|') === 'done: ⬜ A thing|add under Phase 1 – Foundation: ⬜ another, wrapped', 'each roadmap note on one line');
  ok(!R.changeParts('- ✅ **Two** (31 Dec 2026): x\n').roadmap.length, 'a file without a roadmap list');

  console.log('Nothing to release');
  const empty = repo('empty');
  ok(R.release(empty, NOW) === null && at(empty, 'js/version.js') === VERSION && at(empty, 'docs/CHANGELOG.md') === CHANGELOG && there(empty, 'news').split(',').length === 4, 'with docs/changes/ empty, nothing at all is changed');
  ok(/Nothing to release/.test(R.report(null)), 'and it says so');

  console.log('A release');
  const root = repo('full');
  put(root, 'docs/changes/2026-12-28-older.md', '- ✅ **Older** (28 Dec 2026): a.\n');
  put(root, 'docs/changes/2026-12-30-newer-2.md', '- ✅ **Newer two** (30 Dec 2026): b.\n\nRoadmap:\n- done: ⬜ The thing\n');
  put(root, 'docs/changes/2026-12-30-newer.md', '- ✅ **Newer** (30 Dec 2026): c.\n');
  const made = R.release(root, NOW), log = at(root, 'docs/CHANGELOG.md');
  ok(made.version === '0.164.0' && at(root, 'js/version.js').includes("'0.164.0'"), 'js/version.js is raised');
  ok(log === '# Changelog\n\nAbout this file.\n\n## Release 0.164 – 1 Jan 2027\n- ✅ **Newer** (30 Dec 2026): c.\n- ✅ **Newer two** (30 Dec 2026): b.\n- ✅ **Older** (28 Dec 2026): a.\n\n## Phase 1\n- old line\n', 'the lines are under a new heading above the older sections, newest first');
  ok(there(root, 'docs/changes') === '', 'the changes files are deleted');
  ok(there(root, 'news') === '2026-12-18-c.json,2026-12-31-d.json' && made.news.join() === '2026-12-01-a.json,2026-12-17-b.json', 'news files too old to be published are deleted, the others kept');
  ok(made.roadmap.length === 1 && made.roadmap[0].note === 'done: ⬜ The thing' && made.roadmap[0].file === '2026-12-30-newer-2.md', 'the roadmap notes are handed back');
  const said = R.report(made);
  ok(said.includes('done: ⬜ The thing') && made.lines.every(l => said.includes(l)) && said.includes('reviewed-for 0.164'), 'and printed with the reading list');
  ok(R.release(root, NOW) === null, 'running it again changes nothing');

  console.log('A broken file');
  const broken = repo('broken');
  put(broken, 'docs/changes/2026-12-30-x.md', '- ✅ **X** (30 Dec 2026): x.\n');
  put(broken, 'news/2026-12-30-x.json', '{');
  threw = false; try { R.release(broken, NOW); } catch (e) { threw = true; }
  ok(threw && at(broken, 'js/version.js') === VERSION && at(broken, 'docs/CHANGELOG.md') === CHANGELOG && there(broken, 'docs/changes') === '2026-12-30-x.md', 'stops before anything is changed');
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }

if (fails) { console.log('\n' + fails + ' release test(s) FAILED'); process.exit(1); }
console.log('\nAll release tests passed');
