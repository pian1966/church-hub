/*
 * Church & Trellis – the link at the end of every email to a group: one tap on the page it opens stops the emails, without signing in
 * (docs: the design "Sending to groups", section 4.13). Pure and tiny, and it needs no other file: the stop page (stop.html, sending 3b)
 * loads it alone; js/mailout.js makes the links with it. Tested with node: tests/stoplink.test.js.
 *
 *   https://app.example.org/stop.html?c=<projectId>#e/en/<record>.<key>/<record>.<key>/z
 *
 * Before the '#': the church, as in every link that names one (js/church.js), and only when the caller gives it. After the '#', which
 * browsers never send to the website: the kind ('e' emails to groups, 'w' the weekly notices), the language, one key for each person who
 * uses the address, and a last 'z', by which a link that was cut off is known. A key is 'recordId.k': the number of one line in the
 * consent register and that line's own random key. POPIA: nothing else is ever in a link – no name, no address, no person's id.
 */
var StopLink = (function () {
  'use strict';
  var PAGE = 'stop.html', END = 'z';
  var KEY = /^([A-Za-z0-9_-]{1,128})\.([A-Za-z0-9_-]{22,128})$/, LANG = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/, CHURCH = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;   // CHURCH: as js/church.js
  var SITE = /^(https:\/\/[A-Za-z0-9.-]+(:\d+)?|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)(\/[A-Za-z0-9._~-]+)*\/?$/;

  /** One key, 'recordId.k', in its two parts: { id, k }; null when it isn't one. */
  function key(s) { var m = typeof s === 'string' ? KEY.exec(s) : null; return m ? { id: m[1], k: m[2] } : null; }
  function twice(keys) { return keys.some(function (x, i) { return keys.indexOf(x) !== i; }); }

  /**
   * The link, or '' when it can't be a good one: a site that isn't a plain web address, no key, or anything that isn't a key.
   * site: the app's own address ('https://app.example.org/'). kind: 'e' or 'w'. keys: ['recordId.k', …], one or more, each used once.
   * lang: the language the page opens in (English when it isn't a language code). church: the church's project id; '' = not named.
   */
  function make(site, kind, keys, lang, church) {
    var list = (Array.isArray(keys) ? keys : []).filter(function (x, i, a) { return a.indexOf(x) === i; }), s = String(site || '');
    if (!SITE.test(s) || (kind !== 'e' && kind !== 'w') || !list.length || !list.every(key) || (church && !CHURCH.test(church))) return '';
    return s.replace(/\/$/, '') + '/' + PAGE + (church ? '?c=' + church : '') + '#' + [kind, LANG.test(lang) ? lang : 'en'].concat(list, END).join('/');
  }

  /** What a link says, from the address's part after the '#' (with or without it): { kind, lang, keys: [{ id, k }] }, or null for anything
   *  make() did not make – cut off, broken or made up. */
  function parse(hash) {
    var p = typeof hash === 'string' ? hash.replace(/^#/, '').split('/') : [], keys = p.slice(2, -1);
    if (p.length < 4 || p[p.length - 1] !== END || (p[0] !== 'e' && p[0] !== 'w') || !LANG.test(p[1]) || !keys.every(key) || twice(keys)) return null;
    return { kind: p[0], lang: p[1], keys: keys.map(key) };
  }

  return { PAGE: PAGE, key: key, make: make, parse: parse };
})();
if (typeof module !== 'undefined') module.exports = StopLink;
