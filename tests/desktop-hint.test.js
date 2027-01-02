/* node tests/desktop-hint.test.js – when a phone counts as asking for the desktop website (js/desktop-hint.js). */
'use strict';
const assert = require('assert');
const H = require('../js/desktop-hint.js');
const e = (o) => Object.assign({ screenW: 393, screenH: 873, layoutW: 980, upright: true, touch: true }, o);
assert(H.asked(e()), 'a phone laid out 980 wide');
assert.strictEqual(H.zoom(e()), 2.5);
assert(!H.asked(e({ layoutW: 393 })), 'the ordinary phone page');
assert(!H.asked(e({ layoutW: 480 })), 'a slightly wider one');
assert(!H.asked(e({ touch: false })), 'a computer with a small screen');
assert(!H.asked(e({ screenW: 800, screenH: 1280 })), 'a tablet');
assert(!H.asked(e({ screenW: 1920, screenH: 1080, layoutW: 1920, touch: true })), 'a touch computer');
assert(!H.asked(e({ upright: false, layoutW: 873 })), 'sideways: not judged, as some phones report the screen unturned');
assert(!H.asked(e({ screenW: 0, screenH: 0 })), 'no screen size, no note');
console.log('desktop-hint: all checks passed');
