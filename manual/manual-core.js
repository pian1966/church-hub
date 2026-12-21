/* Church & Trellis – the manual: the rules (pure, no screen; tested by tests/manual.test.js).
 *
 * The manuals are plain Markdown pages in docs/manual/ listed in docs/manual/manual.json. The page /manual/ (manual/index.html) reads them from
 * the website – the same way Help reads docs/help/ – so a change to a page is live as soon as it is merged. Nothing is built or copied.
 *
 *   ManualCore.analyse(md)          → { title, checked, images, bold, links }   what a page says (used by the checks)
 *   ManualCore.render(md, base)     → html                                        a page as HTML (escaped first; only the small set of Markdown below)
 *   ManualCore.search(pages, q)     → [{ manual, page, score, snippet }]          as you type
 *   ManualCore.next(index, m, p)    → { manual, page } | null                    the "Next page" link
 *   ManualCore.onScreen(words, name) → true | false   is this name on a screen (words: what the robot read) or, for "A → B", is each part
 *   ManualCore.inSource(src, name)  → true | false   is this name in the app's own words (the code), a quick check that is always up to date
 *   ManualCore.oldest(versions)     → '0.160.6'                                   the version the front page says it was checked against
 *
 * Markdown understood: # ## ### headings, paragraphs, - lists, 1. lists, > notes, **bold** (the exact name of a button, tab or menu on the screen –
 * the checks look every one up), *italic* (for ordinary emphasis), ![words](img/file.png) (a screenshot, from docs/manual/img/), [words](#/manual/page)
 * and [words](https://…). A page ends with one line: Checked against version 0.160.6.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.ManualCore = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var CHECKED = /^\s*Checked against version (\d+\.\d+\.\d+)\.?\s*$/m;

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  /** Spaces squeezed, curly quotes straightened, case dropped – how a name is compared with what is on the screen. */
  function norm(s) { return String(s).replace(/[\u2018\u2019\u201B]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/\s+/g, ' ').trim().toLowerCase(); }

  function analyse(md) {
    md = String(md || '');
    var h1 = /^#\s+(.+)$/m.exec(md), images = [], bold = [], links = [], m, re;
    re = /!\[[^\]]*\]\(([^)\s]+)\)/g; while ((m = re.exec(md))) images.push(m[1]);
    var noImages = md.replace(/!\[[^\]]*\]\([^)]*\)/g, '');
    re = /\*\*([^*\n]+?)\*\*/g; while ((m = re.exec(noImages))) bold.push(m[1].trim());
    re = /\[[^\]]+\]\(([^)\s]+)\)/g; while ((m = re.exec(noImages))) links.push(m[1]);
    var c = CHECKED.exec(md);
    return { title: h1 ? h1[1].trim() : '', checked: c ? c[1] : '', images: images, bold: bold, links: links };
  }

  /** Bold, italic, images and links inside one line (the text is escaped first). */
  function inline(s, base) {
    s = esc(s);
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, function (_, alt, src) {
      var url = /^https?:/.test(src) ? src : (base || '') + src.replace(/^\.?\//, '');
      return '<img src="' + url + '" alt="' + alt + '" loading="lazy">';
    });
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (_, t, href) {
      return /^https?:/.test(href) ? '<a href="' + href + '" rel="noopener" target="_blank">' + t + '</a>' : /^#/.test(href) ? '<a href="' + href + '">' + t + '</a>' : t;
    });
    s = s.replace(/\*\*([^*]+?)\*\*/g, '<strong class="ui">$1</strong>').replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g, '$1<em>$2</em>');
    return s;
  }

  function render(md, base) {
    var lines = String(md || '').replace(CHECKED, '').split(/\r?\n/), out = [], list = null, para = [], note = [];
    var flush = function () { if (para.length) { out.push('<p>' + inline(para.join(' '), base) + '</p>'); para = []; } };
    var endList = function () { if (list) { out.push('</' + list + '>'); list = null; } };
    var endNote = function () { if (note.length) { out.push('<aside class="note">' + inline(note.join(' '), base) + '</aside>'); note = []; } };
    lines.forEach(function (ln) {
      var h = /^(#{1,3})\s+(.+)$/.exec(ln), b = /^\s*[-*]\s+(.+)$/.exec(ln), n = /^\s*\d+\.\s+(.+)$/.exec(ln), q = /^>\s?(.*)$/.exec(ln), im = /^!\[[^\]]*\]\([^)]+\)\s*$/.exec(ln);
      if (q) { flush(); endList(); note.push(q[1]); return; } endNote();
      if (h) { flush(); endList(); out.push('<h' + h[1].length + '>' + inline(h[2], base) + '</h' + h[1].length + '>'); return; }
      if (b || n) { flush(); var t = b ? 'ul' : 'ol'; if (list !== t) { endList(); out.push('<' + t + '>'); list = t; } out.push('<li>' + inline((b || n)[1], base) + '</li>'); return; }
      if (im) { flush(); endList(); var a = /!\[([^\]]*)\]\(([^)\s]+)\)/.exec(ln); out.push('<figure>' + inline(ln.trim(), base) + (a[1] ? '<figcaption>' + esc(a[1]) + '</figcaption>' : '') + '</figure>'); return; }
      if (!ln.trim()) { flush(); endList(); return; }
      endList(); para.push(ln.trim());
    });
    flush(); endList(); endNote();
    return out.join('\n');
  }

  /** pages: [{ manual, page, title, text }]. Every word you type must be found; a word in the title counts most. */
  function search(pages, q) {
    var words = norm(q).split(' ').filter(function (w) { return w.length > 1; });
    if (!words.length) return [];
    return pages.map(function (p) {
      var t = norm(p.title), x = norm(p.text), score = 0, first = -1;
      for (var i = 0; i < words.length; i++) {
        var inT = t.indexOf(words[i]) >= 0, at = x.indexOf(words[i]);
        if (!inT && at < 0) return null;
        score += (inT ? 5 : 0) + (at >= 0 ? 1 : 0); if (first < 0 && at >= 0) first = at;
      }
      var plain = String(p.text).replace(/\s+/g, ' '), from = Math.max(0, first - 40);
      return { manual: p.manual, page: p.page, title: p.title, score: score, snippet: (from ? '… ' : '') + plain.slice(from, from + 120) + (from + 120 < plain.length ? ' …' : '') };
    }).filter(Boolean).sort(function (a, b) { return b.score - a.score; });
  }

  /** The page after this one in the same manual; null after the last (the page then offers the front page instead). */
  function next(index, manualId, pageId) {
    var m = (index.manuals || []).filter(function (x) { return x.id === manualId; })[0];
    if (!m) return null;
    for (var i = 0; i < m.pages.length; i++) if (m.pages[i].id === pageId) return i + 1 < m.pages.length ? { manual: m.id, page: m.pages[i + 1].id } : null;
    return null;
  }

  function cmp(a, b) { a = a.split('.').map(Number); b = b.split('.').map(Number); for (var i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; }
  /** The front page says the manual was checked against the version of its oldest page – never more than is true. */
  function oldest(versions) { var v = versions.filter(Boolean).sort(cmp); return v[0] || ''; }

  /** Names of buttons and tabs, as the checks compare them: "Me → Serving" is two names. */
  function parts(name) { return String(name).split(/\s*(?:→|->|›)\s*/).map(norm).filter(Boolean); }
  /** Is this name on a screen? words = what the robot read on every screen it visited. A short name (Me, Add) must be a whole label; a longer one
   *  may be part of a line, but only as whole words. */
  function onScreen(words, name) {
    var ws = words.map(norm);
    return parts(name).every(function (p) {
      if (p.length <= 3) return ws.indexOf(p) >= 0;
      var re = new RegExp('(^|[^a-z0-9])' + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z0-9]|$)');
      return ws.some(function (w) { return re.test(w); });
    });
  }
  /** Is this name written somewhere in the app's own words? src = the app's code, normalised by norm(). */
  function inSource(src, name) { return parts(name).every(function (p) { return new RegExp('(^|[^a-z0-9])' + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z0-9]|$)').test(src); }); }

  /** Is docs/manual/manual.json well made? Returns the problems (none = good). */
  function problems(index) {
    var out = [], ids = {};
    if (!index || !Array.isArray(index.manuals) || !index.manuals.length) return ['manual.json has no manuals'];
    index.manuals.forEach(function (m) {
      if (!m.id || !m.title || !Array.isArray(m.pages) || !m.pages.length) { out.push('a manual needs an id, a title and pages'); return; }
      m.pages.forEach(function (p) {
        var k = m.id + '/' + p.id;
        if (!p.id || !p.title || !p.file) out.push(k + ': a page needs an id, a title and a file');
        if (ids[k]) out.push(k + ' is listed twice'); ids[k] = 1;
      });
    });
    return out;
  }

  return { analyse: analyse, render: render, search: search, next: next, oldest: oldest, problems: problems, onScreen: onScreen, inSource: inSource, norm: norm, esc: esc };
}));
