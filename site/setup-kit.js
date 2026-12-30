/*
 * Church & Trellis – the setup tool's content and rules (used by site/setup.html; tested by tests/setup-kit.test.js).
 *
 * The setup tool takes a church from nothing to a working Church & Trellis: a Google account for the church, the church's copy
 * of the website on GitHub, its Firebase database, the first sign-in, the settings to do before anyone joins, and then a
 * list of everything else the church can switch on whenever it is ready ("Grow"). Everything a person types stays in
 * their own browser.
 *
 * KEEP THIS UP TO DATE (CLAUDE.md, "Setup tool"):
 * - A new part of the app (a new Hub.register id) needs a GROW item (or an essential STEP) naming it in `mods`, or a line in
 *   NOT_SETUP saying why there is nothing to set up. tests/setup-kit.test.js fails until it has one.
 * - A new feature an Administrator would want to switch on or fill in gets a GROW item (at the weekly release) with `since` = the version that
 *   brings it (major.minor): returning Administrators see it marked "New".
 * - When docs/FIREBASE-SETUP.md changes, change the matching STEP here.
 * - When something in COMING is built, move it to GROW (at the weekly release).
 * - When the middle version number goes up (the weekly release), read this file and set reviewed-for in site/setup.html (tests/versions.test.js).
 * - The countries that are not served (NOT_SERVED) are the owner's list, looked at again each January.
 * - A step must be able to be followed by another church: never send it to a guide that names Christ Church Howick's own project
 *   or copy without saying so.
 *
 * Pure: no DOM. Step and item bodies are functions of `c` (Kit.ctx(church)) returning HTML made with the helpers in H.
 */
