/* Church & Trellis – makes the website that is published: the version number and every file's fingerprint.
 *
 * The repository holds neither (so two pull requests never clash over them): index.html lists plain file names, js/version.js the
 * release number, js/file-versions.js an empty table and js/news.js an empty What's new list, and the app runs from those files
 * as they are, with no build step.
 * GitHub runs this after every merge (.github/workflows/publish.yml, "Publish the app"; docs/PUBLISHING.md):
 *
 *   node tools/publish-site.js <out> --live <site address> --commit <sha>    make the site in the new folder <out>
 *   node tools/publish-site.js --check <out> --live <site address>           check it before it goes to GitHub Pages
 *   node tools/publish-site.js --wait <version> --live <site address>        wait until the website shows it (up to 3 minutes)
 *
 * THE FINGERPRINT: every script and style index.html loads gets ?v=<the first 10 characters of its SHA-256>. A file that hasn't
 * changed keeps its code, so phones keep the copy they have; a changed file gets a new code and is downloaded again. The language
 * files (js/lang/*.js) are loaded later, so their codes go in js/file-versions.js, which js/i18n.js reads.
 * WHAT'S NEW: js/news.js is written from the small files in news/ (one per line, with its words in five languages), those
 * dated within the last 15 days.
 * THE VERSION: always higher than the one on the live site, whatever is published and in whatever order (nextVersion below), so
 * every phone is offered it – unless nothing the app loads has changed: then the live version stays, and nobody is asked to update.
 *
 * The rules are pure functions, tested by node tests/versions.test.js. No packages needed.
 */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const SKIP = ['.git', '.github', 'node_modules'];   // the rest of the repository is served as it is, as it always was
// Names that start with a dot are not published, except this folder: .well-known/assetlinks.json is how the website vouches for the
// Android app (docs/ANDROID.md). publish.yml tells GitHub's upload step to take hidden files, so they are left out here instead.
const DOT_KEPT = '.well-known', LINK = '.well-known/assetlinks.json';
const VERSION = 'js/version.js', LANGS = 'js/file-versions.js', NEWS = 'js/news.js';
const NEWS_KEPT = 15;   // days of What's new that are published (Home shows 14; a phone may be a day behind South Africa)
const sleep = ms => new Promise(r => setTimeout(r, ms));
const read = (dir, rel) => fs.readFileSync(path.join(dir, rel), 'utf8');
const plain = text => text.replace(/\r\n/g, '\n');   // Windows line endings made plain

/* ---------- fingerprints ---------- */
/** A file's fingerprint. Text files are read with plain line endings, so a checkout on Windows gives the same ones as GitHub. */
function code(dir, rel) {
  let data = fs.readFileSync(path.join(dir, rel));
  if (/\.(js|css|html|json|webmanifest|svg)$/.test(rel)) data = Buffer.from(plain(data.toString('utf8')), 'utf8');
  return crypto.createHash('sha256').update(data).digest('hex').slice(0, 10);
}
/** Go through the files of our own that index.html loads (scripts, styles and the browser tab's icon): fn(path, fingerprint or '')
 *  gives the fingerprint to write ('' = none). Everything else in the page stays exactly as it is. */
function eachFile(html, fn) {
  return html.replace(/<(?:script|link)\b[^>]*>/g, tag => tag.replace(/(\s(?:src|href)=")([^"?#:]+)(?:\?v=([^"]*))?"/, (all, pre, rel, v) => {
    if (rel.startsWith('//') || !(/\.(js|css)$/.test(rel) || /\srel="icon"/.test(tag))) return all;
    const now = fn(rel, v || '');
    return pre + rel + (now ? '?v=' + now : '') + '"';
  }));
}
/** Those files, in order: [{ file, v }] (v is '' without a fingerprint). */
function files(html) { const out = []; eachFile(html, (file, v) => { out.push({ file, v }); return v; }); return out; }
/** index.html without any fingerprint, as the repository keeps it. */
function bareHtml(html) { return eachFile(html, () => ''); }
/** index.html as it is published: each file with ?v=<its fingerprint>, made from the files in dir. */
function stampedHtml(html, dir) {
  return eachFile(html, rel => {
    if (!fs.existsSync(path.join(dir, rel))) throw new Error('index.html loads ' + rel + ', but there is no such file.');
    return code(dir, rel);
  });
}
/** js/file-versions.js as it is published. The words must stay exactly these: its own fingerprint then changes only when a
 *  language file does (phones already have it with this text, from when tools/stamp-files.js wrote it). */
