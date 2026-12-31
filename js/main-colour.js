/*
 * Church & Trellis – the colour of the main button (docs/DESIGN-SYSTEM.md "Buttons"): the one solid button on a screen, in the
 * church's colour, with writing that can always be read (at least 4.5 to 1, whatever colour a church or a person chooses).
 *
 * Pure: colours in, colours out. js/app.js applyTheme puts the answer on the page as --main and --main-on.
 * Test: node tests/main-colour.test.js
 */
var MainColour = (function () {
  'use strict';
  var WHITE = [255, 255, 255], BLACK = [0, 0, 0];
  var DARK_INK = '#1C1814';     // dark writing on a very light colour
  var NIGHT_INK = '#13110F';    // the writing in the dark (the dark page's own colour)
  var NIGHT_CARD = '#1E1A17';   // the dark card the button stands on
  var EASY = 4.6;               // a little over the 4.5 that is asked for
  var STEP = 0.03;
  var TRELLIS = '#24584D';      // when what comes in is not a colour

  function rgb(hex) { var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '')); if (!m) return null; var n = parseInt(m[1], 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function hex(c) { return '#' + c.map(function (x) { return ('0' + Math.max(0, Math.min(255, Math.round(x))).toString(16)).slice(-2); }).join('').toUpperCase(); }
  function mix(c, to, t) { return c.map(function (x, i) { return x + (to[i] - x) * t; }); }
  function part(x) { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }
  /** How light a colour is, 0 to 1 (WCAG; the same sum as lum in js/app.js). */
  function lum(c) { return 0.2126 * part(c[0]) + 0.7152 * part(c[1]) + 0.0722 * part(c[2]); }
  /** The contrast between two colours, 1 to 21 (WCAG). */
  function contrast(a, b) { var x = lum(rgb(a)), y = lum(rgb(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }

  /** The main button for a church's colour: { main: its fill, on: its writing }. */
  function mainFor(accentHex, dark) {
    var c = rgb(accentHex) || rgb(TRELLIS), fill = hex(c), t;
    if (dark) {
      // A light shade with dark writing, clear of the dark card
      c = mix(c, WHITE, 0.35); fill = hex(c);
      for (t = STEP; t < 1 && (contrast(fill, NIGHT_INK) < 7 || contrast(fill, NIGHT_CARD) < 4.5); t += STEP) fill = hex(mix(c, WHITE, t));
      return { main: fill, on: NIGHT_INK };
    }
    var white = contrast(fill, '#FFFFFF');
    if (white < 3 && contrast(fill, DARK_INK) >= EASY) return { main: fill, on: DARK_INK };   // very light: it keeps its colour
    for (t = STEP; t < 1 && white < EASY; t += STEP) { fill = hex(mix(c, BLACK, t)); white = contrast(fill, '#FFFFFF'); }   // a little deeper
    return { main: fill, on: '#FFFFFF' };
  }

  return { mainFor: mainFor, contrast: contrast };
})();
if (typeof module !== 'undefined') module.exports = MainColour;
