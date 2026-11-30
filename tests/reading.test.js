/* Tests for js/reading.js and js/reading-mcheyne.js (Bible reading plans: the rules). Run: node tests/reading.test.js */
'use strict';
const R = require('../js/reading.js'), M = require('../js/reading-mcheyne.js');
let fails = 0;
function ok(c, what) { if (!c) { fails++; console.log('  ✗ ' + what); } else console.log('  ✓ ' + what); }

console.log('M’Cheyne’s plan');
ok(M.days.length === 365 && R.plan('mcheyne').days === 365, '365 days');
ok(M.days.every(d => d.split('|').length === 4 && d.split('|').every(r => /^(?:[1-3] )?[A-Z][A-Za-z ]+ \d/.test(r))), 'four readings a day, each a book and a chapter');
const books = new Set(); M.days.forEach(d => d.split('|').forEach(r => books.add(r.replace(/ \d.*$/, ''))));
ok(books.size === 66, 'all 66 books of the Bible appear (' + books.size + ')');
ok(M.days[0] === 'Genesis 1|Matthew 1|Ezra 1|Acts 1' && M.days[364] === '2 Chronicles 36|Revelation 22|Malachi 4|John 21', 'it begins at Genesis 1 and ends at Revelation 22');
const g = R.readings('mcheyne', 1);
ok(g.length === 2 && g[0].refs.map(r => r.ref).join() === 'Genesis 1,Matthew 1' && g[1].refs.map(r => r.ref).join() === 'Ezra 1,Acts 1' && g[1].refs[0].i === 2, 'a day is two for the family and two on your own');
ok(R.readings('mcheyne', 0) === null && R.readings('mcheyne', 366) === null && R.readings('nope', 1) === null, 'a day outside the plan has no readings');

console.log('A person’s record');
ok(R.begin('mcheyne', '2026-12-01').start === '2026-12-01' && R.begin('mcheyne', '2026-02-30') === null && R.begin('x', '2026-12-01') === null, 'a record needs a real plan and a real date');
let s = R.begin('mcheyne', '2026-12-01');
ok(R.dayOn(s, '2026-12-01') === 1 && R.dayOn(s, '2026-12-10') === 10 && R.dayOn(s, '2026-11-30') === 0 && R.dayOn(s, '2027-01-01') === 32, 'day 1 is the start date');
ok(R.dayOn(R.begin('mcheyne', '2026-01-01'), '2026-12-31') === 365, '1 January to 31 December is 365 days');
s = R.toggle(s, 1, 0); ok(R.ticked(s, 1, 0) && !R.ticked(s, 1, 1) && !R.isDone(s, 1) && s.done[1] === 1, 'tick one reading');
s = R.toggle(R.toggle(R.toggle(s, 1, 1), 1, 2), 1, 3); ok(R.isDone(s, 1) && s.done[1] === 15, 'four ticks finish the day');
s = R.toggle(s, 1, 3); ok(!R.isDone(s, 1) && s.done[1] === 7, 'unticking one reopens the day');
const before = JSON.stringify(s); R.toggle(s, 1, 0); ok(JSON.stringify(s) === before, 'ticking makes a new record, the old one is not changed');
s = R.toggleDay(R.begin('mcheyne', '2026-12-01'), 2); ok(R.isDone(s, 2), 'tick all four at once'); s = R.toggleDay(s, 2); ok(!s.done[2], '… and untick them all');
ok(R.toggle(R.begin('mcheyne', '2026-12-01'), 400, 0).done[400] === undefined && R.toggle(R.begin('mcheyne', '2026-12-01'), 1, 9).done[1] === undefined, 'a day or reading that is not in the plan is ignored');

console.log('Keeping it');
s = R.toggle(R.toggle(R.begin('mcheyne', '2026-12-01'), 3, 0), 3, 2);
const back = R.parse(R.serialize(s)); ok(back && back.start === '2026-12-01' && back.done[3] === 5, 'saved and read back');
ok(R.parse('') === null && R.parse('{') === null && R.parse('{"plan":"x","start":"2026-12-01"}') === null && R.parse('{"plan":"mcheyne","start":"nonsense"}') === null, 'anything wrong gives no record');
const odd = R.parse(JSON.stringify({ plan: 'mcheyne', start: '2026-12-01', done: { '1': 3, '0': 1, '999': 1, 'x': 1, '2': 99, '3': -1, '4': 1.5 } }));
ok(odd && Object.keys(odd.done).join() === '1', 'odd entries are dropped, not trusted');

console.log('How it is going');
let p = R.begin('mcheyne', '2026-12-01');
let pr = R.progress(p, '2026-12-05'); ok(pr.today === 5 && pr.done === 0 && pr.behind === 4 && pr.missed.join() === '1,2,3,4' && !pr.onTrack, 'four days gone and nothing ticked: four days to catch up on');
p = [1, 2, 3, 4].reduce((a, n) => R.toggleDay(a, n), p); pr = R.progress(p, '2026-12-05');
ok(pr.behind === 0 && pr.done === 4 && pr.onTrack && pr.pct === 1, 'all earlier days finished: up to date (today may still be open)');
p = R.toggle(p, 5, 0); pr = R.progress(p, '2026-12-05'); ok(pr.part === 1 && pr.done === 4 && pr.behind === 0, 'today started is not behind');
pr = R.progress(R.begin('mcheyne', '2026-12-10'), '2026-12-01'); ok(pr.notStarted && pr.behind === 0 && pr.today === 1, 'a plan that starts later has not started');
let all = R.begin('mcheyne', '2026-01-01'); for (let n = 1; n <= 365; n++) all = R.toggleDay(all, n);
pr = R.progress(all, '2027-02-01'); ok(pr.ended && pr.finished && pr.pct === 100 && pr.behind === 0 && pr.today === 365, 'a finished plan: ended, finished, 100%');
pr = R.progress(R.begin('mcheyne', '2026-01-01'), '2027-02-01'); ok(pr.ended && !pr.finished && pr.behind === 365, 'a year gone with nothing ticked: every day open');
p = R.begin('mcheyne', '2026-12-01'); p = R.toggleDay(p, 1); p = R.toggle(p, 2, 1);
ok(['done', 'part-missed', 'missed', 'today', 'ahead'].join() === [R.dayState(p, 1, '2026-12-04'), R.dayState(p, 2, '2026-12-04'), R.dayState(p, 3, '2026-12-04'), R.dayState(p, 4, '2026-12-04'), R.dayState(p, 5, '2026-12-04')].join(), 'each day for the year picture: finished, started and missed, missed, today, ahead');
ok(R.dateOf(p, 1) === '2026-12-01' && R.dateOf(p, 32) === '2027-01-01', 'the date of a day');
const w = R.week(p, '2026-12-04', 7); ok(w.length === 4 && w[3].n === 4 && w[3].status === 'today', 'the little week only has days of the plan');

console.log(fails ? '\n' + fails + ' reading test(s) FAILED' : '\nAll reading tests passed');
process.exit(fails ? 1 : 0);
