// Run: node tests/trial.test.js – the trial page (tools/trial/), every step against a stand-in for Google that lives in this file:
// nothing here goes to the internet. Proves that Google's permission (the token) goes only to Google's own addresses and is in no log line
// and no copied result, that only the project made in the visit can be touched, and that nothing in the app loads the page.
// Made-up addresses, keys and numbers only.
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const T = require('../tools/trial/trial.js');
let fails = 0;
const ok = (c, what) => { console.log((c ? '  ✓ ' : '  ✗ ') + what); if (!c) fails++; };

const TOKEN = 'ya29.made-up_TOKEN-for.the~test/0123456789', ODD = 'permission-that-looks-like-nothing-known', KEY = 'AIzaMADEUPkey0123456789_-abcdefghijklmn', NUMBER = '4150041', EMAIL = 'Trial.Person+one@example.com';
const JWT = 'eyJhbGciOiJub25lIn0.eyJlbWFpbCI6InRyaWFsIn0.c2lnbmF0dXJl', CLIENT = '123456789012-madeup.apps.googleusercontent.com', PASS = 'mailbox "pass" word';
const RULES = "rules_version = '2';\nservice cloud.firestore {\n  // é\n}\n";
const ALL = [TOKEN, ODD, KEY, NUMBER, EMAIL, EMAIL.toLowerCase(), encodeURIComponent(EMAIL.toLowerCase()), JWT, CLIENT, PASS, JSON.stringify(PASS).slice(1, -1), 'Trial.Person', 'Anna Example'];
const leaks = text => ALL.filter(x => text.includes(x));

