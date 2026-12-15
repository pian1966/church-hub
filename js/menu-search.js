/* Church & Trellis – the search box at the top of the menu (pure rules, no screens; tested in tests/menu-search.test.js).
 * The screens are in js/app.js (`menuSearchBox`, `applyMenuSearch`).
 *
 * It searches only the menu the person already sees: the names of the apps in their language, English, and the other words
 * people may type for each one (Access.MENU_WORDS). Everything is on the phone: no database reads, no network calls.
 *
 * fold(text)               lower case, no accents, one space between words ("Lêer" → "leer")
 * matches(query, text)     every word typed is found somewhere in the (folded) text – any part of a word, not only the start
 * filter(items, query)     items = [{ id, group, text }] in menu order → { ids: [the ones to show, in order], groups: { group: true } for
 *                          each group that still has something to show, count }. An empty query shows everything.
 */
var MenuSearch = (function () {
  'use strict';
  function fold(s) {
    s = String(s == null ? '' : s).toLowerCase();
    try { s = s.normalize('NFD').replace(/[̀-ͯ]/g, ''); } catch (e) { /* an old browser: accents stay */ }
    return s.replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim();
  }
  function matches(query, text) {
    var q = fold(query); if (!q) return true;
    var t = fold(text);
    return q.split(' ').every(function (w) { return t.indexOf(w) >= 0; });
  }
  function filter(items, query) {
    var ids = [], groups = {};
    (items || []).forEach(function (it) { if (matches(query, it.text)) { ids.push(it.id); groups[it.group] = true; } });
    return { ids: ids, groups: groups, count: ids.length };
  }
  var MenuSearch = { fold: fold, matches: matches, filter: filter };
  if (typeof module !== 'undefined' && module.exports) { module.exports = MenuSearch; }
  return MenuSearch;
})();
