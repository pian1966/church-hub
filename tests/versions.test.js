/* The version and the fingerprints (?v=3f9a0c1b2e after every file in index.html, made from its contents, so that a release makes
 * browsers and phones fetch again only the files that changed – less data for people paying for every megabyte).
 * The repository holds neither: they are made when the site is published (tools/publish-site.js, .github/workflows/publish.yml).
 * Checked here: that the repository stays that way, that index.html loads every file, and that publishing makes the right site.
 * Run: node tests/versions.test.js */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const { execFile } = require('child_process');
const root = path.join(__dirname, '..'), P = require('../tools/publish-site.js');
const vs = fs.readFileSync(path.join(root, 'js/version.js'), 'utf8'), html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const v = (/version:\s*'(\d+\.\d+\.\d+)'/.exec(vs) || [])[1], d = (/date:\s*'(\d{4}-\d\d-\d\d)'/.exec(vs) || [])[1];
let fails = 0;
function ok(c, what) { if (!c) { fails++; console.log('  ✗ ' + what); } else console.log('  ✓ ' + what); }

console.log('The repository:');
const tm = (/time:\s*'(\d\d:\d\d)'/.exec(vs) || [])[1];
ok(!!v && !!d && !!tm && +tm.slice(0, 2) < 24 && +tm.slice(3) < 60, 'js/version.js has a version (' + v + '), a date (' + d + ') and a time (' + tm + ', South African time)');
ok(/\.0$/.test(v || ''), 'its third number is 0' + (/\.0$/.test(v || '') ? '' : ' – it is ' + v + '. Take main’s js/version.js: the third number is set when the site is published'));
const tags = [...html.matchAll(/(?:src|href)="([^"?]+\.(?:js|css))(\?[^"]*)?"/g)].filter(m => !/^https?:/.test(m[1]));
ok(tags.length > 40, 'found the files index.html loads (' + tags.length + ')');
const byHand = [...html.matchAll(/(?:src|href)="([^":?]+)\?v=/g)].map(m => m[1]);
ok(!byHand.length, 'index.html has no ?v= on its own files' + (byHand.length ? ' – don’t stamp by hand: the fingerprints are made when the site is published. Take the ?v=… off: ' + byHand.join(', ') : ''));
// Every app file in js/, js/people/, js/visits/, js/i18n/ and css/ must be loaded by index.html. A merge that takes only one side of a
// conflict in index.html drops the other side's new files, and that feature quietly disappears from the app.
// (js/lang/ files are loaded one at a time by js/i18n.js, through js/file-versions.js, so they are not listed.)
const loaded = new Set(tags.map(m => m[1]));
const appFiles = ['js', 'js/people', 'js/visits', 'js/i18n', 'css'].flatMap(dir => fs.readdirSync(path.join(root, dir))
  .filter(f => /\.(js|css)$/.test(f)).map(f => dir + '/' + f));
const notLoaded = appFiles.filter(f => !loaded.has(f));
ok(!notLoaded.length, 'index.html loads every file in js/, js/people/, js/visits/, js/i18n/ and css/' + (notLoaded.length ? ' – missing: ' +
  notLoaded.join(', ') + '. If a merge dropped them, put their <script>/<link> lines back (keep both sides of a conflict)' : ''));
ok(/src="js\/file-versions\.js"[^]*src="js\/i18n\.js"/.test(html), 'index.html loads js/file-versions.js before js/i18n.js');
const fv = fs.readFileSync(path.join(root, 'js/file-versions.js'), 'utf8'), table = src => new Function(src + '; return ChurchHubFiles;')();
ok(/^var ChurchHubFiles = \{\};$/m.test(fv) && !Object.keys(table(fv)).length, 'js/file-versions.js is the empty table' +
  (Object.keys(table(fv)).length ? ' – take main’s: it is filled in when the site is published' : ''));