function fileVersions(dir) {
  const langs = fs.readdirSync(path.join(dir, 'js/lang')).filter(f => /\.js$/.test(f)).sort();
  const lines = langs.map(f => "  'js/lang/" + f + "': '" + code(dir, 'js/lang/' + f) + "'");
  return '/* Made by tools/stamp-files.js – don\'t edit by hand. The language files\' fingerprints (see that file): a language\n' +
    ' * file is downloaded again only when its contents change. */\nvar ChurchHubFiles = {\n' + lines.join(',\n') + '\n};\n';
}

/* ---------- What's new ---------- */
/** The lines of news/*.json dated within the 15 days up to today ('YYYY-MM-DD'), newest first; within one day by file name
 *  (name.json before name-2.json, -9 before -10). A line dated ahead is kept too: Home shows it from its day. */
function newsList(root, today) {
  const dir = path.join(root, 'news'), from = new Date(Date.parse(today) - (NEWS_KEPT - 1) * 86400000).toISOString().slice(0, 10);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(f => /\.json$/.test(f)).map(f => {
    try { return { name: f.slice(0, -5), line: JSON.parse(read(dir, f)) }; } catch (e) { throw new Error('news/' + f + ' can’t be read: ' + e.message); }
  }).filter(x => x.line.date >= from)
    .sort((a, b) => b.line.date.localeCompare(a.line.date) || a.name.localeCompare(b.name, 'en', { numeric: true }))
    .map(x => x.line);
}
/** js/news.js as it is published: the list for js/tips.js, then the words – Afrikaans, isiZulu and isiXhosa as rows,
 *  Sesotho added to js/lang/st.js's (which also gives Sesotho (Lesotho) its own). */
function newsJs(list) {
  const lines = list.map(n => '\n  ' + JSON.stringify({ date: n.date, who: n.who, not: n.not, app: n.app, btn: n.btn, text: n.text.en }));
  return '/* Made by tools/publish-site.js from news/*.json – don\'t edit. What\'s new on Home, the last ' + NEWS_KEPT + ' days. */\n' +
    'var ChurchHubNews = [' + lines.join(',') + (lines.length ? '\n' : '') + '];\n' +
    'I18n.rows(' + JSON.stringify(list.map(n => [n.text.en, n.text.af, n.text.zu, n.text.xh])) + ');\n' +
    'I18n.addWords(\'st\', ' + JSON.stringify(Object.fromEntries(list.map(n => [n.text.en, n.text.st]))) + ');\n';
}

/* ---------- the version ---------- */
/** "0.163.2" from the text of js/version.js, or '' when it has no version of three numbers. */
function versionOf(src) { return (/version:\s*'(\d+\.\d+\.\d+)'/.exec(src || '') || [])[1] || ''; }
/** The date from the text of js/version.js, or ''. */
function dateOf(src) { return (/date:\s*'(\d{4}-\d\d-\d\d)'/.exec(src || '') || [])[1] || ''; }
/** Above 0 when version a is newer than b, 0 when they are the same. */
function compare(a, b) {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}
function minor(v) { return v.split('.').slice(0, 2).join('.'); }
/** The version to publish. repo: the repository's; live: the live site's ('' = there is no site yet).
 *  A new release (first two numbers higher than the live site's) starts at .0; everything else is the live version's third number
 *  plus one – also an older commit published again after a release, so going back is offered to every phone too. */