var SetupKit = (function () {
  'use strict';
  var UPSTREAM = 'pian1966/church-hub';
  var DOCS = 'https://github.com/' + UPSTREAM + '/blob/main/docs/';

  /* ---------- small helpers ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); }
  function plain(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  /** Words of the church's name without the little ones, for addresses: "St Mary's Anglican Church, Durban" → ['st','marys','anglican','church','durban']. */
  function words(name) { return plain(name).replace(/['’]/g, '').split(/[^a-z0-9]+/).filter(Boolean); }
  var SMALL = { the: 1, of: 1, and: 1, a: 1, an: 1, in: 1, at: 1, for: 1 };
  // Words every church name has, left out when an address would be too long ("St Mark's Anglican Church, Durban" → stmarksdurban).
  var COMMON = { church: 1, anglican: 1, methodist: 1, baptist: 1, catholic: 1, presbyterian: 1, lutheran: 1, pentecostal: 1, reformed: 1,
    parish: 1, community: 1, fellowship: 1, ministries: 1, ministry: 1, congregation: 1, chapel: 1, assembly: 1, international: 1 };
  function shortWords(name, max) {
    var w = words(name).filter(function (x) { return !SMALL[x]; });
    if (w.join('').length <= max) return w;
    var s = w.filter(function (x) { return !COMMON[x]; });
    return s.length ? s : w;
  }
  function slug(name, max) {
    max = max || 30;
    var s = shortWords(name, max).join('');
    if (s.length > max) s = initials(name).toLowerCase() + (words(name).length > 1 ? words(name).slice(-1)[0] : '');
    return s.slice(0, max) || 'ourchurch';
  }
  function initials(name) { return words(name).filter(function (x) { return !SMALL[x]; }).map(function (x) { return x[0]; }).join('').toUpperCase().slice(0, 6); }

  /** Ideas for the church's Gmail address (Gmail allows letters, numbers and dots; 6–30 characters). */
  function emailIdeas(name) {
    var s = slug(name, 23), out = [s, s + '.office'];
    return out.filter(function (x, k) { return out.indexOf(x) === k && x.length >= 6; }).map(function (x) { return x.slice(0, 30) + '@gmail.com'; });
  }
  /** A GitHub username idea (letters, numbers and single hyphens; up to 39). */
  function githubIdea(name) {
    var s = shortWords(name, 20).join('-') || 'our-church';
    return s.length <= 30 ? s : slug(name, 30);
  }
  function validGithub(u) { return /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/.test(String(u || '')); }
  function validEmail(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(e || '').trim()); }
  /** The Firebase project's name (4–30 characters): "Church & Trellis" and the church's initials. */
  function projectName(name) { var i = initials(name); return ('Church & Trellis ' + (i.length >= 2 ? i : slug(name, 12))).slice(0, 30); }

  /* ---------- where the church's information is kept (Firestore locations; can't be changed later) ---------- */
  var PLACES = {
    'africa-south1': 'Johannesburg, South Africa',
    'europe-west2': 'London, United Kingdom',
    'eur3': 'Europe (Belgium and the Netherlands)',
    'nam5': 'the United States',
    'northamerica-northeast1': 'Montréal, Canada',
    'southamerica-east1': 'São Paulo, Brazil',
    'asia-south1': 'Mumbai, India',
    'asia-southeast1': 'Singapore',
    'australia-southeast1': 'Sydney, Australia'
  };
  /** The nearest place for a country (code, and its continent from js/countries.js). docs/architecture/TARGET.md section 5. */
  function place(code, continent) {
    var byCountry = { GB: 'europe-west2', US: 'nam5', CA: 'northamerica-northeast1', IN: 'asia-south1', AU: 'australia-southeast1', NZ: 'australia-southeast1' };
    if (byCountry[code]) return byCountry[code];
    if (continent === 'Africa') return 'africa-south1';
    if (continent === 'Europe') return 'eur3';
    if (continent === 'Asia') return 'asia-southeast1';
    if (continent === 'Oceania') return 'australia-southeast1';
    if (continent === 'Americas') return ['AR', 'BR', 'CL', 'CO', 'PE', 'UY', 'PY', 'BO', 'EC', 'VE'].indexOf(code) >= 0 ? 'southamerica-east1' : 'nam5';
    return 'eur3';
  }

  /* ---------- countries that are not served (the owner's list, 24 Dec 2026; looked at again each January) ----------
   * A church's list of names, phone numbers and homes could put people in danger there. js/countries.js has no address list for
   * them, so they are added to this page's own country list: a church there must be able to choose its country to be told. */
  var NOT_SERVED = {
    AF: { name: 'Afghanistan', continent: 'Asia' },
    CN: { name: 'China', continent: 'Asia' },
    ER: { name: 'Eritrea', continent: 'Africa' },
    IR: { name: 'Iran', continent: 'Asia' },
    KP: { name: 'North Korea', continent: 'Asia' }
  };
  /** The country's name when it is not served, otherwise ''. */
  function notServed(code) { return Object.prototype.hasOwnProperty.call(NOT_SERVED, code) ? NOT_SERVED[code].name : ''; }
  /** This page's country list, by continent: js/countries.js and the countries that are not served. countries: Countries. */
  function countryChoices(countries) {
    return countries.grouped().map(function (g) {
      var xs = g.countries.filter(function (c) { return !notServed(c.code); }).map(function (c) { return { code: c.code, name: c.name }; });
      Object.keys(NOT_SERVED).forEach(function (k) { if (NOT_SERVED[k].continent === g.continent) xs.push({ code: k, name: NOT_SERVED[k].name }); });
      return { continent: g.continent, countries: xs.sort(function (a, b) { return a.name.localeCompare(b.name); }) };
    });
  }
  /** Why the setup stops here – kindly, and without judging anyone. */
  function notServedNote(name) {
    return '<div class="note"><p><b>We don’t set up Church &amp; Trellis for churches in ' + esc(name) + '.</b></p>' +
      '<p>This is to keep people there safe. It is not a judgement on you or your church.</p>' +
      '<p>Church &amp; Trellis is not end-to-end encrypted: Google, which keeps the database, and anyone able to compel Google, could read a church’s list of names, phone numbers and homes. In some places that list could put people in danger.</p>' +
      '<p>We look at the list of countries again each January. Chosen the wrong country? Just change it.</p></div>';
  }

  /* ---------- Firebase's settings: read them from what Firebase shows, and write the church's settings file ---------- */
  var KEYS = ['apiKey', 'authDomain', 'projectId', 'appId'];
  var CHECK = {
    apiKey: /^AIza[0-9A-Za-z_-]{30,45}$/,
    authDomain: /^[a-z0-9-]+\.firebaseapp\.com$/,
    projectId: /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/,
    appId: /^1:\d+:web:[0-9a-f]+$/
  };
  /** Paste anything containing Firebase's `const firebaseConfig = {…}` (or just the lines) → { ok, cfg, missing }. */
  function parseConfig(text) {
    var cfg = {}, missing = [];
    KEYS.forEach(function (k) {
      var m = new RegExp('["\']?' + k + '["\']?\\s*[:=]\\s*["\'`]([^"\'`]+)["\'`]').exec(String(text || ''));
      var v = m ? m[1].trim() : '';
      if (v && CHECK[k].test(v)) cfg[k] = v; else missing.push(k);
    });
    if (cfg.projectId && cfg.authDomain && cfg.authDomain.indexOf(cfg.projectId) !== 0 && !missing.length) { /* a custom auth domain is fine */ }
    return { ok: !missing.length, cfg: cfg, missing: missing };
  }
  /** The whole js/firebase-config.js for the church's copy (same shape as the repository's file). */
  function configFile(cfg, churchName) {
    var q = function (v) { return "'" + String(v || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'"; };
    return '/*\n' +
      ' * Church & Trellis – connection to ' + String(churchName || 'the church').replace(/\*\//g, '') + '’s Firebase project.\n' +
      ' * Made by the setup tool (site/setup.html). These values are not passwords: every visitor’s browser receives them anyway.\n' +
      ' * What keeps the church’s information safe is sign-in, the security rules in firestore.rules, and the website\n' +
      ' * restriction on the key. The demo stays available at the same address with ?demo on the end.\n' +
      ' */\n' +
      'window.CHURCH_HUB_FIREBASE = window.CHURCH_HUB_FIREBASE || {\n' +
      '  apiKey: ' + q(cfg.apiKey) + ',\n' +
      '  authDomain: ' + q(cfg.authDomain) + ',\n' +
      '  projectId: ' + q(cfg.projectId) + ',\n' +
      '  appId: ' + q(cfg.appId) + ',\n' +
      '  // For "Sign in with Google" in the Android app (docs/ANDROID.md, step 3). Empty = email link only.\n' +
      "  googleWebClientId: '',\n" +
      '  // For "Ask in your own words" with AI (docs/AI-SEARCH-SETUP.md). Empty = no AI.\n' +
      "  appCheckKey: '',\n" +
      '  appCheckEnterprise: false,\n' +
      '  appCheckFirestore: false\n' +
      '};\n';
  }

  /* ---------- everything the steps need to know about one church ---------- */
  function ctx(ch, countries) {
    ch = ch || {};
    var co = countries && countries.find ? countries.find(ch.country) : null;
    var loc = ch.location || place(co ? co.code : ch.country, co ? co.continent : '');
    var gh = (ch.gh || '').trim(), cfg = ch.cfg || {};
    var site = gh ? 'https://' + gh.toLowerCase() + '.github.io/church-hub/' : '';
    return {
      name: ch.name || 'your church', short: initials(ch.name || ''), you: ch.you || '',
      countryName: notServed(ch.country) || (co ? co.name : (ch.country || '')), notServed: notServed(ch.country), location: loc, place: PLACES[loc] || loc,
      email: (ch.churchEmail || '').trim().toLowerCase(), adminEmail: (ch.adminEmail || ch.churchEmail || '').trim().toLowerCase(),
      emailIdeas: emailIdeas(ch.name || ''), githubIdea: githubIdea(ch.name || ''), projectName: projectName(ch.name || ''),
      gh: gh, repo: gh ? 'https://github.com/' + gh + '/church-hub' : '', site: site, domain: gh ? gh.toLowerCase() + '.github.io' : '',
      cfg: cfg, projectId: cfg.projectId || '', app: function (route) { return (site || 'https://' + UPSTREAM.split('/')[0] + '.github.io/church-hub/') + (route ? '#/' + route : ''); },
      fb: function (path) { return 'https://console.firebase.google.com/' + (cfg.projectId ? 'project/' + cfg.projectId + '/' + (path || 'overview') : ''); }
    };
  }

  /* ---------- HTML helpers for step bodies (setup.html wires up .copy and .open) ---------- */
  var H = {
    ui: function (s) { return '<b class="ui">' + esc(s) + '</b>'; },
    copy: function (v, label) { return '<button type="button" class="copy" data-copy="' + esc(v) + '" title="Copy">' + esc(label || v) + '<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 9h10v12H9zM5 15H4V3h12v1" fill="none" stroke="currentColor" stroke-width="2"/></svg></button>'; },
    open: function (url, label) { return '<a class="open" href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(label) + ' <span aria-hidden="true">↗</span></a>'; },
    note: function (html) { return '<p class="note">' + html + '</p>'; },
    warn: function (html) { return '<p class="warn">' + html + '</p>'; },
    ol: function (items) { return '<ol class="how">' + items.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol>'; },
    esc: esc
  };
  var ui = H.ui, copy = H.copy, open = H.open, note = H.note, warn = H.warn, ol = H.ol;
  /** The robots’ guides are written for Church & Trellis’s own church: what a church with its own copy does differently. */
  function inOwnCopy(robot) {
    return note('The guide names Church & Trellis’s own church: use your church’s copy and database wherever it does. GitHub also switches timed robots off in a copy: in the church’s copy, ' + ui('Actions') + ' → ' + ui(robot) + ' → ' + ui('Enable workflow') + '.');
  }

  /* ---------- the setup itself: chapters and steps ---------- */
  var CHAPTERS = [
    { id: 'ready', title: 'Get ready', blurb: 'The church’s own Google account, so the church – not a person – owns everything.' },
    { id: 'website', title: 'The church’s website', blurb: 'The church’s own copy of Church & Trellis, free on GitHub.' },
    { id: 'database', title: 'The church’s database', blurb: 'A private, free database on Google, near your church.' },
    { id: 'open', title: 'Connect and open', blurb: 'Tell the website where its database is, sign in, and let GitHub look after changes.' },
    { id: 'first', title: 'Before anyone joins', blurb: 'Privacy, the church’s words, services and staff.' }
  ];

  // The chapters in two groups, shown apart: the accounts and database, then what the church does inside Church & Trellis.
  var SIDES = [
    { id: 'tech', title: 'Technical setup', blurb: 'The church’s accounts, website and database.', chapters: ['ready', 'website', 'database', 'open'] },
    { id: 'people', title: 'People setup', blurb: 'What the church does inside Church & Trellis before anyone joins.', chapters: ['first'] }
  ];

  // Each step: id, chapter, title, mins, why (one sentence), body(c) → HTML, fields?, ready?(church) → true when it may be ticked.
  // `checks` marks the few steps this page can look at itself (what was typed or pasted); every other tick shows as Confirm.
  // `mods` names the app parts (Hub.register ids) a step sets up – see NOT_SETUP and the test.
  var STEPS = [
    { id: 'church', chapter: 'ready', title: 'About the church', mins: 1,
      why: 'Church & Trellis uses these to suggest addresses and choose where the church’s information is kept.',
      fields: [{ key: 'name', label: 'Church name', req: true }, { key: 'country', label: 'Country', type: 'country', req: true }, { key: 'you', label: 'Your name' }],
      body: function (c) { return c.notServed ? notServedNote(c.notServed) : note('The church’s information will be kept in <b>' + esc(c.place) + '</b>, the nearest place Google offers. You can change this until the database is made – after that it is fixed.'); },
      ready: function (ch) { return !!(ch.name && ch.country && !notServed(ch.country)); }, checks: true },

    { id: 'terms', chapter: 'ready', title: 'Read the terms', mins: 5,
      why: 'They say in plain words whose the information is, what Church & Trellis keeps about your church, and about paying.',
      fields: [{ key: 'terms', label: 'We have read the terms', type: 'tick', req: true }],
      body: function () {
        return '<p>' + open('terms.html', 'Read the terms for churches') + '</p><p>They open in a new tab. Show them to whoever in your church can agree to them, then tick the box.</p>';
      },
      ready: function (ch) { return !!ch.terms; } },

    { id: 'gmail', chapter: 'ready', title: 'A Google account for the church', mins: 10,
      why: 'Whoever owns this account owns the church’s information, so it must belong to the church, not to you.',
      fields: [{ key: 'churchEmail', label: 'The church’s Google email', type: 'email', req: true }],
      body: function (c) {
        return '<p>Already have one the church office controls? Type it below and tick this step. Otherwise:</p>' + ol([
          open('https://accounts.google.com/signup', 'Create a Google account') + ' – it opens in a new tab.',
          'If Google asks what the account is for, choose the one for <b>personal use</b>. A free Gmail address is all Church & Trellis needs – you don’t need to pay for Google Workspace.',
          'First and last name: the church’s name, for example ' + ui(c.name) + '. If Google asks for a birthday and gender, give those of the adult who looks after the account.',
          'Choose an address. Ideas (tap one to copy it): ' + c.emailIdeas.map(function (e) { return copy(e.replace('@gmail.com', ''), e); }).join(' '),
          'If Google asks for a phone number, use the <b>church office’s</b>, so the account never depends on one person’s phone.',
          'Write the password on paper and keep it in the church safe (or the church’s password manager). <b>Never type it into this tool.</b>'
        ]);
      },
      ready: function (ch) { return validEmail(ch.churchEmail); } },

    { id: 'safety', chapter: 'ready', title: 'Keep the account safe', mins: 5,
      why: 'If the church loses this account it loses its database, so give it a second way in.',
      body: function () {
        return ol([
          open('https://myaccount.google.com/signinoptions/two-step-verification', 'Turn on 2-Step Verification') + ', signed in as the church’s account.',
          'On the same page, print the ' + ui('Backup codes') + ' and keep them with the password.',
          open('https://myaccount.google.com/recovery/email', 'Add a recovery email') + ' of a second trusted person (a warden, elder or treasurer).'
        ]);
      } },

    { id: 'github', chapter: 'website', title: 'A GitHub account for the church', mins: 5,
      why: 'GitHub gives the church a free website address for Church & Trellis. No programming involved.',
      fields: [{ key: 'gh', label: 'The church’s GitHub username', req: true, check: 'github', idea: 'githubIdea' }],
      body: function (c) {
        return ol([
          open('https://github.com/signup', 'Create a GitHub account') + ' with ' + (c.email ? copy(c.email) : 'the church’s Google email') + '.',
          'Username idea: ' + copy(c.githubIdea) + ' – it becomes part of the church’s web address.',
          'GitHub emails a code to the church’s address: type it on GitHub’s page. Choose the free plan if asked. Keep the password with the Google one.'
        ]) + (c.gh ? note('Your church’s address will be <b>' + esc(c.site) + '</b>') : '');
      },
      ready: function (ch) { return validGithub(ch.gh); } },

    { id: 'copy', chapter: 'website', title: 'Make the church’s copy of Church & Trellis', mins: 3,
      why: 'The church gets its own copy, so its address and settings are its own.',
      body: function (c) {
        return ol([
          'Sign in to GitHub as ' + (c.gh ? ui(c.gh) : 'the church') + '.',
          open('https://github.com/' + UPSTREAM + '/fork', 'Make our copy') + ' – GitHub calls this a “fork”.',
          'Leave the name as ' + ui('church-hub') + ' and click ' + ui('Create fork') + '.',
          (c.repo ? open(c.repo + '/actions', 'Open the copy’s Actions tab') : 'In the church’s copy, click ' + ui('Actions')) + ' and click ' + ui('I understand my workflows, go ahead and enable them') + '. GitHub switches this off in a new copy, and the church’s copy needs it to publish its website.'
        ]);
      } },

    { id: 'pages', chapter: 'website', title: 'Let GitHub publish the church’s website', mins: 3,
      why: 'A church’s website and its database rules must always change together, so GitHub publishes both for you, starting here with the website.',
      body: function (c) {
        return ol([
          (c.repo ? open(c.repo + '/settings/pages', 'Open the website settings') : 'In the church’s copy, click ' + ui('Settings') + ' → ' + ui('Pages')) + '.',
          'Under ' + ui('Build and deployment') + ', Source: choose ' + ui('GitHub Actions') + '. It is saved at once; you don’t need any of the suggestions GitHub shows below it.',
          (c.repo ? open(c.repo + '/actions/workflows/publish.yml', 'Open Publish the app') : 'Click ' + ui('Actions') + ' → ' + ui('Publish the app')) + ', then click ' + ui('Run workflow') + ' and the green ' + ui('Run workflow') + ' button. From now on this happens by itself after every change.',
          'After a minute or two the church’s address works: ' + (c.site ? copy(c.site) : 'https://<username>.github.io/church-hub/') + '.'
        ]) + note('It shows a sign-in page that doesn’t work yet. That’s expected – it isn’t connected to your church’s database until “Connect the website to the database”. Don’t sign in there yet.');
      } },

    { id: 'fb-project', chapter: 'database', title: 'Create the database’s home', mins: 3,
      why: 'Firebase is Google’s free service that keeps the church’s information private and in sync on every phone.',
      body: function (c) {
        return ol([
          open('https://console.firebase.google.com', 'Open Firebase') + ' and check the round picture at the top right is the <b>church’s</b> account' + (c.email ? ' (' + esc(c.email) + ')' : '') + '.',
          'Click ' + ui('Create a project') + '. A brand new account may show ' + ui('Get started by setting up a Firebase project') + ' instead.',
          'Name: ' + copy(c.projectName) + '. Click ' + ui('Continue') + '.',
          'Switch off anything about <b>Gemini</b> (AI assistance), the <b>Google Developer Program</b> and <b>Google Analytics</b>. They may start switched on, and Church & Trellis needs none of them. ' + ui('Continue') + ' if asked.',
          'Click ' + ui('Create project') + ', wait, then ' + ui('Continue') + '.'
        ]) + note('The church stays on the free <b>Spark</b> plan. Don’t add a bank card.');
      } },

    { id: 'fb-db', chapter: 'database', title: 'Make the database', mins: 3,
      why: 'Keeping it near the church makes it quick, and keeps people’s details where privacy law expects.',
      body: function (c) {
        return ol([
          'In the menu on the left, open ' + ui('Databases & Storage') + ' → ' + ui('Firestore') + ' (older screens: ' + ui('Build') + ' → ' + ui('Firestore Database') + ').',
          'Click ' + ui('Create database') + '. If asked for an edition, choose ' + ui('Standard edition') + ' → ' + ui('Next') + '.',
          'Database ID: leave it as ' + ui('(default)') + '.',
          'Location: choose ' + copy(c.location, c.location + ' – ' + c.place) + ' → ' + ui('Next') + '.',
          'Choose ' + ui('Start in production mode') + ' and click ' + ui('Create') + '.'
        ]) + warn('The place can’t be changed later. Check it says <b>' + esc(c.place) + '</b> before clicking Create.');
      } },

    { id: 'fb-signin', chapter: 'database', title: 'Switch on signing in', mins: 4,
      why: 'People sign in with Google, with a link sent to their email or, if they have no email, with a PIN they choose.',
      body: function (c) {
        return ol([
          'In the left menu open ' + ui('Security') + ' → ' + ui('Authentication') + ' (older: ' + ui('Build') + ' → ' + ui('Authentication') + '). Click ' + ui('Get started') + '.',
          ui('Sign-in method') + ' → ' + ui('Google') + ' → switch ' + ui('Enable') + ' on → choose the church’s email as support email → ' + ui('Save') + '.',
          ui('Add new provider') + ' → ' + ui('Email/Password') + ' → switch on <b>both</b> ' + ui('Email/Password') + ' and ' + ui('Email link (passwordless sign-in)') + ' → ' + ui('Save') + '.',
          ui('Add new provider') + ' → ' + ui('Anonymous') + ' → switch it on (leave any clean-up box unticked) → ' + ui('Save') + '. This lets members with no email use a code from the office to choose a PIN; on its own it lets nobody see anything.',
          ui('Settings') + ' tab → ' + ui('Authorized domains') + ' → ' + ui('Add domain') + ' → ' + (c.domain ? copy(c.domain) : '<i>your GitHub username</i>.github.io') + ' → ' + ui('Add') + '.'
        ]) + warn('Before you tick this: on ' + ui('Sign-in method') + ', check that <b>Google</b>, <b>Email/Password</b> and <b>Anonymous</b> all say Enabled. Without the last two, sign-in codes and PINs don’t work.');
      } },

    { id: 'fb-web', chapter: 'database', title: 'Get the database’s address', mins: 3,
      why: 'Firebase gives four lines that tell the church’s website which database is its own.',
      fields: [{ key: 'cfgText', label: 'Paste what Firebase shows', type: 'config', req: true }],
      body: function () {
        return ol([
          'Click the ' + ui('gear') + ' (Settings) at the top left → ' + ui('Project settings') + ' (or ' + ui('General') + ').',
          'Scroll to ' + ui('Your apps') + ' and click the web icon ' + ui('</>') + '.',
          'Nickname: ' + copy('Church & Trellis website') + '. Don’t tick Firebase Hosting. Click ' + ui('Register app') + '.',
          'If it offers ' + ui('npm') + ', ' + ui('CDN') + ' or ' + ui('Config') + ', choose ' + ui('Config') + '. Select all the code Firebase shows, copy it, and paste it in the box below.'
        ]) + note('These lines are not passwords – every visitor’s phone receives them. Sign-in and the security rules keep the information safe.');
      },
      ready: function (ch) { return parseConfig(ch.cfgText).ok; }, checks: true },

    { id: 'fb-admin', chapter: 'database', title: 'Make yourself the first Administrator', mins: 3,
      why: 'Church & Trellis only lets in people on its access list. The first name goes on by hand; after that you add people inside Church & Trellis.',
      fields: [{ key: 'adminEmail', label: 'The email you will sign in with', type: 'email', req: true }],
      body: function (c) {
        var e = c.adminEmail || 'your email';
        return ol([
          (c.projectId ? open(c.fb('firestore/databases/-default-/data'), 'Open the database') : 'Open ' + ui('Firestore') + ' → ' + ui('Data')) + '.',
          'Click ' + ui('+ Start collection') + '. Collection ID: ' + copy('roles') + ' → ' + ui('Next') + '.',
          'Document ID: ' + copy(e) + ' (all small letters).',
          'Field: ' + copy('role') + ', Type ' + ui('string') + ', Value: ' + copy('admin') + '. Click ' + ui('Save') + '.'
        ]);
      },
      ready: function (ch) { return validEmail(ch.adminEmail || ch.churchEmail); } },

    { id: 'fb-rules', chapter: 'database', title: 'Publish the security rules', mins: 2,
      why: 'The rules decide who may see what – for example, only pastors read pastoral notes.',
      body: function (c) {
        return ol([
          '<button type="button" class="copy rules" data-rules="1">Copy the rules</button> – Church & Trellis puts the latest rules on your clipboard.',
          (c.projectId ? open(c.fb('firestore/databases/-default-/security/rules'), 'Open the rules page') : 'Open ' + ui('Firestore') + ' → ' + ui('Rules')) + '.',
          'Click in the editor, select everything (' + ui('Ctrl+A') + ', or ' + ui('⌘+A') + ' on a Mac) and paste (' + ui('Ctrl+V') + ' / ' + ui('⌘+V') + ').',
          'Click ' + ui('Publish') + '.'
        ]) + note('You paste them by hand only this once. Later in this setup GitHub takes over, so that the rules always change together with the website.');
      } },

    { id: 'fb-index', chapter: 'database', title: 'Make one index for the roster', mins: 3,
      why: 'With it, people’s phones fetch only what changed on the roster. It keeps the church inside Google’s free allowance for longer. Without it everything works, but each phone fetches much more.',
      body: function (c) {
        return ol([
          (c.projectId ? open(c.fb('firestore/databases/-default-/indexes'), 'Open the indexes page') : 'Open ' + ui('Firestore') + ' → ' + ui('Indexes')) + '.',
          'On the ' + ui('Composite') + ' tab, click ' + ui('Create index') + '.',
          'Collection ID: ' + copy('assignments') + '.',
          'First field: ' + copy('state') + ', ' + ui('Ascending') + '. Add another field: ' + copy('_at') + ' (with the line in front), ' + ui('Ascending') + '.',
          'Query scope: ' + ui('Collection') + '. Click ' + ui('Create') + '. After a few minutes it says ' + ui('Enabled') + '.'
        ]);
      } },

    { id: 'fb-key', chapter: 'database', title: 'Let only the church’s website use it', mins: 3,
      why: 'This stops other websites from borrowing the church’s database address.',
      body: function (c) {
        return ol([
          open('https://console.cloud.google.com/apis/credentials' + (c.projectId ? '?project=' + c.projectId : ''), 'Open the keys page') + ' (signed in as the church’s account' + (c.projectId ? '' : '; choose the Church & Trellis project at the top') + ').',
          'Under ' + ui('API Keys') + ', click ' + ui('Browser key (auto created by Firebase)') + '.',
          'Under ' + ui('Application restrictions') + ' choose ' + ui('Websites') + ', then ' + ui('Add') + ' each of these: ' +
            copy(c.domain ? 'https://' + c.domain + '/*' : 'https://<username>.github.io/*') + ' ' + copy(c.projectId ? 'https://' + c.projectId + '.firebaseapp.com/*' : 'https://<project>.firebaseapp.com/*'),
          'Click ' + ui('Save') + '. It takes a few minutes to work.'
        ]);
      } },

    { id: 'connect', chapter: 'open', title: 'Connect the website to the database', mins: 3,
      why: 'One small file tells the church’s copy of Church & Trellis where its database is.',
      body: function (c) {
        return ol([
          '<button type="button" class="copy file" data-file="1">Copy the church’s settings file</button>',
          (c.repo ? open(c.repo + '/edit/main/js/firebase-config.js', 'Open the file on GitHub') : 'Open ' + ui('js/firebase-config.js') + ' in the church’s copy and click the pencil') + ' (signed in as ' + (c.gh ? esc(c.gh) : 'the church') + ').',
          'Click in the file, select everything (' + ui('Ctrl+A') + ' / ' + ui('⌘+A') + ') and paste (' + ui('Ctrl+V') + ' / ' + ui('⌘+V') + ').',
          'Click ' + ui('Commit changes…') + ', keep ' + ui('Commit directly to the main branch') + ', then ' + ui('Commit changes') + '. GitHub publishes the website again by itself.'
        ]);
      } },

    { id: 'signin', chapter: 'open', title: 'Sign in for the first time', mins: 3,
      why: 'You become the church’s first Administrator, and Church & Trellis sets up its starter settings.',
      body: function (c) {
        return ol([
          'Wait two minutes after connecting the website, then ' + open(c.app(), 'Open Church & Trellis') + '. You should see ' + ui('Sign in') + '.',
          'Click ' + ui('Sign in with Google') + ' and choose ' + (c.adminEmail ? ui(c.adminEmail) : 'the email from “first Administrator”') + ' (or use ' + ui('Email me a link') + ').',
          'Church & Trellis says ' + ui('Set up Church & Trellis') + ': check the church’s name, type your name and click ' + ui('Set up') + '.'
        ]) + note('Bookmark this page – it is your church’s own Church & Trellis. When you invite people from inside Church & Trellis, the invitation carries this address for you, so there is nothing to copy.') + note('Seeing the demo instead? The browser kept the old page – wait a minute and refresh. Seeing “No access yet”? Check the email in the first-Administrator step matches exactly.');
      } },

    { id: 'autorules', chapter: 'open', title: 'Let GitHub publish the security rules', mins: 10,
      why: 'A church’s website and its database rules must always change together, and after this one-time step they do so by themselves.',
      body: function (c) {
        return ol([
          open('https://console.cloud.google.com/iam-admin/serviceaccounts' + (c.projectId ? '?project=' + c.projectId : ''), 'Open the service accounts page') + ' (signed in as the church’s account). Check that the top of the page shows the church’s own project' + (c.projectId ? ' (' + esc(c.projectId) + ' or the name you gave it)' : '') + '. Leave the account called ' + ui('firebase-adminsdk') + ' alone – it can do everything.',
          'Click ' + ui('+ Create service account') + '. Name: ' + copy('GitHub rules publisher') + ' → ' + ui('Create and continue') + '.',
          'Give it these three roles and no others, typing each name in the role box’s search (' + ui('Add another role') + ' between them): ' + copy('Firebase Rules Admin') + ' ' + copy('Service Account User') + ' ' + copy('Service Usage Consumer') + ' → ' + ui('Continue') + ' → ' + ui('Done') + '.',
          'Click the new account → ' + ui('Keys') + ' → ' + ui('Add key') + ' → ' + ui('Create new key') + ' → ' + ui('JSON') + ' → ' + ui('Create') + '. A small file downloads.',
          (c.repo ? open(c.repo + '/settings/secrets/actions', 'Open the copy’s secrets page') : 'In the church’s copy, click ' + ui('Settings') + ' → ' + ui('Secrets and variables') + ' → ' + ui('Actions')) + ' → ' + ui('New repository secret') + '. Name: ' + copy('FIREBASE_RULES_KEY') + '. Secret: open the downloaded file in Notepad (or TextEdit), copy everything, paste it there → ' + ui('Add secret') + '.',
          'Delete the downloaded file, then empty the Recycle Bin (or Trash).',
          (c.repo ? open(c.repo + '/actions/workflows/publish-rules.yml', 'Open Publish database rules') : 'Click ' + ui('Actions') + ' → ' + ui('Publish database rules')) + ' → ' + ui('Run workflow') + ' → the green ' + ui('Run workflow') + ' button. After a few minutes it shows a green tick and the note ' + ui('Rules published') + '.'
        ]) + warn('The downloaded file is secret, like a password: it goes only into that one box on GitHub. Never email it, send it in a chat or paste it into this tool.') +
          note('A yellow “Rules not published” means the secret’s name isn’t exactly right. A red cross: send the person helping you a picture of the page.');
      } },

    { id: 'tell', chapter: 'open', title: 'Tell Church & Trellis you have started', mins: 2,
      why: 'Church & Trellis’s office accepts a church’s prayer card, or its counts, only from a website address it has been told about.',
      body: function (c) {
        return ol([
          'Copy the church’s website address: ' + (c.site ? copy(c.site) : '(it shows here once the church’s GitHub username is filled in)'),
          'Send it, with the church’s name, to the person helping you. No one helping you? Email it to <a href="mailto:hello@churchandtrellis.com">hello@churchandtrellis.com</a>.'
        ]) + note('They add your address at the office. Once it is there you can register your church on its Subscription page; its daily counts are for the church as a whole, never with anyone’s name. Sharing prayer cards between churches is not switched on yet – this gets you ready. Send only the address and the church’s name, never a password or a key.');
      } },

    { id: 'privacy', chapter: 'first', title: 'Privacy first', mins: 10, mods: ['privacy'],
      why: 'Before anyone’s details go in, name who looks after privacy and publish the church’s privacy notice.',
      route: 'privacy',
      body: function (c) {
        return ol([
          open(c.app('privacy'), 'Open Privacy') + ': under ' + ui('Information Officer') + ' tap ' + ui('Edit') + ' and fill it in. Then read the privacy notice, change what doesn’t fit your church, and tap ' + ui('Save notice') + '.',
          'Accept Google’s data processing terms: ' + (c.projectId ? open(c.fb('settings/general'), 'Project settings') : 'Firebase → Project settings') + ' → look for ' + ui('Data privacy') + ' / ' + ui('Data processing terms') + '.'
        ]);
      } },

    { id: 'settings', chapter: 'first', title: 'The church’s name, colour and words', mins: 5, mods: ['settings'],
      why: 'Church & Trellis speaks your church’s language – Rector or Pastor, Parishioner or Member.',
      body: function (c) {
        return ol([
          open(c.app('settings/general'), 'Settings → General') + ' – check the church’s name and country, then give the spot where it meets as latitude and longitude (Church & Trellis checks it with OpenStreetMap, so even a church with no street address can be found by the churches that pray for it).',
          open(c.app('settings/colours'), 'Appearance') + ' – choose the church’s colour and page pictures, and which seasons of the church year get a picture of their own (each person can then choose their own under ' + ui('Me → Appearance') + ').',
          open(c.app('settings/terminology'), 'Terminology (Church Words)') + ' – choose your kind of church, then change any word.'
        ]);
      } },

    { id: 'services', chapter: 'first', title: 'Service times', mins: 5,
      why: 'Rosters, the calendar and the service outlines all start from the church’s services.',
      body: function (c) { return ol([open(c.app('settings/services'), 'Open Church Services') + ' and add each regular service: its name, day, time and venue.']); } },

    { id: 'access', chapter: 'first', title: 'Who can see what', mins: 5,
      why: 'Decide what members and visitors may see of each other – phone numbers, addresses, groups.',
      body: function (c) {
        return ol([
          open(c.app('settings/access'), 'Settings → Access and roles') + ' – one page: a card for each kind of person says what they see and can do (with View as to check).',
          'On the same page: tick which contact details each kind of access sees, what Pastors can do (and who the Senior Pastor is), and what attendees – people who aren’t Church Partners – may do.'
        ]);
      } },

    { id: 'staff', chapter: 'first', title: 'Invite the staff', mins: 10, mods: ['people'],
      why: 'A small trial with two or three staff first catches surprises before the whole church joins.',
      body: function (c) {
        return ol([
          open(c.app('people'), 'Open People') + ' → ' + ui('Add person') + '. Fill in their email, choose their ' + ui('App access') + ' (Administrator, Pastor, Roster coordinator…) and tap ' + ui('Add person') + '.',
          'Tell them the church’s address ' + (c.site ? copy(c.site) : '') + ' and to sign in with that email.',
          'Try things together with made-up people before the real records go in.'
        ]);
      } },

    { id: 'owner2', chapter: 'first', title: 'A second owner for the database', mins: 3,
      why: 'If the church’s Google account is ever lost, a second owner can still get in.',
      body: function (c) {
        return ol([
          (c.projectId ? open(c.fb('settings/iam'), 'Open Users and permissions') : 'Firebase → ' + ui('Project settings') + ' → ' + ui('Users and permissions')) + '.',
          ui('Add member') + ': the Google email of a trusted leader (the Rector, a warden or the treasurer). Role: ' + ui('Owner') + '. ' + ui('Add member') + '.'
        ]) + note(open(c.app(), 'Open Church & Trellis and carry on there') + '. For rosters, ' + ui('Home') + ' shows ' + ui('Getting started with rosters') + ' with the next thing to do.');
      } }
  ];

  /* ---------- Grow: what the church can switch on or fill in whenever it is ready ---------- */
  // id, group, title, what (one sentence), how(c) → HTML, mods (Hub.register ids), since (major.minor), every (days) for repeating jobs.
  // optional: marked so on the page. The Serving items are in the order of Getting started with rosters (js/getting-started.js).
  var GROUPS = [
    { id: 'people', title: 'People' }, { id: 'groups', title: 'Groups' }, { id: 'serving', title: 'Serving' },
    { id: 'talk', title: 'Messages' }, { id: 'office', title: 'Office and staff' }, { id: 'records', title: 'Records' },
    { id: 'extras', title: 'Extras' }, { id: 'care', title: 'Keep it up to date' }
  ];
  var GROW = [
    { id: 'elvanto', group: 'people', title: 'Bring people across from your old system', mods: ['import'], since: '0.1',
      what: 'Moving from another church management system? Bring everyone across, with households, groups and serving, in one go.',
      how: function (c) { return ol([open(c.app('import'), 'Open Import') + ' and follow the steps on the screen.']); } },
    { id: 'people', group: 'people', title: 'Add the church’s people and households', mods: ['people'], since: '0.1',
      what: 'Everyone in one place: households, children with their guardians, birthdays and anniversaries.',
      how: function (c) { return ol([open(c.app('people'), 'Open People') + ' → ' + ui('Add person') + '. Couples sharing one email can share a sign-in.']); } },
    { id: 'partners', group: 'people', title: 'Church Partners and the membership application', mods: ['me'], since: '0.70',
      what: 'Invite people to become Church Partners, with your declaration and documents to read.',
      how: function (c) { return ol([open(c.app('settings/application'), 'Membership application') + ' – write the declaration and add the documents.', open(c.app('people/applications'), 'Applications') + ' – invite people and answer their applications.']); } },
    { id: 'care', group: 'groups', title: 'Care Groups', mods: ['care', 'groups'], since: '0.1',
      what: 'Every person cared for: a carer for each group, so no one falls through the cracks.',
      how: function (c) { return ol([open(c.app('groups'), 'Open Groups') + ' → ' + ui('Care Groups') + ' → add a group and its carer.']); } },
    { id: 'life', group: 'groups', title: 'Midweek Groups (Bible studies, life groups)', mods: ['life'], since: '0.1',
      what: 'Groups with a leader, members, when and where they meet, and messages to the group.',
      how: function (c) { return ol([open(c.app('settings/apps'), 'Settings → Apps') + ': switch on Midweek Groups.', open(c.app('groups'), 'Open Groups') + ' → ' + ui('Midweek Groups') + ' → add the groups.']); } },
    { id: 'life-online', group: 'groups', title: 'Midweek Groups online: this week’s links', mods: ['life'], since: '0.99',
      what: 'Group leaders post the week’s meeting link (Google Meet, Zoom, YouTube) and notes: the group gets them in Messages, with a card on Home on the day. A live-streamed study can be open to the whole church.',
      how: function (c) { return ol(['Switch on Midweek Groups and give each group a leader (above).', 'Tell the leaders: ' + open(c.app('groups'), 'Groups') + ' → ' + ui('Midweek Groups') + ' → ' + ui('Post this week’s links') + '. The Google Meet link is remembered, so most weeks only the notes are new.']); } },
    { id: 'life-find', group: 'groups', title: 'Midweek Groups: let people find a group and ask to join', mods: ['life'], since: '0.158',
      what: 'Anyone who signs in sees a Find a group list on the Midweek Groups page – each group’s name, day, time, leaders and where it meets (a home shows only its town, never its street) – and can ask to join with a short note. The group’s leaders, Administrators and Pastors add the person or answer Not now; the church secretary sees every request but cannot answer. No group shows until its leaders switch it on.',
      how: function (c) { return ol(['Tell the leaders: ' + open(c.app('groups'), 'Groups') + ' → ' + ui('Midweek Groups') + ' → ' + ui('When and where') + ' → switch on ' + ui('Show in Find a group') + '. It takes effect the next time an Administrator or a Pastor opens Church & Trellis.',
        'Requests to join show on the group, under To do on Home, and in one list under ' + ui('Asking to join') + ' on the Midweek Groups page.', 'The church secretary (who sees every request but cannot answer) is chosen under ' + ui('Designated jobs') + ' in ' + open(c.app('settings/access'), 'Settings → Access and roles') + '.']); } },
    { id: 'leaders', group: 'groups', title: 'Leadership: Council, elders, leaders', mods: ['leaders'], since: '0.1',
      what: 'The church’s leadership bodies, with roles, titles and portfolios.',
      how: function (c) { return ol([open(c.app('groups'), 'Open Groups') + ' → ' + ui('Leadership') + '.']); } },
    { id: 'custom', group: 'groups', title: 'Staff and your own groups', mods: ['customgroups', 'staffgroup'], since: '0.80',
      what: 'A Staff group that keeps itself up to date, plus any other groups you need (choir, youth leaders…).',
      how: function (c) { return ol([open(c.app('groups'), 'Open Groups') + ' and add a group.']); } },
    { id: 'service-dates', group: 'serving', optional: true, title: 'Choose who sets service dates', mods: ['rosters'], since: '0.142',
      what: 'Upcoming Sundays and special services are added, changed and cancelled under Rosters → Service dates. Administrators, Roster coordinators and Pastors can do this already; add the church secretary if she is not one of them.',
      how: function (c) { return ol([open(c.app('settings/services'), 'Open Settings → Church Services') + ' and, under ' + ui('Who hears about roster replies') + ', add the church secretary. Everyone added there can also set service dates and hears when a volunteer can’t serve.',
        open(c.app('rosters/dates'), 'Open Rosters → Service dates') + ' to add the coming weeks, or every date to the end of the roster.']); } },
    { id: 'teams', group: 'serving', optional: true, title: 'Serving departments and positions', mods: ['rosters'], since: '0.1',
      what: 'Departments and positions – one tap adds a short starter set (Welcome, Music, Children and Tea) that you can change.',
      how: function (c) { return ol([open(c.app('rosters/teams'), 'Open Rosters → People and positions') + ' and tap ' + ui('Use the starter departments') + ', or ' + ui('Add the first department') + ' to make your own.', 'Put the departments in the order of your service: drag a department by the dots beside its name (the roster follows that order).']); } },
    { id: 'serve', group: 'serving', optional: true, title: 'Serve: people offer to join a position', mods: ['serve'], since: '0.140',
      what: 'Everyone gets a Serve page with a card for each role. They ask to join, and the department’s leader or the roster coordinator says yes or not now – or, for roles you open to all, they are in the position at once. Someone new gets a welcome with three things to do.',
      how: function (c) { return ol([open(c.app('rosters/teams'), 'Open Rosters → People and positions') + ', tap a position’s name and find ' + ui('How people join') + '.',
        'Tap ' + ui('Anyone can join') + ' for roles that need no check, and ' + ui('Needs a child-protection check first') + ' for roles with children.',
        'In the same window, fill in ' + ui('What it involves') + ': the words people read on ' + ui('Serve') + '.']); } },
    { id: 'serving-teams', group: 'serving', optional: true, title: 'Teams: people who always serve together', mods: ['rosters', 'serve'], since: '0.159',
      what: 'A team is a few people who serve together in one department, such as a band: its own services, how often it serves (every week, every two weeks, certain Sundays…), and what happens when someone is away. Two teams in a department take turns by themselves, and when a roster is filled the team whose turn it is is offered first. The church office and a department’s leaders (while they roster it) set teams up; volunteers see their team on Me → Serving and can ask to join one on Serve. Nobody is told until a roster is published.',
      how: function (c) { return ol([open(c.app('rosters/teams'), 'Open Rosters → People and positions') + ' and find the department’s card.',
        'Once people are in its positions, tap ' + ui('Group people into a team') + ' at the foot of the card (after the first, ' + ui('New team') + ' under ' + ui('Teams') + '). Tap the people in their positions and the services, then ' + ui('Create team') + '.',
        'To put a team on a Sunday, tap its name under the date on ' + ui('Rosters') + '; when you fill the roster with ' + ui('Fill all of …') + ' (the button names the month), the teams take their turns.', 'When someone asks to join a team, it shows on the team’s card: ' + ui('Add to the team') + ' or ' + ui('Not now') + '.']); } },
    { id: 'serving-conflicts', group: 'serving', optional: true, title: 'Conflicts: positions one person can’t do at the same service', mods: ['rosters', 'me'], since: '0.160',
      what: 'Some positions can’t be done by one person at one service, such as Tea duty and Drums. The church office sets each pair once; the roster then asks for an Okay before it puts one person on both, and filling the roster with one tap never does it for a volunteer. Administrators can switch on, in the same panel, that filling the roster may give one person more than one position at a service, and list volunteers who are happy to cover two positions that conflict when nobody else can. Volunteers choose for themselves on Me → Serving whether they are happy to serve at more than one service on the same day. Until the switch is on, filling the roster works as it always did.',
      how: function (c) { return ol([open(c.app('rosters/teams'), 'Open Rosters → People and positions') + '.',
        'Tap ☰ beside a position, tap ' + ui('Conflicts with…') + ', and tap each position that conflicts with it. The ' + ui('Conflicts') + ' panel under ' + ui('Set up') + ' lists every pair.',
        'Administrators: in that panel, switch on ' + ui('Let Suggest give one person more than one position at a service') + ' when you are ready, and add the volunteers who are happy to cover.']); } },
    { id: 'roster-drafts', group: 'serving', optional: true, title: 'Draft rosters and department leaders', mods: ['rosters'], since: '0.139',
      what: 'Make next month’s roster as a draft that nobody sees or hears about until you check it and publish. Each department can be rostered by its own leaders, who see only their department’s roles (and other days away as “Away”, never why) and may start the next roster early. After publishing, changes wait for you to choose Send updates or Don’t tell them.',
      how: function (c) { return ol([open(c.app('rosters'), 'Open Rosters') + '. A new church has drafts from the first time an Administrator opens Rosters. Only if your church already has scheduled positions: ' + ui('Set up') + ' → ' + ui('Prepare existing rosters') + ', once. Nothing changes for anyone, and nobody is told.',
        'Under ' + ui('Set up') + ' → ' + ui('How often rosters are made') + ', choose how often rosters are made (every month, quarter, six months or year) and when they are due. The next roster then opens by itself as a draft on the reminder date.',
        open(c.app('rosters/setup'), 'Open Rosters → Set up') + ' and, under ' + ui('Who rosters each department') + ', for a department whose leaders should roster it, tap ' + ui('Let a leader roster …') + ' (the button names the department) and choose the person.',
        'Decide whether ' + ui('Allow leaders to edit after publishing') + ' should be on (on the same card, under the departments).']); } },
    { id: 'team-decline', group: 'serving', optional: true, title: 'What happens when someone can’t make it', mods: ['rosters'], since: '0.144',
      what: 'Each department chooses what happens when someone serving in it can’t make a service they are scheduled for: tell their leader, ask the next free person one at a time, or ask everyone in the position. Roster coordinators, Administrators, Pastors and a department’s own leaders can change it. “Ask the next free person” works only when Messages is switched on.',
      how: function (c) { return ol([open(c.app('rosters/setup'), 'Open Rosters → Set up') + ' and find the department under ' + ui('Who rosters each department') + '.',
        'Under ' + ui('When someone can’t make it') + ', choose ' + ui('Tell my leader') + ', ' + ui('Ask the next free person') + ' or ' + ui('Ask everyone in this position') + '. A department’s own leaders find the same choice on their Rosters page.']); } },
    { id: 'roster-rhythm', group: 'serving', optional: true, title: 'How often rosters are made, and asking departments for days away', mods: ['rosters'], since: '0.145',
      what: 'Choose whether rosters are made every month, quarter, six months or year, the day each one is due, and how many days before to remind leaders. Department leaders and the church office then see a card on Home to ask their department for dates they are away.',
      how: function (c) { return ol([open(c.app('rosters/setup'), 'Open Rosters → Set up') + ' → ' + ui('How often rosters are made') + ' and choose ' + ui('Every month') + ', ' + ui('Every quarter') + ', ' + ui('Every six months') + ' or ' + ui('Every year') + '.', 'Check the due day and the reminder days, then tap ' + ui('Save') + '.']); } },
    { id: 'rosters', group: 'serving', optional: true, title: 'Make the first roster', mods: ['rosters'], since: '0.1',
      what: 'Church & Trellis fills the roster fairly, keeps families together and asks volunteers in Messages – and someone who can’t make it can ask a free volunteer to take their place. Volunteers see who else is serving with them (Settings → Church Services can switch that off).',
      how: function (c) { return ol([open(c.app('rosters'), 'Open Rosters') + '. Before filling a new term, ' + ui('More') + ' → ' + ui('Ask who’s away…') + ' (or ' + ui('Ask who’s away') + ' at the top of a draft roster) asks every volunteer to add their days away or say they’re free.', 'Tap ' + ui('Start a draft for …') + ' (the button names the month) first: volunteers don’t see a draft. The roster goes to that month. Tap ' + ui('Fill all of …') + ' to fill the whole month, or ' + ui('One week at a time') + ', look at the suggestions and tap ' + ui('Keep these') + '. If a service is cancelled, tap ' + ui('Cancel this service…') + ' under its date – it stays on the roster as a narrow column, and you can tell everyone on it.', 'Nobody is asked while the month is a draft. When it is right, tap ' + ui('Mark … ready') + ' (the button names the month), then ' + ui('Check and publish') + '.', 'To put it up on the noticeboard, tap ' + ui('Print') + ', choose how long and which services, then ' + ui('Download PDF') + ' or ' + ui('Print') + '.']); } },
    { id: 'roster-reminders', group: 'serving', optional: true, title: 'Roster reminders by email and SMS', mods: ['rosters'], since: '0.145',
      what: 'A robot on GitHub emails people on the roster before they serve – 7, 4 and 2 days before each service, whatever day it falls on (and sends an SMS to someone with no email address who agreed) – and asks the next free person when somebody doesn’t answer in time. Reminders in Messages, including one the day before, need nothing more. Nothing is emailed or texted until the church office switches reminders on.',
      how: function () { return ol(['Follow ' + open(DOCS + 'ROSTER-REMINDERS.md', 'Roster reminders by email and SMS') + ' – the church’s Gmail, a BulkSMS token if you want SMS, one database index, and a test run (about 30 minutes, once).']) + inOwnCopy('Roster reminders'); } },
    { id: 'roster-reminders-on', group: 'serving', optional: true, title: 'Switch on roster reminders', mods: ['rosters'], since: '0.148',
      what: 'Once the setup above is done, the church office chooses how many days before each service every reminder goes, and at what time, and switches reminders on. Each person chooses on their Me page how they are reminded; someone with no email address can agree to SMS, which an Administrator switches on and limits each month.',
      how: function (c) { return ol([open(c.app('settings/reminders'), 'Open Settings → Reminders') + ', check the days and times (the example shows a Sunday and Good Friday), then tap ' + ui('Save') + '.', 'When the setup steps are done, tap ' + ui('Switch reminders on') + '. An Administrator can also switch on ' + ui('Send reminders by SMS') + ' and set the monthly limit.']); } },
    { id: 'msggroups', group: 'talk', title: 'Message groups', mods: ['messages'], since: '0.1',
      what: 'Write to a care group, the staff or any list of people inside Church & Trellis – no data costs for SMS.',
      how: function (c) { return ol([open(c.app('messages/groups'), 'Open Messages → Groups') + ' and make the groups you write to often.', open(c.app('messages/send'), 'Send a first message') + ' to the staff.']); } },
    { id: 'emails', group: 'talk', title: 'Birthday, anniversary and welcome emails', mods: [], since: '0.1',
      what: 'Warm emails that go out on the right day, in the church’s own words.',
      how: function (c) { return ol([open(c.app('settings/emails'), 'Open Email templates') + ' and edit each email.']); } },
    { id: 'group-email', group: 'talk', title: 'Email a group, and the weekly notices', mods: ['people'], since: '0.165',
      what: 'Administrators and Pastors email a group – Church Partners, a Care Group, everyone who serves – or send the weekly notices, and Roster coordinators email the people who serve. Each person gets their own copy from the church’s Gmail, only if they agreed to email, never under 18, with a link that stops the emails in one tap.',
      how: function (c) { return ol(['A robot on GitHub sends them. If event or roster reminders already go out by email, it is ready; if not, follow ' + open(DOCS + 'EVENT-EMAILS.md', 'Event reminders by email') + ', steps 1 to 3 (about 15 minutes, once).',
        open(c.app('settings/emails'), 'Open Settings → Templates') + ' and fill in ' + ui('Church email address') + ': answers go there, and so does a copy of each email a Roster coordinator sends (without it, theirs wait).',
        open(c.app('people/mail'), 'Open Email a group') + ' and send the first one to yourself: ' + open(DOCS + 'GROUP-EMAIL.md', 'the guide') + ' says what to look at.']) + inOwnCopy('Group email'); } },
    { id: 'board', group: 'talk', title: 'The Community board', mods: ['board'], since: '0.97',
      what: 'A corkboard of sticky notes where people ask for help, offer it and say thank you – a keeper checks each one first, and the latest three show on everyone’s Home page.',
      how: function (c) { return ol([open(c.app('settings/apps'), 'Open Settings → Apps') + ' and switch on ' + ui('Community board') + '.',
        open(c.app('board'), 'Open the Community board') + ' → ' + ui('More') + ' → ' + ui('Keepers…') + ' – the pastors, the Administrators and the church secretary check notices until you choose others.',
        ui('More') + ' → ' + ui('The note on the board…') + ' – say, in your own words, that the church doesn’t vouch for offers on the board.']); } },
    { id: 'market', group: 'talk', title: 'The Marketplace', mods: ['market'], since: '0.97',
      what: 'Buy, sell and give away within the church, for Church Partners only. Nothing shows until a keeper approves it.',
      how: function (c) { return ol([open(c.app('settings/apps'), 'Open Settings → Apps') + ' and switch on ' + ui('Marketplace') + '.',
        open(c.app('market'), 'Open the Marketplace') + ' → ' + ui('More') + ' → ' + ui('Marketplace rules…') + ' – read the rules everyone accepts first, and change them if you like.',
        ui('More') + ' → ' + ui('Keepers…') + ' – choose who checks listings (it can be the same people as the board’s).']); } },
    { id: 'events', group: 'talk', title: 'Events and sign-ups', mods: ['events'], since: '0.103',
      what: 'Put church events up; people tap I’ll be there and are reminded 3 days and 1 day before – in Messages, and by email if they ask. Anyone on the staff can add people who put their name down on a paper sheet.',
      how: function (c) { return ol([open(c.app('settings/apps'), 'Open Settings → Apps') + ' and switch on ' + ui('Events') + '.',
        open(c.app('events'), 'Open Events') + ' → ' + ui('More') + ' → ' + ui('Event organisers…') + ' – the pastors, the Administrators and the church secretary put events up until you choose others.',
        'Reminders in Messages need nothing more. For reminders by email too, follow ' + open(DOCS + 'EVENT-EMAILS.md', 'Event reminders by email') + ' (about 15 minutes, once).']) + inOwnCopy('Event reminders by email'); } },
    { id: 'phone-notifications', group: 'talk', title: 'Switch on phone notifications', mods: ['messages'], since: '0.164',
      what: 'People’s phones say that a message or a reminder is waiting, even while Church & Trellis is closed. The notification never says what it is about. Each person switches it on for their own phone.',
      how: function (c) { return ol(['Follow ' + open(DOCS + 'PUSH-SETUP.md', 'Phone notifications – setting them up') + ' (about 40 minutes, once): make the church’s key, give the private half to GitHub, try it, and set the timer.',
        open(c.app('settings/reminders'), 'Open Settings → Reminders') + ' and, under ' + ui('Notifications on phones') + ', tap ' + ui('Switch notifications on') + '.']) + inOwnCopy('Phone notifications'); } },
    { id: 'reading', group: 'talk', title: 'Bible reading plan', mods: ['reading'], since: '0.126',
      what: 'M’Cheyne’s Bible reading plan: each day it shows where to read in your own Bible, people tick each reading, and see how the year is going. Only they see their ticks.',
      how: function (c) { return ol([open(c.app('settings/apps'), 'Open Settings → Apps') + ' and switch on ' + ui('Bible reading') + '.', 'Nothing more to set up – each person starts the plan themselves.']); } },
    { id: 'prayer', group: 'talk', title: 'Pray for the nations', mods: ['prayer'], since: '0.121',
      what: 'A page where people pray each day for a different country, shown by Operation World’s own website. It loads only when a person taps Show today’s prayer.',
      how: function (c) { return ol([open(c.app('settings/apps'), 'Open Settings → Apps') + ' and switch on ' + ui('Pray for the nations') + '.',
        'Nothing more to set up. Before you offer it to other churches, check that Operation World is happy for it to be shown inside an app.']); } },
    { id: 'sheets', group: 'talk', title: 'Sign-up sheets and visitor cards from a photo', mods: ['events', 'people'], since: '0.106',
      what: 'Take a photo of a paper sign-up sheet (Events) or of visitor cards (People → From a photo): Church & Trellis reads the handwriting, finds each name in People, and someone checks every name before it is added – with guests for each person. On Android, Choose a photo also opens Google Photos. Names can also be typed or said with the microphone.',
      how: function () { return ol(['Reading photos uses the same AI as Ask in your own words: ' + open(DOCS + 'AI-SEARCH-SETUP.md', 'follow the AI setup guide') + ' if you haven’t, then switch AI on in Settings → Apps.',
        'Tell your privacy notice that photos of sign-up sheets and visitor cards are read by Google’s Gemini (and not kept). Without AI, people can still type or say the names.']); } },
    { id: 'visits', group: 'groups', title: 'Pastoral care: visits and the care list', mods: ['visits'], since: '0.149',
      what: 'Pastors, the care coordinator and named visitors record a visit in about thirty seconds, see their own people, send a monthly return, run the communion round, keep a quiet care list (who is unwell, where, who visits, what they need) and are reminded when a visit is due. Every note says who may read it, a concern can be raised privately (including one about a minister), and any member can tell the church about someone who is unwell. The pastors and the coordinator also get an overview with graphs, a map of who has been visited (exact places, the area only, or no map – your choice) and a monthly summary and reports for Council that carry no names. It stays off until you switch it on, and only once the church’s database rules are up to date.',
      how: function (c) { return ol(['First check that the church’s security rules are up to date: they publish themselves when you get the latest Church & Trellis (in the church’s copy, ' + ui('Actions') + ' → ' + ui('Publish database rules') + ' shows a green tick).',
        open(c.app('settings/apps'), 'Open Settings → Apps') + ' and switch on ' + ui('Pastoral care') + '.',
        'Open ' + open(c.app('settings/visits'), 'Settings → Pastoral care') + ' and choose the concern contacts (the only people who read a concern about a minister) and how often people are visited, and whether the map shows exact places, the area only or nothing.',
        'On the same page, under ' + ui('Who does what') + ', choose the pastoral care coordinator and deputy, the pastoral visitors and the secretary.','Open ' + open(c.app('visits'), 'Pastoral care') + ', add the first people to the care list.']); } },
    { id: 'care-reminders', group: 'groups', title: 'Pastoral care reminders by email', mods: ['visits'], since: '0.158',
      what: 'The robot that sends roster reminders can also email each pastoral visitor, the coordinator and the Rector their own care reminders – once a day, with initials only, never a name, a place or a reason – and tell the pastors, the concern contacts or the coordinator at once when a concern or a referral is waiting. Reminders in Messages need nothing more. Nothing is emailed until it is switched on.',
      how: function (c) { return ol(['It uses the robot of ' + open(DOCS + 'ROSTER-REMINDERS.md', 'Roster reminders by email and SMS') + ': once its sign-in and the church’s Gmail are set up (steps 1, 3 and 4), there is nothing more to set up.', open(c.app('settings/reminders'), 'Open Settings → Reminders') + ' and, under ' + ui('Pastoral care reminders') + ', tap ' + ui('Switch reminders on') + '. Then a Pastor opens Church & Trellis for a few minutes, so the robot has the email addresses it needs.']); } },
    { id: 'leave', group: 'office', title: 'Staff leave', mods: ['leave'], since: '0.1',
      what: 'Staff ask for leave, it is approved in one tap, and rosters know who is away.',
      how: function (c) { return ol([open(c.app('leave'), 'Open Leave') + ' and check the leave rules.', 'Coming from Leave Manager? ' + open(c.app('import/leave'), 'Import its records') + '.']); } },
    { id: 'petty', group: 'office', title: 'Petty cash', mods: ['petty'], since: '0.132',
      what: 'Cash wallets for small spends: staff record each spend with a photo of the slip, the Keeper approves it (a second approver over the level you choose), tops the wallet up and pays people back. Spends from a wallet that people paid for themselves leave the wallet only when the Keeper pays them back. Each month the Keeper counts the cash and closes the month, an Administrator approves any difference, and a second person confirms the count. Cash moved between wallets is approved by someone else, and you can allow or refuse own-spend approval wallet by wallet. Reports for any financial year, quarter, month or dates can be printed or downloaded. With Messages switched on, the Keeper is told when a spend is waiting, a second approver when one is needed, and each person when their spend is approved, sent back or paid back.',
      how: function (c) { return ol([open(c.app('settings/apps'), 'Open Settings → Apps') + ' and switch on ' + ui('Petty cash') + '.',
        open(c.app('petty'), 'Open Petty cash') + ' → ' + ui('More') + ' → ' + ui('Petty cash settings…') + ' – choose the Keeper (the church secretary until you do), the amount over which a second approver is needed, and whether people may approve their own spends (off to begin with) – for the whole church, and below it wallet by wallet if one wallet should differ. An Administrator can also choose the month the financial year starts in there (May until you do).',
        ui('More') + ' → ' + ui('Wallets…') + ' → ' + ui('Make a wallet') + ' – name it, choose who may spend from it, and its usual amount; then ' + ui('Top up') + ' to put the first cash in.',
        'Once a month has ended, the Keeper opens ' + open(c.app('petty/month'), 'Petty cash → Month end') + ' to count the cash and close the month; an Administrator or Council member who did not close it confirms it there.']); } },
    { id: 'library', group: 'records', title: 'The church library', mods: ['library'], since: '0.1',
      what: 'Books acquired, lent and returned, with gentle reminders – and ratings and reviews from members.',
      how: function (c) { return ol([open(c.app('library'), 'Open Library') + ' and add the books (or choose librarians to do it). With AI switched on, short book summaries can be written for you.']); } },
    { id: 'child-ministers', group: 'records', title: 'Choose the children’s ministers and the church secretary', mods: ['library'], since: '0.146',
      what: 'When someone under 18 writes to the librarians, the message also goes to the children’s ministers – or, if there are none, the church secretary; if neither, the Senior Pastor. With nobody in any of the three, a child’s message isn’t sent and they are asked to speak to a parent or a leader.',
      how: function (c) { return ol([open(c.app('settings/access'), 'Open Settings → Access and roles') + ' and, under ' + ui('Designated jobs') + ', add the ' + ui('Children’s ministers') + ' and the ' + ui('Church secretary') + ' by name. They need not be on the staff, and their access stays as it is.']); } },
    { id: 'archive', group: 'records', title: 'Archives', mods: ['archive'], since: '0.1',
      what: 'Minutes, building plans, contracts and appraisals, each seen only by the right people.',
      how: function (c) { return ol([open(c.app('library'), 'Open Library') + ' → ' + ui('Archives') + '.']); } },
    { id: 'archive-folders', group: 'records', title: 'Archive folders, by year and month', mods: ['archive'], since: '0.92',
      what: 'Make the folders your church files things in. A folder for meetings can sort itself into years and months by date, so nobody has to make “2026” or “November”.',
      how: function (c) { return ol([open(c.app('library/archives'), 'Open Archives') + ' → ' + ui('More') + ' → ' + ui('New folder') + ' (or open a folder and choose ' + ui('Change this folder') + ').', 'Switch on ' + ui('Sort by year and month') + ' for folders of monthly meetings – Council meetings already does this.']); } },
    { id: 'service-plan', group: 'extras', title: 'Service plan: what happens in each service', mods: ['order'], since: '0.164',
      what: 'Pastors and the church office plan each service – welcome, songs, readings, the sermon and who leads each – and send it to the people serving, who see their own part. Home shows everyone else the passage, the preacher and the songs for Sunday, and both a congregation sheet and a run sheet can be printed.',
      how: function (c) { return ol([open(c.app('settings/apps'), 'Open Settings → Apps') + ' and switch on ' + ui('Service plan') + '.',
        open(c.app('order/setup'), 'Open Service plan → Set up') + ', choose the church’s ' + ui('Bible translation') + ' and tap ' + ui('Save') + '.',
        open(c.app('order'), 'Open Service plan') + ', tap the next service, put it in order, then ' + ui('Save') + ' and ' + ui('Send to the people serving') + '.',
        'For the songs: under ' + ui('Set up') + ', fill in your ' + ui('CCLI licence number') + ', tick what the church does with songs, choose your ' + ui('Music departments') + ' and tap ' + ui('Save the song settings') + '. Then add or import songs under ' + ui('Service plan → Songs') + '; type or bring in only songs your church may use.']); } },
    { id: 'service-slides', group: 'extras', title: 'Slides for each service, made from the Service plan', mods: ['order'], since: '0.165',
      what: 'A robot puts each plan that was sent into the church’s own Google Slides file for that service: songs with their words, readings and the rest, in your own theme. Song words need a CCLI licence number, except songs in the public domain. After a change the slides follow within hours.',
      how: function (c) { return ol([open(DOCS + 'SERVICE-SLIDES.md', 'Follow the slides guide') + ' (about 30 minutes): a key for the robot, and a Google Slides file for each regular service, shared with it.',
        open(c.app('order/setup'), 'Open Service plan → Set up') + ', paste each file’s link under ' + ui('Slides') + ' and tap ' + ui('Save the links') + '.']); } },
    { id: 'languages', group: 'extras', title: 'Languages and your church’s wording', mods: ['words'], since: '0.1',
      what: 'Everyone chooses their own language; fluent speakers can improve the wording for everyone.',
      how: function (c) { return ol([open(c.app('words'), 'Open Translations') + ' to check or improve a language.']); } },
    { id: 'ai', group: 'extras', title: 'Ask in your own words, with AI', mods: [], since: '0.43',
      what: 'Find people by asking a question – “Who has a birthday this month in a care group?”.',
      how: function () { return ol([open(DOCS + 'AI-SEARCH-SETUP.md', 'Follow the AI setup guide') + ' (about 15 minutes), then switch it on in Settings → Apps.']); } },
    { id: 'codes', group: 'people', title: 'Sign-in codes and PINs for members with no email', mods: [], since: '0.87',
      what: 'Give a member a code on a slip or by WhatsApp: with it they choose a PIN, then sign in on any phone with their cellphone number (or a church number) and PIN. Free; Member access only.',
      how: function (c) { return ol(['Check ' + ui('Anonymous') + ' and ' + ui('Email/Password') + ' sign-in are switched on in ' + (c.projectId ? open(c.fb('authentication/providers'), 'Firebase → Sign-in method') : 'Firebase → Authentication → Sign-in method') + '.', open(c.app('people'), 'Open People') + ', open the person → ' + ui('Give a sign-in code') + '.']); } },
    { id: 'invite', group: 'people', title: 'Invite people to start using Church & Trellis', mods: ['people'], since: '0.102',
      what: 'Send people their invitation by email or WhatsApp – one person, a Care Group, a Midweek Group, a serving department or everyone. It gives them access, and its link shows them how to get the app on their phone. People → Invitations shows who hasn’t started yet, with Remind.',
      how: function (c) { return ol([open(c.app('people/search'), 'Open Advanced search') + ', find the people (for example Care Group is …) and choose ' + ui('Invite everyone found to Church & Trellis') + '. For one person, open their page → ' + ui('Invite to Church & Trellis') + '.', 'Send the email, or tap ' + ui('WhatsApp') + ' for each person. People with no email address get a sign-in code instead.', 'A week later, ' + open(c.app('people/welcome'), 'open Invitations') + ' and remind anyone who hasn’t started.']); } },
    { id: 'celebrate', group: 'people', title: 'Birthdays and wedding anniversaries', mods: ['people'], since: '0.114',
      what: 'A little celebration on the day: a card on the person’s own Home and Me page, and 🎂 or 💍 beside their name where the church already shows that date. Pastors, carers and Midweek Group leaders see Birthdays this week on Home. Only the day is shared, never the year or age, and only for people who agreed to the church directory. Anyone who would rather be left out changes their Church directory choice under Me → Consent.',
      how: function (c) { return ol(['Nothing to switch on. It works once people’s birthdays, marital status and wedding anniversaries are filled in – ' + open(c.app('people'), 'open People') + ' and add what is missing (Church & Trellis never celebrates an anniversary for someone who is widowed, divorced or separated).',
        'Ask people to check their ' + ui('Church directory') + ' choice under ' + ui('Me → Consent') + ': only those who agreed appear in the church directory.']); } },
    { id: 'help', group: 'extras', title: 'Help: questions and answers for everyone', mods: ['help'], since: '0.111',
      what: 'Anyone can type or say a question about using Church & Trellis and get an answer written for them, in their own language, from the help pages. Without AI they see the help pages that match.',
      how: function (c) { return ol([open(c.app('help'), 'Open Help') + ' and try a question, like “How do I change my phone number?”.',
        'For written answers, switch on ' + ui('Use AI to understand questions') + ' in Settings → Apps – the same switch as Ask in your own words (' + open(DOCS + 'AI-SEARCH-SETUP.md', 'AI setup guide') + ').',
        'If you change how something works, change its page in ' + open(DOCS + 'help/', 'docs/help') + ' too: Help reads those pages.']); } },
    { id: 'biolock', group: 'extras', title: 'Offer fingerprint and face unlock', mods: [], since: '0.154',
      what: 'Each person can lock Church & Trellis on their own phone or computer with their fingerprint, face or screen lock, so someone who picks up the phone can’t just open the church’s records. It is off until they switch it on, and their phone does the checking – Church & Trellis never sees a fingerprint or face, and nothing is kept at the church.',
      how: function (c) { return ol(['Nothing to switch on here: it shows for each person under ' + ui('Me') + ' → ' + ui('Keep it private on this phone') + ', and as one card on Home the first time, on phones and computers that can do it.',
        'Tell your people it is there, and that it is a lock on the app, not a vault: they should keep their phone’s own screen lock on too. It is never offered on a shared or public computer, and an old Android app needs replacing with the newest (install it over the old one).']); } },
    { id: 'share', group: 'extras', title: 'Tell the church', mods: [], since: '0.1',
      what: 'Share the church’s address; people can add it to their phone’s home screen like an app.',
      how: function (c) { return (c.site ? '<p>' + copy(c.site) + '</p>' : '') + '<div class="qr" data-qr="' + esc(c.site || '') + '"></div>'; } },
    { id: 'location', group: 'extras', title: 'Where your church is (every church gives it)', mods: [], since: '0.122',
      what: 'Every church gives the spot where it meets as two numbers (latitude and longitude), checked with OpenStreetMap, so that other churches can pray for it knowing its place – even a small rural church with no street address. A church that could be in danger if found may keep its location from other churches, but says why, and is asked again every 90 days.',
      how: function (c) { return ol([open(c.app('settings/general'), 'Open Settings → General') + ' and find ' + ui('Where your church is') + '.',
        'Copy the latitude and longitude from Google Maps or Apple Maps (the little “i” shows how) and tap ' + ui('Check and save') + '.',
        'Only if being found could put people in danger: switch on ' + ui('Keep our location from other churches') + ' and say why.']); } },
    { id: 'attendee-board', group: 'talk', title: 'Let attendees read the Community board', mods: ['board'], since: '0.157',
      what: 'Attendees (people who only come along) can read the notices on the Community board, never pin, report or change one. It stays off until you tick it. An Administrator can also share a document in Library → Archives with “The whole church”.',
      how: function (c) { return ol([open(c.app('settings/attendees'), 'Open Settings → Access and roles') + ' and find Attendees.',
        'Tick ' + ui('See the Community board') + '. You are told how many notices are already on the board before it saves.']); } },
    { id: 'currency', group: 'extras', title: 'Confirm your currency', mods: [], since: '0.156',
      what: 'Church & Trellis shows the right currency symbol before every amount – Petty cash, the Subscription page and reports. It suggests one from your country; you confirm it, or choose another.',
      how: function (c) { return ol([open(c.app('settings/general'), 'Open Settings → General') + ' and find ' + ui('Currency') + ', under Country.',
        'Choose the suggested currency to confirm it, or choose the right one for your church – it saves as you choose.']); } },
    { id: 'coffee', group: 'extras', title: 'A coffee a month (or a prayer)', mods: ['support'], since: '0.98',
      what: 'Church & Trellis costs one cup of coffee a month for your whole church, at a suggested local price – paid through PayFast by card, Instant EFT or SnapScan – or nothing, if your church promises to pray each month for another church. A hard month? A church that gives monthly can take a payment holiday whenever it needs one, no questions asked.',
      how: function (c) { return ol([open(c.app('support'), 'Open Support Church & Trellis') + ' and choose what suits your church.']); } },
    { id: 'register', group: 'extras', title: 'Register your church', mods: ['support'], since: '0.165',
      what: 'Tell Church & Trellis that your church uses it, and how many official members it has. Church & Trellis then confirms your church, and after that a few counts go once a day. The counts are numbers and choices for the church as a whole, never anything about a person; the page shows exactly what is sent.',
      how: function (c) { return ol(['In a web browser, not the Android app, ' + open(c.app('support/register'), 'open Register your church') + ' – it is on the Subscription page, for Administrators.',
        'Tap ' + ui('Sign in with Google') + ' and choose a Google account that belongs to the church, not to one person.',
        'Type how many official members your church has and tap ' + ui('Register your church') + '.',
        'Church & Trellis confirms your church. No counts are sent before that.']) + note('If Google’s window won’t open, your website’s address may not have been added yet: see the step “Tell Church & Trellis you have started”.'); } },
    { id: 'prayercard', group: 'extras', title: 'Your church’s prayer card (every church has one)', mods: ['support'], since: '0.95',
      what: 'Every church that uses Church & Trellis shares a photo and two things to pray for, and looks at them once a month. Every week, everyone’s Home shows another church to pray for – and other churches pray for yours.',
      how: function (c) { return ol([open(c.app('support/card'), 'Open your prayer card') + ' and add a photo and two prayer points. Pray for things, not people by name.',
        'Each month Home asks you to look at it again: change it, or tap ' + ui('Keep it as it is') + '.',
        'Churches that pay may turn off the weekly card on Home under ' + ui('Churches to pray for') + '; churches that pray instead of paying keep it on.']); } },
    { id: 'sync', group: 'care', title: 'Get the latest Church & Trellis', mods: ['about'], since: '0.1', every: 30,
      what: 'New features arrive on the main Church & Trellis first. Bring them into the church’s copy about once a month: the website and the database rules then update together by themselves.',
      how: function (c) {
        return ol([(c.repo ? open(c.repo, 'Open the church’s copy') : 'Open the church’s copy on GitHub') + ' (signed in as the church).',
          'Click ' + ui('Sync fork') + ' → ' + ui('Update branch') + '. There is nothing to paste.',
          (c.repo ? open(c.repo + '/actions', 'Open the Actions tab') : 'Click ' + ui('Actions')) + ' a few minutes later: ' + ui('Publish the app') + ' has a green tick, and so does ' + ui('Publish database rules') + ' when the rules changed.']) +
          warn('If GitHub says there is a conflict, or offers to discard anything, stop and ask the person helping you: discarding would remove your church’s settings file.') +
          note('A yellow “Rules not published” means the step “Let GitHub publish the security rules” isn’t finished. A red cross beside ' + ui('Sync Codebase to Google Doc') + ' does no harm: that one is for Church & Trellis’s own use.');
      } },
    { id: 'backup', group: 'care', title: 'Check the church’s accounts', mods: [], since: '0.1', every: 180,
      what: 'Twice a year: can the second owner still get in, and are the passwords and backup codes still in the safe?',
      how: function (c) { return ol([open('https://myaccount.google.com/security', 'Check the church’s Google account'), (c.projectId ? open(c.fb('settings/iam'), 'Check who owns the database') : 'Check who owns the database in Firebase → Users and permissions') + '.']); } }
  ];
  /** App parts with nothing for an Administrator to set up (and why) – the test accepts these. */
  var NOT_SETUP = {
    usage: 'Nothing to set up – the Usage page fills in by itself as people open the app (Administrators and Pastors).',
    me: 'Each member’s own page – covered by Church Partners.',
    import: 'Covered by Bring people across from your old system.'
  };
  /** Not in Church & Trellis yet – shown so the church knows what is coming. Move an item to GROW when it is built. */
  var COMING = [
    { title: 'Set up in about a minute', what: 'One address for every church, and a setup that makes the database for you – no Firebase or GitHub screens.' },
    { title: 'The Android app for every church', what: 'Today the Android app is for one church; soon any church can use it.' },
    { title: 'A care board', what: 'Who needs a visit – including who is seriously ill in hospital or at home – sent to the right Care Group leaders, the church secretary and the pastors, so no one falls through the cracks.' },
    { title: 'Sunday’s Bible passage', what: 'The passage being preached, on the service outline.' }
  ];

  /* ---------- progress ---------- */
  function stepDone(ch, id) { return !!(ch && ch.done && ch.done[id]); }
  function progress(ch) {
    var n = STEPS.filter(function (s) { return stepDone(ch, s.id); }).length;
    return { done: n, total: STEPS.length, next: STEPS.filter(function (s) { return !stepDone(ch, s.id); })[0] || null, live: stepDone(ch, 'signin') };
  }
  /** What the page can honestly say about a step: 'done' (ticked, and looked at here), 'confirm' (ticked – you told us so) or 'todo'. */
  function stepState(ch, id) {
    if (!stepDone(ch, id)) return 'todo';
    var s = STEPS.filter(function (x) { return x.id === id; })[0];
    return s && s.checks && (!s.ready || s.ready(ch)) ? 'done' : 'confirm';
  }
  function chapterOf(id) { return CHAPTERS.filter(function (x) { return x.id === id; })[0]; }
  function stepsIn(chapter) { return STEPS.filter(function (s) { return s.chapter === chapter; }); }
  function minor(v) { var p = String(v || '0.0').split('.'); return (+p[0] || 0) * 1000 + (+p[1] || 0); }
  /** A Grow item's state: 'done', 'skip', 'due' (a repeating job whose time has come), or 'todo'. today: 'YYYY-MM-DD'. */
  function growState(ch, item, today) {
    var g = (ch && ch.grow && ch.grow[item.id]) || null;
    if (!g) return 'todo';
    if (g.skip) return 'skip';
    if (item.every && g.at) { var days = (Date.parse(today) - Date.parse(g.at)) / 864e5; return days >= item.every ? 'due' : 'done'; }
    return 'done';
  }
  /** Is this item new since the church last looked (seen = 'major.minor')? */
  function isNew(item, seen) { return !!seen && minor(item.since) > minor(seen); }

  return {
    UPSTREAM: UPSTREAM, SIDES: SIDES, CHAPTERS: CHAPTERS, STEPS: STEPS, GROUPS: GROUPS, GROW: GROW, COMING: COMING, NOT_SETUP: NOT_SETUP, PLACES: PLACES, H: H,
    slug: slug, initials: initials, emailIdeas: emailIdeas, githubIdea: githubIdea, validGithub: validGithub, validEmail: validEmail,
    projectName: projectName, place: place, parseConfig: parseConfig, configFile: configFile, ctx: ctx,
    NOT_SERVED: NOT_SERVED, notServed: notServed, countryChoices: countryChoices, notServedNote: notServedNote,
    progress: progress, stepDone: stepDone, stepState: stepState, chapterOf: chapterOf, stepsIn: stepsIn, growState: growState, isNew: isNew, minor: minor, esc: esc
  };
})();
if (typeof module !== 'undefined') module.exports = SetupKit;