// The brochures (brochure.html, opened from About) are read again whenever a feature is added (the middle number goes up).
const bro = fs.readFileSync(path.join(root, 'brochure.html'), 'utf8'), rv = (/name="reviewed-for" content="(\d+\.\d+)"/.exec(bro) || [])[1];
ok(rv === (v || '').split('.').slice(0, 2).join('.'), 'brochure.html was checked for version ' + (v || '').split('.').slice(0, 2).join('.') +
  (rv === (v || '').split('.').slice(0, 2).join('.') ? '' : ' – it says ' + rv + '. Read all three brochures, add what this version brings that members, other churches or administrators would notice, then change reviewed-for'));
// The setup tool (site/setup.html, with its list of everything a church can switch on in site/setup-kit.js) is read again the same way.
const su = fs.readFileSync(path.join(root, 'site/setup.html'), 'utf8'), sv = (/name="reviewed-for" content="(\d+\.\d+)"/.exec(su) || [])[1];
ok(sv === (v || '').split('.').slice(0, 2).join('.'), 'the setup tool was checked for version ' + (v || '').split('.').slice(0, 2).join('.') +
  (sv === (v || '').split('.').slice(0, 2).join('.') ? '' : ' – it says ' + sv + '. Add what this version brings to site/setup-kit.js (a Grow item with its `since`, a changed step, or a Coming item moved up), then change reviewed-for in site/setup.html'));
// What's new on Home (js/tips.js) is kept up to date the same way: each new feature adds its news, then NEWS_FOR follows.
const mm = (v || '').split('.').slice(0, 2).join('.'), nf = (/var NEWS_FOR = '(\d+\.\d+)'/.exec(fs.readFileSync(path.join(root, 'js/tips.js'), 'utf8')) || [])[1];
ok(nf === mm, 'What’s new (js/tips.js) was brought up to date for version ' + mm +
  (nf === mm ? '' : ' – it says ' + nf + '. Add a line to NEWS for what this version brings (for the people it concerns, translated like the others), then change NEWS_FOR'));

