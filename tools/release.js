/* Church & Trellis – the weekly release: the chores that are done once a week, in one pull request, so they cannot clash with
 * themselves (CLAUDE.md, "The weekly release"; the owner's prompt is in docs/RELEASING.md).
 *
 *   node tools/release.js
 *
 * It raises the middle number in js/version.js (third number 0, today's date and time in South African time), moves the changelog
 * lines in docs/changes/ into docs/CHANGELOG.md under a heading for this release, deletes those files and the old What's new files
 * in news/, and prints the roadmap notes and a reading list for the session to act on. It changes nothing else: the session applies
 * the roadmap notes, updates the brochures, slides and setup tool, and sets their reviewed-for marks after reading them.
 * With nothing in docs/changes/ it changes nothing at all. No packages needed. Tested by node tests/release.test.js.
 */
'use strict';
const fs = require('fs'), path = require('path');
const P = require('./publish-site.js');
const ROOT = path.join(__dirname, '..');
const VERSION = 'js/version.js', CHANGELOG = 'docs/CHANGELOG.md', CHANGES = 'docs/changes', NEWS = 'news';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const plain = text => text.replace(/\r\n/g, '\n');
const read = (root, rel) => plain(fs.readFileSync(path.join(root, rel), 'utf8'));
const list = (root, dir, ext) => fs.existsSync(path.join(root, dir)) ? fs.readdirSync(path.join(root, dir)).filter(f => f.endsWith(ext)) : [];

/** js/version.js with the middle number one higher, the third 0, and the date and time (South African) of `now`. */
function raisedVersion(src, now) {
  const was = P.versionOf(src);
  if (!was) throw new Error(VERSION + ' has no version of three numbers.');
  const n = was.split('.').map(Number), version = n[0] + '.' + (n[1] + 1) + '.0', t = P.sastNow(now);
  const out = plain(src).replace(/(version:\s*')\d+\.\d+\.\d+'/, '$1' + version + "'")
    .replace(/(date:\s*')[^']*'/, '$1' + t.date + "'").replace(/(\btime:\s*')[^']*'/, '$1' + t.time + "'");
  if (!out.includes("date: '" + t.date + "'") || !out.includes("time: '" + t.time + "'")) throw new Error(VERSION + ' needs a date and a time, each on a line of its own.');
  return { src: out, version: version, date: t.date };
}

/** A docs/changes file in its two parts: the changelog line, and the notes under "Roadmap:" (a wrapped note made one line). */
function changeParts(text) {
  const lines = plain(text).split('\n'), at = lines.findIndex(l => l.trim() === 'Roadmap:');
  const notes = [];
  (at < 0 ? [] : lines.slice(at + 1)).forEach(l => {
    if (!l.trim()) return;
    if (/^\s/.test(l) && notes.length) notes[notes.length - 1] += ' ' + l.trim();
    else notes.push(l.replace(/^- /, '').trim());
  });
  return { line: lines.slice(0, at < 0 ? lines.length : at).join('\n').trim(), roadmap: notes };
}

/** The changes files, newest first (by the date their name starts with; within a day by name). */
function changeFiles(root) {
  return list(root, CHANGES, '.md')
    .sort((a, b) => b.slice(0, 10).localeCompare(a.slice(0, 10)) || a.slice(0, -3).localeCompare(b.slice(0, -3), 'en', { numeric: true }))
    .map(f => Object.assign({ name: f }, changeParts(read(root, CHANGES + '/' + f))));
}

/** "2026-12-31" as "31 Dec 2026". */
function longDate(day) { const [y, m, d] = day.split('-').map(Number); return d + ' ' + MONTHS[m - 1] + ' ' + y; }

/** The changelog with a new "## Release …" section above all the older sections. */
function withRelease(changelog, version, day, lines) {
  const text = plain(changelog), at = text.search(/^## /m);
  const section = '## Release ' + version.split('.').slice(0, 2).join('.') + ' – ' + longDate(day) + '\n' + lines.join('\n') + '\n';
  if (at < 0) return text.replace(/\n*$/, '\n\n') + section;
  return text.slice(0, at) + section + '\n' + text.slice(at);
}

/** The news files too old to be published any more (tools/publish-site.js publishes the last P.NEWS_KEPT days). */
function oldNews(root, day) {
  const from = new Date(Date.parse(day) - (P.NEWS_KEPT - 1) * 86400000).toISOString().slice(0, 10);
  return list(root, NEWS, '.json').filter(f => {
    const date = JSON.parse(read(root, NEWS + '/' + f)).date;
    return typeof date === 'string' && date < from;
  }).sort();
}

/** Do the release in the repository at root. null when there is nothing to release (then nothing is changed). */
function release(root, now) {
  const files = changeFiles(root);
  if (!files.length) return null;
  // Everything is worked out before anything is written, so that a broken file leaves the repository as it was
  const next = raisedVersion(read(root, VERSION), now), old = oldNews(root, next.date);
  const changelog = withRelease(read(root, CHANGELOG), next.version, next.date, files.map(f => f.line));
  fs.writeFileSync(path.join(root, VERSION), next.src);
  fs.writeFileSync(path.join(root, CHANGELOG), changelog);
  files.forEach(f => fs.unlinkSync(path.join(root, CHANGES, f.name)));
  old.forEach(f => fs.unlinkSync(path.join(root, NEWS, f)));
  return {
    version: next.version, date: next.date, lines: files.map(f => f.line), news: old,
    roadmap: files.flatMap(f => f.roadmap.map(note => ({ file: f.name, note: note })))
  };
}

/** What the session is told, as text. */
function report(made) {
  if (!made) return 'Nothing to release: ' + CHANGES + '/ is empty. Nothing was changed.';
  const two = made.version.split('.').slice(0, 2).join('.');
  return ['Release ' + two + ' (' + longDate(made.date) + '): js/version.js is now ' + made.version + '. ' +
    made.lines.length + ' changelog line(s) moved to ' + CHANGELOG + '; ' + made.news.length + ' old What’s new file(s) deleted.',
    '', 'ROADMAP NOTES to apply by hand to docs/ROADMAP.md:',
    ...(made.roadmap.length ? made.roadmap.map(r => '- ' + r.note + '   [' + r.file + ']') : ['(none)']),
    '', 'READING LIST – this week’s changes (read the brochures, setup tool, slides and manual against these):',
    ...made.lines,
    '', 'Still yours to do: the roadmap notes, the updates, then reviewed-for ' + two + ' in brochure.html and site/setup.html.'].join('\n');
}

if (require.main === module) {
  try { console.log(report(release(ROOT))); }
  catch (e) { console.log('✗ ' + e.message); process.exitCode = 1; }
}
module.exports = { raisedVersion, changeParts, changeFiles, longDate, withRelease, oldNews, release, report };
