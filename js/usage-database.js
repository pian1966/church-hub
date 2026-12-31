/* Church & Trellis – Usage → Database use: how much of Firebase's free daily allowance the church uses, and what that means. For Administrators and
 * Pastors, on the Usage page (js/mod-usage.js gives it the records it already fetched: nothing more is read). Every number and every verdict comes
 * from js/allowance.js (look: fixed rules, tested in tests/allowance.test.js); here are only the words and the drawing. Words: js/i18n/usage.js;
 * look: css/usage.css (ud-…). A person's name beside a count is about how the app is used there, never about them. */
var UsageDatabase = (function () {
  'use strict';
  var H = Hub, esc = H.esc, S = Store, T = I18n.t, TN = I18n.tn, A = Allowance;
  var chosen = '';   // the day whose climb is shown ('' = the latest)

  function num(n) { return Math.round(n || 0).toLocaleString('en-ZA'); }
  function pct(n, of) { return Math.round(100 * n / of) + '%'; }
  function when(ms) { var d = new Date(ms); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  /** The time on the church's clock, with the weekday when that is already the next day there ("04:50, Sun"): Google's day runs from morning to morning. */
  function clock(day, min) {
    var t = new Date(A.start(day) + min * 60000), dow = (I18n.dow && I18n.dow()) || H.DOW || [], w = new Date(day + 'T00:00:00Z').getUTCDay();
    return when(t) + (t.getDay() !== w && dow[t.getDay()] ? ', ' + String(dow[t.getDay()]).slice(0, 3) : '');
  }
  function resets(now) { return when(A.start(A.back(A.day(now), -1))); }
  function date(d) { return H.fmt(d, true); }
  function card(title, lead, body, cls) { return '<section class="panel u-card' + (cls ? ' ' + cls : '') + '"><h2>' + esc(title) + '</h2>' + (lead ? '<p class="hint u-lead">' + esc(lead) + '</p>' : '') + body + '</section>'; }
  function table(head, rows) {
    return '<details class="u-nums"><summary>' + T('See the numbers') + '</summary><table><thead><tr>' + head.map(function (h) { return '<th scope="col">' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) { return '<tr>' + r.map(function (x, i) { return i ? '<td>' + esc(x) + '</td>' : '<th scope="row">' + esc(x) + '</th>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></details>';
  }
  function nameOf(id) { var p = S.get('people', id); return p ? H.name(p) : T('Someone no longer in People'); }

  /* ---------- the verdict, in words ---------- */
  function headline(l) {
    return l.level === 'out' ? T('The free allowance is running out') : l.level === 'near' ? T('The church comes close to the free allowance') :
      l.level === 'better' ? T('It ran out before, but not in the last week') : l.level === 'ok' ? T('The free allowance is enough') : T('Too early to say');
  }
  function facts(l, now) {
    var out = [];
    if (l.level === 'little') out.push(l.counted < l.older ? T('Most people’s apps are an older version that doesn’t count yet, so this can’t be judged.') : T('Counting has only just begun. After three whole days this page says whether the free allowance is enough.'));
    else out.push(T('On an ordinary day about {a} reads are used, {p} of the free {n}. The busiest day, {d}, used about {b} ({q}).', { a: num(l.ordinary), p: pct(l.ordinary, A.LIMITS.r), n: num(A.LIMITS.r), d: date(l.busiest.date), b: num(l.busiest.r), q: pct(l.busiest.r, A.LIMITS.r) }));
    var n = l.outs.length, last = l.outs[n - 1];
    if (n) out.push(TN('It ran out on {n} day in the last two weeks: {d}, at about {t}.', 'It ran out on {n} days in the last two weeks, the last time on {d} at about {t}.', n, { d: date(last.date), t: clock(last.date, last.o) }) + ' ' +
      T('Until it starts again, at about {t}, people see only what their phone already had.', { t: resets(now) }));
    return out;
  }
  function cause(l) {
    var c = l.cause; if (!c) return '';
    if (c.kind === 'person') return T('Much of it comes from one person’s phone or computer: {name}, {p} of this week’s reads.', { name: nameOf(c.id), p: pct(c.share, 1) }) + (c.why ? ' ' + (c.why === 'returns' ? T('The app is opened, or come back to, very often there.') : T('Everything is downloaded afresh there again and again.')) : '');
    if (c.kind === 'version') return T('Much of it comes from version {v}: {p} of this week’s reads, though few people have it.', { v: c.id, p: pct(c.share, 1) });
    return c.kind === 'returns' ? T('Most of it is the app asking whether anything has changed, each time it is opened or come back to.') :
      c.kind === 'downloads' ? T('Most of it is whole lists being downloaded: on a new phone, on a shared computer, or after a long time away.') : T('It is spread over everyone, and nothing stands out.');
  }
  var STEPS = {
    accounts: function () { return T('Stay signed in. If you use two accounts, keep them in two separate browser profiles.'); },
    nothing: function () { return T('There is nothing you need to do.'); },
    wait: function () { return T('Nothing to do now. Look here again in a few days.'); },
    watch: function () { return T('Look here again in a week, and see which days stand out.'); },
    tabs: function () { return T('On a computer, keep one Church & Trellis tab open and close the others.'); },
    signout: function () { return T('Stay signed in on your own phone and computer: after signing out, everything is downloaded again.'); },
    update: function () { return T('Ask the people on that version to close the app and open it again.'); },
    plan: function () { return T('If it keeps running out, ask whoever looks after Church & Trellis about Firebase’s Blaze plan: the free allowance stays free there, and only what goes over it is paid for.'); },
    links: function () { return T('Only {n} sign-in links a day can be emailed for free. People can also sign in with Google, or with a number and PIN.', { n: A.LIMITS.l }); }
  };
  function also(l) {
    var name = { w: T('saves'), d: T('deletions'), l: T('emailed sign-in links') };
    return l.also.length ? T('Close to the free limit too: {list}.', { list: l.also.map(function (k) { return name[k]; }).join(', ') }) : '';
  }
  /** Said once: at the foot of the page – or in the verdict itself, when a day ran out though fewer reads than the limit were counted, which needs it there. */
  function estimates() { return T('These are estimates that the app makes itself. The robots, the Firebase console and older versions of the app are not in them. Google’s own count is in the Firebase console, under Usage.'); }
  function under(l) { return l.outs.some(function (o) { return l.days.some(function (d) { return d.date === o.date && d.r < A.LIMITS.r; }); }); }
  function verdict(l, now) {
    var mark = l.level === 'ok' ? '✓' : l.level === 'little' ? '…' : '!', lines = facts(l, now), why = cause(l), more = also(l);
    if (why) lines.push(why); if (more) lines.push(more);
    var full = fullWords(l.fulls), steps = l.steps;
    if (signsOut(l.fulls)) steps = ['accounts'].concat(steps.filter(function (s) { return s !== 'signout' && s !== 'nothing'; }));
    return '<section class="panel u-card ud-verdict ' + l.level + '"><h2><span class="ud-mark" aria-hidden="true">' + mark + '</span>' + esc(headline(l)) + '</h2>' +
      lines.map(function (x) { return '<p>' + esc(x) + '</p>'; }).join('') +
      (full ? '<p class="ud-full">' + esc(full) + '</p><p class="hint ud-fullhint">' + esc(T('A full download fetches everything afresh. It uses far more of the free allowance than an ordinary opening.')) + '</p>' : '') +
      '<h3 class="u-sub">' + T('What to do next') + '</h3><ul class="ud-steps">' + steps.map(function (s) { return '<li>' + esc(STEPS[s]()) + '</li>'; }).join('') + '</ul>' +
      (l.older && !(l.level === 'little' && l.counted < l.older) ? '<p class="hint">' + esc(TN('{n} person’s app is an older version and isn’t counted yet, so the real number is higher.', '{n} people’s apps are an older version and aren’t counted yet, so the real number is higher.', l.older)) + '</p>' : '') + (under(l) ? '<p class="hint">' + esc(estimates()) + '</p>' : '') + '</section>';
  }

  /* ---------- why everything was downloaded again ---------- */
  /** The reason as it follows a number or "most of them" (the letters are Allowance.FULLS; docs/ARCHITECTURE.md "Counting database use"). It is about the device. */
  function how(k) {
    return ({ n: T('on a new device'), s: T('after signing in again'), a: T('after another account on this device'), d: T('after 14 days without one'),
      v: T('after View as'), c: T('on a shared computer'), r: T('after a change of role'), w: T('because the copy on the device looked wrong') })[k] || '';
  }
  function counted(k, n) {
    var o = { n: n };
    return k === 'n' ? TN('{n} new device', '{n} new devices', n) : k === 's' ? T('{n} after signing in again', o) : k === 'a' ? T('{n} after another account on this device', o) :
      k === 'd' ? T('{n} after 14 days without one', o) : k === 'v' ? T('{n} after View as', o) : k === 'c' ? T('{n} on a shared computer', o) :
      k === 'r' ? T('{n} after a change of role', o) : T('{n} because the copy on the device looked wrong', o);
  }
  function reasons(by) { return Object.keys(by).sort(function (a, b) { return by[b] - by[a] || A.FULLS.indexOf(a) - A.FULLS.indexOf(b); }); }
  /** Most first, at most three reasons, then how many others. */
  function listed(by) {
    var keys = reasons(by), rest = keys.slice(3).reduce(function (n, k) { return n + by[k]; }, 0), out = keys.slice(0, 3).map(function (k) { return counted(k, by[k]); }).join(', ');
    return rest ? out + ' ' + TN('and {n} other', 'and {n} others', rest) : out;
  }
  /** One sentence for the whole church: today's (Google's day), or else the last 7 days'. '' when there was none at all. */
  function fullWords(f) {
    var today = f.today, week = f.week;
    if (today.n) return TN('{n} full download today: {list}.', '{n} full downloads today: {list}.', today.n, { list: listed(today.by) });
    if (!week.n) return '';
    var top = reasons(week.by)[0], o = { n: week.n, how: how(top), list: listed(week.by) };
    return T('No full downloads today.') + ' ' + (week.by[top] === week.n ? T('{n} in the last 7 days, {how}.', o) :
      week.by[top] * 2 > week.n ? T('{n} in the last 7 days, most of them {how}.', o) : T('{n} in the last 7 days: {list}.', o));
  }
  /** Most of the ones the sentence is about came after signing in again, or after another account. */
  function signsOut(f) { var x = f.today.n ? f.today : f.week; return x.n > 0 && ((x.by.s || 0) + (x.by.a || 0)) * 2 > x.n; }

  /* ---------- the charts ---------- */
  function daysChart(l, now) {
    var max = Math.max(A.LIMITS.r * 1.12, l.busiest.r * 1.12), line = 100 * A.LIMITS.r / max, pick = picked(l);
    var cols = l.days.map(function (d) {
      var ran = d.o !== undefined, tip = date(d.date) + (d.today ? ' (' + T('Today') + ')' : '') + ': ' + (d.people ? T('{n} reads', { n: num(d.r) }) : T('not counted')) + (ran ? '. ' + T('Ran out at about {t}', { t: clock(d.date, d.o) }) : '');
      return '<button type="button" class="ud-col' + (ran ? ' ran' : '') + (d.today ? ' now' : '') + (d === pick ? ' on' : '') + '" data-act="usage:dbday" data-v="' + d.date + '" aria-pressed="' + (d === pick) + '" aria-label="' + esc(tip) + '" title="' + esc(tip) + '"' + (d.h ? '' : ' disabled') + '>' +
        '<span class="ud-bar"><i style="height:' + (100 * d.r / max).toFixed(1) + '%">' + (ran ? '<em aria-hidden="true">✕</em>' : '') + '</i></span><small>' + parseInt(d.date.slice(8), 10) + '</small></button>';
    }).join('');
    return card(T('Reads each day'), T('A read is one record fetched from the database. Tap a day to see when its reads climbed. Each day starts at about {t}, when Google starts the free allowance again.', { t: resets(now) }),
      '<div class="ud-chart" role="group" aria-label="' + esc(T('Reads on each of the last 14 days, against the free limit')) + '"><span class="ud-limit" style="--at:' + line.toFixed(1) + '"><b>' + esc(T('Free limit: {n}', { n: num(A.LIMITS.r) })) + '</b></span>' + cols + '</div>' +
      (l.outs.length ? '<p class="hint"><span class="ud-key" aria-hidden="true">✕</span> ' + T('The allowance ran out on this day') + '</p>' : '') +
      table([T('Date'), T('Reads'), T('Of the free limit'), T('Ran out at')], l.days.slice().reverse().map(function (d) { return [date(d.date), d.people ? num(d.r) : '–', d.people ? pct(d.r, A.LIMITS.r) : '–', d.o === undefined ? '–' : clock(d.date, d.o)]; })), 'ud-wide');
  }
  function picked(l) {
    var have = l.days.filter(function (d) { return d.h; }), c = have.filter(function (d) { return d.date === chosen; })[0];
    return c || l.outs.map(function (o) { return have.filter(function (d) { return d.date === o.date; })[0]; }).filter(Boolean).pop() || have.filter(function (d) { return l.busiest && d.date === l.busiest.date; })[0] || have[have.length - 1] || null;
  }
  function climbChart(l, now) {
    var d = picked(l), pts = A.climb(d, now); if (!pts) return '';
    var W = 340, Hh = 170, L = 8, R = 8, top = 20, base = 146, max = Math.max(A.LIMITS.r, d.r) * 1.08, from = A.start(d.date);
    var x = function (i) { return L + (W - L - R) * i / A.SLOTS; }, y = function (n) { return base - (base - top) * n / max; };
    var all = [0].concat(pts), hour = function (i) { return when(from + i * A.SLOT * 60000); }, end = all.length - 1;
    var svg = '<svg class="ud-line" viewBox="0 0 ' + W + ' ' + Hh + '" role="img" aria-label="' + esc(T('Reads through the day on {d}', { d: date(d.date) })) + '"><line class="u-axis" x1="' + L + '" x2="' + (W - R) + '" y1="' + base + '" y2="' + base + '"/>' +
      '<line class="ud-lim" x1="' + L + '" x2="' + (W - R) + '" y1="' + y(A.LIMITS.r).toFixed(1) + '" y2="' + y(A.LIMITS.r).toFixed(1) + '"/><text class="ud-txt" x="' + L + '" y="' + (y(A.LIMITS.r) - 5).toFixed(1) + '">' + esc(T('Free limit: {n}', { n: num(A.LIMITS.r) })) + '</text>' +
      '<polyline class="u-ln" points="' + all.map(function (n, i) { return x(i).toFixed(1) + ',' + y(n).toFixed(1); }).join(' ') + '"/>' +
      all.map(function (n, i) { return '<g class="ud-pt"><circle class="ud-hit" cx="' + x(i).toFixed(1) + '" cy="' + y(n).toFixed(1) + '" r="14"/><circle class="u-dot" cx="' + x(i).toFixed(1) + '" cy="' + y(n).toFixed(1) + '" r="' + (i === end ? 4.5 : 3) + '"/><title>' + esc(hour(i) + ': ' + num(n)) + '</title></g>'; }).join('') +
      [0, 2, 4, 6, 8].map(function (i) { return '<text class="ud-txt" text-anchor="' + (i === 0 ? 'start' : i === 8 ? 'end' : 'middle') + '" x="' + x(i).toFixed(1) + '" y="' + (base + 16) + '">' + hour(i) + '</text>'; }).join('') + '</svg>';
    return card(T('When the reads climbed'), date(d.date) + (d.today ? ' (' + T('so far') + ')' : '') + ': ' + T('{n} reads', { n: num(d.r) }) + (d.o === undefined ? '' : '. ' + T('Ran out at about {t}', { t: clock(d.date, d.o) })), svg +
      table([T('Time'), T('Reads so far')], all.map(function (n, i) { return [i === end && d.today ? T('Now') : hour(i), num(n)]; })));
  }
  function bars(rows) {
    var max = Math.max.apply(null, rows.map(function (r) { return r.n; }).concat([1]));
    return '<ul class="u-bars ud-who">' + rows.map(function (r) {
      return '<li><span class="u-name">' + r.label + '</span><span class="u-track"><i style="width:' + Math.max(r.n ? 2 : 0, Math.round(100 * r.n / max)) + '%"></i></span><b>' + num(r.n) + '</b><small>' + esc(r.note) + '</small></li>';
    }).join('') + '</ul>';
  }
  function whoCard(l) {
    var top = l.people.slice(0, 8), rest = l.people.slice(8), sum = rest.reduce(function (n, p) { return n + p.r; }, 0);
    var rows = top.map(function (p) {
      return { label: S.get('people', p.id) ? '<a href="#/people/p/' + esc(p.id) + '">' + esc(nameOf(p.id)) + '</a>' : esc(nameOf(p.id)), n: p.r, note: pct(p.share, 1) + ' · ' + T('version {v}', { v: p.version }) + ' · ' + TN('opened or come back to {n} time', 'opened or come back to {n} times', p.b) + (p.fulls.n ? ' · ' + TN('{n} full download, {how}', '{n} full downloads, {how}', p.fulls.n, { how: reasons(p.fulls.by).slice(0, 2).map(how).join(', ') }) : '') };
    });
    if (rest.length) rows.push({ label: esc(TN('{n} other person', '{n} other people', rest.length)), n: sum, note: '' });
    return card(T('Whose app reads the most'), T('Reads in the last 7 days. It shows how the app is used on their phone or computer, not anything they did wrong.'), bars(rows));
  }
  function versionCard(l) {
    return card(T('Which version reads the most'), T('Reads in the last 7 days, by the version people had.'), bars(l.versions.slice(0, 8).map(function (v) { return { label: esc(v.version || '–'), n: v.r, note: pct(v.share, 1) + ' · ' + TN('{n} person', '{n} people', v.people) }; })));
  }
  function otherCard(l) {
    var today = l.days[l.days.length - 1], row = function (k, name) {
      var most = Math.max.apply(null, l.days.map(function (d) { return d[k]; }));
      return '<tr><th scope="row">' + esc(name) + '</th><td>' + num(today[k]) + '</td><td>' + num(most) + '</td><td>' + num(A.LIMITS[k]) + '</td></tr>';
    };
    return card(T('Saves, deletions and sign-in links'), T('Each has a free limit of its own for a day.'), '<div class="u-nums"><table><thead><tr><th scope="col"></th><th scope="col">' + T('Today') + '</th><th scope="col">' + T('Busiest day') + '</th><th scope="col">' + T('Free limit') + '</th></tr></thead><tbody>' +
      row('w', T('Saves')) + row('d', T('Deletions')) + row('l', T('Emailed sign-in links')) + '</tbody></table></div>');
  }
  /** The tab's cards. records: everyone's usage records, as the page holds them. */
  function render(records, now) {
    var l = A.look(records, now), some = l.days.some(function (d) { return d.people; });
    return verdict(l, now) + (some ? '<div class="u-grid ud-grid">' + daysChart(l, now) + climbChart(l, now) + (l.people.length ? whoCard(l) + versionCard(l) : '') + otherCard(l) + '</div>' : '') +
      (under(l) ? '' : '<p class="hint">' + esc(estimates()) + '</p>');
  }
  return { render: render, pick: function (d) { chosen = d; } };
})();