/** A stand-in for Google. It says back everything it was given (token too), so that a leak would show. over(call) may answer instead. */
function google(over) {
  const calls = [], docs = {}, st = { idp: false, emails: 0, live: '', sets: 0, polls: {} };
  const give = (status, json) => Promise.resolve({ status, text: () => Promise.resolve(typeof json === 'string' ? json : JSON.stringify(json)) });
  const refuse = (status, code, message, details) => give(status, { error: { code: status, status: code, message, details } });
  const fetch = (url, x) => {
    const u = new URL(url), body = x.body ? JSON.parse(x.body) : null, c = { url, host: u.hostname, path: u.pathname, q: u.searchParams, method: x.method, headers: x.headers, body, x };
    calls.push(c);
    const special = over && over(c, { give, refuse, st, calls }); if (special) return special;
    const p = u.pathname, echo = { note: 'you sent ' + (x.headers.Authorization || 'nothing') + ' as ' + EMAIL + ' for project ' + NUMBER, email: EMAIL };
    const job = (name, response) => { st.polls[name] = { left: 1, response }; return give(200, Object.assign({ name }, echo)); };
    const m = /\/(operations\/.*)$/.exec(p);
    if (m && x.method === 'GET') { const o = st.polls[m[1]]; return o.left-- > 0 ? give(200, { name: m[1] }) : give(200, { name: m[1], done: true, response: o.response }); }
    if (p === '/v3/projects') return job('operations/cp.1', { name: 'projects/' + NUMBER, projectId: body.projectId, displayName: body.displayName });
    if (x.method === 'DELETE') return job('operations/dp.1', {});
    if (/services:batchEnable$/.test(p)) return job('operations/acat.p2-' + NUMBER + '-1', {});
    if (/:generateServiceIdentity$/.test(p)) return job('operations/si.1', { email: 'service-' + NUMBER + '@example.com' });
    if (/:addFirebase$/.test(p)) return job('operations/fb.1', {});
    if (/\/databases$/.test(p)) return job('operations/db.1', {});
    if (/\/rulesets$/.test(p)) { st.sets++; return give(200, { name: p.replace('/v1/', '') + '/' + (st.sets === 1 ? 'real' : 'set' + st.sets), source: body.source }); }
    if (/\/releases$/.test(p)) { if (st.live) return refuse(409, 'ALREADY_EXISTS', 'there is one'); st.live = body.rulesetName; return give(200, body); }
    if (/:getExecutable$/.test(p)) return give(200, { executable: Buffer.alloc(100).toString('base64'), rulesetName: st.live });
    if (/\/releases\/cloud.firestore$/.test(p)) { st.live = body.release.rulesetName; return give(200, body.release); }
    if (/\/webApps$/.test(p)) return job('operations/wa.1', { appId: '1:' + NUMBER + ':web:abc123' });
    if (/\/webApps\/[^/]+\/config$/.test(p)) return give(200, { apiKey: KEY, projectNumber: NUMBER });
    if (/^\/admin\/v2\/.*\/config$/.test(p)) return give(200, Object.assign({}, body, echo, { signIn: Object.assign({ hashConfig: { signerKey: 'signer-secret' } }, body.signIn) }));
    if (/\/defaultSupportedIdpConfigs$/.test(p)) { if (st.idp) return refuse(409, 'ALREADY_EXISTS', 'there is one'); st.idp = true; return give(200, body); }
    if (/\/defaultSupportedIdpConfigs\/google.com$/.test(p)) return give(200, body);
    if (/:initializeAuth$/.test(p)) return refuse(400, 'FAILED_PRECONDITION', 'BILLING_NOT_ENABLED for projects/' + NUMBER);
    if (/\/locations\/global\/keys$/.test(p)) return give(200, { keys: [{ name: 'projects/' + NUMBER + '/locations/global/keys/other', displayName: 'Other' }, { name: 'projects/' + NUMBER + '/locations/global/keys/k1', displayName: 'Browser key (auto created by Firebase)', restrictions: { apiTargets: [{ service: 'firestore.googleapis.com' }] } }] });
    if (/\/global\/keys\/k1$/.test(p)) return job('operations/akmf.1', { keyString: KEY });
    if (/\/documents\//.test(p)) {
      const d = decodeURIComponent(p.split('/documents/')[1]);
      if (x.method === 'PATCH') { docs[d] = body.fields; return give(200, { name: p, fields: body.fields }); }
      if (!x.headers.Authorization && /\/real$/.test(st.live)) return refuse(403, 'PERMISSION_DENIED', 'Missing or insufficient permissions.');
      return docs[d] ? give(200, { name: p, fields: docs[d] }) : refuse(404, 'NOT_FOUND', 'no ' + d);
    }
    if (/accounts:signUp$/.test(p)) return give(200, { idToken: JWT, refreshToken: 'refresh-secret', localId: 'x', email: body.email });
    if (/accounts:sendOobCode$/.test(p)) return ++st.emails === 6 ? refuse(400, undefined, 'QUOTA_EXCEEDED : Exceeded daily quota for email sign-in, ' + EMAIL) : give(200, { kind: 'x', email: body.email });
    if (/accounts:signInWithIdp$/.test(p)) return give(200, { idToken: JWT, displayName: 'Anna Example', rawUserInfo: '{"name":"Anna Example"}', oauthIdToken: JWT });
    if (host(c) === 'recaptchaenterprise') return give(200, { name: 'projects/' + NUMBER + '/keys/site1', displayName: body.displayName });
    if (host(c) === 'firebaseappcheck') return give(200, body);
    if (/:generateContent$/.test(p)) return give(200, { candidates: [{ content: { parts: [{ text: 'Green' }] } }] });
    return refuse(404, 'NOT_FOUND', 'the stand-in doesn’t know ' + p);
  };
  return { fetch, calls, st, docs };
}
const host = c => c.host.replace('.googleapis.com', '');
let made = 0;
function visit(over, o) {
  const G = google(over); let t = Date.parse('2026-12-24T10:00:00Z'); const revoked = [];
  const trial = T.create(Object.assign({ fetch: G.fetch, site: () => Promise.resolve(RULES), wait: ms => { t += ms; return Promise.resolve(); }, now: () => (t += 5),
    letters: n => 'abcdefghijkl'.slice(0, n - 1) + 'abcdefgh'[made++ % 8], origin: 'https://app.churchandtrellis.com', idToken: () => Promise.resolve(JWT), revoke: x => revoked.push(x) }, o || {}));
  return { G, trial, revoked, row: id => trial.table().find(r => r.id === id) };
}
const WHO = { client: CLIENT, church: 'Trial Church', country: 'South Africa', kind: 'new', email: EMAIL };
function begin(v, extra, token) { v.trial.start(Object.assign({}, WHO, extra)); v.trial.permit(token || TOKEN); }
const no = fn => { try { fn(); return ''; } catch (e) { return e.stopped ? e.message : ''; } };
const isGoogle = c => { const u = new URL(c.url); return u.protocol === 'https:' && T.HOSTS.includes(u.hostname); };

