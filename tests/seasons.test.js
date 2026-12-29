/* Tests for js/seasons.js (pictures for the church year). Run: node tests/seasons.test.js */
'use strict';
const S = require('../js/seasons.js'), Core = require('../js/leave-core.js'), fs = require('fs'), path = require('path');
let fails = 0;
function ok(c, m) { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fails++; }
const step = (d, n) => Core.iso(Core.addDays(Core.parse(d), n));

console.log('Seasons');
/* first and last day of each, for Easter on 28 March 2027 and 16 April 2028 */
const YEARS = {
  2027: { lent: ['2027-02-10', '2027-03-20'], palm: ['2027-03-21', '2027-03-25'], friday: ['2027-03-26', '2027-03-27'], easter: ['2027-03-28', '2027-04-10'], ascension: ['2027-05-06', '2027-05-15'],
    pentecost: ['2027-05-16', '2027-05-22'], trinity: ['2027-05-23', '2027-05-23'], reformation: ['2027-10-31', '2027-10-31'], saints: ['2027-11-01', '2027-11-01'], advent: ['2027-11-28', '2027-12-23'], christmas: ['2027-12-24', '2028-01-06'] },
  2028: { lent: ['2028-03-01', '2028-04-08'], palm: ['2028-04-09', '2028-04-13'], friday: ['2028-04-14', '2028-04-15'], easter: ['2028-04-16', '2028-04-29'], ascension: ['2028-05-25', '2028-06-03'],
    pentecost: ['2028-06-04', '2028-06-10'], trinity: ['2028-06-11', '2028-06-11'], reformation: ['2028-10-31', '2028-10-31'], saints: ['2028-11-01', '2028-11-01'], advent: ['2028-12-03', '2028-12-23'], christmas: ['2028-12-24', '2029-01-06'] }
};
/* what is on the day before and the day after, where another season starts or ends there */
const NEXT = { lent: ['', 'palm'], palm: ['lent', 'friday'], friday: ['palm', 'easter'], easter: ['friday', ''], ascension: ['', 'pentecost'], pentecost: ['ascension', 'trinity'], trinity: ['pentecost', ''], reformation: ['', 'saints'], saints: ['reformation', ''], advent: ['', 'christmas'], christmas: ['advent', ''] };
Object.keys(YEARS).forEach(y => Object.keys(YEARS[y]).forEach(id => {
  const [a, b] = YEARS[y][id];
  ok(S.season(a, {}) === id && S.season(b, {}) === id && S.season(step(a, -1), {}) === NEXT[id][0] && S.season(step(b, 1), {}) === NEXT[id][1], y + ' ' + id + ': ' + a + ' to ' + b);
}));
ok(S.season('2027-12-31', {}) === 'christmas' && S.season('2028-01-01', {}) === 'christmas', 'Christmas runs over New Year');
const noAdvent = { seasonsOff: ['advent'] };
ok(S.season('2027-12-01', noAdvent) === 'christmas' && S.season('2027-11-30', noAdvent) === '' && S.season('2027-12-10', noAdvent) === 'christmas', 'with Advent off, Christmas starts on 1 December');
ok(S.season('2027-12-10', { seasonsOff: ['advent', 'christmas'] }) === '' && S.season('2027-12-25', { seasonsOff: ['christmas'] }) === '' && S.season('2027-03-28', { seasonsOff: ['easter'] }) === '', 'a season that is off gives none');
ok(S.season(new Date(2027, 4, 23, 23, 59), {}) === 'trinity' && S.season(new Date(2027, 4, 24, 0, 1), {}) === '', 'the device’s own date decides');
ok(S.dates('lent', '2027-06-01', {}).from === '2028-03-01' && S.dates('christmas', '2028-01-03', {}).from === '2027-12-24', 'the list shows this season’s or the next dates');
ok(S.candles('2027-11-28') === 1 && S.candles('2027-12-04') === 1 && S.candles('2027-12-05') === 2 && S.candles('2027-12-12') === 3 && S.candles('2027-12-19') === 4 && S.candles('2027-12-23') === 4, 'one more Advent candle each Sunday');
ok(S.current({ noSeasons: true }) === '', 'a person can switch them off on their device');
const css = fs.readFileSync(path.join(__dirname, '../css/polish.css'), 'utf8');
const all = S.LIST.map(s => S.svg(s[0], '2027-12-20')).join('');
ok([...new Set(all.match(/s[fsp]-\w+/g))].every(c => css.indexOf('.' + c + ' {') >= 0), 'every colour in the drawings is in css/polish.css');
ok(S.LIST.every(s => css.indexOf('.page-head.hero.sn-' + s[0]) >= 0), 'every season has colours for its heading');
const ids = (S.svg('easter') + S.svg('easter')).match(/ id="[^"]+"/g);
ok(new Set(ids).size === ids.length, 'gradient ids are never the same twice');
console.log(fails ? '\n' + fails + ' season test(s) FAILED' : '\nAll season tests passed');
process.exit(fails ? 1 : 0);
