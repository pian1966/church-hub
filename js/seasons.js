/* Church & Trellis – pictures for the church year: which season a date falls in, and its picture for the heading of every page
 * (js/banners.js puts it there). Pure: nothing is read or saved, the date alone decides, so it works offline. Colours are the
 * classes in css/polish.css (sf- fill, ss- line, sp- gradient stop, sn-… the heading of a season). Test: tests/seasons.test.js */
var Seasons = (function () {
  'use strict';
  var Core = typeof LeaveCore !== 'undefined' ? LeaveCore : require('./leave-core.js');

  /* In the order of the church year (the order of the list in Settings) */
  var LIST = [['advent', 'Advent'], ['christmas', 'Christmas'], ['lent', 'Season of Lent'], ['palm', 'Palm Sunday'], ['friday', 'Good Friday'], ['easter', 'Easter'],
    ['ascension', 'Ascension'], ['pentecost', 'Pentecost'], ['trinity', 'Trinity Sunday'], ['reformation', 'Reformation Day'], ['saints', 'All Saints']];

  function day(y, m, d) { return new Date(y, m - 1, d, 12); }
  function toDate(x) { return typeof x === 'string' ? Core.parse(x) : day(x.getFullYear(), x.getMonth() + 1, x.getDate()); }   // the device's own date
  function offOf(settings) { var o = settings && settings.seasonsOff; return Array.isArray(o) ? o : []; }
  function isOff(settings, id) { return offOf(settings).indexOf(id) >= 0; }
  /** The fourth Sunday before Christmas Day. */
  function adventStart(y) { var x = day(y, 12, 25); return Core.addDays(x, -(x.getDay() || 7) - 21); }

  /** Each season that starts in the year y: id → [first day, last day], both included. */
  function windows(y, settings) {
    var e = Core.easter(y), d = function (n) { return Core.addDays(e, n); };
    return {
      lent: [d(-46), d(-8)], palm: [d(-7), d(-3)], friday: [d(-2), d(-1)], easter: [d(0), d(13)], ascension: [d(39), d(48)], pentecost: [d(49), d(55)], trinity: [d(56), d(56)],
      reformation: [day(y, 10, 31), day(y, 10, 31)], saints: [day(y, 11, 1), day(y, 11, 1)], advent: [adventStart(y), day(y, 12, 23)],
      // With Advent switched off, Christmas starts on 1 December instead
      christmas: [isOff(settings, 'advent') ? day(y, 12, 1) : day(y, 12, 24), day(y + 1, 1, 6)]
    };
  }
  /** The next time a season comes round (or the one running now): { from, to } as 'yyyy-mm-dd'. */
  function dates(id, date, settings) {
    var now = Core.iso(toDate(date)), y = toDate(date).getFullYear();
    for (var i = y - 1; i <= y + 1; i++) {
      var w = windows(i, settings)[id];
      if (w && Core.iso(w[1]) >= now) return { from: Core.iso(w[0]), to: Core.iso(w[1]) };
    }
    return null;
  }
  /** The season of a date: its id, or '' when there is none or the church has switched it off. */
  function season(date, settings) {
    var now = Core.iso(toDate(date));
    for (var i = 0; i < LIST.length; i++) {
      var id = LIST[i][0], w = dates(id, date, settings);
      if (w && w.from <= now && !isOff(settings, id)) return id;
    }
    return '';
  }
  /** The season to show on this device now. settings.noSeasons: the person switched the pictures off here (Me → Appearance).
   *  window.HUB_NO_SEASONS: the tests and the manual's picture robot, so that they don't change with the calendar. */
  function current(settings) {
    if (typeof window !== 'undefined' && window.HUB_NO_SEASONS) return '';
    return settings && settings.noSeasons ? '' : season(new Date(), settings);
  }
  /** Advent: one more candle each Sunday, four at most. */
  function candles(date) {
    var d = toDate(date), n = Math.round((d - adventStart(d.getFullYear())) / 86400000);
    return n < 0 ? 4 : Math.min(4, Math.floor(n / 7) + 1);
  }

  /* ---------- the drawings (in the same 560 × 200 box as the other pictures; the ground runs on past its edges) ---------- */
  var uid = '', count = 0;
  function gid(n) { return 'sn' + uid + '-' + n; }
  function cls(f, line) { return 'class="sf-' + f + (line ? ' ss-' + line : '') + '"'; }
  function path(d, f, line, w) { return '<path ' + cls(f, line) + (w ? ' stroke-width="' + w + '"' : '') + ' d="' + d + '"/>'; }
  function circ(x, y, r, f, line, w) { return '<circle ' + cls(f, line) + (w ? ' stroke-width="' + w + '"' : '') + ' cx="' + x + '" cy="' + y + '" r="' + r + '"/>'; }
  function ell(x, y, a, b, f) { return '<ellipse ' + cls(f) + ' cx="' + x + '" cy="' + y + '" rx="' + a + '" ry="' + b + '"/>'; }
  function rect(x, y, w, h, f, r, line, lw) { return '<rect ' + cls(f, line) + (lw ? ' stroke-width="' + lw + '"' : '') + ' x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '"' + (r ? ' rx="' + r + '"' : '') + '/>'; }
  function round(d, c) { return '<path fill="url(#' + gid(c) + ')" d="' + d + '"/>'; }   // filled with a gradient made above
  function at(x, y, s, rot, inner) { return '<g transform="translate(' + x + ' ' + y + ') rotate(' + rot + ') scale(' + s + ')">' + inner + '</g>'; }
  function stop(o, c, a) { return '<stop offset="' + o + '" class="sp-' + c + '" stop-opacity="' + a + '"/>'; }
  function glow(x, y, r, c) {
    var n = 'g' + (++count);
    return '<defs><radialGradient id="' + gid(n) + '">' + stop(0, c, .95) + stop('.35', c, .45) + stop(1, c, 0) + '</radialGradient></defs><circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="url(#' + gid(n) + ')"/>';
  }
  /** A shape that comes out of the background towards the left, where the title is. */
  function fade(c, d) {
    var n = 'f' + (++count);
    return '<defs><linearGradient id="' + gid(n) + '" gradientUnits="userSpaceOnUse" x1="-120" x2="150" y1="0" y2="0">' + stop(0, c, 0) + stop(1, c, 1) + '</linearGradient></defs>' + round(d, n);
  }
  function ground(c, y) { return fade(c, 'M-120 420V' + (y + 8) + 'Q100 ' + (y - 18) + ' 300 ' + y + 'T700 ' + (y - 6) + 'V420z'); }
  function flame(x, y, s, a, b) { return at(x, y, s, 0, path('M0 0C-20 -8 -20 -32 -4 -44C-6 -34 2 -32 3 -60C22 -42 26 -10 0 0z', a) + path('M1 -3C-9 -8 -8 -22 2 -32C12 -20 12 -8 1 -3z', b)); }
  function person(x, y, s, f, skin) { return at(x, y, s, 0, path('M-13 0V-24Q-13 -40 0 -40T13 -24V0z', f) + circ(0, -49, 9, skin || '6B4530')); }
  function cross(x, y, s, f) { return at(x, y, s, 0, rect(-4, -60, 8, 60, f, 1.5) + rect(-19, -46, 38, 8, f, 1.5)); }
  function cloud(x, y, s, f) { return at(x, y, s, 0, path('M-60 20a22 22 0 0 1 4 -43a34 34 0 0 1 62 -10a26 26 0 0 1 44 16a19 19 0 0 1 6 37z', f)); }
  function blade(x, y, rot, s, f) { return at(x, y, s, rot, path('M0 0Q-14 -14 0 -40Q14 -14 0 0z', f)); }
  function leaf(x, y, rot, s, f) { return at(x, y, s, rot, path('M0 0C-14 -10 -14 -34 0 -46C14 -34 14 -10 0 0z', f)); }
  function palm(x, y, s, rot) {
    var o = path('M0 0Q6 -50 0 -104', 'none', '3E7D3A', 3.5), i;
    for (i = 0; i < 9; i++) {
      var yy = -14 - i * 10, l = 40 - Math.abs(i - 3) * 4;
      o += path('M2 ' + yy + 'Q' + (l * .6) + ' ' + (yy - 8) + ' ' + l + ' ' + (yy - 26) + 'Q' + (l * .35) + ' ' + (yy - 20) + ' 2 ' + (yy - 7) + 'z', i % 2 ? '5FA052' : '4B8D46') +
        path('M2 ' + yy + 'Q' + (-l * .6) + ' ' + (yy - 8) + ' ' + (-l) + ' ' + (yy - 26) + 'Q' + (-l * .35) + ' ' + (yy - 20) + ' 2 ' + (yy - 7) + 'z', i % 2 ? '4B8D46' : '5FA052');
    }
    return at(x, y, s, rot, o);
  }
  function bloom() {
    var o = '';
    [-58, -30, 0, 30, 58].forEach(function (r) { o += at(0, 0, 1, r, path('M0 0C-11 -12 -10 -28 0 -38C10 -28 11 -12 0 0z', 'FFFFFF', 'C9B8D6', 1.5)); });
    return o + path('M0 -2L-7 -20M0 -2L0 -23M0 -2L7 -20', 'none', 'E0A01B', 1.8) + circ(-7, -21, 2.6, 'E08A00') + circ(0, -24, 2.6, 'E08A00') + circ(7, -21, 2.6, 'E08A00') + path('M-6 0Q0 13 6 0z', '7FAE62');
  }
  function lily(x, y, s) {
    return at(x, y, s, 0, path('M0 0Q-4 -40 -2 -78M0 -30Q14 -48 26 -58', 'none', '4F8A4A', 4) + path('M0 -4Q-30 -18 -34 -50Q-8 -36 0 -4z', '6BA35B') + path('M0 0Q26 -8 36 -34Q8 -28 0 0z', '4F8A4A') +
      at(-3, -80, 1, -10, bloom()) + at(28, -60, .75, 38, bloom()));
  }

  var ART = {
    advent: function (lit) {
      var o = ell(400, 146, 152, 30, '1F5A38') + ell(400, 140, 112, 15, '3A285E'), i;
      function candle(x, y, f, on) {
        return (on ? glow(x, y - 86, 44, 'FFC65C') : '') + rect(x - 11, y - 66, 22, 66, f, 4) + (on ? flame(x, y - 66, .42, 'F08A1D', 'FFE9A8') : path('M' + x + ' ' + (y - 66) + 'v-7', 'none', '2B1E46', 2.4));
      }
      // Lit in turn: two violet, the rose one, the last violet. The white one in the middle waits for Christmas.
      o += candle(400, 130, 'FFF8EA', false) + candle(290, 148, '8D63C9', lit > 0) + candle(345, 160, '8D63C9', lit > 1) + candle(455, 160, 'E58BB0', lit > 2) + candle(510, 148, '8D63C9', lit > 3);
      for (i = 0; i < 15; i++) {
        var a = Math.PI * (i / 14), x = Math.round(400 + 150 * Math.cos(a)), y = Math.round(150 + 26 * Math.sin(a));
        o += blade(x, y, i % 2 ? 60 : -60, .62, i % 3 ? '2F7D4F' : '4B9A66') + blade(x, y + 4, i % 2 ? -20 : 20, .55, '3C8C5A');
      }
      [270, 330, 398, 470, 528].forEach(function (bx, n) { o += circ(bx, 164 + (n === 2 ? 14 : n % 2 ? 8 : 0), 5, 'D63A33'); });
      return o;
    },
    christmas: function () {
      var o = '';
      [[40, 40], [90, 90], [150, 30], [205, 70], [262, 28], [300, 84], [470, 34], [530, 80], [110, 130], [505, 120]].forEach(function (q, i) { o += circ(q[0], q[1], i % 3 ? 1.8 : 2.8, 'FFF1C9'); });
      o += fade('22406E', 'M-120 420V164Q60 118 230 144T430 134T700 150V420z') + glow(392, 52, 55, 'FFD978') +
        at(392, 52, 1.05, 0, path('M0 -34L5 -6L24 0L5 6L0 58L-5 6L-24 0L-5 -6z', 'FFD56B') + path('M-13 -13L0 -4L13 -13L4 0L13 13L0 4L-13 13L-4 0z', 'FFD56B') + circ(0, 0, 5, 'FFF6D8')) +
        path('M386 100L345 160H440L398 100z', 'beam');
      function house(x, y, w, t) { return rect(x, y - t, w, t, '132A4F') + rect(x + w / 2 - 3, y - t + 8, 6, 9, 'FFCF6B', 3); }
      o += house(180, 160, 26, 26) + house(206, 160, 20, 38) + house(226, 160, 30, 22) + path('M241 138m-15 0a15 13 0 0 1 30 0z', '132A4F') + house(486, 164, 24, 28) + house(510, 164, 30, 20) +
        path('M346 166V138L392 112L438 138V166z', '5A3A1F') + path('M338 142L392 108L446 142L441 148L392 118L343 148z', '8A5C33') + path('M356 166V142L392 122L428 142V166z', 'FFD98A') +
        path('M380 166l4 -10h16l4 10z', '8A5C33') + path('M382 156q10 -9 20 0z', 'FFF9EA') + path('M362 166v-12q0 -7 6 -7t6 7v12z', '3563A8') + circ(368, 143, 4.5, '5A3A1F') +
        path('M410 166v-14q0 -7 6 -7t6 7v14z', '8C3B2E') + circ(416, 141, 4.5, '5A3A1F');
      return o + fade('0F2344', 'M-120 420V182Q120 150 300 168T700 166V420z');
    },
    lent: function () {
      return glow(430, 70, 110, 'FFF0CF') + circ(430, 70, 22, 'FFF6E2') + ground('C99F7C', 122) + path('M290 124L340 74L372 100L400 82L452 124z', 'B98C6B') + path('M340 74L372 100L352 124H318z', 'A87B5C') +
        ground('B5835D', 150) + path('M360 420C330 250 460 200 410 172C386 160 420 150 432 142C452 156 418 164 448 178C520 212 440 300 540 420z', 'EBD2B2') +
        path('M170 168q-2 -34 4 -52M173 140l-20 -20M174 130l22 -24M160 127l-3 -14M188 114l2 -14', 'none', '6B4A33', 4) + ell(500, 172, 20, 9, '8F6548') + ell(522, 177, 13, 7, '7D563C') + ell(250, 180, 14, 6, '8F6548') + cross(432, 146, .42, '5A3A27');
    },
    palm: function () {
      var o = glow(400, 60, 130, 'FFE79A') + ground('D9C08F', 140) + path('M280 142V84h26v-16h14v16h30V60h16V46h12v14h16v24h50V68h14v16h26v58z', 'C9A574') + path('M392 142v-30a20 22 0 0 1 40 0v30z', '7D5A3A');
      [296, 334, 366, 470].forEach(function (x) { o += rect(x, 98, 8, 13, '7D5A3A', 4); });
      return o + ground('C6A871', 160) + path('M396 142h32L500 420H300z', 'F1E0B8') + palm(212, 196, 1.25, -14) + palm(262, 200, .95, 12) + palm(530, 198, 1.25, 12) + palm(486, 202, .9, -10) +
        at(400, 172, .5, 82, palm(0, 0, 1, 0)) + at(424, 190, .55, -80, palm(0, 0, 1, 0));
    },
    friday: function () {
      return glow(400, 124, 180, 'C9735A') + cloud(250, 46, 1.1, 'dusk') + cloud(510, 40, 1.25, 'dusk') + path('M200 420V176Q300 160 344 134Q400 108 456 134Q500 160 620 172V420z', '17141B') +
        ground('17141B', 176) + cross(400, 124, 1.75, '0E0C11') + cross(336, 142, 1.15, '0E0C11') + cross(464, 142, 1.15, '0E0C11');
    },
    easter: function () {
      return glow(210, 120, 150, 'FFE79A') + circ(210, 132, 30, 'FFD257') + fade('C9A9C9', 'M-120 420V164Q70 120 220 142T420 140T700 128V420z') +
        cross(150, 140, .7, '6B4A5E') + cross(180, 136, .95, '6B4A5E') + cross(212, 140, .7, '6B4A5E') +
        path('M280 200Q286 86 380 74Q492 64 540 200z', 'A98B78') + path('M300 200Q306 104 384 92Q462 88 480 200z', 'BFA28D') + path('M352 188V146a32 34 0 0 1 64 0V188z', '4A3530') +
        path('M362 188V150a22 26 0 0 1 44 0V188z', 'FFE9A6') + path('M366 180h36v8h-36z', 'FFFFFF') + circ(456, 158, 33, '8E7262') + circ(456, 158, 24, 'none', 'A98B78', 3) +
        fade('7FAE62', 'M-120 420V186Q120 164 300 184T700 182V420z') + lily(300, 196, .75) + lily(512, 198, .85);
    },
    ascension: function () {
      var o = glow(400, 44, 150, 'FFF3B8'), i;
      for (i = -3; i <= 3; i++) o += at(400, 40, 1, i * 17, path('M-6 0L-20 190H20L6 0z', 'ray'));
      o += circ(400, 42, 24, 'FFF9DD') + cloud(330, 58, 1.15, 'FFFFFF') + cloud(474, 54, 1.1, 'FFFFFF') + cloud(404, 80, .9, 'F4FAFE') + cloud(196, 54, .6, 'mist') + ground('8DBB78', 164) + path('M40 420Q280 142 400 142T760 420z', '6FA35C');
      [[352, 164, .62, '8C3B2E'], [374, 158, .66, '3563A8'], [398, 155, .68, 'B7791F'], [422, 157, .66, '5B3F8A'], [446, 163, .62, '2F7A78']].forEach(function (q) { o += person(q[0], q[1], q[2], q[3]); });
      return o;
    },
    pentecost: function () {
      var o = glow(400, 66, 130, 'FFFBE6') + path('M150 60Q230 30 300 56M170 88Q240 66 296 84M640 60Q560 30 500 56M640 92Q560 66 506 86', 'none', 'wind', 4), X = [262, 308, 354, 400, 446, 492, 538];
      o += at(400, 74, .95, 0, path('M-60 -6Q-34 -10 -18 -2Q-30 -40 -8 -66Q14 -46 16 -14Q30 -44 56 -52Q58 -18 30 6Q40 6 46 14Q34 14 28 20Q10 34 -14 22Q-30 14 -60 22Q-50 8 -60 -6z', 'FFFFFF', 'D9A66B', 1.6) +
        path('M46 14l11 3l-12 4z', 'E08A00') + circ(35, 12, 2, '4A3530') + path('M-8 -56Q-6 -28 4 -8M24 -30Q18 -14 14 -4', 'none', 'E3C9A2', 1.6));
      X.forEach(function (x, i) { o += flame(x, i % 2 ? 138 : 146, .5, 'D9391E', 'FFD257'); });
      X.forEach(function (x, i) { o += person(x, 214, 1.05, ['8C3B2E', '3563A8', 'B7791F', '5B3F8A', '2F7A78', 'A8496B', '3F4B94'][i], ['6B4530', '8A5A3C', '4A2E20'][i % 3]); });
      return o;
    },
    trinity: function () {
      return glow(400, 98, 140, 'FFF6CC') + path('M322 150L310 62L360 104L400 34L440 104L490 62L478 150z', 'D99A1C', 'B67A0E', 3) + path('M322 150L320 132H480L478 150z', 'B67A0E') +
        leaf(250, 176, -24, 1.2, '6FA98C') + leaf(268, 178, 18, 1, '8FC0A6') + leaf(540, 176, 24, 1.2, '6FA98C') + leaf(522, 178, -18, 1, '8FC0A6');
    },
    reformation: function () {
      var o = glow(396, 84, 140, 'FFF3C4'), i;
      for (i = -3; i <= 3; i++) o += at(396, 110, 1, i * 24, path('M-4 -40L-10 -104H10L4 -40z', 'shine'));
      o += path('M270 146Q336 122 396 146Q456 122 522 146V158Q456 136 396 160Q336 136 270 158z', '7A2A22') + path('M278 142Q338 118 396 142V66Q338 42 278 66z', 'FFFDF6', 'C9A27C', 1.8) +
        path('M514 142Q454 118 396 142V66Q454 42 514 66z', 'FFF8EA', 'C9A27C', 1.8) +
        path('M294 78Q338 62 382 80M294 92Q338 76 382 94M294 106Q338 90 382 108M294 120Q338 104 382 122M410 108Q454 92 498 106M410 122Q454 106 498 120', 'none', 'B79A80', 2.4) +
        at(454, 99, .62, 0, cross(0, 0, 1, 'A6281E')) + path('M462 132l10 34l7 -9l11 5l-12 -36z', 'A6281E');
      [[236, 64], [552, 50]].forEach(function (q) {
        var x = q[0], h = q[1], y = 178;
        o += glow(x, y - h - 14, 34, 'FFC65C') + rect(x - 9, y - h, 18, h, 'FFF8EA', 3, 'D9BC8C', 1.6) + path('M' + x + ' ' + (y - h - 26) + 'q11 14 0 23q-11 -9 0 -23z', 'F08A1D') + path('M' + x + ' ' + (y - h - 15) + 'q5 7 0 11q-5 -4 0 -11z', 'FFE9A8');
      });
      return o;
    },
    saints: function () {
      var o = glow(400, 40, 170, 'FFFFFF'), skin = ['6B4530', 'C98F68', '4A2E20', 'E2B48E', '8A5A3C'], i;
      for (i = -4; i <= 4; i++) o += at(400, 24, 1, i * 20, path('M-3 0L-13 130H13L3 0z', 'veil'));
      o += at(400, 42, 1.1, 0, path('M-34 14L-40 -18L-19 -2L0 -28L19 -2L40 -18L34 14z', 'E3A21A') + rect(-34, 16, 68, 8, 'C98A1B', 3) + circ(0, -28, 4, 'FFF3C4') + circ(-40, -18, 3.5, 'FFF3C4') + circ(40, -18, 3.5, 'FFF3C4'));
      [[136, .62, 12, 27], [164, .82, 10, 34], [204, 1.1, 8, 44]].forEach(function (q, r) {
        for (var n = 0; n < q[2]; n++) {
          var x = 400 + (n - (q[2] - 1) / 2) * q[3];
          o += person(x, q[0], q[1], r === 0 ? 'F6EBD3' : r === 1 ? 'FFFFFF' : 'FFFDF6', skin[(n * 2 + r) % 5]);
          if (r === 2 && n % 2 === 0) o += at(x + 15, q[0] - 12, .36, 14, palm(0, 0, 1, 0));
        }
      });
      return o;
    }
  };

  /** A season's picture, ready to put inside a heading. Its gradients get ids of their own each time, as a page may hold several. */
  function svg(id, date) {
    if (!ART[id]) return '';
    uid = String(++uidNext); count = 0;
    return '<svg class="hero-art" viewBox="0 0 560 200" preserveAspectRatio="xMaxYMid meet" aria-hidden="true" focusable="false">' + ART[id](candles(date || new Date())) + '</svg>';
  }
  var uidNext = 0;
  function nameOf(id) { for (var i = 0; i < LIST.length; i++) if (LIST[i][0] === id) return LIST[i][1]; return ''; }

  return { LIST: LIST, season: season, current: current, dates: dates, candles: candles, svg: svg, nameOf: nameOf };
})();
if (typeof module !== 'undefined') module.exports = Seasons;