(async function () {
  console.log('Every step, against a stand-in for Google that repeats whatever it is sent');
  for (const token of [TOKEN, ODD]) {
    const v = visit(); begin(v, { smtp: { senderEmail: EMAIL, host: 'smtp.example.com', port: 587, username: EMAIL, password: PASS, securityMode: 'START_TLS' } }, token);
    await v.trial.runAll();
    const list = v.trial.table(), id = v.trial.state().project, log = v.trial.log().join('\n'), copied = v.trial.results();
    const wrong = list.filter(r => !/^worked|^answered/.test(r.state) && r.id !== 'h');
    ok(list.length === 21 && !wrong.length, 'all steps, questions and added checks have an answer' + (wrong.length ? ' – not: ' + wrong.map(r => r.id + ' ' + r.state + ' ' + r.said).join(' / ') : ''));
    ok(T.ORDER.concat('f', 'g', 'h', 'x1', 'x3').sort().join() === T.LIST.map(r => r.id).sort().join(), 'every row is either run by Run all or worked out from the others');
    ok(!leaks(log).length && !/signer-secret|refresh-secret/.test(log), 'no token, key, password, email address, name or project number in any log line' + (leaks(log).length ? ': ' + leaks(log).join(', ') : ''));
    ok(!leaks(copied).length && !/@|%40|\d{8,}/.test(copied), 'nor in the copied results');
    ok(!leaks(JSON.stringify(list)).length, 'nor on the screen');
    ok(v.G.calls.every(isGoogle), 'every request went to one of Google’s own addresses (' + v.G.calls.length + ' requests)');
    ok(v.G.calls.every(c => !c.url.includes(token) && !(c.x.body || '').includes(token) && Object.keys(c.headers).every(h => h === 'Authorization' || !c.headers[h].includes(token))), 'the token is only ever in the Authorization header, never in an address or a body');
    ok(v.G.calls.filter(c => c.q.has('key') || c.headers['x-goog-api-key']).every(c => !c.headers.Authorization), 'and never goes along with a request made by key');
    ok(v.G.calls.every(c => c.x.redirect === 'error' && c.x.credentials === 'omit'), 'no request follows a redirect or takes cookies along');
    ok(/^ct-trial-[a-z]{8}$/.test(id) && v.G.calls.every(c => (c.url.match(/projects\/[^/:?]+/g) || []).every(p => p === 'projects/' + id || p === 'projects/' + NUMBER)), 'only the project it made is ever named');
    ok(!v.G.calls.some(c => /billing/i.test(c.url)), 'Google’s billing is never touched');
    if (token === TOKEN) {
      const find = (h, re, m) => v.G.calls.filter(c => host(c) === h && re.test(c.path) && (!m || c.method === m));
      const cfg = find('identitytoolkit', /^\/admin\/v2\/.*\/config$/)[0].body;
      ok(cfg.signIn.email.enabled === true && cfg.signIn.email.passwordRequired === false && cfg.signIn.anonymous.enabled === true && cfg.authorizedDomains.includes('app.churchandtrellis.com'), 'step 7 switches on Email/Password with the email link, and Anonymous, for the app’s address');
      ok(find('firebaserules', /rulesets$/)[0].body.source.files[0].content === RULES && v.row('x1').said.includes(Buffer.byteLength(RULES) + ' bytes of text, taken; 100 bytes compiled'), 'step 5 publishes the site’s own rules and records their size');
      ok(/\/real$/.test(v.G.st.live), 'and question a puts them back after its small ones');
      const key = find('apikeys', /k1$/)[0].body.restrictions, key2 = find('apikeys', /k1$/)[1].body.restrictions;
      ok(key.browserKeyRestrictions.allowedReferrers[0] === 'https://app.churchandtrellis.com/*' && key.apiTargets.length === 1 && key2.apiTargets.length === 2, 'step 8 locks the browser key and keeps the services it already had');
      ok(v.G.docs['roles/' + EMAIL.toLowerCase()].role.stringValue === 'admin' && Object.keys(v.G.docs['public/hub']).sort().join() === 'apiKey,appId,country,googleClientId,name,rules', 'step 9 writes the Administrator and a card with nothing personal');
      ok(find('firestore', /databases$/)[0].body.locationId === 'africa-south1', 'the database is made in the country’s region');
      ok(/email 6 of 6: refused – .*QUOTA_EXCEEDED/.test(v.row('d').said) && /church’s own mailbox: accepted/.test(v.row('d').said), 'question d records the sixth email and the church’s own mailbox');
      ok(/empty client secret: signed in; made-up client secret: signed in/.test(v.row('c').said) && /BILLING_NOT_ENABLED/.test(v.row('b').said) && /No refusal/.test(v.row('f').said), 'questions b, c and f say what Google answered');
      ok(/Steps 1, 3, 4, 5 and 9 worked/.test(copied) && copied.split('\n').length === 27, 'the copied block has the whole table');
      const before = v.G.calls.length; await v.trial.runAll();
      ok(v.G.calls.length === before, 'Run what’s left does nothing when everything is answered');
    }
    await v.trial.remove();
    const del = v.G.calls.filter(c => c.method === 'DELETE');
    ok(del.length === 1 && del[0].url === 'https://cloudresourcemanager.googleapis.com/v3/projects/' + id && v.revoked.join() === token, 'Delete removes that project and hands the permission back');
    ok(await v.trial.run('1').then(() => false, () => true) && !v.trial.state().ready && !v.trial.state().project && /Steps 1, 3, 4, 5 and 9 worked/.test(v.trial.results()) && !leaks(v.trial.results()).length, 'after that nothing runs without a new Start, and the results can still be copied');
    ok(await v.trial.remove().then(() => false, () => true), 'and there is nothing left to delete');
  }

  console.log('What the page refuses');
  {
    const v = visit(); begin(v);
    const crm = 'https://cloudresourcemanager.googleapis.com/v3/', fs1 = 'https://firestore.googleapis.com/v1/projects/';
    ok(no(() => v.trial._guard('token', 'GET', fs1 + 'ct-trial-abcdefgh/databases')), 'any project before it has made one');
    await v.trial.run('1'); const id = v.trial.state().project;
    ok(!no(() => v.trial._guard('token', 'GET', fs1 + id + '/databases')), 'its own project is allowed');
    ok(['church-hub-7ec02', 'church-trellis-office', 'church-trellis-rules-lab', 'church-trellis-setup'].every(p => T.NEVER.includes(p) && no(() => v.trial._guard('token', 'DELETE', crm + 'projects/' + p))
      && no(() => v.trial._guard('token', 'POST', crm + 'projects', { projectId: p })) && no(() => v.trial._guard('open', 'GET', fs1 + p + '/databases/(default)/documents/public/hub'))), 'Church & Trellis’s real projects, whatever is asked');
    ok(no(() => v.trial._guard('token', 'DELETE', crm + 'projects/ct-trial-zzzzzzzz')) && no(() => v.trial._guard('token', 'DELETE', crm + 'projects/' + id + 'x')), 'another ct-trial project, not made in this visit');
    ok(no(() => v.trial._guard('token', 'GET', fs1 + id + '/../church-hub-7ec02/databases')) && no(() => v.trial._guard('token', 'GET', fs1 + id + '%2f..%2fchurch-hub-7ec02')) && no(() => v.trial._guard('token', 'GET', fs1 + id + '/%2e%2e/x%2fy')), 'an address that climbs out of its own project');
    ok(no(() => v.trial._guard('token', 'POST', 'https://firebaserules.googleapis.com/v1/projects/' + id + '/releases', { name: 'projects/' + id + '/releases/x', rulesetName: 'projects/church-hub-7ec02/rulesets/1' })), 'another project named inside a request');
    ok(['https://example.com/v1/projects/' + id, 'http://firestore.googleapis.com/v1/projects/' + id, 'https://firestore.googleapis.com.example.com/v1/projects/' + id, 'https://firestore.googleapis.com@example.com/v1/projects/' + id,
      'https://firestore.googleapis.com:444/v1/projects/' + id, 'https://cloudbilling.googleapis.com/v1/projects/' + id + '/billingInfo', 'https://app.churchandtrellis.com/v1/projects/' + id].every(u => no(() => v.trial._guard('token', 'GET', u))), 'every address that isn’t one of Google’s it needs, billing included');
    ok(no(() => v.trial._guard('token', 'GET', crm + 'operations/cp.999')) && no(() => v.trial._guard('token', 'GET', crm + 'projects')) && no(() => v.trial._guard('key', 'POST', 'https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=another')), 'jobs it didn’t start, the list of projects, and another project’s key');
    const n = v.G.calls.length; await v.trial.run('7').catch(() => {}); ok(v.G.calls.length > n, '(and its own steps still run)');
    const w = visit(c => c.path.startsWith('/v3/operations') ? Promise.resolve({ status: 200, text: async () => JSON.stringify({ done: true, response: { projectId: 'church-hub-7ec02', name: 'projects/1' } }) }) : null);
    begin(w); await w.trial.runAll();
    ok(!w.trial.state().project && w.row('2').said === 'needs step 1' && w.G.calls.length === 2, 'an answer that names another project is not taken as its own');
  }

  console.log('When a step does not work');
  {
    let terms = true, opened = false, late = 2;
    const v = visit((c, g) => {
      if (c.path === '/v3/projects' && terms) return g.refuse(403, 'PERMISSION_DENIED', 'Callers must accept Terms of Service, ' + EMAIL);
      if (/batchEnable$/.test(c.path) && late-- > 0) return g.refuse(403, 'PERMISSION_DENIED', 'not yet');
      if (/^\/admin\/v2\/.*\/config$/.test(c.path) && !opened) return g.refuse(404, 'NOT_FOUND', 'CONFIGURATION_NOT_FOUND');
    }, { idToken: () => Promise.reject({ skip: true }) });
    begin(v, { kind: 'workspace' }); await v.trial.runAll();
    ok(v.row('1').state === 'did not work' && /console\.cloud\.google\.com/.test(v.row('1').help.link) && v.G.calls.length === 1 && v.row('4').state === 'not tried', 'Google’s terms: one guided click is offered, and nothing else is tried');
    ok(/STOP before building on this: step 1, 3, 4, 5, 9/.test(v.trial.results()) && /Terms of Service/.test(v.row('h').said) && !leaks(v.trial.results()).length, 'the results say so, for a Workspace account too, without the address');
    begin(v, { kind: 'workspace' }); terms = false; await v.trial.runAll();
    ok(v.row('1').state === 'worked with a guided click' && /first answer: 403 PERMISSION_DENIED/.test(v.trial.results()), 'after the click it worked, and the first answer is kept');
    ok(v.row('2').state === 'worked', 'a project made seconds ago is given time');
    ok(v.row('7').state === 'did not work' && /CONFIGURATION_NOT_FOUND/.test(v.row('7').said) && v.row('7').help.link.endsWith(v.trial.state().project + '/authentication') && v.row('d').said === 'needs step 7' && v.row('9').state === 'worked', 'sign-in refused: the guided click, and the steps that don’t need it go on');
    ok(/Step 7 did not work straight away \(404 NOT_FOUND: CONFIGURATION_NOT_FOUND\)/.test(v.row('b').said), 'question b says so');
    opened = true; const before = v.G.calls.filter(c => c.path === '/v3/projects').length; await v.trial.runAll();
    ok(v.row('7').state === 'worked with a guided click' && v.row('d').state === 'answered' && v.row('c').said === 'passed over' && v.G.calls.filter(c => c.path === '/v3/projects').length === before, 'Run what’s left goes on with the same project');

    const s = visit((c, g) => /batchEnable$/.test(c.path) && g.refuse(403, 'PERMISSION_DENIED', 'Service Usage API has not been used in project 998877665544 before', [{ reason: 'SERVICE_DISABLED', metadata: { consumer: 'projects/998877665544' } }]));
    begin(s, { kind: 'used' }); await s.trial.run('1'); await s.trial.run('2');
    ok(/HUB-IDENTITY/.test(s.row('2').help.text) && s.G.calls.filter(c => /batchEnable/.test(c.path)).length === 1 && !/998877665544/.test(s.trial.results()), 'a service missing in church-trellis-setup is told apart, at once');
    const big = visit((c, g) => /rulesets$/.test(c.path) && g.refuse(400, 'INVALID_ARGUMENT', 'The rules are too big'));
    begin(big); await big.trial.runAll();
    ok(/bytes of text, refused when taking the file: 400 INVALID_ARGUMENT: The rules are too big/.test(big.row('x1').said) && /STOP before building on this: step 5 /.test(big.trial.results()), 'rules Google refuses are recorded with their size and its words');
    const off = visit(() => Promise.reject(new TypeError('Failed to fetch ' + TOKEN))); begin(off); await off.trial.runAll();
    ok(/Nothing came back/.test(off.row('1').said) && !leaks(off.trial.results() + off.trial.log().join()).length, 'an address the browser refuses is recorded, without the token');
    const twice = visit(); begin(twice); const a = twice.trial.runAll(), b = await twice.trial.runAll(); await a;
    ok(b === false && twice.G.calls.filter(c => c.path === '/v3/projects').length === 1, 'pressing twice makes one project');
  }

  console.log('The files');
  {
    const js = read('tools/trial/trial.js'), html = read('tools/trial/index.html'), code = js.replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    ok(!/localStorage|sessionStorage|indexedDB|document\.cookie|console\.(log|warn|error|info|debug)|sendBeacon|XMLHttpRequest|WebSocket|innerHTML|insertAdjacentHTML|\beval\b|new Function|postMessage|cookieStore|caches\b/.test(code), 'trial.js stores nothing, prints nothing and puts no reply in the page as HTML');
    ok((code.match(/Bearer ' \+/g) || []).length === 1 && (code.match(/o\.fetch\(/g) || []).length === 1, 'the token is put on a request in one place only');
    const csp = (/Content-Security-Policy" content="([^"]*)"/.exec(html) || [])[1] || '', part = n => ((new RegExp('(?:^|; )' + n + ' ([^;]*)').exec(csp) || [])[1] || '').split(' ');
    const more = ['https://app.churchandtrellis.com/firestore.rules', 'https://accounts.google.com/gsi/', 'https://oauth2.googleapis.com/revoke'];
    ok(part('connect-src').sort().join() === T.HOSTS.map(h => 'https://' + h).concat(more).sort().join(), 'the browser itself lets the page talk only to Google and read the rules file');
    ok(part('default-src').join() === "'none'" && part('script-src').join(' ') === "'self' https://accounts.google.com/gsi/client" && part('form-action').join() === "'none'" && part('img-src').join() === "'self'" && !/<script(?![^>]*src=)/.test(html), 'only its own script and Google’s sign-in run on it, and no form can be sent');
    ok(T.SCOPE === 'https://www.googleapis.com/auth/cloud-platform' && (code.match(/googleapis\.com\/auth\//g) || []).length === 1, 'it asks for the cloud-platform permission only');
    // Nothing the app or the website is made of mentions the page
    const walk = d => fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(d + '/' + e.name) : /\.(js|html|css|webmanifest)$/.test(e.name) ? [d + '/' + e.name] : []);
    const app = ['index.html', 'office.html', 'brochure.html', 'sw.js', 'manifest.webmanifest'].concat(...['js', 'css', 'site', 'office', 'manual'].map(walk)), linked = app.filter(f => /tools\/trial|trial\.js/.test(read(f)));
    ok(app.length > 100 && !linked.length, 'nothing in the app or the website loads it or links to it (' + app.length + ' files)' + (linked.length ? ': ' + linked.join(', ') : ''));
    const guide = read('docs/HUB-IDENTITY.md');
    ok(T.HOSTS.every(h => guide.includes(h)), 'the owner’s guide switches on every service the page asks');
    const spike = read('docs/architecture/SPIKE-RESULTS.md');
    ok(T.LIST.every(l => new RegExp('^\\| ' + l.id.replace('x', 'check ') + ' \\|', 'm').test(spike)) && /## Client id/.test(spike), 'SPIKE-RESULTS.md has a line for every row');
  }
  console.log(fails ? '\n' + fails + ' failed' : '\nAll good');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
