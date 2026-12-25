/*
 * Church & Trellis – languages for the screens members use: English, Afrikaans, isiZulu and isiXhosa.
 * Tested with node: tests/i18n.test.js (every T('…') text in the app has all four languages).
 *
 * How it works: code writes the English text inside T('…'); T looks it up here and returns the chosen language,
 * or the English when there is no translation (Administrator screens stay in English for now). {name} parts are
 * filled in by the code. Each language is remembered on this device (Store.pref), also before signing in.
 *
 * The words are in js/i18n/<area>.js, one file per part of the app (common.js for words used in several).
 * To correct a translation: find the English line there and change the Afrikaans, isiZulu or isiXhosa next to it.
 * Keep the {…} parts and any <b>…</b> exactly as they are. The isiZulu and isiXhosa were drafted by Claude (AI) and
 * should be checked by fluent speakers in the church before members rely on them.
 * Not translated on purpose: the church's own words (category names like Partner, team and service names, kinds of
 * leave, the privacy notice) and messages from the leave rules shared with Leave Manager.
 */
var I18n = (function () {
  'use strict';
  var LANGS = [['en', 'UK English'], ['af', 'Afrikaans'], ['zu', 'isiZulu'], ['xh', 'isiXhosa']];
  /** More languages, each in its own file (js/lang/<code>.js), loaded only when someone chooses it:
   *  [code, its own name, English name, continents]. Drafted by Claude (AI): fluent speakers should check them. */
  var MORE = [
    ['st', 'Sesotho', 'Sesotho', ['Africa']], ['tn', 'Setswana', 'Setswana', ['Africa']], ['nso', 'Sesotho sa Leboa', 'Sepedi', ['Africa']],
    ['ts', 'Xitsonga', 'Xitsonga', ['Africa']], ['ss', 'siSwati', 'siSwati', ['Africa']], ['ve', 'Tshivenḓa', 'Tshivenda', ['Africa']], ['nr', 'isiNdebele', 'isiNdebele', ['Africa']],
    ['sn', 'chiShona', 'Shona', ['Africa']], ['sw', 'Kiswahili', 'Swahili', ['Africa']], ['am', 'አማርኛ', 'Amharic', ['Africa']], ['yo', 'Yorùbá', 'Yoruba', ['Africa']],
    ['fr', 'Français', 'French', ['Africa', 'Europe', 'Americas']], ['pt', 'Português', 'Portuguese', ['Africa', 'Europe', 'Americas']],
    ['es', 'Español', 'Spanish', ['Europe', 'Americas']], ['de', 'Deutsch', 'German', ['Europe']], ['nl', 'Nederlands', 'Dutch', ['Europe']],
    ['it', 'Italiano', 'Italian', ['Europe']], ['pl', 'Polski', 'Polish', ['Europe']],
    ['en-US', 'US English', 'US English', ['Americas']],
    ['zh-Hans', '简体中文', 'Chinese (Simplified)', ['Asia']], ['zh-Hant', '繁體中文', 'Chinese (Traditional)', ['Asia']], ['ja', '日本語', 'Japanese', ['Asia']],
    // Made from another language's file, not a file of its own (5th item): Sesotho as written in Lesotho (js/sesotho.js).
    // Not in the list itself: choosing Sesotho asks which spelling (js/app.js, langWire).
    ['st-LS', 'Sesotho (Lesotho)', 'Sesotho (Lesotho)', ['Africa'], 'st']
  ];
  /** The word files, one per part of the app (js/i18n/<area>.js); index.html loads each after this file. */
  var AREAS = ['common', 'people', 'profile', 'edit', 'households', 'search', 'rosters', 'leave', 'me', 'serve', 'care', 'life', 'leaders', 'archive', 'library', 'messages', 'mail', 'stop', 'privacy', 'import', 'settings', 'board', 'market', 'support', 'tips', 'events', 'help', 'health', 'usage', 'history', 'prayer', 'reading', 'petty', 'visits', 'order'];
  // A language file is fetched again only when its contents change: its fingerprint (js/file-versions.js, made by
  // tools/stamp-files.js) is in its address. Without one (an old page), the version number, as before.
  var PACK_VERSION = 9, loading = {}, onLoad = [];
  function packV(f) {
    var codes = typeof ChurchHubFiles !== 'undefined' ? ChurchHubFiles : {};
    return codes['js/lang/' + f + '.js'] || (typeof ChurchHubVersion !== 'undefined' && ChurchHubVersion.version) || PACK_VERSION;
  }
  var DATES = {
    en: { mon: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], dow: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] },
    af: { mon: ['Jan', 'Feb', 'Mrt', 'Apr', 'Mei', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Des'], dow: ['So', 'Ma', 'Di', 'Wo', 'Do', 'Vr', 'Sa'] },
    zu: { mon: ['Jan', 'Feb', 'Mas', 'Eph', 'Mey', 'Jun', 'Jul', 'Aga', 'Sep', 'Okt', 'Nov', 'Dis'], dow: ['Son', 'Mso', 'Bil', 'Tha', 'Sin', 'Hla', 'Mgq'] },
    xh: { mon: ['Jan', 'Feb', 'Mat', 'Epr', 'Mey', 'Jun', 'Jul', 'Aga', 'Sep', 'Okt', 'Nov', 'Dis'], dow: ['Caw', 'Mvu', 'Bin', 'Tha', 'Sin', 'Hla', 'Mgq'] }
  };

  // [English, Afrikaans, isiZulu, isiXhosa]
  // The words themselves are in js/i18n/<area>.js (one file per part of the app); each adds itself with I18n.rows([...]).
  var ROWS = [];

  var D = { af: {}, zu: {}, xh: {} };
  /** An area file (js/i18n/<area>.js) adds its lines: [[English, Afrikaans, isiZulu, isiXhosa], …]. */
  function rows(list) { list.forEach(function (r) { ROWS.push(r); D.af[r[0]] = r[1]; D.zu[r[0]] = r[2]; D.xh[r[0]] = r[3]; }); }
  var lang = 'en';
  /** Better wording suggested by the church's own speakers and approved by a checker (words/{code} in the database).
   *  It is used before the wording in this file, so improvements show at once, without a new version of the app. */
  var O = {}, waiters = {};
  /** The texts shown on the page someone was last on (so they can improve exactly those). */
  var seen = {}, seenPage = '', watching = true;

  /** A language file (js/lang/<code>.js) adds itself: { mon, dow, words: { English: translation } }. */
  var PACKS = {};
  /** The file a language comes from: its own, or the one it is made from (st-LS from st). */
  function fileOf(code) { var m = more(code); return (m && m[4]) || code; }
  /** A language made from another one, worked out once that one has arrived. */
  function derive(code) { var S = typeof Sesotho !== 'undefined' ? Sesotho : require('./sesotho.js'); add(code, S.pack(PACKS[fileOf(code)])); }
  /** Ask for a language's file (once); one made from another language is worked out at once if that file is here. */
  function fetch(code) {
    var f = fileOf(code);
    if (f !== code && PACKS[f]) { derive(code); return; }
    if (loading[f] === 'asked' || loading[f] === 'wanted' || loading[f] === 'done') return;
    loading[f] = loading[f] || 'asked';
    var sc = document.createElement('script'); sc.src = 'js/lang/' + f + '.js?v=' + packV(f); sc.onerror = function () { delete loading[f]; delete loading[code]; }; document.head.appendChild(sc);
  }
  function add(code, pack) {
    if (EXTRA[code]) pack.words = Object.assign({}, pack.words, EXTRA[code]);
    PACKS[code] = pack;
    D[code] = pack.words || {}; DATES[code] = { mon: pack.mon || DATES.en.mon, dow: pack.dow || DATES.en.dow };
    if (loading[code] === 'wanted') { lang = code; if (typeof document !== 'undefined') document.documentElement.lang = code; onLoad.forEach(function (fn) { try { fn(code); } catch (e) { console.error(e); } }); }
    loading[code] = 'done';
    (waiters[code] || []).splice(0).forEach(function (fn) { try { fn(); } catch (e) { console.error(e); } });
    MORE.forEach(function (m) { if (m[4] === code && loading[m[0]] && loading[m[0]] !== 'done') derive(m[0]); });
  }
  /** Words for a language that come apart from its file: What's new's Sesotho (js/news.js). Kept for when the file
   *  arrives; added at once if it is already here. A language made from it (Sesotho (Lesotho)) gets them too, converted. */
  var EXTRA = {};
  function addWords(code, words) {
    EXTRA[code] = Object.assign(EXTRA[code] || {}, words);
    if (!PACKS[code]) return;
    add(code, PACKS[code]);
    MORE.forEach(function (m) { if (m[4] === code && PACKS[m[0]]) derive(m[0]); });
  }
  /** Fetch a language's file without switching to it (e.g. to suggest wording in it); cb when it is here. */
  function load(code, cb) {
    if (DATES[code] || !more(code) || typeof document === 'undefined') { if (cb) cb(); return; }
    (waiters[code] = waiters[code] || []).push(cb || function () {});
    if (!loading[code]) { fetch(code); if (!loading[code]) loading[code] = 'asked'; }
  }
  /** What a suggestion must keep from the English: the same {parts} and the same <b>…</b> markup. '' = fine. */
  function check(en, text) {
    var x = String(text || '').trim();
    if (!x) return 'empty';
    var parts = function (v) { return (String(v).match(/\{\w+\}/g) || []).sort().join(' '); };
    var tags = function (v) { return (String(v).match(/<\/?\w+/g) || []).join(); };
    if (parts(en) !== parts(x)) return 'parts';
    if (tags(en) !== tags(x)) return 'tags';
    return '';
  }
  function more(code) { return MORE.filter(function (m) { return m[0] === code; })[0]; }
  /** The text in the chosen language (or English), with {name} parts filled in. */
  function t(s, vars) {
    if (watching) seen[s] = 1;
    var x = (O[lang] && O[lang][s]) || (D[lang] && D[lang][s]) || s;
    if (vars) x = x.replace(/\{(\w+)\}/g, function (m, k) { return Object.prototype.hasOwnProperty.call(vars, k) ? String(vars[k]) : m; });
    return x;
  }
  /** One or many: tn('{n} person', '{n} people', 3). */
  function tn(one, many, n, vars) { var v = Object.assign({ n: n }, vars || {}); return t(n === 1 ? one : many, v); }
  function set(code) {
    if (!DATES[code] && more(code) && typeof document !== 'undefined') {   // fetch it; the screen is redrawn when it arrives (onLoad)
      Object.keys(loading).forEach(function (k) { if (loading[k] === 'wanted') loading[k] = 'asked'; });
      if (loading[code] !== 'asked') fetch(code);
      if (!DATES[code]) { loading[code] = 'wanted'; return lang; }   // still on its way
    }
    Object.keys(loading).forEach(function (k) { if (loading[k] === 'wanted') loading[k] = 'asked'; });
    lang = DATES[code] ? code : 'en';
    if (typeof document !== 'undefined') document.documentElement.lang = lang;
    return lang;
  }
  function picker(id) {
    return '<label class="lang-pick"><span class="sr">' + t('Language') + '</span><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"></path></svg>' +
      '<select class="lang-sel"' + (id ? ' id="' + id + '"' : '') + ' aria-label="' + t('Language') + '">' + options() + '</select></label>';
  }
  /** English first, then the languages by continent (Africa starts with Afrikaans, isiZulu and isiXhosa). */
  function options() {
    var cur = loading && Object.keys(loading).filter(function (k) { return loading[k] === 'wanted'; })[0] || lang, done = false;
    var m0 = more(cur); if (m0 && m0[4]) cur = m0[4];   // Sesotho (Lesotho) shows as Sesotho
    var opt = function (code, name, en) { var sel = code === cur && !done; if (sel) done = true; return '<option value="' + code + '"' + (sel ? ' selected' : '') + '>' + name + (en && en !== name ? ' (' + en + ')' : '') + '</option>'; };
    var ZA = LANGS.slice(1).map(function (l) { return [l[0], l[1], '', ['Africa']]; });   // Afrikaans, isiZulu, isiXhosa sit with Africa's languages
    return opt('en', 'UK English') + ['Africa', 'Europe', 'Americas', 'Asia'].map(function (c) {
      return '<optgroup label="' + t(c) + '">' + (c === 'Africa' ? ZA : []).concat(MORE.filter(function (m) { return m[3].indexOf(c) >= 0 && !m[4]; })).map(function (m) { return opt(m[0], m[1], m[2]); }).join('') + '</optgroup>';
    }).join('');
  }


  return { LANGS: LANGS, MORE: MORE, ROWS: ROWS, rows: rows, AREAS: AREAS, t: t, tn: tn, set: set, add: add, addWords: addWords, get: function () { return lang; }, picker: picker,
    /** A language chosen from MORE has arrived (to redraw the screen). */ onLoad: function (fn) { onLoad.push(fn); },
    /** Drafted by Claude (AI) and not yet checked by fluent speakers (all of MORE). */ isDraft: function (code) { return !!more(code || lang); },
    mon: function () { return DATES[lang].mon; }, dow: function () { return DATES[lang].dow; },
    /** A month (0–11) for a narrow column of twelve: one line, or two for a name written in full (June in Sesotho: Phup / jane). */
    monLines: function (i) { var m = DATES[lang].mon[i]; return m.length > 5 ? [m.slice(0, Math.ceil(m.length / 2)), m.slice(Math.ceil(m.length / 2))] : [m]; },
    /** Every English text in the app (the first column above). */ english: function () { return ROWS.map(function (r) { return r[0]; }); },
    /** A language's name as people know it ('zu' → isiZulu; MORE also gives the English name). */
    name: function (code) { var l = LANGS.filter(function (x) { return x[0] === code; })[0] || more(code); return l ? l[1] : code; },
    /** The wording in use for one text in a language ('' = none yet, so English shows); builtIn: ignore approved changes. */
    word: function (code, en, builtIn) { return (!builtIn && O[code] && O[code][en]) || (D[code] && D[code][en]) || ''; },
    /** Use the approved wording for a language: { English: better wording }. */ override: function (code, words) { O[code] = words || {}; },
    load: load, check: check,
    /** The router says which page is showing (texts are collected per page); null while on the translations page itself. */
    page: function (id) { if (id === null) { watching = false; return; } watching = true; if (id !== seenPage) { seen = {}; seenPage = id; } },
    /** The texts shown on that page, as English. */ seen: function () { return Object.keys(seen); } };
})();
if (typeof module !== 'undefined') {   // node (tests): load the word files too
  global.I18n = I18n; I18n.AREAS.forEach(function (a) { require('./i18n/' + a + '.js'); });
  module.exports = I18n;
}
