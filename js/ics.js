/* Church & Trellis – a person's scheduled positions as a calendar file (.ics), for Me → Serving → Add to my calendar.
 * Pure: it makes text from records the phone already holds, and nothing is kept or sent anywhere. Tested by tests/ics.test.js.
 * Only the position, the church's name, the day and the time go in – never a person's name, a reason or a contact detail.
 *
 * Times are written as the clock shows them (no time zone), which is the church's own clock: an 08:00 service is 08:00 in the calendar.
 * Each entry's id comes from the scheduled position's id, and SEQUENCE grows with the time, so adding the file again changes
 * the entry that is there instead of adding a second one. */
var Ics = (function () {
  'use strict';
  var MINUTES = 90;

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function text(s) { return String(s || '').replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/([,;])/g, '\\$1'); }
  /** yyyymmdd, or yyyymmddThhmmss, from a time counted as if the clock were UTC. */
  function day(ms) { var d = new Date(ms); return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()); }
  function clock(ms) { var d = new Date(ms); return day(ms) + 'T' + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + '00'; }
  /** A line of a calendar file is at most 75 bytes: longer ones carry on, after a space, on the next line. */
  function fold(line) {
    var out = '', size = 0;
    Array.from(line).forEach(function (ch) {
      var c = ch.codePointAt(0), n = c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
      if (size + n > 75) { out += '\r\n '; size = 1; }
      out += ch; size += n;
    });
    return out;
  }
  /** When a service is: its DTSTART and DTEND lines. A service with no time is the whole day. null without a date. */
  function when(s) {
    var d = /^(\d{4})-(\d\d)-(\d\d)$/.exec((s && s.date) || ''); if (!d) return null;
    var t = /^(\d{1,2}):(\d\d)/.exec(s.time || ''), start = Date.UTC(+d[1], +d[2] - 1, +d[3], t ? +t[1] : 0, t ? +t[2] : 0);
    if (!t) return ['DTSTART;VALUE=DATE:' + day(start), 'DTEND;VALUE=DATE:' + day(start + 864e5)];
    return ['DTSTART:' + clock(start), 'DTEND:' + clock(start + MINUTES * 60000)];
  }

  /**
   * The text of the file, or '' when there is nothing to put in it.
   * o = { turns: the person's own scheduled positions [{ id, serviceId, positionId, status, state }], services, positions,
   *       church: its name, cancelled: the word for "Cancelled" in the person's language, now: ms }
   * A draft is left out. One the person said no to, or on a cancelled service, is marked cancelled.
   */
  function file(o) {
    var by = function (list) { var m = {}; (list || []).forEach(function (x) { m[x.id] = x; }); return m; };
    var services = by(o.services), positions = by(o.positions), seen = {}, now = o.now || 0;
    var stamp = clock(now) + 'Z', sequence = Math.max(0, Math.floor((now - Date.UTC(2026, 0, 1)) / 60000));
    var list = (o.turns || []).map(function (a) {
      var s = services[a.serviceId], at = when(s);
      if (!at || a.state === 'draft' || seen[a.id]) return null;
      seen[a.id] = true;
      return { a: a, s: s, at: at, key: s.date + ' ' + (s.time || '') + ' ' + a.id };
    }).filter(Boolean).sort(function (x, y) { return x.key < y.key ? -1 : x.key > y.key ? 1 : 0; });
    if (!list.length) return '';
    var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Church & Trellis//Serving//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
    list.forEach(function (x) {
      var off = x.a.status === 'declined' || !!x.s.cancelled;
      var title = [(positions[x.a.positionId] || {}).name, o.church].filter(Boolean).join(', ') || 'Church & Trellis';
      if (off && o.cancelled) title = o.cancelled + ': ' + title;   // not every calendar shows STATUS, so the title says it too
      lines.push('BEGIN:VEVENT', 'UID:' + x.a.id + '@churchandtrellis.com', 'DTSTAMP:' + stamp, 'SEQUENCE:' + sequence, x.at[0], x.at[1],
        'SUMMARY:' + text(title), 'STATUS:' + (off ? 'CANCELLED' : 'CONFIRMED'), 'TRANSP:' + (off ? 'TRANSPARENT' : 'OPAQUE'), 'END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    return lines.map(fold).join('\r\n') + '\r\n';
  }

  return { MINUTES: MINUTES, file: file };
})();
if (typeof module !== 'undefined') module.exports = Ics;