/* ---------- publishing (tools/publish-site.js), into a temporary folder, with a made-up live site ---------- */
async function publishing() {
  console.log('Publishing:');
  // The four version cases
  ok(P.nextVersion('0.163.0', '0.162.7') === '0.163.0' && P.nextVersion('1.0.0', '0.200.3') === '1.0.0' && P.nextVersion('0.164.2', '0.163.9') === '0.164.0', 'a new release: its own first two numbers, starting at .0');
  ok(P.nextVersion('0.163.0', '0.163.0') === '0.163.1' && P.nextVersion('0.163.0', '0.163.9') === '0.163.10', 'the same release: one more than the live site');
  ok(P.nextVersion('0.163.0', '0.164.2') === '0.164.3' && P.nextVersion('0.99.0', '1.0.0') === '1.0.1', 'an older commit after a new release: still one more than the live site');
  ok(P.nextVersion('0.163.0', '') === '0.163.0', 'no live site yet: the repository’s version as it is');

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'publish-')), dir = n => path.join(tmp, n), at = (o, f) => fs.readFileSync(path.join(o, f), 'utf8');
  const NOW = Date.parse('2026-12-31T22:30:00Z'), SHA = 'abc1234def5678900000000000000000000000ff', mm = v.split('.').slice(0, 2).join('.');
  const siteOf = o => ({ version: at(o, 'js/version.js'), html: at(o, 'index.html') }), run = (from, name, live) =>
    Object.assign(P.makeSite({ root: from, out: dir(name), live: live, commit: SHA, now: NOW }), { out: dir(name), wrong: P.checkSite({ root: from, out: dir(name), live: live }) });
  try {
    // The first publish of all
    const one = run(root, 'one', { version: null, html: null }), made = at(one.out, 'js/version.js');
    ok(one.changed && one.version === v && !one.wrong.length, 'the first publish passes its own check' + (one.wrong.length ? ' – ' + one.wrong.join('; ') : ''));
    const V = new Function(made + '; return ChurchHubVersion;')();
    ok(V.version === v && V.date === '2027-01-01' && V.time === '00:30' && V.built === true && V.build === 'abc1234' && V.developer && V.repo === 'pian1966/church-hub', 'js/version.js: the version, the date and time in South African time, built, and the commit');
    ok(/version:\s*'(\d+(?:\.\d+)*)'/.exec(made)[1] === v, 'About and the once-a-day check can still read it');
    const list = P.files(at(one.out, 'index.html'));
    ok(list.length === tags.length + 1 && list.every(f => f.v === P.code(one.out, f.file) && /^[0-9a-f]{10}$/.test(f.v)) && list.some(f => /favicon-48\.png$/.test(f.file)), 'every script, every style and the icon has its own fingerprint (' + list.length + ' files)');
    ok(P.bareHtml(at(one.out, 'index.html')) === html, 'index.html is otherwise exactly the repository’s, line for line');
    const langs = fs.readdirSync(path.join(root, 'js/lang')).filter(f => /\.js$/.test(f)).map(f => 'js/lang/' + f), codes = table(at(one.out, 'js/file-versions.js'));
    ok(langs.length > 20 && Object.keys(codes).length === langs.length && langs.every(f => codes[f] === P.code(one.out, f)), 'js/file-versions.js has every language file with its fingerprint');
    ok(['CNAME', 'sw.js', 'manifest.webmanifest', 'brochure.html', 'docs/help/me.md', 'docs/manual/manual.json', 'manual/index.html', 'site/setup.html', 'office.html', 'firestore.rules'].every(f => at(one.out, f) === fs.readFileSync(path.join(root, f), 'utf8')) &&
      !['.git', '.github', 'node_modules'].some(f => fs.existsSync(path.join(one.out, f))), 'the rest of the repository is there as it is, without .git, .github and node_modules');
    // A fingerprint must not change by itself: phones would download everything again
    fs.mkdirSync(dir('fp')); fs.writeFileSync(path.join(dir('fp'), 'a.js'), 'one\ntwo\n'); fs.writeFileSync(path.join(dir('fp'), 'b.js'), 'one\r\ntwo\r\n');
    ok(P.code(dir('fp'), 'a.js') === 'c3f9c8c283' && P.code(dir('fp'), 'b.js') === 'c3f9c8c283', 'a fingerprint is the first 10 characters of the SHA-256, with Windows line endings made plain');
    ok(P.stampedHtml('<script src="a.js?v=old"></script><script src="https://x.org/a.js"></script><link rel="manifest" href="m.json"><img src="p.png">', dir('fp')) ===
      '<script src="a.js?v=c3f9c8c283"></script><script src="https://x.org/a.js"></script><link rel="manifest" href="m.json"><img src="p.png">', 'files of other sites, the manifest and pictures are left as they are');

    // Nothing to update: only something the app doesn't load has changed (here: nothing at all)
    const same = run(root, 'same', siteOf(one.out));
    ok(!same.changed && same.version === v && !same.wrong.length && at(same.out, 'js/version.js') === made && at(same.out, 'index.html') === at(one.out, 'index.html'), 'nothing to update: the live version, date and time stay' + (same.wrong.length ? ' – ' + same.wrong.join('; ') : ''));

    // The next merge changes one file: a small stand-in for the repository, so that nothing here is touched
    const small = dir('small'); fs.mkdirSync(path.join(small, 'js/lang'), { recursive: true });
    const put = (f, t) => fs.writeFileSync(path.join(small, f), t);
    put('js/version.js', vs); put('js/file-versions.js', fv); put('js/a.js', 'a'); put('js/b.js', 'b'); put('js/lang/st.js', 'st'); put('readme.md', '1');
    put('index.html', '<link rel="stylesheet" href="js/b.css">\n<script src="js/file-versions.js"></script>\n<script src="js/version.js"></script>\n<script src="js/a.js"></script>\n<script src="js/b.js"></script>\n'); put('js/b.css', 'b');
    const v0 = run(small, 's0', { version: vs.replace(v, mm + '.4'), html: 'an older page' });
    ok(v0.changed && v0.version === mm + '.5' && !v0.wrong.length, 'a merge of the same release: ' + mm + '.4 on the site, so ' + mm + '.5');
    put('readme.md', '2'); const v1 = run(small, 's1', siteOf(v0.out));
    ok(!v1.changed && v1.version === mm + '.5' && at(v1.out, 'readme.md') === '2' && !v1.wrong.length, 'a document changed: it is published, and nobody is offered an update');
    put('js/a.js', 'a2'); const v2 = run(small, 's2', siteOf(v1.out)), ids = o => P.files(at(o, 'index.html')).map(f => f.file + f.v);
    ok(v2.changed && v2.version === mm + '.6' && !v2.wrong.length && ids(v2.out).filter(x => !ids(v1.out).includes(x)).map(x => x.slice(0, -10)).join() === 'js/version.js,js/a.js', 'one file changed: only that file and js/version.js get a new fingerprint');
    put('js/lang/st.js', 'st2'); const v3 = run(small, 's3', siteOf(v2.out));
    ok(v3.changed && v3.version === mm + '.7' && !v3.wrong.length && ids(v3.out).filter(x => !ids(v2.out).includes(x)).map(x => x.slice(0, -10)).join() === 'js/file-versions.js,js/version.js', 'a language file changed: its fingerprint is in js/file-versions.js, and the update is offered');
    put('js/lang/st.js', 'st'); const back = run(small, 's4', { version: at(v3.out, 'js/version.js').replace(mm + '.7', '9.1.2'), html: at(v3.out, 'index.html') });
    ok(back.changed && back.version === '9.1.3' && !back.wrong.length, 'going back to an earlier commit after a new release: a higher version than the live one (9.1.2, so 9.1.3)');

    // The check finds what is wrong
    const bad = (name, change, live) => { const r = run(small, name, live || { version: null, html: null }); change(r.out); return P.checkSite({ root: small, out: r.out, live: live || {} }).join('; '); };
    const edit = (f, a, b) => o => fs.writeFileSync(path.join(o, f), at(o, f).replace(a, b));
    ok(/js\/a\.js, which is missing/.test(bad('b1', o => fs.unlinkSync(path.join(o, 'js/a.js')))), 'the check: a missing file');
    ok(/js\/a\.js has the wrong fingerprint/.test(bad('b2', edit('js/a.js', 'a', 'x'))) && /js\/a\.js has no fingerprint/.test(bad('b3', edit('index.html', /a\.js\?v=\w+/, 'a.js'))), 'the check: a wrong or missing fingerprint');
    ok(/has 4 <script> and <link> lines, but the repository’s has 5/.test(bad('b4', edit('index.html', /<script src="js\/a.*\n/, ''))), 'the check: a line lost from index.html');
    ok(/does not have js\/lang\/st\.js/.test(bad('b5', edit('js/lang/st.js', 'st', 'xx'))), 'the check: a language file’s fingerprint');
    const L = { version: vs.replace(v, mm + '.4'), html: 'an older page' };
    ok(/is lower than/.test(bad('b6', edit('js/version.js', mm + '.5', mm + '.3'), L)) && /already on the live site, with other files/.test(bad('b7', edit('js/version.js', mm + '.5', mm + '.4'), L)) &&
      /no version of three numbers/.test(bad('b8', edit('js/version.js', mm + '.5', 'x'), L)), 'the check: a version that is lower, used twice or missing');
    let said = ''; put('index.html', at(small, 'index.html') + '<script src="js/gone.js"></script>'); try { run(small, 'b9', {}); } catch (e) { said = e.message; }
    ok(/js\/gone\.js, but there is no such file/.test(said), 'a line for a file that isn’t there stops the publish');
    said = ''; try { P.makeSite({ root: small, out: dir('one'), live: {}, commit: SHA }); } catch (e) { said = e.message; }
    ok(/already has something in it/.test(said), 'a folder with something in it is not overwritten');

    // The live site, and the whole command line, against a small web server on this computer
    let mode = 'ok', live = one.out, hits = 0;
    const srv = http.createServer((q, a) => {
      hits++; const f = path.join(live, q.url.split('?')[0]);
      if (mode === 'down' || (mode === 'shaky' && hits < 3)) { a.writeHead(503); return a.end(); }
      if (mode === 'none' || !fs.existsSync(f)) { a.writeHead(404); return a.end('not found'); }
      a.end(mode === 'other' ? '<html>Sign in to the wi-fi</html>' : fs.readFileSync(f));
    });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const site = 'http://127.0.0.1:' + srv.address().port, ask = m => { mode = m; hits = 0; return P.readSite(site, 5).then(x => x, e => e.message); };
    let got = await ask('ok'); ok(got.version === made && got.html === at(one.out, 'index.html'), 'reads the live js/version.js and index.html');
    got = await ask('shaky'); ok(got.version === made, 'tries three times');
    got = await ask('none'); ok(got.version === null && hits === 3, 'not found, three times: there is no live site yet');
    got = await ask('down'); ok(/can’t be read/.test(got) && hits === 3, 'can’t be reached: stops, and never guesses a version');
    got = await ask('other'); ok(/can’t be read/.test(got), 'an answer that isn’t js/version.js: stops too');
    mode = 'ok';
    const sum = dir('out.txt'), cli = (args, env) => new Promise(r => execFile(process.execPath, [path.join(root, 'tools/publish-site.js')].concat(args), { env: Object.assign({}, process.env, { GITHUB_OUTPUT: '', GITHUB_ACTIONS: '' }, env) },
      (e, so) => r({ code: e ? e.code : 0, text: so })));
    let c = await cli([dir('c1'), '--live', site + '/', '--commit', SHA], { GITHUB_OUTPUT: sum });
    ok(c.code === 0 && at(tmp, 'out.txt') === 'version=' + v + '\nline=Nothing to update: still version ' + v + '\n', 'the command line, with nothing to update: says so');
    fs.mkdirSync(dir('old/js'), { recursive: true }); fs.writeFileSync(dir('old/js/version.js'), vs.replace(v, '0.0.9')); fs.writeFileSync(dir('old/index.html'), 'old'); fs.unlinkSync(sum); live = dir('old');
    c = await cli([dir('c2'), '--live', site, '--commit', SHA], { GITHUB_OUTPUT: sum });
    ok(c.code === 0 && at(tmp, 'out.txt') === 'version=' + v + '\nline=Published version ' + v + ' (commit abc1234)\n', '…with a new version: says which, and the commit');
    c = await cli(['--check', dir('c2'), '--live', site]); ok(c.code === 0, '--check passes what was just made');
    fs.appendFileSync(path.join(dir('c2'), 'js/tips.js'), ' '); c = await cli(['--check', dir('c2'), '--live', site], { GITHUB_ACTIONS: 'true' });
    ok(c.code === 1 && /^::error .*js\/tips\.js has the wrong fingerprint/.test(c.text), '…and stops with a plain message when something is wrong');
    let shown = await P.waitFor(site, v, 40, 10).then(() => 'yes', e => e.message); ok(/still shows version 0\.0\.9, not /.test(shown), 'after publishing: says so when the site keeps showing the old version');
    setTimeout(() => { live = one.out; }, 40); shown = await P.waitFor(site, v, 5000, 10).then(() => 'yes', e => e.message); ok(shown === 'yes', '…and waits until it shows the new one');
    srv.close(); srv.closeAllConnections();
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
publishing().catch(e => ok(false, 'publishing: ' + (e.stack || e))).then(() => {
  if (fails) { console.log('\n' + fails + ' version test(s) FAILED'); process.exit(1); }
  console.log('\nAll version tests passed');
});
