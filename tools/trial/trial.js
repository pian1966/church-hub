/*
 * Church & Trellis – the trial page (tools/trial/index.html; docs/architecture/tasks/002-prove-automatic-setup.md).
 * Tries every automatic setup step of docs/architecture/TARGET.md section 4 once, on a throw-away Google project that it makes and
 * deletes itself, and gathers what Google answered for docs/architecture/SPIKE-RESULTS.md. A tool for the owner, in English only.
 * Nothing in the app loads it.
 *
 * What keeps it safe (node tests/trial.test.js proves each):
 * - THE TOKEN – Google's permission for about an hour – is kept in one variable (`token`), and leaves in one place (`send`), in one
 *   header, only to the addresses in HOSTS, all Google's own. It is never stored, logged or copied. index.html says the same to the
 *   browser (its Content-Security-Policy), which refuses every other address.
 * - ONLY ITS OWN PROJECT: `guard` stops every request that isn't about the project this page made in this visit. Church & Trellis's
 *   real projects (NEVER) are refused by name as well.
 * - EVERYTHING SHOWN goes through `scrub`, which takes out the token, keys, passwords, email addresses, names and project numbers.
 * - It never calls Google's billing service: that isn't in HOSTS.
 */
(function (root, make) {
  'use strict';
  var T = make();
  if (typeof module !== 'undefined' && module.exports) module.exports = T;
  else T.page(root);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- what it may talk to ---------- */
  var G = '.googleapis.com';
  var HOSTS = ['cloudresourcemanager', 'serviceusage', 'firebase', 'firestore', 'firebaserules', 'identitytoolkit', 'apikeys',
    'recaptchaenterprise', 'firebaseappcheck', 'firebasevertexai'].map(function (h) { return h + G; });
  var NEVER = ['church-hub-7ec02', 'church-trellis-office', 'church-trellis-rules-lab', 'church-trellis-setup'];
  var NAME = /^ct-trial-[a-z]{8}$/;
  var SCOPE = 'https://www.googleapis.com/auth/cloud-platform';
  var HOME = 'app.churchandtrellis.com';
  var MODEL = 'gemini-3.5-flash-lite';   // the one the app asks (js/ask-ai.js)
  var MADE_UP = 'made-up-by-the-trial';
  var SERVICES = ['firebase', 'firestore', 'identitytoolkit', 'firebaserules', 'apikeys'].map(function (s) { return s + G; });
  var AI = ['firebasevertexai', 'firebaseappcheck', 'recaptchaenterprise', 'generativelanguage'].map(function (s) { return s + G; });
  // Countries to try, and where their information would be kept (TARGET.md section 5)
  var PLACES = [['South Africa', 'africa-south1'], ['United Kingdom', 'europe-west2'], ['Germany', 'eur3'], ['United States', 'nam5'],
    ['India', 'asia-south1'], ['Australia', 'australia-southeast1']];
  var KINDS = { new: 'has never used Google Cloud', used: 'has used Google Cloud before', workspace: 'Google Workspace account' };

  // The table of SPIKE-RESULTS.md, in its order. auto: worked out from the others, so it has no button.
  var LIST = [
    { id: '1', label: 'Create the project' },
    { id: '2', label: 'Switch Google’s services on' },
    { id: '3', label: 'Add Firebase' },
    { id: '4', label: 'Create the database' },
    { id: '5', label: 'Publish the database rules' },
    { id: '6', label: 'Register the website' },
    { id: '7', label: 'Switch on sign-in (Google, email link, Email/Password, Anonymous)' },
    { id: '8', label: 'Lock the key to the website' },
    { id: '9', label: 'First Administrator and the public card' },
    { id: '10', label: 'Finish: read both back' },
    { id: 'a', label: 'Can the public card be read with no key?' },
    { id: 'b', label: 'Can sign-in be switched on without opening the console?' },
    { id: 'c', label: 'Does Google sign-in accept Church & Trellis’s shared client id?' },
    { id: 'd', label: 'Six sign-in emails in a day (to your trial address)' },
    { id: 'e', label: 'Can AI be switched on, and does it answer?' },
    { id: 'f', label: 'A first-time account: what step 1 says before Google’s terms are accepted', auto: true },
    { id: 'g', label: 'How long Run all takes', auto: true },
    { id: 'h', label: 'Does a Google Workspace account manage step 1?', auto: true },
    { id: 'x1', label: 'Added check: today’s real rules file, and its size', auto: true },
    { id: 'x2', label: 'Added check: signing in with a PIN and with a code (Email/Password, Anonymous)' },
    { id: 'x3', label: 'Added check: run from the app’s own address', auto: true }
  ];
  var ORDER = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'x2', 'a', 'd', 'e', 'b', 'c'];
  var STOP = ['1', '3', '4', '5', '9'];   // task 002, "Stop and escalate"

  /* ---------- taking private things out of a text ---------- */
  // Boxes in Google's replies that are never shown, whatever they hold
  var HIDE = /^(access_?token|id_?token|refresh_?token|oauth\w*token|password|passwordHash|salt|signerKey|saltSeparator|clientSecret|secret|keyString|apiKey|email|senderEmail|username|displayName|fullName|firstName|lastName|screenName|photoUrl|profilePicture|localId|federatedId|rawUserInfo|rawId|projectNumber|messagingSenderId|executable|creator|etag)$/i;
  function hidden(k, v) { return HIDE.test(k) && v !== null && typeof v !== 'object' && v !== '' ? '[hidden]' : v; }
  function plain(text, secrets) {
    var s = String(text === undefined || text === null ? '' : text);
    (secrets || []).slice().sort(function (a, b) { return b.length - a.length; }).forEach(function (x) {
      [x, encodeURIComponent(x), JSON.stringify(x).slice(1, -1)].forEach(function (y) { s = s.split(y).join('[hidden]'); });
    });
    return s.replace(/Bearer\s+[^\s"',]+/gi, '[hidden]')
      .replace(/ya29\.[\w.~+\/-]+/g, '[hidden]')
      .replace(/eyJ[\w-]{6,}(?:\.[\w-]*)*/g, '[hidden]')
      .replace(/AIza[\w-]{10,}/g, '[key]').replace(/\bAQ\.[\w-]{10,}/g, '[key]').replace(/GOCSPX-[\w-]+/g, '[hidden]')
      .replace(/[\w-]+\.apps\.googleusercontent\.com/g, '[client id]')
      .replace(/[^\s"'<>\/=,;:()\[\]{}\\]+(?:@|%40)[^\s"'<>\/=,;:()\[\]{}\\?&]+/gi, '[email]')
      .replace(/\b(projects?[\/ ]"?)\d+/gi, '$1[number]').replace(/\d{8,}/g, '[number]');
  }

  function rows(list) { return list.map(function (r) { return r[0] + ': ' + r[1]; }).join('; '); }
  function bytes(text) { return new TextEncoder().encode(text).length; }

  /**
   * One visit. o: { fetch, site(path) → Promise(text), wait(ms) → Promise, now() → ms, letters(n) → n small letters, origin,
   *   idToken() → Promise(a Google ID token; rejects with { skip: true } when passed over), revoke(token), changed() }
   */
  function create(o) {
    var token = '';            // the one place the token lives
    var made = null;           // the project made in this visit: { id, number, key, appId, auth, … }
    var ops = {};              // the operations Google gave us to wait for
    var secrets = [], log = [], got = {}, input = {}, busy = '', press = 0, spent = 0, runs = 0, strays = [], over = false;
    var wait = o.wait, now = o.now, changed = o.changed || function () {};

    function secret(x) { x = String(x || ''); if (x.length > 3 && secrets.indexOf(x) < 0) secrets.push(x); }
    function scrub(t) { return plain(t, token ? secrets.concat(token) : secrets); }
    function say(t) { log.push(scrub(t)); changed(); }

    /* ---------- the guard: every request passes here first ---------- */
    /** Is it the project made in this visit – by its name, or by the number Google gave it when it was made? */
    function mine(id) { return !!made && NAME.test(made.id) && NEVER.indexOf(made.id) < 0 && (id === made.id || (!!made.number && id === made.number)); }
    function guard(how, method, url, body) {
      var no = function (why) { var e = new Error('Stopped by this page: ' + why); e.stopped = true; throw e; };
      var u = new URL(url), p = u.pathname;
      if (u.protocol !== 'https:' || u.port || u.username || u.password || HOSTS.indexOf(u.hostname) < 0) no('not one of Google’s addresses it may use');
      if (/%2f|%2e|%5c|\/\/|\.\./i.test(p)) no('an odd address');
      if (['token', 'key', 'open'].indexOf(how) < 0) no('no way of asking');
      if (how === 'key' && (!made || !made.key || u.searchParams.get('key') !== made.key)) no('not the trial project’s own key');
      if (how !== 'key' && u.searchParams.has('key')) no('a key where none belongs');
      var rest = p.replace(/^\/(?:admin\/)?v\d+\w*\//, ''), at = /^projects\/([^\/:]+)/.exec(rest);
      if (rest === p) no('an odd address');
      if (at) { if (!mine(at[1])) no('not the project made in this visit'); }
      else if (rest === 'projects') {
        if (how !== 'token' || method !== 'POST' || u.hostname !== HOSTS[0] || !body || !NAME.test(body.projectId) || NEVER.indexOf(body.projectId) >= 0) no('only a new ct-trial project may be made');
      } else if (/^operations\//.test(rest)) { if (method !== 'GET' || !ops[u.hostname + p]) no('not something this page started'); }
      else if (/^accounts:(signUp|signInWithIdp|sendOobCode)$/.test(rest)) { if (how !== 'key' || method !== 'POST' || u.hostname !== 'identitytoolkit' + G) no('only with the trial project’s own key'); }
      else no('an address that isn’t in the trial');
      // A project named inside the request must be ours too (the text of the rules is left out: it is only text)
      var named = JSON.stringify(body || {}, function (k, v) { return k === 'content' ? '' : v; }).match(/projects\/[^\/"]+/g) || [];
      named.forEach(function (n) { if (!mine(n.slice(9))) no('another project is named in the request'); });
    }

    /* ---------- the one place a request leaves ---------- */
    /** how: 'token' (the permission goes along), 'key' (the trial project's public key is in the address) or 'open' (neither).
     *  → { status, ok, json, text, why }: never rejects for what Google answers; status 0 = nothing came back. */
    function send(how, method, url, body, headers) {
      return Promise.resolve().then(function () {
        guard(how, method, url, body);
        var h = Object.assign({}, headers || {}), t0 = now();
        if (body) h['Content-Type'] = 'application/json';
        if (how === 'token') {
          if (!token) throw new Error('Press Start first: Google’s permission is missing.');
          h.Authorization = 'Bearer ' + token;
        }
        return o.fetch(url, { method: method, headers: h, body: body ? JSON.stringify(body) : undefined, credentials: 'omit', cache: 'no-store',
          redirect: 'error', referrerPolicy: 'strict-origin-when-cross-origin' })
          .then(function (r) { return r.text().then(function (t) { return { status: r.status, text: t }; }); },
            function (e) { return { status: 0, text: 'Nothing came back: the browser refused the request or there is no connection (' + (e && e.message || e) + ')' }; })
          .then(function (r) {
            try { r.json = JSON.parse(r.text); } catch (e) { r.json = null; }
            r.ok = r.status >= 200 && r.status < 300; r.why = r.ok ? '' : reason(r);
            var shown = r.json ? JSON.stringify(r.json, hidden) : r.text;
            say(method + ' ' + url.replace(/([?&]key=)[^&]*/, '$1[key]') + ' → ' + r.status + ' (' + (now() - t0) + ' ms) ' + scrub(shown).slice(0, 300));
            return r;
          });
      });
    }
    /** A refusal in one line: "403 PERMISSION_DENIED: message (REASON)". */
    function reason(r) {
      var e = r.json && r.json.error;
      if (!e) return r.status ? r.status + ' ' + scrub(r.text).slice(0, 200) : scrub(r.text);
      var more = (e.details || []).map(function (d) { return d.reason; }).filter(Boolean).join(', ');
      return scrub([r.status || e.code, e.status].filter(Boolean).join(' ') + ': ' + e.message + (more ? ' (' + more + ')' : '')).slice(0, 300);
    }
    function api(host, path) { return 'https://' + host + G + '/' + path; }
    function ask(method, url, body) { return send('token', method, url, body); }

    /** "This service isn't on" – and is it Church & Trellis's own setup project that lacks it, not the trial project? */
    function setupLacks(r) {
      var d = (r.json && r.json.error && r.json.error.details || []).filter(function (x) { return x.reason === 'SERVICE_DISABLED'; })[0];
      var who = d && d.metadata && d.metadata.consumer;
      return !!who && who !== 'projects/' + (made && made.number) && who !== 'projects/' + (made && made.id);
    }
    /** Ask again while Google is still catching up with a project made seconds ago (it then says 403, "not enabled" or "try later"). */
    function patient(fn, tries) {
      return fn().then(function (r) {
        if (r.ok || (tries = (tries || 6) - 1) <= 0 || setupLacks(r) || [403, 429, 500, 502, 503, 504].indexOf(r.status) < 0) return r;
        return wait(10000).then(function () { return patient(fn, tries); });
      });
    }
    /** Wait for a job Google does in the background. → { ok, why, json: its result } */
    function finish(r, host, version) {
      if (!r.ok) return Promise.resolve(r);
      var t0 = now();
      return (function look(op) {
        if (op && op.done) {
          if (!op.error) return Promise.resolve({ ok: true, status: 200, why: '', json: op.response || {} });
          var bad = { ok: false, status: op.error.code, json: { error: op.error }, text: '' }; bad.why = reason(bad); return Promise.resolve(bad);
        }
        if (!op || !op.name) return Promise.resolve({ ok: false, status: 0, why: 'Google gave no job to wait for', json: null });
        if (now() - t0 > 180000) return Promise.resolve({ ok: false, status: 0, late: true, why: 'Google had not finished after 3 minutes', json: null });
        var url = api(host, version + '/' + op.name); ops[new URL(url).hostname + new URL(url).pathname] = true;
        return wait(3000).then(function () { return ask('GET', url); }).then(function (n) {
          if (n.ok) return look(n.json);
          return n.status === 0 || n.status >= 500 || n.status === 429 ? look(op) : n;
        });
      })(r.json);
    }
    function done(said) { return { ok: true, said: said }; }
    function fail(r, help) { return { ok: false, said: r.why || String(r), help: setupLacks(r) ? HELP.setup : r.status === 401 ? HELP.expired : help }; }
    var HELP = {
      terms: { text: 'If this Google account has never used Google Cloud: open the page below, agree to Google’s terms, come back and press Run what’s left.', link: 'https://console.cloud.google.com/' },
      firebase: { text: 'Open Firebase below once with the trial account and agree to its terms if it asks. Come back and press Run what’s left.', link: 'https://console.firebase.google.com/' },
      setup: { text: 'One of Google’s services is not switched on in church-trellis-setup. Do step 3 of docs/HUB-IDENTITY.md again, wait two minutes, and press Run what’s left.' },
      expired: { text: 'Google’s permission has run out (it lasts about an hour). Press Start again, then Run what’s left.' }
    };

    /* ---------- the steps ---------- */
    function P() { return 'projects/' + made.id; }
    function newProject(left) {
      var id = 'ct-trial-' + o.letters(8);
      return ask('POST', api('cloudresourcemanager', 'v3/projects'), { projectId: id, displayName: id }).then(function (r) {
        if (r.status === 409 && left > 1) return newProject(left - 1);
        return finish(r, 'cloudresourcemanager', 'v3').then(function (d) {
          if (d.late) strays.push(id);
          if (!d.ok) return fail(d, HELP.terms);
          // Only now is it ours: Google says it made exactly this project for us
          if (d.json.projectId !== id) return { ok: false, said: 'Google answered without naming the project' };
          made = { id: id, number: String(d.json.name || '').replace('projects/', '') }; secret(made.number);
          return done('Made ' + id);
        });
      });
    }
    function enable(list) {
      return patient(function () { return ask('POST', api('serviceusage', 'v1/' + P() + '/services:batchEnable'), { serviceIds: list }); })
        .then(function (r) { return finish(r, 'serviceusage', 'v1'); });
    }
    /** Make a set of rules, then make it the live one. → { ok, why, at: 'rulesets' or 'releases', name } */
    function publish(text) {
      return patient(function () { return ask('POST', api('firebaserules', 'v1/' + P() + '/rulesets'), { source: { files: [{ name: 'firestore.rules', content: text }] } }); })
        .then(function (r) { return r.ok ? release(r.json.name) : { ok: false, why: r.why, json: r.json, status: r.status, at: 'taking the file' }; });
    }
    function release(ruleset) {
      var name = P() + '/releases/cloud.firestore';
      return ask('POST', api('firebaserules', 'v1/' + P() + '/releases'), { name: name, rulesetName: ruleset }).then(function (r) {
        return r.status === 409 ? ask('PATCH', api('firebaserules', 'v1/' + name), { release: { name: name, rulesetName: ruleset } }) : r;
      }).then(function (r) { return { ok: r.ok, why: r.why, json: r.json, status: r.status, at: 'making it live', name: ruleset }; });
    }
    function config(mask, body) { return ask('PATCH', api('identitytoolkit', 'admin/v2/' + P() + '/config?updateMask=' + mask), body); }
    /** Google sign-in with the shared client id. secretText: '' or MADE_UP. */
    function google(secretText) {
      var base = 'admin/v2/' + P() + '/defaultSupportedIdpConfigs', body = { enabled: true, clientId: input.client, clientSecret: secretText };
      return ask('POST', api('identitytoolkit', base + '?idpId=google.com'), body).then(function (r) {
        return r.status === 409 ? ask('PATCH', api('identitytoolkit', base + '/google.com?updateMask=enabled,clientId,clientSecret'), body) : r;
      }).then(function (r) { if (r.ok) made.google = secretText ? 'made-up' : 'empty'; return r; });
    }
    /** The browser key: only from the app's address (and Firebase's own); extra: one more service it may be used for. */
    function lockKey(extra) {
      var keys = 'v2/' + P() + '/locations/global/keys';
      return patient(function () { return ask('GET', api('apikeys', keys)); }).then(function (r) {
        if (!r.ok) return r;
        var all = r.json.keys || [], k = all.filter(function (x) { return /^Browser key/i.test(x.displayName || ''); })[0] || all[0];
        if (!k) return { ok: false, status: 0, why: 'Google lists no key for the website', json: null };
        var lim = Object.assign({}, k.restrictions, { browserKeyRestrictions: { allowedReferrers: ['https://' + HOME + '/*', 'https://' + made.id + '.firebaseapp.com/*'] } });
        if (extra && lim.apiTargets && !lim.apiTargets.some(function (t) { return t.service === extra; })) lim.apiTargets = lim.apiTargets.concat({ service: extra });
        return ask('PATCH', api('apikeys', keys + '/' + String(k.name).split('/').pop() + '?updateMask=restrictions'), { restrictions: lim })
          .then(function (p) { return finish(p, 'apikeys', 'v2'); });
      });
    }
    function docs(path) { return api('firestore', 'v1/' + P() + '/databases/(default)/documents/' + path); }
    function admin() { return docs('roles/' + encodeURIComponent(input.email.toLowerCase())); }
    function str(v) { return { stringValue: String(v) }; }
    function keyed(host, path, body) { return send('key', 'POST', api(host, path + '?key=' + encodeURIComponent(made.key)), body); }
    function email() {
      return keyed('identitytoolkit', 'v1/accounts:sendOobCode', { requestType: 'EMAIL_SIGNIN', email: input.email, continueUrl: 'https://' + HOME + '/tools/trial/', canHandleCodeInApp: true });
    }

    var DO = {
      '1': function () { return made ? Promise.resolve(done('Already made: ' + made.id)) : newProject(3); },
      '2': function () { return enable(SERVICES).then(function (r) { return r.ok ? done(SERVICES.length + ' services on') : fail(r); }); },
      '3': function () {
        return patient(function () { return ask('POST', api('firebase', 'v1beta1/' + P() + ':addFirebase'), {}); }).then(function (r) {
          if (r.status === 409) return done('Firebase was already there');
          return finish(r, 'firebase', 'v1beta1').then(function (d) { return d.ok ? done('Firebase added') : fail(d, HELP.firebase); });
        });
      },
      '4': function () {
        return patient(function () { return ask('POST', api('firestore', 'v1/' + P() + '/databases?databaseId=(default)'), { locationId: input.place, type: 'FIRESTORE_NATIVE' }); }).then(function (r) {
          if (r.status === 409) return done('The database was already there');
          return finish(r, 'firestore', 'v1').then(function (d) { return d.ok ? done('Database made in ' + input.place) : fail(d); });
        });
      },
      '5': function () {
        return o.site('../../firestore.rules').then(function (text) {
          if (!/^\s*service cloud\.firestore/m.test(text)) return { ok: false, said: 'The website did not give the rules file' };
          var size = bytes(text);
          return publish(text).then(function (r) {
            if (!r.ok) { made.rulesSaid = size + ' bytes of text, refused when ' + r.at + ': ' + r.why; var f = fail(r); f.said = made.rulesSaid; return f; }
            made.ruleset = r.name;
            // How big the rules are once Google has compiled them (its limit is about that size)
            return ask('GET', api('firebaserules', 'v1/' + P() + '/releases/cloud.firestore:getExecutable?executableVersion=FIREBASE_RULES_EXECUTABLE_V1')).then(function (x) {
              var b = x.ok && String(x.json && x.json.executable || '').replace(/=+$/, '');
              made.rulesSaid = size + ' bytes of text, taken; ' + (b ? Math.floor(b.length * 3 / 4) + ' bytes compiled' : 'compiled size not given' + (x.why ? ' (' + x.why + ')' : ''));
              return done('The real rules are live: ' + made.rulesSaid);
            });
          });
        });
      },
      '6': function () {
        return (made.appId ? Promise.resolve({ ok: true, json: { appId: made.appId } }) :
          patient(function () { return ask('POST', api('firebase', 'v1beta1/' + P() + '/webApps'), { displayName: 'Church & Trellis website' }); })
            .then(function (r) { return finish(r, 'firebase', 'v1beta1'); })).then(function (d) {
          if (!d.ok) return fail(d);
          made.appId = d.json.appId;
          return patient(function () { return ask('GET', api('firebase', 'v1beta1/' + P() + '/webApps/' + made.appId + '/config')); }).then(function (c) {
            if (!c.ok) return fail(c);
            made.key = c.json.apiKey; secret(made.key);
            return made.key && made.appId ? done('Registered; key and app id received') : { ok: false, said: 'Registered, but Google gave no key' };
          });
        });
      },
      '7': function () {
        return config('signIn.email.enabled,signIn.email.passwordRequired,signIn.anonymous.enabled,authorizedDomains', {
          signIn: { email: { enabled: true, passwordRequired: false }, anonymous: { enabled: true } },
          authorizedDomains: ['localhost', made.id + '.firebaseapp.com', made.id + '.web.app', HOME]
        }).then(function (r) {
          if (!r.ok) return fail(r, { text: 'Open the page below with the trial account, click Get started, come back and press Run what’s left.', link: 'https://console.firebase.google.com/project/' + made.id + '/authentication' });
          made.auth = true;
          var s = r.json.signIn || {}, on = s.email && s.email.enabled && !s.email.passwordRequired && s.anonymous && s.anonymous.enabled;
          var said = on ? 'Email/Password, email link and Anonymous are on' : 'Google took the change, but its reply does not show all three as on';
          return google('').then(function (g) {
            if (g.ok) return { ok: !!on, said: said + '; Google is on (empty client secret)' };
            return google(MADE_UP).then(function (m) {
              return m.ok ? { ok: !!on, said: said + '; Google is on, but only with a made-up client secret (empty: ' + g.why + ')' }
                : { ok: false, said: said + '; Google sign-in refused. Empty secret: ' + g.why + '. Made-up secret: ' + m.why, help: fail(m).help };
            });
          });
        });
      },
      '8': function () { return lockKey().then(function (r) { return r.ok ? done('The key works only from ' + HOME + ' and the project’s own address') : fail(r); }); },
      '9': function () {
        var f = { name: str(input.church), country: str(input.country), apiKey: str(made.key), appId: str(made.appId), googleClientId: str(input.client), rules: { integerValue: '0' } };
        return patient(function () { return ask('PATCH', admin(), { fields: { role: str('admin') } }); }).then(function (r) {
          if (!r.ok) return fail(r);
          return ask('PATCH', docs('public/hub'), { fields: f }).then(function (c) { return c.ok ? done('Both saved') : fail(c); });
        });
      },
      '10': function () {
        return ask('GET', admin()).then(function (r) {
          return ask('GET', docs('public/hub')).then(function (c) {
            if (!r.ok || !c.ok) return fail(r.ok ? c : r);
            var role = ((r.json.fields || {}).role || {}).stringValue, k = ((c.json.fields || {}).apiKey || {}).stringValue;
            return role === 'admin' && k === made.key ? done('The Administrator and the card are there. (The trial does not open the app with this project.)') : { ok: false, said: 'What was read back is not what was saved' };
          });
        });
      },
      // Email/Password is what a PIN uses, Anonymous what a sign-in code uses: make one of each, with a made-up address
      x2: function () {
        return keyed('identitytoolkit', 'v1/accounts:signUp', { returnSecureToken: true }).then(function (a) {
          return keyed('identitytoolkit', 'v1/accounts:signUp', { email: 'trial-' + o.letters(6) + '@example.com', password: o.letters(12), returnSecureToken: true }).then(function (p) {
            return { ok: a.ok && p.ok, said: rows([['Anonymous (codes)', a.ok ? 'works' : a.why], ['Email/Password (PINs)', p.ok ? 'works' : p.why]]) };
          });
        });
      },
      // The real rules have no public card yet, so a small set of rules that has one is put up for a minute, then the real ones go back
      a: function () {
        var small = "rules_version = '2';\nservice cloud.firestore {\n  match /databases/{database}/documents {\n    match /public/{doc} { allow get: if true; }\n  }\n}\n";
        var read = function (left) {
          return send('open', 'GET', docs('public/hub')).then(function (r) { return r.ok || left <= 1 ? r : wait(5000).then(function () { return read(left - 1); }); });
        };
        return publish(small).then(function (r) {
          if (!r.ok) return fail(r);
          return read(18).then(function (n) {
            return send('key', 'GET', docs('public/hub') + '?key=' + encodeURIComponent(made.key)).then(function (k) {
              return (made.ruleset ? release(made.ruleset) : Promise.resolve({ ok: true })).then(function (b) {
                return { ok: n.ok, said: rows([['no key, no sign-in', n.ok ? 'works' : n.why], ['with the key', k.ok ? 'works' : k.why]]) + (b.ok ? '' : '; the real rules did not go back: ' + b.why) };
              });
            });
          });
        });
      },
      b: function () {
        var first = got['7'] || {}, straight = first.state === 'worked' && !first.first;
        return ask('POST', api('identitytoolkit', 'v2/' + P() + '/identityPlatform:initializeAuth'), {}).then(function (r) {
          return { state: 'answered', ok: true, said: (straight ? 'Step 7 worked straight away. ' : 'Step 7 did not work straight away' + (first.first ? ' (' + first.first + ')' : '') + '. ')
            + 'initializeAuth without billing: ' + (r.ok ? 'accepted' : r.why) };
        });
      },
      c: function () {
        return o.idToken().then(function (jwt) {
          secret(jwt);
          var body = { postBody: 'id_token=' + encodeURIComponent(jwt) + '&providerId=google.com', requestUri: 'https://' + HOME, returnSecureToken: true, returnIdpCredential: true };
          var signIn = function () { return keyed('identitytoolkit', 'v1/accounts:signInWithIdp', body); };
          var was = made.google, other = was === 'empty' ? 'made-up' : 'empty';
          var line = function (which, r) { return [which + ' client secret', r.ok ? 'signed in' : r.why]; };
          return signIn().then(function (one) {
            return google(other === 'empty' ? '' : MADE_UP).then(function (g) {
              if (!g.ok) return { ok: one.ok, said: rows([line(was, one), [other + ' client secret', 'not accepted in step 7: ' + g.why]]) };
              return signIn().then(function (two) { return { ok: one.ok || two.ok, said: rows([line(was, one), line(other, two)]) }; });
            });
          });
        });
      },
      d: function () {
        var said = [], smtp = input.smtp;
        return (function next(n) {
          return email().then(function (r) {
            if (!r.ok) { said.push(['email ' + n + ' of 6', 'refused – ' + r.why]); return; }
            if (n === 6) { said.push(['six emails', 'all accepted']); return; }
            return next(n + 1);
          });
        })(1).then(function () {
          if (!smtp) { said.push(['the church’s own mailbox', 'not tried']); return; }
          return config('notification.sendEmail.method,notification.sendEmail.smtp', { notification: { sendEmail: { method: 'CUSTOM_SMTP', smtp: smtp } } }).then(function (r) {
            if (!r.ok) { said.push(['the church’s own mailbox', 'refused – ' + r.why]); return; }
            return email().then(function (e) { said.push(['one more, through the church’s own mailbox', e.ok ? 'accepted' : 'refused – ' + e.why]); });
          });
        }).then(function () { input.smtp = null; return { state: 'answered', ok: true, said: rows(said) }; });
      },
      e: function () {
        var said = [], ai = 'v1beta/' + P() + '/models/' + MODEL + ':generateContent';
        var question = function () {
          return send('open', 'POST', api('firebasevertexai', ai), { contents: [{ role: 'user', parts: [{ text: 'Answer with one word: what colour is grass?' }] }] }, { 'x-goog-api-key': made.key });
        };
        return enable(AI).then(function (r) {
          said.push(['services', r.ok ? 'on' : r.why]);
          if (!r.ok) return false;
          return patient(function () {
            return ask('POST', api('recaptchaenterprise', 'v1/' + P() + '/keys'), { displayName: 'Church & Trellis website', webSettings: { integrationType: 'SCORE', allowedDomains: [HOME] } });
          }).then(function (k) {
            said.push(['reCAPTCHA key', k.ok ? 'made' : k.why]);
            if (!k.ok) return;
            var site = String(k.json.name || '').split('/').pop(), at = 'v1/projects/' + (made.number || made.id) + '/apps/' + made.appId + '/recaptchaEnterpriseConfig';
            return patient(function () { return ask('PATCH', api('firebaseappcheck', at + '?updateMask=siteKey'), { siteKey: site }); }, 3)
              .then(function (c) { said.push(['registered in App Check', c.ok ? 'yes' : c.why]); });
          }).then(function () { return lockKey('firebasevertexai' + G); }).then(function (l) {
            said.push(['AI added to the website’s key', l.ok ? 'yes' : l.why]);
            return patient(question, 4);
          }).then(function (q) {
            if (q.ok) { said.push(['a test question', 'answered, without opening the console']); return true; }
            said.push(['a test question', q.why]);
            // What the console may do behind the scenes: give AI Logic its own service account. Then ask once more.
            return ask('POST', api('serviceusage', 'v1beta1/' + P() + '/services/firebasevertexai' + G + ':generateServiceIdentity')).then(function (s) { return finish(s, 'serviceusage', 'v1beta1'); }).then(function (s) {
              said.push(['AI’s service account', s.ok ? 'made' : s.why]);
              return s.ok ? patient(question, 3).then(function (z) { said.push(['the question again', z.ok ? 'answered' : z.why]); return z.ok; }) : false;
            });
          });
        }).then(function (ok) { return { ok: ok, said: rows(said) }; });
      }
    };
    // What a step can't do without. → '' or why it is not tried
    function lacks(id) {
      if (id === '1') return '';
      if (!made) return 'needs step 1';
      if (['8', '9', '10', 'x2', 'a', 'c', 'd', 'e'].indexOf(id) >= 0 && !made.key) return 'needs step 6';
      if (['x2', 'c', 'd'].indexOf(id) >= 0 && !made.auth) return 'needs step 7';
      if (id === 'c' && !made.google) return 'needs Google sign-in from step 7';
      if (['9', '10', 'a'].indexOf(id) >= 0 && !worked('4')) return 'needs step 4';
      if (['10', 'a'].indexOf(id) >= 0 && !worked('9')) return 'needs step 9';
      return '';
    }
    function worked(id) { var s = (got[id] || {}).state || ''; return /^worked|^answered/.test(s); }

    /* ---------- running ---------- */
    function one(id) {
      var r = got[id] || (got[id] = { tries: 0 }), t0 = now(), no = lacks(id);
      if (no) { r.state = 'not tried'; r.said = no; changed(); return Promise.resolve(); }
      busy = id; r.help = null; say('— ' + id + '. ' + LIST.filter(function (x) { return x.id === id; })[0].label);
      return Promise.resolve().then(DO[id]).catch(function (e) {
        return e && e.skip ? { state: 'not tried', said: 'passed over' } : { ok: false, said: String(e && e.message || e) };
      }).then(function (a) {
        r.said = scrub(a.said).slice(0, 1500); r.ms = now() - t0; r.tries++; r.help = a.ok ? null : a.help || null;
        r.state = a.state || (!a.ok ? 'did not work' : r.clickAt && press > r.clickAt ? 'worked with a guided click' : 'worked');
        if (r.state === 'did not work') { if (!r.first) r.first = r.said; if (r.help && r.help.link) r.clickAt = r.clickAt || press; }
        busy = ''; say('   ' + r.state + ': ' + r.said);
      });
    }
    /** What the person pressed: one thing at a time. */
    function pressed(fn) {
      if (busy) return Promise.resolve(false);
      if (!token) return Promise.reject(new Error('Press Start first.'));
      press++; busy = 'start';
      return fn().then(function () { busy = ''; changed(); return true; }, function (e) { busy = ''; changed(); throw e; });
    }
    function runAll() {
      return pressed(function () {
        var t0 = now(), waited = 0; runs++;
        var left = ORDER.filter(function (id) { return !worked(id); });
        return left.reduce(function (p, id) {
          return p.then(function () {
            var t = now();
            return one(id).then(function () {
              if (id === 'c') waited += now() - t;   // the person's own click is not counted
              // Sign-in wouldn't switch on: ask question b now, and try step 7 once more
              if (id === '7' && made && !made.auth) return one('b').then(function () { return one('7'); });
            });
          });
        }, Promise.resolve()).then(function () { spent += now() - t0 - waited; });
      });
    }
    function run(id) { return pressed(function () { return one(id); }); }

    /** Every row of the table: { id, label, auto, state, said, first, ms, help }. */
    function table() {
      var s1 = got['1'] || {}, kind = KINDS[input.kind] || '', r5 = got['5'] || {};
      var auto = {
        f: !s1.state ? null : input.kind !== 'new' ? { state: 'not tried', said: 'this account ' + (input.kind === 'used' ? kind : 'is a ' + kind) }
          : { state: 'answered', said: s1.first || 'No refusal: step 1 worked the first time' },
        g: !runs ? null : { state: 'answered', said: Math.round(spent / 1000) + ' seconds' + (runs > 1 ? ' in ' + runs + ' goes' : '') + ' (without your own clicks)' },
        h: !s1.state ? null : input.kind !== 'workspace' ? { state: 'not tried', said: 'not a Google Workspace account' } : { state: s1.state, said: s1.first || s1.said },
        x1: !r5.state ? null : { state: r5.state, said: (made && made.rulesSaid) || r5.said },
        x3: !runs ? null : { state: o.origin === 'https://' + HOME ? 'worked' : 'did not work', said: 'opened at ' + o.origin }
      };
      return LIST.map(function (l) { var r = l.auto ? auto[l.id] || {} : got[l.id] || {}; return Object.assign({ state: '', said: '' }, r, { id: l.id, label: l.label, auto: !!l.auto, said: scrub(r.said) }); });
    }
    /** The block to copy: no token, key, email address or project number. */
    function results() {
      var list = table(), bad = list.filter(function (r) { return STOP.indexOf(r.id) >= 0 && !worked(r.id); }).map(function (r) { return r.id; });
      return scrub(['Church & Trellis – trial results', 'Date: ' + new Date(now()).toISOString().slice(0, 10), 'Account: ' + (KINDS[input.kind] || '?'),
        'Country: ' + (input.country || '?') + ' (' + (input.place || '?') + ')',
        bad.length ? 'STOP before building on this: step ' + bad.join(', ') + ' did not work.' : 'Steps 1, 3, 4, 5 and 9 worked.', ''].concat(list.map(function (r) {
        return r.id.replace('x', 'check ') + ' | ' + r.label + ' | ' + (r.state || 'not tried') + ' | ' + (r.said || '-').replace(/\s+/g, ' ')
          + (r.first && r.first !== r.said ? ' | first answer: ' + r.first.replace(/\s+/g, ' ') : '') + (r.ms ? ' | ' + Math.round(r.ms / 1000) + ' s' : '');
      })).join('\n'));
    }
    /** Delete the project made in this visit, then forget the permission and hand it back to Google. */
    function remove() {
      return pressed(function () {
        if (!made) throw new Error('There is no trial project from this visit to delete.');
        return ask('DELETE', api('cloudresourcemanager', 'v3/' + P())).then(function (r) {
          if (!r.ok) throw new Error('Google did not delete it: ' + r.why);
          say('Deleted ' + made.id); made = null; ops = {}; over = true; input.smtp = null;
          if (o.revoke) o.revoke(token);
          token = '';
        });
      });
    }
    /** What the person typed. The table starts clean after a deleted project, or for another account (never while a project is there). */
    function start(v) {
      if (!made && (over || v.email !== input.email)) { got = {}; spent = 0; runs = 0; press = 0; log = []; over = false; }
      input = { client: v.client, church: v.church, country: v.country, place: (PLACES.filter(function (p) { return p[0] === v.country; })[0] || PLACES[0])[1], kind: v.kind, email: v.email, smtp: v.smtp || null };
      [v.client, v.email].concat(v.smtp ? [v.smtp.password, v.smtp.username, v.smtp.senderEmail] : []).forEach(secret);
      changed();
    }
    return {
      start: start, permit: function (t) { token = String(t || ''); changed(); },
      run: function (id) { return run(id).catch(function (e) { throw new Error(scrub(e.message)); }); },
      runAll: runAll, remove: function () { return remove().catch(function (e) { throw new Error(scrub(e.message)); }); },
      table: table, results: results, log: function () { return log.slice(); },
      state: function () { return { ready: !!token, project: made ? made.id : '', busy: busy, runs: runs, strays: strays.slice() }; },
      _guard: guard
    };
  }

  /* ---------- the page ---------- */
  function page(win) {
    var doc = win.document, $ = function (id) { return doc.getElementById(id); };
    if (win.top !== win.self) { doc.body.textContent = 'Open this page by itself, not inside another one.'; return; }
    var give = null, note = '';
    var trial = create({
      fetch: function (u, x) { return win.fetch(u, x); },
      site: function (p) { return win.fetch(p, { cache: 'no-store', credentials: 'omit' }).then(function (r) { if (!r.ok) throw new Error('The website did not give the rules file (' + r.status + ')'); return r.text(); }); },
      wait: function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); },
      now: function () { return Date.now(); },
      letters: function (n) { return Array.prototype.map.call(win.crypto.getRandomValues(new Uint8Array(n)), function (b) { return String.fromCharCode(97 + b % 26); }).join(''); },
      origin: win.location.origin,
      idToken: function () {
        return new Promise(function (yes, no) {
          give = { no: no };
          win.google.accounts.id.initialize({ client_id: $('client').value.trim(), callback: function (r) { hide(); yes(r.credential); } });
          $('google').textContent = ''; win.google.accounts.id.renderButton($('google'), { theme: 'outline', size: 'large' });
          $('click').hidden = false; $('click').scrollIntoView({ block: 'center' });
        });
      },
      revoke: function (t) { try { win.google.accounts.oauth2.revoke(t, function () {}); } catch (e) { /* it runs out by itself within the hour */ } },
      changed: function () { if (drawn) draw(); }
    }), drawn = false;
    function hide() { give = null; $('click').hidden = true; $('google').textContent = ''; }
    function tell(t) { note = t; draw(); }
    function el(tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
    function draw() {
      var s = trial.state(), list = trial.table(), body = $('rows'), ran = s.runs > 0 && !s.busy;
      $('note').textContent = note; $('note').hidden = !note;
      $('start').disabled = !!s.busy; $('all').disabled = !s.ready || !!s.busy; $('del').disabled = !s.project || !!s.busy; $('copy').disabled = !s.runs;
      $('all').textContent = s.busy ? 'Working…' : ran && s.project ? 'Run what’s left' : 'Run all';
      $('start').className = 'btn' + (s.ready ? '' : ' primary'); $('all').className = 'btn' + (s.ready && !ran ? ' primary' : ''); $('copy').className = 'btn' + (ran ? ' primary' : '');
      $('project').textContent = s.project ? 'Trial project: ' + s.project : s.strays.length ? 'Google may still be making ' + s.strays.join(', ') + '. Delete it by hand (docs/HUB-IDENTITY.md, “If something goes wrong”).' : 'No trial project at the moment.';
      body.textContent = '';
      list.forEach(function (r) {
        var li = el('li', 'row'), left = el('div', 'what'), chip = el('span', 'chip ' + (s.busy === r.id ? 'now' : /^worked|^answered/.test(r.state) ? 'good' : r.state === 'did not work' ? 'bad' : ''), s.busy === r.id ? 'working…' : r.state || 'waiting');
        left.appendChild(el('b', '', r.id.replace('x', 'Check ') + ' · ' + r.label));
        if (r.said) left.appendChild(el('span', 'said', r.said));
        if (r.help) {
          var h = el('p', 'help', r.help.text + ' ');
          if (r.help.link) { var a = el('a', '', 'Open Google’s page'); a.href = r.help.link; a.target = '_blank'; a.rel = 'noopener noreferrer'; h.appendChild(a); }
          left.appendChild(h);
        }
        li.appendChild(left); li.appendChild(chip);
        if (!r.auto) { var b = el('button', 'btn small', 'Run'); b.type = 'button'; b.disabled = !s.ready || !!s.busy; b.setAttribute('aria-label', 'Run ' + r.id + ', ' + r.label); b.onclick = function () { go(trial.run(r.id)); }; li.appendChild(b); }
        body.appendChild(li);
      });
      $('log').textContent = trial.log().join('\n');
      if (!$('block').hidden) $('block').value = trial.results();
    }
    function go(p) { note = ''; p.then(function () { draw(); }, function (e) { tell(e.message); }); }

    PLACES.forEach(function (p) { $('country').appendChild(el('option', '', p[0])); });
    Object.keys(KINDS).forEach(function (k) { var x = el('option', '', { new: 'It has never used Google Cloud', used: 'It has used Google Cloud before', workspace: 'It is a Google Workspace account' }[k]); x.value = k; $('kind').appendChild(x); });
    $('start').onclick = function () {
      var v = {}, m = {}; ['client', 'church', 'country', 'kind', 'email'].forEach(function (k) { v[k] = $(k).value.trim(); });
      ['host', 'port', 'user', 'pass', 'secure'].forEach(function (k) { m[k] = $('smtp-' + k).value.trim(); });
      if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(v.client)) return tell('Paste the client id. It ends in .apps.googleusercontent.com.');
      if (!/^[^\s@\/]+@[^\s@\/]+\.[^\s@\/]+$/.test(v.email)) return tell('Type the email address of the trial Google account.');
      if (!v.church || !v.kind) return tell('Fill in every box above.');
      if (m.host || m.user || m.pass) {
        if (!m.host || !m.user || !m.pass || !+m.port) return tell('Fill in all the boxes of the church’s own mailbox, or leave them all empty.');
        v.smtp = { senderEmail: m.user, host: m.host, port: +m.port, username: m.user, password: m.pass, securityMode: m.secure };
      }
      if (!win.google || !win.google.accounts) return tell('Google’s sign-in has not loaded yet. Wait a few seconds and press Start again.');
      note = '';
      win.google.accounts.oauth2.initTokenClient({
        client_id: v.client, scope: SCOPE, include_granted_scopes: false, prompt: 'select_account', login_hint: v.email,
        callback: function (r) {
          if (r.error || !r.access_token) return tell('Google did not give permission: ' + (r.error || 'no answer') + '. Press Start again.');
          if (String(r.scope || '').split(' ').indexOf(SCOPE) < 0) return tell('The box for Google Cloud was not ticked. Press Start again and allow it.');
          trial.start(v); trial.permit(r.access_token); $('smtp-pass').value = '';
          tell('Google said yes. Now press Run all.');
        },
        error_callback: function (e) { tell(e && e.type === 'popup_failed_to_open' ? 'The browser blocked Google’s window. Allow pop-ups for this page and press Start again.' : 'Google’s window was closed. Press Start again.'); }
      }).requestAccessToken();
    };
    $('all').onclick = function () { go(trial.runAll()); };
    $('skip').onclick = function () { var g = give; hide(); if (g) g.no({ skip: true }); };
    $('copy').onclick = function () {
      var t = trial.results(), b = $('block'); b.hidden = false; b.value = t;
      var hand = function () { b.focus(); b.select(); tell('Press Ctrl+C (⌘+C on a Mac) to copy the results below.'); };
      if (win.navigator.clipboard) win.navigator.clipboard.writeText(t).then(function () { tell('Copied. Paste it to Claude, then press Delete the trial project.'); }, hand); else hand();
    };
    $('del').onclick = function () {
      if (!win.confirm('Delete ' + trial.state().project + '? It was made by this page and holds nothing real.')) return;
      note = ''; trial.remove().then(function () { tell('Deleted. Google keeps it in its bin for 30 days and then it is gone. The results can still be copied.'); }, function (e) { tell(e.message); });
    };
    // Closing the page forgets which project is ours, so ask first
    win.addEventListener('beforeunload', function (e) { if (trial.state().project) { e.preventDefault(); e.returnValue = ''; } });
    drawn = true; draw();
  }

  return { create: create, page: page, plain: plain, HOSTS: HOSTS, NEVER: NEVER, SCOPE: SCOPE, LIST: LIST, ORDER: ORDER };
});
