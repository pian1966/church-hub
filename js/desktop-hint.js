/* Church & Trellis – a phone that asks for the desktop website (2 Jan 2027). The browser that draws the page (and the Android app) may have
 * "Desktop site" switched on: the page is then laid out about 980 wide and everything looks tiny. Nothing in the page can switch that off,
 * so a short note says how to. The note sits above the app (also on the sign-in screen) and is closed for good on that device.
 * Nothing about a person is read or saved. */
(function (root) {
  'use strict';
  /** e: { screenW, screenH, layoutW, upright, touch }. Only a phone held upright: sideways, some phones report the screen unturned. */
  function asked(e) {
    var side = Math.min(e.screenW, e.screenH);
    return !!e.touch && !!e.upright && side > 0 && side < 600 && e.layoutW > side * 1.35;
  }
  /** How much bigger the note must be drawn to read like ordinary text. */
  function zoom(e) { return Math.round(e.layoutW / Math.min(e.screenW, e.screenH) * 10) / 10; }
  var DesktopHint = { asked: asked, zoom: zoom };
  if (typeof module !== 'undefined' && module.exports) { module.exports = DesktopHint; return; }
  root.DesktopHint = DesktopHint;

  var el = null, KEY = 'desktopHint', T = I18n.t;
  function look() {
    var s = root.screen || {}, o = s.orientation && s.orientation.type, w = document.documentElement.clientWidth;
    return { screenW: s.width, screenH: s.height, layoutW: w, upright: o ? o.indexOf('portrait') === 0 : w <= root.innerHeight,
      touch: navigator.maxTouchPoints > 0 && root.matchMedia('(pointer: coarse)').matches };
  }
  function text(tag, words, cls) { var n = document.createElement(tag); n.textContent = words; if (cls) n.className = cls; return n; }
  function draw() {
    var e = look();
    if (!asked(e) || Store.pref(KEY) === 'closed') { if (el) el.remove(); el = null; return; }
    if (!el) { el = document.createElement('aside'); el.className = 'desk-hint'; el.setAttribute('role', 'status'); document.body.insertBefore(el, document.body.firstChild); }
    el.style.setProperty('--dh-zoom', zoom(e));
    var close = text('button', T('Close'), 'btn');
    close.type = 'button';
    close.addEventListener('click', function () { Store.pref(KEY, 'closed'); draw(); });
    el.textContent = '';
    el.appendChild(text('b', T('Does everything look very small?')));
    el.appendChild(text('p', T('Your phone is asking for the desktop website. Open your web browser (usually Chrome) and tap ⋮ → Settings → Site settings → Desktop site.')));
    el.appendChild(text('p', T('Choose Mobile site, and remove {site} if it is listed there. Then close Church & Trellis and open it again.', { site: root.location.hostname })));
    el.appendChild(close);
  }
  var waiting = 0;
  function soon() { clearTimeout(waiting); waiting = setTimeout(draw, 150); }
  root.addEventListener('resize', soon);
  // the words follow the language chosen (js/i18n.js sets it on the page)
  new MutationObserver(soon).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  draw();
})(typeof window !== 'undefined' ? window : this);