function nextVersion(repo, live) {
  if (!live) return repo;
  if (compare(minor(repo) + '.0', minor(live) + '.0') > 0) return minor(repo) + '.0';
  const n = live.split('.').map(Number);
  return n[0] + '.' + n[1] + '.' + (n[2] + 1);
}
/** The date (YYYY-MM-DD) and time (HH:MM) in South African time (UTC+2 all year – no daylight saving). */
function sastNow(now) {
  const t = new Date((now || Date.now()) + 2 * 3600 * 1000).toISOString();
  return { date: t.slice(0, 10), time: t.slice(11, 16) };
}
/** js/version.js as it is published: its version, date and time, and which commit it was made from (About shows it). */
function stampedVersion(src, version, commit, now) {
  const n = sastNow(now), build = commit.slice(0, 7);
  const out = plain(src).replace(/^ *buil[dt]:.*\n/gm, '')
    .replace(/(version:\s*')\d+\.\d+\.\d+'/, '$1' + version + "'").replace(/(date:\s*')[^']*'/, '$1' + n.date + "'")
    .replace(/^( *)time:\s*'[^']*',?$/m, "$1time: '" + n.time + "',\n$1built: true,\n$1build: '" + build + "',");
  if (versionOf(out) !== version || !out.includes("date: '" + n.date + "'") || !out.includes("time: '" + n.time + "'") || !out.includes("build: '" + build + "'"))
    throw new Error('js/version.js has lost its layout: it needs version, date and time, each on a line of its own.');
  return out;
}

/* ---------- making the site ---------- */
/** Copy what the site serves: the whole repository except SKIP (and the new folder itself, when it is inside). */
function copySite(root, out) {
  if (fs.existsSync(out) && fs.readdirSync(out).length) throw new Error('The folder ' + out + ' already has something in it. Give a new folder, or delete this one first.');
  const skip = path.resolve(out);
  (function copy(from, to) {
    fs.mkdirSync(to, { recursive: true });
    fs.readdirSync(from, { withFileTypes: true }).forEach(e => {
      const a = path.join(from, e.name), b = path.join(to, e.name);
      if (SKIP.includes(e.name) || (e.name[0] === '.' && e.name !== DOT_KEPT) || path.resolve(a) === skip) return;
      if (e.isDirectory()) copy(a, b); else fs.copyFileSync(a, b);
    });
  })(root, out);
}
/** Is the page the same as the live one, apart from the js/version.js line? Then nothing the app loads has changed. */
function samePage(html, live) {
  const bare = h => eachFile(plain(h), (rel, v) => rel === VERSION ? '' : v);
  return !!live && bare(html) === bare(live);
}
/** Make the site in out from the repository in root. live: { version, html }, the texts of the live js/version.js and index.html
 *  (null = not there). Returns { version, changed }: changed is false when there is nothing to update. */
function makeSite(o) {
  const live = o.live || {}, liveV = versionOf(live.version), put = (rel, text) => fs.writeFileSync(path.join(o.out, rel), text);
  copySite(o.root, o.out);
  const src = read(o.root, VERSION), repoV = versionOf(src), page = read(o.root, 'index.html');
  const today = sastNow(o.now).date, news = day => put(NEWS, newsJs(newsList(o.root, day)));
  if (!repoV) throw new Error('js/version.js has no version of three numbers.');
  put(LANGS, fileVersions(o.out));   // first: it is itself one of the files index.html loads
  if (liveV && minor(liveV) === minor(repoV)) {
    put(VERSION, live.version);
    news(dateOf(live.version) || today);   // as it was then: a What's new line that has only grown old is no reason to update
    const html = stampedHtml(page, o.out);
    if (samePage(html, live.html)) { put('index.html', html); return { version: liveV, changed: false }; }
  }
  const version = nextVersion(repoV, liveV);
  put(VERSION, stampedVersion(src, version, o.commit, o.now));
  news(today);
  put('index.html', stampedHtml(page, o.out));
  return { version: version, changed: true };
}
/** What is wrong with the site in out, in plain words ([] = nothing): the last look before it is published. */
function checkSite(o) {
  const wrong = [], live = o.live || {}, liveV = versionOf(live.version), html = read(o.out, 'index.html'), repo = read(o.root, 'index.html');
  files(html).forEach(f => {
    if (!fs.existsSync(path.join(o.out, f.file))) wrong.push('index.html loads ' + f.file + ', which is missing');
    else if (f.v !== code(o.out, f.file)) wrong.push(f.file + (f.v ? ' has the wrong fingerprint in index.html' : ' has no fingerprint in index.html'));
  });
  const count = h => (h.match(/<(script|link)\b/g) || []).length;
  if (count(html) !== count(repo)) wrong.push('index.html has ' + count(html) + ' <script> and <link> lines, but the repository’s has ' + count(repo));
  else if (bareHtml(html) !== bareHtml(repo)) wrong.push('index.html differs from the repository’s in more than its fingerprints');
  if (fs.existsSync(path.join(o.root, LINK)) && (!fs.existsSync(path.join(o.out, LINK)) || read(o.out, LINK) !== read(o.root, LINK)))
    wrong.push(LINK + ' (the Android app’s link with the website) is missing or changed');
  const table = read(o.out, LANGS);
  fs.readdirSync(path.join(o.root, 'js/lang')).filter(f => /\.js$/.test(f)).forEach(f => {
    if (!fs.existsSync(path.join(o.out, 'js/lang', f))) wrong.push('js/lang/' + f + ' is missing');
    else if (!table.includes("'js/lang/" + f + "': '" + code(o.out, 'js/lang/' + f) + "'")) wrong.push('js/file-versions.js does not have js/lang/' + f + ' with its fingerprint');
  });
  const text = read(o.out, VERSION), v = versionOf(text), day = dateOf(text);
  if (day && (!fs.existsSync(path.join(o.out, NEWS)) || read(o.out, NEWS) !== newsJs(newsList(o.root, day))))
    wrong.push('js/news.js does not hold the What’s new files of the ' + NEWS_KEPT + ' days up to ' + day);
  if (!v) wrong.push('js/version.js has no version of three numbers');
  else if (liveV && compare(v, liveV) < 0) wrong.push('version ' + v + ' is lower than the live site’s ' + liveV);
  else if (v === liveV && !(text === live.version && samePage(html, live.html))) wrong.push('version ' + v + ' is already on the live site, with other files');
  return wrong;
}

/* ---------- the live site ---------- */
/** A file of the live site, asked for afresh. null when there is no such file; an error when the site can't be read (three tries:
 *  only "not found" every time counts as "not there"). good(text) says whether the answer is the file at all. */
async function readLive(site, rel, good, pause) {
  let missing = 0, why = '';
  for (let n = 1; n <= 3; n++) {
    if (n > 1) await sleep(pause === undefined ? 3000 : pause);
    try {
      const r = await fetch(site + '/' + rel + '?t=' + Date.now(), { cache: 'no-store', signal: AbortSignal.timeout(20000) });
      const text = await r.text();
      if (r.ok && (!good || good(text))) return text;
      if (r.status === 404) missing++; else why = r.ok ? 'the answer is not ' + rel : 'it answered ' + r.status;
    } catch (e) { why = (e.cause && e.cause.code) || e.message; }
  }
  if (missing === 3) return null;
  throw new Error('The live site can’t be read (' + site + '/' + rel + ': ' + (why || 'sometimes not found') + '). Nothing was published, because the next version ' +
    'number depends on it. Try again in a few minutes: Re-run all jobs.');
}
/** The live js/version.js and index.html ({ version: null } when there is no site yet). */
async function readSite(site, pause) {
  const version = await readLive(site, VERSION, t => !!versionOf(t), pause);
  return { version: version, html: version === null ? null : await readLive(site, 'index.html', null, pause) };
}
/** Wait until the live site shows this version. */
async function waitFor(site, version, ms, pause) {
  for (const end = Date.now() + ms; ;) {
    const now = await fetch(site + '/' + VERSION + '?t=' + Date.now(), { cache: 'no-store', signal: AbortSignal.timeout(20000) })
      .then(r => r.ok ? r.text() : '').then(versionOf).catch(() => '');
    if (now === version) return;
    if (Date.now() + pause > end) throw new Error('GitHub took the files, but ' + site + ' still shows ' + (now ? 'version ' + now : 'no version') + ', not ' + version +
      '. Open the app → About in a few minutes: if it shows ' + version + ', all is well. If not, press Re-run all jobs.');
    await sleep(pause);
  }
}

/* ---------- the command line ---------- */
async function main(args) {
  const opt = {}, rest = [];
  for (let i = 0; i < args.length; i++) { if (/^--(live|commit|check|wait)$/.test(args[i])) opt[args[i].slice(2)] = args[++i] || ''; else rest.push(args[i]); }
  const site = (opt.live || '').replace(/\/+$/, '');
  if (!/^https?:\/\/[^/]/.test(site)) throw new Error('Give the site’s address: --live https://…');
  if (opt.wait) { await waitFor(site, opt.wait, 180000, 5000); console.log(site + ' shows version ' + opt.wait + '.'); return; }
  if (opt.check) {
    const wrong = checkSite({ root: ROOT, out: opt.check, live: await readSite(site) });
    if (wrong.length) throw new Error('The site is not right, so it is not published: ' + wrong.join('; ') + '.');
    console.log('Checked: every file is there with its own fingerprint, and the version is right.');
    return;
  }
  if (rest.length !== 1) throw new Error('Give one new folder to make the site in: node tools/publish-site.js <out> --live <site address> --commit <sha>');
  if (!/^[0-9a-f]{7,64}$/.test(opt.commit || '')) throw new Error('Give the commit: --commit <sha>');
  const made = makeSite({ root: ROOT, out: rest[0], live: await readSite(site), commit: opt.commit });
  const line = made.changed ? 'Published version ' + made.version + ' (commit ' + opt.commit.slice(0, 7) + ')' : 'Nothing to update: still version ' + made.version;
  console.log('Made in ' + rest[0] + '. Once it is on the website: ' + line);
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, 'version=' + made.version + '\nline=' + line + '\n');
}
if (require.main === module) main(process.argv.slice(2)).catch(e => {
  console.log((process.env.GITHUB_ACTIONS ? '::error title=Publish the app::' : '✗ ') + e.message);
  process.exitCode = 1;
});
module.exports = { NEWS_KEPT, code, files, bareHtml, stampedHtml, fileVersions, newsList, newsJs, versionOf, compare, nextVersion, sastNow, stampedVersion, makeSite, checkSite, readLive, readSite, waitFor };
